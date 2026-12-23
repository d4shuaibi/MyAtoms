import { readFileSync } from "node:fs";
import { design } from "./design.mjs";
import { preferences } from "./preferences.mjs";
import { validate, reviewDesign } from "./agent.mjs";
const templates = {
  91: ["money", "个人记账本", "记录收支，按分类筛选并查看支出分布"],
  21: ["board", "项目看板", "添加任务，切换看板状态并跟踪进度"],
  16: ["tasks", "今日清单", "新增、勾选和筛选待办事项"],
  53: ["gallery", "光影作品集", "按系列浏览作品，放大查看并收藏"],
};
export function* localSteps(data) {
  const {
    prompt,
    brief,
    theme,
    compact = false,
    project,
    title,
    previous = {},
  } = data;
  const settings = preferences(data);
  let spec = design(brief || prompt, settings);
  const id = { 6: 91, 94: 16, 11: 53 }[spec.id] || spec.id;
  if (!Object.hasOwn(templates, id))
    throw Error(
      "本地模式支持记账本、项目看板、今日清单和作品集。其他应用可切换至 AI 模式。",
    );
  const [kind, label, summary] = templates[id];
  if (id !== spec.id) spec = design(label, settings);
  const name =
    prompt
      .match(
        /(?:标题改为|标题改成|改名为|命名为|标题为)[“「"]?([^”」"，。,\n]{1,24})/,
      )?.[1]
      .trim() ||
    title?.slice(0, 24) ||
    label;
  const changes = [];
  if (name !== title) changes.push("标题设为「" + name + "」");
  if (settings.theme !== theme) changes.push("采用 " + spec.name + " 配色");
  if (settings.primary !== (previous.primary || ""))
    changes.push("主色改为 " + spec.palette.primary);
  if (settings.compact !== !!compact)
    changes.push(settings.compact ? "切换为紧凑布局" : "恢复宽松布局");
  if (settings.font !== (previous.font || "auto"))
    changes.push("标题字体改为 " + spec.typography.heading);
  if (settings.search !== !!previous.search)
    changes.push(settings.search ? "添加实时搜索" : "移除搜索框");
  if (brief && !changes.length && !data.regenerate)
    throw Error(
      "本地模板没有可执行的改动。试试「增加搜索」「换成深色」「标题改为旅行开销」或在设计面板中调整。",
    );
  yield {
    analysis:
      label +
      " · " +
      spec.intent.device +
      " · " +
      (brief ? "更新已有项目" : "创建应用"),
  };
  yield { design: spec };
  const config = {
    kind,
    title: name,
    project: /^[a-f0-9-]{36}$/.test(project) ? project : crypto.randomUUID(),
    compact: settings.compact,
    search: settings.search,
    palette: spec.palette,
    typography: spec.typography,
  };
  const files = {
    "/App.tsx":
      'import React from "react";\nimport Prototype from "./Prototype";\nimport "./theme.css";\nconst config = ' +
      JSON.stringify(config, null, 2) +
      ";\nexport default function App(){ return <Prototype config={config} /> }\n",
    "/Prototype.tsx": readFileSync(
      process.cwd() + "/app/templates/prototype.tsx",
      "utf8",
    ),
    "/theme.css": readFileSync(
      process.cwd() + "/app/templates/theme.css",
      "utf8",
    ),
  };
  validate(files);
  for (const file of Object.keys(files)) yield { file, content: files[file] };
  const review = reviewDesign(files, spec);
  yield { review };
  return {
    files,
    summary: brief
      ? changes.join("，") || "已按当前设置重新生成。"
      : "已创建" +
        name +
        "。" +
        summary +
        (settings.search ? "，支持实时搜索。" : "。"),
    design: spec,
    config,
    review,
  };
}

export function localBuild(data, emit = () => {}) {
  const steps = localSteps(data);
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value;
    emit(value);
  }
}
