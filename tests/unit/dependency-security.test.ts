// 【文件职责】核对两条构建链、SSR、样式及开发端口，捕获旧传递副本与跨主版本兼容问题。
// @vitest-environment node
import { mkdtempSync, readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs'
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
  expect(versions('vue-i18n')).toEqual(['11.4.19'])
  for (const name of ['@intlify/core-base', '@intlify/message-compiler', '@intlify/shared']) {
    expect(versions(name)).toEqual(versions('vue-i18n'))
  }
  expect(versions('devalue')).toEqual(['6.0.4'])
})

it('keeps Word readers out of the base app', () => {
  for (const name of ['mammoth', '@xmldom/xmldom', '@yanivjs/yaniv-editor'])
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
