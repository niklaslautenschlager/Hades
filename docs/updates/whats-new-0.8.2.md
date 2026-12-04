# What's New in Hades 0.8.2

A patch release: Hades remembers where you were, runs lighter, and fixes a few bugs.

## Your place is remembered
- **Notes** keep their cursor and scroll position when you switch to another module
  (the timer, tasks, …) or another note tab and come back, for as long as the app is open.
- **PDFs** reopen at the exact spot you left, not just the top of the page, including
  after a restart. Changing the zoom keeps the same spot in view.

## Faster and lighter
- App state is saved in batches instead of on every keystroke, and a running timer no
  longer rewrites the whole store every second. Pending changes are saved when the window
  closes, hides or restarts.
- A running timer no longer re-renders the sidebar and the AI chat every second, and chat
  replies are formatted once instead of on every keystroke.
- The note editor only redraws its live preview when the cursor moves to another line,
  and leaves headings, lists and `$math$` inside code blocks alone.
- PDFs and the search index are sent to disk as raw bytes instead of large number lists.
  Disk access and OCR run in the background, and files are written atomically so a
  crash can't leave a half-written file.
- The PDF viewer frees pages far off-screen, renders each page once on open, and no
  longer loses a zoom change when you scroll right after it.

## Fixes
- **Calculator:** `5!` works again, huge factorials no longer freeze the app, and large
  results such as `1e20` display correctly.
- **Notes:** a folder can no longer be moved into itself or one of its subfolders, and
  undoing a deletion reopens the note as a tab.
- **Flashcards:** Ctrl+Enter saves a card on Linux and Windows (Cmd+Enter on macOS).
- **Linux AppImage:** no longer bundles `libwayland`, which crashed WebKit with
  `EGL_BAD_PARAMETER` on newer systems.
