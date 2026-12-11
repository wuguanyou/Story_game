import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import App from '../../App.jsx';
import { createV2Client, createV2PresentationTracker, createV2Session } from '../../api/v2GameApi.js';
import V2StoryGame, { PENDING_DIALOGUE_TEXT } from './V2StoryGame.jsx';

const json = (status, body) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json' },
});

function makeView(revision, overrides = {}) {
  const { state, story, ...rest } = overrides;
  return {
    id: 'v2-g1',
    revision,
    profile: 'acceptance',
    careMode: 'direct',
    availableCommands: [
      { type: 'action', id: 'coPlan', patientId: 'A' },
      { type: 'freeDialogue', patientId: 'A' },
    ],
    state: {
      day: 1,
      ap: 5,
      M: 20,
      W: 0,
      crisisStage: 'inactive',
      nightSettled: false,
      visitedToday: [],
      evidence: { E1: false, E2: false, E3: false, E4: false, E5: false },
      cores: { K1: false, K2: false, K3: false },
      irreversibleInjuries: { A: false, B: false, C: false },
      patients: {
        A: { H: 20, T: 10, R: 25, D: 0 },
        B: { H: 15, T: 30, R: 30, D: 0 },
        C: { H: 10, T: 5, R: 40, D: 0 },
      },
      personality: { scores: { E: 0, I: 0, S: 0, N: 0, T: 0, F: 0, J: 0, P: 0 }, locked: null },
      ...state,
    },
    ...(story ? { story } : {}),
    ...rest,
  };
}

function setupV2(...replies) {
  const calls = [];
  const fetch = vi.fn(async (url, init = {}) => {
    calls.push({
      url: String(url),
      method: init.method ?? 'GET',
      body: init.body ? JSON.parse(init.body) : undefined,
    });
    const reply = replies.shift();
    if (!reply) throw new Error(`未預期的請求：${init.method ?? 'GET'} ${url}`);
    return typeof reply === 'function' ? reply() : reply;
  });
  const session = createV2Session({
    client: createV2Client({ fetch }),
    newCommandId: () => `cmd-${calls.length}`,
    retries: 0,
    sleep: async () => {},
  });
  const tracker = createV2PresentationTracker({ storage: globalThis.localStorage });
  return {
    calls,
    session,
    tracker,
    renderView: (props = {}) => render(
      <V2StoryGame session={session} tracker={tracker} onExit={() => {}} {...props} />,
    ),
  };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  globalThis.localStorage?.clear?.();
});

describe('V2StoryGame 溫室正式畫面整合（Issue #35）', () => {
  it('建立遊戲顯示序章／事件原文台詞與選項，送出選項後單次播放演出並於重新載入時不重播', async () => {
    const prologueCmd = { type: 'earlyEvent', id: 'prologue', choice: 'keepTape' };
    const initial = makeView(0, {
      availableCommands: [prologueCmd, { type: 'action', id: 'coPlan', patientId: 'A' }],
      story: {
        source: 'v2-story.json',
        revision: 0,
        events: [{
          id: 'prologue',
          day: 1,
          title: '被刪除的錄影帶',
          summary: '序章摘要',
          sourcePages: [4],
          dialogueStatus: 'pending',
          scenes: [{
            id: 'newsBroadcast',
            name: '新聞畫面',
            assetStatus: 'pending',
            background: null,
            audio: [],
            lines: [{ speaker: { id: 'news', name: '新聞主播' }, text: '白棘療養院近日發生重大醫療事故。', portrait: null, audio: null }],
          }],
          options: [{ id: 'keepTape', label: '保存錄影帶', command: prologueCmd }],
        }],
        presentation: { id: 'rev-0:initial', revision: 0, commandId: null, outcomeEventIds: [], beats: [] },
        presentations: [],
      },
    });
    const presentation = {
      id: 'rev-1:cmd-1',
      revision: 1,
      commandId: 'cmd-1',
      outcomeEventIds: [],
      beats: [{
        id: 'rev-1:choice:prologue:keepTape',
        kind: 'choice',
        sourceId: 'prologue/keepTape',
        title: '被刪除的錄影帶',
        summary: '巴士駛入森林。',
        sourcePages: [4],
        dialogueStatus: 'pending',
        scenes: [{
          id: 'busTransition',
          name: '轉場：巴士駛入森林',
          assetStatus: 'pending',
          background: null,
          audio: [],
          lines: [],
        }],
      }],
    };
    const afterChoice = makeView(1, {
      state: { evidence: { E1: true, E2: false, E3: false, E4: false, E5: false } },
      story: {
        source: 'v2-story.json',
        revision: 1,
        events: [],
        presentation,
        presentations: [presentation],
      },
    });

    const { calls, renderView, session } = setupV2(
      json(201, initial),
      json(200, afterChoice),
      json(200, afterChoice),
    );
    const { unmount } = renderView();

    await act(async () => fireEvent.click(screen.getByRole('button', { name: '開始新的 21 天考核' })));
    expect(screen.getByText('白棘療養院近日發生重大醫療事故。')).toBeTruthy();
    expect(screen.getByTestId('v2-event-dialogue').textContent).toContain('被刪除的錄影帶');

    await act(async () => fireEvent.click(screen.getByRole('button', { name: '保存錄影帶' })));
    expect(calls[1].body.command).toEqual(prologueCmd);
    const stage = screen.getByTestId('v2-presentation-stage');
    // 選後場景無台詞時顯示中性占位文案，不得退回顯示企劃摘要
    expect(stage.textContent).toContain(PENDING_DIALOGUE_TEXT);
    expect(stage.textContent).toContain('轉場：巴士駛入森林');
    expect(stage.textContent).not.toContain('巴士駛入森林。');

    await act(async () => fireEvent.click(screen.getByTestId('v2-presentation-next')));
    expect(screen.queryByTestId('v2-presentation-stage')).toBeNull();
    expect(screen.getByTestId('v2-event-dialogue')).toBeTruthy();

    // 標記已播後，紀錄彈窗須立即反映剛播完的演出（無須等待下一次後端回應）
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '紀錄' })));
    expect(screen.getByRole('dialog').textContent).toContain('被刪除的錄影帶');
    expect(screen.getByRole('dialog').textContent).not.toContain('巴士駛入森林。');
    expect(screen.getByRole('dialog').textContent).not.toMatch(/rev \d|outcome:|earlyEvent:/);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '關閉視窗' })));

    // 重新建立 tracker 並以 GET 同步同一局：已播演出不得重複播放
    unmount();
    const tracker2 = createV2PresentationTracker({ storage: globalThis.localStorage });
    render(<V2StoryGame session={session} tracker={tracker2} onExit={() => {}} />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '同步' })));
    expect(screen.queryByTestId('v2-presentation-stage')).toBeNull();
  });

  it('事件首場景無台詞時，講者欄退回顯示事件標題且不重複顯示標題標籤', async () => {
    const day9Cmd = { type: 'coreEvent', id: 'day9', choice: 'stayAllDay' };
    const view = makeView(0, {
      state: { day: 9 },
      availableCommands: [day9Cmd],
      story: {
        source: 'v2-story.json',
        revision: 0,
        events: [{
          id: 'day9',
          day: 9,
          title: '延伸向宿舍的藤蔓',
          summary: '第 9 天摘要',
          sourcePages: [12],
          dialogueStatus: 'pending',
          scenes: [{
            id: 'xiaTengRoomDay9',
            name: '夏藤病房：延伸向宿舍的藤蔓',
            assetStatus: 'pending',
            background: null,
            audio: [],
            lines: [],
          }],
          options: [{ id: 'stayAllDay', label: '整天陪著她', command: day9Cmd }],
        }],
        presentation: { id: 'rev-0:initial', revision: 0, commandId: null, outcomeEventIds: [], beats: [] },
        presentations: [],
      },
    });
    const { renderView } = setupV2(json(201, view));
    renderView();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '開始新的 21 天考核' })));

    const dialogue = screen.getByTestId('v2-event-dialogue');
    const speaker = dialogue.querySelector('.vn-speaker');
    expect(speaker.textContent).toBe('延伸向宿舍的藤蔓');
    expect(speaker.querySelector('.v2-beat-tag')).toBeNull();
    // 無台詞事件不得把企劃摘要（可能含隱藏數值與未來劇情）顯示給玩家
    expect(dialogue.textContent).toContain(PENDING_DIALOGUE_TEXT);
    expect(dialogue.textContent).not.toContain('第 9 天摘要');
  });

  it('busy 鎖定防連點、409 stale_revision 自動刷新且不重送，503 v2_unconfigured 顯示友善訊息', async () => {
    let releaseAction;
    const initial = makeView(0);
    const refreshed = makeView(2, { state: { ap: 3 } });
    const unconfigured = setupV2(json(503, { error: 'v2_unconfigured' }));
    unconfigured.renderView();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '開始新的 21 天考核' })));
    expect(screen.getByRole('alert').textContent).toContain('後端尚未啟用 V2');
    cleanup();

    const { calls, renderView } = setupV2(
      json(201, initial),
      () => new Promise(resolve => { releaseAction = () => resolve(json(409, { error: 'stale_revision', revision: 2 })); }),
      json(200, refreshed),
    );
    renderView();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '開始新的 21 天考核' })));

    const actionButton = screen.getByRole('button', { name: '共同制定療程：沈霧' });
    await act(async () => {
      fireEvent.click(actionButton);
      fireEvent.click(actionButton);
    });
    expect(calls.filter(c => c.method === 'POST')).toHaveLength(2); // 1 createGame + 1 command
    expect(actionButton.disabled).toBe(true);

    await act(async () => releaseAction());
    expect(screen.getByRole('alert').textContent).toContain('進度已在其他地方更新');
    expect(screen.getByRole('button', { name: '重新讀取最新狀態' })).toBeTruthy();
    expect(screen.getByTestId('v2-ap').textContent).toContain('3');
    // stale_revision 後不可自動重送失敗指令
    expect(calls.filter(c => c.url.endsWith('/commands'))).toHaveLength(1);
  });

  it('指令結果不明時鎖定行動，重新同步成功才解鎖', async () => {
    const { calls, renderView } = setupV2(
      json(201, makeView(0)),
      json(500, { error: 'internal_error' }),
      json(503, { error: 'v2_unconfigured' }),
      json(200, makeView(1, { state: { ap: 4 } })),
    );
    renderView();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '開始新的 21 天考核' })));
    const action = () => screen.getByRole('button', { name: '共同制定療程：沈霧' });
    await act(async () => fireEvent.click(action()));
    expect(action().disabled).toBe(true);
    expect(screen.getByRole('alert').textContent).toContain('操作可能已完成');
    await act(async () => fireEvent.click(action()));
    expect(calls.filter(c => c.url.endsWith('/commands'))).toHaveLength(1);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '重新讀取最新狀態' })));
    expect(action().disabled).toBe(true);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '重新讀取最新狀態' })));
    expect(action().disabled).toBe(false);
    expect(screen.getByTestId('v2-ap').textContent).toBe('AP 4');
  });

  it('非劇情自由行動與換日指令可從行動區執行並更新天數與 AP', async () => {
    const day1LastAp = makeView(1, {
      state: { day: 1, ap: 0 },
      availableCommands: [{ type: 'advanceDay' }],
    });
    const day2Start = makeView(2, {
      availableCommands: [
        { type: 'action', id: 'coPlan', patientId: 'B' },
        { type: 'action', id: 'overpromise', patientId: 'B' },
        { type: 'midEvent', id: 'makeupCore', core: 'K2' },
        { type: 'resolveMotherPlant', plan: 'evacuate' },
        { type: 'rescue', patientId: 'A', choice: 'openWithConsent' },
      ],
      state: { day: 2, ap: 5,
        evidence: { E1: false, E2: false, E3: true, E4: false, E5: false },
        cores: { K1: false, K2: true, K3: false },
        patients: {
        A: { H: 20, T: 10, R: 85, D: 0 },
        B: { H: 15, T: 30, R: 30, D: 0 },
        C: { H: 10, T: 5, R: 40, D: 0 },
      } },
    });
    const { calls, renderView } = setupV2(
      json(201, makeView(0)),
      json(200, day1LastAp),
      json(200, day2Start),
    );
    renderView();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '開始新的 21 天考核' })));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '共同制定療程：沈霧' })));
    expect(screen.getByTestId('v2-ap').textContent).toContain('0');

    await act(async () => fireEvent.click(screen.getByRole('button', { name: '進入下一天' })));
    expect(calls.at(-1).body.command).toEqual({ type: 'advanceDay' });
    expect(screen.getByTestId('v2-day').textContent).toContain('2');
    expect(screen.getByTestId('v2-ap').textContent).toContain('5');
    // 後端行動 id 為小寫 overpromise，須顯示中文標籤
    expect(screen.getByRole('button', { name: '過度承諾：夏藤' })).toBeTruthy();
    expect(screen.queryByText(/overpromise/)).toBeNull();
    // 企劃 p.6／p.20 名稱取代 K 代號與英文指令 id；警報不顯示數值門檻（企劃 p.7）
    expect(screen.getByRole('button', { name: '補做核心：夏藤（自我成長）' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '母株方案：公開並疏散' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '危機救援（沈霧）：由他決定開門' })).toBeTruthy();
    expect(document.body.textContent).toContain('警報：沈霧');
    expect(document.body.textContent).not.toContain('R≥80');

    // 狀態面板：只顯示警報與名稱，不列數值與代號（企劃 p.7、p.10）
    await act(async () => fireEvent.click(screen.getByRole('button', { name: /狀態/ })));
    const panel = screen.getByTestId('v2-status-panel');
    expect(panel.textContent).toContain('⚠ 警報中');
    expect(panel.textContent).not.toMatch(/H 治癒|T 信任|R 暴走|D 依賴|母株負荷|rev |候選設定檔/);
    expect(panel.textContent).not.toContain('85');
    expect(panel.textContent).toContain('設備圖');
    expect(panel.textContent).toContain('夏藤（自我成長）');
    expect(panel.textContent).not.toMatch(/\bE3\b|\bK2\b/);
  });

  it('第 15 天危機唯讀面板與第 21 天最終報告正確渲染且不重複播放演出', async () => {
    const day15View = makeView(20, {
      state: { day: 15, ap: 0, crisisStage: 'rescue' },
      availableCommands: [{ type: 'rescue', patientId: 'B', choice: 'releaseIndependently' }],
      story: {
        source: 'v2-story.json',
        revision: 20,
        events: [],
        presentation: { id: 'rev-20:cmd', revision: 20, commandId: 'cmd', outcomeEventIds: [], beats: [] },
        presentations: [],
        crisis: {
          stage: 'rescue',
          stagePresentation: { title: '個別救援階段' },
          patients: {
            A: { rescued: true, choice: 'openWithConsent', irreversibleInjury: false, presentation: null },
            B: { rescued: false, choice: null, irreversibleInjury: false, presentation: null },
            C: { rescued: false, choice: null, irreversibleInjury: false, presentation: null },
          },
          motherPlant: null,
        },
      },
    });
    const day21View = makeView(21, {
      availableCommands: [],
      state: {
        day: 21,
        ap: 0,
        finalReport: {
          ending: '06_dawn_gate',
          achievementId: 'ending_06',
          confinedToGreenhouse: false,
          crisisUncontrolled: false,
          personality: { type: 'ISFJ' },
          skill: { id: 'ISFJ', name: '安全庇護', used: true },
          epilogues: {
            A: ['autonomous_recovery'],
            B: ['autonomous_recovery'],
            C: ['autonomous_recovery'],
          },
          finalStats: {
            ap: 0,
            M: 0,
            W: 1,
            irreversibleInjuries: { A: false, B: false, C: false },
            patients: {
              A: { H: 90, T: 90, R: 10, D: 0 },
              B: { H: 85, T: 88, R: 15, D: 10 },
              C: { H: 82, T: 86, R: 12, D: 0 },
            },
          },
          decisions: { motherPlan: 'evacuate' },
        },
      },
      story: {
        source: 'v2-story.json',
        revision: 21,
        events: [],
        presentation: { id: 'rev-21:cmd', revision: 21, commandId: 'cmd', outcomeEventIds: [], beats: [] },
        presentations: [],
        ending: {
          id: '06_dawn_gate',
          achievementId: 'ending_06',
          confinedToGreenhouse: false,
          presentation: {
            title: '06 破曉之門｜Secret True End',
            summary: '白衡接受調查，三人轉往獨立照護。',
            scenes: [{ lines: [{ speaker: { name: '林序' }, text: '去任何我們自己想去的地方。' }] }],
          },
          epilogues: {
            A: [{ id: 'autonomous_recovery', presentation: { title: '沈霧：自主康復' } }],
            B: [{ id: 'autonomous_recovery', presentation: { title: '夏藤：自主康復' } }],
            C: [{ id: 'autonomous_recovery', presentation: { title: '赤野：自主康復' } }],
          },
        },
      },
    });

    const { renderView } = setupV2(json(200, day15View), json(200, day21View));
    renderView();
    fireEvent.change(screen.getByLabelText('遊戲 ID'), { target: { value: 'v2-g1' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '讀取進度' })));
    expect(screen.getByTestId('v2-crisis-readonly').textContent).toContain('個別救援階段');
    expect(screen.getByTestId('v2-crisis-readonly').textContent).toContain('沈霧(已救)');

    // 執行最後可用指令進入最終報告
    await act(async () => fireEvent.click(screen.getByRole('button', { name: /危機救援（夏藤）/ })));
    expect(screen.getByTestId('v2-final-report').textContent).toContain('06 破曉之門｜Secret True End');
    expect(screen.getByTestId('v2-final-report').textContent).toContain('去任何我們自己想去的地方。');
    expect(screen.getByTestId('v2-final-report').textContent).toContain('沈霧：自主康復');
    expect(screen.getByText('達成成就').nextElementSibling.textContent).toBe('06 破曉之門｜Secret True End');
    expect(screen.getByTestId('v2-final-report').textContent).toContain('公開並疏散');
    expect(screen.getByTestId('v2-final-report').textContent).not.toMatch(/evacuate|ending_06/);
    expect(screen.getByTestId('v2-final-report').textContent).not.toContain('白衡接受調查，三人轉往獨立照護。');
  });


  it('重新整理後從主選單直接接續 V2 原局，不建立新局', async () => {
    localStorage.setItem('greenhouse-v2-last-game-id', 'v2-g1');
    const fetchMock = vi.fn(async () => json(200, makeView(2, { state: { day: 3, ap: 2 } })));
    vi.stubGlobal('fetch', fetchMock);
    render(<App legacy />);
    const continueButton = screen.getByRole('button', { name: '繼續遊戲' });
    expect(continueButton.disabled).toBe(false);
    await act(async () => fireEvent.click(continueButton));
    expect((await screen.findByTestId('v2-day')).textContent).toBe('第 3 天');
    expect(screen.getByTestId('v2-ap').textContent).toBe('AP 2');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v2/games/v2-g1');
    expect(fetchMock.mock.calls[0][1].method ?? 'GET').toBe('GET');
  });

  it('兩種存檔同時存在時保留本機預覽與 V2 續玩選擇', async () => {
    localStorage.setItem('greenhouse-v2-last-game-id', 'v2-g1');
    localStorage.setItem('greenhouse-ui-progress-v1', JSON.stringify({ node: 'start', history: [] }));
    render(<App legacy />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '繼續遊戲' })));
    expect(screen.getByRole('button', { name: /繼續正式版/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: '繼續本機流程預覽' })).toBeTruthy();
  });

  it('後端確認 404 時清除失效的 V2 ID，不影響本機預覽存檔', async () => {
    localStorage.setItem('greenhouse-v2-last-game-id', 'v2-g1');
    const localSave = JSON.stringify({ node: 'start', history: [] });
    localStorage.setItem('greenhouse-ui-progress-v1', localSave);
    vi.stubGlobal('fetch', vi.fn(async () => json(404, { error: 'game_not_found' })));
    render(<App legacy />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '繼續遊戲' })));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: /繼續正式版/ })));
    expect((await screen.findByRole('alert')).textContent).toContain('找不到這局遊戲');
    expect(localStorage.getItem('greenhouse-v2-last-game-id')).toBeNull();
    expect(localStorage.getItem('greenhouse-ui-progress-v1')).toBe(localSave);
  });

  it('暫時連線失敗時保留 V2 ID，允許玩家重新讀取', async () => {
    localStorage.setItem('greenhouse-v2-last-game-id', 'v2-g1');
    vi.stubGlobal('fetch', vi.fn(async () => json(503, { error: 'v2_unconfigured' })));
    render(<App legacy />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '繼續遊戲' })));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(localStorage.getItem('greenhouse-v2-last-game-id')).toBe('v2-g1');
    expect(screen.getByLabelText('遊戲 ID').value).toBe('v2-g1');
  });

  it('從 App 首頁可分別進入 V2 正式版與既有 V1 後端測試模式', async () => {
    render(<App legacy />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '開始遊戲' })));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: /進入正式版（V2 後端）/ })));
    expect(screen.getByRole('button', { name: '開始新的 21 天考核' })).toBeTruthy();

    await act(async () => fireEvent.click(screen.getByRole('button', { name: '返回主選單' })));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '關於遊戲' })));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '後端測試模式' })));
    expect(screen.getByRole('button', { name: '建立新遊戲' })).toBeTruthy();
  });
});
