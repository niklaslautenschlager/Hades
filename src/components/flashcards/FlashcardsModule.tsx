import { useState, useEffect, useCallback } from "react";
import {
  Plus,
  Trash2,
  Edit3,
  Play,
  ArrowLeft,
  RotateCcw,
  Shuffle,
  Layers,
  BookOpen,
  X,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useShallow } from "zustand/react/shallow";
import { useStore, type FlashcardDeck, type Flashcard, type ReviewRating } from "../../store/useStore";
import {
  advance,
  buildQueue,
  isDue,
  reviewControls,
  type SessionMode,
  type SessionState,
} from "../../lib/flashcardSession";

const DECK_COLORS = [
  "#3f3f46", "#ef4444", "#f97316", "#eab308",
  "#22c55e", "#06b6d4", "#3b82f6", "#a855f7",
];

const RATINGS: { rating: ReviewRating; label: string; key: string; color: string }[] = [
  { rating: 0, label: "Again", key: "1", color: "text-red-400 hover:bg-red-950/40" },
  { rating: 2, label: "Hard", key: "2", color: "text-orange-400 hover:bg-orange-950/40" },
  { rating: 3, label: "Good", key: "3", color: "text-green-400 hover:bg-green-950/40" },
  { rating: 5, label: "Easy", key: "4", color: "text-blue-400 hover:bg-blue-950/40" },
];

function todayStr(): string {
  return new Date().toISOString().split("T")[0];
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

// ─── Review Session ──────────────────────────────────────────────────────────

function ReviewSession({
  deck,
  cards,
  mode,
  onExit,
  onStart,
}: {
  deck: FlashcardDeck;
  cards: Flashcard[];
  mode: SessionMode;
  onExit: () => void;
  onStart: (mode: SessionMode) => void;
}) {
  const reviewFlashcard = useStore((s) => s.reviewFlashcard);
  const today = todayStr();

  // Frozen at mount: a rating moves nextReview in the store, which must never resize or reindex the running session.
  const [session, setSession] = useState<SessionState>(() => ({
    queue: buildQueue(cards, mode, todayStr(), { shuffle: mode === "all" }),
    index: 0,
  }));
  const [startCount] = useState(session.queue.length);
  const [showBack, setShowBack] = useState(false);

  const card = session.queue[session.index];
  const total = session.queue.length;

  const handleRate = useCallback(
    (rating: ReviewRating) => {
      if (!card) return;
      reviewFlashcard(card.id, rating);
      setShowBack(false);
      setSession(advance(session, rating));
    },
    [card, session, reviewFlashcard]
  );

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (!card || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      if (!showBack && (e.key === " " || e.key === "Enter")) {
        e.preventDefault();
        setShowBack(true);
        return;
      }
      if (showBack) {
        const match = RATINGS.find((r) => r.key === e.key);
        if (match) handleRate(match.rating);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showBack, card, handleRate]);

  if (!card) {
    const controls = reviewControls(cards, today);
    const title =
      controls.total === 0 ? "This deck is empty"
      : startCount === 0 ? "No cards due"
      : "Session complete!";
    const body =
      controls.total === 0
        ? "Add a card to start studying."
        : startCount === 0
          ? `Nothing is scheduled for today. All ${plural(controls.total, "card")} are still in this deck. Drill them any time.`
          : `You went through ${plural(startCount, "card")}. All ${controls.total} stay in the deck for drilling and future reviews.`;

    return (
      <div className="flex flex-col items-center justify-center h-full gap-6 px-6">
        <div className="w-16 h-16 rounded-2xl bg-surface-hover flex items-center justify-center">
          <BookOpen className="w-7 h-7 text-foreground-secondary" />
        </div>
        <div className="text-center max-w-sm">
          <h2 className="text-lg font-semibold text-foreground">{title}</h2>
          <p className="text-sm text-muted mt-1">{body}</p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {controls.canDrill && (
            <button onClick={() => onStart("all")} className="btn-primary flex items-center gap-2">
              {mode === "all" ? <RotateCcw className="w-4 h-4" /> : <Shuffle className="w-4 h-4" />}
              {mode === "all" ? "Drill again" : "Drill all cards"} ({controls.total})
            </button>
          )}
          {controls.canReviewDue && (
            <button onClick={() => onStart("due")} className="btn-ghost flex items-center gap-2">
              <Play className="w-4 h-4" />
              Review due ({controls.due})
            </button>
          )}
          <button onClick={onExit} className="btn-ghost flex items-center gap-2">
            <ArrowLeft className="w-4 h-4" />
            Back to deck
          </button>
        </div>
      </div>
    );
  }

  const live = cards.find((c) => c.id === card.id) ?? card;

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-border flex-shrink-0">
        <button onClick={onExit} className="btn-ghost flex items-center gap-1.5 text-sm">
          <ArrowLeft className="w-3.5 h-3.5" />
          {deck.name}
        </button>
        <div className="flex items-center gap-3">
          <span className="text-xs px-2 py-0.5 rounded-md bg-surface-hover text-muted">
            {mode === "all" ? "Drill" : "Review"}
          </span>
          <span className="text-xs text-muted">
            {session.index + 1} / {total}
          </span>
          <div className="w-32 h-1.5 bg-surface-hover rounded-full overflow-hidden">
            <div
              className="h-full bg-accent-gradient rounded-full transition-all duration-300"
              style={{ width: `${((session.index + 1) / total) * 100}%` }}
            />
          </div>
        </div>
      </div>

      {/* Card */}
      <div className="flex-1 flex items-center justify-center p-8">
        <motion.div
          key={`${session.index}-${card.id}-${showBack ? "back" : "front"}`}
          initial={{ opacity: 0, rotateY: showBack ? -90 : 0 }}
          animate={{ opacity: 1, rotateY: 0 }}
          transition={{ duration: 0.3 }}
          onClick={() => !showBack && setShowBack(true)}
          className={`w-full max-w-lg min-h-[280px] surface p-8 flex flex-col items-center justify-center
                     text-center cursor-pointer select-none transition-all hover:border-border-active
                     ${!showBack ? "hover:scale-[1.01]" : ""}`}
          style={{ borderLeftColor: deck.color, borderLeftWidth: 4 }}
        >
          <span className="text-xs font-medium text-muted uppercase tracking-wider mb-4">
            {showBack ? "Answer" : "Question"}
          </span>
          <p className="text-lg text-foreground leading-relaxed whitespace-pre-wrap">
            {showBack ? card.back : card.front}
          </p>
          {!showBack && (
            <p className="text-xs text-muted mt-6">Click to reveal · Space</p>
          )}
          {!isDue(live, today) && (
            <p className="text-[11px] text-muted mt-4">Not due · rating won't change its schedule</p>
          )}
        </motion.div>
      </div>

      {/* Rating buttons (only visible when answer shown) */}
      <AnimatePresence>
        {showBack && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="flex items-center justify-center gap-3 px-6 py-5 border-t border-border flex-shrink-0"
          >
            <span className="text-xs text-muted mr-2">How well did you know it?</span>
            {RATINGS.map(({ rating, label, key, color }) => (
              <button
                key={rating}
                onClick={() => handleRate(rating)}
                className={`px-4 py-2 rounded-lg text-sm font-medium border border-border
                           transition-all duration-150 ${color}`}
              >
                <kbd className="font-mono text-[10px] opacity-60 mr-1">{key}</kbd>
                {label}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Add Card Modal ──────────────────────────────────────────────────────────

function AddCardModal({
  deckId,
  onClose,
  initialFront,
  initialBack,
  editCardId,
}: {
  deckId: string;
  onClose: () => void;
  initialFront?: string;
  initialBack?: string;
  editCardId?: string;
}) {
  const { addFlashcard, updateFlashcard } = useStore(
    useShallow((s) => ({ addFlashcard: s.addFlashcard, updateFlashcard: s.updateFlashcard }))
  );
  const [front, setFront] = useState(initialFront ?? "");
  const [back, setBack] = useState(initialBack ?? "");

  const isEdit = Boolean(editCardId);

  function handleSave() {
    if (!front.trim() || !back.trim()) return;
    if (isEdit) {
      updateFlashcard(editCardId!, { front: front.trim(), back: back.trim() });
      onClose();
    } else {
      addFlashcard(deckId, front.trim(), back.trim());
      setFront("");
      setBack("");
    }
  }

  function handleSaveAndClose() {
    if (front.trim() && back.trim()) {
      if (isEdit) {
        updateFlashcard(editCardId!, { front: front.trim(), back: back.trim() });
      } else {
        addFlashcard(deckId, front.trim(), back.trim());
      }
    }
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md surface p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-base font-semibold text-foreground">
            {isEdit ? "Edit Flashcard" : "Add Flashcard"}
          </h2>
          <button onClick={onClose} className="btn-ghost !p-1.5"><X className="w-4 h-4" /></button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs text-muted mb-1.5">Front (Question)</label>
            <textarea
              autoFocus
              value={front}
              onChange={(e) => setFront(e.target.value)}
              placeholder="What is...?"
              rows={3}
              className="input-base resize-none text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-muted mb-1.5">Back (Answer)</label>
            <textarea
              value={back}
              onChange={(e) => setBack(e.target.value)}
              placeholder="The answer is..."
              rows={3}
              className="input-base resize-none text-sm"
              onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) handleSave(); }}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 mt-5 pt-4 border-t border-border">
          {!isEdit && (
            <button onClick={handleSave} className="btn-ghost text-sm" disabled={!front.trim() || !back.trim()}>
              Add & Continue
            </button>
          )}
          <button onClick={handleSaveAndClose} className="btn-primary text-sm">
            {isEdit
              ? "Save & Close"
              : (front.trim() && back.trim() ? "Add & Close" : "Close")}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

// ─── Deck View ───────────────────────────────────────────────────────────────

function DeckView({
  deck,
  onBack,
  onReview,
}: {
  deck: FlashcardDeck;
  onBack: () => void;
  onReview: (mode: SessionMode) => void;
}) {
  const { flashcards, deleteFlashcard } = useStore(
    useShallow((s) => ({
      flashcards: s.flashcards,
      deleteFlashcard: s.deleteFlashcard,
    }))
  );

  const cards = flashcards.filter((c) => c.deckId === deck.id);
  const today = todayStr();
  const controls = reviewControls(cards, today);
  const [addModal, setAddModal] = useState(false);
  const [editCard, setEditCard] = useState<Flashcard | null>(null);

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-6 py-4 border-b border-border flex-shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="btn-ghost flex items-center gap-1.5 text-sm">
            <ArrowLeft className="w-3.5 h-3.5" />
            Decks
          </button>
          <div className="w-3 h-3 rounded-sm" style={{ background: deck.color }} />
          <h1 className="text-sm font-semibold text-foreground">{deck.name}</h1>
          <span className="text-xs text-muted">
            {plural(controls.total, "card")}
            {controls.canReviewDue && ` · ${controls.due} due`}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {controls.canReviewDue && (
            <button onClick={() => onReview("due")} className="btn-primary flex items-center gap-1.5 text-sm">
              <Play className="w-3.5 h-3.5" />
              Review due ({controls.due})
            </button>
          )}
          {controls.canDrill && (
            <button
              onClick={() => onReview("all")}
              className={`${controls.canReviewDue ? "btn-ghost" : "btn-primary"} flex items-center gap-1.5 text-sm`}
            >
              <Shuffle className="w-3.5 h-3.5" />
              Drill all ({controls.total})
            </button>
          )}
          <button onClick={() => setAddModal(true)} className="btn-ghost flex items-center gap-1.5 text-sm">
            <Plus className="w-3.5 h-3.5" />
            Add Card
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-4">
        {cards.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <Layers className="w-8 h-8 text-muted" />
            <p className="text-sm text-muted">No cards yet. Add your first one.</p>
          </div>
        ) : (
          <div className="max-w-2xl mx-auto space-y-2">
            {cards.map((card) => (
              <div key={card.id} className="group surface p-4 flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{card.front}</p>
                  <p className="text-xs text-muted mt-1 truncate">{card.back}</p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className={`text-xs px-2 py-0.5 rounded-md ${
                    isDue(card, today)
                      ? "bg-red-950/30 text-red-400"
                      : "bg-surface-hover text-muted"
                  }`}>
                    {isDue(card, today) ? "Due" : `${card.interval}d`}
                  </span>
                  <button
                    onClick={() => setEditCard(card)}
                    className="opacity-0 group-hover:opacity-100 text-muted hover:text-foreground-secondary transition-all"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => deleteFlashcard(card.id)}
                    className="opacity-0 group-hover:opacity-100 text-muted hover:text-red-400 transition-all"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {addModal && <AddCardModal deckId={deck.id} onClose={() => setAddModal(false)} />}
      {editCard && (
        <AddCardModal
          deckId={deck.id}
          editCardId={editCard.id}
          initialFront={editCard.front}
          initialBack={editCard.back}
          onClose={() => setEditCard(null)}
        />
      )}
    </div>
  );
}

// ─── Main Module ─────────────────────────────────────────────────────────────

export default function FlashcardsModule() {
  const { flashcardDecks, flashcards, addDeck, deleteDeck, renameDeck } = useStore(
    useShallow((s) => ({
      flashcardDecks: s.flashcardDecks,
      flashcards: s.flashcards,
      addDeck: s.addDeck,
      deleteDeck: s.deleteDeck,
      renameDeck: s.renameDeck,
    }))
  );

  const [activeDeckId, setActiveDeckId] = useState<string | null>(null);
  const [session, setSession] = useState<{ mode: SessionMode; run: number } | null>(null);
  const [newDeckName, setNewDeckName] = useState("");
  const [newDeckColor, setNewDeckColor] = useState(DECK_COLORS[0]);
  const [showNewDeck, setShowNewDeck] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  const activeDeck = flashcardDecks.find((d) => d.id === activeDeckId);
  const deckCards = activeDeck ? flashcards.filter((c) => c.deckId === activeDeck.id) : [];
  const today = todayStr();

  // `run` is part of the key so "Drill again" mounts a fresh session with a freshly built queue.
  function startSession(mode: SessionMode) {
    setSession((prev) => ({ mode, run: (prev?.run ?? 0) + 1 }));
  }

  if (activeDeck && session) {
    return (
      <ReviewSession
        key={session.run}
        deck={activeDeck}
        cards={deckCards}
        mode={session.mode}
        onExit={() => setSession(null)}
        onStart={startSession}
      />
    );
  }

  if (activeDeck) {
    return (
      <DeckView
        deck={activeDeck}
        onBack={() => setActiveDeckId(null)}
        onReview={startSession}
      />
    );
  }

  function handleAddDeck() {
    if (!newDeckName.trim()) return;
    addDeck(newDeckName.trim(), newDeckColor);
    setNewDeckName("");
    setShowNewDeck(false);
  }

  return (
    <div className="flex flex-col h-full">
      <header className="flex items-center justify-between px-6 py-4 border-b border-border flex-shrink-0">
        <div>
          <h1 className="text-sm font-semibold text-foreground">Flashcards</h1>
          <p className="text-xs text-muted mt-0.5">
            {plural(flashcardDecks.length, "deck")} · {plural(flashcards.length, "card")} ·{" "}
            {flashcards.filter((c) => isDue(c, today)).length} due today
          </p>
        </div>
        <button onClick={() => setShowNewDeck(true)} className="btn-primary flex items-center gap-1.5 text-sm">
          <Plus className="w-3.5 h-3.5" />
          New Deck
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-6 py-4">
        <div className="max-w-2xl mx-auto">
          {/* New deck form */}
          <AnimatePresence>
            {showNewDeck && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="mb-4 overflow-hidden"
              >
                <div className="surface p-4">
                  <div className="flex items-center gap-3 mb-3">
                    <input
                      autoFocus
                      value={newDeckName}
                      onChange={(e) => setNewDeckName(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleAddDeck()}
                      placeholder="Deck name..."
                      className="input-base text-sm flex-1"
                    />
                  </div>
                  <div className="flex items-center gap-2 mb-3">
                    {DECK_COLORS.map((c) => (
                      <button
                        key={c}
                        onClick={() => setNewDeckColor(c)}
                        className={`w-5 h-5 rounded-full transition-all ${
                          newDeckColor === c ? "ring-2 ring-offset-2 ring-offset-[var(--color-surface)] ring-foreground" : ""
                        }`}
                        style={{ background: c }}
                      />
                    ))}
                  </div>
                  <div className="flex justify-end gap-2">
                    <button onClick={() => setShowNewDeck(false)} className="btn-ghost text-xs">Cancel</button>
                    <button onClick={handleAddDeck} className="btn-primary text-xs" disabled={!newDeckName.trim()}>Create</button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Deck list */}
          {flashcardDecks.length === 0 && !showNewDeck && (
            <div className="flex flex-col items-center justify-center py-16 gap-3">
              <div className="w-12 h-12 rounded-2xl bg-surface-hover flex items-center justify-center">
                <Layers className="w-6 h-6 text-muted" />
              </div>
              <p className="text-sm text-muted">No decks yet. Create one to get started.</p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {flashcardDecks.map((deck) => {
              const cards = flashcards.filter((c) => c.deckId === deck.id);
              const dueCount = cards.filter((c) => isDue(c, today)).length;

              return (
                <motion.div
                  key={deck.id}
                  whileHover={{ scale: 1.01 }}
                  onClick={() => setActiveDeckId(deck.id)}
                  className="surface p-5 cursor-pointer transition-all hover:border-border-active group"
                  style={{ borderLeftColor: deck.color, borderLeftWidth: 4 }}
                >
                  <div className="flex items-start justify-between mb-3">
                    {editingId === deck.id ? (
                      <input
                        autoFocus
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        onBlur={() => {
                          if (editName.trim()) renameDeck(deck.id, editName.trim());
                          setEditingId(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            if (editName.trim()) renameDeck(deck.id, editName.trim());
                            setEditingId(null);
                          }
                          e.stopPropagation();
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="input-base text-sm font-medium"
                      />
                    ) : (
                      <h3 className="text-sm font-semibold text-foreground">{deck.name}</h3>
                    )}
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingId(deck.id);
                          setEditName(deck.name);
                        }}
                        className="p-1 rounded text-muted hover:text-foreground-secondary"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteDeck(deck.id);
                        }}
                        className="p-1 rounded text-muted hover:text-red-400"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-muted">
                    <span>{plural(cards.length, "card")}</span>
                    {dueCount > 0 && (
                      <span className="text-red-400 font-medium">{dueCount} due</span>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
