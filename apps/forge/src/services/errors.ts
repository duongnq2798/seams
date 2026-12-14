import type { TeamRef } from '@seams/core';
/** An error whose message is safe and useful to show the person who caused it. */
export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserError';
  }
}

export const NOT_REGISTERED =
  'Seams is not fully set up for this app yet: its graph queries are not registered.';
export const NOT_READY = 'Seams is getting ready. Try again in a minute.';
export const BUSY = 'The Teamwork Graph is busy. Try again in a minute.';
export const GRAPH_FAILED = 'Seams could not read the Teamwork Graph. Try again.';
export const SOME_QUERIES_FAILED =
  'Some dependency types could not be loaded, so this list may be incomplete.';
export const FLAWED_ROWS =
  'The Teamwork Graph sent some rows with errors, so this list may be incomplete.';
export const PAGED_OUT = 'Seams reads the first 100 rows per dependency type; more exist.';
export const STATUS_UNKNOWN =
  'Jira status could not be read, so finished work may still be listed.';
export const COVERAGE_UNKNOWN = 'Seams could not compare the graph with Jira this time.';
export const NOT_OPEN = 'This dependency is no longer open. Refresh Seams.';
export const BAD_MESSAGE = 'Write a message of up to 2,000 characters.';
export const BAD_RECIPIENT = 'Pick someone from the list.';
export const ALREADY_ASKED = 'This was already asked in the last 24 hours.';
export const NOT_RECORDED =
  'The comment was posted, but Seams could not record the ask. It will not be tracked.';
export const PICK_TEAM = 'Pick a team.';
export const TEAMS_CUT = 'Some of your teams may be missing from this list.';

const CODE_RE = /^[A-Za-z0-9_.-]{1,64}$/;
const token = (value: unknown): string | null =>
  typeof value === 'string' && CODE_RE.test(value) ? value : null;

/**
 * Forge's request that the user allow the app to act for them. It must reach the front end,
 * which shows the "Allow access" prompt.
 */
export function isConsentRequest(error: unknown): boolean {
  return error instanceof Error && error.name === 'NEEDS_AUTHENTICATION_ERR';
}

/** The error's name and safe codes; never the message, which can carry issue text. */
export function errorName(error: unknown): string {
  if (!(error instanceof Error)) return typeof error;
  const e = error as Error & { code?: unknown; status?: unknown };
  const parts = [error.name];
  const code = token(e.code);
  if (code) parts.push(`code=${code}`);
  if (typeof e.status === 'number') parts.push(`status=${e.status}`);
  return parts.join(' ');
}

export const NEED_TEAMS =
  'Load demo needs you in at least two teams. Open Teams in the Jira top bar, create two teams with you as a member, then press Load demo again.';
export const NO_TEAM_FIELD =
  'This site has no Team field, so Seams cannot give demo work to teams. The Team field comes with Atlassian Teams: ask an organization admin to turn on Teams for this site, then press Load demo again.';
export const KEYS_TAKEN =
  'Projects already use the keys SEAM to SEAME, some perhaps in the Jira trash. Delete one of them for good, then press Load demo again.';
export const DEMO_LOADED = (key: string) =>
  `A Seams demo is already loaded in ${key}. Remove it first.`;
export const NO_DEMO = 'There is no Seams demo to remove.';
export const DEMO_NOT_STARTED = 'Press Load demo to start.';

export const ADMINS_ONLY = 'Only Jira admins can change Seams settings or the demo.';
export const BAD_DAYS = 'Pick a whole number of days from 1 to 30.';

export const NO_TEAMS =
  'You are not in any team in the Teamwork Graph, so Seams has nothing to show. Join a team in Jira (Teams in the top bar), then ask again.';

const teamList = (teams: readonly TeamRef[]): string => {
  const names = teams.map((t) => t.name);
  return names.length <= 1
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
};

export const whichTeam = (teams: readonly TeamRef[]) =>
  `Which team? Your teams: ${teamList(teams)}.`;
export const notYourTeam = (name: string, teams: readonly TeamRef[]) =>
  `You are not in a team called "${name}". Your teams: ${teamList(teams)}.`;
export const DEMO_BUSY =
  'Another Load demo or Remove demo is running. Wait a minute, then try again.';
export const KEY_REUSED = (key: string) =>
  `Another project now uses the key ${key}, so Seams leaves it alone. Press Remove demo to forget this demo, then Load demo again.`;
export const TEAMS_UNREAD =
  'Seams could not read your teams, so Ask is hidden. Refresh to try again.';
export const didYouMean = (team: TeamRef, teams: readonly TeamRef[]) =>
  `Did you mean ${team.name}? Your teams: ${teamList(teams)}.`;
