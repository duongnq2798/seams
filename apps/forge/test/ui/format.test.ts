import { describe, expect, it } from 'vitest';
import { NOT_RECORDED } from '../../src/services/errors';
import {
  ageText,
  askButton,
  askNotice,
  askText,
  contactText,
  coverageText,
  demoText,
  durationText,
  endsDialog,
  listText,
  oldestFirst,
  panelIntro,
  previewText,
  relationText,
  removedText,
  reportText,
  seamTags,
  sweepText,
  syncText,
  updatedText,
  waitTone,
  withTeam,
} from '../../ui/shared/format';

const NOW = Date.parse('2026-12-14T10:00:00.000Z');

describe('format', () => {
  it('writes ages in minutes, hours, then days', () => {
    expect(ageText('2026-12-14T09:58:00.000Z', NOW)).toBe('2m');
    expect(ageText('2026-12-13T09:00:00.000Z', NOW)).toBe('25h');
    expect(ageText('2026-12-09T10:00:00.000Z', NOW)).toBe('5d');
    expect(ageText(null, NOW)).toBe('unknown');
  });

  it('writes ask states', () => {
    expect(askText(null, NOW)).toBe('Not asked');
    expect(askText({ status: 'open', createdAt: '2026-12-14T07:00:00.000Z' }, NOW)).toBe(
      'Asked 3h ago',
    );
    expect(askText({ status: 'stale', createdAt: '2026-12-10T10:00:00.000Z' }, NOW)).toBe(
      'No reply for 4d',
    );
    expect(askText({ status: 'answered', createdAt: '2026-12-10T10:00:00.000Z' }, NOW)).toBe(
      'Answered',
    );
  });

  it('tags unowned and unknown-status seams', () => {
    expect(seamTags({ unowned: true, statusKnown: true })).toEqual(['Unowned']);
    expect(seamTags({ unowned: false, statusKnown: false })).toEqual(['Status unknown']);
    expect(seamTags({ unowned: false, statusKnown: true })).toEqual([]);
  });

  it('ends the ask dialog when the comment already went out', () => {
    expect(endsDialog(NOT_RECORDED)).toBe(true);
    expect(endsDialog('Pick someone from the list.')).toBe(false);
  });
  it('never claims the graph sees all links when the counts differ', () => {
    expect(coverageText(null)).toBe('');
    expect(coverageText({ graph: 7, jira: 9, truncated: false })).toBe(
      'Graph sees 7 of 9 cross-team links',
    );
    expect(coverageText({ graph: 3, jira: 3, truncated: false })).toBe(
      'Graph sees all 3 cross-team links',
    );
    expect(coverageText({ graph: 4, jira: 2, truncated: false })).toBe(
      'Graph sees 4 cross-team links',
    );
    expect(coverageText({ graph: 5, jira: 100, truncated: true })).toBe(
      'Graph sees 5 of at least 100 cross-team links',
    );
  });

  // Live: a fresh ask read "Asked 0m ago".
  it('says an ask from the last minute was asked just now', () => {
    const fresh = { status: 'open' as const, createdAt: '2026-12-14T09:59:30.000Z' };
    expect(askText(fresh, NOW)).toBe('Asked just now');
    expect(askButton(fresh, NOW)).toEqual({ label: 'Asked just now', disabled: true });
  });

  it('disables Ask for a day after an ask', () => {
    expect(askButton(null, NOW)).toEqual({ label: 'Ask', disabled: false });
    expect(askButton({ status: 'open', createdAt: '2026-12-14T07:00:00.000Z' }, NOW)).toEqual({
      label: 'Asked 3h ago',
      disabled: true,
    });
    expect(askButton({ status: 'stale', createdAt: '2026-12-12T10:00:00.000Z' }, NOW)).toEqual({
      label: 'Ask',
      disabled: false,
    });
  });

  it('says how fresh the page is', () => {
    expect(updatedText('2026-12-14T09:59:40.000Z', NOW)).toBe('updated just now');
    expect(updatedText('2026-12-14T09:57:00.000Z', NOW)).toBe('updated 3m ago');
  });

  it('describes each relation from our side', () => {
    const s = { mineKey: 'APP-1', theirsKey: 'API-2' };
    expect(relationText({ ...s, kind: 'blocked_by' })).toBe('Blocks our APP-1');
    expect(relationText({ ...s, kind: 'blocking' })).toBe('Blocks their API-2');
    expect(relationText({ ...s, kind: 'our_epic_their_child' })).toBe('Child of our epic APP-1');
    expect(relationText({ ...s, kind: 'their_epic_our_child' })).toBe('Parent of our APP-1');
  });

  it('names the suggested contact when there is one', () => {
    expect(contactText({ accountId: 'a', name: 'Alana', reason: 'Assigned to API-39' })).toBe(
      'Ask Alana · Assigned to API-39',
    );
    expect(
      contactText({
        accountId: null,
        name: null,
        reason: 'No assignee. Pick someone from Team Echo.',
      }),
    ).toBe('No assignee. Pick someone from Team Echo.');
  });

  it('previews the comment the way Jira will show it', () => {
    expect(previewText('Alana', 'Line one\nLine two')).toBe(
      'Hi @Alana,\nLine one\nLine two\n(sent with Seams)',
    );
    expect(previewText('Alana', '')).toBe('Hi @Alana,\n(sent with Seams)');
  });

  it('colors a wait by its age', () => {
    expect(waitTone(null, NOW)).toBe('neutral');
    expect(waitTone('2026-12-13T10:00:00.000Z', NOW)).toBe('neutral');
    expect(waitTone('2026-12-12T10:00:00.000Z', NOW)).toBe('amber');
    expect(waitTone('2026-12-09T10:00:00.000Z', NOW)).toBe('amber');
    expect(waitTone('2026-12-08T10:00:00.000Z', NOW)).toBe('red');
  });

  it('writes durations', () => {
    expect(durationText(30 * 60_000)).toBe('30m');
    expect(durationText(5 * 3_600_000)).toBe('5h');
    expect(durationText(3 * 86_400_000)).toBe('3d');
  });
  it('lists the oldest wait first, unknown waits last', () => {
    const rows = [
      { id: 'b', since: '2026-12-12T00:00:00.000Z' },
      { id: 'x', since: null },
      { id: 'a', since: '2026-12-01T00:00:00.000Z' },
    ];
    expect(oldestFirst(rows).map((r) => r.id)).toEqual(['a', 'b', 'x']);
  });

  it('narrows the lists to the team picked on the map', () => {
    const rows = [
      { id: 1, otherTeam: { id: 'echo' } },
      { id: 2, otherTeam: { id: 'orbit' } },
    ];
    expect(withTeam(rows, null).map((r) => r.id)).toEqual([1, 2]);
    expect(withTeam(rows, 'orbit').map((r) => r.id)).toEqual([2]);
  });

  it('opens the panel with who owns the item, and why Ask is missing', () => {
    const team = { id: 't', name: 'Team Pulse' };
    const weWait = [{ weWait: true }] as never[];
    expect(
      panelIntro({ issueKey: 'APP-1', team: null, canAsk: false, seams: [], state: 'no_team' }),
    ).toBe(
      'No team owns APP-1 in the Teamwork Graph yet, so Seams has nothing to show. Set its Team field to see its cross-team dependencies.',
    );
    expect(
      panelIntro({ issueKey: 'APP-1', team, canAsk: true, seams: [], state: 'no_seams' }),
    ).toBe('No cross-team dependencies.');
    expect(panelIntro({ issueKey: 'APP-1', team, canAsk: true, seams: weWait, state: 'ok' })).toBe(
      'Owned by Team Pulse.',
    );
    expect(panelIntro({ issueKey: 'APP-1', team, canAsk: false, seams: weWait, state: 'ok' })).toBe(
      'Owned by Team Pulse. Join Team Pulse to ask other teams from here.',
    );
    expect(
      panelIntro({
        issueKey: 'APP-1',
        team,
        canAsk: false,
        seams: weWait,
        state: 'ok',
        teamsKnown: false,
      }),
    ).toBe('Owned by Team Pulse.');
  });

  // Plan 2 final ruling: say so when Remove demo left a reused key's project alone.
  it('says what Remove demo did', () => {
    expect(removedText({ projectKey: 'SEAM', asks: 1, trashed: true })).toBe(
      'The demo is removed: project SEAM is in the Jira trash, 1 ask deleted.',
    );
    expect(removedText({ projectKey: 'SEAMA', asks: 0, trashed: false })).toBe(
      "The demo is removed, 0 asks deleted. Project SEAMA was left alone: it is no longer the demo's project.",
    );
  });

  it('words the personal data report', () => {
    const done = {
      finishedAt: '2026-12-11T10:00:00.000Z',
      attemptedAt: '2026-12-11T10:00:00.000Z',
      reported: 4,
      closed: 1,
      failedStatus: null,
      cycle: null,
    };
    expect(reportText(null, NOW)).toBe(
      'Seams reports the people it stores to Atlassian once a week. The first report has not run yet.',
    );
    expect(reportText(done, NOW)).toBe(
      'Personal data last reported to Atlassian 3d ago: 4 accounts, 1 closed and erased.',
    );
    expect(reportText({ ...done, reported: 1, closed: 0, failedStatus: 400 }, NOW)).toBe(
      'Personal data last reported to Atlassian 3d ago: 1 account, 0 closed and erased. Atlassian refused one request (400); the next report sends it again.',
    );
    expect(
      reportText(
        { ...done, finishedAt: null, cycle: { startedAt: done.attemptedAt, after: 'x' } },
        NOW,
      ),
    ).toBe(
      'Personal data report in progress: 4 accounts reported so far. The next run does the rest.',
    );
  });
  it('writes the admin page lines', () => {
    expect(listText(['A'])).toBe('A');
    expect(listText(['A', 'B', 'C'])).toBe('A, B and C');
    expect(demoText({ phase: 'none', projectKey: null, done: 0, total: 57, teams: [] })).toBe(
      'No demo loaded.',
    );
    expect(
      demoText({ phase: 'loading', projectKey: 'SEAM', done: 20, total: 57, teams: ['A', 'B'] }),
    ).toBe('Loading the demo into SEAM: 20 of 57 steps.');
    expect(
      demoText({
        phase: 'ready',
        projectKey: 'SEAM',
        done: 57,
        total: 57,
        teams: ['Team Echo', 'Team Pulse'],
      }),
    ).toBe('Demo loaded in project SEAM, across Team Echo and Team Pulse.');
    expect(syncText(null)).toBe('');
    expect(syncText({ seen: 2, total: 6 })).toBe(
      'The Teamwork Graph shows 2 of 6 demo links between teams so far. New links take a few minutes to arrive.',
    );
    expect(syncText({ seen: 6, total: 6 })).toBe(
      'The Teamwork Graph shows all 6 demo links between teams. Open Seams to see them.',
    );
    expect(sweepText(null, NOW)).toBe('No ask check has run yet.');
    const at = '2026-12-14T09:55:00.000Z';
    expect(
      sweepText(
        { checked: 4, changed: 1, failed: 0, deleted: 0, complete: true, finishedAt: at },
        NOW,
      ),
    ).toBe('Last check 5m ago: 4 asks checked, 1 changed.');
    // Live: "1 asks checked".
    expect(
      sweepText(
        { checked: 1, changed: 0, failed: 1, deleted: 0, complete: true, finishedAt: at },
        NOW,
      ),
    ).toBe('Last check 5m ago: 1 ask checked, 0 changed, 1 could not be read.');
    expect(
      sweepText(
        { checked: 9, changed: 0, failed: 2, deleted: 0, complete: false, finishedAt: at },
        NOW,
      ),
    ).toBe(
      'Last check 5m ago: 9 asks checked, 0 changed, 2 could not be read. The hourly check does the rest.',
    );
  });
});

describe('askNotice', () => {
  it('says only you can be asked when the other team has no one else', () => {
    expect(askNotice([{ accountId: 'me', name: 'You', self: true }], 'Platform')).toBe(
      'No one else is in Platform. Send the ask to yourself to try Seams out.',
    );
  });

  it('says nothing when someone else can be asked', () => {
    expect(
      askNotice(
        [
          { accountId: 'a', name: 'Alana' },
          { accountId: 'me', name: 'You', self: true },
        ],
        'Platform',
      ),
    ).toBeNull();
  });
});
