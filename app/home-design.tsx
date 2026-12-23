import { memo, useEffect, useState } from "react";
import {
  Sparkles,
  ChevronRight,
  Timer,
  Wallet,
  PanelsTopLeft,
  MapPinned,
  CheckCheck,
  Images,
  Kanban,
  X,
} from "lucide-react";
import type { Spec } from "./design-panel";

const ideas = [
  {
    icon: Timer,
    name: "番茄时钟",
    text: "做一个专注时钟，支持 25 分钟倒计时、暂停和重置，展示今日专注时长。",
  },
  {
    icon: Wallet,
    name: "个人记账",
    text: "创建个人记账本，可以添加收支、按分类筛选，用图表展示月度支出。",
  },
  {
    icon: MapPinned,
    name: "旅行计划",
    text: "做一个旅行计划应用，按天安排行程，可以添加景点、交通和预算。",
  },
  {
    icon: PanelsTopLeft,
    name: "个人主页",
    text: "设计一个个人作品集，包含自我介绍、精选项目和联系方式，使用简洁的编辑式布局。",
  },
];
const offline = [
  ideas[1],
  { icon: Kanban, name: "项目看板", text: "项目看板，显示进度并增加搜索" },
  {
    icon: CheckCheck,
    name: "今日清单",
    text: "今日清单，紧凑布局，显示任务完成进度",
  },
  { icon: Images, name: "光影作品集", text: "光影作品集，支持分类和收藏" },
];

export const Silk = memo(function Silk() {
  return (
    <svg
      className="silk"
      aria-hidden="true"
      viewBox="0 0 1440 520"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id="silk-ink">
          <stop stopColor="#598aff" />
          <stop offset=".18" stopColor="#a477ff" />
          <stop offset=".36" stopColor="#cdc0ff" />
          <stop offset=".54" stopColor="#f5e9ff" />
          <stop offset=".74" stopColor="#9892ff" />
          <stop offset=".91" stopColor="#b568ff" />
          <stop offset="1" stopColor="#fc9dd8" />
        </linearGradient>
      </defs>
      <g fill="none" stroke="url(#silk-ink)" strokeWidth=".85">
        {Array.from({ length: 56 }, (_, i) => {
          const t = i / 55;
          return (
            <path
              key={i}
              opacity={0.18 + 0.36 * t}
              d={`M -20 ${124 + 208 * t} C 137 ${130 + 225 * t} 226 ${512 - 276 * t} 495 ${418 - 61 * t} S 940 ${420 + 60 * t} 1085 ${309 + 65 * t} C 1230 ${185 + 220 * t} 1284 ${91 + 253 * t} 1460 ${207 - 103 * t}`}
            />
          );
        })}
      </g>
    </svg>
  );
});

export function useMatch(prompt: string, selected?: number) {
  const [data, set] = useState<{ key: string; spec?: Spec }>();
  const key = JSON.stringify({
    mode: "design",
    prompt,
    selectedPalette: selected,
    preview: true,
  });
  useEffect(() => {
    if (!prompt.trim()) return;
    const ctl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/build", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: key,
          signal: ctl.signal,
        });
        if (!res.ok) throw Error();
        const spec = await res.json();
        if (!ctl.signal.aborted) set({ key, spec });
      } catch {
        if (!ctl.signal.aborted) set({ key });
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [key, prompt]);
  return data?.key === key ? data : undefined;
}
function Swatches({ spec }: { spec: Spec }) {
  const c = spec.palette;
  return (
    <span className="hues" aria-hidden="true">
      {[c.primary, c.accent, c.bg, c.text].map((color, i) => (
        <i key={i} style={{ background: color }} />
      ))}
    </span>
  );
}
export function DesignHint({
  local,
  match,
  selected,
  prompt,
  fill,
  open,
  clear,
}: {
  local: boolean;
  match: ReturnType<typeof useMatch>;
  selected: Spec | null;
  prompt: string;
  fill: (s: string) => void;
  open: () => void;
  clear: () => void;
}) {
  const spec = match?.spec || selected;
  return (
    <div className="recommend">
      {prompt.trim() || selected ? (
        <div className="match-row" aria-live="polite">
          <button type="button" onClick={open}>
            {spec ? (
              <>
                <Swatches spec={spec} />
                <span>
                  <b>
                    {selected ? "已选配色" : "推荐设计"} ·{" "}
                    {selected ? selected.name : spec.style}
                  </b>
                  <span>{match?.spec?.guide || "查看设计方案与配色详情"}</span>
                </span>
              </>
            ) : (
              <>
                <Sparkles size={16} />
                {match ? "暂时无法匹配，打开设计库" : "正在匹配设计方案…"}
              </>
            )}
            <ChevronRight size={16} />
          </button>
          {selected && (
            <button
              type="button"
              aria-label="恢复自动配色"
              title="恢复自动配色"
              onClick={clear}
            >
              <X size={16} />
            </button>
          )}
        </div>
      ) : (
        <div className="prompts" aria-label="需求灵感">
          {(local ? offline : ideas).map(({ icon: Icon, name, text }) => (
            <button type="button" key={name} onClick={() => fill(text)}>
              <Icon size={15} />
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
