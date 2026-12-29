import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  createOrResumeDocument,
  createSavedNote,
  deleteDocumentForUser,
  deleteSavedNoteForUser,
  getAdminReportSummary,
  getDocumentDetailsForUser,
  getOrCreateUser,
  importSamplePackForUser,
  listAttemptsForUser,
  listSavedNotesForUser,
  listUserDocuments,
  logEmailNotification,
  markPageFailed,
  recordTestAttempt,
  saveProcessedPage,
  updateSavedNoteForUser,
  updateUserProfile,
} from './src/db/repository.ts';
import { analyzeStudyPageWithFallback } from './src/server/ai-router.ts';
import { buildTestResultEmailHtml, sendStudyEmail } from './src/server/mailer.ts';
import { SAMPLE_STUDY_PACKS } from './src/shared/sample-packs.ts';
import { scoreTestAttempt, validateStudyMetadata } from './src/shared/study-utils.ts';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '10mb' }));

// Health check for Render / container probes
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'studynest' });
});

// Public curriculum sample pack catalog
app.get('/api/samples', (_req, res) => {
  res.json({
    samples: SAMPLE_STUDY_PACKS.map((p) => ({
      slug: p.slug,
      title: p.title,
      studentClass: p.studentClass,
      board: p.board,
      subject: p.subject,
      language: p.language,
      overview: p.overview,
      overviewHi: p.overviewHi,
      pageCount: p.pages.length,
      mcqCount: p.pages.reduce((sum, pg) => sum + pg.mcqs.length, 0),
    })),
  });
});

// Helper: ensure DB user synced for authenticated request
async function syncUser(req: AuthRequest) {
  const uid = req.user!.uid;
  const email = req.user!.email ?? '';
  const name = typeof req.user!.name === 'string' ? req.user!.name : undefined;
  return getOrCreateUser(uid, email, name);
}

// Current user & profile
app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await syncUser(req);
    const concurrencyLimit = Math.max(
      1,
      Math.min(4, Number(process.env['PROCESSING_CONCURRENCY'] ?? 2) || 2),
    );
    const maxPdfMb = Math.max(5, Math.min(100, Number(process.env['MAX_PDF_MB'] ?? 40) || 40));
    res.json({ user, concurrencyLimit, maxPdfMb });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to load account.';
    res.status(500).json({ error: message });
  }
});

const languageEnum = z.enum(['bilingual', 'en', 'hi', 'mr', 'gu', 'bn', 'ta', 'te', 'ur']);

const profileSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  studentClass: z.number().int().min(1).max(12).optional(),
  board: z.enum(['MP Board', 'CBSE', 'State Board', 'ICSE']).optional(),
  preferredLang: languageEnum.optional(),
  autoEmailResults: z.boolean().optional(),
  reminderEnabled: z.boolean().optional(),
  reminderTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  dailyGoalMinutes: z.number().int().min(5).max(240).optional(),
  lastReminderSnoozedDate: z.string().max(10).optional(),
});

app.patch('/api/auth/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = profileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile values provided.' });
      return;
    }
    const user = await syncUser(req);
    const updated = await updateUserProfile(user.id, parsed.data);
    res.json({ user: updated });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to update profile.';
    res.status(500).json({ error: message });
  }
});

// Import sample Class 10 chapter pack into user library
app.post('/api/samples/:slug/import', requireAuth, async (req: AuthRequest, res) => {
  try {
    const pack = SAMPLE_STUDY_PACKS.find((p) => p.slug === req.params['slug']);
    if (!pack) {
      res.status(404).json({ error: 'Sample study pack not found.' });
      return;
    }
    const user = await syncUser(req);
    const docId = await importSamplePackForUser(user.id, pack);
    const detail = await getDocumentDetailsForUser(user.id, docId);
    res.json(detail);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not import sample chapter.';
    res.status(500).json({ error: message });
  }
});

// Documents list & upload session init/resume
app.get('/api/documents', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await syncUser(req);
    const docs = await listUserDocuments(user.id);
    res.json({ documents: docs });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to load documents.';
    res.status(500).json({ error: message });
  }
});

const createDocSchema = z.object({
  title: z.string().trim().min(1).max(140),
  fileName: z.string().trim().min(1).max(180),
  fileFingerprint: z.string().trim().max(128).optional().default(''),
  studentClass: z.number().int().min(1).max(12),
  board: z.enum(['MP Board', 'CBSE', 'State Board', 'ICSE']),
  subject: z.string().trim().min(2).max(60),
  language: languageEnum,
  totalPages: z.number().int().min(1).max(80),
});

app.post('/api/documents', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = createDocSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please check the document title, class (1–12), board, and page count (1–80).' });
      return;
    }
    const user = await syncUser(req);
    const meta = validateStudyMetadata(parsed.data);
    const result = await createOrResumeDocument({
      userId: user.id,
      title: parsed.data.title,
      fileName: parsed.data.fileName,
      fileFingerprint: parsed.data.fileFingerprint,
      studentClass: meta.studentClass,
      board: meta.board,
      subject: meta.subject,
      language: meta.language,
      totalPages: parsed.data.totalPages,
    });
    res.status(result.resumed ? 200 : 201).json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not create upload session.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/documents/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const docId = Number(req.params['id']);
    if (!Number.isInteger(docId) || docId <= 0) {
      res.status(400).json({ error: 'Invalid document ID.' });
      return;
    }
    const user = await syncUser(req);
    const detail = await getDocumentDetailsForUser(user.id, docId, user.role === 'admin');
    if (!detail) {
      res.status(404).json({ error: 'Study document not found.' });
      return;
    }
    res.json(detail);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to load document.';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/documents/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const docId = Number(req.params['id']);
    if (!Number.isInteger(docId) || docId <= 0) {
      res.status(400).json({ error: 'Invalid document ID.' });
      return;
    }
    const user = await syncUser(req);
    const deleted = await deleteDocumentForUser(user.id, docId);
    if (!deleted) {
      res.status(404).json({ error: 'Document not found or already deleted.' });
      return;
    }
    res.json({ deleted: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to delete document.';
    res.status(500).json({ error: message });
  }
});

const uploadPageSchema = z.object({
  pageNumber: z.number().int().min(1).max(80),
  pageHash: z.string().trim().max(128).optional().default(''),
  imageBase64: z.string().max(7_000_000).optional(),
  imageMimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']).optional(),
  extractedText: z.string().max(40_000).optional().default(''),
});

// Process a single page immediately as it uploads (idempotent upsert for resume recovery)
app.post('/api/documents/:id/pages', requireAuth, async (req: AuthRequest, res) => {
  const docId = Number(req.params['id']);
  if (!Number.isInteger(docId) || docId <= 0) {
    res.status(400).json({ error: 'Invalid document ID.' });
    return;
  }
  const parsed = uploadPageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid page upload payload (max 5 MB per page).' });
    return;
  }

  try {
    const user = await syncUser(req);
    const existingDoc = await getDocumentDetailsForUser(user.id, docId);
    if (!existingDoc) {
      res.status(404).json({ error: 'Study document not found.' });
      return;
    }

    const analysis = await analyzeStudyPageWithFallback({
      pageNumber: parsed.data.pageNumber,
      imageBase64: parsed.data.imageBase64,
      imageMimeType: parsed.data.imageMimeType,
      extractedText: parsed.data.extractedText,
      studentClass: existingDoc.document.studentClass,
      board: existingDoc.document.board,
      subject: existingDoc.document.subject,
      language: existingDoc.document.language,
    });

    const saved = await saveProcessedPage({
      documentId: docId,
      pageNumber: parsed.data.pageNumber,
      pageHash: parsed.data.pageHash,
      analysis,
    });

    const updatedDoc = await getDocumentDetailsForUser(user.id, docId);
    res.json({
      page: saved.page,
      addedQuestions: saved.questions,
      document: updatedDoc?.document,
      resumePlan: updatedDoc?.resumePlan,
      topics: updatedDoc?.topics ?? [],
      fallbackNotice: analysis.fallbackNotice,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to process page.';
    await markPageFailed(docId, parsed.data.pageNumber, message);
    res.status(500).json({ error: `Page ${parsed.data.pageNumber} failed: ${message}` });
  }
});

// Submit timed test — server computes authoritative score & saves history
const submitTestSchema = z.object({
  topic: z.string().trim().max(100).optional().default('All Topics'),
  durationSeconds: z.number().int().min(30).max(14_400),
  timeSpentSeconds: z.number().int().min(0).max(14_400),
  sendEmailReport: z.boolean().optional(),
  answers: z.array(
    z.object({
      questionId: z.number().int().positive(),
      selectedIndex: z.number().int().min(0).max(3).nullable(),
    }),
  ),
});

app.post('/api/documents/:id/tests/submit', requireAuth, async (req: AuthRequest, res) => {
  try {
    const docId = Number(req.params['id']);
    if (!Number.isInteger(docId) || docId <= 0) {
      res.status(400).json({ error: 'Invalid document ID.' });
      return;
    }
    const parsed = submitTestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid test submission data.' });
      return;
    }

    const user = await syncUser(req);
    const detail = await getDocumentDetailsForUser(user.id, docId, user.role === 'admin');
    if (!detail) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    const topicFilter = parsed.data.topic;
    const targetQuestions =
      topicFilter && topicFilter !== 'All Topics'
        ? detail.questions.filter((q) => q.topic === topicFilter)
        : detail.questions;

    if (targetQuestions.length === 0) {
      res.status(400).json({ error: 'No MCQs available for this test selection.' });
      return;
    }

    const graded = scoreTestAttempt(
      targetQuestions.map((q) => ({
        id: q.id,
        topic: q.topic,
        correctIndex: q.correctIndex,
        marks: q.marks,
      })),
      parsed.data.answers,
    );

    const attempt = await recordTestAttempt({
      userId: user.id,
      documentId: docId,
      topic: topicFilter || 'All Topics',
      durationSeconds: parsed.data.durationSeconds,
      timeSpentSeconds: parsed.data.timeSpentSeconds,
      totalQuestions: graded.totalQuestions,
      correctCount: graded.correctCount,
      score: graded.score,
      maxScore: graded.maxScore,
      percentage: graded.percentage,
      answersJson: JSON.stringify(graded.gradedAnswers),
    });

    const shouldEmail = parsed.data.sendEmailReport ?? user.autoEmailResults;
    let emailStatus: {
      status: 'sent' | 'logged' | 'failed';
      provider: 'brevo' | 'resend' | 'fallback-log';
      message: string;
    } | null = null;

    if (shouldEmail && user.email) {
      try {
        const subjectLine = `StudyNest Test Result: ${detail.document.title} (${graded.percentage}%)`;
        const textBody = `Hi ${user.displayName},\n\nChapter: ${detail.document.title}\nTopic: ${topicFilter || 'All Topics'}\nScore: ${graded.score}/${graded.maxScore} (${graded.percentage}%)\nCorrect: ${graded.correctCount}/${graded.totalQuestions}\n\nKeep revising daily in StudyNest.`;
        const htmlBody = buildTestResultEmailHtml({
          studentName: user.displayName,
          chapterTitle: detail.document.title,
          topic: topicFilter || 'All Topics',
          board: detail.document.board,
          studentClass: detail.document.studentClass,
          score: graded.score,
          maxScore: graded.maxScore,
          percentage: graded.percentage,
          correctCount: graded.correctCount,
          totalQuestions: graded.totalQuestions,
          topicBreakdown: graded.topicBreakdown,
        });

        const delivery = await sendStudyEmail({
          to: user.email,
          subject: subjectLine,
          text: textBody,
          html: htmlBody,
        });

        await logEmailNotification({
          userId: user.id,
          recipientEmail: user.email,
          subject: subjectLine,
          status: delivery.status,
          provider: delivery.provider,
          errorMessage: delivery.errorMessage,
        });

        emailStatus = {
          status: delivery.status,
          provider: delivery.provider,
          message:
            delivery.status === 'sent'
              ? `Result emailed to ${user.email} via ${delivery.provider === 'brevo' ? 'Brevo' : 'Resend'}.`
              : delivery.status === 'logged'
                ? 'Scorecard logged — configure Brevo or Resend SMTP secrets to send live emails.'
                : `Email could not be delivered (${delivery.errorMessage || 'SMTP error'}). Your score is saved.`,
        };
      } catch (mailErr) {
        console.warn('[StudyNest] Result email skipped due to error:', mailErr);
      }
    }

    res.json({
      attempt,
      result: graded,
      emailStatus,
      reviewQuestions: targetQuestions.map((q) => ({
        id: q.id,
        topic: q.topic,
        question: q.question,
        questionHi: q.questionHi,
        options: q.options,
        optionsHi: q.optionsHi,
        correctIndex: q.correctIndex,
        explanation: q.explanation,
        explanationHi: q.explanationHi,
        marks: q.marks,
      })),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to grade test.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/attempts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await syncUser(req);
    const attempts = await listAttemptsForUser(user.id);
    res.json({ attempts });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to load test history.';
    res.status(500).json({ error: message });
  }
});

// Saved notes CRUD
app.get('/api/notes', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await syncUser(req);
    const notes = await listSavedNotesForUser(user.id);
    res.json({ notes });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to load saved notes.';
    res.status(500).json({ error: message });
  }
});

const noteSchema = z.object({
  documentId: z.number().int().positive().nullable().optional(),
  title: z.string().trim().min(1).max(140),
  subject: z.string().trim().min(1).max(60).default('General'),
  studentClass: z.number().int().min(1).max(12).default(10),
  board: z.enum(['MP Board', 'CBSE', 'State Board', 'ICSE']).default('MP Board'),
  content: z.string().trim().min(1).max(20_000),
  contentHi: z.string().max(20_000).optional().default(''),
  pinned: z.boolean().optional().default(false),
});

app.post('/api/notes', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = noteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please include a title and note content.' });
      return;
    }
    const user = await syncUser(req);
    const note = await createSavedNote({
      userId: user.id,
      ...parsed.data,
    });
    res.status(201).json({ note });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to save note.';
    res.status(500).json({ error: message });
  }
});

const noteUpdateSchema = z.object({
  title: z.string().trim().min(1).max(140).optional(),
  content: z.string().trim().min(1).max(20_000).optional(),
  contentHi: z.string().max(20_000).optional(),
  pinned: z.boolean().optional(),
});

app.patch('/api/notes/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const noteId = Number(req.params['id']);
    if (!Number.isInteger(noteId) || noteId <= 0) {
      res.status(400).json({ error: 'Invalid note ID.' });
      return;
    }
    const parsed = noteUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid note update values.' });
      return;
    }
    const user = await syncUser(req);
    const updated = await updateSavedNoteForUser(user.id, noteId, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Note not found.' });
      return;
    }
    res.json({ note: updated });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to update note.';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/notes/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const noteId = Number(req.params['id']);
    if (!Number.isInteger(noteId) || noteId <= 0) {
      res.status(400).json({ error: 'Invalid note ID.' });
      return;
    }
    const user = await syncUser(req);
    const deleted = await deleteSavedNoteForUser(user.id, noteId);
    if (!deleted) {
      res.status(404).json({ error: 'Note not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to delete note.';
    res.status(500).json({ error: message });
  }
});

// Admin reports — strictly role-protected
app.get('/api/admin/reports', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await syncUser(req);
    if (user.role !== 'admin') {
      res.status(403).json({ error: 'Admin access is required to view platform reports.' });
      return;
    }
    const report = await getAdminReportSummary();
    res.json(report);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to load admin reports.';
    res.status(500).json({ error: message });
  }
});

// Mount Vite middlewares in dev, serve dist/ in production
const PORT = Number(process.env['PORT'] ?? 3000);
const isProduction = process.env['NODE_ENV'] === 'production';

async function startServer() {
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (req, res) => {
        if (req.path.startsWith('/api/')) {
          res.status(404).json({ error: 'API endpoint not found.' });
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`StudyNest server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start StudyNest server:', err);
  process.exit(1);
});
