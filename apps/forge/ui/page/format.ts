import type { SeamKind } from '@seams/core';
import { NOT_RECORDED } from '../../src/services/errors';
import type { AskView, Coverage, PageState } from '../../src/services/page';

export function ageText(sinceIso: string | null, nowMs: number): string {
  if (!sinceIso) return 'unknown';
  const minutes = Math.floor(Math.max(0, nowMs - Date.parse(sinceIso)) / 60_000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

export function askText(ask: AskView | null, nowMs: number): string {
  if (!ask) return 'Not asked';
  switch (ask.status) {
    case 'open':
      return `Asked ${ageText(ask.createdAt, nowMs)} ago`;
    case 'stale':
      return `No reply for ${ageText(ask.createdAt, nowMs)}`;
    case 'answered':
      return 'Answered';
    case 'resolved':
      return 'Resolved';
  }
}

export function coverageText(c: Coverage | null): string {
  if (!c) return '';
  if (c.truncated) return `Graph sees ${c.graph} of at least ${c.jira} cross-team links.`;
  if (c.graph >= c.jira) return `Graph sees all ${c.jira} cross-team links.`;
  return `Graph sees ${c.graph} of ${c.jira} cross-team links. New links take about a minute; older links may not be synced.`;
}

export const KIND_LABEL: Record<SeamKind, string> = {
  blocked_by: 'Blocks',
  blocking: 'Blocks',
  our_epic_their_child: 'Epic child',
  their_epic_our_child: 'Epic child',
};

export const STATE_TEXT: Partial<Record<PageState, string>> = {
  no_team: 'You are not in any team yet. Join a team in Atlassian Teams to see its seams.',
  no_seams: 'No seams for this team.',
  graph_empty:
    'The graph has no data for this team yet. It may still be syncing, or the app may lack access.',
};

export function seamTags(seam: { unowned: boolean; statusKnown: boolean }): string[] {
  return [...(seam.unowned ? ['Unowned'] : []), ...(seam.statusKnown ? [] : ['Status unknown'])];
}

/** The comment already went out, so the dialog must not offer Send again. */
export const endsDialog = (message: string): boolean => message === NOT_RECORDED;
