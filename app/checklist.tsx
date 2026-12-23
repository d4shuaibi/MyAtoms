import React, { useEffect, useState } from "react";

type Task = { title: string; done: boolean };

export default function Checklist({
  storageKey = "myatoms.checklist.v1",
}: { storageKey?: string } = {}) {
  const [tasks, setTasks] = useState<Task[]>([
    { title: "整理灵感", done: true },
    { title: "制作第一版原型", done: false },
    { title: "邀请朋友试用", done: false },
  ]);
  const [warning, setWarning] = useState("");
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      const list = JSON.parse(raw);
      if (
        !Array.isArray(list) ||
        !list.every(
          (t) => typeof t?.title === "string" && typeof t.done === "boolean",
        )
      )
        throw Error();
      setTasks(list);
    } catch {
      setWarning("无法读取本地清单");
    }
  }, [storageKey]);
  function save(next: Task[]) {
    setTasks(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setWarning("");
    } catch {
      setWarning("本次修改仅在当前页面有效");
    }
  }
  const done = tasks.filter((t) => t.done).length;
  return (
    <div
      style={{
        padding: "12% 6%",
        maxWidth: 540,
        margin: "auto",
        fontFamily: "system-ui",
        color: "#25233b",
      }}
    >
      <div style={{ color: "#5046ce", fontWeight: 600 }}>
        TODAY　/　已完成 {done} · 共 {tasks.length} 项
      </div>
      <h2 style={{ fontSize: 32, margin: "10px 0 20px" }}>今日清单</h2>
      <form
        style={{ display: "flex", gap: 8, marginBottom: 20 }}
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const title = String(new FormData(form).get("task")).trim();
          if (!title) return;
          save([...tasks, { title, done: false }]);
          form.reset();
        }}
      >
        <input
          name="task"
          aria-label="下一件事"
          placeholder="下一件事"
          maxLength={100}
          style={{
            flex: 1,
            minWidth: 0,
            padding: 12,
            border: "1px solid #dedfed",
            borderRadius: 10,
            font: "inherit",
          }}
        />
        <button
          style={{
            background: "#5046ce",
            color: "white",
            padding: "10px 18px",
            border: 0,
            borderRadius: 10,
            cursor: "pointer",
          }}
        >
          添加
        </button>
      </form>
      {tasks.length === 0 && <p>清单已清空，添加一件新任务吧。</p>}
      {tasks.map((t, i) => (
        <div
          key={i}
          style={{
            display: "flex",
            alignItems: "center",
            borderBottom: "1px solid #eee",
            padding: "12px 0",
          }}
        >
          <label
            style={{
              display: "flex",
              gap: 10,
              flex: 1,
              overflowWrap: "anywhere",
              cursor: "pointer",
              color: t.done ? "#747388" : "inherit",
              textDecoration: t.done ? "line-through" : "none",
            }}
          >
            <input
              type="checkbox"
              checked={t.done}
              style={{ accentColor: "#5046ce", width: 18, height: 18 }}
              onChange={() =>
                save(
                  tasks.map((x, j) => (j === i ? { ...x, done: !x.done } : x)),
                )
              }
            />
            {t.title}
          </label>
          <button
            aria-label={"删除" + t.title}
            style={{
              border: 0,
              background: "transparent",
              color: "#676579",
              cursor: "pointer",
              padding: 10,
            }}
            onClick={() => save(tasks.filter((_, j) => j !== i))}
          >
            删除
          </button>
        </div>
      ))}
      <p role="status">{warning}</p>
    </div>
  );
}
