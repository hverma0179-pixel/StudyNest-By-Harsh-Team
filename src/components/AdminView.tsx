import { useEffect, useState } from 'react';
import { BarChart3, ShieldCheck, Server, AlertTriangle, Sparkles } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { AdminReportData, UserProfile } from '../types.ts';

interface AdminViewProps {
  user: UserProfile | null;
  onSignIn: () => void;
}

const COMING_SOON_ITEMS = [
  {
    title: 'Offline PWA Study Packs',
    horizon: 'Q1 2027',
    description:
      'Download processed chapter summaries and topic MCQs directly to your phone so you can revise smoothly without mobile data or school Wi-Fi.',
  },
  {
    title: 'Handwritten Math Step Grading',
    horizon: 'Q1 2027',
    description:
      'Snap a photo of your Class 10 quadratic equation or geometry steps and get line-by-line checking aligned with MP Board and CBSE marking schemes.',
  },
  {
    title: 'Parent Weekly Summary Mode',
    horizon: 'Q2 2027',
    description:
      'Optional weekly digest sent via Brevo or Resend showing chapters completed, daily study streaks, and strong vs. weak subjects.',
  },
  {
    title: 'Voice-Read Revision Cards',
    horizon: 'Q2 2027',
    description:
      'Listen to chapter summaries read aloud in Hindi, English, Marathi, Gujarati, Bengali, Tamil, Telugu, and Urdu while commuting.',
  },
  {
    title: 'Teacher Classroom Assignments',
    horizon: 'Q3 2027',
    description:
      'Create a class code, share timed board-style MCQ sheets with students, and export class-wide topic accuracy sheets in one click.',
  },
];

export function AdminView({ user, onSignIn }: AdminViewProps) {
  const [tab, setTab] = useState<'reports' | 'docs' | 'roadmap'>(
    user?.role === 'admin' ? 'reports' : 'docs',
  );
  const [report, setReport] = useState<AdminReportData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user?.role === 'admin' && tab === 'reports') {
      setLoading(true);
      setError(null);
      authFetch('/api/admin/reports')
        .then(async (r) => {
          const data = await r.json();
          if (!r.ok) throw new Error(data.error || 'Unable to load reports.');
          return data as AdminReportData;
        })
        .then(setReport)
        .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load reports.'))
        .finally(() => setLoading(false));
    }
  }, [user, tab]);

  return (
    <div className="space-y-8 pb-20 sn-enter">
      <div className="rounded-3xl bg-white bg-tech-grid border border-[#D2E1DD] p-6 sm:p-8 shadow-[var(--shadow-card)] flex flex-col sm:flex-row sm:items-end justify-between gap-5">
        <div className="space-y-1.5 max-w-2xl">
          <p className="text-xs font-mono font-medium text-[#0D7366]">
            Analytics · Deployment · Product Roadmap
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[#0C2321]">
            Reports &amp; Deployment Guide
          </h1>
          <p className="text-sm text-[#46615E]">
            Platform insights for admins, free-tier setup for Render, PostgreSQL, Brevo &amp;
            Resend SMTP, and what is coming next.
          </p>
        </div>

        <div className="inline-flex p-1 bg-[#EAF3F1] rounded-xl border border-[#D2E1DD] self-start shrink-0">
          <button
            type="button"
            onClick={() => setTab('reports')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'reports' ? 'bg-white text-[#0F2927]' : 'text-[#4A6562]'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Admin Reports</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('docs')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'docs' ? 'bg-white text-[#0F2927]' : 'text-[#4A6562]'
            }`}
          >
            <Server className="w-3.5 h-3.5" />
            <span>Deploy &amp; Limits</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('roadmap')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'roadmap' ? 'bg-white text-[#0F2927]' : 'text-[#4A6562]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Coming Soon</span>
          </button>
        </div>
      </div>

      {tab === 'reports' ? (
        !user ? (
          <div className="bg-white border border-[#D5E4E0] rounded-xl p-10 text-center space-y-4">
            <ShieldCheck className="w-10 h-10 text-[#0D7366] mx-auto" />
            <h2 className="text-xl font-semibold text-[#0F2927]">Admin Sign-In Required</h2>
            <p className="text-sm text-[#4A6562]">
              Sign in with an authorized admin account to inspect student progress and upload
              reports.
            </p>
            <button
              type="button"
              onClick={onSignIn}
              className="px-5 py-2.5 text-sm font-medium text-white bg-[#0D7366] hover:bg-[#0A5C52] rounded-lg cursor-pointer"
            >
              Sign In
            </button>
          </div>
        ) : user.role !== 'admin' ? (
          <div className="bg-white border border-[#D5E4E0] rounded-xl p-10 text-center space-y-3">
            <AlertTriangle className="w-8 h-8 text-[#B45309] mx-auto" />
            <h2 className="text-lg font-semibold text-[#0F2927]">Restricted to Admins</h2>
            <p className="text-sm text-[#4A6562] max-w-md mx-auto">
              Your account ({user.email}) is signed in as a student. Add your email to{' '}
              <span className="font-mono">ADMIN_EMAILS</span> in server environment variables to
              unlock platform-wide reports.
            </p>
          </div>
        ) : loading ? (
          <div className="bg-white border border-[#D5E4E0] rounded-xl p-12 text-center text-sm text-[#4A6562]">
            Loading platform reports...
          </div>
        ) : error ? (
          <div className="bg-[#FFF1F2] border border-[#FECDD3] rounded-xl p-6 text-sm text-[#9F1239]">
            {error}
          </div>
        ) : report ? (
          <div className="space-y-8">
            <div className="grid grid-cols-2 lg:grid-cols-4 rounded-3xl bg-[#0B2825] bg-tech-grid-dark text-white overflow-hidden divide-y lg:divide-y-0 lg:divide-x divide-white/10 shadow-[var(--shadow-elevated)]">
              <div className="p-6">
                <p className="text-xs text-[#B7DDD3]">Registered Students</p>
                <p className="mt-1.5 font-mono text-3xl font-semibold tabular-nums">
                  {report.totals.students}
                </p>
              </div>
              <div className="p-6">
                <p className="text-xs text-[#B7DDD3]">Chapters &amp; Pages</p>
                <p className="mt-1.5 font-mono text-3xl font-semibold tabular-nums">
                  {report.totals.documents} / {report.totals.pagesCompleted}
                </p>
              </div>
              <div className="p-6">
                <p className="text-xs text-[#B7DDD3]">Generated MCQs</p>
                <p className="mt-1.5 font-mono text-3xl font-semibold tabular-nums">
                  {report.totals.mcqs}
                </p>
              </div>
              <div className="p-6">
                <p className="text-xs text-[#B7DDD3]">Avg Test Score</p>
                <p className="mt-1.5 font-mono text-3xl font-semibold text-[#6EE7B7] tabular-nums">
                  {report.totals.averageScorePercent}%
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="sn-card rounded-2xl p-6 space-y-5">
                <h2 className="text-base font-semibold text-[#0C2321]">Usage by Board</h2>
                {report.byBoard.length === 0 ? (
                  <p className="text-sm text-[#46615E]">No chapters uploaded yet.</p>
                ) : (
                  <div className="space-y-4">
                    {(() => {
                      const maxDocs = Math.max(1, ...report.byBoard.map((r) => r.documents));
                      return report.byBoard.map((row) => (
                        <div key={row.board} className="space-y-1.5">
                          <div className="flex items-center justify-between text-sm">
                            <span className="font-medium text-[#0C2321]">{row.board}</span>
                            <span className="font-mono text-xs text-[#46615E] tabular-nums">
                              {row.documents} ch · {row.pages} pages
                            </span>
                          </div>
                          <div className="h-2 w-full bg-[#EAF3F1] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-[#0D7366] to-[#10B981] rounded-full"
                              style={{ width: `${Math.max(8, Math.round((row.documents / maxDocs) * 100))}%` }}
                            />
                          </div>
                        </div>
                      ));
                    })()}
                  </div>
                )}
              </div>

              <div className="sn-card rounded-2xl p-6 space-y-5">
                <h2 className="text-base font-semibold text-[#0C2321]">Pages by AI Source</h2>
                {report.byProvider.length === 0 ? (
                  <p className="text-sm text-[#46615E]">No processed pages yet.</p>
                ) : (
                  <div className="space-y-4">
                    {(() => {
                      const maxPages = Math.max(1, ...report.byProvider.map((r) => r.pages));
                      return report.byProvider.map((row) => (
                        <div key={row.provider} className="space-y-1.5">
                          <div className="flex items-center justify-between text-sm">
                            <span className="font-mono text-xs font-medium text-[#0C2321]">
                              {row.provider}
                            </span>
                            <span className="font-mono text-xs text-[#46615E] tabular-nums">
                              {row.pages} pages
                            </span>
                          </div>
                          <div className="h-2 w-full bg-[#EAF3F1] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-[#0B2825] to-[#0D7366] rounded-full"
                              style={{ width: `${Math.max(8, Math.round((row.pages / maxPages) * 100))}%` }}
                            />
                          </div>
                        </div>
                      ));
                    })()}
                  </div>
                )}
              </div>
            </div>

            {/* Recent Attempts */}
            <div className="bg-white border border-[#D5E4E0] rounded-xl overflow-x-auto">
              <div className="p-5 border-b border-[#ECF5F3]">
                <h2 className="text-base font-semibold text-[#0F2927]">Recent Student Attempts</h2>
              </div>
              {report.recentAttempts.length === 0 ? (
                <p className="p-6 text-sm text-[#4A6562]">No student test attempts recorded yet.</p>
              ) : (
                <table className="w-full text-sm text-left min-w-[640px]">
                  <thead>
                    <tr className="border-b border-[#ECF5F3] text-xs text-[#4A6562]">
                      <th className="py-2.5 px-4">Student</th>
                      <th className="py-2.5 px-4">Chapter</th>
                      <th className="py-2.5 px-4">Board</th>
                      <th className="py-2.5 px-4 text-right">Marks</th>
                      <th className="py-2.5 px-4 text-right">Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECF5F3]">
                    {report.recentAttempts.map((row) => (
                      <tr key={row.id}>
                        <td className="py-3 px-4">
                          <p className="font-medium text-[#0F2927]">{row.studentName}</p>
                          <p className="text-xs text-[#4A6562]">{row.studentEmail}</p>
                        </td>
                        <td className="py-3 px-4 text-[#0F2927]">{row.documentTitle}</td>
                        <td className="py-3 px-4 text-[#4A6562]">
                          Class {row.studentClass} · {row.board}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {row.score}/{row.maxScore}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-[#0D7366] tabular-nums">
                          {row.percentage}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Result Email Delivery Log */}
            <div className="bg-white border border-[#D5E4E0] rounded-xl overflow-x-auto">
              <div className="p-5 border-b border-[#ECF5F3] flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[#0F2927]">
                  Result Email Delivery Log
                </h2>
                <span className="text-xs font-mono text-[#4A6562]">
                  Active SMTP: {report.runtimeConfig.smtpProvider}
                </span>
              </div>
              {report.recentEmails.length === 0 ? (
                <p className="p-6 text-sm text-[#4A6562]">
                  No automatic result emails triggered yet. Students can enable email scorecards in
                  Account Settings or when starting a timed test.
                </p>
              ) : (
                <table className="w-full text-sm text-left min-w-[640px]">
                  <thead>
                    <tr className="border-b border-[#ECF5F3] text-xs text-[#4A6562]">
                      <th className="py-2.5 px-4">Recipient</th>
                      <th className="py-2.5 px-4">Subject</th>
                      <th className="py-2.5 px-4">Provider</th>
                      <th className="py-2.5 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECF5F3]">
                    {report.recentEmails.map((em) => (
                      <tr key={em.id}>
                        <td className="py-3 px-4 text-xs text-[#0F2927]">{em.recipientEmail}</td>
                        <td className="py-3 px-4 text-xs text-[#35524F]">{em.subject}</td>
                        <td className="py-3 px-4 font-mono text-xs text-[#4A6562]">
                          {em.provider}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs">
                          <span
                            className={
                              em.status === 'sent'
                                ? 'text-[#059669] font-semibold'
                                : em.status === 'failed'
                                  ? 'text-[#BE123C]'
                                  : 'text-[#4A6562]'
                            }
                          >
                            {em.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        ) : null
      ) : tab === 'roadmap' ? (
        <div className="space-y-6">
          <div className="space-y-1">
            <h2 className="text-2xl font-semibold text-[#0C2321]">
              Upcoming Features Roadmap
            </h2>
            <p className="text-sm text-[#46615E]">
              What we are building next for Classes 1–12 students, parents, and teachers across
              India.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {COMING_SOON_ITEMS.map((item, idx) => (
              <article
                key={item.title}
                className={`rounded-2xl p-6 sm:p-7 flex flex-col justify-between space-y-4 transition-transform duration-200 hover:-translate-y-0.5 ${
                  idx === 0
                    ? 'lg:col-span-2 bg-[#0B2825] bg-tech-grid-dark text-white shadow-[var(--shadow-elevated)] border border-white/10'
                    : 'sn-card'
                }`}
              >
                <div className="space-y-2.5">
                  <p
                    className={`text-xs font-mono ${
                      idx === 0 ? 'text-[#6EE7B7]' : 'text-[#0D7366]'
                    }`}
                  >
                    {String(idx + 1).padStart(2, '0')} · Planned {item.horizon}
                  </p>
                  <h3
                    className={`font-semibold ${
                      idx === 0 ? 'text-xl sm:text-2xl text-white' : 'text-lg text-[#0C2321]'
                    }`}
                  >
                    {item.title}
                  </h3>
                  <p
                    className={`text-sm leading-relaxed ${
                      idx === 0 ? 'text-[#B7DDD3] max-w-xl' : 'text-[#46615E]'
                    }`}
                  >
                    {item.description}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="bg-white border border-[#D5E4E0] rounded-xl p-6 space-y-4">
            <h2 className="text-lg font-semibold text-[#0F2927]">
              Free-Service Limits &amp; Provider Restrictions
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left min-w-[640px]">
                <thead>
                  <tr className="border-b border-[#D5E4E0] text-xs text-[#4A6562]">
                    <th className="py-2.5 pr-4">Service</th>
                    <th className="py-2.5 pr-4">Typical Free Tier Limit</th>
                    <th className="py-2.5">Key Restriction / Design Safeguard</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECF5F3] text-xs sm:text-sm">
                  <tr>
                    <td className="py-3 pr-4 font-medium text-[#0F2927]">Render Web Service</td>
                    <td className="py-3 pr-4 text-[#4A6562]">512 MB RAM · 0.1 CPU · Spins down after 15 min idle</td>
                    <td className="py-3 text-[#4A6562]">PDF pages render in browser (no Poppler/Tesseract OOM crashes). Cold starts take 30–60s.</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium text-[#0F2927]">Supabase PostgreSQL</td>
                    <td className="py-3 pr-4 text-[#4A6562]">500 MB database · Pauses after 7 days inactivity</td>
                    <td className="py-3 text-[#4A6562]">Store compact OCR text/summaries instead of raw PDF binaries. Schema exported in <span className="font-mono">supabase/schema.sql</span>.</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium text-[#0F2927]">Gemini + Cloudflare Workers AI</td>
                    <td className="py-3 pr-4 text-[#4A6562]">Gemini RPM/RPD + ~10,000 Cloudflare Neurons/day</td>
                    <td className="py-3 text-[#4A6562]">Run together in parallel (<span className="font-mono">gemini+cloudflare</span>): Gemini handles OCR &amp; bilingual summaries while Cloudflare free model builds MCQs fast, with automatic single-provider fallback.</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium text-[#0F2927]">Brevo SMTP</td>
                    <td className="py-3 pr-4 text-[#4A6562]">300 free emails/day</td>
                    <td className="py-3 text-[#4A6562]">Preferred provider when configured (<span className="font-mono">smtp-relay.brevo.com:587</span>). Used for automatic timed test scorecards.</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium text-[#0F2927]">Resend SMTP</td>
                    <td className="py-3 pr-4 text-[#4A6562]">100 free emails/day</td>
                    <td className="py-3 text-[#4A6562]">Automatic alternative (<span className="font-mono">smtp.resend.com:465</span>, user <span className="font-mono">resend</span>). Requires a verified sender domain or email.</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium text-[#0F2927]">Local Fallback</td>
                    <td className="py-3 pr-4 text-[#4A6562]">Unlimited · Zero external cost</td>
                    <td className="py-3 text-[#4A6562]">Deterministic Hindi/English text summary and cloze MCQ builder; cannot OCR pure images without AI vision.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-[#D5E4E0] rounded-xl p-6 space-y-3 text-sm text-[#35524F]">
            <h2 className="text-lg font-semibold text-[#0F2927]">Deployment Files Included</h2>
            <p>
              Full step-by-step instructions live in the repository under{' '}
              <span className="font-mono text-[#0D7366]">docs/DEPLOYMENT.md</span>,{' '}
              <span className="font-mono text-[#0D7366]">render.yaml</span>, and{' '}
              <span className="font-mono text-[#0D7366]">supabase/schema.sql</span>.
            </p>
            <p className="font-mono text-xs bg-[#F6FAF9] border border-[#DCE7E4] rounded-lg p-4 overflow-x-auto text-[#0F2927]">
              npm install &amp;&amp; npm run test &amp;&amp; npm run build &amp;&amp; npm start
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
