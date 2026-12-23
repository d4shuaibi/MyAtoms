"use client";
import { useEffect, useState, useRef, useMemo } from "react";
import {
  SandpackProvider,
  SandpackPreview,
  useSandpack,
} from "@codesandbox/sandpack-react";
import {
  Atom,
  ArrowUp,
  ArrowUpRight,
  Sparkles,
  ChevronRight,
  ArrowLeft,
  Smartphone,
  Monitor,
  KeyRound,
  Palette,
  Code2,
  Eye,
  Download,
  History,
  Layers3,
  ChevronDown,
  Plus,
  Square,
  MessageSquare,
  SlidersHorizontal,
  Maximize2,
  Minimize2,
  FolderOpen,
} from "lucide-react";
import { Button } from "../components/ui/button";
import Checklist from "./checklist";
import Prototype from "./templates/prototype";
import { Gallery } from "./gallery";
import { Silk, DesignHint, useMatch } from "./home-design";
import { DesignPanel, Library, type Spec } from "./design-panel";

import { lazy, Suspense } from "react";
import {
  context,
  copyProject,
  loadProjects,
  saveProjects,
  latest,
  type Project,
  type RequestInfo,
  type Attempt,
  type Revision,
  type Step,
} from "./projects";
import { Conversation, Pending } from "./conversation";
import { Inspector, useAudit, previewConfig, type Draft } from "./inspector";
import { Projects } from "./project-list";
import { readBuild } from "../lib/stream.mjs";
const SourceView = lazy(() => import("./source-view"));
const previewEntry = `import React from "react";
import {createRoot} from "react-dom/client";
import "./styles.css";
import App from "./App";
function Mounted(){
  React.useEffect(()=>{window.parent.postMessage({type:"myatoms-mounted"},"*")},[]);
  return <App/>;
}
createRoot(document.getElementById("root")!).render(<Mounted/>);`;

function AppPreview({
  files,
  repair,
}: {
  files: Revision["files"];
  repair: (s: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [timeout, setTimeoutFlag] = useState(false);
  const [attempt, restart] = useState(0);
  const sources = useMemo(
    () => ({ ...files, "/index.tsx": previewEntry }),
    [files],
  );
  useEffect(() => {
    const mounted = (event: MessageEvent) => {
      const frame = container.current?.querySelector("iframe");
      if (
        frame &&
        event.source === frame.contentWindow &&
        event.data?.type === "myatoms-mounted"
      )
        setReady(true);
    };
    window.addEventListener("message", mounted);
    const timer = window.setTimeout(() => setTimeoutFlag(true), 20000);
    return () => {
      window.removeEventListener("message", mounted);
      window.clearTimeout(timer);
    };
  }, [attempt]);
  return (
    <div ref={container} className={ready ? "preview-ready" : ""}>
      {!ready && timeout && (
        <div role="status" className="p-3 text-sm">
          预览加载较慢，请检查网络。
          <button
            className="underline"
            onClick={() => {
              setTimeoutFlag(false);
              restart((x) => x + 1);
            }}
          >
            重新加载预览
          </button>
        </div>
      )}
      <SandpackProvider
        key={attempt}
        template="react-ts"
        files={sources}
        options={{ activeFile: "/App.tsx", visibleFiles: Object.keys(files) }}
      >
        <CheckPreview repair={repair} />
        <SandpackPreview
          showOpenInCodeSandbox={false}
          style={{ height: "78vh" }}
        />
      </SandpackProvider>
    </div>
  );
}
function CheckPreview({ repair }: { repair: (s: string) => void }) {
  const { sandpack } = useSandpack(),
    error = sandpack.error?.message;
  const cb = useRef(repair);
  useEffect(() => {
    cb.current = repair;
  });
  useEffect(() => {
    if (error) {
      const t = setTimeout(() => cb.current(error), 1400);
      return () => clearTimeout(t);
    }
  }, [error]);
  return null;
}
export default function Studio({
  demoSource,
  platform,
  catalog,
}: {
  demoSource: string;
  platform: Spec;
  catalog: {
    preferred: string;
    providers: { id: string; model: string; enabled: boolean }[];
  };
}) {
  const [items, set] = useState<Project[]>([]),
    [active, activate] = useState(""),
    [revision, select] = useState(""),
    [projects, list] = useState(false);
  const [prompt, type] = useState(""),
    [busy, wait] = useState(false),
    [status, log] = useState(""),
    [storage, warn] = useState(""),
    [ready, loaded] = useState(false);
  const { providers, preferred } = catalog;
  const enabled = providers.some((p) => p.enabled);
  const initial = providers.some((p) => p.enabled && p.id === preferred)
    ? preferred
    : "local";
  const [choice, switchTo] = useState(initial);
  const mode: RequestInfo["mode"] = choice === "local" ? "local" : "ai";
  const currentModel = providers.find((p) => p.id === choice);
  const [library, browse] = useState(false),
    [selected, choose] = useState<Spec | null>(null);
  const [tab, panel] = useState("对话"),
    [mobile, resize] = useState(false),
    [code, show] = useState(false),
    [full, expand] = useState(false);
  const [draft, update] = useState<Draft>({}),
    [pending, track] = useState<Attempt>();
  const auth = useRef(""),
    auto = useRef(false),
    field = useRef<HTMLTextAreaElement>(null),
    canvas = useRef<HTMLDivElement>(null),
    controller = useRef<AbortController | null>(null);
  const project = items.find((p) => p.id === active);
  const v =
    project?.versions.find((x) => x.key === revision) ??
    (project && latest(project));
  const base = project?.versions.find((x) => x.key === v?.parent);
  const match = useMatch(
    v || projects || busy ? "" : prompt,
    selected?.paletteId,
  );
  const legacy =
    (project?.legacy && !v.parent) || v?.files["/App.tsx"] === demoSource;
  const config = v && previewConfig(v, draft);
  const report = useAudit(canvas, !!config && !code, config?.project);
  const job =
    pending ||
    (project?.attempt?.base === v?.key ? project?.attempt : undefined);
  useEffect(() => {
    let live = true;
    loadProjects()
      .then((data) => {
        if (live) set(data.sort((a, b) => b.time - a.time));
      })
      .catch(() => warn("无法读取本地项目，请检查浏览器存储权限。"))
      .finally(() => loaded(true));
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") expand(false);
    };
    window.addEventListener("keydown", escape);
    return () => {
      live = false;
      controller.current?.abort();
      window.removeEventListener("keydown", escape);
    };
  }, []);
  function commit(p: Project) {
    set((prev) =>
      [p, ...prev.filter((y) => y.id !== p.id)].sort((a, b) => b.time - a.time),
    );
    saveProjects([p]).catch(() => warn("本地保存失败，请及时下载源码。"));
  }
  function mutate(action: string, p: Project) {
    if (action === "重命名") {
      const name = window.prompt("项目名称", p.name)?.trim().slice(0, 60);
      if (name) commit({ ...p, name, time: Date.now() });
    } else if (action === "复制") {
      const copy = copyProject(p);
      if (p.legacy && copy.legacyKey) {
        try {
          const data = localStorage.getItem(
            p.legacyKey || "myatoms.checklist.v1",
          );
          if (data) localStorage.setItem(copy.legacyKey, data);
        } catch {
          warn("未能复制旧清单数据。");
        }
      } else if (latest(p).config) {
        try {
          const data = localStorage.getItem(
            "myatoms.data." + latest(p).config.project,
          );
          if (data) localStorage.setItem("myatoms.data." + copy.id, data);
        } catch {
          warn("未能复制模板数据，已复制源码。");
        }
      }
      commit(copy);
    } else commit({ ...p, trash: action === "删除", time: Date.now() });
  }
  function go(p?: Project, all = false, x = p && latest(p)) {
    if (busy) return;
    choose(null);
    auto.current = false;
    activate(p?.id || "");
    select(x?.key || "");
    list(all);
    type("");
    log("");
    track(undefined);
    show(false);
    update({});
    panel("对话");
    resize(false);
    expand(false);
    switchTo(
      x
        ? x.config
          ? "local"
          : x.provider || (p?.legacy ? preferred : "openai")
        : initial,
    );
    window.scrollTo(0, 0);
  }
  async function build(
    request = prompt,
    model: RequestInfo["mode"] = mode,
    repair = false,
    selectedPalette = selected?.paletteId,
  ) {
    return execute(
      { prompt: request, mode: model, repair, selectedPalette },
      v,
    );
  }
  async function execute(request: RequestInfo, from?: Revision) {
    if (controller.current || !ready) return;
    if (Object.keys(draft).length && !request.adjust && !request.repair) {
      changeTab("设计");
      log("请先保存或放弃当前设计预览。");
      return;
    }
    if (!request.prompt.trim()) {
      log("请描述需求或选择一个模板。");
      field.current?.focus();
      return;
    }
    const local = request.mode === "local";
    if (!local) {
      const id =
        request.repair && from
          ? from.provider || "openai"
          : request.provider || choice;
      const selectedModel = providers.find((p) => p.id === id);
      if (!selectedModel?.enabled) {
        log("该模型尚未配置，请在生成模式中选择可用模型。");
        return;
      }
      request = { ...request, provider: id, model: selectedModel.model };
    }
    const control = new AbortController();
    controller.current = control;
    const start = performance.now();
    const timeout = setTimeout(() => control.abort("timeout"), 115000);
    const steps: Step[] = [];
    const attempt = { request, base: from?.key };
    const changes: Record<string, string> = {};
    const refresh = () =>
      track({ ...attempt, steps: [...steps], changes: { ...changes } });
    wait(true);
    log("");
    panel("对话");
    refresh();
    const id = project?.id || crypto.randomUUID();
    const current = from?.config;
    try {
      const res = await fetch("/api/build", {
        method: "POST",
        signal: control.signal,
        headers: {
          "Content-Type": "application/json",
          ...(!local && auth.current
            ? { Authorization: "Bearer " + auth.current }
            : {}),
        },
        body: JSON.stringify({
          ...request,
          model: undefined,
          brief: from?.brief,
          files: local ? undefined : from?.files,
          conversation: !local && project ? context(project, from) : undefined,
          theme: from?.design.theme,
          compact: current?.compact ?? from?.design.compact,
          previous: {
            primary: from?.design.primary,
            font: from?.design.font,
            search: current?.search,
          },
          project: current?.project || v?.config?.project || id,
          title: current?.title,
        }),
      });
      const result = await readBuild(
        res,
        control.signal,
        (step: Step, content?: string) => {
          if (typeof content === "string") changes[step.detail] = content;
          steps.push(step);
          refresh();
        },
      );
      control.signal.throwIfAborted();
      if (!steps.some((x) => x.label === "静态检查") && result.review)
        steps.push({
          label: "静态检查",
          detail: result.review.join(" · ") || "未发现规则告警",
          warning: !!result.review.length,
        });
      const time = Date.now(),
        key = crypto.randomUUID();
      const next: Revision = {
        ...result,
        key,
        time,
        number: (project?.versions.length || 0) + 1,
        parent: from?.key,
        request,
        steps,
        brief: from?.brief || request.prompt,
        duration: Math.round(performance.now() - start),
      };
      commit({
        id,
        time,
        name: project?.name || next.config?.title || next.brief.slice(0, 50),
        versions: [...(project?.versions || []), next],
      });
      activate(id);
      select(key);
      show(false);
      update({});
      track(undefined);
      if (!request.repair) switchTo(local ? "local" : result.provider);
      choose(null);
      auto.current = !local && !request.repair;
      if (request.prompt === prompt || !project) type("");
      if (!project) window.scrollTo(0, 0);
    } catch (err) {
      const cancelled =
        control.signal.aborted && control.signal.reason !== "timeout";
      const error = cancelled
        ? "已停止，未写入新版本。"
        : control.signal.aborted
          ? "生成超时，请重试。"
          : err instanceof TypeError
            ? "网络连接失败，请检查服务后重试。"
            : err instanceof Error
              ? err.message
              : "请求失败，请重试";
      const failed = { ...attempt, steps, error, cancelled };
      track(failed);
      if (project) commit({ ...project, attempt: failed });
    } finally {
      clearTimeout(timeout);
      controller.current = null;
      wait(false);
    }
  }
  function retry() {
    if (job)
      execute(
        { ...job.request, provider: choice },
        project?.versions.find((x) => x.key === job.base),
      );
  }
  function changeTab(name: string) {
    panel(name);
    if (name === "设计") show(false);
  }
  const composer = (
    <div className="composer">
      <textarea
        ref={field}
        aria-label="应用需求"
        maxLength={3000}
        disabled={busy}
        value={prompt}
        onChange={(e) => type(e.target.value)}
        onKeyDown={(e) => {
          if (
            e.key === "Enter" &&
            !e.shiftKey &&
            !e.nativeEvent.isComposing &&
            e.keyCode !== 229
          ) {
            e.preventDefault();
            if (!e.repeat) build();
          }
        }}
        placeholder={
          v
            ? mode === "local"
              ? "继续修改，例如增加搜索、换成深色…"
              : "描述下一处修改…"
            : mode === "local"
              ? "描述记账本、看板、清单或作品集的需求…"
              : "描述想法，或选择下方的灵感…"
        }
      />
      <div className="composer-bottom">
        <div className="mode">
          <Layers3 size={16} />
          <select
            aria-label="生成模式"
            disabled={busy}
            value={choice}
            onChange={(e) => {
              switchTo(e.target.value);
              log("");
            }}
          >
            {(!v || v.config) && <option value="local">本地模板</option>}
            {providers.map((p) => (
              <option key={p.id} value={p.id} disabled={!p.enabled}>
                {p.id === "openai" ? "OpenAI · " : ""}
                {p.model}
                {!p.enabled ? " · 未配置" : ""}
              </option>
            ))}
          </select>
          <ChevronDown size={13} />
        </div>
        {!v && (
          <button
            className="design-link"
            type="button"
            onClick={() => browse(true)}
          >
            <Palette size={16} />
            {selected ? "换配色" : "设计库"}
          </button>
        )}
        <button
          className="send"
          aria-label={busy ? "停止生成" : "生成"}
          onClick={() => (busy ? controller.current?.abort() : build())}
          disabled={!ready}
        >
          {busy ? (
            <Square fill="currentColor" size={15} />
          ) : v ? (
            <ArrowUp />
          ) : (
            <>
              <span>开始生成</span>
              <ArrowUpRight size={19} />
            </>
          )}
        </button>
      </div>
    </div>
  );
  const colors = platform.palette;
  return (
    <div
      className={"studio" + (full ? " fullscreen" : "")}
      style={
        {
          "--brand": colors.primary,
          "--pink": colors.accent,
          "--wash": colors.bg,
          "--edge": colors.line,
          "--focus": colors.ring,
          "--on-brand": colors.onPrimary,
          "--home-card": colors.card,
          "--home-muted": colors.muted,
          "--ink": colors.text,
          "--type":
            '"' +
            platform.typography.heading +
            ' Variable","Noto Sans SC Variable","' +
            platform.typography.chinese +
            '","Microsoft YaHei",sans-serif',
        } as React.CSSProperties
      }
    >
      <header className={v ? "topbar project-bar" : "topbar"}>
        <button disabled={busy} className="brand" onClick={() => go(undefined)}>
          <span>
            <Atom size={23} />
          </span>
          MyAtoms
        </button>
        {v ? (
          <Button variant="ghost" disabled={busy} onClick={() => go(undefined)}>
            <ArrowLeft />
            工作台
          </Button>
        ) : (
          <nav>
            {["工作台", "我的项目"].map((x, i) => (
              <button
                key={i}
                disabled={busy}
                aria-current={projects === !!i}
                onClick={() => go(undefined, !!i)}
              >
                {x}
              </button>
            ))}
          </nav>
        )}
        <div className="ml-auto flex items-center gap-2">
          <span className="availability">
            <i />
            {v
              ? busy
                ? "正在生成"
                : v.config
                  ? "本地模板"
                  : v.model || "AI 工作台"
              : enabled
                ? "AI 已配置"
                : "本地模式"}
          </span>
          {enabled && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="访问码"
              onClick={() => {
                auth.current =
                  window.prompt("输入站点访问码（仅当前页面有效）") || "";
              }}
            >
              <KeyRound />
            </Button>
          )}
          {v && (
            <Button
              variant="outline"
              size="small"
              disabled={busy}
              onClick={() => browse(true)}
            >
              <Palette />
              设计库
            </Button>
          )}
        </div>
      </header>
      {storage && (
        <p className="storage" role="alert">
          {storage}
        </p>
      )}
      {library && (
        <Library
          platform={platform}
          seed={!v ? (match?.spec ?? selected ?? undefined) : undefined}
          initial={prompt}
          active={v?.design.paletteId || selected?.paletteId}
          apply={(spec) => {
            if (v) {
              build(
                "应用配色 · " + spec.name,
                v.config ? "local" : "ai",
                false,
                spec.paletteId,
              );
            } else choose(spec);
          }}
          close={() => browse(false)}
        />
      )}
      {!v ? (
        projects ? (
          <main className="wrap projects">
            <Projects
              items={items}
              manage
              go={go}
              busy={busy}
              mutate={mutate}
            />{" "}
          </main>
        ) : busy && pending ? (
          <main className="building">
            <header>
              <h2>正在创建应用</h2>
              <button onClick={() => controller.current?.abort()}>
                <Square size={12} fill="currentColor" />
                停止生成
              </button>
            </header>
            <Pending job={pending} busy retry={retry} />
          </main>
        ) : (
          <main className="home">
            <section className="hero">
              <Silk />
              <div className="hero-inner">
                <button className="design-badge" onClick={() => browse(true)}>
                  <Sparkles size={15} /> UI UX Pro Max <span>智能设计</span>
                  <ChevronRight size={14} />
                </button>
                <h1>
                  今天想做<span>什么应用</span>？
                </h1>
                <p>
                  {mode === "local"
                    ? "从四种本地模板开始，随时调整配色、布局和内容。"
                    : "用自然语言创建应用，边预览边修改。"}
                </p>
                {composer}
                <DesignHint
                  prompt={prompt}
                  selected={selected}
                  match={match}
                  local={mode === "local"}
                  fill={(s) => {
                    type(s);
                    log("");
                    field.current?.focus();
                  }}
                  open={() => browse(true)}
                  clear={() => choose(null)}
                />
                <div role="status">{status}</div>
                {pending && (
                  <div className="home-job">
                    <Pending job={pending} busy={busy} retry={retry} />
                  </div>
                )}
              </div>
            </section>
            <div className="wrap">
              <Gallery
                start={(x) => build(x, "local")}
                disabled={busy || !ready}
              />
              {items.some((p) => !p.trash) && (
                <section className="archive">
                  <div className="home-heading">
                    <h2>
                      <FolderOpen size={19} />
                      最近项目
                    </h2>
                    <button onClick={() => go(undefined, true)}>
                      查看全部 <ChevronRight size={15} />
                    </button>
                  </div>
                  <Projects items={items} go={go} busy={busy} mutate={mutate} />
                </section>
              )}
            </div>
          </main>
        )
      ) : (
        <main className="workspace">
          <aside>
            <div className="project-heading">
              <h2 title={project.name} className="truncate">
                {project.name}
              </h2>
              <span>V{v.number}</span>
            </div>
            <nav className="side-tabs">
              {[
                ["对话", MessageSquare],
                ["设计", SlidersHorizontal],
                ["历史", History],
              ].map(([name, Icon]: [string, any]) => (
                <button
                  key={name}
                  aria-pressed={tab === name}
                  onClick={() => changeTab(name)}
                >
                  <Icon size={15} />
                  {name}
                </button>
              ))}
            </nav>
            {tab === "对话" ? (
              <Conversation
                project={project}
                v={v}
                job={job}
                busy={busy}
                report={Object.keys(draft).length ? [] : report}
                select={(x) => go(project, false, x)}
                retry={retry}
                again={() =>
                  execute(
                    {
                      ...v.request,
                      provider: v.config ? undefined : choice,
                      regenerate: true,
                    },
                    !base && v.config ? v : base,
                  )
                }
                design={() => changeTab("设计")}
              />
            ) : tab === "设计" ? (
              <div className="feed">
                <Inspector
                  key={v.key}
                  v={v}
                  draft={draft}
                  report={report}
                  aiEnabled={!!currentModel?.enabled && !legacy}
                  update={(d) => {
                    update(d);
                    log("");
                    if (code) show(false);
                  }}
                  busy={busy}
                  apply={(r) => execute(r, v)}
                  library={() => browse(true)}
                />
              </div>
            ) : (
              <div className="feed versions">
                <p className="sub">
                  选择旧版查看或继续修改，已有版本都会保留。
                </p>
                {[...project.versions].reverse().map((x) => (
                  <button
                    key={x.key}
                    disabled={busy}
                    aria-current={v.key === x.key}
                    onClick={() => go(project, false, x)}
                  >
                    <b>V{x.number}</b>
                    <span>
                      {x.request.prompt}
                      <small>
                        {x.time
                          ? new Date(x.time).toLocaleString("zh-CN")
                          : "早期版本"}
                        {x.parent
                          ? " · 基于 V" +
                            project.versions.find((y) => y.key === x.parent)
                              ?.number
                          : ""}
                      </small>
                    </span>
                  </button>
                ))}
              </div>
            )}
            <div className="edit">
              {status && <div role="status">{status}</div>}
              {tab === "对话" && config && !busy && (
                <div className="suggest">
                  <button
                    onClick={() =>
                      build(config.search ? "移除搜索" : "增加搜索", "local")
                    }
                  >
                    {config.search ? "移除搜索" : "增加搜索"}
                  </button>
                  <button
                    onClick={() =>
                      build(config.compact ? "宽松" : "紧凑", "local")
                    }
                  >
                    {config.compact ? "宽松布局" : "紧凑布局"}
                  </button>
                  <button onClick={() => changeTab("设计")}>调整配色</button>
                </div>
              )}
              {Object.keys(draft).length > 0 && (
                <button
                  className="draft-note"
                  onClick={() => changeTab("设计")}
                >
                  当前试色未保存 · 进入设计面板保存
                </button>
              )}
              {composer}
            </div>
          </aside>
          <section className="stage">
            <div className="toolbar">
              <div className="switch">
                <button aria-pressed={!code} onClick={() => show(false)}>
                  <Eye />
                  预览
                </button>
                <button aria-pressed={code} onClick={() => show(true)}>
                  <Code2 />
                  源码
                </button>
              </div>
              {!code && (
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={mobile ? "桌面" : "手机"}
                  title={mobile ? "桌面" : "手机"}
                  onClick={() => resize(!mobile)}
                >
                  {mobile ? <Monitor /> : <Smartphone />}
                </Button>
              )}
              <Button
                size="icon"
                variant="ghost"
                aria-label={full ? "退出全屏" : "全屏预览"}
                title={full ? "退出全屏" : "全屏预览"}
                onClick={() => expand(!full)}
              >
                {full ? <Minimize2 /> : <Maximize2 />}
              </Button>
              <div className="stage-meta">
                <i className={busy ? "active" : ""} />
                {busy
                  ? "生成中 · 保留当前预览"
                  : code
                    ? "项目源码"
                    : mobile
                      ? "手机预览"
                      : "桌面预览"}
                <span>V{v.number}</span>
              </div>
              <Button
                variant="outline"
                size="small"
                className="ml-auto"
                title={
                  Object.keys(draft).length
                    ? "请先保存或放弃设计预览"
                    : "下载当前版本"
                }
                disabled={busy || !!Object.keys(draft).length}
                onClick={async () => {
                  try {
                    (await import("./export")).download(v.files, v.design);
                  } catch {
                    log("源码导出失败");
                  }
                }}
              >
                <Download />
                下载源码
              </Button>
            </div>
            <div
              ref={canvas}
              className={"canvas" + (mobile && !code ? " mobile" : "")}
            >
              {code ? (
                <Suspense fallback={<p className="p-5">载入源码…</p>}>
                  <SourceView key={v.key} v={v} base={base} />
                </Suspense>
              ) : config ? (
                <Prototype key={config.project} config={config} />
              ) : legacy ? (
                <Checklist storageKey={project.legacyKey} />
              ) : (
                <AppPreview
                  key={v.key}
                  files={v.files}
                  repair={(s) => {
                    if (auto.current && !busy) {
                      auto.current = false;
                      build("修复错误：" + s.slice(0, 1800), "ai", true);
                    } else if (!busy) log("预览错误 · " + s.slice(0, 200));
                  }}
                />
              )}
            </div>
          </section>
        </main>
      )}
    </div>
  );
}
