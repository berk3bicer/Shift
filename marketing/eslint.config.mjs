import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  // Hairline çekirdeği ve figürleri dış motorun biçiminde (düz JS); .taste-skill denetim çıktısı.
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", ".taste-skill/**", "components/visuals/hairline-kernel.js"]),
]);
