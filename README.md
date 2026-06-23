<div align="center">

<img src="assets/favicon.svg" width="64" height="64" alt="Claudex logo" />

# Claudex

**Drop in a Claude.ai export. Get your conversations back, beautifully.**

A zero-dependency, runs-entirely-in-your-browser viewer for Claude.ai data exports — rendered in a clean, minimal, Claude-like chat interface, with workspaces, full‑text search, an interactive insights dashboard, and one‑click exports.

[Features](#features) · [Getting started](#getting-started) · [Settings](#settings) · [How it works](#how-it-works) · [Privacy](#privacy) · [Tech stack](#tech-stack)

</div>

---

## Features

- **Faithful chat rendering** — markdown, syntax‑highlighted code, collapsible "thinking" blocks with duration, and tool calls (web search, bash, file edits, and more) rendered as readable cards instead of raw JSON.
- **Workspaces** — import more than one export and keep them completely separate. Switch between them from the top bar; each is independently named, renamed, and deleted.
- **Drag‑and‑drop everything** — drop the raw `.zip` straight from Anthropic's export email, or just `conversations.json`. Multiple files (large accounts get split into batches) are merged and de‑duplicated automatically.
- **Actually find things** — a live sidebar search across every conversation, plus an in‑thread find with match navigation.
- **Interactive insights dashboard** — totals, activity over time, most‑used tools, and fun facts — click a month or a tool to filter the sidebar down to matching conversations.
- **Export anything** — a single conversation (or your whole workspace) as Markdown, plain text, or a self‑contained styled HTML file; plus a print view and raw JSON.
- **A real settings panel** — theme (including "match system"), density, font size, reduced motion, default collapsed/expanded state for tool & thinking cards, code wrapping, timestamp visibility, and more.
- **Light & dark themes**, fully responsive, keyboard shortcuts (`/` search, `Ctrl+F` find, `T` theme, `D` dashboard, `,` settings, `?` for the full list).
- **No build step.** Plain HTML, CSS, and JavaScript — open `index.html` or serve the folder, nothing to compile.

## Getting started

1. On [claude.ai](https://claude.ai), go to **Settings → Data & Privacy → Export data** and confirm the request.
2. Anthropic emails you a download link — grab the `.zip`.
3. Open `index.html` in a browser (or host the folder anywhere static files are served) and drop that `.zip` onto the page.
4. First import creates a workspace automatically. To keep a second export completely separate (a different account, a re-export later, whatever), use the workspace switcher next to the logo → **New workspace**.

> Don't want to unzip it yourself? You don't have to — Claudex reads the zip directly in the browser and pulls out `conversations.json` for you.

## Settings

Open with the gear icon or the `,` shortcut:

| Setting | Options |
|---|---|
| Theme | Light / Dark / Match system |
| Density | Comfortable / Compact |
| Chat text size | Small / Medium / Large |
| Reduce motion | On / Off |
| Tool-call cards default to | Collapsed / Expanded |
| Thinking blocks default to | Collapsed / Expanded |
| Long code lines | Scroll / Wrap |
| Message timestamps | On hover / Always |
| Sidebar snippets | Show / Hide |
| Sidebar dates | Relative / Absolute |
| On launch, open | Last chat / Chat list |

Plus a danger zone to clear the current workspace or wipe everything Claudex has stored on this device.

## How it works

Everything happens client‑side, in a single page:

1. **Parsing** — the dropped file (or files) is read with [JSZip](https://stuk.github.io/jszip/) if it's a zip, then the conversation array is normalized into a consistent shape regardless of which optional fields a given export includes.
2. **Rendering** — each message's content blocks (`text`, `thinking`, `tool_use`, `tool_result`, attachments, files) are mapped to purpose‑built components. Markdown goes through [marked](https://marked.js.org/) → [highlight.js](https://highlightjs.org/) for code → [DOMPurify](https://github.com/cure53/DOMPurify) before it ever touches the page, since this is, by definition, untrusted exported content.
3. **Persistence** — each workspace's merged dataset is cached in IndexedDB so reopening the page doesn't mean re‑importing. Settings and the workspace list use `localStorage`. A "Clear" control in Settings wipes either the current workspace or everything, on demand.

No network requests are made with your data, ever — see [Privacy](#privacy).

## Privacy

Claudex has no backend and no analytics. Your export is read with the browser's File API, parsed in memory, and cached in your browser's own IndexedDB so it survives a reload. Nothing is uploaded anywhere. You can verify this yourself — it's plain, readable JavaScript in [`js/script.js`](js/script.js).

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
│  ├─ tokens.css        # design tokens, color themes, print overrides
│  ├─ layout.css        # app shell, sidebar, top bar, workspace pill, credit card
│  ├─ thread.css        # messages, markdown/prose, code blocks
│  ├─ blocks.css        # thinking & tool-call cards, file chips, attachment modal
│  ├─ empty-states.css  # drop zone, loading, toasts
│  ├─ modals.css        # dialogs, settings, workspace switcher, in-thread find
│  └─ dashboard.css     # insights view, print styles
├─ js/
│  └─ script.js         # everything else — see the CREATOR config at the top
└─ assets/
   └─ favicon.svg / .png
```

## Personalizing the credit card

The sidebar footer card and its social links come from one config object at the very top of `js/script.js`:

```js
const CREATOR = {
  name: 'Muhtasim Rahman',
  site: 'https://mdturzo.web.app',
  github: '...', linkedin: '...', facebook: '...', youtube: '...', twitter: '...',
};
```

Drop a photo at `assets/profile.jpg` and the avatar upgrades from initials to your photo automatically — no code changes needed.

## Browser support

Any current browser with IndexedDB and `<input type="file">` support — recent Chrome, Firefox, Safari, or Edge.

## Releases

This repo uses [GitHub Releases](https://docs.github.com/en/repositories/releasing-projects-on-github) to mark stable versions. To cut one: **Releases → Draft a new release → pick a tag** (e.g. `v2.0.0`, matching `CHANGELOG.md`) **→ write release notes** (you can click "Generate release notes" to pull them from merged PRs, or paste the relevant `CHANGELOG.md` section) **→ Publish**. Since this is a no-build static site, there's nothing to attach — the source at that tag is the release.

## Contributing

This started as a personal tool, so there's no formal process — issues and pull requests are welcome regardless. See `CHANGELOG.md` for what's changed between versions.

## License

MIT — do whatever you'd like with it.
