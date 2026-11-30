import type { PatientId } from "../game/GameState.js";
import { applyV2NumericEffect, type V2GameState, type V2PatientDelta } from "./V2GameState.js";
import { allV2RescuesComplete } from "./V2Crisis.js";
import type { V2PersonalityType } from "./V2Personality.js";

interface Skill {
  readonly name: string;
  readonly target: "one" | "all";
  readonly delta: V2PatientDelta;
}

export const V2_PERSONALITY_SKILLS = {
  INTJ: { name: "精準拆解", target: "one", delta: { H: 20 } },
  INTP: { name: "根源解析", target: "one", delta: { H: 15, R: -10 } },
  ENTJ: { name: "危機指揮", target: "all", delta: { R: -12 } },
  ENTP: { name: "逆向療法", target: "one", delta: { H: 12, T: 8 } },
  INFJ: { name: "心靈洞察", target: "one", delta: { T: 18, R: -10 } },
  INFP: { name: "情緒共鳴", target: "one", delta: { T: 20 } },
  ENFJ: { name: "心靈引導", target: "one", delta: { H: 12, T: 15 } },
  ENFP: { name: "希望萌芽", target: "one", delta: { T: 15, R: -12 } },
  ISTJ: { name: "標準療程", target: "one", delta: { H: 18, R: -8 } },
  ISFJ: { name: "安全庇護", target: "one", delta: { T: 15, R: -15 } },
  ESTJ: { name: "緊急管理", target: "all", delta: { H: 8 } },
  ESFJ: { name: "群體支持", target: "all", delta: { T: 10 } },
  ISTP: { name: "即時處置", target: "one", delta: { R: -25 } },
  ISFP: { name: "植物共鳴", target: "one", delta: { H: 10, T: 15 } },
  ESTP: { name: "危機突破", target: "one", delta: { H: 15, R: -15 } },
  ESFP: { name: "情緒轉化", target: "one", delta: { T: 12, R: -18 } }
} as const satisfies Record<V2PersonalityType, Skill>;

// 技能由鎖定人格決定，使用窗口由入場時的危機候選設定控制。
export function useV2PersonalitySkill(state: V2GameState, target?: PatientId): V2GameState {
  if (state.day !== 15 || state.crisisStage !== "rescue" || !state.crisis || state.day15CrisisCompleted) {
    throw new Error("人格技能僅能在第 15 天危機救援期間使用");
  }
  const type = state.personality.locked?.type;
  if (!type) throw new Error("沒有已鎖定的完整人格");
  if (state.personalitySkillUsed) throw new Error("本次危機已使用人格技能");

  if (state.crisis.policy.skillWindow === "afterAllRescues" && !allV2RescuesComplete(state.crisis)) {
    throw new Error("須完成三位病患的救援才可使用人格技能");
  }
  const skill = V2_PERSONALITY_SKILLS[type];
  let result = state;
  if (skill.target === "all") {
    if (target !== undefined) throw new Error("全體技能不能指定單一病患");
    for (const id of ["A", "B", "C"] as const) {
      result = applyV2NumericEffect(result, { patient: { id, delta: skill.delta } });
    }
  } else {
    if (!target || !Object.hasOwn(state.patients, target)) throw new Error("單體技能須指定有效病患");
    result = applyV2NumericEffect(result, { patient: { id: target, delta: skill.delta } });
  }

  return { ...result, personalitySkillUsed: true };
}
