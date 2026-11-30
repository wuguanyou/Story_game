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

/**
 * 建立底層 client。測試或 Node 環境可傳入完整的 baseUrl 與 fetch。
 * @param {{ baseUrl?: string, fetch?: typeof fetch, timeoutMs?: number }} [options]
 */
export function createV2Client({ baseUrl = DEFAULT_BASE, fetch: fetchImpl = (...args) => fetch(...args), timeoutMs = 8000 } = {}) {
  async function request(path, init = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, {
        ...init,
        headers: init.body ? { 'Content-Type': 'application/json' } : undefined,
        signal: controller.signal,
      });
    } catch (error) {
      throw new V2ApiError(controller.signal.aborted ? 'timeout' : 'network_error', 0);
    } finally {
      clearTimeout(timer);
    }
    let data;
    try {
      data = await response.json();
    } catch {
      // Vite 代理在後端未啟動時會回傳非 JSON 的錯誤頁
      throw new V2ApiError('invalid_response', response.status);
    }
    if (!response.ok) {
      const code = data && typeof data.error === 'string' ? data.error : `http_${response.status}`;
      throw new V2ApiError(code, response.status, { message: data?.message, revision: data?.revision });
    }
    return data;
  }

  return {
    createGame: () => request('', { method: 'POST' }),
    getGame: id => request(`/${encodeURIComponent(id)}`),
    /** @param {{ revision: number, commandId: string, command: object }} body */
    sendCommand: (id, body) => request(`/${encodeURIComponent(id)}/commands`, { method: 'POST', body: JSON.stringify(body) }),
  };
}

/** 未取得回應或代理暫時失敗時才重試；伺服器已判斷的錯誤一律不重試。 */
function isRetryable(error) {
  return error instanceof V2ApiError
    && (error.status === 0 || error.status === 502 || error.status === 504);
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
  client = createV2Client(), newCommandId = defaultCommandId, retries = 2, retryDelayMs = 400,
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
} = {}) {
  let game = null;
  let busy = false;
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
    return view;
  }

  async function withRetry(call) {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await call();
      } catch (error) {
        if (attempt >= retries || !isRetryable(error)) throw error;
        await sleep(retryDelayMs * (attempt + 1));
      }
    }
  }

  return {
    get game() { return game; },
    get busy() { return busy; },
    /** @param {(snapshot: { game: object | null, busy: boolean }) => void} listener */
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    /** 建立新遊戲。建立不是冪等操作，因此不自動重試。 */
    start: () => exclusive(async () => accept(await client.createGame())),
    /** 讀取指定遊戲，例如重新整理頁面後接續。 */
    load: id => exclusive(async () => accept(await withRetry(() => client.getGame(id)))),
    /** 重新讀取目前遊戲。 */
    refresh: () => exclusive(async () => {
      if (!game) throw new V2ApiError('no_game', 0);
      return accept(await withRetry(() => client.getGame(game.id)));
    }),
    /**
     * 送出一個指令，例如 { type: 'action', id: 'coPlan', patientId: 'A' }。
     * 成功回傳最新遊戲；失敗時本地狀態不變（stale_revision 會先更新為最新狀態再拋出錯誤）。
     */
    send: command => exclusive(async () => {
      if (!game) throw new V2ApiError('no_game', 0);
      const body = { revision: game.revision, commandId: newCommandId(), command };
      try {
        return accept(await withRetry(() => client.sendCommand(game.id, body)));
      } catch (error) {
        if (error instanceof V2ApiError && error.code === 'stale_revision') {
          try {
            accept(await withRetry(() => client.getGame(game.id)));
          } catch {
            // 重新讀取失敗時保留原狀態，仍回報 stale_revision
          }
        }
        throw error;
      }
    }),
  };
}

const MESSAGES = {
  network_error: '無法連線到後端 API，請確認後端已啟動。',
  timeout: '後端回應逾時，已重試仍未成功。操作可能已完成，請重新讀取狀態後再決定。',
  invalid_response: '後端沒有回傳有效資料，請確認後端已啟動（開發模式由 Vite 代理至 127.0.0.1:3001）。',
  busy: '上一個操作還在處理中，請稍候。',
  no_game: '尚未建立或讀取遊戲。',
  v2_unconfigured: '後端尚未啟用 V2。請設定 V2_CANDIDATE_PROFILE（例如 acceptance）後重新啟動後端。',
  session_limit: '後端進行中的遊戲已達上限，請重新啟動後端後再試。',
  game_not_found: '找不到這局遊戲，後端可能已重新啟動。請建立新遊戲。',
  stale_revision: '進度已在其他地方更新，已重新讀取最新狀態。剛才的操作沒有送出，請確認畫面後再操作。',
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
