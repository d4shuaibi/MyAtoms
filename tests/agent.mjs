import test from "node:test";
import assert from "node:assert/strict";
import { run, validate, design } from "../lib/agent.mjs";
const response = (name, args) => ({
  status: "completed",
  output: [
    {
      type: "function_call",
      name,
      arguments: JSON.stringify(args),
      call_id: name,
    },
  ],
});
test("design selection", () =>
  assert.equal(design("记账").product, "Personal Finance Tracker"));
test("deny path traversal", () =>
  assert.throws(() => validate({ "/../api.ts": "x" })));
test("write then edit without mutating prior version", async () => {
  const files = {};
  const queue = [
    response("write_file", { path: "/App.tsx", code: "one" }),
    response("edit_file", { path: "/App.tsx", before: "one", after: "two" }),
    response("finish", { summary: "done" }),
  ];
  const result = await run(
    { prompt: "test", files },
    () => queue.shift(),
    () => {},
  );
  assert.equal(result.files["/App.tsx"], "two");
  assert.deepEqual(files, {});
});
test("bounded retries", async () =>
  assert.rejects(
    run(
      { prompt: "test" },
      () => response("finish", {}),
      () => {},
    ),
    /超限/,
  ));
