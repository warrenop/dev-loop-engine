import { LoopState, Phase } from "./state.js";
import { LoopPack, GateSpec } from "./loop-pack.js";

export interface GateResult {
  ok: boolean;
  /** catalog gates.<key> 的键;由调用方本地化为文案 */
  reasonKey?: string;
  /** reason 模板的插值参数 */
  reasonParams?: Record<string, string>;
  onPass?: (s: LoopState, evidence?: string) => void;
}

type Matchers = Record<string, RegExp>;

/** Fixed, safe gate primitives. A spec passes iff its primitive returns true. */
const PRIMITIVES: Record<string, (s: LoopState, ev: string | undefined, spec: any, m: Matchers) => boolean> = {
  "artifact-written": (s, _ev, spec) => !!s.artifacts[spec.artifact]?.written,
  "artifact-min-chars": (s, _ev, spec) => {
    const a = s.artifacts[spec.artifact];
    const requireWritten = spec.requireWritten !== false; // default true
    return requireWritten ? !!a?.written && a.chars >= spec.min : !!a && a.chars >= spec.min;
  },
  "evidence-matches": (_s, ev, spec, m) => {
    const matcher = m[spec.matcher];
    return !!ev && !!matcher && (!spec.rejectNegation || !m.negate?.test(ev)) && matcher.test(ev);
  },
  "evidence-or-artifact": (s, ev, spec, m) => {
    const matcher = m[spec.matcher];
    const evOk = !!ev && ((!!matcher && matcher.test(ev)) || ev.trim().length >= spec.minEvidence);
    const a = s.artifacts[spec.artifact];
    const artOk = !!a && a.chars >= spec.minArtifact;
    return evOk || artOk;
  },
  "approval": (s, ev, spec, m) => {
    const matcher = m[spec.matcher];
    return (
      !!s.approvals[spec.flag] ||
      (!!ev && !!matcher && (!spec.rejectNegation || !m.negate?.test(ev)) && matcher.test(ev))
    );
  },
};

/** onPass side-effects per primitive (only `approval` has one). */
function onPassOf(spec: GateSpec): ((s: LoopState) => void) | null {
  if (spec.rule === "approval") return (s) => { s.approvals[(spec as any).flag] = true; };
  return null;
}

/**
 * Data-driven gate check. Phase set / order / terminal come from `pack` at runtime.
 * Structural rules (order / backward / skip / terminal / approval-void) are generic.
 * Sync + pure. 返回 reasonKey;调用方用 catalog 本地化。
 */
export function checkTransition(state: LoopState, to: Phase, evidence: string | undefined, pack: LoopPack): GateResult {
  const order = pack.order;
  const from = state.phase;
  const fi = order.indexOf(from);
  const ti = order.indexOf(to);

  if (ti < 0) return { ok: false, reasonKey: "unknown-phase", reasonParams: { to } };
  if (pack.phases.get(from)?.terminal) return { ok: false, reasonKey: "done-terminal" };
  if (ti === fi) return { ok: false, reasonKey: "already-in", reasonParams: { from } };
  if (ti < fi) {
    // backward: void any approval granted at a phase index >= the target
    return {
      ok: true,
      onPass: (s) => {
        for (const [flag, gidx] of Object.entries(pack.approvalGrantedAt)) {
          if (ti <= gidx) s.approvals[flag] = false;
        }
      },
    };
  }
  if (ti > fi + 1)
    return { ok: false, reasonKey: "no-skip", reasonParams: { from, next: order[fi + 1] } };

  const specs = pack.phases.get(from)?.gate ?? [];
  const onPasses: ((s: LoopState) => void)[] = [];
  for (const spec of specs) {
    const fn = PRIMITIVES[spec.rule];
    if (!fn || !fn(state, evidence, spec, pack.matchers))
      return { ok: false, reasonKey: spec.msg || from };
    const op = onPassOf(spec);
    if (op) onPasses.push(op);
  }
  return { ok: true, onPass: onPasses.length ? (s) => onPasses.forEach((f) => f(s)) : undefined };
}
