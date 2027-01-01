import { defineConfig } from "vite";
import { gameFiles } from "./scripts/gameFiles";

export default defineConfig({
  plugins: [gameFiles()],
});
