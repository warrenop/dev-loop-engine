/** M2 pack e2e:① 坏 pack 被 zod 拒(loadPack 抛错);② 一个自定义 2-gate pack 能数据驱动跑通。
 * 运行:node test/pack.e2e.mjs(需先 npm run build) */
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
let pass = 0, fail = 0;
const check = (l, c) => { if (c) { pass++; console.log("  ✓ " + l); } else { fail++; console.log("  ✗ " + l); } };

const root = await fs.mkdtemp(path.join(os.tmpdir(), "ale-pack-"));
process.env.DEV_LOOP_ROOT = root;
const { loadPack } = await import("../dist/loop-pack.js");

// ① 默认 pack 正常
const def = await loadPack("default");
check("默认 pack 加载、含 7 阶段", def.phases.size === 7);

// ② 坏 pack(缺 matchers / phases 空)被拒
const loopsDir = path.join(root, ".dev-loop", "loops");
await fs.mkdir(loopsDir, { recursive: true });
await fs.writeFile(path.join(loopsDir, "bad.json"), JSON.stringify({ name: "bad", phases: [] }), "utf8");
let threw = false;
try { await loadPack("bad"); } catch { threw = true; }
check("坏 pack(phases 空 + 缺 matchers)被 zod 拒、loadPack 抛错", threw);

// ③ 自定义合法 pack:项目覆盖,数据驱动
await fs.writeFile(path.join(loopsDir, "mini.json"), JSON.stringify({
  name: "mini",
  matchers: { ok: "ok|done", negate: "no" },
  phases: [
    { id: "INTAKE", gate: [{ rule: "artifact-min-chars", artifact: "context-map", min: 10 }] },
    { id: "DONE", terminal: true },
  ],
}), "utf8");
const mini = await loadPack("mini");
check("自定义 pack:项目覆盖生效(mini, 2 阶段)", mini.name === "mini" && mini.phases.size === 2);
check("自定义 pack:gate 规格可读", mini.phases.get("INTAKE").gate[0].min === 10);

const { checkTransition } = await import("../dist/gates.js");
// 自定义 pack 的 gate 引用了不存在的 matcher "ghost":应 fail-safe 拦截、绝不抛错
await fs.writeFile(path.join(loopsDir, "badmatcher.json"), JSON.stringify({
  name: "badmatcher",
  matchers: { negate: "no" },
  phases: [
    { id: "INTAKE", gate: [{ rule: "evidence-matches", matcher: "ghost", rejectNegation: true }] },
    { id: "CLARIFY" },
    { id: "DONE", terminal: true },
  ],
}), "utf8");
const bm = await loadPack("badmatcher");
let threwGate = false, res = null;
try { res = checkTransition({ phase: "INTAKE", artifacts: {}, approvals: { plan: false } }, "CLARIFY", "anything", bm); } catch { threwGate = true; }
check("未知 matcher:checkTransition 不抛错且闸门 fail-safe 拦截", !threwGate && !!res && res.ok === false);

// ===== M3:自定义阶段 pack 驱动 checkTransition(证明可插拔阶段)=====
await fs.writeFile(path.join(loopsDir, "triphase.json"), JSON.stringify({
  name: "triphase",
  matchers: { ok: "ok|done", negate: "no" },
  phases: [
    { id: "SCOPE", gate: [{ rule: "artifact-min-chars", artifact: "context-map", min: 5 }] },
    { id: "BUILD", gate: [{ rule: "artifact-min-chars", artifact: "progress", min: 5 }] },
    { id: "SHIP", terminal: true },
  ],
}), "utf8");
const tri = await loadPack("triphase");
check("自定义阶段:order = [SCOPE,BUILD,SHIP]", JSON.stringify(tri.order) === JSON.stringify(["SCOPE", "BUILD", "SHIP"]));

const st = (phase, artifacts = {}) => ({ phase, artifacts, approvals: {} });
check("自定义阶段:SCOPE->BUILD 不足被拦", checkTransition(st("SCOPE"), "BUILD", undefined, tri).ok === false);
check("自定义阶段:SCOPE->BUILD 足量放行", checkTransition(st("SCOPE", { "context-map": { written: true, chars: 5 } }), "BUILD", undefined, tri).ok === true);
check("自定义阶段:SCOPE->SHIP 跳阶被拒", checkTransition(st("SCOPE", { "context-map": { written: true, chars: 5 } }), "SHIP", undefined, tri).ok === false);
check("自定义阶段:SHIP terminal 不能 advance", checkTransition(st("SHIP"), "BUILD", undefined, tri).ok === false);
check("自定义阶段:未知目标阶段被拒(unknown-phase)", (() => { const r = checkTransition(st("SCOPE"), "GHOST", undefined, tri); return r.ok === false && r.reasonKey === "unknown-phase"; })());

await fs.rm(root, { recursive: true, force: true });
console.log(`\npack e2e 结果:${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
