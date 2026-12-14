import type { Deps } from '../ports';
import { adminView, checkAsksNow, requireAdmin, saveSettings } from '../services/admin';
import { askDraft, sendAsk } from '../services/asks';
import { demoSync, removeDemo, startDemo, stepDemo } from '../services/demo';
import { loadPage, loadPanel } from '../services/page';
import {
  accountIdFrom,
  callerOf,
  field,
  issueOf,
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
type Caller = <T>(
  what: string,
  run: (c: Call, d: Deps) => Promise<T>,
) => (c: Call) => Promise<unknown>;

const callerFor =
  (makeDeps: () => Deps): Caller =>
  (what, run) =>
  (c) => {
    const deps = makeDeps();
    return respond(deps.log, what, () => run(c, deps));
  };

/** Ask from the page or the panel: the same checks either way. */
function askCalls(call: Caller): Definitions {
  return {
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

export function pageCalls(makeDeps: () => Deps): Definitions {
  const call = callerFor(makeDeps);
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
    ...askCalls(call),
  };
}

export function panelCalls(makeDeps: () => Deps): Definitions {
  const call = callerFor(makeDeps);
  return {
    getPanel: call('panel read', (c, d) =>
      loadPanel({ accountId: callerOf(c.context), ...issueOf(c.context) }, d),
    ),
    ...askCalls(call),
  };
}

/** The admin page: every call checks the caller and their Jira admin permission first. */
export function adminCalls(makeDeps: () => Deps): Definitions {
  const call = callerFor(makeDeps);
  const admin = <T>(what: string, run: (c: Call, d: Deps) => Promise<T>) =>
    call(what, async (c, d) => {
      callerOf(c.context);
      await requireAdmin(d);
      return run(c, d);
    });
  return {
    getAdmin: admin('admin read', (_c, d) => adminView(d)),
    startDemo: admin('demo start', (c, d) => startDemo({ accountId: callerOf(c.context) }, d)),
    stepDemo: admin('demo step', (_c, d) => stepDemo(d)),
    removeDemo: admin('demo remove', (_c, d) => removeDemo(d)),
    demoSync: admin('demo sync', (_c, d) => demoSync(d)),
    saveSettings: admin('settings save', (c, d) =>
      saveSettings({ staleDays: field(c.payload, 'staleDays') }, d),
    ),
    checkAsksNow: admin('ask check', (_c, d) => checkAsksNow(d)),
  };
}
