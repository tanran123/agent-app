import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { fileURLToPath, URL } from "node:url";

// 默认只监听本机；局域网访问需显式 VITE_HOST=0.0.0.0（或 true）。
const host = process.env.VITE_HOST === "true" ? true : process.env.VITE_HOST || "127.0.0.1";

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url))
    }
  },
  server: {
    host,
    port: Number(process.env.VITE_PORT) || 5173,
    fs: { allow: [".."] },
    proxy: {
      // 默认仍指向本机 8780；QA 用 VITE_API_PROXY 起一套独立前端，不碰正式服务。
      "/api": process.env.VITE_API_PROXY || "http://127.0.0.1:8780"
    }
  }
});
