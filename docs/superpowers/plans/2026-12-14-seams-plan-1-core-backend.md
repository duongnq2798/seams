# Seams Plan 1: core, backend and a first working page

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Jira global page where a team lead picks a team, sees live cross-team seams from Teamwork Graph persisted Cypher queries with coverage and contact suggestions, and sends a tracked ask, verified live on the dev site.

**Architecture:** npm workspaces like Earshot. `packages/core` holds pure seam, contact and ask-state logic. `apps/forge` holds ports, Forge adapters (graph, Jira REST, SQL, KV), services, resolvers, an hourly ask check, and a plain Custom UI page that Plan 2 restyles. Graph reads run as the viewer; the hourly check uses Jira REST as the app.

**Tech Stack:** TypeScript 7, vitest 5, Biome 2, Node 24, Forge (`@forge/api` 8.5.0, `@forge/resolver`, `@forge/sql`, `@forge/kvs`, `@forge/bridge`), React 18 + Vite for Custom UI.

**Spec:** `docs/superpowers/specs/2026-12-14-seams-design.md` (spike facts: `docs/spike/2026-12-14-teamwork-graph-spike.md`).

**Plan series:** Plan 1 (this): core, backend, first page, live check. Plan 2: premium UI and seam map, issue panel, admin page with demo seeder and "Check asks now", Rovo agent. Plan 3: personal data reporting, PRIVACY.md, production, Marketplace copy app, JUDGES.md, video, Devpost.

## Global Constraints

- Every committed file is English. Never commit site hostnames, cloud ids, account ids, team ids from a real site, emails other than `@example.com`, the builder's name or the Windows user path. Proof files are masked.
- Node `>=24`; Forge runtime `nodejs24.x`; `@forge/api` `8.5.0`; `@forge/cli` `15.1.0`.
- Runs on Atlassian: no `permissions.external`, no remotes, no web triggers.
- Graph reads run as the viewer (`api.asUser().requestTeamworkGraph`). The ask comment is posted as the viewer. The hourly check runs as the app and uses Jira REST only.
- No write happens without a click.
- Every GraphQL operation is named `seams_<operation>` (operation part at least 4 characters).
- Cypher: no `COUNT`, no undirected relationships, `first` at most 25.
- App text is English. Times are ISO 8601 UTC strings.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Forge CLI: put the nvm Node 24.22.2 folder first on `PATH` (the machine's handoff note has the exact path) and run `npx forge` from `apps/forge`.

## Spec alignment notes

The spec was updated on 14 Dec before this plan: ask times are ISO text, the access check uses cross-team links (not any issue), answered asks are rechecked so they can become resolved, scopes drop `read:graph:project:jira` and use `manage:jira-configuration` (Plan 2, demo project only).

## Review Focus

1. A seam type returns more than 100 rows (4 pages of 25): the page must say the list is cut, never cut silently. Test: Task 9 "marks a paged-out query as partial".
2. The viewer cannot see one of the two issues in Jira (bulk fetch leaves it out): the seam stays, marked status unknown, and nothing crashes. Tests: Task 2 "keeps a seam whose facts are missing", Task 9 "keeps seams when Jira facts fail".
3. The viewer belongs to no team: the page says so and runs no seam queries. Test: Task 9 "answers no_team without seam queries".
4. Send is pressed twice, or in two tabs: the second ask within 24 hours is refused before any comment is posted. Test: Task 10 "refuses a second ask within 24 hours".
5. A query key was registered for an older Cypher text: it is treated as not registered and the page says so plainly. Tests: Task 4 "ignores a key whose hash is stale", Task 9 "turns not_registered into the setup message".

---

### Task 1: Workspace scaffold and ask-state logic

**Files:**
- Create: `package.json`, `tsconfig.base.json`, `tsconfig.json`, `vitest.config.ts`, `biome.json`, `.gitattributes`, `LICENSE`, `.github/workflows/ci.yml`
- Create: `packages/core/package.json`, `packages/core/tsconfig.json`, `packages/core/src/index.ts`, `packages/core/src/types.ts`, `packages/core/src/responses.ts`
- Test: `packages/core/test/responses.test.ts`

**Interfaces:**
- Produces (from `@seams/core`): types `SeamKind`, `WE_WAIT_KINDS`, `TeamRef`, `GraphSeamRow`, `LinkEvent`, `ItemFacts`, `Seam`, `AskStatus`, `AskRecord`, `PairSummary`, `WaitedItemState`, `AskUpdate`; functions `nextAskState(ask, item, nowIso, staleAfterMs): AskUpdate`, `medianResponseMs(asks, nowIso, windowDays = 90): number | null`, `recentlyAsked(asks, myIssueKey, theirIssueKey, nowIso, withinMs = DAY_MS): AskRecord | null`, `minusDays(iso, days): string`, const `DAY_MS`.

- [ ] **Step 1: Create the root files**

`package.json`:
```json
{
  "name": "seams",
  "private": true,
  "type": "module",
  "workspaces": ["packages/*", "apps/*"],
  "engines": { "node": ">=24" },
  "scripts": {
    "build": "tsc -b",
    "lint": "biome check .",
    "format": "biome check --write .",
    "test": "vitest run",
    "check": "npm run lint && npm run build && npm run test"
  },
  "devDependencies": {
    "@biomejs/biome": "^2.6.8",
    "@forge/cli": "15.1.0",
    "@types/node": "^24.19.2",
    "typescript": "^7.0.2",
    "vitest": "^5.1.0"
  }
}
```

`tsconfig.base.json`:
```json
{
  "compilerOptions": {
    "target": "ES2023",
    "lib": ["ES2023"],
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "verbatimModuleSyntax": true,
    "isolatedModules": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "composite": true,
    "skipLibCheck": true,
    "types": ["node"]
  }
}
```

`tsconfig.json`:
```json
{ "include": [], "references": [{ "path": "packages/core" }] }
```

`vitest.config.ts`:
```ts
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const src = (name: string) =>
  fileURLToPath(new URL(`./packages/${name}/src/index.ts`, import.meta.url));

export default defineConfig({
  resolve: { alias: [{ find: /^@seams\/core$/, replacement: src('core') }] },
  test: {
    include: ['packages/*/test/**/*.test.ts', 'apps/*/test/**/*.test.ts'],
    passWithNoTests: true,
  },
});
```

`biome.json`:
```json
{
  "$schema": "https://biomejs.dev/schemas/2.6.11/schema.json",
  "vcs": { "enabled": true, "clientKind": "git", "useIgnoreFile": true },
  "files": { "includes": ["**", "!.claude", "!apps/forge/static/page"] },
  "formatter": { "enabled": true, "indentStyle": "space", "indentWidth": 2, "lineWidth": 100 },
  "javascript": { "formatter": { "quoteStyle": "single", "semicolons": "always" } },
  "markdown": { "formatter": { "enabled": false } },
  "linter": { "enabled": true, "rules": { "preset": "recommended" } }
}
```

`.gitattributes`:
```
* text=auto eol=lf
```

`LICENSE`: the standard MIT text with the line `Copyright (c) 2026 Seams contributors`.

`.github/workflows/ci.yml`:
```yaml
name: ci
on:
  push:
  pull_request:
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      - run: npm run check
```

Append `apps/forge/static/page/` to `.gitignore`.

- [ ] **Step 2: Create the core package shell**

`packages/core/package.json`:
```json
{
  "name": "@seams/core",
  "version": "0.1.0",
  "description": "Seams core: cross-team seams, contact suggestions and ask states.",
  "license": "MIT",
  "type": "module",
  "exports": { ".": { "types": "./dist/index.d.ts", "default": "./dist/index.js" } },
  "files": ["dist"],
  "engines": { "node": ">=24" }
}
```

`packages/core/tsconfig.json`:
```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": { "rootDir": "src", "outDir": "dist" },
  "include": ["src"]
}
```

`packages/core/src/types.ts`:
```ts
export type SeamKind = 'blocked_by' | 'blocking' | 'our_epic_their_child' | 'their_epic_our_child';

/** Kinds where the viewer's team waits on the other team. */
export const WE_WAIT_KINDS: readonly SeamKind[] = ['blocked_by', 'our_epic_their_child'];

/** A team; `id` is the team UUID (the last part of its ARI). */
export interface TeamRef {
  id: string;
  name: string;
}

/** One graph row turned into a candidate seam. `mine` is owned by the viewer's team. */
export interface GraphSeamRow {
  kind: SeamKind;
  mineKey: string;
  theirsKey: string;
  otherTeam: TeamRef;
}

/** A link or parent added to an issue, from its changelog. */
export interface LinkEvent {
  relatedKey: string;
  at: string;
}

/** What Jira REST says about one work item. */
export interface ItemFacts {
  key: string;
  done: boolean;
  assigneeAccountId: string | null;
  createdAt: string;
  linkEvents: LinkEvent[];
}

export interface Seam {
  /** `${kind}:${mineKey}:${theirsKey}` */
  id: string;
  kind: SeamKind;
  weWait: boolean;
  mineKey: string;
  theirsKey: string;
  otherTeam: TeamRef;
  /** The item someone is waiting on: theirs when we wait, ours when they wait. */
  waitingOnKey: string;
  waitingOnAssignee: string | null;
  /** True only when Jira facts are known and the waited-on item has no assignee. */
  unowned: boolean;
  /** When the wait started; null when Jira facts could not be read. */
  since: string | null;
  statusKnown: boolean;
}

export type AskStatus = 'open' | 'answered' | 'resolved' | 'stale';

export interface AskRecord {
  id: string;
  createdAt: string;
  askerAccountId: string;
  myTeamId: string;
  otherTeamId: string;
  kind: SeamKind;
  myIssueKey: string;
  theirIssueKey: string;
  recipientAccountId: string | null;
  commentId: string;
  status: AskStatus;
  answeredAt: string | null;
  resolvedAt: string | null;
  isDemo: boolean;
}

export interface PairSummary {
  team: TeamRef;
  weWait: number;
  theyWait: number;
  /** Oldest `since` among the pair's seams; null when none is known. */
  oldestSince: string | null;
  unowned: number;
  medianResponseMs: number | null;
}

/** The waited-on item as the hourly check reads it. */
export interface WaitedItemState {
  exists: boolean;
  done: boolean;
  /** The link or parent that made the seam is still there. */
  stillLinked: boolean;
  comments: { authorAccountId: string; createdAt: string }[];
  changes: { field: 'status' | 'assignee'; at: string }[];
}

export interface AskUpdate {
  status: AskStatus;
  answeredAt: string | null;
  resolvedAt: string | null;
}
```

`packages/core/src/index.ts`:
```ts
export * from './responses.js';
export * from './types.js';
```

- [ ] **Step 3: Write the failing tests**

`packages/core/test/responses.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import {
  type AskRecord,
  DAY_MS,
  medianResponseMs,
  minusDays,
  nextAskState,
  recentlyAsked,
  type WaitedItemState,
} from '../src/index';

const ask = (over: Partial<AskRecord> = {}): AskRecord => ({
  id: 'a1',
  createdAt: '2026-12-10T10:00:00.000Z',
  askerAccountId: 'lead',
  myTeamId: 'team-a',
  otherTeamId: 'team-b',
  kind: 'blocked_by',
  myIssueKey: 'APP-1',
  theirIssueKey: 'API-9',
  recipientAccountId: 'dev',
  commentId: 'c1',
  status: 'open',
  answeredAt: null,
  resolvedAt: null,
  isDemo: false,
  ...over,
});

const item = (over: Partial<WaitedItemState> = {}): WaitedItemState => ({
  exists: true,
  done: false,
  stillLinked: true,
  comments: [],
  changes: [],
  ...over,
});

const NOW = '2026-12-11T10:00:00.000Z';
const STALE = 3 * DAY_MS;

describe('nextAskState', () => {
  it('stays open when nothing happened and the ask is young', () => {
    expect(nextAskState(ask(), item(), NOW, STALE)).toEqual({
      status: 'open',
      answeredAt: null,
      resolvedAt: null,
    });
  });

  it('turns stale after the threshold', () => {
    expect(nextAskState(ask(), item(), '2026-12-14T10:00:01.000Z', STALE).status).toBe('stale');
  });

  it('ignores comments by the asker and comments before the ask', () => {
    const comments = [
      { authorAccountId: 'lead', createdAt: '2026-12-10T11:00:00.000Z' },
      { authorAccountId: 'dev', createdAt: '2026-12-09T11:00:00.000Z' },
    ];
    expect(nextAskState(ask(), item({ comments }), NOW, STALE).status).toBe('open');
  });

  it('answers with the earliest qualifying comment or change', () => {
    const next = nextAskState(
      ask(),
      item({
        comments: [{ authorAccountId: 'dev', createdAt: '2026-12-10T15:00:00.000Z' }],
        changes: [{ field: 'assignee', at: '2026-12-10T12:00:00.000Z' }],
      }),
      NOW,
      STALE,
    );
    expect(next).toEqual({
      status: 'answered',
      answeredAt: '2026-12-10T12:00:00.000Z',
      resolvedAt: null,
    });
  });

  it('lets a stale ask become answered', () => {
    const next = nextAskState(
      ask({ status: 'stale' }),
      item({ comments: [{ authorAccountId: 'dev', createdAt: '2026-12-15T09:00:00.000Z' }] }),
      '2026-12-15T10:00:00.000Z',
      STALE,
    );
    expect(next.status).toBe('answered');
  });

  it('resolves when the item is done, gone or unlinked, keeping answeredAt', () => {
    const answered = ask({ status: 'answered', answeredAt: '2026-12-10T12:00:00.000Z' });
    expect(nextAskState(answered, item({ done: true }), NOW, STALE)).toEqual({
      status: 'resolved',
      answeredAt: '2026-12-10T12:00:00.000Z',
      resolvedAt: NOW,
    });
    expect(nextAskState(ask(), item({ exists: false }), NOW, STALE).status).toBe('resolved');
    expect(nextAskState(ask(), item({ stillLinked: false }), NOW, STALE).status).toBe('resolved');
  });
});

describe('medianResponseMs', () => {
  const answered = (hours: number, createdAt = '2026-12-01T00:00:00.000Z') =>
    ask({
      createdAt,
      status: 'answered',
      answeredAt: new Date(Date.parse(createdAt) + hours * 3_600_000).toISOString(),
    });

  it('needs at least two answered asks', () => {
    expect(medianResponseMs([answered(5), ask()], NOW)).toBeNull();
  });

  it('takes the middle value, or the mean of the two middle values', () => {
    expect(medianResponseMs([answered(1), answered(9), answered(4)], NOW)).toBe(4 * 3_600_000);
    expect(medianResponseMs([answered(2), answered(4)], NOW)).toBe(3 * 3_600_000);
  });

  it('ignores asks answered before the window', () => {
    const old = answered(1, '2026-08-01T00:00:00.000Z');
    expect(medianResponseMs([old, answered(4), answered(6)], NOW)).toBe(5 * 3_600_000);
  });
});

describe('recentlyAsked', () => {
  it('returns the newest ask for the pair within 24 hours', () => {
    const asks = [
      ask({ id: 'old', createdAt: '2026-12-11T01:00:00.000Z' }),
      ask({ id: 'new', createdAt: '2026-12-11T08:00:00.000Z' }),
      ask({ id: 'other', myIssueKey: 'APP-2', createdAt: '2026-12-11T09:00:00.000Z' }),
    ];
    expect(recentlyAsked(asks, 'APP-1', 'API-9', NOW)?.id).toBe('new');
  });

  it('returns null for asks older than 24 hours', () => {
    expect(recentlyAsked([ask({ createdAt: '2026-12-10T09:59:59.000Z' })], 'APP-1', 'API-9', NOW)).toBeNull();
  });
});

describe('minusDays', () => {
  it('subtracts whole days', () => {
    expect(minusDays(NOW, 2)).toBe('2026-12-09T10:00:00.000Z');
  });
});
```

- [ ] **Step 4: Install and run the tests to see them fail**

Run: `npm install && npx vitest run packages/core`
Expected: FAIL, `responses.js` cannot be resolved (the module does not exist yet).

- [ ] **Step 5: Implement `packages/core/src/responses.ts`**

```ts
import type { AskRecord, AskUpdate, WaitedItemState } from './types.js';

export const DAY_MS = 86_400_000;

export const minusDays = (iso: string, days: number): string =>
  new Date(Date.parse(iso) - days * DAY_MS).toISOString();

function firstAnswer(ask: AskRecord, item: WaitedItemState): string | null {
  const times = [
    ...item.comments
      .filter((c) => c.authorAccountId !== ask.askerAccountId && c.createdAt > ask.createdAt)
      .map((c) => c.createdAt),
    ...item.changes.filter((c) => c.at > ask.createdAt).map((c) => c.at),
  ].sort();
  return times[0] ?? null;
}

/** The next state of an ask from what its waited-on item shows now (spec section 8). */
export function nextAskState(
  ask: AskRecord,
  item: WaitedItemState,
  nowIso: string,
  staleAfterMs: number,
): AskUpdate {
  const answeredAt = ask.answeredAt ?? firstAnswer(ask, item);
  if (!item.exists || item.done || !item.stillLinked) {
    return { status: 'resolved', answeredAt, resolvedAt: ask.resolvedAt ?? nowIso };
  }
  if (answeredAt) return { status: 'answered', answeredAt, resolvedAt: null };
  const age = Date.parse(nowIso) - Date.parse(ask.createdAt);
  return { status: age > staleAfterMs ? 'stale' : 'open', answeredAt: null, resolvedAt: null };
}

/** Median of answeredAt - createdAt over asks answered in the window; null below two. */
export function medianResponseMs(
  asks: readonly AskRecord[],
  nowIso: string,
  windowDays = 90,
): number | null {
  const from = minusDays(nowIso, windowDays);
  const spans = asks
    .filter((a): a is AskRecord & { answeredAt: string } => !!a.answeredAt && a.answeredAt >= from)
    .map((a) => Date.parse(a.answeredAt) - Date.parse(a.createdAt))
    .sort((x, y) => x - y);
  if (spans.length < 2) return null;
  const mid = Math.floor(spans.length / 2);
  return spans.length % 2 === 1
    ? (spans[mid] as number)
    : Math.round(((spans[mid - 1] as number) + (spans[mid] as number)) / 2);
}

/** The newest ask for this pair of items made within `withinMs`, or null. */
export function recentlyAsked(
  asks: readonly AskRecord[],
  myIssueKey: string,
  theirIssueKey: string,
  nowIso: string,
  withinMs = DAY_MS,
): AskRecord | null {
  const from = new Date(Date.parse(nowIso) - withinMs).toISOString();
  const hits = asks
    .filter((a) => a.myIssueKey === myIssueKey && a.theirIssueKey === theirIssueKey)
    .filter((a) => a.createdAt >= from)
    .sort((x, y) => y.createdAt.localeCompare(x.createdAt));
  return hits[0] ?? null;
}
```

- [ ] **Step 6: Run the checks**

Run: `npx vitest run packages/core && npm run lint && npm run build`
Expected: all responses tests PASS; lint and build clean (run `npm run format` first if Biome only reports formatting).

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat(core): workspace scaffold and ask state rules

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Seams and team pair summaries

**Files:**
- Create: `packages/core/src/seams.ts`
- Modify: `packages/core/src/index.ts`
- Test: `packages/core/test/seams.test.ts`

**Interfaces:**
- Consumes: types from Task 1, `medianResponseMs`.
- Produces: `seamId(row: Pick<GraphSeamRow, 'kind' | 'mineKey' | 'theirsKey'>): string`, `buildSeams(myTeamId: string, rows: readonly GraphSeamRow[], facts: ReadonlyMap<string, ItemFacts>): Seam[]` (oldest `since` first, null last, then id), `summarizePairs(seams: readonly Seam[], asks: readonly AskRecord[], nowIso: string): PairSummary[]`.

- [ ] **Step 1: Write the failing tests**

`packages/core/test/seams.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import {
  type AskRecord,
  buildSeams,
  type GraphSeamRow,
  type ItemFacts,
  summarizePairs,
} from '../src/index';

const ECHO = { id: 'team-echo', name: 'Team Echo' };
const ORBIT = { id: 'team-orbit', name: 'Team Orbit' };
const ME = 'team-pulse';

const row = (over: Partial<GraphSeamRow> = {}): GraphSeamRow => ({
  kind: 'blocked_by',
  mineKey: 'APP-38',
  theirsKey: 'API-39',
  otherTeam: ECHO,
  ...over,
});

const facts = (key: string, over: Partial<ItemFacts> = {}): ItemFacts => ({
  key,
  done: false,
  assigneeAccountId: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  linkEvents: [],
  ...over,
});

const map = (...items: ItemFacts[]) => new Map(items.map((i) => [i.key, i]));

describe('buildSeams', () => {
  it('builds a blocked_by seam from the link event time', () => {
    const [seam] = buildSeams(
      ME,
      [row()],
      map(
        facts('APP-38', { linkEvents: [{ relatedKey: 'API-39', at: '2026-12-09T08:00:00.000Z' }] }),
        facts('API-39', { assigneeAccountId: 'alana' }),
      ),
    );
    expect(seam).toEqual({
      id: 'blocked_by:APP-38:API-39',
      kind: 'blocked_by',
      weWait: true,
      mineKey: 'APP-38',
      theirsKey: 'API-39',
      otherTeam: ECHO,
      waitingOnKey: 'API-39',
      waitingOnAssignee: 'alana',
      unowned: false,
      since: '2026-12-09T08:00:00.000Z',
      statusKnown: true,
    });
  });

  it('waits on our item for blocking seams and marks it unowned without assignee', () => {
    const [seam] = buildSeams(
      ME,
      [row({ kind: 'blocking' })],
      map(facts('APP-38'), facts('API-39', { assigneeAccountId: 'alana' })),
    );
    expect(seam?.weWait).toBe(false);
    expect(seam?.waitingOnKey).toBe('APP-38');
    expect(seam?.unowned).toBe(true);
  });

  it('drops same-team rows, duplicates and done work', () => {
    const seams = buildSeams(
      ME,
      [
        row(),
        row(),
        row({ otherTeam: { id: ME, name: 'Team Pulse' } }),
        row({ mineKey: 'APP-40', theirsKey: 'API-41' }),
      ],
      map(facts('APP-38'), facts('API-39'), facts('APP-40'), facts('API-41', { done: true })),
    );
    expect(seams.map((s) => s.id)).toEqual(['blocked_by:APP-38:API-39']);
  });

  it('keeps a seam whose facts are missing, with status unknown', () => {
    const [seam] = buildSeams(ME, [row()], map(facts('APP-38')));
    expect(seam).toMatchObject({ statusKnown: false, since: null, unowned: false });
  });

  it('falls back to the later created date without link events', () => {
    const [seam] = buildSeams(
      ME,
      [row()],
      map(facts('APP-38'), facts('API-39', { createdAt: '2026-12-05T00:00:00.000Z' })),
    );
    expect(seam?.since).toBe('2026-12-05T00:00:00.000Z');
  });

  it('sorts oldest wait first and unknown waits last', () => {
    const seams = buildSeams(
      ME,
      [row({ mineKey: 'APP-1', theirsKey: 'API-1' }), row({ mineKey: 'APP-2', theirsKey: 'API-2' }), row({ mineKey: 'APP-3', theirsKey: 'API-3' })],
      map(
        facts('APP-1', { createdAt: '2026-12-08T00:00:00.000Z' }),
        facts('API-1'),
        facts('APP-2', { createdAt: '2026-12-03T00:00:00.000Z' }),
        facts('API-2'),
      ),
    );
    expect(seams.map((s) => s.mineKey)).toEqual(['APP-2', 'APP-1', 'APP-3']);
  });
});

describe('summarizePairs', () => {
  it('counts both directions per team with oldest wait, unowned and median', () => {
    const seams = buildSeams(
      ME,
      [
        row(),
        row({ kind: 'blocking', mineKey: 'APP-50', theirsKey: 'API-51' }),
        row({ mineKey: 'APP-60', theirsKey: 'ORB-1', otherTeam: ORBIT }),
      ],
      map(
        facts('APP-38', { createdAt: '2026-12-02T00:00:00.000Z' }),
        facts('API-39'),
        facts('APP-50', { assigneeAccountId: 'me' }),
        facts('API-51'),
        facts('APP-60', { createdAt: '2026-12-07T00:00:00.000Z' }),
        facts('ORB-1', { assigneeAccountId: 'x' }),
      ),
    );
    const answered = (id: string, hours: number): AskRecord => ({
      id,
      createdAt: '2026-12-08T00:00:00.000Z',
      askerAccountId: 'me',
      myTeamId: ME,
      otherTeamId: ECHO.id,
      kind: 'blocked_by',
      myIssueKey: 'APP-38',
      theirIssueKey: 'API-39',
      recipientAccountId: null,
      commentId: 'c',
      status: 'answered',
      answeredAt: new Date(Date.parse('2026-12-08T00:00:00.000Z') + hours * 3_600_000).toISOString(),
      resolvedAt: null,
      isDemo: false,
    });
    const pairs = summarizePairs(seams, [answered('a', 2), answered('b', 6)], '2026-12-10T00:00:00.000Z');
    expect(pairs).toEqual([
      {
        team: ECHO,
        weWait: 1,
        theyWait: 1,
        oldestSince: '2026-12-02T00:00:00.000Z',
        unowned: 1,
        medianResponseMs: 4 * 3_600_000,
      },
      {
        team: ORBIT,
        weWait: 1,
        theyWait: 0,
        oldestSince: '2026-12-07T00:00:00.000Z',
        unowned: 0,
        medianResponseMs: null,
      },
    ]);
  });
});
```

- [ ] **Step 2: Run to see them fail**

Run: `npx vitest run packages/core/test/seams.test.ts`
Expected: FAIL, `buildSeams` is not exported.

- [ ] **Step 3: Implement `packages/core/src/seams.ts`**

```ts
import { medianResponseMs } from './responses.js';
import {
  type AskRecord,
  type GraphSeamRow,
  type ItemFacts,
  type PairSummary,
  type Seam,
  WE_WAIT_KINDS,
} from './types.js';

export const seamId = (row: Pick<GraphSeamRow, 'kind' | 'mineKey' | 'theirsKey'>): string =>
  `${row.kind}:${row.mineKey}:${row.theirsKey}`;

const later = (a: string, b: string) => (a > b ? a : b);

function sinceOf(row: GraphSeamRow, mine?: ItemFacts, theirs?: ItemFacts): string | null {
  if (!mine || !theirs) return null;
  const events = [
    ...mine.linkEvents.filter((e) => e.relatedKey === row.theirsKey),
    ...theirs.linkEvents.filter((e) => e.relatedKey === row.mineKey),
  ].map((e) => e.at);
  if (events.length > 0) return events.reduce(later);
  return later(mine.createdAt, theirs.createdAt);
}

const bySince = (a: Seam, b: Seam) => {
  if (a.since !== b.since) {
    if (a.since === null) return 1;
    if (b.since === null) return -1;
    return a.since.localeCompare(b.since);
  }
  return a.id.localeCompare(b.id);
};

/** Turns graph rows plus Jira facts into open seams (spec section 4). */
export function buildSeams(
  myTeamId: string,
  rows: readonly GraphSeamRow[],
  facts: ReadonlyMap<string, ItemFacts>,
): Seam[] {
  const out = new Map<string, Seam>();
  for (const row of rows) {
    if (row.otherTeam.id === myTeamId || row.mineKey === row.theirsKey) continue;
    const id = seamId(row);
    if (out.has(id)) continue;
    const mine = facts.get(row.mineKey);
    const theirs = facts.get(row.theirsKey);
    if (mine?.done || theirs?.done) continue;
    const weWait = WE_WAIT_KINDS.includes(row.kind);
    const waitingOn = weWait ? theirs : mine;
    const statusKnown = mine !== undefined && theirs !== undefined;
    out.set(id, {
      id,
      kind: row.kind,
      weWait,
      mineKey: row.mineKey,
      theirsKey: row.theirsKey,
      otherTeam: row.otherTeam,
      waitingOnKey: weWait ? row.theirsKey : row.mineKey,
      waitingOnAssignee: waitingOn?.assigneeAccountId ?? null,
      unowned: statusKnown && !waitingOn?.assigneeAccountId,
      since: sinceOf(row, mine, theirs),
      statusKnown,
    });
  }
  return [...out.values()].sort(bySince);
}

/** One summary per other team, oldest wait first (spec section 4). */
export function summarizePairs(
  seams: readonly Seam[],
  asks: readonly AskRecord[],
  nowIso: string,
): PairSummary[] {
  const byTeam = new Map<string, PairSummary>();
  for (const seam of seams) {
    const pair = byTeam.get(seam.otherTeam.id) ?? {
      team: seam.otherTeam,
      weWait: 0,
      theyWait: 0,
      oldestSince: null,
      unowned: 0,
      medianResponseMs: null,
    };
    if (seam.weWait) pair.weWait += 1;
    else pair.theyWait += 1;
    if (seam.unowned) pair.unowned += 1;
    if (seam.since && (pair.oldestSince === null || seam.since < pair.oldestSince)) {
      pair.oldestSince = seam.since;
    }
    byTeam.set(seam.otherTeam.id, pair);
  }
  for (const pair of byTeam.values()) {
    pair.medianResponseMs = medianResponseMs(
      asks.filter((a) => a.otherTeamId === pair.team.id),
      nowIso,
    );
  }
  return [...byTeam.values()].sort((a, b) => {
    if (a.oldestSince !== b.oldestSince) {
      if (a.oldestSince === null) return 1;
      if (b.oldestSince === null) return -1;
      return a.oldestSince.localeCompare(b.oldestSince);
    }
    return a.team.name.localeCompare(b.team.name);
  });
}
```

Add to `packages/core/src/index.ts`: `export * from './seams.js';`

- [ ] **Step 4: Run the tests**

Run: `npx vitest run packages/core && npm run lint && npm run build`
Expected: PASS, clean.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat(core): seams and team pair summaries

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Who to ask

**Files:**
- Create: `packages/core/src/contacts.ts`
- Modify: `packages/core/src/index.ts`
- Test: `packages/core/test/contacts.test.ts`

**Interfaces:**
- Consumes: `Seam`.
- Produces: `interface Contact { accountId: string | null; reason: string }`, `MAX_SHARED = 3`, `suggestContact(input: ContactInput): Contact` with `ContactInput { seam: Seam; myTeamName: string; viewerAccountId: string; sharedMemberIds: readonly string[]; isHuman: (accountId: string) => boolean }`.

- [ ] **Step 1: Write the failing tests**

`packages/core/test/contacts.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { type Seam, suggestContact } from '../src/index';

const seam = (assignee: string | null): Seam => ({
  id: 'blocked_by:APP-38:API-39',
  kind: 'blocked_by',
  weWait: true,
  mineKey: 'APP-38',
  theirsKey: 'API-39',
  otherTeam: { id: 'team-echo', name: 'Team Echo' },
  waitingOnKey: 'API-39',
  waitingOnAssignee: assignee,
  unowned: assignee === null,
  since: '2026-12-09T00:00:00.000Z',
  statusKnown: true,
});

const base = {
  myTeamName: 'Team Pulse',
  viewerAccountId: 'me',
  sharedMemberIds: [] as string[],
  isHuman: (id: string) => id !== 'bot',
};

describe('suggestContact', () => {
  it('suggests the assignee of the waited-on item', () => {
    expect(suggestContact({ ...base, seam: seam('alana') })).toEqual({
      accountId: 'alana',
      reason: 'Assigned to API-39',
    });
  });

  it('skips a bot or the viewer as assignee and falls back to a shared member', () => {
    expect(suggestContact({ ...base, seam: seam('bot'), sharedMemberIds: ['zed', 'me'] })).toEqual({
      accountId: 'zed',
      reason: 'In both Team Pulse and Team Echo',
    });
    expect(suggestContact({ ...base, seam: seam('me'), sharedMemberIds: ['zed'] }).accountId).toBe('zed');
  });

  it('ignores shared members when the teams share more than three people', () => {
    expect(
      suggestContact({ ...base, seam: seam(null), sharedMemberIds: ['a', 'b', 'c', 'd'] }),
    ).toEqual({ accountId: null, reason: 'No assignee. Pick someone from Team Echo.' });
  });

  it('gives no single person when nobody fits', () => {
    expect(suggestContact({ ...base, seam: seam(null), sharedMemberIds: ['me'] }).accountId).toBeNull();
  });
});
```

- [ ] **Step 2: Run to see them fail**

Run: `npx vitest run packages/core/test/contacts.test.ts`
Expected: FAIL, `suggestContact` is not exported.

- [ ] **Step 3: Implement `packages/core/src/contacts.ts`**

```ts
import type { Seam } from './types.js';

export interface Contact {
  accountId: string | null;
  reason: string;
}

export interface ContactInput {
  seam: Seam;
  myTeamName: string;
  viewerAccountId: string;
  /** People in both the viewer's team and the other team. */
  sharedMemberIds: readonly string[];
  isHuman: (accountId: string) => boolean;
}

/** Shared members are suggested only when the two teams share this many people or fewer. */
export const MAX_SHARED = 3;

/** Who to ask about a seam, and why (spec section 10). */
export function suggestContact(input: ContactInput): Contact {
  const { seam, myTeamName, viewerAccountId, sharedMemberIds, isHuman } = input;
  const usable = (id: string | null): id is string =>
    id !== null && id !== '' && id !== viewerAccountId && isHuman(id);
  if (usable(seam.waitingOnAssignee)) {
    return { accountId: seam.waitingOnAssignee, reason: `Assigned to ${seam.waitingOnKey}` };
  }
  if (sharedMemberIds.length >= 1 && sharedMemberIds.length <= MAX_SHARED) {
    const pick = [...sharedMemberIds].sort().find(usable);
    if (pick) {
      return { accountId: pick, reason: `In both ${myTeamName} and ${seam.otherTeam.name}` };
    }
  }
  return { accountId: null, reason: `No assignee. Pick someone from ${seam.otherTeam.name}.` };
}
```

Add to `packages/core/src/index.ts`: `export * from './contacts.js';`

- [ ] **Step 4: Run the tests**

Run: `npx vitest run packages/core && npm run lint && npm run build`
Expected: PASS, clean.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat(core): suggest who to ask about a seam

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Forge package, ports, ARIs and query registry

**Files:**
- Create: `apps/forge/package.json`, `apps/forge/tsconfig.json`
- Create: `apps/forge/src/ports.ts`, `apps/forge/src/services/errors.ts`, `apps/forge/src/domain/ari.ts`, `apps/forge/src/infra/json.ts`
- Create: `apps/forge/src/queries/cypher.ts`, `apps/forge/src/queries/keys.json`, `apps/forge/src/queries/registry.ts`
- Create: `scripts/register-snippet.ts`
- Modify: root `package.json` (`build` script)
- Test: `apps/forge/test/domain/ari.test.ts`, `apps/forge/test/queries/registry.test.ts`

**Interfaces:**
- Produces:
  - `ports.ts`: `Identity`, `Logger`, `Clock`, `GraphFailure`, `GraphResult<T>`, `Cell`, `CypherRow`, `Member`, `GraphPort`, `CrossTeamLinks`, `WorkItemsPort`, `CommentsPort`, `Profile`, `UsersPort`, `AskStore`, `Settings`, `StatePort`, `Deps` (exact code below).
  - `errors.ts`: `UserError`, `isConsentRequest(error)`, `errorName(error)`, message constants.
  - `ari.ts`: `TEAM_ID_RE`, `teamAri(teamId)`, `userAri(accountId)`, `teamIdOf(ari): string | null`, `appIdOf(ari): string | null`.
  - `json.ts`: `obj`, `list`, `str`.
  - `cypher.ts`: `QUERIES` (record of 6 texts), `QueryName`, `QUERY_NAMES`, `SEAM_QUERIES: Record<SeamKind, QueryName>`.
  - `registry.ts`: `KeyFile`, `KEYS`, `hashOf(text)`, `keyLookup(file, appId): (name: QueryName) => string | null`.

- [ ] **Step 1: Create the package files**

`apps/forge/package.json`:
```json
{
  "name": "@seams/forge",
  "version": "0.1.0",
  "private": true,
  "description": "Seams, the Forge app for Jira.",
  "license": "MIT",
  "scripts": {
    "build": "tsc -p tsconfig.json --noEmit",
    "build:ui": "tsc -p ui/tsconfig.json --noEmit && vite build --config ui/vite.config.ts"
  },
  "dependencies": {
    "@forge/api": "8.5.0",
    "@forge/bridge": "7.3.0",
    "@forge/kvs": "2.1.2",
    "@forge/resolver": "2.0.2",
    "@forge/sql": "4.0.10",
    "@seams/core": "*",
    "react": "18.3.1",
    "react-dom": "18.3.1"
  },
  "devDependencies": {
    "@types/react": "18.3.32",
    "@types/react-dom": "18.3.7",
    "@vitejs/plugin-react": "^5.1.0",
    "vite": "^7.3.0",
    "yaml": "2.9.1"
  }
}
```

`apps/forge/tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2023",
    "lib": ["ES2023"],
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "isolatedModules": true,
    "resolveJsonModule": true,
    "skipLibCheck": true,
    "types": ["node"]
  },
  "include": ["src", "test"]
}
```

Root `package.json` scripts: change `"build"` to `"tsc -b && npm run build -w @seams/forge"`.

`build:ui` is used from Task 12, which creates `ui/` and appends ` && npm run build:ui` to `build`.

- [ ] **Step 2: Write `apps/forge/src/ports.ts`, `services/errors.ts`, `infra/json.ts`**

`apps/forge/src/ports.ts`:
```ts
import type { AskRecord, AskStatus, ItemFacts, TeamRef, WaitedItemState } from '@seams/core';
import type { QueryName } from './queries/cypher';

/** Background work runs as the app; a person's request runs as that person. */
export type Identity = 'app' | 'user';

export interface Logger {
  info(message: string, data?: Record<string, unknown>): void;
  warn(message: string, data?: Record<string, unknown>): void;
}

export interface Clock {
  /** ISO 8601, UTC. */
  now(): string;
}

export type GraphFailure = 'not_registered' | 'not_ready' | 'bad_query' | 'throttled' | 'error';

export type GraphResult<T> =
  | { ok: true; rows: T[]; partial: boolean }
  | { ok: false; kind: GraphFailure; message: string };

/** One returned graph node: its ARI, type name and selected fields. */
export interface Cell {
  ari: string;
  type: string;
  data: Record<string, unknown>;
}

/** A Cypher row: column name (the RETURN variable) to node. */
export type CypherRow = Record<string, Cell>;

export interface Member {
  accountId: string;
  name: string;
}

export interface GraphPort {
  cypher(name: QueryName, ari: string): Promise<GraphResult<CypherRow>>;
  teamsOf(accountId: string): Promise<GraphResult<TeamRef>>;
  membersOf(teamId: string): Promise<GraphResult<Member>>;
}

export interface CrossTeamLinks {
  /** Unordered issue key pairs `A|B`, sorted inside. */
  pairs: Set<string>;
  truncated: boolean;
}

export interface WorkItemsPort {
  /** The Jira Team field id, for example customfield_10001; null if the site has none. */
  teamFieldId(): Promise<string | null>;
  facts(keys: readonly string[]): Promise<Map<string, ItemFacts>>;
  crossTeamBlocks(teamId: string, fieldId: string): Promise<CrossTeamLinks>;
}

export interface CommentsPort {
  /** As the viewer. */
  post(issueKey: string, body: unknown): Promise<{ id: string }>;
  /** As the app. */
  waitedState(issueKey: string, otherKey: string): Promise<WaitedItemState>;
}

export interface Profile {
  accountId: string;
  name: string;
  human: boolean;
}

export interface UsersPort {
  profiles(accountIds: readonly string[]): Promise<Map<string, Profile>>;
}

export interface AskStore {
  insert(ask: AskRecord): Promise<void>;
  forTeam(myTeamId: string, sinceIso: string): Promise<AskRecord[]>;
  forPair(myIssueKey: string, theirIssueKey: string): Promise<AskRecord[]>;
  /** Open, stale and answered asks. */
  unresolved(): Promise<AskRecord[]>;
  update(
    id: string,
    change: { status: AskStatus; answeredAt: string | null; resolvedAt: string | null },
  ): Promise<void>;
  deleteOlderThan(iso: string): Promise<number>;
}

export interface Settings {
  staleDays: number;
}

export interface StatePort {
  lastTeam(accountId: string): Promise<string | null>;
  saveLastTeam(accountId: string, teamId: string): Promise<void>;
  cachedPage(key: string): Promise<unknown>;
  saveCachedPage(key: string, value: unknown): Promise<void>;
  dropCachedPage(key: string): Promise<void>;
  settings(): Promise<Settings>;
}

export interface Deps {
  log: Logger;
  clock: Clock;
  newId(): string;
  graph: GraphPort;
  items: WorkItemsPort;
  comments: CommentsPort;
  users: UsersPort;
  asks: AskStore;
  state: StatePort;
}
```

`apps/forge/src/services/errors.ts`:
```ts
/** An error whose message is safe and useful to show the person who caused it. */
export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserError';
  }
}

export const NOT_REGISTERED =
  'Seams is not fully set up for this app yet: its graph queries are not registered.';
export const NOT_READY = 'Seams is getting ready. Try again in a minute.';
export const BUSY = 'The Teamwork Graph is busy. Try again in a minute.';
export const GRAPH_FAILED = 'Seams could not read the Teamwork Graph. Try again.';
export const SOME_QUERIES_FAILED =
  'Some dependency types could not be loaded, so this list may be incomplete.';
export const PAGED_OUT = 'Seams reads the first 100 rows per dependency type; more exist.';
export const STATUS_UNKNOWN = 'Jira status could not be read, so finished work may still be listed.';
export const COVERAGE_UNKNOWN = 'Seams could not compare the graph with Jira this time.';
export const NOT_OPEN = 'This dependency is no longer open. Refresh Seams.';
export const BAD_MESSAGE = 'Write a message of up to 2,000 characters.';
export const BAD_RECIPIENT = 'Pick someone from the list.';
export const ALREADY_ASKED = 'This was already asked in the last 24 hours.';
export const NOT_RECORDED =
  'The comment was posted, but Seams could not record the ask. It will not be tracked.';
export const PICK_TEAM = 'Pick a team.';

const CODE_RE = /^[A-Za-z0-9_.-]{1,64}$/;
const token = (value: unknown): string | null =>
  typeof value === 'string' && CODE_RE.test(value) ? value : null;

/**
 * Forge's request that the user allow the app to act for them. It must reach the front end,
 * which shows the "Allow access" prompt.
 */
export function isConsentRequest(error: unknown): boolean {
  return error instanceof Error && error.name === 'NEEDS_AUTHENTICATION_ERR';
}

/** The error's name and safe codes; never the message, which can carry issue text. */
export function errorName(error: unknown): string {
  if (!(error instanceof Error)) return typeof error;
  const e = error as Error & { code?: unknown; status?: unknown };
  const parts = [error.name];
  const code = token(e.code);
  if (code) parts.push(`code=${code}`);
  if (typeof e.status === 'number') parts.push(`status=${e.status}`);
  return parts.join(' ');
}
```

`apps/forge/src/infra/json.ts`:
```ts
export const obj = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

export const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

export const str = (value: unknown): string => (typeof value === 'string' ? value : '');
```

- [ ] **Step 3: Write the failing tests**

`apps/forge/test/domain/ari.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { appIdOf, TEAM_ID_RE, teamAri, teamIdOf, userAri } from '../../src/domain/ari';

const TEAM = 'c818b7e6-0000-4000-8000-000000000001';

describe('ari', () => {
  it('builds and reads team ARIs', () => {
    expect(teamAri(TEAM)).toBe(`ari:cloud:identity::team/${TEAM}`);
    expect(teamIdOf(`ari:cloud:identity::team/${TEAM}`)).toBe(TEAM);
    expect(teamIdOf('ari:cloud:identity::user/abc')).toBeNull();
  });

  it('builds user ARIs and reads app ids', () => {
    expect(userAri('557058:abc')).toBe('ari:cloud:identity::user/557058:abc');
    expect(appIdOf(`ari:cloud:ecosystem::app/${TEAM}`)).toBe(TEAM);
    expect(appIdOf('nonsense')).toBeNull();
  });

  it('accepts only UUID team ids', () => {
    expect(TEAM_ID_RE.test(TEAM)).toBe(true);
    expect(TEAM_ID_RE.test('x" OR 1=1')).toBe(false);
  });
});
```

`apps/forge/test/queries/registry.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { QUERIES, QUERY_NAMES } from '../../src/queries/cypher';
import { hashOf, KEYS, type KeyFile, keyLookup } from '../../src/queries/registry';

describe('query registry', () => {
  it('hashes with sha256 hex', () => {
    expect(hashOf('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('returns a key whose hash matches the current text', () => {
    const file: KeyFile = { app1: { Q_BLOCKED_BY: { key: 'k1', sha256: hashOf(QUERIES.Q_BLOCKED_BY) } } };
    expect(keyLookup(file, 'app1')('Q_BLOCKED_BY')).toBe('k1');
  });

  it('ignores a key whose hash is stale, a missing name and an unknown app', () => {
    const file: KeyFile = { app1: { Q_BLOCKED_BY: { key: 'k1', sha256: hashOf('old text') } } };
    expect(keyLookup(file, 'app1')('Q_BLOCKED_BY')).toBeNull();
    expect(keyLookup(file, 'app1')('Q_BLOCKING')).toBeNull();
    expect(keyLookup(file, null)('Q_BLOCKED_BY')).toBeNull();
  });

  it('keeps every committed key in step with its Cypher text', () => {
    for (const [appId, entry] of Object.entries(KEYS)) {
      for (const name of QUERY_NAMES) {
        expect(entry[name]?.sha256, `${appId} ${name}`).toBe(hashOf(QUERIES[name]));
      }
    }
  });

  it('uses only directed patterns and no COUNT', () => {
    for (const text of Object.values(QUERIES)) {
      expect(text).not.toMatch(/count\s*\(/i);
      for (const m of text.matchAll(/(<?-)\[[^\]]*\](->?)/g)) {
        expect(m[1] === '<-' || m[2] === '->', m[0]).toBe(true);
      }
    }
  });
});
```

The last test checks every relationship: it must start with `<-[` or end with `]->`.

- [ ] **Step 4: Run to see them fail**

Run: `npm install && npx vitest run apps/forge`
Expected: FAIL, the modules do not exist.

- [ ] **Step 5: Implement `ari.ts`, `cypher.ts`, `keys.json`, `registry.ts`**

`apps/forge/src/domain/ari.ts`:
```ts
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

export const TEAM_ID_RE = new RegExp(`^${UUID}$`, 'i');

export const teamAri = (teamId: string) => `ari:cloud:identity::team/${teamId}`;
export const userAri = (accountId: string) => `ari:cloud:identity::user/${accountId}`;

export function teamIdOf(ari: string): string | null {
  const m = new RegExp(`^ari:cloud:identity::team/(${UUID})$`, 'i').exec(ari);
  return m?.[1] ?? null;
}

export function appIdOf(ari: string): string | null {
  const m = new RegExp(`app/(${UUID})`, 'i').exec(ari);
  return m?.[1] ?? null;
}
```

`apps/forge/src/queries/cypher.ts` (only a type import, so `scripts/register-snippet.ts` can load it with Node type stripping):
```ts
import type { SeamKind } from '@seams/core';

const OWNS = 'atlassian_team_assigned_jira_work_item';
const BLOCKS = 'jira_work_item_blocks_jira_work_item';
const CHILD = 'jira_work_item_has_child_jira_work_item';
const MEMBER = 'atlassian_user_is_in_atlassian_team';

/** Persisted Cypher queries (spec section 6). Changing a text needs a new registration. */
export const QUERIES = {
  Q_BLOCKED_BY: `MATCH (t:AtlassianTeam {ari: $id})-[:${OWNS}]->(mine:JiraWorkItem)<-[:${BLOCKS}]-(theirs:JiraWorkItem)<-[:${OWNS}]-(t2:AtlassianTeam) RETURN mine, theirs, t2`,
  Q_BLOCKING: `MATCH (t:AtlassianTeam {ari: $id})-[:${OWNS}]->(mine:JiraWorkItem)-[:${BLOCKS}]->(theirs:JiraWorkItem)<-[:${OWNS}]-(t2:AtlassianTeam) RETURN mine, theirs, t2`,
  Q_OUR_EPIC_THEIR_CHILD: `MATCH (t:AtlassianTeam {ari: $id})-[:${OWNS}]->(mine:JiraWorkItem)-[:${CHILD}]->(theirs:JiraWorkItem)<-[:${OWNS}]-(t2:AtlassianTeam) RETURN mine, theirs, t2`,
  Q_THEIR_EPIC_OUR_CHILD: `MATCH (t:AtlassianTeam {ari: $id})-[:${OWNS}]->(mine:JiraWorkItem)<-[:${CHILD}]-(theirs:JiraWorkItem)<-[:${OWNS}]-(t2:AtlassianTeam) RETURN mine, theirs, t2`,
  Q_SHARED_MEMBERS: `MATCH (t:AtlassianTeam {ari: $id})<-[:${MEMBER}]-(u:AtlassianUser)-[:${MEMBER}]->(t2:AtlassianTeam) RETURN u, t2`,
  Q_ITEM_TEAMS: `MATCH (t:AtlassianTeam)-[:${OWNS}]->(i:JiraWorkItem {ari: $id}) RETURN t`,
} as const;

export type QueryName = keyof typeof QUERIES;

export const QUERY_NAMES = Object.keys(QUERIES) as QueryName[];

export const SEAM_QUERIES: Record<SeamKind, QueryName> = {
  blocked_by: 'Q_BLOCKED_BY',
  blocking: 'Q_BLOCKING',
  our_epic_their_child: 'Q_OUR_EPIC_THEIR_CHILD',
  their_epic_our_child: 'Q_THEIR_EPIC_OUR_CHILD',
};
```

`apps/forge/src/queries/keys.json`:
```json
{}
```

`apps/forge/src/queries/registry.ts`:
```ts
import { createHash } from 'node:crypto';
import { QUERIES, type QueryName } from './cypher';
import keys from './keys.json';

/** App id (UUID) -> query name -> registered key and the sha256 of the text it was made from. */
export type KeyFile = Record<string, Partial<Record<QueryName, { key: string; sha256: string }>>>;

export const KEYS = keys as KeyFile;

export const hashOf = (text: string): string => createHash('sha256').update(text).digest('hex');

/** A lookup that returns a key only when it was registered for the current text. */
export function keyLookup(file: KeyFile, appId: string | null): (name: QueryName) => string | null {
  const entry = appId ? file[appId] : undefined;
  return (name) => {
    const found = entry?.[name];
    return found && found.sha256 === hashOf(QUERIES[name]) ? found.key : null;
  };
}
```

- [ ] **Step 6: Write `scripts/register-snippet.ts`**

```ts
// Prints a browser snippet that registers every Seams query for one app.
// Usage: node scripts/register-snippet.ts <app uuid>
// Paste the output into the console of a signed-in Jira tab on a site where the app is installed.
// The snippet returns the JSON entry to merge into apps/forge/src/queries/keys.json.
import { createHash } from 'node:crypto';
import { QUERIES } from '../apps/forge/src/queries/cypher.ts';

const appId = process.argv[2] ?? '';
if (!/^[0-9a-f-]{36}$/i.test(appId)) {
  console.error('Give the app UUID, for example 1208db1e-0000-4000-8000-000000000000.');
  process.exit(1);
}
const queries = Object.fromEntries(
  Object.entries(QUERIES).map(([name, cypher]) => [
    name,
    { cypher, sha256: createHash('sha256').update(cypher).digest('hex') },
  ]),
);
console.log(`(async () => {
  const appId = 'ari:cloud:ecosystem::app/${appId}';
  const queries = ${JSON.stringify(queries)};
  const out = {};
  for (const [name, q] of Object.entries(queries)) {
    const r = await fetch('/gateway/api/twg/cypher-queries', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        appId,
        name: 'seams_' + name.toLowerCase() + '_' + q.sha256.slice(0, 8),
        cypher: q.cypher,
        paramsSchema: [{ name: 'id', required: true, type: 'ARI' }],
      }),
    });
    const text = await r.text();
    if (r.status !== 201) throw new Error(name + ': ' + r.status + ' ' + text);
    out[name] = { key: JSON.parse(text).queryKey, sha256: q.sha256 };
  }
  return JSON.stringify({ '${appId}': out }, null, 2);
})()`);
```

- [ ] **Step 7: Run the checks**

Run: `npx vitest run apps/forge && node scripts/register-snippet.ts 00000000-0000-4000-8000-000000000000 | head -3 && npm run lint && npm run build`
Expected: tests PASS; the script prints a line starting with `(async () => {`; lint and build clean.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "feat(forge): ports, ARIs and persisted query registry

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Teamwork Graph client

**Files:**
- Create: `apps/forge/src/infra/graph.ts`
- Test: `apps/forge/test/infra/graph.test.ts`

**Interfaces:**
- Consumes: `GraphPort`, `GraphResult`, `CypherRow`, `Member`, `QueryName`, `teamIdOf`, `teamAri`, `userAri`, `obj/list/str`, `isConsentRequest`.
- Produces: `type GraphTransport = (query: string, variables: Record<string, unknown>) => Promise<unknown>`, `CYPHER_QUERY`, `TEAMS_QUERY`, `MEMBERS_QUERY`, `classify(detail: unknown): GraphFailure`, `rowOf(node: unknown): CypherRow`, `class GraphClient implements GraphPort` with `constructor(send: GraphTransport, keyOf: (name: QueryName) => string | null, maxPages = 4)`.

- [ ] **Step 1: Write the failing tests**

`apps/forge/test/infra/graph.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { classify, GraphClient, type GraphTransport, rowOf } from '../../src/infra/graph';

const TEAM = 'c818b7e6-0000-4000-8000-000000000001';
const TEAM2 = '8c75f76a-0000-4000-8000-000000000002';

const cell = (id: string, data: Record<string, unknown>) => ({
  __typename: 'CypherQueryResultNode',
  id,
  data,
});

const page = (rows: unknown[], next?: string) => ({
  data: {
    customQuery: {
      edges: rows.map((columns) => ({ node: { columns } })),
      pageInfo: { hasNextPage: next !== undefined, endCursor: next ?? null },
    },
  },
});

const seamRow = (n: number) => [
  { key: 'mine', value: cell(`ari:mine:${n}`, { __typename: 'JiraWorkItem', key: `APP-${n}` }) },
  { key: 'theirs', value: cell(`ari:theirs:${n}`, { __typename: 'JiraWorkItem', key: `API-${n}` }) },
  {
    key: 't2',
    value: cell(`ari:cloud:identity::team/${TEAM2}`, {
      __typename: 'AtlassianTeam',
      displayName: 'Team Echo',
    }),
  },
];

function transport(replies: unknown[]) {
  const calls: { query: string; variables: Record<string, unknown> }[] = [];
  const send: GraphTransport = async (query, variables) => {
    calls.push({ query, variables });
    const next = replies.shift();
    if (next instanceof Error) throw next;
    return next;
  };
  return { send, calls };
}

const keyOf = () => 'key-1';

describe('rowOf', () => {
  it('maps columns to cells and skips values without an id', () => {
    const row = rowOf({ columns: [...seamRow(1), { key: 'n', value: { __typename: 'IntObject' } }] });
    expect(Object.keys(row)).toEqual(['mine', 'theirs', 't2']);
    expect(row.mine).toEqual({
      ari: 'ari:mine:1',
      type: 'JiraWorkItem',
      data: { __typename: 'JiraWorkItem', key: 'APP-1' },
    });
  });
});

describe('classify', () => {
  it('sorts graph errors into kinds', () => {
    expect(classify([{ message: 'Validation error (FieldsConflict)' }])).toBe('bad_query');
    expect(classify([{ message: 'Rate limit exceeded' }])).toBe('throttled');
    expect(classify('HTTP 429 too many requests')).toBe('throttled');
    expect(classify([{ message: 'Query key not found' }])).toBe('not_ready');
    expect(classify([{ message: 'Something odd' }])).toBe('error');
  });
});

describe('GraphClient.cypher', () => {
  it('pages with the end cursor and returns every row', async () => {
    const t = transport([page([seamRow(1)], 'c1'), page([seamRow(2)])]);
    const result = await new GraphClient(t.send, keyOf).cypher('Q_BLOCKED_BY', 'ari:team');
    expect(result.ok && result.rows.length).toBe(2);
    expect(result.ok && result.partial).toBe(false);
    expect(t.calls[0]?.variables).toEqual({ k: 'key-1', p: { id: 'ari:team' } });
    expect(t.calls[1]?.variables).toEqual({ k: 'key-1', p: { id: 'ari:team' }, a: 'c1' });
    expect(t.calls[0]?.query).toMatch(/^query seams_cypher/);
  });

  it('stops at the page limit and marks the result partial', async () => {
    const t = transport([page([seamRow(1)], 'c1'), page([seamRow(2)], 'c2')]);
    const result = await new GraphClient(t.send, keyOf, 2).cypher('Q_BLOCKED_BY', 'ari:team');
    expect(result).toMatchObject({ ok: true, partial: true });
    expect(t.calls.length).toBe(2);
  });

  it('keeps earlier pages when a later page is throttled', async () => {
    const t = transport([page([seamRow(1)], 'c1'), { errors: [{ message: 'rate limited' }] }]);
    const result = await new GraphClient(t.send, keyOf).cypher('Q_BLOCKED_BY', 'ari:team');
    expect(result).toMatchObject({ ok: true, partial: true });
  });

  it('reports not_registered without calling the graph', async () => {
    const t = transport([]);
    const result = await new GraphClient(t.send, () => null).cypher('Q_BLOCKED_BY', 'ari:team');
    expect(result).toMatchObject({ ok: false, kind: 'not_registered' });
    expect(t.calls.length).toBe(0);
  });

  it('turns a thrown error into a failure but lets a consent request through', async () => {
    const failed = await new GraphClient(transport([new Error('boom')]).send, keyOf).cypher(
      'Q_BLOCKED_BY',
      'ari:team',
    );
    expect(failed).toMatchObject({ ok: false, kind: 'error' });
    const consent = Object.assign(new Error('allow'), { name: 'NEEDS_AUTHENTICATION_ERR' });
    await expect(
      new GraphClient(transport([consent]).send, keyOf).cypher('Q_BLOCKED_BY', 'ari:team'),
    ).rejects.toThrow('allow');
  });
});

describe('GraphClient curated queries', () => {
  it('reads the viewer teams as team ids and names', async () => {
    const t = transport([
      {
        data: {
          atlassianUserInTeams: {
            edges: [
              { node: { __typename: 'AtlassianTeam', id: `ari:cloud:identity::team/${TEAM}`, displayName: 'Team Pulse' } },
              { node: { __typename: 'AtlassianTeam', id: 'bad', displayName: 'Broken' } },
            ],
          },
        },
      },
    ]);
    const result = await new GraphClient(t.send, keyOf).teamsOf('acc-1');
    expect(result).toEqual({ ok: true, rows: [{ id: TEAM, name: 'Team Pulse' }], partial: false });
    expect(t.calls[0]?.variables).toEqual({ u: 'ari:cloud:identity::user/acc-1' });
  });

  it('reads team members', async () => {
    const t = transport([
      {
        data: {
          atlassianTeamMembers: {
            edges: [{ node: { __typename: 'AtlassianUser', accountId: 'acc-2', name: 'Alana' } }],
          },
        },
      },
    ]);
    const result = await new GraphClient(t.send, keyOf).membersOf(TEAM);
    expect(result).toEqual({ ok: true, rows: [{ accountId: 'acc-2', name: 'Alana' }], partial: false });
    expect(t.calls[0]?.variables).toEqual({ t: `ari:cloud:identity::team/${TEAM}` });
  });
});
```

- [ ] **Step 2: Run to see them fail**

Run: `npx vitest run apps/forge/test/infra/graph.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement `apps/forge/src/infra/graph.ts`**

```ts
import type { TeamRef } from '@seams/core';
import { teamAri, teamIdOf, userAri } from '../domain/ari';
import type { CypherRow, GraphFailure, GraphPort, GraphResult, Member } from '../ports';
import type { QueryName } from '../queries/cypher';
import { isConsentRequest } from '../services/errors';
import { list, obj, str } from './json';

export type GraphTransport = (query: string, variables: Record<string, unknown>) => Promise<unknown>;

const CELL =
  '__typename ... on CypherQueryResultNode { id data { __typename ' +
  '... on AtlassianTeam { displayName } ... on JiraWorkItem { key } ' +
  '... on AtlassianUser { accountId name } } }';

export const CYPHER_QUERY = `query seams_cypher($k: String!, $p: CypherRequestParams, $a: String) { customQuery(queryKey: $k, queryParams: $p, first: 25, after: $a) { edges { node { columns { key value { ${CELL} } } } } pageInfo { hasNextPage endCursor } } }`;

export const TEAMS_QUERY =
  'query seams_myteams($u: ID!) { atlassianUserInTeams(userId: $u, first: 25) { edges { node { __typename ... on AtlassianTeam { id displayName } } } } }';

export const MEMBERS_QUERY =
  'query seams_members($t: ID!) { atlassianTeamMembers(teamAri: $t, first: 25) { edges { node { __typename ... on AtlassianUser { accountId name } } } } }';

/** Sorts a graph error into a kind the page can explain. */
export function classify(detail: unknown): GraphFailure {
  const text = (typeof detail === 'string' ? detail : JSON.stringify(detail)).toLowerCase();
  if (/rate.?limit|throttl|too many requests|timed? ?out/.test(text)) return 'throttled';
  if (/validation error|invalid syntax|fieldsconflict|invalidfragmenttype|fieldundefined/.test(text)) {
    return 'bad_query';
  }
  if (/query ?key|not found|does not exist|unknown query|propagat/.test(text)) return 'not_ready';
  return 'error';
}

/** One Cypher result row: RETURN variable -> node with ARI and selected fields. */
export function rowOf(node: unknown): CypherRow {
  const row: CypherRow = {};
  for (const column of list(obj(node).columns)) {
    const c = obj(column);
    const value = obj(c.value);
    const data = obj(value.data);
    const key = str(c.key);
    const ari = str(value.id);
    if (key && ari) row[key] = { ari, type: str(data.__typename), data };
  }
  return row;
}

type Call =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; kind: GraphFailure; message: string };

const messageOf = (errors: unknown) =>
  str(obj(list(errors)[0]).message).slice(0, 200) || 'Teamwork Graph error';

export class GraphClient implements GraphPort {
  constructor(
    private readonly send: GraphTransport,
    private readonly keyOf: (name: QueryName) => string | null,
    private readonly maxPages = 4,
  ) {}

  private async call(query: string, variables: Record<string, unknown>): Promise<Call> {
    let raw: unknown;
    try {
      raw = await this.send(query, variables);
    } catch (error) {
      if (isConsentRequest(error)) throw error;
      return {
        ok: false,
        kind: classify(String(error)),
        message: error instanceof Error ? error.name : 'error',
      };
    }
    const body = obj(raw);
    if (list(body.errors).length > 0) {
      return { ok: false, kind: classify(body.errors), message: messageOf(body.errors) };
    }
    return { ok: true, data: obj(body.data) };
  }

  async cypher(name: QueryName, ari: string): Promise<GraphResult<CypherRow>> {
    const key = this.keyOf(name);
    if (!key) {
      return { ok: false, kind: 'not_registered', message: `${name} has no key for this app` };
    }
    const rows: CypherRow[] = [];
    let after: string | undefined;
    for (let pageNo = 0; pageNo < this.maxPages; pageNo += 1) {
      const reply = await this.call(CYPHER_QUERY, {
        k: key,
        p: { id: ari },
        ...(after ? { a: after } : {}),
      });
      if (!reply.ok) {
        if (pageNo > 0 && reply.kind === 'throttled') return { ok: true, rows, partial: true };
        return reply;
      }
      const conn = obj(reply.data.customQuery);
      rows.push(...list(conn.edges).map((edge) => rowOf(obj(edge).node)));
      const info = obj(conn.pageInfo);
      if (info.hasNextPage !== true || typeof info.endCursor !== 'string') {
        return { ok: true, rows, partial: false };
      }
      after = info.endCursor;
    }
    return { ok: true, rows, partial: true };
  }

  async teamsOf(accountId: string): Promise<GraphResult<TeamRef>> {
    const reply = await this.call(TEAMS_QUERY, { u: userAri(accountId) });
    if (!reply.ok) return reply;
    const rows: TeamRef[] = [];
    for (const edge of list(obj(reply.data.atlassianUserInTeams).edges)) {
      const node = obj(obj(edge).node);
      const id = teamIdOf(str(node.id));
      const name = str(node.displayName);
      if (id && name) rows.push({ id, name });
    }
    return { ok: true, rows, partial: false };
  }

  async membersOf(teamId: string): Promise<GraphResult<Member>> {
    const reply = await this.call(MEMBERS_QUERY, { t: teamAri(teamId) });
    if (!reply.ok) return reply;
    const rows: Member[] = [];
    for (const edge of list(obj(reply.data.atlassianTeamMembers).edges)) {
      const node = obj(obj(edge).node);
      const accountId = str(node.accountId);
      if (accountId) rows.push({ accountId, name: str(node.name) || 'Unknown user' });
    }
    return { ok: true, rows, partial: false };
  }
}
```

- [ ] **Step 4: Run the tests**

Run: `npx vitest run apps/forge && npm run lint && npm run build`
Expected: PASS, clean.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat(forge): Teamwork Graph client with paging and error kinds

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Jira client and work item facts

**Files:**
- Create: `apps/forge/src/infra/jira.ts`, `apps/forge/src/infra/jira-items.ts`
- Create: `apps/forge/test/fake-jira.ts`
- Test: `apps/forge/test/infra/jira-items.test.ts`

**Interfaces:**
- Consumes: `WorkItemsPort`, `CrossTeamLinks`, `ItemFacts`, `LinkEvent`, json helpers.
- Produces:
  - `jira.ts`: `Reply`, `JiraClient`, `JiraAs`, `JiraError`, `forgeJiraAs`, `ok(reply)`, `check(reply, what)`.
  - `jira-items.ts`: `TEAM_FIELD_TYPE`, `isoOf(value): string | null`, `teamFieldOf(fields): string | null`, `fieldClause(fieldId): string`, `linkEventsOf(changelog): LinkEvent[]`, `changesOf(changelog)`, `factsOf(issue): ItemFacts | null`, `statusDone(fields): boolean`, `class JiraWorkItems implements WorkItemsPort`.
  - `test/fake-jira.ts`: `FakeJira` (a `JiraAs` with scripted replies and a call log).

- [ ] **Step 1: Write `apps/forge/src/infra/jira.ts`**

```ts
import api, { type Route } from '@forge/api';
import type { Identity } from '../ports';

export interface Reply {
  status: number;
  body: unknown;
}

export interface JiraClient {
  request(path: Route, init?: { method?: string; body?: unknown }): Promise<Reply>;
}

export type JiraAs = (identity: Identity) => JiraClient;

export class JiraError extends Error {
  constructor(
    readonly status: number,
    what: string,
  ) {
    super(`${what} failed with HTTP ${status}`);
    this.name = 'JiraError';
  }
}

export const ok = (reply: Reply) => reply.status >= 200 && reply.status < 300;

export const check = (reply: Reply, what: string): unknown => {
  if (!ok(reply)) throw new JiraError(reply.status, what);
  return reply.body;
};

export const forgeJiraAs: JiraAs = (identity) => ({
  async request(path, init = {}) {
    const client = identity === 'app' ? api.asApp() : api.asUser();
    const response = await client.requestJira(path, {
      method: init.method ?? 'GET',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    });
    const raw = await response.text();
    let body: unknown = null;
    if (raw !== '') {
      try {
        body = JSON.parse(raw);
      } catch {
        body = raw;
      }
    }
    return { status: response.status, body };
  },
});
```

- [ ] **Step 2: Write `apps/forge/test/fake-jira.ts`**

```ts
import type { Route } from '@forge/api';
import type { JiraAs, Reply } from '../src/infra/jira';
import type { Identity } from '../src/ports';

export interface JiraCall {
  as: Identity;
  method: string;
  path: string;
  body: unknown;
}

type Handler = (call: JiraCall) => Reply;

/** Scripted Jira: handlers match `METHOD path-without-query` exactly, or by RegExp. */
export class FakeJira {
  readonly calls: JiraCall[] = [];
  private readonly handlers: [string | RegExp, Handler][] = [];

  on(match: string | RegExp, handler: Handler | Reply): this {
    this.handlers.push([match, typeof handler === 'function' ? handler : () => handler]);
    return this;
  }

  readonly as: JiraAs = (identity) => ({
    request: async (path: Route, init = {}) => {
      const call: JiraCall = {
        as: identity,
        method: init.method ?? 'GET',
        path: (path as unknown as { value: string }).value,
        body: init.body,
      };
      this.calls.push(call);
      const target = `${call.method} ${call.path.split('?')[0]}`;
      const found = this.handlers.find(([m]) =>
        typeof m === 'string' ? m === target : m.test(target),
      );
      if (!found) throw new Error(`No fake for ${target}`);
      return found[1](call);
    },
  });
}
```

- [ ] **Step 3: Write the failing tests**

`apps/forge/test/infra/jira-items.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import {
  factsOf,
  fieldClause,
  isoOf,
  JiraWorkItems,
  linkEventsOf,
  teamFieldOf,
} from '../../src/infra/jira-items';
import { FakeJira } from '../fake-jira';

const TEAM = 'c818b7e6-0000-4000-8000-000000000001';
const OTHER = '8c75f76a-0000-4000-8000-000000000002';

const issue = (key: string, fields: Record<string, unknown>, changelog?: unknown) => ({
  key,
  fields,
  ...(changelog ? { changelog } : {}),
});

describe('parsers', () => {
  it('normalizes Jira dates with +0000 offsets to ISO UTC', () => {
    expect(isoOf('2026-12-13T18:58:46.142+0000')).toBe('2026-12-13T18:58:46.142Z');
    expect(isoOf('2026-12-13T20:58:46.142+0200')).toBe('2026-12-13T18:58:46.142Z');
    expect(isoOf('nope')).toBeNull();
  });

  it('finds the Team field by its custom type and builds its JQL clause', () => {
    const fields = [
      { id: 'customfield_10050', schema: { custom: 'com.atlassian.jira.plugin.system.customfieldtypes:textfield' } },
      { id: 'customfield_10001', schema: { custom: 'com.atlassian.jira.plugin.system.customfieldtypes:atlassian-team' } },
    ];
    expect(teamFieldOf(fields)).toBe('customfield_10001');
    expect(teamFieldOf([])).toBeNull();
    expect(fieldClause('customfield_10001')).toBe('cf[10001]');
  });

  it('reads link and parent events from a changelog', () => {
    const changelog = {
      histories: [
        {
          created: '2026-12-09T08:00:00.000+0000',
          items: [
            { field: 'Link', to: 'API-39', toString: 'This issue is blocked by API-39' },
            { field: 'status', toString: 'In Progress' },
          ],
        },
        { created: '2026-12-10T08:00:00.000+0000', items: [{ field: 'IssueParentAssociation', to: '10200', toString: 'EPIC-1' }] },
        { created: '2026-12-11T08:00:00.000+0000', items: [{ field: 'Link', from: 'API-40', fromString: 'This issue blocks API-40' }] },
      ],
    };
    expect(linkEventsOf(changelog)).toEqual([
      { relatedKey: 'API-39', at: '2026-12-09T08:00:00.000Z' },
      { relatedKey: 'EPIC-1', at: '2026-12-10T08:00:00.000Z' },
    ]);
  });

  it('builds facts from an issue', () => {
    expect(
      factsOf(
        issue('APP-1', {
          status: { statusCategory: { key: 'done' } },
          assignee: { accountId: 'acc-1' },
          created: '2026-12-01T00:00:00.000+0000',
        }),
      ),
    ).toEqual({
      key: 'APP-1',
      done: true,
      assigneeAccountId: 'acc-1',
      createdAt: '2026-12-01T00:00:00.000Z',
      linkEvents: [],
    });
    expect(factsOf({ key: 'APP-2', fields: {} })).toBeNull();
  });
});

describe('JiraWorkItems', () => {
  it('bulk fetches facts as the user with changelog, 100 keys per call', async () => {
    const jira = new FakeJira().on('POST /rest/api/3/issue/bulkfetch', (call) => ({
      status: 200,
      body: {
        issues: (call.body as { issueIdsOrKeys: string[] }).issueIdsOrKeys.map((key) =>
          issue(key, { status: { statusCategory: { key: 'new' } }, created: '2026-12-01T00:00:00.000+0000' }),
        ),
      },
    }));
    const keys = Array.from({ length: 150 }, (_, i) => `APP-${i + 1}`);
    const facts = await new JiraWorkItems(jira.as).facts(keys);
    expect(facts.size).toBe(150);
    expect(jira.calls.length).toBe(2);
    expect(jira.calls[0]).toMatchObject({ as: 'user', body: { expand: ['changelog'] } });
  });

  it('counts open cross-team blocks pairs once', async () => {
    const jira = new FakeJira()
      .on('POST /rest/api/3/search/jql', (call) => {
        expect((call.body as { jql: string }).jql).toBe(
          `cf[10001] = "${TEAM}" AND issueLinkType in (blocks, "is blocked by") AND statusCategory != Done`,
        );
        return {
          status: 200,
          body: {
            issues: [
              issue('APP-1', {
                issuelinks: [
                  { type: { name: 'Blocks' }, inwardIssue: { key: 'API-9' } },
                  { type: { name: 'Blocks' }, outwardIssue: { key: 'APP-2' } },
                  { type: { name: 'Relates' }, outwardIssue: { key: 'API-8' } },
                ],
              }),
              issue('APP-3', { issuelinks: [{ type: { name: 'Blocks' }, outwardIssue: { key: 'API-7' } }] }),
            ],
          },
        };
      })
      .on('POST /rest/api/3/issue/bulkfetch', {
        status: 200,
        body: {
          issues: [
            issue('API-9', { customfield_10001: { id: OTHER }, status: { statusCategory: { key: 'indeterminate' } } }),
            issue('APP-2', { customfield_10001: { id: TEAM }, status: { statusCategory: { key: 'new' } } }),
            issue('API-7', { customfield_10001: { id: OTHER }, status: { statusCategory: { key: 'done' } } }),
          ],
        },
      });
    const links = await new JiraWorkItems(jira.as).crossTeamBlocks(TEAM, 'customfield_10001');
    expect([...links.pairs]).toEqual(['API-9|APP-1']);
    expect(links.truncated).toBe(false);
  });

  it('marks the count truncated when search has more pages', async () => {
    const jira = new FakeJira()
      .on('POST /rest/api/3/search/jql', { status: 200, body: { issues: [], nextPageToken: 'p2' } });
    const links = await new JiraWorkItems(jira.as).crossTeamBlocks(TEAM, 'customfield_10001');
    expect(links.truncated).toBe(true);
    expect(jira.calls.length).toBe(1);
  });
});
```

- [ ] **Step 4: Run to see them fail**

Run: `npx vitest run apps/forge/test/infra/jira-items.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 5: Implement `apps/forge/src/infra/jira-items.ts`**

```ts
import { route } from '@forge/api';
import type { ItemFacts, LinkEvent } from '@seams/core';
import type { CrossTeamLinks, WorkItemsPort } from '../ports';
import { check, type JiraAs } from './jira';
import { list, obj, str } from './json';

export const TEAM_FIELD_TYPE = 'com.atlassian.jira.plugin.system.customfieldtypes:atlassian-team';
const KEY_RE = /\b([A-Z][A-Z0-9_]+-\d+)\b/;
const LINK_FIELDS = new Set(['Link', 'IssueParentAssociation', 'Parent', 'Parent Link', 'Epic Link']);
const BATCH = 100;

/** Jira writes offsets as +0000; Date.parse wants +00:00. */
export function isoOf(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const t = Date.parse(value.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

export function teamFieldOf(fields: unknown): string | null {
  const found = list(fields)
    .map(obj)
    .find((f) => str(obj(f.schema).custom) === TEAM_FIELD_TYPE);
  return found && str(found.id) ? str(found.id) : null;
}

export function fieldClause(fieldId: string): string {
  const m = /^customfield_(\d+)$/.exec(fieldId);
  return m ? `cf[${m[1]}]` : `"${fieldId}"`;
}

/** Links and parents added to an issue (only additions carry a `to` side). */
export function linkEventsOf(changelog: unknown): LinkEvent[] {
  const out: LinkEvent[] = [];
  for (const history of list(obj(changelog).histories)) {
    const h = obj(history);
    const at = isoOf(h.created);
    if (!at) continue;
    for (const raw of list(h.items)) {
      const item = obj(raw);
      if (!LINK_FIELDS.has(str(item.field))) continue;
      const added = str(item.toString) || str(item.to);
      const key = KEY_RE.exec(added)?.[1];
      if (key) out.push({ relatedKey: key, at });
    }
  }
  return out;
}

export function changesOf(changelog: unknown): { field: 'status' | 'assignee'; at: string }[] {
  const out: { field: 'status' | 'assignee'; at: string }[] = [];
  for (const history of list(obj(changelog).histories)) {
    const h = obj(history);
    const at = isoOf(h.created);
    if (!at) continue;
    for (const raw of list(h.items)) {
      const field = str(obj(raw).field);
      if (field === 'status' || field === 'assignee') out.push({ field, at });
    }
  }
  return out;
}

export const statusDone = (fields: Record<string, unknown>) =>
  str(obj(obj(fields.status).statusCategory).key) === 'done';

export function factsOf(issue: unknown): ItemFacts | null {
  const i = obj(issue);
  const fields = obj(i.fields);
  const key = str(i.key);
  const createdAt = isoOf(fields.created);
  if (!key || !createdAt) return null;
  return {
    key,
    done: statusDone(fields),
    assigneeAccountId: str(obj(fields.assignee).accountId) || null,
    createdAt,
    linkEvents: linkEventsOf(i.changelog),
  };
}

export class JiraWorkItems implements WorkItemsPort {
  constructor(private readonly jiraAs: JiraAs) {}

  private get user() {
    return this.jiraAs('user');
  }

  async teamFieldId(): Promise<string | null> {
    return teamFieldOf(check(await this.user.request(route`/rest/api/3/field`), 'field list'));
  }

  private async bulk(keys: readonly string[], fields: string[], expand: string[] = []) {
    const issues: unknown[] = [];
    for (let i = 0; i < keys.length; i += BATCH) {
      const body = check(
        await this.user.request(route`/rest/api/3/issue/bulkfetch`, {
          method: 'POST',
          body: { issueIdsOrKeys: keys.slice(i, i + BATCH), fields, expand },
        }),
        'issue bulk fetch',
      );
      issues.push(...list(obj(body).issues));
    }
    return issues;
  }

  async facts(keys: readonly string[]): Promise<Map<string, ItemFacts>> {
    const map = new Map<string, ItemFacts>();
    for (const issue of await this.bulk(keys, ['status', 'assignee', 'created'], ['changelog'])) {
      const facts = factsOf(issue);
      if (facts) map.set(facts.key, facts);
    }
    return map;
  }

  async crossTeamBlocks(teamId: string, fieldId: string): Promise<CrossTeamLinks> {
    const jql = `${fieldClause(fieldId)} = "${teamId}" AND issueLinkType in (blocks, "is blocked by") AND statusCategory != Done`;
    const body = obj(
      check(
        await this.user.request(route`/rest/api/3/search/jql`, {
          method: 'POST',
          body: { jql, fields: ['issuelinks'], maxResults: BATCH },
        }),
        'issue search',
      ),
    );
    const links: [string, string][] = [];
    for (const raw of list(body.issues)) {
      const i = obj(raw);
      const key = str(i.key);
      for (const l of list(obj(i.fields).issuelinks)) {
        const link = obj(l);
        if (str(obj(link.type).name) !== 'Blocks') continue;
        const other = str(obj(link.inwardIssue).key) || str(obj(link.outwardIssue).key);
        if (key && other) links.push([key, other]);
      }
    }
    const others = [...new Set(links.map(([, other]) => other))];
    const truncated = typeof body.nextPageToken === 'string' || others.length > BATCH;
    const teamOf = new Map<string, string>();
    for (const raw of await this.bulk(others.slice(0, BATCH), [fieldId, 'status'])) {
      const i = obj(raw);
      const fields = obj(i.fields);
      const team = str(obj(fields[fieldId]).id);
      if (!statusDone(fields) && team) teamOf.set(str(i.key), team);
    }
    const pairs = new Set<string>();
    for (const [mine, other] of links) {
      const team = teamOf.get(other);
      if (team && team !== teamId) pairs.add([mine, other].sort().join('|'));
    }
    return { pairs, truncated };
  }
}
```

- [ ] **Step 6: Run the tests**

Run: `npx vitest run apps/forge && npm run lint && npm run build`
Expected: PASS, clean.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat(forge): Jira facts and cross-team link coverage

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Comments, users and the ask comment body

**Files:**
- Create: `apps/forge/src/infra/jira-people.ts`, `apps/forge/src/domain/adf.ts`
- Test: `apps/forge/test/infra/jira-people.test.ts`, `apps/forge/test/domain/adf.test.ts`

**Interfaces:**
- Consumes: `CommentsPort`, `UsersPort`, `Profile`, `WaitedItemState`, `check`, `isoOf`, `changesOf`, `statusDone`, `FakeJira`.
- Produces: `class JiraComments implements CommentsPort`, `class JiraUsers implements UsersPort`, `SIGNATURE = '(sent with Seams)'`, `askAdf(recipientAccountId: string, message: string): unknown`.

- [ ] **Step 1: Write the failing tests**

`apps/forge/test/domain/adf.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { askAdf } from '../../src/domain/adf';

describe('askAdf', () => {
  it('greets with a mention, keeps lines as paragraphs and signs the comment', () => {
    expect(askAdf('acc-2', 'APP-38 is blocked.\n\nCould you share an ETA?')).toEqual({
      type: 'doc',
      version: 1,
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Hi ' },
            { type: 'mention', attrs: { id: 'acc-2' } },
            { type: 'text', text: ', APP-38 is blocked.' },
          ],
        },
        { type: 'paragraph', content: [] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Could you share an ETA?' }] },
        { type: 'paragraph', content: [{ type: 'text', text: '(sent with Seams)' }] },
      ],
    });
  });
});
```

`apps/forge/test/infra/jira-people.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { JiraComments, JiraUsers } from '../../src/infra/jira-people';
import { FakeJira } from '../fake-jira';

describe('JiraComments', () => {
  it('posts as the user and returns the comment id', async () => {
    const jira = new FakeJira().on('POST /rest/api/3/issue/API-39/comment', { status: 201, body: { id: '777' } });
    expect(await new JiraComments(jira.as).post('API-39', { type: 'doc' })).toEqual({ id: '777' });
    expect(jira.calls[0]).toMatchObject({ as: 'user', body: { body: { type: 'doc' } } });
  });

  it('reads the waited-on item as the app', async () => {
    const jira = new FakeJira().on('GET /rest/api/3/issue/API-39', {
      status: 200,
      body: {
        key: 'API-39',
        fields: {
          status: { statusCategory: { key: 'indeterminate' } },
          issuelinks: [{ type: { name: 'Blocks' }, outwardIssue: { key: 'APP-38' } }],
          comment: {
            comments: [{ author: { accountId: 'acc-2' }, created: '2026-12-10T12:00:00.000+0000' }],
          },
        },
        changelog: {
          histories: [{ created: '2026-12-10T13:00:00.000+0000', items: [{ field: 'assignee' }] }],
        },
      },
    });
    const state = await new JiraComments(jira.as).waitedState('API-39', 'APP-38');
    expect(state).toEqual({
      exists: true,
      done: false,
      stillLinked: true,
      comments: [{ authorAccountId: 'acc-2', createdAt: '2026-12-10T12:00:00.000Z' }],
      changes: [{ field: 'assignee', at: '2026-12-10T13:00:00.000Z' }],
    });
    expect(jira.calls[0]?.as).toBe('app');
  });

  it('treats a parent link as linked and a 404 as gone', async () => {
    const jira = new FakeJira()
      .on('GET /rest/api/3/issue/API-5', { status: 200, body: { key: 'API-5', fields: { parent: { key: 'EPIC-1' } } } })
      .on('GET /rest/api/3/issue/API-6', { status: 404, body: null });
    const comments = new JiraComments(jira.as);
    expect((await comments.waitedState('API-5', 'EPIC-1')).stillLinked).toBe(true);
    expect((await comments.waitedState('API-6', 'APP-1')).exists).toBe(false);
  });
});

describe('JiraUsers', () => {
  it('reads names and whether each account is a person', async () => {
    const jira = new FakeJira().on('GET /rest/api/3/user/bulk', (call) => {
      expect(call.path).toContain('accountId=acc-1');
      expect(call.path).toContain('accountId=bot-1');
      return {
        status: 200,
        body: {
          values: [
            { accountId: 'acc-1', displayName: 'Alana', accountType: 'atlassian' },
            { accountId: 'bot-1', displayName: 'Automation', accountType: 'app' },
          ],
        },
      };
    });
    const profiles = await new JiraUsers(jira.as).profiles(['acc-1', 'bot-1', 'acc-1']);
    expect(profiles.get('acc-1')).toEqual({ accountId: 'acc-1', name: 'Alana', human: true });
    expect(profiles.get('bot-1')?.human).toBe(false);
    expect(jira.calls.length).toBe(1);
  });
});
```

- [ ] **Step 2: Run to see them fail**

Run: `npx vitest run apps/forge/test/infra/jira-people.test.ts apps/forge/test/domain/adf.test.ts`
Expected: FAIL, modules not found.

- [ ] **Step 3: Implement `apps/forge/src/domain/adf.ts`**

```ts
export const SIGNATURE = '(sent with Seams)';

const text = (t: string) => ({ type: 'text', text: t });
const paragraph = (content: unknown[]) => ({ type: 'paragraph', content });

/** The ask comment: "Hi @name, <first line>", the other lines, then the signature. */
export function askAdf(recipientAccountId: string, message: string): unknown {
  const [first = '', ...rest] = message.split('\n').map((line) => line.trimEnd());
  return {
    type: 'doc',
    version: 1,
    content: [
      paragraph([
        text('Hi '),
        { type: 'mention', attrs: { id: recipientAccountId } },
        text(first ? `, ${first}` : ','),
      ]),
      ...rest.map((line) => paragraph(line ? [text(line)] : [])),
      paragraph([text(SIGNATURE)]),
    ],
  };
}
```

- [ ] **Step 4: Implement `apps/forge/src/infra/jira-people.ts`**

```ts
import { route } from '@forge/api';
import type { WaitedItemState } from '@seams/core';
import type { CommentsPort, Profile, UsersPort } from '../ports';
import { check, type JiraAs } from './jira';
import { changesOf, isoOf, statusDone } from './jira-items';
import { list, obj, str } from './json';

const USER_BATCH = 90;

export class JiraComments implements CommentsPort {
  constructor(private readonly jiraAs: JiraAs) {}

  async post(issueKey: string, body: unknown): Promise<{ id: string }> {
    const reply = obj(
      check(
        await this.jiraAs('user').request(route`/rest/api/3/issue/${issueKey}/comment`, {
          method: 'POST',
          body: { body },
        }),
        'comment post',
      ),
    );
    const id = str(reply.id);
    if (!id) throw new Error('comment post returned no id');
    return { id };
  }

  async waitedState(issueKey: string, otherKey: string): Promise<WaitedItemState> {
    const reply = await this.jiraAs('app').request(
      route`/rest/api/3/issue/${issueKey}?fields=status,issuelinks,parent,comment&expand=changelog`,
    );
    if (reply.status === 404) {
      return { exists: false, done: false, stillLinked: false, comments: [], changes: [] };
    }
    const issue = obj(check(reply, 'issue read'));
    const fields = obj(issue.fields);
    const linked =
      list(fields.issuelinks).some((l) => {
        const link = obj(l);
        return (
          str(obj(link.inwardIssue).key) === otherKey ||
          str(obj(link.outwardIssue).key) === otherKey
        );
      }) || str(obj(fields.parent).key) === otherKey;
    const comments = list(obj(fields.comment).comments).flatMap((raw) => {
      const c = obj(raw);
      const authorAccountId = str(obj(c.author).accountId);
      const createdAt = isoOf(c.created);
      return authorAccountId && createdAt ? [{ authorAccountId, createdAt }] : [];
    });
    return {
      exists: true,
      done: statusDone(fields),
      stillLinked: linked,
      comments,
      changes: changesOf(issue.changelog),
    };
  }
}

export class JiraUsers implements UsersPort {
  constructor(private readonly jiraAs: JiraAs) {}

  async profiles(accountIds: readonly string[]): Promise<Map<string, Profile>> {
    const out = new Map<string, Profile>();
    const unique = [...new Set(accountIds)];
    for (let i = 0; i < unique.length; i += USER_BATCH) {
      const params = new URLSearchParams();
      for (const id of unique.slice(i, i + USER_BATCH)) params.append('accountId', id);
      params.set('maxResults', String(USER_BATCH));
      const body = obj(
        check(await this.jiraAs('user').request(route`/rest/api/3/user/bulk?${params}`), 'user bulk'),
      );
      for (const raw of list(body.values)) {
        const u = obj(raw);
        const accountId = str(u.accountId);
        if (!accountId) continue;
        out.set(accountId, {
          accountId,
          name: str(u.displayName) || 'Unknown user',
          human: str(u.accountType) === 'atlassian',
        });
      }
    }
    return out;
  }
}
```

If the fake test shows that `route` does not accept a `URLSearchParams` value (the path contains `[object URLSearchParams]` or the call throws), fall back to `route\`/rest/api/3/user/bulk?${params.toString()}\``. If that string is URL-encoded a second time, build the query with one `route` per account id (`?accountId=${id}`) and merge the results. Record the outcome in the ledger as a ruling.

- [ ] **Step 5: Run the tests**

Run: `npx vitest run apps/forge && npm run lint && npm run build`
Expected: PASS, clean.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat(forge): ask comments, waited-item reads and user profiles

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Ask storage and app state

**Files:**
- Create: `apps/forge/src/infra/sql.ts`, `apps/forge/src/infra/forge-sql.ts`, `apps/forge/src/infra/kvs.ts`
- Test: `apps/forge/test/infra/sql.test.ts`, `apps/forge/test/infra/kvs.test.ts`

**Interfaces:**
- Consumes: `AskStore`, `StatePort`, `Settings`, `AskRecord`.
- Produces: `SqlRunner`, `MIGRATIONS`, `askOf(row): AskRecord`, `class SqlAskStore implements AskStore` (`constructor(sql: SqlRunner, ready: () => Promise<void>)`), `forgeSql`, `ensureSchema()`, `KeyValue`, `forgeKeyValue`, `readSettings(value): Settings`, `class KvsState implements StatePort`.

- [ ] **Step 1: Write the failing tests**

`apps/forge/test/infra/sql.test.ts`:
```ts
import type { AskRecord } from '@seams/core';
import { describe, expect, it } from 'vitest';
import { askOf, MIGRATIONS, SqlAskStore, type SqlRunner } from '../../src/infra/sql';

const ASK: AskRecord = {
  id: 'a1',
  createdAt: '2026-12-10T10:00:00.000Z',
  askerAccountId: 'lead',
  myTeamId: 'team-a',
  otherTeamId: 'team-b',
  kind: 'blocked_by',
  myIssueKey: 'APP-1',
  theirIssueKey: 'API-9',
  recipientAccountId: null,
  commentId: 'c1',
  status: 'open',
  answeredAt: null,
  resolvedAt: null,
  isDemo: false,
};

const dbRow = {
  id: 'a1',
  created_at: '2026-12-10T10:00:00.000Z',
  asker_account_id: 'lead',
  my_team_id: 'team-a',
  other_team_id: 'team-b',
  kind: 'blocked_by',
  my_issue_key: 'APP-1',
  their_issue_key: 'API-9',
  recipient_account_id: null,
  comment_id: 'c1',
  status: 'open',
  answered_at: null,
  resolved_at: null,
  is_demo: 0,
};

function runner(rows: Record<string, unknown>[] = []) {
  const seen: { statement: string; params: unknown[] }[] = [];
  const sql: SqlRunner = {
    rows: async (statement, params = []) => {
      seen.push({ statement, params });
      return rows;
    },
    run: async (statement, params = []) => {
      seen.push({ statement, params });
      return 1;
    },
  };
  return { sql, seen };
}

const ready = async () => {};

describe('ask storage', () => {
  it('keeps migrations append-only and named in order', () => {
    expect(MIGRATIONS.map(([name]) => name)).toEqual([
      'v001_create_ask',
      'v002_index_ask_team',
      'v003_index_ask_pair',
      'v004_index_ask_status',
    ]);
  });

  it('maps a database row, including a numeric boolean', () => {
    expect(askOf(dbRow)).toEqual(ASK);
    expect(askOf({ ...dbRow, is_demo: 1 }).isDemo).toBe(true);
  });

  it('inserts every column with parameters', async () => {
    const { sql, seen } = runner();
    await new SqlAskStore(sql, ready).insert(ASK);
    expect(seen[0]?.statement).toMatch(/^INSERT INTO ask \(/);
    expect(seen[0]?.params).toEqual([
      'a1', '2026-12-10T10:00:00.000Z', 'lead', 'team-a', 'team-b', 'blocked_by', 'APP-1', 'API-9',
      null, 'c1', 'open', null, null, false,
    ]);
  });

  it('reads unresolved asks and updates one', async () => {
    const { sql, seen } = runner([dbRow]);
    const store = new SqlAskStore(sql, ready);
    expect(await store.unresolved()).toEqual([ASK]);
    expect(seen[0]?.statement).toContain("status IN ('open', 'answered', 'stale')");
    await store.update('a1', { status: 'answered', answeredAt: '2026-12-10T12:00:00.000Z', resolvedAt: null });
    expect(seen[1]?.params).toEqual(['answered', '2026-12-10T12:00:00.000Z', null, 'a1']);
  });
});
```

`apps/forge/test/infra/kvs.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { type KeyValue, KvsState, readSettings } from '../../src/infra/kvs';

function memory(): KeyValue & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>();
  return {
    data,
    get: async (key) => data.get(key),
    set: async (key, value) => {
      data.set(key, value);
    },
    delete: async (key) => {
      data.delete(key);
    },
  };
}

describe('KvsState', () => {
  it('remembers the last team per person', async () => {
    const store = memory();
    const state = new KvsState(store);
    expect(await state.lastTeam('acc-1')).toBeNull();
    await state.saveLastTeam('acc-1', 'team-1');
    expect(await state.lastTeam('acc-1')).toBe('team-1');
    expect([...store.data.keys()]).toEqual(['team:acc-1']);
  });

  it('stores, reads and drops a cached page', async () => {
    const state = new KvsState(memory());
    await state.saveCachedPage('acc-1:team-1', { builtAt: 'x' });
    expect(await state.cachedPage('acc-1:team-1')).toEqual({ builtAt: 'x' });
    await state.dropCachedPage('acc-1:team-1');
    expect(await state.cachedPage('acc-1:team-1')).toBeUndefined();
  });

  it('defaults the stale threshold to 3 days and rejects odd values', async () => {
    expect(readSettings(undefined)).toEqual({ staleDays: 3 });
    expect(readSettings({ staleDays: 7 })).toEqual({ staleDays: 7 });
    expect(readSettings({ staleDays: 0 })).toEqual({ staleDays: 3 });
    expect(readSettings({ staleDays: 'x' })).toEqual({ staleDays: 3 });
  });
});
```

- [ ] **Step 2: Run to see them fail**

Run: `npx vitest run apps/forge/test/infra/sql.test.ts apps/forge/test/infra/kvs.test.ts`
Expected: FAIL, modules not found.

- [ ] **Step 3: Implement `apps/forge/src/infra/sql.ts`**

```ts
import type { AskRecord, AskStatus, SeamKind } from '@seams/core';
import type { AskStore } from '../ports';

export interface SqlRunner {
  rows(statement: string, params?: unknown[]): Promise<Record<string, unknown>[]>;
  /** Returns the number of affected rows. */
  run(statement: string, params?: unknown[]): Promise<number>;
}

/** Append only: never edit a migration that has been deployed. Times are ISO text. */
export const MIGRATIONS: readonly (readonly [string, string])[] = [
  [
    'v001_create_ask',
    `CREATE TABLE IF NOT EXISTS ask (
      id VARCHAR(36) NOT NULL PRIMARY KEY,
      created_at VARCHAR(30) NOT NULL,
      asker_account_id VARCHAR(128) NOT NULL,
      my_team_id VARCHAR(64) NOT NULL,
      other_team_id VARCHAR(64) NOT NULL,
      kind VARCHAR(32) NOT NULL,
      my_issue_key VARCHAR(32) NOT NULL,
      their_issue_key VARCHAR(32) NOT NULL,
      recipient_account_id VARCHAR(128) NULL,
      comment_id VARCHAR(32) NOT NULL,
      status VARCHAR(16) NOT NULL,
      answered_at VARCHAR(30) NULL,
      resolved_at VARCHAR(30) NULL,
      is_demo BOOLEAN NOT NULL DEFAULT FALSE
    )`,
  ],
  ['v002_index_ask_team', 'CREATE INDEX idx_ask_team ON ask (my_team_id, created_at)'],
  ['v003_index_ask_pair', 'CREATE INDEX idx_ask_pair ON ask (my_issue_key, their_issue_key)'],
  ['v004_index_ask_status', 'CREATE INDEX idx_ask_status ON ask (status)'],
];

const COLUMNS = [
  'id',
  'created_at',
  'asker_account_id',
  'my_team_id',
  'other_team_id',
  'kind',
  'my_issue_key',
  'their_issue_key',
  'recipient_account_id',
  'comment_id',
  'status',
  'answered_at',
  'resolved_at',
  'is_demo',
] as const;

const text = (value: unknown) => (typeof value === 'string' ? value : '');
const maybe = (value: unknown) => (typeof value === 'string' && value !== '' ? value : null);

export function askOf(row: Record<string, unknown>): AskRecord {
  return {
    id: text(row.id),
    createdAt: text(row.created_at),
    askerAccountId: text(row.asker_account_id),
    myTeamId: text(row.my_team_id),
    otherTeamId: text(row.other_team_id),
    kind: text(row.kind) as SeamKind,
    myIssueKey: text(row.my_issue_key),
    theirIssueKey: text(row.their_issue_key),
    recipientAccountId: maybe(row.recipient_account_id),
    commentId: text(row.comment_id),
    status: text(row.status) as AskStatus,
    answeredAt: maybe(row.answered_at),
    resolvedAt: maybe(row.resolved_at),
    isDemo: row.is_demo === true || Number(row.is_demo) === 1,
  };
}

export class SqlAskStore implements AskStore {
  constructor(
    private readonly sql: SqlRunner,
    private readonly ready: () => Promise<void>,
  ) {}

  async insert(ask: AskRecord): Promise<void> {
    await this.ready();
    await this.sql.run(
      `INSERT INTO ask (${COLUMNS.join(', ')}) VALUES (${COLUMNS.map(() => '?').join(', ')})`,
      [
        ask.id,
        ask.createdAt,
        ask.askerAccountId,
        ask.myTeamId,
        ask.otherTeamId,
        ask.kind,
        ask.myIssueKey,
        ask.theirIssueKey,
        ask.recipientAccountId,
        ask.commentId,
        ask.status,
        ask.answeredAt,
        ask.resolvedAt,
        ask.isDemo,
      ],
    );
  }

  async forTeam(myTeamId: string, sinceIso: string): Promise<AskRecord[]> {
    await this.ready();
    const rows = await this.sql.rows(
      'SELECT * FROM ask WHERE my_team_id = ? AND created_at >= ? ORDER BY created_at DESC LIMIT 500',
      [myTeamId, sinceIso],
    );
    return rows.map(askOf);
  }

  async forPair(myIssueKey: string, theirIssueKey: string): Promise<AskRecord[]> {
    await this.ready();
    const rows = await this.sql.rows(
      'SELECT * FROM ask WHERE my_issue_key = ? AND their_issue_key = ? ORDER BY created_at DESC LIMIT 20',
      [myIssueKey, theirIssueKey],
    );
    return rows.map(askOf);
  }

  async unresolved(): Promise<AskRecord[]> {
    await this.ready();
    const rows = await this.sql.rows(
      "SELECT * FROM ask WHERE status IN ('open', 'answered', 'stale') ORDER BY created_at LIMIT 200",
    );
    return rows.map(askOf);
  }

  async update(
    id: string,
    change: { status: AskStatus; answeredAt: string | null; resolvedAt: string | null },
  ): Promise<void> {
    await this.ready();
    await this.sql.run('UPDATE ask SET status = ?, answered_at = ?, resolved_at = ? WHERE id = ?', [
      change.status,
      change.answeredAt,
      change.resolvedAt,
      id,
    ]);
  }

  async deleteOlderThan(iso: string): Promise<number> {
    await this.ready();
    return this.sql.run('DELETE FROM ask WHERE created_at < ?', [iso]);
  }
}
```

- [ ] **Step 4: Implement `apps/forge/src/infra/forge-sql.ts`**

```ts
import { migrationRunner, sql, type UpdateQueryResponse } from '@forge/sql';
import { MIGRATIONS, type SqlRunner } from './sql';

export const forgeSql: SqlRunner = {
  async rows(statement, params = []) {
    const result = await sql
      .prepare<Record<string, unknown>>(statement)
      .bindParams(...params)
      .execute();
    return result.rows;
  },
  async run(statement, params = []) {
    const result = await sql
      .prepare<UpdateQueryResponse>(statement)
      .bindParams(...params)
      .execute();
    return Number((result.rows as Partial<UpdateQueryResponse> | undefined)?.affectedRows ?? 0);
  },
};

let ready: Promise<void> | null = null;

/** Runs pending migrations once per function instance; a failure is retried on the next call. */
export function ensureSchema(): Promise<void> {
  if (!ready) {
    for (const [name, statement] of MIGRATIONS) migrationRunner.enqueue(name, statement);
    ready = migrationRunner.run().then(
      (applied) => {
        if (applied.length > 0) {
          console.log(JSON.stringify({ level: 'info', message: 'migrations applied', applied }));
        }
      },
      (error: unknown) => {
        ready = null;
        throw error;
      },
    );
  }
  return ready;
}
```

- [ ] **Step 5: Implement `apps/forge/src/infra/kvs.ts`**

```ts
import { kvs } from '@forge/kvs';
import type { Settings, StatePort } from '../ports';

/** A key-value store with the calls Seams uses; @forge/kvs in production. */
export interface KeyValue {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
}

export const forgeKeyValue: KeyValue = {
  get: (key) => kvs.get(key),
  set: async (key, value) => {
    await kvs.set(key, value as never);
  },
  delete: async (key) => {
    await kvs.delete(key);
  },
};

export const DEFAULT_SETTINGS: Settings = { staleDays: 3 };

export function readSettings(value: unknown): Settings {
  const days = (value as { staleDays?: unknown } | undefined)?.staleDays;
  return typeof days === 'number' && Number.isInteger(days) && days >= 1 && days <= 30
    ? { staleDays: days }
    : DEFAULT_SETTINGS;
}

export class KvsState implements StatePort {
  constructor(private readonly store: KeyValue) {}

  async lastTeam(accountId: string): Promise<string | null> {
    const value = await this.store.get(`team:${accountId}`);
    return typeof value === 'string' ? value : null;
  }

  async saveLastTeam(accountId: string, teamId: string): Promise<void> {
    await this.store.set(`team:${accountId}`, teamId);
  }

  cachedPage(key: string): Promise<unknown> {
    return this.store.get(`page:${key}`);
  }

  async saveCachedPage(key: string, value: unknown): Promise<void> {
    await this.store.set(`page:${key}`, value);
  }

  async dropCachedPage(key: string): Promise<void> {
    await this.store.delete(`page:${key}`);
  }

  async settings(): Promise<Settings> {
    return readSettings(await this.store.get('settings'));
  }
}
```

- [ ] **Step 6: Run the tests**

Run: `npx vitest run apps/forge && npm run lint && npm run build`
Expected: PASS, clean.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat(forge): ask table, migrations and app state

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Page data service

**Files:**
- Create: `apps/forge/src/services/page.ts`
- Create: `apps/forge/test/fakes.ts`
- Test: `apps/forge/test/services/page.test.ts`

**Interfaces:**
- Consumes: `Deps` and every port, `buildSeams`, `summarizePairs`, `suggestContact`, `minusDays`, `SEAM_QUERIES`, `teamAri`, `teamIdOf`, error constants.
- Produces:
  - `PAGE_VERSION = 1`, `CACHE_MS = 300_000`, `ASK_WINDOW_DAYS = 180`
  - types `PageState = 'ok' | 'partial' | 'no_team' | 'no_seams' | 'graph_empty'`, `AskView`, `ContactView = Contact & { name: string | null }`, `SeamView = Seam & { contact: ContactView | null; ask: AskView | null; path: string[] }`, `Coverage`, `PageData`
  - `pageKey(accountId, teamId): string`, `seamRowOf(kind, row): GraphSeamRow | null`, `pathOf(seam, team): string[]`, `loadPage(input: { accountId: string; teamId?: string; refresh?: boolean }, d: Deps): Promise<PageData>`
  - `test/fakes.ts`: `makeFakes()` returning `{ deps, graph, items, comments, users, asks, state, logs }` with in-memory behaviour, used by Tasks 9, 10 and 11.

- [ ] **Step 1: Write `apps/forge/test/fakes.ts`**

```ts
import type { AskRecord, ItemFacts, TeamRef, WaitedItemState } from '@seams/core';
import type {
  CrossTeamLinks,
  CypherRow,
  Deps,
  GraphResult,
  Member,
  Profile,
  Settings,
} from '../src/ports';
import type { QueryName } from '../src/queries/cypher';

export const ME = 'acc-me';
export const PULSE: TeamRef = { id: 'c818b7e6-0000-4000-8000-000000000001', name: 'Team Pulse' };
export const ECHO: TeamRef = { id: '8c75f76a-0000-4000-8000-000000000002', name: 'Team Echo' };
export const NOW = '2026-12-14T10:00:00.000Z';

const okRows = <T>(rows: T[]): GraphResult<T> => ({ ok: true, rows, partial: false });

/** A blocked_by/blocking-shaped row. */
export function seamCells(mineKey: string, theirsKey: string, team: TeamRef = ECHO): CypherRow {
  return {
    mine: { ari: `ari:issue:${mineKey}`, type: 'JiraWorkItem', data: { key: mineKey } },
    theirs: { ari: `ari:issue:${theirsKey}`, type: 'JiraWorkItem', data: { key: theirsKey } },
    t2: {
      ari: `ari:cloud:identity::team/${team.id}`,
      type: 'AtlassianTeam',
      data: { displayName: team.name },
    },
  };
}

export function facts(key: string, over: Partial<ItemFacts> = {}): ItemFacts {
  return {
    key,
    done: false,
    assigneeAccountId: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    linkEvents: [],
    ...over,
  };
}

export function makeFakes() {
  const logs: { level: string; message: string; data?: Record<string, unknown> }[] = [];
  const graph = {
    teams: okRows<TeamRef>([PULSE]) as GraphResult<TeamRef>,
    members: okRows<Member>([{ accountId: 'acc-alana', name: 'Alana' }]) as GraphResult<Member>,
    cypher: new Map<QueryName, GraphResult<CypherRow>>(),
    calls: [] as { name: QueryName; ari: string }[],
  };
  const items = {
    fieldId: 'customfield_10001' as string | null,
    facts: new Map<string, ItemFacts>(),
    factsError: null as Error | null,
    links: { pairs: new Set<string>(), truncated: false } as CrossTeamLinks,
    linksError: null as Error | null,
  };
  const comments = {
    posted: [] as { issueKey: string; body: unknown }[],
    postError: null as Error | null,
    waited: new Map<string, WaitedItemState>(),
  };
  const users = { profiles: new Map<string, Profile>() };
  const asks = { rows: [] as AskRecord[], insertError: null as Error | null };
  const state = {
    lastTeam: new Map<string, string>(),
    pages: new Map<string, unknown>(),
    settings: { staleDays: 3 } as Settings,
  };
  let ids = 0;
  const deps: Deps = {
    log: {
      info: (message, data) => logs.push({ level: 'info', message, data }),
      warn: (message, data) => logs.push({ level: 'warn', message, data }),
    },
    clock: { now: () => NOW },
    newId: () => `ask-${++ids}`,
    graph: {
      cypher: async (name, ari) => {
        graph.calls.push({ name, ari });
        return graph.cypher.get(name) ?? okRows([]);
      },
      teamsOf: async () => graph.teams,
      membersOf: async () => graph.members,
    },
    items: {
      teamFieldId: async () => items.fieldId,
      facts: async (keys) => {
        if (items.factsError) throw items.factsError;
        return new Map(keys.flatMap((k) => (items.facts.has(k) ? [[k, items.facts.get(k) as ItemFacts]] : [])));
      },
      crossTeamBlocks: async () => {
        if (items.linksError) throw items.linksError;
        return items.links;
      },
    },
    comments: {
      post: async (issueKey, body) => {
        if (comments.postError) throw comments.postError;
        comments.posted.push({ issueKey, body });
        return { id: `c-${comments.posted.length}` };
      },
      waitedState: async (issueKey) => {
        const found = comments.waited.get(issueKey);
        if (!found) throw new Error(`no waited state for ${issueKey}`);
        return found;
      },
    },
    users: {
      profiles: async (ids) => new Map(ids.flatMap((id) => (users.profiles.has(id) ? [[id, users.profiles.get(id) as Profile]] : []))),
    },
    asks: {
      insert: async (ask) => {
        if (asks.insertError) throw asks.insertError;
        asks.rows.push(ask);
      },
      forTeam: async (teamId, since) => asks.rows.filter((a) => a.myTeamId === teamId && a.createdAt >= since),
      forPair: async (mine, theirs) => asks.rows.filter((a) => a.myIssueKey === mine && a.theirIssueKey === theirs),
      unresolved: async () => asks.rows.filter((a) => a.status !== 'resolved'),
      update: async (id, change) => {
        const row = asks.rows.find((a) => a.id === id);
        if (row) Object.assign(row, change);
      },
      deleteOlderThan: async (iso) => {
        const before = asks.rows.length;
        asks.rows = asks.rows.filter((a) => a.createdAt >= iso);
        return before - asks.rows.length;
      },
    },
    state: {
      lastTeam: async (acc) => state.lastTeam.get(acc) ?? null,
      saveLastTeam: async (acc, team) => {
        state.lastTeam.set(acc, team);
      },
      cachedPage: async (key) => state.pages.get(key),
      saveCachedPage: async (key, value) => {
        state.pages.set(key, value);
      },
      dropCachedPage: async (key) => {
        state.pages.delete(key);
      },
      settings: async () => state.settings,
    },
  };
  return { deps, graph, items, comments, users, asks, state, logs };
}
```

- [ ] **Step 2: Write the failing tests**

`apps/forge/test/services/page.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import {
  BUSY,
  NOT_READY,
  NOT_REGISTERED,
  PAGED_OUT,
  SOME_QUERIES_FAILED,
  STATUS_UNKNOWN,
} from '../../src/services/errors';
import { loadPage, pageKey, pathOf } from '../../src/services/page';
import { ECHO, facts, makeFakes, ME, NOW, PULSE, seamCells } from '../fakes';

function withOneSeam() {
  const f = makeFakes();
  f.graph.cypher.set('Q_BLOCKED_BY', { ok: true, rows: [seamCells('APP-38', 'API-39')], partial: false });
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
    for (const name of ['Q_BLOCKED_BY', 'Q_BLOCKING', 'Q_OUR_EPIC_THEIR_CHILD', 'Q_THEIR_EPIC_OUR_CHILD'] as const) {
      f.graph.cypher.set(name, { ok: false, kind: 'not_registered', message: 'x' });
    }
    await expect(loadPage({ accountId: ME }, f.deps)).rejects.toThrow(NOT_REGISTERED);
  });

  it('explains not_ready and throttled when every seam query fails that way', async () => {
    for (const [kind, message] of [['not_ready', NOT_READY], ['throttled', BUSY]] as const) {
      const f = makeFakes();
      for (const name of ['Q_BLOCKED_BY', 'Q_BLOCKING', 'Q_OUR_EPIC_THEIR_CHILD', 'Q_THEIR_EPIC_OUR_CHILD'] as const) {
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
    f.graph.cypher.set('Q_BLOCKED_BY', { ok: true, rows: [seamCells('APP-38', 'API-39')], partial: true });
    const page = await loadPage({ accountId: ME }, f.deps);
    expect(page.state).toBe('partial');
    expect(page.notes).toContain(PAGED_OUT);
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
});

describe('pathOf', () => {
  it('writes the graph path for each kind', () => {
    const base = { mineKey: 'APP-1', theirsKey: 'API-2', otherTeam: ECHO };
    expect(pathOf({ ...base, kind: 'blocking' }, PULSE)).toEqual(['Team Pulse', 'APP-1', 'blocks', 'API-2', 'Team Echo']);
    expect(pathOf({ ...base, kind: 'our_epic_their_child' }, PULSE)).toEqual(['Team Pulse', 'APP-1', 'parent of', 'API-2', 'Team Echo']);
    expect(pathOf({ ...base, kind: 'their_epic_our_child' }, PULSE)).toEqual(['Team Echo', 'API-2', 'parent of', 'APP-1', 'Team Pulse']);
  });
});
```

- [ ] **Step 3: Run to see them fail**

Run: `npx vitest run apps/forge/test/services/page.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 4: Implement `apps/forge/src/services/page.ts`**

```ts
import {
  type AskRecord,
  type AskStatus,
  buildSeams,
  type Contact,
  type GraphSeamRow,
  type ItemFacts,
  minusDays,
  type PairSummary,
  type Seam,
  type SeamKind,
  summarizePairs,
  suggestContact,
  type TeamRef,
} from '@seams/core';
import { teamAri, teamIdOf } from '../domain/ari';
import type { CypherRow, Deps, GraphFailure, GraphResult, Logger, Profile } from '../ports';
import { SEAM_QUERIES } from '../queries/cypher';
import {
  BUSY,
  COVERAGE_UNKNOWN,
  errorName,
  GRAPH_FAILED,
  isConsentRequest,
  NOT_READY,
  NOT_REGISTERED,
  PAGED_OUT,
  SOME_QUERIES_FAILED,
  STATUS_UNKNOWN,
  UserError,
} from './errors';

export const PAGE_VERSION = 1;
export const CACHE_MS = 5 * 60_000;
export const ASK_WINDOW_DAYS = 180;

export type PageState = 'ok' | 'partial' | 'no_team' | 'no_seams' | 'graph_empty';
export interface AskView {
  status: AskStatus;
  createdAt: string;
}
export type ContactView = Contact & { name: string | null };
export type SeamView = Seam & { contact: ContactView | null; ask: AskView | null; path: string[] };
export interface Coverage {
  graph: number;
  jira: number;
  truncated: boolean;
}
export interface PageData {
  version: number;
  teams: TeamRef[];
  team: TeamRef | null;
  seams: SeamView[];
  pairs: PairSummary[];
  coverage: Coverage | null;
  state: PageState;
  notes: string[];
  builtAt: string;
}

const KINDS = Object.keys(SEAM_QUERIES) as SeamKind[];

export const pageKey = (accountId: string, teamId: string) => `${accountId}:${teamId}`;

const text = (value: unknown) => (typeof value === 'string' ? value : '');

export function seamRowOf(kind: SeamKind, row: CypherRow): GraphSeamRow | null {
  const mineKey = text(row.mine?.data.key);
  const theirsKey = text(row.theirs?.data.key);
  const id = row.t2 ? teamIdOf(row.t2.ari) : null;
  const name = text(row.t2?.data.displayName);
  return mineKey && theirsKey && id && name ? { kind, mineKey, theirsKey, otherTeam: { id, name } } : null;
}

export function pathOf(
  seam: Pick<Seam, 'kind' | 'mineKey' | 'theirsKey' | 'otherTeam'>,
  team: TeamRef,
): string[] {
  const other = seam.otherTeam.name;
  switch (seam.kind) {
    case 'blocked_by':
      return [other, seam.theirsKey, 'blocks', seam.mineKey, team.name];
    case 'blocking':
      return [team.name, seam.mineKey, 'blocks', seam.theirsKey, other];
    case 'our_epic_their_child':
      return [team.name, seam.mineKey, 'parent of', seam.theirsKey, other];
    case 'their_epic_our_child':
      return [other, seam.theirsKey, 'parent of', seam.mineKey, team.name];
  }
}

function graphError(failures: { kind: GraphFailure }[], log: Logger): UserError {
  const kinds = new Set(failures.map((f) => f.kind));
  if (kinds.has('not_registered')) return new UserError(NOT_REGISTERED);
  if (kinds.has('not_ready')) return new UserError(NOT_READY);
  if (kinds.has('throttled')) return new UserError(BUSY);
  log.warn('graph failed', { kinds: [...kinds] });
  return new UserError(GRAPH_FAILED);
}

function readCached(value: unknown, nowIso: string): PageData | null {
  const page = value as Partial<PageData> | undefined;
  if (!page || page.version !== PAGE_VERSION || typeof page.builtAt !== 'string') return null;
  return Date.parse(nowIso) - Date.parse(page.builtAt) < CACHE_MS ? (page as PageData) : null;
}

function emptyPage(teams: TeamRef[], state: PageState, nowIso: string): PageData {
  return {
    version: PAGE_VERSION,
    teams,
    team: null,
    seams: [],
    pairs: [],
    coverage: null,
    state,
    notes: [],
    builtAt: nowIso,
  };
}

function sharedMembersOf(result: GraphResult<CypherRow>): Map<string, string[]> {
  const out = new Map<string, string[]>();
  if (!result.ok) return out;
  for (const row of result.rows) {
    const accountId = text(row.u?.data.accountId);
    const teamId = row.t2 ? teamIdOf(row.t2.ari) : null;
    if (!accountId || !teamId) continue;
    out.set(teamId, [...(out.get(teamId) ?? []), accountId]);
  }
  return out;
}

function latestAsk(asks: readonly AskRecord[], seam: Seam): AskView | null {
  const hit = asks
    .filter((a) => a.myIssueKey === seam.mineKey && a.theirIssueKey === seam.theirsKey)
    .sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0];
  return hit ? { status: hit.status, createdAt: hit.createdAt } : null;
}

const blockPairs = (seams: readonly Seam[]) =>
  new Set(
    seams
      .filter((s) => s.kind === 'blocked_by' || s.kind === 'blocking')
      .map((s) => [s.mineKey, s.theirsKey].sort().join('|')),
  ).size;

function rethrowConsent(error: unknown): void {
  if (isConsentRequest(error)) throw error;
}

async function buildTeamPage(
  accountId: string,
  team: TeamRef,
  teams: TeamRef[],
  d: Deps,
): Promise<PageData> {
  const ari = teamAri(team.id);
  const [shared, ...results] = await Promise.all([
    d.graph.cypher('Q_SHARED_MEMBERS', ari),
    ...KINDS.map((kind) => d.graph.cypher(SEAM_QUERIES[kind], ari)),
  ]);
  const failures = results.flatMap((r) => (r.ok ? [] : [r]));
  if (failures.length === results.length) throw graphError(failures, d.log);
  const notes: string[] = [];
  let partial = false;
  if (failures.length > 0) {
    partial = true;
    d.log.warn('some graph queries failed', { kinds: failures.map((f) => f.kind) });
    notes.push(SOME_QUERIES_FAILED);
  }
  if (results.some((r) => r.ok && r.partial)) {
    partial = true;
    notes.push(PAGED_OUT);
  }
  const rows = results.flatMap((result, i) =>
    result.ok
      ? result.rows.flatMap((row) => {
          const seamRow = seamRowOf(KINDS[i] as SeamKind, row);
          return seamRow ? [seamRow] : [];
        })
      : [],
  );

  const keys = [...new Set(rows.flatMap((r) => [r.mineKey, r.theirsKey]))];
  let facts = new Map<string, ItemFacts>();
  if (keys.length > 0) {
    try {
      facts = await d.items.facts(keys);
    } catch (error) {
      rethrowConsent(error);
      d.log.warn('jira facts failed', { error: errorName(error) });
      notes.push(STATUS_UNKNOWN);
      partial = true;
    }
  }
  const seams = buildSeams(team.id, rows, facts);

  const sharedByTeam = sharedMembersOf(shared);
  const candidates = seams.flatMap((s) =>
    s.weWait ? [s.waitingOnAssignee, ...(sharedByTeam.get(s.otherTeam.id) ?? [])] : [],
  );
  const ids = candidates.filter((id): id is string => !!id);
  let profiles = new Map<string, Profile>();
  let profilesKnown = true;
  if (ids.length > 0) {
    try {
      profiles = await d.users.profiles(ids);
    } catch (error) {
      rethrowConsent(error);
      d.log.warn('user profiles failed', { error: errorName(error) });
      profilesKnown = false;
    }
  }
  const isHuman = (id: string) => (profilesKnown ? profiles.get(id)?.human === true : true);

  const now = d.clock.now();
  const asks = await d.asks.forTeam(team.id, minusDays(now, ASK_WINDOW_DAYS));
  const views: SeamView[] = seams.map((seam) => {
    const contact = seam.weWait
      ? suggestContact({
          seam,
          myTeamName: team.name,
          viewerAccountId: accountId,
          sharedMemberIds: sharedByTeam.get(seam.otherTeam.id) ?? [],
          isHuman,
        })
      : null;
    return {
      ...seam,
      contact: contact
        ? { ...contact, name: contact.accountId ? (profiles.get(contact.accountId)?.name ?? null) : null }
        : null,
      ask: latestAsk(asks, seam),
      path: pathOf(seam, team),
    };
  });

  let coverage: PageData['coverage'] = null;
  let state: PageState = partial ? 'partial' : 'ok';
  const allEmpty = results.every((r) => r.ok && r.rows.length === 0);
  try {
    const fieldId = await d.items.teamFieldId();
    if (fieldId) {
      const jira = await d.items.crossTeamBlocks(team.id, fieldId);
      coverage = { graph: blockPairs(seams), jira: jira.pairs.size, truncated: jira.truncated };
      if (seams.length === 0 && !partial) {
        state = allEmpty && jira.pairs.size > 0 ? 'graph_empty' : 'no_seams';
      }
    } else if (seams.length === 0 && !partial) {
      state = 'no_seams';
    }
  } catch (error) {
    rethrowConsent(error);
    d.log.warn('coverage failed', { error: errorName(error) });
    notes.push(COVERAGE_UNKNOWN);
    if (seams.length === 0 && !partial) state = 'no_seams';
  }

  return {
    version: PAGE_VERSION,
    teams,
    team,
    seams: views,
    pairs: summarizePairs(seams, asks, now),
    coverage,
    state,
    notes,
    builtAt: now,
  };
}

/** The main page's data for the viewer and one of their teams (spec section 7). */
export async function loadPage(
  input: { accountId: string; teamId?: string; refresh?: boolean },
  d: Deps,
): Promise<PageData> {
  const now = d.clock.now();
  const teamsResult = await d.graph.teamsOf(input.accountId);
  if (!teamsResult.ok) throw graphError([teamsResult], d.log);
  const teams = [...teamsResult.rows].sort((a, b) => a.name.localeCompare(b.name));
  if (teams.length === 0) return emptyPage(teams, 'no_team', now);

  const wanted = input.teamId ?? (await d.state.lastTeam(input.accountId));
  const team = teams.find((t) => t.id === wanted) ?? (teams[0] as TeamRef);
  if (input.teamId === team.id) await d.state.saveLastTeam(input.accountId, team.id);

  const key = pageKey(input.accountId, team.id);
  if (!input.refresh) {
    const cached = readCached(await d.state.cachedPage(key), now);
    if (cached) return { ...cached, teams };
  }
  const page = await buildTeamPage(input.accountId, team, teams, d);
  await d.state.saveCachedPage(key, page);
  return page;
}
```

- [ ] **Step 5: Run the tests**

Run: `npx vitest run apps/forge && npm run lint && npm run build`
Expected: PASS, clean.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat(forge): page data with coverage, access check and contacts

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: Asks and the hourly check

**Files:**
- Create: `apps/forge/src/services/asks.ts`, `apps/forge/src/services/sweep.ts`
- Test: `apps/forge/test/services/asks.test.ts`, `apps/forge/test/services/sweep.test.ts`

**Interfaces:**
- Consumes: `loadPage`, `pageKey`, `SeamView`, `askAdf`, `recentlyAsked`, `nextAskState`, `minusDays`, `DAY_MS`, error constants, fakes.
- Produces: `MAX_MESSAGE = 2000`, `defaultMessage(seam: SeamView, myTeamName: string): string`, `askDraft(input: { accountId; teamId; seamId }, d): Promise<AskDraft>` with `AskDraft { seam: SeamView; recipients: Member[]; suggestedAccountId: string | null; message: string }`, `sendAsk(input: { accountId; teamId; seamId; recipientAccountId; message }, d): Promise<AskRecord>`, `RETENTION_DAYS = 180`, `sweepAsks(d): Promise<{ checked: number; changed: number; failed: number; deleted: number }>`.

- [ ] **Step 1: Write the failing tests**

`apps/forge/test/services/asks.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { askDraft, defaultMessage, sendAsk } from '../../src/services/asks';
import { ALREADY_ASKED, BAD_MESSAGE, BAD_RECIPIENT, NOT_OPEN, NOT_RECORDED } from '../../src/services/errors';
import { loadPage, pageKey } from '../../src/services/page';
import { facts, makeFakes, ME, PULSE, seamCells } from '../fakes';

const SEAM = 'blocked_by:APP-38:API-39';

function setup() {
  const f = makeFakes();
  f.graph.cypher.set('Q_BLOCKED_BY', { ok: true, rows: [seamCells('APP-38', 'API-39')], partial: false });
  f.graph.cypher.set('Q_BLOCKING', { ok: true, rows: [seamCells('APP-50', 'API-51')], partial: false });
  f.items.facts.set('APP-38', facts('APP-38', { linkEvents: [{ relatedKey: 'API-39', at: '2026-12-09T08:00:00.000Z' }] }));
  f.items.facts.set('API-39', facts('API-39', { assigneeAccountId: 'acc-alana' }));
  f.items.facts.set('APP-50', facts('APP-50'));
  f.items.facts.set('API-51', facts('API-51'));
  f.users.profiles.set('acc-alana', { accountId: 'acc-alana', name: 'Alana', human: true });
  return f;
}

const send = (over: Record<string, unknown> = {}) => ({
  accountId: ME,
  teamId: PULSE.id,
  seamId: SEAM,
  recipientAccountId: 'acc-alana',
  message: 'APP-38 is blocked. ETA?',
  ...over,
});

describe('askDraft', () => {
  it('suggests the contact and writes the default message', async () => {
    const draft = await askDraft({ accountId: ME, teamId: PULSE.id, seamId: SEAM }, setup().deps);
    expect(draft.suggestedAccountId).toBe('acc-alana');
    expect(draft.recipients).toEqual([{ accountId: 'acc-alana', name: 'Alana' }]);
    expect(draft.message).toBe(
      'APP-38 (Team Pulse) has been blocked by this issue since 9 Dec. Could you share an ETA, or what you need from us?',
    );
  });

  it('refuses seams where the other team waits on us, and unknown seams', async () => {
    const f = setup();
    await expect(askDraft({ accountId: ME, teamId: PULSE.id, seamId: 'blocking:APP-50:API-51' }, f.deps)).rejects.toThrow(NOT_OPEN);
    await expect(askDraft({ accountId: ME, teamId: PULSE.id, seamId: 'blocked_by:APP-1:API-1' }, f.deps)).rejects.toThrow(NOT_OPEN);
  });
});

describe('sendAsk', () => {
  it('posts on the waited-on item, then stores the ask and drops the page cache', async () => {
    const f = setup();
    await loadPage({ accountId: ME, teamId: PULSE.id }, f.deps);
    const ask = await sendAsk(send(), f.deps);
    expect(f.comments.posted[0]?.issueKey).toBe('API-39');
    expect(ask).toMatchObject({
      id: 'ask-1',
      askerAccountId: ME,
      myTeamId: PULSE.id,
      kind: 'blocked_by',
      myIssueKey: 'APP-38',
      theirIssueKey: 'API-39',
      recipientAccountId: 'acc-alana',
      commentId: 'c-1',
      status: 'open',
      isDemo: false,
    });
    expect(f.asks.rows).toHaveLength(1);
    expect(f.state.pages.has(pageKey(ME, PULSE.id))).toBe(false);
  });

  it('refuses a second ask within 24 hours before posting', async () => {
    const f = setup();
    await sendAsk(send(), f.deps);
    await expect(sendAsk(send(), f.deps)).rejects.toThrow(ALREADY_ASKED);
    expect(f.comments.posted).toHaveLength(1);
  });

  it('checks the message and the recipient', async () => {
    const f = setup();
    await expect(sendAsk(send({ message: '   ' }), f.deps)).rejects.toThrow(BAD_MESSAGE);
    await expect(sendAsk(send({ message: 'x'.repeat(2001) }), f.deps)).rejects.toThrow(BAD_MESSAGE);
    await expect(sendAsk(send({ recipientAccountId: 'acc-stranger' }), f.deps)).rejects.toThrow(BAD_RECIPIENT);
    expect(f.comments.posted).toHaveLength(0);
  });

  it('stores nothing when the comment fails', async () => {
    const f = setup();
    f.comments.postError = new Error('403');
    await expect(sendAsk(send(), f.deps)).rejects.toThrow('403');
    expect(f.asks.rows).toHaveLength(0);
  });

  it('says so when the comment posted but the ask could not be stored', async () => {
    const f = setup();
    f.asks.insertError = new Error('sql down');
    await expect(sendAsk(send(), f.deps)).rejects.toThrow(NOT_RECORDED);
    expect(f.comments.posted).toHaveLength(1);
  });
});

describe('defaultMessage', () => {
  it('words epic-child seams and unknown dates', async () => {
    const draft = await askDraft({ accountId: ME, teamId: PULSE.id, seamId: SEAM }, setup().deps);
    expect(
      defaultMessage({ ...draft.seam, kind: 'our_epic_their_child', since: null }, 'Team Pulse'),
    ).toBe('This issue is part of APP-38, an epic Team Pulse is waiting on. Could you share an ETA, or what you need from us?');
  });
});
```

`apps/forge/test/services/sweep.test.ts`:
```ts
import type { AskRecord } from '@seams/core';
import { describe, expect, it } from 'vitest';
import { sweepAsks } from '../../src/services/sweep';
import { ECHO, makeFakes, ME, PULSE } from '../fakes';

const ask = (over: Partial<AskRecord>): AskRecord => ({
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
  ...over,
});

const quiet = { exists: true, done: false, stillLinked: true, comments: [], changes: [] };

describe('sweepAsks', () => {
  it('moves asks to their next state, keeps going after a failure, and deletes old asks', async () => {
    const f = makeFakes();
    f.asks.rows.push(
      ask({ id: 'answered', theirIssueKey: 'API-1' }),
      ask({ id: 'broken', theirIssueKey: 'API-2' }),
      ask({ id: 'stale', theirIssueKey: 'API-3', createdAt: '2026-12-01T10:00:00.000Z' }),
      ask({ id: 'old', theirIssueKey: 'API-4', createdAt: '2026-01-01T10:00:00.000Z', status: 'resolved' }),
    );
    f.comments.waited.set('API-1', { ...quiet, comments: [{ authorAccountId: 'acc-alana', createdAt: '2026-12-13T12:00:00.000Z' }] });
    f.comments.waited.set('API-3', quiet);
    const result = await sweepAsks(f.deps);
    expect(result).toEqual({ checked: 3, changed: 2, failed: 1, deleted: 1 });
    expect(f.asks.rows.find((a) => a.id === 'answered')).toMatchObject({ status: 'answered', answeredAt: '2026-12-13T12:00:00.000Z' });
    expect(f.asks.rows.find((a) => a.id === 'stale')?.status).toBe('stale');
    expect(f.logs.some((l) => l.level === 'warn' && l.data?.askId === 'broken')).toBe(true);
  });
});
```

- [ ] **Step 2: Run to see them fail**

Run: `npx vitest run apps/forge/test/services/asks.test.ts apps/forge/test/services/sweep.test.ts`
Expected: FAIL, modules not found.

- [ ] **Step 3: Implement `apps/forge/src/services/asks.ts`**

```ts
import { type AskRecord, recentlyAsked } from '@seams/core';
import { askAdf } from '../domain/adf';
import type { Deps, Member } from '../ports';
import {
  ALREADY_ASKED,
  BAD_MESSAGE,
  BAD_RECIPIENT,
  errorName,
  NOT_OPEN,
  NOT_RECORDED,
  UserError,
} from './errors';
import { loadPage, pageKey, type SeamView } from './page';

export const MAX_MESSAGE = 2000;

export interface AskDraft {
  seam: SeamView;
  recipients: Member[];
  suggestedAccountId: string | null;
  message: string;
}

const dayMonth = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export function defaultMessage(seam: SeamView, myTeamName: string): string {
  const ask = 'Could you share an ETA, or what you need from us?';
  const since = seam.since ? ` since ${dayMonth(seam.since)}` : '';
  if (seam.kind === 'our_epic_their_child') {
    return `This issue is part of ${seam.mineKey}, an epic ${myTeamName} is waiting on${since}. ${ask}`;
  }
  return `${seam.mineKey} (${myTeamName}) has been blocked by this issue${since}. ${ask}`;
}

async function findSeam(input: { accountId: string; teamId: string; seamId: string }, d: Deps) {
  const page = await loadPage({ accountId: input.accountId, teamId: input.teamId }, d);
  const seam = page.seams.find((s) => s.id === input.seamId);
  if (!page.team || page.team.id !== input.teamId || !seam || !seam.weWait) {
    throw new UserError(NOT_OPEN);
  }
  return { seam, team: page.team };
}

/** What the Ask dialog shows: who can be asked and a message to start from. */
export async function askDraft(
  input: { accountId: string; teamId: string; seamId: string },
  d: Deps,
): Promise<AskDraft> {
  const { seam, team } = await findSeam(input, d);
  const members = await d.graph.membersOf(seam.otherTeam.id);
  const recipients = members.ok ? members.rows.filter((m) => m.accountId !== input.accountId) : [];
  const suggested = seam.contact?.accountId ?? null;
  if (suggested && !recipients.some((r) => r.accountId === suggested)) {
    recipients.unshift({ accountId: suggested, name: seam.contact?.name ?? 'Suggested contact' });
  }
  return { seam, recipients, suggestedAccountId: suggested, message: defaultMessage(seam, team.name) };
}

/** Posts the ask as the viewer on the waited-on item, then records it (spec section 8). */
export async function sendAsk(
  input: {
    accountId: string;
    teamId: string;
    seamId: string;
    recipientAccountId: string;
    message: string;
  },
  d: Deps,
): Promise<AskRecord> {
  const message = input.message.trim();
  if (message === '' || message.length > MAX_MESSAGE) throw new UserError(BAD_MESSAGE);
  const draft = await askDraft(input, d);
  if (!draft.recipients.some((r) => r.accountId === input.recipientAccountId)) {
    throw new UserError(BAD_RECIPIENT);
  }
  const { seam } = draft;
  const now = d.clock.now();
  const earlier = await d.asks.forPair(seam.mineKey, seam.theirsKey);
  if (recentlyAsked(earlier, seam.mineKey, seam.theirsKey, now)) throw new UserError(ALREADY_ASKED);

  const comment = await d.comments.post(seam.waitingOnKey, askAdf(input.recipientAccountId, message));
  const ask: AskRecord = {
    id: d.newId(),
    createdAt: now,
    askerAccountId: input.accountId,
    myTeamId: input.teamId,
    otherTeamId: seam.otherTeam.id,
    kind: seam.kind,
    myIssueKey: seam.mineKey,
    theirIssueKey: seam.theirsKey,
    recipientAccountId: input.recipientAccountId,
    commentId: comment.id,
    status: 'open',
    answeredAt: null,
    resolvedAt: null,
    isDemo: false,
  };
  try {
    await d.asks.insert(ask);
  } catch (error) {
    d.log.warn('ask insert failed', { error: errorName(error) });
    throw new UserError(NOT_RECORDED);
  }
  await d.state.dropCachedPage(pageKey(input.accountId, input.teamId));
  return ask;
}
```

Plan 2 sets `isDemo` from the demo project key when it adds the seeder.

- [ ] **Step 4: Implement `apps/forge/src/services/sweep.ts`**

```ts
import { DAY_MS, minusDays, nextAskState } from '@seams/core';
import type { Deps } from '../ports';
import { errorName } from './errors';

export const RETENTION_DAYS = 180;

/** The hourly check: each unresolved ask moves to its next state; old asks are deleted. */
export async function sweepAsks(
  d: Deps,
): Promise<{ checked: number; changed: number; failed: number; deleted: number }> {
  const now = d.clock.now();
  const { staleDays } = await d.state.settings();
  const asks = await d.asks.unresolved();
  let changed = 0;
  let failed = 0;
  for (const ask of asks) {
    try {
      const item = await d.comments.waitedState(ask.theirIssueKey, ask.myIssueKey);
      const next = nextAskState(ask, item, now, staleDays * DAY_MS);
      if (
        next.status !== ask.status ||
        next.answeredAt !== ask.answeredAt ||
        next.resolvedAt !== ask.resolvedAt
      ) {
        await d.asks.update(ask.id, next);
        changed += 1;
      }
    } catch (error) {
      failed += 1;
      d.log.warn('ask check failed', { askId: ask.id, error: errorName(error) });
    }
  }
  const deleted = await d.asks.deleteOlderThan(minusDays(now, RETENTION_DAYS));
  const result = { checked: asks.length, changed, failed, deleted };
  d.log.info('ask check done', result);
  return result;
}
```

- [ ] **Step 5: Run the tests**

Run: `npx vitest run apps/forge && npm run lint && npm run build`
Expected: PASS, clean.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat(forge): send tracked asks and check them hourly

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: Resolvers, wiring and manifest

**Files:**
- Create: `apps/forge/src/handlers/context.ts`, `apps/forge/src/handlers/respond.ts`, `apps/forge/src/handlers/resolvers.ts`
- Create: `apps/forge/src/infra/platform.ts`, `apps/forge/src/infra/deps.ts`, `apps/forge/src/index.ts`
- Create: `apps/forge/manifest.yml`
- Test: `apps/forge/test/handlers/resolvers.test.ts`, `apps/forge/test/manifest.test.ts`

**Interfaces:**
- Consumes: services from Tasks 9 and 10, every adapter.
- Produces: resolver calls `getPage({ teamId?, refresh? })`, `askDraft({ teamId, seamId })`, `sendAsk({ teamId, seamId, recipientAccountId, message })`, each answering `{ ok: true, data } | { ok: false, error }`. Exports `pageResolver`, `hourlySweep`, `onLifecycle`.

- [ ] **Step 1: Write the failing tests**

`apps/forge/test/handlers/resolvers.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { pageCalls } from '../../src/handlers/resolvers';
import { GENERIC_ERROR } from '../../src/handlers/respond';
import { PICK_TEAM } from '../../src/services/errors';
import { makeFakes, ME, PULSE } from '../fakes';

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
    expect(await calls.askDraft?.({ payload: { teamId: 'x" OR 1', seamId: 'blocked_by:A-1:B-2' }, context: ctx })).toEqual({ ok: false, error: PICK_TEAM });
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
```

`apps/forge/test/manifest.test.ts`:
```ts
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

interface Manifest {
  app: { id: string; runtime: { name: string } };
  permissions: { scopes: string[]; external?: unknown };
  modules: Record<string, { key: string; function?: string; handler?: string; resolver?: { function: string }; resource?: string }[]>;
  resources: { key: string; path: string }[];
  remotes?: unknown;
}

const manifest = parse(
  readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8').replace(/\r\n/g, '\n'),
) as Manifest;

describe('manifest', () => {
  it('keeps Runs on Atlassian: no egress, no remote, no web trigger', () => {
    expect(manifest.permissions.external).toBeUndefined();
    expect(manifest.remotes).toBeUndefined();
    expect(Object.keys(manifest.modules).filter((k) => k.startsWith('webtrigger'))).toEqual([]);
    expect(manifest.app.runtime.name).toBe('nodejs24.x');
    expect(manifest.app.id).toMatch(/^ari:cloud:ecosystem::app\/[0-9a-f-]{36}$/);
  });

  it('asks for the minimum scopes', () => {
    expect(manifest.permissions.scopes).toEqual([
      'read:jira-work',
      'write:jira-work',
      'read:jira-user',
      'storage:app',
      'read:graph:user:atlassian',
      'read:graph:team:atlassian',
      'read:graph:issue:jira',
    ]);
  });

  it('points every function and resource reference at a declaration', () => {
    const functions = new Set((manifest.modules.function ?? []).map((f) => f.key));
    const resources = new Set(manifest.resources.map((r) => r.key));
    for (const [name, list] of Object.entries(manifest.modules)) {
      if (name === 'function' || name === 'sql') continue;
      for (const m of list) {
        const fn = m.resolver?.function ?? m.function;
        if (fn) expect(functions.has(fn), `${name}.${m.key}`).toBe(true);
        if (m.resource) expect(resources.has(m.resource), `${name}.${m.key}`).toBe(true);
      }
    }
  });
});
```

- [ ] **Step 2: Run to see them fail**

Run: `npx vitest run apps/forge/test/handlers apps/forge/test/manifest.test.ts`
Expected: FAIL, modules and manifest not found.

- [ ] **Step 3: Implement the handlers**

`apps/forge/src/handlers/respond.ts`:
```ts
import type { Logger } from '../ports';
import { errorName, isConsentRequest, UserError } from '../services/errors';

export type Reply<T> = { ok: true; data: T } | { ok: false; error: string };

export const GENERIC_ERROR = 'Seams could not finish this. Nothing was changed. Try again.';

/** Every resolver call answers with data or a safe message; other errors are logged by name. */
export async function respond<T>(log: Logger, what: string, run: () => Promise<T>): Promise<Reply<T>> {
  try {
    return { ok: true, data: await run() };
  } catch (error) {
    if (error instanceof UserError) return { ok: false, error: error.message };
    if (isConsentRequest(error)) throw error;
    log.warn(`${what} failed`, { error: errorName(error) });
    return { ok: false, error: GENERIC_ERROR };
  }
}
```

`apps/forge/src/handlers/context.ts`:
```ts
import { TEAM_ID_RE } from '../domain/ari';
import { PICK_TEAM, UserError } from '../services/errors';

const SEAM_ID_RE =
  /^(blocked_by|blocking|our_epic_their_child|their_epic_our_child):[A-Z][A-Z0-9_]+-\d+:[A-Z][A-Z0-9_]+-\d+$/;
const ACCOUNT_RE = /^[A-Za-z0-9:_-]{1,128}$/;

const obj = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

/** A field of the payload the browser sent. */
export const field = (payload: unknown, name: string): unknown => obj(payload)[name];

/** The caller, from the trusted Forge context. */
export function callerOf(context: unknown): string {
  const accountId = obj(context).accountId;
  if (typeof accountId !== 'string' || !ACCOUNT_RE.test(accountId)) {
    throw new UserError('Open Seams from Jira while signed in.');
  }
  return accountId;
}

export function teamIdFrom(value: unknown): string {
  if (typeof value !== 'string' || !TEAM_ID_RE.test(value)) throw new UserError(PICK_TEAM);
  return value;
}

export const optionalTeamId = (value: unknown): string | undefined =>
  value === undefined || value === null || value === '' ? undefined : teamIdFrom(value);

export function seamIdFrom(value: unknown): string {
  if (typeof value !== 'string' || !SEAM_ID_RE.test(value)) {
    throw new UserError('This dependency is no longer open. Refresh Seams.');
  }
  return value;
}

export function accountIdFrom(value: unknown): string {
  if (typeof value !== 'string' || !ACCOUNT_RE.test(value)) {
    throw new UserError('Pick someone from the list.');
  }
  return value;
}
```

`apps/forge/src/handlers/resolvers.ts`:
```ts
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
```

The test "refuses a malformed team id" checks `askDraft` because `teamIdFrom` runs before any graph call. `callerOf` throws a `UserError` with an empty context, so `getPage` answers `ok: false`.

- [ ] **Step 4: Implement platform, deps and index**

`apps/forge/src/infra/platform.ts`:
```ts
import api, { getAppContext } from '@forge/api';
import { appIdOf } from '../domain/ari';
import type { Logger } from '../ports';
import type { GraphTransport } from './graph';

/** One JSON line per log entry; never issue text, names or emails. */
export const consoleLog: Logger = {
  info: (message, data) => console.log(JSON.stringify({ level: 'info', message, ...data })),
  warn: (message, data) => console.warn(JSON.stringify({ level: 'warn', message, ...data })),
};

/** The graph as the viewer. A non-JSON reply becomes a GraphQL-style error. */
export const forgeGraph: GraphTransport = async (query, variables) => {
  const response = await api.asUser().requestTeamworkGraph(query, variables);
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    const hint = response.status === 429 ? ' too many requests' : '';
    return { errors: [{ message: `HTTP ${response.status}${hint}` }] };
  }
};

/** This app's UUID, read from the invocation context. */
export function currentAppId(): string | null {
  try {
    const ari = getAppContext().appAri as unknown as { appId?: unknown; toString(): string };
    return typeof ari.appId === 'string' ? ari.appId : appIdOf(String(ari));
  } catch {
    return null;
  }
}
```

`apps/forge/src/infra/deps.ts`:
```ts
import { randomUUID } from 'node:crypto';
import type { Deps } from '../ports';
import { KEYS, keyLookup } from '../queries/registry';
import { ensureSchema, forgeSql } from './forge-sql';
import { GraphClient } from './graph';
import { forgeJiraAs } from './jira';
import { JiraWorkItems } from './jira-items';
import { JiraComments, JiraUsers } from './jira-people';
import { forgeKeyValue, KvsState } from './kvs';
import { consoleLog, currentAppId, forgeGraph } from './platform';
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
  };
}
```

`apps/forge/src/index.ts`:
```ts
import Resolver from '@forge/resolver';
import { type Call, pageCalls } from './handlers/resolvers';
import { forgeDeps } from './infra/deps';
import { ensureSchema } from './infra/forge-sql';
import { sweepAsks } from './services/sweep';

function resolverOf(calls: Record<string, (call: Call) => Promise<unknown>>) {
  const resolver = new Resolver();
  for (const [name, run] of Object.entries(calls)) {
    resolver.define(name, ({ payload, context }) => run({ payload, context }) as never);
  }
  return resolver.getDefinitions();
}

export const pageResolver = resolverOf(pageCalls(forgeDeps));

export async function hourlySweep(): Promise<void> {
  await sweepAsks(forgeDeps());
}

/** Install and upgrade: create the table before the first ask. */
export async function onLifecycle(): Promise<void> {
  await ensureSchema();
}
```

- [ ] **Step 5: Write `apps/forge/manifest.yml`**

The app id is a placeholder until Task 13 registers the app (`forge register` rewrites it).
```yaml
app:
  id: ari:cloud:ecosystem::app/00000000-0000-4000-8000-000000000000
  runtime:
    name: nodejs24.x
permissions:
  scopes:
    - read:jira-work
    - write:jira-work
    - read:jira-user
    - storage:app
    - read:graph:user:atlassian
    - read:graph:team:atlassian
    - read:graph:issue:jira
modules:
  jira:globalPage:
    - key: seams-page
      resource: page
      resolver:
        function: page-resolver-fn
      title: Seams
  scheduledTrigger:
    - key: hourly-ask-check
      function: sweep-fn
      interval: hour
  trigger:
    - key: on-app-lifecycle
      function: lifecycle-fn
      events:
        - avi:forge:installed:app
        - avi:forge:upgraded:app
  sql:
    - key: main
      engine: mysql
  function:
    - key: page-resolver-fn
      handler: index.pageResolver
    - key: sweep-fn
      handler: index.hourlySweep
      timeoutSeconds: 300
    - key: lifecycle-fn
      handler: index.onLifecycle
resources:
  - key: page
    path: static/page
```

- [ ] **Step 6: Run the tests**

Run: `npx vitest run && npm run lint && npm run build`
Expected: all tests PASS; lint and build clean.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat(forge): resolvers, wiring and manifest

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: First Custom UI page

**Files:**
- Create: `apps/forge/ui/tsconfig.json`, `apps/forge/ui/vite.config.ts`
- Create: `apps/forge/ui/page/index.html`, `apps/forge/ui/page/main.tsx`, `apps/forge/ui/page/App.tsx`, `apps/forge/ui/page/AskDialog.tsx`, `apps/forge/ui/page/api.ts`, `apps/forge/ui/page/format.ts`, `apps/forge/ui/page/styles.css`
- Modify: `apps/forge/package.json` (`build` adds `&& npm run build:ui`)
- Test: `apps/forge/test/ui/format.test.ts`

**Interfaces:**
- Consumes: resolver calls from Task 11; types `PageData`, `SeamView`, `AskDraft`, `Coverage`, `AskView`.
- Produces: `ageText(sinceIso: string | null, nowMs: number): string`, `askText(ask: AskView | null, nowMs: number): string`, `coverageText(c: Coverage | null): string`, `KIND_LABEL`, `STATE_TEXT`. Plan 2 replaces the look but keeps these helpers.

- [ ] **Step 1: Write the failing test**

`apps/forge/test/ui/format.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { ageText, askText, coverageText } from '../../ui/page/format';

const NOW = Date.parse('2026-12-14T10:00:00.000Z');

describe('format', () => {
  it('writes ages in minutes, hours, then days', () => {
    expect(ageText('2026-12-14T09:58:00.000Z', NOW)).toBe('2m');
    expect(ageText('2026-12-13T09:00:00.000Z', NOW)).toBe('25h');
    expect(ageText('2026-12-09T10:00:00.000Z', NOW)).toBe('5d');
    expect(ageText(null, NOW)).toBe('unknown');
  });

  it('writes ask states', () => {
    expect(askText(null, NOW)).toBe('Not asked');
    expect(askText({ status: 'open', createdAt: '2026-12-14T07:00:00.000Z' }, NOW)).toBe('Asked 3h ago');
    expect(askText({ status: 'stale', createdAt: '2026-12-10T10:00:00.000Z' }, NOW)).toBe('No reply for 4d');
    expect(askText({ status: 'answered', createdAt: '2026-12-10T10:00:00.000Z' }, NOW)).toBe('Answered');
  });

  it('writes the coverage line', () => {
    expect(coverageText({ graph: 7, jira: 9, truncated: false })).toBe(
      'Graph sees 7 of 9 cross-team links. New links take about a minute; older links may not be synced.',
    );
    expect(coverageText({ graph: 3, jira: 3, truncated: false })).toBe('Graph sees all 3 cross-team links.');
    expect(coverageText({ graph: 3, jira: 100, truncated: true })).toBe('Graph sees 3 of at least 100 cross-team links.');
    expect(coverageText(null)).toBe('');
  });
});
```

- [ ] **Step 2: Run to see it fail**

Run: `npx vitest run apps/forge/test/ui`
Expected: FAIL, module not found.

- [ ] **Step 3: Write `format.ts` and `api.ts`**

`apps/forge/ui/page/format.ts`:
```ts
import type { SeamKind } from '@seams/core';
import type { AskView, Coverage, PageState } from '../../src/services/page';

export function ageText(sinceIso: string | null, nowMs: number): string {
  if (!sinceIso) return 'unknown';
  const minutes = Math.floor(Math.max(0, nowMs - Date.parse(sinceIso)) / 60_000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

export function askText(ask: AskView | null, nowMs: number): string {
  if (!ask) return 'Not asked';
  switch (ask.status) {
    case 'open':
      return `Asked ${ageText(ask.createdAt, nowMs)} ago`;
    case 'stale':
      return `No reply for ${ageText(ask.createdAt, nowMs)}`;
    case 'answered':
      return 'Answered';
    case 'resolved':
      return 'Resolved';
  }
}

export function coverageText(c: Coverage | null): string {
  if (!c) return '';
  if (c.truncated) return `Graph sees ${c.graph} of at least ${c.jira} cross-team links.`;
  if (c.graph >= c.jira) return `Graph sees all ${c.jira} cross-team links.`;
  return `Graph sees ${c.graph} of ${c.jira} cross-team links. New links take about a minute; older links may not be synced.`;
}

export const KIND_LABEL: Record<SeamKind, string> = {
  blocked_by: 'Blocks',
  blocking: 'Blocks',
  our_epic_their_child: 'Epic child',
  their_epic_our_child: 'Epic child',
};

export const STATE_TEXT: Partial<Record<PageState, string>> = {
  no_team: 'You are not in any team yet. Join a team in Atlassian Teams to see its seams.',
  no_seams: 'No seams for this team.',
  graph_empty:
    'The graph has no data for this team yet. It may still be syncing, or the app may lack access.',
};
```

`apps/forge/ui/page/api.ts`:
```ts
import { invoke } from '@forge/bridge';

type Reply<T> = { ok: true; data: T } | { ok: false; error: string };

export async function call<T>(name: string, payload: Record<string, unknown> = {}): Promise<T> {
  const reply = (await invoke(name, payload)) as Reply<T>;
  if (!reply.ok) throw new Error(reply.error);
  return reply.data;
}
```

- [ ] **Step 4: Write the page**

`apps/forge/ui/page/index.html`:
```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Seams</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="./main.tsx"></script>
  </body>
</html>
```

`apps/forge/ui/page/main.tsx`:
```tsx
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

const root = document.getElementById('root');
if (root) createRoot(root).render(<App />);
```

`apps/forge/ui/page/AskDialog.tsx`:
```tsx
import { useEffect, useState } from 'react';
import type { AskDraft } from '../../src/services/asks';
import { call } from './api';

interface Props {
  teamId: string;
  seamId: string;
  onClose: (sent: boolean) => void;
}

export function AskDialog({ teamId, seamId, onClose }: Props) {
  const [draft, setDraft] = useState<AskDraft | null>(null);
  const [recipient, setRecipient] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    call<AskDraft>('askDraft', { teamId, seamId }).then(
      (d) => {
        setDraft(d);
        setRecipient(d.suggestedAccountId ?? d.recipients[0]?.accountId ?? '');
        setMessage(d.message);
      },
      (e: Error) => setError(e.message),
    );
  }, [teamId, seamId]);

  const send = async () => {
    setBusy(true);
    setError('');
    try {
      await call('sendAsk', { teamId, seamId, recipientAccountId: recipient, message });
      onClose(true);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="dialog" role="dialog" aria-modal="true" aria-label="Ask the other team">
      <h2>Ask {draft?.seam.otherTeam.name ?? 'the other team'}</h2>
      {draft && (
        <>
          <p className="muted">
            Comment on {draft.seam.waitingOnKey}. {draft.seam.contact?.reason}
          </p>
          <label>
            To
            <select value={recipient} onChange={(e) => setRecipient(e.target.value)}>
              {draft.recipients.map((r) => (
                <option key={r.accountId} value={r.accountId}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Message
            <textarea rows={5} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} />
          </label>
          <p className="muted">Posted as you, starting with a mention, ending with "(sent with Seams)".</p>
        </>
      )}
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button type="button" onClick={() => onClose(false)} disabled={busy}>
          Cancel
        </button>
        <button type="button" className="primary" onClick={send} disabled={!draft || !recipient || busy}>
          {busy ? 'Sending' : 'Send'}
        </button>
      </div>
    </div>
  );
}
```

`apps/forge/ui/page/App.tsx`:
```tsx
import { useCallback, useEffect, useState } from 'react';
import type { PageData, SeamView } from '../../src/services/page';
import { AskDialog } from './AskDialog';
import { call } from './api';
import { ageText, askText, coverageText, KIND_LABEL, STATE_TEXT } from './format';

function SeamRow({ seam, onAsk, now }: { seam: SeamView; onAsk?: () => void; now: number }) {
  const [why, setWhy] = useState(false);
  return (
    <li className="seam">
      <div className="row">
        <strong>{seam.weWait ? seam.theirsKey : seam.mineKey}</strong>
        <span className="tag">{KIND_LABEL[seam.kind]}</span>
        <span>{seam.otherTeam.name}</span>
        <span className="muted">waiting {ageText(seam.since, now)}</span>
        {seam.unowned && <span className="tag warn">Unowned</span>}
        <span className="muted">{seam.weWait ? askText(seam.ask, now) : ''}</span>
      </div>
      <div className="row">
        <span className="muted">
          {seam.weWait ? `Blocks our ${seam.mineKey}` : `Our ${seam.mineKey} holds up ${seam.theirsKey}`}
          {seam.contact ? ` · ${seam.contact.name ?? ''} ${seam.contact.reason}` : ''}
        </span>
      </div>
      <div className="row">
        {onAsk && (
          <button type="button" className="primary" onClick={onAsk}>
            Ask
          </button>
        )}
        <button type="button" onClick={() => setWhy(!why)} aria-expanded={why}>
          Why
        </button>
      </div>
      {why && <p className="path">{seam.path.join(' → ')}</p>}
    </li>
  );
}

export function App() {
  const [page, setPage] = useState<PageData | null>(null);
  const [error, setError] = useState('');
  const [asking, setAsking] = useState<string | null>(null);
  const now = Date.now();

  const load = useCallback(async (teamId?: string, refresh = false) => {
    setError('');
    try {
      setPage(await call<PageData>('getPage', { teamId, refresh }));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (error && !page) return <p className="error">{error}</p>;
  if (!page) return <p className="muted">Loading seams…</p>;

  const waiting = page.seams.filter((s) => s.weWait);
  const theirs = page.seams.filter((s) => !s.weWait);
  return (
    <main>
      <header className="row">
        <h1>Seams</h1>
        {page.teams.length > 0 && (
          <select
            aria-label="Team"
            value={page.team?.id ?? ''}
            onChange={(e) => void load(e.target.value)}
          >
            {page.teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        )}
        <button type="button" onClick={() => void load(page.team?.id, true)}>
          Refresh
        </button>
      </header>
      <p className="muted">{coverageText(page.coverage)}</p>
      {page.notes.map((n) => (
        <p key={n} className="note">
          {n}
        </p>
      ))}
      {error && <p className="error">{error}</p>}
      {STATE_TEXT[page.state] && <p>{STATE_TEXT[page.state]}</p>}
      {waiting.length > 0 && (
        <section>
          <h2>Waiting on other teams</h2>
          <ul>
            {waiting.map((s) => (
              <SeamRow key={s.id} seam={s} now={now} onAsk={() => setAsking(s.id)} />
            ))}
          </ul>
        </section>
      )}
      {theirs.length > 0 && (
        <section>
          <h2>Other teams waiting on us</h2>
          <ul>
            {theirs.map((s) => (
              <SeamRow key={s.id} seam={s} now={now} />
            ))}
          </ul>
        </section>
      )}
      {asking && page.team && (
        <AskDialog
          teamId={page.team.id}
          seamId={asking}
          onClose={(sent) => {
            setAsking(null);
            if (sent) void load(page.team?.id, true);
          }}
        />
      )}
    </main>
  );
}
```

`apps/forge/ui/page/styles.css`:
```css
body { font-family: system-ui, sans-serif; margin: 16px; color: #172b4d; }
.row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.muted { color: #626f86; }
.error { color: #ae2a19; }
.note { background: #fff7d6; padding: 6px 8px; border-radius: 4px; }
.tag { border: 1px solid #c1c7d0; border-radius: 4px; padding: 0 6px; font-size: 12px; }
.tag.warn { border-color: #e2b203; }
ul { list-style: none; padding: 0; }
.seam { border-bottom: 1px solid #ebecf0; padding: 10px 0; }
.path { font-family: ui-monospace, monospace; font-size: 12px; }
button { padding: 4px 10px; border: 1px solid #c1c7d0; border-radius: 4px; background: #fff; cursor: pointer; }
button.primary { background: #0c66e4; color: #fff; border-color: #0c66e4; }
.dialog { position: fixed; inset: 10% 20%; background: #fff; border: 1px solid #c1c7d0; border-radius: 8px; padding: 16px; box-shadow: 0 8px 24px rgb(0 0 0 / 20%); overflow: auto; }
.dialog label { display: flex; flex-direction: column; gap: 4px; margin: 8px 0; }
```

- [ ] **Step 5: Write the UI build config**

`apps/forge/ui/tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2023", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "jsx": "react-jsx",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "isolatedModules": true,
    "resolveJsonModule": true,
    "skipLibCheck": true,
    "noEmit": true,
    "types": ["node"]
  },
  "include": ["page", "vite.config.ts"]
}
```

`apps/forge/ui/vite.config.ts`:
```ts
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: here('./page'),
  base: './',
  plugins: [react()],
  build: { outDir: here('../static/page'), emptyOutDir: true },
});
```

In `apps/forge/package.json` set `"build": "tsc -p tsconfig.json --noEmit && npm run build:ui"`.

- [ ] **Step 6: Run the checks**

Run: `npm install && npx vitest run && npm run check`
Expected: all tests PASS; `apps/forge/static/page/index.html` exists after the build; lint clean.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat(ui): first Seams page with asks

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 13: Register, deploy and check live on the dev site

**Files:**
- Modify: `apps/forge/manifest.yml` (`app.id`), `apps/forge/src/queries/keys.json`
- Create: `docs/proof/plan-1/live-check.md`

This task works on the live dev site. The site host and the Jira tab come from `.claude/handoff/TAKEOVER.md` in the Nightround repo. Never write them into a committed file. Do not type any credential: if a sign-in page appears, ask the user to sign in.

- [ ] **Step 1: Register the app in the Vestiarion developer space**

Run (from `apps/forge`, with Node 24.22.2 first on `PATH`): `npx forge register --help`
Then register "Seams" in the developer space whose id is `d7e9711e-cc5c-4661-94e1-0ca358cfe72f`, using the flag the help shows (for example `--developer-space-id`). If the CLI only offers an interactive prompt, stop and ask the user to run `npx forge register Seams` in a terminal and pick Vestiarion.
Expected: `manifest.yml` `app.id` now holds the new app ARI; `npx vitest run apps/forge/test/manifest.test.ts` still passes.

- [ ] **Step 2: Build, deploy and install**

Run: `npm run build && cd apps/forge && npx forge deploy -e development --non-interactive && npx forge install -e development --product jira --site <dev site host> --non-interactive`
Expected: deploy succeeds; install succeeds, or reports already installed.

- [ ] **Step 3: Register the queries**

Run: `node scripts/register-snippet.ts <app uuid>`. Paste the printed snippet into the signed-in Jira tab of the dev site (Chrome `javascript_tool`). It returns a JSON entry: merge it into `apps/forge/src/queries/keys.json`.
Run: `npx vitest run apps/forge/test/queries` → PASS (hashes match). Then redeploy: `npx forge deploy -e development --non-interactive`.

- [ ] **Step 4: Seed one blocks seam and one epic-child seam**

In the signed-in Jira tab, with same-origin REST, as in the spike:
- Pick two open test issues A and B in a scratch project. Set the Team field of A to team 1 and of B to team 2: two seeded teams that the admin is a member of. Create a `Blocks` link where B blocks A.
- Try an epic-child pair: create an Epic in team 2, set its Team field, and set A's parent to it. If the project type does not allow it, record that, skip it, and leave epic seams to Plan 2's demo data.
Record the start time. Wait about two minutes for graph sync.

- [ ] **Step 5: Check the page**

Open the Seams global page (Apps menu) in Chrome and take a screenshot.
Expected:
- Team 1 shows B under "Waiting on other teams", with team 2, the waiting time, and a contact or "No assignee" reason.
- Why shows the path.
- The coverage line shows the graph count against Jira (for example "all 1").
- Switching to team 2 shows A under "Other teams waiting on us".

If the graph reports an `after` type error, change `$a: String` in `CYPHER_QUERY` to the type the error names, add a test, and record a ruling. If the app id read fails (the page says queries are not registered although keys.json has them), check `getAppContext().appAri` in the logs and fix `currentAppId`.

- [ ] **Step 6: Send an ask**

Press Ask on B, keep the suggested text and choose a recipient. Do not message real people outside the test site: pick the admin's own test colleague or a seeded account. Press Send.
Expected:
- The page shows "Asked 0m ago".
- B has the comment ("Hi @…, … (sent with Seams)").
- Pressing Ask again and Send answers "This was already asked in the last 24 hours."

- [ ] **Step 7: Save the masked proof and clean up**

Write `docs/proof/plan-1/live-check.md` with: date and time, the sync delay you saw, the page states seen, the coverage line, the ask result and the duplicate refusal, the epic-child outcome, and the log lines for `page read` and errors (counts and kinds only). Replace site host, account ids and team ids with placeholders such as `<site>`, `<team-1>`.
Then remove the test link, Team values, epic and comment you created (same-origin REST DELETE/PUT), and check they are gone.
Run: `grep -rniE "atlassian\.net|[0-9a-f]{24}|557058:" docs apps/forge/src || echo clean`
Expected: `clean`. The 24-hex pattern catches account ids. UUIDs in `keys.json` are app ids and query keys, which are fine.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "chore: register Seams, add query keys and live check proof

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Plan 1 is done when Task 13's proof is committed and `npm run check` is green.
