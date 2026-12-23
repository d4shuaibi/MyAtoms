import type { Spec } from "./design-panel";
import type Prototype from "./templates/prototype";
export type Options = {
  primary?: string;
  compact?: boolean;
  font?: string;
  search?: boolean;
};
export type RequestInfo = {
  prompt: string;
  mode: "local" | "ai";
  provider?: string;
  model?: string;
  adjust?: Options;
  selectedPalette?: number;
  repair?: boolean;
  regenerate?: boolean;
};
export type Step = { label: string; detail: string; warning?: boolean };
export type Revision = {
  key: string;
  parent?: string;
  number: number;
  time: number;
  request: RequestInfo;
  provider?: string;
  model?: string;
  brief: string;
  summary: string;
  files: Record<string, string>;
  design: Spec;
  review?: string[];
  config?: React.ComponentProps<typeof Prototype>["config"];
  steps: Step[];
  duration?: number;
};
export type Attempt = {
  changes?: Record<string, string>;
  request: RequestInfo;
  steps: Step[];
  error?: string;
  cancelled?: boolean;
  base?: string;
};
export type Project = {
  id: string;
  name: string;
  time: number;
  versions: Revision[];
  trash?: boolean;
  legacy?: boolean;
  legacyKey?: string;
  attempt?: Attempt;
};
export const latest = (p: Project) => p.versions.at(-1);
export function ancestry(p: Project, v?: Revision) {
  const map = new Map(p.versions.map((x) => [x.key, x]));
  const result: Revision[] = [];
  while (v && map.has(v.key)) {
    result.unshift(v);
    map.delete(v.key);
    v = map.get(v.parent);
  }
  return result;
}
export function context(p: Project, v?: Revision) {
  return ancestry(p, v)
    .slice(-10)
    .map((x) => ({
      user: x.request.prompt.slice(0, 600),
      assistant: x.summary.slice(0, 400),
    }));
}
export function migrate(raw: any[]) {
  const map = new Map<string, Project>();
  for (const x of [...raw].reverse()) {
    if (!x?.files?.["/App.tsx"] || !x.design || !x.prompt) continue;
    const id = x.id || crypto.randomUUID();
    const p: Project = map.get(id) || {
      id,
      time: 0,
      name: "",
      versions: [],
      legacy: !x.id && x.files["/App.tsx"].includes("myatoms.checklist.v1"),
    };
    p.name = x.config?.title || x.brief || x.prompt;
    p.time = x.time || 0;
    p.versions.push({
      key: crypto.randomUUID(),
      number: p.versions.length + 1,
      parent: latest(p)?.key,
      time: p.time,
      request: { prompt: x.prompt, mode: x.config ? "local" : "ai" },
      brief: x.brief || x.prompt,
      files: x.files,
      config: x.config,
      design: x.design,
      summary: x.summary,
      review: x.review,
      steps: [],
    });
    map.set(id, p);
  }
  return [...map.values()];
}
export function copyProject(p: Project): Project {
  const id = crypto.randomUUID();
  const v = latest(p);
  const config = v.config ? { ...v.config, project: id } : undefined;
  const files = { ...v.files };
  if (config)
    files["/App.tsx"] = files["/App.tsx"].replaceAll(v.config.project, id);
  const time = Date.now();
  const legacyKey = p.legacy ? "myatoms.checklist." + id : undefined;
  if (legacyKey)
    files["/App.tsx"] = files["/App.tsx"].replaceAll(
      p.legacyKey || "myatoms.checklist.v1",
      legacyKey,
    );
  return {
    id,
    time,
    name: p.name + " · 副本",
    legacy: p.legacy,
    legacyKey,
    versions: [
      {
        ...v,
        config,
        files,
        time,
        key: crypto.randomUUID(),
        number: 1,
        parent: undefined,
        steps: [],
        duration: undefined,
        summary: "已复制当前版本的代码与设计。",
      },
    ],
  };
}
let connection: Promise<IDBDatabase>;
function database() {
  return (connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("myatoms.studio", 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("projects", { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}
export async function saveProjects(projects: Project[]) {
  const db = await database();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction("projects", "readwrite");
    for (const p of projects) tx.objectStore("projects").put(p);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}
let migration: Promise<Project[]> | undefined;
export function loadProjects() {
  if (!migration)
    migration = readProjects().finally(() => {
      migration = undefined;
    });
  return migration;
}
async function readProjects() {
  const db = await database();
  const result = await new Promise<Project[]>((resolve, reject) => {
    const req = db.transaction("projects").objectStore("projects").getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  if (result.length) return result;
  const raw = JSON.parse(localStorage.getItem("myatoms.versions") || "[]");
  const projects = migrate(Array.isArray(raw) ? raw : []);
  if (projects.length) await saveProjects(projects);
  return projects;
}
