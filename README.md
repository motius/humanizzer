# Humanizzer

<p align="center">
  <img src="assets/icon-192.png" alt="Humanizzer app icon" width="84" height="84">
</p>

<p align="center">
  <strong>Installable AI Humanizer &amp; Universal File Cleaner — built on Wikipedia’s <em>Signs of AI Writing</em>, typed word by word in under an hour, running locally on any device with zero limits.</strong>
</p>

<p align="center">
  <a href="https://en.wikipedia.org/wiki/Signs_of_AI_writing"><img src="https://img.shields.io/badge/Reference-WP%3AAISIGNS-79c0ff?style=for-the-badge" alt="Reference: Wikipedia Signs of AI Writing"></a>
  <img src="https://img.shields.io/badge/Runtime-100%25%20Local%20%E2%80%A2%20Zero%20Limits-7ce38b?style=for-the-badge" alt="100% Local Zero Limits">
  <img src="https://img.shields.io/badge/Install-PWA%20%E2%80%A2%20Desktop%20%E2%80%A2%20Mobile%20%E2%80%A2%20CLI-f2cc60?style=for-the-badge" alt="Installable everywhere">
  <a href="https://buymesoda.com/lllcuDCr25N1a1peiKOCl22Oaf13"><img src="https://img.shields.io/badge/Buy%20Me%20Soda-Motius-ff7a59?style=for-the-badge" alt="Buy Me Soda"></a>
</p>

---

## Quick Install

Pick your platform — one click, no sign-in, no API keys:

<p align="center">
  <a href="https://github.com/motius/humanizzer/releases/latest">
    <img src="https://img.shields.io/badge/Windows-Download%20.exe%20%2F%20.zip-0078D4?style=for-the-badge&logo=windows&logoColor=white" alt="Download for Windows">
  </a>
  &nbsp;
  <a href="https://github.com/motius/humanizzer/releases/latest">
    <img src="https://img.shields.io/badge/macOS-Download%20.dmg%20%2F%20.tar.gz-000000?style=for-the-badge&logo=apple&logoColor=white" alt="Download for macOS">
  </a>
  &nbsp;
  <a href="https://github.com/motius/humanizzer/releases/latest">
    <img src="https://img.shields.io/badge/Linux-Download%20.deb%20%2F%20.tar.gz-FCC624?style=for-the-badge&logo=linux&logoColor=black" alt="Download for Linux">
  </a>
</p>
<p align="center">
  <a href="https://github.com/motius/humanizzer/releases/latest">
    <img src="https://img.shields.io/badge/Android-Download%20.apk-3DDC84?style=for-the-badge&logo=android&logoColor=white" alt="Download for Android">
  </a>
  &nbsp;
  <a href="https://motius.github.io/humanizzer/">
    <img src="https://img.shields.io/badge/iOS%20%2F%20Browser-Open%20Web%20App%20(PWA)-0A84FF?style=for-the-badge&logo=safari&logoColor=white" alt="Open the Web App">
  </a>
  &nbsp;
  <a href="https://www.npmjs.com/package/humanizzer">
    <img src="https://img.shields.io/badge/npm-npm%20install%20-g%20humanizzer-CB3837?style=for-the-badge&logo=npm&logoColor=white" alt="Install via npm">
  </a>
</p>

---

## Live User Screen View

Humanizzer inspects any pasted text or uploaded file, surfaces hidden Unicode and [`WP:AISIGNS`](https://en.wikipedia.org/wiki/Signs_of_AI_writing) tells inline, drops the AI-tell density score, and types the cleaned prose **word by word** at a legible pace guaranteed to finish in **less than 1 hour**:

<p align="center">
  <img src="assets/app-screen-demo.gif" alt="Animated Humanizzer screen view showing WP:AISIGNS inspector, score reduction, and legible word-by-word typing" width="100%">
</p>

---

## Before & After: Real Transformations

Every rewrite is deterministic, on-device, and grounded in [Wikipedia: Signs of AI writing](https://en.wikipedia.org/wiki/Signs_of_AI_writing):

<p align="center">
  <img src="assets/before-after-demo.gif" alt="Animated before and after comparison of AI-generated prose humanized by Humanizzer" width="100%">
</p>

| Category (`WP:AISIGNS`) | Before (Raw AI Output) | After (Humanizzer Output) |
|---|---|---|
| **Chatbot Framing (`WP:COLLABCOMM`)** | `Certainly! Here is a comprehensive overview: ... I hope this helps!` | Stripped cleanly to the actual content |
| **Invisible Unicode & Tags** | `Clean\u200BPaste` + hidden `U+E0061` tag payload + `U+00A0` NBSP | `CleanPaste` (hidden tag decoded in alert & stripped) |
| **Citation & Link Leaks (`WP:OAICITE`, `WP:UTMSOURCE`)** | `...in the community contentReference[oaicite:0]. https://example.org/?utm_source=chatgpt.com` | `...in the community. https://example.org/` |
| **Copula Avoidance (`WP:AINOCOPULA`)** | `TerraGrid serves as a pivotal hub and boasts a robust grid.` | `TerraGrid is a key hub and has a strong grid.` |
| **AI Vocabulary (`WP:AIVOCAB`, `WP:AISYNTAX`)** | `Additionally, it utilizes intricate sensors to delve into data.` | `Also, it uses complex sensors to look into data.` |
| **Puffery & Legacy (`WP:AILEGACY`, `WP:AIPUFFERY`)** | `Nestled in the heart of Austin, it serves as a testament to progress.` | `Located in Austin, it reflects progress.` |
| **Superficial `-ing` Tails (`WP:SUPERFICIAL`)** | `...opened in 2022, highlighting its enduring importance and legacy.` | `...opened in 2022.` |
| **Negative Parallelisms (`WP:AIPARALLEL`)** | `It is not just fast — it is reliable.` | `It is both fast, and reliable.` / `It is both fast and reliable.` |
| **Didactic & Canned Summaries (`WP:DIDACTIC`, `WP:CONCLUSION`)** | `In conclusion, it is important to note that this fosters growth.` | `This encourages growth.` |

---

## Why Humanizzer (vs. other free humanizers)

Humanizzer is **local, deterministic, and auditable** — the only installable,
on-device humanizer grounded in [Wikipedia's Signs of AI writing](https://en.wikipedia.org/wiki/Signs_of_AI_writing) with a complete,
reproducible change trail.

| Capability | Humanizzer | LLM-based humanizers | Rule-only scripts |
|---|---|---|---|
| **Runs 100% offline** — no API keys, no network | ✅ | ❌ (need provider keys) | ✅ |
| **Installable PWA** (iOS, Android, desktop) | ✅ | ❌ | ❌ |
| **Deterministic & reproducible** output | ✅ | ❌ (non-deterministic) | ✅ |
| **Full audit trail** of every edit (WP ref + before→after) | ✅ | ❌ | ❌ |
| **Readability metrics** (Flesch, FK, Gunning Fog, burstiness) | ✅ | some | ❌ |
| **Human-likeness score** (before vs. after) | ✅ | some | ❌ |
| **Pure-JS DOCX/PDF/HTML/RTF parsing** (no deps) | ✅ | via libs | ❌ |
| **DOCX export** | ✅ | ✅ | ❌ |
| **Context-aware Unicode preservation** (emoji, ZWJ, flags, CJK) | ✅ | ❌ | partial |
| **Word-by-word typing (< 1 hr guaranteed)** | ✅ | ❌ | ❌ |
| **Word/file limits or subscriptions** | none | often | none |

Humanizzer does **not** claim to "bypass AI detectors." It removes the
Wikipedia-documented tells that trigger them — transparently, with a full audit
trail you can export and review.

---

## Premium Features

### Readability & Human-Likeness Scoring
Every humanization reports a before/after profile:
- **WP:AISIGNS tell density** (0–100, lower is cleaner)
- **Human-likeness** score (0–100, higher reads more human) blending tell density, sentence-length burstiness, lexical diversity, and word length
- **Readability**: Flesch Reading Ease, Flesch-Kincaid Grade, Gunning Fog, burstiness, type-token ratio

### Auditable Change Trail
Because Humanizzer is rule-based, every edit is logged with its Wikipedia
reference, rule id, line, original text, and replacement — exportable as
Markdown from the UI or CLI:

```bash
humanizzer essay.docx --audit
humanizzer essay.docx --report        # scores + metrics + audit table -> Markdown
```

### Diff View & Folder Batching
- **`--diff`** prints a unified diff (original → humanized) for review.
- **`-r / --recursive`** walks a folder and humanizes every supported file.
- **`--format docx|md|txt`** exports results in the format you need.

```bash
humanizzer ./essays -r --write               # clean a whole folder
humanizzer draft.md --diff                   # review exactly what changed
humanizzer notes.txt --format docx --write   # export cleaned prose as .docx
```

---

## Install & Run Locally — Zero Limits

Humanizzer has **no word limits, no file caps, no API keys, no telemetry, and no subscriptions**. Pick your platform and install in one click:

### Official GitHub Releases (Windows, macOS, Linux, Android)

Grab the latest release from **[GitHub Releases](https://github.com/motius/humanizzer/releases/latest)**:

| Platform | Package | How to Install |
|---|---|---|
| **Windows** | `Humanizzer-setup.exe` / `windows-portable.zip` | Run the `.exe` installer (adds Desktop & Start Menu shortcuts) or unzip and double-click `start-humanizzer.bat` |
| **macOS** | `Humanizzer.dmg` / `macos.tar.gz` | Open `.dmg` and drag **Humanizzer.app** to **Applications** |
| **Linux** | `humanizzer_all.deb` / `Humanizzer-linux.tar.gz` | `sudo apt install ./humanizzer_all.deb` (Ubuntu/Debian) or extract `.tar.gz` and run `./install.sh` |
| **Android** | `Humanizzer-android.apk` | Install the APK directly for 100% offline mobile humanizing & file cleaning |
| **iOS / Any Browser** | [Web App (PWA)](https://motius.github.io/humanizzer/) | In Safari: **Share → Add to Home Screen**; in Chrome/Edge: click **Install App** |

### 1. Mobile & Desktop App (PWA)
- **Android / Windows / macOS / Linux (Chrome, Edge, Brave)**: Open Humanizzer and click **Install App** in the top bar (or your browser's address-bar install icon) to install it as a standalone offline application.
- **iPhone & iPad (iOS / iPadOS Safari)**: Tap **Share** → **Add to Home Screen** to install Humanizzer as a full-screen offline app.

### 2. One-Click Local Desktop Window
Clone or download this repository, then run:
- **Windows**: Double-click [`start-humanizzer.bat`](start-humanizzer.bat) or run `npm start`
- **macOS / Linux**: Run `./start-humanizzer.sh` or `npm start`

This starts a local server on `127.0.0.1:8321` and opens Humanizzer in a clean standalone app window.

### 3. Unlimited Local CLI (Any File, Folder, or Pipe)
Install the command globally (Node.js 22+):

```bash
npm install -g .
```

Use it directly from any terminal with zero limits:

```bash
# Launch the standalone local app window
humanizzer

# Humanize a Word document, PDF, Markdown, HTML, RTF, or text file to disk
humanizzer essay.docx --write
humanizzer notes.md --tone conversational --write
humanizzer article.txt --tone encyclopedic --em-dash comma --write

# Pipe clipboard text cleanly
pbpaste | humanizzer - | pbcopy                 # macOS
Get-Clipboard | humanizzer - | Set-Clipboard    # Windows PowerShell
```

---

## Supported Files & Context-Safe Unicode Preservation

### Any File Support (100% Client-Side)
Drag, drop, or multi-select any number of files on desktop or phone:
- **Documents**: `.docx` (pure-JS ZIP + `DecompressionStream`), `.pdf` (text-stream extractor), `.rtf`, `.html` / `.htm`
- **Plain & Structured Text**: `.txt`, `.md`, `.csv`, `.tsv`, `.json`, `.yaml`, `.xml`, `.tex`, `.srt`, `.vtt`, `.log`, and source code files (inline `` `code` `` and fenced ```` ``` ```` blocks are protected from prose rewriting)

### Legitimate Unicode Preserved
Unlike naive strippers, Humanizzer inspects context before cleaning:

| Preserved Automatically | Why |
|---|---|
| `👨‍👩‍👧` (Emoji ZWJ sequences) | Keeps multi-person and profession emoji intact |
| Persian, Arabic & Indic ZWNJ/ZWJ | Required orthography (`می‌خواهم`), never treated as noise |
| `🏴󠁧󠁢󠁳󠁣󠁴󠁿` `🏴󠁧󠁢󠁷󠁬󠁳󠁿` `🏴󠁧󠁢󠁥󠁮󠁧󠁿` | Valid Unicode subdivision flags stay intact while rogue tag payloads are decoded & stripped |
| Variation selectors after `❤` or CJK/Mongolian | Preserves emoji vs. text presentation and standardized variants |
| `Bonjour !` / `« mot »` & CJK `　` | Respects standard French punctuation spacing and Japanese/CJK typography |
| `3—4` and line-opening `—` | Leaves numeric ranges and dialogue/list markers untouched |

---

## Word-by-Word Legible Typing (< 1 Hour Guaranteed)

Instead of dumping a wall of text all at once, Humanizzer streams your cleaned prose **word by word** with subtle pauses at commas, sentence endings, and paragraph breaks:
- **Presets**: `Legible (160 WPM)`, `Brisk (300 WPM)`, `Fast (600 WPM)`, or `Custom Target (1–55 min)`
- **Guaranteed `< 1 hour` completion**: Even if you upload a massive 120,000+ word book, the scheduler automatically paces typing so every file finishes strictly under 55 minutes (`< 3,600,000 ms`)
- **Full Transport Controls**: Play, Pause, Resume, Replay, Auto-scroll toggle, or **Finish Instantly** to copy/download immediately

---

## Project Structure

```text
humanizzer/
├── index.html                 # Cross-platform responsive PWA shell
├── styles.css                 # Dark & light themes, mobile-first layout
├── app.js                     # Multi-file queue, inspector, metrics, diff & typewriter UI
├── manifest.webmanifest       # Installable PWA manifest with PNG app icons
├── sw.js                      # Offline Service Worker cache
├── bin/humanizzer.mjs         # Standalone app launcher & unlimited local CLI
├── start-humanizzer.bat       # Windows double-click app launcher
├── start-humanizzer.sh        # macOS / Linux app launcher
├── engine/
│   ├── unicode-cleaner.js     # Context-aware Unicode & paste sanitizer
│   ├── ai-signs.js            # Wikipedia WP:AISIGNS detector & prose humanizer
│   ├── file-parser.js         # Pure-JS TXT/MD/DOCX/PDF/HTML/RTF parser
│   ├── typewriter.js          # Sub-1-hour word-by-word typing scheduler
│   ├── readability.js         # Flesch / Flesch-Kincaid / Gunning Fog / burstiness / TTR
│   ├── human-likeness.js      # 0–100 human-likeness score (deterministic)
│   ├── diff.js                # Word-level & unified diff for before/after review
│   ├── audit.js               # Auditable change trail (WP ref + before→after)
│   ├── docx-writer.js         # Pure-JS .docx export (STORE zip, CRC32)
│   └── humanizer.js           # Unified inspection & humanization pipeline
├── assets/                    # App icons & animated README demos
└── test/humanizzer.test.mjs   # Automated Node test suite
```

Run tests locally:

```bash
npm test
```

---

## Sole Contributor

**Motius** (`motius`) — sole creator and only contributor.

## Support

Humanizzer is free, open source (MIT), ad-free, and runs locally without limits. If it helped clean your writing or files, treat Motius to a cold soda:

<p align="center">
  <a href="https://buymesoda.com/lllcuDCr25N1a1peiKOCl22Oaf13">
    <img src="https://img.shields.io/badge/Buy%20Me%20Soda-Support%20Motius-ff7a59?style=for-the-badge" alt="Buy Me Soda for Motius">
  </a>
</p>

**[https://buymesoda.com/lllcuDCr25N1a1peiKOCl22Oaf13](https://buymesoda.com/lllcuDCr25N1a1peiKOCl22Oaf13)**

## Development

Small documentation improvements are welcome.
