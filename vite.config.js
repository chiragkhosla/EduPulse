
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { fileURLToPath } from "url";
import { defineConfig } from "vite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],

    resolve: {
      alias: {
        "@": path.resolve(__dirname, ".")
      }
    },

    server: {
      // Forward API requests to the Node.js backend
      proxy: {
        "/api": {
          target: "http://localhost:3000",
          changeOrigin: true
        }
      },

      // Existing HMR configuration
      hmr: process.env.DISABLE_HMR !== "true",

      // Existing file-watching configuration
      watch: process.env.DISABLE_HMR === "true" ? null : {}
    }
  };
});
