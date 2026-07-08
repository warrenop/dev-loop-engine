import {
  ARTIFACT_FILES,
  ArtifactKey,
  LoopState,
  readArtifactBody,
} from "./state.js";
import { loadPack, LoopPack } from "./loop-pack.js";
import { Catalog, loadCatalog, fmt } from "./catalog.js";
import { nextPhaseOf } from "./index.js";

/** One inlined artifact block. Phase-gating is decided by the caller. */
async function artifactBlock(
  state: LoopState,
  key: ArtifactKey,
  emptyLabel: string
): Promise<string[]> {
  const file = ARTIFACT_FILES[key];
  const meta = state.artifacts[key];
  if (!meta?.written) return ["", `## ${file}`, emptyLabel];
  const body = (await readArtifactBody(state, key)).trim();
  return ["", `## ${file}`, body.length > 0 ? body : emptyLabel];
}

/**
 * Build the budget section lines for the resume output.
 * Shows used/limit pct, flags over-budget and near-limit (>=80%).
 */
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

/**
 * Build the "next step" instruction lines shown at the bottom of resume output.
 * Tells the agent what phase it is in and how to advance.
 */
function buildNextStepInstruction(
  state: LoopState,
  pack: LoopPack,
  cat: Catalog,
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

/**
 * Build the curated resume payload for the active loop's current phase:
 * header + current-phase playbook + inlined context-map (always) + plan (>= PLAN).
 * Read-only; never mutates state.
 */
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
  parts.push(...buildBudgetSection(state, cat));
  parts.push(...buildNextStepInstruction(state, pack, cat));
  return parts.join("\n");
}
