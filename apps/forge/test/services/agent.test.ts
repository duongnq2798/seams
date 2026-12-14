import type { TeamRef } from '@seams/core';
import { describe, expect, it } from 'vitest';
import { AGENT_MAX, agentSeams, chooseTeam, matchTeam, waitWords } from '../../src/services/agent';
import { BUSY, didYouMean, NO_TEAMS, notYourTeam, whichTeam } from '../../src/services/errors';
import { loadPage, pageKey } from '../../src/services/page';
import { ECHO, facts, ME, makeFakes, PULSE, seamCells } from '../fakes';

const ORBIT: TeamRef = { id: '33242ffb-0000-4000-8000-000000000003', name: 'Team Orbit' };

function setup() {
  const f = makeFakes();
  f.graph.cypher.set('Q_BLOCKED_BY', {
    ok: true,
    rows: [seamCells('APP-40', 'API-41', ECHO), seamCells('APP-38', 'API-39', ECHO)],
    partial: false,
  });
  f.graph.cypher.set('Q_BLOCKING', {
    ok: true,
    rows: [seamCells('APP-50', 'API-51', ECHO)],
    partial: false,
  });
  f.items.facts.set(
    'APP-38',
    facts('APP-38', { linkEvents: [{ relatedKey: 'API-39', at: '2026-12-09T08:00:00.000Z' }] }),
  );
  f.items.facts.set(
    'APP-40',
    facts('APP-40', { linkEvents: [{ relatedKey: 'API-41', at: '2026-12-12T08:00:00.000Z' }] }),
  );
  f.items.facts.set('API-39', facts('API-39', { assigneeAccountId: 'acc-alana' }));
  f.items.facts.set('API-41', facts('API-41'));
  f.items.facts.set('APP-50', facts('APP-50'));
  f.items.facts.set('API-51', facts('API-51'));
  f.users.profiles.set('acc-alana', { accountId: 'acc-alana', name: 'Alana', human: true });
  return f;
}

describe('chooseTeam', () => {
  const teams = [ECHO, ORBIT, PULSE];

  // Plan 2 review minor 7: "Legal" must not answer for "Legal Ops" without asking.
  it('asks back when a name only partly matches one team', () => {
    const legalOps = { id: 'team-legal-ops', name: 'Legal Ops' };
    const teams = [PULSE, legalOps];
    expect(() => chooseTeam(teams, 'Legal')).toThrow(didYouMean(legalOps, teams));
    expect(chooseTeam(teams, 'legal  ops')).toEqual(legalOps);
    expect(didYouMean(legalOps, teams)).toBe(
      'Did you mean Legal Ops? Your teams: Team Pulse and Legal Ops.',
    );
  });

  it('matches a team name loosely, and takes the only team without asking', () => {
    expect(matchTeam(teams, '  pulse ')).toEqual([PULSE]);
    expect(matchTeam(teams, 'Team  Orbit')).toEqual([ORBIT]);
    expect(chooseTeam(teams, 'echo')).toEqual(ECHO);
    expect(chooseTeam([PULSE])).toEqual(PULSE);
  });

  it('asks which team instead of guessing', () => {
    expect(() => chooseTeam(teams)).toThrow(whichTeam(teams));
    expect(whichTeam(teams)).toBe('Which team? Your teams: Team Echo, Team Orbit and Team Pulse.');
    expect(() => chooseTeam(teams, 'Payments')).toThrow(notYourTeam('Payments', teams));
    expect(notYourTeam('Payments', teams)).toBe(
      'You are not in a team called "Payments". Your teams: Team Echo, Team Orbit and Team Pulse.',
    );
    expect(() => chooseTeam(teams, 'team')).toThrow(whichTeam(teams));
    expect(() => chooseTeam([])).toThrow(NO_TEAMS);
  });
});

describe('agentSeams', () => {
  it('lists what we wait on, oldest first, with who to ask', async () => {
    const answer = await agentSeams({ accountId: ME, weWait: true }, setup().deps);
    expect(answer).toMatchObject({
      team: 'Team Pulse',
      direction: 'we wait on other teams',
      total: 2,
      fromCache: false,
      demo: false,
    });
    expect(answer.seams.map((s) => s.ourItem)).toEqual(['APP-38', 'APP-40']);
    expect(answer.seams[0]).toMatchObject({
      theirItem: 'API-39',
      otherTeam: 'Team Echo',
      relation: 'APP-38 is blocked by API-39',
      waitingOn: 'API-39',
      waitingSince: '2026-12-09T08:00:00.000Z',
      waitingFor: '5 days',
      assigned: true,
      suggestedContact: 'Alana',
      lastAsk: null,
    });
  });

  // Live: the agent said "Waiting for 0 days" for demo waits of a few minutes.
  it('words short waits in minutes and hours, not as 0 days', () => {
    expect(waitWords(4 * 60_000)).toBe('4 minutes');
    expect(waitWords(60_000)).toBe('1 minute');
    expect(waitWords(30_000)).toBe('under a minute');
    expect(waitWords(3 * 3_600_000)).toBe('3 hours');
    expect(waitWords(50 * 3_600_000)).toBe('2 days');
  });

  it('lists what other teams wait on from us', async () => {
    const answer = await agentSeams({ accountId: ME, weWait: false }, setup().deps);
    expect(answer.direction).toBe('other teams wait on us');
    expect(answer.seams.map((s) => s.relation)).toEqual(['APP-50 blocks API-51']);
  });

  it('answers from the last saved view when the graph is busy, and says so', async () => {
    const f = setup();
    await loadPage({ accountId: ME, teamId: PULSE.id, refresh: true }, f.deps);
    const busy = { ok: false as const, kind: 'throttled' as const, message: 'busy' };
    for (const name of [
      'Q_BLOCKED_BY',
      'Q_BLOCKING',
      'Q_OUR_EPIC_THEIR_CHILD',
      'Q_THEIR_EPIC_OUR_CHILD',
    ] as const) {
      f.graph.cypher.set(name, busy);
    }
    const saved = f.state.pages.get(pageKey(ME, PULSE.id)) as { builtAt: string };
    f.state.pages.set(pageKey(ME, PULSE.id), { ...saved, builtAt: '2026-12-10T10:00:00.000Z' });
    const answer = await agentSeams({ accountId: ME, weWait: true }, f.deps);
    expect(answer.fromCache).toBe(true);
    expect(answer.total).toBe(2);
    expect(answer.notes.join(' ')).toContain('last saved view');
    f.state.pages.clear();
    await expect(agentSeams({ accountId: ME, weWait: true }, f.deps)).rejects.toThrow(BUSY);
  });

  it(`shows at most ${AGENT_MAX} seams and says how many more there are`, async () => {
    const f = makeFakes();
    f.graph.cypher.set('Q_BLOCKED_BY', {
      ok: true,
      rows: Array.from({ length: 30 }, (_, i) => seamCells(`APP-${i + 1}`, `API-${i + 1}`, ECHO)),
      partial: false,
    });
    const answer = await agentSeams({ accountId: ME, weWait: true }, f.deps);
    expect(answer.total).toBe(30);
    expect(answer.seams).toHaveLength(AGENT_MAX);
    expect(answer.notes).toContain(
      `Showing the ${AGENT_MAX} oldest of 30. Open Seams for the rest.`,
    );
  });

  it('says when the items are demo data', async () => {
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
    expect((await agentSeams({ accountId: ME, weWait: true }, f.deps)).demo).toBe(true);
  });
});
