import { describe, it, expect, beforeEach, vi } from "vitest";
import { useStore, flushStore, type NoteFile } from "./useStore";

const mem = vi.hoisted(() => {
  const mem = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    },
  });
  return mem;
});

function note(id: string, parentId: string | null, isFolder = false): NoteFile {
  return { id, name: id, content: "", tags: [], parentId, isFolder, createdAt: "", updatedAt: "" };
}

const parentOf = (id: string) => useStore.getState().notes.find((n) => n.id === id)?.parentId;

beforeEach(() => {
  useStore.setState({
    notes: [note("a", null, true), note("b", "a", true), note("c", "b")],
    openNoteIds: [],
    activeNoteId: null,
    lastDeletedNotes: null,
  });
});

describe("moveNote", () => {
  it("refuses to move a folder into itself or its own subtree", () => {
    useStore.getState().moveNote("a", "a");
    useStore.getState().moveNote("a", "b");
    expect(parentOf("a")).toBe(null);
  });

  it("still moves into an unrelated folder", () => {
    useStore.getState().moveNote("c", "a");
    expect(parentOf("c")).toBe("a");
  });
});

describe("restoreLastDeletion", () => {
  it("reopens the restored note as a tab", () => {
    useStore.getState().setActiveNote("c");
    useStore.getState().deleteNote("c");
    expect(useStore.getState().openNoteIds).toEqual([]);
    useStore.getState().restoreLastDeletion();
    expect(useStore.getState().openNoteIds).toEqual(["c"]);
    expect(useStore.getState().activeNoteId).toBe("c");
  });
});

describe("batched persistence", () => {
  it("batches writes, skips timer ticks and drops the chat mirror", () => {
    vi.useFakeTimers();
    flushStore();
    mem.clear();
    const stored = () => JSON.parse(mem.get("hades-store") ?? "null")?.state;

    useStore.getState().updateNote("c", { content: "x" });
    useStore.getState().updateNote("c", { content: "xy" });
    expect(stored()).toBe(undefined);
    vi.advanceTimersByTime(1000);
    expect(stored().notes.find((n: NoteFile) => n.id === "c").content).toBe("xy");
    expect(stored().chatMessages).toEqual([]);

    useStore.setState({ timeLeft: 42 });
    vi.advanceTimersByTime(5000);
    expect(stored().timeLeft).not.toBe(42);
    flushStore();
    expect(stored().timeLeft).toBe(42);
    vi.useRealTimers();
  });
});
