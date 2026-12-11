import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const config = [
  ...nextVitals,
  ...nextTs,
  {
    // React Three Fiber scenes mutate three.js objects inside useFrame by design (no React state per frame).
    files: ["components/world/**/*.{ts,tsx}"],
    rules: { "react-hooks/immutability": "off", "react-hooks/globals": "off" },
  },
  { ignores: [".next/**", "node_modules/**", "playwright-report/**", "test-results/**", "public/sw.js", "next-env.d.ts"] },
];

export default config;
