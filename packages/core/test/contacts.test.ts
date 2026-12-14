import { describe, expect, it } from 'vitest';
import { type Seam, suggestContact } from '../src/index';

const seam = (assignee: string | null): Seam => ({
  id: 'blocked_by:APP-38:API-39',
  kind: 'blocked_by',
  weWait: true,
  mineKey: 'APP-38',
  theirsKey: 'API-39',
  otherTeam: { id: 'team-echo', name: 'Team Echo' },
  waitingOnKey: 'API-39',
  waitingOnAssignee: assignee,
  unowned: assignee === null,
  since: '2026-12-09T00:00:00.000Z',
  statusKnown: true,
});

const base = {
  myTeamName: 'Team Pulse',
  viewerAccountId: 'me',
  sharedMemberIds: [] as string[],
  isHuman: (id: string) => id !== 'bot',
};

describe('suggestContact', () => {
  it('suggests the assignee of the waited-on item', () => {
    expect(suggestContact({ ...base, seam: seam('alana') })).toEqual({
      accountId: 'alana',
      reason: 'Assigned to API-39',
    });
  });

  it('skips a bot or the viewer as assignee and falls back to a shared member', () => {
    expect(suggestContact({ ...base, seam: seam('bot'), sharedMemberIds: ['zed', 'me'] })).toEqual({
      accountId: 'zed',
      reason: 'In both Team Pulse and Team Echo',
    });
    expect(suggestContact({ ...base, seam: seam('me'), sharedMemberIds: ['zed'] }).accountId).toBe(
      'zed',
    );
  });

  it('ignores shared members when the teams share more than three people', () => {
    expect(
      suggestContact({ ...base, seam: seam(null), sharedMemberIds: ['a', 'b', 'c', 'd'] }),
    ).toEqual({ accountId: null, reason: 'No assignee. Pick someone from Team Echo.' });
  });

  it('says the item is yours, or names no assignee, only when true', () => {
    expect(suggestContact({ ...base, seam: seam('me') })).toEqual({
      accountId: null,
      reason: 'Assigned to you. Pick someone from Team Echo.',
    });
    expect(suggestContact({ ...base, seam: seam('bot') }).reason).toBe(
      'Pick someone from Team Echo.',
    );
  });

  it('gives no single person when nobody fits', () => {
    expect(
      suggestContact({ ...base, seam: seam(null), sharedMemberIds: ['me'] }).accountId,
    ).toBeNull();
  });
});
