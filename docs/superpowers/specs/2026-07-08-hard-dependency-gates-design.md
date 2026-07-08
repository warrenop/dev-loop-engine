# 闸门硬依赖设计

> 将开发循环从"建议驱动"升级为"强制依赖"，解决探索预算、产物落盘、跨会话恢复三大问题。

## 背景

### 问题描述

基于 16 个真实开发 session 分析，发现三大问题：

1. **探索预算形同虚设**：超限后警告被无视，block 模式被绕过，阈值设置不合理
2. **产物落盘形同虚设**：Agent 倾向直接行动，不主动写 context-map/plan/progress
3. **跨会话恢复形同虚设**：`dev_resume` 后 Agent 直接跳过，不恢复上下文

### 根因分析

三个问题共同根因：**机制是"建议"而非"强制"，Agent 倾向忽略建议直接行动**。

### 解决方向

将闸门从"检查点"升级为"硬依赖"，阶段跳转必须满足产物条件。

## 设计

### 架构概述

```
├── loop pack 闸门配置（数据层）
│   ├── 新增 INVESTIGATE → PLAN：context-map 必须 ≥ 100 字符
│   ├── 强化 PLAN → IMPLEMENT：plan 必须 ≥ 200 字符 + approval
│   └── 强化 IMPLEMENT → VERIFY：progress 必须非空
│
├── gates.ts（逻辑层）
│   └── 新增原语：artifact-min-chars
│
├── resume.ts（恢复层）
│   └── 增强 buildResumeText：返回完整摘要 + 下一步指令
│
└── 入口分流（体验层）
    └── 完善三路分流：纯查询/小改动/完整循环
```

### 闸门强化

#### 默认 loop pack 闸门配置

```json
{
  "phases": [
    { "id": "INTAKE" },
    { "id": "CLARIFY" },
    { "id": "INVESTIGATE", "budgeted": true },
    {
      "id": "PLAN",
      "gate": [
        { "rule": "artifact-min-chars", "artifact": "context-map", "min": 100, "msg": "context-map-required" }
      ]
    },
    {
      "id": "IMPLEMENT",
      "gate": [
        { "rule": "artifact-min-chars", "artifact": "plan", "min": 200, "msg": "plan-required" },
        { "rule": "approval", "flag": "plan", "matcher": "plan-approved", "msg": "plan-approval" }
      ]
    },
    {
      "id": "VERIFY",
      "gate": [
        { "rule": "artifact-written", "artifact": "progress", "msg": "progress-required" }
      ]
    },
    { "id": "DONE", "terminal": true }
  ]
}
```

#### 新增闸门原语

| 原语 | 参数 | 含义 |
|-----|-----|-----|
| `artifact-min-chars` | `artifact`, `min`, `requireWritten?` | 产物已写入且字数 ≥ min |

**实现** (`gates.ts`)：

```typescript
PRIMITIVES["artifact-min-chars"] = (state, _ev, spec) => {
  const a = state.artifacts[spec.artifact];
  if (!a || !a.written) return false;
  if (spec.requireWritten !== false && a.chars < spec.min) return false;
  return true;
};
```

#### 预算超限行为约束

**场景**：INVESTIGATE 阶段预算耗尽（如 Read > 20 次）

**行为**：
- 继续允许 `dev_record` 写 context-map
- 禁止其他工具调用（除 `dev_status`/`dev_advance`）
- `dev_advance` 到 PLAN 时，闸门检查 context-map 是否满足条件

**实现位置**：host hook（`PreToolUse`）拦截超限调用，提示"请先用 dev_record 写 context-map"

### 恢复机制增强

#### 新输出结构

```markdown
# 🔄 Dev Loop 恢复

## 任务
<任务描述>

## 当前阶段: PLAN（计划）
> 阶段提示: 完成计划后调用 `dev_advance to=IMPLEMENT evidence="plan-approved"`

## 关键信息
- 上下文文件: `.dev-loop/<slug>/context-map.md` (已写入, 350 字符)
- 计划文件: `.dev-loop/<slug>/plan.md` (待批准, 280 字符)
- 进度文件: `.dev-loop/<slug>/progress.md` (空)

## 产物摘要
### context-map.md (最近写入)
<自动提取的前 200 字符 + "...">

### plan.md (待批准)
<自动提取的前 100 字符 + "...">

## 探索预算
Read: 18/20 (90% ⚠️ 近限)

## 下一步指令
**当前阶段要求**: 等待计划批准
**建议操作**:
1. 检查 plan.md 内容是否符合预期
2. 调用 `dev_advance to=IMPLEMENT evidence="plan-approved"` 批准并推进
```

#### 实现改动 (`resume.ts`)

```typescript
export async function buildResumeText(state: LoopState): Promise<string> {
  const cat = await loadCatalog(state.lang);
  const pack = await loadPack(state.loop);

  // 新增：读取产物摘要
  const contextMapBody = await readArtifactBody(state, "context-map");
  const planBody = await readArtifactBody(state, "plan");

  // 新增：构建摘要（截取前 N 字符）
  const contextMapSummary = contextMapBody.slice(0, 200);
  const planSummary = planBody.slice(0, 100);

  // 新增：下一步指令
  const nextPhase = nextPhaseOf(state.phase, pack.order);
  const phaseHint = cat.phases[state.phase].reminder;

  // 组装输出
  return [
    cat.ui["resume.title"],
    cat.ui["resume.task"] + state.task,
    cat.ui["resume.phase"] + `${state.phase}（${cat.phases[state.phase].title}）`,
    phaseHint,
    ...buildSummarySection(contextMapSummary, planSummary),
    ...buildBudgetSection(state),
    buildNextStepInstruction(state, nextPhase, cat),
  ].join("\n");
}
```

#### 调用方规则要求

入口规则新增强制步骤：

```markdown
## 必须恢复
- 新会话第一件事：调用 `dev_resume`
- 收到恢复输出后，阅读摘要理解当前位置
- 然后按"下一步指令"执行
```

### 入口分流完善

#### 三路分流设计

```
入口判断
├── 纯查询/问答 → 直接回答（不进循环）
│   检测词: "查询"、"是什么"、"怎么"、"解释"、"?"
│
├── 平凡单点改动 → 直接修改（不进循环）
│   检测词: "改一行"、"修 typo"、"加注释"
│   阈值: 5–10 次工具调用能完成
│
└── 需求/bug/重构 → 进完整循环
    调用 dev_start 开启六阶段
```

#### 入口规则更新

```markdown
## 入口分流（三路）

收到任务时，先判断：

### A. 纯查询/问答 → 直接答
- 特征：问事实、解释概念、查状态
- 关键词："查询"、"是什么"、"怎么用"、"?"
- 行为：直接回答，不调用 dev_start

### B. 平凡单点改动 → 直接改
- 特征：改一行、修 typo、小配置调整
- 阈值：预估 ≤ 10 次工具调用
- 行为：直接修改，完成后用 dev_budget 记录（可选）

### C. 需求/bug/重构 → 进循环
- 特征：多文件、跨模块、需调研
- 行为：调用 `dev_start task="<描述>"` 开启循环
- 阈值：预估 > 10 次调用或需探索多个文件
```

## 实现计划

### 改动清单

| 模块 | 改动 | 影响 |
|-----|-----|-----|
| `loops/default.json` | 新增 INVESTIGATE→PLAN、PLAN→IMPLEMENT、IMPLEMENT→VERIFY 闸门 | 数据层强制 |
| `gates.ts` | 新增 `artifact-min-chars` 原语 | 逻辑层支持 |
| `resume.ts` | 增强 `buildResumeText`，返回产物摘要 + 下一步指令 | 恢复层强化 |
| `state.ts` | 新增 `readArtifactBody` 函数 | 支持摘要提取 |
| `protocol/dev-loop-protocol.md` | 更新入口分流为三路 | 体验层优化 |
| 各 Agent 适配器 | 同步更新入口规则 | 体验层落地 |

### 文件变更

- `engine/loops/default.json` — 更新闸门配置
- `engine/src/gates.ts` — 新增原语实现
- `engine/src/resume.ts` — 增强输出结构
- `engine/src/state.ts` — 新增函数
- `protocol/dev-loop-protocol.md` — 更新协议
- `adapters/cursor/rules.md` — 更新入口规则
- `adapters/claude-code/rules.md` — 更新入口规则
- `adapters/agents-md/AGENTS.md` — 更新入口规则

## 预期效果

| 问题 | 解决方案 | 效果 |
|-----|-----|-----|
| 探索预算形同虚设 | 超限后唯一合法行为是写 context-map | 强制落盘 |
| 产物落盘形同虚设 | 闸门硬依赖，无法跳阶段 | 强制产出 |
| 跨会话恢复形同虚设 | `dev_resume` 输出完整摘要 | 无需重读文件 |

## 风险与缓解

| 风险 | 缓解措施 |
|-----|-----|-----|
| 小任务摩擦增大 | 入口分流完善，纯查询/小改动不进循环 |
| 产物字数阈值不合理 | 可通过自定义 loop pack 调整 |
| Agent 仍绕过闸门 | 闸门检查在引擎层，Agent 无法绕过 |
