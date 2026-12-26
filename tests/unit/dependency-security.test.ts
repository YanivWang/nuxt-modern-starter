// 【文件职责】核对两条构建链、SSR、样式及开发端口，捕获旧传递副本与跨主版本兼容问题。
// @vitest-environment node
import { existsSync, mkdtempSync, readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { load } from 'js-yaml'
import { it, expect } from 'vitest'

const requireFromTest = createRequire(import.meta.url)
const read = (file: string) => readFileSync(file, 'utf8')
const locked = load(read('pnpm-lock.yaml')) as { packages: Record<string, unknown> }
const packages = Object.keys(locked.packages)
const versions = (name: string) =>
  packages.filter((id) => id.startsWith(name + '@')).map((id) => id.slice(name.length + 1))

// 包含仅导出 ESM 或 CLI 的父包，按调用方的 node_modules 查找顺序读取清单。
function installed(chain: string[], from = requireFromTest) {
  let version = ''
  for (const name of chain) {
    const manifest = from.resolve
      .paths(name)
      ?.map((dir) => join(dir, name, 'package.json'))
      .find((file) => existsSync(file))
    if (!manifest) throw new Error('Cannot resolve ' + chain.join(' → '))
    version = JSON.parse(read(manifest)).version
    from = createRequire(manifest)
  }
  return { version, from }
}

function checkDependency(chain: string[], expected: string) {
  const name = chain.at(-1)!
  expect(versions(name), name).toEqual([expected])
  expect(installed(chain).version, chain.join(' → ')).toBe(expected)
}

it('finds an outdated nested copy even when the root version is patched', () => {
  const dir = mkdtempSync(join(tmpdir(), 'nuxt-dependency-'))
  try {
    const modules = join(dir, 'node_modules')
    for (const [name, version] of [
      ['minimatch', '11.0.23'],
      ['editorconfig', '3.0.2'],
      ['editorconfig/node_modules/minimatch', '10.2.5']
    ] as const) {
      const folder = join(modules, name)
      mkdirSync(folder, { recursive: true })
      writeFileSync(join(folder, 'package.json'), JSON.stringify({ version }))
    }
    const from = createRequire(join(dir, 'index.cjs'))
    expect(installed(['minimatch'], from).version).toBe('11.0.23')
    expect(installed(['editorconfig', 'minimatch'], from).version).toBe('10.2.5')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

it('keeps the app and docs on patched Vite lines without obsolete Git helpers', () => {
  expect(versions('vite').sort()).toEqual(['6.4.6', '8.4.6'])
  expect(versions('simple-git')).toEqual([])
  expect(versions('@simple-git/argv-parser')).toEqual([])
  expect(versions('@nuxt/devtools')).toEqual(['3.4.3'])
  expect(versions('nuxt')).toEqual(['4.7.1'])
  expect(versions('@nuxt/test-utils')).toEqual(['4.5.0'])
})

it('resolves one renderer and one message compiler matching their public APIs', () => {
  expect(versions('vue')).toEqual(['3.5.48'])
  for (const name of [
    '@vue/server-renderer',
    '@vue/compiler-core',
    '@vue/compiler-dom',
    '@vue/compiler-sfc',
    '@vue/compiler-ssr',
    '@vue/runtime-core',
    '@vue/runtime-dom',
    '@vue/shared'
  ]) {
    expect(versions(name), name).toEqual(versions('vue'))
  }
  checkDependency(['vue-i18n'], '11.4.29')
  for (const name of ['@intlify/core-base', '@intlify/message-compiler', '@intlify/shared']) {
    const parent =
      name === '@intlify/message-compiler' ? ['vue-i18n', '@intlify/core-base'] : ['vue-i18n']
    checkDependency([...parent, name], '11.4.29')
  }
  expect(versions('devalue')).toEqual(['6.0.4'])
})

it('keeps Word readers out of the base app', () => {
  for (const name of ['katex', 'mammoth', '@xmldom/xmldom', '@yanivjs/yaniv-editor'])
    expect(versions(name)).toEqual([])
})

it('binds both development ports to loopback and leaves devtools opt-in', () => {
  const { services } = load(read('docker/docker-compose.dev.yaml')) as {
    services: Record<string, { ports?: string[] }>
  }
  expect(
    Object.values(services)
      .flatMap((service) => service.ports ?? [])
      .sort()
  ).toEqual(['127.0.0.1:${GATEWAY_HOST_PORT:-3000}:3000', '127.0.0.1:24678:24678'])
  const config = read('nuxt.config.ts')
  expect(config).toMatch(
    /const enableDevTools =\s*process\.env\.NUXT_DEVTOOLS === 'true' && process\.env\.NODE_ENV === 'development'/
  )
  expect(config).toContain('devtools: { enabled: enableDevTools }')
})

it('loads domutils through the CommonJS HTML parser used by Vue style checks', () => {
  expect(versions('domutils')).toEqual(['4.1.0'])
  const html = createRequire(requireFromTest.resolve('postcss-html'))
  const parser = html('htmlparser2')
  const utilities = createRequire(html.resolve('htmlparser2'))('domutils')
  const doc = parser.parseDocument('<style>.a {color:red}</style><p>正文 &amp; text</p>')
  expect(utilities.textContent(doc)).toBe('.a {color:red}正文 & text')
  expect(utilities.getElementsByTagName('style', doc.children)).toHaveLength(1)
})

it('round trips a normal archive via the tar entry resolved by node-pre-gyp', async () => {
  expect(versions('tar')).toEqual(['8.2.1'])
  const tar = createRequire(requireFromTest.resolve('@mapbox/node-pre-gyp'))('tar')
  const dir = mkdtempSync(join(tmpdir(), 'nuxt-archive-'))
  try {
    const file = join(dir, 'sample.tar.gz')
    const out = join(dir, 'out')
    mkdirSync(join(dir, 'package'))
    mkdirSync(out)
    writeFileSync(join(dir, 'package', 'sample.txt'), 'sample')
    await tar.create({ cwd: dir, file, gzip: true }, ['package/sample.txt'])
    await tar.extract({ cwd: out, file, strip: 1 })
    expect(read(join(out, 'sample.txt'))).toBe('sample')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

it('pairs the test runner with its coverage provider and mocker', () => {
  checkDependency(['vitest'], '4.1.12')
  checkDependency(['@vitest/coverage-v8'], '4.1.12')
  checkDependency(['vitest', '@vitest/mocker'], '4.1.12')
})

it('resolves patched color and selector parsers from the stylesheet tools', () => {
  checkDependency(['stylelint', 'colord'], '2.9.4')
  for (const name of ['stylelint', 'stylelint-scss', '@csstools/selector-specificity']) {
    checkDependency([name, 'postcss-selector-parser'], '7.2.1')
  }
  const { from } = installed(['stylelint'])
  expect(from('colord').colord('#abc').toHex()).toBe('#aabbcc')
  expect(from('postcss-selector-parser')().processSync('a > b, .card:hover')).toBe(
    'a > b, .card:hover'
  )
})

it('minifies a module with serialized worker options from the Nitro plugin', async () => {
  const chain = ['nuxt', '@nuxt/nitro-server', 'nitropack']
  checkDependency([...chain, '@rollup/plugin-terser', 'serialize-javascript'], '7.1.3')
  const terser = installed(chain).from('@rollup/plugin-terser')
  const plugin = terser({ maxWorkers: 1, format: { comments: () => false } })
  const result = await plugin.renderChunk(
    '/* note */ export const sum = 1 + 2;',
    {},
    { format: 'es' }
  )
  expect(result.code ?? result).toContain('sum=3')
  expect(result.code ?? result).not.toContain('note')
})

it('uses patched semver on both supported major lines at the actual callers', () => {
  expect(versions('semver').sort()).toEqual(['6.3.2', '7.8.6'])
  for (const parent of [
    '@babel/core',
    '@babel/helper-compilation-targets',
    '@babel/helper-create-class-features-plugin'
  ]) {
    expect(installed([parent, 'semver']).version, parent).toBe('6.3.2')
  }
  for (const chain of [['dependency-cruiser'], ['@ant-design-vue/nuxt', '@nuxt/kit']]) {
    expect(installed([...chain, 'semver']).version).toBe('7.8.6')
    const semver = installed(chain).from('semver')
    expect(semver.satisfies('22.22.3', '>=22.22.3 <23')).toBe(true)
    expect(semver.satisfies('23.0.0', '>=22.22.3 <23')).toBe(false)
  }
})

const beautifier = ['@vue/test-utils', 'js-beautify']
const archiveParent = ['nuxt', '@nuxt/nitro-server', 'nitropack']
const readdir = [...archiveParent, 'archiver', 'readdir-glob']

it('uses patched file matching from each constrained caller, including nested packages', () => {
  checkDependency([...beautifier, 'glob'], '14.0.9')
  for (const chain of [
    ['eslint'],
    ['eslint', '@eslint/config-array'],
    ['@nuxt/eslint', '@nuxt/eslint-config', 'eslint-plugin-import-x'],
    [...beautifier, 'glob'],
    [...beautifier, 'editorconfig'],
    readdir
  ]) {
    checkDependency([...chain, 'minimatch'], '11.0.23')
  }
})

it('matches literal names without widening the include pattern', () => {
  const { Minimatch, escape } = installed(readdir).from('minimatch')
  const literal = 'a [1].ts'
  const matcher = new Minimatch(escape(literal))
  expect(matcher.match(literal)).toBe(true)
  expect(matcher.match('a 1.ts')).toBe(false)
  const win = new Minimatch('src/*.ts', { platform: 'win32' })
  expect(win.match('src\\example.ts')).toBe(true)
  expect(win.match('src\\nested\\example.ts')).toBe(false)
})

it('preserves CLI matches, nested EditorConfig rules and archive exclusions', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nuxt-matches-'))
  try {
    for (const name of ['src', 'private', '.hidden']) mkdirSync(join(dir, name))
    for (const name of [
      'src/a [1].ts',
      'src/ignore.ts',
      'private/item.ts',
      '.hidden/item.ts',
      'root.ts'
    ]) {
      writeFileSync(join(dir, name), 'export {}')
    }
    writeFileSync(join(dir, '.editorconfig'), 'root = true\n[*]\nindent_size = 2\n')
    writeFileSync(join(dir, 'src/.editorconfig'), '[*.ts]\nindent_size = 4\n')
    const cli = installed(beautifier).from
    const { globSync, hasMagic } = cli('glob')
    const editorconfig = cli('editorconfig')
    expect(editorconfig.parseSync(join(dir, 'src/a [1].ts')).indent_size).toBe(4)
    expect(editorconfig.parseSync(join(dir, 'root.ts')).indent_size).toBe(2)
    const pattern = '**/*.ts'
    const expected = ['root.ts', 'src/a [1].ts']
    expect(hasMagic(pattern)).toBe(true)
    expect(
      globSync(pattern, { cwd: dir, ignore: ['private/**', '**/ignore.ts'], posix: true }).sort()
    ).toEqual(expected)
    expect(globSync('**/*.vue', { cwd: dir })).toEqual([])

    const { JsonArchive } = installed(archiveParent).from('archiver')
    const archive = new JsonArchive()
    const content = new Promise<string>((resolve, reject) => {
      const chunks: Buffer[] = []
      archive.on('data', (bytes: Buffer) => chunks.push(bytes))
      archive.once('end', () => resolve(Buffer.concat(chunks).toString()))
      archive.once('error', reject)
      archive.once('warning', reject)
    })
    archive.glob(pattern, { cwd: dir, ignore: '**/ignore.ts', skip: 'private' })
    const [json] = await Promise.all([content, archive.finalize()])
    const entries: { name: string }[] = JSON.parse(json)
    expect(entries.map((entry) => entry.name).sort()).toEqual(expected)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
