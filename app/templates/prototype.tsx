import React, { useEffect, useState } from "react";
type Item = { name: string; group: string; amount?: number; done?: boolean };
type Config = {
  kind: string;
  title: string;
  project: string;
  compact: boolean;
  search?: boolean;
  palette: Record<string, string>;
  typography: { heading: string; body: string; chinese: string };
};
const stages = ["待开始", "进行中", "已完成"];
const groups = ["餐饮", "出行", "购物", "其他", "收入"];
const seed: Record<string, Item[]> = {
  money: [
    { name: "午餐", amount: -36, group: "餐饮" },
    { name: "地铁", amount: -6, group: "出行" },
    { name: "设计稿费", amount: 3200, group: "收入" },
    { name: "书店", amount: -128, group: "购物" },
  ],
  board: [
    { name: "整理访谈记录", group: stages[0] },
    { name: "设计移动端首页", group: stages[1] },
    { name: "确认产品方向", group: stages[2] },
  ],
  tasks: ["整理灵感", "制作第一版原型", "邀请朋友试用"].map((name, i) => ({
    name,
    done: i === 0,
    group: "",
  })),
  gallery: ["远山", "暮色", "海岸", "日落", "旷野", "深海"].map((name, i) => ({
    name,
    group: ["山野", "光影", "海洋"][i % 3],
  })),
};
const cash = (value: number) =>
  value.toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
export default function Prototype({ config }: { config: Config }) {
  const { kind, title, palette, typography, project, compact } = config;
  const key = "myatoms.data." + project;
  const [rows, set] = useState<Item[]>(seed[kind] || []);
  const [filter, select] = useState("全部"),
    [message, notify] = useState(""),
    [zoom, view] = useState(-1);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || "null");
      if (
        Array.isArray(saved) &&
        saved.every(
          (x) => typeof x?.name === "string" && typeof x.group === "string",
        )
      )
        set(saved);
    } catch {
      notify("读取失败，暂时使用示例数据");
    }
  }, [key]);
  function save(next: Item[]) {
    set(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      notify("");
    } catch {
      notify("本次修改仅在当前页面有效");
    }
  }
  function change(index: number, patch: Partial<Item>) {
    save(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  }
  const money = kind === "money",
    board = kind === "board",
    gallery = kind === "gallery";
  const income = rows.reduce((n, r) => n + Math.max(0, r.amount || 0), 0);
  const spent = rows.reduce((n, r) => n - Math.min(0, r.amount || 0), 0);
  const done = rows.filter((r) =>
    board ? r.group === stages[2] : r.done,
  ).length;
  const [query, find] = useState("");
  const indexed = rows
    .map((item, i) => ({ ...item, i }))
    .filter(
      (r) =>
        !config.search ||
        r.name.toLowerCase().includes(query.trim().toLowerCase()),
    );
  const filtered = indexed.filter(
    (r) =>
      filter === "全部" ||
      r.group === filter ||
      (r.done ? filter === "已完成" || filter === "收藏" : filter === "待办"),
  );
  const vars = Object.fromEntries(
    Object.entries(palette).map(([k, v]) => ["--p-" + k, v]),
  );
  const family = (name: string) => '"' + name + ' Variable", "' + name + '"';
  const common =
    ', "Noto Sans SC Variable", "' +
    typography.chinese +
    '", "Microsoft YaHei", system-ui, sans-serif';
  const card = (r: Item & { i: number }) => (
    <div className="entry" key={r.i}>
      {money || board ? (
        <div>
          <b>{r.name}</b>
          {money && <small>{r.group}</small>}
        </div>
      ) : (
        <label>
          <input
            type="checkbox"
            checked={!!r.done}
            onChange={() => change(r.i, { done: !r.done })}
          />
          {r.done ? <s>{r.name}</s> : r.name}
        </label>
      )}
      {board && (
        <select
          aria-label={r.name + "进度"}
          value={r.group}
          onChange={(e) => change(r.i, { group: e.target.value })}
        >
          {stages.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
      )}
      {money && (
        <b>
          {r.amount! > 0 ? "+" : "−"}¥{cash(Math.abs(r.amount!))}
        </b>
      )}
      <button
        className="remove"
        aria-label={"删除" + r.name}
        onClick={() => save(rows.filter((_, i) => i !== r.i))}
      >
        ×
      </button>
    </div>
  );
  return (
    <div
      className={"proto " + kind + (compact ? " dense" : "")}
      style={{ ...vars, fontFamily: family(typography.body) + common }}
    >
      <div className="sheet">
        <div className="eyebrow">
          {
            {
              money: "PERSONAL FINANCE",
              board: "PROJECT BOARD",
              tasks: "DAILY TASKS",
              gallery: "SELECTED WORKS",
            }[kind]
          }
        </div>
        <h2 style={{ fontFamily: family(typography.heading) + common }}>
          {title}
        </h2>
        {money ? (
          <>
            <div className="totals">
              {[
                ["结余", income - spent],
                ["总收入", income],
                ["总支出", spent],
              ].map(([k, v]) => (
                <div key={k}>
                  <small>{k}</small>
                  <b>¥{cash(Number(v))}</b>
                </div>
              ))}
            </div>
            {spent > 0 && (
              <div className="distribution">
                {groups.slice(0, -1).map((g) => {
                  const amount = -rows.reduce(
                    (sum, r) => sum + (r.group === g ? r.amount || 0 : 0),
                    0,
                  );
                  return (
                    amount > 0 && (
                      <div key={g}>
                        <span>{g}</span>
                        <progress
                          aria-label={g + "支出占比"}
                          value={amount}
                          max={spent}
                        />
                        <span>¥{cash(amount)}</span>
                      </div>
                    )
                  );
                })}
              </div>
            )}
          </>
        ) : (
          !gallery && (
            <div className="completion">
              已完成 {done} / {rows.length}
              <progress
                aria-label="任务完成进度"
                value={done}
                max={rows.length || 1}
              />
            </div>
          )
        )}
        {!gallery && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget,
                data = new FormData(form),
                name = String(data.get("name")).trim(),
                group = String(data.get("group") || "");
              if (!name) {
                notify("请填写内容");
                return;
              }
              save([
                {
                  name,
                  group,
                  ...(money
                    ? {
                        amount:
                          Number(data.get("amount")) *
                          (group === "收入" ? 1 : -1),
                      }
                    : {}),
                },
                ...rows,
              ]);
              form.reset();
              find("");
              select("全部");
            }}
          >
            <input
              aria-label={money ? "收支名称" : "新任务"}
              name="name"
              required
              maxLength={64}
              placeholder={money ? "记录一笔收支" : "添加新任务"}
            />
            {money && (
              <input
                aria-label="金额"
                name="amount"
                type="number"
                required
                step="0.01"
                min="0.01"
                max="99999999"
                placeholder="金额 ¥"
              />
            )}
            {(money || board) && (
              <select name="group" aria-label={money ? "分类" : "进度"}>
                {(money ? groups : stages).map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            )}
            <button className="primary">添加</button>
          </form>
        )}
        {config.search && (
          <input
            className="lookup"
            type="search"
            aria-label="搜索内容"
            placeholder="输入名称搜索…"
            value={query}
            onChange={(e) => find(e.target.value)}
          />
        )}
        <div role="status">{message}</div>
        {board ? (
          <div className="columns">
            {stages.map((g) => (
              <div key={g}>
                <h3>
                  {g} · {indexed.filter((r) => r.group === g).length}
                </h3>
                {indexed.filter((r) => r.group === g).map(card)}
                {!indexed.some((r) => r.group === g) && <small>暂无任务</small>}
              </div>
            ))}
          </div>
        ) : (
          <>
            <div className="filters">
              {[
                "全部",
                ...(money
                  ? groups
                  : gallery
                    ? ["山野", "光影", "海洋", "收藏"]
                    : ["待办", "已完成"]),
              ].map((g) => (
                <button
                  key={g}
                  aria-pressed={filter === g}
                  onClick={() => select(g)}
                >
                  {g}
                </button>
              ))}
            </div>
            {filtered.length === 0 && <p>这里还没有内容，试试其他分类。</p>}
            {gallery ? (
              <div className="gallery-grid">
                {filtered.map((r) => (
                  <div key={r.i}>
                    <button
                      aria-label={"放大" + r.name}
                      className={"art a" + r.i}
                      onClick={() => view(r.i)}
                    />
                    <button
                      aria-pressed={!!r.done}
                      onClick={() => change(r.i, { done: !r.done })}
                    >
                      {r.name} · {r.done ? "已收藏" : "收藏"}
                    </button>
                  </div>
                ))}
                {zoom >= 0 && (
                  <dialog
                    ref={(el) => {
                      if (el && !el.open) el.showModal();
                    }}
                    onClose={() => view(-1)}
                    aria-label={rows[zoom].name}
                  >
                    <div className={"art a" + zoom} />
                    <button onClick={() => view(-1)}>
                      关闭 · {rows[zoom].name}
                    </button>
                  </dialog>
                )}
              </div>
            ) : (
              (money
                ? filtered
                : filtered.sort((a, b) => Number(!!a.done) - Number(!!b.done))
              ).map(card)
            )}
          </>
        )}
      </div>
    </div>
  );
}
