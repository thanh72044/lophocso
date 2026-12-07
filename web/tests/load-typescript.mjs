import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";

// Chạy đúng nguồn TS/TSX với TypeScript đã có, không thêm test framework.
const cache = new Map();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export function loadTypeScript(relativePath) {
  let filename = path.resolve(root, relativePath);
  if (!path.extname(filename)) filename += fs.existsSync(`${filename}.ts`) ? ".ts" : ".tsx";
  if (cache.has(filename)) return cache.get(filename).exports;
  const source = fs.readFileSync(filename, "utf8");
  const { outputText } = ts.transpileModule(source, {
    fileName: filename,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  });
  const mod = { exports: {} };
  cache.set(filename, mod);
  const nodeRequire = createRequire(filename);
  const localRequire = (id) => {
    if (id.startsWith("@/")) return loadTypeScript(path.join(root, "src", id.slice(2)));
    if (id.startsWith(".")) return loadTypeScript(path.resolve(path.dirname(filename), id));
    return nodeRequire(id);
  };
  const execute = new vm.Script(`(function(exports, require, module, __filename, __dirname) {\n${outputText}\n})`, { filename }).runInThisContext();
  execute(mod.exports, localRequire, mod, filename, path.dirname(filename));
  return mod.exports;
}