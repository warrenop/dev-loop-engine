# Windsurf / Cline 接入 dev-loop MCP

两者都用 JSON 配置 MCP server,server 块相同:

```json
{
  "mcpServers": {
    "dev-loop": {
      "command": "node",
      "args": ["/abs/path/to/dev-loop-engine/engine/dist/index.js"],
      "env": { "DEV_LOOP_PROFILE": "example_project" }
    }
  }
}
```

放置位置:
- **Windsurf**:`~/.codeium/windsurf/mcp_config.json`(全局),或通过 Settings → MCP 添加。
- **Cline**:VS Code 里 Cline 面板 → MCP Servers → Configure,写入其 `cline_mcp_settings.json`。

规则文件:把 `.windsurf/rules/dev-loop.md`(Windsurf)或 `.clinerules/dev-loop.md`(Cline)放到项目根。

> 若 `.dev-loop/` 没出现在项目根,说明该 Agent 启动 MCP 时的工作目录不是项目根:在 `env` 里加 `"DEV_LOOP_ROOT": "/abs/项目路径"`。
