# Batch 2 · app/lib/http + app/api

## 源文件（7）

- app/api/auth.ts
- app/api/clients.ts
- app/api/public.ts
- app/lib/http/client.ts
- app/lib/http/error.ts
- app/lib/http/headers.ts
- app/lib/http/types.ts

## 文档声明（20）

- **dataflow-001** 业务 API 统一返回 { code, message, data } 信封
- **dataflow-002** 三类 HTTP 客户端：createPublicApiClient、createAuthApiClient、createProductApiClient
- **dataflow-003** Product 客户端 401 时单飞 refresh 并重试一次
- **dataflow-004** 注册与登录分别取得账户和会话
- **dataflow-005** 读取用户和账户资料
- **dataflow-006** 修改资料走鉴权适配器
- **arch-004** 账户资料通过认证接口读取和更新
- **feature-001** 业务请求使用认证客户端
- **deploy-002** 独立验证注册、登录和昵称持久化
- **overview-001** createProductApiClient 定义在 app/api/auth.ts，经 createAuthApiClient 组合
- **index-001** 帮助页 FAQ 数据来自 config/content/faq.ts
- **index-002** 修改昵称不改变登录用户名
- **addapi-001** 公开 adapter 使用 createPublicApiClient，剥离 authorization/cookie
- **addapi-002** 认证请求实现在 app/api
- **ts-ov-002** 统一 API 信封 { code, message, data }
- **http-doc-001** HTTP client 强制标准 API 信封并校验 assertApiSuccess
- **http-doc-002** createProductApiClient 在 app/api/auth.ts
- **docs-conv-001** createProductApiClient 在 app/api/auth.ts 而非 clients.ts
- **docs-usage-002** getFaqItems 读取 config/content/faq.ts
- **code-placement-001** 请求实现和端点响应类型集中在 app/api，feature 只保留门面

## 声明与源码定位

| claim              | 文档                                   | evidenceHint                                                                                                                              |
| ------------------ | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| dataflow-001       | `docs-site/architecture/data-flow.md`  | app/lib/http/types.ts:3 (ApiResponse); app/lib/http/types.ts:17 (assertApiSuccess)                                                        |
| dataflow-002       | `docs-site/architecture/data-flow.md`  | app/api/clients.ts:4 (createPublicApiClient); app/api/clients.ts:10 (createAuthApiClient); app/api/clients.ts:20 (createProductApiClient) |
| dataflow-003       | `docs-site/architecture/data-flow.md`  | app/api/auth.ts:4 (createProductApiClient); app/api/auth.ts:4 (refreshAccessTokenOnce)                                                    |
| dataflow-004       | `docs-site/architecture/data-flow.md`  | app/api/auth.ts:10 (registerApi); app/api/auth.ts:10 (loginApi)                                                                           |
| dataflow-005       | `docs-site/architecture/data-flow.md`  | app/api/auth.ts:11 (fetchMeApi); app/api/auth.ts:11 (fetchProfileApi)                                                                     |
| dataflow-006       | `docs-site/architecture/data-flow.md`  | app/api/auth.ts:11 (updateProfileApi)                                                                                                     |
| arch-004           | `docs/architecture.md`                 | app/api/auth.ts:11 (fetchProfileApi); app/api/auth.ts:11 (updateProfileApi)                                                               |
| feature-001        | `docs-site/development/add-feature.md` | app/api/auth.ts:4 (createProductApiClient)                                                                                                |
| deploy-002         | `docs-site/deployment/overview.md`     | app/api/auth.ts:10 (registerApi); app/api/auth.ts:10 (loginApi); app/api/auth.ts:11 (updateProfileApi)                                    |
| overview-001       | `docs-site/architecture/overview.md`   | app/api/auth.ts:4 (createProductApiClient); app/api/auth.ts:12 (createAuthApiClient)                                                      |
| index-001          | `docs-site/index.md`                   | config/content/faq.ts:10 (faqItems); config/content/faq.ts:14 (getFaqItems)                                                               |
| index-002          | `docs-site/index.md`                   | app/api/auth.ts:11 (updateProfileApi)                                                                                                     |
| addapi-001         | `docs-site/development/add-api.md`     | app/api/clients.ts:4 (createPublicApiClient)                                                                                              |
| addapi-002         | `docs-site/development/add-api.md`     | app/api/auth.ts:4 (createProductApiClient)                                                                                                |
| ts-ov-002          | `docs-site/tech-stack/overview.md`     | app/lib/http/types.ts:3 (ApiResponse)                                                                                                     |
| http-doc-001       | `docs-site/tech-stack/http.md`         | app/lib/http/client.ts:39 (assertApiEnvelope); app/lib/http/client.ts:25 (assertApiSuccess)                                               |
| http-doc-002       | `docs-site/tech-stack/http.md`         | app/api/auth.ts:4 (createProductApiClient)                                                                                                |
| docs-conv-001      | `docs/conventions.md`                  | app/api/auth.ts:4 (createProductApiClient)                                                                                                |
| docs-usage-002     | `docs/usage.md`                        | app/api/public.ts:10 (getFaqItems); app/api/public.ts:27 (faqItems)                                                                       |
| code-placement-001 | `docs/code-placement.md`               | app/api/auth.ts:11 (fetchProfileApi); app/api/auth.ts:11 (updateProfileApi)                                                               |

请运行 `pnpm docs:sync:check --batch 2` 校验当前工作区。
