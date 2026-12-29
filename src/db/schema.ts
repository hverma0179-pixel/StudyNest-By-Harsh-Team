import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('Student'),
  role: text('role').notNull().default('student'),
  studentClass: integer('student_class').notNull().default(10),
  board: text('board').notNull().default('MP Board'),
  preferredLang: text('preferred_lang').notNull().default('bilingual'),
  autoEmailResults: boolean('auto_email_results').notNull().default(false),
  reminderEnabled: boolean('reminder_enabled').notNull().default(false),
  reminderTime: text('reminder_time').notNull().default('18:00'),
  dailyGoalMinutes: integer('daily_goal_minutes').notNull().default(20),
  lastReminderSnoozedDate: text('last_reminder_snoozed_date').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const documents = pgTable('documents', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  fileName: text('file_name').notNull(),
  fileFingerprint: text('file_fingerprint').notNull().default(''),
  studentClass: integer('student_class').notNull().default(10),
  board: text('board').notNull().default('MP Board'),
  subject: text('subject').notNull().default('Science'),
  language: text('language').notNull().default('bilingual'),
  totalPages: integer('total_pages').notNull().default(0),
  processedPages: integer('processed_pages').notNull().default(0),
  failedPages: integer('failed_pages').notNull().default(0),
  status: text('status').notNull().default('uploading'),
  providerUsed: text('provider_used').notNull().default('gemini'),
  overallSummary: text('overall_summary').notNull().default(''),
  overallSummaryHi: text('overall_summary_hi').notNull().default(''),
  keyTermsJson: text('key_terms_json').notNull().default('[]'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const documentPages = pgTable(
  'document_pages',
  {
    id: serial('id').primaryKey(),
    documentId: integer('document_id')
      .references(() => documents.id, { onDelete: 'cascade' })
      .notNull(),
    pageNumber: integer('page_number').notNull(),
    pageHash: text('page_hash').notNull().default(''),
    status: text('status').notNull().default('pending'),
    topic: text('topic').notNull().default('General'),
    ocrText: text('ocr_text').notNull().default(''),
    ocrTextHi: text('ocr_text_hi').notNull().default(''),
    summary: text('summary').notNull().default(''),
    summaryHi: text('summary_hi').notNull().default(''),
    providerUsed: text('provider_used').notNull().default(''),
    errorMessage: text('error_message').notNull().default(''),
    attempts: integer('attempts').notNull().default(0),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('document_pages_doc_page_idx').on(table.documentId, table.pageNumber),
  ],
);

export const quizQuestions = pgTable('quiz_questions', {
  id: serial('id').primaryKey(),
  documentId: integer('document_id')
    .references(() => documents.id, { onDelete: 'cascade' })
    .notNull(),
  pageId: integer('page_id').references(() => documentPages.id, { onDelete: 'set null' }),
  topic: text('topic').notNull().default('General'),
  question: text('question').notNull(),
  questionHi: text('question_hi').notNull().default(''),
  optionsJson: text('options_json').notNull(),
  optionsHiJson: text('options_hi_json').notNull().default('[]'),
  correctIndex: integer('correct_index').notNull(),
  explanation: text('explanation').notNull(),
  explanationHi: text('explanation_hi').notNull().default(''),
  marks: integer('marks').notNull().default(1),
  difficulty: text('difficulty').notNull().default('medium'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const testAttempts = pgTable('test_attempts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  documentId: integer('document_id')
    .references(() => documents.id, { onDelete: 'cascade' })
    .notNull(),
  topic: text('topic').notNull().default('All Topics'),
  durationSeconds: integer('duration_seconds').notNull(),
  timeSpentSeconds: integer('time_spent_seconds').notNull(),
  totalQuestions: integer('total_questions').notNull(),
  correctCount: integer('correct_count').notNull(),
  score: integer('score').notNull(),
  maxScore: integer('max_score').notNull(),
  percentage: integer('percentage').notNull(),
  answersJson: text('answers_json').notNull(),
  completedAt: timestamp('completed_at').defaultNow().notNull(),
});

export const savedNotes = pgTable('saved_notes', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  documentId: integer('document_id').references(() => documents.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  subject: text('subject').notNull().default('General'),
  studentClass: integer('student_class').notNull().default(10),
  board: text('board').notNull().default('MP Board'),
  content: text('content').notNull(),
  contentHi: text('content_hi').notNull().default(''),
  pinned: boolean('pinned').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const emailNotifications = pgTable('email_notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  recipientEmail: text('recipient_email').notNull(),
  subject: text('subject').notNull(),
  status: text('status').notNull().default('logged'),
  provider: text('provider').notNull().default('fallback-log'),
  errorMessage: text('error_message').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  documents: many(documents),
  testAttempts: many(testAttempts),
  savedNotes: many(savedNotes),
}));

export const documentsRelations = relations(documents, ({ one, many }) => ({
  owner: one(users, {
    fields: [documents.userId],
    references: [users.id],
  }),
  pages: many(documentPages),
  questions: many(quizQuestions),
  attempts: many(testAttempts),
}));

export const documentPagesRelations = relations(documentPages, ({ one, many }) => ({
  document: one(documents, {
    fields: [documentPages.documentId],
    references: [documents.id],
  }),
  questions: many(quizQuestions),
}));
