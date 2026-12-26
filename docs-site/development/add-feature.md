# 接入一个产品功能

1. 在 `app/api/` 定义命名适配器和响应类型。受保护接口使用 `createProductApiClient`，只传版本前缀之后的相对路径。更新契约以及成功和失败夹具。
2. 用 `app/features/<name>/` 收纳视图与域内状态。`api.ts` 仅作为门面，`index.ts` 仅导出页面级视图。处理加载、空数据、失败重试和身份切换。用户级缓存使用 `private:` 前缀。
3. 在 `app/pages/` 建立薄路由，设置 `layout: 'product'` 和 `middleware: 'auth'`，调用 `usePageSeo` 并传 `noindex: true`。需要工作台壳时可复用 `WorkspacePanel`。
4. 在 `config/routes.ts` 的 `pageRules` 登记产品路径，同步 `app/features/product-shell/config.ts` 的 `productNavItems` 以及启用语言的翻译。需要更改登录落点时调整 `config/site.ts` 的 `LOGIN_DESTINATION`。
5. 用携带查询参数和锚点的地址直达，验证登录回跳、切换语言、刷新、历史导航、登出和站点地图。新增路由后更新本项目的路由期望和文档。运行 `pnpm quality`、`pnpm test:coverage` 和 `pnpm test:e2e`。
