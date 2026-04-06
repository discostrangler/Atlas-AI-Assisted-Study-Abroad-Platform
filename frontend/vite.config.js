import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    open: false,
    proxy: {
      "/api": "http://127.0.0.1:8000",
      "/uploads": "http://127.0.0.1:8000",
      "/timeline": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/timeline/, "/tabs/timeline"),
      },
      "/documents": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/documents/, "/tabs/documents"),
      },
      "/tabs": "http://127.0.0.1:8000",
      "/static": "http://127.0.0.1:8000",
    },
  },
});
