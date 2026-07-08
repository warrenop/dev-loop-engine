# 闸门硬依赖实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将开发循环从"建议驱动"升级为"强制依赖"，增强产物落盘和跨会话恢复机制。

**Architecture:** 微调现有闸门配置增强约束，增强 resume.ts 输出结构（预算信息 + 下一步指令），更新入口分流规则为三路。

**Tech Stack:** TypeScript, Node.js, MCP SDK, Zod

## Global Constraints

- 保持现有闸门原语不变（`artifact-min-chars` 已存在）
- 保持国际化结构（英文默认，zh-CN 支持）
- 保持三层架构（协议/产物/MCP引擎）
- TypeScript ES2022, Node16 模块解析
- 所有改动需通过现有测试（`npm test`）

---

## File Structure

| 文件 | 责任 | 改动类型 |
|-----|-----|---------|
| `engine/loops/default.json` | 闸门配置数据 | 修改阈值 |
| `engine/src/resume.ts` | 恢复输出构建 | 增强输出 |
| `engine/src/catalog.ts` | UI 文案 | 新增键值 |
| `engine/loops/default.en.json` | 英文文案 | 新增键值 |
| `engine/loops/default.zh-CN.json` | 中文文案 | 新增键值 |
| `protocol/dev-loop-protocol.md` | 协议文档 | 更新分流 |
| `adapters/agents-md/AGENTS.snippet.md` | 入口规则 | 更新分流 |

---

### Task 1: 微调闸门阈值

**Files:**
- Modify: `engine/loops/default.json:13-14`

**Interfaces:**
- Consumes: 现有闸门原语（无需改动）
- Produces: PLAN → IMPLEMENT 闸门增加 `min: 200` 字数要求

**Context:**
当前 PLAN → IMPLEMENT 闸门只检查 `plan` 是否写入，缺少字数要求。设计要求 plan ≥ 200 字符。

- [ ] **Step 1: 修改闸门配置**

编辑 `engine/loops/default.json`，将 PLAN 阶段的 `artifact-written` 改为 `artifact-min-chars`：

```json
{
  "id": "PLAN",
  "gate": [
    { "rule": "artifact-min-chars", "artifact": "plan", "min": 200, "msg": "plan-too-short" },
    { "rule": "approval", "flag": "plan", "matcher": "approve", "rejectNegation": true, "msg": "plan-unapproved" }
  ]
}
```

- [ ] **Step 2: 运行测试验证**

Run: `cd engine && npm test`
Expected: PASS（闸门原语已存在，配置变更不影响现有测试）

- [ ] **Step 3: Commit**

```bash
git add engine/loops/default.json
git commit -m "feat(gates): require plan >= 200 chars for IMPLEMENT phase

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 2: 增强 resume 输出 - 添加预算信息

**Files:**
- Modify: `engine/src/resume.ts:28-43`
- Modify: `engine/src/catalog.ts`（添加预算相关 UI 键）
- Modify: `engine/loops/default.en.json`
- Modify: `engine/loops/default.zh-CN.json`

**Interfaces:**
- Consumes: `LoopState.budgets`, `LoopState.used`
- Produces: `buildBudgetSection(state: LoopState): string[]`

- [ ] **Step 1: 添加 UI 文案键**

编辑 `engine/loops/default.en.json`，在 `ui` 部分添加：

```json
"ui": {
  // ... 现有键 ...
  "resume.budgetLabel": "## Exploration Budget",
  "resume.budgetLine": "{tool}: {used}/{limit} ({pct}%)",
  "resume.budgetOver": "{tool}: {used}/{limit} (⚠️ exceeded)",
  "resume.budgetNear": "{tool}: {used}/{limit} ({pct}% ⚠️ near limit)"
}
```

编辑 `engine/loops/default.zh-CN.json`，在 `ui` 部分添加：

```json
"ui": {
  // ... 现有键 ...
  "resume.budgetLabel": "## 探索预算",
  "resume.budgetLine": "{tool}: {used}/{limit} ({pct}%)",
  "resume.budgetOver": "{tool}: {used}/{limit} (⚠️ 已超限)",
  "resume.budgetNear": "{tool}: {used}/{limit} ({pct}% ⚠️ 近限)"
}
```

- [ ] **Step 2: 更新 catalog.ts 类型**

编辑 `engine/src/catalog.ts`，确保 Catalog 类型包含新增键：

```typescript
export interface Catalog {
  ui: Record<string, string>;
  // 确保 ui 包含 resume.budgetLabel, resume.budgetLine, resume.budgetOver, resume.budgetNear
}
```

- [ ] **Step 3: 实现 buildBudgetSection 函数**

编辑 `engine/src/resume.ts`，添加函数：

```typescript
function buildBudgetSection(state: LoopState, cat: Catalog): string[] {
  const lines: string[] = ["", cat.ui["resume.budgetLabel"]];
  for (const [tool, limit] of Object.entries(state.budgets)) {
    const used = state.used[tool] || 0;
    const pct = limit > 0 ? Math.round((used / limit) * 100) : 0;
    if (used > limit) {
      lines.push(fmt(cat.ui["resume.budgetOver"], { tool, used, limit }));
    } else if (pct >= 80) {
      lines.push(fmt(cat.ui["resume.budgetNear"], { tool, used, limit, pct }));
    } else {
      lines.push(fmt(cat.ui["resume.budgetLine"], { tool, used, limit, pct }));
    }
  }
  return lines;
}
```

- [ ] **Step 4: 在 buildResumeText 中调用**

编辑 `engine/src/resume.ts` 的 `buildResumeText` 函数，在返回前添加预算部分：

```typescript
export async function buildResumeText(state: LoopState): Promise<string> {
  const cat = await loadCatalog(state.lang);
  const pack = await loadPack(state.loop);
  const title = cat.phases[state.phase].title;
  const emptyLabel = cat.ui["resume.artifactEmpty"];
  const parts: string[] = [
    fmt(cat.ui["resume.header"], { task: state.task, phase: state.phase, title }),
    "",
    cat.phases[state.phase].playbook,
  ];
  parts.push(...(await artifactBlock(state, "context-map", emptyLabel)));
  if (pack.order.indexOf(state.phase) >= pack.order.indexOf("PLAN")) {
    parts.push(...(await artifactBlock(state, "plan", emptyLabel)));
  }
  // 新增：预算信息
  parts.push(...buildBudgetSection(state, cat));
  return parts.join("\n");
}
```

- [ ] **Step 5: 运行测试验证**

Run: `cd engine && npm test`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add engine/src/resume.ts engine/src/catalog.ts engine/loops/default.en.json engine/loops/default.zh-CN.json
git commit -m "feat(resume): add budget section to resume output

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 3: 增强 resume 输出 - 添加下一步指令

**Files:**
- Modify: `engine/src/resume.ts`
- Modify: `engine/src/index.ts`（提取 `nextPhaseOf` 函数导出）
- Modify: `engine/loops/default.en.json`
- Modify: `engine/loops/default.zh-CN.json`

**Interfaces:**
- Consumes: `LoopState.phase`, `LoopPack.order`, `Catalog.phases[].reminder`
- Produces: `buildNextStepInstruction(state, nextPhase, cat): string`

- [ ] **Step 1: 导出 nextPhaseOf 函数**

编辑 `engine/src/index.ts`，将 `nextPhaseOf` 函数移到 `resume.ts` 或导出：

```typescript
// 在 index.ts 中导出（或移动到 resume.ts）
export function nextPhaseOf(p: Phase, order: string[]): Phase | null {
  const i = order.indexOf(p);
  return i >= 0 && i < order.length - 1 ? order[i + 1] : null;
}
```

编辑 `engine/src/resume.ts`，导入：

```typescript
import { nextPhaseOf } from "./index.js";
// 或直接在 resume.ts 中定义
```

- [ ] **Step 2: 添加 UI 文案键**

编辑 `engine/loops/default.en.json`：

```json
"ui": {
  // ... 现有键 ...
  "resume.nextStepLabel": "## Next Step",
  "resume.currentPhaseHint": "**Current phase:** {hint}",
  "resume.nextPhaseCmd": "**To advance:** Call `dev_advance to={next} evidence=\"...\"`",
  "resume.lastPhaseHint": "**Phase:** {phase} (final phase, awaiting completion)"
}
```

编辑 `engine/loops/default.zh-CN.json`：

```json
"ui": {
  // ... 现有键 ...
  "resume.nextStepLabel": "## 下一步",
  "resume.currentPhaseHint": "**当前阶段:** {hint}",
  "resume.nextPhaseCmd": "**推进方法:** 调用 `dev_advance to={next} evidence=\"...\"`",
  "resume.lastPhaseHint": "**阶段:** {phase}（最后阶段，等待完成）"
}
```

- [ ] **Step 3: 实现 buildNextStepInstruction 函数**

编辑 `engine/src/resume.ts`：

```typescript
function buildNextStepInstruction(
  state: LoopState,
  pack: LoopPack,
  cat: Catalog
): string[] {
  const next = nextPhaseOf(state.phase, pack.order);
  const hint = cat.phases[state.phase]?.reminder || "";
  const lines: string[] = ["", cat.ui["resume.nextStepLabel"]];
  if (hint) {
    lines.push(fmt(cat.ui["resume.currentPhaseHint"], { hint }));
  }
  if (next) {
    lines.push(fmt(cat.ui["resume.nextPhaseCmd"], { next }));
  } else {
    lines.push(fmt(cat.ui["resume.lastPhaseHint"], { phase: state.phase }));
  }
  return lines;
}
```

- [ ] **Step 4: 在 buildResumeText 中调用**

编辑 `engine/src/resume.ts` 的 `buildResumeText`：

```typescript
export async function buildResumeText(state: LoopState): Promise<string> {
  const cat = await loadCatalog(state.lang);
  const pack = await loadPack(state.loop);
  // ... 现有代码 ...
  // 新增：下一步指令
  parts.push(...buildNextStepInstruction(state, pack, cat));
  return parts.join("\n");
}
```

- [ ] **Step 5: 运行测试验证**

Run: `cd engine && npm test`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add engine/src/resume.ts engine/src/index.ts engine/loops/default.en.json engine/loops/default.zh-CN.json
git commit -m "feat(resume): add next step instruction to resume output

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 4: 更新协议文档 - 入口分流细化

**Files:**
- Modify: `protocol/dev-loop-protocol.md:14-24`

**Interfaces:**
- Consumes: 无
- Produces: 更清晰的三路分流描述

- [ ] **Step 1: 更新入口分流章节**

编辑 `protocol/dev-loop-protocol.md`，更新"开跑前:任务分流"章节：

```markdown
## 开跑前:任务分流(三路)

不是所有任务都该进循环。先判断任务类型:

### A. 纯查询/问答 → 直接答(不进循环)
- 特征:问事实、解释概念、查状态
- 关键词:"查询"、"是什么"、"怎么用"、"?"
- 行为:调研后直接回答,不调用 dev_start

### B. 平凡单点改动 → 直接改(不进循环)
- 特征:改一行、修 typo、小配置调整
- 阈值:预估 ≤ 10 次工具调用
- 行为:直接修改,完成后用 dev_budget 记录(可选)

### C. 需求/bug/重构 → 进循环
- 特征:多文件、跨模块、需调研
- 行为:调用 `dev_start task="<描述>"` 开启循环
- 阈值:预估 > 10 次调用或需探索多个文件

> 阈值经验:预计需要**多文件调研 + 实质代码改动**才进循环;5–10 次工具调用能答完的别套循环。
```

- [ ] **Step 2: Commit**

```bash
git add protocol/dev-loop-protocol.md
git commit -m "docs(protocol): refine three-way intake分流

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

### Task 5: 更新适配器入口规则

**Files:**
- Modify: `adapters/agents-md/AGENTS.snippet.md`

**Interfaces:**
- Consumes: 无
- Produces: 同步的入口分流规则

- [ ] **Step 1: 读取当前适配器规则**

Run: `cat adapters/agents-md/AGENTS.snippet.md`
Observe: 当前入口分流描述

- [ ] **Step 2: 更新入口分流**

编辑 `adapters/agents-md/AGENTS.snippet.md`，更新入口分流部分（具体内容根据当前文件调整，确保与协议一致）：

```markdown
## 入口分流(三路)

收到任务时,先判断:

### A. 纯查询/问答 → 直接答
不进循环,调研后直接回答。

### B. 平凡单点改动 → 直接改
预估 ≤ 10 次调用,直接修改。

### C. 需求/bug/重构 → 进循环
调用 `dev_start task="<描述>"` 开启六阶段。
```

- [ ] **Step 3: Commit**

```bash
git add adapters/agents-md/AGENTS.snippet.md
git commit -m "docs(adapters): sync intake分流 with protocol

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
```

---

## Self-Review Checklist

**1. Spec coverage:**
- ✅ 闸门强化（Task 1）
- ✅ resume 输出增强 - 预算信息（Task 2）
- ✅ resume 输出增强 - 下一步指令（Task 3）
- ✅ 入口分流完善（Task 4, 5）

**2. Placeholder scan:**
- ✅ 无 TBD/TODO
- ✅ 所有代码步骤有完整代码块
- ✅ 所有命令有预期输出

**3. Type consistency:**
- ✅ `buildBudgetSection` 返回 `string[]`，与 `artifactBlock` 一致
- ✅ `buildNextStepInstruction` 返回 `string[]`，与 `artifactBlock` 一致
- ✅ UI 键命名一致（`resume.*`）

---

## 预期效果

| 问题 | 解决方案 | 效果 |
|-----|-----|-----|
| 探索预算形同虚设 | resume 显示预算状态 | Agent 知晓预算消耗 |
| 产物落盘形同虚设 | PLAN → IMPLEMENT 增加 plan ≥ 200 | 强制产物内容充实 |
| 跨会话恢复形同虚设 | resume 输出下一步指令 | Agent 明确下一步操作 |