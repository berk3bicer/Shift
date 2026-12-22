// Testler ek paket olmadan çalışsın: Node'un kendi test aracı + projede zaten bulunan TypeScript.
// Bu dosya .ts dosyalarını çevirir ve "@/lib/x", "./x" gibi uzantısız yolları çözer.
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const root = new URL("../", import.meta.url);

registerHooks({
  resolve(specifier, context, next) {
    const base = specifier.startsWith("@/")
      ? new URL(specifier.slice(2), root)
      : /^\.\.?\//.test(specifier) && context.parentURL
        ? new URL(specifier, context.parentURL)
        : null;
    if (base && existsSync(`${fileURLToPath(base)}.ts`)) {
      return next(pathToFileURL(`${fileURLToPath(base)}.ts`).href, context);
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (!url.endsWith(".ts") || url.includes("/node_modules/")) return next(url, context);
    const { outputText } = ts.transpileModule(readFileSync(fileURLToPath(url), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    });
    return { format: "module", source: outputText, shortCircuit: true };
  },
});
