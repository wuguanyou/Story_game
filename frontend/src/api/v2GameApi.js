// V2 遊戲 API client：包裝 docs/V2_HTTP_API.md 定義的三個端點，並提供處理 revision、指令 ID、
// 網路重試與重複點擊的工作階段控制器。V1 請繼續使用 gameApi.js。
// 本檔不包含任何遊戲規則：指令內容由呼叫端提供，是否合法由後端判斷。

const DEFAULT_BASE = '/api/v2/games';

export class V2ApiError extends Error {
  /**
   * @param {string} code 後端的 error 代碼，或前端自訂的 network_error、timeout、invalid_response、busy、no_game
   * @param {number} status HTTP 狀態碼；未取得回應時為 0
   * @param {{ message?: string, revision?: number }} [details] 後端附帶的說明與目前版本
   */
  constructor(code, status, details = {}) {
    super(details.message ?? code);
    this.name = 'V2ApiError';
    this.code = code;
    this.status = status;
    this.serverMessage = details.message;
    this.revision = details.revision;
  }
}

const PATIENT_IDS = ['A', 'B', 'C'];
const STAT_FIELDS = ['H', 'T', 'R', 'D'];
const EVIDENCE_IDS = ['E1', 'E2', 'E3', 'E4', 'E5'];
const CORE_IDS = ['K1', 'K2', 'K3'];
const CRISIS_STAGES = ['inactive', 'rescue', 'motherPlant', 'complete'];

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isNonEmptyString = value => typeof value === 'string' && value.trim().length > 0;
const hasBooleanFields = (value, fields) => isRecord(value) && fields.every(field => typeof value[field] === 'boolean');

function isAvailableCommand(command) {
  return isRecord(command) && isNonEmptyString(command.type)
    && Object.entries(command).every(([field, value]) =>
      ['type', 'id', 'choice', 'patientId', 'core', 'target', 'plan'].includes(field) && isNonEmptyString(value));
}

function isGameState(state) {
  if (!isRecord(state) || !isRecord(state.patients)) return false;
  const { finalReport } = state;
  return Number.isSafeInteger(state.day) && Number.isSafeInteger(state.ap)
    && Number.isFinite(state.M) && Number.isFinite(state.W)
    && typeof state.nightSettled === 'boolean' && CRISIS_STAGES.includes(state.crisisStage)
    && Array.isArray(state.visitedToday) && state.visitedToday.every(id => PATIENT_IDS.includes(id))
    && PATIENT_IDS.every(id => isRecord(state.patients[id])
      && STAT_FIELDS.every(field => Number.isFinite(state.patients[id][field])))
    && hasBooleanFields(state.evidence, EVIDENCE_IDS) && hasBooleanFields(state.cores, CORE_IDS)
    && (finalReport === undefined || (isRecord(finalReport) && isNonEmptyString(finalReport.ending)
      && (finalReport.achievementId === null || typeof finalReport.achievementId === 'string')));
}

function isPresentation(p) {
  return isRecord(p) && isNonEmptyString(p.id) && Number.isSafeInteger(p.revision) && p.revision >= 0
    && (p.commandId === null || isNonEmptyString(p.commandId))
    && Array.isArray(p.outcomeEventIds) && Array.isArray(p.beats);
}

function isStoryView(story, revision) {
  if (!isRecord(story) || !isNonEmptyString(story.source) || !Array.isArray(story.events)) return false;
  if (story.revision !== undefined && (!Number.isSafeInteger(story.revision) || story.revision !== revision)) return false;
  if (story.presentation !== undefined && !isPresentation(story.presentation)) return false;
  if (story.presentations !== undefined) {
    if (!Array.isArray(story.presentations)) return false;
    for (let i = 0; i < story.presentations.length; i += 1) {
      const item = story.presentations[i];
      if (!isPresentation(item) || item.revision > revision) return false;
      if (i > 0 && item.revision <= story.presentations[i - 1].revision) return false;
    }
  }
  return true;
}

function validateView(view, status, { id, initial = false, commandRevision } = {}) {
  if (!isRecord(view) || !isNonEmptyString(view.id) || (id !== undefined && view.id !== id)
    || !isNonEmptyString(view.profile) || !['direct', 'nurseProxy'].includes(view.careMode)
    || !Number.isSafeInteger(view.revision) || view.revision < 0
    || (view.replayed !== undefined && typeof view.replayed !== 'boolean')
    || (view.changed !== undefined && typeof view.changed !== 'boolean')
    || (view.availableCommands !== undefined && (!Array.isArray(view.availableCommands)
      || !view.availableCommands.every(isAvailableCommand)))
    || (view.story !== undefined && !isStoryView(view.story, view.revision))
    || !isGameState(view.state)) {
    throw new V2ApiError('invalid_response', status);
  }
  if ((initial && view.revision !== 0)
    || (commandRevision !== undefined && !isCommandRevision(view, commandRevision))) {
    throw new V2ApiError('invalid_response', status);
  }
  return view;
}

function isCommandRevision(view, previous) {
  if (view.replayed === true) return view.changed !== false && view.revision > previous;
  const expected = view.changed === false ? previous : previous + 1;
  return view.revision === expected;
}

/**
 * 建立底層 client。測試或 Node 環境可傳入完整的 baseUrl 與 fetch。
 * @param {{ baseUrl?: string, fetch?: typeof fetch, timeoutMs?: number }} [options]
 */
export function createV2Client({ baseUrl = DEFAULT_BASE, fetch: fetchImpl = (...args) => fetch(...args), timeoutMs = 8000, validate = validateView } = {}) {
  async function request(path, init, expected) {
    const controller = new AbortController();
    let timer;
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => {
        reject(new V2ApiError('timeout', 0));
        controller.abort();
      }, timeoutMs);
    });

    async function fetchView() {
      let response;
      try {
        response = await fetchImpl(baseUrl + path, {
          ...init,
          headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
          signal: controller.signal,
        });
      } catch {
        throw new V2ApiError('network_error', 0);
      }
      let data;
      try {
        data = await response.json();
      } catch {
        throw new V2ApiError('invalid_response', response.status);
      }
      if (!response.ok) {
        const code = typeof data?.error === 'string' ? data.error : 'http_' + response.status;
        throw new V2ApiError(code, response.status, { message: data?.message, revision: data?.revision });
      }
      return validate(data, response.status, expected);
    }

    try {
      return await Promise.race([deadline, fetchView()]);
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    createGame: () => request('', { method: 'POST' }, { initial: true }),
    getGame: id => request('/' + encodeURIComponent(id), undefined, { id }),
    /** @param {{ revision: number, commandId: string, command: object }} body */
    sendCommand: (id, body) => request('/' + encodeURIComponent(id) + '/commands',
      { method: 'POST', body: JSON.stringify(body) }, { id, commandRevision: body.revision }),
  };
}

function isRetryable(error) {
  return error instanceof V2ApiError
    && (error.status === 0 || error.status === 502 || error.status === 504);
}

function isUncertainCommand(error) {
  return isRetryable(error) || (error instanceof V2ApiError
    && (error.code === 'invalid_response' || error.status === 500 || error.code === 'http_503'));
}

let fallbackCounter = 0;
function defaultCommandId() {
  const random = globalThis.crypto?.randomUUID?.();
  return random ?? `cmd-${Date.now().toString(36)}-${(fallbackCounter += 1).toString(36)}`;
}

/**
 * V2 遊戲工作階段。保存最新的遊戲回應，負責：
 * - 每次送出都帶上最新 revision，成功後以回應覆蓋本地狀態。
 * - 每個操作產生新的指令 ID；網路失敗重試時沿用同一 ID 與 revision，後端會辨識為重送，不會重複執行。
 * - 同一時間只允許一個請求，其他呼叫立即以 busy 拒絕（防重複點擊）。
 * - 收到 stale_revision 時重新讀取最新狀態，但不自動重送，讓玩家重新決定。
 * @param {{ client?: ReturnType<typeof createV2Client>, newCommandId?: () => string, retries?: number, retryDelayMs?: number, sleep?: (ms: number) => Promise<void> }} [options]
 */
export function createV2Session({
  client = createV2Client(), validate = validateView, newCommandId = defaultCommandId, retries = 2, retryDelayMs = 400,
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
} = {}) {
  let game = null;
  let busy = false;
  let syncRequired = false;
  const listeners = new Set();

  function emit() {
    for (const listener of listeners) listener({ game, busy });
  }

  async function exclusive(task) {
    if (busy) throw new V2ApiError('busy', 0);
    busy = true;
    emit();
    try {
      return await task();
    } finally {
      busy = false;
      emit();
    }
  }

  function accept(view) {
    game = view;
    syncRequired = false;
    return view;
  }

  async function readGame(id) {
    const view = validate(await client.getGame(id), 200, { id });
    if (game?.id === id && view.revision < game.revision) {
      throw new V2ApiError('invalid_response', 200);
    }
    return view;
  }

  async function withRetry(call, shouldRetry = isRetryable) {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await call();
      } catch (error) {
        if (attempt >= retries || !shouldRetry(error)) throw error;
        await sleep(retryDelayMs * (attempt + 1));
      }
    }
  }

  return {
    get game() { return game; },
    get busy() { return busy; },
    get syncRequired() { return syncRequired; },
    /** @param {(snapshot: { game: object | null, busy: boolean }) => void} listener */
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    /** 建立新遊戲。建立不是冪等操作，因此不自動重試。 */
    start: () => exclusive(async () => accept(validate(await client.createGame(), 201, { initial: true }))),
    /** 讀取指定遊戲，例如重新整理頁面後接續。 */
    load: id => exclusive(async () => accept(await withRetry(() => readGame(id)))),
    /** 重新讀取目前遊戲。 */
    refresh: () => exclusive(async () => {
      if (!game) throw new V2ApiError('no_game', 0);
      return accept(await withRetry(() => readGame(game.id)));
    }),
    /**
     * 送出一個指令，例如 { type: 'action', id: 'coPlan', patientId: 'A' }。
     * 成功回傳最新遊戲；失敗時本地狀態不變（stale_revision 會先更新為最新狀態再拋出錯誤）。
     */
    send: command => exclusive(async () => {
      if (!game) throw new V2ApiError('no_game', 0);
      if (syncRequired) throw new V2ApiError('command_sync_required', 0);
      const body = { revision: game.revision, commandId: newCommandId(), command };
      try {
        const id = game.id;
        const send = async () => validate(await client.sendCommand(id, body), 200, {
          id, commandRevision: body.revision,
        });
        return accept(await withRetry(send, isUncertainCommand));
      } catch (error) {
        if (error instanceof V2ApiError && error.code === 'stale_revision') {
          try {
            accept(await withRetry(() => readGame(game.id)));
          } catch {
            // 未取得最新狀態前，禁止再次送出指令。
            syncRequired = true;
          }
        }
        if (isUncertainCommand(error)) {
          syncRequired = true;
          throw new V2ApiError('command_sync_required', error.status);
        }
        throw error;
      }
    }),
  };
}

const MESSAGES = {
  network_error: '無法連線到後端 API，請確認後端已啟動。',
  timeout: '後端回應逾時，請稍後再試。',
  command_sync_required: '無法確認指令結果，操作可能已完成。請先重新讀取狀態，再決定是否操作。',
  invalid_response: '後端沒有回傳有效資料，請確認後端已啟動（開發模式由 Vite 代理至 127.0.0.1:3001）。',
  busy: '上一個操作還在處理中，請稍候。',
  no_game: '尚未建立或讀取遊戲。',
  v2_unconfigured: '後端尚未啟用 V2。請設定 V2_CANDIDATE_PROFILE（例如 acceptance）後重新啟動後端。',
  session_limit: '後端進行中的遊戲已達上限，請重新啟動後端後再試。',
  game_not_found: '找不到這局遊戲，後端可能已重新啟動。請建立新遊戲。',
  stale_revision: '進度已在其他地方更新。請確認最新狀態後再操作。',
  command_id_conflict: '指令識別碼衝突，剛才的操作沒有送出。',
  command_rejected: '遊戲規則不允許這個操作。',
  rule_undecided: '這個操作依賴尚未核定的規則，目前無法使用。',
  invalid_command: '送出的指令格式不正確。',
  invalid_request: '請求格式不正確。',
  invalid_json: '請求格式不正確。',
  internal_error: '後端發生內部錯誤，請查看後端紀錄。',
};

/** 轉成可顯示的訊息。command_rejected 等錯誤會附上後端說明。 */
export function describeV2ApiError(error) {
  if (!(error instanceof V2ApiError)) return '發生未預期的錯誤。';
  const text = MESSAGES[error.code] ?? '後端回傳無法處理的錯誤。';
  const detail = error.serverMessage ? `：${error.serverMessage}` : '';
  return error.status ? `${text}${detail}（HTTP ${error.status} ${error.code}）` : `${text}${detail}`;
}

/**
 * 演出播放進度追蹤器：以遊戲 ID 與後端回傳的 presentations 佇列 / presentation.id / revision 辨識是否已播放，
 * 避免冪等重送、頁面重新整理或跨分頁同步時重複播放同一段演出，亦避免後續無演出指令覆蓋尚未播放的演出。
 * 搭配共享 storage（例如 localStorage）與 storage 事件可在同源分頁間即時同步播放進度。
 * @param {{ storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>, storageKeyPrefix?: string, eventTarget?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> }} [options]
 */
export function createV2PresentationTracker({
  storage,
  storageKeyPrefix = 'v2-story-progress:',
  eventTarget = globalThis.window,
} = {}) {
  const memory = new Map();
  const listeners = new Set();

  function read(gameId) {
    if (storage) {
      try {
        const raw = storage.getItem(storageKeyPrefix + gameId);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (isRecord(parsed) && Number.isSafeInteger(parsed.lastRevision)
            && (parsed.lastPresentationId === null || typeof parsed.lastPresentationId === 'string')) {
            return { lastPresentationId: parsed.lastPresentationId, lastRevision: parsed.lastRevision };
          }
        }
      } catch {
        // 忽略受損的本機進度紀錄，退回記憶體狀態
      }
    }
    return memory.get(gameId) ?? { lastPresentationId: null, lastRevision: -1 };
  }

  function emit() {
    for (const listener of listeners) listener();
  }

  function onStorage(event) {
    if (!storage) return;
    if (event.storageArea && event.storageArea !== storage) return;
    if (event.key !== null && event.key !== undefined && !event.key.startsWith(storageKeyPrefix)) return;
    emit();
  }

  function write(gameId, progress) {
    memory.set(gameId, progress);
    if (storage) {
      try {
        storage.setItem(storageKeyPrefix + gameId, JSON.stringify(progress));
      } catch {
        // 儲存空間受限時維持記憶體追蹤
      }
    }
    emit();
  }

  function getPendingPresentations(view) {
    const story = view?.story;
    if (!view?.id || !story) return [];
    const queue = Array.isArray(story.presentations)
      ? story.presentations
      : (story.presentation ? [story.presentation] : []);
    const { lastPresentationId, lastRevision } = read(view.id);
    return queue.filter(item =>
      Array.isArray(item?.beats) && item.beats.length > 0
      && Number.isSafeInteger(item.revision)
      && item.revision > lastRevision
      && item.id !== lastPresentationId);
  }

  return {
    getProgress: gameId => read(gameId),
    getPendingPresentations,
    shouldPlay: view => getPendingPresentations(view).length > 0,
    markPlayed(view, targetPresentation) {
      if (!view?.id) return;
      const presentation = targetPresentation ?? getPendingPresentations(view)[0] ?? view?.story?.presentation;
      if (!presentation || !Number.isSafeInteger(presentation.revision) || !isNonEmptyString(presentation.id)) return;
      const current = read(view.id);
      if (presentation.revision < current.lastRevision) return;
      if (presentation.revision === current.lastRevision && presentation.id === current.lastPresentationId) return;
      write(view.id, { lastPresentationId: presentation.id, lastRevision: presentation.revision });
    },
    subscribe(listener) {
      if (listeners.size === 0 && storage && eventTarget?.addEventListener) {
        eventTarget.addEventListener('storage', onStorage);
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && storage && eventTarget?.removeEventListener) {
          eventTarget.removeEventListener('storage', onStorage);
        }
      };
    },
    reset(gameId) {
      memory.delete(gameId);
      if (storage) {
        try {
          storage.removeItem(storageKeyPrefix + gameId);
        } catch {
          // 忽略清除錯誤
        }
      }
      emit();
    },
  };
}
