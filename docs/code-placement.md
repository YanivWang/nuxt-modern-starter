# 代码放哪儿：归属判据与目录职责

> 本文件用中文，与两个消费方仓库（`aippt-web-nuxt`、`gamma-project`）保持同一份规则，
> 便于三边逐条对照；`docs/architecture.md` 与 `docs/conventions.md` 仍是英文的目录级描述。
> 三份冲突时以 `docs/architecture.md` 为准。
>
> 判据 2026-09-09 在两个消费方仓库实跑校准，被改对的三处标在第二节 ③④⑥。

---

## 一、先认清：「共享层」是两层，不是一层

这是最容易错的地方，先说。

|            | 目录                                                                        | 能不能依赖 `features/*`                     |
| ---------- | --------------------------------------------------------------------------- | ------------------------------------------- |
| **基础层** | `api/` `lib/` `stores/` `utils/` `composables/` `types/`、`components/base` | **不能**。它们是不认识业务的通用能力        |
| **外壳层** | `components/layout`                                                         | **能**。把各 feature 组装进页面正是它的职责 |

基础层一旦 import 了 feature，那份通用能力就**被关进了那个 feature**——别处要用只能反向
import feature 内部实现。这条由 depcruise 的 `primitives-must-not-depend-on-features` 守，
做过真实注入的反向验证。

---

## 二、判据（按顺序问）

### ① 方向（硬边界，任何时候不能破）

```
基础层 → features/ → pages/            外壳层 → features/ 也可以
```

feature 之间不互相 import。`pnpm depcruise` 守。

### ② 发不发请求

- **请求实现** → 一律 `app/api/`（客户端工厂在 `app/api/clients.ts`）
- **feature 里只留门面** → `app/features/<域>/api.ts`。样本：
  `app/features/editor/api.ts` 的 `fetchEditorDocument` / `saveEditorDocument`
- **响应类型跟着端点走**，不要放在 feature 里再让 api 反向 import

### ③ 技术能力，还是业务代码（主轴）

两条检验，结论应当一致；不一致说明这段代码职责混了，先拆：

- **签名检验**：把业务名词从它的签名里划掉，语义还完整吗？
- **import 检验**（可机械判定）：它引了 `~/api/*`、业务类型、业务 store 吗？

**技术能力 → 基础层，不看现在几个域在用。**

> 判据被改对的第一处。原先写的是「只有一个域用就下沉」——那是**今天的事实**，不是代码的性质。
> 一个视口判定的 composable 今天只有一个域用，下沉进去，明天另一个域要用就得再上提，
> 规则自己制造搬家。真实反面样本：某个三个点的加载动画（零 import、纯展示）住在某 feature 下，
> 而共享的站内通知组件在用它——只能反向 import feature 内部。

### ④ 业务代码归哪个域

- **只讲一个域的业务** → `features/<域>/`
- **本身就是跨域业务概念**（支付、会员、语言、作品）→ 基础层

> 判据被改对的第二处：区分「它**讲**什么」和「它**依赖**什么」。
> 一段代码引了会员与付费，不代表它自己跨域——那是它依赖的跨域能力。看它讲的是谁的业务。

### ⑤ 可达性（可以否决 ③④）

**只要有一个消费方住在基础层，就必须留在基础层**，哪怕它是单域业务代码——否则违反 ①。
这时留个记号：往往说明**那个基础层文件本身该进 feature**，是更大的重构，先记账不动。

### ⑥ 域可以有子域，子域共用的东西放域级共享层

域内部再分子模块时（`features/<域>/<子域>/`），子域之间同样不互相 import，
但它们**真正共用**的东西放 `features/<域>/{stores,utils,types}` 域级共享层。

> 判据被改对的第三处。没有这一层，「只被本域用的业务状态」就无处安放，只能退回全局
> `app/stores`，那才是真正的错位。消费方仓库的 ppt 产品线正是这么退回去过。
> 开这个例外时要同步 depcruise 的 `no-cross-feature`，并验证例外没削弱跨 feature 的判定。

### ⑦ 搬家的触发条件

只有**业务语义变了**才搬。「多了一个消费方」不搬，除非触发 ⑤。规则本身不该制造搬来搬去。

---

## 三、目录全图

```
nuxt-modern-starter/
├── app/                        Nuxt 4 的 srcDir
│   ├── pages/                  ★ 只放路由壳：definePageMeta / layout / middleware /
│   │                             SEO / 取路由参数，然后挂一个 View。不写业务逻辑
│   ├── layouts/  middleware/  plugins/      Nuxt 约定目录
│   │
│   ├── features/               ★ 产品代码，按业务域切
│   │   └── <域>/
│   │       ├── components/       只有本域用的组件
│   │       ├── composables/      只有本域用的组合式函数
│   │       ├── utils/  types/  stores/
│   │       ├── api.ts            门面：转发 app/api
│   │       └── index.ts          barrel，对外唯一出口，★ 只放视图级入口
│   │                             （样本：`app/features/workspace/index.ts` 的 `WorkspaceDashboard`）
│   │
│   ├── components/             ★★ 两层
│   │   ├── base/                 基础层：不认识业务，**不许**引 features
│   │   └── layout/               外壳层：**可以**引 features
│   │
│   ├── composables/  utils/  types/  stores/     基础层：跨域共用
│   ├── api/                    ★ 唯一发请求的地方；响应类型也在这里
│   ├── lib/http/               底层传输设施
│   └── assets/styles/
│
├── config/                     站点元数据、路由表、主题令牌 —— 叶子层
├── i18n/                       词条 —— 叶子层
├── server/                     Nitro：SEO 路由、canonical 重定向
├── contracts/                  接口契约
├── scripts/  docs-sync/        门禁与文档同步工具链
└── tests/
```

依赖方向（箭头 = 谁依赖谁）：

```
              pages/                  只做装配
                ↑
        components/layout             外壳层，可以引 features
                ↑
            features/<域>/            域之间互不 import
                ↑
   api  lib  stores  composables  utils  types  components/base
                ↑
        config/        i18n/          叶子层
```

---

## 四、这套结构的由来

1. **社区基准**：`bulletproof-react` 推荐
   `src/{app,assets,components,config,features,hooks,lib,stores,types,utils}` +
   `features/<name>/{api,assets,components,hooks,stores,types,utils}`，并明令
   「features 之间不要互相 import，要组合就上抬到应用层」。本骨架一一对应，
   差别只有 `hooks` → Vue 叫 `composables`，以及多出 Nuxt 的 `pages/layouts/middleware/plugins`。

2. **Nuxt 的约定**：`pages` `layouts` `middleware` `plugins` `components` `composables` `utils`
   由框架决定。Nuxt 官方**没有**大型应用结构指南，所以 feature 这一层是社区方案，不是框架方案。

### 代价（选了 feature 结构就要付）

- **auto-import 不覆盖**：Nuxt 只自动导入 `app/` 根下的 `components/` `composables/` `utils/`，
  嵌套在 `app/features/**` 里的同名目录不会被自动导入，所以一律显式 import；
- **边界要靠工具守**：靠 depcruise 在门禁里守。bulletproof-react 同样靠 ESLint。

### barrel 不许长大

`pages/` 经 `features/<域>/index.ts` 挂载视图，由 depcruise 的 `pages-use-feature-barrels` 守。
但 bulletproof-react 已推翻「用 barrel 做 feature 公开面」的旧建议：

> "In the past, it was recommended to use barrel files to export all the files from a feature.
> However, it can cause issues for Vite to do tree shaking and can lead to performance issues."

保留这条规则的前提是 **barrel 足够小**（只放视图级入口）。一旦有人往里塞内部符号、
工具函数或别处的 store，它就退化成上面警告的那种大 barrel，那时换来的边界不抵代价。
