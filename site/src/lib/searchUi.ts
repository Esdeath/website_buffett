// 搜索交互：侧边栏浮层（贴在搜索框下方）与 /search 整页检索。
//
// 与 website_munger / website_duan 的搜索框保持同一套交互：输入防抖、↑↓ 选择、
// Enter 跳转、Esc 清空、点空白关闭；结果行 = 标题 + 标签 + 分类›小节 + 命中片段。
// 数据源是 Pagefind（见 searchClient.ts），片段 HTML 由 Pagefind 生成，只含 <mark>。

import { getPagefindSearch, type SearchRow } from "./searchClient";

/** 浮层一次展开多少页（每页最多 3 条小节命中） */
const PANEL_PAGES = 10;
/** 整页「显示更多」每次多展开多少页 */
const PAGE_STEP = 10;
const DEBOUNCE_MS = 140;
const PANEL_ROW_PREFIX = "buffett-search-hit";

function requireElement<T extends Element>(parent: ParentNode, selector: string): T {
  const element = parent.querySelector<T>(selector);
  if (!element) {
    throw new Error(`搜索组件缺少元素：${selector}`);
  }
  return element;
}

function formatCount(value: number): string {
  return value.toLocaleString("zh-CN");
}

function createHitContent(row: SearchRow): DocumentFragment {
  const fragment = document.createDocumentFragment();

  const head = document.createElement("div");
  head.className = "search-hit-head";

  const title = document.createElement("span");
  title.className = "search-hit-title";
  title.textContent = row.title;

  const kind = document.createElement("span");
  kind.className = "search-hit-kind";
  kind.textContent = row.kind;

  head.append(title, kind);
  fragment.append(head);

  const crumbText = [row.crumb, row.section].filter(Boolean).join(" › ");
  if (crumbText) {
    const crumb = document.createElement("p");
    crumb.className = "search-hit-crumb";
    crumb.textContent = crumbText;
    fragment.append(crumb);
  }

  if (row.excerptHtml) {
    const snippet = document.createElement("p");
    snippet.className = "search-hit-snippet";
    // Pagefind 的片段是转义后的正文 + 它自己生成的 <mark>，与官方 UI 的用法一致
    snippet.innerHTML = row.excerptHtml;
    fragment.append(snippet);
  }

  return fragment;
}

interface StatusState {
  term: string;
  total: number;
  shown: number;
  searching: boolean;
  status: "idle" | "loading" | "ready" | "error";
  errorMessage: string;
}

function describeStatus(state: StatusState): string {
  if (state.status === "error") {
    return state.errorMessage || "检索索引载入失败，请检查网络后重试。";
  }
  if (state.status === "loading") {
    return "正在载入检索索引…";
  }
  if (!state.term) {
    return "标题、小节和全文都能搜，覆盖原文与解读";
  }
  if (state.searching && !state.shown) {
    return `正在搜索「${state.term}」…`;
  }
  if (!state.total) {
    return `没有找到包含「${state.term}」的内容，换个更短的词试试`;
  }

  const notes = [`共 ${formatCount(state.total)} 篇命中`];
  if (state.shown) {
    notes.push(`列出 ${state.shown} 条片段`);
  }
  if (state.searching) {
    notes.push("仍在搜索…");
  }
  return notes.join("，");
}

export interface SidebarSearchOptions {
  /** 搜索框容器（带边框的那层） */
  root: HTMLElement;
  /** 结果浮层，挂在 body 下 */
  panel: HTMLElement;
}

export function mountSidebarSearch({ root, panel }: SidebarSearchOptions): void {
  const input = requireElement<HTMLInputElement>(root, "[data-search-input]");
  const clearButton = root.querySelector<HTMLButtonElement>("[data-search-clear]");
  const list = requireElement<HTMLElement>(panel, "[data-search-list]");
  const statusText = requireElement<HTMLElement>(panel, "[data-search-status-text]");
  const retryButton = panel.querySelector<HTMLButtonElement>("[data-search-retry]");
  const foot = requireElement<HTMLElement>(panel, "[data-search-foot]");
  const adapter = getPagefindSearch();

  // 手机端目录是 transform 抽屉：fixed 浮层会以它为包含块并被裁切，所以挪到 body
  if (panel.parentElement !== document.body) {
    document.body.appendChild(panel);
  }

  let term = "";
  let open = false;
  let activeIndex = 0;
  let rows: SearchRow[] = [];
  let total = 0;
  let searching = false;
  let sequence = 0;
  let timer: number | undefined;

  function position(): void {
    if (!open) {
      return;
    }

    const box = root.getBoundingClientRect();
    const edge = 8;
    const width = Math.min(Math.max(box.width, 240), window.innerWidth - edge * 2);
    const left = Math.max(edge, Math.min(box.left, window.innerWidth - edge - width));
    const top = box.bottom + 6;
    const maxHeight = Math.max(180, Math.min(460, window.innerHeight - top - edge));

    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
    panel.style.width = `${width}px`;
    panel.style.maxHeight = `${maxHeight}px`;
  }

  function setActive(index: number, scroll = true): void {
    activeIndex = index;
    const items = Array.from(list.children) as HTMLElement[];
    items.forEach((item, itemIndex) => {
      const active = itemIndex === index;
      item.classList.toggle("active", active);
      item.setAttribute("aria-selected", active ? "true" : "false");
    });

    const activeRow = items[index];
    if (activeRow) {
      input.setAttribute("aria-activedescendant", activeRow.id);
      if (scroll) {
        activeRow.scrollIntoView({ block: "nearest" });
      }
    } else {
      input.removeAttribute("aria-activedescendant");
    }
  }

  function selectRow(row: SearchRow): void {
    closePanel();
    window.location.assign(row.url);
  }

  function createPanelRow(row: SearchRow, index: number): HTMLElement {
    const item = document.createElement("li");
    item.className = "search-hit";
    item.id = `${PANEL_ROW_PREFIX}-${index}`;
    item.dataset.index = String(index);
    item.setAttribute("role", "option");
    item.setAttribute("aria-selected", "false");
    item.append(createHitContent(row));
    item.addEventListener("mousemove", () => setActive(index, false));
    item.addEventListener("click", () => selectRow(row));
    return item;
  }

  function render(): void {
    if (!open) {
      return;
    }

    statusText.textContent = describeStatus({
      term: term.trim(),
      total,
      shown: rows.length,
      searching,
      status: adapter.status,
      errorMessage: adapter.errorMessage
    });
    if (retryButton) {
      retryButton.hidden = adapter.status !== "error";
    }

    list.replaceChildren(...rows.map((row, index) => createPanelRow(row, index)));
    list.hidden = rows.length === 0;

    foot.hidden = rows.length === 0;
    foot.textContent = rows.length ? "↑↓ 选择，Enter 跳转，Esc 关闭" : "";

    setActive(Math.min(activeIndex, Math.max(rows.length - 1, 0)), false);
    position();
  }

  async function runSearch(): Promise<void> {
    const current = ++sequence;
    const query = term.trim();

    if (!query) {
      rows = [];
      total = 0;
      searching = false;
      render();
      return;
    }

    if (adapter.status !== "ready") {
      searching = adapter.status !== "error";
      render();
      return;
    }

    searching = true;
    render();

    try {
      const response = await adapter.search(query, { pages: PANEL_PAGES });
      if (current !== sequence) {
        return;
      }
      rows = response.rows;
      total = response.total;
    } catch {
      if (current !== sequence) {
        return;
      }
      rows = [];
      total = 0;
    } finally {
      if (current === sequence) {
        searching = false;
        render();
      }
    }
  }

  function openPanel(): void {
    if (open) {
      position();
      return;
    }
    open = true;
    panel.hidden = false;
    input.setAttribute("aria-expanded", "true");
    position();
    render();
  }

  function closePanel(): void {
    if (!open) {
      return;
    }
    open = false;
    panel.hidden = true;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    activeIndex = 0;
  }

  function applyTerm(value: string): void {
    const next = value.trim();
    if (next === term) {
      return;
    }
    term = next;
    activeIndex = 0;
    void runSearch();
  }

  function scheduleTerm(value: string): void {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => applyTerm(value), DEBOUNCE_MS);
  }

  function submit(): void {
    window.clearTimeout(timer);
    const row = rows[activeIndex] ?? rows[0];
    if (row) {
      selectRow(row);
      return;
    }
    applyTerm(input.value);
    void runSearch();
  }

  function clearInput(): void {
    input.value = "";
    if (clearButton) {
      clearButton.hidden = true;
    }
    window.clearTimeout(timer);
    term = "";
    rows = [];
    total = 0;
    searching = false;
    sequence += 1;
    closePanel();
  }

  input.addEventListener("input", () => {
    const value = input.value;
    if (clearButton) {
      clearButton.hidden = !value;
    }
    void adapter.load();

    if (!value.trim()) {
      window.clearTimeout(timer);
      term = "";
      rows = [];
      total = 0;
      searching = false;
      sequence += 1;
      closePanel();
      return;
    }

    openPanel();
    scheduleTerm(value);
  });

  input.addEventListener("focus", () => {
    void adapter.load();
  });

  input.addEventListener("click", () => {
    void adapter.load();
    openPanel();
  });

  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      openPanel();
      if (rows.length) {
        setActive(Math.min(activeIndex + 1, rows.length - 1));
      }
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive(Math.max(activeIndex - 1, 0));
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      submit();
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      clearInput();
    }
  });

  clearButton?.addEventListener("click", () => {
    clearInput();
    input.focus();
  });

  retryButton?.addEventListener("click", () => {
    // load() 失败后会把内部 request 置空，这里再调一次就是重试
    void adapter.load().then(() => runSearch());
  });

  // 点在浮层上时不要让输入框先失焦，否则点击位置会被键盘滚动打断
  panel.addEventListener("mousedown", (event) => {
    event.preventDefault();
  });

  document.addEventListener("pointerdown", (event) => {
    if (!open) {
      return;
    }
    const target = event.target;
    if (!(target instanceof Node)) {
      return;
    }
    if (root.contains(target) || panel.contains(target)) {
      return;
    }
    closePanel();
  });

  window.addEventListener("resize", position);
  window.addEventListener("scroll", position, true);

  adapter.subscribe(() => {
    // 索引就绪前发起的查询会在 runSearch 里提前返回，这里补跑一次；
    // 不能加 !searching 判断，否则「先输入、后加载完」会永远卡在正在搜索。
    if (open && adapter.status === "ready" && term.trim()) {
      void runSearch();
      return;
    }
    render();
  });
}

/**
 * /search 整页检索：输入框常驻页面顶部，结果铺在下面。
 */
export function mountSearchPage(root: HTMLElement): void {
  const input = requireElement<HTMLInputElement>(root, "[data-page-search-input]");
  const clearButton = root.querySelector<HTMLButtonElement>("[data-page-search-clear]");
  const statusEl = requireElement<HTMLElement>(root, "[data-page-search-status]");
  const retryButton = root.querySelector<HTMLButtonElement>("[data-page-search-retry]");
  const list = requireElement<HTMLElement>(root, "[data-page-search-results]");
  const moreButton = root.querySelector<HTMLButtonElement>("[data-page-search-more]");
  const suggestions = root.querySelector<HTMLElement>("[data-page-search-suggestions]");
  const adapter = getPagefindSearch();

  let term = "";
  let rows: SearchRow[] = [];
  let total = 0;
  let pages = PAGE_STEP;
  let searching = false;
  let sequence = 0;
  let timer: number | undefined;

  function updateUrl(value: string): void {
    const url = new URL(window.location.href);
    if (value) {
      url.searchParams.set("q", value);
    } else {
      url.searchParams.delete("q");
    }
    window.history.replaceState(null, "", url);
  }

  function createPageRow(row: SearchRow): HTMLElement {
    const item = document.createElement("li");
    item.className = "search-page-hit";

    const link = document.createElement("a");
    link.className = "search-page-hit-link";
    link.href = row.url;
    link.append(createHitContent(row));

    item.append(link);
    return item;
  }

  function render(): void {
    statusEl.textContent = describeStatus({
      term: term.trim(),
      total,
      shown: rows.length,
      searching,
      status: adapter.status,
      errorMessage: adapter.errorMessage
    });
    if (retryButton) {
      retryButton.hidden = adapter.status !== "error";
    }
    if (suggestions) {
      suggestions.hidden = Boolean(term.trim());
    }

    list.replaceChildren(...rows.map((row) => createPageRow(row)));
    list.hidden = rows.length === 0;

    if (moreButton) {
      moreButton.hidden = total <= pages || searching;
      moreButton.textContent = "显示更多结果";
    }
  }

  async function runSearch(): Promise<void> {
    const current = ++sequence;
    const query = term.trim();

    if (!query) {
      rows = [];
      total = 0;
      searching = false;
      render();
      return;
    }

    if (adapter.status !== "ready") {
      searching = adapter.status !== "error";
      render();
      return;
    }

    searching = true;
    render();

    try {
      const response = await adapter.search(query, { pages });
      if (current !== sequence) {
        return;
      }
      rows = response.rows;
      total = response.total;
    } catch {
      if (current !== sequence) {
        return;
      }
      rows = [];
      total = 0;
    } finally {
      if (current === sequence) {
        searching = false;
        render();
      }
    }
  }

  function applyTerm(value: string): void {
    const next = value.trim();
    window.clearTimeout(timer);
    if (next !== term) {
      term = next;
      pages = PAGE_STEP;
      rows = [];
      total = 0;
    }
    updateUrl(next);
    void adapter.load();
    void runSearch();
  }

  function scheduleTerm(value: string): void {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => applyTerm(value), DEBOUNCE_MS);
  }

  input.addEventListener("input", () => {
    const value = input.value;
    if (clearButton) {
      clearButton.hidden = !value;
    }
    void adapter.load();
    if (!value.trim()) {
      applyTerm("");
      return;
    }
    scheduleTerm(value);
  });

  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      applyTerm(input.value);
    } else if (event.key === "Escape") {
      event.preventDefault();
      input.value = "";
      if (clearButton) {
        clearButton.hidden = true;
      }
      applyTerm("");
    }
  });

  clearButton?.addEventListener("click", () => {
    input.value = "";
    clearButton.hidden = true;
    applyTerm("");
    input.focus();
  });

  moreButton?.addEventListener("click", () => {
    pages += PAGE_STEP;
    void runSearch();
  });

  retryButton?.addEventListener("click", () => {
    void adapter.load().then(() => runSearch());
  });

  for (const suggestion of root.querySelectorAll<HTMLButtonElement>("[data-search-suggestion]")) {
    suggestion.addEventListener("click", () => {
      const value = suggestion.dataset.searchSuggestion ?? "";
      input.value = value;
      if (clearButton) {
        clearButton.hidden = !value;
      }
      applyTerm(value);
      input.focus();
    });
  }

  adapter.subscribe(() => {
    if (adapter.status === "ready" && term.trim()) {
      void runSearch();
      return;
    }
    render();
  });

  // 支持 /search?q=关键词 直接打开
  const initial = new URLSearchParams(window.location.search).get("q")?.trim() ?? "";
  if (initial) {
    input.value = initial;
    if (clearButton) {
      clearButton.hidden = false;
    }
    term = initial;
    void adapter.load();
  }
  render();
}
