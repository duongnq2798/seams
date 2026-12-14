import { describe, expect, it } from 'vitest';
import { adminView, checkAsksNow, requireAdmin, saveSettings } from '../../src/services/admin';
import { DEMO_TOTAL } from '../../src/services/demo';
import { ADMINS_ONLY, BAD_DAYS } from '../../src/services/errors';
import { makeFakes, NOW } from '../fakes';

describe('admin', () => {
  it('shows the demo, the settings and the last check', async () => {
    const f = makeFakes();
    expect(await adminView(f.deps)).toEqual({
      demo: { phase: 'none', projectKey: null, done: 0, total: DEMO_TOTAL, teams: [] },
      settings: { staleDays: 3 },
      lastSweep: null,
      privacy: null,
    });
  });

  it('shows the last personal data report', async () => {
    const f = makeFakes();
    f.state.lastReport = {
      finishedAt: NOW,
      attemptedAt: NOW,
      reported: 4,
      closed: 1,
      failedStatus: null,
      cycle: null,
    };
    expect((await adminView(f.deps)).privacy).toEqual(f.state.lastReport);
  });

  it('saves a whole number of days from 1 to 30 and refuses the rest', async () => {
    const f = makeFakes();
    expect(await saveSettings({ staleDays: 7 }, f.deps)).toEqual({ staleDays: 7 });
    expect(f.state.settings).toEqual({ staleDays: 7 });
    for (const bad of [0, 31, 2.5, '5', null]) {
      await expect(saveSettings({ staleDays: bad }, f.deps)).rejects.toThrow(BAD_DAYS);
    }
    expect(f.state.settings).toEqual({ staleDays: 7 });
  });

  it('checks asks now and keeps the record', async () => {
    const f = makeFakes();
    expect(await checkAsksNow(f.deps)).toMatchObject({
      checked: 0,
      complete: true,
      finishedAt: NOW,
    });
    expect(f.state.lastSweep).toMatchObject({ checked: 0, finishedAt: NOW });
  });

  it('lets only Jira admins in', async () => {
    const f = makeFakes();
    await expect(requireAdmin(f.deps)).resolves.toBeUndefined();
    f.demo.admin = false;
    await expect(requireAdmin(f.deps)).rejects.toThrow(ADMINS_ONLY);
  });
});
