import { describe, expect, it } from 'vitest';
import { timeZoneFrom } from '../../src/handlers/context';
import { adminCalls, pageCalls, panelCalls } from '../../src/handlers/resolvers';
import { GENERIC_ERROR } from '../../src/handlers/respond';
import { ADMINS_ONLY, PICK_TEAM } from '../../src/services/errors';
import { CLOUD, ME, makeFakes, PULSE } from '../fakes';

const ctx = { accountId: ME };

describe('page resolver', () => {
  it('reads the caller from the context, never the payload', async () => {
    const f = makeFakes();
    const calls = pageCalls(() => f.deps);
    const reply = await calls.getPage?.({ payload: { accountId: 'someone-else' }, context: ctx });
    expect(reply).toMatchObject({ ok: true, data: { team: PULSE } });
  });

  it('refuses a malformed team id and a missing caller', async () => {
    const f = makeFakes();
    const calls = pageCalls(() => f.deps);
    expect(
      await calls.askDraft?.({
        payload: { teamId: 'x" OR 1', seamId: 'blocked_by:A-1:B-2' },
        context: ctx,
      }),
    ).toEqual({ ok: false, error: PICK_TEAM });
    expect(await calls.getPage?.({ payload: {}, context: {} })).toMatchObject({ ok: false });
  });

  it('hides unexpected errors behind a safe message', async () => {
    const f = makeFakes();
    f.deps.graph.teamsOf = async () => {
      throw new Error('secret detail');
    };
    const reply = await pageCalls(() => f.deps).getPage?.({ payload: {}, context: ctx });
    expect(reply).toEqual({ ok: false, error: GENERIC_ERROR });
  });

  // Plan 2 review minor 3: a demo step can fail after some writes, so never say nothing changed.
  it('says only that it could not finish, never that nothing changed', () => {
    expect(GENERIC_ERROR).toBe('Seams could not finish this. Try again.');
  });
});

describe('timeZoneFrom', () => {
  it('keeps a real IANA zone and reads anything else as UTC', () => {
    expect(timeZoneFrom('Asia/Ho_Chi_Minh')).toBe('Asia/Ho_Chi_Minh');
    expect(timeZoneFrom('Mars/Olympus')).toBe('UTC');
    expect(timeZoneFrom(7)).toBe('UTC');
    expect(timeZoneFrom('x'.repeat(80))).toBe('UTC');
  });
});

describe('panel resolver', () => {
  it('reads the work item from the trusted context, never the payload', async () => {
    const f = makeFakes();
    const calls = panelCalls(() => f.deps);
    const context = {
      accountId: ME,
      cloudId: CLOUD,
      extension: { issue: { id: '10038', key: 'APP-38' } },
    };
    expect(await calls.getPanel?.({ payload: { issueKey: 'EVIL-1' }, context })).toMatchObject({
      ok: true,
      data: { issueKey: 'APP-38', state: 'no_team' },
    });
    expect(await calls.getPanel?.({ payload: {}, context: { accountId: ME } })).toEqual({
      ok: false,
      error: 'Open Seams from a work item.',
    });
    expect(typeof calls.askDraft).toBe('function');
    expect(typeof calls.sendAsk).toBe('function');
  });
});

describe('admin resolver', () => {
  it('refuses someone who is not a Jira admin before doing anything', async () => {
    const f = makeFakes();
    f.demo.admin = false;
    const calls = adminCalls(() => f.deps);
    expect(await calls.startDemo?.({ payload: {}, context: ctx })).toEqual({
      ok: false,
      error: ADMINS_ONLY,
    });
    expect(f.demo.calls).toEqual([]);
  });

  it('reads the admin view and saves settings for an admin', async () => {
    const f = makeFakes();
    const calls = adminCalls(() => f.deps);
    expect(await calls.getAdmin?.({ payload: {}, context: ctx })).toMatchObject({
      ok: true,
      data: { settings: { staleDays: 3 } },
    });
    expect(await calls.saveSettings?.({ payload: { staleDays: 4 }, context: ctx })).toEqual({
      ok: true,
      data: { staleDays: 4 },
    });
  });
});
