// 【文件职责】检查 Nitro 的实际入口及字面量动态导入，避免把构建工具带到请求处理链。
// @vitest-environment node
import {
  existsSync,
  realpathSync,
  readFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, resolve, sep } from 'node:path'
import { preProcessFile } from 'typescript'
import { expect, it } from 'vitest'

function serverImports(entry: string, read: (file: string) => string) {
  const pending = new Set([resolve(entry)])
  const packages = new Set<string>()
  for (const file of pending) {
    for (const { fileName } of preProcessFile(read(file), true, true).importedFiles) {
      if (fileName.startsWith('.')) pending.add(resolve(dirname(file), fileName))
      else
        packages.add(
          fileName
            .split('/')
            .slice(0, fileName.startsWith('@') ? 2 : 1)
            .join('/')
        )
    }
  }
  return packages
}

const tools = [
  '@vitest/mocker',
  'serialize-javascript',
  'colord',
  'postcss-selector-parser',
  'semver',
  'glob',
  'minimatch',
  'katex'
]
const unexpected = (packages: Set<string>) => tools.filter((name) => packages.has(name))

it('detects a misplaced build tool even behind a lazy route and a re-export', () => {
  const fixture = new Map([
    [resolve('entry.mjs'), "export const handler = () => import('./routes/help.mjs')"],
    [resolve('routes/help.mjs'), "export * from '../shared.mjs'"],
    [resolve('shared.mjs'), "import 'minimatch/subpath'; import './entry.mjs'"]
  ])
  const packages = serverImports('entry.mjs', (file) => fixture.get(file)!)
  expect(unexpected(packages)).toEqual(['minimatch'])
})

const translationVersion = '11.4.29'
const compiler = '@intlify/message-compiler'

function checkServerOutput(server: string) {
  const entry = resolve(server, 'index.mjs')
  const packages = serverImports(entry, (file) => readFileSync(file, 'utf8'))
  expect(packages.has('vue-i18n')).toBe(true)
  expect(unexpected(packages)).toEqual([])
  const { dependencies } = JSON.parse(readFileSync(resolve(server, 'package.json'), 'utf8'))
  expect(unexpected(new Set(Object.keys(dependencies)))).toEqual([])

  // Nitro 仅保留运行所需的 ESM 文件。从每个调用方解析清单，并防止回落到仓根依赖。
  const packageRoot = realpathSync(resolve(server, 'node_modules')) + sep
  function checkPackage(parent: string, name: string) {
    expect(dependencies[name], name + ' in server manifest').toBe(translationVersion)
    const file = createRequire(parent).resolve(name + '/package.json')
    expect(file.startsWith(packageRoot), name + ' in server output').toBe(true)
    expect(JSON.parse(readFileSync(file, 'utf8')).version, name + ' at ' + file).toBe(
      translationVersion
    )
    return file
  }
  const i18n = checkPackage(entry, 'vue-i18n')
  const core = checkPackage(i18n, '@intlify/core-base')
  const messages = checkPackage(core, compiler)
  for (const parent of [i18n, core, messages]) checkPackage(parent, '@intlify/shared')
}

it('rejects missing output, a stale manifest and a nested stale compiler', () => {
  const server = mkdtempSync(resolve(tmpdir(), 'nitro-check-'))
  try {
    expect(() => checkServerOutput(server)).toThrow(/index\.mjs/)
    writeFileSync(resolve(server, 'index.mjs'), "import 'vue-i18n'")
    const names = ['vue-i18n', '@intlify/core-base', compiler, '@intlify/shared']
    const dependencies = Object.fromEntries(names.map((name) => [name, translationVersion]))
    const manifest = resolve(server, 'package.json')
    const install = (name: string, version: string) => {
      const dir = resolve(server, 'node_modules', name)
      mkdirSync(dir, { recursive: true })
      writeFileSync(resolve(dir, 'package.json'), JSON.stringify({ version }))
    }
    for (const name of names) install(name, translationVersion)
    writeFileSync(
      manifest,
      JSON.stringify({ dependencies: { ...dependencies, [compiler]: '11.4.19' } })
    )
    expect(() => checkServerOutput(server)).toThrow(compiler + ' in server manifest')
    writeFileSync(manifest, JSON.stringify({ dependencies }))
    const nested = '@intlify/core-base/node_modules/' + compiler
    install(nested, '11.4.19')
    expect(() => checkServerOutput(server)).toThrow(compiler + ' at ')
    install(nested, translationVersion)
    checkServerOutput(server)
  } finally {
    rmSync(server, { recursive: true, force: true })
  }
})

it.skipIf(process.env.REQUIRE_BUILD_OUTPUT !== '1' && !existsSync('.output'))(
  'reaches SSR translations without bundler or client-only imports',
  () => checkServerOutput(resolve('.output/server'))
)
