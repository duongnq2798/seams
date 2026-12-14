import type { AskStatus, TeamRef } from '@seams/core';
import type { Deps } from '../ports';
import { didYouMean, NO_TEAMS, notYourTeam, UserError, whichTeam } from './errors';
import {
  graphError,
  loadTeamPage,
  type PageData,
  pageKey,
  readCached,
  type SeamView,
  sortTeams,
} from './page';

/** Seams per answer: enough to act on, small enough for the agent to read whole. */
export const AGENT_MAX = 25;

export interface AgentSeam {
  ourItem: string;
  theirItem: string;
  otherTeam: string;
  relation: string;
  /** The item someone is waiting on. */
  waitingOn: string;
  waitingSince: string | null;
  /** In words, for example "4 minutes" or "3 days". */
  waitingFor: string | null;
  /** Null when Seams could not read the item's assignee. */
  assigned: boolean | null;
  suggestedContact: string | null;
  contactReason: string | null;
  lastAsk: { status: AskStatus; askedAt: string } | null;
}

export interface AgentAnswer {
  team: string;
  direction: 'we wait on other teams' | 'other teams wait on us';
  total: number;
  seams: AgentSeam[];
  /** True when the graph did not answer and this is the last saved view. */
  fromCache: boolean;
  updatedAt: string;
  notes: string[];
  /** True when any listed item is in the Seams demo project. */
  demo: boolean;
}

const norm = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^team /, '');

/** Exact name first (case, spaces and a leading "Team" ignored), then names that contain it. */
export function matchTeam(teams: readonly TeamRef[], name: string): TeamRef[] {
  const want = norm(name);
  if (!want || want === 'team') return [...teams];
  const exact = teams.filter((t) => norm(t.name) === want);
  return exact.length > 0 ? exact : teams.filter((t) => norm(t.name).includes(want));
}

/** Never guesses: several possible teams get a question back, listing them. */
export function chooseTeam(teams: readonly TeamRef[], name?: string): TeamRef {
  if (teams.length === 0) throw new UserError(NO_TEAMS);
  if (name?.trim()) {
    const found = matchTeam(teams, name);
    if (found.length === 1) {
      const only = found[0] as TeamRef;
      const want = norm(name);
      // A team found only because its name contains the words: ask, never guess (review minor 7).
      if (want === 'team' || norm(only.name) === want || teams.length === 1) return only;
      throw new UserError(didYouMean(only, teams));
    }
    if (found.length > 1) throw new UserError(whichTeam(found));
    throw new UserError(notYourTeam(name.trim(), teams));
  }
  if (teams.length === 1) return teams[0] as TeamRef;
  throw new UserError(whichTeam(teams));
}

export function relationOf(seam: SeamView): string {
  switch (seam.kind) {
    case 'blocked_by':
      return `${seam.mineKey} is blocked by ${seam.theirsKey}`;
    case 'blocking':
      return `${seam.mineKey} blocks ${seam.theirsKey}`;
    case 'our_epic_their_child':
      return `${seam.theirsKey} is part of our epic ${seam.mineKey}`;
    case 'their_epic_our_child':
      return `${seam.mineKey} is part of their epic ${seam.theirsKey}`;
  }
}

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;

/** A wait in words: minutes under an hour, hours under two days, then days. */
export function waitWords(ms: number): string {
  const minutes = Math.floor(Math.max(0, ms) / 60_000);
  if (minutes < 1) return 'under a minute';
  if (minutes < 60) return plural(minutes, 'minute');
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return plural(hours, 'hour');
  return plural(Math.floor(hours / 24), 'day');
}

function agentSeam(seam: SeamView, nowMs: number): AgentSeam {
  return {
    ourItem: seam.mineKey,
    theirItem: seam.theirsKey,
    otherTeam: seam.otherTeam.name,
    relation: relationOf(seam),
    waitingOn: seam.waitingOnKey,
    waitingSince: seam.since,
    waitingFor: seam.since ? waitWords(nowMs - Date.parse(seam.since)) : null,
    assigned: seam.waitingOnAssignee ? true : seam.unowned ? false : null,
    suggestedContact: seam.contact?.name ?? null,
    contactReason: seam.contact?.reason ?? null,
    lastAsk: seam.ask ? { status: seam.ask.status, askedAt: seam.ask.createdAt } : null,
  };
}

/** What the two Rovo actions answer (spec section 12). Reads only; never writes. */
export async function agentSeams(
  input: { accountId: string; team?: string; weWait: boolean },
  d: Deps,
): Promise<AgentAnswer> {
  const teamsResult = await d.graph.teamsOf(input.accountId);
  if (!teamsResult.ok) throw graphError([teamsResult], d.log);
  const teams = sortTeams(teamsResult.rows);
  const team = chooseTeam(teams, input.team);

  let page: PageData;
  let fromCache = false;
  try {
    page = await loadTeamPage({ accountId: input.accountId, team, teams }, d);
  } catch (error) {
    if (!(error instanceof UserError)) throw error;
    const saved = readCached(
      await d.state.cachedPage(pageKey(input.accountId, team.id)),
      d.clock.now(),
      Number.POSITIVE_INFINITY,
    );
    if (!saved) throw error;
    page = saved;
    fromCache = true;
  }

  const nowMs = Date.parse(d.clock.now());
  const wanted = page.seams
    .filter((s) => s.weWait === input.weWait)
    .sort((a, b) => {
      if (a.since === b.since) return 0;
      if (a.since === null) return 1;
      if (b.since === null) return -1;
      return a.since < b.since ? -1 : 1;
    });
  const shown = wanted.slice(0, AGENT_MAX);
  const notes = [...page.notes];
  if (fromCache) {
    notes.push(
      `The Teamwork Graph did not answer, so this is the last saved view, from ${page.builtAt}.`,
    );
  }
  if (wanted.length > AGENT_MAX) {
    notes.push(`Showing the ${AGENT_MAX} oldest of ${wanted.length}. Open Seams for the rest.`);
  }
  const demo = await d.state.demo().catch(() => null);
  const prefix = demo ? `${demo.projectKey}-` : null;
  return {
    team: team.name,
    direction: input.weWait ? 'we wait on other teams' : 'other teams wait on us',
    total: wanted.length,
    seams: shown.map((s) => agentSeam(s, nowMs)),
    fromCache,
    updatedAt: page.builtAt,
    notes,
    demo:
      !!prefix && shown.some((s) => s.mineKey.startsWith(prefix) || s.theirsKey.startsWith(prefix)),
  };
}
