import { resolve } from 'path'
import { defineConfig } from 'vite'

export default defineConfig({
  // Relative asset paths, so the same build runs at a site root and in a subfolder such as GitHub Pages.
  base: './',
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        board: resolve(import.meta.dirname, 'board.html'),
      },
    },
  },
  plugins: [
    {
      name: 'board-rewrite',
      configureServer(server) {
        server.middlewares.use((req, _res, next) => {
          if (req.url === '/board' || req.url === '/board/') {
            req.url = '/board.html'
          }
          next()
        })
      },
      configurePreviewServer(server) {
        server.middlewares.use((req, _res, next) => {
          if (req.url === '/board' || req.url === '/board/') {
            req.url = '/board.html'
          }
          next()
        })
      },
    },
  ],
})
