// Bundles the demo store + assistant into one self-contained HTML page.
// A tiny module wrapper: each ES module becomes a function scope; exports are
// exposed through getters so `export let` bindings stay live.
// Usage: node demo-app/build.js [outFile]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const out = process.argv[2] || path.join(HERE, "dist", "index.html");
const MODULES = ["../src/search.js", "catalog.js", "art.js", "tools.js", "store.js", "brain.js", "i18n.js", "live.js", "assistant.js", "console.js"];

const key = (p) => path.basename(p, ".js");
function wrap(rel) {
  let src = fs.readFileSync(path.resolve(HERE, rel), "utf8");
  const names = [];
  src = src.replace(/^import \* as (\w+) from "([^"]+)";$/gm, (_, n, from) => `const ${n} = __M[${JSON.stringify(key(from))}];`);
  src = src.replace(/^import \{([^}]+)\} from "([^"]+)";$/gm, (_, list, from) => `const {${list.replace(/\s+as\s+/g, ": ")}} = __M[${JSON.stringify(key(from))}];`);
  src = src.replace(/^export \{([^}]+)\};?$/gm, (_, list) => { list.split(",").map((s) => s.trim()).filter(Boolean).forEach((n) => names.push(n)); return ""; });
  src = src.replace(/^export (async function|function|const|let|class) (\w+)/gm, (_, kw, n) => { names.push(n); return `${kw} ${n}`; });
  if (/^\s*(import|export)\s/m.test(src)) throw new Error(`unhandled import/export in ${rel}`);
  const getters = [...new Set(names)].map((n) => `get ${n}() { return ${n}; }`).join(", ");
  return `__M[${JSON.stringify(key(rel))}] = (() => {\n${src}\nreturn { ${getters} };\n})();`;
}

const js = `"use strict";\nconst __M = {};\n${MODULES.map(wrap).join("\n\n")}\n__M.console.mount();\n__M.store.boot();\n__M.assistant.mount();\n`;
const css = fs.readFileSync(path.join(HERE, "app.css"), "utf8") + "\n" + fs.readFileSync(path.join(HERE, "assistant.css"), "utf8");
const shell = fs.readFileSync(path.join(HERE, "shell.html"), "utf8");
const html = shell.replace("/*CSS*/", () => css).replace("/*JS*/", () => js.replace(/<\/script/gi, "<\\/script"));
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log(`built ${out} (${(html.length / 1024).toFixed(0)} KB)`);
