import { mergeConfig } from "../vendor/fable-cities/node_modules/vite/dist/node/index.js";
import upstream from "../vendor/fable-cities/vite.config.js";

export default mergeConfig(upstream, {
  publicDir: false,
});
