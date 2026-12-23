import { readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";

function table(name) {
  const rows = parse(
    readFileSync(process.cwd() + "/vendor/uipro/" + name + ".csv"),
    { columns: true, bom: true, skip_empty_lines: true },
  );
  return Object.fromEntries(rows.map((r) => [r.No, r]));
}
const products = table("products"),
  colors = table("colors"),
  rules = table("ui-reasoning"),
  styles = table("styles"),
  fonts = table("typography"),
  ux = table("ux-guidelines"),
  charts = table("charts");

// Prefer explicit product matches over generic words such as "app" and "data".
const intents = [
  [180, /低代码|应用构建|no-code|low-code/i],
  [91, /记账|账本|个人财务|收支|finance tracker|expense tracker/i],
  [156, /旅行计划|旅行规划|行程规划|规划行程|自驾游|trip planner/i],
  [91, /支出|预算|expense|budget/i],
  [53, /摄影|影集|光影作品集|photograph/i],
  [11, /作品|portfolio/i],
  [21, /看板|项目管理|协作|kanban|trello/i],
  [94, /习惯|打卡|habit/i],
  [16, /清单|待办|任务|todo|task|效率/i],
  [63, /咖啡|烘焙|coffee|cafe|bakery/i],
  [34, /餐厅|点餐|美食/],
  [3, /商城|网店|电商|购物/],
  [7, /仪表盘|数据分析|数据大屏/],
  [6, /金融|财务/],
  [35, /健身|运动/],
  [37, /旅行|旅游/],
  [45, /音乐/],
  [67, /博客|杂志/],
  [93, /笔记/],
  [107, /番茄钟|番茄时钟|专注时钟|计时/],
  [110, /日历|日程/],
  [18, /聊天|对话|智能助手/],
  [9, /教育|学习/],
  [8, /医疗|健康/],
  [10, /创意工作室/],
  [99, /天气/],
  [104, /预约/],
  [101, /客户管理/],
  [47, /招聘/],
  [98, /冥想/],
  [135, /阅读|书架/],
  [97, /食谱/],
  [100, /日记/],
];
export function productId(query) {
  const match = intents.find(([, pattern]) => pattern.test(query));
  if (match) return match[0];
  const words = new Set(
    query
      .toLowerCase()
      .match(/[a-z0-9]+/g)
      ?.filter(
        (w) =>
          w.length > 2 &&
          ![
            "app",
            "the",
            "and",
            "for",
            "with",
            "build",
            "website",
            "platform",
          ].includes(w),
      ),
  );
  let best = 1,
    score = 0;
  for (const row of Object.values(products)) {
    const name = row["Product Type"].toLowerCase().split(/\W+/),
      tags = row.Keywords.toLowerCase().split(/\W+/);
    let rank = 0;
    for (const w of words)
      rank += name.includes(w) ? 4 : tags.includes(w) ? 1 : 0;
    if (rank > score) {
      score = rank;
      best = Number(row.No);
    }
  }
  return best;
}
const themes = {
  ...Object.fromEntries(
    Object.keys(colors).map((id) => ["palette-" + id, Number(id)]),
  ),
  auto: 0,
  iris: 180,
  ocean: 7,
  mint: 16,
  ink: 81,
  sand: 63,
  mono: 11,
};
export function themeFor(text, previous = "auto", selectedPalette) {
  if (
    Number.isInteger(selectedPalette) &&
    Object.hasOwn(colors, selectedPalette)
  )
    return "palette-" + selectedPalette;
  text = text.replace(/(?:标题改为|改名为|命名为|标题为)[^，。,\n]+/g, "");
  for (const [id, pattern] of Object.entries({
    auto: /默认配色|恢复默认|自动配色/,
    iris: /紫|violet|purple/i,
    ocean: /蓝|blue/i,
    mint: /绿|薄荷|green|teal/i,
    ink: /深色|暗色|夜间|dark/i,
    sand: /奶油|暖色|棕|暖黄|cream/i,
    mono: /黑白|极简|monochrome/i,
  })) {
    if (pattern.test(text)) return id;
  }
  return Object.hasOwn(themes, previous) ? previous : "auto";
}
const guides = {
  180: "让画布与操作并排，随时查看设计依据和源码",
  91: "对齐金额，用正负号区分收支，分类图表同时标注数值",
  21: "按进度分栏，提供可用键盘操作的状态切换",
  16: "优先展示未完成任务，同时用勾选和删除线标记完成",
  53: "以图片为主，保留比例，支持分类浏览和大图查看",
  11: "用留白区分作品，确保键盘可以浏览详情",
  94: "突出完成进度，用文字补充颜色状态",
  107: "突出剩余时间，让开始和暂停按钮保持在同一位置",
  156: "按天组织行程，标明站点顺序、交通时间和当日预算",
  37: "用目的地图片引导浏览，清晰呈现日期和费用",
  63: "用暖色突出招牌产品，让价格和下单入口一目了然",
};
import { contrast, recolor } from "./tokens.mjs";
export { contrast };
export function design(query, options = {}) {
  const id = productId(query),
    product = products[id],
    rule = rules[id];
  const theme = Object.hasOwn(themes, options.theme)
    ? options.theme
    : themeFor(query);
  const paletteId = themes[theme] || id,
    c = colors[paletteId];
  const style =
    styles[
      options.compact
        ? 28
        : { 180: 39, 91: 3, 53: 1, 11: 1, 16: 12, 21: 19, 94: 9 }[id]
    ] ||
    Object.values(styles).find((s) =>
      rule.Style_Priority.includes(s["Style Category"]),
    ) ||
    styles[1];
  const font =
    fonts[
      { editorial: 1, clean: 5, studio: 13 }[options.font] ||
        ([53, 11, 67, 63].includes(id) ? 1 : id === 180 ? 13 : 5)
    ];
  const chart =
    charts[/趋势|trend/i.test(query) ? 1 : /比例|占比/.test(query) ? 3 : 2];
  const palette = recolor(
    {
      primary: c.Primary,
      onPrimary: c["On Primary"],
      accent: c.Accent,
      onAccent: c["On Accent"],
      bg: c.Background,
      text: c.Foreground,
      card: c.Card,
      muted: c["Muted Foreground"],
      line: c.Border,
      ring: c.Ring,
    },
    options.primary,
  );
  const ids = [
    22,
    28,
    36,
    41,
    9,
    79,
    ...(id === 21
      ? [103]
      : id === 53
        ? [38, 70]
        : id === 180
          ? [93, 120]
          : [43, 133]),
  ];
  const rating = contrast(palette.text, palette.bg);
  return {
    id,
    theme,
    paletteId,
    name: c["Product Type"],
    product: product["Product Type"],
    accent: palette.primary,
    compact: !!options.compact,
    font: options.font || "auto",
    primary: options.primary || "",
    intent: {
      audience: /团队|协作|team/i.test(query)
        ? "团队协作"
        : /个人|自己|personal/i.test(query)
          ? "个人使用"
          : "通用用户",
      device: /移动端|手机|mobile/i.test(query) ? "移动优先" : "响应式",
      needs: [
        ...new Set(
          [
            "搜索",
            "统计",
            "筛选",
            "分类",
            "排序",
            "收藏",
            "进度",
            "预算",
            "导出",
          ].filter((word) => query.includes(word)),
        ),
      ],
    },
    palette,
    contrast: rating.toFixed(1),
    guide: guides[id] || "突出首要操作，保留空状态和可恢复的反馈",
    style: style["Style Category"],
    layout: rule.Recommended_Pattern,
    effects: rule.Key_Effects,
    avoid: rule.Anti_Patterns,
    consider: product["Key Considerations"],
    typography: {
      heading: font["Heading Font"],
      body: font["Body Font"],
      chinese: fonts[25]["Body Font"],
    },
    ux: ids.map((i) => ({ issue: ux[i].Issue, do: ux[i].Do })),
    chart:
      [6, 7, 91].includes(id) || /图表|统计|chart/i.test(query)
        ? { type: chart["Best Chart Type"], fallback: chart["A11y Fallback"] }
        : null,
  };
}
export function searchDesign(domain, query) {
  const [data, fields] =
    {
      style: [
        styles,
        ["Style Category", "Keywords", "Best For", "Implementation Checklist"],
      ],
      typography: [
        fonts,
        ["Font Pairing Name", "Heading Font", "Body Font", "Best For"],
      ],
      ux: [ux, ["Issue", "Category", "Do", "Don't"]],
      chart: [
        charts,
        ["Data Type", "Best Chart Type", "Keywords", "A11y Fallback"],
      ],
    }[domain] || [];
  if (!data) return design(query);
  const words = query
    .toLowerCase()
    .split(/\W+/)
    .filter((w) => w.length > 2);
  return Object.values(data)
    .map((row) => {
      const info = Object.fromEntries(fields.map((k) => [k, row[k]]));
      const score = words.reduce(
        (n, w) =>
          n +
          fields.reduce(
            (m, k, i) =>
              m + (row[k]?.toLowerCase().includes(w) ? (i === 0 ? 4 : 1) : 0),
            0,
          ),
        0,
      );
      return { info, score };
    })
    .filter((r) => r.score)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((r) => r.info);
}

export function proposals(query) {
  const base = design(query);
  const alternate = [11, 53, 63, 67].includes(base.id)
    ? [16, 91]
    : [21, 16].includes(base.id)
      ? [7, 63]
      : [16, 67];
  return [
    { label: "产品推荐", why: base.guide, spec: base },
    {
      label: "高密度",
      why: "缩短行间距，优先展示更多数据和操作。",
      spec: design(query, {
        theme: "palette-" + alternate[0],
        compact: true,
        font: "clean",
      }),
    },
    {
      label: "编辑式",
      why: "突出标题与留白，适合展示和阅读。",
      spec: design(query, {
        theme: "palette-" + alternate[1],
        compact: false,
        font: "editorial",
      }),
    },
  ];
}
