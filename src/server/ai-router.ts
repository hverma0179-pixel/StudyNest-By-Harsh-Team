import { GoogleGenAI } from '@google/genai';
import {
  buildLocalFallbackPageAnalysis,
  getLanguageMeta,
  type GeneratedMcq,
  type PageAnalysisResult,
} from '../shared/study-utils.ts';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env['GEMINI_API_KEY']?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function isCloudflareConfigured(): boolean {
  return Boolean(
    process.env['CLOUDFLARE_ACCOUNT_ID']?.trim() &&
      process.env['CLOUDFLARE_API_TOKEN']?.trim(),
  );
}

function sanitizeMcqs(raw: unknown, fallbackTopic: string): GeneratedMcq[] {
  if (!Array.isArray(raw)) return [];
  const clean: GeneratedMcq[] = [];
  for (const item of raw.slice(0, 4)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const question = typeof obj['question'] === 'string' ? obj['question'].trim() : '';
    const rawOptions = Array.isArray(obj['options']) ? obj['options'] : [];
    const options = rawOptions.map((o) => String(o ?? '').trim()).filter(Boolean);
    if (!question || options.length < 4) continue;

    const rawOptionsHi = Array.isArray(obj['optionsHi']) ? obj['optionsHi'] : [];
    const optionsHi =
      rawOptionsHi.length >= 4
        ? (rawOptionsHi.slice(0, 4).map((o) => String(o ?? '').trim()) as [string, string, string, string])
        : (options.slice(0, 4) as [string, string, string, string]);

    const rawCorrect = Number(obj['correctIndex']);
    const correctIndex = Number.isInteger(rawCorrect) && rawCorrect >= 0 && rawCorrect <= 3 ? rawCorrect : 0;

    const rawDiff = obj['difficulty'];
    const difficulty: 'easy' | 'medium' | 'hard' =
      rawDiff === 'easy' || rawDiff === 'hard' ? rawDiff : 'medium';

    clean.push({
      topic: typeof obj['topic'] === 'string' && obj['topic'].trim() ? obj['topic'].trim() : fallbackTopic,
      question,
      questionHi: typeof obj['questionHi'] === 'string' ? obj['questionHi'].trim() : '',
      options: options.slice(0, 4) as [string, string, string, string],
      optionsHi,
      correctIndex,
      explanation:
        typeof obj['explanation'] === 'string' && obj['explanation'].trim()
          ? obj['explanation'].trim()
          : 'Review the key concept from this study page.',
      explanationHi: typeof obj['explanationHi'] === 'string' ? obj['explanationHi'].trim() : '',
      marks: Number.isInteger(Number(obj['marks'])) && Number(obj['marks']) >= 1 ? Math.min(5, Number(obj['marks'])) : 1,
      difficulty,
    });
  }
  return clean;
}

const PAGE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    topic: { type: 'string' },
    ocrText: { type: 'string' },
    ocrTextHi: { type: 'string' },
    summary: { type: 'string' },
    summaryHi: { type: 'string' },
    keyTerms: { type: 'array', items: { type: 'string' } },
    mcqs: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          topic: { type: 'string' },
          question: { type: 'string' },
          questionHi: { type: 'string' },
          options: { type: 'array', items: { type: 'string' } },
          optionsHi: { type: 'array', items: { type: 'string' } },
          correctIndex: { type: 'integer' },
          explanation: { type: 'string' },
          explanationHi: { type: 'string' },
          marks: { type: 'integer' },
          difficulty: { type: 'string' },
        },
        required: ['topic', 'question', 'options', 'correctIndex', 'explanation'],
      },
    },
  },
  required: ['topic', 'ocrText', 'summary', 'keyTerms', 'mcqs'],
} as const;

async function analyzeWithGemini(params: {
  pageNumber: number;
  imageBase64?: string;
  imageMimeType?: string;
  extractedText?: string;
  studentClass: number;
  board: string;
  subject: string;
  language: string;
  focusMode?: 'full' | 'ocr-summary';
}): Promise<PageAnalysisResult> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const langMeta = getLanguageMeta(params.language);
  const localizedInstruction =
    langMeta.code === 'en'
      ? 'Keep `summaryHi`, `ocrTextHi`, `questionHi`, `optionsHi`, and `explanationHi` concise in English or empty.'
      : langMeta.code === 'ur'
        ? `Write \`ocrTextHi\`, \`summaryHi\`, \`questionHi\`, \`optionsHi\` (4 strings), and \`explanationHi\` in natural ${langMeta.aiName} using proper right-to-left Urdu script, while keeping English in the primary fields (\`summary\`, \`question\`, \`options\`, \`explanation\`).`
        : `Write \`ocrTextHi\`, \`summaryHi\`, \`questionHi\`, \`optionsHi\` (4 strings), and \`explanationHi\` accurately in ${langMeta.aiName}, while keeping clear English in the primary fields (\`summary\`, \`question\`, \`options\`, \`explanation\`).`;

  const mcqTask =
    params.focusMode === 'ocr-summary'
      ? `5. Generate 1 fast board-exam 4-option MCQ (\`mcqs\`) in English and ${langMeta.aiName} while Cloudflare Workers AI generates additional MCQs in parallel.`
      : `5. Generate 2 to 3 board-exam style 4-option MCQs (\`mcqs\`) with exact \`options\` (4 strings), \`optionsHi\` (4 ${langMeta.aiName} strings), \`correctIndex\` (0-3), \`explanation\`, \`explanationHi\`, \`marks\` (1 or 2), and \`difficulty\`.`;

  const prompt = [
    `You are StudyNest OCR & Exam Tutor for Indian school students (Class ${params.studentClass}, ${params.board}, Subject: ${params.subject}, Target language: ${langMeta.aiName}).`,
    `Analyze Page ${params.pageNumber}.`,
    'Tasks:',
    `1. Perform accurate OCR for English and ${langMeta.aiName} printed or handwritten text visible on the page.`,
    '2. Identify a concise topic label (2-4 words).',
    `3. Write a crisp incremental revision summary in English (\`summary\`) and ${langMeta.aiName} (\`summaryHi\`).`,
    `4. List 4-6 key terms/formulas (\`keyTerms\`).`,
    mcqTask,
    localizedInstruction,
    params.extractedText?.trim()
      ? `Hint — embedded PDF text layer:\n${params.extractedText.slice(0, 6000)}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const inputBlocks: Array<
    | { type: 'image'; mime_type: string; data: string }
    | { type: 'text'; text: string }
  > = [];

  if (params.imageBase64 && params.imageMimeType) {
    inputBlocks.push({
      type: 'image',
      mime_type: params.imageMimeType,
      data: params.imageBase64,
    });
  }
  inputBlocks.push({ type: 'text', text: prompt });

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: inputBlocks,
    system_instruction: `Return strictly valid JSON matching the requested schema. Preserve ${langMeta.aiName} script accurately and keep explanations student-friendly for MP Board and CBSE Class 1-12.`,
    generation_config: { thinking_level: 'low' },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: PAGE_JSON_SCHEMA as unknown as Record<string, unknown>,
    },
    store: false,
  });

  const rawJson = interaction.output_text?.trim();
  if (!rawJson) {
    throw new Error('Gemini returned an empty response for this page.');
  }

  const parsed = JSON.parse(rawJson) as Record<string, unknown>;
  const topic =
    typeof parsed['topic'] === 'string' && parsed['topic'].trim()
      ? parsed['topic'].trim()
      : `${params.subject} Page ${params.pageNumber}`;

  return {
    topic,
    ocrText: typeof parsed['ocrText'] === 'string' ? parsed['ocrText'].trim() : '',
    ocrTextHi: typeof parsed['ocrTextHi'] === 'string' ? parsed['ocrTextHi'].trim() : '',
    summary: typeof parsed['summary'] === 'string' ? parsed['summary'].trim() : '',
    summaryHi: typeof parsed['summaryHi'] === 'string' ? parsed['summaryHi'].trim() : '',
    keyTerms: Array.isArray(parsed['keyTerms'])
      ? parsed['keyTerms'].map((t) => String(t).trim()).filter(Boolean).slice(0, 8)
      : [],
    mcqs: sanitizeMcqs(parsed['mcqs'], topic),
    providerUsed: 'gemini',
  };
}

async function analyzeWithCloudflareAI(params: {
  pageNumber: number;
  extractedText: string;
  studentClass: number;
  board: string;
  subject: string;
  language?: string;
}): Promise<PageAnalysisResult> {
  const accountId = process.env['CLOUDFLARE_ACCOUNT_ID']?.trim();
  const token = process.env['CLOUDFLARE_API_TOKEN']?.trim();
  const model = process.env['CLOUDFLARE_AI_MODEL']?.trim() || '@cf/meta/llama-3.1-8b-instruct';
  if (!accountId || !token) {
    throw new Error('Cloudflare Workers AI credentials not configured.');
  }
  if (!params.extractedText.trim()) {
    throw new Error('Cloudflare free text model requires extracted text from PDF/notes.');
  }

  const langMeta = getLanguageMeta(params.language);
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${model}`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messages: [
        {
          role: 'system',
          content: `You are StudyNest Quiz Tutor. Return STRICT valid JSON only (no markdown fences) with keys: topic, summary, summaryHi (${langMeta.aiName}), keyTerms (string[]), mcqs (array of 2-3 objects with keys: topic, question, questionHi, options (4 strings), optionsHi (4 strings in ${langMeta.aiName}), correctIndex (0-3), explanation, explanationHi, marks (1 or 2), difficulty ("easy"|"medium"|"hard")).`,
        },
        {
          role: 'user',
          content: `Class ${params.studentClass} ${params.board} ${params.subject} Page ${params.pageNumber} (Target language: ${langMeta.aiName}):\n${params.extractedText.slice(0, 4000)}`,
        },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`Cloudflare Workers AI failed (${response.status})`);
  }
  const data = (await response.json()) as { result?: { response?: string } };
  const text = data.result?.response?.trim() ?? '';
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('Cloudflare Workers AI returned non-JSON output.');
  }
  const parsed = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
  const topic =
    typeof parsed['topic'] === 'string' && parsed['topic'].trim()
      ? parsed['topic'].trim()
      : `${params.subject} Page ${params.pageNumber}`;

  return {
    topic,
    ocrText: params.extractedText.trim(),
    ocrTextHi: typeof parsed['ocrTextHi'] === 'string' ? parsed['ocrTextHi'].trim() : '',
    summary: typeof parsed['summary'] === 'string' ? parsed['summary'].trim() : '',
    summaryHi: typeof parsed['summaryHi'] === 'string' ? parsed['summaryHi'].trim() : '',
    keyTerms: Array.isArray(parsed['keyTerms'])
      ? parsed['keyTerms'].map((t) => String(t).trim()).filter(Boolean).slice(0, 8)
      : [],
    mcqs: sanitizeMcqs(parsed['mcqs'], topic),
    providerUsed: 'cloudflare',
  };
}

function mergeHybridResults(geminiRes: PageAnalysisResult, cfRes: PageAnalysisResult): PageAnalysisResult {
  const seenQuestions = new Set<string>();
  const combinedMcqs: GeneratedMcq[] = [];

  for (const mcq of [...geminiRes.mcqs, ...cfRes.mcqs]) {
    const key = mcq.question.toLowerCase().replace(/\s+/g, ' ').trim();
    if (!seenQuestions.has(key)) {
      seenQuestions.add(key);
      combinedMcqs.push(mcq);
    }
    if (combinedMcqs.length >= 5) break;
  }

  const keyTerms = Array.from(new Set([...geminiRes.keyTerms, ...cfRes.keyTerms])).slice(0, 10);

  return {
    topic: geminiRes.topic || cfRes.topic,
    ocrText: geminiRes.ocrText || cfRes.ocrText,
    ocrTextHi: geminiRes.ocrTextHi || cfRes.ocrTextHi,
    summary: geminiRes.summary || cfRes.summary,
    summaryHi: geminiRes.summaryHi || cfRes.summaryHi,
    keyTerms,
    mcqs: combinedMcqs,
    providerUsed: 'gemini+cloudflare',
  };
}

/**
 * Dual-AI fast hybrid router:
 * - When BOTH Gemini and Cloudflare Workers AI are configured and text is present,
 *   they run IN PARALLEL (`Promise.allSettled`) so OCR/summary and MCQs complete together fast.
 * - For image-only scans, Gemini performs multimodal Hindi/English OCR first and Cloudflare
 *   optionally enriches MCQs from the extracted text.
 * - Falls back cleanly to single provider -> deterministic local fallback.
 */
export async function analyzeStudyPageWithFallback(params: {
  pageNumber: number;
  imageBase64?: string;
  imageMimeType?: string;
  extractedText?: string;
  studentClass: number;
  board: string;
  subject: string;
  language: string;
}): Promise<PageAnalysisResult> {
  const errors: string[] = [];
  const hasGemini = Boolean(getGeminiClient());
  const hasCloudflare = isCloudflareConfigured();
  const hasText = Boolean(params.extractedText && params.extractedText.trim().length >= 30);

  // Fast Parallel Mode: Run Gemini + Cloudflare Workers AI together!
  if (hasGemini && hasCloudflare && hasText) {
    const [geminiOutcome, cfOutcome] = await Promise.allSettled([
      analyzeWithGemini({ ...params, focusMode: 'ocr-summary' }),
      analyzeWithCloudflareAI({
        pageNumber: params.pageNumber,
        extractedText: params.extractedText!,
        studentClass: params.studentClass,
        board: params.board,
        subject: params.subject,
        language: params.language,
      }),
    ]);

    if (geminiOutcome.status === 'fulfilled' && cfOutcome.status === 'fulfilled') {
      return mergeHybridResults(geminiOutcome.value, cfOutcome.value);
    }
    if (geminiOutcome.status === 'fulfilled') {
      const cfErr = cfOutcome.status === 'rejected' ? String(cfOutcome.reason) : '';
      return {
        ...geminiOutcome.value,
        fallbackNotice: cfErr
          ? `Processed with Gemini (Cloudflare skipped: ${cfErr.slice(0, 120)}).`
          : undefined,
      };
    }
    if (cfOutcome.status === 'fulfilled') {
      const gErr = geminiOutcome.status === 'rejected' ? String(geminiOutcome.reason) : '';
      return {
        ...cfOutcome.value,
        fallbackNotice: gErr
          ? `Processed with Cloudflare Workers AI (Gemini skipped: ${gErr.slice(0, 120)}).`
          : undefined,
      };
    }

    errors.push(
      `Gemini: ${geminiOutcome.reason instanceof Error ? geminiOutcome.reason.message : 'failed'}`,
      `Cloudflare AI: ${cfOutcome.reason instanceof Error ? cfOutcome.reason.message : 'failed'}`,
    );
  } else {
    // Image-only scan or single provider configured
    if (hasGemini) {
      try {
        const geminiRes = await analyzeWithGemini({
          ...params,
          focusMode: hasCloudflare ? 'ocr-summary' : 'full',
        });

        // Enrich with Cloudflare Workers AI MCQs using Gemini's extracted OCR text
        if (hasCloudflare && geminiRes.ocrText.trim().length >= 30 && geminiRes.mcqs.length < 3) {
          try {
            const cfRes = await analyzeWithCloudflareAI({
              pageNumber: params.pageNumber,
              extractedText: geminiRes.ocrText,
              studentClass: params.studentClass,
              board: params.board,
              subject: params.subject,
              language: params.language,
            });
            return mergeHybridResults(geminiRes, cfRes);
          } catch {
            // Keep Gemini result cleanly if Cloudflare enrichment fails
          }
        }
        return geminiRes;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gemini unavailable';
        errors.push(`Gemini: ${msg}`);
        console.warn(`[StudyNest AI] Gemini failed on page ${params.pageNumber}:`, msg);
      }
    }

    if (hasCloudflare) {
      try {
        return await analyzeWithCloudflareAI({
          pageNumber: params.pageNumber,
          extractedText: params.extractedText ?? '',
          studentClass: params.studentClass,
          board: params.board,
          subject: params.subject,
          language: params.language,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Cloudflare AI unavailable';
        errors.push(`Cloudflare AI: ${msg}`);
      }
    }
  }

  // Deterministic local fallback
  return buildLocalFallbackPageAnalysis({
    pageNumber: params.pageNumber,
    extractedText: params.extractedText ?? '',
    studentClass: params.studentClass,
    board: params.board,
    subject: params.subject,
    notice:
      errors.length > 0
        ? `Using local fallback (${errors.join(' · ')}).`
        : 'Using local fallback because no external AI provider responded.',
  });
}
