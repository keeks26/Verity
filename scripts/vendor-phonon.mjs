// Copies phonon-tts into public/vendor so the browser loads it as plain ES modules.
// Turbopack's production build stalls on the package's threaded WebAssembly workers, and the package
// is built to run without a bundler, so Verity serves it as-is instead of bundling it.
import { cpSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const source = dirname(require.resolve("phonon-tts/package.json"));
const target = join(import.meta.dirname, "..", "public", "vendor", "phonon-tts");

rmSync(target, { recursive: true, force: true });
cpSync(source, target, { recursive: true, filter: (path) => !path.endsWith(".d.ts") && !path.endsWith(".md") });
