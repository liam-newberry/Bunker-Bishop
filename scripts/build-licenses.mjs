// Writes public/licenses.txt: the notices that must travel with the app.
// Run after changing any dependency: node scripts/build-licenses.mjs
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 26 })
const read = (path) => readFileSync(path, 'utf8').replace(/\r/g, '').trim()
const notices = (dir) =>
  readdirSync(dir)
    .filter((f) => /^(licen[cs]e|copying|notice|unlicense|copyright)/i.test(f) && statSync(join(dir, f)).isFile())
    .sort()
    .map((f) => read(join(dir, f)))

const packages = []
// The first line is this project itself.
for (const dir of run('npm', ['ls', '--omit=dev', '--all', '--parseable']).trim().split('\n').slice(1)) {
  const p = JSON.parse(read(join(dir, 'package.json')))
  const author = typeof p.author === 'string' ? p.author : p.author?.name
  packages.push({ name: `${p.name} ${p.version}`, license: p.license, author, texts: notices(dir) })
}
const cargo = JSON.parse(
  run('cargo', ['metadata', '--manifest-path', 'src-tauri/Cargo.toml', '--format-version', '1', '--filter-platform', 'aarch64-apple-darwin']),
)
const used = new Set(cargo.resolve.nodes.map((n) => n.id))
for (const p of cargo.packages) {
  if (!used.has(p.id) || p.name === 'app') continue
  packages.push({ name: `${p.name} ${p.version}`, license: p.license, author: p.authors.join(', '), texts: notices(dirname(p.manifest_path)) })
}

// Each different text is printed once, under everything that uses it.
const texts = new Map()
for (const p of packages) for (const t of p.texts) texts.set(t, [...(texts.get(t) ?? []), p.name])

const rule = '\n\n' + '='.repeat(72) + '\n\n'
const out = [
  'THIRD-PARTY NOTICES',
  read('THIRD_PARTY_LICENSES.md'),
  'PACKAGES IN THIS APP\n\n' +
    packages.map((p) => `${p.name}: ${p.license}${p.author ? `, by ${p.author}` : ''}`).join('\n') +
    '\n\nSource for each: https://www.npmjs.com (JavaScript) and https://crates.io (Rust).' +
    '\nThe Rust standard library is also included: MIT or Apache-2.0, https://github.com/rust-lang/rust',
  'GNU GENERAL PUBLIC LICENSE (this app)\n\n' + read('LICENSE'),
  read('licenses/AGPL-3.0.txt'),
  read('licenses/MPL-2.0.txt'),
  // For packages that name a license but ship no copy of it.
  'MIT LICENSE (standard text; copyright belongs to each package\'s authors above)\n\n' + read('licenses/MIT.txt'),
  ...[...texts].map(([text, names]) => `Used by: ${names.join(', ')}\n\n${text}`),
].join(rule)
writeFileSync('public/licenses.txt', out + '\n')
console.log(`${packages.length} packages, ${texts.size} texts, ${packages.filter((p) => !p.texts.length).length} without their own copy`)
