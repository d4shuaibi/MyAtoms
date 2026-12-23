import { readFile } from "node:fs/promises";
import { design } from "../lib/design.mjs";
import { catalog } from "../lib/providers.mjs";
import Studio from "./studio";
import { connection } from "next/server";
export default async function Home() {
  await connection();
  const source = await readFile(process.cwd() + "/app/checklist.tsx", "utf8");
  return (
    <Studio
      demoSource={source}
      platform={design("低代码")}
      catalog={catalog()}
    />
  );
}
