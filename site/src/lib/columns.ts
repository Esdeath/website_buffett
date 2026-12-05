/**
 * 「重点公司深读 / 行业与公司对照」两个栏目的编排数据。
 *
 * 只负责分组、顺序与一句话导读；文章标题与 URL 仍由内容集合提供
 * （slug 必须与 buffett/articles/companies|industries/<slug>.md 一致）。
 * 分档是编者按“评价主线”整理，不是巴菲特或芒格给出的排名。
 */

export interface ColumnEntry {
  slug: string;
  note: string;
}

export interface ColumnGroup {
  title: string;
  intro?: string;
  entries: ColumnEntry[];
}

export interface ColumnConfig {
  slug: string;
  title: string;
  kicker: string;
  description: string;
  lead: string[];
  groups: ColumnGroup[];
  /** 不在首批 20 家/10 行业内、但仍可对照阅读的既有档案 */
  extras?: { title: string; entries: ColumnEntry[] };
}

export const COMPANIES_COLUMN: ColumnConfig = {
  slug: 'companies',
  title: '重点公司深读',
  kicker: '栏目 · 公司与人物',
  description:
    '从 286 篇原文里提取巴菲特与芒格对 20 家公司的评价：买入理由、后续修正、边界与误解。引用处标注发言者，原文逐字核对。',
  lead: [
    '这个栏目不写公司百科，只回答一个问题：巴菲特和芒格当年到底怎么评价这家公司，后来改没改，为什么改。',
    '每篇都从致股东信、股东大会和访谈里取原文，按年份排出评价的变化；芒格与巴菲特合并叙述，引用处标注是谁说的。分档只是编者按评价主线整理，不是他们的排名。',
  ],
  groups: [
    {
      title: '一、好生意样本',
      intro: '他们反复回到的几家公司，用来解释品牌、护城河、定价权和低资本需求。',
      entries: [
        { slug: 'coca-cola', note: '全球品牌、消费者心智与长期持有的标准答案。' },
        { slug: 'sees-candies', note: '喜诗教会他们品牌与提价权，也为可口可乐铺了路。' },
        { slug: 'geico', note: '低成本直销护城河，伯克希尔保险机器的起点。' },
        { slug: 'ji-lie', note: '刀片加刀架的重复消费，与可乐并列的消费品样本。' },
        { slug: 'apple', note: '把科技公司当消费品公司理解：黏性、生态与回购。' },
        { slug: 'mu-di', note: '双寡头评级生意，护城河与“被指责的生意”之间的张力。' },
        { slug: 'washington-post', note: '1973 年的便宜价格，与凯瑟琳·格雷厄姆的信任。' },
      ],
    },
    {
      title: '二、金融与信任',
      intro: '银行、投行、支付网络与政府支持企业：一次危机就是一次考试。',
      entries: [
        { slug: 'american-express', note: '1964 年色拉油丑闻里的信任生意，后来的“四大天王”。' },
        { slug: 'wei-guo-yin-hang', note: '1990 年恐慌中的压力测试，和 2016 年激励丑闻的复盘。' },
        { slug: 'mei-guo-yin-hang', note: '2011 年优先股加认股权证：一次谈出来的危机交易。' },
        { slug: 'gao-sheng', note: '2008 年的 50 亿美元，投行文化里的“信一个人”。' },
        { slug: 'suo-luo-men', note: '1991 年国债丑闻与声誉危机，巴菲特被迫接管。' },
        { slug: 'fang-di-mei', note: '政府支持企业的低成本资金与隐藏风险，买过又卖掉。' },
      ],
    },
    {
      title: '三、买过、错过与修正',
      intro: '判断被现实改写的地方，往往比成功案例更能说明方法。',
      entries: [
        { slug: 'ka-fu-heng-shi', note: '3G 的成本削减与品牌护城河的碰撞，一次昂贵的合并。' },
        { slug: 'ibm', note: '2011 年重仓、后来承认看错：能力圈与变化中的生意。' },
        { slug: 'wo-er-ma', note: '买过，也买得太少；他把错过的部分称为“100 亿美元的错误”。' },
      ],
    },
    {
      title: '四、芒格的分量',
      intro: '这几家里，芒格的判断至少和巴菲特一样重。',
      entries: [
        { slug: 'byd', note: '芒格主导的跨国投资，能力圈的一次例外。' },
        { slug: 'hao-shi-duo', note: '芒格长期推崇的零售生意，巴菲特买得太少、也没拿住。' },
        { slug: 'wu-da-shang-she', note: '日本商社：低估值、分散业务与长期合作。' },
      ],
    },
    {
      title: '五、能力圈之外',
      intro: '看得懂人，不等于看得懂生意。',
      entries: [
        { slug: 'wei-ruan', note: '盖茨的朋友，却不是巴菲特敢下注的生意。' },
      ],
    },
  ],
  extras: {
    title: '补充：伯克希尔的全资公司档案',
    entries: [
      { slug: 'bnsf', note: '铁路：重资产、长周期与监管回报。' },
      { slug: 'berkshire-hathaway-energy', note: '公用事业与能源：资本开支换确定性。' },
      { slug: 'nebraska-furniture-mart', note: '成本优势、经营天赋与诚信。' },
      { slug: 'dexter-shoe', note: '护城河消失的反面案例。' },
      { slug: 'national-indemnity', note: '国民保险：承保纪律的起点。' },
      { slug: 'berkshire', note: '伯克希尔本身：资本配置机器如何搭起来。' },
    ],
  },
};

export const INDUSTRIES_COLUMN: ColumnConfig = {
  slug: 'industries',
  title: '行业与公司对照',
  kicker: '栏目 · 行业',
  description:
    '把同一行业里的公司放在一张桌上：它们的护城河、风险、管理层与价格差在哪里。行业经济特征 + 公司对照表 + 原文出处。',
  lead: [
    '单看一家公司，很容易把运气当能力；把同一行业的几家公司放在一起，差别才会显出来。',
    '每个行业页先讲这门生意的经济特征，再列出巴菲特和芒格实际评价过的公司，逐条对照它们的护城河、风险与原文依据。',
  ],
  groups: [
    {
      title: '金融与资本',
      intro: '杠杆、信任与监管：同一门生意，四种活法。',
      entries: [
        { slug: 'yin-hang', note: '杠杆放大的信任生意：富国、美银、高盛、所罗门的四种活法。' },
        { slug: 'bao-xian-ye', note: '浮存金、承保纪律与巨灾风险：GEICO 与再保险的差别。' },
      ],
    },
    {
      title: '消费、零售与媒体',
      intro: '品牌、渠道与注意力：护城河不一定长在同一处。',
      entries: [
        { slug: 'xiao-fei-pin-pai', note: '可乐、喜诗、吉列、卡夫：品牌什么时候是护城河，什么时候不是。' },
        { slug: 'ling-shou', note: '沃尔玛、好市多、内布拉斯加：成本优势与规模经济。' },
        { slug: 'bao-zhi', note: '从报纸特许经营权到注意力生意：华盛顿邮报、布法罗新闻、迪士尼。' },
      ],
    },
    {
      title: '能源与基础设施',
      intro: '资本密集、监管回报与长期需求。',
      entries: [
        { slug: 'neng-yuan', note: '伯克希尔能源、西方石油、雪佛龙：资本密集与监管回报。' },
        { slug: 'gong-yong-shi-ye', note: '公用事业：监管、资本开支与确定性回报。' },
        { slug: 'tie-lu', note: '铁路：重资产生意里的护城河与效率。' },
      ],
    },
    {
      title: '科技与航空',
      intro: '能力圈的边界，和一次被现实打断的行业判断。',
      entries: [
        { slug: 'ke-ji', note: '苹果、IBM、微软、亚马逊、谷歌：能力圈与技术变化。' },
        { slug: 'hang-kong', note: '西南、达美、美联航、美国航空：2016 年买入与 2020 年退出。' },
      ],
    },
  ],
};
