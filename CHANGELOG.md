# Changelog

## v2.0.0

A full visual and architectural pass based on real-world use of v1.

**Fixed**
- Conversation scrolling was completely broken on long chats — root cause was the classic flexbox/grid "auto min-size" trap (several nested containers had no `min-height: 0`, so they grew to fit all content instead of scrolling). Reset globally now.
- File attachments and code blocks could overflow the page horizontally. Every level of the message chain now has explicit `min-width: 0` / `max-width: 100%`, and long code lines scroll inside their own block instead of pushing the layout.
- Attachments with extracted text used to expand inline in the thread at an arbitrary size — they now open in a proper modal, and chips themselves have a fixed height/max-width so they look like uniform chips, not random-sized blocks.
- Printing now always renders in light mode regardless of the active on-screen theme, via a `@media print` override.
- Human messages and their attachment chips are now properly right-aligned together.

**Changed**
- Full visual redesign: replaced the blue "AI SaaS" palette and the double-chat-bubble logo with a warm, minimal palette and a plain transcript-glyph mark, closer to Claude's own product feel.
- The dashboard got a pass for responsiveness (more breakpoints) and is now interactive — clicking a month bar or a tool bar filters the sidebar to matching conversations.

**Added**
- **Workspaces** — multiple, fully independent imported datasets, switchable from the top bar, each separately named, renameable, and deletable. Lets you keep, say, a personal account and a work account's exports side by side without them mixing.
- **Settings panel** — theme (incl. "match system"), density, font size, reduced motion, default open/closed state for tool & thinking cards, code-wrap behavior, timestamp visibility, sidebar snippet visibility, sidebar date format, and launch behavior.
- **Styled HTML export** — both a single conversation and the Insights dashboard can be exported as a standalone, self-contained `.html` file with its own lightweight copy of the app's look.
- A credits card in the sidebar footer linking out to the creator's site and socials.

---

## v1.0.0

Initial release — drag-and-drop viewer for Claude.ai conversation exports, with markdown rendering, collapsible tool/thinking blocks, sidebar search, an insights dashboard, Markdown/text export, and IndexedDB persistence.
