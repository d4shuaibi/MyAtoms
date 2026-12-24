import test from "node:test";
import assert from "node:assert/strict";
import {
  migrate,
  copyProject,
  ancestry,
  context,
  latest,
} from "../app/projects.ts";
import { cloudStore } from "../lib/cloud.ts";
import { localBuild } from "../lib/local.mjs";
import { proposals, contrast } from "../lib/design.mjs";
import { run } from "../lib/agent.mjs";
import { readBuild } from "../lib/stream.mjs";
import { POST } from "../app/api/build/route.js";
const signal = new AbortController().signal;
const call = (payload, handler = POST) =>
  handler(
    new Request("http://localhost/api/build", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  );
const input = { mode: "local", prompt: "创建一个移动端项目看板，显示进度" };
const first = localBuild(input);
const records = () =>
  migrate([
    { ...first, id: "a", prompt: "改标题", brief: input.prompt, time: 2 },
    { ...first, id: "a", prompt: input.prompt, time: 1 },
  ])[0];
test("migration, branches and copy isolation", () => {
  const p = records(),
    [base, two] = p.versions;
  const three = {
    ...two,
    key: "branch",
    number: 3,
    request: { prompt: "搜索" },
  };
  p.versions.push(three);
  assert.deepEqual(ancestry(p, three), [base, three]);
  assert.deepEqual(
    context(p, three).map((r) => r.user),
    [input.prompt, "搜索"],
  );
  const copy = copyProject(p);
  assert.notEqual(copy.id, p.id);
  assert.equal(latest(copy).config.project, copy.id);
  assert.ok(latest(copy).files["/App.tsx"].includes(copy.id));
  assert.equal(latest(copy).parent, undefined);
  assert.equal(latest(p).key, "branch");
});
test("real local route emits ordered steps, no model request", async () => {
  const events = [];
  const result = await readBuild(await call(input), signal, (e) =>
    events.push(e),
  );
  assert.deepEqual(
    events.map((e) => e.label),
    [
      "分析需求",
      "匹配设计系统",
      "写入文件",
      "写入文件",
      "写入文件",
      "静态检查",
    ],
  );
  assert.equal(result.design.intent.device, "移动优先");
  assert.equal(result.config.kind, "board");
  assert.equal((await call({ ...input, prompt: "" })).status, 400);
  await assert.rejects(
    readBuild(await call({ ...input, prompt: "咖啡馆" }), signal, () => {}),
    /本地模式/,
  );
});
test("design choices are different and persist across turns", async () => {
  const choices = proposals(input.prompt);
  assert.equal(new Set(choices.map((x) => x.spec.paletteId)).size, 3);
  const options = {
    ...input,
    brief: input.prompt,
    project: first.config.project,
    theme: first.design.theme,
    title: first.config.title,
  };
  const second = localBuild({
    ...options,
    prompt: "增加搜索，主色 #fafafa，紧凑布局",
    adjust: { font: "editorial" },
  });
  assert.ok(second.config.search);
  assert.ok(
    contrast(second.config.palette.primary, second.config.palette.onPrimary) >=
      4.5,
  );
  const v = localBuild({
    ...options,
    prompt: "标题改为紫色气球",
    theme: second.design.theme,
    compact: true,
    previous: { ...second.design, search: true },
  });
  assert.equal(v.config.title, "紫色气球");
  assert.equal(v.config.typography.heading, "Playfair Display");
  assert.equal(v.config.search, true);
  assert.equal(v.config.palette.primary, "#fafafa");
  assert.equal(v.config.compact, true);
  assert.equal(v.config.project, first.config.project);
});
test("UTF-8 split, last line, interruption and cancellation", async () => {
  const data = new TextEncoder().encode(
    '{"analysis":"测试"}\n' +
      JSON.stringify({ result: { files: { "/App.tsx": "ok" }, design: {} } }),
  );
  const stream = new ReadableStream({
    start(c) {
      for (const b of data) c.enqueue(Uint8Array.of(b));
      c.close();
    },
  });
  const steps = [];
  await readBuild(new Response(stream), signal, (x) => steps.push(x));
  assert.equal(steps[0].detail, "测试");
  await assert.rejects(
    readBuild(new Response(""), signal, () => {}),
    /中断/,
  );
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    readBuild(await call(input), controller.signal, () => {}),
    { name: "AbortError" },
  );
});
test("mock Agent recovers from edit failure and receives branch context", async () => {
  const history = context(records(), latest(records()));
  const events = [];
  const queue = [
    ["edit_file", { path: "/App.tsx", before: "none", after: "a" }],
    ["edit_file", { path: "/App.tsx", before: "old", after: "new" }],
    ["finish", { summary: "完成" }],
  ];
  const result = await run(
    {
      prompt: "修复",
      brief: "看板",
      files: { "/App.tsx": "old" },
      conversation: history,
      repair: true,
      theme: "sand",
    },
    async (payload) => {
      const content = JSON.parse(payload.input[0].content);
      assert.deepEqual(content.conversation, history);
      assert.equal(content.design.theme, "sand");
      const [name, args] = queue.shift();
      return {
        status: "completed",
        output: [
          {
            name,
            type: "function_call",
            call_id: "step" + queue.length,
            arguments: JSON.stringify(args),
          },
        ],
      };
    },
    (e) => events.push(e),
  );
  assert.equal(result.files["/App.tsx"], "new");
  assert.equal(events.filter((e) => e.round).length, 3);
  assert.ok(events.find((e) => e.toolError));
});
test("cloud adapter refuses stale writes, keeps session out of snapshot", async () => {
  const p = records();
  const db = cloudStore(
    "https://example.invalid",
    "public",
    async () => "session-token",
    async (url, opts) => {
      assert.ok(!opts.body.includes("session-token"));
      if (opts.method === "PATCH") {
        assert.match(url, /revision=eq.1/);
        return Response.json([]);
      }
      return Response.json([{ revision: 1 }]);
    },
  );
  assert.equal(await db.saveProject(p), 1);
  await assert.rejects(db.saveProject(p, 1), /冲突/);
});
async function withProvider(fake, task) {
  const { OPENAI_API_KEY, NODE_ENV } = process.env;
  const original = globalThis.fetch;
  try {
    process.env.OPENAI_API_KEY = "unit-test-only";
    process.env.NODE_ENV = "production";
    globalThis.fetch = fake;
    await task();
  } finally {
    globalThis.fetch = original;
    for (const [k, v] of Object.entries({ OPENAI_API_KEY, NODE_ENV })) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}
test("AI endpoint completes a mocked tool loop through streamed events", async () => {
  const queue = [
    ["search_design", { domain: "ux", query: "keyboard" }],
    [
      "write_file",
      { path: "/App.tsx", code: "export default function App(){return null}" },
    ],
    ["finish", { summary: "完成测试" }],
  ];
  await withProvider(
    async (url, opts) => {
      const payload = JSON.parse(opts.body);
      assert.equal(payload.store, false);
      const [name, args] = queue.shift();
      return Response.json({
        status: "completed",
        output: [
          {
            type: "function_call",
            name,
            call_id: name,
            arguments: JSON.stringify(args),
          },
        ],
      });
    },
    async () => {
      const steps = [];
      const res = await call({ ...input, mode: "ai", provider: "openai" });
      const result = await readBuild(res, signal, (s) => steps.push(s));
      assert.equal(result.summary, "完成测试");
      assert.ok(steps.find((s) => s.label === "检索设计库"));
      assert.ok(steps.at(-1).warning);
      assert.equal(queue.length, 0);
    },
  );
});
test("aborting the stream signals the pending provider request", async () => {
  let provider;
  await withProvider(
    (_, opts) =>
      new Promise((_, reject) => {
        provider = opts.signal;
        provider.addEventListener("abort", () => reject(provider.reason), {
          once: true,
        });
      }),
    async () => {
      const req = new AbortController();
      const res = await POST(
        new Request("http://localhost/api/build", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...input, mode: "ai", provider: "openai" }),
          signal: req.signal,
        }),
      );
      req.abort();
      assert.ok(provider.aborted);
      await assert.rejects(
        readBuild(res, req.signal, () => {}),
        { name: "AbortError" },
      );
    },
  );
});
test("homepage matches a travel planner even with a budget field", async () => {
  const preview = async (prompt) =>
    (await call({ mode: "design", preview: true, prompt })).json();
  const itinerary = await preview(
    "做一个旅行计划应用，按天安排行程，可以添加景点、交通和预算。",
  );
  assert.equal(itinerary.id, 156);
  assert.match(itinerary.guide, /行程/);
  assert.equal((await preview("旅行记账本，管理旅行计划预算")).id, 91);
  assert.equal((await preview("专注时钟")).id, 107);
});
test("homepage palette preview agrees with generated files and design settings", async () => {
  const request = {
    prompt: "个人记账本，紧凑布局，简洁字体",
    selectedPalette: 63,
  };
  const spec = await (
    await call({ ...request, mode: "design", preview: true })
  ).json();
  const result = localBuild(request);
  assert.equal(spec.id, 91);
  assert.equal(spec.paletteId, 63);
  assert.equal(spec.compact, true);
  assert.deepEqual(spec.palette, result.design.palette);
  assert.equal(spec.style, result.design.style);
  assert.equal(spec.font, result.design.font);
});

test("public AI builds share a 30-request hourly limit, independent of templates", async (t) => {
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  const { POST: build } = await import("../app/api/build/route.js?quota");
  const ai = { ...input, mode: "ai", provider: "openai" };
  let calls = 0;
  await withProvider(
    async () => {
      calls++;
      return new Response(null, { status: 400 });
    },
    async () => {
      async function accepted() {
        const res = await call(ai, build);
        assert.equal(res.status, 200);
        await res.text();
      }
      for (let i = 0; i < 30; i++) await accepted();
      now += 3599999;
      assert.equal((await call(ai, build)).status, 429);
      assert.equal(calls, 30);
      const local = await call(input, build);
      assert.equal(local.status, 200);
      await local.text();
      now++;
      await accepted();
      assert.equal(calls, 31);
    },
  );
});
