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
 */

import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

import { runHumanizerPipeline } from "../engine/humanizer.js";
import { parseAnyFile, buildDownloadFilename } from "../engine/file-parser.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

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

Options:
  --app                  Open in standalone browser app window
  --serve                Start static local server without launching a window
  --port <N>             Port for local server (default: 8321)
  --write                Save humanized output alongside or overwriting text files
  --out <path>           Write output to a specific file
  --tone <mode>          balanced | conversational | encyclopedic
  --em-dash <mode>       comma | hyphen | keep
  --json                 Emit JSON report instead of plain text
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
    tone: "balanced",
    emDash: "comma",
    json: false,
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
    else if (a === "--port" && argv[i + 1]) opts.port = Number(argv[++i]) || 8321;
    else if (a === "--out" && argv[i + 1]) opts.out = argv[++i];
    else if (a === "--tone" && argv[i + 1]) opts.tone = argv[++i];
    else if (a === "--em-dash" && argv[i + 1]) opts.emDash = argv[++i];
    else opts.inputs.push(a);
  }
  return opts;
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

  const pipelineOpts = {
    unicode: { emDash: args.emDash },
    humanize: { tone: args.tone }
  };

  if (args.inputs.includes("-") || args.inputs.length === 0) {
    const raw = await readStdin();
    const res = runHumanizerPipeline(raw, pipelineOpts);
    if (args.json) console.log(JSON.stringify(res, null, 2));
    else process.stdout.write(res.humanizedText + "\n");
    return;
  }

  for (const target of args.inputs) {
    const full = path.resolve(process.cwd(), target);
    const bytes = new Uint8Array(fs.readFileSync(full));
    const parsed = await parseAnyFile({ name: path.basename(full), bytes });
    const res = runHumanizerPipeline(parsed.text, pipelineOpts);

    if (args.write || args.out) {
      const outPath = args.out
        ? path.resolve(process.cwd(), args.out)
        : path.join(path.dirname(full), buildDownloadFilename(path.basename(full)));
      fs.writeFileSync(outPath, res.humanizedText, "utf8");
      console.error(`Wrote ${outPath} (AI-tell score: ${res.aiSignsBefore.score} -> ${res.aiSignsAfter.score})`);
    } else if (args.json) {
      console.log(JSON.stringify({ file: target, ...res }, null, 2));
    } else {
      console.log(res.humanizedText);
    }
  }
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exit(1);
});
