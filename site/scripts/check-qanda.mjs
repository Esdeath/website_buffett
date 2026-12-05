#!/usr/bin/env node
/**
 * 「公司与行业问答录」章节校验。
 *
 * 规则：
 * 1. 章节文件位于 buffett/articles/qanda/*.md，frontmatter 必须完整；
 *    正文按 `## 第N节 ` 分节，每节由逐字原文段落组成。
 * 2. 每个引用段落末尾必须带来源链接：
 *      （[1990 巴菲特致股东信](/sources/letters/1990-ba-fei-te-zhi-gu-dong-xin)）
 *    校验器把该段落（以及同一出处下连续的多段）去掉 Markdown 标记后，
 *    逐段核对是否为对应原文文件中的连续子串；改写、拼接、补标点都会失败。
 * 3. 每章至少 3 节、10 处引用；来源链接必须能落到 buffett/ 下的原文文件。
 *
 * 用法：
 *   node scripts/check-qanda.mjs                 # 校验全部章节
 *   node scripts/check-qanda.mjs --slug qa-apple # 只校验一章
 *   node scripts/check-qanda.mjs --write-matrices # 顺带生成 docs/source-matrices/qa-*.md
 */
import { readFileSync, readdirSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { load as yamlLoad } from 'js-yaml';

const ROOT = new URL('../../', import.meta.url).pathname;
const QANDA_DIR = join(ROOT, 'buffett/articles/qanda');
const MATRIX_DIR = join(ROOT, 'docs/source-matrices');

const args = process.argv.slice(2);
const onlySlug = args.includes('--slug') ? args[args.indexOf('--slug') + 1] : null;
const writeMatrices = args.includes('--write-matrices');

const SOURCE_GROUPS = {
  letters: { dir: 'buffett/berkshire/gu-dong-xin', type: '致股东信' },
  'partner-letters': { dir: 'buffett/berkshire/he-huo-ren-xin', type: '致合伙人信' },
  meetings: { dir: 'buffett/shareholders', type: '股东大会' },
  interviews: { dir: 'buffett/interview', type: '访谈文章' },
};

const CITATION_RE = /（\s*\[([^\]]+)\]\(\/sources\/([a-z-]+)\/([^)\s]+)\)\s*）/g;

function stripMarkdown(text) {
  return text
    .replace(/<a\b[^>]*>.*?<\/a>/gs, '')
    .replace(/<[^>]+>/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\[\[([^\]|]*\|)?([^\]]+)\]\]/g, '$2')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/[*_]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalize(text) {
  const stripped = stripMarkdown(text)
    .replace(/^(?:沃伦·巴菲特|巴菲特|查理·芒格|芒格|股东|提问|网友|主持人|编者)[（(][^）)]*[）)]?\s*[：:]\s*/, '')
    .replace(/^(?:沃伦·巴菲特|巴菲特|查理·芒格|芒格|股东|提问|网友|主持人|编者)\s*[：:]\s*/, '');
  return stripped
    .replace(/[“”«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[—–]/g, '—')
    .replace(/……/g, '…')
    .replace(/\s+/g, '');
}

function sourceFile(group, slug) {
  const info = SOURCE_GROUPS[group];
  if (!info) return null;
  const path = join(ROOT, info.dir, `${slug}.md`);
  return existsSync(path) ? path : null;
}

function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return null;
  try {
    return { data: yamlLoad(match[1]) ?? {}, body: raw.slice(match[0].length) };
  } catch (error) {
    return { error: String(error), data: {}, body: raw };
  }
}

function splitBlocks(body) {
  return body.split(/\n\s*\n/).map((block) => block.trim()).filter(Boolean);
}

function checkChapter(file) {
  const raw = readFileSync(file, 'utf8');
  const parsed = parseFrontmatter(raw);
  const slug = file.split('/').pop().replace(/\.md$/, '');
  const errors = [];

  if (!parsed || parsed.error) {
    return { slug, errors: [`frontmatter 解析失败：${parsed?.error ?? '缺少 frontmatter'}`], excerpts: 0, sections: 0 };
  }
  const { data, body } = parsed;
  const required = ['title', 'type', 'slug', 'category', 'volume', 'volumeOrder', 'chapterOrder', 'summary'];
  for (const key of required) {
    if (data[key] === undefined || data[key] === null || data[key] === '') errors.push(`frontmatter 缺少 ${key}`);
  }
  if (data.type !== 'qanda-chapter') errors.push(`type 应为 qanda-chapter，实际 ${data.type}`);
  if (data.slug !== slug) errors.push(`slug 与文件名不一致：${data.slug} / ${slug}`);
  if (data.category !== '公司与行业问答录') errors.push(`category 应为「公司与行业问答录」，实际 ${data.category}`);
  if (!Number.isInteger(data.volumeOrder)) errors.push('volumeOrder 必须是整数');
  if (!Number.isInteger(data.chapterOrder)) errors.push('chapterOrder 必须是整数');

  const blocks = splitBlocks(body);
  let sections = 0;
  let excerpts = 0;
  let pending = [];
  let currentSection = data.title ?? slug;
  const sources = new Map();

  const flush = (group, sourceSlug, title, sectionTitle) => {
    const path = sourceFile(group, sourceSlug);
    if (!path) {
      errors.push(`[${sectionTitle}] 来源不存在：/sources/${group}/${sourceSlug}`);
      pending = [];
      return;
    }
    const sourceText = normalize(readFileSync(path, 'utf8'));
    for (const item of pending) {
      const text = normalize(item);
      if (!text) continue;
      if (!sourceText.includes(text)) {
        errors.push(`[${sectionTitle}] 引用未在原文中找到：${path}\n    引用：${item.slice(0, 90)}`);
      }
    }
    sources.set(path, { group, sourceSlug, title, sectionTitle, type: SOURCE_GROUPS[group]?.type ?? '' });
    excerpts += 1;
    pending = [];
  };

  for (const block of blocks) {
    const heading = block.match(/^##\s+(.+)$/m);
    if (heading && !block.includes('](/sources/')) {
      if (pending.length) {
        errors.push(`[${currentSection}] 有 ${pending.length} 段没有来源链接`);
        pending = [];
      }
      if (/^##\s+第[一二三四五六七八九十百零〇\d]+节/.test(block)) sections += 1;
      currentSection = heading[1].replace(/^第[一二三四五六七八九十百零〇\d]+节\s*/, '').trim() || heading[1];
      continue;
    }

    // 单段内可能出现一个或多个来源链接；以最后一个为准，前面的保留在正文里。
    const matches = [...block.matchAll(CITATION_RE)];
    if (matches.length === 0) {
      pending.push(block);
      continue;
    }
    const last = matches[matches.length - 1];
    const textPart = block.slice(0, last.index).trim();
    if (textPart) pending.push(textPart);
    flush(last[2], last[3], last[1].trim(), currentSection);
    const tail = block.slice(last.index + last[0].length).trim();
    if (tail) pending.push(tail);
  }
  if (pending.length) {
    errors.push(`[${currentSection}] 文末有 ${pending.length} 段没有来源链接`);
  }

  if (sections < 3) errors.push(`章节数不足：${sections}（至少 3 节）`);
  if (excerpts < 10) errors.push(`引用数不足：${excerpts}（至少 10 处）`);

  return { slug, errors, excerpts, sections, sources, title: data.title, data };
}

function writeMatrix(result) {
  if (!result.sources) return;
  const rows = [...result.sources.entries()]
    .map(([path, info]) => {
      const relative = path.replace(ROOT, '');
      const year = (info.title.match(/(?:18|19|20)\d{2}/) ?? [''])[0];
      return `| ${info.title} | ${year} | ${info.type} | ${relative} | ${info.sectionTitle} |`;
    })
    .join('\n');
  const content = `# ${result.title} · 来源矩阵\n\n| 来源 | 年份 | 类型 | 文件路径 | 可支撑内容 |\n| --- | --- | --- | --- | --- |\n${rows}\n`;
  mkdirSync(MATRIX_DIR, { recursive: true });
  writeFileSync(join(MATRIX_DIR, `${result.slug}.md`), content, 'utf8');
}

if (!existsSync(QANDA_DIR)) {
  console.error(`缺少章节目录：${QANDA_DIR}`);
  process.exit(1);
}

const files = readdirSync(QANDA_DIR)
  .filter((name) => name.endsWith('.md'))
  .map((name) => join(QANDA_DIR, name))
  .filter((file) => !onlySlug || file.endsWith(`${onlySlug}.md`));

if (files.length === 0) {
  console.error('没有找到章节文件');
  process.exit(1);
}

let failed = 0;
const seen = new Set();
for (const file of files.sort()) {
  const result = checkChapter(file);
  if (seen.has(result.slug)) result.errors.push(`slug 重复：${result.slug}`);
  seen.add(result.slug);
  console.log(`${result.slug}: ${result.errors.length ? 'FAIL' : 'OK'} · ${result.sections} 节 / ${result.excerpts} 处引用`);
  for (const error of result.errors) console.error('  -', error);
  if (writeMatrices && result.errors.length === 0) writeMatrix(result);
  failed += result.errors.length;
}

// 跨章顺序：每卷章序必须从 1 连续递增（单章自检时跳过，避免批量写作时互相等待）。
const summaries = onlySlug ? [] : files.map(checkChapter).filter((item) => item.data);
const byVolume = new Map();
for (const item of summaries) {
  const order = item.data.volumeOrder;
  if (!byVolume.has(order)) byVolume.set(order, []);
  byVolume.get(order).push(item.data.chapterOrder);
}
for (const [volume, orders] of byVolume) {
  const sorted = [...orders].sort((a, b) => a - b);
  const expected = sorted.map((_, index) => index + 1);
  if (sorted.join(',') !== expected.join(',')) {
    console.error(`第 ${volume} 卷章序不连续：${sorted.join(',')}`);
    failed += 1;
  }
}

console.log(failed ? `\n共 ${failed} 个问题` : '\n全部通过');
process.exit(failed ? 1 : 0);
