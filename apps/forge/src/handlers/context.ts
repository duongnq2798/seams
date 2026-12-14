import { ISSUE_ID_RE, ISSUE_KEY_RE, TEAM_ID_RE, UUID_RE } from '../domain/ari';
import { PICK_TEAM, UserError } from '../services/errors';

const SEAM_ID_RE =
  /^(blocked_by|blocking|our_epic_their_child|their_epic_our_child):[A-Z][A-Z0-9_]+-\d+:[A-Z][A-Z0-9_]+-\d+$/;
const ACCOUNT_RE = /^[A-Za-z0-9:_-]{1,128}$/;

const obj = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

/** A field of the payload the browser sent. */
export const field = (payload: unknown, name: string): unknown => obj(payload)[name];

/** The caller, from the trusted Forge context. */
export function callerOf(context: unknown): string {
  const accountId = obj(context).accountId;
  if (typeof accountId !== 'string' || !ACCOUNT_RE.test(accountId)) {
    throw new UserError('Open Seams from Jira while signed in.');
  }
  return accountId;
}

export function teamIdFrom(value: unknown): string {
  if (typeof value !== 'string' || !TEAM_ID_RE.test(value)) throw new UserError(PICK_TEAM);
  return value;
}

export const optionalTeamId = (value: unknown): string | undefined =>
  value === undefined || value === null || value === '' ? undefined : teamIdFrom(value);

export function seamIdFrom(value: unknown): string {
  if (typeof value !== 'string' || !SEAM_ID_RE.test(value)) {
    throw new UserError('This dependency is no longer open. Refresh Seams.');
  }
  return value;
}

export function accountIdFrom(value: unknown): string {
  if (typeof value !== 'string' || !ACCOUNT_RE.test(value)) {
    throw new UserError('Pick someone from the list.');
  }
  return value;
}

/** The viewer's IANA time zone as the browser reports it; anything else reads as UTC. */
export function timeZoneFrom(value: unknown): string {
  if (typeof value !== 'string' || value === '' || value.length > 64) return 'UTC';
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: value });
    return value;
  } catch {
    return 'UTC';
  }
}

export const NO_ISSUE = 'Open Seams from a work item.';

/** The work item the panel is open on, from the trusted Forge context. */
export function issueOf(context: unknown): { cloudId: string; issueId: string; issueKey: string } {
  const c = obj(context);
  const issue = obj(obj(c.extension).issue);
  const cloudId = c.cloudId;
  const issueId = String(issue.id ?? '');
  const issueKey = issue.key;
  if (
    typeof cloudId !== 'string' ||
    !UUID_RE.test(cloudId) ||
    !ISSUE_ID_RE.test(issueId) ||
    typeof issueKey !== 'string' ||
    !ISSUE_KEY_RE.test(issueKey)
  ) {
    throw new UserError(NO_ISSUE);
  }
  return { cloudId, issueId, issueKey };
}
