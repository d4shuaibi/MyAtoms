import { useEffect, useMemo, useState } from "react";
import { diffLines } from "diff";
import {
  Check,
  ChevronRight,
  FileCode2,
  ListChecks,
  LoaderCircle,
  Timer,
  GitCompareArrows,
} from "lucide-react";
import type { Step } from "./projects";

type Files = Record<string, string>;
function Clock() {
  const [seconds, set] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const timer = setInterval(
      () => set(Math.floor((Date.now() - start) / 1000)),
      1000,
    );
    return () => clearInterval(timer);
  }, []);
  return (
    <span className="elapsed">
      <Timer size={13} />
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
    </span>
  );
}
function FileRow({
  path,
  old,
  code,
}: {
  path: string;
  old?: string;
  code: string;
}) {
  const parts = useMemo(
    () => diffLines(old ?? "", code, { timeout: 65, maxEditLength: 1800 }),
    [old, code],
  );
  const edits = parts?.filter((p) => p.added || p.removed);
  const added = edits?.reduce((n, p) => n + (p.added ? p.count : 0), 0);
  const removed = edits?.reduce((n, p) => n + (p.removed ? p.count : 0), 0);
  return (
    <details className="file-row">
      <summary>
        <FileCode2 size={15} />
        <b>{path.slice(1)}</b>
        <span>{old === undefined ? "新增" : "修改"}</span>
        {edits && (
          <>
            <em>+{added}</em>
            <em>−{removed}</em>
          </>
        )}
        <ChevronRight size={14} />
      </summary>
      <pre tabIndex={0} aria-label={path + " 代码变化"}>
        {edits
          ? edits.map((part, i) => (
              <code key={i} className={part.added ? "add" : "remove"}>
                {part.value
                  .replace(/\n$/, "")
                  .split("\n")
                  .map((line) => (part.added ? "+ " : "− ") + line)
                  .join("\n")}
              </code>
            ))
          : code}
      </pre>
    </details>
  );
}
export function RunPanel({
  steps,
  files,
  base,
  busy,
  finished,
  repair,
}: {
  steps: Step[];
  files?: Files;
  base?: Files;
  busy: boolean;
  finished?: boolean;
  repair?: boolean;
}) {
  const last = steps.at(-1);
  const tasks = steps.find((s) => s.label === "任务计划")?.detail.split("\n");
  const filesChanged = Object.entries(files ?? {}).filter(
    ([path, code]) => base?.[path] !== code,
  );
  const written = steps.some((s) => s.label === "写入文件");
  const checked =
    steps.map((s) => s.label).lastIndexOf("静态检查") >
    steps.map((s) => s.label).lastIndexOf("写入文件");
  const designed = steps.some((s) => s.label === "匹配设计系统");
  const index = finished
    ? 4
    : checked
      ? 3
      : written || tasks || steps.some((s) => s.label === "请求模型")
        ? 2
        : designed
          ? 1
          : 0;
  const labels = [
    "分析需求",
    "匹配设计",
    repair ? "修复错误" : base ? "修改代码" : "生成代码",
    "检查交付",
  ];
  const round = steps.filter((s) => s.label === "请求模型").at(-1);
  const status = last?.warning
    ? last.detail
    : last?.label === "写入文件"
      ? "已写入 " + last.detail
      : checked
        ? "正在整理交付结果"
        : last?.label === "任务计划"
          ? "计划已生成"
          : labels[index];
  if (!finished && !busy && !tasks && !steps.length) return null;
  return (
    <section
      className={"run-panel" + (!busy && !finished ? " interrupted" : "")}
    >
      <div className="run-heading">
        <ListChecks size={17} />
        <strong>
          {finished ? "生成完成" : busy ? "执行进度" : "执行中断"}
        </strong>
        {busy && <Clock />}
        {finished && <span>{filesChanged.length} 个文件变更</span>}
      </div>
      <ol className="run-phases" aria-label="执行阶段">
        {labels.map((label, i) => (
          <li
            key={label}
            className={i < index ? "passed" : i === index ? "now" : ""}
            aria-current={i === index ? "step" : undefined}
          >
            <span>
              {i < index ? (
                <Check size={12} />
              ) : i === index && busy ? (
                <LoaderCircle size={12} className="animate-spin" />
              ) : (
                i + 1
              )}
            </span>
            {label}
          </li>
        ))}
      </ol>
      {busy && (
        <div className="now-text" role="status">
          {status}
          {round && <span>{round.detail}</span>}
        </div>
      )}
      {tasks && (
        <details className="task-list" open={busy}>
          <summary>
            <ChevronRight size={14} />
            任务计划 · {tasks.length}
          </summary>
          <ul>
            {tasks.map((task, i) => (
              <li key={i}>{task}</li>
            ))}
          </ul>
        </details>
      )}
      {(busy || finished) && (
        <div className="changed-files">
          {busy && (
            <div className="changes-label">
              <GitCompareArrows size={14} />
              实时文件变化<span>{filesChanged.length}</span>
            </div>
          )}
          {filesChanged.length ? (
            filesChanged.map(([path, code]) => (
              <FileRow key={path} path={path} code={code} old={base?.[path]} />
            ))
          ) : busy ? (
            <div className="waiting">等待首次文件写入</div>
          ) : null}
        </div>
      )}
    </section>
  );
}
