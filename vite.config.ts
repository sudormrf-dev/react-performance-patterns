import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/**
 * Vite configuration for the React Performance Patterns project.
 * Uses @vitejs/plugin-react (Babel-based) rather than the SWC variant so
 * examples remain compatible with the React 19 Compiler when it becomes
 * a stable Babel plugin.
 */
export default defineConfig({
  plugins: [react()],
  test: {
    environment: "node",
    globals: false,
  },
});
