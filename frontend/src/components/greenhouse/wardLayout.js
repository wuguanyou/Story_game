export const WARD_ROOMS = {
  A: { id: 'A', number: '101', name: '沈霧病房', patient: '沈霧', corridor: 'west', accent: '#99b9bc' },
  B: { id: 'B', number: '102', name: '夏藤病房', patient: '夏藤', corridor: 'west', accent: '#a5bd91' },
  C: { id: 'C', number: '103', name: '赤野病房', patient: '赤野', corridor: 'east', accent: '#c5ab83' },
  device: { id: 'device', number: 'B01', name: '設備室', corridor: 'east', accent: '#b1a3ba' },
};
const CORE_ROOM = { K1: 'A', K2: 'B', K3: 'C' };
export const commandRoom = command => command.patient ?? CORE_ROOM[command.core] ?? (command.type === 'mother' ? 'device' : null);
export function accessibleRooms(game) {
  if (game?.state?.phase === 'care') return ['A', 'B', 'C'];
  if (['rescue', 'mother'].includes(game?.state?.phase)) {
    return [...new Set((game.availableCommands ?? []).map(commandRoom).filter(Boolean))];
  }
  return [];
}
export function normalizeWardLocation(game, saved) {
  const day = game.state.day;
  const allowed = accessibleRooms(game);
  const fallback = { day, corridor: WARD_ROOMS[allowed[0]]?.corridor ?? 'west', room: null };
  if (!saved || saved.day !== day || !['west', 'east'].includes(saved.corridor)) return fallback;
  if (saved.room && !allowed.includes(saved.room)) return fallback;
  if (saved.room && WARD_ROOMS[saved.room]?.corridor !== saved.corridor) return fallback;
  return { day, corridor: saved.corridor, room: saved.room ?? null };
}
