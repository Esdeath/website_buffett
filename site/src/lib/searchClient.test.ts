import { describe, expect, it } from 'vitest';
import { cleanCjkSpaces, mapPagefindData, mergeAdjacentMarks, normalizeQuery } from './searchClient';

const articlePage = {
  url: '/articles/company/coca-cola/',
  excerpt: '<mark>可口可乐</mark>：品牌、消费者习惯与长期持有. 一句话定义.',
  meta: { title: '可口可乐：品牌、消费者习惯与长期持有' },
  sub_results: [
    {
      title: '可口可乐：品牌、消费者习惯与长期持有',
      url: '/articles/company/coca-cola/',
      excerpt: '页面级片段，不应重复出现',
    },
    {
      title: '一句话定义',
      url: '/articles/company/coca-cola/#%E4%B8%80%E5%8F%A5%E8%AF%9D%E5%AE%9A%E4%B9%89',
      excerpt: '<mark>可口可乐</mark>是巴菲特理解全球品牌的代表案例。',
    },
    {
      title: '中心问题',
      url: '/articles/company/coca-cola/#%E4%B8%AD%E5%BF%83%E9%97%AE%E9%A2%98',
      excerpt: '为什么巴菲特愿意长期持有<mark>可口可乐</mark>？',
    },
  ],
};

describe('mapPagefindData', () => {
  it('优先列小节命中：跳过页面级 sub_result，保留锚点', () => {
    const rows = mapPagefindData(articlePage, '可口可乐');

    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      title: '可口可乐：品牌、消费者习惯与长期持有',
      crumb: '公司',
      section: '一句话定义',
      kind: '小节',
      url: '/articles/company/coca-cola/#%E4%B8%80%E5%8F%A5%E8%AF%9D%E5%AE%9A%E4%B9%89',
    });
    expect(rows[1].section).toBe('中心问题');
    expect(rows[1].excerptHtml).toContain('<mark>');
  });

  it('同一页最多展开 rowsPerPage 条小节', () => {
    const many = {
      ...articlePage,
      sub_results: Array.from({ length: 6 }, (_, index) => ({
        title: `小节 ${index}`,
        url: `/articles/company/coca-cola/#s${index}`,
        excerpt: `片段 ${index}`,
      })),
    };

    expect(mapPagefindData(many, '可口可乐')).toHaveLength(3);
    expect(mapPagefindData(many, '可口可乐', 2)).toHaveLength(2);
  });

  it('没有小节命中时退回页面级片段；标题命中标「标题」', () => {
    const page = { url: '/keywords/hu-cheng-he/', excerpt: '<mark>护城河</mark>是……', meta: { title: '护城河：为什么持久性更重要' } };

    expect(mapPagefindData(page, '护城河')).toEqual([
      {
        title: '护城河：为什么持久性更重要',
        crumb: '关键词',
        section: '',
        url: '/keywords/hu-cheng-he/',
        excerptHtml: '<mark>护城河</mark>是……',
        kind: '标题',
      },
    ]);
    expect(mapPagefindData({ ...page, meta: { title: '别的标题' } }, '护城河')[0].kind).toBe('正文');
  });

  it('丢弃异页 / 空片段的小节，空数据不出行', () => {
    const page = {
      url: '/sources/letters/1994-ba-fei-te-zhi-gu-dong-xin/',
      excerpt: '',
      meta: { title: '1994 年致股东信' },
      sub_results: [
        { title: '别页小节', url: '/sources/letters/1972-ba-fei-te-zhi-gu-dong-xin/#x', excerpt: 'x' },
        { title: '空片段', url: '/sources/letters/1994-ba-fei-te-zhi-gu-dong-xin/#y', excerpt: '' },
      ],
    };

    expect(mapPagefindData(page, '股东信')).toEqual([]);
  });

  it('缺标题时退回 URL，面包屑照常给出', () => {
    const rows = mapPagefindData(
      { url: '/sources/meetings/1994nian-gu-dong-da-hui/', excerpt: '片段', meta: {} },
      '股东大会'
    );
    expect(rows[0].title).toBe('/sources/meetings/1994nian-gu-dong-da-hui/');
    expect(rows[0].crumb).toBe('原文 · 股东大会');
  });
});

describe('normalizeQuery', () => {
  it('小写并折叠空白', () => {
    expect(normalizeQuery('  GEICO   保险 ')).toBe('geico 保险');
    expect(normalizeQuery('   ')).toBe('');
  });
});

describe('展示清洗', () => {
  it('去掉 Pagefind 补在汉字之间的空格，英文空格保留', () => {
    expect(cleanCjkSpaces('巴菲特如何 选择一家公司')).toBe('巴菲特如何选择一家公司');
    expect(cleanCjkSpaces('Berkshire Hathaway 致股东信')).toBe('Berkshire Hathaway 致股东信');
  });

  it('相邻的逐字 <mark> 合并成连续高亮', () => {
    expect(mergeAdjacentMarks('<mark>巴</mark><mark>菲</mark><mark>特</mark>')).toBe('<mark>巴菲特</mark>');
    expect(mergeAdjacentMarks('<mark>护城河</mark> <mark>浮存金</mark>')).toBe('<mark>护城河 浮存金</mark>');
    // 中间夹着别的字（这里「和」）说明是两个独立命中，不合并
    expect(mergeAdjacentMarks('<mark>护城河</mark> 和 <mark>浮存金</mark>')).toBe('<mark>护城河</mark> 和 <mark>浮存金</mark>');
  });
});

describe('标题与片段的清洗落到结果行', () => {
  it('标题、小节名与高亮都经过清洗', () => {
    const data = {
      url: '/books/buffett-xuan-gong-si/',
      excerpt: '<mark>巴</mark><mark>菲</mark><mark>特</mark>',
      meta: { title: '巴菲特如何 选择一家公司' },
      sub_results: [
        { title: '巴菲特如何 选择一家公司', url: '/books/buffett-xuan-gong-si/', excerpt: '页面级' },
        { title: '先读 巴菲特', url: '/books/buffett-xuan-gong-si/#x', excerpt: '<mark>巴</mark><mark>菲</mark><mark>特</mark>' },
      ],
    };
    const rows = mapPagefindData(data, '巴菲特');

    expect(rows[0].title).toBe('巴菲特如何选择一家公司');
    expect(rows[0].section).toBe('先读巴菲特');
    expect(rows[0].excerptHtml).toBe('<mark>巴菲特</mark>');
  });
});
