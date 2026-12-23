import { useEffect, useRef, useState } from "react";
import { RunPanel } from "./run-panel";
import {
  Atom,
  Check,
  TriangleAlert,
  LoaderCircle,
  RotateCcw,
  ChevronDown,
  ArrowUpRight,
  FileCode2,
  History,
  Clock3,
} from "lucide-react";
import {
  ancestry,
  type Attempt,
  type Revision,
  type Project,
  type Step,
} from "./projects";
function Trace({
  steps,
  open,
  running,
  duration,
}: {
  steps: Step[];
  open: boolean;
  running?: boolean;
  duration?: number;
}) {
  const [cursor, jump] = useState<number | null>(null);
  useEffect(() => {
    if (cursor === null) return;
    const t = setTimeout(
      () => jump(cursor >= steps.length ? null : cursor + 1),
      550,
    );
    return () => clearTimeout(t);
  }, [cursor, steps.length]);
  const [visible, show] = useState(open);
  useEffect(() => {
    show(open);
  }, [open]);
  if (!steps.length && !running) return null;
  const seen = cursor === null ? steps : steps.slice(0, cursor);
  const lines = seen;
  return (
    <div className="trace">
      <button
        className="trace-head"
        aria-expanded={visible}
        onClick={() => show(!visible)}
      >
        {running ? (
          <LoaderCircle className="animate-spin" size={15} />
        ) : (
          <Clock3 size={15} />
        )}
        执行记录 · {steps.length} 步
        {duration != null && (
          <small>
            {duration < 1000
              ? duration + " ms"
              : (duration / 1000).toFixed(1) + " s"}
          </small>
        )}
        <ChevronDown size={14} />
      </button>
      {visible && !running && steps.length > 0 && (
        <button
          className="replay"
          onClick={() => jump(cursor === null ? 1 : null)}
        >
          {cursor === null
            ? "回放执行记录"
            : "结束回放 · " + cursor + " / " + steps.length}
        </button>
      )}
      {visible && (
        <ol>
          {lines.map((s, i) => (
            <li
              key={i}
              className={
                s.warning
                  ? "warning"
                  : s.label === "写入文件"
                    ? "file-step"
                    : ""
              }
            >
              {s.warning ? (
                <TriangleAlert size={14} />
              ) : s.label === "写入文件" ? (
                <FileCode2 size={14} />
              ) : running &&
                i === lines.length - 1 &&
                s.label === "请求模型" ? (
                <LoaderCircle size={14} className="animate-spin" />
              ) : (
                <Check size={14} />
              )}
              <div>
                <b>{s.label}</b>
                <span>{s.detail}</span>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
export function Pending({
  job,
  base,
  retry,
  busy,
}: {
  job: Attempt;
  base?: Revision;
  retry: () => void;
  busy: boolean;
}) {
  return (
    <div className="turn">
      <p className="bubble">{job.request.prompt}</p>
      <div className="speaker">
        <Atom /> MyAtoms ·{" "}
        {job.request.mode === "ai"
          ? job.request.model || "AI 生成"
          : "本地模板"}
      </div>
      <RunPanel
        steps={job.steps}
        files={job.changes}
        base={base?.files}
        busy={busy}
        repair={job.request.repair}
      />
      <Trace steps={job.steps} open={false} running={busy} />
      {job.error && (
        <div className="fail" role="alert">
          {job.error}
          <button disabled={busy} onClick={retry}>
            <RotateCcw size={13} />
            {job.cancelled ? "重新开始" : "重试"}
          </button>
        </div>
      )}
    </div>
  );
}
function Answer({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const long = text.length > 145 || text.split("\n").length > 5;
  return (
    <div className="answer-block">
      <p className={"answer" + (long && !expanded ? " shortened" : "")}>
        {text}
      </p>
      {long && (
        <button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? "收起说明" : "展开完整说明"}
          <ChevronDown size={13} />
        </button>
      )}
    </div>
  );
}
export function Conversation({
  project,
  v,
  job,
  busy,
  select,
  retry,
  again,
  design,
  report,
}: {
  project: Project;
  v: Revision;
  job?: Attempt;
  busy: boolean;
  select: (x: Revision) => void;
  retry: () => void;
  again: () => void;
  design: () => void;
  report: string[];
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const feed = box.current;
    const turn = feed?.lastElementChild;
    if (!feed || !turn) return;
    if (job?.error) feed.scrollTop = feed.scrollHeight;
    else
      feed.scrollTop +=
        turn.getBoundingClientRect().top -
        feed.getBoundingClientRect().top -
        16;
  }, [
    v.key,
    !!job,
    job?.error,
    job?.steps.some((s) => s.label === "任务计划"),
  ]);
  const chain = ancestry(project, v);
  return (
    <div className="feed" ref={box} aria-label="项目对话">
      {chain.map((x, i) => (
        <div className="turn" key={x.key}>
          <p className="bubble">
            {x.request.repair ? "修复预览错误" : x.request.prompt}
          </p>
          <div className="speaker">
            <Atom /> MyAtoms{" "}
            <small>
              {x.request.mode === "local"
                ? "本地模板"
                : project.legacy
                  ? "内置示例"
                  : x.model || "AI 生成"}
            </small>
          </div>
          {v === x && !job && x.steps.length > 0 && (
            <RunPanel
              steps={x.steps}
              files={x.files}
              base={chain[i - 1]?.files}
              busy={false}
              finished
              repair={x.request.repair}
            />
          )}
          <Trace steps={x.steps} open={false} duration={x.duration} />
          <Answer text={x.summary} />
          {x === v && report.length > 0 && (
            <button className="rendered" onClick={design}>
              <Check size={14} />
              {report[0]}
              <ArrowUpRight size={14} />
            </button>
          )}
          <div className="turn-actions">
            <button disabled={busy} onClick={() => select(x)}>
              <History size={14} />V{x.number} ·{" "}
              {v === x ? "当前版本" : "查看版本"}
            </button>
            {v === x && !project.legacy && (
              <button disabled={busy} onClick={again}>
                <RotateCcw size={13} />
                重新生成
              </button>
            )}
          </div>
        </div>
      ))}
      {job && (
        <Pending
          job={job}
          base={project.versions.find((x) => x.key === job.base)}
          retry={retry}
          busy={busy}
        />
      )}
    </div>
  );
}
