import { describe, expect, it } from 'vitest';
import { timeZoneFrom } from '../../src/handlers/context';
import { pageCalls } from '../../src/handlers/resolvers';
import { GENERIC_ERROR } from '../../src/handlers/respond';
import { PICK_TEAM } from '../../src/services/errors';
import { ME, makeFakes, PULSE } from '../fakes';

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
});

describe('timeZoneFrom', () => {
  it('keeps a real IANA zone and reads anything else as UTC', () => {
    expect(timeZoneFrom('Asia/Ho_Chi_Minh')).toBe('Asia/Ho_Chi_Minh');
    expect(timeZoneFrom('Mars/Olympus')).toBe('UTC');
    expect(timeZoneFrom(7)).toBe('UTC');
    expect(timeZoneFrom('x'.repeat(80))).toBe('UTC');
  });
});
