import type { SeamKind } from '@seams/core';
import { SIGNATURE } from '../../src/domain/adf';
import type { LastReport } from '../../src/domain/personal-data';
import type { Member, SweepRecord } from '../../src/ports';
import type { DemoStatus, DemoSync, RemoveResult } from '../../src/services/demo';
import { NOT_RECORDED } from '../../src/services/errors';
import type {
  AskView,
  ContactView,
  Coverage,
  PageState,
  PanelData,
  SeamView,
} from '../../src/services/page';

const DAY = 86_400_000;

export function ageText(sinceIso: string | null, nowMs: number): string {
  if (!sinceIso) return 'unknown';
  const minutes = Math.floor(Math.max(0, nowMs - Date.parse(sinceIso)) / 60_000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

export function durationText(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h`;
  return `${Math.round(hours / 24)}d`;
}

/** "Asked just now" inside the first minute, then "Asked 5m ago". */
function askedText(createdAt: string, nowMs: number): string {
  return nowMs - Date.parse(createdAt) < 60_000
    ? 'Asked just now'
    : `Asked ${ageText(createdAt, nowMs)} ago`;
}

export function askText(ask: AskView | null, nowMs: number): string {
  if (!ask) return 'Not asked';
  switch (ask.status) {
    case 'open':
      return askedText(ask.createdAt, nowMs);
    case 'stale':
      return `No reply for ${ageText(ask.createdAt, nowMs)}`;
    case 'answered':
      return 'Answered';
    case 'resolved':
      return 'Resolved';
  }
}

/** The same item pair can be asked again 24 hours after the last ask (spec section 8). */
export const ASK_AGAIN_MS = DAY;

export function askButton(
  ask: AskView | null,
  nowMs: number,
): { label: string; disabled: boolean } {
  if (ask && nowMs - Date.parse(ask.createdAt) < ASK_AGAIN_MS) {
    return { label: askedText(ask.createdAt, nowMs), disabled: true };
  }
  return { label: 'Ask', disabled: false };
}

export function coverageText(c: Coverage | null): string {
  if (!c) return '';
  if (c.truncated) return `Graph sees ${c.graph} of at least ${c.jira} cross-team links`;
  if (c.graph > c.jira) return `Graph sees ${c.graph} cross-team links`;
  if (c.graph === c.jira) return `Graph sees all ${c.jira} cross-team links`;
  return `Graph sees ${c.graph} of ${c.jira} cross-team links`;
}

export const COVERAGE_HELP =
  "Seams counts this team's open blocks links to other teams' work in Jira (the first 100) and compares them with what the Teamwork Graph returns. New links take about a minute to reach the graph; older links may not be synced yet. Epic and child links are not counted.";

export function updatedText(builtAtIso: string, nowMs: number): string {
  return nowMs - Date.parse(builtAtIso) < 60_000
    ? 'updated just now'
    : `updated ${ageText(builtAtIso, nowMs)} ago`;
}

export const KIND_LABEL: Record<SeamKind, string> = {
  blocked_by: 'Blocks',
  blocking: 'Blocks',
  our_epic_their_child: 'Epic child',
  their_epic_our_child: 'Epic child',
};

/** The second line of a seam row: how the two items are tied, from our side. */
export function relationText(seam: Pick<SeamView, 'kind' | 'mineKey' | 'theirsKey'>): string {
  switch (seam.kind) {
    case 'blocked_by':
      return `Blocks our ${seam.mineKey}`;
    case 'blocking':
      return `Blocks their ${seam.theirsKey}`;
    case 'our_epic_their_child':
      return `Child of our epic ${seam.mineKey}`;
    case 'their_epic_our_child':
      return `Parent of our ${seam.mineKey}`;
  }
}

export function contactText(c: ContactView): string {
  return c.name ? `Ask ${c.name} · ${c.reason}` : c.reason;
}

/** The ask comment as plain text, the way `askAdf` builds it. */
/** The Ask dialog's note when the viewer is the only person who can be asked. */
export function askNotice(recipients: readonly Member[], otherTeam: string): string | null {
  if (recipients.some((r) => !r.self)) return null;
  return `No one else is in ${otherTeam}. Send the ask to yourself to try Seams out.`;
}

export function previewText(name: string, message: string): string {
  const lines = message.trim() ? message.split('\n').map((line) => line.trimEnd()) : [];
  return [`Hi @${name},`, ...lines, SIGNATURE].join('\n');
}

export type Tone = 'neutral' | 'amber' | 'red';

/** Under 2 days neutral, 2 to 5 days amber, over 5 days red (spec section 11). */
export function waitTone(sinceIso: string | null, nowMs: number): Tone {
  if (!sinceIso) return 'neutral';
  const days = (nowMs - Date.parse(sinceIso)) / DAY;
  if (days > 5) return 'red';
  if (days >= 2) return 'amber';
  return 'neutral';
}

export const STATE_TEXT: Partial<Record<PageState, string>> = {
  no_team: 'You are not in any team yet. Join a team in Atlassian Teams to see its seams.',
  no_seams:
    "No seams for this team. When its work blocks, or waits on, another team's work, it shows here. To try Seams, a Jira admin can load demo data in Settings → Apps → Seams.",
  graph_empty:
    'The graph has no data for this team yet. It may still be syncing, or the app may lack access.',
};

export function seamTags(seam: { unowned: boolean; statusKnown: boolean }): string[] {
  return [...(seam.unowned ? ['Unowned'] : []), ...(seam.statusKnown ? [] : ['Status unknown'])];
}

/** The comment already went out, so the dialog must not offer Send again. */
export const endsDialog = (message: string): boolean => message === NOT_RECORDED;

/** Oldest wait first; a wait whose start is unknown goes last. */
export function oldestFirst<T extends { since: string | null }>(seams: readonly T[]): T[] {
  return [...seams].sort((a, b) => {
    if (a.since === b.since) return 0;
    if (a.since === null) return 1;
    if (b.since === null) return -1;
    return a.since < b.since ? -1 : 1;
  });
}

/** The seams with one other team, or all of them when no team is picked. */
export function withTeam<T extends { otherTeam: { id: string } }>(
  seams: readonly T[],
  teamId: string | null,
): T[] {
  return teamId ? seams.filter((s) => s.otherTeam.id === teamId) : [...seams];
}

export function panelIntro(
  p: Pick<PanelData, 'issueKey' | 'team' | 'canAsk' | 'seams' | 'state'> & {
    teamsKnown?: boolean;
  },
): string {
  if (p.state === 'no_team' || !p.team) {
    return `No team owns ${p.issueKey} in the Teamwork Graph yet, so Seams has nothing to show. Set its Team field to see its cross-team dependencies.`;
  }
  if (p.state === 'no_seams') return 'No cross-team dependencies.';
  const join =
    !p.canAsk && p.teamsKnown !== false && p.seams.some((s) => s.weWait)
      ? ` Join ${p.team.name} to ask other teams from here.`
      : '';
  return `Owned by ${p.team.name}.${join}`;
}

/** What Remove demo did, shown on the admin page. */
export function removedText(r: RemoveResult): string {
  const asks = `${r.asks} ${r.asks === 1 ? 'ask' : 'asks'} deleted`;
  return r.trashed
    ? `The demo is removed: project ${r.projectKey} is in the Jira trash, ${asks}.`
    : `The demo is removed, ${asks}. Project ${r.projectKey} was left alone: it is no longer the demo's project.`;
}

/** "A", "A and B", "A, B and C". */
export function listText(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export function demoText(s: DemoStatus): string {
  if (s.phase === 'none') return 'No demo loaded.';
  if (s.phase === 'loading') {
    return `Loading the demo into ${s.projectKey}: ${s.done} of ${s.total} steps.`;
  }
  return `Demo loaded in project ${s.projectKey}, across ${listText(s.teams)}.`;
}

export function syncText(s: DemoSync | null): string {
  if (!s) return '';
  if (s.seen >= s.total) {
    return `The Teamwork Graph shows all ${s.total} demo links between teams. Open Seams to see them.`;
  }
  return `The Teamwork Graph shows ${s.seen} of ${s.total} demo links between teams so far. New links take a few minutes to arrive.`;
}

export function sweepText(r: SweepRecord | null, nowMs: number): string {
  if (!r) return 'No ask check has run yet.';
  const failed = r.failed > 0 ? `, ${r.failed} could not be read` : '';
  const rest = r.complete ? '' : ' The hourly check does the rest.';
  return `Last check ${ageText(r.finishedAt, nowMs)} ago: ${r.checked} ${r.checked === 1 ? 'ask' : 'asks'} checked, ${r.changed} changed${failed}.${rest}`;
}

/** The admin page's Privacy line. */
export function reportText(r: LastReport | null, nowMs: number): string {
  if (!r) {
    return 'Seams reports the people it stores to Atlassian once a week. The first report has not run yet.';
  }
  const accounts = (n: number) => `${n} ${n === 1 ? 'account' : 'accounts'}`;
  if (r.cycle) {
    return `Personal data report in progress: ${accounts(r.reported)} reported so far. The next run does the rest.`;
  }
  const refused = r.failedStatus
    ? ` Atlassian refused one request (${r.failedStatus}); the next report sends it again.`
    : '';
  return `Personal data last reported to Atlassian ${ageText(r.finishedAt, nowMs)} ago: ${accounts(r.reported)}, ${r.closed} closed and erased.${refused}`;
}
