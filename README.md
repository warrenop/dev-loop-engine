# Dev Loop Engine (DLE)

> 🌐 **English (current)** · [中文](README.zh-CN.md)

A **cross-agent development-loop engine** distilled from 6 real coding sessions: it standardizes every "requirement → delivery" into a six-phase loop, and cuts token usage and scattered tool calls with three moves — **externalizing working memory to disk, serving phase playbooks just-in-time, and splitting plan vs. implementation into separate contexts**.

It keeps mechanism and content fully separated: English by default, every phase / gate / playbook is overridable data, and the phase set itself is pluggable.

Installs into **Cursor / Claude Code / generic AGENTS.md / Windsurf / Cline**.

## Highlights

| Capability | What it gives you |
|---|---|
| **i18n — English default** | Engine runtime prose (playbooks / gate errors / status / tool descriptions) is no longer hard-coded Chinese. English ships as the factory default; `zh-CN` is a verbatim language pack; any third language is just one more file. Switch via env / profile / `dev_start`. |
| **De-personalized defaults** | Personal references (private skills, "*your* CLAUDE.md", "PRD + multi-surface" assumptions) are removed from the default profile and replaced with neutral text. The original flavor is preserved verbatim in `engine/profiles/warren.json` (opt-in). |
| **Declarative gates** | The six gates are now expressed as **data** over a fixed library of **5 gate primitives**, zod-validated — instead of hard-coded TypeScript. |
| **Pluggable phases (loop packs)** | The phase set, order, and gates come from a **loop pack** resolved at runtime, not a compile-time enum. Drop a pack into your project to redefine the loop — even a non-six-phase one. |

The net result is a clean split between mechanism (code) and content (data):

```
Engine (code = mechanism, zero business prose)    Content (data = overridable, zero code)
├ state machine: order / back / no-skip           ├ Loop pack (structure): phases + order + gates + budgeted/terminal
├ char-count & regex check executors              ├ Pack language files (prose): playbook / reminder / tool desc / errors / matchers
├ budget counting · artifact I/O · MCP shell      └ Profile (project): stack / verify / budgets / intake / conventions
└ gate-primitive library (fixed · safe · params)
```

## What it solves (measured — see [docs/ANALYSIS.md](docs/ANALYSIS.md))

- Exploration calls (Read/Grep/Glob/semantic search) are **50–82%** of all tool calls, and every result stays in the conversation forever.
- The `conversation` segment is ~74% of a session's total cost, often ballooning past 90K tokens.
- Fixed overhead is ~34K tokens per session (Rules 11.6K + Skills 10K + …).

## Three-layer architecture

1. **Protocol** (`protocol/dev-loop-protocol.md`) — the cross-agent six-phase spec, pure markdown; usable directly (degraded mode) without MCP.
2. **Externalized artifacts** (`.dev-loop/<task>/`) — `context-map.md` / `plan.md` / `progress.md` write working memory to disk instead of the conversation. **The core token saver.**
3. **MCP engine** (`engine/`, Node/TS) — serves each phase's playbook just-in-time, enforces gates, tracks budget and artifacts. The always-on rule is just a tiny pointer to it.

## Six phases & declarative gates

`INTAKE → CLARIFY → INVESTIGATE → PLAN → IMPLEMENT → VERIFY → DONE`

Each phase carries a **gate** (e.g. no investigating before clarifying, no implementing before approval, not done without evidence) and, in INVESTIGATE, an **exploration budget**. Gates are assembled from a fixed, audited set of primitives:

| Primitive | Passes when |
|---|---|
| `artifact-written` | the artifact has been written |
| `artifact-min-chars` | written **and** `chars >= min` |
| `evidence-matches` | evidence matches the matcher (optionally rejecting negations) |
| `evidence-or-artifact` | evidence matches / is long enough, **or** the artifact is long enough |
| `approval` | `approvals[flag]` is set, or evidence matches — and sets the flag on pass |

> Primitives are fixed functions, referenced **declaratively** by the pack. Adding one is a code change + PR (auditable) — **not** a runtime expression or DSL. That is the guardrail against sliding into "arbitrary code plugins".

> **Triage first:** pure lookups / Q&A and trivial one-line edits skip the loop; only feature work, bug hunts, and refactors enter it (investigation-heavy tasks are where the loop saves the most). If 5–10 tool calls answer it, don't wrap it in a loop.

## Quick install (no npm account needed)

Clone once per machine and install deps (`npm install` builds automatically), then one line per target project root:

```bash
git clone https://github.com/warrenop/dev-loop-engine.git && cd dev-loop-engine/engine && npm install
node "$(pwd)/dist/index.js" init cursor --project /path/to/your/project   # or claude-code / windsurf-cline / agents-md
```

Optional flags: `--profile <name>` (e.g. `warren`) and `--lang en|zh-CN` (installs that language and writes `DEV_LOOP_LANG` into the mcp env). `init` writes the rules/commands, points the mcp config at your local node entry (absolute path filled in automatically), **installs the exploration-budget hook** (host-side auto-counting), and lays down the protocol. Uninstall is one line too: `node <DLE>/engine/dist/index.js uninstall cursor --project .` (surgical removal, keeps your `.dev-loop/` data). See [docs/USAGE.md](docs/USAGE.md).

## Language

The engine runtime is **English by default**. To run in Chinese (or any installed language):

- **per host:** set `DEV_LOOP_LANG=zh-CN` in the mcp env (or let `init --lang zh-CN` write it);
- **per task:** pass a `lang` argument to `dev_start`;
- **per project:** add a `lang` field to your profile.

Resolution order: `dev_start(lang)` → `profile.lang` → `DEV_LOOP_LANG` → the pack's `defaultLang` → `en`. The engine ships with `en` (factory default) and `zh-CN` (verbatim original prose) packs; a third language is just one more `default.<lang>.json`.

## Custom loop packs

The loop is data. Drop a pack into your project to override the built-in default — no source changes:

```
<project>/.dev-loop/loops/<name>.json         # structure (language-agnostic)
<project>/.dev-loop/loops/<name>.<lang>.json  # prose for that language
```

Resolution is layered: **project override → in-package (`engine/loops/`) → built-in default**. A structure file is `matchers` + `phases[].{ id, budgeted?, terminal?, gate[] }`, where each `gate` entry references one of the 5 primitives above. Because the phase array drives `PHASE_ORDER` at runtime, a pack can define a **different** set and order of phases — not just reword the six. Packs are zod-validated; a malformed pack is rejected, not silently run.

## Layout

```
protocol/dev-loop-protocol.md     protocol (core spec / degraded mode)
engine/                             MCP engine (dev_start/status/record/budget/advance/resume)
  loops/default.json                loop pack — structure (phases + gates + matchers)
  loops/default.{en,zh-CN}.json     loop pack — per-language prose
  profiles/default.json             neutral built-in profile
  profiles/warren.json              original "PRD + multi-surface" flavor (opt-in)
profiles/example_project.json       project profile (stack / verify command / modules / budget)
adapters/                           per-agent install kits: cursor / claude-code / agents-md / windsurf-cline
docs/USAGE.md                       install & day-to-day usage
docs/ANALYSIS.md                    optimization analysis (the evidence)
```

## Per-agent support

The engine (six phases / gates / budget / `dev_resume`) is universal across agents; only *how you trigger it* differs. Install is uniform: `init <agent>` (above).

| Agent | `/loop` command | Resume after approval | MCP config |
|---|---|---|---|
| Cursor | ✅ | `/clear` then `/loop` (no args) | project `.cursor/mcp.json` |
| Claude Code | ✅ | **auto-dispatch subagent** (no `/clear`) | project `.mcp.json` |
| Windsurf / Cline | ❌ (always-on rule) | call `dev_resume` in a new chat | **global** (manual) |
| Generic AGENTS.md | ❌ (always-on rule) | call `dev_resume` in a new chat | per host |

> **Exploration-budget auto-counting (host hook, installed by `init`):** Claude Code fully automatic (Read/Grep/Glob via `PreToolUse`), Cursor file reads only (`beforeReadFile`; native search has no hook), others manual `dev_budget`. Defaults to `warn`; set `DEV_LOOP_BUDGET_ENFORCE=block` to hard-block. See USAGE §4.

Full capability table, install, and usage in **[docs/USAGE.md](docs/USAGE.md)**.

---

> **Status.** The engine runtime and the host i18n entry point (`init --lang`) are English-by-default and data-driven. Some host-side material — adapter snippets, `docs/USAGE.md`, and the protocol markdown — is still being translated to English-default and currently ships in its original Chinese.
