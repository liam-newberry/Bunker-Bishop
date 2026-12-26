// Makes a release from what is on main: tests, builds, gets Apple's approval, signs, uploads and publishes.
// Run it yourself in a terminal: npm run release. If it stops, fix the cause and run it again: it carries on from there.
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'

const root = resolve(import.meta.dirname, '..')
const team = 'YJV6927536' // the Apple developer team that signs the app
const profile = 'bunker-bishop' // Apple's login, in this Mac's keychain
// Not in the project: iCloud marks files in Documents, and Apple's tools refuse those.
const target = join(homedir(), 'Library/Caches/bunker-bishop-build')

// Nothing about the update key may reach the build. CI would lose the installer's window layout.
const env = { ...process.env, CARGO_TARGET_DIR: target }
for (const name of Object.keys(env)) if (name === 'CI' || name.startsWith('TAURI_')) delete env[name]
env.PATH = `${env.PATH}:${join(homedir(), '.cargo/bin')}`

const need = (ok, why) => {
  if (!ok) throw new Error(why)
}
const run = (cmd, args, options = {}) => spawnSync(cmd, args, { cwd: root, env, encoding: 'utf8', ...options })
/** Runs quietly and gives back what it said. */
const ask = (why, cmd, ...args) => {
  const done = run(cmd, args)
  need(done.status === 0, `${why}\n${done.stderr || done.error || done.stdout}`)
  return done.stdout.trim()
}
/** Runs in full view. */
const show = (why, cmd, ...args) => need(run(cmd, args, { stdio: 'inherit' }).status === 0, why)
const step = (text) => console.log(`\n== ${text}`)
const hash = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

const install = `
**Install**
You need a Mac with an Apple chip (M1 or newer) and macOS 14 or later. From 0.3.0 on, the app updates itself. Otherwise open the \`.dmg\`, drag Bunker Bishop to Applications and choose Replace. Your games and progress are kept.

**Found a bug?** [Open an issue](https://github.com/liam-newberry/Bunker-Bishop/issues). Say what you did, what happened, and the version shown under About.

Free software under GPL-3.0-or-later. The source is the code at this tag. Credits are in the app under About.
`

/** Everything that could stop it later, checked first. */
function check() {
  step('Checking')
  need(process.stdin.isTTY, 'Run this yourself in a terminal.')
  const { productName, version, plugins } = JSON.parse(readFileSync(join(root, 'src-tauri/tauri.conf.json'), 'utf8'))
  show('Not ready to release.', process.execPath, 'scripts/sign-update.mjs', '--check')
  const commit = ask('Could not read git.', 'git', 'rev-parse', 'HEAD')
  need(commit === ask('Could not read git.', 'git', 'rev-parse', 'FETCH_HEAD'), 'This is not the newest code on main. Run: git switch main && git pull')
  const news = join(root, 'releases', `${version}.md`)
  need(existsSync(news) && readFileSync(news, 'utf8').trim(), `Say what's new in releases/${version}.md first.`)
  ask('GitHub is not signed in. Run: gh auth login', 'gh', 'auth', 'status')
  need(!/IOConsoleLocked<\/key>\s*<true\/>/.test(ask('Could not see whether the Mac is locked.', 'ioreg', '-n', 'Root', '-d1', '-a')), 'Unlock the Mac first.')
  ask("Apple's login is missing from this Mac.", 'xcrun', 'notarytool', 'history', '--keychain-profile', profile)
  const identity = new RegExp(`"(Developer ID Application: [^"]*\\(${team}\\))"`).exec(ask('Could not read the certificates.', 'security', 'find-identity', '-v', '-p', 'codesigning'))?.[1]
  need(identity, 'The Developer ID certificate is missing from this Mac.')
  console.log(`Version ${version}, from ${commit.slice(0, 7)}.`)
  // One folder for each commit, so nothing left over from other code is ever used.
  const folder = join(homedir(), 'Bunker Bishop releases', `${version} ${commit.slice(0, 7)}`)
  mkdirSync(folder, { recursive: true })
  return { version, commit, news, identity, folder, tag: `v${version}`, name: productName, endpoint: plugins.updater.endpoints[0] }
}

/** The finished installer. Apple's approval is attached last, so one that has it is complete. */
function build({ version, commit, identity, folder, name }) {
  const dmg = join(folder, `Bunker-Bishop-${version}.dmg`)
  const approved = () => existsSync(dmg) && run('xcrun', ['stapler', 'validate', dmg]).status === 0
  if (approved()) return console.log('\nThe installer is built and approved already.'), dmg
  step('Getting the engines and testing')
  show('Could not install the packages.', 'npm', 'ci', '--no-audit', '--no-fund')
  show('Could not get the engines.', 'sh', 'scripts/fetch-assets.sh')
  show('The tests fail.', 'npm', 'test')
  step('Building')
  env.APPLE_SIGNING_IDENTITY = identity
  show('Could not build it.', 'npx', 'tauri', 'build', '--bundles', 'app,dmg')
  need(ask('Could not read git.', 'git', 'status', '--porcelain') === '' && ask('Could not read git.', 'git', 'rev-parse', 'HEAD') === commit, 'The code changed during the build.')
  copyFileSync(join(target, 'release/bundle/dmg', `${name}_${version}_aarch64.dmg`), dmg)
  step("Waiting for Apple's approval (usually a few minutes)")
  show('Apple could not be reached, or took too long.', 'xcrun', 'notarytool', 'submit', dmg, '--keychain-profile', profile, '--wait', '--timeout', '30m')
  show('Apple did not approve it. The reason is above, or in: xcrun notarytool log', 'xcrun', 'stapler', 'staple', dmg)
  need(approved(), "Apple's approval did not stick.")
  return dmg
}

/** The three files people get. The password is asked for in here. */
function sign({ version, news, folder }, dmg) {
  const latest = join(folder, 'latest.json') // written last, once everything is checked
  if (!existsSync(latest)) {
    step('Signing the update')
    show('Not signed.', process.execPath, 'scripts/sign-update.mjs', dmg, news)
  }
  return [dmg, join(folder, `Bunker-Bishop-${version}.app.tar.gz`), latest]
}

/** A draft that nobody else sees, checked against the files here. */
function upload({ version, commit, news, folder, tag }, files) {
  step('Uploading a draft')
  const notes = join(folder, 'release-notes.md')
  writeFileSync(notes, `${readFileSync(news, 'utf8').trim()}\n${install}`)
  const about = () => {
    const found = run('gh', ['release', 'view', tag, '--json', 'isDraft,assets'])
    if (found.status === 0) return JSON.parse(found.stdout)
    need(/not found/i.test(found.stderr), `Could not reach GitHub.\n${found.stderr}`)
  }
  const old = about()
  need(!old || old.isDraft, `${tag} is out already.`)
  const words = ['--title', `Bunker Bishop ${version}`, '--notes-file', notes, '--target', commit]
  if (old) ask('Could not change the draft.', 'gh', 'release', 'edit', tag, ...words)
  else ask('Could not make the draft.', 'gh', 'release', 'create', tag, '--draft', ...words)
  const there = (file) => about()?.assets.find((a) => a.name === basename(file))?.digest === `sha256:${hash(file)}`
  for (const file of files) {
    if (!there(file)) show(`Could not upload ${basename(file)}.`, 'gh', 'release', 'upload', tag, file, '--clobber')
    need(there(file), `${basename(file)} did not arrive whole.`)
  }
  const extra = about().assets.filter((a) => !files.some((file) => basename(file) === a.name))
  need(!extra.length, `The draft has files that don't belong: ${extra.map((a) => a.name).join(', ')}`)
  console.log('All files arrived whole.')
}

async function publish({ version, tag, endpoint }, latest) {
  const input = createInterface({ input: process.stdin, output: process.stdout })
  const answer = await input.question(`\nPublish ${version} now? Every Mac with the app is offered it. Type yes: `)
  input.close()
  if (answer.trim().toLowerCase() !== 'yes') return console.log('Not published. The draft is on GitHub. Run this again to publish it.')
  // GitHub hides pre-releases from the address the app looks at.
  ask('Could not publish it.', 'gh', 'release', 'edit', tag, '--draft=false', '--prerelease=false', '--latest')
  step('Checking that the app can find it')
  const wanted = readFileSync(latest, 'utf8')
  for (let tries = 0; tries < 20; tries++) {
    const found = await fetch(endpoint, { cache: 'no-store' }).then((r) => (r.ok ? r.text() : ''), () => '')
    if (found === wanted) return console.log(`\n${version} is out, and the app finds it.\nIf something is wrong with it, take the offer back: gh release edit ${tag} --prerelease`)
    await new Promise((r) => setTimeout(r, 3000))
  }
  throw new Error(`${version} is out, but the app does not find it at ${endpoint} yet. Look again in a few minutes.`)
}

try {
  // A Mac that falls asleep locks itself, and then Apple's login can't be read.
  spawn('caffeinate', ['-d', '-i', '-w', String(process.pid)], { stdio: 'ignore' }).on('error', () => {}).unref()
  const release = check()
  const files = sign(release, build(release))
  upload(release, files)
  await publish(release, files[2])
} catch (error) {
  console.error(`\nSTOPPED: ${error.message}`)
  process.exitCode = 1
}
