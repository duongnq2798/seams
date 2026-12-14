import { describe, expect, it } from 'vitest';
import { askDraft, defaultMessage, sendAsk } from '../../src/services/asks';
import {
  ALREADY_ASKED,
  BAD_MESSAGE,
  BAD_RECIPIENT,
  NOT_OPEN,
  NOT_RECORDED,
} from '../../src/services/errors';
import { loadPage, pageKey, type SeamView } from '../../src/services/page';
import { ECHO, facts, ME, makeFakes, PULSE, seamCells } from '../fakes';

const SEAM = 'blocked_by:APP-38:API-39';

function setup() {
  const f = makeFakes();
  f.graph.cypher.set('Q_BLOCKED_BY', {
    ok: true,
    rows: [seamCells('APP-38', 'API-39')],
    partial: false,
  });
  f.graph.cypher.set('Q_BLOCKING', {
    ok: true,
    rows: [seamCells('APP-50', 'API-51')],
    partial: false,
  });
  f.items.facts.set(
    'APP-38',
    facts('APP-38', { linkEvents: [{ relatedKey: 'API-39', at: '2026-12-09T08:00:00.000Z' }] }),
  );
  f.items.facts.set('API-39', facts('API-39', { assigneeAccountId: 'acc-alana' }));
  f.items.facts.set('APP-50', facts('APP-50'));
  f.items.facts.set('API-51', facts('API-51'));
  f.users.profiles.set('acc-alana', { accountId: 'acc-alana', name: 'Alana', human: true });
  return f;
}

const send = (over: Record<string, unknown> = {}) => ({
  accountId: ME,
  teamId: PULSE.id,
  seamId: SEAM,
  recipientAccountId: 'acc-alana',
  message: 'APP-38 is blocked. ETA?',
  ...over,
});

describe('askDraft', () => {
  it('suggests the contact and writes the default message', async () => {
    const draft = await askDraft({ accountId: ME, teamId: PULSE.id, seamId: SEAM }, setup().deps);
    expect(draft.suggestedAccountId).toBe('acc-alana');
    expect(draft.recipients).toEqual([
      { accountId: 'acc-alana', name: 'Alana' },
      { accountId: ME, name: 'You', self: true },
    ]);
    expect(draft.message).toBe(
      'APP-38 (Team Pulse) has been blocked by this issue since 9 Dec. Could you share an ETA, or what you need from us?',
    );
  });

  it('leaves bots out of the recipients', async () => {
    const f = setup();
    f.graph.members = {
      ok: true,
      rows: [
        { accountId: 'bot-1', name: 'config bot' },
        { accountId: 'acc-alana', name: 'Alana' },
      ],
      partial: false,
    };
    f.users.profiles.set('bot-1', { accountId: 'bot-1', name: 'config bot', human: false });
    const draft = await askDraft({ accountId: ME, teamId: PULSE.id, seamId: SEAM }, f.deps);
    expect(draft.recipients.map((r) => r.accountId)).toEqual(['acc-alana', ME]);
  });

  it('offers the viewer last, so a person alone in both teams can still try an ask', async () => {
    const f = setup();
    f.items.facts.set('API-39', facts('API-39', { assigneeAccountId: ME }));
    f.graph.members = { ok: true, rows: [{ accountId: ME, name: 'Me' }], partial: false };
    const draft = await askDraft({ accountId: ME, teamId: PULSE.id, seamId: SEAM }, f.deps);
    expect(draft.suggestedAccountId).toBeNull();
    expect(draft.recipients).toEqual([{ accountId: ME, name: 'You', self: true }]);
  });

  it('refuses seams where the other team waits on us, and unknown seams', async () => {
    const f = setup();
    await expect(
      askDraft({ accountId: ME, teamId: PULSE.id, seamId: 'blocking:APP-50:API-51' }, f.deps),
    ).rejects.toThrow(NOT_OPEN);
    await expect(
      askDraft({ accountId: ME, teamId: PULSE.id, seamId: 'blocked_by:APP-1:API-1' }, f.deps),
    ).rejects.toThrow(NOT_OPEN);
  });
});

describe('sendAsk', () => {
  it('posts on the waited-on item, then stores the ask and drops the page cache', async () => {
    const f = setup();
    await loadPage({ accountId: ME, teamId: PULSE.id }, f.deps);
    const ask = await sendAsk(send(), f.deps);
    expect(f.comments.posted[0]?.issueKey).toBe('API-39');
    expect(ask).toMatchObject({
      id: 'ask-1',
      askerAccountId: ME,
      myTeamId: PULSE.id,
      kind: 'blocked_by',
      myIssueKey: 'APP-38',
      theirIssueKey: 'API-39',
      recipientAccountId: 'acc-alana',
      commentId: 'c-1',
      status: 'open',
      isDemo: false,
    });
    expect(f.asks.rows).toHaveLength(1);
    expect(f.state.pages.has(pageKey(ME, PULSE.id))).toBe(false);
  });

  it('refuses a second ask within 24 hours before posting', async () => {
    const f = setup();
    await sendAsk(send(), f.deps);
    await expect(sendAsk(send(), f.deps)).rejects.toThrow(ALREADY_ASKED);
    expect(f.comments.posted).toHaveLength(1);
  });

  it('checks the message and the recipient', async () => {
    const f = setup();
    await expect(sendAsk(send({ message: '   ' }), f.deps)).rejects.toThrow(BAD_MESSAGE);
    await expect(sendAsk(send({ message: 'x'.repeat(2001) }), f.deps)).rejects.toThrow(BAD_MESSAGE);
    await expect(sendAsk(send({ recipientAccountId: 'acc-stranger' }), f.deps)).rejects.toThrow(
      BAD_RECIPIENT,
    );
    expect(f.comments.posted).toHaveLength(0);
  });

  it('stores nothing when the comment fails', async () => {
    const f = setup();
    f.comments.postError = new Error('403');
    await expect(sendAsk(send(), f.deps)).rejects.toThrow('403');
    expect(f.asks.rows).toHaveLength(0);
  });

  it('says so when the comment posted but the ask could not be stored', async () => {
    const f = setup();
    f.asks.insertError = new Error('sql down');
    await expect(sendAsk(send(), f.deps)).rejects.toThrow(NOT_RECORDED);
    expect(f.comments.posted).toHaveLength(1);
  });

  it('marks an ask on a demo item as demo, so Remove demo deletes it', async () => {
    const f = setup();
    f.state.demo = {
      projectKey: 'APP',
      stage: 'done',
      progress: 0,
      teams: [PULSE, ECHO],
      fieldId: 'customfield_10001',
      leadAccountId: ME,
      keys: {},
      startedAt: '2026-12-14T09:00:00.000Z',
      finishedAt: '2026-12-14T09:05:00.000Z',
    };
    await loadPage({ accountId: ME, teamId: PULSE.id }, f.deps);
    const ask = await sendAsk(send(), f.deps);
    expect(ask.isDemo).toBe(true);
  });
});

describe('sendAsk to yourself', () => {
  it('posts and records an ask addressed to the viewer', async () => {
    const f = setup();
    const ask = await sendAsk(send({ recipientAccountId: ME }), f.deps);
    expect(ask.recipientAccountId).toBe(ME);
    expect(ask.askerAccountId).toBe(ME);
  });
});

describe('sendAsk claims the pair first', () => {
  it('refuses a concurrent second send, posting one comment', async () => {
    const f = setup();
    const results = await Promise.allSettled([sendAsk(send(), f.deps), sendAsk(send(), f.deps)]);
    expect(f.comments.posted).toHaveLength(1);
    const refused = results.filter((r) => r.status === 'rejected');
    expect(refused).toHaveLength(1);
    expect((refused[0] as PromiseRejectedResult).reason.message).toBe(ALREADY_ASKED);
  });

  it('refuses a resend after the comment posted but the record failed', async () => {
    const f = setup();
    f.asks.insertError = new Error('sql down');
    await expect(sendAsk(send(), f.deps)).rejects.toThrow(NOT_RECORDED);
    f.asks.insertError = null;
    await expect(sendAsk(send(), f.deps)).rejects.toThrow(ALREADY_ASKED);
    expect(f.comments.posted).toHaveLength(1);
  });

  it('releases the claim when the comment fails', async () => {
    const f = setup();
    f.comments.postError = new Error('403');
    await expect(sendAsk(send(), f.deps)).rejects.toThrow('403');
    f.comments.postError = null;
    await sendAsk(send(), f.deps);
    expect(f.comments.posted).toHaveLength(1);
  });
});

describe('defaultMessage', () => {
  it('words epic-child seams and unknown dates', async () => {
    const draft = await askDraft({ accountId: ME, teamId: PULSE.id, seamId: SEAM }, setup().deps);
    expect(
      defaultMessage({ ...draft.seam, kind: 'our_epic_their_child', since: null }, 'Team Pulse'),
    ).toBe(
      'This issue is part of APP-38, an epic Team Pulse is waiting on. Could you share an ETA, or what you need from us?',
    );
  });
});
describe('defaultMessage in a time zone', () => {
  it("writes the wait's start date in the viewer's time zone", () => {
    const seam = {
      kind: 'blocked_by',
      mineKey: 'APP-38',
      since: '2026-12-08T20:00:00.000Z',
    } as SeamView;
    expect(defaultMessage(seam, 'Team Pulse')).toContain('since 8 Dec');
    expect(defaultMessage(seam, 'Team Pulse', 'Asia/Ho_Chi_Minh')).toContain('since 9 Dec');
  });
});
