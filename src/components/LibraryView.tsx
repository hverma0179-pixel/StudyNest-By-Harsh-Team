import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  BookmarkPlus,
  Maximize2,
  Minimize2,
  Pin,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { useFullscreen } from '../hooks/useFullscreen.ts';
import {
  STUDY_LANGUAGES,
  isRtlLanguage,
  type BoardType,
  type StudyLanguage,
} from '../shared/study-utils.ts';
import type {
  DocumentDetail,
  DocumentSummary,
  SavedNoteRecord,
  UserProfile,
} from '../types.ts';

interface LibraryViewProps {
  user: UserProfile | null;
  documents: DocumentSummary[];
  notes: SavedNoteRecord[];
  onSignIn: () => void;
  onRefresh: () => void;
  onStartTest: (docId: number, topic?: string) => void;
  onSaveNote: (payload: {
    documentId?: number | null;
    title: string;
    subject: string;
    studentClass: number;
    board: BoardType;
    content: string;
    contentHi?: string;
  }) => Promise<void>;
  onDeleteNote: (noteId: number) => Promise<void>;
  onTogglePinNote: (note: SavedNoteRecord) => Promise<void>;
  onDeleteDocument: (docId: number) => Promise<void>;
  onToast: (msg: string) => void;
  initialSelectedDocId?: number | null;
}

export function LibraryView({
  user,
  documents,
  notes,
  onSignIn,
  onRefresh,
  onStartTest,
  onSaveNote,
  onDeleteNote,
  onTogglePinNote,
  onDeleteDocument,
  onToast,
  initialSelectedDocId,
}: LibraryViewProps) {
  const [subTab, setSubTab] = useState<'chapters' | 'notes'>('chapters');
  const [boardFilter, setBoardFilter] = useState<'all' | 'MP Board' | 'CBSE' | 'incomplete'>('all');
  const [search, setSearch] = useState('');
  const [selectedDocId, setSelectedDocId] = useState<number | null>(initialSelectedDocId ?? null);
  const [docDetail, setDocDetail] = useState<DocumentDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [lang, setLang] = useState<StudyLanguage>('bilingual');
  const readerRef = useRef<HTMLDivElement>(null);
  const { isFullscreen, toggle: toggleFullscreen, exit: exitFullscreen } = useFullscreen(readerRef);

  // New Note form
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteSubject, setNoteSubject] = useState('Science');
  const [noteContent, setNoteContent] = useState('');
  const [noteContentHi, setNoteContentHi] = useState('');

  useEffect(() => {
    if (initialSelectedDocId) {
      setSelectedDocId(initialSelectedDocId);
      setSubTab('chapters');
    }
  }, [initialSelectedDocId]);

  useEffect(() => {
    if (!selectedDocId || !user) {
      setDocDetail(null);
      return;
    }
    let cancelled = false;
    setLoadingDetail(true);
    authFetch(`/api/documents/${selectedDocId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled) {
          setDocDetail(data);
          if (data?.document?.language) {
            setLang(data.document.language as StudyLanguage);
          }
        }
      })
      .catch(() => {
        if (!cancelled) setDocDetail(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedDocId, user]);

  if (!user) {
    return (
      <div className="sn-card bg-tech-grid rounded-3xl p-12 text-center space-y-5 sn-enter">
        <div className="w-14 h-14 rounded-2xl bg-[#0B2825] text-[#6EE7B7] flex items-center justify-center mx-auto shadow-sm">
          <BookOpen className="w-7 h-7" />
        </div>
        <h1 className="text-2xl sm:text-3xl font-semibold text-[#0C2321]">Your Study Library</h1>
        <p className="text-sm text-[#46615E] max-w-md mx-auto leading-relaxed">
          Sign in to access your uploaded PDF chapters, incremental multi-language summaries,
          distraction-free Focus Read mode, and saved revision notes.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="sn-btn-primary px-6 py-3 text-sm font-semibold rounded-xl cursor-pointer"
        >
          Sign In with Google
        </button>
      </div>
    );
  }

  const filteredDocs = documents.filter((d) => {
    if (boardFilter === 'MP Board' && d.board !== 'MP Board') return false;
    if (boardFilter === 'CBSE' && d.board !== 'CBSE') return false;
    if (boardFilter === 'incomplete' && d.status === 'completed') return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        d.title.toLowerCase().includes(q) ||
        d.subject.toLowerCase().includes(q) ||
        d.board.toLowerCase().includes(q)
      );
    }
    return true;
  });

  async function handleCreateNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteTitle.trim() || !noteContent.trim() || !user) return;
    await onSaveNote({
      title: noteTitle.trim(),
      subject: noteSubject,
      studentClass: user.studentClass,
      board: user.board,
      content: noteContent.trim(),
      contentHi: noteContentHi.trim(),
    });
    setNoteTitle('');
    setNoteContent('');
    setNoteContentHi('');
    setShowNoteForm(false);
  }

  return (
    <div className="space-y-8 pb-20 sn-enter">
      <div className="rounded-3xl bg-white bg-tech-grid border border-[#D2E1DD] p-6 sm:p-8 shadow-[var(--shadow-card)] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-mono font-medium text-[#0D7366]">
            {documents.length} chapter{documents.length === 1 ? '' : 's'} · {notes.length} saved note{notes.length === 1 ? '' : 's'}
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[#0C2321]">
            Library &amp; Saved Notes
          </h1>
          <p className="text-sm text-[#46615E]">
            Read incremental summaries in Focus Mode, switch across 9 languages, or launch a topic quiz.
          </p>
        </div>

        <div className="inline-flex p-1 bg-[#EAF3F1] rounded-xl border border-[#D2E1DD] self-start shrink-0">
          <button
            type="button"
            onClick={() => setSubTab('chapters')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0 transition-all ${
              subTab === 'chapters' ? 'bg-white text-[#0C2321] shadow-xs' : 'text-[#46615E] hover:text-[#0C2321]'
            }`}
          >
            Chapters ({documents.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('notes')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0 transition-all ${
              subTab === 'notes' ? 'bg-white text-[#0C2321] shadow-xs' : 'text-[#46615E] hover:text-[#0C2321]'
            }`}
          >
            Saved Notes ({notes.length})
          </button>
        </div>
      </div>

      {subTab === 'chapters' ? (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="inline-flex flex-wrap gap-1 p-1 bg-[#ECF5F3] rounded-lg border border-[#D5E4E0]">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'MP Board', label: 'MP Board' },
                  { id: 'CBSE', label: 'CBSE' },
                  { id: 'incomplete', label: 'Incomplete' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setBoardFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap shrink-0 ${
                    boardFilter === tab.id ? 'bg-white text-[#0F2927]' : 'text-[#4A6562]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative sm:w-72">
              <Search className="w-4 h-4 text-[#4A6562] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search chapter or subject..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#D5E4E0] rounded-lg focus:outline-none focus:border-[#0D7366]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 space-y-3">
              {filteredDocs.length === 0 ? (
                <div className="bg-white border border-[#D5E4E0] rounded-xl p-8 text-center text-sm text-[#4A6562]">
                  No chapters match your current filter. Upload a PDF or load a Class 10 sample
                  chapter from Home.
                </div>
              ) : (
                filteredDocs.map((doc) => {
                  const pct =
                    doc.totalPages === 0
                      ? 0
                      : Math.round((doc.processedPages / doc.totalPages) * 100);
                  const active = selectedDocId === doc.id;
                  return (
                    <div
                      key={doc.id}
                      onClick={() => setSelectedDocId(doc.id)}
                      className={`sn-card sn-card-interactive rounded-2xl p-4 sm:p-5 cursor-pointer space-y-3 ${
                        active
                          ? 'border-[#0D7366] ring-2 ring-[#0D7366]/15 bg-[#FBFEFD]'
                          : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-semibold text-[#0C2321] leading-snug">
                          {doc.title}
                        </h3>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteDocument(doc.id).then(() => {
                              if (selectedDocId === doc.id) setSelectedDocId(null);
                              onRefresh();
                            });
                          }}
                          aria-label={`Delete ${doc.title}`}
                          className="p-1 text-[#46615E] hover:text-[#BE123C] rounded cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-xs text-[#46615E]">
                        Class {doc.studentClass} · {doc.board} · {doc.subject}
                      </p>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-mono text-[#46615E] tabular-nums">
                          <span>
                            {doc.processedPages}/{doc.totalPages} pages · {doc.questionCount ?? 0} MCQs
                          </span>
                          <span>{doc.status}</span>
                        </div>
                        <div className="h-1.5 w-full bg-[#EAF3F1] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-[#0D7366] to-[#10B981] rounded-full"
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="lg:col-span-7">
              {!selectedDocId ? (
                <div className="bg-white border border-[#D5E4E0] rounded-xl p-12 text-center text-sm text-[#4A6562]">
                  Select any chapter on the left to read its bilingual summary, OCR notes, and
                  topic-wise MCQs.
                </div>
              ) : loadingDetail ? (
                <div className="bg-white border border-[#D5E4E0] rounded-xl p-12 text-center text-sm text-[#4A6562]">
                  Loading chapter details...
                </div>
              ) : docDetail ? (
                <div
                  ref={readerRef}
                  className={
                    isFullscreen
                      ? 'fixed inset-0 z-50 bg-[#0B2825]/96 bg-tech-grid-dark overflow-y-auto p-4 sm:p-10'
                      : ''
                  }
                >
                  <div
                    className={`sn-card rounded-2xl p-6 sm:p-8 space-y-6 ${
                      isFullscreen ? 'max-w-3xl mx-auto shadow-[var(--shadow-elevated)] border-white/15' : ''
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-[#ECF5F3]">
                      <div className="space-y-1">
                        <p className="text-xs text-[#4A6562]">
                          Class {docDetail.document.studentClass} · {docDetail.document.board} ·{' '}
                          {docDetail.document.subject} · Source: {docDetail.document.providerUsed}
                        </p>
                        <h2 className="text-xl font-semibold text-[#0F2927]">
                          {docDetail.document.title}
                        </h2>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={toggleFullscreen}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F2927] bg-[#ECF5F3] hover:bg-[#D1EDE6] rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          {isFullscreen ? (
                            <>
                              <Minimize2 className="w-3.5 h-3.5" />
                              <span>Exit Focus</span>
                            </>
                          ) : (
                            <>
                              <Maximize2 className="w-3.5 h-3.5" />
                              <span>Focus Read</span>
                            </>
                          )}
                        </button>
                        {docDetail.questions.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              if (isFullscreen) void exitFullscreen();
                              onStartTest(docDetail.document.id);
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0D7366] hover:bg-[#0A5C52] rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>Start Timed Test</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Language Switch */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <select
                        aria-label="Reading language"
                        value={lang}
                        onChange={(e) => setLang(e.target.value as StudyLanguage)}
                        className="px-3 py-1.5 text-xs font-medium bg-[#ECF5F3] border border-[#D5E4E0] text-[#0F2927] rounded-lg focus:outline-none focus:border-[#0D7366]"
                      >
                        {STUDY_LANGUAGES.map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.label} ({opt.nativeLabel})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          onSaveNote({
                            documentId: docDetail.document.id,
                            title: docDetail.document.title,
                            subject: docDetail.document.subject,
                            studentClass: docDetail.document.studentClass,
                            board: docDetail.document.board,
                            content: docDetail.document.overallSummary,
                            contentHi: docDetail.document.overallSummaryHi,
                          })
                        }
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0D7366] hover:underline cursor-pointer"
                      >
                        <BookmarkPlus className="w-3.5 h-3.5" />
                        <span>Save Overall Summary</span>
                      </button>
                    </div>

                    {/* Overall Incremental Summary */}
                    <div className="space-y-3">
                      <h3 className="text-sm font-semibold text-[#0F2927]">Incremental Summary</h3>
                      {(lang === 'bilingual' || lang === 'en') && docDetail.document.overallSummary && (
                        <p className="text-sm leading-relaxed text-[#0F2927] whitespace-pre-line">
                          {docDetail.document.overallSummary}
                        </p>
                      )}
                      {lang !== 'en' && docDetail.document.overallSummaryHi && (
                        <p
                          dir={
                            isRtlLanguage(lang) || isRtlLanguage(docDetail.document.language)
                              ? 'rtl'
                              : 'ltr'
                          }
                          className={`text-sm leading-relaxed text-[#2D4F4B] whitespace-pre-line bg-[#F6FAF9] p-4 rounded-lg border border-[#ECF5F3] ${
                            isRtlLanguage(lang) || isRtlLanguage(docDetail.document.language)
                              ? 'text-right'
                              : ''
                          }`}
                        >
                          {docDetail.document.overallSummaryHi}
                        </p>
                      )}
                    </div>

                  {docDetail.document.keyTerms.length > 0 && (
                    <p className="text-xs text-[#4A6562]">
                      <span className="font-semibold text-[#0F2927]">Key Terms: </span>
                      {docDetail.document.keyTerms.join(' · ')}
                    </p>
                  )}

                  {/* Topic Quiz Launchers */}
                  {docDetail.topics.length > 0 && (
                    <div className="space-y-2 pt-3 border-t border-[#ECF5F3]">
                      <h3 className="text-sm font-semibold text-[#0F2927]">Practice by Topic</h3>
                      <div className="flex flex-wrap gap-2">
                        {docDetail.topics.map((topic) => (
                          <button
                            key={topic}
                            type="button"
                            onClick={() => onStartTest(docDetail.document.id, topic)}
                            className="px-3 py-1.5 text-xs font-medium text-[#0D7366] bg-[#ECF5F3] hover:bg-[#D1EDE6] rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            Test: {topic}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Page-by-page Breakdown */}
                  <div className="space-y-4 pt-3 border-t border-[#ECF5F3]">
                    <h3 className="text-sm font-semibold text-[#0F2927]">
                      Page-by-Page Notes ({docDetail.pages.length})
                    </h3>
                    {docDetail.pages.map((pg) => (
                      <div
                        key={pg.id}
                        className="p-4 rounded-lg bg-[#F6FAF9] border border-[#DCE7E4] space-y-2"
                      >
                        <p className="text-xs font-mono text-[#4A6562]">
                          Page {pg.pageNumber} · {pg.topic} · {pg.status}
                        </p>
                        {(lang === 'bilingual' || lang === 'en') && pg.summary && (
                          <p className="text-sm text-[#0F2927] leading-relaxed">{pg.summary}</p>
                        )}
                        {lang !== 'en' && pg.summaryHi && (
                          <p
                            dir={
                              isRtlLanguage(lang) || isRtlLanguage(docDetail.document.language)
                                ? 'rtl'
                                : 'ltr'
                            }
                            className={`text-sm text-[#2D4F4B] leading-relaxed ${
                              isRtlLanguage(lang) || isRtlLanguage(docDetail.document.language)
                                ? 'text-right'
                                : ''
                            }`}
                          >
                            {pg.summaryHi}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowNoteForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0D7366] hover:bg-[#0A5C52] rounded-lg cursor-pointer"
            >
              {showNoteForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{showNoteForm ? 'Cancel' : 'New Revision Note'}</span>
            </button>
          </div>

          {showNoteForm && (
            <form
              onSubmit={handleCreateNote}
              className="bg-white border border-[#D5E4E0] rounded-xl p-6 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="space-y-1">
                  <span className="text-xs font-medium text-[#4A6562]">Note Title</span>
                  <input
                    required
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="e.g. Ohm's Law Formula Sheet"
                    className="w-full px-3 py-2 text-sm bg-[#F6FAF9] border border-[#D5E4E0] rounded-lg"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-medium text-[#4A6562]">Subject</span>
                  <input
                    value={noteSubject}
                    onChange={(e) => setNoteSubject(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[#F6FAF9] border border-[#D5E4E0] rounded-lg"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#4A6562]">Notes (English)</span>
                <textarea
                  required
                  rows={3}
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#F6FAF9] border border-[#D5E4E0] rounded-lg"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#4A6562]">
                  Notes (Hindi — optional)
                </span>
                <textarea
                  rows={2}
                  value={noteContentHi}
                  onChange={(e) => setNoteContentHi(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#F6FAF9] border border-[#D5E4E0] rounded-lg"
                />
              </label>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium text-white bg-[#0D7366] hover:bg-[#0A5C52] rounded-lg cursor-pointer"
              >
                Save Note
              </button>
            </form>
          )}

          {notes.length === 0 ? (
            <div className="bg-white border border-[#D5E4E0] rounded-xl p-12 text-center text-sm text-[#4A6562]">
              You have no saved notes yet. Click “Save Note” on any processed PDF page or create a
              new revision note above.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {notes.map((note) => (
                <article
                  key={note.id}
                  className="bg-white border border-[#D5E4E0] rounded-xl p-5 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs text-[#4A6562]">
                        Class {note.studentClass} · {note.board} · {note.subject}
                        {note.pinned ? ' · Pinned' : ''}
                      </p>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onTogglePinNote(note)}
                          aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
                          className={`p-1 rounded cursor-pointer ${
                            note.pinned ? 'text-[#0D7366]' : 'text-[#4A6562] hover:text-[#0F2927]'
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteNote(note.id)}
                          aria-label="Delete note"
                          className="p-1 text-[#4A6562] hover:text-[#BE123C] rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <h3 className="text-base font-semibold text-[#0F2927]">{note.title}</h3>
                    <p className="text-sm text-[#35524F] whitespace-pre-line leading-relaxed">
                      {note.content}
                    </p>
                    {note.contentHi && (
                      <p className="text-sm text-[#4A6562] whitespace-pre-line leading-relaxed pt-2 border-t border-[#ECF5F3]">
                        {note.contentHi}
                      </p>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
