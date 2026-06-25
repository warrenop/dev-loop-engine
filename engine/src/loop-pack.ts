import { promises as fs } from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { projectRoot } from "./state.js";

const GateSpecSchema = z.object({ rule: z.string(), msg: z.string().optional() }).passthrough();
const PhaseSpecSchema = z.object({
  id: z.string(),
  budgeted: z.boolean().optional(),
  terminal: z.boolean().optional(),
  gate: z.array(GateSpecSchema).optional(),
});
const PackSchema = z.object({
  name: z.string(),
  matchers: z.record(z.string()),
  phases: z.array(PhaseSpecSchema).min(1),
});

export type GateSpec = z.infer<typeof GateSpecSchema>;
export type PhaseSpec = z.infer<typeof PhaseSpecSchema>;

export interface LoopPack {
  name: string;
  matchers: Record<string, RegExp>;
  phases: Map<string, PhaseSpec>;
  order: string[];                           // 阶段 id 顺序(= phases 数组顺序)
  approvalGrantedAt: Record<string, number>; // approval flag -> 授予它的阶段下标
}

const here = path.dirname(fileURLToPath(import.meta.url)); // engine/dist
const packagedLoopsDirs = [
  path.resolve(here, "..", "loops"),
  path.resolve(here, "..", "..", "loops"),
];

const cache = new Map<string, LoopPack>();

function compile(raw: z.infer<typeof PackSchema>): LoopPack {
  const matchers: Record<string, RegExp> = {};
  for (const [k, v] of Object.entries(raw.matchers)) matchers[k] = new RegExp(v, "i");
  const phases = new Map<string, PhaseSpec>();
  for (const p of raw.phases) phases.set(p.id, p);
  const order = raw.phases.map((p) => p.id);
  const approvalGrantedAt: Record<string, number> = {};
  raw.phases.forEach((p, i) => {
    for (const g of p.gate ?? []) {
      if ((g as any).rule === "approval" && typeof (g as any).flag === "string")
        approvalGrantedAt[(g as any).flag] = i;
    }
  });
  return { name: raw.name, matchers, phases, order, approvalGrantedAt };
}

async function readPack(p: string): Promise<LoopPack | null> {
  try {
    const parsed = PackSchema.parse(JSON.parse(await fs.readFile(p, "utf8")));
    return compile(parsed);
  } catch {
    return null;
  }
}

/** Load a loop pack by name (default "default"). Project override -> packaged. Throws if none found. */
export async function loadPack(name?: string | null): Promise<LoopPack> {
  const want = (name || "default").trim() || "default";
  const hit = cache.get(want);
  if (hit) return hit;
  const candidates = [
    path.join(projectRoot(), ".dev-loop", "loops", `${want}.json`),
    ...packagedLoopsDirs.map((d) => path.join(d, `${want}.json`)),
  ];
  for (const c of candidates) {
    const pk = await readPack(c);
    if (pk) {
      cache.set(want, pk);
      return pk;
    }
  }
  throw new Error(`loop pack not found or invalid: ${want}`);
}
