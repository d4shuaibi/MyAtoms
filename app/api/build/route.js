import { localSteps } from "../../../lib/local.mjs";
import { design, proposals } from "../../../lib/design.mjs";
import { run } from "../../../lib/agent.mjs";
import { preferences } from "../../../lib/preferences.mjs";
import { resolveProvider, createCaller } from "../../../lib/providers.mjs";
export const maxDuration = 120;
let count = 0,
  start = Date.now();
export async function POST(req) {
  const { BUILD_TOKEN: token } = process.env;
  const fail = (error, status) => Response.json({ error }, { status });
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return fail("需要 JSON", 415);
  if (Number(req.headers.get("content-length")) > 440000)
    return fail("项目过大", 413);
  const raw = await req.text();
  if (raw.length > 110000) return fail("项目过大", 413);
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return fail("JSON 格式错误", 400);
  }
  if (
    !data ||
    typeof (data.brief ?? "") !== "string" ||
    typeof (data.title ?? "") !== "string" ||
    typeof (data.theme ?? "") !== "string"
  )
    return fail("项目参数错误", 400);
  if (
    typeof data.prompt !== "string" ||
    !data.prompt.trim() ||
    data.prompt.length > 3000
  )
    return fail("需求限 3000 字", 400);
  if (
    data.mode != null &&
    !["proposals", "design", "local", "ai"].includes(data.mode)
  )
    return fail("生成模式无效", 400);
  if (data.mode === "proposals") return Response.json(proposals(data.prompt));
  if (
    data.brief?.length > 3000 ||
    data.title?.length > 100 ||
    data.adjust === null ||
    data.previous === null ||
    (data.conversation &&
      (!Array.isArray(data.conversation) || data.conversation.length > 12))
  )
    return fail("上下文参数错误", 400);
  if (data.mode === "design")
    return Response.json(
      design(
        data.prompt,
        data.preview
          ? preferences({
              prompt: data.prompt,
              selectedPalette: data.selectedPalette,
            })
          : {},
      ),
    );
  if (data.mode === "local") {
    const iterator = localSteps(data);
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      pull(controller) {
        try {
          const { done, value } = iterator.next();
          controller.enqueue(
            encoder.encode(
              JSON.stringify(done ? { result: value } : value) + "\n",
            ),
          );
          if (done) controller.close();
        } catch (e) {
          controller.enqueue(
            encoder.encode(JSON.stringify({ error: e.message }) + "\n"),
          );
          controller.close();
        }
      },
      cancel() {
        iterator.return();
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "application/x-ndjson",
        "Cache-Control": "no-store",
      },
    });
  }
  const { config, error, status } = resolveProvider(data.provider);
  if (error) return fail(error, status);
  if (!token && process.env.NODE_ENV === "production")
    return fail("请配置 BUILD_TOKEN", 503);
  if (token && req.headers.get("authorization") !== "Bearer " + token)
    return fail("请检查访问码", 403);
  if (Date.now() - start > 3600000) {
    count = 0;
    start = Date.now();
  }
  if (++count > 30) return fail("本实例已达每小时限制", 429);
  const signal = AbortSignal.any([req.signal, AbortSignal.timeout(110000)]);
  let cancelled = false;
  const stop = new AbortController();
  const stream = new ReadableStream({
    cancel() {
      cancelled = true;
      stop.abort();
    },
    async start(controller) {
      const send = (obj) =>
        !cancelled &&
        controller.enqueue(
          new TextEncoder().encode(JSON.stringify(obj) + "\n"),
        );
      try {
        const result = await run(
          data,
          createCaller(config, AbortSignal.any([signal, stop.signal]), send),
          send,
        );
        send({
          result: { ...result, provider: config.id, model: config.model },
        });
      } catch (e) {
        send({
          error:
            e.name === "TimeoutError"
              ? "模型响应超时，请缩小本次修改范围后重试"
              : e.message,
        });
      } finally {
        if (!cancelled) controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson",
      "Cache-Control": "no-store",
    },
  });
}
