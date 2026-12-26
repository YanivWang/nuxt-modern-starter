// 【文件职责】读取真实构建结果，验证公共分包、单块预算和母版的依赖边界。
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const outputDir = join(process.cwd(), '.output')
const nuxtAssetsDir = join(outputDir, 'public/_nuxt')
const clientManifestFile = join(outputDir, 'server/chunks/virtual/precomputed.mjs')

const maxJavaScriptChunkBytes = 3_000_000
// nuxt.config.ts::resolveVendorChunk 显式声明的分包，每一个都必须在产物中真实出现
const requiredVendorChunks = ['vendor-ant-design', 'vendor-vue'] as const
const readAssets = () =>
  readdirSync(nuxtAssetsDir)
    .filter((name) => name.endsWith('.js') || name.endsWith('.css'))
    .map((name) => ({ name, bytes: statSync(join(nuxtAssetsDir, name)).size }))

// Nuxt 4.7 将资源映射预计算到各入口的 scripts / styles / preload / prefetch 组。
type Resource = { name?: string; file: string }
type ClientManifest = { dependencies: Record<string, Record<string, Record<string, Resource>>> }
const readEmittedChunkNames = async () => {
  const { default: manifest }: { default: ClientManifest } = await import(
    pathToFileURL(clientManifestFile).href
  )
  const names = new Set<string>()
  for (const groups of Object.values(manifest.dependencies)) {
    for (const resources of Object.values(groups)) {
      for (const { name, file } of Object.values(resources)) {
        if (!name?.startsWith('vendor-') || !file.endsWith('.js')) continue
        expect(statSync(join(nuxtAssetsDir, file)).size, name).toBeGreaterThan(0)
        names.add(name)
      }
    }
  }
  return names
}

describe('build output budgets', () => {
  it('emits every explicitly declared vendor chunk', async (ctx) => {
    if (!existsSync(outputDir)) {
      ctx.skip()
      return
    }

    const emitted = await readEmittedChunkNames()
    const missing = requiredVendorChunks.filter((chunk) => !emitted.has(chunk))

    expect(missing, 'manualChunks 声明的分包未出现在产物中').toEqual([])
  })

  it('keeps emitted JavaScript chunks within the configured warning budget', (ctx) => {
    if (!existsSync(outputDir)) {
      ctx.skip()
      return
    }

    const oversizedChunks = readAssets()
      .filter((asset) => asset.name.endsWith('.js') && asset.bytes > maxJavaScriptChunkBytes)
      .map((asset) => `${asset.name}:${asset.bytes}`)

    expect(oversizedChunks).toEqual([])
  })

  it('excludes creator-only dependencies, stylesheets and workers', async (ctx) => {
    for (const file of ['package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', '.npmrc']) {
      expect(readFileSync(file, 'utf8'), file).not.toMatch(
        /@yanivjs\/|@tiptap\/|spark-md5|verdaccio\./
      )
    }
    if (!existsSync(outputDir)) {
      ctx.skip()
      return
    }
    expect([...(await readEmittedChunkNames())]).not.toContain('vendor-editor-document')
    expect([...(await readEmittedChunkNames())]).not.toContain('vendor-upload')
    expect(
      readAssets().filter((a) =>
        /vendor-editor-document|compute-file-md5\.worker-|vendor-upload/.test(a.name)
      )
    ).toEqual([])
    expect(readFileSync(clientManifestFile, 'utf8')).not.toMatch(
      /pages\/docs\/|workspace\/templates|features\/editor\/|katex\//
    )
  })
})
