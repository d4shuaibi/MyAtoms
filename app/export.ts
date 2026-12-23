import { zipSync, strToU8 } from "fflate";
export function createArchive(files: Record<string, string>, design: unknown) {
  const entries: Record<string, Uint8Array> = {};
  for (const [name, text] of Object.entries(files)) {
    if (!/^\/[a-z][\w-]*\.(tsx?|css)$/i.test(name) || name === "/index.tsx")
      throw Error("文件名无效");
    entries[name.slice(1)] = strToU8(text);
  }
  entries["design.json"] = strToU8(JSON.stringify(design, null, 2));
  entries["index.html"] = strToU8(
    '<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MyAtoms</title><body style="margin:0"><div id="root"></div><script type="module" src="/index.tsx"></script></body></html>',
  );
  entries["index.tsx"] = strToU8(
    'import "@fontsource-variable/noto-sans-sc";import "@fontsource-variable/inter";import "@fontsource-variable/playfair-display";import "@fontsource-variable/plus-jakarta-sans";import React from "react";import {createRoot} from "react-dom/client";import App from "./App";createRoot(document.getElementById("root")!).render(<App/>);',
  );
  entries["vite.config.ts"] = strToU8(
    'import {defineConfig} from "vite";import react from "@vitejs/plugin-react";export default defineConfig({plugins:[react()]})',
  );
  entries["package.json"] = strToU8(
    JSON.stringify(
      {
        name: "myatoms-export",
        private: true,
        type: "module",
        scripts: { dev: "vite", build: "vite build" },
        dependencies: {
          "@fontsource-variable/inter": "^5",
          "@fontsource-variable/playfair-display": "^5",
          "@fontsource-variable/plus-jakarta-sans": "^5",
          "@fontsource-variable/noto-sans-sc": "^5",
          react: "^19.2.0",
          "react-dom": "^19.2.0",
        },
        devDependencies: {
          vite: "^7.2.0",
          "@vitejs/plugin-react": "^5.1.0",
          "@types/react": "^19",
          "@types/react-dom": "^19",
        },
      },
      null,
      2,
    ),
  );
  entries["README.md"] = strToU8(
    "# MyAtoms\n\nNode 22.12+。执行 npm install 和 npm run dev。设计依据见 design.json。浏览器数据不随代码导出。\n",
  );
  return zipSync(entries);
}
export function download(files: Record<string, string>, design: unknown) {
  const url = URL.createObjectURL(
    new Blob([new Uint8Array(createArchive(files, design))], {
      type: "application/zip",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "myatoms.zip";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
