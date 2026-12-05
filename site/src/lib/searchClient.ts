// 侧边栏检索的 Pagefind 适配层。
//
// 索引不在页面 payload 里：构建末尾跑 `pagefind --site dist --force-language zh-cn`
// （见 package.json），浏览器第一次聚焦/输入时才动态加载 /pagefind/pagefind.js，
// 之后查询、排序、高亮都在本地完成。只在构建产物里可用，`npm run dev` 下没有索引。
//
// 正式站点正文近百万字，自建 JSON 全文索引要几十 MB，所以这里复用 Pagefind 的
// 分块索引；它 1.6.0 起改成和浏览器一致的中文分词（1.5.x 搜「护城河」只命中标题）。

import { searchCrumb } from "./searchLabels";

export interface SearchRow {
  /** 页面标题 */
  title: string;
  /** 面包屑：分类（原文还带分组） */
  crumb: string;
  /** 命中所在小节标题；页面级命中时为空 */
  section: string;
  /** 跳转地址，小节命中带 #锚点 */
  url: string;
  /** Pagefind 生成的片段 HTML，只含 <mark> 高亮标签 */
  excerptHtml: string;
  /** 结果标签：标题 / 小节 / 正文 */
  kind: "标题" | "小节" | "正文";
}

export interface SearchResponse {
  rows: SearchRow[];
  /** 命中的页面数（不是片段条数） */
  total: number;
}

export type SearchStatus = "idle" | "loading" | "ready" | "error";

export interface SearchAdapter {
  readonly status: SearchStatus;
  readonly errorMessage: string;
  load: () => Promise<void>;
  search: (query: string, options?: { pages?: number; rowsPerPage?: number }) => Promise<SearchResponse>;
  subscribe: (listener: () => void) => () => void;
}

interface PagefindSubResult {
  title: string;
  url: string;
  excerpt: string;
}

interface PagefindData {
  url: string;
  excerpt: string;
  meta?: { title?: string };
  sub_results?: PagefindSubResult[];
}

interface PagefindResult {
  data: () => Promise<PagefindData>;
}

interface PagefindModule {
  options: (options: Record<string, unknown>) => void;
  search: (query: string) => Promise<{ results: PagefindResult[] }>;
}

/** 一次最多展开多少页的 data()（每页会额外拉一个 fragment 请求） */
const DEFAULT_PAGES = 10;
/** 同一页最多列几条小节命中 */
const ROWS_PER_PAGE = 3;
/** 片段长度：Pagefind 按词计，中文一段话大约 3–4 个词 */
const EXCERPT_LENGTH = 26;

export function normalizeQuery(value: string): string {
  return value.toLocaleLowerCase("zh-CN").trim().replace(/\s+/g, " ");
}

/**
 * Pagefind 的元数据/标题会按分词结果在汉字之间补空格（「巴菲特如何 选择一家公司」），
 * 展示前把夹在两个汉字之间的空格去掉；英文标题里的空格不受影响。
 */
export function cleanCjkSpaces(value: string): string {
  return value.replace(/(?<=[\u3400-\u9fff]) +(?=[\u3400-\u9fff])/g, "");
}

/** Pagefind 对中文常常一个字一个 <mark>，相邻的合并成一个，视觉上才是连续高亮。 */
export function mergeAdjacentMarks(html: string): string {
  return html.replace(/<\/mark>( *)<mark>/g, "$1");
}

/** 页面 URL 去掉 # 后比较，避免把「页面级 sub_result」当成小节。 */
function pageUrlOf(url: string): string {
  return url.split("#")[0];
}

/**
 * 把 Pagefind 的一页结果展开成结果行：优先列小节命中（带锚点），
 * 没有小节命中时退回页面级片段。
 */
export function mapPagefindData(data: PagefindData, query: string, rowsPerPage = ROWS_PER_PAGE): SearchRow[] {
  const title = cleanCjkSpaces((data.meta?.title ?? "").trim()) || data.url;
  const crumb = searchCrumb(data.url);
  const pageUrl = pageUrlOf(data.url);
  const sections = (data.sub_results ?? []).filter(
    (sub) => sub.excerpt && sub.url.includes("#") && pageUrlOf(sub.url) === pageUrl
  );

  const rows: SearchRow[] = sections.slice(0, rowsPerPage).map((section) => ({
    title,
    crumb,
    section: cleanCjkSpaces(section.title),
    url: section.url,
    excerptHtml: mergeAdjacentMarks(section.excerpt),
    kind: "小节" as const
  }));
  if (rows.length) {
    return rows;
  }

  if (!data.excerpt) {
    return [];
  }

  const term = normalizeQuery(query);
  const titleHit = term.length > 0 && normalizeQuery(title).includes(term);
  return [
    {
      title,
      crumb,
      section: "",
      url: data.url,
      excerptHtml: mergeAdjacentMarks(data.excerpt),
      kind: titleHit ? "标题" : "正文"
    }
  ];
}

function defaultImport(): Promise<PagefindModule> {
  // 运行时才存在的静态资源：用变量 + @vite-ignore 让 Vite 不要尝试解析它
  const url = "/pagefind/pagefind.js";
  return import(/* @vite-ignore */ url) as Promise<PagefindModule>;
}

export interface PagefindSearchOptions {
  /** 测试注入用；默认动态 import(/pagefind/pagefind.js) */
  importPagefind?: () => Promise<PagefindModule>;
}

export function createPagefindSearch(options: PagefindSearchOptions = {}): SearchAdapter {
  const listeners = new Set<() => void>();
  let pagefind: PagefindModule | null = null;
  let status: SearchStatus = "idle";
  let errorMessage = "";
  let request: Promise<void> | null = null;

  const notify = () => {
    for (const listener of listeners) {
      listener();
    }
  };

  async function load(): Promise<void> {
    if (pagefind) {
      return;
    }
    if (request) {
      return request;
    }

    status = "loading";
    notify();

    request = (async () => {
      try {
        const module = await (options.importPagefind ?? defaultImport)();
        module.options({ showSubResults: true, excerptLength: EXCERPT_LENGTH });
        pagefind = module;
        status = "ready";
      } catch {
        status = "error";
        errorMessage = import.meta.env.DEV
          ? "开发模式下没有检索索引：先 npm run build，再用 npm run preview 查看搜索。"
          : "检索索引载入失败，请检查网络后重试。";
        // 允许下次输入自动重试
        request = null;
      }
      notify();
    })();

    return request;
  }

  async function search(query: string, searchOptions: { pages?: number; rowsPerPage?: number } = {}): Promise<SearchResponse> {
    const term = query.trim();
    if (!term || !pagefind) {
      return { rows: [], total: 0 };
    }

    const { results } = await pagefind.search(term);
    const total = results.length;
    if (!total) {
      return { rows: [], total: 0 };
    }

    const limit = Math.max(1, searchOptions.pages ?? DEFAULT_PAGES);
    const pages = results.slice(0, limit);
    const data = await Promise.all(pages.map((result) => result.data().catch(() => null)));
    const rowsPerPage = searchOptions.rowsPerPage ?? ROWS_PER_PAGE;
    const rows = data
      .filter((entry): entry is PagefindData => Boolean(entry))
      .flatMap((entry) => mapPagefindData(entry, term, rowsPerPage));

    return { rows, total };
  }

  function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  return {
    get status() {
      return status;
    },
    get errorMessage() {
      return errorMessage;
    },
    load,
    search,
    subscribe
  };
}

let sharedAdapter: SearchAdapter | null = null;

/** 侧边栏与 /search 页面共用同一个实例，同一个页面内只加载一次索引。 */
export function getPagefindSearch(): SearchAdapter {
  sharedAdapter ??= createPagefindSearch();
  return sharedAdapter;
}
