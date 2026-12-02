import { V2_ACTIONS } from "./V2Actions.js";
import { V2_MOTHER_PLANS, V2_RESCUE_OPTIONS } from "./V2Crisis.js";
import { V2_EARLY_EVENTS } from "./V2EarlyEvents.js";
import type { V2GameState } from "./V2GameState.js";
import { V2_CORE_DETAILS, V2_MID_EVENTS } from "./V2MidEvents.js";
import { V2_POST_CRISIS_EVENTS } from "./V2PostCrisisEvents.js";
import type { V2ClientCommand } from "./V2Routes.js";

type DailyEvents = Readonly<Record<string, {
  readonly day: number;
  readonly choices: Readonly<Record<string, { readonly target?: "one" | "all"; readonly ap: unknown }>>;
}>>;

function dailyCommands(
  type: string, events: DailyEvents, day: number, patients: readonly string[]
): V2ClientCommand[] {
  const commands: V2ClientCommand[] = [];
  for (const [id, event] of Object.entries(events)) {
    if (event.day !== day) continue;
    for (const [choice, option] of Object.entries(event.choices)) {
      if (option.target === "one") {
        commands.push(...patients.map(patientId => ({ type, id, choice, patientId })));
      } else {
        commands.push({ type, id, choice });
      }
    }
  }
  return commands;
}

/** Canonical request shapes for the given day. The router checks state-dependent legality with POST's transition. */
export function v2CommandCandidates(state: V2GameState): V2ClientCommand[] {
  const { day } = state;
  const patients = Object.keys(state.patients);
  const commands: V2ClientCommand[] = [];

  if (day !== 15) {
    commands.push(...Object.keys(V2_ACTIONS).flatMap(id => patients.map(patientId => ({ type: "action", id, patientId }))));
  }
  commands.push(
    ...patients.map(patientId => ({ type: "freeDialogue", patientId })),
    ...dailyCommands("earlyEvent", V2_EARLY_EVENTS, day, patients),
    ...dailyCommands("midEvent", V2_MID_EVENTS, day, patients)
  );
  if (day >= 8 && day <= 14) {
    commands.push(...Object.keys(V2_CORE_DETAILS).map(core => ({ type: "midEvent", id: "makeupCore", core })));
    if (day >= 10) commands.push({ type: "midEvent", id: "trustFollowup" });
  }
  if (day === 14) {
    commands.push({ type: "midEvent", id: "prepareIsolation" }, { type: "midEvent", id: "bookBackup" });
  }

  commands.push(...dailyCommands("postCrisisEvent", V2_POST_CRISIS_EVENTS, day, patients));
  if (day === 18) commands.push({ type: "postCrisisEvent", id: "makeupL" });
  if (day === 21) {
    commands.push(
      { type: "finalDayAction", id: "organizeEvidence" },
      ...patients.map(patientId => ({ type: "finalDayAction", id: "farewell", patientId }))
    );
  }

  commands.push({ type: "settleNight" });
  if (day < 21) commands.push({ type: "advanceDay" });
  if (day === 15) {
    commands.push(
      { type: "beginCrisis" },
      ...Object.entries(V2_RESCUE_OPTIONS).flatMap(([patientId, choices]) =>
        Object.keys(choices).map(choice => ({ type: "rescue", patientId, choice }))),
      { type: "personalitySkill" },
      ...patients.map(target => ({ type: "personalitySkill", target })),
      { type: "finishRescues" },
      ...V2_MOTHER_PLANS.map(plan => ({ type: "resolveMotherPlant", plan }))
    );
  }
  if (day === 21) commands.push({ type: "submitReport" });
  return commands;
}
