import { mergeConfig } from "../vendor/fable-cities/node_modules/vite/dist/node/index.js";
import upstream from "../vendor/fable-cities/vite.config.js";

export default mergeConfig(upstream, {
  // The game is hosted below /iran-farda-city. Use an absolute base so Next/Vercel
  // trailing-slash canonicalisation can never turn relative bundle URLs into /assets/*.
  // /assets/* is reserved for the upstream CC0 asset proxy, not the compiled JS/CSS chunks.
  base: "/iran-farda-city/",
  publicDir: false,
});
