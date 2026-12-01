import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createV2Client, createV2PresentationTracker, createV2Session } from '../../api/v2GameApi.js';
import V2DevConsole from './V2DevConsole.jsx';

const json = (status, body) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json' },
});

function view(revision, state = {}) {
  return {
    id: 'g1', revision, profile: 'acceptance', careMode: 'direct',
    availableCommands: [{ type: 'action', id: 'coPlan', patientId: 'A' }],
    state: {
      day: 1, ap: 5, M: 20, W: 0, crisisStage: 'inactive', nightSettled: false, visitedToday: [],
      evidence: { E1: false, E2: false, E3: false, E4: false, E5: false }, cores: { K1: false, K2: false, K3: false },
      patients: { A: { H: 20, T: 10, R: 25, D: 0 }, B: { H: 15, T: 30, R: 30, D: 0 }, C: { H: 10, T: 5, R: 40, D: 0 } },
      ...state,
    },
  };
}

function setup(...replies) {
  const calls = [];
  const fetch = vi.fn(async (_url, init = {}) => {
    calls.push(init.body ? JSON.parse(init.body) : init.method ?? 'GET');
    const reply = replies.shift();
    return typeof reply === 'function' ? reply() : reply;
  });
  const session = createV2Session({ client: createV2Client({ fetch }), newCommandId: () => `id-${calls.length}`, sleep: async () => {} });
  render(<V2DevConsole session={session} />);
  return calls;
}

afterEach(() => {
  cleanup();
  globalThis.localStorage?.clear?.();
});

describe('V2DevConsole', () => {
  it('建立遊戲後顯示日期、AP 與病患，送出行動後更新狀態與紀錄', async () => {
    const calls = setup(json(201, view(0)), json(200, view(1, { ap: 4, patients: { ...view(0).state.patients, A: { H: 27, T: 17, R: 17, D: 0 } } })));
    expect(screen.getByRole('button', { name: '執行可用指令' }).disabled).toBe(true);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '建立遊戲' })));
    expect(screen.getByTestId('day').textContent).toBe('第 1 天');
    expect(screen.getByTestId('ap').textContent).toBe('5');
    expect(screen.getByTestId('patient-A').textContent).toContain('沈霧');

    await act(async () => fireEvent.click(screen.getByRole('button', { name: '執行可用指令' })));
    expect(calls[1]).toEqual({ revision: 0, commandId: 'id-1', command: { type: 'action', id: 'coPlan', patientId: 'A' } });
    expect(screen.getByTestId('ap').textContent).toBe('4');
    expect(screen.getByTestId('revision').textContent).toBe('1');
    expect(screen.getByTestId('patient-A').textContent).toContain('27');
    expect(screen.getByText(/成功：revision 1/)).toBeTruthy();
  });

  it('處理中停用所有指令按鈕，後端拒絕時顯示原因且狀態不變', async () => {
    let release;
    setup(json(201, view(0)), () => new Promise(resolve => { release = () => resolve(json(409, { error: 'command_rejected', message: '尚有 AP，依日程設定須先用完' })); }));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '建立遊戲' })));

    await act(async () => fireEvent.click(screen.getByRole('button', { name: '送出原始指令' })));
    expect(screen.getByRole('status').textContent).toBe('處理中…');
    for (const name of ['執行可用指令', '送出原始指令']) {
      expect(screen.getByRole('button', { name }).disabled).toBe(true);
    }
    await act(async () => release());
    expect(screen.getByText(/尚有 AP，依日程設定須先用完/)).toBeTruthy();
    expect(screen.getByTestId('revision').textContent).toBe('0');
    expect(screen.getByRole('button', { name: '執行可用指令' }).disabled).toBe(false);
  });

  it('直接送出所選的可用指令，更新後移除舊選項，無效 JSON 不送出', async () => {
    const event = { type: 'earlyEvent', id: 'day1', choice: 'acceptRules' };
    const calls = setup(
      json(201, { ...view(0), availableCommands: [...view(0).availableCommands, event] }),
      json(200, { ...view(1), availableCommands: [] }),
    );
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '建立遊戲' })));
    fireEvent.change(screen.getByLabelText('可用指令'), { target: { value: JSON.stringify(event) } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '執行可用指令' })));
    expect(calls[1].command).toEqual(event);
    expect(screen.queryByLabelText('可用指令')).toBeNull();
    expect(screen.getByRole('button', { name: '執行可用指令' }).disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('原始指令 JSON'), { target: { value: '{ bad' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '送出原始指令' })));
    expect(calls).toHaveLength(2);
    expect(screen.getByText(/JSON 格式錯誤/)).toBeTruthy();
  });

  it('有最終報告時顯示結局', async () => {
    setup(json(201, view(0, { day: 21, ap: 0, finalReport: { ending: '06_dawn_gate', achievementId: 'ending_06' } })));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '建立遊戲' })));
    expect(screen.getByTestId('ending').textContent).toBe('06_dawn_gate');
  });

  it('顯示劇情事件、選後演出段落並支援標記已播放', async () => {
    const prologueOption = { type: 'earlyEvent', id: 'prologue', choice: 'keepTape' };
    const initialWithStory = {
      ...view(0),
      availableCommands: [prologueOption],
      story: {
        source: 'test.pdf',
        revision: 0,
        events: [{
          id: 'prologue', day: 1, title: '被刪除的錄影帶', summary: '序章摘要', sourcePages: [4], dialogueStatus: 'pending',
          scenes: [{ id: 'newsBroadcast', name: '新聞畫面', assetStatus: 'pending', background: null, audio: [], lines: [] }],
          options: [{ id: 'keepTape', label: '保存錄影帶', command: prologueOption }],
        }],
        presentation: { id: 'rev-0:initial', revision: 0, commandId: null, outcomeEventIds: [], beats: [] },
      },
    };
    const afterPrologue = {
      ...view(1),
      availableCommands: [],
      story: {
        source: 'test.pdf',
        revision: 1,
        events: [],
        presentation: {
          id: 'rev-1:id-1', revision: 1, commandId: 'id-1', outcomeEventIds: [],
          beats: [{
            id: 'rev-1:choice:prologue:keepTape', kind: 'choice', sourceId: 'prologue/keepTape',
            title: '被刪除的錄影帶', summary: '選後轉場', sourcePages: [4], dialogueStatus: 'pending',
            scenes: [{ id: 'busTransition', name: '轉場：巴士駛入森林', assetStatus: 'pending', background: null, audio: [], lines: [] }],
          }],
        },
      },
    };
    setup(json(201, initialWithStory), json(200, afterPrologue));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '建立遊戲' })));
    expect(screen.getByTestId('story-event-prologue')).toBeTruthy();

    await act(async () => fireEvent.click(screen.getByRole('button', { name: '保存錄影帶' })));
    expect(screen.getByTestId('presentation-beats').textContent).toContain('轉場：巴士駛入森林');
    expect(screen.getByTestId('presentation-id').textContent).toContain('待播放');

    await act(async () => fireEvent.click(screen.getByRole('button', { name: '標記本次演出已播放' })));
    expect(screen.getByTestId('presentation-id').textContent).toContain('無新段落或已播放');
  });

  it('支援多段未播演出佇列依序播放，並透過 localStorage 與 storage 事件跨分頁同步', async () => {
    const p1 = {
      id: 'rev-1:id-1', revision: 1, commandId: 'id-1', outcomeEventIds: [],
      beats: [{
        id: 'rev-1:choice:prologue:keepTape', kind: 'choice', sourceId: 'prologue/keepTape',
        title: '被刪除的錄影帶', summary: '選後轉場', sourcePages: [4], dialogueStatus: 'pending',
        scenes: [{ id: 'busTransition', name: '轉場：巴士駛入森林', assetStatus: 'pending', background: null, audio: [], lines: [] }],
      }],
    };
    const p2 = {
      id: 'rev-2:id-2', revision: 2, commandId: 'id-2', outcomeEventIds: [],
      beats: [{
        id: 'rev-2:choice:day1:acceptRules', kind: 'choice', sourceId: 'day1/acceptRules',
        title: '森林深處的療養院', summary: '入院選後', sourcePages: [9], dialogueStatus: 'pending',
        scenes: [{ id: 'day1AfterAcceptRules', name: '入院考核選後：接受規章', assetStatus: 'pending', background: null, audio: [], lines: [] }],
      }],
    };
    // 最新指令 (rev 3) 為無演出行動，但後端 presentations 仍保留 rev 1 與 rev 2
    const loadedView = {
      ...view(3, { ap: 4 }),
      story: {
        source: 'test.pdf',
        revision: 3,
        events: [],
        presentation: { id: 'rev-3:id-3', revision: 3, commandId: 'id-3', outcomeEventIds: [], beats: [] },
        presentations: [p1, p2],
      },
    };
    setup(json(200, loadedView));
    await act(async () => {
      fireEvent.change(screen.getByLabelText('遊戲 ID'), { target: { value: 'g1' } });
    });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '讀取遊戲' })));

    expect(screen.getByTestId('presentation-id').textContent).toContain('待播放（共 2 段）');
    expect(screen.getByTestId('presentation-queue').textContent).toContain('轉場：巴士駛入森林');
    expect(screen.getByTestId('presentation-queue').textContent).toContain('入院考核選後：接受規章');
    expect(screen.getByTestId('presentation-beats').textContent).toContain('轉場：巴士駛入森林');

    // 標記第一段已播放後，寫入 localStorage 且自動顯示第二段
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '標記本次演出已播放' })));
    expect(JSON.parse(globalThis.localStorage.getItem('v2-story-progress:g1'))).toEqual({
      lastPresentationId: 'rev-1:id-1', lastRevision: 1,
    });
    expect(screen.getByTestId('presentation-id').textContent).toContain('待播放（共 1 段）');
    expect(screen.getByTestId('presentation-beats').textContent).toContain('入院考核選後：接受規章');

    // 模擬另一分頁寫入 localStorage 並觸發 storage 事件，本分頁立即同步為已播完
    const otherTabTracker = createV2PresentationTracker({ storage: globalThis.localStorage });
    otherTabTracker.markPlayed(loadedView, p2);
    await act(async () => {
      const evt = new StorageEvent('storage', { key: 'v2-story-progress:g1', storageArea: globalThis.localStorage });
      globalThis.window.dispatchEvent(evt);
    });
    expect(screen.getByTestId('presentation-id').textContent).toContain('無新段落或已播放');
    expect(screen.getByTestId('presentation-id').textContent).toContain('已播版本：2');
    expect(screen.queryByTestId('presentation-beats')).toBeNull();
  });

  it('危機與結局僅從 story.presentations 播放一次，story.crisis 與 story.ending 僅供唯讀查閱不重複播放', async () => {
    const crisisBeat = {
      id: 'rev-15:outcome:crisis_complete', kind: 'outcome', sourceId: 'crisis_complete',
      title: '危機結算完成', summary: '已記錄救援、母株方案與不可逆傷害。', sourcePages: [20], dialogueStatus: 'pending',
      scenes: [{ id: 'crisisStageComplete', name: '危機階段：滿月結算', assetStatus: 'pending', background: null, audio: [], lines: [] }],
    };
    const endingBeat = {
      id: 'rev-30:outcome:ending_01_symbiotic_flower', kind: 'outcome', sourceId: 'ending_01_symbiotic_flower',
      title: '01 共生之花', summary: '三人自主離院、寄信。', sourcePages: [22, 25], dialogueStatus: 'pending',
      scenes: [{ id: 'ending01Scene', name: 'Ending 01：共生之花', assetStatus: 'pending', background: null, audio: [], lines: [] }],
    };
    const p15 = { id: 'rev-15:c15', revision: 15, commandId: 'c15', outcomeEventIds: ['crisis_complete'], beats: [crisisBeat] };
    const p30 = { id: 'rev-30:c30', revision: 30, commandId: 'c30', outcomeEventIds: ['ending_01_symbiotic_flower'], beats: [endingBeat] };

    const finalView = {
      ...view(30, {
        day: 21, ap: 0, crisisStage: 'complete',
        finalReport: { ending: '01_symbiotic_flower', achievementId: 'ending_01' },
      }),
      availableCommands: [],
      story: {
        source: 'test.pdf',
        revision: 30,
        events: [],
        presentation: p30,
        presentations: [p15, p30],
        crisis: {
          stage: 'complete',
          stagePresentation: { title: '危機結算完成', summary: '唯讀危機狀態', sourcePages: [20], dialogueStatus: 'pending', scenes: [], stage: 'complete' },
          patients: {
            A: { rescued: true, choice: 'openWithConsent', irreversibleInjury: false, presentation: null },
            B: { rescued: true, choice: 'releaseIndependently', irreversibleInjury: false, presentation: null },
            C: { rescued: true, choice: 'returnPhoto', irreversibleInjury: false, presentation: null },
          },
          motherPlant: { plan: 'shutdown', presentation: { title: '關閉裝置', summary: '關閉', sourcePages: [20], dialogueStatus: 'pending', scenes: [], plan: 'shutdown' } },
        },
        ending: {
          id: '01_symbiotic_flower',
          achievementId: 'ending_01',
          confinedToGreenhouse: false,
          presentation: { id: '01_symbiotic_flower', title: '01 共生之花', summary: '三人自主離院、寄信。', sourcePages: [22, 25], dialogueStatus: 'pending', scenes: [] },
          epilogues: {
            A: [{ id: 'autonomous_recovery', presentation: { patientId: 'A', epilogueId: 'autonomous_recovery', title: '沈霧：自主康復', summary: '自主康復', sourcePages: [25], dialogueStatus: 'pending', scenes: [] } }],
            B: [{ id: 'autonomous_recovery', presentation: { patientId: 'B', epilogueId: 'autonomous_recovery', title: '夏藤：自主康復', summary: '自主康復', sourcePages: [25], dialogueStatus: 'pending', scenes: [] } }],
            C: [{ id: 'autonomous_recovery', presentation: { patientId: 'C', epilogueId: 'autonomous_recovery', title: '赤野：自主康復', summary: '自主康復', sourcePages: [25], dialogueStatus: 'pending', scenes: [] } }],
          },
        },
      },
    };

    setup(json(200, finalView));
    await act(async () => {
      fireEvent.change(screen.getByLabelText('遊戲 ID'), { target: { value: 'g1' } });
    });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '讀取遊戲' })));

    // 查閱區塊同步存在且標示非自動播放；待播佇列先播 rev-15 危機完成，再播 rev-30 結局
    expect(screen.getByTestId('story-crisis').textContent).toContain('危機狀態查閱（非自動播放）');
    expect(screen.getByTestId('story-ending').textContent).toContain('結局結果查閱（非自動播放）');
    expect(screen.getByTestId('presentation-beats').textContent).toContain('危機階段：滿月結算');

    await act(async () => fireEvent.click(screen.getByRole('button', { name: '標記本次演出已播放' })));
    expect(screen.getByTestId('presentation-beats').textContent).toContain('Ending 01：共生之花');

    await act(async () => fireEvent.click(screen.getByRole('button', { name: '標記本次演出已播放' })));
    expect(screen.queryByTestId('presentation-beats')).toBeNull();
    expect(screen.getByTestId('presentation-id').textContent).toContain('無新段落或已播放');
    // 唯讀查閱區仍保留
    expect(screen.getByTestId('story-crisis')).toBeTruthy();
    expect(screen.getByTestId('story-ending')).toBeTruthy();
  });
});
