import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  documentPages,
  documents,
  emailNotifications,
  quizQuestions,
  savedNotes,
  testAttempts,
  users,
} from './schema.ts';
import {
  mergeIncrementalSummaries,
  planResumePages,
  selectSmtpProviderConfig,
  type PageAnalysisResult,
} from '../shared/study-utils.ts';
import type { SampleStudyPack } from '../shared/sample-packs.ts';

function getAdminEmails(): Set<string> {
  const configured = process.env['ADMIN_EMAILS'] ?? 'vermanandani820@gmail.com';
  return new Set(
    configured
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

export async function getOrCreateUser(uid: string, email: string, displayName?: string) {
  try {
    const normalizedEmail = email.trim().toLowerCase();
    const isAdmin = getAdminEmails().has(normalizedEmail);
    const role = isAdmin ? 'admin' : 'student';

    const rows = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        displayName: displayName?.trim() || normalizedEmail.split('@')[0] || 'Student',
        role,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: normalizedEmail,
          role: isAdmin ? 'admin' : users.role,
          updatedAt: new Date(),
        },
      })
      .returning();

    return rows[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Could not load student account.', { cause: error });
  }
}

export async function updateUserProfile(
  userId: number,
  updates: {
    displayName?: string;
    studentClass?: number;
    board?: string;
    preferredLang?: string;
    autoEmailResults?: boolean;
    reminderEnabled?: boolean;
    reminderTime?: string;
    dailyGoalMinutes?: number;
    lastReminderSnoozedDate?: string;
  },
) {
  try {
    const rows = await db
      .update(users)
      .set({
        ...(updates.displayName !== undefined ? { displayName: updates.displayName } : {}),
        ...(updates.studentClass !== undefined ? { studentClass: updates.studentClass } : {}),
        ...(updates.board !== undefined ? { board: updates.board } : {}),
        ...(updates.preferredLang !== undefined ? { preferredLang: updates.preferredLang } : {}),
        ...(updates.autoEmailResults !== undefined ? { autoEmailResults: updates.autoEmailResults } : {}),
        ...(updates.reminderEnabled !== undefined ? { reminderEnabled: updates.reminderEnabled } : {}),
        ...(updates.reminderTime !== undefined ? { reminderTime: updates.reminderTime } : {}),
        ...(updates.dailyGoalMinutes !== undefined ? { dailyGoalMinutes: updates.dailyGoalMinutes } : {}),
        ...(updates.lastReminderSnoozedDate !== undefined
          ? { lastReminderSnoozedDate: updates.lastReminderSnoozedDate }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning();
    return rows[0];
  } catch (error) {
    console.error('Profile update failed:', error);
    throw new Error('Could not update profile settings.', { cause: error });
  }
}

export async function logEmailNotification(params: {
  userId: number;
  recipientEmail: string;
  subject: string;
  status: 'sent' | 'logged' | 'failed';
  provider: 'brevo' | 'resend' | 'fallback-log';
  errorMessage?: string;
}) {
  try {
    const [row] = await db
      .insert(emailNotifications)
      .values({
        userId: params.userId,
        recipientEmail: params.recipientEmail,
        subject: params.subject,
        status: params.status,
        provider: params.provider,
        errorMessage: params.errorMessage ?? '',
      })
      .returning();
    return row;
  } catch (error) {
    console.error('Log email notification failed:', error);
    return null;
  }
}

export async function listUserDocuments(userId: number) {
  try {
    const docs = await db
      .select()
      .from(documents)
      .where(eq(documents.userId, userId))
      .orderBy(desc(documents.updatedAt));

    if (docs.length === 0) return [];
    const docIds = docs.map((d) => d.id);

    const qCounts = await db
      .select({
        documentId: quizQuestions.documentId,
        count: sql<number>`count(*)::int`,
      })
      .from(quizQuestions)
      .where(inArray(quizQuestions.documentId, docIds))
      .groupBy(quizQuestions.documentId);

    const countMap = new Map<number, number>(qCounts.map((r) => [r.documentId, r.count]));
    return docs.map((d) => ({
      ...d,
      keyTerms: safeJsonArray(d.keyTermsJson),
      questionCount: countMap.get(d.id) ?? 0,
    }));
  } catch (error) {
    console.error('List documents failed:', error);
    throw new Error('Could not load your study library.', { cause: error });
  }
}

function safeJsonArray(value: string): string[] {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export async function createOrResumeDocument(params: {
  userId: number;
  title: string;
  fileName: string;
  fileFingerprint: string;
  studentClass: number;
  board: string;
  subject: string;
  language: string;
  totalPages: number;
}) {
  try {
    // Check if an incomplete upload matches the same file fingerprint for interrupted upload recovery
    if (params.fileFingerprint) {
      const existing = await db
        .select()
        .from(documents)
        .where(
          and(
            eq(documents.userId, params.userId),
            eq(documents.fileFingerprint, params.fileFingerprint),
          ),
        )
        .orderBy(desc(documents.updatedAt))
        .limit(1);

      if (existing[0] && existing[0].status !== 'completed') {
        const existingPages = await db
          .select({ pageNumber: documentPages.pageNumber, status: documentPages.status })
          .from(documentPages)
          .where(eq(documentPages.documentId, existing[0].id));

        return {
          document: { ...existing[0], keyTerms: safeJsonArray(existing[0].keyTermsJson) },
          resumed: true,
          resumePlan: planResumePages(existing[0].totalPages, existingPages),
        };
      }
    }

    const [created] = await db
      .insert(documents)
      .values({
        userId: params.userId,
        title: params.title,
        fileName: params.fileName,
        fileFingerprint: params.fileFingerprint,
        studentClass: params.studentClass,
        board: params.board,
        subject: params.subject,
        language: params.language,
        totalPages: params.totalPages,
        processedPages: 0,
        failedPages: 0,
        status: 'uploading',
      })
      .returning();

    return {
      document: { ...created, keyTerms: [] as string[] },
      resumed: false,
      resumePlan: planResumePages(params.totalPages, []),
    };
  } catch (error) {
    console.error('Create/resume document failed:', error);
    throw new Error('Could not initialize document upload.', { cause: error });
  }
}

export async function getDocumentDetailsForUser(userId: number, documentId: number, isAdmin = false) {
  try {
    const whereClause = isAdmin
      ? eq(documents.id, documentId)
      : and(eq(documents.id, documentId), eq(documents.userId, userId));

    const [doc] = await db.select().from(documents).where(whereClause).limit(1);
    if (!doc) return null;

    const pages = await db
      .select()
      .from(documentPages)
      .where(eq(documentPages.documentId, doc.id))
      .orderBy(documentPages.pageNumber);

    const questions = await db
      .select()
      .from(quizQuestions)
      .where(eq(quizQuestions.documentId, doc.id))
      .orderBy(quizQuestions.id);

    const topics = Array.from(new Set(questions.map((q) => q.topic))).filter(Boolean);
    const resumePlan = planResumePages(doc.totalPages, pages);

    return {
      document: {
        ...doc,
        keyTerms: safeJsonArray(doc.keyTermsJson),
      },
      pages,
      questions: questions.map((q) => ({
        ...q,
        options: safeJsonArray(q.optionsJson),
        optionsHi: safeJsonArray(q.optionsHiJson),
      })),
      topics,
      resumePlan,
    };
  } catch (error) {
    console.error('Get document details failed:', error);
    throw new Error('Could not load document details.', { cause: error });
  }
}

export async function saveProcessedPage(params: {
  documentId: number;
  pageNumber: number;
  pageHash: string;
  analysis: PageAnalysisResult;
}) {
  try {
    const [pageRow] = await db
      .insert(documentPages)
      .values({
        documentId: params.documentId,
        pageNumber: params.pageNumber,
        pageHash: params.pageHash,
        status: 'completed',
        topic: params.analysis.topic,
        ocrText: params.analysis.ocrText,
        ocrTextHi: params.analysis.ocrTextHi,
        summary: params.analysis.summary,
        summaryHi: params.analysis.summaryHi,
        providerUsed: params.analysis.providerUsed,
        errorMessage: params.analysis.fallbackNotice ?? '',
        attempts: 1,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [documentPages.documentId, documentPages.pageNumber],
        set: {
          pageHash: params.pageHash,
          status: 'completed',
          topic: params.analysis.topic,
          ocrText: params.analysis.ocrText,
          ocrTextHi: params.analysis.ocrTextHi,
          summary: params.analysis.summary,
          summaryHi: params.analysis.summaryHi,
          providerUsed: params.analysis.providerUsed,
          errorMessage: params.analysis.fallbackNotice ?? '',
          attempts: sql`${documentPages.attempts} + 1`,
          updatedAt: new Date(),
        },
      })
      .returning();

    // Replace previous MCQs for this specific page so retries remain idempotent
    await db.delete(quizQuestions).where(eq(quizQuestions.pageId, pageRow.id));

    let insertedQuestions: typeof quizQuestions.$inferSelect[] = [];
    if (params.analysis.mcqs.length > 0) {
      insertedQuestions = await db
        .insert(quizQuestions)
        .values(
          params.analysis.mcqs.map((m) => ({
            documentId: params.documentId,
            pageId: pageRow.id,
            topic: m.topic,
            question: m.question,
            questionHi: m.questionHi,
            optionsJson: JSON.stringify(m.options),
            optionsHiJson: JSON.stringify(m.optionsHi),
            correctIndex: m.correctIndex,
            explanation: m.explanation,
            explanationHi: m.explanationHi,
            marks: m.marks,
            difficulty: m.difficulty,
          })),
        )
        .returning();
    }

    await recomputeDocumentRollup(params.documentId, params.analysis.keyTerms, params.analysis.providerUsed);

    return {
      page: pageRow,
      questions: insertedQuestions.map((q) => ({
        ...q,
        options: safeJsonArray(q.optionsJson),
        optionsHi: safeJsonArray(q.optionsHiJson),
      })),
    };
  } catch (error) {
    console.error('Save processed page failed:', error);
    throw new Error('Could not save processed page.', { cause: error });
  }
}

export async function markPageFailed(documentId: number, pageNumber: number, errorMessage: string) {
  try {
    await db
      .insert(documentPages)
      .values({
        documentId,
        pageNumber,
        status: 'failed',
        errorMessage,
        attempts: 1,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [documentPages.documentId, documentPages.pageNumber],
        set: {
          status: 'failed',
          errorMessage,
          attempts: sql`${documentPages.attempts} + 1`,
          updatedAt: new Date(),
        },
      });
    await recomputeDocumentRollup(documentId, [], undefined);
  } catch (error) {
    console.error('Mark page failed error:', error);
  }
}

export async function recomputeDocumentRollup(
  documentId: number,
  newKeyTerms: string[],
  latestProvider?: string,
) {
  const [doc] = await db.select().from(documents).where(eq(documents.id, documentId)).limit(1);
  if (!doc) return;

  const allPages = await db
    .select()
    .from(documentPages)
    .where(eq(documentPages.documentId, documentId))
    .orderBy(documentPages.pageNumber);

  const completed = allPages.filter((p) => p.status === 'completed');
  const failed = allPages.filter((p) => p.status === 'failed');
  const merged = mergeIncrementalSummaries(completed);
  const existingTerms = safeJsonArray(doc.keyTermsJson);
  const uniqueTerms = Array.from(new Set([...existingTerms, ...newKeyTerms])).slice(0, 14);

  let status = 'processing';
  if (doc.totalPages > 0 && completed.length >= doc.totalPages) {
    status = 'completed';
  } else if (failed.length > 0 && completed.length + failed.length >= doc.totalPages) {
    status = 'partial';
  } else if (failed.length > 0 && completed.length === 0) {
    status = 'failed';
  }

  await db
    .update(documents)
    .set({
      processedPages: completed.length,
      failedPages: failed.length,
      status,
      ...(latestProvider ? { providerUsed: latestProvider } : {}),
      overallSummary: merged.overallSummary,
      overallSummaryHi: merged.overallSummaryHi,
      keyTermsJson: JSON.stringify(uniqueTerms),
      updatedAt: new Date(),
    })
    .where(eq(documents.id, documentId));
}

export async function importSamplePackForUser(userId: number, pack: SampleStudyPack) {
  try {
    const existing = await db
      .select()
      .from(documents)
      .where(and(eq(documents.userId, userId), eq(documents.fileFingerprint, `sample:${pack.slug}`)))
      .limit(1);

    if (existing[0]) {
      return existing[0].id;
    }

    const [doc] = await db
      .insert(documents)
      .values({
        userId,
        title: pack.title,
        fileName: `${pack.slug}.pdf`,
        fileFingerprint: `sample:${pack.slug}`,
        studentClass: pack.studentClass,
        board: pack.board,
        subject: pack.subject,
        language: pack.language,
        totalPages: pack.pages.length,
        processedPages: pack.pages.length,
        failedPages: 0,
        status: 'completed',
        providerUsed: 'curriculum-pack',
        overallSummary: pack.overview,
        overallSummaryHi: pack.overviewHi,
        keyTermsJson: JSON.stringify(pack.keyTerms),
      })
      .returning();

    for (const p of pack.pages) {
      const [pageRow] = await db
        .insert(documentPages)
        .values({
          documentId: doc.id,
          pageNumber: p.pageNumber,
          pageHash: `sample:${pack.slug}:p${p.pageNumber}`,
          status: 'completed',
          topic: p.topic,
          ocrText: p.ocrText,
          ocrTextHi: p.ocrTextHi,
          summary: p.summary,
          summaryHi: p.summaryHi,
          providerUsed: 'curriculum-pack',
          attempts: 1,
        })
        .returning();

      if (p.mcqs.length > 0) {
        await db.insert(quizQuestions).values(
          p.mcqs.map((m) => ({
            documentId: doc.id,
            pageId: pageRow.id,
            topic: m.topic,
            question: m.question,
            questionHi: m.questionHi,
            optionsJson: JSON.stringify(m.options),
            optionsHiJson: JSON.stringify(m.optionsHi),
            correctIndex: m.correctIndex,
            explanation: m.explanation,
            explanationHi: m.explanationHi,
            marks: m.marks,
            difficulty: m.difficulty,
          })),
        );
      }
    }

    return doc.id;
  } catch (error) {
    console.error('Import sample pack failed:', error);
    throw new Error('Could not import sample study chapter.', { cause: error });
  }
}

export async function deleteDocumentForUser(userId: number, documentId: number) {
  try {
    const deleted = await db
      .delete(documents)
      .where(and(eq(documents.id, documentId), eq(documents.userId, userId)))
      .returning({ id: documents.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Delete document failed:', error);
    throw new Error('Could not delete document.', { cause: error });
  }
}

export async function recordTestAttempt(params: {
  userId: number;
  documentId: number;
  topic: string;
  durationSeconds: number;
  timeSpentSeconds: number;
  totalQuestions: number;
  correctCount: number;
  score: number;
  maxScore: number;
  percentage: number;
  answersJson: string;
}) {
  try {
    const [row] = await db.insert(testAttempts).values(params).returning();
    return row;
  } catch (error) {
    console.error('Record test attempt failed:', error);
    throw new Error('Could not save your test score.', { cause: error });
  }
}

export async function listAttemptsForUser(userId: number) {
  try {
    return await db
      .select({
        id: testAttempts.id,
        documentId: testAttempts.documentId,
        documentTitle: documents.title,
        subject: documents.subject,
        board: documents.board,
        studentClass: documents.studentClass,
        topic: testAttempts.topic,
        durationSeconds: testAttempts.durationSeconds,
        timeSpentSeconds: testAttempts.timeSpentSeconds,
        totalQuestions: testAttempts.totalQuestions,
        correctCount: testAttempts.correctCount,
        score: testAttempts.score,
        maxScore: testAttempts.maxScore,
        percentage: testAttempts.percentage,
        completedAt: testAttempts.completedAt,
      })
      .from(testAttempts)
      .innerJoin(documents, eq(testAttempts.documentId, documents.id))
      .where(eq(testAttempts.userId, userId))
      .orderBy(desc(testAttempts.completedAt))
      .limit(50);
  } catch (error) {
    console.error('List attempts failed:', error);
    throw new Error('Could not load test history.', { cause: error });
  }
}

export async function listSavedNotesForUser(userId: number) {
  try {
    return await db
      .select()
      .from(savedNotes)
      .where(eq(savedNotes.userId, userId))
      .orderBy(desc(savedNotes.pinned), desc(savedNotes.updatedAt));
  } catch (error) {
    console.error('List saved notes failed:', error);
    throw new Error('Could not load saved notes.', { cause: error });
  }
}

export async function createSavedNote(params: {
  userId: number;
  documentId?: number | null;
  title: string;
  subject: string;
  studentClass: number;
  board: string;
  content: string;
  contentHi?: string;
  pinned?: boolean;
}) {
  try {
    const [note] = await db
      .insert(savedNotes)
      .values({
        userId: params.userId,
        documentId: params.documentId ?? null,
        title: params.title,
        subject: params.subject,
        studentClass: params.studentClass,
        board: params.board,
        content: params.content,
        contentHi: params.contentHi ?? '',
        pinned: Boolean(params.pinned),
      })
      .returning();
    return note;
  } catch (error) {
    console.error('Create saved note failed:', error);
    throw new Error('Could not save note.', { cause: error });
  }
}

export async function updateSavedNoteForUser(
  userId: number,
  noteId: number,
  updates: { title?: string; content?: string; contentHi?: string; pinned?: boolean },
) {
  try {
    const [note] = await db
      .update(savedNotes)
      .set({
        ...(updates.title !== undefined ? { title: updates.title } : {}),
        ...(updates.content !== undefined ? { content: updates.content } : {}),
        ...(updates.contentHi !== undefined ? { contentHi: updates.contentHi } : {}),
        ...(updates.pinned !== undefined ? { pinned: updates.pinned } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(savedNotes.id, noteId), eq(savedNotes.userId, userId)))
      .returning();
    return note ?? null;
  } catch (error) {
    console.error('Update saved note failed:', error);
    throw new Error('Could not update note.', { cause: error });
  }
}

export async function deleteSavedNoteForUser(userId: number, noteId: number) {
  try {
    const deleted = await db
      .delete(savedNotes)
      .where(and(eq(savedNotes.id, noteId), eq(savedNotes.userId, userId)))
      .returning({ id: savedNotes.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Delete saved note failed:', error);
    throw new Error('Could not delete note.', { cause: error });
  }
}

export async function getAdminReportSummary() {
  try {
    const [userCount] = await db.select({ count: sql<number>`count(*)::int` }).from(users);
    const [docCount] = await db.select({ count: sql<number>`count(*)::int` }).from(documents);
    const [pageCount] = await db
      .select({
        total: sql<number>`count(*)::int`,
        completed: sql<number>`count(*) filter (where ${documentPages.status} = 'completed')::int`,
        failed: sql<number>`count(*) filter (where ${documentPages.status} = 'failed')::int`,
      })
      .from(documentPages);
    const [mcqCount] = await db.select({ count: sql<number>`count(*)::int` }).from(quizQuestions);
    const [attemptStats] = await db
      .select({
        total: sql<number>`count(*)::int`,
        avgPercent: sql<number>`coalesce(round(avg(${testAttempts.percentage})), 0)::int`,
      })
      .from(testAttempts);

    const byBoard = await db
      .select({
        board: documents.board,
        documents: sql<number>`count(*)::int`,
        pages: sql<number>`coalesce(sum(${documents.processedPages}), 0)::int`,
      })
      .from(documents)
      .groupBy(documents.board);

    const byProvider = await db
      .select({
        provider: documentPages.providerUsed,
        pages: sql<number>`count(*)::int`,
      })
      .from(documentPages)
      .groupBy(documentPages.providerUsed);

    const recentAttempts = await db
      .select({
        id: testAttempts.id,
        studentName: users.displayName,
        studentEmail: users.email,
        documentTitle: documents.title,
        board: documents.board,
        studentClass: documents.studentClass,
        score: testAttempts.score,
        maxScore: testAttempts.maxScore,
        percentage: testAttempts.percentage,
        completedAt: testAttempts.completedAt,
      })
      .from(testAttempts)
      .innerJoin(users, eq(testAttempts.userId, users.id))
      .innerJoin(documents, eq(testAttempts.documentId, documents.id))
      .orderBy(desc(testAttempts.completedAt))
      .limit(20);

    const recentEmails = await db
      .select({
        id: emailNotifications.id,
        recipientEmail: emailNotifications.recipientEmail,
        subject: emailNotifications.subject,
        status: emailNotifications.status,
        provider: emailNotifications.provider,
        errorMessage: emailNotifications.errorMessage,
        createdAt: emailNotifications.createdAt,
      })
      .from(emailNotifications)
      .orderBy(desc(emailNotifications.createdAt))
      .limit(15);

    const smtpConfig = selectSmtpProviderConfig(process.env);

    return {
      totals: {
        students: userCount?.count ?? 0,
        documents: docCount?.count ?? 0,
        pagesTotal: pageCount?.total ?? 0,
        pagesCompleted: pageCount?.completed ?? 0,
        pagesFailed: pageCount?.failed ?? 0,
        mcqs: mcqCount?.count ?? 0,
        testAttempts: attemptStats?.total ?? 0,
        averageScorePercent: attemptStats?.avgPercent ?? 0,
      },
      byBoard,
      byProvider: byProvider.filter((r) => r.provider),
      recentAttempts,
      recentEmails,
      runtimeConfig: {
        geminiConfigured: Boolean(
          process.env['GEMINI_API_KEY'] && process.env['GEMINI_API_KEY'] !== 'MY_GEMINI_API_KEY',
        ),
        cloudflareConfigured: Boolean(
          process.env['CLOUDFLARE_ACCOUNT_ID'] && process.env['CLOUDFLARE_API_TOKEN'],
        ),
        smtpProvider: smtpConfig.provider,
        concurrencyLimit: Math.max(
          1,
          Math.min(4, Number(process.env['PROCESSING_CONCURRENCY'] ?? 2) || 2),
        ),
      },
    };
  } catch (error) {
    console.error('Admin report query failed:', error);
    throw new Error('Could not generate admin report.', { cause: error });
  }
}
