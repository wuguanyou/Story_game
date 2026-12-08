/**
 * 2.1 展示版候選引擎：獨立於現行 V2 (21 天)，不接 HTTP 或正式部署。
 * 只實作草案已描述的流程；所有數值、選項效果與未決政策由呼叫端明確提供。
 * 本模組不讀取正式台詞，也不自行定義結局門檻或 MBTI 分數。
 */
export const PATIENTS = ["A", "B", "C"] as const;
export const ACTIONS = ["rationalAnalysis", "gentleCompanion", "forcedPruning", "coPlan", "listenMemory"] as const;
export const CORES = ["K1", "K2", "K3"] as const;
export const DAYS = [1, 2, 3, 4, 5, 6, 7] as const;
export const CORE_UNLOCK = { K1: 2, K2: 3, K3: 4 } as const;
export const CORE_PATIENT = { K1: "A", K2: "B", K3: "C" } as const;
export const PATIENT_CORE = { A: "K1", B: "K2", C: "K3" } as const;

export type Patient = typeof PATIENTS[number];
export type Action = typeof ACTIONS[number];
export type Core = typeof CORES[number];
export type Day = typeof DAYS[number];
export type Ending = "good" | "normal" | "bad";
export type MotherPlan = "support" | "shutdown";
export type Stats = Readonly<{ H: number; T: number; R: number }>;
export type Delta = Readonly<Partial<Stats>>;
type Effects = Readonly<Partial<Record<Patient, Delta>>>;
type MainChoice = { readonly effects: Effects };
type CoreChoice = { readonly cost: 0 | 1; readonly grantsCore: boolean; readonly effects: Effects; readonly countsAsVisit: boolean };
type RescueChoice = { readonly requiresCore: boolean; readonly delta: Delta };
type Table<T> = Readonly<Record<string, T>>;
type Phase = "main" | "care" | "rescue" | "mother" | "crisisComplete" | "finished";

export interface CandidateRules {
  readonly initial: Readonly<Record<Patient, Stats>>;
  readonly actionEffects: Readonly<Record<Action, Delta>>;
  /** 每天免費主線的抽象完成選項；逐段演出由後續資料整合處理。 */
  readonly mainChoices: Readonly<Record<Day, Table<MainChoice>>>;
  readonly coreChoices: Readonly<Record<Core, Table<CoreChoice>>>;
  readonly failedCoreCanRetry: boolean;
  readonly neglect: Delta;
  readonly remainingAP: "allow" | "requireEmpty";
  readonly finalRemainingAP: "allow" | "requireEmpty";
  readonly rescueCountsAsVisit: boolean;
  readonly crisisNight: "skip" | "apply";
  readonly finalNight: "skip" | "apply";
  readonly rescueChoices: Readonly<Record<Patient, Table<RescueChoice>>>;
  readonly motherEffects: Readonly<Record<MotherPlan, Effects>>;
}

export interface CandidateState {
  readonly day: Day;
  readonly ap: number;
  readonly phase: Phase;
  readonly patients: Readonly<Record<Patient, Stats>>;
  readonly visited: readonly Patient[];
  readonly mainDone: readonly Day[];
  readonly cores: Readonly<Record<Core, boolean>>;
  readonly attemptedCores: readonly Core[];
  readonly rescues: readonly Patient[];
  readonly motherPlan: MotherPlan | null;
  readonly ending: Ending | null;
}

export type CandidateCommand =
  | { readonly type: "main"; readonly choice: string }
  | { readonly type: "action"; readonly patient: Patient; readonly action: Action }
  | { readonly type: "core"; readonly core: Core; readonly choice: string }
  | { readonly type: "advance" }
  | { readonly type: "rescue"; readonly patient: Patient; readonly choice: string }
  | { readonly type: "mother"; readonly plan: MotherPlan }
  | { readonly type: "submit" };

/** 由評分組核定後注入；normal 是完整後備。重疊時不得自行假定優先序。 */
export interface EndingRules {
  readonly good: (state: CandidateState) => boolean;
  readonly bad: (state: CandidateState) => boolean;
  readonly overlap: "good" | "bad";
}

function require(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function get<T>(table: Table<T>, key: string): T {
  require(Object.hasOwn(table, key), `未知選項：${key}`);
  return table[key];
}

function validDelta(delta: Delta): void {
  require(delta && typeof delta === "object" && !Array.isArray(delta), "缺少數值效果");
  for (const [key, value] of Object.entries(delta)) {
    require(["H", "T", "R"].includes(key) && Number.isSafeInteger(value), "無效 H/T/R 效果");
  }
}

function validEffects(effects: Effects): void {
  require(effects && typeof effects === "object" && !Array.isArray(effects), "缺少選項效果");
  for (const [patient, delta] of Object.entries(effects)) {
    require(PATIENTS.includes(patient as Patient), "未知病患");
    validDelta(delta);
  }
}

function validateRules(rules: CandidateRules): void {
  require(rules && typeof rules === "object", "須提供候選規則");
  for (const patient of PATIENTS) {
    const stats = rules.initial[patient];
    require(stats && Object.keys(stats).length === 3 && [stats.H, stats.T, stats.R].every(v => Number.isSafeInteger(v) && v >= 0 && v <= 100), "初始 H/T/R 必須為 0–100 整數");
    const rescue = Object.values(rules.rescueChoices[patient]);
    require(rescue.length > 0 && rescue.some(choice => choice.requiresCore === false), "救援必須有無核心可用的選項");
    for (const choice of rescue) {
      require(typeof choice.requiresCore === "boolean", "須明確提供核心前置");
      validDelta(choice.delta);
    }
  }
  for (const action of ACTIONS) validDelta(rules.actionEffects[action]);
  for (const day of DAYS) {
    const choices = Object.values(rules.mainChoices[day]);
    require(choices.length > 0, "每日須有主線完成選項");
    for (const choice of choices) validEffects(choice.effects);
  }
  for (const core of CORES) {
    const choices = Object.values(rules.coreChoices[core]);
    require(choices.length > 0 && choices.some(choice => choice.grantsCore === true), "核心須有可取得的選項");
    for (const choice of choices) {
      require((choice.cost === 0 || choice.cost === 1) && typeof choice.grantsCore === "boolean" && typeof choice.countsAsVisit === "boolean", "核心成本、結果及探訪規則須明定");
      validEffects(choice.effects);
    }
  }
  validDelta(rules.neglect);
  require(typeof rules.failedCoreCanRetry === "boolean", "須明定核心失敗能否重試");
  require(["allow", "requireEmpty"].includes(rules.remainingAP) && ["allow", "requireEmpty"].includes(rules.finalRemainingAP), "須明定剩餘 AP 政策");
  require(typeof rules.rescueCountsAsVisit === "boolean", "須明定救援是否計探訪");
  require(["skip", "apply"].includes(rules.crisisNight) && ["skip", "apply"].includes(rules.finalNight), "須明定危機與最後一天結算政策");
  for (const plan of ["support", "shutdown"] as const) validEffects(rules.motherEffects[plan]);
}

function dailyAP(day: Day): number { return day === 6 ? 0 : 5; }
function clamp(n: number): number { return Math.max(0, Math.min(100, n)); }

function applyEffects(state: CandidateState, effects: Effects): CandidateState {
  const patients = { ...state.patients };
  for (const patient of PATIENTS) {
    const delta = effects[patient];
    if (!delta) continue;
    const old = patients[patient];
    patients[patient] = { H: clamp(old.H + (delta.H ?? 0)), T: clamp(old.T + (delta.T ?? 0)), R: clamp(old.R + (delta.R ?? 0)) };
  }
  return { ...state, patients };
}

function visit(state: CandidateState, patient: Patient): CandidateState {
  return state.visited.includes(patient) ? state : { ...state, visited: [...state.visited, patient] };
}

function spend(state: CandidateState, cost: number): CandidateState {
  require(state.ap >= cost, "AP 不足");
  return { ...state, ap: state.ap - cost };
}

function settle(state: CandidateState, rules: CandidateRules): CandidateState {
  if ((state.day === 6 && rules.crisisNight === "skip") || (state.day === 7 && rules.finalNight === "skip")) return state;
  let next = state;
  for (const patient of PATIENTS) {
    if (!state.visited.includes(patient)) next = applyEffects(next, { [patient]: rules.neglect });
  }
  return next;
}

export function resolveEnding(state: CandidateState, rules: EndingRules): Ending {
  require(rules && typeof rules.good === "function" && typeof rules.bad === "function" && ["good", "bad"].includes(rules.overlap), "須提供完整結局條件與優先序");
  const good = rules.good(state), bad = rules.bad(state);
  require(typeof good === "boolean" && typeof bad === "boolean", "結局條件須回傳布林值");
  return good && bad ? rules.overlap : good ? "good" : bad ? "bad" : "normal";
}

/** 每個引擎實例綁定一份候選規則快照。此階段不接 API，亦不定義選項計分。 */
export function createCandidateEngine(input: CandidateRules) {
  validateRules(input);
  const rules = structuredClone(input);

  function create(): CandidateState {
    return {
      day: 1, ap: dailyAP(1), phase: "main", patients: structuredClone(rules.initial),
      visited: [], mainDone: [], cores: { K1: false, K2: false, K3: false },
      attemptedCores: [], rescues: [], motherPlan: null, ending: null
    };
  }

  function apply(state: CandidateState, command: CandidateCommand, endingRules?: EndingRules): CandidateState {
    require(state.phase !== "finished", "遊戲已結束");
    switch (command.type) {
      case "main": {
        require(state.phase === "main" && !state.mainDone.includes(state.day), "今日主線不可重複");
        const choice = get(rules.mainChoices[state.day], command.choice);
        return { ...applyEffects(state, choice.effects), mainDone: [...state.mainDone, state.day], phase: state.day === 6 ? "rescue" : "care" };
      }
      case "action": {
        require(state.phase === "care", "目前不能執行一般行動");
        require(PATIENTS.includes(command.patient) && ACTIONS.includes(command.action), "未知病患或行動");
        return visit(applyEffects(spend(state, 1), { [command.patient]: rules.actionEffects[command.action] }), command.patient);
      }
      case "core": {
        const core = command.core;
        require(CORES.includes(core), "未知核心");
        require(state.phase === "care" && state.day >= CORE_UNLOCK[core] && state.day <= 5, "核心事件未開放");
        require(!state.cores[core] && (rules.failedCoreCanRetry || !state.attemptedCores.includes(core)), "核心事件已完成");
        const choice = get(rules.coreChoices[core], command.choice);
        let next = applyEffects(spend(state, choice.cost), choice.effects);
        if (choice.countsAsVisit) next = visit(next, CORE_PATIENT[core]);
        return { ...next, cores: { ...state.cores, [core]: choice.grantsCore }, attemptedCores: state.attemptedCores.includes(core) ? state.attemptedCores : [...state.attemptedCores, core] };
      }
      case "rescue": {
        require(state.day === 6 && state.phase === "rescue" && PATIENTS[state.rescues.length] === command.patient, "須依序救援三名病患");
        const choice = get(rules.rescueChoices[command.patient], command.choice);
        require(!choice.requiresCore || state.cores[PATIENT_CORE[command.patient]], "尚未取得救援所需核心");
        const rescues = [...state.rescues, command.patient];
        const next = applyEffects(state, { [command.patient]: choice.delta });
        return { ...(rules.rescueCountsAsVisit ? visit(next, command.patient) : next), rescues, phase: rescues.length === 3 ? "mother" : "rescue" };
      }
      case "mother": {
        require(state.day === 6 && state.phase === "mother", "須先完成三人救援");
        require(command.plan === "support" || command.plan === "shutdown", "未知裝置方案");
        return { ...applyEffects(state, rules.motherEffects[command.plan]), motherPlan: command.plan, phase: "crisisComplete" };
      }
      case "advance": {
        require(state.day < 7, "第 7 天須提交報告");
        require(state.phase === (state.day === 6 ? "crisisComplete" : "care"), "當日流程尚未完成");
        require(rules.remainingAP === "allow" || state.ap === 0, "尚有 AP");
        const day = (state.day + 1) as Day;
        return { ...settle(state, rules), day, ap: dailyAP(day), phase: "main", visited: [] };
      }
      case "submit": {
        require(state.day === 7 && state.phase === "care", "須完成第 7 天主線");
        require(rules.finalRemainingAP === "allow" || state.ap === 0, "尚有 AP");
        require(endingRules, "結局條件尚未提供");
        const next = settle(state, rules);
        return { ...next, phase: "finished", ending: resolveEnding(next, endingRules) };
      }
      default: throw new Error("未知候選指令");
    }
  }

  /** 列出候選指令形狀；真正合法性仍由 apply 判斷。 */
  function candidates(state: CandidateState): CandidateCommand[] {
    switch (state.phase) {
      case "main":
        return Object.keys(rules.mainChoices[state.day]).map(choice => ({ type: "main", choice }));
      case "care":
        return [
          ...PATIENTS.flatMap(patient => ACTIONS.map(action => ({ type: "action" as const, patient, action }))),
          ...CORES.flatMap(core => Object.keys(rules.coreChoices[core]).map(choice => ({ type: "core" as const, core, choice }))),
          state.day === 7 ? { type: "submit" } : { type: "advance" }
        ];
      case "rescue": {
        const patient = PATIENTS[state.rescues.length];
        return patient ? Object.keys(rules.rescueChoices[patient]).map(choice => ({ type: "rescue", patient, choice })) : [];
      }
      case "mother": return [{ type: "mother", plan: "support" }, { type: "mother", plan: "shutdown" }];
      case "crisisComplete": return [{ type: "advance" }];
      case "finished": return [];
    }
  }

  return { create, apply, candidates };
}
