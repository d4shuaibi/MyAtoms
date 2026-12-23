import { ArrowUpRight, Check, Plus, LayoutGrid } from "lucide-react";
export const examples = [
  ["个人记账本", "收支统计 · 分类筛选", "money"],
  ["项目看板", "任务分栏 · 进度追踪", "board"],
  ["今日清单", "待办管理 · 完成进度", "tasks"],
  ["光影作品集", "系列画廊 · 作品收藏", "gallery"],
];
export function Artwork({ kind }: { kind: string }) {
  return (
    <div className={"artwork " + kind} aria-hidden="true">
      {kind === "money" ? (
        <div className="mini wallet">
          <small>总资产</small>
          <b>
            ¥ 28,650<span>.00</span>
          </b>
          <svg viewBox="0 0 240 60" preserveAspectRatio="none">
            <defs>
              <linearGradient id="fill" x1="0" x2="0" y1="0" y2="1">
                <stop stopColor="#6de7c2" stopOpacity=".45" />
                <stop offset="1" stopColor="#6de7c2" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M0 46 Q10 43 20 46 T44 37 T70 31 T103 30 T127 19 T156 24 T183 12 T210 14 T240 3 V60 H0Z"
              fill="url(#fill)"
            />
            <path
              d="M0 46 Q10 43 20 46 T44 37 T70 31 T103 30 T127 19 T156 24 T183 12 T210 14 T240 3"
              stroke="#67ecc7"
              fill="none"
              strokeWidth="2"
            />
          </svg>
        </div>
      ) : kind === "board" ? (
        <div className="mini kanban">
          {["待开始", "进行中", "已完成"].map((x, i) => (
            <div key={x}>
              <b>{x}</b>
              {[0, 1].map((j) => (
                <div key={j}>
                  <i />
                  <em />
                  <em />
                  <span>{["A", "M", "S"][i]}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : kind === "tasks" ? (
        <div className="mini todo">
          <b>
            Today <Plus size={13} />
          </b>
          {["整理设计灵感", "完成产品原型", "和团队同步进度"].map((t, i) => (
            <div key={i}>
              <i>{!i && <Check size={10} />}</i>
              {t}
            </div>
          ))}
        </div>
      ) : (
        <div className="mini photos">
          <b>
            Still Light <span>01 — 06</span>
          </b>
          <div className="flex gap-1">
            <i />
            <i />
            <i />
          </div>
        </div>
      )}
    </div>
  );
}
export function Gallery({
  start,
  disabled,
}: {
  start: (name: string) => void;
  disabled: boolean;
}) {
  return (
    <section className="examples">
      <div className="home-heading mb-4">
        <h2>
          <LayoutGrid size={19} />
          从模板开始
        </h2>
        <small>一键创建 · 无需密钥</small>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-5">
        {examples.map(([name, sub, kind]) => (
          <button
            key={kind}
            disabled={disabled}
            onClick={() => start(name)}
            className="example"
          >
            <Artwork kind={kind} />
            <div className="caption">
              <b>{name}</b>
              <ArrowUpRight size={17} />
              <small>{sub}</small>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
