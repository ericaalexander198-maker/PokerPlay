export function normalizeHandle(value: string): string {
  return value.trim().replace(/^@/, '').trim().toLowerCase()
}

export function isValidHandle(handle: string): boolean {
  return /^[a-z0-9_]{1,15}$/.test(handle)
}
