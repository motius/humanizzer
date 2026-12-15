#!/usr/bin/env node
/**
 * Humanizzer Local App & CLI
 *
 * Run locally without any limits on Windows, macOS, and Linux:
 *   humanizzer                  Launch Humanizzer as a standalone local app window
 *   humanizzer --serve          Start local web server (for desktop or phone on LAN)
 *   humanizzer file1 file2      Inspect & humanize any file locally
 *   humanizzer file.txt --write Write humanized output back to disk
 *   humanizzer -                Read from stdin, write humanized text to stdout
 *   humanizzer ./folder -r      Recursively humanize every supported file in a folder
 *   humanizzer file --report    Write a Markdown audit + metrics report
 *   humanizzer file --diff      Print a unified diff (original -> humanized)
 *   humanizzer file --audit     Print the auditable change trail
 *   humanizzer file --format docx --write   Export as .docx
 */

import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

import { runHumanizerPipeline, buildAuditTrail, auditToMarkdown, diffToUnified, buildDocx } from "../engine/humanizer.js";
import { parseAnyFile, buildDownloadFilename } from "../engine/file-parser.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

const SUPPORTED_EXT = new Set([
  "txt", "md", "markdown", "csv", "tsv", "json", "yaml", "yml", "xml",
  "tex", "srt", "vtt", "log", "html", "htm", "rtf", "docx", "pdf"
]);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".gif": "image/gif",
  ".ico": "image/x-icon"
};

function printHelp() {
  console.log(`Humanizzer — Local AI Text Humanizer & File Cleaner (by Motius)

Usage:
  humanizzer                     Open Humanizzer as a local standalone app
  humanizzer --serve [--port N]  Start local web server (default port 8321)
  humanizzer <file...> [options] Clean and humanize any file locally (no limits)
  humanizzer - [options]         Read stdin and print humanized output
  humanizzer <dir> -r [options]  Recursively humanize every supported file

Options:
  --app                  Open in standalone browser app window
  --serve                Start static local server without launching a window
  --port <N>             Port for local server (default: 8321)
  --write                Save humanized output alongside the source file
  --out <path>           Write output to a specific file
  --format <txt|md|docx> Output format for --write (default: txt)
  --tone <mode>          balanced | conversational | encyclopedic
  --em-dash <mode>       comma | hyphen | keep
  --report               Write a Markdown report (scores, metrics, audit summary)
  --diff                 Print a unified diff (original -> humanized)
  --audit                Print the auditable change trail
  --json                 Emit JSON report instead of plain text
  -r, --recursive        Recurse into directories
  -h, --help             Show this help message
`);
}

function openStandaloneApp(url) {
  const platform = process.platform;
  if (platform === "win32") {
    const candidates = [
      process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "Google/Chrome/Application/chrome.exe"),
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
      "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe"
    ].filter(Boolean);

    for (const exe of candidates) {
      if (fs.existsSync(exe)) {
        spawn(exe, [`--app=${url}`], { detached: true, stdio: "ignore" }).unref();
        return;
      }
    }
    spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore" }).unref();
  } else if (platform === "darwin") {
    const chromeApp = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
    if (fs.existsSync(chromeApp)) {
      spawn(chromeApp, [`--app=${url}`], { detached: true, stdio: "ignore" }).unref();
      return;
    }
    spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
  } else {
    spawn("xdg-open", [url], { detached: true, stdio: "ignore" }).unref();
  }
}

function startLocalServer({ port = 8321, openApp = false }) {
  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || "/", "http://127.0.0.1");
    let relPath = decodeURIComponent(reqUrl.pathname);
    if (relPath === "/") relPath = "/index.html";

    const resolved = path.resolve(ROOT_DIR, "." + relPath);
    if (!resolved.startsWith(ROOT_DIR)) {
      res.statusCode = 403;
      res.end("Forbidden");
      return;
    }

    if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
      res.statusCode = 404;
      res.end("Not found");
      return;
    }

    const ext = path.extname(resolved).toLowerCase();
    res.setHeader("Content-Type", MIME_TYPES[ext] || "application/octet-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.end(fs.readFileSync(resolved));
  });

  server.on("error", (err) => {
    if (err.code === "EADDRINUSE") {
      startLocalServer({ port: port + 1, openApp });
      return;
    }
    console.error("Failed to start local server:", err.message);
    process.exit(1);
  });

  server.listen(port, "127.0.0.1", () => {
    const url = `http://127.0.0.1:${port}/`;
    console.log(`Humanizzer running locally at ${url}`);
    console.log("No word limits, no network uploads. Press Ctrl+C to stop.");
    if (openApp) openStandaloneApp(url);
  });
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

function parseArgs(argv) {
  const opts = {
    app: false,
    serve: false,
    port: 8321,
    write: false,
    out: null,
    format: "txt",
    tone: "balanced",
    emDash: "comma",
    json: false,
    report: false,
    diff: false,
    audit: false,
    recursive: false,
    help: false,
    inputs: []
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-h" || a === "--help") opts.help = true;
    else if (a === "--app") opts.app = true;
    else if (a === "--serve") opts.serve = true;
    else if (a === "--write") opts.write = true;
    else if (a === "--json") opts.json = true;
    else if (a === "--report") opts.report = true;
    else if (a === "--diff") opts.diff = true;
    else if (a === "--audit") opts.audit = true;
    else if (a === "-r" || a === "--recursive") opts.recursive = true;
    else if (a === "--port" && argv[i + 1]) opts.port = Number(argv[++i]) || 8321;
    else if (a === "--out" && argv[i + 1]) opts.out = argv[++i];
    else if (a === "--format" && argv[i + 1]) opts.format = String(argv[++i]).toLowerCase();
    else if (a === "--tone" && argv[i + 1]) opts.tone = argv[++i];
    else if (a === "--em-dash" && argv[i + 1]) opts.emDash = argv[++i];
    else opts.inputs.push(a);
  }
  return opts;
}

function expandInputs(inputs, recursive) {
  const files = [];
  for (const target of inputs) {
    if (target === "-") { files.push("-"); continue; }
    const full = path.resolve(process.cwd(), target);
    let stat;
    try { stat = fs.statSync(full); } catch {
      console.error(`Skipping "${target}" (not found).`);
      continue;
    }
    if (stat.isDirectory()) {
      if (!recursive) {
        console.error(`"${target}" is a directory. Pass -r/--recursive to process its files.`);
        continue;
      }
      const walk = (dir) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const p = path.join(dir, entry.name);
          if (entry.isDirectory()) walk(p);
          else if (entry.isFile()) {
            const ext = path.extname(entry.name).slice(1).toLowerCase();
            if (SUPPORTED_EXT.has(ext)) files.push(p);
          }
        }
      };
      walk(full);
    } else if (stat.isFile()) {
      files.push(full);
    }
  }
  return files;
}

function buildReport(file, res) {
  const r = res;
  const lines = [];
  lines.push(`# Humanizzer Report`);
  if (file) lines.push(``, `**Source:** \`${path.basename(file)}\``);
  lines.push(``, `## Scores`, ``, `| Metric | Before | After |`, `|---|---|---|`);
  lines.push(`| WP:AISIGNS tell density | ${r.aiSignsBefore.score}/100 | ${r.aiSignsAfter.score}/100 |`);
  lines.push(`| Human-likeness | ${r.humanLikenessBefore.score}/100 (${r.humanLikenessBefore.band}) | ${r.humanLikenessAfter.score}/100 (${r.humanLikenessAfter.band}) |`);
  lines.push(``, `## Readability`, ``, `| Metric | Before | After |`, `|---|---|---|`);
  lines.push(`| Words | ${r.readabilityBefore.words} | ${r.readabilityAfter.words} |`);
  lines.push(`| Sentences | ${r.readabilityBefore.sentences} | ${r.readabilityAfter.sentences} |`);
  lines.push(`| Flesch Reading Ease | ${r.readabilityBefore.fleschReadingEase} | ${r.readabilityAfter.fleschReadingEase} |`);
  lines.push(`| Flesch-Kincaid Grade | ${r.readabilityBefore.fleschKincaidGrade} | ${r.readabilityAfter.fleschKincaidGrade} |`);
  lines.push(`| Gunning Fog | ${r.readabilityBefore.gunningFog} | ${r.readabilityAfter.gunningFog} |`);
  lines.push(`| Burstiness (sentence-length SD) | ${r.readabilityBefore.burstiness} | ${r.readabilityAfter.burstiness} |`);
  lines.push(`| Type-token ratio | ${r.readabilityBefore.typeTokenRatio} | ${r.readabilityAfter.typeTokenRatio} |`);
  lines.push(``, `## Summary`, ``, `- Unicode fixes: ${r.unicodeStats.removed + r.unicodeStats.replaced} (${r.unicodeStats.removed} removed, ${r.unicodeStats.replaced} replaced)`);
  lines.push(`- Prose edits: ${r.proseChanges}`);
  const trail = buildAuditTrail(r);
  lines.push(`- Auditable changes: ${trail.length}`);
  lines.push(``, auditToMarkdown(trail, { title: "Audit Trail" }).trim());
  return lines.join("\n") + "\n";
}

function writeOutputBytes(outPath, bytes) {
  fs.writeFileSync(outPath, bytes);
}

async function processOne(target, args) {
  const isStdin = target === "-";
  let parsed;
  if (isStdin) {
    const raw = await readStdin();
    parsed = { name: "stdin", text: raw, ext: "txt" };
  } else {
    const bytes = new Uint8Array(fs.readFileSync(target));
    parsed = await parseAnyFile({ name: path.basename(target), bytes });
  }

  const pipelineOpts = {
    unicode: { emDash: args.emDash },
    humanize: { tone: args.tone }
  };
  const res = runHumanizerPipeline(parsed.text, pipelineOpts);

  if (args.audit) {
    process.stdout.write(auditToMarkdown(buildAuditTrail(res)));
  }
  if (args.diff) {
    const u = diffToUnified(res.originalText, res.humanizedText, { beforeHeader: isStdin ? "stdin" : parsed.name, afterHeader: "humanized" });
    process.stdout.write(u || "(no textual differences)\n");
  }
  if (args.json) {
    console.log(JSON.stringify({ file: isStdin ? null : target, ...res }, null, 2));
  }
  if (args.report) {
    const reportMd = buildReport(isStdin ? null : target, res);
    if (args.out) {
      fs.writeFileSync(path.resolve(process.cwd(), args.out), reportMd, "utf8");
      console.error(`Wrote report to ${args.out}`);
    } else if (isStdin || args.write) {
      const base = isStdin ? "stdin" : target;
      const reportPath = path.join(path.dirname(base === "stdin" ? process.cwd() : target), path.basename(base === "stdin" ? "humanized" : base).replace(/\.[^.]+$/, "") + "-report.md");
      fs.writeFileSync(reportPath, reportMd, "utf8");
      console.error(`Wrote ${reportPath}`);
    } else {
      process.stdout.write(reportMd);
    }
  }

  const wantOutput = args.write || args.out || (!args.json && !args.report && !args.diff && !args.audit);
  if (wantOutput) {
    const outExt = args.format === "docx" ? ".docx" : args.format === "md" ? ".md" : ".txt";
    if (args.out) {
      const outPath = path.resolve(process.cwd(), args.out);
      if (args.format === "docx") writeOutputBytes(outPath, buildDocx(res.humanizedText));
      else fs.writeFileSync(outPath, res.humanizedText, "utf8");
      console.error(`Wrote ${outPath} (AI-tell: ${res.aiSignsBefore.score} -> ${res.aiSignsAfter.score} · likeness: ${res.humanLikenessBefore.score} -> ${res.humanLikenessAfter.score})`);
    } else if (args.write && !isStdin) {
      const stem = parsed.name.replace(/\.[^.]+$/, "");
      const outPath = path.join(path.dirname(target), stem + "-humanized" + outExt);
      if (args.format === "docx") writeOutputBytes(outPath, buildDocx(res.humanizedText));
      else fs.writeFileSync(outPath, res.humanizedText, "utf8");
      console.error(`Wrote ${outPath} (AI-tell: ${res.aiSignsBefore.score} -> ${res.aiSignsAfter.score} · likeness: ${res.humanLikenessBefore.score} -> ${res.humanLikenessAfter.score})`);
    } else if (!args.json && !args.report && !args.diff && !args.audit) {
      // Plain stdout text (default for stdin and bare file args without --write).
      process.stdout.write(res.humanizedText + (res.humanizedText.endsWith("\n") ? "" : "\n"));
    }
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }

  if (args.app || args.serve || (args.inputs.length === 0 && process.stdin.isTTY)) {
    startLocalServer({ port: args.port, openApp: args.app || !args.serve });
    return;
  }

  if (args.inputs.includes("-") || (args.inputs.length === 0 && !process.stdin.isTTY)) {
    await processOne("-", args);
    return;
  }

  const files = expandInputs(args.inputs, args.recursive);
  if (!files.length) {
    console.error("No files to process.");
    return;
  }
  for (const f of files) {
    try {
      await processOne(f, args);
    } catch (err) {
      console.error(`Failed on ${f}: ${err?.message || err}`);
    }
  }
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exit(1);
});
