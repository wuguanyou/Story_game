import { describe, expect, it, vi } from 'vitest';
import { V2ApiError, createV2Client, createV2PresentationTracker, createV2Session, describeV2ApiError } from './v2GameApi.js';

const json = (status, body) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json' },
});

function view(revision, state = {}) {
  const stats = { H: 20, T: 10, R: 25, D: 0 };
  return {
    id: 'g1', revision, profile: 'acceptance', careMode: 'direct',
    state: {
      day: 1, ap: 5 - revision, M: 20, W: 0, nightSettled: false, crisisStage: 'inactive',
      patients: { A: stats, B: stats, C: stats }, visitedToday: [],
      evidence: { E1: false, E2: false, E3: false, E4: false, E5: false },
      cores: { K1: false, K2: false, K3: false },
      ...state,
    },
  };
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
    const { fetch, calls } = scriptedFetch(json(201, view(0)), json(200, { ...view(0), id: 'a/b' }), json(200, view(1)));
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
  it('共用同一個逾時期限等待 HTTP 回應和 JSON，即使讀取端未處理 abort', async () => {
    vi.useFakeTimers();
    try {
      let signal;
      const parse = vi.fn(() => new Promise(() => {}));
      const { fetch } = scriptedFetch(init => new Promise(resolve => {
        signal = init.signal;
        setTimeout(() => resolve({ status: 200, ok: true, json: parse }), 7);
      }));
      const pending = expect(createV2Client({ fetch, timeoutMs: 10 }).getGame('g1'))
        .rejects.toMatchObject({ code: 'timeout' });
      await vi.advanceTimersByTimeAsync(7);
      expect(parse).toHaveBeenCalledOnce();
      expect(signal.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(3);
      await pending;
      expect(signal.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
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
      json(503, { error: 'v2_unconfigured' }), json(200, view(0)),
      json(409, { error: 'command_rejected', message: '專業治療需要病歷' }),
    );
    const game = session(fetch, { retries: 2 });
    await game.start();
    await expect(game.send({ type: 'advanceDay' })).rejects.toMatchObject({ code: 'command_sync_required' });
    expect(calls).toHaveLength(4);
    expect(game.syncRequired).toBe(true);
    await expect(game.send({ type: 'advanceDay' })).rejects.toMatchObject({ code: 'command_sync_required' });
    expect(calls).toHaveLength(4);
    await expect(game.refresh()).rejects.toMatchObject({ code: 'v2_unconfigured' });
    expect(game.syncRequired).toBe(true);
    await expect(game.send({ type: 'advanceDay' })).rejects.toMatchObject({ code: 'command_sync_required' });
    expect(calls).toHaveLength(5);
    await game.refresh();
    expect(game.syncRequired).toBe(false);
    await expect(game.send({ type: 'action', id: 'professionalTreatment', patientId: 'A' })).rejects.toMatchObject({ code: 'command_rejected' });
    expect(calls).toHaveLength(7);
    expect(game.game.revision).toBe(0);
  });


  it.each([
    { ...view(0), id: '' },
    { ...view(0), profile: undefined },
    { ...view(0), careMode: 'unknown' },
    view(1),
    view(0, { patients: {} }),
    view(0, { ap: '5' }),
    view(0, { finalReport: { ending: 'example' } }),
  ])('拒絕建立遊戲時無效的成功回應 %#', async invalidView => {
    const { fetch, calls } = scriptedFetch(json(201, invalidView));
    const game = session(fetch);
    await expect(game.start()).rejects.toMatchObject({ code: 'invalid_response' });
    expect(game.game).toBeNull();
    expect(calls).toHaveLength(1);
  });

  it('讀取回應須屬於指定遊戲，同一局的 revision 不可倒退', async () => {
    const { fetch } = scriptedFetch(
      json(200, view(3)), json(200, view(2)), json(200, view(4)),
      json(200, { ...view(0), id: 'g2' }),
    );
    const game = session(fetch);
    const original = await game.load('g1');
    await expect(game.refresh()).rejects.toMatchObject({ code: 'invalid_response' });
    await expect(game.load('g2')).rejects.toMatchObject({ code: 'invalid_response' });
    expect(game.game).toBe(original);
    await expect(game.load('g2')).resolves.toMatchObject({ id: 'g2', revision: 0 });
  });

  it('JSON 損壞或成功回應的遊戲 ID 錯誤時沿用同一指令重試，接受較新版本的重送回應', async () => {
    const { fetch, calls } = scriptedFetch(
      json(201, view(0)), new Response('{', { status: 200 }),
      json(200, { ...view(1), id: 'other' }), json(200, { ...view(3), replayed: true }),
    );
    const game = session(fetch);
    await game.start();
    await expect(game.send({ type: 'advanceDay' })).resolves.toMatchObject({ revision: 3, replayed: true });
    expect(calls.slice(1).map(call => call.body)).toEqual(Array(3).fill({
      revision: 0, commandId: 'id-1', command: { type: 'advanceDay' },
    }));
  });

  it('指令版本不符時保留狀態，重試用盡後提示重新讀取', async () => {
    const { fetch, calls } = scriptedFetch(
      json(200, view(2)), json(200, view(2)), json(200, view(4)),
      json(200, { ...view(1), replayed: true }), json(200, view(3)),
      json(200, { ...view(3), changed: false }),
    );
    const game = session(fetch);
    const original = await game.load('g1');
    const command = { type: 'advanceDay' };
    const error = await game.send(command).catch(error => error);
    expect(error).toMatchObject({ code: 'command_sync_required' });
    expect(describeV2ApiError(error)).toMatch(/操作可能已完成。請先重新讀取狀態/);
    expect(calls.slice(1).map(call => call.body)).toEqual(Array(3).fill({
      revision: 2, commandId: 'id-1', command,
    }));
    expect(game.game).toBe(original);
    await expect(game.refresh()).resolves.toMatchObject({ revision: 3 });
    await expect(game.send({ type: 'submitReport' })).resolves.toMatchObject({ revision: 3, changed: false });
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

  it('過期版本且自動同步失敗時，成功同步前不送出新指令', async () => {
    const { fetch, calls } = scriptedFetch(
      json(201, view(0)), json(409, { error: 'stale_revision', revision: 2 }),
      new TypeError('offline'), json(200, view(2)), json(200, view(3)),
    );
    const game = session(fetch, { retries: 0 });
    await game.start();
    await expect(game.send({ type: 'advanceDay' })).rejects.toMatchObject({ code: 'stale_revision' });
    expect(game.syncRequired).toBe(true);
    await expect(game.send({ type: 'advanceDay' })).rejects.toMatchObject({ code: 'command_sync_required' });
    expect(calls).toHaveLength(3);
    await game.refresh();
    expect(game.syncRequired).toBe(false);
    await game.send({ type: 'advanceDay' });
    expect(calls[4].body.revision).toBe(2);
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

describe('createV2PresentationTracker', () => {
  function memoryStorage() {
    const map = new Map();
    return {
      getItem: key => map.get(key) ?? null,
      setItem: (key, value) => map.set(key, String(value)),
      removeItem: key => map.delete(key),
    };
  }

  function storyView(revision, commandId, beatIds, presentations) {
    const presentation = {
      id: commandId ? `rev-${revision}:${commandId}` : `rev-${revision}:initial`,
      revision,
      commandId,
      outcomeEventIds: [],
      beats: beatIds.map(id => ({ id, kind: 'choice', sourceId: id, title: id, summary: id, sourcePages: [4], dialogueStatus: 'pending', scenes: [] })),
    };
    return {
      ...view(revision),
      story: {
        source: 'test.pdf',
        revision,
        events: [],
        presentation,
        ...(presentations ? { presentations } : {}),
      },
    };
  }

  it('避免冪等重送、頁面重新整理與跨分頁造成重複播放，並依序保留未播演出', () => {
    const storage = memoryStorage();
    const bus = new EventTarget();
    const tabA = createV2PresentationTracker({ storage, eventTarget: bus });
    const tabB = createV2PresentationTracker({ storage, eventTarget: bus });
    const rev0 = storyView(0, null, []);
    const rev1 = storyView(1, 'cmd-1', ['busTransition']);
    const rev2 = storyView(2, 'cmd-2', ['day1AfterAcceptRules'], [rev1.story.presentation, storyView(2, 'cmd-2', ['day1AfterAcceptRules']).story.presentation]);
    // rev-3 為無演出指令，但 story.presentations 仍保留 rev-1 與 rev-2
    const rev3 = storyView(3, 'cmd-3', [], rev2.story.presentations);

    expect(tabA.shouldPlay(rev0)).toBe(false);
    expect(tabA.getPendingPresentations(rev3).map(p => p.id)).toEqual(['rev-1:cmd-1', 'rev-2:cmd-2']);

    // Tab A 標記第一段已播放，只前進到 rev-1，不跳過 rev-2
    const tabBUpdates = [];
    const unsubscribe = tabB.subscribe(() => tabBUpdates.push(tabB.getProgress('g1')));
    tabA.markPlayed(rev3);
    expect(tabA.getPendingPresentations(rev3).map(p => p.id)).toEqual(['rev-2:cmd-2']);

    // 模擬瀏覽器跨分頁 storage 事件通知 Tab B
    const storageEvent = new Event('storage');
    storageEvent.key = 'v2-story-progress:g1';
    storageEvent.storageArea = storage;
    bus.dispatchEvent(storageEvent);

    expect(tabBUpdates).toEqual([{ lastPresentationId: 'rev-1:cmd-1', lastRevision: 1 }]);
    expect(tabB.getPendingPresentations(rev3).map(p => p.id)).toEqual(['rev-2:cmd-2']);
    expect(tabB.shouldPlay({ ...rev1, replayed: true })).toBe(false);

    // 重新整理建立新 tracker，從 storage 讀回進度，不重複播放 rev-1，只剩 rev-2
    const refreshed = createV2PresentationTracker({ storage, eventTarget: bus });
    expect(refreshed.shouldPlay(rev1)).toBe(false);
    expect(refreshed.getPendingPresentations(rev3).map(p => p.id)).toEqual(['rev-2:cmd-2']);

    // 標記第二段後全數播畢，不會變更任何 API 狀態
    refreshed.markPlayed(rev3);
    expect(refreshed.shouldPlay(rev3)).toBe(false);
    expect(refreshed.getProgress('g1')).toEqual({ lastPresentationId: 'rev-2:cmd-2', lastRevision: 2 });

    // 取消訂閱後不再收到後續 storage 事件
    unsubscribe();
    bus.dispatchEvent(storageEvent);
    expect(tabBUpdates).toHaveLength(1);
  });

  it('驗證 story.revision 與回應 revision 不符或 presentations 順序錯誤時拒絕為 invalid_response', async () => {
    const bad = {
      ...view(1),
      story: {
        source: 'test.pdf',
        revision: 0,
        events: [],
        presentation: { id: 'rev-0:initial', revision: 0, commandId: null, outcomeEventIds: [], beats: [] },
      },
    };
    const badQueue = {
      ...view(2),
      story: {
        source: 'test.pdf',
        revision: 2,
        events: [],
        presentation: { id: 'rev-2:c2', revision: 2, commandId: 'c2', outcomeEventIds: [], beats: [] },
        presentations: [
          { id: 'rev-2:c2', revision: 2, commandId: 'c2', outcomeEventIds: [], beats: [] },
          { id: 'rev-1:c1', revision: 1, commandId: 'c1', outcomeEventIds: [], beats: [] },
        ],
      },
    };
    const { fetch } = scriptedFetch(json(200, bad), json(200, badQueue));
    const client = createV2Client({ fetch });
    await expect(client.getGame('g1')).rejects.toMatchObject({ code: 'invalid_response' });
    await expect(client.getGame('g1')).rejects.toMatchObject({ code: 'invalid_response' });
  });
});
