# 快速开始

## 环境要求

| 工具 | 版本    |
| ---- | ------- |
| Node | 22.22.3 |
| pnpm | 11.25.0 |

`package.json` `engines` 要求 Node **>=22.22.3 <23**、pnpm **>=11.25.0 <12**；上表是验证过的版本。
精确版本锁定交给 `packageManager: pnpm@11.25.0`（corepack）与 `.nvmrc`，`engines` 用范围避免
补丁号不同就报 unsupported engine。

```bash
corepack enable
node -v   # 应 >= 22.22.3
pnpm -v   # 应 >= 11.25.0
```

## 安装与启动

```bash
git clone <repo-url> nuxt-modern-starter
cd nuxt-modern-starter
pnpm install
pnpm dev
```

浏览器访问：

- 默认中文：`http://localhost:3000`
- 英文：`http://localhost:3000/en`

默认读取 `.env.dev` 环境层。

## 克隆并启用模块

先更换 `config/site.ts` 的 `PROJECT_ID`、品牌名、Logo、分享图、主体、条款和站点地址。选好 `ACTIVE_LOCALES` 与受保护的 `LOGIN_DESTINATION`。本地使用 HTTP。生产构建和启动使用相同的 HTTPS 地址，API 地址以 `/api/v1` 结尾。不要将部署密钥写入仓库。

| 开关      | 默认为关闭，启用后重新构建             |
| --------- | -------------------------------------- |
| `about`   | 本地文案，使用界面语言                 |
| `help`    | 本地 FAQ，使用实际正文语言             |
| `news`    | 匿名列表和详情接口，SWR 和生产失效密钥 |
| `pricing` | 匿名定价接口，按帮助页开关显示链接     |

四项开关位于 `OPTIONAL_PAGES`。帮助、新闻和定价只收录启用语言中的简体中文和英文。归因和统计独立启用。默认七项账户接口就能验证注册、登录、刷新、读取用户、读取与更新资料和退出。

## 与后端 API 联调

若配合 `nuxt-modern-starter-api` 使用：

1. 在 **`nuxt-modern-starter-api` 后端仓库** 启动 Docker 栈（该仓库命令，常见为 `pnpm docker:dev`；与本前端 `pnpm docker:up:dev` 不同）
2. 保持前端 `.env.dev`：

```bash
NUXT_PUBLIC_API_BASE=http://localhost:2027/api/v1
```

对应 `nuxt.config.ts` `runtimeConfig.public.apiBase` 默认值。

3. 后端 CORS_ORIGINS 包含 `http://localhost:3000`
4. 登录后打开 `/workspace`，从账户入口进入 `/account` 并修改昵称。

## 常用命令

```bash
pnpm dev          # 本地开发（.env.dev）
pnpm test         # 单元测试
pnpm typecheck    # TypeScript 检查
pnpm lint         # ESLint
pnpm quality      # 发布前全量门禁
pnpm docs:dev     # 预览本文档站
```

## 30 分钟上手路径

1. **跑起来** — `pnpm install && pnpm dev`，浏览默认开放的首页、注册、登录（如需浏览价格、关于、帮助、新闻，请先在 `config/site.ts` 开启 `OPTIONAL_PAGES`）
2. **看架构** — 阅读 [项目概览](/guide/overview) 与 [架构总览](/architecture/overview)
3. 验证注册、登录、工作台、编辑昵称、退出及再次登录。
4. **接一个小需求** — 按 [添加公开页面](/development/add-page) 或 [添加功能模块](/development/add-feature) 动手

## 下一步

- [项目概览](/guide/overview) — 这个项目解决什么问题
- [目录结构](/architecture/directory) — 每个文件夹干什么
- [添加公开页面](/development/add-page) — 第一个开发任务
