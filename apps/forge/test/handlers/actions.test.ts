import { describe, expect, it } from 'vitest';
import {
  ACTION_FAILED,
  actionCaller,
  actionHandlers,
  actionInput,
  NO_CALLER,
} from '../../src/handlers/actions';
import { ME, makeFakes } from '../fakes';

const ROVO_CONTEXT = { cloudId: 'cloud', moduleKey: 'waiting-on-others' };

describe('action handlers', () => {
  it('reads the inputs from the payload and ignores the platform context in it', () => {
    expect(actionInput({ team: 'Pulse', context: ROVO_CONTEXT })).toEqual({ team: 'Pulse' });
    expect(actionInput('nonsense')).toEqual({});
  });

  it('finds the asking user in the function context first', () => {
    expect(actionCaller({}, { principal: { accountId: ME } })).toEqual({ accountId: ME });
    expect(actionCaller({ context: { accountId: 'acc-x' } }, {})).toEqual({ accountId: 'acc-x' });
    expect(actionCaller({}, {})).toBeNull();
  });

  it('answers with the seams for the asking user', async () => {
    const f = makeFakes();
    const answer = (await actionHandlers(() => f.deps).waitingOnOthers(
      { context: ROVO_CONTEXT },
      { principal: { accountId: ME } },
    )) as { team: string };
    expect(answer.team).toBe('Team Pulse');
    expect(f.logs).toContainEqual(
      expect.objectContaining({
        message: 'action done',
        data: expect.objectContaining({ action: 'waiting-on-others' }),
      }),
    );
  });

  it('passes a refusal through and hides anything else', async () => {
    const f = makeFakes();
    const actions = actionHandlers(() => f.deps);
    await expect(actions.othersWaitingOnUs({}, {})).rejects.toThrow(NO_CALLER);
    f.deps.graph.teamsOf = async () => {
      throw new Error('secret detail');
    };
    await expect(actions.othersWaitingOnUs({}, { principal: { accountId: ME } })).rejects.toThrow(
      ACTION_FAILED,
    );
  });
});
