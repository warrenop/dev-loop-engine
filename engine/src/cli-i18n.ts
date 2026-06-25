/** cli / hook 共用的宿主集成消息表(引擎运行面文案在 catalog,不在这)。 */
export const CLI_LANGS = ["en", "zh-CN"] as const;

export function cliLang(explicit?: string | null): string {
  const c = (explicit || process.env.DEV_LOOP_LANG || "en").trim();
  return (CLI_LANGS as readonly string[]).includes(c) ? c : "en";
}

type Dict = Record<string, string>;
const MESSAGES: Record<string, Dict> = {
  en: {
    "usage": "usage: dev-loop-engine init <{agents}> --project <path> [--profile <name>] [--profile-file <path>] [--lang en|zh-CN]",
    "err.noAgent": "missing agent. {usage}",
    "err.noProject": "missing --project <path>. {usage}",
    "err.unknownAgent": "unknown agent \"{agent}\". options: {agents}",
    "err.noProjectDir": "--project dir does not exist: {project}",
    "err.noAssets": "built-in assets not found at {assets} (dev: run npm run build:assets first)",
    "err.noAssetsLang": "no assets for lang {lang} at {dir}",
    "err.noProfileFile": "--profile-file does not exist: {file}",
    "init.head": "▶ Installing Dev Loop → {label} · project {project} · profile={profile} · lang={lang}",
    "init.wrote": "  ✓ wrote {to}",
    "init.appended": "  ✓ appended into {to}",
    "init.skipSnippet": "  • {to} already has the dev-loop block, skipped",
    "init.mcp": "  ✓ merged mcp config → {to} (local node entry)",
    "init.claudeHook": "  ✓ installed budget hook → {to} (PreToolUse auto-counts Read/Grep/Glob; default warn)",
    "init.claudeAllow": "  ✓ allowed dev-loop MCP tools → {to} (permissions.allow, so auto-mode won't block dev_record)",
    "init.cursorHook": "  ✓ installed budget hook → {to} (beforeReadFile counts file reads; native search has no hook → still manual dev_budget)",
    "init.copyProfile": "  ✓ copied profile → {to}",
    "init.proto": "  ✓ laid down protocol → protocol/dev-loop-protocol.md",
    "init.globalNote": "\n⚠️ Windsurf / Cline keep MCP config globally, not in-project. Add this server block manually:",
    "init.globalWhere": "placement:",
    "init.globalWindsurf": "  - Windsurf: ~/.codeium/windsurf/mcp_config.json (or Settings → MCP)",
    "init.globalCline": "  - Cline: VS Code → Cline panel → MCP Servers → Configure (cline_mcp_settings.json)",
    "init.done": "\n✅ Done. After reloading the agent: new task → /loop; resume → /loop (no args) or call dev_resume.",
    "uninstall.head": "▶ Uninstalling Dev Loop ← {label} · project {project}",
    "uninstall.removed": "  ✓ removed {to}",
    "uninstall.skipMissing": "  • {to} not present, skipped",
    "uninstall.snippetKept": "  ✓ removed the dev-loop block from {to} (kept the rest)",
    "uninstall.snippetEmpty": "  ✓ removed the dev-loop block from {to} (file empty → deleted)",
    "uninstall.snippetNone": "  • {to} has no dev-loop block, skipped",
    "uninstall.mcpKept": "  ✓ removed dev-loop from {to} (kept other servers)",
    "uninstall.mcpEmpty": "  ✓ removed dev-loop from {to} (empty → deleted file)",
    "uninstall.mcpNone": "  • {to} has no dev-loop, skipped",
    "uninstall.claudeKept": "  ✓ removed budget hook + mcp allow from {to} (kept other settings)",
    "uninstall.claudeEmpty": "  ✓ removed budget hook + mcp allow from {to} (empty → deleted file)",
    "uninstall.claudeNone": "  • {to} has no dev-loop hook/allow, skipped",
    "uninstall.cursorKept": "  ✓ removed budget hook from {to} (kept other settings)",
    "uninstall.cursorEmpty": "  ✓ removed budget hook from {to} (empty → deleted file)",
    "uninstall.cursorNone": "  • {to} has no dev-loop hook, skipped",
    "uninstall.globalNote": "\n⚠️ Windsurf / Cline: remove the `dev-loop` entry from your global mcp config manually.",
    "uninstall.keepNote": "\nnote: .dev-loop/ (loop memory/artifacts) and protocol/dev-loop-protocol.md are kept; delete manually if you want.",
    "uninstall.done": "✅ Uninstall complete.",
    "warn.badJson": "  ⚠️ {label} is not valid JSON, backed up to {label}.bak and rewritten",
    "hook.budgetOver": "Dev Loop exploration budget exceeded: {key} {used}/{limit}. Stop scattering reads, write findings into context-map, then dev_advance to PLAN.",
  },
  "zh-CN": {
    "usage": `用法:dev-loop-engine init <{agents}> --project <path> [--profile <name>] [--profile-file <path>]`,
    "err.noAgent": "缺少 agent。{usage}",
    "err.noProject": "缺少 --project <path>。{usage}",
    "err.unknownAgent": "未知 agent \"{agent}\"。可选:{agents}",
    "err.noProjectDir": "--project 目录不存在:{project}",
    "err.noAssets": "找不到内置素材 {assets}(开发态请先 npm run build:assets)",
    "err.noAssetsLang": "找不到语言 {lang} 的资产:{dir}",
    "err.noProfileFile": "--profile-file 不存在:{file}",
    "init.head": "▶ 安装 Dev Loop → {label} · 项目 {project} · profile={profile} · lang={lang}",
    "init.wrote": "  ✓ 写入 {to}",
    "init.appended": "  ✓ 追加进 {to}",
    "init.skipSnippet": "  • {to} 已含 dev-loop 段,跳过",
    "init.mcp": "  ✓ 合并 mcp 配置 → {to}(本机 node 入口)",
    "init.claudeHook": "  ✓ 安装预算 hook → {to}(PreToolUse 自动计数 Read/Grep/Glob;默认 warn)",
    "init.claudeAllow": "  ✓ 允许 dev-loop MCP 工具 → {to}(permissions.allow,免被自动模式拦 dev_record)",
    "init.cursorHook": "  ✓ 安装预算 hook → {to}(beforeReadFile 数文件读取;原生搜索无 hook,未计→仍可手动 dev_budget)",
    "init.copyProfile": "  ✓ 拷入 profile → {to}",
    "init.proto": "  ✓ 落地协议 → protocol/dev-loop-protocol.md",
    "init.globalNote": "\n⚠️ Windsurf / Cline 的 MCP 配置在全局、不在项目内,需手动添加以下 server 块:",
    "init.globalWhere": "放置位置:",
    "init.globalWindsurf": "  - Windsurf:~/.codeium/windsurf/mcp_config.json(或 Settings → MCP)",
    "init.globalCline": "  - Cline:VS Code → Cline 面板 → MCP Servers → Configure(cline_mcp_settings.json)",
    "init.done": "\n✅ 完成。重载 Agent 后:新任务用 /loop,续跑用 /loop(无参)或直接调 dev_resume。",
    "uninstall.head": "▶ 卸载 Dev Loop ← {label} · 项目 {project}",
    "uninstall.removed": "  ✓ 删除 {to}",
    "uninstall.skipMissing": "  • {to} 不存在,跳过",
    "uninstall.snippetKept": "  ✓ 移除 {to} 的 dev-loop 段(保留其余内容)",
    "uninstall.snippetEmpty": "  ✓ 移除 {to} 的 dev-loop 段(文件已空 → 删除)",
    "uninstall.snippetNone": "  • {to} 无 dev-loop 段,跳过",
    "uninstall.mcpKept": "  ✓ 从 {to} 移除 dev-loop(保留其它 server)",
    "uninstall.mcpEmpty": "  ✓ 从 {to} 移除 dev-loop(已空 → 删除文件)",
    "uninstall.mcpNone": "  • {to} 无 dev-loop,跳过",
    "uninstall.claudeKept": "  ✓ 从 {to} 移除预算 hook + mcp 允许项(保留其它设置)",
    "uninstall.claudeEmpty": "  ✓ 从 {to} 移除预算 hook + mcp 允许项(已空 → 删除文件)",
    "uninstall.claudeNone": "  • {to} 无 dev-loop hook/允许项,跳过",
    "uninstall.cursorKept": "  ✓ 从 {to} 移除预算 hook(保留其它设置)",
    "uninstall.cursorEmpty": "  ✓ 从 {to} 移除预算 hook(已空 → 删除文件)",
    "uninstall.cursorNone": "  • {to} 无 dev-loop hook,跳过",
    "uninstall.globalNote": "\n⚠️ Windsurf / Cline:请手动从全局 mcp 配置移除 `dev-loop` 这一项。",
    "uninstall.keepNote": "\n注:`.dev-loop/`(循环工作记忆/产物)与 `protocol/dev-loop-protocol.md` 已保留;如需清理请手动删。",
    "uninstall.done": "✅ 卸载完成。",
    "warn.badJson": "  ⚠️ {label} 非合法 JSON,已备份为 {label}.bak 后重写",
    "hook.budgetOver": "Dev Loop 探索预算超限:{key} {used}/{limit}。停止散读,把已有发现写进 context-map,然后 dev_advance 到 PLAN。",
  },
};

export function tr(lang: string | undefined | null, key: string, params?: Record<string, string | number>): string {
  const dict = MESSAGES[cliLang(lang)] || MESSAGES.en;
  let s = dict[key] ?? MESSAGES.en[key] ?? key;
  if (key !== "usage" && s.includes("{usage}"))
    s = s.replace("{usage}", tr(lang, "usage", params));
  if (params) s = s.replace(/\{(\w+)\}/g, (_, k) => (k in params ? String(params[k]) : `{${k}}`));
  return s;
}
