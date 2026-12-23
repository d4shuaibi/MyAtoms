import { useState } from "react";
import { Palette, X, Search, CheckCircle2 } from "lucide-react";
import { Button } from "../components/ui/button";
import type { design } from "../lib/design.mjs";
export type Spec = ReturnType<typeof design>;
const labels: Record<string, string> = {
  "Touch Target Size": "触控范围",
  "Focus States": "焦点可见",
  "Color Contrast": "文字对比度",
  "Keyboard Navigation": "键盘导航",
  "Reduced Motion": "减少动态效果",
  "Empty States": "空状态引导",
  Streaming: "流式反馈",
  "IME Composition Enter": "中文输入保护",
  "Dragging Movements": "拖动替代操作",
  "Alt Text": "图片替代文本",
  "Image Scaling": "图片自适应",
  "Form Labels": "表单标签",
  "Preserve Input After Failed Submit": "保留失败输入",
};
export function DesignPanel({
  spec,
  review,
}: {
  spec: Spec;
  review?: string[];
}) {
  const c = spec.palette;
  if (!c) return <p>{spec.guide}</p>;
  return (
    <div className="spec">
      <div className="flex items-center gap-2 text-violet-700 font-semibold text-xs">
        <Palette size={16} /> UI UX Pro Max
      </div>
      <h3>{spec.product}</h3>
      <p>{spec.guide}</p>
      <div className="swatches">
        {[
          [c.primary, "主色"],
          [c.accent, "强调"],
          [c.bg, "背景"],
          [c.text, "正文"],
        ].map(([color, name]) => (
          <div key={name}>
            <i style={{ background: color }} />
            {name}
            <code>{color}</code>
          </div>
        ))}
      </div>
      <dl>
        {spec.paletteId !== spec.id && (
          <div>
            <dt>配色来源</dt>
            <dd>{spec.name}</dd>
          </div>
        )}
        {[
          ["视觉风格", spec.style],
          [
            "字体建议",
            Array.from(
              new Set([
                spec.typography.heading,
                spec.typography.body,
                spec.typography.chinese,
              ]),
            ).join(" / "),
          ],
          ["正文对比度", spec.contrast + " : 1"],
          ...(spec.chart ? [["图表建议", spec.chart.type]] : []),
        ].map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <details>
        <summary>交互规范 · {spec.ux.length} 项</summary>
        {spec.ux.map((x) => (
          <p key={x.issue}>
            <b>{labels[x.issue] || x.issue}</b>　{x.do}
          </p>
        ))}
        <p>
          <b>避免</b>　{spec.avoid}
        </p>
      </details>
      {review && (
        <p className="flex gap-2 items-center">
          {!review.length && <CheckCircle2 size={15} />}源码检查 ·{" "}
          {review.join("、") || "主色、焦点与响应式样式已找到"}
        </p>
      )}
    </div>
  );
}
export function Library({
  platform,
  seed,
  close,
  initial,
  apply,
  active,
}: {
  platform: Spec;
  seed?: Spec;
  close: () => void;
  initial: string;
  apply: (spec: Spec) => void;
  active?: number;
}) {
  const [query, type] = useState(initial),
    [searched, set] = useState<Spec>(),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const spec = searched ?? seed ?? platform;
  return (
    <dialog
      className="library"
      aria-label="设计库"
      ref={(d) => {
        if (d && !d.open) d.showModal();
      }}
      onClose={close}
    >
      <div className="flex items-center justify-between">
        <h2>设计库</h2>
        <Button size="icon" variant="ghost" aria-label="关闭" onClick={close}>
          <X />
        </Button>
      </div>
      <form
        className="flex gap-2 my-4"
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          try {
            const res = await fetch("/api/build", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ mode: "design", prompt: query }),
            });
            const data = await res.json();
            if (!res.ok) throw Error(data.error);
            set(data);
            warn("");
          } catch (e) {
            warn(String(e));
          } finally {
            wait(false);
          }
        }}
      >
        <input
          aria-label="产品类型"
          className="border rounded-xl border-slate-200 px-3 min-w-0 flex-1"
          value={query}
          onChange={(e) => type(e.target.value)}
          placeholder="例如咖啡店、健身、旅行"
          maxLength={3000}
          required
        />
        <Button disabled={busy}>
          <Search />
          检索
        </Button>
      </form>
      <p role="status">{error}</p>
      {spec === platform && (
        <p className="mb-4 text-sm">当前展示 MyAtoms 平台采用的设计方案</p>
      )}
      <DesignPanel spec={spec} />
      <Button
        className="w-full mt-4"
        disabled={busy || active === spec.paletteId}
        onClick={() => {
          apply(spec);
          close();
        }}
      >
        {active === spec.paletteId ? "正在使用此配色" : "应用此配色"}
      </Button>
      <a
        href="https://github.com/nextlevelbuilder/ui-ux-pro-max-skill"
        target="_blank"
        rel="noreferrer"
        className="block mt-5 text-xs text-violet-700"
      >
        设计数据来自 Next Level Builder ↗
      </a>
    </dialog>
  );
}
