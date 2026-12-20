import type { Request } from 'express'

export function appOrigin(req: Request): string {
  const configured = process.env.APP_ORIGIN?.trim()
  if (configured) return configured.replace(/\/$/, '')
  const host = req.get('host') ?? '127.0.0.1:5173'
  const proto = req.get('x-forwarded-proto') ?? req.protocol
  return `${proto}://${host}`
}
