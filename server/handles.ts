import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

export const HANDLE_FILE = 'data/x-handles.txt'

async function readExisting(path: string): Promise<string> {
  try {
    return await readFile(path, 'utf8')
  } catch {
    return 'Poker Play X handles\n'
  }
}

async function writeHandleFile(path: string, contents: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true }).catch(() => undefined)
  await writeFile(path, contents.endsWith('\n') ? contents : `${contents}\n`, 'utf8')
}

export async function recordHandle(handle: string, walletAddress: string | null): Promise<void> {
  const line = `@${handle} | ${walletAddress ?? 'no-wallet'} | ${new Date().toISOString()}`
  const repoPath = HANDLE_FILE
  const fallbackPath = '/tmp/x-handles.txt'
  const current = await readExisting(repoPath)
  const next = `${current.trimEnd()}\n${line}\n`
  try {
    await writeHandleFile(repoPath, next)
  } catch {
    const fallbackCurrent = await readExisting(fallbackPath)
    await writeHandleFile(fallbackPath, `${fallbackCurrent.trimEnd()}\n${line}\n`)
  }
}

export async function readHandleFile(): Promise<string> {
  try {
    return await readFile(HANDLE_FILE, 'utf8')
  } catch {
    return readExisting('/tmp/x-handles.txt')
  }
}
