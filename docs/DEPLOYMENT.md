# StudyNest Deployment Guide

This guide covers deploying **StudyNest** on **Render** with **Supabase PostgreSQL** and **Gemini + Cloudflare Workers AI (parallel hybrid mode)**.

---

## 1. Environment Variables

Configure these variables on your server (never expose private keys in client code):

| Variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | Recommended | Multimodal OCR (Hindi Devanagari + English) & bilingual summaries |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_AI_MODEL` | Recommended | Free Workers AI model (`@cf/meta/llama-3.1-8b-instruct`) running **in parallel** with Gemini for faster MCQs |
| `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME` | Required | PostgreSQL connection parameters (used by `src/db/index.ts`) |
| `ADMIN_EMAILS` | Recommended | Comma-separated emails allowed to open **Admin Reports** |
| `BREVO_SMTP_USER`, `BREVO_SMTP_PASS` | Optional | Brevo SMTP relay credentials (`smtp-relay.brevo.com:587`) for automatic test result emails (preferred when set) |
| `RESEND_API_KEY` | Optional | Resend SMTP API key (`smtp.resend.com:465`, user `resend`) used when Brevo is not configured |
| `MAIL_FROM_EMAIL`, `MAIL_FROM_NAME` | Optional | Verified sender email and display name (default `StudyNest`) for test scorecard emails |
| `PROCESSING_CONCURRENCY` | Optional | Bounded parallel page limit (`1`–`4`, default `2`) |
| `MAX_PDF_MB` | Optional | Maximum upload size in MB (default `40`) |

Supported study languages: Bilingual (`bilingual`), Hindi (`hi`), English (`en`), Marathi (`mr`), Gujarati (`gu`), Bengali (`bn`), Tamil (`ta`), Telugu (`te`), and Urdu (`ur`, with automatic RTL layout).

---

## 2. How Fast Dual-AI Mode Works (`gemini+cloudflare`)

When both `GEMINI_API_KEY` and `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_API_TOKEN` are set:

1. **Text-rich PDF pages & pasted notes**: Gemini (`gemini-helium`) and Cloudflare Workers AI (`@cf/meta/llama-3.1-8b-instruct`) execute **together in parallel** (`Promise.allSettled`). Gemini handles Hindi/English OCR + crisp summaries + 1 fast MCQ while Cloudflare generates additional 4-option MCQs at the same time — results merge cleanly under `providerUsed: "gemini+cloudflare"`.
2. **Scanned image-only pages**: Gemini extracts Devanagari/English text via vision first; if extra MCQs are needed, Cloudflare enriches MCQs from that extracted text.
3. **Resilience**: If either provider hits a free-tier rate limit (`429`) or network error, the other provider's output is saved immediately without failing the page.
4. **Local Fallback**: If both cloud providers are unavailable, StudyNest uses its deterministic local Hindi/English text fallback.

---

## 3. Supabase PostgreSQL Setup (External Deployment)

1. Create a Supabase project in the region closest to your students (e.g., `ap-south-1` Mumbai).
2. Open **SQL Editor** and run `supabase/schema.sql`.
3. Copy your Postgres host, user, password, and database name (`postgres`) from **Project Settings → Database**.
4. Set `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME` in Render Environment Variables.

---

## 4. Render Web Service Hosting

1. Push this repository to GitHub/GitLab.
2. On Render, select **New → Blueprint** (detects `render.yaml`) or create a **Web Service**:
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `NODE_ENV=production npm start`
   - **Health Check Path**: `/api/health`
3. Add the environment variables from Section 1 in Render's **Environment** tab.

---

## 5. Free-Service Limits & Provider Restrictions

| Service | Free-Tier Limits | Restrictions & StudyNest Safeguards |
| --- | --- | --- |
| **Render Web Service** | 512 MB RAM, 0.1 CPU, spins down after 15 min idle | PDF pages render in browser (no Poppler/Tesseract OOM crashes). Cold starts take 30–60s |
| **Supabase PostgreSQL** | 500 MB DB, pauses after 7 days inactivity | Stores compact OCR text/summaries instead of raw PDF binaries |
| **Gemini API** | Model-dependent RPM/RPD quotas | `PROCESSING_CONCURRENCY=2` avoids 429 bursts |
| **Cloudflare Workers AI** | ~10,000 Neurons/day free allowance | Runs in parallel with Gemini for fast MCQ generation; falls back cleanly on quota limit |
| **Brevo SMTP** | 300 free emails/day | Preferred mailer when configured (`smtp-relay.brevo.com:587`) for automatic test scorecards |
| **Resend SMTP** | 100 free emails/day | Alternative mailer (`smtp.resend.com:465`, user `resend`); requires a verified sender |
| **Local Fallback** | Unlimited, zero cost | Works for text PDFs & pasted notes; cannot OCR pure images without AI vision |

---

## 6. Automated Tests

```bash
npm test
npm run lint
npm run build
```
