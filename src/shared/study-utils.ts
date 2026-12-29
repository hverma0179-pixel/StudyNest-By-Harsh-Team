export type BoardType = 'MP Board' | 'CBSE' | 'State Board' | 'ICSE';
export type StudyLanguage = 'bilingual' | 'en' | 'hi' | 'mr' | 'gu' | 'bn' | 'ta' | 'te' | 'ur';

export interface LanguageOptionMeta {
  code: StudyLanguage;
  label: string;
  nativeLabel: string;
  dir: 'ltr' | 'rtl';
  aiName: string;
}

export const STUDY_LANGUAGES: LanguageOptionMeta[] = [
  { code: 'bilingual', label: 'Hindi + English', nativeLabel: 'हिन्दी + English', dir: 'ltr', aiName: 'English and Hindi (Devanagari)' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', dir: 'ltr', aiName: 'Hindi (Devanagari)' },
  { code: 'en', label: 'English', nativeLabel: 'English', dir: 'ltr', aiName: 'English' },
  { code: 'mr', label: 'Marathi', nativeLabel: 'मराठी', dir: 'ltr', aiName: 'Marathi (Devanagari)' },
  { code: 'gu', label: 'Gujarati', nativeLabel: 'ગુજરાતી', dir: 'ltr', aiName: 'Gujarati' },
  { code: 'bn', label: 'Bengali', nativeLabel: 'বাংলা', dir: 'ltr', aiName: 'Bengali' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்', dir: 'ltr', aiName: 'Tamil' },
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు', dir: 'ltr', aiName: 'Telugu' },
  { code: 'ur', label: 'Urdu', nativeLabel: 'اردو', dir: 'rtl', aiName: 'Urdu (Nastaliq / Arabic script)' },
];

export function getLanguageMeta(code?: string): LanguageOptionMeta {
  return STUDY_LANGUAGES.find((l) => l.code === code) ?? STUDY_LANGUAGES[0];
}

export function isRtlLanguage(code?: string): boolean {
  return getLanguageMeta(code).dir === 'rtl';
}

export interface SmtpProviderConfig {
  provider: 'brevo' | 'resend' | 'fallback-log';
  host?: string;
  port?: number;
  secure?: boolean;
  user?: string;
  pass?: string;
  fromEmail?: string;
  fromName: string;
}

export function selectSmtpProviderConfig(env: Record<string, string | undefined>): SmtpProviderConfig {
  const fromName = env['MAIL_FROM_NAME']?.trim() || 'StudyNest';

  const brevoUser = env['BREVO_SMTP_USER']?.trim();
  const brevoPass = env['BREVO_SMTP_PASS']?.trim();
  const brevoFrom = env['MAIL_FROM_EMAIL']?.trim() || env['BREVO_FROM_EMAIL']?.trim();
  if (brevoUser && brevoPass && brevoFrom) {
    return {
      provider: 'brevo',
      host: 'smtp-relay.brevo.com',
      port: 587,
      secure: false,
      user: brevoUser,
      pass: brevoPass,
      fromEmail: brevoFrom,
      fromName,
    };
  }

  const resendKey = env['RESEND_API_KEY']?.trim();
  const resendFrom = env['MAIL_FROM_EMAIL']?.trim() || env['RESEND_FROM_EMAIL']?.trim();
  if (resendKey && resendFrom) {
    return {
      provider: 'resend',
      host: 'smtp.resend.com',
      port: 465,
      secure: true,
      user: 'resend',
      pass: resendKey,
      fromEmail: resendFrom,
      fromName,
    };
  }

  return {
    provider: 'fallback-log',
    fromName,
  };
}

export function isDailyReminderDue(params: {
  enabled: boolean;
  reminderTime: string;
  lastSnoozedDate: string;
  hasActivityToday: boolean;
  now?: Date;
}): boolean {
  if (!params.enabled || params.hasActivityToday) return false;
  const now = params.now ?? new Date();
  const todayStr = formatLocalDateKey(now);
  if (params.lastSnoozedDate === todayStr) return false;

  const match = params.reminderTime.trim().match(/^(\d{1,2}):(\d{2})$/);
  const targetHour = match ? Math.min(23, Math.max(0, Number(match[1]))) : 18;
  const targetMinute = match ? Math.min(59, Math.max(0, Number(match[2]))) : 0;

  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const targetMinutes = targetHour * 60 + targetMinute;
  return currentMinutes >= targetMinutes;
}

export function formatLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface GeneratedMcq {
  topic: string;
  question: string;
  questionHi: string;
  options: [string, string, string, string];
  optionsHi: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  explanationHi: string;
  marks: number;
  difficulty: 'easy' | 'medium' | 'hard';
}

export interface PageAnalysisResult {
  topic: string;
  ocrText: string;
  ocrTextHi: string;
  summary: string;
  summaryHi: string;
  keyTerms: string[];
  mcqs: GeneratedMcq[];
  providerUsed: 'gemini' | 'cloudflare' | 'gemini+cloudflare' | 'local-fallback';
  fallbackNotice?: string;
}

export interface ConcurrencyResult<T> {
  results: Array<{ status: 'fulfilled'; value: T } | { status: 'rejected'; reason: unknown }>;
  maxObservedActive: number;
}

export async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<ConcurrencyResult<R>> {
  const safeLimit = Math.max(1, Math.min(8, Math.floor(limit || 1)));
  const results: Array<{ status: 'fulfilled'; value: R } | { status: 'rejected'; reason: unknown }> =
    new Array(items.length);

  let nextIndex = 0;
  let active = 0;
  let maxObservedActive = 0;

  async function runWorker(): Promise<void> {
    while (true) {
      const current = nextIndex++;
      if (current >= items.length) {
        return;
      }
      active += 1;
      if (active > maxObservedActive) {
        maxObservedActive = active;
      }
      try {
        const value = await worker(items[current], current);
        results[current] = { status: 'fulfilled', value };
      } catch (reason) {
        results[current] = { status: 'rejected', reason };
      } finally {
        active -= 1;
      }
    }
  }

  const workers = Array.from({ length: Math.min(safeLimit, items.length) }, () => runWorker());
  await Promise.all(workers);
  return { results, maxObservedActive };
}

export interface ResumePlan {
  completedPages: number[];
  pagesToProcess: number[];
  failedPages: number[];
  completionPercent: number;
}

export function planResumePages(
  totalPages: number,
  existingPages: Array<{ pageNumber: number; status: string }>,
): ResumePlan {
  const safeTotal = Math.max(0, Math.floor(totalPages));
  const statusMap = new Map<number, string>();
  for (const page of existingPages) {
    statusMap.set(page.pageNumber, page.status);
  }

  const completedPages: number[] = [];
  const failedPages: number[] = [];
  const pagesToProcess: number[] = [];

  for (let p = 1; p <= safeTotal; p += 1) {
    const status = statusMap.get(p);
    if (status === 'completed') {
      completedPages.push(p);
    } else if (status === 'failed') {
      failedPages.push(p);
      pagesToProcess.push(p);
    } else {
      pagesToProcess.push(p);
    }
  }

  const completionPercent = safeTotal === 0 ? 0 : Math.round((completedPages.length / safeTotal) * 100);
  return { completedPages, pagesToProcess, failedPages, completionPercent };
}

export interface ScorableQuestion {
  id: number;
  topic: string;
  correctIndex: number;
  marks: number;
}

export interface AnswerSubmission {
  questionId: number;
  selectedIndex: number | null;
}

export interface ScoredTestResult {
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  wrongCount: number;
  score: number;
  maxScore: number;
  percentage: number;
  topicBreakdown: Array<{
    topic: string;
    total: number;
    correct: number;
    accuracyPercent: number;
  }>;
  gradedAnswers: Array<{
    questionId: number;
    selectedIndex: number | null;
    correctIndex: number;
    isCorrect: boolean;
    marksAwarded: number;
  }>;
}

export function scoreTestAttempt(
  questions: ScorableQuestion[],
  submissions: AnswerSubmission[],
): ScoredTestResult {
  const subMap = new Map<number, number | null>();
  for (const sub of submissions) {
    subMap.set(sub.questionId, sub.selectedIndex);
  }

  const topicStats = new Map<string, { total: number; correct: number }>();
  const gradedAnswers: ScoredTestResult['gradedAnswers'] = [];

  let answeredCount = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let score = 0;
  let maxScore = 0;

  for (const q of questions) {
    const qMarks = Math.max(1, q.marks || 1);
    maxScore += qMarks;
    const rawSelection = subMap.has(q.id) ? subMap.get(q.id) : null;
    const selectedIndex =
      typeof rawSelection === 'number' && rawSelection >= 0 && rawSelection <= 3
        ? rawSelection
        : null;

    if (selectedIndex !== null) {
      answeredCount += 1;
    }

    const isCorrect = selectedIndex === q.correctIndex;
    const marksAwarded = isCorrect ? qMarks : 0;

    if (isCorrect) {
      correctCount += 1;
      score += qMarks;
    } else if (selectedIndex !== null) {
      wrongCount += 1;
    }

    const currentTopic = topicStats.get(q.topic) ?? { total: 0, correct: 0 };
    currentTopic.total += 1;
    if (isCorrect) {
      currentTopic.correct += 1;
    }
    topicStats.set(q.topic, currentTopic);

    gradedAnswers.push({
      questionId: q.id,
      selectedIndex,
      correctIndex: q.correctIndex,
      isCorrect,
      marksAwarded,
    });
  }

  const percentage = maxScore === 0 ? 0 : Math.round((score / maxScore) * 100);
  const topicBreakdown = Array.from(topicStats.entries()).map(([topic, stat]) => ({
    topic,
    total: stat.total,
    correct: stat.correct,
    accuracyPercent: stat.total === 0 ? 0 : Math.round((stat.correct / stat.total) * 100),
  }));

  return {
    totalQuestions: questions.length,
    answeredCount,
    correctCount,
    wrongCount,
    score,
    maxScore,
    percentage,
    topicBreakdown,
    gradedAnswers,
  };
}

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const ALLOWED_BOARDS: BoardType[] = ['MP Board', 'CBSE', 'State Board', 'ICSE'];
export const ALLOWED_LANGUAGES: StudyLanguage[] = STUDY_LANGUAGES.map((l) => l.code);

export function validateStudyMetadata(input: {
  studentClass?: unknown;
  board?: unknown;
  subject?: unknown;
  language?: unknown;
}): {
  studentClass: number;
  board: BoardType;
  subject: string;
  language: StudyLanguage;
} {
  const parsedClass = Number(input.studentClass);
  const studentClass =
    Number.isInteger(parsedClass) && parsedClass >= 1 && parsedClass <= 12 ? parsedClass : 10;

  const board = ALLOWED_BOARDS.includes(input.board as BoardType)
    ? (input.board as BoardType)
    : 'MP Board';

  const language = ALLOWED_LANGUAGES.includes(input.language as StudyLanguage)
    ? (input.language as StudyLanguage)
    : 'bilingual';

  const rawSubject = typeof input.subject === 'string' ? input.subject.trim() : '';
  const subject = rawSubject.length >= 2 && rawSubject.length <= 60 ? rawSubject : 'Science';

  return { studentClass, board, subject, language };
}

function isHindiDominant(text: string): boolean {
  const devanagariMatches = text.match(/[\u0900-\u097F]/g) ?? [];
  const latinMatches = text.match(/[A-Za-z]/g) ?? [];
  return devanagariMatches.length > latinMatches.length;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were', 'have', 'has',
  'will', 'would', 'into', 'when', 'where', 'which', 'their', 'about', 'also', 'than', 'then',
  'used', 'called', 'known', 'between', 'because', 'these', 'those', 'during', 'under', 'over',
  'है', 'हैं', 'और', 'के', 'की', 'का', 'को', 'में', 'से', 'पर', 'एक', 'यह', 'वह', 'इस', 'उस',
  'था', 'थी', 'थे', 'होता', 'होती', 'होते', 'किया', 'जाता', 'जाती', 'लिए', 'साथ', 'तथा',
]);

export function extractKeywords(text: string, maxCount = 6): string[] {
  const tokens = text
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 4 && !STOP_WORDS.has(t.toLowerCase()));

  const counts = new Map<string, number>();
  for (const token of tokens) {
    const key = token.toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxCount)
    .map(([word]) => word);
}

/**
 * Deterministic local fallback analyzer used when external AI keys/endpoints
 * are unavailable or rate-limited. Works with both English and Hindi text.
 */
export function buildLocalFallbackPageAnalysis(params: {
  pageNumber: number;
  extractedText: string;
  subject: string;
  studentClass: number;
  board: string;
  notice?: string;
}): PageAnalysisResult {
  const cleaned = params.extractedText.replace(/\s+/g, ' ').trim();
  const hasText = cleaned.length >= 25;
  const hindi = hasText && isHindiDominant(cleaned);

  if (!hasText) {
    return {
      topic: `${params.subject} — Page ${params.pageNumber}`,
      ocrText:
        'Scanned page uploaded. Local fallback mode cannot perform optical character recognition on images without a configured AI vision provider. Paste key lines from this page or configure GEMINI_API_KEY for automatic Hindi/English OCR.',
      ocrTextHi:
        'स्कैन किया गया पृष्ठ अपलोड हो गया है। लोकल फ़ॉलबैक मोड में बिना AI विज़न प्रदाता के छवि से पाठ (OCR) नहीं निकाला जा सकता। स्वचालित हिंदी/अंग्रेज़ी OCR के लिए GEMINI_API_KEY कॉन्फ़िगर करें या मुख्य पंक्तियाँ पेस्ट करें।',
      summary: `Page ${params.pageNumber} saved safely for Class ${params.studentClass} (${params.board}) ${params.subject}. Re-process this page once an AI OCR provider is active to extract notes and generate MCQs.`,
      summaryHi: `कक्षा ${params.studentClass} (${params.board}) ${params.subject} का पृष्ठ ${params.pageNumber} सुरक्षित सहेजा गया है। नोट्स और MCQ बनाने के लिए AI OCR प्रदाता सक्रिय होने पर इस पृष्ठ को पुनः प्रोसेस करें।`,
      keyTerms: [params.subject, `Class ${params.studentClass}`, params.board],
      mcqs: [],
      providerUsed: 'local-fallback',
      fallbackNotice:
        params.notice ??
        'External AI OCR provider unavailable. Page stored safely so you can resume or retry later.',
    };
  }

  const sentences = cleaned
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 18);

  const summarySentences = sentences.slice(0, 3);
  const summaryText = summarySentences.join(' ') || cleaned.slice(0, 280);
  const keyTerms = extractKeywords(cleaned, 6);
  const topicWord = keyTerms[0]
    ? keyTerms[0].charAt(0).toUpperCase() + keyTerms[0].slice(1)
    : `${params.subject} Core Concept`;

  const mcqs: GeneratedMcq[] = [];
  const candidateDistractors = hindi
    ? ['ऊष्माक्षेपी अभिक्रिया', 'समरूप त्रिभुज', 'अपवर्तन नियम', 'विद्युत प्रतिरोध', 'ऑक्सीकरण प्रक्रिया']
    : ['Endothermic shift', 'Refraction law', 'Magnetic flux', 'Ionic balance', 'Scalar ratio'];

  for (let i = 0; i < Math.min(2, sentences.length); i += 1) {
    const sentence = sentences[i];
    const words = sentence
      .split(/\s+/)
      .map((w) => w.replace(/[^\p{L}\p{N}-]/gu, ''))
      .filter((w) => w.length >= 4 && !STOP_WORDS.has(w.toLowerCase()));

    const target = words[Math.min(2, Math.floor(words.length / 2))] ?? keyTerms[i];
    if (!target) continue;

    const blanked = sentence.replace(new RegExp(target, 'i'), '______');
    const distractors = keyTerms
      .filter((k) => k.toLowerCase() !== target.toLowerCase())
      .concat(candidateDistractors)
      .filter((item, idx, arr) => item.toLowerCase() !== target.toLowerCase() && arr.indexOf(item) === idx)
      .slice(0, 3);

    while (distractors.length < 3) {
      distractors.push(`Concept ${distractors.length + 1}`);
    }

    const correctIndex = i % 4;
    const optionsArr = [...distractors];
    optionsArr.splice(correctIndex, 0, target);
    const options = optionsArr.slice(0, 4) as [string, string, string, string];

    mcqs.push({
      topic: topicWord,
      question: hindi
        ? `दिए गए अध्ययन पृष्ठ के आधार पर रिक्त स्थान भरें: "${blanked}"`
        : `Based on page ${params.pageNumber}, complete the statement: "${blanked}"`,
      questionHi: hindi
        ? `दिए गए अध्ययन पृष्ठ के आधार पर रिक्त स्थान भरें: "${blanked}"`
        : `पृष्ठ ${params.pageNumber} के आधार पर कथन पूरा करें: "${blanked}"`,
      options,
      optionsHi: options,
      correctIndex,
      explanation: `Direct excerpt from page ${params.pageNumber}: ${sentence}`,
      explanationHi: `पृष्ठ ${params.pageNumber} से संदर्भ: ${sentence}`,
      marks: 1,
      difficulty: i === 0 ? 'easy' : 'medium',
    });
  }

  return {
    topic: topicWord,
    ocrText: cleaned,
    ocrTextHi: hindi ? cleaned : '',
    summary: summaryText,
    summaryHi: hindi ? summaryText : '',
    keyTerms,
    mcqs,
    providerUsed: 'local-fallback',
    fallbackNotice:
      params.notice ??
      'Generated using local deterministic text fallback because no external AI provider responded.',
  };
}

export function mergeIncrementalSummaries(pages: Array<{ pageNumber: number; summary: string; summaryHi: string }>): {
  overallSummary: string;
  overallSummaryHi: string;
} {
  const ordered = [...pages].sort((a, b) => a.pageNumber - b.pageNumber);
  const enParts = ordered
    .filter((p) => p.summary.trim().length > 0)
    .map((p) => `Page ${p.pageNumber}: ${p.summary.trim()}`);
  const hiParts = ordered
    .filter((p) => p.summaryHi.trim().length > 0)
    .map((p) => `पृष्ठ ${p.pageNumber}: ${p.summaryHi.trim()}`);

  return {
    overallSummary: enParts.join('\n\n'),
    overallSummaryHi: hiParts.join('\n\n'),
  };
}
