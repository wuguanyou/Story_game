// 2.1 專用契約。共用 2.0 的逾時、重試、revision 與同步鎖，但不接受 2.0 的資料。
import { createV2Client, createV2Session, V2ApiError } from './v2GameApi.js';

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const token = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value);
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const patients = ['A', 'B', 'C'];
const actions = ['rationalAnalysis', 'gentleCompanion', 'forcedPruning', 'coPlan', 'listenMemory'];
const axes = ['E','I','S','N','T','F','J','P'];
const phases = ['main','care','rescue','mother','crisisComplete','finished'];
const endings = ['good','normal','bad'];
const shapes = { main: ['step','choice'], action: ['patient','action','choice'], core: ['core','choice'], advance: [], rescue: ['patient','choice'], mother: ['plan'], submit: [] };
const int = (x,min=0,max=Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(x) && x>=min && x<=max;

function commandOK(command) {
  if (!record(command) || !Object.hasOwn(shapes, command.type)) return false;
  const fields = shapes[command.type];
  return Object.keys(command).length === fields.length+1 && fields.every(k => Object.hasOwn(command,k) && token(command[k]))
    && (!('patient' in command) || patients.includes(command.patient))
    && (!('action' in command) || actions.includes(command.action))
    && (!('core' in command) || ['K1','K2','K3'].includes(command.core))
    && (!('plan' in command) || ['support','shutdown'].includes(command.plan));
}

export const commandKey = command => JSON.stringify(Object.entries(command).sort(([a],[b]) => a.localeCompare(b)));
const assetOK = (asset,kind) => asset === null || (record(asset) && token(asset.id) && asset.kind === kind && typeof asset.path === 'string' && /^\/assets\/(?:[A-Za-z0-9_][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(asset.path));
const scenesOK = scenes => Array.isArray(scenes) && scenes.every(scene => record(scene) && token(scene.id) && nonempty(scene.name)
  && ['ready','pending'].includes(scene.assetStatus) && assetOK(scene.background,'background')
  && Array.isArray(scene.lines) && scene.lines.every(line => record(line) && record(line.speaker) && nonempty(line.speaker.name) && nonempty(line.text) && assetOK(line.portrait,'portrait')));

export function validateCandidateView(view, status, { id, initial = false, commandRevision } = {}) {
  const s = view?.state;
  const personality = s?.personality;
  const result = personality?.result;
  const valid = record(view) && view.schemaVersion === '2.1-candidate' && token(view.id)
    && (id === undefined || view.id === id) && token(view.profile) && int(view.revision)
    && (view.replayed === undefined || typeof view.replayed === 'boolean')
    && (!initial || view.revision === 0)
    && (commandRevision === undefined || (view.replayed === true ? view.revision > commandRevision : view.revision === commandRevision + 1))
    && record(s) && int(s.day,1,7) && int(s.ap,0,s.day===6?0:5) && phases.includes(s.phase)
    && record(s.patients) && patients.every(p => record(s.patients[p]) && ['H','T','R'].every(k => int(s.patients[p][k],0,100)))
    && record(s.cores) && ['K1','K2','K3'].every(k => typeof s.cores[k] === 'boolean')
    && (s.phase === 'finished' ? endings.includes(s.ending) : s.ending === null)
    && record(personality) && record(personality.scores) && axes.every(k=>int(personality.scores[k]))
    && (s.phase === 'finished' ? record(result) && (result.type === null || /^[EI][SN][TF][JP]$/.test(result.type)) : result === null)
    && Array.isArray(view.availableCommands) && view.availableCommands.every(commandOK)
    && (s.phase !== 'finished' || view.availableCommands.length === 0);
  if (!valid) throw new V2ApiError('invalid_response',status);
  if (view.story !== undefined) {
    const story = view.story;
    const keys = new Set(view.availableCommands.map(commandKey));
    if (!record(story) || !nonempty(story.source) || !Array.isArray(story.events)
      || !story.events.every(event => record(event) && nonempty(event.id) && nonempty(event.title) && scenesOK(event.scenes)
        && Array.isArray(event.options) && event.options.every(option => record(option) && nonempty(option.label) && commandOK(option.command) && keys.has(commandKey(option.command))))
      || !Array.isArray(story.presentations) || !story.presentations.every((p,i) => record(p) && int(p.revision,1,view.revision) && nonempty(p.commandId)
        && scenesOK(p.scenes) && (p.uiAction===undefined || (['status','endDay','submitReport'].includes(p.uiAction)&&int(p.day,1,7)))
        && (i===0 || p.revision>story.presentations[i-1].revision))
      || (story.ending !== null && (!record(story.ending) || !nonempty(story.ending.title) || !scenesOK(story.ending.scenes))))
      throw new V2ApiError('invalid_response',status);
  }
  return view;
}

export function createCandidateClient(options={}) {
  return createV2Client({ baseUrl: '/api/v21/games', ...options, validate: validateCandidateView });
}
export function createCandidateSession({client=createCandidateClient(), ...options}={}) {
  return createV2Session({...options, client, validate: validateCandidateView});
}
