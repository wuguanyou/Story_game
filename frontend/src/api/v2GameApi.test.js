import { describe, expect, it, vi } from 'vitest';
import { V2ApiError, createV2Client, createV2Session, describeV2ApiError } from './v2GameApi.js';

const json = (status, body) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json' },
});

function view(revision, state = {}) {
  return { id: 'g1', revision, profile: 'acceptance', careMode: 'direct', state: { day: 1, ap: 5 - revision, ...state } };
}

/** 依序回應的假 fetch。項目可為 Response、Error（模擬斷線）或回傳 Promise 的函式。 */
function scriptedFetch(...replies) {
  const calls = [];
  const fetch = vi.fn(async (url, init = {}) => {
    calls.push({ url, method: init.method ?? 'GET', body: init.body ? JSON.parse(init.body) : undefined });
    const reply = replies.shift();
    if (reply === undefined) throw new Error('沒有預設回應');
    if (reply instanceof Error) throw reply;
    return typeof reply === 'function' ? reply(init) : reply;
  });
  return { fetch, calls };
}

function session(fetch, options = {}) {
  let next = 0;
  return createV2Session({
    client: createV2Client({ fetch, baseUrl: '/api/v2/games' }),
    newCommandId: () => `id-${(next += 1)}`,
    sleep: async () => {},
    ...options,
  });
}

describe('createV2Client', () => {
  it('呼叫三個 V2 端點，指令以 JSON 送出', async () => {
    const { fetch, calls } = scriptedFetch(json(201, view(0)), json(200, view(0)), json(200, view(1)));
    const client = createV2Client({ fetch });
    await client.createGame();
    await client.getGame('a/b');
    await client.sendCommand('g1', { revision: 0, commandId: 'c', command: { type: 'advanceDay' } });
    expect(calls.map(call => `${call.method} ${call.url}`)).toEqual([
      'POST /api/v2/games', 'GET /api/v2/games/a%2Fb', 'POST /api/v2/games/g1/commands',
    ]);
    expect(calls[2].body).toEqual({ revision: 0, commandId: 'c', command: { type: 'advanceDay' } });
  });

  it('把後端錯誤、斷線、逾時與非 JSON 回應轉成 V2ApiError', async () => {
    const { fetch } = scriptedFetch(
      json(409, { error: 'command_rejected', message: 'AP 不足' }),
      new TypeError('fetch failed'),
      new Response('<html>', { status: 502 }),
    );
    const client = createV2Client({ fetch });
    await expect(client.getGame('g1')).rejects.toMatchObject({ code: 'command_rejected', status: 409, serverMessage: 'AP 不足' });
    await expect(client.getGame('g1')).rejects.toMatchObject({ code: 'network_error', status: 0 });
    await expect(client.getGame('g1')).rejects.toMatchObject({ code: 'invalid_response', status: 502 });

    const hanging = vi.fn((_url, init) => new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    }));
    await expect(createV2Client({ fetch: hanging, timeoutMs: 5 }).getGame('g1')).rejects.toMatchObject({ code: 'timeout' });
  });
});

describe('createV2Session', () => {
  it('每次送出帶最新 revision 與新的指令 ID，成功後以回應更新狀態', async () => {
    const { fetch, calls } = scriptedFetch(json(201, view(0)), json(200, view(1)), json(200, view(2)));
    const game = session(fetch);
    await game.start();
    await game.send({ type: 'action', id: 'coPlan', patientId: 'A' });
    await game.send({ type: 'action', id: 'coPlan', patientId: 'A' });
    expect(calls.slice(1).map(call => [call.body.revision, call.body.commandId])).toEqual([[0, 'id-1'], [1, 'id-2']]);
    expect(game.game.revision).toBe(2);
  });

  it('網路失敗時以同一指令 ID 與 revision 重試，後端辨識為重送時不重複執行', async () => {
    const { fetch, calls } = scriptedFetch(
      json(201, view(0)),
      new TypeError('fetch failed'),
      new Response('bad gateway', { status: 502 }),
      json(200, { ...view(1), replayed: true }),
    );
    const game = session(fetch);
    await game.start();
    const result = await game.send({ type: 'advanceDay' });
    expect(result.replayed).toBe(true);
    const commands = calls.slice(1).map(call => call.body);
    expect(commands).toHaveLength(3);
    expect(new Set(commands.map(body => JSON.stringify(body))).size).toBe(1);
    expect(game.game.revision).toBe(1);
  });

  it('重試次數用盡時拋出錯誤且本地狀態不變；伺服器判斷的錯誤不重試', async () => {
    const { fetch, calls } = scriptedFetch(
      json(201, view(0)),
      new TypeError('x'), new TypeError('x'), new TypeError('x'),
      json(409, { error: 'command_rejected', message: '專業治療需要病歷' }),
    );
    const game = session(fetch, { retries: 2 });
    await game.start();
    await expect(game.send({ type: 'advanceDay' })).rejects.toMatchObject({ code: 'network_error' });
    expect(calls).toHaveLength(4);
    await expect(game.send({ type: 'action', id: 'professionalTreatment', patientId: 'A' })).rejects.toMatchObject({ code: 'command_rejected' });
    expect(calls).toHaveLength(5);
    expect(game.game.revision).toBe(0);
  });

  it('處理中再次送出會立即以 busy 拒絕，不會發出第二個請求', async () => {
    let release;
    const { fetch, calls } = scriptedFetch(json(201, view(0)), () => new Promise(resolve => { release = () => resolve(json(200, view(1))); }));
    const game = session(fetch);
    await game.start();
    const snapshots = [];
    game.subscribe(snapshot => snapshots.push(snapshot.busy));
    const first = game.send({ type: 'advanceDay' });
    await expect(game.send({ type: 'advanceDay' })).rejects.toMatchObject({ code: 'busy' });
    expect(game.busy).toBe(true);
    release();
    await first;
    expect(calls).toHaveLength(2);
    expect(snapshots).toEqual([true, false]);
    expect(game.busy).toBe(false);
  });

  it('過期版本時重新讀取最新狀態但不自動重送', async () => {
    const { fetch, calls } = scriptedFetch(
      json(201, view(0)),
      json(409, { error: 'stale_revision', revision: 3 }),
      json(200, view(3)),
    );
    const game = session(fetch);
    await game.start();
    await expect(game.send({ type: 'advanceDay' })).rejects.toMatchObject({ code: 'stale_revision', revision: 3 });
    expect(game.game.revision).toBe(3);
    expect(calls.map(call => call.method)).toEqual(['POST', 'POST', 'GET']);
  });

  it('尚未建立遊戲時不能送出指令；建立遊戲不自動重試', async () => {
    const { fetch, calls } = scriptedFetch(new TypeError('x'));
    const game = session(fetch);
    await expect(game.send({ type: 'advanceDay' })).rejects.toMatchObject({ code: 'no_game' });
    await expect(game.refresh()).rejects.toMatchObject({ code: 'no_game' });
    await expect(game.start()).rejects.toMatchObject({ code: 'network_error' });
    expect(calls).toHaveLength(1);
  });
});

describe('describeV2ApiError', () => {
  it('附上後端說明與狀態碼', () => {
    expect(describeV2ApiError(new V2ApiError('command_rejected', 409, { message: 'AP 不足' })))
      .toBe('遊戲規則不允許這個操作。：AP 不足（HTTP 409 command_rejected）');
    expect(describeV2ApiError(new V2ApiError('busy', 0))).toBe('上一個操作還在處理中，請稍候。');
    expect(describeV2ApiError(new V2ApiError('v2_unconfigured', 503))).toMatch(/V2_CANDIDATE_PROFILE/);
    expect(describeV2ApiError(new Error('x'))).toBe('發生未預期的錯誤。');
  });
});
