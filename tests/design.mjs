import test from "node:test";
import assert from "node:assert/strict";
import { design, searchDesign, contrast } from "../lib/design.mjs";
import { run, reviewDesign } from "../lib/agent.mjs";
import { localBuild } from "../lib/local.mjs";
import { createArchive } from "../app/export.ts";
import { unzipSync, strFromU8 } from "fflate";
import ts from "typescript";
test("builder and bilingual product rules use vendor rows", () => {
  const s = design("低代码");
  assert.equal(s.palette.primary, "#7C3AED");
  assert.equal(s.style, "Bento Box Grid");
  assert.equal(s.typography.heading, "Plus Jakarta Sans");
  assert.equal(design("咖啡店").id, design("coffee shop").id);
  assert.equal(design("咖啡店").id, 63);
  assert.equal(design("记账").chart.type.includes("Bar"), true);
  assert.equal(contrast("#FFFFFF", "#000000"), 21);
});
test("all palette ids resolve; unknown palettes fall back", () => {
  for (let i = 1; i <= 194; i++) {
    const d = design("项目看板", { theme: "palette-" + i });
    assert.equal(d.paletteId, i);
    assert.ok(Number.isFinite(+d.contrast));
  }
  assert.equal(design("项目看板", { theme: "palette-999" }).paletteId, 21);
});
for (const [domain, query] of [
  ["ux", "keyboard"],
  ["chart", "trend"],
  ["typography", "Inter"],
  ["style", "glassmorphism"],
]) {
  test("search " + domain, () => assert.ok(searchDesign(domain, query).length));
}
for (const [prompt, kind] of [
  ["今日清单", "tasks"],
  ["项目看板", "board"],
  ["个人记账本", "money"],
  ["光影作品集", "gallery"],
]) {
  test("local build and zip " + kind, () => {
    const v = localBuild({ prompt });
    assert.equal(v.config.kind, kind);
    assert.deepEqual(v.review, []);
    assert.ok(+v.design.contrast >= 4.5);
    const zip = unzipSync(createArchive(v.files, v.design));
    assert.equal(JSON.parse(strFromU8(zip["design.json"])).id, v.design.id);
    assert.match(strFromU8(zip["index.tsx"]), /createRoot/);
    for (const [key, code] of Object.entries(v.files)) {
      assert.equal(strFromU8(zip[key.slice(1)]), code);
      if (key.endsWith(".tsx"))
        assert.deepEqual(
          ts.transpileModule(code, {
            fileName: key,
            reportDiagnostics: true,
            compilerOptions: {
              jsx: ts.JsxEmit.ReactJSX,
              target: ts.ScriptTarget.ES2022,
            },
          }).diagnostics,
          [],
        );
    }
  });
}
test("library palette survives renames; ids stay isolated", () => {
  const first = localBuild({ prompt: "记账本", selectedPalette: 63 });
  const next = localBuild({
    ...first.config,
    theme: first.design.theme,
    brief: "记账本",
    prompt: "标题改为蓝天",
  });
  assert.equal(next.config.title, "蓝天");
  assert.equal(next.design.paletteId, 63);
  assert.equal(next.design.id, 91);
  assert.equal(next.config.project, first.config.project);
  assert.notEqual(
    next.config.project,
    localBuild({ prompt: "记账本" }).config.project,
  );
  assert.throws(() => localBuild({ prompt: "咖啡店" }), /本地模式/);
  assert.throws(
    () =>
      localBuild({
        ...next.config,
        theme: next.design.theme,
        brief: "记账本",
        prompt: "接入支付",
      }),
    /本地模板/,
  );
});
test("agent receives design, calls tools and reports static warnings", async () => {
  const events = [];
  const calls = [
    ["search_design", { domain: "ux", query: "keyboard" }],
    [
      "write_file",
      { path: "/App.tsx", code: "export default function App(){return null}" },
    ],
    ["review_design", {}],
    ["finish", { summary: "OK" }],
  ];
  const result = await run(
    { prompt: "改标题", brief: "项目看板", selectedPalette: 63 },
    ({ input, tools }) => {
      assert.equal(JSON.parse(input[0].content).design.paletteId, 63);
      assert.ok(tools.some((t) => t.name === "search_design"));
      const [name, args] = calls.shift();
      if (name === "write_file") assert.match(input.at(-1).output, /Keyboard/);
      return {
        status: "completed",
        output: [
          {
            name,
            arguments: JSON.stringify(args),
            type: "function_call",
            call_id: name,
          },
        ],
      };
    },
    (e) => events.push(e),
  );
  assert.equal(result.design.id, 21);
  assert.deepEqual(result.review, reviewDesign(result.files, result.design));
  assert.equal(result.review.length, 3);
  assert.ok(events.find((e) => e.review));
});
