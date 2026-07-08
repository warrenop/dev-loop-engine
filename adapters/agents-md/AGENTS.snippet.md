<!-- 把下面这段加入项目根的 AGENTS.md(任何支持该约定的 Agent 都会读到) -->

## Dev Loop(开发循环)

本项目使用「Dev Loop」标准开发循环。对任何非平凡开发任务(需求实现 / bug 修复 / 重构):

- 若已接入 `dev-loop` MCP:先调 `dev_start`,严格按引擎返回的各阶段 playbook 执行,用 `dev_advance` 顺序推进六阶段 `INTAKE→CLARIFY→INVESTIGATE→PLAN→IMPLEMENT→VERIFY`,**闸门未过不跳阶段**;发现/计划/进度用 `dev_record` 落盘到 `.dev-loop/`;INVESTIGATE 先定位后精读、不重读、`dev_budget` 报量;计划获批后实现——改动小/无就本对话做完,有实质改动才换干净上下文(新对话/清空后调 `dev_resume`)。
- 若未接入 MCP:按 `protocol/dev-loop-protocol.md` 的六阶段与 G1–G7 护栏自律执行,同样把工作记忆写进 `.dev-loop/<任务>/`。

核心纪律:**工作记忆落盘而非堆对话;先定位后精读不重读;改动大才分上下文(新上下文后调 `dev_resume` 续跑)。**

### 入口分流(三路)

收到任务时,先判断:

1. **纯查询/问答** → 直接答。不进循环,调研后直接回答。
2. **平凡单点改动** → 直接改。预估 ≤ 10 次调用,直接修改。
3. **需求/bug/重构** → 进循环。调用 `dev_start task="<描述>"` 开启六阶段。
