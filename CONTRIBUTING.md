# Contributing to Humanizzer

Thanks for your interest in improving Humanizzer — the installable, on-device
AI-text humanizer and universal file cleaner. Humanizzer is independently built
and maintained by **Motius**, and contributions are welcome.

## Ground rules

- **Keep it local & dependency-free.** Humanizzer's core value is that it runs
  100% on-device with zero runtime dependencies and zero network calls. New
  engine features must stay pure ES modules with no npm dependencies.
- **Stay deterministic.** Humanization is rule-based and reproducible. Do not
  introduce LLM/API calls into the engine or CLI.
- **No telemetry.** Never add analytics, tracking, or outbound network requests.
- **Preserve the typewriter guarantee.** Any change to `engine/typewriter.js`
  must keep total typing time strictly under 1 hour (`MAX_TYPING_DURATION_MS`).

## Project structure

```
engine/         Pure-JS engines (unicode, ai-signs, file-parser, typewriter,
                humanizer pipeline, readability, human-likeness, diff, audit,
                docx-writer)
bin/            CLI + local app launcher
app.js          PWA UI (multi-file queue, inspector, typewriter controls)
index.html      PWA shell
test/           Node test suite (run with `npm test`)
```

## Development workflow

1. Fork the repo and create a branch from `main`.
2. Install nothing — there are no dependencies. Use Node.js 22+.
3. Make your changes. Add or update tests in `test/humanizzer.test.mjs`.
4. Run `npm test` and ensure every test passes.
5. Open a pull request with a clear description of what changed and why.

## Adding a new WP:AISIGNS rule

1. Add the rule to `DETECTION_AND_REWRITE_RULES` in `engine/ai-signs.js` with an
   `id`, `category`, `ref` (the WP shortcut), `note`, `pattern`, and `replace`.
   Order matters: longer multi-word patterns must run before single-word swaps.
2. If the rule introduces a new category, register it in `AI_SIGN_CATEGORIES`.
3. The change is automatically captured in the audit trail via `humanizeProse`'s
   `changeLog`; no extra wiring is needed.
4. Add a test case to `test/humanizzer.test.mjs` asserting the before/after.

## Code style

- ES modules (`export`/`import`), no transpilation step.
- 2-space indentation, single quotes for strings.
- Keep engines framework-agnostic so they run in both browser and Node.js.

## Reporting issues

Open an issue with: the input text or file (redacted if needed), the expected
vs. actual output, the exact command or steps, and your OS/browser/Node version.

## Licensing

By contributing, you agree your contributions are licensed under the project's
MIT license.
