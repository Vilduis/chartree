import { build } from "esbuild";

await build({
  entryPoints: ["src/react.ts"],
  outdir: "dist",
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2022",
  external: ["react"],
  plugins: [{
    name: "nucleo-aparte",
    setup({ onResolve }) {
      // El núcleo ya está en dist/chartree.js: se importa en vez de copiarlo aquí.
      onResolve({ filter: /^\.\/index\.ts$/ }, () => ({ path: "./chartree.js", external: true }));
    },
  }],
});
