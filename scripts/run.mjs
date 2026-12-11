#!/usr/bin/env node
/** Runs a TypeScript script with the project's "@/…" path alias: node scripts/run.mjs scripts/x.ts [args] */
import { createJiti } from "jiti";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// Load .env, .env.local etc. the same way Next.js does (works on Windows, macOS and Linux).
const { loadEnvConfig } = (await import("@next/env")).default ?? (await import("@next/env"));
loadEnvConfig(root, false, { info: () => {}, error: console.error });
const jiti = createJiti(import.meta.url, { alias: { "@/": `${root}/` } });
const target = process.argv[2];
if (!target) {
  console.error("usage: node scripts/run.mjs <script.ts> [args]");
  process.exit(2);
}
process.argv.splice(1, 2, path.resolve(target));
await jiti.import(pathToFileURL(path.resolve(target)).href);
