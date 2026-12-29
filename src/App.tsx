import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { Bell, X, LogOut, User as UserIcon } from 'lucide-react';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import { HomeView } from './components/HomeView.tsx';
import { UploadView } from './components/UploadView.tsx';
import { LibraryView } from './components/LibraryView.tsx';
import { TestView } from './components/TestView.tsx';
import { AdminView } from './components/AdminView.tsx';
import {
  ALLOWED_BOARDS,
  STUDY_LANGUAGES,
  formatLocalDateKey,
  isDailyReminderDue,
  type BoardType,
  type StudyLanguage,
} from './shared/study-utils.ts';
import type {
  DocumentSummary,
  NavTab,
  SamplePackSummary,
  SavedNoteRecord,
  TestAttemptSummary,
  UserProfile,
} from './types.ts';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [concurrencyLimit, setConcurrencyLimit] = useState(2);
  const [maxPdfMb, setMaxPdfMb] = useState(40);

  const [samples, setSamples] = useState<SamplePackSummary[]>([]);
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [notes, setNotes] = useState<SavedNoteRecord[]>([]);
  const [attempts, setAttempts] = useState<TestAttemptSummary[]>([]);

  const [importingSlug, setImportingSlug] = useState<string | null>(null);
  const [selectedLibraryDocId, setSelectedLibraryDocId] = useState<number | null>(null);
  const [testTarget, setTestTarget] = useState<{ docId: number; topic?: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [showProfileModal, setShowProfileModal] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 4500);
  }, []);

  const loadSamples = useCallback(async () => {
    try {
      const res = await fetch('/api/samples');
      if (res.ok) {
        const data = await res.json();
        setSamples(data.samples ?? []);
      }
    } catch {
      // Quiet retry on navigation
    }
  }, []);

  const loadUserData = useCallback(async () => {
    if (!auth.currentUser) {
      setDocuments([]);
      setNotes([]);
      setAttempts([]);
      return;
    }
    try {
      const [meRes, docsRes, notesRes, attRes] = await Promise.all([
        authFetch('/api/auth/me'),
        authFetch('/api/documents'),
        authFetch('/api/notes'),
        authFetch('/api/attempts'),
      ]);
      if (meRes.ok) {
        const me = await meRes.json();
        setUser(me.user);
        if (typeof me.concurrencyLimit === 'number') {
          setConcurrencyLimit(me.concurrencyLimit);
        }
        if (typeof me.maxPdfMb === 'number') {
          setMaxPdfMb(me.maxPdfMb);
        }
      }
      if (docsRes.ok) {
        const d = await docsRes.json();
        setDocuments(d.documents ?? []);
      }
      if (notesRes.ok) {
        const n = await notesRes.json();
        setNotes(n.notes ?? []);
      }
      if (attRes.ok) {
        const a = await attRes.json();
        setAttempts(a.attempts ?? []);
      }
    } catch {
      showToast('Could not sync your account data right now.');
    }
  }, [showToast]);

  useEffect(() => {
    void loadSamples();
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setAuthReady(true);
      if (fbUser) {
        void loadUserData();
      } else {
        setUser(null);
        setDocuments([]);
        setNotes([]);
        setAttempts([]);
      }
    });
    return () => unsub();
  }, [loadSamples, loadUserData]);

  async function handleSignIn() {
    try {
      await signInWithGoogle();
      showToast('Signed in to StudyNest.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Sign-in was cancelled.');
    }
  }

  async function handleSignOut() {
    await logOut();
    setShowProfileModal(false);
    setActiveTab('home');
    showToast('Signed out.');
  }

  async function handleImportSample(slug: string) {
    if (!auth.currentUser) {
      await handleSignIn();
      if (!auth.currentUser) return;
    }
    setImportingSlug(slug);
    try {
      const res = await authFetch(`/api/samples/${encodeURIComponent(slug)}/import`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load chapter.');
      await loadUserData();
      setSelectedLibraryDocId(data.document.id);
      setActiveTab('library');
      showToast('Chapter loaded into your Study Library.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load sample chapter.');
    } finally {
      setImportingSlug(null);
    }
  }

  async function handleSaveNote(payload: {
    documentId?: number | null;
    title: string;
    subject: string;
    studentClass: number;
    board: BoardType;
    content: string;
    contentHi?: string;
  }) {
    if (!auth.currentUser) {
      await handleSignIn();
      return;
    }
    try {
      const res = await authFetch('/api/notes', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save note.');
      await loadUserData();
      showToast('Note saved to your notebook.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save note.');
    }
  }

  async function handleDeleteNote(noteId: number) {
    const res = await authFetch(`/api/notes/${noteId}`, { method: 'DELETE' });
    if (res.ok) {
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
      showToast('Note deleted.');
    }
  }

  async function handleTogglePinNote(note: SavedNoteRecord) {
    const res = await authFetch(`/api/notes/${note.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ pinned: !note.pinned }),
    });
    if (res.ok) {
      await loadUserData();
    }
  }

  async function handleDeleteDocument(docId: number) {
    const res = await authFetch(`/api/documents/${docId}`, { method: 'DELETE' });
    if (res.ok) {
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
      showToast('Chapter removed from library.');
    }
  }

  const incompleteDocs = documents.filter((d) => d.status !== 'completed');

  const todayKey = formatLocalDateKey();
  const hasActivityToday =
    attempts.some((a) => a.completedAt && formatLocalDateKey(new Date(a.completedAt)) === todayKey) ||
    documents.some((d) => d.updatedAt && formatLocalDateKey(new Date(d.updatedAt)) === todayKey);

  const reminderDue = Boolean(
    user &&
      isDailyReminderDue({
        enabled: user.reminderEnabled,
        reminderTime: user.reminderTime,
        lastSnoozedDate: user.lastReminderSnoozedDate,
        hasActivityToday,
      }),
  );

  async function handleSnoozeReminder() {
    if (!user) return;
    const res = await authFetch('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify({ lastReminderSnoozedDate: todayKey }),
    });
    if (res.ok) {
      const data = await res.json();
      setUser(data.user);
      showToast('Daily study reminder snoozed until tomorrow.');
    }
  }

  const navItems: Array<{ id: NavTab; label: string }> = [
    { id: 'home', label: 'Home' },
    { id: 'upload', label: 'Upload' },
    { id: 'library', label: 'Library' },
    { id: 'tests', label: 'Tests' },
    { id: 'admin', label: 'Reports' },
  ];

  return (
    <div className="min-h-screen flex flex-col text-[#0C2321]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#F3F7F6]/85 backdrop-blur-md border-b border-[#D2E1DD]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="font-display text-xl font-bold tracking-tight text-[#0D7366] whitespace-nowrap shrink-0 cursor-pointer hover:opacity-85 transition-opacity"
          >
            StudyNest
          </button>

          {/* Zone 2: 5 concise single-line text nav links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-5 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                    active
                      ? 'text-[#0C2321] border-[#0D7366]'
                      : 'text-[#46615E] border-transparent hover:text-[#0C2321]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => setShowProfileModal(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#0C2321] bg-white border border-[#D2E1DD] hover:border-[#0D7366] rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <UserIcon className="w-3.5 h-3.5 text-[#0D7366]" />
                <span className="max-w-[120px] truncate">{user.displayName}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!authReady}
                onClick={handleSignIn}
                className="sn-btn-primary px-4 py-2 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Compact mobile nav bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden flex items-center justify-around border-b border-[#D5E4E0] bg-white px-2 h-11 overflow-x-auto"
      >
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveTab(item.id)}
            className={`px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
              activeTab === item.id
                ? 'text-[#0D7366] border-[#0D7366]'
                : 'text-[#4A6562] border-transparent'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {/* In-App Daily Study Reminder Banner */}
      {reminderDue && user && (
        <div className="bg-[#0B2825] text-white border-b border-white/10">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm">
              <Bell className="w-4 h-4 text-[#6EE7B7] shrink-0" />
              <span>
                Time for your daily <strong className="font-semibold text-[#6EE7B7]">{user.dailyGoalMinutes}-minute</strong> study goal
                (Class {user.studentClass} · {user.board}).
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('tests')}
                className="px-3.5 py-1.5 text-xs font-semibold text-[#0B2825] bg-[#6EE7B7] hover:bg-[#34D399] rounded-lg cursor-pointer whitespace-nowrap transition-colors"
              >
                Start 5-Min Quiz
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('library')}
                className="px-3 py-1.5 text-xs font-medium text-white bg-white/10 hover:bg-white/20 rounded-lg cursor-pointer whitespace-nowrap transition-colors"
              >
                Open Library
              </button>
              <button
                type="button"
                onClick={handleSnoozeReminder}
                className="px-2.5 py-1.5 text-xs font-medium text-[#B7DDD3] hover:text-white cursor-pointer whitespace-nowrap"
              >
                Snooze Today
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 pt-8">
        {activeTab === 'home' && (
          <HomeView
            samples={samples}
            onNavigate={setActiveTab}
            onImportSample={handleImportSample}
            importingSlug={importingSlug}
            signedIn={Boolean(user)}
            onSignIn={handleSignIn}
          />
        )}

        {activeTab === 'upload' && (
          <UploadView
            user={user}
            concurrencyLimit={concurrencyLimit}
            maxPdfMb={maxPdfMb}
            incompleteDocs={incompleteDocs}
            onSignIn={handleSignIn}
            onRefreshLibrary={loadUserData}
            onStartTest={(docId) => {
              setTestTarget({ docId });
              setActiveTab('tests');
            }}
            onSaveNote={handleSaveNote}
          />
        )}

        {activeTab === 'library' && (
          <LibraryView
            user={user}
            documents={documents}
            notes={notes}
            onSignIn={handleSignIn}
            onRefresh={loadUserData}
            onStartTest={(docId, topic) => {
              setTestTarget({ docId, topic });
              setActiveTab('tests');
            }}
            onSaveNote={handleSaveNote}
            onDeleteNote={handleDeleteNote}
            onTogglePinNote={handleTogglePinNote}
            onDeleteDocument={handleDeleteDocument}
            onToast={showToast}
            initialSelectedDocId={selectedLibraryDocId}
          />
        )}

        {activeTab === 'tests' && (
          <TestView
            user={user}
            documents={documents}
            samples={samples}
            attempts={attempts}
            initialDocId={testTarget?.docId}
            initialTopic={testTarget?.topic}
            onSignIn={handleSignIn}
            onImportSample={handleImportSample}
            onAttemptSaved={loadUserData}
            onToast={showToast}
          />
        )}

        {activeTab === 'admin' && <AdminView user={user} onSignIn={handleSignIn} />}
      </main>

      {/* Quiet Architectural Footer */}
      <footer className="border-t border-[#D2E1DD] bg-white">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#46615E]">
          <div className="flex items-center gap-3">
            <span className="font-display text-sm font-bold text-[#0D7366]">StudyNest</span>
            <span>·</span>
            <span>Classes 1–12 study workspace for MP Board &amp; CBSE</span>
          </div>
          <div className="flex items-center gap-6 font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('upload')}
              className="hover:text-[#0C2321] cursor-pointer"
            >
              Upload PDF
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('tests')}
              className="hover:text-[#0C2321] cursor-pointer"
            >
              Timed Tests
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('admin')}
              className="hover:text-[#0C2321] cursor-pointer"
            >
              Reports &amp; Roadmap
            </button>
          </div>
        </div>
      </footer>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 max-w-sm bg-[#0F2927] text-white text-xs sm:text-sm px-4 py-3 rounded-lg shadow-lg flex items-center gap-3"
        >
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="text-white/70 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Account Settings Modal */}
      {showProfileModal && user && (
        <ProfileModal
          user={user}
          onClose={() => setShowProfileModal(false)}
          onSignOut={handleSignOut}
          onSaved={(updated) => {
            setUser(updated);
            setShowProfileModal(false);
            showToast('Study profile updated.');
          }}
        />
      )}
    </div>
  );
}

function ProfileModal({
  user,
  onClose,
  onSignOut,
  onSaved,
}: {
  user: UserProfile;
  onClose: () => void;
  onSignOut: () => void;
  onSaved: (u: UserProfile) => void;
}) {
  const [displayName, setDisplayName] = useState(user.displayName);
  const [studentClass, setStudentClass] = useState(user.studentClass);
  const [board, setBoard] = useState<BoardType>(user.board);
  const [preferredLang, setPreferredLang] = useState<StudyLanguage>(user.preferredLang);
  const [autoEmailResults, setAutoEmailResults] = useState(user.autoEmailResults);
  const [reminderEnabled, setReminderEnabled] = useState(user.reminderEnabled);
  const [reminderTime, setReminderTime] = useState(user.reminderTime || '18:00');
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(user.dailyGoalMinutes || 20);
  const [saving, setSaving] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await authFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName,
          studentClass,
          board,
          preferredLang,
          autoEmailResults,
          reminderEnabled,
          reminderTime,
          dailyGoalMinutes,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        onSaved(data.user);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#0B2825]/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-[#D2E1DD] rounded-2xl max-w-md w-full overflow-hidden shadow-[var(--shadow-elevated)] sn-enter">
        <div className="bg-[#0B2825] bg-tech-grid-dark text-white px-6 py-5 flex items-start justify-between">
          <div>
            <h2 className="text-lg font-semibold">Student Account</h2>
            <p className="text-xs text-[#B7DDD3] mt-0.5">
              {user.email} · {user.role === 'admin' ? 'Admin' : 'Student'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="p-1 text-[#B7DDD3] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={save} className="p-6 space-y-4">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[#4A6562]">Display Name</span>
            <input
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#F6FAF9] border border-[#D5E4E0] rounded-lg"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#4A6562]">Class</span>
              <select
                value={studentClass}
                onChange={(e) => setStudentClass(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm bg-[#F6FAF9] border border-[#D5E4E0] rounded-lg"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((c) => (
                  <option key={c} value={c}>
                    Class {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#4A6562]">Board</span>
              <select
                value={board}
                onChange={(e) => setBoard(e.target.value as BoardType)}
                className="w-full px-3 py-2 text-sm bg-[#F6FAF9] border border-[#D5E4E0] rounded-lg"
              >
                {ALLOWED_BOARDS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[#4A6562]">Preferred Language</span>
            <select
              value={preferredLang}
              onChange={(e) => setPreferredLang(e.target.value as StudyLanguage)}
              className="w-full px-3 py-2 text-sm bg-[#F6FAF9] border border-[#D5E4E0] rounded-lg"
            >
              {STUDY_LANGUAGES.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label} ({opt.nativeLabel})
                </option>
              ))}
            </select>
          </label>

          <div className="pt-3 border-t border-[#ECF5F3] space-y-3">
            <label className="flex items-start gap-2.5 text-xs text-[#0F2927] cursor-pointer">
              <input
                type="checkbox"
                checked={autoEmailResults}
                onChange={(e) => setAutoEmailResults(e.target.checked)}
                className="mt-0.5 rounded border-[#BFD4CF] text-[#0D7366] focus:ring-[#0D7366]"
              />
              <span>
                <strong className="font-medium">Auto-email my test results</strong>
                <span className="block text-[#4A6562]">
                  Send a scorecard to {user.email} via Brevo or Resend after submitting a timed test.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2.5 text-xs text-[#0F2927] cursor-pointer">
              <input
                type="checkbox"
                checked={reminderEnabled}
                onChange={(e) => setReminderEnabled(e.target.checked)}
                className="mt-0.5 rounded border-[#BFD4CF] text-[#0D7366] focus:ring-[#0D7366]"
              />
              <span>
                <strong className="font-medium">In-app daily study reminder</strong>
                <span className="block text-[#4A6562]">
                  Show a gentle reminder banner if you haven’t practiced today.
                </span>
              </span>
            </label>

            {reminderEnabled && (
              <div className="grid grid-cols-2 gap-3 pl-6">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#4A6562]">Reminder Time</span>
                  <input
                    type="time"
                    value={reminderTime}
                    onChange={(e) => setReminderTime(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm bg-[#F6FAF9] border border-[#D5E4E0] rounded-lg"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#4A6562]">Goal (minutes)</span>
                  <input
                    type="number"
                    min={5}
                    max={240}
                    value={dailyGoalMinutes}
                    onChange={(e) =>
                      setDailyGoalMinutes(Math.max(5, Math.min(240, Number(e.target.value) || 20)))
                    }
                    className="w-full px-3 py-1.5 text-sm bg-[#F6FAF9] border border-[#D5E4E0] rounded-lg"
                  />
                </label>
              </div>
            )}
          </div>
          <div className="flex items-center justify-between pt-3 border-t border-[#ECF5F3]">
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#BE123C] hover:underline cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-[#0D7366] hover:bg-[#0A5C52] rounded-lg cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
