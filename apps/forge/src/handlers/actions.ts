import type { Deps } from '../ports';
import { agentSeams } from '../services/agent';
import { errorName, isConsentRequest, UserError } from '../services/errors';

export const ACTION_FAILED =
  'Seams could not answer. Try again; if it keeps failing, a Jira admin can check the app logs.';
export const NO_CALLER = 'Seams could not tell who is asking.';

const obj = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

/** The action's inputs sit at the top level of the payload; the platform adds `context` there. */
export function actionInput(payload: unknown): Record<string, unknown> {
  const { context: _context, ...inputs } = obj(payload);
  return inputs;
}

/** The asking user: Forge passes them in the function context; Rovo may also put them in the payload. */
export function actionCaller(payload: unknown, context: unknown): { accountId: string } | null {
  const ctx = obj(context);
  const candidates = [
    obj(ctx.principal).accountId,
    ctx.accountId,
    obj(obj(payload).context).accountId,
  ];
  const accountId = candidates.find((c): c is string => typeof c === 'string' && c.length > 0);
  return accountId ? { accountId } : null;
}

const teamInput = (inputs: Record<string, unknown>): string | undefined =>
  typeof inputs.team === 'string' && inputs.team.trim() ? inputs.team.slice(0, 100) : undefined;

type Action = (payload: unknown, context?: unknown) => Promise<unknown>;

/** The Rovo actions. A refusal reaches the agent as its message; anything else is logged by name. */
export function actionHandlers(
  makeDeps: () => Deps,
): Record<'waitingOnOthers' | 'othersWaitingOnUs', Action> {
  const run =
    (what: string, weWait: boolean): Action =>
    async (payload, context) => {
      const deps = makeDeps();
      try {
        const caller = actionCaller(payload, context);
        if (!caller) throw new UserError(NO_CALLER);
        const answer = await agentSeams(
          { accountId: caller.accountId, team: teamInput(actionInput(payload)), weWait },
          deps,
        );
        deps.log.info('action done', { action: what, seams: answer.seams.length });
        return answer;
      } catch (error) {
        if (error instanceof UserError) throw new Error(error.message);
        if (isConsentRequest(error)) throw error;
        deps.log.warn(`${what} failed`, { error: errorName(error) });
        throw new Error(ACTION_FAILED);
      }
    };
  return {
    waitingOnOthers: run('waiting-on-others', true),
    othersWaitingOnUs: run('others-waiting-on-us', false),
  };
}
