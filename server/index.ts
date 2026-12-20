import { createServer as createViteServer } from 'vite'
import { app } from './app'

const PORT = Number(process.env.PORT ?? 5173)
const isProd = process.env.NODE_ENV === 'production'

async function start() {
  if (isProd) {
    const express = (await import('express')).default
    app.use(express.static('dist'))
    app.get(/.*/, (_req, res) => {
      res.sendFile('index.html', { root: 'dist' })
    })
  } else {
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' })
    app.use(vite.middlewares)
  }
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Poker Play running at http://127.0.0.1:${PORT}`)
  })
}

void start()
