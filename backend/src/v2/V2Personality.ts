import type { MBTIDimension, MBTIScores } from "../game/GameState.js";
import type { V2GameState } from "./V2GameState.js";

const axes = [
  ["E", "I"], ["S", "N"], ["T", "F"], ["J", "P"]
] as const;

export type V2PersonalityType = `${"E" | "I"}${"S" | "N"}${"T" | "F"}${"J" | "P"}`;
export type V2PersonalityTiePolicy = "lastRelatedChoice" | "unresolved";

export interface V2PersonalityChoice {
  /** 產生此計分的指令識別碼。同一指令只能計分一次，重送會被拒絕。 */
  readonly commandId?: string;
  readonly choiceId: string;
  readonly weight: "ordinary" | "major";
  readonly scores: Readonly<Partial<MBTIScores>>;
}

export interface V2PersonalityState {
  readonly scores: Readonly<MBTIScores>;
  readonly history: readonly V2PersonalityChoice[];
  readonly locked: null | {
    readonly axes: readonly (MBTIDimension | null)[];
    readonly type: V2PersonalityType | null;
  };
}

export function createV2Personality(): V2PersonalityState {
  return {
    scores: { E: 0, I: 0, S: 0, N: 0, T: 0, F: 0, J: 0, P: 0 },
    history: [],
    locked: null
  };
}

// 呼叫端提供已被後端接受的中性或正式選項映射。
export function recordV2PersonalityChoice(state: V2GameState, choice: V2PersonalityChoice): V2GameState {
  if (state.day >= 15 || state.personality.locked) throw new Error("人格已鎖定");
  const { choiceId, weight, commandId } = choice;
  if (typeof choiceId !== "string" || !choiceId.trim()) throw new Error("人格選項需要識別碼");
  if (commandId !== undefined) {
    if (typeof commandId !== "string" || !commandId.trim()) throw new Error("人格計分的指令識別碼無效");
    if (state.personality.history.some(entry => entry.commandId === commandId)) {
      throw new Error("此指令已計入人格分數，不能重複計分");
    }
  }
  if (weight !== "ordinary" && weight !== "major") throw new Error("無效的人格選項權重");

  const entries = Object.entries(choice.scores ?? {});
  if (entries.length === 0) throw new Error("人格選項至少需要一個傾向分數");

  const scores = { ...state.personality.scores };
  const deltas: Partial<MBTIScores> = {};
  for (const [key, points] of entries) {
    const dimension = key as MBTIDimension;
    if (!Object.hasOwn(scores, dimension)) throw new Error(`未知人格傾向：${key}`);
    if (weight === "ordinary" ? points !== 1 : points !== 2 && points !== 3) {
      throw new Error(`人格選項分數不符合權重：${key}`);
    }
    const total = scores[dimension] + points;
    if (!Number.isSafeInteger(total)) throw new Error(`人格分數超過安全整數：${key}`);
    scores[dimension] = total;
    deltas[dimension] = points;
  }
  if (axes.some(([left, right]) => deltas[left] !== undefined && deltas[right] !== undefined)) {
    throw new Error("同一選項不能同時增加同軸的兩個傾向");
  }

  return {
    ...state,
    personality: {
      ...state.personality,
      scores,
      history: [...state.personality.history, { ...(commandId === undefined ? {} : { commandId }), choiceId, weight, scores: deltas }]
    }
  };
}

export function lockV2Personality(state: V2GameState, ties: V2PersonalityTiePolicy): V2GameState {
  if (state.day !== 15) throw new Error("人格只在第 15 天鎖定");
  if (ties !== "lastRelatedChoice" && ties !== "unresolved") throw new Error("須提供人格同分候選設定");
  if (state.personality.locked) return state;

  const { scores, history } = state.personality;
  const resolved = axes.map(([left, right]) => {
    if (scores[left] > scores[right]) return left;
    if (scores[right] > scores[left]) return right;
    if (ties === "unresolved") return null;
    for (let index = history.length - 1; index >= 0; index--) {
      const { scores: delta } = history[index];
      if (delta[left] !== undefined) return left;
      if (delta[right] !== undefined) return right;
    }
    return null;
  });
  const type = resolved.includes(null) ? null : resolved.join("") as V2PersonalityType;
  return { ...state, personality: { ...state.personality, locked: { axes: resolved, type } } };
}
