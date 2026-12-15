# Security Policy

## Reporting a vulnerability

Humanizzer runs entirely on-device — your text and files never leave your
browser or terminal. If you nonetheless discover a security issue, please
report it responsibly:

1. **Do not** open a public GitHub issue for security vulnerabilities.
2. Email the maintainer **Motius** directly, or use GitHub's private
   vulnerability reporting ("Security" tab → "Report a vulnerability").
3. Include a description, steps to reproduce, and the affected version.

You will receive an acknowledgement within 72 hours where possible.

## Scope

This policy covers the Humanizzer codebase in this repository, including the
engine modules, the CLI (`bin/humanizzer.mjs`), the PWA UI, and the local
static server used by `--app` / `--serve`.

## Threat model notes

- **Local-only by design.** Humanizzer makes no outbound network requests.
  The local server (`--serve`) binds to `127.0.0.1` only and serves files from
  the project directory after path-traversal checks.
- **File parsing.** The DOCX/PDF/HTML/RTF parsers are pure-JS and run in a
  sandboxed context (browser or Node). They are best-effort text extractors and
  do not execute embedded content.
- **Content Security Policy.** The PWA ships a strict CSP
  (`default-src 'self'`) that blocks external scripts, styles, and connections.

## Supported versions

Only the latest release line receives security updates.
