import { describe, expect, it } from 'vitest';
import {
  crossTeamLinks,
  DEMO_ISSUES,
  DEMO_KEYS,
  DEMO_LINKS,
  slotTeam,
} from '../../src/domain/demo-data';
import { readDemoState } from '../../src/domain/demo-state';

const byRef = new Map(DEMO_ISSUES.map((i) => [i.ref, i]));

describe('demo dataset', () => {
  it('has 24 work items with unique refs, parents that are epics, and links that exist', () => {
    expect(DEMO_ISSUES).toHaveLength(24);
    expect(byRef.size).toBe(24);
    for (const issue of DEMO_ISSUES) {
      if (issue.parent) expect(byRef.get(issue.parent)?.type).toBe('Epic');
    }
    for (const link of DEMO_LINKS) {
      expect(byRef.has(link.blocker) && byRef.has(link.blocked)).toBe(true);
    }
  });

  it('has 8 links, 6 of them between teams when there are four teams', () => {
    expect(DEMO_LINKS).toHaveLength(8);
    expect(crossTeamLinks(4)).toHaveLength(6);
    expect(crossTeamLinks(3)).toHaveLength(6);
    expect(crossTeamLinks(2)).toHaveLength(4);
  });

  it('leaves exactly the two items that block our team unassigned', () => {
    const unassigned = DEMO_ISSUES.filter((i) => i.unassigned).map((i) => i.ref);
    expect(unassigned).toEqual(['B1', 'C3']);
    for (const ref of unassigned) {
      const blocked = DEMO_LINKS.find((l) => l.blocker === ref)?.blocked;
      expect(byRef.get(blocked ?? '')?.slot).toBe(0);
    }
  });

  it('has two epics with children owned by other teams', () => {
    const epics = DEMO_ISSUES.filter((i) => i.type === 'Epic');
    expect(epics.map((e) => e.ref)).toEqual(['A1', 'D1']);
    for (const epic of epics) {
      const children = DEMO_ISSUES.filter((i) => i.parent === epic.ref);
      expect(children.some((c) => c.slot !== epic.slot)).toBe(true);
    }
  });

  it('wraps team slots when there are fewer than four teams', () => {
    expect([0, 1, 2, 3].map((slot) => slotTeam(['x', 'y'], slot))).toEqual(['x', 'y', 'x', 'y']);
    expect(DEMO_KEYS[0]).toBe('SEAM');
  });
});

describe('readDemoState', () => {
  const good = {
    projectKey: 'SEAM',
    stage: 'teams',
    progress: 3,
    teams: [
      { id: 't1', name: 'Team Echo' },
      { id: 't2', name: 'Team Pulse' },
    ],
    fieldId: 'customfield_10001',
    leadAccountId: 'acc-me',
    keys: { A1: 'SEAM-1' },
    startedAt: '2026-12-14T10:00:00.000Z',
    finishedAt: null,
  };

  it('reads a stored state and refuses anything that does not fit', () => {
    expect(readDemoState(good)).toEqual(good);
    expect(readDemoState(undefined)).toBeNull();
    expect(readDemoState({ ...good, stage: 'dancing' })).toBeNull();
    expect(readDemoState({ ...good, progress: -1 })).toBeNull();
    expect(readDemoState({ ...good, teams: [good.teams[0]] })).toBeNull();
    expect(readDemoState({ ...good, keys: { A1: 7 } })).toBeNull();
  });
});
