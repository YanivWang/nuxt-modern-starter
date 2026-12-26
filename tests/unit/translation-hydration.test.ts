// 【文件职责】验证本地消息在 SSR、水合和语言切换期间始终作为文本显示。
import { createSSRApp, h, nextTick } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { expect, it } from 'vitest'
import { createAppI18n } from '../../i18n'

it('keeps interpolated text and following elements intact through hydration and locale changes', async () => {
  const title = '<b>Research & "Design"</b>'
  const makeApp = async () => {
    const { i18n, loadLocaleMessages } = createAppI18n()
    await loadLocaleMessages('en-US')
    i18n.global.mergeLocaleMessage('en-US', { caption: 'Document {title}' })
    i18n.global.setLocaleMessage('zh-CN', {
      ...i18n.global.getLocaleMessage('zh-CN'),
      caption: '文档 {title}',
      onlyInDefault: '默认 {title}'
    })
    expect(i18n.global.te('onlyInDefault', 'en-US')).toBe(false)
    const app = createSSRApp({
      render: () =>
        h('main', [
          h('p', i18n.global.t('caption', { title })),
          h('span', i18n.global.t('onlyInDefault', { title })),
          h('button', 'OK')
        ])
    })
    app.use(i18n)
    return { app, loadLocaleMessages }
  }
  const server = await makeApp()
  const html = await renderToString(server.app)
  expect(html).toContain('&lt;b&gt;Research &amp;')
  const host = document.createElement('div')
  host.innerHTML = html
  const fallback = host.querySelector('span')
  expect(fallback?.textContent).toBe('默认 ' + title)
  const button = host.querySelector('button')
  expect(button?.textContent).toBe('OK')
  const client = await makeApp()
  client.app.mount(host)
  try {
    expect(host.querySelector('p')?.textContent).toBe('Document ' + title)
    expect(host.querySelector('span')?.textContent).toBe('默认 ' + title)
    await client.loadLocaleMessages('zh-CN')
    await nextTick()
    expect(host.querySelector('p')?.textContent).toBe('文档 ' + title)
    expect(host.querySelector('span')).toBe(fallback)
    expect(fallback?.textContent).toBe('默认 ' + title)
    expect(host.querySelector('b')).toBeNull()
    expect(host.querySelector('main > button')).toBe(button)
  } finally {
    client.app.unmount()
  }
})
