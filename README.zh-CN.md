# Dev Loop Engine(DLE)

> 🌐 [English](README.md) · **中文(当前)**

一套从 6 个真实开发 session 提炼出的**跨 Agent 开发循环引擎**:把每次「需求 → 交付」标准化成六阶段循环,并用「工作记忆落盘 + 阶段即时下发 + 计划/实现分上下文」三招显著降低 token 与散乱工具调用。

它让机制与内容彻底分离:英文默认、每段阶段 / 闸门 / playbook 都是可覆盖的数据、阶段集合本身可插拔。

可装进 **Cursor / Claude Code / 通用 AGENTS.md / Windsurf / Cline**。

## 亮点

| 能力 | 它带来什么 |
|---|---|
| **国际化 —— 英文默认** | 引擎运行面文案(playbook / 闸门报错 / status / 工具描述)不再写死中文。英文为出厂默认;`zh-CN` 是逐字保留的语言包;任意第三语言只是再加一个文件。可经 env / profile / `dev_start` 切换。 |
| **去个人化默认** | 默认 profile 移除个人引用(私有技能、「**你的** CLAUDE.md」、「PRD + 多端」假设),换成中立表述。原口味原样保留在 `engine/profiles/warren.json`(可选启用)。 |
| **声明式闸门** | 六个闸门改为在固定的 **5 个闸门原语**之上用**数据**表达,经 zod 校验 —— 不再是写死的 TypeScript。 |
| **可插拔阶段(loop pack)** | 阶段集合、顺序、闸门来自运行期解析的 **loop pack**,而非编译期 enum。把一个 pack 放进项目即可重定义循环 —— 甚至是非六阶段的。 |

最终得到机制(代码)与内容(数据)的干净切分:

```
引擎(代码 = 机制,零业务文案)              内容(数据 = 可覆盖,零代码)
├ 状态机:顺序 / 回退 / 不跳阶              ├ Loop pack(结构):阶段 + 顺序 + 闸门 + budgeted/terminal
├ 字数 & 正则校验执行器                     ├ Pack 语言文件(文案):playbook / reminder / 工具描述 / 报错 / 匹配词
├ 预算计数 · 产物落盘 · MCP 壳             └ Profile(项目):stack / verify / budgets / intake / conventions
└ 闸门原语库(固定 · 安全 · 带参)
```

## 它解决什么(来自实测,详见 [docs/ANALYSIS.md](docs/ANALYSIS.md))

- 探索类调用(Read/Grep/Glob/语义)占全部工具调用 **50–82%**,且结果永久驻留对话。
- `conversation` 区占单 session 总开销 ~74%,常冲到 90K+。
- 固定开销每 session ~34K(Rules 11.6K + Skills 10K + …)。

## 三层架构

1. **协议**(`protocol/dev-loop-protocol.md`)——跨 Agent 的六阶段规范,纯 markdown,无 MCP 时可降级直接用。
2. **产物外置**(`.dev-loop/<任务>/`)——`context-map.md` / `plan.md` / `progress.md` 把工作记忆写到磁盘而非对话。**省 token 核心。**
3. **MCP 引擎**(`engine/`,Node/TS)——按阶段即时下发 playbook、校验闸门、维护预算与产物。常驻规则只需一个指针指向它。

## 六阶段与声明式闸门

`INTAKE 录入 → CLARIFY 澄清 → INVESTIGATE 调研 → PLAN 计划 → IMPLEMENT 实现 → VERIFY 验证 → DONE 完成`

每个阶段有**闸门**(如未澄清不进调研、未获批不进实现、无证据不算完)和(调研阶段)**探索预算**。闸门由一组固定、可审计的原语拼装:

| 原语 | 通过条件 |
|---|---|
| `artifact-written` | 该产物已写入 |
| `artifact-min-chars` | 已写入**且** `chars >= min` |
| `evidence-matches` | evidence 命中匹配词(可选拒绝否定式) |
| `evidence-or-artifact` | evidence 命中 / 够长,**或**产物够长 |
| `approval` | `approvals[flag]` 已置位,或 evidence 命中 —— 且通过时置位该 flag |

> 原语是代码里的固定函数,由 pack **声明式**引用。新增一个 = 改代码 + PR(可审),**不是**让用户在运行期写表达式或 DSL。这正是防止滑向「任意代码插件」的护栏。

> **先分诊:** 纯查询 / 问答与琐碎的一行改动跳过循环;只有功能开发、查 bug、重构才进循环(调研重的任务最省)。若 5–10 次工具调用就能答,别套循环。

## 快速安装(无需 npm 账号)

每台机器克隆一次并装依赖(`npm install` 自动构建),再到目标项目根一行装好:

```bash
git clone https://github.com/warrenop/dev-loop-engine.git && cd dev-loop-engine/engine && npm install
node "$(pwd)/dist/index.js" init cursor --project /路径/到/你的项目   # 或 claude-code / windsurf-cline / agents-md
```

可选参数:`--profile <name>`(如 `warren`)与 `--lang en|zh-CN`(安装对应语言,并把 `DEV_LOOP_LANG` 写进 mcp env)。`init` 会写入规则/命令、把本机 node 入口写进 mcp 配置(路径自动填对)、**装探索预算 hook**(host 自动计数)、落地协议。卸载同样一行:`node <DLE>/engine/dist/index.js uninstall cursor --project .`(精准移除,保留你的 `.dev-loop/` 数据)。详见 [docs/USAGE.md](docs/USAGE.md)。

## 语言

引擎运行面**默认英文**。要跑中文(或任意已装语言):

- **按宿主:** 在 mcp env 里设 `DEV_LOOP_LANG=zh-CN`(或让 `init --lang zh-CN` 自动写入);
- **按任务:** 给 `dev_start` 传 `lang` 参数;
- **按项目:** 在 profile 里加 `lang` 字段。

优先级:`dev_start(lang)` → `profile.lang` → `DEV_LOOP_LANG` → pack 的 `defaultLang` → `en`。引擎自带 `en`(出厂默认)与 `zh-CN`(逐字保留原文)两个包;第三语言只是再加一个 `default.<lang>.json`。

## 自定义 loop pack

循环即数据。把一个 pack 放进项目即可覆盖内置默认 —— 无需改源码:

```
<项目>/.dev-loop/loops/<name>.json         # 结构(语言无关)
<项目>/.dev-loop/loops/<name>.<lang>.json  # 对应语言的文案
```

分层解析:**项目覆盖 → 包内(`engine/loops/`)→ 内置默认**。结构文件 = `matchers` + `phases[].{ id, budgeted?, terminal?, gate[] }`,每条 `gate` 引用上面 5 个原语之一。由于阶段数组在运行期驱动 `PHASE_ORDER`,一个 pack 可定义**不同的**阶段集合与顺序 —— 不止是给六阶段换措辞。Pack 经 zod 校验;坏 pack 会被拒绝,不会被默默跑。

## 目录

```
protocol/dev-loop-protocol.md     协议(核心规范 / 降级用)
engine/                             MCP 引擎(dev_start/status/record/budget/advance/resume)
  loops/default.json                loop pack —— 结构(阶段 + 闸门 + 匹配词)
  loops/default.{en,zh-CN}.json     loop pack —— 各语言文案
  profiles/default.json             中立内置 profile
  profiles/warren.json              原「PRD + 多端」口味(可选启用)
profiles/example_project.json       针对你仓库的定制(技术栈/验证命令/模块/预算)
adapters/                           各 Agent 安装件:cursor / claude-code / agents-md / windsurf-cline
docs/USAGE.md                       安装与日常使用说明
docs/ANALYSIS.md                    优化分析(证据)
```

## 各 Agent 支持情况

引擎(六阶段 / 闸门 / 预算 / `dev_resume`)对所有 Agent 通用,差异只在「怎么触发」。装法统一:`init <agent>`(见上)。

| Agent | `/loop` 命令 | 批准后续跑 | MCP 配置 |
|---|---|---|---|
| Cursor | ✅ | `/clear` + `/loop` 无参 | 项目 `.cursor/mcp.json` |
| Claude Code | ✅ | **自动派 subagent**(无需 /clear) | 项目 `.mcp.json` |
| Windsurf / Cline | ❌(常驻规则) | 新对话调 `dev_resume` | **全局**(手动) |
| 通用 AGENTS.md | ❌(常驻规则) | 新对话调 `dev_resume` | 由所在客户端 |

> **探索预算自动计数(host hook,`init` 自动装)**:Claude Code 全自动(Read/Grep/Glob,`PreToolUse`)、Cursor 仅文件读取(`beforeReadFile`;原生搜索无 hook)、其余手动 `dev_budget`。默认 `warn`,可 `DEV_LOOP_BUDGET_ENFORCE=block` 改硬拦。详见 USAGE 第 4 节。

完整差异表、安装与用法见 **[docs/USAGE.md](docs/USAGE.md)**。

---

> **状态。** 引擎运行面与宿主 i18n 入口(`init --lang`)已英文默认、数据化。部分宿主素材 —— 适配器 snippet、`docs/USAGE.md`、协议 markdown —— 仍在英文化中,当前以原始中文随包发布。
