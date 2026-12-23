import type { Project } from "../app/projects";
// Optional adapter. Provide an authenticated user session at call time.
// Client credentials and template business data never become part of the project record.
export function cloudStore(
  url: string,
  publicKey: string,
  session: () => Promise<string>,
  transport = fetch,
) {
  const origin = new URL(url);
  if (
    origin.protocol !== "https:" &&
    !["localhost", "127.0.0.1"].includes(origin.hostname)
  )
    throw Error("需要 HTTPS 地址");
  const path = origin.origin + "/rest/v1/myatoms_projects";
  async function send(query: string, method = "GET", body?: unknown) {
    const token = await session();
    if (!token || !publicKey) throw Error("缺少项目凭据或用户会话");
    const response = await transport(path + query, {
      method,
      headers: {
        apikey: publicKey,
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify(body),
      cache: "no-store",
      redirect: "error",
    });
    if (response.status === 409) throw Error("版本冲突，请先读取最新版本");
    if (!response.ok) throw Error("云存储请求失败 HTTP " + response.status);
    return response.json();
  }
  return {
    async loadProjects(): Promise<{ snapshot: Project; revision: number }[]> {
      return send("?select=snapshot,revision");
    },
    async saveProject(p: Project, revision = 0): Promise<number> {
      if (!Number.isSafeInteger(revision) || revision < 0)
        throw Error("版本号无效");
      const snapshot = {
        id: p.id,
        name: p.name,
        versions: p.versions,
        time: p.time,
        trash: !!p.trash,
        legacy: p.legacy,
        legacyKey: p.legacyKey,
      };
      const rows =
        revision === 0
          ? await send("", "POST", { project_id: p.id, snapshot })
          : await send(
              "?project_id=eq." +
                encodeURIComponent(p.id) +
                "&revision=eq." +
                revision,
              "PATCH",
              { snapshot, revision: revision + 1 },
            );
      if (rows.length !== 1) throw Error("版本冲突，请先读取最新版本");
      return rows[0].revision;
    },
  };
}
