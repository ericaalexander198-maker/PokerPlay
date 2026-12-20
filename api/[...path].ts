import type { IncomingMessage, ServerResponse } from 'node:http'

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    const { app } = await import('../server/app.ts')
    return app(req, res)
  } catch (error) {
    console.error(error)
    res.statusCode = 500
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify({ error: 'Server failed to start.' }))
  }
}
