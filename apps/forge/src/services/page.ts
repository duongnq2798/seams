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
import { issueAri, teamAri, teamIdOf } from '../domain/ari';
import type {
  CrossTeamLinks,
  CypherRow,
  Deps,
  GraphFailure,
  GraphResult,
  Logger,
  Profile,
} from '../ports';
import { SEAM_QUERIES } from '../queries/cypher';
import {
  BUSY,
  COVERAGE_UNKNOWN,
  errorName,
  FLAWED_ROWS,
  GRAPH_FAILED,
  isConsentRequest,
  NOT_READY,
  NOT_REGISTERED,
  PAGED_OUT,
  SOME_QUERIES_FAILED,
  STATUS_UNKNOWN,
  TEAMS_CUT,
  TEAMS_UNREAD,
  UserError,
} from './errors';

export const PAGE_VERSION = 2;
export const CACHE_MS = 5 * 60_000;
export const ASK_WINDOW_DAYS = 180;
export const HISTORY_MAX = 50;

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
export interface AskHistoryItem {
  otherTeamId: string;
  myIssueKey: string;
  theirIssueKey: string;
  status: AskStatus;
  createdAt: string;
  answeredAt: string | null;
}
export interface PageData {
  version: number;
  teams: TeamRef[];
  team: TeamRef | null;
  seams: SeamView[];
  pairs: PairSummary[];
  history: AskHistoryItem[];
  coverage: Coverage | null;
  state: PageState;
  notes: string[];
  builtAt: string;
}
export type PanelState = 'ok' | 'no_seams' | 'no_team';
export interface PanelData {
  issueKey: string;
  team: TeamRef | null;
  /** The viewer is in the owning team, so Ask works from the panel. */
  canAsk: boolean;
  /** False when the viewer's teams could not be read, so canAsk says nothing about membership. */
  teamsKnown: boolean;
  seams: SeamView[];
  state: PanelState;
  notes: string[];
}

const KINDS = Object.keys(SEAM_QUERIES) as SeamKind[];

export const pageKey = (accountId: string, teamId: string) => `${accountId}:${teamId}`;

const text = (value: unknown) => (typeof value === 'string' ? value : '');

export const sortTeams = (teams: readonly TeamRef[]): TeamRef[] =>
  [...teams].sort((a, b) => a.name.localeCompare(b.name));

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

export function graphError(failures: { kind: GraphFailure }[], log: Logger): UserError {
  const kinds = new Set(failures.map((f) => f.kind));
  if (kinds.has('not_registered')) return new UserError(NOT_REGISTERED);
  if (kinds.has('not_ready')) return new UserError(NOT_READY);
  if (kinds.has('throttled')) return new UserError(BUSY);
  log.warn('graph failed', { kinds: [...kinds] });
  return new UserError(GRAPH_FAILED);
}

/** A cached page of this version, younger than `maxAgeMs`. */
export function readCached(value: unknown, nowIso: string, maxAgeMs = CACHE_MS): PageData | null {
  const page = value as Partial<PageData> | undefined;
  if (!page || page.version !== PAGE_VERSION || typeof page.builtAt !== 'string') return null;
  return Date.parse(nowIso) - Date.parse(page.builtAt) < maxAgeMs ? (page as PageData) : null;
}

function emptyPage(teams: TeamRef[], state: PageState, nowIso: string): PageData {
  return {
    version: PAGE_VERSION,
    teams,
    team: null,
    seams: [],
    pairs: [],
    history: [],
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

export function historyOf(asks: readonly AskRecord[]): AskHistoryItem[] {
  return [...asks]
    .sort((x, y) => y.createdAt.localeCompare(x.createdAt))
    .slice(0, HISTORY_MAX)
    .map((a) => ({
      otherTeamId: a.otherTeamId,
      myIssueKey: a.myIssueKey,
      theirIssueKey: a.theirIssueKey,
      status: a.status,
      createdAt: a.createdAt,
      answeredAt: a.answeredAt,
    }));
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

interface CoverageRead {
  links: CrossTeamLinks | null;
  failed: boolean;
}

/** Jira's own count of cross-team blocks links; null links when the site has no Team field. */
async function readCoverage(teamId: string, d: Deps): Promise<CoverageRead> {
  try {
    const fieldId = await d.items.teamFieldId();
    return {
      links: fieldId ? await d.items.crossTeamBlocks(teamId, fieldId) : null,
      failed: false,
    };
  } catch (error) {
    rethrowConsent(error);
    d.log.warn('coverage failed', { error: errorName(error) });
    return { links: null, failed: true };
  }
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
  // Coverage needs only the team, so it runs while the seams are enriched.
  const coverageRead = readCoverage(team.id, d);
  coverageRead.catch(() => undefined);
  const notes: string[] = [];
  let partial = false;
  if (failures.length > 0) {
    partial = true;
    d.log.warn('some graph queries failed', { kinds: failures.map((f) => f.kind) });
    notes.push(SOME_QUERIES_FAILED);
  }
  if (results.some((r) => r.ok && r.pagedOut)) {
    partial = true;
    notes.push(PAGED_OUT);
  } else if (results.some((r) => r.ok && r.partial)) {
    partial = true;
    notes.push(FLAWED_ROWS);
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

  const read = await coverageRead;
  let coverage: PageData['coverage'] = null;
  let state: PageState = partial ? 'partial' : 'ok';
  const allEmpty = results.every((r) => r.ok && r.rows.length === 0);
  if (read.failed) {
    notes.push(COVERAGE_UNKNOWN);
    if (seams.length === 0 && !partial) state = 'no_seams';
  } else if (read.links) {
    coverage = {
      graph: blockPairs(seams),
      jira: read.links.pairs.size,
      truncated: read.links.truncated,
    };
    if (seams.length === 0 && !partial) {
      state = allEmpty && read.links.pairs.size > 0 ? 'graph_empty' : 'no_seams';
    }
  } else if (seams.length === 0 && !partial) {
    state = 'no_seams';
  }

  return {
    version: PAGE_VERSION,
    teams,
    team,
    seams: views,
    pairs: summarizePairs(seams, asks, now),
    history: historyOf(asks),
    coverage,
    state,
    notes,
    builtAt: now,
  };
}

/** Caches a complete page; a partial page is not cached and a failed write is not fatal. */
async function cachePage(key: string, page: PageData, d: Deps): Promise<void> {
  if (page.state === 'partial') return;
  try {
    await d.state.saveCachedPage(key, page);
  } catch (error) {
    rethrowConsent(error);
    d.log.warn('page cache write failed', { error: errorName(error) });
  }
}

/** One team's page for the viewer, from the 5-minute cache unless refreshed. Any team works. */
export async function loadTeamPage(
  input: { accountId: string; team: TeamRef; teams: TeamRef[]; refresh?: boolean },
  d: Deps,
): Promise<PageData> {
  const key = pageKey(input.accountId, input.team.id);
  if (!input.refresh) {
    const cached = readCached(await d.state.cachedPage(key), d.clock.now());
    if (cached) return { ...cached, teams: input.teams };
  }
  const page = await buildTeamPage(input.accountId, input.team, input.teams, d);
  await cachePage(key, page, d);
  return page;
}

/** The main page's data for the viewer and one of their teams (spec section 7). */
export async function loadPage(
  input: { accountId: string; teamId?: string; refresh?: boolean },
  d: Deps,
): Promise<PageData> {
  const now = d.clock.now();
  const teamsResult = await d.graph.teamsOf(input.accountId);
  if (!teamsResult.ok) throw graphError([teamsResult], d.log);
  const teams = sortTeams(teamsResult.rows);
  if (teams.length === 0) return emptyPage(teams, 'no_team', now);

  const wanted = input.teamId ?? (await d.state.lastTeam(input.accountId));
  const team = teams.find((t) => t.id === wanted) ?? (teams[0] as TeamRef);
  if (input.teamId === team.id) await d.state.saveLastTeam(input.accountId, team.id);

  const page = await loadTeamPage(
    { accountId: input.accountId, team, teams, refresh: input.refresh },
    d,
  );
  return teamsResult.partial && !page.notes.includes(TEAMS_CUT)
    ? { ...page, notes: [...page.notes, TEAMS_CUT] }
    : page;
}

/** The issue panel: the seams of one work item, seen from the team that owns it. */
export async function loadPanel(
  input: { accountId: string; cloudId: string; issueId: string; issueKey: string },
  d: Deps,
): Promise<PanelData> {
  const owners = await d.graph.cypher('Q_ITEM_TEAMS', issueAri(input.cloudId, input.issueId));
  if (!owners.ok) throw graphError([owners], d.log);
  const owning = owners.rows.flatMap((row) => {
    const id = row.t ? teamIdOf(row.t.ari) : null;
    const name = text(row.t?.data.displayName);
    return id && name ? [{ id, name }] : [];
  });
  if (owning.length === 0) {
    return {
      issueKey: input.issueKey,
      team: null,
      canAsk: false,
      teamsKnown: true,
      seams: [],
      state: 'no_team',
      notes: [],
    };
  }
  const mine = await d.graph.teamsOf(input.accountId);
  const teams = mine.ok ? sortTeams(mine.rows) : [];
  const team = owning.find((t) => teams.some((m) => m.id === t.id)) ?? (owning[0] as TeamRef);
  const page = await loadTeamPage({ accountId: input.accountId, team, teams }, d);
  const seams = page.seams.filter((s) => s.mineKey === input.issueKey);
  return {
    issueKey: input.issueKey,
    team,
    canAsk: teams.some((t) => t.id === team.id),
    teamsKnown: mine.ok,
    seams,
    state: seams.length > 0 ? 'ok' : 'no_seams',
    notes: mine.ok ? page.notes : [...page.notes, TEAMS_UNREAD],
  };
}
