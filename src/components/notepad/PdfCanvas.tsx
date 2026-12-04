import { useEffect, useRef, useState, useCallback } from "react";
import { Loader2, Plus, Minus } from "lucide-react";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { useStore } from "../../store/useStore";

// PDF.js-based renderer (replaces the native iframe) so we control the page and
// can remember it across tab/module switches. Pages render lazily to canvas as
// they scroll near the viewport. The current page is persisted per-PDF.

interface Props {
  url: string;       // blob: URL for the PDF bytes
  storageKey: string; // doc id or filename — where to remember the page
}

export default function PdfCanvas({ url, storageKey }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const docRef = useRef<PDFDocumentProxy | null>(null);
  const rendered = useRef<Set<number>>(new Set());
  const [numPages, setNumPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [aspect, setAspect] = useState("1 / 1.414");
  const [zoom, setZoom] = useState(() => useStore.getState().pdfZoom[storageKey] ?? 1);
  const zoomRef = useRef(zoom);
  // Fractional page (12.4 = 40% down page 12), so a return lands on the same line, not the page top.
  const posRef = useRef(1);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const zoomSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Render one page into its placeholder canvas at the container's width × zoom.
  const renderPage = useCallback(async (pageNum: number) => {
    const doc = docRef.current;
    const container = scrollRef.current;
    if (!doc || !container || rendered.current.has(pageNum)) return;
    const holder = container.querySelector<HTMLDivElement>(`[data-page="${pageNum}"]`);
    if (!holder) return;
    rendered.current.add(pageNum);
    try {
      const pdfPage = await doc.getPage(pageNum);
      const unscaled = pdfPage.getViewport({ scale: 1 });
      const targetW = Math.max(200, (container.clientWidth - 24) * zoomRef.current);
      const scale = (targetW / unscaled.width) * (window.devicePixelRatio || 1);
      const viewport = pdfPage.getViewport({ scale });
      // The page's own ratio keeps the placeholder the right height once the canvas is evicted.
      holder.style.aspectRatio = `${unscaled.width} / ${unscaled.height}`;
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      canvas.style.width = "100%";
      canvas.style.height = "auto";
      canvas.style.display = "block";
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      await pdfPage.render({ canvasContext: ctx, viewport }).promise;
      pdfPage.cleanup();
      if (rendered.current.has(pageNum)) holder.replaceChildren(canvas);
    } catch {
      rendered.current.delete(pageNum); // allow a retry
    }
  }, []);

  // Load the document.
  useEffect(() => {
    let cancelled = false;
    rendered.current = new Set();
    setLoading(true);
    setError(null);
    setNumPages(0);

    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
        const doc = await pdfjs.getDocument({ url }).promise;
        if (cancelled) { await doc.destroy(); return; }
        docRef.current = doc;
        // Size every placeholder like page 1 so scroll offsets hold before pages render.
        const first = (await doc.getPage(1)).getViewport({ scale: 1 });
        if (cancelled) return;
        setAspect(`${first.width} / ${first.height}`);
        setNumPages(doc.numPages);
        setLoading(false);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : String(e));
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      docRef.current?.destroy().catch(() => {});
      docRef.current = null;
    };
  }, [url]);

  function scrollToPos(pos: number) {
    const container = scrollRef.current;
    const holder = container?.querySelector<HTMLElement>(`[data-page="${Math.floor(pos)}"]`);
    if (!container || !holder) return;
    container.scrollTop = holder.offsetTop + (pos % 1) * holder.offsetHeight;
  }

  // Once the placeholders exist, jump to the saved position and render around it.
  useEffect(() => {
    if (numPages === 0) return;
    const saved = useStore.getState().pdfPages[storageKey];
    if (saved && saved >= 1 && saved < numPages + 1) scrollToPos(saved);
    onScroll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [numPages]);

  // Leaving the PDF within the save debounce must not lose the last scroll.
  useEffect(() => () => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      useStore.getState().setPdfPage(storageKey, posRef.current);
    }
  }, [storageKey]);

  function onScroll() {
    const container = scrollRef.current;
    if (!container) return;
    const holders = container.querySelectorAll<HTMLElement>("[data-page]");
    const top = container.scrollTop;
    const view = container.clientHeight;
    let current = holders[0] ?? null;
    for (const h of holders) {
      const pageNum = Number(h.dataset.page);
      const dist = Math.abs(h.offsetTop - top);
      // Lazy-render pages within ~1.5 viewports; drop canvases far off-screen to bound memory.
      if (dist < view * 1.5) void renderPage(pageNum);
      else if (dist > view * 4 && h.firstChild) {
        rendered.current.delete(pageNum);
        h.replaceChildren();
      }
      if (h.offsetTop - 12 <= top) current = h;
    }
    if (!current) return;
    const pageNum = Number(current.dataset.page);
    const frac = Math.min(0.999, Math.max(0, (top - current.offsetTop) / (current.offsetHeight || 1)));
    posRef.current = pageNum + Math.round(frac * 1000) / 1000;
    if (pageNum !== page) setPage(pageNum);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      saveTimer.current = null;
      useStore.getState().setPdfPage(storageKey, posRef.current);
    }, 400);
  }

  // ── Zoom (§3.1) ────────────────────────────────────────────────────────────
  // Re-render visible pages whenever the zoom factor changes, keeping the
  // current page anchored, and persist the chosen zoom per document.
  useEffect(() => {
    if (zoomRef.current === zoom) return;
    zoomRef.current = zoom;
    if (zoomSaveTimer.current) clearTimeout(zoomSaveTimer.current);
    zoomSaveTimer.current = setTimeout(() => useStore.getState().setPdfZoom(storageKey, zoom), 400);
    if (numPages === 0) return;
    // Placeholders keep their aspect ratio, so the fractional position survives the re-layout.
    const pos = posRef.current;
    rendered.current = new Set(); // force re-render at the new scale
    scrollToPos(pos);
    onScroll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom]);

  function adjustZoom(delta: number) {
    setZoom((z) => Math.max(0.5, Math.min(3, Math.round((z + delta) * 100) / 100)));
  }

  function onWheel(e: React.WheelEvent) {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    adjustZoom(e.deltaY < 0 ? 0.1 : -0.1);
  }

  if (error) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 text-center">
        <p className="text-xs text-red-400">Couldn't render this PDF: {error}</p>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 relative">
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center">
          <Loader2 className="w-5 h-5 text-muted animate-spin" />
        </div>
      )}
      {numPages > 0 && (
        <div className="absolute top-2 right-3 z-10 flex items-center gap-1">
          <div className="flex items-center rounded-md bg-surface-elevated/95 border border-border overflow-hidden">
            <button
              onClick={() => adjustZoom(-0.1)}
              title="Zoom out"
              className="px-1.5 py-0.5 text-foreground-secondary hover:bg-surface-hover transition-colors"
            >
              <Minus className="w-3 h-3" />
            </button>
            <button
              onClick={() => setZoom(1)}
              title="Reset zoom"
              className="px-1.5 py-0.5 text-[11px] text-foreground-secondary hover:bg-surface-hover transition-colors tabular-nums min-w-[34px]"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              onClick={() => adjustZoom(0.1)}
              title="Zoom in"
              className="px-1.5 py-0.5 text-foreground-secondary hover:bg-surface-hover transition-colors"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
          <div className="px-2 py-0.5 rounded-md bg-surface-elevated/95 border border-border text-[11px] text-foreground-secondary tabular-nums">
            {page} / {numPages}
          </div>
        </div>
      )}
      <div
        ref={scrollRef}
        onScroll={onScroll}
        onWheel={onWheel}
        className="h-full overflow-auto px-3 py-3 bg-surface-elevated"
      >
        {Array.from({ length: numPages }, (_, i) => (
          <div
            key={i}
            data-page={i + 1}
            className="mx-auto mb-3 bg-white rounded shadow-sm"
            style={{ width: `${100 * zoom}%`, maxWidth: `${900 * zoom}px`, aspectRatio: aspect }}
          />
        ))}
      </div>
    </div>
  );
}
