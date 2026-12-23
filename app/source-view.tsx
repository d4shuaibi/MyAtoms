import { useMemo, useState } from "react";
import { diffLines } from "diff";
import hljs from "highlight.js/lib/core";
import ts from "highlight.js/lib/languages/typescript";
import css from "highlight.js/lib/languages/css";
import "highlight.js/styles/github-dark.css";
import { Copy, FileCode2, FolderOpen } from "lucide-react";
import type { Revision } from "./projects";
hljs.registerLanguage("typescript", ts);
hljs.registerLanguage("css", css);
export default function SourceView({
  v,
  base,
}: {
  v: Revision;
  base?: Revision;
}) {
  const [name, pick] = useState("/App.tsx"),
    [changes, toggle] = useState(false),
    [notice, notify] = useState("");
  const files = Array.from(
    new Set([...Object.keys(v.files), ...Object.keys(base?.files || {})]),
  );
  const current = v.files[name] || "",
    old = base?.files[name] || "";
  const html = useMemo(
    () =>
      hljs.highlight(current, {
        language: name.endsWith(".css") ? "css" : "typescript",
        ignoreIllegals: true,
      }).value,
    [current, name],
  );
  const diff = useMemo(
    () =>
      changes
        ? diffLines(old, current, { timeout: 200, maxEditLength: 1500 })
        : [],
    [changes, old, current],
  );
  return (
    <div className="source-view">
      <nav>
        <b>
          <FolderOpen size={15} />
          文件
        </b>
        {files.map((f) => (
          <button
            key={f}
            aria-pressed={name === f}
            onClick={() => {
              pick(f);
              notify("");
            }}
          >
            <FileCode2 size={14} />
            {f.slice(1)}
            {base && base.files[f] !== v.files[f] && (
              <em>
                {v.files[f] === undefined
                  ? "D"
                  : base.files[f] === undefined
                    ? "A"
                    : "M"}
              </em>
            )}
          </button>
        ))}
      </nav>
      <section>
        <header>
          <button aria-pressed={!changes} onClick={() => toggle(false)}>
            源码
          </button>
          {base && (
            <button aria-pressed={changes} onClick={() => toggle(true)}>
              对比 V{base.number}
            </button>
          )}
          <button
            className="ml-auto"
            disabled={!current}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(current);
                notify("已复制");
              } catch {
                notify("复制失败");
              }
            }}
          >
            <Copy size={14} />
            {notice || "复制"}
          </button>
        </header>
        {changes ? (
          <pre>
            {!diff
              ? "差异过大，请分别查看源码"
              : old === current
                ? "该文件与上一版相同"
                : diff.map((part, i) => (
                    <span
                      className={
                        part.added ? "added" : part.removed ? "removed" : ""
                      }
                      key={i}
                    >
                      {part.value.replace(
                        /^(.+)/gm,
                        (line) =>
                          (part.added ? "+ " : part.removed ? "- " : "  ") +
                          line,
                      )}
                    </span>
                  ))}
          </pre>
        ) : (
          <pre>
            {/* highlight.js escapes source before rendering markup. */}
            <code dangerouslySetInnerHTML={{ __html: html }} />
          </pre>
        )}
      </section>
    </div>
  );
}
