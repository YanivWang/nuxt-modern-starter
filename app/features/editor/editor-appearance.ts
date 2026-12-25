/*
  【文件职责】
    将 app design token（--app-*）映射为 YanivEditor customAppearanceVars（--ye-*）。
    使用 CSS var 引用，主题切换时编辑器自动跟随。

  【架构位置】
    登录产品区 — app/features/editor，EditorWorkspace 消费。
*/

/**
 * CSS var 链式引用 --app-*，主题切换时 YanivEditor 自动跟随站点色板。
 *
 * 只映射站点需覆写的基础 token 与与库默认派生不一致的变量；
 * 库在 .yaniv-editor 根作用域已自动派生的别名（如 --ye-caret / --ye-link / --ye-toolbar-border /
 * --ye-table-border / --ye-hr-color / --ye-footer-text / --ye-code-text 等）不再重复声明。
 * tests/unit/editor-appearance.test.ts 拿已安装的库 CSS 逐条核对，防止升级后静默失效。
 */
export const editorCustomAppearanceVars: Record<string, string> = {
  '--ye-primary': 'var(--app-color-primary)',
  '--ye-primary-hover': 'var(--app-color-primary-hover)',
  '--ye-primary-light': 'var(--app-color-primary-subtle)',
  // 纸面(--ye-bg) 与画布(--ye-bg-secondary) 必须分层，否则文档区与背景糊成一片
  '--ye-bg': 'var(--app-color-bg)',
  '--ye-bg-hover': 'var(--app-color-fill-secondary)',
  '--ye-bg-secondary': 'var(--app-color-fill-secondary)',
  '--ye-bg-tertiary': 'var(--app-color-fill-tertiary)',
  '--ye-text': 'var(--app-color-text)',
  '--ye-text-secondary': 'var(--app-color-muted)',
  '--ye-text-muted': 'var(--app-color-subtle)',
  '--ye-border': 'var(--app-color-border)',
  '--ye-border-hover': 'var(--app-color-border-strong)',
  '--ye-danger': 'var(--app-color-danger)',
  '--ye-danger-bg': 'var(--app-color-danger-subtle)',
  '--ye-toolbar-bg': 'var(--app-color-bg)',
  '--ye-toolbar-btn-hover': 'var(--app-color-nav-hover-bg)',
  '--ye-toolbar-btn-active': 'var(--app-color-nav-active-bg)',
  '--ye-toolbar-btn-text': 'var(--app-color-text)',
  '--ye-toolbar-btn-disabled': 'var(--app-color-subtle)',
  '--ye-toolbar-dropdown-shadow': 'var(--app-shadow-dropdown)',
  '--ye-bubble-bg': 'var(--app-color-bg)',
  '--ye-bubble-shadow': 'var(--app-shadow-dropdown)',
  '--ye-code-bg': 'var(--app-color-fill-secondary)',
  '--ye-codeblock-bg': 'var(--app-color-fill-secondary)',
  '--ye-codeblock-text': 'var(--app-color-text)',
  '--ye-blockquote-bg': 'var(--app-color-fill-secondary)',
  '--ye-blockquote-border': 'var(--app-color-primary-border)',
  '--ye-selection': 'var(--app-color-primary-subtle)',
  '--ye-placeholder-color': 'var(--app-color-subtle)',
  '--ye-font-family': 'var(--app-font-sans)',
  '--ye-font-size': 'var(--app-text-md)',
  '--ye-line-height': 'var(--app-leading-relaxed)',
  '--ye-radius-sm': 'var(--app-radius-base)',
  '--ye-radius-md': 'var(--app-radius-medium)',
  '--ye-radius-lg': 'var(--app-radius-large)',
  '--ye-shadow-md': 'var(--app-shadow-elevation-2)',
  '--ye-table-header-bg': 'var(--app-color-fill-secondary)',
  '--ye-table-selected-bg': 'var(--app-color-primary-subtle)',
  '--ye-mark-bg': 'var(--app-color-warning-subtle)',
  '--ye-footer-bg': 'var(--app-color-bg)',
  '--ye-outline-title-color': 'var(--app-color-text)'
}
