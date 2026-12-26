// Makes and signs the update file from a finished, notarized DMG. Uploads nothing. Steps: RELEASING.md
// Run it yourself in a terminal: node scripts/sign-update.mjs <path to the DMG> <text file saying what's new>
import { spawnSync } from 'node:child_process'
import { createHash, createPublicKey, verify } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const keyPath = join(homedir(), '.bunker-bishop', 'update.key')
const team = 'YJV6927536' // the Apple developer team that signs the app

// The tool must read the key from its file and ask for the password, never take them from the environment.
const env = { ...process.env, COPYFILE_DISABLE: '1' }
for (const name of Object.keys(env)) if (name === 'CI' || name.startsWith('TAURI_')) delete env[name]

const stop = (why) => { throw new Error(why) }
const need = (ok, why) => ok || stop(why)
const run = (cmd, args, options = {}) => spawnSync(cmd, args, { cwd: root, env, encoding: 'utf8', ...options })
const must = (why, cmd, ...args) => {
  const done = run(cmd, args)
  need(done.status === 0, `${why}\n${done.stderr ?? done.error}`)
  return done.stdout.trim()
}

function checkKey() {
  need(existsSync(keyPath), `There is no key at ${keyPath}. RELEASING.md says how to make it.`)
  const key = realpathSync(keyPath)
  for (let dir = dirname(key); ; dir = dirname(dir)) {
    need(!existsSync(join(dir, '.git')), `The key is inside a git project (${dir}). Move it out.`)
    if (dir === dirname(dir)) break
  }
  need((statSync(key).mode & 0o77) === 0, `Other accounts can open the key. Run: chmod 600 ${keyPath}`)
  need((statSync(dirname(key)).mode & 0o77) === 0, `Other accounts can open the key's folder. Run: chmod 700 ${dirname(keyPath)}`)
}

const newer = (a, b) => {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number))
  const i = x.findIndex((n, k) => n !== y[k])
  return i >= 0 && x[i] > y[i]
}

function checkProject() {
  const conf = JSON.parse(readFileSync(join(root, 'src-tauri/tauri.conf.json'), 'utf8'))
  const { version } = conf
  need(/^\d+\.\d+\.\d+$/.test(version), `The version must look like 0.3.0, not ${version}.`)
  const others = [
    JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version,
    /^version = "(.+)"/m.exec(readFileSync(join(root, 'src-tauri/Cargo.toml'), 'utf8'))?.[1],
  ]
  need(others.every((v) => v === version), `The versions differ: ${[version, ...others].join(', ')}.`)

  const pubkey = conf.plugins?.updater?.pubkey
  need(pubkey, 'The app has no public key yet, so it cannot check updates. Add the updater first.')

  need(must('Could not read git.', 'git', 'status', '--porcelain') === '', 'There are uncommitted changes.')
  must('Could not reach GitHub.', 'git', 'fetch', '-q', 'origin', 'main')
  must('This code is not on main yet.', 'git', 'merge-base', '--is-ancestor', 'HEAD', 'FETCH_HEAD')
  const tags = must('Could not list the releases.', 'git', 'ls-remote', '--tags', 'origin')
  for (const [, old] of tags.matchAll(/refs\/tags\/v(\d+\.\d+\.\d+)/g))
    need(newer(version, old), `${version} is not newer than ${old}, which is already out. Nobody would be offered it.`)
  const releases = conf.plugins.updater.endpoints[0].replace(/\/latest\/download\/latest\.json$/, '')
  return { version, pubkey, app: `${conf.productName}.app`, releases }
}

function checkApp(app, version) {
  const ours = `anchor apple generic and certificate leaf[subject.OU] = "${team}"`
  must('The app is not signed by us.', 'codesign', '--verify', '--deep', '--strict', `-R=${ours}`, app)
  const inside = must('Could not read the app.', 'plutil', '-extract', 'CFBundleShortVersionString', 'raw', join(app, 'Contents/Info.plist'))
  need(inside === version, `The app in the DMG is ${inside}, but the project is ${version}.`)
}

/** The same check the app makes: is this file stamped by the key that matches `pubkey`, for this version? */
function checkSignature(file, pubkey, version) {
  const lines = (text) => Buffer.from(text, 'base64').toString().trim().split('\n')
  const pub = Buffer.from(lines(pubkey)[1], 'base64') // 2 bytes of type, 8 of key id, 32 of key
  const [, sigLine, comment, allLine] = lines(readFileSync(`${file}.sig`, 'utf8'))
  const sig = Buffer.from(sigLine, 'base64') // 2 bytes of type, 8 of key id, 64 of signature
  const key = createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), pub.subarray(10)]), format: 'der', type: 'spki' })
  const trusted = comment.replace(/^trusted comment: /, '')
  need(sig.subarray(2, 10).equals(pub.subarray(2, 10)), 'WRONG KEY: it does not match the one in the app, so nobody could install this.')
  need(sig.subarray(0, 2).toString() === 'ED', 'Unknown kind of signature.')
  need(verify(null, createHash('blake2b512').update(readFileSync(file)).digest(), key, sig.subarray(10)), 'The signature does not match the file.')
  need(verify(null, Buffer.concat([sig.subarray(10), Buffer.from(trusted)]), key, Buffer.from(allLine, 'base64')), 'The signed version note was changed.')
  need(trusted.split('\t').includes(`version:${version}`), `The signature is not for version ${version}.`)
}

/** Packs the app from the DMG, the same one people download, and checks that it survived. */
function pack(dmg, app, version, file) {
  const temp = mkdtempSync(join(tmpdir(), 'bb-update-'))
  const mount = join(temp, 'dmg')
  try {
    must('Could not open the DMG. If it is open in Finder, eject it.', 'hdiutil', 'attach', dmg, '-readonly', '-nobrowse', '-mountpoint', mount)
    try {
      checkApp(join(mount, app), version)
      must('Could not pack the app.', 'tar', '-C', mount, '-czf', file, app)
    } finally {
      must('Could not close the DMG.', 'hdiutil', 'detach', mount)
    }
    must('Could not unpack the update.', 'tar', '-C', temp, '-xzf', file)
    checkApp(join(temp, app), version)
  } catch (error) {
    rmSync(file, { force: true })
    throw error
  } finally {
    // Never reach into a disk image that is still open.
    if (!existsSync(join(mount, app))) rmSync(temp, { recursive: true, force: true })
  }
}

function main() {
  if (process.argv[2] === '--check') return checkKey(), void checkProject() // for release.mjs, before the long build
  need(process.argv[3], "Usage: node scripts/sign-update.mjs <path to the finished DMG> <text file saying what's new>")
  const [dmg, news] = process.argv.slice(2).map((path) => resolve(path))
  need(existsSync(news) && readFileSync(news, 'utf8').trim(), `There is nothing in ${news}.`)
  need(process.stdin.isTTY, 'Run this yourself in a terminal, so that only you type the password.')
  checkKey()
  const { version, pubkey, app, releases } = checkProject()
  must('The DMG is not notarized by Apple.', 'xcrun', 'stapler', 'validate', dmg)

  const file = join(dirname(dmg), `Bunker-Bishop-${version}.app.tar.gz`)
  pack(dmg, app, version, file)
  let done = false
  try {
    const sign = ['signer', 'sign', '-f', keyPath, '--app-version', version, file]
    const tauri = join(root, 'node_modules/.bin/tauri')
    // An empty password must not open the key.
    const empty = { stdio: 'ignore', timeout: 60_000, env: { ...env, TAURI_SIGNING_PRIVATE_KEY_PASSWORD: '' } }
    need(run(tauri, sign, empty).status === 1, 'The key has no password, or it could not be checked. RELEASING.md says how to make one.')
    console.log(`Signing version ${version}. Type the key's password when asked.`)
    need(run(tauri, sign, { stdio: 'inherit' }).status === 0, 'Not signed.')
    checkSignature(file, pubkey, version)
    done = true
  } finally {
    if (!done) for (const f of [file, `${file}.sig`]) rmSync(f, { force: true })
  }
  // What the app reads to learn of a new version.
  const announcement = join(dirname(dmg), 'latest.json')
  const latest = {
    version,
    notes: readFileSync(news, 'utf8').trim(),
    pub_date: new Date().toISOString(),
    platforms: { 'darwin-aarch64': { signature: readFileSync(`${file}.sig`, 'utf8').trim(), url: `${releases}/download/v${version}/${basename(file)}` } },
  }
  writeFileSync(announcement, JSON.stringify(latest, null, 2) + '\n')
  console.log(`\nAll checks passed. Upload these two with the DMG, to a release tagged v${version}:\n  ${file}\n  ${announcement}`)
}

try {
  main()
} catch (error) {
  console.error(`\nSTOPPED: ${error.message}`)
  process.exitCode = 1
}
