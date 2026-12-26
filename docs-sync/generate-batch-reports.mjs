#!/usr/bin/env node
/**
 * Generates batch reports with doc-claims evidence from batches.json.
 * Run: node docs-sync/generate-batch-reports.mjs
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const batches = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs-sync/batches.json'), 'utf8'))
const docClaims = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs-sync/doc-claims.json'), 'utf8'))
const reportsDir = path.join(ROOT, 'docs-sync/reports')
fs.mkdirSync(reportsDir, { recursive: true })

const claimsForBatch = (batchFiles) => {
  const fileSet = new Set(batchFiles)
  return docClaims.claims.filter((c) => c.sourceFiles.some((f) => fileSet.has(f)))
}

for (const batch of batches.batches) {
  const claims = claimsForBatch(batch.files)
  const fileList = batch.files.map((f) => `- ${f}`).join('\n')
  const evidenceRows = claims
    .map((c) => `| ${c.id} | \`${c.docFile}\` | ${c.evidenceHint} |`)
    .join('\n')

  // 文件与证据取自当前清单。是否通过以实际执行的校验为准。
  const statements = claims.map((c) => ' - **' + c.id + '** ' + c.claim).join('\n')
  const report = `# Batch ${batch.id} · ${batch.name}

## 源文件（${batch.files.length}）

${fileList}

## 文档声明（${claims.length}）

${statements || '本组没有直接引用。'}

## 声明与源码定位

| claim | 文档 | evidenceHint |
| --- | --- | --- |
${evidenceRows || '| — | — | 无直接关联 claim |'}

请运行 \`pnpm docs:sync:check --batch ${batch.id}\` 校验当前工作区。
`
  fs.writeFileSync(path.join(reportsDir, `batch-${batch.id}.md`), report)
}

console.log(`generated ${batches.batches.length} batch reports with doc-claims evidence`)
