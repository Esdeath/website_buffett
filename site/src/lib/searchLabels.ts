// 搜索结果的面包屑：Pagefind 只返回 URL，这里按站内 URL 规则翻译成分类名。
//
// 口径与 src/lib/articles.ts 的 TYPE_CATEGORY、src/lib/sources.ts 的 SOURCE_GROUP_SLUG
// 保持一致（searchLabels.test.ts 会比对），但不直接 import 它们：那两个模块引服务端
// 数据 / astro:content，进不了浏览器包。改映射时两处一起改并跑测试。

/** type（单数，URL 第二段）→ 中文分类。keyword 走 /keywords/<slug>，不属于 /articles。 */
export const ARTICLE_TYPE_LABELS: Record<string, string> = {
  keyword: "关键词",
  company: "公司",
  industry: "行业",
  person: "人物",
  question: "问题",
  timeline: "时间线",
  "category-overview": "分类总论",
};

/** 原文分组 URL 段 → 中文分类。 */
export const SOURCE_GROUP_LABELS: Record<string, string> = {
  interviews: "访谈与文章",
  letters: "致股东信",
  "partner-letters": "致合伙人信",
  meetings: "股东大会",
};

/** 书的短名，用于面包屑（完整书名在页面标题里已经有了）。 */
export const BOOK_LABELS: Record<string, string> = {
  "buffett-wenda-lu": "巴菲特问答录",
  "buffett-xuan-gong-si": "巴菲特如何选择一家公司",
  "buffett-yuanwen": "原文主题全编",
};

/** 结果 URL → 面包屑文字；认不出的路径返回空串。 */
export function searchCrumb(url: string): string {
  const path = url.split("#")[0];
  const segments = path.split("/").filter(Boolean);
  if (!segments.length) {
    return "首页";
  }

  const [section, group] = segments;
  switch (section) {
    case "keywords":
      return "关键词";
    case "articles":
      return ARTICLE_TYPE_LABELS[group] ?? "解读";
    case "sources":
      return SOURCE_GROUP_LABELS[group] ? `原文 · ${SOURCE_GROUP_LABELS[group]}` : "原文";
    case "books":
      return BOOK_LABELS[group] ?? "书";
    case "categories":
      return "分类";
    case "about":
      return "关于本站";
    case "graph":
      return "知识图谱";
    case "book":
      return "电子书";
    default:
      return "";
  }
}
