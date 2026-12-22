// Downloaded games: one file per account and month, apart from the games played here.
import { BaseDirectory, exists, mkdir, readDir, readTextFile, remove, rename, writeTextFile } from '@tauri-apps/plugin-fs'
import type { Account, Month, OnlineGame } from './sites'

const DIR = 'online'
const ACCOUNTS = `${DIR}/accounts.json`
const at = { baseDir: BaseDirectory.AppData }

const prefix = ({ site, user }: Account) => `${site}.${user.toLowerCase()}.`
export const same = (a: Account, b: Account) => prefix(a) === prefix(b)

/** Writes beside the file, then swaps it in, so quitting can't cut it short. */
async function write(path: string, value: unknown) {
  await mkdir(DIR, { ...at, recursive: true })
  await writeTextFile(`${path}.tmp`, JSON.stringify(value), at)
  await rename(`${path}.tmp`, path, { oldPathBaseDir: at.baseDir, newPathBaseDir: at.baseDir })
}

export async function listAccounts(): Promise<Account[]> {
  if (!(await exists(ACCOUNTS, at))) return []
  const text = await readTextFile(ACCOUNTS, at)
  try {
    return JSON.parse(text)
  } catch {
    return [] // a damaged list starts over; adding the name again brings the games back
  }
}

export async function setAccount(account: Account) {
  const all = await listAccounts()
  const i = all.findIndex((a) => same(a, account))
  if (i < 0) all.push(account)
  else all[i] = account
  await write(ACCOUNTS, all)
}

/** The games first, so the account never claims a month that isn't there. */
export async function keepMonth(account: Account, month: Month, games: OnlineGame[]) {
  await write(`${DIR}/${prefix(account)}${month}.json`, games)
  await setAccount(account)
}

const filesOf = async (account: Account) =>
  (await exists(DIR, at)) ? (await readDir(DIR, at)).map((f) => f.name).filter((name) => name.startsWith(prefix(account)) && name.endsWith('.json')) : []

/** Newest first. A damaged file is skipped, so the rest still show. */
export async function readGames(account: Account): Promise<OnlineGame[]> {
  const months = await Promise.all(
    (await filesOf(account)).map(async (name) => {
      try {
        return JSON.parse(await readTextFile(`${DIR}/${name}`, at)) as OnlineGame[]
      } catch {
        return []
      }
    }),
  )
  return months.flat().sort((a, b) => b.at - a.at)
}

export async function removeAccount(account: Account) {
  await write(ACCOUNTS, (await listAccounts()).filter((a) => !same(a, account)))
  for (const name of await filesOf(account)) await remove(`${DIR}/${name}`, at)
}
