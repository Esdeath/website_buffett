#!/usr/bin/env node
/*
 * 巴菲特站「原文」四本：访谈与文章 / 致股东信 / 致合伙人信 / 股东大会问答。
 *
 *   npm run book:raw                     # 全部 4 本
 *   npm run book:raw -- --only=buffett-meetings
 *
 * 与 export-theme-books.mjs 的区别：这四本不进入全编的「则」结构，
 * 直接把 buffett/ 下每个 .md 原文件整篇渲染成一章，按年份与原文顺序输出，
 * 不做主题重排、不拆问答、不加逐则出处注。
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { remark } from "remark";
import remarkGfm from "remark-gfm";
import remarkHtml from "remark-html";
import yaml from "js-yaml";

const REPO = fileURLToPath(new URL("../../", import.meta.url)); // website_buffett/
const SITE = join(REPO, "site");
const OUTPUT_EPUB = join(REPO, "output/epub");
const OUTPUT_PDF = join(REPO, "output/pdf");
const WORK = join(REPO, "tmp/pdfs/raw-books");
const QR = join(SITE, "public/brand/zsxq-qr.png");
const FONT_DIR = join(SITE, "public/fonts");

const SITE_LINKS = [
  ["段永平", "https://www.ayaseeri.com/"],
  ["芒格", "https://munger.ayaseeri.com/"],
  ["巴菲特", "https://buffett.ayaseeri.com/"],
  ["帕伯莱", "https://pabrai.ayaseeri.com/"],
];
const PLANET = "滚雪球的小部落";

const BOOKS = [
  {
    slug: "buffett-interview",
    dirs: ["buffett/interview"],
    category: "访谈与文章",
    title: "巴菲特访谈与文章",
    subtitle: "历年访谈、演讲与公开文章，按原文顺序收录",
  },
  {
    slug: "buffett-shareholder-letters",
    dirs: ["buffett/berkshire/gu-dong-xin"],
    category: "致股东信",
    title: "巴菲特致股东信",
    subtitle: "伯克希尔历年致股东信，按原文顺序收录",
  },
  {
    slug: "buffett-partnership-letters",
    dirs: ["buffett/berkshire/he-huo-ren-xin"],
    category: "致合伙人信",
    title: "巴菲特致合伙人信",
    subtitle: "合伙基金时期的致合伙人信，按原文顺序收录",
  },
  {
    slug: "buffett-meetings",
    dirs: ["buffett/shareholders"],
    category: "股东大会",
    title: "巴菲特股东大会问答",
    subtitle: "伯克希尔股东大会问答实录，按原文顺序收录",
  },
];

const esc = (value) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const processor = remark().use(remarkGfm).use(remarkHtml, { sanitize: false });

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const cache = join(homedir(), ".cache/puppeteer/chrome-headless-shell");
  if (!existsSync(cache)) return "chrome";
  for (const version of readdirSync(cache)) {
    for (const arch of ["chrome-headless-shell-mac-arm64", "chrome-headless-shell-mac-x64"]) {
      const candidate = join(cache, version, arch, "chrome-headless-shell");
      if (existsSync(candidate)) return candidate;
    }
  }
  return "chrome";
}
const chrome = findChrome();

function fontData(names) {
  for (const name of names) {
    const path = join(FONT_DIR, name);
    if (existsSync(path)) return `data:font/woff2;base64,${readFileSync(path).toString("base64")}`;
  }
  return null;
}
const serifFont = fontData(["lxgw-wenkai-tc-subset.woff2", "lxgw-wenkai-sc-subset.woff2"]);
const latinFont = fontData(["crimson-pro-latin.woff2", "source-serif-latin.woff2"]);

const CSS = `
@font-face { font-family: "W"; src: url("${serifFont ?? ""}") format("woff2"); font-display: swap; }
@font-face { font-family: "L"; src: url("${latinFont ?? ""}") format("woff2"); font-display: swap; }
:root { --ink:#2b2622; --muted:#6f6a64; --rule:#ddd8d2; --accent:#a63b32; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #fff; color: var(--ink); }
body { font-family: "W", "Songti SC", "Noto Serif SC", serif; font-size: 16px; line-height: 1.9; }
.cover { min-height: 96vh; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; padding: 12mm 10mm; page-break-after: always; }
.cover .kicker { font-family: "L", serif; letter-spacing: .32em; font-size: 12px; color: var(--muted); }
.cover h1 { margin: 8mm 0 4mm; font-size: 34px; line-height: 1.3; }
.cover .subtitle { margin: 0 0 8mm; font-size: 15px; color: var(--muted); }
.cover .rule { width: 42mm; height: 2px; background: var(--accent); margin: 6mm 0; }
.cover .stats { margin: 0 0 10mm; font-size: 13px; color: var(--muted); }
.cover .sites { font-size: 12.5px; color: var(--muted); line-height: 2; }
.cover .qr { width: 34mm; height: 34mm; margin: 8mm auto 2mm; display: block; }
.cover .planet { font-size: 12.5px; color: var(--accent); }
.toc { page-break-after: always; padding: 4mm 0; }
.toc h2 { font-size: 20px; margin: 0 0 6mm; }
.toc ol { padding-left: 2.6em; margin: 0; }
.toc li { margin: 0 0 2mm; font-size: 13.5px; line-height: 1.6; }
.toc a { color: var(--ink); text-decoration: none; }
.chapter + .chapter { page-break-before: always; }
.chapter h1 { font-size: 24px; margin: 0 0 4mm; }
.chapter .meta { margin: 0 0 6mm; padding-bottom: 3mm; border-bottom: 1px solid var(--rule); font-size: 12.5px; color: var(--muted); }
p { margin: 0 0 1em; }
blockquote { margin: 1.2em 0; padding: .2em 0 .2em 1em; border-left: 2px solid var(--accent); color: #4a443f; }
table { border-collapse: collapse; width: 100%; margin: 1em 0; font-size: .9em; }
th, td { border: 1px solid var(--rule); padding: .4em; text-align: left; vertical-align: top; }
img { max-width: 100%; height: auto; }
hr { border: 0; border-top: 1px solid var(--rule); margin: 2em 0; }
@page { size: A4; margin: 18mm 16mm 20mm; }
`;

function readDocuments(book) {
  const docs = [];
  for (const dir of book.dirs) {
    const full = join(REPO, dir);
    for (const name of readdirSync(full).filter((entry) => entry.endsWith(".md"))) {
      const text = readFileSync(join(full, name), "utf8");
      const front = text.match(/^---\n([\s\S]*?)\n---\n?/);
      let meta = {};
      if (front) {
        try { meta = yaml.load(front[1]) ?? {}; } catch { meta = {}; }
      }
      const body = front ? text.slice(front[0].length) : text;
      const heading = body.match(/^#\s+(.+)$/m)?.[1]?.trim();
      const title = meta.title || heading || basename(name, ".md");
      const year = String(meta.year ?? name.match(/(19|20)\d{2}/)?.[0] ?? title.match(/(19|20)\d{2}/)?.[0] ?? "未编年");
      const order = Number(meta.order ?? 0);
      docs.push({ file: join(dir, name), name, title, year, order, body });
    }
  }
  return docs.sort((a, b) => {
    const ya = Number(a.year), yb = Number(b.year);
    if (!Number.isNaN(ya) && !Number.isNaN(yb) && ya !== yb) return ya - yb;
    if (a.year !== b.year) return String(a.year).localeCompare(String(b.year));
    if (a.order !== b.order) return a.order - b.order;
    return a.title.localeCompare(b.title, "zh-Hans-CN");
  });
}

async function build(book) {
  const docs = readDocuments(book);
  const images = new Map();
  const chapters = [];
  for (const [index, doc] of docs.entries()) {
    let html = String(await processor.process(doc.body));
    html = html.replace(/^\s*<h1[^>]*>[\s\S]*?<\/h1>\s*/i, "");

    // 站内图片：EPUB 走相邻目录，PDF 走绝对 file:// 路径
    for (const match of html.matchAll(/(<img\b[^>]*\bsrc=")([^"]+)(")/gi)) {
      const src = match[2];
      if (!src.startsWith("/images/")) continue;
      const file = join(SITE, "public", src.replace(/^\//, "").split("?")[0]);
      if (!existsSync(file)) continue;
      const name = basename(file);
      images.set(name, file);
      html = html.replaceAll(`src="${src}"`, `src="../images/${name}"`);
    }

    chapters.push({
      id: `c${index + 1}`,
      title: doc.title,
      meta: `${doc.year} · ${book.category}`,
      file: doc.file,
      html,
    });
  }
  return { ...book, chapters, images, pdfChapters: docs.map((doc) => doc) };
}

function coverHtml(book, statsLine) {
  const sites = SITE_LINKS.map(([name, url]) => `<div>${esc(name)}：${esc(url)}</div>`).join("");
  return `<section class="cover"><p class="kicker">BUFFETT LIBRARY</p><h1>${esc(book.title)}</h1><p class="subtitle">${esc(book.subtitle)}</p><div class="rule"></div><p class="stats">${esc(statsLine)}</p><div class="sites">${sites}</div><img class="qr" src="${esc(QR)}" alt="知识星球二维码"/><p class="planet">知识星球：${esc(PLANET)}</p></section>`;
}

function tocHtml(chapters) {
  return `<nav class="toc"><h2>目录</h2><ol>${chapters.map((c, i) => `<li><a href="#c${i + 1}">${esc(c.title)}</a></li>`).join("")}</ol></nav>`;
}

function renderHtml(book, chapters, opts = {}) {
  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"/><title>${esc(book.title)}</title><style>${CSS}</style></head><body>
${coverHtml(book, opts.statsLine ?? "")}
${tocHtml(chapters)}
${chapters.map((c, i) => `<section class="chapter" id="c${i + 1}"><h1>${esc(c.title)}</h1><p class="meta">${esc(c.meta)}</p>${c.html}</section>`).join("\n")}
</body></html>`;
}

function printPdf(htmlPath, pdfPath) {
  execFileSync(chrome, ["--no-sandbox", "--disable-gpu", "--headless", "--no-pdf-header-footer", `--print-to-pdf=${pdfPath}`, `file://${htmlPath}`], { stdio: "pipe" });
  if (!existsSync(pdfPath)) throw new Error(`PDF 未生成：${pdfPath}`);
}

const XML = `<?xml version="1.0" encoding="utf-8"?>`;
const xhtml = (title, body) => `${XML}<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN" xml:lang="zh-CN"><head><meta charset="utf-8"/><title>${esc(title)}</title><link rel="stylesheet" type="text/css" href="../styles/book.css"/></head><body>${body}</body></html>`;

function writeEpub(book, chapters, images) {
  const root = join(WORK, book.slug, "epub");
  rmSync(root, { recursive: true, force: true });
  for (const dir of ["META-INF", "OEBPS/text", "OEBPS/styles", "OEBPS/images"]) mkdirSync(join(root, dir), { recursive: true });

  writeFileSync(join(root, "mimetype"), "application/epub+zip");
  writeFileSync(join(root, "META-INF/container.xml"), `${XML}<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`);
  writeFileSync(join(root, "OEBPS/styles/book.css"), CSS);
  writeFileSync(join(root, "OEBPS/images/zsxq-qr.png"), readFileSync(QR));
  for (const [name, file] of images) writeFileSync(join(root, "OEBPS/images", name), readFileSync(file));

  writeFileSync(join(root, "OEBPS/text/cover.xhtml"), xhtml("封面", `<section class="cover"><p class="kicker">BUFFETT LIBRARY</p><h1>${esc(book.title)}</h1><p class="subtitle">${esc(book.subtitle)}</p><div class="rule"></div><p class="stats">${esc(`${chapters.length} 篇 · ${book.category}`)}</p><div class="sites">${SITE_LINKS.map(([n, u]) => `<div>${esc(n)}：${esc(u)}</div>`).join("")}</div><img class="qr" src="../images/zsxq-qr.png" alt="知识星球二维码"/><p class="planet">知识星球：滚动的小部落</p></section>`.replace("滚动的小部落", esc(PLANET))));

  const files = chapters.map((chapter, index) => {
    const name = `text/ch-${String(index + 1).padStart(3, "0")}.xhtml`;
    writeFileSync(join(root, "OEBPS", name), xhtml(chapter.title, `<section class="chapter"><h1>${esc(chapter.title)}</h1><p class="meta">${esc(chapter.meta)}</p>${chapter.html}</section>`));
    return { name, title: chapter.title, id: `ch${index + 1}` };
  });

  writeFileSync(join(root, "OEBPS/nav.xhtml"), xhtml("目录", `<nav epub:type="toc" xmlns:epub="http://www.idpf.org/2007/ops"><h1>目录</h1><ol><li><a href="text/cover.xhtml">封面</a></li>${files.map((f) => `<li><a href="${f.name}">${esc(f.title)}</a></li>`).join("")}</ol></nav>`));
  writeFileSync(join(root, "OEBPS/toc.ncx"), `${XML}<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="${esc(book.slug)}"/><meta name="dtb:depth" content="1"/></head><docTitle><text>${esc(book.title)}</text></docTitle><navMap>${files.map((f, i) => `<navPoint id="n${i + 1}" playOrder="${i + 1}"><navLabel><text>${esc(f.title)}</text></navLabel><content src="${f.name}"/></navPoint>`).join("")}</navMap></ncx>`);

  const imgItems = [...images.keys()].map((name) => `<item id="img-${name.replace(/\W/g, "")}" href="images/${name}" media-type="image/png"/>`).join("");
  const manifest = files.map((f) => `<item id="${f.id}" href="${f.name}" media-type="application/xhtml+xml"/>`).join("");
  const spine = files.map((f) => `<itemref idref="${f.id}"/>`).join("");
  writeFileSync(join(root, "OEBPS/content.opf"), `${XML}<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="bookid">${esc(book.slug)}</dc:identifier><dc:title>${esc(book.title)}</dc:title><dc:language>zh-CN</dc:language><dc:description>${esc(book.subtitle)}</dc:description><meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d{3}Z$/, "Z")}</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="css" href="styles/book.css" media-type="text/css"/><item id="qr" href="images/zsxq-qr.png" media-type="image/png"/><item id="cover" href="text/cover.xhtml" media-type="application/xhtml+xml"/>${imgItems}${manifest}</manifest><spine toc="ncx"><itemref idref="cover"/>${spine}</spine></package>`);

  const epubPath = join(OUTPUT_EPUB, `${book.slug}.epub`);
  rmSync(epubPath, { force: true });
  execFileSync("zip", ["-X0", epubPath, "mimetype"], { cwd: root, stdio: "ignore" });
  execFileSync("zip", ["-Xr9", epubPath, "META-INF", "OEBPS"], { cwd: root, stdio: "ignore" });
  execFileSync("unzip", ["-tqq", epubPath], { stdio: "ignore" });
  return epubPath;
}

async function main() {
  const only = process.argv.find((arg) => arg.startsWith("--only="))?.slice(7).split(",").map((v) => v.trim()).filter(Boolean);
  mkdirSync(OUTPUT_EPUB, { recursive: true });
  mkdirSync(OUTPUT_PDF, { recursive: true });
  mkdirSync(WORK, { recursive: true });

  for (const book of BOOKS) {
    if (only && !only.includes(book.slug)) continue;
    console.log(`\n=== ${book.title} ===`);
    const built = await build(book);
    const workDir = join(WORK, book.slug);
    mkdirSync(workDir, { recursive: true });

    // PDF 版：图片改绝对路径后单独渲染一份 HTML
    const pdfChapters = built.chapters.map((chapter) => ({
      ...chapter,
      html: chapter.html.replace(/src="\.\.\/images\/([^"]+)"/g, (_, name) => `src="file://${join(SITE, "public/images", name)}"`),
    }));
    const pdfHtmlPath = join(workDir, `${book.slug}.html`);
    writeFileSync(pdfHtmlPath, renderHtml(built, pdfChapters, { statsLine: `${built.chapters.length} 篇 · ${book.category}` }));
    const pdfPath = join(OUTPUT_PDF, `${book.slug}.pdf`);
    printPdf(pdfHtmlPath, pdfPath);

    const epubPath = writeEpub(built, built.chapters, built.images);
    const pdfMb = (statSync(pdfPath).size / 1024 / 1024).toFixed(1);
    const epubMb = (statSync(epubPath).size / 1024 / 1024).toFixed(1);
    console.log(`✓ ${built.chapters.length} 篇 | PDF ${pdfMb} MB | EPUB ${epubMb} MB`);
    console.log(`  ${epubPath}\n  ${pdfPath}`);
  }
}

main().catch((error) => { console.error(error); process.exit(1); });
