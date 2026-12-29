import type { BoardType, StudyLanguage } from './shared/study-utils.ts';

export type NavTab = 'home' | 'upload' | 'library' | 'tests' | 'admin';

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  role: 'student' | 'admin';
  studentClass: number;
  board: BoardType;
  preferredLang: StudyLanguage;
  autoEmailResults: boolean;
  reminderEnabled: boolean;
  reminderTime: string;
  dailyGoalMinutes: number;
  lastReminderSnoozedDate: string;
}

export interface SamplePackSummary {
  slug: string;
  title: string;
  studentClass: number;
  board: BoardType;
  subject: string;
  language: StudyLanguage;
  overview: string;
  overviewHi: string;
  pageCount: number;
  mcqCount: number;
}

export interface DocumentSummary {
  id: number;
  title: string;
  fileName: string;
  fileFingerprint: string;
  studentClass: number;
  board: BoardType;
  subject: string;
  language: StudyLanguage;
  totalPages: number;
  processedPages: number;
  failedPages: number;
  status: string;
  providerUsed: string;
  overallSummary: string;
  overallSummaryHi: string;
  keyTerms: string[];
  questionCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentPageRecord {
  id: number;
  documentId: number;
  pageNumber: number;
  pageHash: string;
  status: string;
  topic: string;
  ocrText: string;
  ocrTextHi: string;
  summary: string;
  summaryHi: string;
  providerUsed: string;
  errorMessage: string;
  attempts: number;
  updatedAt: string;
}

export interface QuizQuestionRecord {
  id: number;
  documentId: number;
  pageId: number | null;
  topic: string;
  question: string;
  questionHi: string;
  options: string[];
  optionsHi: string[];
  correctIndex: number;
  explanation: string;
  explanationHi: string;
  marks: number;
  difficulty: string;
}

export interface DocumentDetail {
  document: DocumentSummary;
  pages: DocumentPageRecord[];
  questions: QuizQuestionRecord[];
  topics: string[];
  resumePlan: {
    completedPages: number[];
    pagesToProcess: number[];
    failedPages: number[];
    completionPercent: number;
  };
}

export interface SavedNoteRecord {
  id: number;
  documentId: number | null;
  title: string;
  subject: string;
  studentClass: number;
  board: string;
  content: string;
  contentHi: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TestAttemptSummary {
  id: number;
  documentId: number;
  documentTitle: string;
  subject: string;
  board: string;
  studentClass: number;
  topic: string;
  durationSeconds: number;
  timeSpentSeconds: number;
  totalQuestions: number;
  correctCount: number;
  score: number;
  maxScore: number;
  percentage: number;
  completedAt: string;
}

export interface AdminReportData {
  totals: {
    students: number;
    documents: number;
    pagesTotal: number;
    pagesCompleted: number;
    pagesFailed: number;
    mcqs: number;
    testAttempts: number;
    averageScorePercent: number;
  };
  byBoard: Array<{ board: string; documents: number; pages: number }>;
  byProvider: Array<{ provider: string; pages: number }>;
  recentAttempts: Array<{
    id: number;
    studentName: string;
    studentEmail: string;
    documentTitle: string;
    board: string;
    studentClass: number;
    score: number;
    maxScore: number;
    percentage: number;
    completedAt: string;
  }>;
  recentEmails: Array<{
    id: number;
    recipientEmail: string;
    subject: string;
    status: string;
    provider: string;
    errorMessage: string;
    createdAt: string;
  }>;
  runtimeConfig: {
    geminiConfigured: boolean;
    cloudflareConfigured: boolean;
    smtpProvider: 'brevo' | 'resend' | 'fallback-log';
    concurrencyLimit: number;
  };
}
