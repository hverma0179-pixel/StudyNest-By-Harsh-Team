import { useRef, useState } from 'react';
import {
  UploadCloud,
  FileText,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RotateCcw,
  BookmarkPlus,
  Play,
  Image as ImageIcon,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import {
  compressImageFile,
  computeFileFingerprint,
  loadPdfDocument,
  renderPdfPage,
  type PreparedPagePayload,
} from '../lib/pdf-processor.ts';
import {
  ALLOWED_BOARDS,
  STUDY_LANGUAGES,
  getLanguageMeta,
  isRtlLanguage,
  runWithConcurrency,
  type BoardType,
  type StudyLanguage,
} from '../shared/study-utils.ts';
import type {
  DocumentPageRecord,
  DocumentSummary,
  QuizQuestionRecord,
  UserProfile,
} from '../types.ts';

interface UploadViewProps {
  user: UserProfile | null;
  concurrencyLimit: number;
  maxPdfMb?: number;
  incompleteDocs: DocumentSummary[];
  onSignIn: () => void;
  onRefreshLibrary: () => void;
  onStartTest: (docId: number) => void;
  onSaveNote: (payload: {
    documentId: number;
    title: string;
    subject: string;
    studentClass: number;
    board: BoardType;
    content: string;
    contentHi: string;
  }) => Promise<void>;
}

const SUBJECT_OPTIONS = [
  'Science',
  'Mathematics',
  'Hindi',
  'English',
  'Social Science',
  'Physics',
  'Chemistry',
  'Biology',
  'Computer Science',
  'Accountancy',
  'Economics',
];

type PageProgressStatus = 'pending' | 'processing' | 'completed' | 'failed';

export function UploadView({
  user,
  concurrencyLimit,
  maxPdfMb = 40,
  incompleteDocs,
  onSignIn,
  onRefreshLibrary,
  onStartTest,
  onSaveNote,
}: UploadViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<'file' | 'text'>('file');
  const [title, setTitle] = useState('');
  const [studentClass, setStudentClass] = useState<number>(user?.studentClass ?? 10);
  const [board, setBoard] = useState<BoardType>(user?.board ?? 'MP Board');
  const [subject, setSubject] = useState('Science');
  const [language, setLanguage] = useState<StudyLanguage>(user?.preferredLang ?? 'bilingual');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [pastedText, setPastedText] = useState('');

  const [isProcessing, setIsProcessing] = useState(false);
  const [activeDoc, setActiveDoc] = useState<DocumentSummary | null>(null);
  const [pageStatuses, setPageStatuses] = useState<Record<number, PageProgressStatus>>({});
  const [livePages, setLivePages] = useState<DocumentPageRecord[]>([]);
  const [liveQuestions, setLiveQuestions] = useState<QuizQuestionRecord[]>([]);
  const [resumeBanner, setResumeBanner] = useState<string | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [progressNote, setProgressNote] = useState<string>('');
  const [displayLang, setDisplayLang] = useState<StudyLanguage>('bilingual');
  const [isDragging, setIsDragging] = useState(false);

  const safeConcurrency = Math.max(1, Math.min(4, concurrencyLimit || 2));

  function handleFileChange(files: FileList | null) {
    if (!files || files.length === 0) return;
    const arr = Array.from(files);
    const maxBytes = maxPdfMb * 1024 * 1024;
    const oversized = arr.find((f) => f.size > maxBytes);
    if (oversized) {
      setErrorMsg(
        `"${oversized.name}" exceeds the ${maxPdfMb} MB upload limit. Please compress or split the file first.`,
      );
      return;
    }
    setSelectedFiles(arr);
    setErrorMsg(null);
    if (!title.trim() && arr[0]) {
      setTitle(arr[0].name.replace(/\.(pdf|png|jpe?g|webp)$/i, '').replace(/[_-]+/g, ' '));
    }
  }

  async function processSinglePage(docId: number, payload: PreparedPagePayload) {
    setPageStatuses((prev) => ({ ...prev, [payload.pageNumber]: 'processing' }));
    const res = await authFetch(`/api/documents/${docId}/pages`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    if (!res.ok) {
      setPageStatuses((prev) => ({ ...prev, [payload.pageNumber]: 'failed' }));
      throw new Error(data.error || `Page ${payload.pageNumber} failed to process.`);
    }

    setPageStatuses((prev) => ({ ...prev, [payload.pageNumber]: 'completed' }));
    if (data.document) {
      setActiveDoc(data.document);
    }
    if (data.fallbackNotice) {
      setFallbackNotice(data.fallbackNotice);
    }
    if (data.page) {
      setLivePages((prev) => {
        const filtered = prev.filter((p) => p.pageNumber !== data.page.pageNumber);
        return [...filtered, data.page].sort((a, b) => a.pageNumber - b.pageNumber);
      });
    }
    if (Array.isArray(data.addedQuestions) && data.addedQuestions.length > 0) {
      setLiveQuestions((prev) => {
        const existingIds = new Set(prev.map((q) => q.id));
        const additions = data.addedQuestions.filter((q: QuizQuestionRecord) => !existingIds.has(q.id));
        return [...prev, ...additions];
      });
    }
  }

  async function startUpload(resumeExistingDoc?: DocumentSummary) {
    if (!user) {
      onSignIn();
      return;
    }
    setErrorMsg(null);
    setFallbackNotice(null);
    setResumeBanner(null);

    if (mode === 'text' && !resumeExistingDoc) {
      if (!pastedText.trim()) {
        setErrorMsg('Please paste your study notes before processing.');
        return;
      }
      setIsProcessing(true);
      setProgressNote('Creating study chapter and splitting notes into pages...');
      try {
        const chunks = splitTextIntoPages(pastedText.trim(), 1800);
        const docTitle = title.trim() || `${subject} Notes (Class ${studentClass})`;
        const createRes = await authFetch('/api/documents', {
          method: 'POST',
          body: JSON.stringify({
            title: docTitle,
            fileName: `${docTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.txt`,
            fileFingerprint: `text:${docTitle.length}:${pastedText.length}`,
            studentClass,
            board,
            subject,
            language,
            totalPages: chunks.length,
          }),
        });
        const created = await createRes.json();
        if (!createRes.ok) {
          throw new Error(created.error || 'Could not start study session.');
        }

        const doc: DocumentSummary = created.document;
        setActiveDoc(doc);
        const initialStatuses: Record<number, PageProgressStatus> = {};
        chunks.forEach((_, i) => {
          initialStatuses[i + 1] = 'pending';
        });
        setPageStatuses(initialStatuses);
        setLivePages([]);
        setLiveQuestions([]);

        await runWithConcurrency(chunks, safeConcurrency, async (textChunk, idx) => {
          const pageNumber = idx + 1;
          setProgressNote(`Processing section ${pageNumber} of ${chunks.length} (parallel limit ${safeConcurrency})...`);
          await processSinglePage(doc.id, {
            pageNumber,
            pageHash: `txt-${pageNumber}-${textChunk.length}`,
            imageBase64: '',
            imageMimeType: 'image/jpeg',
            extractedText: textChunk,
          });
        });

        setProgressNote('All sections processed and ready to revise.');
        onRefreshLibrary();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Processing failed. You can retry safely.');
      } finally {
        setIsProcessing(false);
      }
      return;
    }

    if (selectedFiles.length === 0) {
      setErrorMsg(
        resumeExistingDoc
          ? `Select "${resumeExistingDoc.fileName}" below to resume only the remaining pages.`
          : 'Please choose a PDF document or scanned note images (JPG/PNG/WebP).',
      );
      return;
    }

    const firstFile = selectedFiles[0];
    const isPdf = firstFile.type === 'application/pdf' || firstFile.name.toLowerCase().endsWith('.pdf');

    setIsProcessing(true);
    try {
      let totalPages = selectedFiles.length;
      let pdfProxy: Awaited<ReturnType<typeof loadPdfDocument>> | null = null;

      if (isPdf) {
        setProgressNote('Reading PDF structure in your browser...');
        pdfProxy = await loadPdfDocument(firstFile);
        totalPages = Math.min(80, pdfProxy.numPages);
      }

      const fileFingerprint = resumeExistingDoc?.fileFingerprint
        ? resumeExistingDoc.fileFingerprint
        : await computeFileFingerprint(firstFile);

      const docTitle =
        title.trim() ||
        resumeExistingDoc?.title ||
        firstFile.name.replace(/\.(pdf|png|jpe?g|webp)$/i, '');

      const createRes = await authFetch('/api/documents', {
        method: 'POST',
        body: JSON.stringify({
          title: docTitle,
          fileName: firstFile.name,
          fileFingerprint,
          studentClass: resumeExistingDoc?.studentClass ?? studentClass,
          board: resumeExistingDoc?.board ?? board,
          subject: resumeExistingDoc?.subject ?? subject,
          language: resumeExistingDoc?.language ?? language,
          totalPages,
        }),
      });

      const initData = await createRes.json();
      if (!createRes.ok) {
        throw new Error(initData.error || 'Could not initialize upload session.');
      }

      const doc: DocumentSummary = initData.document;
      const resumePlan: {
        completedPages: number[];
        pagesToProcess: number[];
        failedPages: number[];
      } = initData.resumePlan;

      setActiveDoc(doc);

      if (initData.resumed && resumePlan.completedPages.length > 0) {
        setResumeBanner(
          `Recovered interrupted upload: skipped ${resumePlan.completedPages.length} already-completed page(s) and resuming ${resumePlan.pagesToProcess.length} remaining page(s).`,
        );
        const detailRes = await authFetch(`/api/documents/${doc.id}`);
        if (detailRes.ok) {
          const detail = await detailRes.json();
          setLivePages(detail.pages ?? []);
          setLiveQuestions(detail.questions ?? []);
        }
      } else {
        setLivePages([]);
        setLiveQuestions([]);
      }

      const statuses: Record<number, PageProgressStatus> = {};
      for (let p = 1; p <= totalPages; p += 1) {
        statuses[p] = resumePlan.completedPages.includes(p) ? 'completed' : 'pending';
      }
      setPageStatuses(statuses);

      const pagesQueue = resumePlan.pagesToProcess.filter((p) => p <= totalPages);
      if (pagesQueue.length === 0) {
        setProgressNote('All pages are already processed and saved.');
        onRefreshLibrary();
        return;
      }

      // Bounded parallel processing: render and upload immediately page by page
      const outcome = await runWithConcurrency(pagesQueue, safeConcurrency, async (pageNumber) => {
        setProgressNote(
          `Uploading & analyzing page ${pageNumber} of ${totalPages} (max ${safeConcurrency} parallel)...`,
        );
        const payload = pdfProxy
          ? await renderPdfPage(pdfProxy, pageNumber)
          : await compressImageFile(selectedFiles[pageNumber - 1], pageNumber);
        await processSinglePage(doc.id, payload);
      });

      const failedCount = outcome.results.filter((r) => r.status === 'rejected').length;
      if (failedCount > 0) {
        setErrorMsg(
          `${failedCount} page(s) could not be completed. Completed pages are saved—re-upload the same file or click Retry to recover.`,
        );
      } else {
        setProgressNote('Processing complete. Summaries and MCQs are ready.');
      }
      onRefreshLibrary();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Upload interrupted. Completed pages remain safely saved for resume.',
      );
    } finally {
      setIsProcessing(false);
    }
  }

  const completedCount = Object.values(pageStatuses).filter((s) => s === 'completed').length;
  const totalTracked = Object.keys(pageStatuses).length;
  const percent = totalTracked === 0 ? 0 : Math.round((completedCount / totalTracked) * 100);

  return (
    <div className="space-y-8 pb-20 sn-enter">
      <div className="rounded-3xl bg-white bg-tech-grid border border-[#D2E1DD] p-6 sm:p-8 shadow-[var(--shadow-card)] flex flex-col sm:flex-row sm:items-end justify-between gap-5">
        <div className="space-y-1.5 max-w-2xl">
          <p className="text-xs font-mono font-medium text-[#0D7366]">
            Browser PDF Rasterizer · Parallel Limit {safeConcurrency}
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[#0C2321]">
            Upload PDF or Scanned Notes
          </h1>
          <p className="text-sm text-[#46615E] leading-relaxed">
            Every page uploads and analyzes immediately in bounded parallel batches. Summaries and
            four-option MCQs appear below live as each page completes.
          </p>
        </div>
        <div className="inline-flex p-1 bg-[#EAF3F1] rounded-xl border border-[#D2E1DD] self-start shrink-0">
          <button
            type="button"
            onClick={() => setMode('file')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              mode === 'file' ? 'bg-white text-[#0C2321] shadow-xs' : 'text-[#46615E] hover:text-[#0C2321]'
            }`}
          >
            PDF / Scanned Images
          </button>
          <button
            type="button"
            onClick={() => setMode('text')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              mode === 'text' ? 'bg-white text-[#0C2321] shadow-xs' : 'text-[#46615E] hover:text-[#0C2321]'
            }`}
          >
            Paste Notes Text
          </button>
        </div>
      </div>

      {/* Interrupted upload recovery alert */}
      {incompleteDocs.length > 0 && !isProcessing && (
        <div className="bg-[#ECF5F3] border border-[#0D7366]/30 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-[#0F2927] flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-[#0D7366]" />
              Interrupted upload available to resume
            </p>
            <p className="text-xs text-[#4A6562]">
              {incompleteDocs[0].title} — {incompleteDocs[0].processedPages}/{incompleteDocs[0].totalPages} pages saved. Select{' '}
              <span className="font-mono">{incompleteDocs[0].fileName}</span> and click Resume to continue without re-uploading finished pages.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setTitle(incompleteDocs[0].title);
              setStudentClass(incompleteDocs[0].studentClass);
              setBoard(incompleteDocs[0].board);
              setSubject(incompleteDocs[0].subject);
              setLanguage(incompleteDocs[0].language);
              fileInputRef.current?.click();
            }}
            className="px-4 py-2 text-xs font-medium text-white bg-[#0D7366] hover:bg-[#0A5C52] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            Select File to Resume
          </button>
        </div>
      )}

      {/* Upload Form */}
      <div className="sn-card rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="space-y-1.5 sm:col-span-2">
            <span className="text-xs font-medium text-[#4A6562]">Chapter Title</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Light — Reflection and Refraction"
              className="w-full px-3.5 py-2.5 text-sm bg-[#F6FAF9] border border-[#D5E4E0] rounded-lg focus:outline-none focus:border-[#0D7366]"
            />
          </label>
          <label className="space-y-1.5">
            <span className="text-xs font-medium text-[#4A6562]">Class</span>
            <select
              value={studentClass}
              onChange={(e) => setStudentClass(Number(e.target.value))}
              className="w-full px-3 py-2.5 text-sm bg-[#F6FAF9] border border-[#D5E4E0] rounded-lg focus:outline-none focus:border-[#0D7366]"
            >
              {Array.from({ length: 12 }, (_, idx) => idx + 1).map((cls) => (
                <option key={cls} value={cls}>
                  Class {cls}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1.5">
            <span className="text-xs font-medium text-[#4A6562]">Board</span>
            <select
              value={board}
              onChange={(e) => setBoard(e.target.value as BoardType)}
              className="w-full px-3 py-2.5 text-sm bg-[#F6FAF9] border border-[#D5E4E0] rounded-lg focus:outline-none focus:border-[#0D7366]"
            >
              {ALLOWED_BOARDS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1.5 sm:col-span-2">
            <span className="text-xs font-medium text-[#4A6562]">Subject</span>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full px-3 py-2.5 text-sm bg-[#F6FAF9] border border-[#D5E4E0] rounded-lg focus:outline-none focus:border-[#0D7366]"
            >
              {SUBJECT_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1.5 sm:col-span-2">
            <span className="text-xs font-medium text-[#4A6562]">Notes &amp; Quiz Language</span>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as StudyLanguage)}
              className="w-full px-3 py-2.5 text-sm bg-[#F6FAF9] border border-[#D5E4E0] rounded-lg focus:outline-none focus:border-[#0D7366]"
            >
              {STUDY_LANGUAGES.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label} ({opt.nativeLabel})
                </option>
              ))}
            </select>
          </label>
        </div>

        {mode === 'file' ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFileChange(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`rounded-2xl border-2 border-dashed p-10 text-center transition-all cursor-pointer ${
              isDragging
                ? 'border-[#0D7366] bg-[#E2F2EE] scale-[1.005]'
                : selectedFiles.length > 0
                  ? 'border-[#059669]/60 bg-[#F2FBF8]'
                  : 'border-[#B8D1CA] hover:border-[#0D7366] bg-[#F6FAF9]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,image/png,image/jpeg,image/webp"
              multiple
              onChange={(e) => handleFileChange(e.target.files)}
              className="hidden"
            />
            <div className="w-12 h-12 rounded-2xl bg-[#0B2825] text-[#6EE7B7] flex items-center justify-center mx-auto mb-3.5 shadow-sm">
              <UploadCloud className="w-6 h-6" />
            </div>
            <p className="text-sm sm:text-base font-semibold text-[#0C2321]">
              {selectedFiles.length > 0
                ? `${selectedFiles.length} file(s) ready: ${selectedFiles.map((f) => f.name).join(', ')}`
                : 'Drop a chapter PDF or scanned note photos here'}
            </p>
            <p className="mt-1.5 text-xs text-[#46615E]">
              Click to browse · Up to 80 pages (max {maxPdfMb} MB) · PDF, JPG, PNG, WebP · 9 study languages
            </p>
          </div>
        ) : (
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#4A6562]">
              Paste Textbook Excerpt or Handwritten Notes (English or Hindi)
            </span>
            <textarea
              rows={7}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="Paste Hindi or English notes here. Works seamlessly with Gemini OCR/AI and the deterministic local fallback."
              className="w-full px-3.5 py-3 text-sm bg-[#F6FAF9] border border-[#D5E4E0] rounded-lg focus:outline-none focus:border-[#0D7366] leading-relaxed"
            />
          </label>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#FFF1F2] border border-[#FECDD3] text-sm text-[#9F1239]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {resumeBanner && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#ECF5F3] border border-[#0D7366]/30 text-sm text-[#0F2927]">
            <RotateCcw className="w-4 h-4 shrink-0 mt-0.5 text-[#0D7366]" />
            <span>{resumeBanner}</span>
          </div>
        )}

        {fallbackNotice && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{fallbackNotice}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <p className="text-xs text-[#4A6562]">
            Interrupted uploads skip already-saved pages automatically.
          </p>
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => startUpload()}
            className="sn-btn-primary inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold rounded-xl cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {isProcessing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Processing Pages...</span>
              </>
            ) : (
              <>
                <FileText className="w-4 h-4" />
                <span>{user ? 'Start Page-by-Page Processing' : 'Sign In & Process Notes'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Live Processing Progress Bar & Page Status Grid */}
      {totalTracked > 0 && (
        <section className="sn-card rounded-2xl p-6 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-[#0C2321]">
                {activeDoc?.title || 'Processing Progress'}
              </h2>
              <p className="text-xs text-[#46615E] mt-0.5">{progressNote}</p>
            </div>
            <div className="flex items-center gap-4">
              <span className="font-mono text-sm font-semibold text-[#0D7366] tabular-nums">
                {completedCount} / {totalTracked} pages ({percent}%)
              </span>
              {activeDoc && liveQuestions.length > 0 && (
                <button
                  type="button"
                  onClick={() => onStartTest(activeDoc.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#059669] hover:bg-[#047857] rounded-xl cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Take Test ({liveQuestions.length} MCQs)</span>
                </button>
              )}
            </div>
          </div>

          <div className="w-full h-3 bg-[#EAF3F1] rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#0D7366] to-[#10B981] transition-all duration-300 rounded-full"
              style={{ width: `${percent}%` }}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {Object.entries(pageStatuses)
              .sort(([a], [b]) => Number(a) - Number(b))
              .map(([pageNum, status]) => (
                <div
                  key={pageNum}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono border ${
                    status === 'completed'
                      ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                      : status === 'processing'
                        ? 'bg-[#ECF5F3] border-[#0D7366] text-[#0D7366]'
                        : status === 'failed'
                          ? 'bg-[#FFF1F2] border-[#FECDD3] text-[#9F1239]'
                          : 'bg-[#F6FAF9] border-[#D5E4E0] text-[#4A6562]'
                  }`}
                >
                  {status === 'completed' && <CheckCircle2 className="w-3.5 h-3.5" />}
                  {status === 'processing' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {status === 'failed' && <AlertCircle className="w-3.5 h-3.5" />}
                  {status === 'pending' && <ImageIcon className="w-3.5 h-3.5 opacity-60" />}
                  <span>
                    P{pageNum} · {status}
                  </span>
                </div>
              ))}
          </div>
        </section>
      )}

      {/* Immediate Incremental Notes & Quizzes Output */}
      {livePages.length > 0 && (
        <section className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold text-[#0F2927]">
              Ready Immediately: Summaries &amp; Generated MCQs
            </h2>
            <div className="inline-flex p-1 bg-[#ECF5F3] rounded-lg border border-[#D5E4E0]">
              {(
                [
                  { id: 'bilingual', label: 'Both' },
                  { id: activeDoc?.language && activeDoc.language !== 'en' && activeDoc.language !== 'bilingual' ? activeDoc.language : 'hi', label: getLanguageMeta(activeDoc?.language && activeDoc.language !== 'en' && activeDoc.language !== 'bilingual' ? activeDoc.language : 'hi').nativeLabel },
                  { id: 'en', label: 'English' },
                ] as Array<{ id: StudyLanguage; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDisplayLang(opt.id)}
                  className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                    displayLang === opt.id ? 'bg-white text-[#0F2927]' : 'text-[#4A6562]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            {livePages.map((pg) => (
              <article
                key={pg.pageNumber}
                className="bg-white border border-[#D5E4E0] rounded-xl p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#ECF5F3]">
                  <div className="space-y-0.5">
                    <p className="text-xs text-[#4A6562]">
                      Page {pg.pageNumber} · {pg.topic} · Source: {pg.providerUsed || 'ai'}
                    </p>
                    <h3 className="text-base font-semibold text-[#0F2927]">{pg.topic}</h3>
                  </div>
                  {activeDoc && (
                    <button
                      type="button"
                      onClick={() =>
                        onSaveNote({
                          documentId: activeDoc.id,
                          title: `${activeDoc.title} — Page ${pg.pageNumber}: ${pg.topic}`,
                          subject: activeDoc.subject,
                          studentClass: activeDoc.studentClass,
                          board: activeDoc.board,
                          content: pg.summary || pg.ocrText,
                          contentHi: pg.summaryHi || pg.ocrTextHi,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0D7366] bg-[#ECF5F3] hover:bg-[#D1EDE6] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      <span>Save Note</span>
                    </button>
                  )}
                </div>

                {(displayLang === 'bilingual' || displayLang === 'en') && pg.summary && (
                  <p className="text-sm leading-relaxed text-[#0F2927]">{pg.summary}</p>
                )}
                {displayLang !== 'en' && pg.summaryHi && (
                  <p
                    dir={isRtlLanguage(activeDoc?.language) ? 'rtl' : 'ltr'}
                    className={`text-sm leading-relaxed text-[#2D4F4B] bg-[#F6FAF9] p-3.5 rounded-lg border border-[#ECF5F3] ${
                      isRtlLanguage(activeDoc?.language) ? 'text-right' : ''
                    }`}
                  >
                    {pg.summaryHi}
                  </p>
                )}
                {pg.ocrText && (
                  <details className="text-xs text-[#4A6562]">
                    <summary className="cursor-pointer font-medium text-[#0D7366] hover:underline">
                      View extracted OCR text
                    </summary>
                    <p className="mt-2 whitespace-pre-line leading-relaxed text-[#35524F]">
                      {pg.ocrText}
                    </p>
                    {pg.ocrTextHi && (
                      <p
                        dir={isRtlLanguage(activeDoc?.language) ? 'rtl' : 'ltr'}
                        className={`mt-2 whitespace-pre-line leading-relaxed text-[#35524F] ${
                          isRtlLanguage(activeDoc?.language) ? 'text-right' : ''
                        }`}
                      >
                        {pg.ocrTextHi}
                      </p>
                    )}
                  </details>
                )}
              </article>
            ))}
          </div>

          {liveQuestions.length > 0 && (
            <div className="bg-white border border-[#D5E4E0] rounded-xl p-6 space-y-4">
              <h3 className="text-lg font-semibold text-[#0F2927]">
                Topic-Wise MCQs Ready ({liveQuestions.length})
              </h3>
              <div className="divide-y divide-[#ECF5F3]">
                {liveQuestions.slice(0, 6).map((q, idx) => (
                  <div key={q.id} className="py-4 first:pt-0 last:pb-0 space-y-1.5">
                    <p className="text-xs text-[#4A6562]">
                      Q{idx + 1} · {q.topic} · {q.marks} mark{q.marks > 1 ? 's' : ''}
                    </p>
                    <p className="text-sm font-medium text-[#0F2927]">{q.question}</p>
                    {q.questionHi && displayLang !== 'en' && (
                      <p
                        dir={isRtlLanguage(activeDoc?.language) ? 'rtl' : 'ltr'}
                        className={`text-sm text-[#4A6562] ${
                          isRtlLanguage(activeDoc?.language) ? 'text-right' : ''
                        }`}
                      >
                        {q.questionHi}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function splitTextIntoPages(text: string, maxChars: number): string[] {
  const paragraphs = text.split(/\n{2,}/);
  const pages: string[] = [];
  let current = '';

  for (const para of paragraphs) {
    if ((current + '\n\n' + para).length > maxChars && current.trim()) {
      pages.push(current.trim());
      current = para;
    } else {
      current = current ? `${current}\n\n${para}` : para;
    }
  }
  if (current.trim()) {
    pages.push(current.trim());
  }
  return pages.length > 0 ? pages : [text];
}
