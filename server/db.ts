import { readdir, readFile } from 'node:fs/promises'
import pg from 'pg'

const databaseUrl = process.env.DATABASE_URL?.trim() ?? ''
const cache = globalThis as unknown as { dbPool?: pg.Pool; dbLocal?: Promise<LocalDb> }

type LocalDb = {
  query: <T>(text: string, params?: unknown[]) => Promise<{ rows: T[] }>
  exec: (text: string) => Promise<unknown>
  transaction: <T>(fn: (tx: LocalDb) => Promise<T>) => Promise<T>
  close: () => Promise<void>
}

export async function sql<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  if (databaseUrl !== '') {
    cache.dbPool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 })
    return (await cache.dbPool.query(text, params)).rows as T[]
  }
  cache.dbLocal ??= startLocal().catch((error: unknown) => {
    cache.dbLocal = undefined
    throw error
  })
  return (await (await cache.dbLocal).query<T>(text, params)).rows
}

async function startLocal(): Promise<LocalDb> {
  const { PGlite } = await import('@electric-sql/pglite')
  const dataDir = process.env.VERCEL ? '/tmp/pokerplay-pglite' : process.env.NODE_ENV === 'production' ? undefined : '.pglite'
  const db = new PGlite(dataDir) as unknown as LocalDb
  try {
    await db.exec('create table if not exists schema_migrations (name text primary key)')
    const done = new Set((await db.query<{ name: string }>('select name from schema_migrations')).rows.map((row) => row.name))
    const files = (await readdir('migrations').catch(() => [])).filter((file) => file.endsWith('.sql')).sort()
    for (const file of files.filter((name) => !done.has(name))) {
      const body = await readFile(`migrations/${file}`, 'utf8')
      await db.transaction(async (tx) => {
        await tx.exec(body)
        await tx.query('insert into schema_migrations (name) values ($1)', [file])
      })
    }
    return db
  } catch (error) {
    await db.close().catch(() => undefined)
    throw error
  }
}
