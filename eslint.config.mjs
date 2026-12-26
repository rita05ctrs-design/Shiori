import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const eslintConfig = [
  {
    ignores: [".claude/**", ".next/**", "node_modules/**", "out/**", "build/**", "next-env.d.ts", "public/sw.js", "src-tauri/**"],
  },
  ...nextVitals,
  ...nextTypescript,
  {
    rules: {
      // Shiori renders dynamic remote AniList/avatar/banner URLs across dozens of hosts
      "@next/next/no-img-element": "off",
      // shortcut: React Compiler rules (new in Next.js 16) off, the site does not use the compiler;
      // turn them back on one by one before enabling it
      "react-hooks/immutability": "off",
      "react-hooks/preserve-manual-memoization": "off",
      "react-hooks/purity": "off",
      "react-hooks/refs": "off",
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/use-memo": "off",
    },
  },
];

export default eslintConfig;
