import { randomUUID } from 'node:crypto';
import type { Deps } from '../ports';
import { KEYS, keyLookup } from '../queries/registry';
import { JiraDemo } from './demo';
import { ensureSchema, forgeSql } from './forge-sql';
import { GraphClient } from './graph';
import { forgeJiraAs } from './jira';
import { JiraWorkItems } from './jira-items';
import { JiraComments, JiraUsers } from './jira-people';
import { forgeKeyValue, KvsState } from './kvs';
import { consoleLog, currentAppId, forgeGraph } from './platform';
import { forgePrivacy } from './privacy';
import { SqlAskStore } from './sql';

/** The production wiring, built per invocation (the app id comes from the invocation). */
export function forgeDeps(): Deps {
  return {
    log: consoleLog,
    clock: { now: () => new Date().toISOString() },
    newId: () => randomUUID(),
    graph: new GraphClient(forgeGraph, keyLookup(KEYS, currentAppId())),
    items: new JiraWorkItems(forgeJiraAs),
    comments: new JiraComments(forgeJiraAs),
    users: new JiraUsers(forgeJiraAs),
    asks: new SqlAskStore(forgeSql, ensureSchema),
    state: new KvsState(forgeKeyValue),
    demo: new JiraDemo(forgeJiraAs),
    privacy: forgePrivacy,
  };
}
