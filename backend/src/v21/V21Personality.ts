import type { CandidateCommand, CandidateState } from "./V21CandidateEngine.js";

const AXES = [["E", "I"], ["S", "N"], ["T", "F"], ["J", "P"]] as const;
export type Dimension = typeof AXES[number][number];
export type Scores = Readonly<Record<Dimension, number>>;
export type PersonalityType = `${"E" | "I"}${"S" | "N"}${"T" | "F"}${"J" | "P"}`;
type Mapping = Readonly<{ scores: Readonly<Partial<Scores>>; repeat: "always" | "once" }>;
export interface PersonalityRules {
  readonly mapping: Readonly<Record<string, Mapping | null>>;
  /** 缺少對應表項目時的明確政策；正式版可選 reject 防止漏配。 */
  readonly unmapped: "reject" | "unscored";
  readonly tie: "lastChoice" | "fallback" | "unresolved";
  /** 無相關歷史或 fallback 同分時，明確提供每軸選擇；null 表示未定。 */
  readonly fallback: readonly [Dimension | null, Dimension | null, Dimension | null, Dimension | null];
}
export interface PersonalityState {
  readonly scores: Scores;
  readonly history: readonly { key: string; scores: Readonly<Partial<Scores>> }[];
  readonly result: null | { readonly axes: readonly (Dimension | null)[]; readonly type: PersonalityType | null };
}

export function personalityKey(state: CandidateState, command: CandidateCommand): string | null {
  switch (command.type) {
    case "main": return JSON.stringify(["main", state.day, command.step, command.choice]);
    case "action": return JSON.stringify(["action", command.patient, command.action, command.choice]);
    case "core": return JSON.stringify(["core", command.core, command.choice]);
    case "rescue": return JSON.stringify(["rescue", command.patient, command.choice]);
    case "mother": return JSON.stringify(["mother", command.plan]);
    default: return null;
  }
}

export function createPersonalityEngine(input: PersonalityRules) {
  const rules = structuredClone(input);
  if (!rules || !rules.mapping || typeof rules.mapping !== "object" || Array.isArray(rules.mapping)
    || !["reject", "unscored"].includes(rules.unmapped) || !["lastChoice", "fallback", "unresolved"].includes(rules.tie)
    || !Array.isArray(rules.fallback) || rules.fallback.length !== 4) throw new Error("須提供完整人格計分政策");
  for (const [index, axis] of AXES.entries()) {
    const fallback = rules.fallback[index];
    if (fallback !== null && !(axis as readonly string[]).includes(fallback)) throw new Error("無效人格同分預設");
  }
  for (const entry of Object.values(rules.mapping)) {
    if (entry === null) continue;
    if (!entry || !["always", "once"].includes(entry.repeat) || !entry.scores || typeof entry.scores !== "object" || Array.isArray(entry.scores))
      throw new Error("無效人格選項映射");
    for (const [key, value] of Object.entries(entry.scores)) {
      if (!AXES.some(axis => (axis as readonly string[]).includes(key)) || !Number.isSafeInteger(value) || value <= 0)
        throw new Error("無效人格傾向分數");
    }
    if (AXES.some(([left, right]) => entry.scores[left] !== undefined && entry.scores[right] !== undefined))
      throw new Error("同一選項不得同時增加同軸兩側");
  }
  function create(): PersonalityState {
    return { scores: { E: 0, I: 0, S: 0, N: 0, T: 0, F: 0, J: 0, P: 0 }, history: [], result: null };
  }
  function score(current: PersonalityState, before: CandidateState, command: CandidateCommand): PersonalityState {
    if (current.result) throw new Error("人格已結算");
    const key = personalityKey(before, command);
    if (key === null) return current;
    if (!Object.hasOwn(rules.mapping, key)) {
      if (rules.unmapped === "reject") throw new Error("人格選項映射尚未提供");
      return current;
    }
    const entry = rules.mapping[key];
    if (entry === null || (entry.repeat === "once" && current.history.some(row => row.key === key))) return current;
    const scores = { ...current.scores };
    for (const [key, value] of Object.entries(entry.scores)) {
      const dimension = key as Dimension;
      const total = scores[dimension] + value;
      if (!Number.isSafeInteger(total)) throw new Error("人格分數超過安全範圍");
      scores[dimension] = total;
    }
    return { ...current, scores, history: [...current.history, { key, scores: { ...entry.scores } }] };
  }
  function finish(current: PersonalityState): PersonalityState {
    if (current.result) return current;
    const axes = AXES.map(([left, right], i): Dimension | null => {
      if (current.scores[left] > current.scores[right]) return left;
      if (current.scores[right] > current.scores[left]) return right;
      if (rules.tie === "unresolved") return null;
      if (rules.tie === "lastChoice") {
        for (let j = current.history.length - 1; j >= 0; j--) {
          const delta = current.history[j].scores;
          if (delta[left] !== undefined) return left;
          if (delta[right] !== undefined) return right;
        }
      }
      return rules.fallback[i];
    });
    return { ...current, result: { axes, type: axes.includes(null) ? null : axes.join("") as PersonalityType } };
  }
  return { create, score, finish };
}
