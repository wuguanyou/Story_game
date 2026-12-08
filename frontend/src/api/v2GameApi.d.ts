// v2GameApi.js 的型別說明，供編輯器提示與後端串接測試的型別檢查使用。
// 遊戲狀態欄位以後端 backend/src/v2/V2GameState.ts 為準，這裡只列前端常用的部分。

export type V2PatientId = "A" | "B" | "C";

export interface V2PatientStats { H: number; T: number; R: number; D: number }

export interface V2GameView {
  id: string;
  revision: number;
  profile: string;
  careMode: "direct" | "nurseProxy";
  /** Commands for this revision. Absent only on servers predating command discovery. */
  availableCommands?: readonly V2ClientCommand[];
  story?: V2StoryView;
  /** 重送已成功的指令時為 true */
  replayed?: boolean;
  /** 報告提交後重送提交指令時為 false */
  changed?: boolean;
  state: {
    day: number;
    ap: number;
    M: number;
    W: number;
    patients: Record<V2PatientId, V2PatientStats>;
    visitedToday: V2PatientId[];
    nightSettled: boolean;
    crisisStage: "inactive" | "rescue" | "motherPlant" | "complete";
    evidence: Record<"E1" | "E2" | "E3" | "E4" | "E5", boolean>;
    cores: Record<"K1" | "K2" | "K3", boolean>;
    finalReport?: { ending: string; achievementId: string | null; [key: string]: unknown };
    [key: string]: unknown;
  };
}

/** 指令內容，欄位白名單見 docs/V2_HTTP_API.md。前端不得傳送 actor、人格、違規判定等後端欄位。 */
export type V2ClientCommand =
  | { type: "action"; id: string; patientId: V2PatientId }
  | { type: "earlyEvent"; id: string; choice: string }
  | { type: "midEvent"; id: string; choice?: string; patientId?: V2PatientId; core?: string }
  | { type: "postCrisisEvent"; id: string; choice?: string; patientId?: V2PatientId }
  | { type: "finalDayAction"; id: string; patientId?: V2PatientId }
  | { type: "freeDialogue"; patientId: V2PatientId }
  | { type: "rescue"; patientId: V2PatientId; choice: string }
  | { type: "personalitySkill"; target?: V2PatientId }
  | { type: "resolveMotherPlant"; plan: string }
  | { type: "beginCrisis" | "finishRescues" | "settleNight" | "advanceDay" | "submitReport" };

export interface V2StoryAsset {
  id: string;
  kind: "background" | "portrait" | "audio";
  path: string;
}

export interface V2StoryScene {
  id: string;
  name: string;
  assetStatus: "pending" | "ready";
  background: V2StoryAsset | null;
  audio: readonly V2StoryAsset[];
  lines: readonly {
    speaker: { id: string; name: string };
    text: string;
    portrait: V2StoryAsset | null;
    audio: V2StoryAsset | null;
  }[];
}

export interface V2StoryBlock {
  title: string;
  summary: string;
  sourcePages: readonly number[];
  dialogueStatus: "pending" | "ready";
  scenes: readonly V2StoryScene[];
}

export interface V2StoryBeat extends V2StoryBlock {
  id: string;
  kind: "choice" | "outcome";
  sourceId: string;
}

export interface V2StoryPresentation {
  id: string;
  revision: number;
  commandId: string | null;
  outcomeEventIds: readonly string[];
  beats: readonly V2StoryBeat[];
}

export interface V2StoryCrisisView {
  stage: "inactive" | "rescue" | "motherPlant" | "complete";
  stagePresentation: (V2StoryBlock & { stage: "inactive" | "rescue" | "motherPlant" | "complete" }) | null;
  patients: Record<V2PatientId, {
    rescued: boolean;
    choice: string | null;
    irreversibleInjury: boolean;
    presentation: (V2StoryBlock & { patientId: V2PatientId; choice: string }) | null;
  }>;
  motherPlant: {
    plan: string;
    presentation: (V2StoryBlock & { plan: string }) | null;
  } | null;
}

export interface V2StoryEndingView {
  id: string;
  achievementId: string | null;
  confinedToGreenhouse: boolean;
  presentation: (V2StoryBlock & { id: string }) | null;
  epilogues: Record<V2PatientId, readonly {
    id: string;
    presentation: (V2StoryBlock & { patientId: V2PatientId; epilogueId: string }) | null;
  }[]>;
}

export interface V2StoryView {
  source: string;
  revision: number;
  events: readonly (V2StoryBlock & {
    id: string;
    day: number;
    options: readonly { id: string; label: string; command: V2ClientCommand }[];
  })[];
  presentation: V2StoryPresentation;
  /** 一次性演出的唯一自動播放佇列（依 revision 遞增），涵蓋選後、夜間、延遲後果、危機、結局與個人後日談。 */
  presentations?: readonly V2StoryPresentation[];
  /** 第 15 天危機狀態與結果查閱快照（唯讀參考，不得作為第二個自動播放來源）。 */
  crisis?: V2StoryCrisisView;
  /** 第 21 天結局與個人後日談查閱快照（唯讀參考，不得作為第二個自動播放來源）。 */
  ending?: V2StoryEndingView;
}

export class V2ApiError extends Error {
  constructor(code: string, status: number, details?: { message?: string; revision?: number });
  code: string;
  status: number;
  serverMessage?: string;
  revision?: number;
}

export interface V2Client<View = V2GameView, Command = V2ClientCommand> {
  createGame(): Promise<View>;
  getGame(id: string): Promise<View>;
  sendCommand(id: string, body: { revision: number; commandId: string; command: Command }): Promise<View>;
}

export type ViewValidator<View> = (value: unknown, status: number, expected: { id?: string; initial?: boolean; commandRevision?: number }) => View;
export function createV2Client<View = V2GameView, Command = V2ClientCommand>(options?: { baseUrl?: string; fetch?: typeof fetch; timeoutMs?: number; validate?: ViewValidator<View> }): V2Client<View, Command>;

export interface V2Session<View = V2GameView, Command = V2ClientCommand> {
  readonly game: View | null;
  readonly busy: boolean;
  readonly syncRequired: boolean;
  subscribe(listener: (snapshot: { game: View | null; busy: boolean }) => void): () => void;
  start(): Promise<View>;
  load(id: string): Promise<View>;
  refresh(): Promise<View>;
  send(command: Command): Promise<View>;
}

export function createV2Session<View = V2GameView, Command = V2ClientCommand>(options?: {
  client?: V2Client<View, Command>;
  validate?: ViewValidator<View>;
  newCommandId?: () => string;
  retries?: number;
  retryDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}): V2Session<View, Command>;

export function describeV2ApiError(error: unknown): string;

export interface V2PresentationProgress {
  lastPresentationId: string | null;
  lastRevision: number;
}

export interface V2PresentationTracker {
  getProgress(gameId: string): V2PresentationProgress;
  getPendingPresentations(view: V2GameView | null | undefined): readonly V2StoryPresentation[];
  shouldPlay(view: V2GameView | null | undefined): boolean;
  markPlayed(view: V2GameView | null | undefined, targetPresentation?: V2StoryPresentation): void;
  subscribe(listener: () => void): () => void;
  reset(gameId: string): void;
}

export function createV2PresentationTracker(options?: {
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  storageKeyPrefix?: string;
  eventTarget?: Pick<EventTarget, "addEventListener" | "removeEventListener">;
}): V2PresentationTracker;
