import {
  type AskRecord,
  type AskStatus,
  buildSeams,
  type Contact,
  type GraphSeamRow,
  type ItemFacts,
  minusDays,
  type PairSummary,
  type Seam,
  type SeamKind,
  suggestContact,
  summarizePairs,
  type TeamRef,
} from '@seams/core';
import { teamAri, teamIdOf } from '../domain/ari';
import type { CypherRow, Deps, GraphFailure, GraphResult, Logger, Profile } from '../ports';
import { SEAM_QUERIES } from '../queries/cypher';
import {
  BUSY,
  COVERAGE_UNKNOWN,
  errorName,
  GRAPH_FAILED,
  isConsentRequest,
  NOT_READY,
  NOT_REGISTERED,
  PAGED_OUT,
  SOME_QUERIES_FAILED,
  STATUS_UNKNOWN,
  TEAMS_CUT,
  UserError,
} from './errors';

export const PAGE_VERSION = 1;
export const CACHE_MS = 5 * 60_000;
export const ASK_WINDOW_DAYS = 180;

export type PageState = 'ok' | 'partial' | 'no_team' | 'no_seams' | 'graph_empty';
export interface AskView {
  status: AskStatus;
  createdAt: string;
}
export type ContactView = Contact & { name: string | null };
export type SeamView = Seam & { contact: ContactView | null; ask: AskView | null; path: string[] };
export interface Coverage {
  graph: number;
  jira: number;
  truncated: boolean;
}
export interface PageData {
  version: number;
  teams: TeamRef[];
  team: TeamRef | null;
  seams: SeamView[];
  pairs: PairSummary[];
  coverage: Coverage | null;
  state: PageState;
  notes: string[];
  builtAt: string;
}

const KINDS = Object.keys(SEAM_QUERIES) as SeamKind[];

export const pageKey = (accountId: string, teamId: string) => `${accountId}:${teamId}`;

const text = (value: unknown) => (typeof value === 'string' ? value : '');

export function seamRowOf(kind: SeamKind, row: CypherRow): GraphSeamRow | null {
  const mineKey = text(row.mine?.data.key);
  const theirsKey = text(row.theirs?.data.key);
  const id = row.t2 ? teamIdOf(row.t2.ari) : null;
  const name = text(row.t2?.data.displayName);
  return mineKey && theirsKey && id && name
    ? { kind, mineKey, theirsKey, otherTeam: { id, name } }
    : null;
}

export function pathOf(
  seam: Pick<Seam, 'kind' | 'mineKey' | 'theirsKey' | 'otherTeam'>,
  team: TeamRef,
): string[] {
  const other = seam.otherTeam.name;
  switch (seam.kind) {
    case 'blocked_by':
      return [other, seam.theirsKey, 'blocks', seam.mineKey, team.name];
    case 'blocking':
      return [team.name, seam.mineKey, 'blocks', seam.theirsKey, other];
    case 'our_epic_their_child':
      return [team.name, seam.mineKey, 'parent of', seam.theirsKey, other];
    case 'their_epic_our_child':
      return [other, seam.theirsKey, 'parent of', seam.mineKey, team.name];
  }
}

function graphError(failures: { kind: GraphFailure }[], log: Logger): UserError {
  const kinds = new Set(failures.map((f) => f.kind));
  if (kinds.has('not_registered')) return new UserError(NOT_REGISTERED);
  if (kinds.has('not_ready')) return new UserError(NOT_READY);
  if (kinds.has('throttled')) return new UserError(BUSY);
  log.warn('graph failed', { kinds: [...kinds] });
  return new UserError(GRAPH_FAILED);
}

function readCached(value: unknown, nowIso: string): PageData | null {
  const page = value as Partial<PageData> | undefined;
  if (!page || page.version !== PAGE_VERSION || typeof page.builtAt !== 'string') return null;
  return Date.parse(nowIso) - Date.parse(page.builtAt) < CACHE_MS ? (page as PageData) : null;
}

function emptyPage(teams: TeamRef[], state: PageState, nowIso: string): PageData {
  return {
    version: PAGE_VERSION,
    teams,
    team: null,
    seams: [],
    pairs: [],
    coverage: null,
    state,
    notes: [],
    builtAt: nowIso,
  };
}

function sharedMembersOf(result: GraphResult<CypherRow>): Map<string, string[]> {
  const out = new Map<string, string[]>();
  if (!result.ok || result.partial) return out;
  for (const row of result.rows) {
    const accountId = text(row.u?.data.accountId);
    const teamId = row.t2 ? teamIdOf(row.t2.ari) : null;
    if (!accountId || !teamId) continue;
    out.set(teamId, [...(out.get(teamId) ?? []), accountId]);
  }
  return out;
}

function latestAsk(asks: readonly AskRecord[], seam: Seam): AskView | null {
  const hit = asks
    .filter((a) => a.myIssueKey === seam.mineKey && a.theirIssueKey === seam.theirsKey)
    .sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0];
  return hit ? { status: hit.status, createdAt: hit.createdAt } : null;
}

const blockPairs = (seams: readonly Seam[]) =>
  new Set(
    seams
      .filter((s) => s.kind === 'blocked_by' || s.kind === 'blocking')
      .map((s) => [s.mineKey, s.theirsKey].sort().join('|')),
  ).size;

function rethrowConsent(error: unknown): void {
  if (isConsentRequest(error)) throw error;
}

async function buildTeamPage(
  accountId: string,
  team: TeamRef,
  teams: TeamRef[],
  d: Deps,
): Promise<PageData> {
  const ari = teamAri(team.id);
  const [shared, ...results] = await Promise.all([
    d.graph.cypher('Q_SHARED_MEMBERS', ari),
    ...KINDS.map((kind) => d.graph.cypher(SEAM_QUERIES[kind], ari)),
  ]);
  const failures = results.flatMap((r) => (r.ok ? [] : [r]));
  if (failures.length === results.length) throw graphError(failures, d.log);
  const notes: string[] = [];
  let partial = false;
  if (failures.length > 0) {
    partial = true;
    d.log.warn('some graph queries failed', { kinds: failures.map((f) => f.kind) });
    notes.push(SOME_QUERIES_FAILED);
  }
  if (results.some((r) => r.ok && r.partial)) {
    partial = true;
    notes.push(PAGED_OUT);
  }
  const rows = results.flatMap((result, i) =>
    result.ok
      ? result.rows.flatMap((row) => {
          const seamRow = seamRowOf(KINDS[i] as SeamKind, row);
          return seamRow ? [seamRow] : [];
        })
      : [],
  );

  const keys = [...new Set(rows.flatMap((r) => [r.mineKey, r.theirsKey]))];
  let facts = new Map<string, ItemFacts>();
  if (keys.length > 0) {
    try {
      facts = await d.items.facts(keys);
    } catch (error) {
      rethrowConsent(error);
      d.log.warn('jira facts failed', { error: errorName(error) });
      notes.push(STATUS_UNKNOWN);
      partial = true;
    }
  }
  const seams = buildSeams(team.id, rows, facts);
  if (seams.some((s) => !s.statusKnown) && !notes.includes(STATUS_UNKNOWN)) {
    notes.push(STATUS_UNKNOWN);
    partial = true;
  }

  const sharedByTeam = sharedMembersOf(shared);
  const candidates = seams.flatMap((s) =>
    s.weWait ? [s.waitingOnAssignee, ...(sharedByTeam.get(s.otherTeam.id) ?? [])] : [],
  );
  const ids = candidates.filter((id): id is string => !!id);
  let profiles = new Map<string, Profile>();
  let profilesKnown = true;
  if (ids.length > 0) {
    try {
      profiles = await d.users.profiles(ids);
    } catch (error) {
      rethrowConsent(error);
      d.log.warn('user profiles failed', { error: errorName(error) });
      profilesKnown = false;
    }
  }
  const isHuman = (id: string) => (profilesKnown ? profiles.get(id)?.human === true : true);

  const now = d.clock.now();
  const asks = await d.asks.forTeam(team.id, minusDays(now, ASK_WINDOW_DAYS));
  const views: SeamView[] = seams.map((seam) => {
    const contact = seam.weWait
      ? suggestContact({
          seam,
          myTeamName: team.name,
          viewerAccountId: accountId,
          sharedMemberIds: sharedByTeam.get(seam.otherTeam.id) ?? [],
          isHuman,
        })
      : null;
    return {
      ...seam,
      contact: contact
        ? {
            ...contact,
            name: contact.accountId ? (profiles.get(contact.accountId)?.name ?? null) : null,
          }
        : null,
      ask: latestAsk(asks, seam),
      path: pathOf(seam, team),
    };
  });

  let coverage: PageData['coverage'] = null;
  let state: PageState = partial ? 'partial' : 'ok';
  const allEmpty = results.every((r) => r.ok && r.rows.length === 0);
  try {
    const fieldId = await d.items.teamFieldId();
    if (fieldId) {
      const jira = await d.items.crossTeamBlocks(team.id, fieldId);
      coverage = { graph: blockPairs(seams), jira: jira.pairs.size, truncated: jira.truncated };
      if (seams.length === 0 && !partial) {
        state = allEmpty && jira.pairs.size > 0 ? 'graph_empty' : 'no_seams';
      }
    } else if (seams.length === 0 && !partial) {
      state = 'no_seams';
    }
  } catch (error) {
    rethrowConsent(error);
    d.log.warn('coverage failed', { error: errorName(error) });
    notes.push(COVERAGE_UNKNOWN);
    if (seams.length === 0 && !partial) state = 'no_seams';
  }

  return {
    version: PAGE_VERSION,
    teams,
    team,
    seams: views,
    pairs: summarizePairs(seams, asks, now),
    coverage,
    state,
    notes,
    builtAt: now,
  };
}

/** The main page's data for the viewer and one of their teams (spec section 7). */
export async function loadPage(
  input: { accountId: string; teamId?: string; refresh?: boolean },
  d: Deps,
): Promise<PageData> {
  const now = d.clock.now();
  const teamsResult = await d.graph.teamsOf(input.accountId);
  if (!teamsResult.ok) throw graphError([teamsResult], d.log);
  const teams = [...teamsResult.rows].sort((a, b) => a.name.localeCompare(b.name));
  if (teams.length === 0) return emptyPage(teams, 'no_team', now);

  const wanted = input.teamId ?? (await d.state.lastTeam(input.accountId));
  const team = teams.find((t) => t.id === wanted) ?? (teams[0] as TeamRef);
  if (input.teamId === team.id) await d.state.saveLastTeam(input.accountId, team.id);

  const key = pageKey(input.accountId, team.id);
  const withTeams = (page: PageData): PageData =>
    teamsResult.partial && !page.notes.includes(TEAMS_CUT)
      ? { ...page, teams, notes: [...page.notes, TEAMS_CUT] }
      : { ...page, teams };
  if (!input.refresh) {
    const cached = readCached(await d.state.cachedPage(key), now);
    if (cached) return withTeams(cached);
  }
  const page = await buildTeamPage(input.accountId, team, teams, d);
  await d.state.saveCachedPage(key, page);
  return withTeams(page);
}
