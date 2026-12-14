import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Download,
  FileText,
  Grid2x2,
  Image as ImageIcon,
  Layers,
  Lightbulb,
  Loader2,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { TutorLevel, TutorSubjectSpec } from '../../utils/aiTutoringRules';
import {
  FLASHCARD_LIMITS,
  computeDeckMasteryStats,
  exportDeckToCsv,
  exportDeckToMarkdown,
  rateFlashcard,
  type FlashcardDeck,
  type FlashcardSourceType,
} from '../../utils/flashcardRules';
import {
  deleteFlashcardDeckFromFirestore,
  loadFlashcardDecksFromFirestore,
  saveFlashcardDeckToFirestore,
} from '../../lib/flashcardsFirestore';

export interface FlashcardAutoTrigger {
  nonce: number;
  mode: 'session' | 'excerpt';
  excerpt?: string;
  label?: string;
}

interface AiFlashcardsPanelProps {
  subject: TutorSubjectSpec;
  level: TutorLevel;
  activeUid: string | null;
  sessionMessages: Array<{ role: 'user' | 'assistant'; text: string }>;
  autoTrigger?: FlashcardAutoTrigger | null;
  authHeaders: () => Record<string, string>;
  onReturnToChat: () => void;
}

const FLASHCARDS_STORAGE_PREFIX = 'olymgate_ai_flashcards_v1:';

function loadLocalDecks(uid: string | null): FlashcardDeck[] {
  try {
    const raw = localStorage.getItem(`${FLASHCARDS_STORAGE_PREFIX}${uid || 'guest'}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as FlashcardDeck[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalDecks(uid: string | null, decks: FlashcardDeck[]): void {
  try {
    localStorage.setItem(
      `${FLASHCARDS_STORAGE_PREFIX}${uid || 'guest'}`,
      JSON.stringify(decks.slice(0, 24))
    );
  } catch {
    // ignore localStorage quota errors
  }
}

function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const AiFlashcardsPanel: React.FC<AiFlashcardsPanelProps> = ({
  subject,
  level,
  activeUid,
  sessionMessages,
  autoTrigger,
  authHeaders,
  onReturnToChat,
}) => {
  const [sourceMode, setSourceMode] = useState<'session' | 'notes'>(() =>
    sessionMessages.length > 0 ? 'session' : 'notes'
  );
  const [cardCount, setCardCount] = useState<number>(8);
  const [notesText, setNotesText] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [attachedNoteImage, setAttachedNoteImage] = useState<{
    name: string;
    base64: string;
    mimeType: string;
    previewUrl: string;
  } | null>(null);

  const [decks, setDecks] = useState<FlashcardDeck[]>(() => loadLocalDecks(activeUid));
  const [activeDeckId, setActiveDeckId] = useState<string | null>(() => {
    const initial = loadLocalDecks(activeUid);
    return initial[0]?.id ?? null;
  });

  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Study stage state
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [unmasteredOnly, setUnmasteredOnly] = useState(false);
  const [viewMode, setViewMode] = useState<'card' | 'grid'>('card');
  const [cardOrder, setCardOrder] = useState<string[]>([]);

  const noteFileInputRef = useRef<HTMLInputElement | null>(null);
  const lastHandledTriggerNonce = useRef<number>(0);

  // Reload local decks + merge Firestore decks when signed-in user changes
  useEffect(() => {
    const local = loadLocalDecks(activeUid);
    setDecks(local);
    setActiveDeckId((prev) =>
      prev && local.some((d) => d.id === prev) ? prev : local[0]?.id ?? null
    );

    if (!activeUid) return;
    let cancelled = false;
    loadFlashcardDecksFromFirestore()
      .then((remoteDecks) => {
        if (cancelled || remoteDecks.length === 0) return;
        setDecks((prev) => {
          const map = new Map<string, FlashcardDeck>();
          for (const d of prev) map.set(d.id, d);
          for (const rd of remoteDecks) map.set(rd.id, rd);
          const merged = Array.from(map.values()).sort((a, b) =>
            b.updatedAt.localeCompare(a.updatedAt)
          );
          saveLocalDecks(activeUid, merged);
          return merged;
        });
        setActiveDeckId((prev) => prev ?? remoteDecks[0]?.id ?? null);
      })
      .catch(() => {
        // Non-blocking fallback to local decks
      });
    return () => {
      cancelled = true;
    };
  }, [activeUid]);

  const activeDeck = useMemo(
    () => decks.find((d) => d.id === activeDeckId) ?? decks[0] ?? null,
    [decks, activeDeckId]
  );

  // Sync card order when switching decks
  useEffect(() => {
    if (!activeDeck) {
      setCardOrder([]);
      setCardIndex(0);
      setFlipped(false);
      setShowHint(false);
      return;
    }
    setCardOrder(activeDeck.cards.map((c) => c.id));
    setCardIndex(0);
    setFlipped(false);
    setShowHint(false);
  }, [activeDeck?.id]);

  const studyCards = useMemo(() => {
    if (!activeDeck) return [];
    const byId = new Map(activeDeck.cards.map((c) => [c.id, c]));
    const ordered = cardOrder
      .map((id) => byId.get(id))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));
    const fullList = ordered.length === activeDeck.cards.length ? ordered : activeDeck.cards;
    return unmasteredOnly ? fullList.filter((c) => c.mastery !== 'mastered') : fullList;
  }, [activeDeck, cardOrder, unmasteredOnly]);

  const safeCardIndex = studyCards.length > 0 ? Math.min(cardIndex, studyCards.length - 1) : 0;
  const currentCard = studyCards[safeCardIndex] ?? null;

  const masteryStats = useMemo(
    () => computeDeckMasteryStats(activeDeck?.cards ?? []),
    [activeDeck]
  );

  const generateDeck = useCallback(
    async (override?: {
      sourceType: FlashcardSourceType;
      sourceLabel: string;
      sessionMessages?: Array<{ role: 'user' | 'assistant'; text: string }>;
      notesText?: string;
      imageBase64?: string;
      imageMimeType?: string;
    }) => {
      if (generating) return;

      const resolvedSourceType: FlashcardSourceType =
        override?.sourceType ??
        (sourceMode === 'session'
          ? 'tutor-session'
          : uploadedFileName || attachedNoteImage
            ? 'uploaded-notes'
            : 'pasted-notes');

      const resolvedMessages =
        override?.sessionMessages ?? (sourceMode === 'session' ? sessionMessages : undefined);
      const resolvedNotes =
        override?.notesText ?? (sourceMode === 'notes' ? notesText.trim() : undefined);
      const resolvedImgBase64 =
        override?.imageBase64 ?? (sourceMode === 'notes' ? attachedNoteImage?.base64 : undefined);
      const resolvedImgMime =
        override?.imageMimeType ??
        (sourceMode === 'notes' ? attachedNoteImage?.mimeType : undefined);

      if (
        (!resolvedMessages || resolvedMessages.length === 0) &&
        !resolvedNotes &&
        !resolvedImgBase64
      ) {
        setErrorMsg(
          sourceMode === 'session'
            ? 'Start a quick exchange in Tutor Chat first, or switch to Uploaded / Pasted Notes.'
            : 'Upload a notes file/photo or paste your study notes before generating flashcards.'
        );
        return;
      }

      const resolvedLabel =
        override?.sourceLabel ??
        (sourceMode === 'session'
          ? `${subject.name} Tutoring Session`
          : uploadedFileName || attachedNoteImage?.name || `${subject.name} Study Notes`);

      setGenerating(true);
      setErrorMsg(null);

      try {
        const res = await fetch('/api/ai/tutor/flashcards', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders() },
          body: JSON.stringify({
            subjectId: subject.id,
            level,
            cardCount,
            sourceType: resolvedSourceType,
            sourceLabel: resolvedLabel,
            sessionMessages: resolvedMessages,
            notesText: resolvedNotes,
            imageBase64: resolvedImgBase64,
            imageMimeType: resolvedImgMime,
          }),
        });

        const payload = (await res.json().catch(() => ({}))) as {
          deck?: FlashcardDeck;
          error?: string;
        };

        if (!res.ok || !payload.deck) {
          throw new Error(payload.error || `Flashcard generation failed (${res.status}).`);
        }

        const newDeck = payload.deck;
        setDecks((prev) => {
          const next = [newDeck, ...prev.filter((d) => d.id !== newDeck.id)].slice(0, 24);
          saveLocalDecks(activeUid, next);
          return next;
        });
        setActiveDeckId(newDeck.id);
        setUnmasteredOnly(false);
        setViewMode('card');
        setCardIndex(0);
        setFlipped(false);
        setShowHint(false);

        if (activeUid) {
          void saveFlashcardDeckToFirestore(newDeck, { isUpdate: false }).catch(() => undefined);
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to generate flashcards right now. Please retry.'
        );
      } finally {
        setGenerating(false);
      }
    },
    [
      activeUid,
      attachedNoteImage,
      authHeaders,
      cardCount,
      generating,
      level,
      notesText,
      sessionMessages,
      sourceMode,
      subject.id,
      subject.name,
      uploadedFileName,
    ]
  );

  // Auto-generate when triggered from Tutor Chat header or per-message toolbar
  useEffect(() => {
    if (!autoTrigger || autoTrigger.nonce === lastHandledTriggerNonce.current) return;
    lastHandledTriggerNonce.current = autoTrigger.nonce;

    if (autoTrigger.mode === 'excerpt' && autoTrigger.excerpt?.trim()) {
      setSourceMode('session');
      void generateDeck({
        sourceType: 'tutor-session',
        sourceLabel: autoTrigger.label || `${subject.name} Tutor Explanation`,
        notesText: autoTrigger.excerpt.trim(),
      });
    } else if (sessionMessages.length > 0) {
      setSourceMode('session');
      void generateDeck({
        sourceType: 'tutor-session',
        sourceLabel: autoTrigger.label || `${subject.name} Tutoring Session`,
        sessionMessages,
      });
    }
  }, [autoTrigger, generateDeck, sessionMessages, subject.name]);

  // Keyboard shortcuts for active-recall card study (Space = flip, Left/Right = navigate)
  useEffect(() => {
    if (viewMode !== 'card' || !currentCard) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'TEXTAREA' ||
          target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCardIndex((idx) => (idx + 1) % studyCards.length);
        setFlipped(false);
        setShowHint(false);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCardIndex((idx) => (idx - 1 + studyCards.length) % studyCards.length);
        setFlipped(false);
        setShowHint(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentCard, studyCards.length, viewMode]);

  const handleUploadNotesFile = (file: File) => {
    setErrorMsg(null);
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        const commaIdx = dataUrl.indexOf(',');
        if (commaIdx > 0) {
          setAttachedNoteImage({
            name: file.name,
            base64: dataUrl.slice(commaIdx + 1),
            mimeType: file.type,
            previewUrl: dataUrl,
          });
          setUploadedFileName(file.name);
        }
      };
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      if (text.trim()) {
        setNotesText(text.slice(0, FLASHCARD_LIMITS.notesTextMax));
        setUploadedFileName(file.name);
      } else {
        setErrorMsg('That file appears empty. Upload a .txt, .md, .csv, or photo of your notes.');
      }
    };
    reader.readAsText(file);
  };

  const handleRateCurrentCard = (rating: 'again' | 'good' | 'mastered') => {
    if (!activeDeck || !currentCard) return;
    const updatedCards = rateFlashcard(activeDeck.cards, currentCard.id, rating);
    const updatedDeck: FlashcardDeck = {
      ...activeDeck,
      cards: updatedCards,
      updatedAt: new Date().toISOString(),
    };
    setDecks((prev) => {
      const next = prev.map((d) => (d.id === updatedDeck.id ? updatedDeck : d));
      saveLocalDecks(activeUid, next);
      return next;
    });

    if (activeUid) {
      void saveFlashcardDeckToFirestore(updatedDeck, { isUpdate: true }).catch(() => undefined);
    }

    setFlipped(false);
    setShowHint(false);
    if (studyCards.length > 1) {
      setCardIndex((idx) => (idx + 1) % studyCards.length);
    }
  };

  const handleShuffleDeck = () => {
    if (!activeDeck) return;
    const ids = [...activeDeck.cards.map((c) => c.id)];
    for (let i = ids.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    setCardOrder(ids);
    setCardIndex(0);
    setFlipped(false);
    setShowHint(false);
  };

  const handleDeleteDeck = (deckId: string) => {
    setDecks((prev) => {
      const next = prev.filter((d) => d.id !== deckId);
      saveLocalDecks(activeUid, next);
      if (activeDeckId === deckId) {
        setActiveDeckId(next[0]?.id ?? null);
      }
      return next;
    });
    if (activeUid) {
      void deleteFlashcardDeckFromFirestore(deckId).catch(() => undefined);
    }
  };

  const loadSampleSubjectNotes = () => {
    setSourceMode('notes');
    setUploadedFileName(`${subject.shortName.toLowerCase().replace(/\s+/g, '-')}-notes.md`);
    setNotesText(
      `# ${subject.name} Revision Notes — ${subject.sampleTextTopic}\n` +
        `Core Focus Areas: ${subject.focusAreas.join(', ')}\n\n` +
        `- Understand the governing principles and first-principles definitions behind ${subject.focusAreas[0]}.\n` +
        `- Connect formulas and conceptual intuition for ${subject.focusAreas[1] ?? subject.name}.\n` +
        `- Watch out for common exam pitfalls, unit conversions, and boundary conditions in ${subject.focusAreas[2] ?? subject.name}.\n` +
        `- Practice applying these concepts to real-world problems and step-by-step derivations.`
    );
  };

  return (
    <section
      aria-label="AI Study Flashcards Generator and Deck Studio"
      className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
    >
      {/* Left Rail: Source Selection, Upload Notes & Saved Deck Library */}
      <div className="lg:col-span-4 space-y-4">
        <div className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[var(--og-accent)]" />
              <h2 className="text-sm font-semibold text-[var(--og-text-strong)]">
                Generate Study Flashcards
              </h2>
            </div>
            <span className="text-[11px] text-[var(--og-muted)]">{subject.shortName}</span>
          </div>

          {/* Source Mode Switcher */}
          <div
            role="tablist"
            aria-label="Flashcard source"
            className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-border)]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={sourceMode === 'session'}
              onClick={() => {
                setSourceMode('session');
                setErrorMsg(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                sourceMode === 'session'
                  ? 'bg-[var(--og-accent)] text-white'
                  : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
              }`}
            >
              Tutoring Session
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sourceMode === 'notes'}
              onClick={() => {
                setSourceMode('notes');
                setErrorMsg(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                sourceMode === 'notes'
                  ? 'bg-[var(--og-accent)] text-white'
                  : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
              }`}
            >
              Upload / Paste Notes
            </button>
          </div>

          {sourceMode === 'session' ? (
            <div className="rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-border)] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--og-text-strong)]">
                  Current {subject.name} Session
                </span>
                <span className="font-mono tabular-nums text-[var(--og-muted)]">
                  {sessionMessages.length} {sessionMessages.length === 1 ? 'message' : 'messages'}
                </span>
              </div>
              {sessionMessages.length > 0 ? (
                <p className="text-xs text-[var(--og-muted)] leading-relaxed line-clamp-3">
                  Latest topic: &ldquo;{sessionMessages[sessionMessages.length - 1]?.text.slice(0, 150)}
                  &rdquo;
                </p>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs text-[var(--og-muted)] leading-relaxed">
                    No tutoring messages in {subject.name} yet. Ask your AI Tutor a question first, or switch to Upload / Paste Notes.
                  </p>
                  <button
                    type="button"
                    onClick={onReturnToChat}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--og-accent)] hover:underline cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Open {subject.shortName} Tutor Chat</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <input
                ref={noteFileInputRef}
                type="file"
                accept=".txt,.md,.csv,.json,image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleUploadNotesFile(file);
                  e.target.value = '';
                }}
              />

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => noteFileInputRef.current?.click()}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] border border-dashed border-[var(--og-border)] text-xs font-medium text-[var(--og-text-strong)] cursor-pointer transition-colors"
                >
                  <Upload className="w-3.5 h-3.5 text-[var(--og-accent)]" />
                  <span>Upload Notes (.md, .txt, Photo)</span>
                </button>
                <button
                  type="button"
                  onClick={loadSampleSubjectNotes}
                  className="px-2.5 py-2 rounded-xl bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] border border-[var(--og-border)] text-xs text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
                  title="Fill sample study notes"
                >
                  Sample
                </button>
              </div>

              {uploadedFileName && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[var(--og-surface-2)] border border-[var(--og-border)] text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    {attachedNoteImage ? (
                      <ImageIcon className="w-3.5 h-3.5 text-[var(--og-accent)] shrink-0" />
                    ) : (
                      <FileText className="w-3.5 h-3.5 text-[var(--og-accent)] shrink-0" />
                    )}
                    <span className="truncate text-[var(--og-text-strong)]">{uploadedFileName}</span>
                  </div>
                  <button
                    type="button"
                    aria-label="Clear uploaded notes file"
                    onClick={() => {
                      setUploadedFileName(null);
                      setAttachedNoteImage(null);
                    }}
                    className="text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {attachedNoteImage && (
                <img
                  src={attachedNoteImage.previewUrl}
                  alt={attachedNoteImage.name}
                  className="w-full max-h-36 object-cover rounded-xl border border-[var(--og-border)]"
                />
              )}

              <div className="space-y-1">
                <label htmlFor="flashcard-notes-input" className="text-xs text-[var(--og-muted)]">
                  Or paste lecture notes, formulas, or reading excerpts
                </label>
                <textarea
                  id="flashcard-notes-input"
                  rows={5}
                  value={notesText}
                  onChange={(e) => setNotesText(e.target.value)}
                  placeholder={`Paste your ${subject.name} notes, key definitions, or class summary here...`}
                  className="w-full px-3 py-2.5 rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)] resize-y leading-relaxed"
                />
              </div>
            </div>
          )}

          {/* Card Count + Generate CTA */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[var(--og-muted)]">Deck size</span>
            <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[var(--og-surface-2)] border border-[var(--og-border)]">
              {[6, 8, 12].map((count) => (
                <button
                  key={count}
                  type="button"
                  aria-pressed={cardCount === count}
                  onClick={() => setCardCount(count)}
                  className={`px-2.5 py-1 rounded-md text-xs font-mono tabular-nums cursor-pointer transition-colors ${
                    cardCount === count
                      ? 'bg-[var(--og-surface)] text-[var(--og-text-strong)] font-semibold'
                      : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                  }`}
                >
                  {count}
                </button>
              ))}
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-start justify-between gap-2">
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => void generateDeck()}
                className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/20 text-rose-100 hover:bg-rose-500/30 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Retry</span>
              </button>
            </div>
          )}

          <button
            type="button"
            disabled={generating}
            onClick={() => void generateDeck()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--og-accent)] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50 cursor-pointer transition-opacity"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Generating {cardCount} Flashcards...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>
                  {sourceMode === 'session'
                    ? 'Auto-Generate from Session'
                    : 'Generate Flashcards from Notes'}
                </span>
              </>
            )}
          </button>
        </div>

        {/* Saved Decks Library */}
        <div className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--og-muted)]">
              Saved Flashcard Decks
            </h3>
            <span className="text-xs font-mono tabular-nums text-[var(--og-muted)]">
              {decks.length}
            </span>
          </div>

          {decks.length === 0 ? (
            <p className="text-xs text-[var(--og-muted)] leading-relaxed">
              Your generated decks will be saved here automatically for spaced review.
            </p>
          ) : (
            <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
              {decks.map((deck) => {
                const stats = computeDeckMasteryStats(deck.cards);
                const selected = activeDeck?.id === deck.id;
                return (
                  <div
                    key={deck.id}
                    className={`group rounded-xl border p-3 transition-colors ${
                      selected
                        ? 'bg-[var(--og-surface-2)] border-[var(--og-accent)]'
                        : 'bg-[var(--og-surface)] border-[var(--og-border)] hover:bg-[var(--og-surface-hover)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveDeckId(deck.id);
                          setUnmasteredOnly(false);
                        }}
                        className="flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <p className="text-xs font-semibold text-[var(--og-text-strong)] truncate">
                          {deck.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--og-muted)] truncate">
                          {deck.subjectName} · {deck.cards.length} cards · {stats.percentMastered}% mastered
                        </p>
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${deck.title}`}
                        onClick={() => handleDeleteDeck(deck.id)}
                        className="p-1 text-[var(--og-muted)] hover:text-rose-400 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right Stage: Interactive Flip-Card Active Recall Studio */}
      <div className="lg:col-span-8 rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-5 space-y-5 min-h-[460px] flex flex-col">
        {!activeDeck ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center max-w-md mx-auto py-12 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[var(--og-surface-2)] border border-[var(--og-border)] flex items-center justify-center">
              <Layers className="w-6 h-6 text-[var(--og-accent)]" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-display text-xl font-semibold text-[var(--og-text-strong)]">
                Active-Recall Flashcard Studio
              </h2>
              <p className="text-sm text-[var(--og-muted)] leading-relaxed">
                Turn your current AI tutoring session or any uploaded lecture notes and handwritten note photos into an interactive study deck in seconds.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {sessionMessages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSourceMode('session');
                    void generateDeck({
                      sourceType: 'tutor-session',
                      sourceLabel: `${subject.name} Tutoring Session`,
                      sessionMessages,
                    });
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--og-accent)] text-white text-xs font-semibold hover:opacity-95 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Auto-Generate from {subject.shortName} Session</span>
                </button>
              )}
              <button
                type="button"
                onClick={loadSampleSubjectNotes}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] border border-[var(--og-border)] text-xs font-medium text-[var(--og-text-strong)] cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-[var(--og-accent)]" />
                <span>Try Sample {subject.shortName} Notes</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Deck Header & Mastery Progress */}
            <div className="space-y-3 pb-4 border-b border-[var(--og-border)]">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--og-text-strong)]">
                    {activeDeck.title}
                  </h2>
                  <p className="text-xs text-[var(--og-muted)]">
                    {activeDeck.subjectName} · Source: {activeDeck.sourceLabel} ·{' '}
                    <span className="font-mono tabular-nums text-[var(--og-text-strong)]">
                      {masteryStats.mastered}/{masteryStats.total}
                    </span>{' '}
                    mastered ({masteryStats.percentMastered}%)
                  </p>
                </div>

                {/* Deck Toolbar */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    aria-pressed={unmasteredOnly}
                    onClick={() => {
                      setUnmasteredOnly((v) => !v);
                      setCardIndex(0);
                      setFlipped(false);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                      unmasteredOnly
                        ? 'bg-[var(--og-accent)] border-[var(--og-accent)] text-white'
                        : 'bg-[var(--og-surface-2)] border-[var(--og-border)] text-[var(--og-text)] hover:text-[var(--og-text-strong)]'
                    }`}
                  >
                    Unmastered Only
                  </button>
                  <button
                    type="button"
                    onClick={handleShuffleDeck}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] border border-[var(--og-border)] text-xs text-[var(--og-text)] cursor-pointer"
                    title="Shuffle deck"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>Shuffle</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode((m) => (m === 'card' ? 'grid' : 'card'))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] border border-[var(--og-border)] text-xs text-[var(--og-text)] cursor-pointer"
                  >
                    <Grid2x2 className="w-3.5 h-3.5" />
                    <span>{viewMode === 'card' ? 'All Cards' : 'Study Card'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        `${activeDeck.id}.csv`,
                        exportDeckToCsv(activeDeck),
                        'text/csv;charset=utf-8'
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] border border-[var(--og-border)] text-xs text-[var(--og-text)] cursor-pointer"
                    title="Export CSV for Anki or Quizlet"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        `${activeDeck.id}.md`,
                        exportDeckToMarkdown(activeDeck),
                        'text/markdown;charset=utf-8'
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] border border-[var(--og-border)] text-xs text-[var(--og-text)] cursor-pointer"
                    title="Export Markdown study sheet"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>.md</span>
                  </button>
                </div>
              </div>

              {/* Clean Mastery Progress Bar */}
              <div className="h-1.5 w-full rounded-full bg-[var(--og-surface-2)] overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${masteryStats.percentMastered}%` }}
                />
              </div>
            </div>

            {/* Study Body */}
            {studyCards.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-10 space-y-3">
                <CheckCircle2 className="w-10 h-10 text-emerald-400" />
                <h3 className="text-base font-semibold text-[var(--og-text-strong)]">
                  Every card in this deck is mastered!
                </h3>
                <p className="text-xs text-[var(--og-muted)]">
                  Switch off &ldquo;Unmastered Only&rdquo; to review the complete deck again.
                </p>
                <button
                  type="button"
                  onClick={() => setUnmasteredOnly(false)}
                  className="px-4 py-2 rounded-xl bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] border border-[var(--og-border)] text-xs font-medium text-[var(--og-text-strong)] cursor-pointer"
                >
                  Review All {activeDeck.cards.length} Cards
                </button>
              </div>
            ) : viewMode === 'grid' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto pr-1">
                {studyCards.map((card, idx) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => {
                      setCardIndex(idx);
                      setFlipped(false);
                      setShowHint(false);
                      setViewMode('card');
                    }}
                    className="text-left p-4 rounded-xl bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] border border-[var(--og-border)] space-y-2 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-[11px] text-[var(--og-muted)]">
                      <span>
                        #{idx + 1} · {card.topicTag}
                      </span>
                      <span
                        className={
                          card.mastery === 'mastered'
                            ? 'text-emerald-400 font-medium'
                            : card.mastery === 'learning'
                              ? 'text-amber-400 font-medium'
                              : ''
                        }
                      >
                        {card.mastery === 'mastered'
                          ? 'Mastered'
                          : card.mastery === 'learning'
                            ? 'Learning'
                            : card.difficulty}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-[var(--og-text-strong)] leading-snug">
                      {card.front}
                    </p>
                    <p className="text-xs text-[var(--og-muted)] leading-relaxed line-clamp-2">
                      {card.back}
                    </p>
                  </button>
                ))}
              </div>
            ) : (
              currentCard && (
                <div className="flex-1 flex flex-col justify-between gap-5">
                  {/* Tactile Interactive Flashcard Surface */}
                  <div
                    role="button"
                    tabIndex={0}
                    aria-label={flipped ? 'Flashcard answer side. Click to flip back to question.' : 'Flashcard question side. Click to reveal answer.'}
                    onClick={() => setFlipped((f) => !f)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.code === 'Space') {
                        e.preventDefault();
                        setFlipped((f) => !f);
                      }
                    }}
                    className={`relative rounded-2xl border p-6 sm:p-8 min-h-[260px] flex flex-col justify-between transition-colors cursor-pointer select-none ${
                      flipped
                        ? 'bg-[var(--og-surface-2)] border-[var(--og-accent)]'
                        : 'bg-[var(--og-surface-2)]/70 border-[var(--og-border)] hover:border-[var(--og-accent)]/60'
                    }`}
                  >
                    {/* Card Metadata Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--og-muted)]">
                      <span className="font-medium text-[var(--og-text-strong)]">
                        {flipped ? 'ANSWER' : 'QUESTION'} · Card {safeCardIndex + 1} of{' '}
                        {studyCards.length}
                      </span>
                      <span className="capitalize">
                        {currentCard.topicTag} · {currentCard.difficulty}
                        {currentCard.mastery === 'mastered' ? ' · Mastered' : ''}
                      </span>
                    </div>

                    {/* Card Main Content */}
                    <div className="py-5 space-y-4">
                      {!flipped ? (
                        <>
                          <p className="font-display text-lg sm:text-2xl font-medium text-[var(--og-text-strong)] leading-snug whitespace-pre-wrap">
                            {currentCard.front}
                          </p>
                          {showHint && currentCard.hint && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="p-3 rounded-xl bg-[var(--og-surface)] border border-[var(--og-border)] text-xs text-amber-300/95 leading-relaxed"
                            >
                              Hint: {currentCard.hint}
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="space-y-3 border-l-2 border-[var(--og-accent)] pl-4">
                          <p className="text-xs text-[var(--og-muted)] line-clamp-2">
                            {currentCard.front}
                          </p>
                          <p className="text-base sm:text-lg text-[var(--og-text-strong)] leading-relaxed whitespace-pre-wrap">
                            {currentCard.back}
                          </p>
                          {currentCard.hint && (
                            <p className="text-xs text-[var(--og-muted)] pt-1">
                              Memory cue: {currentCard.hint}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Card Bottom Helper Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--og-muted)]">
                      {!flipped ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setShowHint((h) => !h);
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--og-surface)] border border-[var(--og-border)] text-xs text-[var(--og-text)] hover:text-[var(--og-text-strong)] cursor-pointer"
                        >
                          <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
                          <span>{showHint ? 'Hide Hint' : 'Show Hint'}</span>
                        </button>
                      ) : (
                        <span className="text-[11px]">
                          Rate your recall below to track mastery
                        </span>
                      )}
                      <span className="text-[11px]">
                        {flipped ? 'Click card or press Space for question' : 'Click card or press Space to reveal answer'}
                      </span>
                    </div>
                  </div>

                  {/* Spaced Recall Rating Controls + Navigation */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCardIndex((idx) => (idx - 1 + studyCards.length) % studyCards.length);
                          setFlipped(false);
                          setShowHint(false);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] border border-[var(--og-border)] text-xs font-medium text-[var(--og-text-strong)] cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Prev</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setFlipped((f) => !f)}
                        className="px-3.5 py-2 rounded-xl bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] border border-[var(--og-border)] text-xs font-medium text-[var(--og-text-strong)] cursor-pointer"
                      >
                        {flipped ? 'Show Question' : 'Flip Answer'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCardIndex((idx) => (idx + 1) % studyCards.length);
                          setFlipped(false);
                          setShowHint(false);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] border border-[var(--og-border)] text-xs font-medium text-[var(--og-text-strong)] cursor-pointer"
                      >
                        <span>Next</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleRateCurrentCard('again')}
                        className="px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-xs font-medium text-rose-200 cursor-pointer"
                      >
                        Needs Review
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRateCurrentCard('good')}
                        className="px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-xs font-medium text-amber-200 cursor-pointer"
                      >
                        Good
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRateCurrentCard('mastered')}
                        className="px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-xs font-semibold text-emerald-200 cursor-pointer"
                      >
                        Mastered
                      </button>
                    </div>
                  </div>
                </div>
              )
            )}
          </>
        )}
      </div>
    </section>
  );
};
