import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Mail,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  XCircle,
  Award,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { useFullscreen } from '../hooks/useFullscreen.ts';
import {
  STUDY_LANGUAGES,
  formatDuration,
  isRtlLanguage,
  type ScoredTestResult,
  type StudyLanguage,
} from '../shared/study-utils.ts';
import type {
  DocumentDetail,
  DocumentSummary,
  QuizQuestionRecord,
  SamplePackSummary,
  TestAttemptSummary,
  UserProfile,
} from '../types.ts';

interface TestViewProps {
  user: UserProfile | null;
  documents: DocumentSummary[];
  samples: SamplePackSummary[];
  attempts: TestAttemptSummary[];
  initialDocId?: number | null;
  initialTopic?: string;
  onSignIn: () => void;
  onImportSample: (slug: string) => void;
  onAttemptSaved: () => void;
  onToast: (msg: string) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export function TestView({
  user,
  documents,
  samples,
  attempts,
  initialDocId,
  initialTopic,
  onSignIn,
  onImportSample,
  onAttemptSaved,
  onToast,
}: TestViewProps) {
  const [selectedDocId, setSelectedDocId] = useState<number | null>(initialDocId ?? null);
  const [docDetail, setDocDetail] = useState<DocumentDetail | null>(null);
  const [selectedTopic, setSelectedTopic] = useState<string>(initialTopic || 'All Topics');
  const [durationMinutes, setDurationMinutes] = useState<number>(10);
  const [lang, setLang] = useState<StudyLanguage>(user?.preferredLang ?? 'bilingual');
  const [sendEmailReport, setSendEmailReport] = useState<boolean>(user?.autoEmailResults ?? false);

  // Active exam state
  const [examPhase, setExamPhase] = useState<'setup' | 'active' | 'results'>('setup');
  const [activeQuestions, setActiveQuestions] = useState<QuizQuestionRecord[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number | null>>({});
  const [remainingSeconds, setRemainingSeconds] = useState(600);
  const [startedAt, setStartedAt] = useState<number>(0);
  const [submitting, setSubmitting] = useState(false);

  // Graded review state
  const [gradedResult, setGradedResult] = useState<ScoredTestResult | null>(null);
  const [reviewQuestions, setReviewQuestions] = useState<QuizQuestionRecord[]>([]);
  const [emailStatus, setEmailStatus] = useState<{
    status: 'sent' | 'logged' | 'failed';
    provider: string;
    message: string;
  } | null>(null);
  const timerRef = useRef<number | null>(null);
  const examContainerRef = useRef<HTMLDivElement>(null);
  const { isFullscreen, toggle: toggleFullscreen, exit: exitFullscreen } = useFullscreen(examContainerRef);

  useEffect(() => {
    if (user) {
      setSendEmailReport(user.autoEmailResults);
    }
  }, [user]);

  useEffect(() => {
    if (initialDocId) {
      setSelectedDocId(initialDocId);
      setSelectedTopic(initialTopic || 'All Topics');
      setExamPhase('setup');
    } else if (!selectedDocId && documents.length > 0) {
      const firstWithQuiz = documents.find((d) => (d.questionCount ?? 0) > 0) ?? documents[0];
      setSelectedDocId(firstWithQuiz.id);
    }
  }, [initialDocId, initialTopic, documents, selectedDocId]);

  useEffect(() => {
    if (!user || !selectedDocId) {
      setDocDetail(null);
      return;
    }
    let cancelled = false;
    authFetch(`/api/documents/${selectedDocId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled) setDocDetail(data);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedDocId, user]);

  const submitRef = useRef<() => Promise<void>>(async () => {});
  useEffect(() => {
    submitRef.current = submitExam;
  });

  // Live countdown timer with auto-submit
  useEffect(() => {
    if (examPhase !== 'active') return;
    timerRef.current = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          if (timerRef.current) window.clearInterval(timerRef.current);
          void submitRef.current();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [examPhase]);

  function startExam() {
    if (!docDetail) return;
    const pool =
      selectedTopic === 'All Topics'
        ? docDetail.questions
        : docDetail.questions.filter((q) => q.topic === selectedTopic);
    if (pool.length === 0) {
      onToast('No MCQs available for this topic yet.');
      return;
    }
    const initAnswers: Record<number, number | null> = {};
    for (const q of pool) {
      initAnswers[q.id] = null;
    }
    setActiveQuestions(pool);
    setAnswers(initAnswers);
    setCurrentIdx(0);
    setRemainingSeconds(durationMinutes * 60);
    setStartedAt(Date.now());
    setGradedResult(null);
    setEmailStatus(null);
    setExamPhase('active');
  }

  async function submitExam() {
    if (!docDetail || submitting) return;
    if (timerRef.current) window.clearInterval(timerRef.current);
    setSubmitting(true);
    try {
      const timeSpent = Math.min(
        durationMinutes * 60,
        Math.max(1, Math.round((Date.now() - startedAt) / 1000)),
      );
      const res = await authFetch(`/api/documents/${docDetail.document.id}/tests/submit`, {
        method: 'POST',
        body: JSON.stringify({
          topic: selectedTopic,
          durationSeconds: durationMinutes * 60,
          timeSpentSeconds: timeSpent,
          sendEmailReport,
          answers: activeQuestions.map((q) => ({
            questionId: q.id,
            selectedIndex: answers[q.id] ?? null,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not submit test.');
      if (isFullscreen) {
        await exitFullscreen();
      }
      setGradedResult(data.result);
      setReviewQuestions(data.reviewQuestions ?? activeQuestions);
      setEmailStatus(data.emailStatus ?? null);
      setExamPhase('results');
      onAttemptSaved();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to grade test.');
    } finally {
      setSubmitting(false);
    }
  }

  if (!user) {
    return (
      <div className="space-y-8 pb-20 sn-enter">
        <div className="sn-card bg-tech-grid rounded-3xl p-10 sm:p-12 text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-[#0B2825] text-[#6EE7B7] flex items-center justify-center mx-auto shadow-sm">
            <Clock className="w-7 h-7" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#0C2321]">Timed Practice Tests</h1>
          <p className="text-sm text-[#46615E] max-w-md mx-auto leading-relaxed">
            Sign in to take topic-wise four-option MCQ tests in full-screen mode, earn marks with
            explanations, and receive scorecards by email.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="sn-btn-primary px-6 py-3 text-sm font-semibold rounded-xl cursor-pointer"
          >
            Sign In with Google
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {samples.map((pack) => (
            <div
              key={pack.slug}
              className="bg-white border border-[#D5E4E0] rounded-xl p-5 flex flex-col justify-between space-y-4"
            >
              <div>
                <p className="text-xs text-[#4A6562]">
                  Class {pack.studentClass} · {pack.board} · {pack.subject}
                </p>
                <h3 className="mt-1 text-base font-semibold text-[#0F2927]">{pack.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => onImportSample(pack.slug)}
                className="w-full py-2 text-xs font-medium text-[#0D7366] bg-[#ECF5F3] hover:bg-[#D1EDE6] rounded-lg cursor-pointer"
              >
                Sign In &amp; Practice ({pack.mcqCount} MCQs)
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Active timed exam view
  if (examPhase === 'active' && activeQuestions[currentIdx]) {
    const q = activeQuestions[currentIdx];
    const selected = answers[q.id];
    const answeredCount = Object.values(answers).filter((v) => v !== null).length;

    const rtl = isRtlLanguage(lang) || isRtlLanguage(docDetail?.document.language);
    const progressPercent = Math.round(((currentIdx + 1) / Math.max(1, activeQuestions.length)) * 100);

    return (
      <div
        ref={examContainerRef}
        className={
          isFullscreen
            ? 'fixed inset-0 z-50 bg-[#0B2825]/96 bg-tech-grid-dark overflow-y-auto p-4 sm:p-8'
            : ''
        }
      >
      <div className="max-w-3xl mx-auto space-y-5 pb-16 sn-enter">
        <div className="rounded-2xl bg-[#0B2825] bg-tech-grid-dark text-white overflow-hidden shadow-[var(--shadow-elevated)] border border-white/10">
          <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs text-[#B7DDD3] truncate">
                {docDetail?.document.title} · {selectedTopic}
              </p>
              <p className="text-sm font-semibold tabular-nums mt-0.5">
                Question {currentIdx + 1} of {activeQuestions.length} · {answeredCount} answered
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={toggleFullscreen}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-white/10 hover:bg-white/20 rounded-xl cursor-pointer whitespace-nowrap transition-colors"
              >
                {isFullscreen ? (
                  <>
                    <Minimize2 className="w-3.5 h-3.5" />
                    <span>Exit Full Screen</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Full Screen</span>
                  </>
                )}
              </button>
              <div
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl font-mono text-sm font-semibold tabular-nums ${
                  remainingSeconds < 60
                    ? 'bg-[#BE123C] text-white'
                    : 'bg-[#10B981]/20 text-[#6EE7B7] border border-[#10B981]/30'
                }`}
              >
                <Clock className="w-4 h-4" />
                <span>{formatDuration(remainingSeconds)}</span>
              </div>
            </div>
          </div>
          <div className="h-1 w-full bg-white/10">
            <div
              className="h-full bg-gradient-to-r from-[#34D399] to-[#10B981] transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* Question Jump Palette */}
        <div className="flex flex-wrap gap-1.5">
          {activeQuestions.map((item, idx) => {
            const isAnswered = answers[item.id] !== null && answers[item.id] !== undefined;
            const isCurrent = idx === currentIdx;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setCurrentIdx(idx)}
                className={`w-9 h-9 rounded-lg text-xs font-mono font-medium cursor-pointer border tabular-nums ${
                  isCurrent
                    ? 'bg-[#0D7366] text-white border-[#0D7366]'
                    : isAnswered
                      ? 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]'
                      : 'bg-white text-[#4A6562] border-[#D5E4E0]'
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>

        {/* Question Card */}
        <div className="bg-white border border-[#D5E4E0] rounded-xl p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <p className="text-xs text-[#4A6562]">
              {q.topic} · {q.marks} mark{q.marks > 1 ? 's' : ''}
            </p>
            {(lang === 'bilingual' || lang === 'en') && (
              <h2 className="text-lg sm:text-xl font-semibold text-[#0F2927] leading-snug">
                {q.question}
              </h2>
            )}
            {lang !== 'en' && q.questionHi && (
              <p
                dir={rtl ? 'rtl' : 'ltr'}
                className={`text-base text-[#2D4F4B] leading-snug ${rtl ? 'text-right' : ''}`}
              >
                {q.questionHi}
              </p>
            )}
          </div>

          <div className="space-y-3">
            {q.options.slice(0, 4).map((opt, optIdx) => {
              const active = selected === optIdx;
              const optHi = q.optionsHi[optIdx];
              return (
                <button
                  key={optIdx}
                  type="button"
                  onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                  className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer flex items-start gap-3 ${
                    active
                      ? 'bg-[#ECF5F3] border-[#0D7366] text-[#0F2927]'
                      : 'bg-[#F6FAF9] border-[#D5E4E0] text-[#0F2927] hover:border-[#9BB8B2]'
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-md flex items-center justify-center text-xs font-mono font-semibold shrink-0 ${
                      active ? 'bg-[#0D7366] text-white' : 'bg-white border border-[#D5E4E0] text-[#4A6562]'
                    }`}
                  >
                    {OPTION_LETTERS[optIdx]}
                  </span>
                  <div className="space-y-0.5 pt-0.5 w-full">
                    {(lang === 'bilingual' || lang === 'en') && (
                      <p className="text-sm font-medium">{opt}</p>
                    )}
                    {lang !== 'en' && optHi && optHi !== opt && (
                      <p
                        dir={rtl ? 'rtl' : 'ltr'}
                        className={`text-xs text-[#4A6562] ${rtl ? 'text-right' : ''}`}
                      >
                        {optHi}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#ECF5F3]">
            <button
              type="button"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              className="px-4 py-2 text-sm font-medium text-[#0F2927] bg-[#ECF5F3] hover:bg-[#D1EDE6] rounded-lg cursor-pointer disabled:opacity-40"
            >
              Previous
            </button>
            <div className="flex items-center gap-3">
              {currentIdx < activeQuestions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIdx((i) => Math.min(activeQuestions.length - 1, i + 1))}
                  className="px-5 py-2 text-sm font-medium text-white bg-[#0D7366] hover:bg-[#0A5C52] rounded-lg cursor-pointer"
                >
                  Next Question
                </button>
              ) : null}
              <button
                type="button"
                disabled={submitting}
                onClick={submitExam}
                className="px-5 py-2 text-sm font-medium text-white bg-[#059669] hover:bg-[#047857] rounded-lg cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Grading...' : 'Submit Test'}
              </button>
            </div>
          </div>
        </div>
      </div>
      </div>
    );
  }

  // Results & explanations view
  if (examPhase === 'results' && gradedResult) {
    const ringRadius = 42;
    const ringCirc = 2 * Math.PI * ringRadius;
    const ringOffset = ringCirc - (Math.min(100, Math.max(0, gradedResult.percentage)) / 100) * ringCirc;

    return (
      <div className="max-w-3xl mx-auto space-y-6 pb-20 sn-enter">
        <div className="rounded-3xl overflow-hidden shadow-[var(--shadow-elevated)] border border-[#D2E1DD] bg-white">
          <div className="bg-[#0B2825] bg-tech-grid-dark text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="space-y-2">
              <p className="text-xs font-mono font-medium text-[#6EE7B7] inline-flex items-center gap-1.5">
                <Award className="w-4 h-4" />
                Test Complete
              </p>
              <h1 className="text-2xl sm:text-3xl font-semibold leading-tight">
                {docDetail?.document.title}
              </h1>
              <p className="text-xs text-[#B7DDD3]">
                Topic: {selectedTopic} · {gradedResult.correctCount}/{gradedResult.totalQuestions} correct · {gradedResult.wrongCount} wrong
              </p>
            </div>

            {/* Crisp inline SVG circular accuracy ring */}
            <div className="relative w-28 h-28 shrink-0 self-start sm:self-center">
              <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90" aria-hidden="true">
                <circle cx="50" cy="50" r={ringRadius} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="8" />
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke="#34D399"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringOffset}
                  className="transition-all duration-700"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono text-2xl font-bold tabular-nums leading-none">
                  {gradedResult.percentage}%
                </span>
                <span className="text-[11px] font-mono text-[#B7DDD3] tabular-nums mt-1">
                  {gradedResult.score}/{gradedResult.maxScore}
                </span>
              </div>
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {gradedResult.topicBreakdown.map((t) => (
                <div key={t.topic} className="p-4 rounded-xl bg-[#F3F7F6] border border-[#D2E1DD] space-y-2">
                  <p className="text-xs font-medium text-[#46615E] truncate">{t.topic}</p>
                  <div className="flex items-baseline justify-between font-mono tabular-nums">
                    <span className="text-base font-semibold text-[#0C2321]">{t.accuracyPercent}%</span>
                    <span className="text-xs text-[#46615E]">{t.correct}/{t.total}</span>
                  </div>
                  <div className="h-1.5 w-full bg-[#DCE9E5] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#0D7366] to-[#10B981] rounded-full"
                      style={{ width: `${t.accuracyPercent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {emailStatus && (
              <div
                className={`flex items-center gap-2.5 px-4 py-3 rounded-xl text-xs border ${
                  emailStatus.status === 'sent'
                    ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                    : emailStatus.status === 'logged'
                      ? 'bg-[#EAF3F1] border-[#D2E1DD] text-[#35524F]'
                      : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                }`}
              >
                <Mail className="w-4 h-4 shrink-0" />
                <span>{emailStatus.message}</span>
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={startExam}
                className="sn-btn-primary inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold rounded-xl cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Retake Test</span>
              </button>
              <button
                type="button"
                onClick={() => setExamPhase('setup')}
                className="px-5 py-2.5 text-sm font-medium text-[#0C2321] bg-[#EAF3F1] hover:bg-[#D1EDE6] rounded-xl cursor-pointer"
              >
                Choose Another Topic
              </button>
            </div>
          </div>
        </div>

        {/* Answer explanations */}
        <div className="space-y-4">
          <h2 className="text-lg font-semibold text-[#0F2927]">
            Answer Review &amp; Explanations
          </h2>
          {reviewQuestions.map((q, idx) => {
            const graded = gradedResult.gradedAnswers.find((g) => g.questionId === q.id);
            const isCorrect = graded?.isCorrect;
            return (
              <article
                key={q.id}
                className="bg-white border border-[#D5E4E0] rounded-xl p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-xs text-[#4A6562]">
                    Q{idx + 1} · {q.topic} · {graded?.marksAwarded ?? 0}/{q.marks} marks
                  </p>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-medium ${
                      isCorrect ? 'text-[#059669]' : 'text-[#BE123C]'
                    }`}
                  >
                    {isCorrect ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Correct
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3.5 h-3.5" />
                        {graded?.selectedIndex === null ? 'Skipped' : 'Incorrect'}
                      </>
                    )}
                  </span>
                </div>
                <p className="text-sm font-semibold text-[#0F2927]">{q.question}</p>
                {q.questionHi && (
                  <p
                    dir={isRtlLanguage(lang) || isRtlLanguage(docDetail?.document.language) ? 'rtl' : 'ltr'}
                    className={`text-sm text-[#4A6562] ${
                      isRtlLanguage(lang) || isRtlLanguage(docDetail?.document.language) ? 'text-right' : ''
                    }`}
                  >
                    {q.questionHi}
                  </p>
                )}
                <div className="text-xs space-y-1 text-[#35524F]">
                  <p>
                    <span className="font-semibold text-[#059669]">Correct Option: </span>
                    {OPTION_LETTERS[q.correctIndex]}. {q.options[q.correctIndex]}
                  </p>
                  {graded && graded.selectedIndex !== null && !isCorrect && (
                    <p>
                      <span className="font-semibold text-[#BE123C]">Your Answer: </span>
                      {OPTION_LETTERS[graded.selectedIndex]}. {q.options[graded.selectedIndex]}
                    </p>
                  )}
                </div>
                <div className="p-3.5 rounded-lg bg-[#F6FAF9] border border-[#DCE7E4] text-xs leading-relaxed text-[#0F2927] space-y-1">
                  <p>{q.explanation}</p>
                  {q.explanationHi && (
                    <p
                      dir={isRtlLanguage(lang) || isRtlLanguage(docDetail?.document.language) ? 'rtl' : 'ltr'}
                      className={`text-[#4A6562] ${
                        isRtlLanguage(lang) || isRtlLanguage(docDetail?.document.language) ? 'text-right' : ''
                      }`}
                    >
                      {q.explanationHi}
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    );
  }

  // Test setup & history
  return (
    <div className="space-y-8 pb-20 sn-enter">
      <div className="rounded-3xl bg-white bg-tech-grid border border-[#D2E1DD] p-6 sm:p-8 shadow-[var(--shadow-card)] space-y-1.5">
        <p className="text-xs font-mono font-medium text-[#0D7366]">
          Full-Screen Ready · Automatic Email Scorecards
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-[#0C2321]">
          Timed MCQ Tests
        </h1>
        <p className="text-sm text-[#46615E] max-w-2xl">
          Pick a chapter and topic, set your countdown timer, and get instant marks with
          multi-language answer explanations.
        </p>
      </div>

      {documents.length === 0 ? (
        <div className="bg-white border border-[#D5E4E0] rounded-xl p-8 space-y-5">
          <p className="text-sm text-[#4A6562]">
            Load a Class 10 board chapter below to start practicing right away, or upload your own
            PDF.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {samples.map((s) => (
              <button
                key={s.slug}
                type="button"
                onClick={() => onImportSample(s.slug)}
                className="text-left p-4 rounded-xl border border-[#D5E4E0] hover:border-[#0D7366] bg-[#F6FAF9] transition-colors cursor-pointer space-y-1"
              >
                <p className="text-xs text-[#4A6562]">
                  Class {s.studentClass} · {s.board}
                </p>
                <p className="text-sm font-semibold text-[#0F2927]">{s.title}</p>
                <p className="text-xs text-[#0D7366] font-medium pt-1">
                  Load &amp; practice {s.mcqCount} MCQs
                </p>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#D5E4E0] rounded-xl p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="space-y-1.5 md:col-span-2">
              <span className="text-xs font-medium text-[#4A6562]">Chapter</span>
              <select
                value={selectedDocId ?? ''}
                onChange={(e) => {
                  setSelectedDocId(Number(e.target.value));
                  setSelectedTopic('All Topics');
                }}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F6FAF9] border border-[#D5E4E0] rounded-lg focus:outline-none focus:border-[#0D7366]"
              >
                {documents.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title} (Class {d.studentClass} · {d.board} · {d.questionCount ?? 0} MCQs)
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-medium text-[#4A6562]">Topic Filter</span>
              <select
                value={selectedTopic}
                onChange={(e) => setSelectedTopic(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F6FAF9] border border-[#D5E4E0] rounded-lg focus:outline-none focus:border-[#0D7366]"
              >
                <option value="All Topics">
                  All Topics ({docDetail?.questions.length ?? 0} MCQs)
                </option>
                {(docDetail?.topics ?? []).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-medium text-[#4A6562]">Duration</span>
              <select
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F6FAF9] border border-[#D5E4E0] rounded-lg focus:outline-none focus:border-[#0D7366]"
              >
                <option value={5}>5 minutes</option>
                <option value={10}>10 minutes</option>
                <option value={15}>15 minutes</option>
                <option value={30}>30 minutes</option>
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-medium text-[#4A6562]">Question Language</span>
              <select
                value={lang}
                onChange={(e) => setLang(e.target.value as StudyLanguage)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F6FAF9] border border-[#D5E4E0] rounded-lg focus:outline-none focus:border-[#0D7366]"
              >
                {STUDY_LANGUAGES.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label} ({opt.nativeLabel})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <span className="text-xs font-mono text-[#4A6562] tabular-nums">
                {docDetail
                  ? `${selectedTopic === 'All Topics' ? docDetail.questions.length : docDetail.questions.filter((q) => q.topic === selectedTopic).length} question(s) ready`
                  : 'Select a chapter'}
              </span>
              <label className="inline-flex items-center gap-2 text-xs text-[#35524F] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={sendEmailReport}
                  onChange={(e) => setSendEmailReport(e.target.checked)}
                  className="rounded border-[#BFD4CF] text-[#0D7366] focus:ring-[#0D7366]"
                />
                <span>Email scorecard to {user.email}</span>
              </label>
            </div>
            <button
              type="button"
              disabled={!docDetail || docDetail.questions.length === 0}
              onClick={startExam}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0D7366] hover:bg-[#0A5C52] rounded-lg cursor-pointer disabled:opacity-50"
            >
              <Play className="w-4 h-4" />
              <span>Start Timed Test</span>
            </button>
          </div>
        </div>
      )}

      {/* Test History Table */}
      <section className="space-y-4">
        <h2 className="text-xl font-semibold text-[#0F2927]">Recent Test History</h2>
        <div className="bg-white border border-[#D5E4E0] rounded-xl overflow-x-auto">
          {attempts.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#4A6562]">
              No completed tests yet. Submit your first timed quiz above to track your marks.
            </p>
          ) : (
            <table className="w-full text-sm text-left min-w-[640px]">
              <thead>
                <tr className="border-b border-[#D5E4E0] text-xs font-medium text-[#4A6562]">
                  <th className="py-3 px-4">Chapter</th>
                  <th className="py-3 px-4">Topic</th>
                  <th className="py-3 px-4">Board</th>
                  <th className="py-3 px-4 text-right">Marks</th>
                  <th className="py-3 px-4 text-right">Score</th>
                  <th className="py-3 px-4 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECF5F3]">
                {attempts.map((a) => (
                  <tr key={a.id} className="hover:bg-[#F6FAF9]">
                    <td className="py-3 px-4 font-medium text-[#0F2927]">{a.documentTitle}</td>
                    <td className="py-3 px-4 text-[#4A6562]">{a.topic}</td>
                    <td className="py-3 px-4 text-[#4A6562]">
                      Class {a.studentClass} · {a.board}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#0F2927]">
                      {a.score}/{a.maxScore}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono font-semibold tabular-nums ${
                        a.percentage >= 75
                          ? 'text-[#059669]'
                          : a.percentage >= 40
                            ? 'text-[#0D7366]'
                            : 'text-[#BE123C]'
                      }`}
                    >
                      {a.percentage}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#4A6562]">
                      {formatDuration(a.timeSpentSeconds)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
