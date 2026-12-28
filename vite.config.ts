import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  // The browser calls /api on the same address; Vite passes it on to FastAPI.
  server: { proxy: { "/api": "http://127.0.0.1:8000" } },
});
