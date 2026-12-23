import test from "node:test";
import assert from "node:assert/strict";
import { catalog, resolveProvider, createCaller } from "../lib/providers.mjs";
import { run } from "../lib/agent.mjs";
const env = {
  DASHSCOPE_API_KEY: "key-qwen",
  QWEN_WORKSPACE_ID: "ws-example",
  DEEPSEEK_API_KEY: "key-deepseek",
  OPENAI_API_KEY: "key-openai",
};
test("only provider metadata is public; missing configuration never reroutes", () => {
  assert.deepEqual(catalog(env), {
    preferred: "qwen",
    providers: [
      { id: "qwen", model: "qwen3.6-plus", enabled: true },
      { id: "deepseek", model: "deepseek-v4-pro", enabled: true },
      { id: "openai", model: "gpt-5.4-mini", enabled: true },
    ],
  });
  assert.equal(resolveProvider(undefined, env).config.id, "qwen");
  assert.equal(
    resolveProvider(undefined, { DASHSCOPE_API_KEY: "test" }).config.url,
    "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions",
  );
  assert.equal(
    resolveProvider(undefined, { ...env, AI_PROVIDER: "deepseek" }).config.id,
    "deepseek",
  );
  assert.equal(
    resolveProvider(undefined, { OPENAI_API_KEY: "other" }).status,
    503,
  );
  assert.equal(
    resolveProvider("qwen", { ...env, QWEN_REGION: "other" }).status,
    503,
  );
  assert.equal(
    resolveProvider("qwen", { ...env, QWEN_WORKSPACE_ID: "a.example/" }).status,
    503,
  );
  for (const id of [null, {}, "constructor", "https://example.org"])
    assert.equal(resolveProvider(id, env).status, 400);
});
const tool = (id, name, args) => ({
  id,
  type: "function",
  function: {
    name,
    arguments: typeof args === "string" ? args : JSON.stringify(args),
  },
});
const reply = (...tool_calls) =>
  Response.json({
    choices: [
      {
        finish_reason: tool_calls.length ? "tool_calls" : "stop",
        message: { content: "", tool_calls },
      },
    ],
  });
for (const id of ["qwen", "deepseek"])
  test(
    id + " replays grouped calls, recovers and edits an existing project",
    async (t) => {
      const { config } = resolveProvider(id, env);
      let n = 0;
      t.mock.method(globalThis, "fetch", async (url, options) => {
        assert.equal(
          url,
          id === "qwen"
            ? "https://ws-example.cn-beijing.maas.aliyuncs.com/compatible-mode/v1/chat/completions"
            : "https://api.deepseek.com/chat/completions",
        );
        assert.equal(options.headers.Authorization, "Bearer key-" + id);
        const body = JSON.parse(options.body);
        assert.equal(body.model, config.model);
        assert.equal(body.tools[0].function.name, "search_design");
        assert.equal(body.tool_choice, "auto");
        if (id === "qwen") assert.equal(body.enable_thinking, false);
        else assert.equal(body.thinking.type, "disabled");
        const m = body.messages;
        assert.equal(
          JSON.parse(m[1].content).conversation[0].prompt,
          "初始需求",
        );
        switch (++n) {
          case 1:
            return reply();
          case 2:
            assert.match(m.at(-1).content, /Use tool/);
            return reply(
              tool("a", "search_design", { domain: "ux", query: "keyboard" }),
              tool("b", "edit_file", "{"),
            );
          case 3:
            assert.equal(m.at(-3).tool_calls.length, 2);
            assert.deepEqual(
              m.slice(-2).map((x) => x.tool_call_id),
              ["a", "b"],
            );
            assert.match(m.at(-1).content, /Invalid/);
            assert.equal(m.at(-3).tool_calls[1].function.arguments, "{}");
            return reply(
              tool("c", "edit_file", {
                path: "/App.tsx",
                before: "旧",
                after: "新",
              }),
              tool("d", "review_design", {}),
            );
          case 4:
            assert.equal(m.at(-2).content, "ok");
            return reply(tool("e", "finish", { summary: "更新标题" }));
          default:
            throw Error("unexpected round");
        }
      });
      const steps = [];
      const result = await run(
        {
          prompt: "改标题",
          conversation: [{ prompt: "初始需求" }],
          files: { "/App.tsx": "export default function App(){return '旧'}" },
        },
        createCaller(config, new AbortController().signal),
        (s) => steps.push(s),
      );
      assert.match(result.files["/App.tsx"], /新/);
      assert.equal(steps.filter((x) => x.toolError).length, 2);
      assert.ok(steps.some((x) => x.lookup));
    },
  );
test("upstream HTTP errors hide response and truncated output cannot commit", async (t) => {
  const { config } = resolveProvider("qwen", env);
  const call = createCaller(config, new AbortController().signal);
  const payload = { input: [], tools: [], instructions: "test" };
  const mock = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("private", { status: 401 }),
  );
  await assert.rejects(call(payload), {
    message: "qwen3.6-plus 请求失败 HTTP 401",
  });
  mock.mock.mockImplementation(async () =>
    Response.json({ choices: [{ finish_reason: "length", message: {} }] }),
  );
  await assert.rejects(call(payload), /生成中断/);
});
test("Qwen environment accepts the regional API base and refuses unrelated hosts", () => {
  const settings = {
    QWEN_API_KEY: "test",
    QWEN_MODEL: "qwen-plus",
    QWEN_BASE_URL: "https://dashscope.aliyuncs.com/compatible-mode/v1/",
  };
  const { config } = resolveProvider(undefined, settings);
  assert.equal(config.model, "qwen-plus");
  assert.equal(config.key, "test");
  assert.equal(config.url, settings.QWEN_BASE_URL + "chat/completions");
  assert.equal(
    resolveProvider(undefined, {
      ...settings,
      QWEN_BASE_URL: "https://example.org",
    }).status,
    503,
  );
});
const invoke = (name, args) => ({
  type: "function_call",
  call_id: name,
  name,
  arguments: JSON.stringify(args),
});
const finish = invoke("finish", { summary: "完成" });
const write = (path, code) => invoke("write_file", { path, code });
function simulate(rounds, events = []) {
  return run(
    { prompt: "计数器" },
    async (payload) => {
      const round = rounds.shift();
      assert.ok(round);
      return {
        status: "completed",
        output: typeof round === "function" ? round(payload) : round,
      };
    },
    (e) => events.push(e),
  );
}
test("relative paths normalize, duplicate writes converge and do not inflate events", async () => {
  const events = [];
  const result = await simulate(
    [
      [write("App.tsx", "v1")],
      [invoke("edit_file", { path: "./App.tsx", before: "v1", after: "v2" })],
      [write("App.tsx", "v2")],
      [write("/App.tsx", "v2")],
      (p) => {
        assert.deepEqual(
          p.tools.map((t) => t.name),
          ["finish"],
        );
        return [finish];
      },
    ],
    events,
  );
  assert.deepEqual(result.files, { "/App.tsx": "v2" });
  assert.equal(events.filter((e) => e.file).length, 2);
});
test("invalid paths cannot escape the project or override its entry", async () => {
  const events = [];
  const result = await simulate(
    [
      [write("../App.tsx", "bad"), write("index.tsx", "bad")],
      [write("App.tsx", "ok"), finish],
    ],
    events,
  );
  assert.deepEqual(result.files, { "/App.tsx": "ok" });
  assert.equal(events.filter((e) => e.toolError).length, 2);
});
test("a failed edit stays unresolved across writes to other files", async () => {
  const events = [];
  const result = await simulate(
    [
      [
        write("App.tsx", "app"),
        invoke("edit_file", {
          path: "view.tsx",
          before: "missing",
          after: "fix",
        }),
        write("theme.css", "p{}"),
        finish,
      ],
      [write("view.tsx", "fixed"), finish],
    ],
    events,
  );
  assert.ok(events.some((e) => e.toolError?.includes("Fix failed writes")));
  assert.equal(result.files["/view.tsx"], "fixed");
});
test("gateway retry budget is shared across rounds", async (t) => {
  const { config } = resolveProvider("deepseek", env);
  let requests = 0;
  const events = [];
  t.mock.method(globalThis, "fetch", async () =>
    ++requests === 2
      ? reply(tool("a", "review_design", {}))
      : new Response(null, { status: 503 }),
  );
  const call = createCaller(config, new AbortController().signal, (e) =>
    events.push(e),
  );
  const payload = { input: [], tools: [], instructions: "test" };
  assert.equal((await call(payload)).status, "completed");
  await assert.rejects(call(payload), /503/);
  assert.equal(requests, 3);
  assert.equal(events.length, 1);
});
test("plan and intermediate edits stream independently from saved metadata", async () => {
  const events = [];
  const result = await simulate(
    [
      [invoke("plan_tasks", { tasks: "1. 显示计数\n- 点击加一" })],
      [write("App.tsx", "初版")],
      [
        invoke("edit_file", { path: "App.tsx", before: "初版", after: "新版" }),
        finish,
      ],
    ],
    events,
  );
  const { readBuild } = await import("../lib/stream.mjs");
  const steps = [],
    updates = [];
  const payload = [...events, { result }]
    .map((e) => JSON.stringify(e))
    .join("\n");
  const saved = await readBuild(
    new Response(payload),
    new AbortController().signal,
    (step, code) => {
      steps.push(step);
      if (code !== undefined) updates.push([step.detail, code]);
    },
  );
  assert.equal(
    steps.find((s) => s.label === "任务计划").detail,
    "显示计数\n点击加一",
  );
  assert.deepEqual(updates, [
    ["/App.tsx", "初版"],
    ["/App.tsx", "新版"],
  ]);
  assert.equal(saved.files["/App.tsx"], "新版");
  assert.ok(!JSON.stringify(steps).includes("初版"));
});
