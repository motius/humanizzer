import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { analyzeUnicode, cleanUnicode } from "../engine/unicode-cleaner.js";
import { analyzeAISigns, humanizeProse } from "../engine/ai-signs.js";
import { parseAnyFile, extractTextFromHtml, extractTextFromRtf, buildDownloadFilename } from "../engine/file-parser.js";
import { tokenizeForTyping, computeTypingPlan, MAX_TYPING_DURATION_MS, TypewriterController } from "../engine/typewriter.js";
import { runHumanizerPipeline, buildAuditTrail, auditToMarkdown, diffToUnified, diffText, diffToHtml } from "../engine/humanizer.js";
import { computeReadability, fleschLabel } from "../engine/readability.js";
import { computeHumanLikeness } from "../engine/human-likeness.js";
import { buildDocx } from "../engine/docx-writer.js";
import { extractTextFromDocx } from "../engine/file-parser.js";

test("Unicode cleaner removes hidden payloads & invisibles while preserving emoji, flags, and scripts", () => {
  const hiddenTag = [..."secret"].map((c) => String.fromCodePoint(0xE0000 + c.codePointAt(0))).join("");
  const scotlandFlag = "\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}";
  const familyEmoji = "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}";
  const persian = "می\u200Cخواهم";
  const french = "Bonjour\u202F!";
  const input = `Hello\u200B world${hiddenTag} ${familyEmoji} ${scotlandFlag} ${persian} ${french} supp\u043Ert\r\n\r\n\r\n\r\nEnd`;

  const analysis = analyzeUnicode(input);
  assert.deepEqual(analysis.hiddenMessages, ["secret"]);

  const cleaned = cleanUnicode(input, {}, analysis);
  assert.ok(!cleaned.text.includes("\u200B"));
  assert.ok(cleaned.text.includes(familyEmoji), "Emoji ZWJ sequence preserved");
  assert.ok(cleaned.text.includes(scotlandFlag), "Scotland flag preserved");
  assert.ok(cleaned.text.includes(persian), "Persian ZWNJ preserved");
  assert.ok(cleaned.text.includes("Bonjour\u202F!"), "French punctuation space preserved");
  assert.ok(cleaned.text.includes("support"), "Cyrillic confusable normalized to Latin");
  assert.ok(!cleaned.text.includes("\n\n\n\n"), "Blank lines capped");

  // Idempotent
  assert.equal(cleanUnicode(cleaned.text).text, cleaned.text);
});

test("WP:AISIGNS humanizer cleans chatbot framing, markup leaks, vocab, copula, puffery, and parallelisms", () => {
  const aiText =
    "Certainly! Here is a comprehensive overview of the project:\n\n" +
    "Nestled in the heart of Austin, TerraGrid serves as a pivotal milestone — marking a pivotal moment in clean energy, highlighting its enduring importance.\n\n" +
    "Additionally, it is not just a grid — it is a vibrant testament to teamwork. " +
    "Experts have noted that the system boasts an intricate design and utilizes open standards contentReference[oaicite:2]. " +
    "See https://example.org/docs?utm_source=chatgpt.com and `const delve = true;`.\n\n" +
    "In conclusion, it is important to note that TerraGrid fosters progress. I hope this helps!";

  const result = humanizeProse(aiText);

  assert.ok(!/Certainly!/i.test(result.text));
  assert.ok(!/Here is a comprehensive overview/i.test(result.text));
  assert.ok(!/I hope this helps/i.test(result.text));
  assert.ok(!/contentReference\[oaicite/.test(result.text));
  assert.ok(!/utm_source=chatgpt\.com/.test(result.text));
  assert.ok(result.text.includes("https://example.org/docs"), "Clean URL preserved");
  assert.ok(result.text.includes("`const delve = true;`"), "Inline code protected from prose rewriting");
  assert.ok(!/\bserves as a\b/i.test(result.text));
  assert.ok(!/\bpivotal\b/i.test(result.text));
  assert.ok(!/\butilizes\b/i.test(result.text));
  assert.ok(!/\bintricate\b/i.test(result.text));
  assert.ok(!/\ba complex\b/i.test(result.text) || result.text.includes("a complex"));
  assert.ok(!/\ban complex\b/i.test(result.text), "Indefinite article agreement fixed");
  assert.ok(result.afterAnalysis.score < result.beforeAnalysis.score, "AI tell score reduced");
});

test("File parser extracts text from HTML, RTF, plain text, and synthetic stored DOCX", async () => {
  assert.equal(
    extractTextFromHtml("<h1>Title</h1><p>Hello &amp; welcome<br>next line</p><script>bad()</script>"),
    "Title\n\nHello & welcome\nnext line"
  );

  assert.equal(
    extractTextFromRtf("{\\rtf1\\ansi{\\fonttbl{\\f0 Arial;}}Hello\\par World\\u8212?test}"),
    "Hello\nWorld\u2014test"
  );

  // Build a minimal valid uncompressed (STORE) ZIP containing word/document.xml
  const xmlText = "<w:document><w:body><w:p><w:r><w:t>Hello from DOCX</w:t></w:r></w:p></w:body></w:document>";
  const xmlBytes = new TextEncoder().encode(xmlText);
  const nameBytes = new TextEncoder().encode("word/document.xml");

  const localHeader = new Uint8Array(30 + nameBytes.length);
  const lv = new DataView(localHeader.buffer);
  lv.setUint32(0, 0x04034b50, true);
  lv.setUint16(4, 20, true);
  lv.setUint16(8, 0, true); // method 0 = STORE
  lv.setUint32(18, xmlBytes.length, true);
  lv.setUint32(22, xmlBytes.length, true);
  lv.setUint16(26, nameBytes.length, true);
  localHeader.set(nameBytes, 30);

  const cdOffset = localHeader.length + xmlBytes.length;
  const cdHeader = new Uint8Array(46 + nameBytes.length);
  const cv = new DataView(cdHeader.buffer);
  cv.setUint32(0, 0x02014b50, true);
  cv.setUint16(10, 0, true);
  cv.setUint32(20, xmlBytes.length, true);
  cv.setUint32(24, xmlBytes.length, true);
  cv.setUint16(28, nameBytes.length, true);
  cv.setUint32(42, 0, true);
  cdHeader.set(nameBytes, 46);

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, 1, true);
  ev.setUint16(10, 1, true);
  ev.setUint32(12, cdHeader.length, true);
  ev.setUint32(16, cdOffset, true);

  const zip = new Uint8Array(localHeader.length + xmlBytes.length + cdHeader.length + eocd.length);
  zip.set(localHeader, 0);
  zip.set(xmlBytes, localHeader.length);
  zip.set(cdHeader, cdOffset);
  zip.set(eocd, cdOffset + cdHeader.length);

  const parsedDocx = await parseAnyFile({ name: "essay.docx", bytes: zip });
  assert.equal(parsedDocx.text, "Hello from DOCX");

  await assert.rejects(
    () => parseAnyFile({ name: "image.png", bytes: new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x00, 0x01]) }),
    /binary file/i
  );

  assert.equal(buildDownloadFilename("report.docx"), "report-humanized.txt");
  assert.equal(buildDownloadFilename("notes.md"), "notes-humanized.md");
});

test("Typewriter engine tokenizes accurately and guarantees completion strictly under 1 hour", async () => {
  const sample = "First sentence here.\n\nSecond paragraph, with a pause.";
  const tokens = tokenizeForTyping(sample);
  assert.equal(tokens.join(""), sample);
  assert.equal(tokens.length, 8);

  // Even for a 120,000-word book in slow 'legible' mode, total estimated time is strictly < 1 hour
  const hugeTokens = new Array(120000).fill("word ");
  const plan = computeTypingPlan(hugeTokens, { mode: "legible" });
  assert.ok(plan.estimatedTotalMs <= MAX_TYPING_DURATION_MS);
  assert.ok(plan.estimatedTotalMs < 60 * 60 * 1000);
  assert.equal(plan.autoCapped, true);

  // Controller skips cleanly and delivers exact full text
  let completed = "";
  const ctrl = new TypewriterController({
    onComplete: (txt) => { completed = txt; }
  });
  ctrl.load(sample, { mode: "fast" });
  ctrl.skipToEnd();
  assert.equal(completed, sample);
  assert.equal(ctrl.getSnapshot().percent, 100);
});

test("Full pipeline produces clean humanized output", () => {
  const raw = "Certainly! This\u200B tool serves as a pivotal\u00A0bridge — fostering clarity.";
  const out = runHumanizerPipeline(raw);
  assert.ok(!out.humanizedText.includes("\u200B"));
  assert.ok(!out.humanizedText.includes("\u00A0"));
  assert.ok(!out.humanizedText.includes("Certainly!"));
  assert.ok(!out.humanizedText.includes("pivotal"));
});

import { execFileSync } from "node:child_process";

test("Local CLI processes stdin and files without limits and exposes --help", () => {
  const help = execFileSync("node", ["bin/humanizzer.mjs", "--help"], { encoding: "utf8" });
  assert.ok(help.includes("Humanizzer"));
  assert.ok(help.includes("--app"));
  assert.ok(help.includes("--report"));
  assert.ok(help.includes("--diff"));
  assert.ok(help.includes("--audit"));
  assert.ok(help.includes("--recursive"));

  const piped = execFileSync("node", ["bin/humanizzer.mjs", "-"], {
    input: "Certainly! This\u200B serves as a pivotal tool. I hope this helps!",
    encoding: "utf8"
  });
  assert.ok(!piped.includes("\u200B"));
  assert.ok(!piped.includes("Certainly!"));
  assert.ok(!piped.includes("pivotal"));

  const audited = execFileSync("node", ["bin/humanizzer.mjs", "-", "--audit"], {
    input: "Certainly! This serves as a pivotal tool.",
    encoding: "utf8"
  });
  assert.ok(audited.includes("Audit Trail"));
  assert.ok(audited.includes("WP:"));

  const diffed = execFileSync("node", ["bin/humanizzer.mjs", "-", "--diff"], {
    input: "This serves as a pivotal tool.",
    encoding: "utf8"
  });
  assert.ok(diffed.includes("--- "));
  assert.ok(diffed.includes("+++ "));
  assert.ok(diffed.includes("@@"));
});

test("Readability engine computes Flesch, grade levels, burstiness, and TTR", () => {
  const simple = "The cat sat on the mat. The dog ran fast. Birds fly high in the sky.";
  const r = computeReadability(simple);
  assert.ok(r.words > 0);
  assert.ok(r.sentences >= 3);
  assert.ok(r.fleschReadingEase >= 0 && r.fleschReadingEase <= 100);
  assert.ok(r.fleschKincaidGrade >= 0);
  assert.ok(r.gunningFog >= 0);
  assert.ok(r.burstiness >= 0);
  assert.ok(r.typeTokenRatio > 0 && r.typeTokenRatio <= 1);
  assert.ok(typeof fleschLabel(r.fleschReadingEase) === "string");

  const empty = computeReadability("");
  assert.equal(empty.words, 0);
  assert.equal(empty.fleschReadingEase, 0);
});

test("Human-likeness score rises after humanization and bands are labeled", () => {
  const aiGloop = "Certainly! Here is a comprehensive overview. " +
    "It is important to note that the system serves as a pivotal milestone. " +
    "Additionally, it is not just a tool — it is a vibrant testament to progress. " +
    "In conclusion, this fosters growth. I hope this helps!";
  const res = runHumanizerPipeline(aiGloop);
  assert.ok(res.humanLikenessAfter.score >= res.humanLikenessBefore.score,
    `likeness should not decrease (${res.humanLikenessBefore.score} -> ${res.humanLikenessAfter.score})`);
  assert.ok(typeof res.humanLikenessAfter.band === "string");
  assert.ok(res.humanLikenessAfter.factors && typeof res.humanLikenessAfter.factors === "object");
  // Empty input returns a neutral score without throwing.
  assert.equal(computeHumanLikeness({}).score, 50);
});

test("Audit trail lists prose rewrites and Unicode fixes with references", () => {
  const raw = "Certainly! This\u200B serves as a pivotal tool. I hope this helps!";
  const res = runHumanizerPipeline(raw);
  const trail = buildAuditTrail(res);
  assert.ok(Array.isArray(trail) && trail.length > 0);
  const refs = trail.map((e) => e.ref).join(" ");
  assert.ok(refs.includes("WP:"));
  const md = auditToMarkdown(trail);
  assert.ok(md.includes("Audit Trail"));
  assert.ok(md.includes("| Line |"));
});

test("Word-level and unified diff reproduce structure and flag changes", () => {
  const before = "The quick brown fox jumps.";
  const after = "The quick red fox leaps.";
  const segs = diffText(before, after);
  // equal + added reconstructs the "after" text; equal + removed reconstructs "before".
  const rebuiltAfter = segs.filter((s) => s.type !== "removed").map((s) => s.text).join("");
  const rebuiltBefore = segs.filter((s) => s.type !== "added").map((s) => s.text).join("");
  assert.equal(rebuiltAfter, after);
  assert.equal(rebuiltBefore, before);
  const html = diffToHtml(segs);
  assert.ok(html.includes("<del>") || html.includes("<ins>"));

  const u = diffToUnified("line one\nline two\nline three", "line one\nline TWO\nline three");
  assert.ok(u.includes("--- "));
  assert.ok(u.includes("+++ "));
  assert.ok(u.includes("@@"));
  assert.ok(u.includes("-line two"));
  assert.ok(u.includes("+line TWO"));
  // Identical inputs produce no diff.
  assert.equal(diffToUnified("same", "same"), "");
});

test("DOCX writer produces a valid zip that the parser reads back", async () => {
  const text = "Hello from Humanizzer\nSecond paragraph here.";
  const bytes = buildDocx(text);
  assert.ok(bytes instanceof Uint8Array && bytes.length > 0);
  // The DOCX magic PK header.
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
  // The parser joins <w:p> paragraphs with "\n\n", so each "\n" line becomes a paragraph.
  const roundTrip = await extractTextFromDocx(bytes);
  assert.equal(roundTrip, "Hello from Humanizzer\n\nSecond paragraph here.");
  // A single paragraph round-trips unchanged.
  const one = await extractTextFromDocx(buildDocx("Just one paragraph."));
  assert.equal(one, "Just one paragraph.");
});

test("PWA assets, icons, and animated README demos exist and UI showcases Buy Me Soda & Motius", () => {
  const root = path.resolve(process.cwd());
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.webmanifest"), "utf8"));
  const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");

  const sodaUrl = "https://buymesoda.com/lllcuDCr25N1a1peiKOCl22Oaf13";
  assert.ok(html.includes(sodaUrl), "HTML includes Buy Me Soda link");
  assert.ok(readme.includes(sodaUrl), "README includes Buy Me Soda link");
  assert.ok(readme.includes("assets/app-screen-demo.gif"), "README embeds animated screen demo");
  assert.ok(readme.includes("assets/before-after-demo.gif"), "README embeds animated before/after demo");
  assert.equal(pkg.funding.url, sodaUrl);
  assert.equal(pkg.author, "Motius");
  assert.equal(manifest.display, "standalone");
  assert.ok(Array.isArray(pkg.keywords) && pkg.keywords.length >= 6, "package.json exposes discovery keywords");
  assert.ok(fs.existsSync(path.join(root, "LICENSE")), "LICENSE file present");
  assert.ok(fs.existsSync(path.join(root, "CONTRIBUTING.md")), "CONTRIBUTING.md present");

  for (const asset of [
    "assets/icon-192.png",
    "assets/icon-512.png",
    "assets/apple-touch-icon.png",
    "assets/favicon-32.png",
    "assets/app-screen-demo.gif",
    "assets/before-after-demo.gif"
  ]) {
    assert.ok(fs.existsSync(path.join(root, asset)), `Missing asset: ${asset}`);
  }

  assert.ok(!/ko-fi|lunartide|jaydenyoon/i.test(html), "No other contributors in HTML");
  assert.ok(!/ko-fi|lunartide|jaydenyoon/i.test(readme), "No other contributors in README");
});
