import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PreparedPagePayload {
  pageNumber: number;
  pageHash: string;
  imageBase64: string;
  imageMimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  extractedText: string;
}

export async function computeFileFingerprint(file: File): Promise<string> {
  const meta = `${file.name}:${file.size}:${file.lastModified}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(meta);
    const buffer = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(buffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 32);
  }
  return meta.slice(0, 32);
}

async function computeQuickHash(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input.slice(0, 8000));
    const buffer = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(buffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 24);
  }
  return String(input.length);
}

export async function loadPdfDocument(file: File) {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  return loadingTask.promise;
}

export async function renderPdfPage(
  pdfDoc: pdfjsLib.PDFDocumentProxy,
  pageNumber: number,
  maxWidth = 1280,
): Promise<PreparedPagePayload> {
  const page = await pdfDoc.getPage(pageNumber);

  // Extract embedded text layer if present (used as OCR hint and for local fallback)
  let extractedText = '';
  try {
    const textContent = await page.getTextContent();
    extractedText = textContent.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  } catch {
    extractedText = '';
  }

  const baseViewport = page.getViewport({ scale: 1 });
  const scale = Math.min(2, maxWidth / Math.max(1, baseViewport.width));
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error(`Could not prepare canvas for page ${pageNumber}.`);
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvas, canvasContext: ctx, viewport }).promise;
  const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
  const imageBase64 = dataUrl.split(',')[1] ?? '';
  const pageHash = await computeQuickHash(imageBase64);

  return {
    pageNumber,
    pageHash,
    imageBase64,
    imageMimeType: 'image/jpeg',
    extractedText,
  };
}

export async function compressImageFile(
  file: File,
  pageNumber: number,
  maxWidth = 1400,
): Promise<PreparedPagePayload> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`Unable to read image ${file.name}.`));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error(`Unable to decode image ${file.name}.`));
    el.src = dataUrl;
  });

  const ratio = Math.min(1, maxWidth / Math.max(1, img.width));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(img.width * ratio));
  canvas.height = Math.max(1, Math.floor(img.height * ratio));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not prepare image compression canvas.');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const jpegUrl = canvas.toDataURL('image/jpeg', 0.8);
  const imageBase64 = jpegUrl.split(',')[1] ?? '';
  const pageHash = await computeQuickHash(imageBase64);

  return {
    pageNumber,
    pageHash,
    imageBase64,
    imageMimeType: 'image/jpeg',
    extractedText: '',
  };
}
