// 【文件职责】检查 Nitro 的实际入口及字面量动态导入，避免把构建工具带到请求处理链。
// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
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

const entry = '.output/server/index.mjs'
it.skipIf(!existsSync('.output'))(
  'reaches SSR translations without bundler or client-only imports',
  () => {
    const packages = serverImports(entry, (file) => readFileSync(file, 'utf8'))
    expect(packages.has('vue-i18n')).toBe(true)
    expect(unexpected(packages)).toEqual([])
    const manifest = JSON.parse(readFileSync('.output/server/package.json', 'utf8'))
    expect(manifest.dependencies['vue-i18n']).toBe('11.4.29')
    expect(unexpected(new Set(Object.keys(manifest.dependencies)))).toEqual([])
  }
)
