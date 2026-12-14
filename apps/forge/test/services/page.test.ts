import { describe, expect, it } from 'vitest';
import {
  BUSY,
  FLAWED_ROWS,
  NOT_READY,
  NOT_REGISTERED,
  PAGED_OUT,
  SOME_QUERIES_FAILED,
  STATUS_UNKNOWN,
  TEAMS_CUT,
  TEAMS_UNREAD,
} from '../../src/services/errors';
import { loadPage, loadPanel, pageKey, pathOf } from '../../src/services/page';
import { CLOUD, ECHO, facts, ME, makeFakes, NOW, ownerCells, PULSE, seamCells } from '../fakes';

function withOneSeam() {
  const f = makeFakes();
  f.graph.cypher.set('Q_BLOCKED_BY', {
    ok: true,
    rows: [seamCells('APP-38', 'API-39')],
    partial: false,
  });
  f.items.facts.set('APP-38', facts('APP-38'));
  f.items.facts.set('API-39', facts('API-39', { assigneeAccountId: 'acc-alana' }));
  f.users.profiles.set('acc-alana', { accountId: 'acc-alana', name: 'Alana', human: true });
  f.items.links = { pairs: new Set(['API-39|APP-38']), truncated: false };
  return f;
}

describe('loadPage', () => {
  it('builds seams with contact, path, pairs and coverage', async () => {
    const f = withOneSeam();
    const page = await loadPage({ accountId: ME }, f.deps);
    expect(page.state).toBe('ok');
    expect(page.team).toEqual(PULSE);
    expect(page.seams).toHaveLength(1);
    expect(page.seams[0]).toMatchObject({
      id: 'blocked_by:APP-38:API-39',
      contact: { accountId: 'acc-alana', name: 'Alana', reason: 'Assigned to API-39' },
      ask: null,
      path: ['Team Echo', 'API-39', 'blocks', 'APP-38', 'Team Pulse'],
    });
    expect(page.pairs[0]).toMatchObject({ team: ECHO, weWait: 1, theyWait: 0 });
    expect(page.coverage).toEqual({ graph: 1, jira: 1, truncated: false });
    expect(f.graph.calls.map((c) => c.ari)).toContain(`ari:cloud:identity::team/${PULSE.id}`);
  });

  it('answers no_team without seam queries', async () => {
    const f = makeFakes();
    f.graph.teams = { ok: true, rows: [], partial: false };
    const page = await loadPage({ accountId: ME }, f.deps);
    expect(page.state).toBe('no_team');
    expect(f.graph.calls).toEqual([]);
  });

  it('uses the remembered team, saves a chosen one and serves the cache', async () => {
    const f = withOneSeam();
    f.graph.teams = { ok: true, rows: [ECHO, PULSE], partial: false };
    f.state.lastTeam.set(ME, PULSE.id);
    expect((await loadPage({ accountId: ME }, f.deps)).team).toEqual(PULSE);
    await loadPage({ accountId: ME, teamId: ECHO.id }, f.deps);
    expect(f.state.lastTeam.get(ME)).toBe(ECHO.id);
    const calls = f.graph.calls.length;
    await loadPage({ accountId: ME, teamId: ECHO.id }, f.deps);
    expect(f.graph.calls.length).toBe(calls);
    await loadPage({ accountId: ME, teamId: ECHO.id, refresh: true }, f.deps);
    expect(f.graph.calls.length).toBeGreaterThan(calls);
    expect(f.state.pages.has(pageKey(ME, ECHO.id))).toBe(true);
  });

  it('turns not_registered into the setup message', async () => {
    const f = makeFakes();
    for (const name of [
      'Q_BLOCKED_BY',
      'Q_BLOCKING',
      'Q_OUR_EPIC_THEIR_CHILD',
      'Q_THEIR_EPIC_OUR_CHILD',
    ] as const) {
      f.graph.cypher.set(name, { ok: false, kind: 'not_registered', message: 'x' });
    }
    await expect(loadPage({ accountId: ME }, f.deps)).rejects.toThrow(NOT_REGISTERED);
  });

  it('explains not_ready and throttled when every seam query fails that way', async () => {
    for (const [kind, message] of [
      ['not_ready', NOT_READY],
      ['throttled', BUSY],
    ] as const) {
      const f = makeFakes();
      for (const name of [
        'Q_BLOCKED_BY',
        'Q_BLOCKING',
        'Q_OUR_EPIC_THEIR_CHILD',
        'Q_THEIR_EPIC_OUR_CHILD',
      ] as const) {
        f.graph.cypher.set(name, { ok: false, kind, message: 'x' });
      }
      await expect(loadPage({ accountId: ME }, f.deps)).rejects.toThrow(message);
    }
  });

  it('shows what loaded when one query fails, and says so', async () => {
    const f = withOneSeam();
    f.graph.cypher.set('Q_BLOCKING', { ok: false, kind: 'error', message: 'x' });
    const page = await loadPage({ accountId: ME }, f.deps);
    expect(page.state).toBe('partial');
    expect(page.seams).toHaveLength(1);
    expect(page.notes).toContain(SOME_QUERIES_FAILED);
  });

  it('marks a paged-out query as partial', async () => {
    const f = withOneSeam();
    f.graph.cypher.set('Q_BLOCKED_BY', {
      ok: true,
      rows: [seamCells('APP-38', 'API-39')],
      partial: true,
      pagedOut: true,
    });
    const page = await loadPage({ accountId: ME }, f.deps);
    expect(page.state).toBe('partial');
    expect(page.notes).toContain(PAGED_OUT);
  });

  it('says some rows came with errors, not that more rows exist', async () => {
    const f = withOneSeam();
    f.graph.cypher.set('Q_BLOCKED_BY', { ok: true, rows: [], partial: true });
    const page = await loadPage({ accountId: ME }, f.deps);
    expect(page.state).toBe('partial');
    expect(page.notes).toContain(FLAWED_ROWS);
    expect(page.notes).not.toContain(PAGED_OUT);
  });

  it('keeps seams when Jira facts fail', async () => {
    const f = withOneSeam();
    f.items.factsError = new Error('jira down');
    const page = await loadPage({ accountId: ME }, f.deps);
    expect(page.seams[0]?.statusKnown).toBe(false);
    expect(page.notes).toContain(STATUS_UNKNOWN);
  });

  it('says graph_empty when Jira has cross-team links the graph does not show', async () => {
    const f = makeFakes();
    f.items.links = { pairs: new Set(['API-1|APP-1']), truncated: false };
    expect((await loadPage({ accountId: ME }, f.deps)).state).toBe('graph_empty');
    const g = makeFakes();
    expect((await loadPage({ accountId: ME }, g.deps)).state).toBe('no_seams');
  });

  it('joins the latest ask for a seam', async () => {
    const f = withOneSeam();
    f.asks.rows.push({
      id: 'a1',
      createdAt: '2026-12-13T10:00:00.000Z',
      askerAccountId: ME,
      myTeamId: PULSE.id,
      otherTeamId: ECHO.id,
      kind: 'blocked_by',
      myIssueKey: 'APP-38',
      theirIssueKey: 'API-39',
      recipientAccountId: 'acc-alana',
      commentId: 'c1',
      status: 'open',
      answeredAt: null,
      resolvedAt: null,
      isDemo: false,
    });
    const page = await loadPage({ accountId: ME }, f.deps);
    expect(page.seams[0]?.ask).toEqual({ status: 'open', createdAt: '2026-12-13T10:00:00.000Z' });
    expect(page.builtAt).toBe(NOW);
  });

  it('still answers when the cache write fails, and never caches a partial page', async () => {
    const f = withOneSeam();
    f.state.saveError = new Error('storage down');
    expect((await loadPage({ accountId: ME }, f.deps)).state).toBe('ok');
    expect(f.logs.some((l) => l.message === 'page cache write failed')).toBe(true);

    const g = withOneSeam();
    g.items.factsError = new Error('jira down');
    expect((await loadPage({ accountId: ME }, g.deps)).state).toBe('partial');
    expect(g.state.pages.size).toBe(0);
  });

  it('lists the ask history newest first', async () => {
    const f = withOneSeam();
    const base = {
      askerAccountId: ME,
      myTeamId: PULSE.id,
      otherTeamId: ECHO.id,
      kind: 'blocked_by' as const,
      myIssueKey: 'APP-38',
      theirIssueKey: 'API-39',
      recipientAccountId: 'acc-alana',
      commentId: 'c1',
      resolvedAt: null,
      isDemo: false,
    };
    f.asks.rows.push(
      {
        ...base,
        id: 'old',
        createdAt: '2026-12-10T10:00:00.000Z',
        status: 'answered',
        answeredAt: '2026-12-10T12:00:00.000Z',
      },
      {
        ...base,
        id: 'new',
        createdAt: '2026-12-13T10:00:00.000Z',
        status: 'open',
        answeredAt: null,
      },
    );
    const page = await loadPage({ accountId: ME }, f.deps);
    expect(page.history.map((h) => h.status)).toEqual(['open', 'answered']);
    expect(page.history[1]).toEqual({
      otherTeamId: ECHO.id,
      myIssueKey: 'APP-38',
      theirIssueKey: 'API-39',
      status: 'answered',
      createdAt: '2026-12-10T10:00:00.000Z',
      answeredAt: '2026-12-10T12:00:00.000Z',
    });
  });
});

describe('loadPage honesty notes', () => {
  it('notes unknown status when Jira leaves an issue out', async () => {
    const f = withOneSeam();
    f.items.facts.delete('API-39');
    const page = await loadPage({ accountId: ME }, f.deps);
    expect(page.seams[0]?.statusKnown).toBe(false);
    expect(page.notes).toContain(STATUS_UNKNOWN);
  });

  it('skips shared-member contacts when that query was cut', async () => {
    const f = withOneSeam();
    f.items.facts.set('API-39', facts('API-39'));
    const shared = {
      u: { ari: 'ari:user', type: 'AtlassianUser', data: { accountId: 'acc-zed' } },
      t2: { ari: `ari:cloud:identity::team/${ECHO.id}`, type: 'AtlassianTeam', data: {} },
    };
    f.users.profiles.set('acc-zed', { accountId: 'acc-zed', name: 'Zed', human: true });
    f.graph.cypher.set('Q_SHARED_MEMBERS', { ok: true, rows: [shared], partial: false });
    expect(
      (await loadPage({ accountId: ME, refresh: true }, f.deps)).seams[0]?.contact?.accountId,
    ).toBe('acc-zed');
    f.graph.cypher.set('Q_SHARED_MEMBERS', { ok: true, rows: [shared], partial: true });
    expect(
      (await loadPage({ accountId: ME, refresh: true }, f.deps)).seams[0]?.contact?.accountId,
    ).toBeNull();
  });

  it('notes a cut team list', async () => {
    const f = withOneSeam();
    f.graph.teams = { ok: true, rows: [PULSE], partial: true };
    expect((await loadPage({ accountId: ME }, f.deps)).notes).toContain(TEAMS_CUT);
  });
});

describe('pathOf', () => {
  it('writes the graph path for each kind', () => {
    const base = { mineKey: 'APP-1', theirsKey: 'API-2', otherTeam: ECHO };
    expect(pathOf({ ...base, kind: 'blocking' }, PULSE)).toEqual([
      'Team Pulse',
      'APP-1',
      'blocks',
      'API-2',
      'Team Echo',
    ]);
    expect(pathOf({ ...base, kind: 'our_epic_their_child' }, PULSE)).toEqual([
      'Team Pulse',
      'APP-1',
      'parent of',
      'API-2',
      'Team Echo',
    ]);
    expect(pathOf({ ...base, kind: 'their_epic_our_child' }, PULSE)).toEqual([
      'Team Echo',
      'API-2',
      'parent of',
      'APP-1',
      'Team Pulse',
    ]);
  });
});

describe('loadPanel', () => {
  const where = { accountId: ME, cloudId: CLOUD, issueId: '10038', issueKey: 'APP-38' };

  it('loads the panel for one item, with Ask only for members of the owning team', async () => {
    const f = withOneSeam();
    f.graph.cypher.set('Q_ITEM_TEAMS', { ok: true, rows: [ownerCells(PULSE)], partial: false });
    const panel = await loadPanel(where, f.deps);
    expect(panel).toMatchObject({ issueKey: 'APP-38', team: PULSE, canAsk: true, state: 'ok' });
    expect(panel.seams.map((s) => s.id)).toEqual(['blocked_by:APP-38:API-39']);
    expect(f.graph.calls[0]).toEqual({
      name: 'Q_ITEM_TEAMS',
      ari: `ari:cloud:jira:${CLOUD}:issue/10038`,
    });

    const outsider = withOneSeam();
    outsider.graph.cypher.set('Q_ITEM_TEAMS', {
      ok: true,
      rows: [ownerCells(PULSE)],
      partial: false,
    });
    outsider.graph.teams = { ok: true, rows: [ECHO], partial: false };
    expect(await loadPanel(where, outsider.deps)).toMatchObject({
      team: PULSE,
      canAsk: false,
      state: 'ok',
    });
  });

  // Plan 2 review minor 5: a failed team read must not tell a member to join their own team.
  it('hides Ask with a note when the viewer’s teams cannot be read', async () => {
    const f = withOneSeam();
    f.graph.cypher.set('Q_ITEM_TEAMS', { ok: true, rows: [ownerCells(PULSE)], partial: false });
    f.graph.teams = { ok: false, kind: 'error', message: 'down' };
    const panel = await loadPanel(where, f.deps);
    expect(panel).toMatchObject({ team: PULSE, canAsk: false, teamsKnown: false });
    expect(panel.notes).toContain(TEAMS_UNREAD);
    f.graph.teams = { ok: true, rows: [PULSE], partial: false };
    expect(await loadPanel(where, f.deps)).toMatchObject({ canAsk: true, teamsKnown: true });
  });

  it('says when the item has no team, or no seams', async () => {
    const f = withOneSeam();
    expect((await loadPanel(where, f.deps)).state).toBe('no_team');
    f.graph.cypher.set('Q_ITEM_TEAMS', { ok: true, rows: [ownerCells(PULSE)], partial: false });
    expect((await loadPanel({ ...where, issueKey: 'APP-99' }, f.deps)).state).toBe('no_seams');
  });
});
