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

export interface V2StoryView {
  source: string;
  events: readonly {
    id: string; day: number; title: string; summary: string;
    sourcePages: readonly number[];
    dialogueStatus: "pending" | "ready";
    scenes: readonly {
      id: string; name: string; assetStatus: "pending" | "ready";
      background: V2StoryAsset | null; audio: readonly V2StoryAsset[];
      lines: readonly {
        speaker: { id: string; name: string }; text: string;
        portrait: V2StoryAsset | null; audio: V2StoryAsset | null;
      }[];
    }[];
    options: readonly { id: string; label: string; command: V2ClientCommand }[];
  }[];
}

export class V2ApiError extends Error {
  constructor(code: string, status: number, details?: { message?: string; revision?: number });
  code: string;
  status: number;
  serverMessage?: string;
  revision?: number;
}

export interface V2Client {
  createGame(): Promise<V2GameView>;
  getGame(id: string): Promise<V2GameView>;
  sendCommand(id: string, body: { revision: number; commandId: string; command: V2ClientCommand }): Promise<V2GameView>;
}

export function createV2Client(options?: { baseUrl?: string; fetch?: typeof fetch; timeoutMs?: number }): V2Client;

export interface V2Session {
  readonly game: V2GameView | null;
  readonly busy: boolean;
  subscribe(listener: (snapshot: { game: V2GameView | null; busy: boolean }) => void): () => void;
  start(): Promise<V2GameView>;
  load(id: string): Promise<V2GameView>;
  refresh(): Promise<V2GameView>;
  send(command: V2ClientCommand): Promise<V2GameView>;
}

export function createV2Session(options?: {
  client?: V2Client;
  newCommandId?: () => string;
  retries?: number;
  retryDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}): V2Session;

export function describeV2ApiError(error: unknown): string;
