import type { TeamRef } from '@seams/core';

export const DEMO_STAGES = ['project', 'issues', 'teams', 'assignees', 'links', 'done'] as const;
export type DemoStage = (typeof DEMO_STAGES)[number];

/** What Load demo has done so far (KVS `demo`), saved after every Jira write. */
export interface DemoState {
  projectKey: string;
  /** Set when the project is made or adopted; Remove demo trashes only this project. */
  projectId?: string;
  stage: DemoStage;
  /** Position inside the current stage. */
  progress: number;
  /** The demo's teams in slot order, 2 to 4 of them. */
  teams: TeamRef[];
  fieldId: string;
  leadAccountId: string;
  /** Demo ref (for example A2) to its issue key. */
  keys: Record<string, string>;
  startedAt: string;
  finishedAt: string | null;
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isTeam = (v: unknown): v is TeamRef => isObj(v) && isStr(v.id) && isStr(v.name);

/** A stored value that does not fit reads as no demo, so Load demo can start again. */
export function readDemoState(value: unknown): DemoState | null {
  if (!isObj(value)) return null;
  const {
    projectKey,
    projectId,
    stage,
    progress,
    teams,
    fieldId,
    leadAccountId,
    keys,
    startedAt,
    finishedAt,
  } = value;
  if (!isStr(projectKey) || !isStr(stage) || !(DEMO_STAGES as readonly string[]).includes(stage)) {
    return null;
  }
  if (typeof progress !== 'number' || !Number.isInteger(progress) || progress < 0) return null;
  if (!Array.isArray(teams) || teams.length < 2 || !teams.every(isTeam)) return null;
  if (!isStr(fieldId) || !isStr(leadAccountId) || !isStr(startedAt)) return null;
  if (finishedAt !== null && !isStr(finishedAt)) return null;
  if (!isObj(keys) || !Object.values(keys).every(isStr)) return null;
  if (projectId !== undefined && !isStr(projectId)) return null;
  return {
    projectKey,
    ...(projectId !== undefined ? { projectId } : {}),
    stage: stage as DemoStage,
    progress,
    teams: teams.map((t) => ({ id: t.id, name: t.name })),
    fieldId,
    leadAccountId,
    keys: { ...(keys as Record<string, string>) },
    startedAt,
    finishedAt,
  };
}
