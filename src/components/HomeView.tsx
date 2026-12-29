import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  FileUp,
  ListChecks,
  Clock,
  Maximize2,
  Mail,
  Layers,
  ChevronRight,
} from 'lucide-react';
import { StudyImage } from './StudyImage.tsx';
import { STUDY_LANGUAGES, type StudyLanguage } from '../shared/study-utils.ts';
import type { SamplePackSummary, NavTab } from '../types.ts';

interface HomeViewProps {
  samples: SamplePackSummary[];
  onNavigate: (tab: NavTab) => void;
  onImportSample: (slug: string) => void;
  importingSlug: string | null;
  signedIn: boolean;
  onSignIn: () => void;
}

const LANGUAGE_PREVIEWS: Record<StudyLanguage, { sample: string; note: string }> = {
  bilingual: {
    sample: 'प्रकाश संश्लेषण · Photosynthesis',
    note: 'Dual-script summaries and explanations side by side.',
  },
  hi: {
    sample: 'रासायनिक अभिक्रियाएँ एवं समीकरण',
    note: 'Clear Devanagari OCR, notes, and board-style MCQs.',
  },
  en: {
    sample: 'Quadratic Equations & Discriminant',
    note: 'Concise textbook summaries with step explanations.',
  },
  mr: {
    sample: 'रासायनिक अभिक्रिया आणि समीकरणे',
    note: 'Full Marathi notes and four-option practice tests.',
  },
  gu: {
    sample: 'રાસાયણિક પ્રક્રિયાઓ અને સમીકરણો',
    note: 'Clean Gujarati script extraction and MCQ drills.',
  },
  bn: {
    sample: 'রাসায়নিক বিক্রিয়া ও সমীকরণ',
    note: 'Crisp Bengali summaries and timed quiz support.',
  },
  ta: {
    sample: 'வேதி வினைகளும் சமன்பாடுகளும்',
    note: 'Tamil medium revision cards and explanations.',
  },
  te: {
    sample: 'రసాయన చర్యలు మరియు సమీకరణాలు',
    note: 'Telugu chapter summaries and topic-wise MCQs.',
  },
  ur: {
    sample: 'کیمیائی تعاملات اور مساواتیں',
    note: 'Automatic right-to-left layout for Urdu scripts.',
  },
};

function SubjectGraphic({ subject }: { subject: string }) {
  const normalized = subject.toLowerCase();

  if (normalized.includes('math')) {
    return (
      <div className="relative h-28 bg-[#0B2825] bg-tech-grid-dark overflow-hidden px-5 flex items-center justify-between">
        <div className="relative z-10 space-y-1">
          <p className="font-mono text-xs text-[#6EE7B7]">ax² + bx + c = 0</p>
          <p className="text-xs text-[#B7DDD3]">Coordinate Geometry</p>
        </div>
        <svg viewBox="0 0 120 72" className="w-28 h-18 text-[#34D399]" fill="none" aria-hidden="true">
          <line x1="10" y1="60" x2="110" y2="60" stroke="currentColor" strokeOpacity="0.28" strokeWidth="1" />
          <line x1="60" y1="8" x2="60" y2="66" stroke="currentColor" strokeOpacity="0.28" strokeWidth="1" />
          <path d="M18 14 Q60 98 102 14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="60" cy="56" r="3.5" fill="#10B981" />
          <circle cx="34" cy="36" r="2.5" fill="#CEEBE3" />
          <circle cx="86" cy="36" r="2.5" fill="#CEEBE3" />
        </svg>
      </div>
    );
  }

  if (normalized.includes('hindi')) {
    return (
      <div className="relative h-28 bg-[#123732] bg-tech-grid-dark overflow-hidden px-5 flex items-center justify-between">
        <div className="relative z-10 space-y-1">
          <p className="text-lg font-semibold text-[#A7F3D0]">क · ख · ग</p>
          <p className="text-xs text-[#B7DDD3]">Devanagari Literature</p>
        </div>
        <svg viewBox="0 0 120 72" className="w-28 h-18 text-[#6EE7B7]" fill="none" aria-hidden="true">
          <rect x="18" y="14" width="84" height="44" rx="8" stroke="currentColor" strokeOpacity="0.3" strokeWidth="1.2" />
          <line x1="30" y1="28" x2="90" y2="28" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.85" />
          <line x1="30" y1="39" x2="78" y2="39" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeOpacity="0.55" />
          <line x1="30" y1="49" x2="64" y2="49" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeOpacity="0.4" />
        </svg>
      </div>
    );
  }

  return (
    <div className="relative h-28 bg-[#0D332F] bg-tech-grid-dark overflow-hidden px-5 flex items-center justify-between">
      <div className="relative z-10 space-y-1">
        <p className="font-mono text-xs text-[#6EE7B7]">2H₂ + O₂ → 2H₂O</p>
        <p className="text-xs text-[#B7DDD3]">Chemistry &amp; Lab Notes</p>
      </div>
      <svg viewBox="0 0 120 72" className="w-28 h-18 text-[#34D399]" fill="none" aria-hidden="true">
        <polygon points="60,12 82,25 82,49 60,62 38,49 38,25" stroke="currentColor" strokeWidth="1.8" strokeOpacity="0.85" />
        <polygon points="60,21 74,29 74,45 60,53 46,45 46,29" stroke="#CEEBE3" strokeWidth="1" strokeOpacity="0.4" />
        <line x1="82" y1="25" x2="102" y2="14" stroke="currentColor" strokeWidth="1.4" strokeOpacity="0.55" />
        <circle cx="60" cy="12" r="3.5" fill="#10B981" />
        <circle cx="82" cy="49" r="3" fill="#CEEBE3" />
        <circle cx="38" cy="49" r="3" fill="#6EE7B7" />
        <circle cx="102" cy="14" r="2.8" fill="#10B981" />
      </svg>
    </div>
  );
}

export function HomeView({
  samples,
  onNavigate,
  onImportSample,
  importingSlug,
  signedIn,
  onSignIn,
}: HomeViewProps) {
  const [previewLang, setPreviewLang] = useState<StudyLanguage>('bilingual');
  const activePreview = LANGUAGE_PREVIEWS[previewLang];

  return (
    <div className="space-y-20 pb-20">
      {/* Architectural Hero Showcase */}
      <section className="relative rounded-3xl border border-[#D2E1DD] bg-white bg-tech-grid overflow-hidden p-6 sm:p-10 lg:p-12 shadow-[var(--shadow-card)] sn-enter">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -right-24 w-96 h-96 rounded-full bg-[#10B981]/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 w-80 h-80 rounded-full bg-[#0D7366]/10 blur-3xl"
        />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
            <p className="text-xs sm:text-sm font-medium text-[#0D7366] tracking-wide">
              Classes 1–12 · MP Board &amp; CBSE · 9 Study Languages
            </p>

            <h1 className="text-[clamp(2.3rem,4.4vw,3.75rem)] leading-[1.06] font-semibold tracking-tight text-[#0C2321]">
              Turn textbooks and notes into{' '}
              <span className="bg-gradient-to-r from-[#0D7366] to-[#059669] bg-clip-text text-transparent">
                instant mastery.
              </span>
            </h1>

            <p className="text-base sm:text-lg leading-relaxed text-[#46615E] max-w-[58ch]">
              Upload chapter PDFs or handwritten notebook photos. StudyNest extracts clean notes
              page by page using parallel AI, generates four-option topic MCQs, and launches
              full-screen timed exams with instant scorecards.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <button
                type="button"
                onClick={() => (signedIn ? onNavigate('upload') : onSignIn())}
                className="sn-btn-primary inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold rounded-xl cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D7366]"
              >
                <FileUp className="w-4 h-4" />
                <span>{signedIn ? 'Upload PDF or Notes' : 'Sign In to Start Studying'}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('tests')}
                className="inline-flex items-center gap-1.5 px-5 py-3.5 text-sm font-medium text-[#0C2321] bg-[#F3F7F6] hover:bg-[#EAF3F1] border border-[#D2E1DD] rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Open Timed Tests</span>
                <ArrowRight className="w-4 h-4 text-[#0D7366]" />
              </button>
            </div>

            {/* Interactive 9-Language Script Selector */}
            <div className="pt-4 border-t border-[#E6F0ED] space-y-2.5">
              <div className="flex flex-wrap gap-1.5">
                {STUDY_LANGUAGES.map((l) => {
                  const active = previewLang === l.code;
                  return (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => setPreviewLang(l.code)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#0B2825] text-white'
                          : 'bg-[#F3F7F6] text-[#46615E] hover:bg-[#E4EFEA] hover:text-[#0C2321]'
                      }`}
                    >
                      {l.nativeLabel}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                <span
                  dir={previewLang === 'ur' ? 'rtl' : 'ltr'}
                  className="font-semibold text-[#0C2321]"
                >
                  {activePreview.sample}
                </span>
                <span className="text-[#46615E]">{activePreview.note}</span>
              </div>
            </div>
          </div>

          {/* Right Column: Layered Media + Preview Overlay */}
          <div className="lg:col-span-5 flex flex-col">
            <div className="relative h-full min-h-[320px] rounded-2xl overflow-hidden border border-[#C6DBD5] shadow-[var(--shadow-elevated)] bg-[#0B2825]">
              <StudyImage
                src="/src/assets/images/hero_studynest_desk_1798482877457.jpg"
                alt="Student study desk with open Science textbook, Hindi and English notebook, and teal pen"
                fallbackTitle="StudyNest Workspace"
                className="w-full h-full object-cover"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#081F1D]/92 via-[#081F1D]/35 to-transparent"
              />
              <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 space-y-3 text-white">
                <div className="flex items-center justify-between text-xs text-[#A7F3D0] font-mono">
                  <span>Page-by-Page Study Flow</span>
                  <span className="tabular-nums">Class 10 · Science</span>
                </div>
                <p className="text-base font-semibold leading-snug">
                  Read summaries and answer MCQs immediately while the remaining PDF pages upload.
                </p>
                <div className="w-full h-1.5 bg-white/20 rounded-full overflow-hidden">
                  <div className="h-full w-4/5 bg-gradient-to-r from-[#34D399] to-[#10B981] rounded-full" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* High-Contrast Deep Forest-Teal Metric & Capability Band */}
      <section className="rounded-3xl bg-[#0B2825] bg-tech-grid-dark text-white overflow-hidden shadow-[var(--shadow-elevated)] sn-enter-delay-1">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-white/10">
          <div className="p-6 sm:p-8 space-y-2">
            <div className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center text-[#6EE7B7]">
              <Layers className="w-4 h-4" />
            </div>
            <p className="font-mono text-2xl sm:text-3xl font-semibold tracking-tight tabular-nums">
              1–12
            </p>
            <p className="text-xs sm:text-sm text-[#B7DDD3] leading-relaxed">
              Every class supported, tuned for Class 10 boards
            </p>
          </div>
          <div className="p-6 sm:p-8 space-y-2">
            <div className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center text-[#6EE7B7]">
              <BookOpen className="w-4 h-4" />
            </div>
            <p className="font-mono text-2xl sm:text-3xl font-semibold tracking-tight tabular-nums">
              9 Scripts
            </p>
            <p className="text-xs sm:text-sm text-[#B7DDD3] leading-relaxed">
              Hindi, English, Marathi, Gujarati, Bengali, Tamil, Telugu &amp; Urdu
            </p>
          </div>
          <div className="p-6 sm:p-8 space-y-2">
            <div className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center text-[#6EE7B7]">
              <Maximize2 className="w-4 h-4" />
            </div>
            <p className="font-mono text-2xl sm:text-3xl font-semibold tracking-tight">
              Focus Mode
            </p>
            <p className="text-xs sm:text-sm text-[#B7DDD3] leading-relaxed">
              Full-screen reading &amp; distraction-free timed tests
            </p>
          </div>
          <div className="p-6 sm:p-8 space-y-2">
            <div className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center text-[#6EE7B7]">
              <Mail className="w-4 h-4" />
            </div>
            <p className="font-mono text-2xl sm:text-3xl font-semibold tracking-tight">
              Auto Email
            </p>
            <p className="text-xs sm:text-sm text-[#B7DDD3] leading-relaxed">
              Brevo &amp; Resend scorecards delivered after every quiz
            </p>
          </div>
        </div>
      </section>

      {/* 3-Step Workflow Architecture */}
      <section className="space-y-8 sn-enter-delay-2">
        <div className="max-w-2xl space-y-2">
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#0C2321]">
            Built for fast, uninterrupted exam prep
          </h2>
          <p className="text-sm sm:text-base text-[#46615E]">
            Every step works on low-end phones and desktop browsers with safe recovery if your
            connection drops.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              step: '01',
              title: 'Drop a PDF or scanned notes',
              body: 'Pages rasterize safely inside your browser and stream in bounded parallel batches. Interrupted uploads skip already-finished pages automatically.',
            },
            {
              step: '02',
              title: 'Parallel OCR, summaries & MCQs',
              body: 'Gemini and Cloudflare Workers AI work side by side to extract scripts, produce incremental revision notes, and generate four-option board MCQs.',
            },
            {
              step: '03',
              title: 'Test full-screen & track marks',
              body: 'Filter by topic, launch a distraction-free timed exam, review bilingual explanations, and receive your scorecard via email automatically.',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="sn-card rounded-2xl p-6 sm:p-7 space-y-4 flex flex-col justify-between"
            >
              <div className="space-y-3">
                <p className="font-mono text-sm font-semibold text-[#0D7366] tabular-nums">
                  {item.step}.
                </p>
                <h3 className="text-lg font-semibold text-[#0C2321] leading-snug">{item.title}</h3>
                <p className="text-sm text-[#46615E] leading-relaxed">{item.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Class 10 Sample Study Packs */}
      <section className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#0C2321]">
              Start with Class 10 Board Chapters
            </h2>
            <p className="text-sm sm:text-base text-[#46615E]">
              Load a curated MP Board or CBSE chapter into your library to try focus reading and
              timed MCQs immediately.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('library')}
            className="inline-flex items-center gap-1 text-sm font-medium text-[#0D7366] hover:text-[#0A5C52] whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
          >
            <span>Open My Library</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {samples.map((pack) => (
            <article
              key={pack.slug}
              className="sn-card sn-card-interactive rounded-2xl overflow-hidden flex flex-col justify-between"
            >
              <div>
                <SubjectGraphic subject={pack.subject} />
                <div className="p-6 space-y-3">
                  <p className="text-xs font-medium text-[#46615E]">
                    Class {pack.studentClass} · {pack.board} · {pack.subject}
                  </p>
                  <h3 className="text-lg font-semibold leading-snug text-[#0C2321]">
                    {pack.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[#46615E]">
                    {pack.language === 'hi' ? pack.overviewHi : pack.overview}
                  </p>
                </div>
              </div>
              <div className="px-6 py-4 border-t border-[#EBF2F0] bg-[#FAFDFC] flex items-center justify-between gap-3">
                <span className="text-xs font-mono text-[#46615E] tabular-nums">
                  {pack.pageCount} pages · {pack.mcqCount} MCQs
                </span>
                <button
                  type="button"
                  disabled={importingSlug === pack.slug}
                  onClick={() => onImportSample(pack.slug)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0D7366] bg-[#EAF3F1] hover:bg-[#0D7366] hover:text-white rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>{importingSlug === pack.slug ? 'Loading...' : 'Load Chapter'}</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Two Feature Highlights */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <article className="sn-card sn-card-interactive rounded-3xl overflow-hidden flex flex-col">
          <div className="relative h-60 overflow-hidden border-b border-[#D2E1DD]">
            <StudyImage
              src="/src/assets/images/feature_ocr_notes_1798482879144.jpg"
              alt="Handwritten physics diagrams and structured digital notes"
              fallbackTitle="Instant Bilingual OCR"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-7 sm:p-8 flex-1 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <p className="text-xs font-mono font-medium text-[#0D7366]">
                01 · OCR &amp; Revision Pipeline
              </p>
              <h3 className="text-xl sm:text-2xl font-semibold text-[#0C2321]">
                Incremental Page-by-Page Notes
              </h3>
              <p className="text-sm leading-relaxed text-[#46615E]">
                Read summaries and practice MCQs from Page 1 while later pages process in the
                background. Includes a deterministic local fallback when external AI providers hit
                rate limits.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#EBF2F0]">
              <div className="flex items-center gap-4 text-xs text-[#46615E]">
                <span className="inline-flex items-center gap-1.5">
                  <FileUp className="w-3.5 h-3.5 text-[#0D7366]" />
                  Multi-script OCR
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ListChecks className="w-3.5 h-3.5 text-[#059669]" />
                  Resume Recovery
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('upload')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D7366] hover:text-[#0A5C52] cursor-pointer whitespace-nowrap"
              >
                <span>Open Uploader</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </article>

        <article className="sn-card sn-card-interactive rounded-3xl overflow-hidden flex flex-col">
          <div className="relative h-60 overflow-hidden border-b border-[#D2E1DD]">
            <StudyImage
              src="/src/assets/images/feature_exam_prep_1798482877049.jpg"
              alt="Geometry compass, ruler, graph paper notebook, and teal stationery"
              fallbackTitle="Timed Board Exam Practice"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-7 sm:p-8 flex-1 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <p className="text-xs font-mono font-medium text-[#0D7366]">
                02 · Full-Screen Exam Arena
              </p>
              <h3 className="text-xl sm:text-2xl font-semibold text-[#0C2321]">
                Timed Tests &amp; Score Analytics
              </h3>
              <p className="text-sm leading-relaxed text-[#46615E]">
                Pick any chapter topic, switch into distraction-free full-screen mode, and review
                marks with visual accuracy breakdowns plus optional automatic email scorecards.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#EBF2F0]">
              <div className="flex items-center gap-4 text-xs text-[#46615E]">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#0D7366]" />
                  Auto-submit Timer
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-[#059669]" />
                  Email Scorecards
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('tests')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D7366] hover:text-[#0A5C52] cursor-pointer whitespace-nowrap"
              >
                <span>Start a Test</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </article>
      </section>
    </div>
  );
}
