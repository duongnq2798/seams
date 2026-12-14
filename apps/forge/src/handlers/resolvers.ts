import type { Deps } from '../ports';
import { askDraft, sendAsk } from '../services/asks';
import { loadPage } from '../services/page';
import {
  accountIdFrom,
  callerOf,
  field,
  optionalTeamId,
  seamIdFrom,
  teamIdFrom,
  timeZoneFrom,
} from './context';
import { respond } from './respond';

/** A resolver call as Forge passes it: the browser's payload and the trusted context. */
export interface Call {
  payload: unknown;
  context: unknown;
}

type Definitions = Record<string, (call: Call) => Promise<unknown>>;

export function pageCalls(makeDeps: () => Deps): Definitions {
  const call =
    <T>(what: string, run: (c: Call, d: Deps) => Promise<T>) =>
    (c: Call) => {
      const deps = makeDeps();
      return respond(deps.log, what, () => run(c, deps));
    };
  return {
    getPage: call('page read', (c, d) =>
      loadPage(
        {
          accountId: callerOf(c.context),
          teamId: optionalTeamId(field(c.payload, 'teamId')),
          refresh: field(c.payload, 'refresh') === true,
        },
        d,
      ),
    ),
    askDraft: call('ask draft', (c, d) =>
      askDraft(
        {
          accountId: callerOf(c.context),
          teamId: teamIdFrom(field(c.payload, 'teamId')),
          seamId: seamIdFrom(field(c.payload, 'seamId')),
          timeZone: timeZoneFrom(field(c.payload, 'timeZone')),
        },
        d,
      ),
    ),
    sendAsk: call('ask send', (c, d) =>
      sendAsk(
        {
          accountId: callerOf(c.context),
          teamId: teamIdFrom(field(c.payload, 'teamId')),
          seamId: seamIdFrom(field(c.payload, 'seamId')),
          recipientAccountId: accountIdFrom(field(c.payload, 'recipientAccountId')),
          message: String(field(c.payload, 'message') ?? ''),
        },
        d,
      ),
    ),
  };
}
