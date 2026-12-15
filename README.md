# Humanizzer

**Clean invisible Unicode and humanize AI-generated writing from any file — typed word by word in under an hour.**

Humanizzer runs 100% locally in any modern browser on Windows, macOS, Linux, iOS, and Android. Nothing leaves your device.

## Features

- **Document Reference (`Wikipedia:Signs of AI writing` / `WP:AISIGNS`)**: Detects and rewrites AI vocabulary (*delve, tapestry, pivotal, underscore, showcase, leverage*), copula avoidance (*serves as a* → *is a*), puffery and legacy claims (*serves as a testament to, nestled in the heart of*), superficial `-ing` clauses, negative parallelisms (*It's not just X — it's Y*), didactic disclaimers, canned summaries, and chatbot/citation leaks (`contentReference[oaicite:...]`, `utm_source=chatgpt.com`).
- **Context-Aware Unicode & Paste Cleaning**: Removes zero-width spaces, Trojan Source bidi overrides, stray variation selectors, hidden tag payloads, nonstandard spaces, and mixed-script lookalikes while preserving valid emoji ZWJ sequences, non-Latin script shaping, and subdivision flags.
- **Any File Support**: Upload or drag-and-drop `.txt`, `.md`, `.docx`, `.pdf`, `.html`, `.rtf`, `.csv`, `.json`, `.xml`, `.yaml`, `.srt`, or source code files, then copy, share, or download the humanized output.
- **Legible Word-by-Word Typing (< 1 Hour Guaranteed)**: Streams the humanized prose one word at a time at a legible reading cadence (160 / 300 / 600 WPM or custom 1–55 minute target), automatically capped under 55 minutes so any document finishes in less than an hour.
- **Offline PWA**: Zero external dependencies, dark & light themes, touch-friendly mobile layout, and offline caching via Service Worker.

## Run Locally

Open `index.html` via any local static server:

```bash
npm run serve   # http://localhost:8321
```

Run automated tests:

```bash
npm test
```

## Sole Contributor

**Motius** — sole creator and only contributor.

## Support

If Humanizzer saved you time, you can treat Motius to a cold soda:

**[Buy Me Soda](https://buymesoda.com/lllcuDCr25N1a1peiKOCl22Oaf13)**
