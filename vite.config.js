import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const backendUrl  = env.VITE_API_BASE_URL  || 'http://localhost:8081'
  const contextPath = env.VITE_API_CONTEXT   || '/bitirme'

  return {
    plugins: [react()],
    server: {
      port: 3000,
      proxy: {
        // Proxy everything under the context path to the backend
        [contextPath]: {
          target: backendUrl,
          changeOrigin: true,
        },
      },
    },
  }
})
