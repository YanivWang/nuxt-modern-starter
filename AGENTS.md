# AGENTS.md

`nuxt-modern-starter` —— Nuxt 4 前端骨架。从它克隆出去的项目会继承这里的目录约定与门禁，
所以**这份文件的每一条都会被复制到下游**，改之前想清楚。

## 命令

```bash
pnpm dev
pnpm quality      # 全部门禁，提交前跑这个，不要只跑子集
```

`quality` 串起：lint / 私仓白名单 / format / stylelint / typecheck / i18n / depcruise /
契约 / docs-sync / build / test。

> **别用管道接 `tail`/`head` 看门禁输出**——那样拿到的是 `tail` 的退出码，红闸门会被当成绿的。
> 要么直接看，要么重定向到文件再取 `$?`。

## 代码放哪儿（写第一行之前先过这几条）

完整版见 `docs/code-placement.md`（含目录全图、依赖方向图与由来）。要点：

**「共享层」是两层，别当成一层：**

- **基础层**（`api` `lib` `stores` `utils` `composables` `types` + `components/base`）：
  **不许**依赖 `features/*`。一旦引了，那份通用能力就被关进那个 feature，
  别处要用只能反向 import。depcruise 的 `primitives-must-not-depend-on-features` 守。
- **外壳层**（`components/layout`）：**可以**依赖 features——把各 feature 组装进页面正是它的职责。

**判据按顺序问：**

1. **方向**（硬边界）：基础层 → features → pages；feature 之间不互相 import。
2. **请求**：请求实现一律 `app/api/`，feature 里只留 `api.ts` 门面；**响应类型跟着端点走**。
3. **技术能力还是业务代码**：把业务名词从签名里划掉还成立吗？它引了 `~/api/*`、业务类型、
   业务 store 吗？**技术能力 → 基础层，不看现在几个域在用**（按「只有一个域用就下沉」
   会让规则自己制造搬家）。
4. **业务代码归哪个域**：只讲一个域 → `features/<域>/`；本身是跨域业务概念（支付、会员、
   语言、作品）→ 基础层。**区分「它讲什么」和「它依赖什么」**——引了付费不代表它自己跨域。
5. **可达性可否决 3、4**：只要有一个消费方住在基础层，就必须留在基础层（否则违反 1）。
   这时记一笔：往往说明那个基础层文件本身该进 feature。
6. **域可以有子域**：域内部再分子模块时，子域之间同样不互相 import，它们共用的东西放
   `features/<域>/{stores,utils,types}` 域级共享层。
7. **搬家只由业务语义变化触发**，「多了一个消费方」不搬。

feature 内部：`components/` `composables/` `utils/` `types/` `stores/`（都是「只有本域用」的那份）、
`api.ts`（门面）、`index.ts`（对外唯一出口）。
**barrel 只放视图级入口**——塞进内部符号就退化成 Vite tree-shaking 警告的那种大 barrel。

## 页面是路由壳

`app/pages/**` 只做 `definePageMeta`、layout 选择、鉴权中间件、SEO / noindex、取路由参数，
然后挂一个 feature 的视图组件。业务逻辑不写在路由文件里。

## 纪律

1. **拿不准就查源码，不要猜。** 版本、契约、工具行为一律以源码、lockfile、实测报错为准。
2. **提交前跑全量门禁，不跑子集。**
3. **闸门必须做反向验证——通过不等于查过。** 新增或改动一条规则，注入一个真问题确认它报红，
   没做过反向验证的闸门不算数。
4. **方案没定不要动代码。** 架构、目录、命名这类改动先把方案说清楚再落地。

## 文档

| 文档                     | 内容                                                                                              |
| ------------------------ | ------------------------------------------------------------------------------------------------- |
| `docs/architecture.md`   | 目录职责、渲染策略、运行时流程（英文，权威）                                                      |
| `docs/conventions.md`    | 命名、页面与 feature 边界、请求、测试、工具链（英文）                                             |
| `docs/code-placement.md` | **代码放哪儿**：归属判据、目录全图、依赖方向图（中文，与下游仓库同源）                            |
| `docs/deployment.md`     | 部署                                                                                              |
| `docs/usage.md`          | 使用                                                                                              |
| `docs-site/`             | VitePress 完整架构与开发手册（中文，修改源码/文档后同步校验）                                     |
| `docs-sync/`             | 文档与代码一致性门禁（增删源文件跑 `pnpm docs:sync:manifest`，改文档跑 `pnpm docs:sync:extract`） |
