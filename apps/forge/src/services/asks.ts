import { type AskRecord, recentlyAsked } from '@seams/core';
import { askAdf } from '../domain/adf';
import type { Deps, Member } from '../ports';
import {
  ALREADY_ASKED,
  BAD_MESSAGE,
  BAD_RECIPIENT,
  errorName,
  isConsentRequest,
  NOT_OPEN,
  NOT_RECORDED,
  UserError,
} from './errors';
import { loadPage, pageKey, type SeamView } from './page';

export const MAX_MESSAGE = 2000;

export interface AskDraft {
  seam: SeamView;
  recipients: Member[];
  suggestedAccountId: string | null;
  message: string;
}

const dayMonth = (iso: string, timeZone: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone });

export function defaultMessage(seam: SeamView, myTeamName: string, timeZone = 'UTC'): string {
  const ask = 'Could you share an ETA, or what you need from us?';
  const since = seam.since ? ` since ${dayMonth(seam.since, timeZone)}` : '';
  if (seam.kind === 'our_epic_their_child') {
    return `This issue is part of ${seam.mineKey}, an epic ${myTeamName} is waiting on${since}. ${ask}`;
  }
  return `${seam.mineKey} (${myTeamName}) has been blocked by this issue${since}. ${ask}`;
}

async function findSeam(input: { accountId: string; teamId: string; seamId: string }, d: Deps) {
  const page = await loadPage({ accountId: input.accountId, teamId: input.teamId }, d);
  const seam = page.seams.find((s) => s.id === input.seamId);
  if (!page.team || page.team.id !== input.teamId || !seam || !seam.weWait) {
    throw new UserError(NOT_OPEN);
  }
  return { seam, team: page.team };
}

/** What the Ask dialog shows: who can be asked and a message to start from. */
export async function askDraft(
  input: { accountId: string; teamId: string; seamId: string; timeZone?: string },
  d: Deps,
): Promise<AskDraft> {
  const { seam, team } = await findSeam(input, d);
  const members = await d.graph.membersOf(seam.otherTeam.id);
  let recipients = members.ok ? members.rows.filter((m) => m.accountId !== input.accountId) : [];
  if (recipients.length > 0) {
    try {
      const profiles = await d.users.profiles(recipients.map((r) => r.accountId));
      recipients = recipients.filter((r) => profiles.get(r.accountId)?.human !== false);
    } catch (error) {
      if (isConsentRequest(error)) throw error;
      d.log.warn('recipient profiles failed', { error: errorName(error) });
    }
  }
  const suggested = seam.contact?.accountId ?? null;
  if (suggested && !recipients.some((r) => r.accountId === suggested)) {
    recipients.unshift({ accountId: suggested, name: seam.contact?.name ?? 'Suggested contact' });
  }
  // Never suggested (spec section 10), but listed last: a judge alone on a test site can ask themself.
  recipients.push({ accountId: input.accountId, name: 'You', self: true });
  return {
    seam,
    recipients,
    suggestedAccountId: suggested,
    message: defaultMessage(seam, team.name, input.timeZone ?? 'UTC'),
  };
}

/** Posts the ask as the viewer on the waited-on item, then records it (spec section 8). */
export async function sendAsk(
  input: {
    accountId: string;
    teamId: string;
    seamId: string;
    recipientAccountId: string;
    message: string;
  },
  d: Deps,
): Promise<AskRecord> {
  const message = input.message.trim();
  if (message === '' || message.length > MAX_MESSAGE) throw new UserError(BAD_MESSAGE);
  const draft = await askDraft(input, d);
  if (!draft.recipients.some((r) => r.accountId === input.recipientAccountId)) {
    throw new UserError(BAD_RECIPIENT);
  }
  const { seam } = draft;
  const now = d.clock.now();
  const earlier = await d.asks.forPair(seam.mineKey, seam.theirsKey);
  if (recentlyAsked(earlier, seam.mineKey, seam.theirsKey, now)) throw new UserError(ALREADY_ASKED);
  const pairKey = `${seam.mineKey}|${seam.theirsKey}`;
  if (!(await d.asks.claim(pairKey, now))) throw new UserError(ALREADY_ASKED);

  let comment: { id: string };
  try {
    comment = await d.comments.post(seam.waitingOnKey, askAdf(input.recipientAccountId, message));
  } catch (error) {
    await d.asks.release(pairKey).catch(() => undefined);
    throw error;
  }
  const demo = await d.state.demo().catch(() => null);
  const isDemo = !!demo && seam.mineKey.startsWith(`${demo.projectKey}-`);
  const ask: AskRecord = {
    id: d.newId(),
    createdAt: now,
    askerAccountId: input.accountId,
    myTeamId: input.teamId,
    otherTeamId: seam.otherTeam.id,
    kind: seam.kind,
    myIssueKey: seam.mineKey,
    theirIssueKey: seam.theirsKey,
    recipientAccountId: input.recipientAccountId,
    commentId: comment.id,
    status: 'open',
    answeredAt: null,
    resolvedAt: null,
    isDemo,
  };
  try {
    await d.asks.insert(ask);
  } catch (error) {
    d.log.warn('ask insert failed', { error: errorName(error) });
    throw new UserError(NOT_RECORDED);
  }
  await d.state.dropCachedPage(pageKey(input.accountId, input.teamId));
  return ask;
}
