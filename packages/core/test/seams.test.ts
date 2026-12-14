import { describe, expect, it } from 'vitest';
import {
  type AskRecord,
  buildSeams,
  type GraphSeamRow,
  type ItemFacts,
  summarizePairs,
} from '../src/index';

const ECHO = { id: 'team-echo', name: 'Team Echo' };
const ORBIT = { id: 'team-orbit', name: 'Team Orbit' };
const ME = 'team-pulse';

const row = (over: Partial<GraphSeamRow> = {}): GraphSeamRow => ({
  kind: 'blocked_by',
  mineKey: 'APP-38',
  theirsKey: 'API-39',
  otherTeam: ECHO,
  ...over,
});

const facts = (key: string, over: Partial<ItemFacts> = {}): ItemFacts => ({
  key,
  done: false,
  assigneeAccountId: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  linkEvents: [],
  ...over,
});

const map = (...items: ItemFacts[]) => new Map(items.map((i) => [i.key, i]));

describe('buildSeams', () => {
  it('builds a blocked_by seam from the link event time', () => {
    const [seam] = buildSeams(
      ME,
      [row()],
      map(
        facts('APP-38', { linkEvents: [{ relatedKey: 'API-39', at: '2026-12-09T08:00:00.000Z' }] }),
        facts('API-39', { assigneeAccountId: 'alana' }),
      ),
    );
    expect(seam).toEqual({
      id: 'blocked_by:APP-38:API-39',
      kind: 'blocked_by',
      weWait: true,
      mineKey: 'APP-38',
      theirsKey: 'API-39',
      otherTeam: ECHO,
      waitingOnKey: 'API-39',
      waitingOnAssignee: 'alana',
      unowned: false,
      since: '2026-12-09T08:00:00.000Z',
      statusKnown: true,
    });
  });

  it('waits on our item for blocking seams and marks it unowned without assignee', () => {
    const [seam] = buildSeams(
      ME,
      [row({ kind: 'blocking' })],
      map(facts('APP-38'), facts('API-39', { assigneeAccountId: 'alana' })),
    );
    expect(seam?.weWait).toBe(false);
    expect(seam?.waitingOnKey).toBe('APP-38');
    expect(seam?.unowned).toBe(true);
  });

  it('drops same-team rows, duplicates and done work', () => {
    const seams = buildSeams(
      ME,
      [
        row(),
        row(),
        row({ otherTeam: { id: ME, name: 'Team Pulse' } }),
        row({ mineKey: 'APP-40', theirsKey: 'API-41' }),
      ],
      map(facts('APP-38'), facts('API-39'), facts('APP-40'), facts('API-41', { done: true })),
    );
    expect(seams.map((s) => s.id)).toEqual(['blocked_by:APP-38:API-39']);
  });

  it('keeps a seam whose facts are missing, with status unknown', () => {
    const [seam] = buildSeams(ME, [row()], map(facts('APP-38')));
    expect(seam).toMatchObject({ statusKnown: false, since: null, unowned: false });
  });

  it('falls back to the later created date without link events', () => {
    const [seam] = buildSeams(
      ME,
      [row()],
      map(facts('APP-38'), facts('API-39', { createdAt: '2026-12-05T00:00:00.000Z' })),
    );
    expect(seam?.since).toBe('2026-12-05T00:00:00.000Z');
  });

  it('sorts oldest wait first and unknown waits last', () => {
    const seams = buildSeams(
      ME,
      [
        row({ mineKey: 'APP-1', theirsKey: 'API-1' }),
        row({ mineKey: 'APP-2', theirsKey: 'API-2' }),
        row({ mineKey: 'APP-3', theirsKey: 'API-3' }),
      ],
      map(
        facts('APP-1', { createdAt: '2026-12-08T00:00:00.000Z' }),
        facts('API-1'),
        facts('APP-2', { createdAt: '2026-12-03T00:00:00.000Z' }),
        facts('API-2'),
      ),
    );
    expect(seams.map((s) => s.mineKey)).toEqual(['APP-2', 'APP-1', 'APP-3']);
  });
});

describe('summarizePairs', () => {
  it('counts both directions per team with oldest wait, unowned and median', () => {
    const seams = buildSeams(
      ME,
      [
        row(),
        row({ kind: 'blocking', mineKey: 'APP-50', theirsKey: 'API-51' }),
        row({ mineKey: 'APP-60', theirsKey: 'ORB-1', otherTeam: ORBIT }),
      ],
      map(
        facts('APP-38', { createdAt: '2026-12-02T00:00:00.000Z' }),
        facts('API-39'),
        facts('APP-50', { assigneeAccountId: 'me', createdAt: '2026-12-04T00:00:00.000Z' }),
        facts('API-51'),
        facts('APP-60', { createdAt: '2026-12-07T00:00:00.000Z' }),
        facts('ORB-1', { assigneeAccountId: 'x' }),
      ),
    );
    const answered = (id: string, hours: number): AskRecord => ({
      id,
      createdAt: '2026-12-08T00:00:00.000Z',
      askerAccountId: 'me',
      myTeamId: ME,
      otherTeamId: ECHO.id,
      kind: 'blocked_by',
      myIssueKey: 'APP-38',
      theirIssueKey: 'API-39',
      recipientAccountId: null,
      commentId: 'c',
      status: 'answered',
      answeredAt: new Date(
        Date.parse('2026-12-08T00:00:00.000Z') + hours * 3_600_000,
      ).toISOString(),
      resolvedAt: null,
      isDemo: false,
    });
    const pairs = summarizePairs(
      seams,
      [answered('a', 2), answered('b', 6)],
      '2026-12-10T00:00:00.000Z',
    );
    expect(pairs).toEqual([
      {
        team: ECHO,
        weWait: 1,
        theyWait: 1,
        oldestSince: '2026-12-02T00:00:00.000Z',
        unowned: 1,
        medianResponseMs: 4 * 3_600_000,
      },
      {
        team: ORBIT,
        weWait: 1,
        theyWait: 0,
        oldestSince: '2026-12-07T00:00:00.000Z',
        unowned: 0,
        medianResponseMs: null,
      },
    ]);
  });
});
