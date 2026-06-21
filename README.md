<div align="center">

<img src="assets/favicon.svg" width="64" height="64" alt="Claudex logo" />

# Claudex

**Drop in a Claude.ai export. Get your conversations back, beautifully.**

A zero-dependency, runs-entirely-in-your-browser viewer for Claude.ai data exports — rendered in a clean, familiar chat layout, with full‑text search, an insights dashboard, and one‑click exports.

[Features](#features) · [Getting started](#getting-started) · [How it works](#how-it-works) · [Privacy](#privacy) · [Tech stack](#tech-stack)

</div>

---

## Features

- **Faithful chat rendering** — markdown, syntax‑highlighted code blocks, collapsible "thinking" blocks with duration, tool calls (web search, bash, file edits, and more) rendered as readable cards instead of raw JSON.
- **Drag‑and‑drop everything** — drop the raw `.zip` straight from Anthropic's export email, or just `conversations.json`. Multiple files (large accounts get split into batches) are merged and de‑duplicated automatically.
- **Actually find things** — a live sidebar search across every conversation, plus an in‑thread find with match navigation.
- **Insights dashboard** — total conversations/messages/words, activity over time, most‑used tools, and a few fun facts about your own usage.
- **Export anything** — a single conversation (or your whole archive) as Markdown or plain text, print‑friendly view, or grab the raw JSON.
- **Light & dark themes**, fully responsive, keyboard shortcuts (`/` search, `Ctrl+F` find, `T` theme, `D` dashboard, `?` for the full list).
- **No build step.** Plain HTML, CSS, and JavaScript — open `index.html` or serve the folder, nothing to compile.

## Getting started

1. On [claude.ai](https://claude.ai), go to **Settings → Data & Privacy → Export data** and confirm the request.
2. Anthropic emails you a download link — grab the `.zip`.
3. Open `index.html` in a browser (or host the folder anywhere static files are served) and drop that `.zip` onto the page. That's it.

> Don't want to unzip it yourself? You don't have to — Claudex reads the zip directly in the browser and pulls out `conversations.json` for you.

## How it works

Everything happens client‑side, in a single page:

1. **Parsing** — the dropped file (or files) is read with [JSZip](https://stuk.github.io/jszip/) if it's a zip, then the conversation array is normalized into a consistent shape regardless of which optional fields a given export includes.
2. **Rendering** — each message's content blocks (`text`, `thinking`, `tool_use`, `tool_result`, attachments, files) are mapped to purpose‑built components. Markdown goes through [marked](https://marked.js.org/) → [highlight.js](https://highlightjs.org/) for code → [DOMPurify](https://github.com/cure53/DOMPurify) before it ever touches the page, since this is, by definition, untrusted exported content.
3. **Persistence** — the merged dataset is cached in IndexedDB so reopening the page doesn't mean re‑importing. A "Clear data" button wipes it on demand.

No network requests are made with your data, ever — see [Privacy](#privacy).

## Privacy

Claudex has no backend and no analytics. Your export is read with the browser's File API, parsed in memory, and (optionally) cached in your browser's own IndexedDB so it survives a reload. Nothing is uploaded anywhere. You can verify this yourself — it's about 2,000 lines of plain, readable JavaScript in [`js/script.js`](js/script.js).

## Tech stack

Plain HTML/CSS/JS — no framework, no bundler. The only dependencies are loaded from cdnjs at runtime:

| Library | Purpose |
|---|---|
| [marked](https://marked.js.org/) | Markdown → HTML |
| [highlight.js](https://highlightjs.org/) | Code syntax highlighting |
| [DOMPurify](https://github.com/cure53/DOMPurify) | Sanitizing rendered HTML |
| [JSZip](https://stuk.github.io/jszip/) | Reading the export `.zip` in‑browser |
| [Font Awesome](https://fontawesome.com/) | Icons |
| [Inter, Sora, JetBrains Mono](https://fonts.google.com/) | Typefaces |

## Project structure

```
claudex/
├─ index.html
├─ css/
│  ├─ tokens.css        # design tokens, color themes
│  ├─ layout.css        # app shell, sidebar, top bar
│  ├─ thread.css        # messages, markdown/prose, code blocks
│  ├─ blocks.css        # thinking & tool-call cards, file chips
│  ├─ empty-states.css  # drop zone, loading, toasts
│  ├─ modals.css        # dialogs, in-thread find
│  └─ dashboard.css     # insights view, print styles
├─ js/
│  └─ script.js         # everything else
└─ assets/
   └─ favicon.svg / .png
```

## Browser support

Any current browser with IndexedDB and `<input type="file">` support — recent Chrome, Firefox, Safari, or Edge.

## License

MIT — do whatever you'd like with it.
