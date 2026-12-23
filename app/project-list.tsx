import { useState } from "react";
import { Search, Trash2, Copy, PenLine, Undo2, Plus } from "lucide-react";
import { Button } from "../components/ui/button";
import { latest, type Project } from "./projects";
export function Projects({
  items,
  manage = false,
  go,
  mutate,
  busy,
}: {
  items: Project[];
  manage?: boolean;
  go: (p?: Project) => void;
  mutate: (action: string, p: Project) => void;
  busy: boolean;
}) {
  const [query, set] = useState(""),
    [trash, bin] = useState(false);
  const filtered = items
    .filter(
      (p) =>
        !!p.trash === trash &&
        p.name.toLowerCase().includes(query.trim().toLowerCase()),
    )
    .slice(0, manage ? undefined : 5);
  return (
    <>
      {manage && (
        <>
          <div className="flex justify-between items-center">
            <h2>{trash ? "回收站" : "我的项目"}</h2>
            <Button onClick={() => go()}>
              <Plus />
              新建项目
            </Button>
          </div>
          <div className="project-tools">
            <label>
              <Search size={16} />
              <input
                aria-label="搜索项目"
                value={query}
                placeholder="搜索项目"
                onChange={(e) => set(e.target.value)}
              />
            </label>
            <Button
              variant="outline"
              onClick={() => {
                bin(!trash);
                set("");
              }}
            >
              {trash ? <Undo2 /> : <Trash2 />}
              {trash ? "返回项目" : "回收站"}
            </Button>
          </div>
        </>
      )}
      <div className="recent">
        {filtered.map((p) => (
          <div className="project-line" key={p.id}>
            <button
              className="project-open"
              disabled={busy || trash}
              onClick={() => go(p)}
            >
              <span
                className="dot"
                style={{ background: latest(p).design.accent }}
              />
              <span className="truncate">{p.name}</span>
              <small>
                {p.versions.length} 版 ·{" "}
                {p.time ? new Date(p.time).toLocaleDateString("zh-CN") : "早期"}
              </small>
            </button>
            {manage &&
              (trash ? (
                <button className="restore" onClick={() => mutate("恢复", p)}>
                  恢复
                </button>
              ) : (
                <div className="ops">
                  {[
                    ["重命名", PenLine],
                    ["复制", Copy],
                    ["删除", Trash2],
                  ].map(([action, Icon]: [string, any]) => (
                    <button
                      key={action}
                      disabled={busy}
                      title={action}
                      aria-label={action + p.name}
                      onClick={() => mutate(action, p)}
                    >
                      <Icon size={16} />
                    </button>
                  ))}
                </div>
              ))}
          </div>
        ))}
        {!filtered.length && (
          <p>
            {query
              ? "没有匹配的项目"
              : trash
                ? "回收站为空"
                : "创建项目后会保存在当前浏览器。"}
          </p>
        )}
      </div>
    </>
  );
}
