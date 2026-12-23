import { useEffect, useState } from "react";
import { Check, Palette, ScanEye } from "lucide-react";
import { Button } from "../components/ui/button";
import { DesignPanel, type Spec } from "./design-panel";
import type { Revision, RequestInfo, Options } from "./projects";
import { contrast, recolor } from "../lib/tokens.mjs";
export type Draft = Options & {
  selectedPalette?: number;
  palette?: Spec["palette"];
  typography?: Spec["typography"];
  label?: string;
};
const fonts = {
  auto: "产品推荐",
  clean: "Inter",
  editorial: "Playfair Display",
  studio: "Plus Jakarta Sans",
};
export function previewConfig(v: Revision, draft: Draft) {
  const c = v.config;
  if (!c) return;
  const heading = fonts[draft.font];
  return {
    ...c,
    palette: recolor(draft.palette || c.palette, draft.primary),
    compact: draft.compact ?? c.compact,
    typography:
      draft.font && draft.font !== "auto"
        ? {
            heading,
            body: draft.font === "studio" ? heading : "Inter",
            chinese: "Noto Sans SC",
          }
        : draft.typography || c.typography,
  };
}
function parseRGB(rgb: string) {
  const values = rgb.match(/[\d.]+/g);
  if (!values || !rgb.startsWith("rgb") || values.length !== 3) return;
  return (
    "#" +
    values.map((x) => Math.round(+x).toString(16).padStart(2, "0")).join("")
  );
}
export function useAudit(
  root: React.RefObject<HTMLDivElement>,
  local: boolean,
  project?: string,
) {
  const [report, set] = useState<string[]>([]);
  useEffect(() => {
    const el = root.current?.querySelector<HTMLElement>(".proto");
    if (!el || !local) {
      set([]);
      return;
    }
    let raf = 0;
    function measure() {
      const styles = getComputedStyle(el);
      const fg = parseRGB(styles.color),
        bg = parseRGB(styles.backgroundColor);
      const controls = [
        ...el.querySelectorAll<HTMLElement>("input,select,button"),
      ];
      const small = controls.filter((e) => {
        const r = (e.closest("label") || e).getBoundingClientRect();
        return r.width && Math.min(r.width, r.height) < 24;
      });
      const info = [
        el.clientWidth +
          " px · " +
          (el.scrollWidth > el.clientWidth + 1 ? "有横向溢出" : "无横向溢出"),
        controls.length +
          " 个控件 · " +
          (small.length ? small.length + " 个小于 24 px" : "尺寸均达到 24 px"),
      ];
      if (fg && bg)
        info.push("基础文字对比度 " + contrast(fg, bg).toFixed(1) + " : 1");
      set(info);
    }
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    };
    const resize = new ResizeObserver(schedule),
      mutations = new MutationObserver(schedule);
    resize.observe(el);
    mutations.observe(el, { subtree: true, attributes: true, childList: true });
    schedule();
    return () => {
      resize.disconnect();
      mutations.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [root, local, project]);
  return report;
}
export function Inspector({
  v,
  draft,
  update,
  apply,
  library,
  report,
  busy,
  aiEnabled,
}: {
  v: Revision;
  draft: Draft;
  update: (d: Draft) => void;
  apply: (r: RequestInfo) => void;
  library: () => void;
  report: string[];
  busy: boolean;
  aiEnabled: boolean;
}) {
  const [choices, set] = useState<{ label: string; why: string; spec: Spec }[]>(
      [],
    ),
    [error, warn] = useState("");
  useEffect(() => {
    const c = new AbortController();
    fetch("/api/build", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "proposals", prompt: v.brief }),
      signal: c.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        set(await r.json());
      })
      .catch(() => {
        if (!c.signal.aborted) warn("设计方案读取失败");
      });
    return () => c.abort();
  }, [v.brief]);
  const current =
    previewConfig(v, draft) ||
    (aiEnabled && v.design.palette
      ? {
          palette: recolor(draft.palette || v.design.palette, draft.primary),
          compact: draft.compact ?? v.design.compact,
        }
      : undefined);
  const dirty = !!Object.keys(draft).length;
  const name = draft.label || "自定义样式";
  return (
    <div className="inspector">
      <div className="panel-heading">
        <b>设计方案</b>
        <Button variant="ghost" size="small" onClick={library}>
          <Palette />
          设计库
        </Button>
      </div>
      {error}
      {current && (
        <>
          <p className="sub">
            {v.config
              ? "选择方案即时预览，保存后生成新版本。"
              : "选择方案后发送给 AI 应用到当前代码。"}
          </p>
          <div className="choices">
            {choices.map(({ spec, label, why }) => (
              <button
                key={label}
                disabled={busy}
                aria-pressed={label === draft.label}
                onClick={() =>
                  update({
                    label,
                    selectedPalette: spec.paletteId,
                    compact: spec.compact,
                    font: spec.font,
                    typography: spec.typography,
                    palette: spec.palette,
                    primary: "",
                  })
                }
              >
                <div>
                  <b>{label}</b>
                  <span>
                    {[
                      spec.palette.primary,
                      spec.palette.accent,
                      spec.palette.bg,
                      spec.palette.text,
                    ].map((x, i) => (
                      <i key={i} style={{ background: x }} />
                    ))}
                  </span>
                </div>
                <small>{why}</small>
              </button>
            ))}
          </div>
          <label className="tune">
            主色
            <span>
              {current.palette.primary}
              <input
                aria-label="自定义主色"
                type="color"
                value={current.palette.primary}
                onChange={(e) => update({ ...draft, primary: e.target.value })}
              />
            </span>
          </label>
          <label className="tune">
            字体
            <select
              aria-label="标题字体"
              value={draft.font ?? v.design.font ?? "auto"}
              onChange={(e) =>
                update({
                  ...draft,
                  font: e.target.value,
                  typography: choices[0]?.spec.typography,
                })
              }
            >
              {Object.entries(fonts).map(([id, text]) => (
                <option key={id} value={id}>
                  {text}
                </option>
              ))}
            </select>
          </label>
          <div className="density">
            {["宽松", "紧凑"].map((x, i) => (
              <button
                key={x}
                aria-pressed={current.compact === !!i}
                onClick={() => update({ ...draft, compact: !!i })}
              >
                {x}
              </button>
            ))}
          </div>
          {dirty && (
            <div className="apply-row">
              <Button variant="ghost" onClick={() => update({})}>
                放弃
              </Button>
              <Button
                disabled={busy}
                onClick={() =>
                  apply({
                    prompt: "应用设计 · " + name,
                    mode: v.config ? "local" : "ai",
                    selectedPalette: draft.selectedPalette,
                    adjust: {
                      font: draft.font,
                      primary: draft.primary,
                      compact: draft.compact,
                    },
                  })
                }
              >
                <Check />
                {v.config ? "保存为新版本" : "交给 AI 应用"}
              </Button>
            </div>
          )}
          {v.config && report.length > 0 && (
            <div className="audit">
              <b>
                <ScanEye size={16} />
                当前画布实测
              </b>
              {report.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          )}
        </>
      )}
      <h4>已保存的设计 · V{v.number}</h4>
      {v.design.intent && (
        <p className="sub">
          {[
            v.design.intent.audience,
            v.design.intent.device,
            ...v.design.intent.needs,
          ].join(" · ")}
        </p>
      )}
      <DesignPanel spec={v.design} review={v.review} />
    </div>
  );
}
