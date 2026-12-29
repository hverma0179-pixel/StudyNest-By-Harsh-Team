import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  STUDY_LANGUAGES,
  buildLocalFallbackPageAnalysis,
  formatDuration,
  formatLocalDateKey,
  isDailyReminderDue,
  isRtlLanguage,
  mergeIncrementalSummaries,
  planResumePages,
  runWithConcurrency,
  scoreTestAttempt,
  selectSmtpProviderConfig,
  validateStudyMetadata,
} from '../src/shared/study-utils.ts';

describe('runWithConcurrency', () => {
  it('enforces bounded parallel concurrency and isolates errors', async () => {
    const items = [1, 2, 3, 4, 5, 6];
    const outcome = await runWithConcurrency(items, 2, async (n) => {
      await new Promise((r) => setTimeout(r, 15));
      if (n === 4) {
        throw new Error('simulated page failure');
      }
      return n * 10;
    });

    assert.equal(outcome.maxObservedActive <= 2, true);
    assert.equal(outcome.results[0].status, 'fulfilled');
    assert.equal(outcome.results[3].status, 'rejected');
    assert.equal(outcome.results[5].status, 'fulfilled');
    if (outcome.results[5].status === 'fulfilled') {
      assert.equal(outcome.results[5].value, 60);
    }
  });
});

describe('planResumePages (interrupted upload recovery)', () => {
  it('skips already-completed pages and queues pending + failed pages', () => {
    const plan = planResumePages(5, [
      { pageNumber: 1, status: 'completed' },
      { pageNumber: 2, status: 'completed' },
      { pageNumber: 3, status: 'failed' },
    ]);

    assert.deepEqual(plan.completedPages, [1, 2]);
    assert.deepEqual(plan.failedPages, [3]);
    assert.deepEqual(plan.pagesToProcess, [3, 4, 5]);
    assert.equal(plan.completionPercent, 40);
  });
});

describe('scoreTestAttempt', () => {
  it('computes marks, percentage, skipped questions, and topic accuracy accurately', () => {
    const result = scoreTestAttempt(
      [
        { id: 1, topic: 'Optics', correctIndex: 2, marks: 2 },
        { id: 2, topic: 'Optics', correctIndex: 0, marks: 1 },
        { id: 3, topic: 'Electricity', correctIndex: 1, marks: 2 },
      ],
      [
        { questionId: 1, selectedIndex: 2 }, // correct (+2)
        { questionId: 2, selectedIndex: 3 }, // wrong (0)
        { questionId: 3, selectedIndex: null }, // skipped (0)
      ],
    );

    assert.equal(result.totalQuestions, 3);
    assert.equal(result.answeredCount, 2);
    assert.equal(result.correctCount, 1);
    assert.equal(result.wrongCount, 1);
    assert.equal(result.score, 2);
    assert.equal(result.maxScore, 5);
    assert.equal(result.percentage, 40);
    assert.equal(result.topicBreakdown.length, 2);
    const optics = result.topicBreakdown.find((t) => t.topic === 'Optics');
    assert.equal(optics?.accuracyPercent, 50);
  });
});

describe('buildLocalFallbackPageAnalysis (English & Hindi)', () => {
  it('generates structured English summary and 4-option MCQs from text', () => {
    const res = buildLocalFallbackPageAnalysis({
      pageNumber: 1,
      extractedText:
        'Photosynthesis converts sunlight into chemical energy inside chloroplasts. Chlorophyll absorbs solar radiation efficiently during daytime.',
      subject: 'Science',
      studentClass: 10,
      board: 'MP Board',
    });

    assert.equal(res.providerUsed, 'local-fallback');
    assert.ok(res.summary.length > 20);
    assert.ok(res.mcqs.length >= 1);
    assert.equal(res.mcqs[0].options.length, 4);
  });

  it('detects Hindi Devanagari text and builds Hindi MCQs', () => {
    const res = buildLocalFallbackPageAnalysis({
      pageNumber: 2,
      extractedText:
        'प्रकाश संश्लेषण प्रक्रिया में पौधे सूर्य के प्रकाश की सहायता से भोजन बनाते हैं। क्लोरोफिल पत्तियों को हरा रंग प्रदान करता है।',
      subject: 'Science',
      studentClass: 10,
      board: 'MP Board',
    });

    assert.equal(res.providerUsed, 'local-fallback');
    assert.ok(res.ocrTextHi.includes('क्लोरोफिल'));
    assert.ok(res.summaryHi.length > 15);
    assert.ok(res.mcqs.length >= 1);
    assert.equal(res.mcqs[0].optionsHi.length, 4);
  });

  it('safely informs user when pure image has no extracted text', () => {
    const res = buildLocalFallbackPageAnalysis({
      pageNumber: 1,
      extractedText: '',
      subject: 'Mathematics',
      studentClass: 10,
      board: 'CBSE',
    });

    assert.equal(res.providerUsed, 'local-fallback');
    assert.equal(res.mcqs.length, 0);
    assert.ok(res.fallbackNotice);
  });
});

describe('helpers', () => {
  it('validates class bounds, boards, and formats durations', () => {
    const meta = validateStudyMetadata({
      studentClass: 99,
      board: 'Unknown',
      subject: 'Physics',
      language: 'hi',
    });
    assert.equal(meta.studentClass, 10);
    assert.equal(meta.board, 'MP Board');
    assert.equal(meta.subject, 'Physics');
    assert.equal(meta.language, 'hi');
    assert.equal(formatDuration(125), '02:05');
  });

  it('merges incremental summaries in ascending page order', () => {
    const merged = mergeIncrementalSummaries([
      { pageNumber: 2, summary: 'Second page', summaryHi: 'दूसरा पृष्ठ' },
      { pageNumber: 1, summary: 'First page', summaryHi: 'पहला पृष्ठ' },
    ]);
    assert.ok(merged.overallSummary.startsWith('Page 1: First page'));
    assert.ok(merged.overallSummaryHi.startsWith('पृष्ठ 1: पहला पृष्ठ'));
  });
});

describe('multi-language & RTL support', () => {
  it('supports Hindi, English, Marathi, Gujarati, Bengali, Tamil, Telugu, and Urdu', () => {
    const codes = STUDY_LANGUAGES.map((l) => l.code);
    for (const expected of ['bilingual', 'hi', 'en', 'mr', 'gu', 'bn', 'ta', 'te', 'ur'] as const) {
      assert.ok(codes.includes(expected), `Missing language ${expected}`);
      const validated = validateStudyMetadata({ language: expected });
      assert.equal(validated.language, expected);
    }
    assert.equal(isRtlLanguage('ur'), true);
    assert.equal(isRtlLanguage('hi'), false);
    assert.equal(isRtlLanguage('ta'), false);
  });
});

describe('isDailyReminderDue', () => {
  const evening = new Date(2026, 11, 29, 19, 30, 0);
  const morning = new Date(2026, 11, 29, 9, 0, 0);
  const todayKey = formatLocalDateKey(evening);

  it('respects enabled flag, scheduled time, snooze date, and daily completion', () => {
    assert.equal(
      isDailyReminderDue({ enabled: false, reminderTime: '18:00', lastSnoozedDate: '', hasActivityToday: false, now: evening }),
      false,
    );
    assert.equal(
      isDailyReminderDue({ enabled: true, reminderTime: '18:00', lastSnoozedDate: '', hasActivityToday: false, now: morning }),
      false,
    );
    assert.equal(
      isDailyReminderDue({ enabled: true, reminderTime: '18:00', lastSnoozedDate: '', hasActivityToday: false, now: evening }),
      true,
    );
    assert.equal(
      isDailyReminderDue({ enabled: true, reminderTime: '18:00', lastSnoozedDate: todayKey, hasActivityToday: false, now: evening }),
      false,
    );
    assert.equal(
      isDailyReminderDue({ enabled: true, reminderTime: '18:00', lastSnoozedDate: '', hasActivityToday: true, now: evening }),
      false,
    );
  });
});

describe('selectSmtpProviderConfig', () => {
  it('prioritizes Brevo when both are configured, falls back to Resend, then fallback-log', () => {
    const both = selectSmtpProviderConfig({
      BREVO_SMTP_USER: 'brevo-user',
      BREVO_SMTP_PASS: 'brevo-pass',
      RESEND_API_KEY: 're_test',
      MAIL_FROM_EMAIL: 'noreply@example.com',
    });
    assert.equal(both.provider, 'brevo');
    assert.equal(both.host, 'smtp-relay.brevo.com');
    assert.equal(both.port, 587);

    const resendOnly = selectSmtpProviderConfig({
      RESEND_API_KEY: 're_test',
      MAIL_FROM_EMAIL: 'noreply@example.com',
    });
    assert.equal(resendOnly.provider, 'resend');
    assert.equal(resendOnly.host, 'smtp.resend.com');
    assert.equal(resendOnly.port, 465);
    assert.equal(resendOnly.secure, true);

    const none = selectSmtpProviderConfig({});
    assert.equal(none.provider, 'fallback-log');
  });
});
