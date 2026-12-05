import { describe, expect, it } from 'vitest';
import { TYPE_CATEGORY } from './articles';
import { ARTICLE_TYPE_LABELS, BOOK_LABELS, SOURCE_GROUP_LABELS, searchCrumb } from './searchLabels';
import { SOURCE_GROUP_SLUG } from './source-url';

describe('searchCrumb', () => {
  it('把站内 URL 翻成分类面包屑', () => {
    expect(searchCrumb('/')).toBe('首页');
    expect(searchCrumb('/keywords/hu-cheng-he/')).toBe('关键词');
    expect(searchCrumb('/articles/timeline/hu-cheng-he-gai-nian-yan-bian/')).toBe('时间线');
    expect(searchCrumb('/articles/company/coca-cola/#%E4%B8%80')).toBe('公司');
    expect(searchCrumb('/sources/letters/1994-ba-fei-te-zhi-gu-dong-xin/')).toBe('原文 · 致股东信');
    expect(searchCrumb('/books/buffett-wenda-lu/di-yi-zhang/')).toBe('巴菲特问答录');
    expect(searchCrumb('/categories/gong-si/')).toBe('分类');
    expect(searchCrumb('/about/')).toBe('关于本站');
  });

  it('认不出的路径返回空串，不编造分类', () => {
    expect(searchCrumb('/unknown/path/')).toBe('');
    expect(searchCrumb('')).toBe('首页');
  });
});

describe('分类标签与站点真实分类一致', () => {
  it('原文分组：URL 段 → 中文名，和 SOURCE_GROUP_SLUG 完全互逆', () => {
    for (const [label, slug] of Object.entries(SOURCE_GROUP_SLUG)) {
      expect(SOURCE_GROUP_LABELS[slug]).toBe(label);
    }
    expect(Object.keys(SOURCE_GROUP_LABELS)).toHaveLength(Object.keys(SOURCE_GROUP_SLUG).length);
  });

  it('解读文章：每个 type 都有标签，且除关键词外与 TYPE_CATEGORY 同一口径', () => {
    for (const [type, label] of Object.entries(TYPE_CATEGORY)) {
      if (type === 'keyword') continue;
      expect(ARTICLE_TYPE_LABELS[type]).toBe(label);
    }
    // 反向覆盖：映射里不能有站内不存在的 type
    for (const type of Object.keys(ARTICLE_TYPE_LABELS)) {
      expect(type in TYPE_CATEGORY).toBe(true);
    }
  });

  it('三本书都有短名', () => {
    expect(Object.keys(BOOK_LABELS).sort()).toEqual(['buffett-wenda-lu', 'buffett-xuan-gong-si', 'buffett-yuanwen']);
  });
});
