import { adminiumApp } from "@adminiumjs/app-kit/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type UserConfig } from "vite";
import type { InlineConfig } from "vitest/node";

/*
 * The kit's plugin defines every build flag and proxies `/api` to a local Adminium in development. The staff and the
 * customer side's surface files are emitted once those sides have screens.
 */
const config: UserConfig & { test: InlineConfig } = {
  plugins: [react(), adminiumApp()],
  test: { testTimeout: 30_000 },
};

export default defineConfig(config);
