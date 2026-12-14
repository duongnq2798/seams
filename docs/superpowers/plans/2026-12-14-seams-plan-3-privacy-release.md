# Seams Plan 3: personal data, release, listing, video and Devpost

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship Seams for judging and for real users: the judge-facing fixes left by the Plan 2 review, weekly personal data reporting with erasure of closed accounts, `PRIVACY.md`, `README.md` and `JUDGES.md`, a live check on the development site, the production deploy with its installation link, the public repository, a separate listing app id with its Marketplace listing, the demo video and the Devpost entry.

**Architecture:** Same layers as Plans 1 and 2 (`packages/core` pure; `apps/forge` with domain, services, infra, handlers, ui). Personal data reporting is a pure domain module (`domain/personal-data.ts`: find account IDs, newest time per account, batches, due rule, stored record) and one service (`services/privacy.ts`) over three ports: the asks table, the key-value state and a new `PrivacyPort` that wraps `privacy.reportPersonalData`. It runs from a weekly scheduled trigger and once after install or upgrade, sends at most 90 accounts per request, resumes a cycle a refusal stopped, and erases every trace of a closed account. Release work (Tasks 6 to 11) is live work in the developer console, Jira, Chrome, YouTube, the Marketplace and Devpost, each outward step asked first.

**Tech Stack:** TypeScript 7, vitest 5, Biome 2, Forge CLI 15.1.0, `@forge/api` 8.5 (`privacy.reportPersonalData`), `@forge/kvs` 2.1 (`kvs.query` with `WhereConditions.beginsWith`), Forge SQL, React 18 Custom UI, Playwright over CDP for the video, ElevenLabs text to speech and Remotion 4.0.544 for the edit.

**Spec:** `docs/superpowers/specs/2026-12-14-seams-design.md` (sections 5, 8, 15, 16, 17 and 18 drive this plan). Plans 1 and 2 are merged on `main` (02111ce). Live proof so far: `docs/proof/plan-1/live-check.md`, `docs/proof/plan-2/live-check.md`.

## Global Constraints

- Repository text is English only. Chat with the user is Vietnamese.
- Never commit: the development site's hostname, cloud ids, Atlassian account IDs, any email other than `@example.com`, a Windows user path, the builder's real name (write "the admin"). Proof files are masked before they are committed (Task 6 Step 1).
- Never type a password, API token or credential; the user signs in. Never solve a CAPTCHA.
- Ask the user in chat, and wait for a clear yes, before each of: a production deploy, enabling sharing or creating an installation link, creating a public repository or pushing to it, creating the listing app, submitting the Marketplace listing, publishing the video, creating a new Atlassian site, saving anything on Devpost, and submitting on Devpost.
- Live tests never ping real people: test asks go only to the bot account the Plan 2 live check used.
- Runs on Atlassian: no `permissions.external`, no `remotes`, no web trigger (`test/manifest.test.ts`).
- Scopes after this plan: the eight of Plan 2 plus `report:personal-data` (spec section 16 lists the eight; personal data reporting needs the ninth: https://developer.atlassian.com/platform/forge/user-privacy-guidelines/).
- Personal data reporting (same page): every app that stores personal data reports it; the default cycle is 7 days and an account is not reported more often; at most 90 accounts per request; a `closed` answer requires erasing that account's personal data.
- Asks older than 180 days are deleted by the hourly check (spec section 8, unchanged).
- Forge CLI runs with Node 24.22.2 first on `PATH`; Node 24.12 fails. Run it from `apps/forge`.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Devpost: category Apps for Software Teams, bonus Best apps with Teamwork Graph integration; video under 5 minutes, public on YouTube; deadline 23 Dec 2026, 03:00 ICT.

## Review Focus

1. One person stored in three places (asker of one ask, recipient of another, named inside a cached page): reported once, with the newest time any of them was written. Test: Task 3, "reports every stored account once, with the newest time it was written".
2. A closed account that is also the demo's lead and the owner of cached pages: every trace is erased, the demo still loads and removes, and the erased marker is never reported. Test: Task 3, "erases a closed account everywhere Seams keeps it".
3. A report stopped by a 429 after the first batch: the next run sends only the accounts after the last answered batch, never an account twice in one cycle. Test: Task 3, "stops on a 429 and resumes after the last answered batch".
4. A cached page or stored record of an unexpected shape (an older page version, a string, an array): account IDs are still found where they are, and a stored report that does not fit reads as none. Tests: Task 2, "finds account IDs at any depth and ignores everything else" and "reads a stored report, or none when it does not fit".
5. The listing deploy swaps the manifest's app id for one deploy only: the committed manifest always carries the Codegeist entry's id, and the listing app has its own registered queries. Test: Task 7, `test/listing-app.test.ts`.

## Decisions this plan makes

| # | Decision | Why |
|---|---|---|
| 1 | Report the account IDs in the asks table, the per-person last team, the cached pages (owner and every account ID inside) and the demo lead. | The guidelines give no exemption for short-lived caches, and cached pages hold other people's account IDs (contacts, assignees). |
| 2 | Erasing a closed account deletes the asks that person made, clears them as recipient, deletes their last team and every cached page they own or that names them, and replaces the demo lead with `erased-account`. | Nothing else in Seams stores a person. The ask comments live in Jira, which handles its own erasure. |
| 3 | An `updated` answer drops the cached pages that name the account. | Names in cached pages may be stale; a page is rebuilt on the next visit. |
| 4 | A refused request with 429, 5xx or no status stops the run; the open cycle resumes at the next run. Any other 4xx skips that batch, notes the status, and goes on. | Same rule Nightround proved live; a request refused for its content would be refused again forever. |
| 5 | The report also runs after install and upgrade (15 s budget), not only weekly. | Lets the live check (Task 6) see a real report without waiting a week; the due rule stops early repeats. |
| 6 | Plan 2 review minors fixed here: 3 (generic error wording), 4 (no Team field: next step), 5 (failed team read shows a note, not "Join"), 7 (partial team name asks back), and the Remove demo notice for a project left alone (a Plan 2 final ruling). | Each is something a judge can meet on the demo path. |
| 7 | Plan 2 review minors not fixed: 1 (Why keeps the query name, spec section 9), 2 (three value imports from `src/` into `ui/`; the Cypher text in the bundle is public anyway once the repository is), 6 (overflow chip on hover; the demo has at most four teams), 9 (action caller fallback to the payload context; hardening only, and the Plan 2 live check did not record which source Rovo used), 10 (an ask from the panel changes the main page's team). | None shows on the judge path; each costs a test cycle the deadline does not need. |

## File map

| File | Task | Responsibility |
|---|---|---|
| `apps/forge/src/services/errors.ts` | 1 | New messages: `TEAMS_UNREAD`, `didYouMean`; next step in `NO_TEAM_FIELD` |
| `apps/forge/src/handlers/respond.ts` | 1 | Neutral `GENERIC_ERROR` |
| `apps/forge/src/services/agent.ts` | 1 | `chooseTeam` asks back on a partial match |
| `apps/forge/src/services/page.ts` | 1 | `PanelData.teamsKnown`, note on a failed team read |
| `apps/forge/src/services/demo.ts` | 1 | Exported `RemoveResult` |
| `apps/forge/ui/shared/format.ts` | 1, 4 | `panelIntro` reads `teamsKnown`; `removedText`; `reportText` |
| `apps/forge/ui/admin/Admin.tsx` | 1, 4 | Remove demo notice; Privacy section |
| `apps/forge/src/domain/personal-data.ts` | 2 | Pure: account IDs, newest times, batches, due rule, stored record |
| `apps/forge/src/ports.ts` | 3 | `AskStore.accountRows/eraseAccount`, `StatePort` personal data calls, `PrivacyPort`, `Deps.privacy` |
| `apps/forge/src/infra/sql.ts` | 3 | Account rows and erasure in the asks table |
| `apps/forge/src/infra/kvs.ts` | 3 | `KeyValue.list`, personal entries, erasure, last report |
| `apps/forge/src/infra/privacy.ts` | 3 | `forgePrivacy` over `privacy.reportPersonalData` |
| `apps/forge/src/services/privacy.ts` | 3 | `reportPersonalData`, `eraseAccount` |
| `apps/forge/src/infra/deps.ts`, `src/index.ts`, `manifest.yml` | 4 | Wiring, weekly trigger, lifecycle run, scope |
| `apps/forge/src/services/admin.ts` | 4 | `AdminView.privacy` |
| `PRIVACY.md`, `README.md`, `JUDGES.md` | 5 | Public docs |
| `docs/marketplace/listing.md` | 5 | Listing text |
| `docs/proof/plan-3/` | 6 to 11 | Masked live proof |
| `apps/forge/listing.json`, `apps/forge/scripts/deploy-listing.sh`, `apps/forge/test/listing-app.test.ts` | 7 | The listing app id and its one-deploy swap |
| `docs/submission/` | 9, 10 | Video sources and script, Devpost draft |

---

### Task 1: Judge-facing fixes from the Plan 2 review

**Files:**
- Modify: `apps/forge/src/services/errors.ts`, `apps/forge/src/handlers/respond.ts`, `apps/forge/src/services/agent.ts`, `apps/forge/src/services/page.ts`, `apps/forge/src/services/demo.ts`, `apps/forge/src/ports.ts`, `apps/forge/ui/shared/format.ts`, `apps/forge/ui/admin/Admin.tsx`
- Test: `apps/forge/test/handlers/resolvers.test.ts`, `apps/forge/test/services/agent.test.ts`, `apps/forge/test/services/page.test.ts`, `apps/forge/test/services/demo.test.ts`, `apps/forge/test/ui/format.test.ts`

**Interfaces:**
- Consumes: Plan 2's `chooseTeam`, `matchTeam`, `loadPanel`, `panelIntro`, `removeDemo` (returns `{ projectKey, asks, trashed }`).
- Produces: `TEAMS_UNREAD: string`, `didYouMean(team: TeamRef, teams: readonly TeamRef[]): string`, `PanelData.teamsKnown: boolean`, `export interface RemoveResult { projectKey: string; asks: number; trashed: boolean }` in `services/demo.ts`, `removedText(r: RemoveResult): string` in `ui/shared/format.ts`.

Set up the shell once per session:
```bash
export PATH=/c/Users/eric/AppData/Roaming/nvm/v24.22.2:$PATH
cd /e/1Hackathon2026/seams
```

- [ ] **Step 1: Write the failing tests**

In `apps/forge/test/handlers/resolvers.test.ts`, after the test `hides unexpected errors behind a safe message`, add:
```ts
  // Plan 2 review minor 3: a demo step can fail after some writes, so never say nothing changed.
  it('says only that it could not finish, never that nothing changed', () => {
    expect(GENERIC_ERROR).toBe('Seams could not finish this. Try again.');
  });
```

In `apps/forge/test/services/agent.test.ts`, add `didYouMean` to the import from `../../src/services/errors`, and inside `describe('chooseTeam', ...)` add:
```ts
  // Plan 2 review minor 7: "Legal" must not answer for "Legal Ops" without asking.
  it('asks back when a name only partly matches one team', () => {
    const legalOps = { id: 'team-legal-ops', name: 'Legal Ops' };
    const teams = [PULSE, legalOps];
    expect(() => chooseTeam(teams, 'Legal')).toThrow(didYouMean(legalOps, teams));
    expect(chooseTeam(teams, 'legal  ops')).toEqual(legalOps);
    expect(didYouMean(legalOps, teams)).toBe(
      'Did you mean Legal Ops? Your teams: Team Pulse and Legal Ops.',
    );
  });
```

In `apps/forge/test/services/page.test.ts`, add `TEAMS_UNREAD` to the import from `../../src/services/errors`, and inside `describe('loadPanel', ...)` add:
```ts
  // Plan 2 review minor 5: a failed team read must not tell a member to join their own team.
  it('hides Ask with a note when the viewer’s teams cannot be read', async () => {
    const f = withOneSeam();
    f.graph.cypher.set('Q_ITEM_TEAMS', { ok: true, rows: [ownerCells(PULSE)], partial: false });
    f.graph.teams = { ok: false, kind: 'error', message: 'down' };
    const panel = await loadPanel(where, f.deps);
    expect(panel).toMatchObject({ team: PULSE, canAsk: false, teamsKnown: false });
    expect(panel.notes).toContain(TEAMS_UNREAD);
    f.graph.teams = { ok: true, rows: [PULSE], partial: false };
    expect(await loadPanel(where, f.deps)).toMatchObject({ canAsk: true, teamsKnown: true });
  });
```

In `apps/forge/test/services/demo.test.ts`, inside `describe('Load demo', ...)` add:
```ts
  // Plan 2 review minor 4: the message must say what to do.
  it('tells the admin how to get a Team field', () => {
    expect(NO_TEAM_FIELD).toBe(
      'This site has no Team field, so Seams cannot give demo work to teams. The Team field comes with Atlassian Teams: ask an organization admin to turn on Teams for this site, then press Load demo again.',
    );
  });
```

In `apps/forge/test/ui/format.test.ts`, add `removedText` to the import from `../../ui/shared/format`. In the test `opens the panel with who owns the item, and why Ask is missing`, after the last `expect`, add:
```ts
    expect(
      panelIntro({
        issueKey: 'APP-1',
        team,
        canAsk: false,
        seams: weWait,
        state: 'ok',
        teamsKnown: false,
      }),
    ).toBe('Owned by Team Pulse.');
```
and add a new test after it:
```ts
  // Plan 2 final ruling: say so when Remove demo left a reused key's project alone.
  it('says what Remove demo did', () => {
    expect(removedText({ projectKey: 'SEAM', asks: 1, trashed: true })).toBe(
      'The demo is removed: project SEAM is in the Jira trash, 1 ask deleted.',
    );
    expect(removedText({ projectKey: 'SEAMA', asks: 0, trashed: false })).toBe(
      "The demo is removed, 0 asks deleted. Project SEAMA was left alone: it is no longer the demo's project.",
    );
  });
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx vitest run apps/forge/test/handlers/resolvers.test.ts apps/forge/test/services/agent.test.ts apps/forge/test/services/page.test.ts apps/forge/test/services/demo.test.ts apps/forge/test/ui/format.test.ts`
Expected: FAIL in all five files: the generic message, `didYouMean is not a function`, `teamsKnown` undefined, the `NO_TEAM_FIELD` text, `removedText is not a function`; `panelIntro` still adds the Join line.

- [ ] **Step 3: Implement**

`apps/forge/src/handlers/respond.ts`:
```ts
export const GENERIC_ERROR = 'Seams could not finish this. Try again.';
```

`apps/forge/src/services/errors.ts`: replace `NO_TEAM_FIELD` and add two exports at the end of the file:
```ts
export const NO_TEAM_FIELD =
  'This site has no Team field, so Seams cannot give demo work to teams. The Team field comes with Atlassian Teams: ask an organization admin to turn on Teams for this site, then press Load demo again.';
```
```ts
export const TEAMS_UNREAD = 'Seams could not read your teams, so Ask is hidden. Refresh to try again.';
export const didYouMean = (team: TeamRef, teams: readonly TeamRef[]) =>
  `Did you mean ${team.name}? Your teams: ${teamList(teams)}.`;
```

`apps/forge/src/services/agent.ts`: import `didYouMean` from `./errors`, and in `chooseTeam` replace the line `if (found.length === 1) return found[0] as TeamRef;` with:
```ts
    if (found.length === 1) {
      const only = found[0] as TeamRef;
      const want = norm(name);
      // A team found only because its name contains the words: ask, never guess (review minor 7).
      if (want === 'team' || norm(only.name) === want || teams.length === 1) return only;
      throw new UserError(didYouMean(only, teams));
    }
```

`apps/forge/src/services/page.ts`: import `TEAMS_UNREAD` from `./errors`. In `interface PanelData`, after `canAsk: boolean;` add:
```ts
  /** False when the viewer's teams could not be read, so canAsk says nothing about membership. */
  teamsKnown: boolean;
```
In `loadPanel`, add `teamsKnown: true,` to the `no_team` return object after `canAsk: false,`, and replace the final `return { ... }` with:
```ts
  return {
    issueKey: input.issueKey,
    team,
    canAsk: teams.some((t) => t.id === team.id),
    teamsKnown: mine.ok,
    seams,
    state: seams.length > 0 ? 'ok' : 'no_seams',
    notes: mine.ok ? page.notes : [...page.notes, TEAMS_UNREAD],
  };
```

`apps/forge/src/services/demo.ts`: above `removeDemo`, add
```ts
export interface RemoveResult {
  projectKey: string;
  asks: number;
  /** False when the key's project was not the demo's, so it was left alone. */
  trashed: boolean;
}
```
and change `removeDemo`'s return type to `Promise<RemoveResult>`.

`apps/forge/src/ports.ts`: in `interface AskStore`, delete the line `/** Takes the 24-hour ask claim for an item pair; false when someone holds it. Atomic. */` (the next doc comment replaces it; the two were stacked by the Plan 2 fix pass).

`apps/forge/ui/shared/format.ts`: add `type RemoveResult` to the type imports from `../../src/services/demo` (add the import line if the file has none: `import type { RemoveResult } from '../../src/services/demo';`). Change `panelIntro`:
```ts
export function panelIntro(
  p: Pick<PanelData, 'issueKey' | 'team' | 'canAsk' | 'seams' | 'state'> & {
    teamsKnown?: boolean;
  },
): string {
  if (p.state === 'no_team' || !p.team) {
    return `No team owns ${p.issueKey} in the Teamwork Graph yet, so Seams has nothing to show. Set its Team field to see its cross-team dependencies.`;
  }
  if (p.state === 'no_seams') return 'No cross-team dependencies.';
  const join =
    !p.canAsk && p.teamsKnown !== false && p.seams.some((s) => s.weWait)
      ? ` Join ${p.team.name} to ask other teams from here.`
      : '';
  return `Owned by ${p.team.name}.${join}`;
}

/** What Remove demo did, shown on the admin page. */
export function removedText(r: RemoveResult): string {
  const asks = `${r.asks} ${r.asks === 1 ? 'ask' : 'asks'} deleted`;
  return r.trashed
    ? `The demo is removed: project ${r.projectKey} is in the Jira trash, ${asks}.`
    : `The demo is removed, ${asks}. Project ${r.projectKey} was left alone: it is no longer the demo's project.`;
}
```

`apps/forge/ui/admin/Admin.tsx`:
- import `type RemoveResult` with the other types from `../../src/services/demo`, and `removedText` from `../shared/format`;
- add `const [notice, setNotice] = useState('');` after the `error` state;
- in `run`, add `setNotice('');` after `setError('');`;
- change `removeDemo` to:
```tsx
  const removeDemo = () =>
    run('remove', async () => {
      setConfirming(false);
      setNotice(removedText(await call<RemoveResult>('removeDemo')));
    });
```
- right after the closing `</div>` of the row that holds the Remove demo buttons (inside the Demo section), add:
```tsx
        {notice && (
          <p className="notice" role="status">
            {notice}
          </p>
        )}
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run apps/forge/test`
Expected: PASS. If an existing `loadPanel` test compares a whole panel with `toEqual`, add `teamsKnown: true` to its expected object (that is the field this task adds, not a behavior change).

- [ ] **Step 5: Whole check and commit**

```bash
npm run format >/dev/null 2>&1; npm run check
git add apps/forge
git commit -m "fix: judge-facing fixes from the Plan 2 review

- the generic error no longer claims that nothing changed
- the no-Team-field message says what to do
- a failed team read shows a note in the panel instead of Join
- the agent asks back when a team name only partly matches
- the admin page says what Remove demo did

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
Expected: `npm run check` exit 0.

---

### Task 2: Personal data, the pure part

**Files:**
- Create: `apps/forge/src/domain/personal-data.ts`
- Test: `apps/forge/test/domain/personal-data.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces (all exported from `domain/personal-data.ts`):
  - `REPORT_BATCH = 90`, `REPORT_CYCLE_DAYS = 7`, `ERASED_ACCOUNT = 'erased-account'`
  - `interface ReportedAccount { accountId: string; updatedAt: string }`
  - `interface ReportCycle { startedAt: string; after: string | null }`
  - `interface LastReport { finishedAt: string | null; attemptedAt: string | null; reported: number; closed: number; failedStatus: number | null; cycle: ReportCycle | null }`
  - `isReportable(value: unknown): value is string`
  - `accountIdsIn(value: unknown): Set<string>`
  - `collectAccounts(found: readonly { accountId: unknown; updatedAt: unknown }[], nowIso: string): ReportedAccount[]`
  - `batches<T>(items: readonly T[], size: number): T[][]`
  - `reportDue(last: LastReport | null, nowIso: string): boolean`
  - `readLastReport(value: unknown): LastReport | null`
  - `rejectionStatus(error: unknown): number | null`

- [ ] **Step 1: Write the failing test**

`apps/forge/test/domain/personal-data.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import {
  accountIdsIn,
  batches,
  collectAccounts,
  ERASED_ACCOUNT,
  type LastReport,
  readLastReport,
  rejectionStatus,
  reportDue,
} from '../../src/domain/personal-data';

const NOW = '2026-12-14T10:00:00.000Z';

describe('accountIdsIn', () => {
  it('finds account IDs at any depth and ignores everything else', () => {
    const page = {
      version: 3,
      builtAt: NOW,
      seams: [
        { contact: { accountId: 'acc-a', name: 'Alana' }, assigneeAccountId: 'acc-b' },
        { contact: { accountId: null, name: 'Nobody' } },
      ],
      history: [{ askerAccountId: 'acc-c', recipientAccountId: ERASED_ACCOUNT, note: 'acc-x' }],
      viewerAccountId: '  ',
    };
    expect([...accountIdsIn(page)].sort()).toEqual(['acc-a', 'acc-b', 'acc-c']);
    expect(accountIdsIn('acc-a').size).toBe(0);
    expect(accountIdsIn(null).size).toBe(0);
    expect([...accountIdsIn([{ accountId: 'acc-d' }])]).toEqual(['acc-d']);
  });
});

describe('collectAccounts', () => {
  it('keeps each account once with its newest time, sorted, and reads bad times as now', () => {
    expect(
      collectAccounts(
        [
          { accountId: 'acc-b', updatedAt: '2026-12-01T00:00:00.000Z' },
          { accountId: 'acc-a', updatedAt: '2026-12-02T00:00:00.000Z' },
          { accountId: 'acc-b', updatedAt: '2026-12-05T00:00:00.000Z' },
          { accountId: 'acc-c', updatedAt: '' },
          { accountId: 'acc-d', updatedAt: '2099-01-01T00:00:00.000Z' },
          { accountId: ERASED_ACCOUNT, updatedAt: NOW },
          { accountId: null, updatedAt: NOW },
          { accountId: '', updatedAt: NOW },
        ],
        NOW,
      ),
    ).toEqual([
      { accountId: 'acc-a', updatedAt: '2026-12-02T00:00:00.000Z' },
      { accountId: 'acc-b', updatedAt: '2026-12-05T00:00:00.000Z' },
      { accountId: 'acc-c', updatedAt: NOW },
      { accountId: 'acc-d', updatedAt: NOW },
    ]);
  });
});

describe('batches', () => {
  it('splits into requests of at most the given size', () => {
    const items = Array.from({ length: 95 }, (_, i) => i);
    expect(batches(items, 90).map((b) => b.length)).toEqual([90, 5]);
    expect(batches([], 90)).toEqual([]);
  });
});

const report = (over: Partial<LastReport>): LastReport => ({
  finishedAt: NOW,
  attemptedAt: NOW,
  reported: 3,
  closed: 1,
  failedStatus: null,
  cycle: null,
  ...over,
});

describe('reportDue', () => {
  it('is due before the first report, during an open cycle, and 7 days after the last', () => {
    expect(reportDue(null, NOW)).toBe(true);
    expect(reportDue(report({}), NOW)).toBe(false);
    expect(reportDue(report({}), '2026-12-21T09:59:59.000Z')).toBe(false);
    expect(reportDue(report({}), '2026-12-21T10:00:00.000Z')).toBe(true);
    expect(reportDue(report({ cycle: { startedAt: NOW, after: 'acc-b' } }), NOW)).toBe(true);
    expect(reportDue(report({ finishedAt: null }), NOW)).toBe(true);
  });
});

describe('readLastReport', () => {
  it('reads a stored report, or none when it does not fit', () => {
    const r = report({ failedStatus: 400, cycle: { startedAt: NOW, after: null } });
    expect(readLastReport(structuredClone(r))).toEqual(r);
    expect(readLastReport(undefined)).toBeNull();
    expect(readLastReport('x')).toBeNull();
    expect(readLastReport({ ...r, reported: -1 })).toBeNull();
    expect(readLastReport({ ...r, cycle: { after: 'x' } })).toBeNull();
    expect(readLastReport({ ...r, failedStatus: '429' })).toBeNull();
  });
});

describe('rejectionStatus', () => {
  it('reads the status of a refused request', () => {
    expect(rejectionStatus({ status: 429 })).toBe(429);
    expect(rejectionStatus(new Error('network'))).toBeNull();
    expect(rejectionStatus(undefined)).toBeNull();
  });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run apps/forge/test/domain/personal-data.test.ts`
Expected: FAIL: cannot find module `../../src/domain/personal-data`.

- [ ] **Step 3: Implement**

`apps/forge/src/domain/personal-data.ts`:
```ts
/**
 * Personal data reporting (https://developer.atlassian.com/platform/forge/user-privacy-guidelines/).
 * Seams stores Atlassian account IDs only. Once a 7-day cycle it reports them to Atlassian, at most
 * 90 per request, and erases the ones Atlassian says are closed.
 */

/** Accounts per request to POST /app/report-accounts (the API's limit). */
export const REPORT_BATCH = 90;
/** An account is reported at most once in this many days. */
export const REPORT_CYCLE_DAYS = 7;
/** What replaces a closed account's ID where a value must stay; never reported. */
export const ERASED_ACCOUNT = 'erased-account';

const DAY_MS = 86_400_000;

export interface ReportedAccount {
  accountId: string;
  /** RFC 3339: the newest time Seams wrote this account ID. */
  updatedAt: string;
}

/** A cycle sends its requests in account ID order, across runs if it must. */
export interface ReportCycle {
  startedAt: string;
  /** The last account ID of the last request handled; the cycle goes on after it. */
  after: string | null;
}

/** KVS `privacy:last`. */
export interface LastReport {
  /** When the last cycle finished; null before the first. */
  finishedAt: string | null;
  /** The last run that started. */
  attemptedAt: string | null;
  /** Accounts Atlassian answered for in the open cycle, or in the last finished one. */
  reported: number;
  /** Closed accounts erased in that cycle. */
  closed: number;
  /** The status of the last refused request in that cycle; null when none was refused. */
  failedStatus: number | null;
  /** The open cycle; null when none is open. */
  cycle: ReportCycle | null;
}

export function isReportable(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '' && value !== ERASED_ACCOUNT;
}

/** Every reportable string stored under a key ending in "accountId" (any case), at any depth. */
export function accountIdsIn(value: unknown, out: Set<string> = new Set()): Set<string> {
  if (Array.isArray(value)) {
    for (const item of value) accountIdsIn(item, out);
  } else if (value !== null && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      if (/accountid$/i.test(key)) {
        if (isReportable(item)) out.add(item);
      } else {
        accountIdsIn(item, out);
      }
    }
  }
  return out;
}

/**
 * Every reportable account once, with the newest time it was written, sorted by ID. A time that is
 * missing, unreadable or in the future reads as now.
 */
export function collectAccounts(
  found: readonly { accountId: unknown; updatedAt: unknown }[],
  nowIso: string,
): ReportedAccount[] {
  const now = Date.parse(nowIso);
  const newest = new Map<string, number>();
  for (const { accountId, updatedAt } of found) {
    if (!isReportable(accountId)) continue;
    const parsed = typeof updatedAt === 'string' ? Date.parse(updatedAt) : Number.NaN;
    const at = Number.isFinite(parsed) ? Math.min(parsed, now) : now;
    const seen = newest.get(accountId);
    if (seen === undefined || at > seen) newest.set(accountId, at);
  }
  return [...newest]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([accountId, at]) => ({ accountId, updatedAt: new Date(at).toISOString() }));
}

export function batches<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let at = 0; at < items.length; at += size) out.push(items.slice(at, at + size));
  return out;
}

/** Due before the first report, while a cycle is open, and 7 days after the last one finished. */
export function reportDue(last: LastReport | null, nowIso: string): boolean {
  if (!last || last.cycle || !last.finishedAt) return true;
  const at = Date.parse(last.finishedAt);
  return !Number.isFinite(at) || Date.parse(nowIso) - at >= REPORT_CYCLE_DAYS * DAY_MS;
}

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;
const isOptText = (v: unknown): v is string | null => v === null || typeof v === 'string';

/** A stored report, or null when none is stored or it does not fit (the next run reports). */
export function readLastReport(value: unknown): LastReport | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (!isOptText(v.finishedAt) || !isOptText(v.attemptedAt)) return null;
  if (!isCount(v.reported) || !isCount(v.closed)) return null;
  if (!(v.failedStatus === null || typeof v.failedStatus === 'number')) return null;
  let cycle: ReportCycle | null = null;
  if (v.cycle !== null) {
    const c = v.cycle as Record<string, unknown> | undefined;
    if (!c || typeof c.startedAt !== 'string' || !isOptText(c.after)) return null;
    cycle = { startedAt: c.startedAt, after: c.after };
  }
  return {
    finishedAt: v.finishedAt,
    attemptedAt: v.attemptedAt,
    reported: v.reported,
    closed: v.closed,
    failedStatus: v.failedStatus,
    cycle,
  };
}

/** The HTTP status of the Response that privacy.reportPersonalData rejects with; null otherwise. */
export function rejectionStatus(error: unknown): number | null {
  const status = (error as { status?: unknown } | null | undefined)?.status;
  return typeof status === 'number' ? status : null;
}
```

- [ ] **Step 4: Run it to see it pass**

Run: `npx vitest run apps/forge/test/domain/personal-data.test.ts`
Expected: PASS, 7 tests.

- [ ] **Step 5: Commit**

```bash
npm run format >/dev/null 2>&1; npm run lint
git add apps/forge/src/domain/personal-data.ts apps/forge/test/domain/personal-data.test.ts
git commit -m "feat(forge): personal data domain: account IDs, newest times, batches and the 7-day cycle

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Personal data storage, reporting and erasure

**Files:**
- Modify: `apps/forge/src/ports.ts`, `apps/forge/src/infra/sql.ts`, `apps/forge/src/infra/kvs.ts`, `apps/forge/test/fakes.ts`
- Create: `apps/forge/src/infra/privacy.ts`, `apps/forge/src/services/privacy.ts`
- Test: `apps/forge/test/infra/sql.test.ts`, `apps/forge/test/infra/kvs.test.ts`, `apps/forge/test/services/privacy.test.ts`

**Interfaces:**
- Consumes: Task 2's exports.
- Produces:
  - `AskStore.accountRows(): Promise<{ accountId: string | null; updatedAt: string }[]>`
  - `AskStore.eraseAccount(accountId: string): Promise<{ deleted: number; cleared: number }>`
  - `StatePort.personalEntries(): Promise<{ accountId: string; updatedAt: string }[]>`
  - `StatePort.dropPagesNaming(accountId: string): Promise<number>`
  - `StatePort.eraseAccount(accountId: string): Promise<void>`
  - `StatePort.lastReport(): Promise<LastReport | null>`, `StatePort.saveLastReport(r: LastReport): Promise<void>`
  - `interface PrivacyPort { report(accounts: ReportedAccount[]): Promise<{ accountId: string; status: 'closed' | 'updated' }[]> }`, `Deps.privacy: PrivacyPort`
  - `KeyValue.list(prefix: string): Promise<{ key: string; value: unknown }[]>`
  - `forgePrivacy: PrivacyPort` in `infra/privacy.ts`
  - `reportPersonalData(d: Deps, budgetMs?: number): Promise<LastReport | null>`, `eraseAccount(accountId: string, d: Deps): Promise<void>`, `PRIVACY_BUDGET_MS = 240_000` in `services/privacy.ts`

- [ ] **Step 1: Write the failing tests**

In `apps/forge/test/infra/sql.test.ts`, add inside the `SqlAskStore` describe block (after the claim tests):
```ts
  it('lists the account IDs in the asks table with the newest time of each row', async () => {
    const { sql, seen } = runner([
      { asker_account_id: 'acc-a', recipient_account_id: 'acc-b', updated_at: '2026-12-05T00:00:00.000Z' },
      { asker_account_id: 'acc-c', recipient_account_id: null, updated_at: '2026-12-06T00:00:00.000Z' },
    ]);
    const store = new SqlAskStore(sql, ready);
    expect(await store.accountRows()).toEqual([
      { accountId: 'acc-a', updatedAt: '2026-12-05T00:00:00.000Z' },
      { accountId: 'acc-b', updatedAt: '2026-12-05T00:00:00.000Z' },
      { accountId: 'acc-c', updatedAt: '2026-12-06T00:00:00.000Z' },
      { accountId: null, updatedAt: '2026-12-06T00:00:00.000Z' },
    ]);
    expect(seen[0]?.statement).toBe(
      'SELECT asker_account_id, recipient_account_id, COALESCE(resolved_at, answered_at, created_at) AS updated_at FROM ask',
    );
  });

  it('erases an account: deletes its asks and clears it as recipient', async () => {
    const { sql, seen } = runner();
    const store = new SqlAskStore(sql, ready);
    expect(await store.eraseAccount('acc-gone')).toEqual({ deleted: 1, cleared: 1 });
    expect(seen).toEqual([
      { statement: 'DELETE FROM ask WHERE asker_account_id = ?', params: ['acc-gone'] },
      {
        statement: 'UPDATE ask SET recipient_account_id = NULL WHERE recipient_account_id = ?',
        params: ['acc-gone'],
      },
    ]);
  });
```

In `apps/forge/test/infra/kvs.test.ts`, add `list` to the `memory()` helper's returned object:
```ts
    list: async (prefix) =>
      [...data].filter(([key]) => key.startsWith(prefix)).map(([key, value]) => ({ key, value })),
```
add `import { ERASED_ACCOUNT } from '../../src/domain/personal-data';` and add these tests inside `describe('KvsState', ...)`:
```ts
  it('lists the people it stores: last teams, cached pages and their contents, the demo lead', async () => {
    const store = memory();
    const state = new KvsState(store);
    await state.saveLastTeam('acc-a', 'team-1');
    await state.saveCachedPage('acc-b:team-1', {
      builtAt: '2026-12-13T00:00:00.000Z',
      seams: [{ contact: { accountId: 'acc-c', name: 'Cy' } }],
    });
    store.data.set('demo', {
      projectKey: 'SEAM',
      stage: 'done',
      progress: 0,
      teams: [
        { id: 't1', name: 'A' },
        { id: 't2', name: 'B' },
      ],
      fieldId: 'customfield_10001',
      leadAccountId: 'acc-d',
      keys: {},
      startedAt: '2026-12-10T00:00:00.000Z',
      finishedAt: '2026-12-10T00:01:00.000Z',
    });
    expect(await state.personalEntries()).toEqual([
      { accountId: 'acc-a', updatedAt: '' },
      { accountId: 'acc-b', updatedAt: '2026-12-13T00:00:00.000Z' },
      { accountId: 'acc-c', updatedAt: '2026-12-13T00:00:00.000Z' },
      { accountId: 'acc-d', updatedAt: '2026-12-10T00:00:00.000Z' },
    ]);
  });

  it('erases an account: its last team and every cached page it owns or that names it', async () => {
    const store = memory();
    const state = new KvsState(store);
    await state.saveLastTeam('acc-gone', 'team-1');
    await state.saveLastTeam('acc-a', 'team-1');
    await state.saveCachedPage('acc-gone:team-1', { builtAt: 'x' });
    await state.saveCachedPage('acc-a:team-1', { seams: [{ contact: { accountId: 'acc-gone' } }] });
    await state.saveCachedPage('acc-a:team-2', { seams: [{ contact: { accountId: 'acc-b' } }] });
    await state.eraseAccount('acc-gone');
    expect([...store.data.keys()].sort()).toEqual(['page:acc-a:team-2', 'team:acc-a']);
    expect(ERASED_ACCOUNT).toBe('erased-account');
  });

  it('keeps the last personal data report', async () => {
    const state = new KvsState(memory());
    expect(await state.lastReport()).toBeNull();
    const r = {
      finishedAt: '2026-12-14T10:00:00.000Z',
      attemptedAt: '2026-12-14T10:00:00.000Z',
      reported: 2,
      closed: 0,
      failedStatus: null,
      cycle: null,
    };
    await state.saveLastReport(r);
    expect(await state.lastReport()).toEqual(r);
  });
```

In `apps/forge/test/fakes.ts`:
- add to the type imports from `../src/ports`: nothing new is needed by name except through `Deps`; add `import { accountIdsIn, type LastReport } from '../src/domain/personal-data';`
- add to the `state` fake object: `lastReport: null as LastReport | null,`
- add a `privacy` fake after `state`:
```ts
  const privacy = {
    /** Accounts Atlassian answers as closed, or as updated. */
    closed: new Set<string>(),
    updated: new Set<string>(),
    /** Every request's account IDs, refused ones included. */
    sent: [] as string[][],
    /** The updatedAt sent for each account, last request wins. */
    times: new Map<string, string>(),
    /** Statuses the next requests are refused with, in order; undefined means answered. */
    failures: [] as (number | undefined)[],
  };
```
- add to `deps.asks`:
```ts
      accountRows: async () =>
        asks.rows.flatMap((a) => {
          const updatedAt = a.resolvedAt ?? a.answeredAt ?? a.createdAt;
          return [
            { accountId: a.askerAccountId, updatedAt },
            { accountId: a.recipientAccountId, updatedAt },
          ];
        }),
      eraseAccount: async (accountId) => {
        const before = asks.rows.length;
        asks.rows = asks.rows.filter((a) => a.askerAccountId !== accountId);
        let cleared = 0;
        for (const a of asks.rows) {
          if (a.recipientAccountId === accountId) {
            a.recipientAccountId = null;
            cleared += 1;
          }
        }
        return { deleted: before - asks.rows.length, cleared };
      },
```
- add to `deps.state` (the fake keeps page keys without the `page:` prefix, as `saveCachedPage` receives them):
```ts
      personalEntries: async () => {
        const out: { accountId: string; updatedAt: string }[] = [];
        for (const acc of state.lastTeam.keys()) out.push({ accountId: acc, updatedAt: '' });
        for (const [key, value] of state.pages) {
          const builtAt = (value as { builtAt?: unknown } | undefined)?.builtAt;
          const at = typeof builtAt === 'string' ? builtAt : '';
          out.push({ accountId: key.split(':')[0] ?? '', updatedAt: at });
          for (const id of accountIdsIn(value)) out.push({ accountId: id, updatedAt: at });
        }
        if (state.demo) {
          out.push({ accountId: state.demo.leadAccountId, updatedAt: state.demo.startedAt });
        }
        return out;
      },
      dropPagesNaming: async (accountId) => {
        let dropped = 0;
        for (const [key, value] of [...state.pages]) {
          if (key.split(':')[0] === accountId || accountIdsIn(value).has(accountId)) {
            state.pages.delete(key);
            dropped += 1;
          }
        }
        return dropped;
      },
      eraseAccount: async (accountId) => {
        state.lastTeam.delete(accountId);
        for (const [key, value] of [...state.pages]) {
          if (key.split(':')[0] === accountId || accountIdsIn(value).has(accountId)) {
            state.pages.delete(key);
          }
        }
      },
      lastReport: async () => (state.lastReport ? structuredClone(state.lastReport) : null),
      saveLastReport: async (value) => {
        state.lastReport = structuredClone(value);
      },
```
- add to `deps` after `demo: { ... }`:
```ts
    privacy: {
      report: async (accounts) => {
        privacy.sent.push(accounts.map((a) => a.accountId));
        for (const a of accounts) privacy.times.set(a.accountId, a.updatedAt);
        const fail = privacy.failures.shift();
        if (fail !== undefined) throw { status: fail };
        return accounts.flatMap((a) =>
          privacy.closed.has(a.accountId)
            ? [{ accountId: a.accountId, status: 'closed' as const }]
            : privacy.updated.has(a.accountId)
              ? [{ accountId: a.accountId, status: 'updated' as const }]
              : [],
        );
      },
    },
```
- add `privacy` to the returned object: `return { deps, graph, items, comments, users, asks, state, logs, demo, privacy };`

`apps/forge/test/services/privacy.test.ts`:
```ts
import type { AskRecord } from '@seams/core';
import { describe, expect, it } from 'vitest';
import { ERASED_ACCOUNT } from '../../src/domain/personal-data';
import { reportPersonalData } from '../../src/services/privacy';
import { ECHO, ME, makeFakes, NOW, PULSE } from '../fakes';

const ask = (
  id: string,
  asker: string,
  recipient: string | null,
  createdAt: string,
): AskRecord => ({
  id,
  createdAt,
  askerAccountId: asker,
  myTeamId: PULSE.id,
  otherTeamId: ECHO.id,
  kind: 'blocked_by',
  myIssueKey: 'APP-1',
  theirIssueKey: 'API-2',
  recipientAccountId: recipient,
  commentId: 'c1',
  status: 'open',
  answeredAt: null,
  resolvedAt: null,
  isDemo: false,
});

const DAY = 86_400_000;
const later = (days: number) => new Date(Date.parse(NOW) + days * DAY).toISOString();
const manyAccounts = (f: ReturnType<typeof makeFakes>, n: number) => {
  for (let i = 0; i < n; i += 1) f.state.lastTeam.set(`acc-${String(i).padStart(3, '0')}`, PULSE.id);
};

describe('reportPersonalData', () => {
  it('reports every stored account once, with the newest time it was written', async () => {
    const f = makeFakes();
    f.asks.rows.push(
      ask('a1', ME, 'acc-alana', '2026-12-01T00:00:00.000Z'),
      ask('a2', 'acc-alana', null, '2026-12-05T00:00:00.000Z'),
    );
    f.state.lastTeam.set('acc-bo', PULSE.id);
    f.state.pages.set(`${ME}:${PULSE.id}`, {
      builtAt: '2026-12-13T00:00:00.000Z',
      seams: [{ contact: { accountId: 'acc-cy', name: 'Cy' } }],
    });
    const r = await reportPersonalData(f.deps);
    expect(f.privacy.sent).toEqual([['acc-alana', 'acc-bo', 'acc-cy', ME]]);
    expect(f.privacy.times.get('acc-alana')).toBe('2026-12-05T00:00:00.000Z');
    expect(f.privacy.times.get(ME)).toBe('2026-12-13T00:00:00.000Z');
    expect(r).toEqual({
      finishedAt: NOW,
      attemptedAt: NOW,
      reported: 4,
      closed: 0,
      failedStatus: null,
      cycle: null,
    });
    expect(await reportPersonalData(f.deps)).toBeNull();
    expect(f.privacy.sent).toHaveLength(1);
  });

  it('erases a closed account everywhere Seams keeps it', async () => {
    const f = makeFakes();
    const gone = 'acc-gone';
    f.asks.rows.push(ask('a1', gone, 'acc-alana', NOW), ask('a2', ME, gone, NOW));
    f.state.lastTeam.set(gone, PULSE.id);
    f.state.pages.set(`${gone}:${PULSE.id}`, { builtAt: NOW });
    f.state.pages.set(`${ME}:${PULSE.id}`, { builtAt: NOW, seams: [{ contact: { accountId: gone } }] });
    f.state.pages.set(`${ME}:${ECHO.id}`, { builtAt: NOW, seams: [] });
    f.state.demo = {
      projectKey: 'SEAM',
      projectId: 'p-SEAM',
      stage: 'done',
      progress: 0,
      teams: [PULSE, ECHO],
      fieldId: 'customfield_10001',
      leadAccountId: gone,
      keys: {},
      startedAt: NOW,
      finishedAt: NOW,
    };
    f.privacy.closed.add(gone);
    const r = await reportPersonalData(f.deps);
    expect(r).toMatchObject({ closed: 1, cycle: null });
    expect(f.asks.rows.map((a) => [a.id, a.askerAccountId, a.recipientAccountId])).toEqual([
      ['a2', ME, null],
    ]);
    expect(f.state.lastTeam.has(gone)).toBe(false);
    expect([...f.state.pages.keys()]).toEqual([`${ME}:${ECHO.id}`]);
    expect(f.state.demo?.leadAccountId).toBe(ERASED_ACCOUNT);
    f.deps.clock = { now: () => later(7) };
    await reportPersonalData(f.deps);
    // acc-alana was stored only as the recipient of the erased person's ask, so it is gone too.
    expect(f.privacy.sent[1]).toEqual([ME]);
  });

  it('drops the cached pages that name an updated account', async () => {
    const f = makeFakes();
    f.state.pages.set(`${ME}:${PULSE.id}`, { builtAt: NOW, seams: [{ contact: { accountId: 'acc-cy' } }] });
    f.privacy.updated.add('acc-cy');
    await reportPersonalData(f.deps);
    expect(f.state.pages.size).toBe(0);
  });

  it('stops on a 429 and resumes after the last answered batch', async () => {
    const f = makeFakes();
    manyAccounts(f, 95);
    f.privacy.failures.push(undefined, 429);
    const first = await reportPersonalData(f.deps);
    expect(f.privacy.sent.map((s) => s.length)).toEqual([90, 5]);
    expect(first).toMatchObject({
      finishedAt: null,
      reported: 90,
      failedStatus: 429,
      cycle: { startedAt: NOW, after: 'acc-089' },
    });
    const second = await reportPersonalData(f.deps);
    expect(f.privacy.sent.map((s) => s.length)).toEqual([90, 5, 5]);
    expect(f.privacy.sent[2]?.[0]).toBe('acc-090');
    expect(second).toMatchObject({ finishedAt: NOW, reported: 95, failedStatus: null, cycle: null });
  });

  it('skips a batch Atlassian refuses with another 4xx and goes on', async () => {
    const f = makeFakes();
    manyAccounts(f, 95);
    f.privacy.failures.push(400);
    const r = await reportPersonalData(f.deps);
    expect(f.privacy.sent.map((s) => s.length)).toEqual([90, 5]);
    expect(r).toMatchObject({ finishedAt: NOW, reported: 5, failedStatus: 400, cycle: null });
  });

  it('stops when its time is up and leaves the cycle open', async () => {
    const f = makeFakes();
    manyAccounts(f, 3);
    const r = await reportPersonalData(f.deps, 0);
    expect(f.privacy.sent).toEqual([]);
    expect(r).toMatchObject({ finishedAt: null, reported: 0, cycle: { startedAt: NOW, after: null } });
  });

  it('reports again 7 days after the last report finished', async () => {
    const f = makeFakes();
    manyAccounts(f, 1);
    await reportPersonalData(f.deps);
    f.deps.clock = { now: () => later(6) };
    expect(await reportPersonalData(f.deps)).toBeNull();
    f.deps.clock = { now: () => later(7) };
    expect(await reportPersonalData(f.deps)).toMatchObject({ reported: 1 });
    expect(f.privacy.sent).toHaveLength(2);
  });
});
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx vitest run apps/forge/test/infra/sql.test.ts apps/forge/test/infra/kvs.test.ts apps/forge/test/services/privacy.test.ts`
Expected: FAIL: `accountRows`, `eraseAccount`, `personalEntries`, `lastReport` are not functions; cannot find module `../../src/services/privacy`. (`npm run build` also fails on the fakes, which name members `Deps` does not have yet.)

- [ ] **Step 3: Implement the ports**

`apps/forge/src/ports.ts`: add `import type { LastReport, ReportedAccount } from './domain/personal-data';`. In `interface AskStore`, after `deleteDemo(): Promise<number>;` add:
```ts
  /** Every account ID in the asks table (asker and recipient of each row) with the row's newest time. */
  accountRows(): Promise<{ accountId: string | null; updatedAt: string }[]>;
  /** A closed account: deletes the asks it made and clears it where it was the recipient. */
  eraseAccount(accountId: string): Promise<{ deleted: number; cleared: number }>;
```
In `interface StatePort`, after `saveLastSweep(...)` add:
```ts
  /** Every person the key-value store names: last teams, cached pages (owner and contents), demo lead. */
  personalEntries(): Promise<{ accountId: string; updatedAt: string }[]>;
  /** Drops every cached page the account owns or that names it; returns how many. */
  dropPagesNaming(accountId: string): Promise<number>;
  /** A closed account: its last team and every cached page it owns or that names it. */
  eraseAccount(accountId: string): Promise<void>;
  lastReport(): Promise<LastReport | null>;
  saveLastReport(report: LastReport): Promise<void>;
```
After `interface StatePort`, add:
```ts
/** Atlassian's personal data reporting API, as the app. Rejects with the Response when refused. */
export interface PrivacyPort {
  report(
    accounts: ReportedAccount[],
  ): Promise<{ accountId: string; status: 'closed' | 'updated' }[]>;
}
```
and add `privacy: PrivacyPort;` as the last member of `interface Deps`.

`apps/forge/src/infra/sql.ts`, inside `class SqlAskStore`, after `deleteDemo`:
```ts
  async accountRows(): Promise<{ accountId: string | null; updatedAt: string }[]> {
    await this.ready();
    const rows = await this.sql.rows(
      'SELECT asker_account_id, recipient_account_id, COALESCE(resolved_at, answered_at, created_at) AS updated_at FROM ask',
    );
    return rows.flatMap((row) => {
      const updatedAt = text(row.updated_at);
      return [
        { accountId: maybe(row.asker_account_id), updatedAt },
        { accountId: maybe(row.recipient_account_id), updatedAt },
      ];
    });
  }

  async eraseAccount(accountId: string): Promise<{ deleted: number; cleared: number }> {
    await this.ready();
    const deleted = await this.sql.run('DELETE FROM ask WHERE asker_account_id = ?', [accountId]);
    const cleared = await this.sql.run(
      'UPDATE ask SET recipient_account_id = NULL WHERE recipient_account_id = ?',
      [accountId],
    );
    return { deleted, cleared };
  }
```
(The table holds at most 180 days of asks, deleted hourly, so one unpaged read is fine at the scale of one site.)

`apps/forge/src/infra/kvs.ts`:
- change the first import to `import { kvs, WhereConditions } from '@forge/kvs';` and add `import { accountIdsIn, type LastReport, readLastReport } from '../domain/personal-data';`
- add to `interface KeyValue`: `/** Every entry whose key starts with the prefix. */ list(prefix: string): Promise<{ key: string; value: unknown }[]>;`
- add to `forgeKeyValue`:
```ts
  list: async (prefix) => {
    const out: { key: string; value: unknown }[] = [];
    let cursor: string | undefined;
    do {
      let query = kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(100);
      if (cursor) query = query.cursor(cursor);
      const page = await query.getMany<unknown>();
      for (const r of page.results) out.push({ key: r.key, value: r.value });
      cursor = page.nextCursor;
    } while (cursor);
    return out;
  },
```
- add above `class KvsState`:
```ts
/** `page:<accountId>:<teamId>` -> the account that owns the cached page. */
const pageOwner = (key: string) => key.slice('page:'.length).split(':')[0] ?? '';
```
- add to `class KvsState`:
```ts
  async personalEntries(): Promise<{ accountId: string; updatedAt: string }[]> {
    const out: { accountId: string; updatedAt: string }[] = [];
    for (const { key } of await this.store.list('team:')) {
      out.push({ accountId: key.slice('team:'.length), updatedAt: '' });
    }
    for (const { key, value } of await this.store.list('page:')) {
      const builtAt = (value as { builtAt?: unknown } | undefined)?.builtAt;
      const updatedAt = typeof builtAt === 'string' ? builtAt : '';
      out.push({ accountId: pageOwner(key), updatedAt });
      for (const accountId of accountIdsIn(value)) out.push({ accountId, updatedAt });
    }
    const demo = await this.demo();
    if (demo) out.push({ accountId: demo.leadAccountId, updatedAt: demo.startedAt });
    return out;
  }

  async dropPagesNaming(accountId: string): Promise<number> {
    let dropped = 0;
    for (const { key, value } of await this.store.list('page:')) {
      if (pageOwner(key) === accountId || accountIdsIn(value).has(accountId)) {
        await this.store.delete(key);
        dropped += 1;
      }
    }
    return dropped;
  }

  async eraseAccount(accountId: string): Promise<void> {
    await this.store.delete(`team:${accountId}`);
    await this.dropPagesNaming(accountId);
  }

  async lastReport(): Promise<LastReport | null> {
    return readLastReport(await this.store.get('privacy:last'));
  }

  async saveLastReport(report: LastReport): Promise<void> {
    await this.store.set('privacy:last', report);
  }
```

`apps/forge/src/infra/privacy.ts`:
```ts
import { privacy } from '@forge/api';
import type { PrivacyPort } from '../ports';

/**
 * Atlassian's personal data reporting API (scope report:personal-data). The helper posts to
 * /app/report-accounts as the app, resolves to [] on 204, and rejects with the Response on any
 * status other than 200 or 204.
 */
export const forgePrivacy: PrivacyPort = {
  report: (accounts) =>
    privacy.reportPersonalData(accounts.map(({ accountId, updatedAt }) => ({ accountId, updatedAt }))),
};
```

`apps/forge/src/services/privacy.ts`:
```ts
import {
  batches,
  collectAccounts,
  ERASED_ACCOUNT,
  type LastReport,
  REPORT_BATCH,
  rejectionStatus,
  reportDue,
} from '../domain/personal-data';
import type { Deps } from '../ports';

/** The weekly run gets 240 of its 300 seconds; the run after install or upgrade gets less. */
export const PRIVACY_BUDGET_MS = 240_000;

/** A refusal that skips its request (any 4xx but 429); the others stop the run. */
const skipped = (status: number | null): boolean =>
  status !== null && status >= 400 && status < 500 && status !== 429;

/** A closed account: every trace Seams keeps of it. Jira erases its own comments. */
export async function eraseAccount(accountId: string, d: Deps): Promise<void> {
  const asks = await d.asks.eraseAccount(accountId);
  await d.state.eraseAccount(accountId);
  const demo = await d.state.demo();
  if (demo?.leadAccountId === accountId) {
    await d.state.saveDemo({ ...demo, leadAccountId: ERASED_ACCOUNT });
  }
  d.log.info('account erased', { asks: asks.deleted, recipient: asks.cleared });
}

/**
 * Reports every account Seams stores, once a 7-day cycle, in requests of 90 in account ID order.
 * A 429, a 5xx or no answer stops the run and the next run resumes after the last request handled;
 * another 4xx skips that request. Returns null when no report is due.
 */
export async function reportPersonalData(
  d: Deps,
  budgetMs = PRIVACY_BUDGET_MS,
): Promise<LastReport | null> {
  const now = d.clock.now();
  const last = await d.state.lastReport();
  if (!reportDue(last, now)) return null;
  const started = Date.now();
  const open = last?.cycle ?? null;
  const startedAt = open?.startedAt ?? now;
  let after = open?.after ?? null;
  const found = [...(await d.asks.accountRows()), ...(await d.state.personalEntries())];
  const accounts = collectAccounts(found, now).filter((a) => after === null || a.accountId > after);
  let record: LastReport = {
    finishedAt: last?.finishedAt ?? null,
    attemptedAt: now,
    reported: open ? (last?.reported ?? 0) : 0,
    closed: open ? (last?.closed ?? 0) : 0,
    // A request refused for its content stays noted; a 429 or 5xx was sent again by this run.
    failedStatus: open && skipped(last?.failedStatus ?? null) ? (last?.failedStatus ?? null) : null,
    cycle: { startedAt, after },
  };
  let stopped = false;
  for (const batch of batches(accounts, REPORT_BATCH)) {
    if (Date.now() - started >= budgetMs) {
      stopped = true;
      break;
    }
    try {
      const updates = await d.privacy.report(batch);
      for (const u of updates) {
        if (u.status === 'closed') {
          await eraseAccount(u.accountId, d);
          record.closed += 1;
        } else {
          await d.state.dropPagesNaming(u.accountId);
        }
      }
      record.reported += batch.length;
    } catch (error) {
      const status = rejectionStatus(error);
      record.failedStatus = status;
      d.log.warn('personal data report refused', { status });
      if (!skipped(status)) {
        stopped = true;
        break;
      }
    }
    after = batch[batch.length - 1]?.accountId ?? after;
    record = { ...record, cycle: { startedAt, after } };
    await d.state.saveLastReport(record);
  }
  if (!stopped) record = { ...record, finishedAt: now, cycle: null };
  await d.state.saveLastReport(record);
  d.log.info('personal data reported', {
    reported: record.reported,
    closed: record.closed,
    complete: !stopped,
  });
  return record;
}
```

Wire the port so the build passes: in `apps/forge/src/infra/deps.ts` import `forgePrivacy` from `./privacy` and add `privacy: forgePrivacy,` after `demo: new JiraDemo(forgeJiraAs),`.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run apps/forge/test`
Expected: PASS (the three new files plus every earlier test).

- [ ] **Step 5: Whole check and commit**

```bash
npm run format >/dev/null 2>&1; npm run check
git add apps/forge
git commit -m "feat(forge): report stored accounts to Atlassian and erase closed ones

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
Expected: exit 0.

---

### Task 4: Weekly trigger, run after install, admin line and `PRIVACY.md`

**Files:**
- Modify: `apps/forge/manifest.yml`, `apps/forge/src/index.ts`, `apps/forge/src/services/admin.ts`, `apps/forge/ui/shared/format.ts`, `apps/forge/ui/admin/Admin.tsx`
- Create: `PRIVACY.md`
- Test: `apps/forge/test/manifest.test.ts`, `apps/forge/test/services/admin.test.ts`, `apps/forge/test/ui/format.test.ts`

**Interfaces:**
- Consumes: Task 3's `reportPersonalData`, `StatePort.lastReport`.
- Produces: `AdminView.privacy: LastReport | null`; `reportText(r: LastReport | null, nowMs: number): string`; handler `index.weeklyPrivacy`; `LIFECYCLE_REPORT_MS = 15_000` in `services/privacy.ts`.

- [ ] **Step 1: Write the failing tests**

`apps/forge/test/manifest.test.ts`: in `asks for the minimum scopes`, add `'report:personal-data',` as the last expected scope, and add after that test:
```ts
  it('reports personal data weekly, with time to finish', () => {
    expect(manifest.modules.scheduledTrigger).toEqual(
      expect.arrayContaining([
        { key: 'weekly-personal-data', function: 'privacy-fn', interval: 'week' },
      ]),
    );
    expect(manifest.modules.function).toEqual(
      expect.arrayContaining([
        { key: 'privacy-fn', handler: 'index.weeklyPrivacy', timeoutSeconds: 300 },
      ]),
    );
  });
```

`apps/forge/test/services/admin.test.ts`: in `shows the demo, the settings and the last check`, add `privacy: null,` to the expected object after `lastSweep: null,`, and add a test:
```ts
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
```

`apps/forge/test/ui/format.test.ts`: add `reportText` to the import from `../../ui/shared/format`, and add:
```ts
  it('words the personal data report', () => {
    const done = {
      finishedAt: '2026-12-11T10:00:00.000Z',
      attemptedAt: '2026-12-11T10:00:00.000Z',
      reported: 4,
      closed: 1,
      failedStatus: null,
      cycle: null,
    };
    expect(reportText(null, NOW)).toBe(
      'Seams reports the people it stores to Atlassian once a week. The first report has not run yet.',
    );
    expect(reportText(done, NOW)).toBe(
      'Personal data last reported to Atlassian 3d ago: 4 accounts, 1 closed and erased.',
    );
    expect(reportText({ ...done, reported: 1, closed: 0, failedStatus: 400 }, NOW)).toBe(
      'Personal data last reported to Atlassian 3d ago: 1 account, 0 closed and erased. Atlassian refused one request (400); the next report sends it again.',
    );
    expect(
      reportText({ ...done, finishedAt: null, cycle: { startedAt: done.attemptedAt, after: 'x' } }, NOW),
    ).toBe('Personal data report in progress: 4 accounts reported so far. The next run does the rest.');
  });
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx vitest run apps/forge/test/manifest.test.ts apps/forge/test/services/admin.test.ts apps/forge/test/ui/format.test.ts`
Expected: FAIL: the scope list, the trigger and function, `privacy` missing from the admin view, `reportText is not a function`.

- [ ] **Step 3: Implement**

`apps/forge/manifest.yml`:
- add `    - report:personal-data` as the last scope;
- under `scheduledTrigger:` add
```yaml
    - key: weekly-personal-data
      function: privacy-fn
      interval: week
```
- under `function:` add
```yaml
    - key: privacy-fn
      handler: index.weeklyPrivacy
      timeoutSeconds: 300
```

`apps/forge/src/services/privacy.ts`: add after `PRIVACY_BUDGET_MS`:
```ts
/** After install or upgrade the report shares a 25-second function with the table setup. */
export const LIFECYCLE_REPORT_MS = 15_000;
```

`apps/forge/src/index.ts`: add `import { LIFECYCLE_REPORT_MS, reportPersonalData } from './services/privacy';` and `import { errorName } from './services/errors';`, add
```ts
export async function weeklyPrivacy(): Promise<void> {
  await reportPersonalData(forgeDeps());
}
```
and replace `onLifecycle` with:
```ts
/** Install and upgrade: create the table before the first ask, then report if a report is due. */
export async function onLifecycle(): Promise<void> {
  await ensureSchema();
  const d = forgeDeps();
  try {
    await reportPersonalData(d, LIFECYCLE_REPORT_MS);
  } catch (error) {
    d.log.warn('personal data report failed', { error: errorName(error) });
  }
}
```

`apps/forge/src/services/admin.ts`: import `type LastReport` from `../domain/personal-data`; add `privacy: LastReport | null;` to `AdminView`; and in `adminView` read it with the others:
```ts
  const [demo, settings, lastSweep, privacy] = await Promise.all([
    demoStatus(d),
    d.state.settings(),
    d.state.lastSweep(),
    d.state.lastReport(),
  ]);
  return { demo, settings, lastSweep, privacy };
```

`apps/forge/ui/shared/format.ts`: add `import type { LastReport } from '../../src/domain/personal-data';` and:
```ts
/** The admin page's Privacy line. */
export function reportText(r: LastReport | null, nowMs: number): string {
  if (!r) {
    return 'Seams reports the people it stores to Atlassian once a week. The first report has not run yet.';
  }
  const accounts = (n: number) => `${n} ${n === 1 ? 'account' : 'accounts'}`;
  if (r.cycle) {
    return `Personal data report in progress: ${accounts(r.reported)} reported so far. The next run does the rest.`;
  }
  const refused = r.failedStatus
    ? ` Atlassian refused one request (${r.failedStatus}); the next report sends it again.`
    : '';
  return `Personal data last reported to Atlassian ${ageText(r.finishedAt, nowMs)} ago: ${accounts(r.reported)}, ${r.closed} closed and erased.${refused}`;
}
```

`apps/forge/ui/admin/Admin.tsx`: import `reportText`, and add a section after the Asks section, before `</main>`:
```tsx
      <section aria-labelledby="privacy-title">
        <h2 id="privacy-title">Privacy</h2>
        <p className="lede">
          Seams stores Atlassian account IDs only: who asked, who was asked, each person's last
          team and short-lived page caches. It reports them to Atlassian once a week and erases a
          person when Atlassian says their account is closed.
        </p>
        <p className="muted">{reportText(view.privacy, now)}</p>
      </section>
```

`PRIVACY.md` (repository root):
```markdown
# Seams privacy

Seams is a Forge app for Jira. It runs on Atlassian's infrastructure only (Runs on Atlassian): no remote server, no outside service, no outside model.

## What Seams stores

| Where | What | How long |
|---|---|---|
| Forge SQL, table `ask` | For each ask sent from Seams: the account ID of the person who asked and of the person asked, the two teams, the two work item keys, the Jira comment ID, the ask's state and its times. | 180 days, then deleted by the hourly check. |
| Forge key-value store `team:<account ID>` | The team a person last opened in Seams. | Until the person's account is closed. |
| Forge key-value store `page:<account ID>:<team ID>` | A copy of the last Seams page built for that person and team, which names the people Seams suggests asking (account ID and display name). | Replaced on the next visit; dropped when Atlassian reports a named account as closed or changed. |
| Forge key-value store `demo` | The admin who pressed Load demo (account ID). | Until Remove demo. |

The ask itself is a normal Jira comment, posted as the person who pressed Ask. It belongs to Jira, not to Seams.

Seams reads, as the person using it, the Teamwork Graph (teams, members, work items) and Jira work items. It does not store work item text.

## Personal data reporting

Once a week Seams reports every account ID it stores to Atlassian's personal data reporting API, 90 per request, as Atlassian's guidelines require. When Atlassian answers that an account is closed, Seams erases it: it deletes the asks that person made, removes them as the person asked, deletes their last team and every cached page they own or that names them, and replaces them as the demo's admin with `erased-account`. When Atlassian answers that an account changed, Seams drops the cached pages that name it. The admin page shows the last report.

## Removing Seams

Uninstalling Seams removes its Forge SQL tables and key-value store with the app. Remove demo moves the demo project to the Jira trash and deletes the asks made on it.

## Contact

Open an issue in this repository.
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run apps/forge/test`
Expected: PASS.

- [ ] **Step 5: Lint the manifest, whole check and commit**

```bash
npm run format >/dev/null 2>&1; npm run check
cd apps/forge && /e/1Hackathon2026/earshot/node_modules/.bin/forge lint && cd ../..
git add apps/forge PRIVACY.md
git commit -m "feat: weekly personal data report, a run after install, the admin Privacy line and PRIVACY.md

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
Expected: check exit 0; `forge lint` prints `No issues found.`

---

### Task 5: `README.md`, `JUDGES.md` and the listing text

**Files:**
- Create: `README.md`, `JUDGES.md`, `docs/marketplace/listing.md`

**Interfaces:**
- Consumes: the demo facts proven in `docs/proof/plan-2/live-check.md` (Load demo under a minute, 24 work items, up to four of the admin's teams, 6 cross-team links); `PRIVACY.md` (Task 4).
- Produces: the documents Tasks 6 to 11 fill with measured numbers and links. Every `<…>` below names the task that replaces it; nothing else in these files changes later.

- [ ] **Step 1: Write `README.md`**

```markdown
# Seams

Seams is a Forge app for Jira. It shows a team lead where their team's work is tied to other teams' work, how long each side has been waiting, and who to ask. From the same screen the lead can ask the other team on the work item they wait on, and Seams follows whether the ask was answered.

"Which teams are stuck on each other's work, and who owns the seam?"

Built for Atlassian Codegeist 2026 (Apps for Software Teams; Teamwork Graph). Status: <status line, Task 8>.

## Install

<installation link, Task 8>

Installing needs a Jira admin (an organization admin approves the scopes). Judges: follow [JUDGES.md](JUDGES.md), about 10 minutes.

## What it does

- **Seam map and lists** (Apps → Seams): your team in the middle, the teams you share work with around it, a line per team pair with how many items each side waits on. Two lists: what we wait on, what others wait on from us, oldest wait first, each with who to ask and why.
- **Why**: every seam shows the Teamwork Graph path it came from, for example `AWS Support → SEAM-1 → parent of → SEAM-15 → Legal`.
- **Ask**: one click opens a comment on the item you wait on, with a mention of the suggested person (assignee, else a member of that team), posted as you. Seams follows the ask: open, answered, resolved or no reply, checked every hour.
- **Work item panel**: the item's seams, with Ask, on the item itself.
- **Rovo agent "Seams"**: "What is my team waiting on from other teams?" and "Which teams are waiting on us?", answered from the same data, read-only.
- **Admin page**: Load demo and Remove demo, the no-reply threshold, Check asks now, and the last personal data report.

## How it works

Seams asks the Teamwork Graph with persisted Cypher queries, as the person using it, so each person sees only what they may see. One query walks team → work item → blocks → work item → other team in a single call; others read epics and children owned by different teams, shared members and an item's owning teams. Jira REST adds status, dates and comments. Nothing leaves Atlassian: no remote, no egress, no outside model (Runs on Atlassian).

| Part | Where |
|---|---|
| Seams, contacts, ask states (pure TypeScript) | `packages/core` |
| Forge app: resolvers, Rovo actions, hourly and weekly triggers, Custom UI | `apps/forge` |
| Queries (Cypher text, hashes, registered keys per app id) | `apps/forge/src/queries` |
| Design | `docs/superpowers/specs/2026-12-14-seams-design.md` |
| Live proof | `docs/proof/` |

## Privacy

Seams stores Atlassian account IDs only, reports them to Atlassian weekly and erases closed accounts. See [PRIVACY.md](PRIVACY.md).

## Measured

<one line per measured number with its proof file, Task 6>

## Development

Node 24.22 or later.

    npm ci
    npm run check

`npm run check` runs Biome, the TypeScript build (core, Forge resolvers, Custom UI) and every test. To deploy your own copy: `forge register` in `apps/forge`, deploy, install, then register the queries for your app id with `node scripts/register-snippet.ts <app uuid>` (paste its output into a signed-in Jira tab) and add the printed entry to `apps/forge/src/queries/keys.json`.

## License

MIT, see [LICENSE](LICENSE).
```

- [ ] **Step 2: Write `JUDGES.md`**

```markdown
# Seams: judge guide (about 10 minutes)

Seams shows a team lead which teams are stuck on each other's work, how long each side has waited, and who to ask, from the Atlassian Teamwork Graph.

You need: a Jira site where you are an admin, and you in at least two teams (Teams in the Jira top bar: create two teams with you as a member if you have none). The demo gives its work to your own teams, because an app cannot create teams in the Teamwork Graph.

1. **Install** Seams from the installation link: <installation link, Task 8>. Allow access when Jira asks.
2. Open **Jira settings → Apps → Seams** and press **Load demo**. It creates the project "Seams demo" (key SEAM) with 24 work items spread over up to four of your teams, with real blocks links and epics between them. <measured time, Task 6>; the page then says how many of the 6 demo links between teams the Teamwork Graph already shows.
3. Open **Apps → Seams**. Pick one of your teams. The map shows the teams you share work with; pick one to open the pair panel (who waits on whom, the oldest wait). Press **Why** on a row: the graph path the seam came from.
4. On a row under **We wait on**, press **Ask**. The dialog suggests who to ask and why. Pick yourself or a test account if you do not want to mention a colleague, then **Send**: a Jira comment, posted as you. The row now reads "Asked just now".
5. Open a demo work item (for example SEAM-7) → **Seams** panel: the same seams on the item itself.
6. Open **Rovo**, choose the agent **Seams**, and ask "What is my team waiting on from other teams?". It asks which team when you have several, then lists the items, oldest first, with who to ask.
7. Back on the admin page, press **Check asks now**, then **Remove demo**: the project goes to the Jira trash and the demo asks are deleted. Your teams are not touched.

What Seams stores and why: [PRIVACY.md](PRIVACY.md).
```

- [ ] **Step 3: Write `docs/marketplace/listing.md`**

```markdown
# Atlassian Marketplace listing: Seams

The text for the listing form, kept here so it is reviewed like code.

## Which app is listed

- **Listed app:** "Seams", Forge app `<listing app id, Task 7>`, in the developer space of the partner Vestiarion. Built from the same `main` branch as the Codegeist entry.
- **Codegeist entry:** Forge app `e5166bc4-8bd1-45c8-9ab9-5618ae8f761b`, distributed by installation link. It is not listed, so the judges' link keeps working through judging.
- Both apps run the same code; only `app.id` differs at deploy time (`apps/forge/scripts/deploy-listing.sh`).

## Listing fields

**App name:** Seams

**Tagline (max 80 characters):** See which teams are stuck on each other's work, and who to ask.

**Category:** Project management; also Workflow, Team collaboration.

**Supported product:** Jira Cloud.

**Pricing:** Free.

**Summary (max 250 characters):**
Seams reads the Teamwork Graph to show where your team's Jira work is blocked by other teams' work, how long each side has waited and who to ask, then asks in one click and follows the answer.

**Highlights (3, each with a screenshot):**

1. **Every team boundary on one map.** Your team in the middle, the teams you share work with around it, and per pair how many items each side waits on and the oldest wait. Screenshot: the seam map with the pair panel.
2. **Ask the right person, in one click.** Seams suggests who to ask on the item you wait on, with the reason (assignee, or a member of the other team), posts the comment as you and follows it: open, answered, resolved or no reply. Screenshot: the work item panel.
3. **Ask Rovo.** The Seams agent answers "What are we waiting on?" and "Who is waiting on us?" from the same data, read-only. Screenshot: the Rovo agent's answer.

**More details (long description):**

Cross-team blockers hide in links nobody looks at. Seams walks the Atlassian Teamwork Graph from your team to every work item another team's work blocks or depends on, in one query, and shows each one with how long it has waited and who to ask.

- **Seam map and lists**, oldest wait first, for each of your teams.
- **Why** on every seam: the graph path it came from.
- **Ask** in one click, a normal Jira comment posted as you, followed every hour.
- **Work item panel** with the item's own seams.
- **Rovo agent "Seams"** with two read-only actions.
- **Load demo** for a first look: one project, 24 items over your own teams, removed in one click.

**Runs on Atlassian.** No egress, no remote server, no outside model: the Teamwork Graph, Jira, Forge SQL and the Forge key-value store only. Seams stores account IDs only, reports them to Atlassian weekly and erases closed accounts.

## Links

- Documentation: <repository URL, Task 8>#readme
- Support: <repository URL, Task 8>/issues
- Privacy policy: <repository URL, Task 8>/blob/main/PRIVACY.md
- End user terms: Atlassian's standard Marketplace end user terms.
- Demo video: <YouTube link, Task 9>

## Review

<submission date and review ticket, Task 10>
```

- [ ] **Step 4: Commit**

```bash
npm run format >/dev/null 2>&1; npm run lint
git add README.md JUDGES.md docs/marketplace/listing.md
git commit -m "docs: README, judge guide and Marketplace listing text

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
Expected: lint clean.

---

### Task 6: Development deploy and live check

**Files:**
- Create: `docs/proof/plan-3/live-check.md` and its screenshots
- Modify: `README.md` (Measured), `JUDGES.md` (measured time)
- Modify only if a check fails: the file the failing behavior lives in, test-first (a failing test, then the fix, then `npm run check`, then redeploy)

**Interfaces:**
- Consumes: Tasks 1 to 5; the development site with the demo loaded in SEAMA (Plan 2).
- Produces: measured numbers for the README and `JUDGES.md`; the demo left loaded for the video.

Browser steps run in Claude in Chrome, in the user's signed-in Chrome, in a new tab. Screenshots are the viewport only (no address bar), saved as PNG under `docs/proof/plan-3/`; a screenshot that shows a person's real name is cropped to the Seams area.

- [ ] **Step 1: Deploy and upgrade**

```bash
npm run check
cd apps/forge
/e/1Hackathon2026/earshot/node_modules/.bin/forge deploy -e development --non-interactive
/e/1Hackathon2026/earshot/node_modules/.bin/forge install --upgrade -e development --product jira --site "$SITE" --non-interactive --confirm-scopes
```
`$SITE` is set in the shell only, never written to a file. Expected: check exit 0; the deploy succeeds (if it stops on the major version rule because of the new scope, run it again with `--approve MAJOR_VERSION_RULE`, as in Plan 2); the upgrade lists `report:personal-data` and completes.

- [ ] **Step 2: The report after upgrade**

```bash
/e/1Hackathon2026/earshot/node_modules/.bin/forge logs -e development --since 15m | grep -E "personal data|account erased"
```
Expected: `personal data reported` with `reported` at least 1 and `complete: true`. Jira settings → Apps → Seams: the Privacy section reads "Personal data last reported to Atlassian 0m ago: <n> accounts, 0 closed and erased." Screenshot `admin-privacy.png`. If the log shows `personal data report refused` or `personal data report failed`, note the status, read https://developer.atlassian.com/platform/forge/user-privacy-guidelines/ again, fix test-first, redeploy and upgrade again (an open cycle runs again at the next upgrade).

- [ ] **Step 3: The judge path on the loaded demo (SEAMA)**

1. Apps → Seams, team AWS Support: the map and lists as in Plan 2. Screenshot `map.png`.
2. SEAMA-7 → Seams panel: "Owned by AWS Support." and its seams. Screenshot cropped to the panel, `panel.png`.
3. Rovo → agent Seams: "What is Front waiting on?" Expected: the agent says "Did you mean Front End Wizards? Your teams: …". Answer "Front End Wizards": the list. Screenshot `rovo-did-you-mean.png`.
4. Admin → Check asks now: "Last check 0m ago: …" with "1 ask" or "n asks" as counted. Screenshot `admin-check.png`.
5. Load demo is not timed again here: removing SEAMA would lose the video's data. The time comes from Plan 2 (under a minute, `docs/proof/plan-2/live-check.md` step 2); the proof says so. Task 11 times it on the fresh site.

- [ ] **Step 4: Write `docs/proof/plan-3/live-check.md`**

Same layout as `docs/proof/plan-2/live-check.md`: date and environment; a table of steps, expected and observed; problems found live and their test-first fixes; the screenshot list; the masking note. Then scan:
```bash
git grep -nIiE -e 'atlassian\.net' -e '@gmail\.' -e '/c/Users' -e 'duong' -e 'nguyen' -- docs/proof/plan-3 || echo clean
```
Expected: `clean`.

- [ ] **Step 5: Measured numbers into the docs, commit**

In `README.md`, replace `<one line per measured number with its proof file, Task 6>` with (numbers from this task):
```markdown
- Load demo: under a minute for 57 steps (24 work items, teams, assignees, 8 links), and all 6 links between teams in the Teamwork Graph within about a minute ([plan 2 live check](docs/proof/plan-2/live-check.md)).
- Personal data report after upgrade: <n> accounts reported, complete ([plan 3 live check](docs/proof/plan-3/live-check.md)).
- Tests: <N> (`npm run check`).
```
In `JUDGES.md`, replace `<measured time, Task 6>` with `Measured on the development site: under a minute`.
```bash
npm run check
git add docs/proof/plan-3 README.md JUDGES.md apps/forge
git commit -m "docs: Plan 3 live check on the development site

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: The listing app and its queries

**Files:**
- Create: `apps/forge/listing.json`, `apps/forge/scripts/deploy-listing.sh`, `apps/forge/test/listing-app.test.ts`
- Modify: `apps/forge/src/queries/keys.json`, `docs/marketplace/listing.md`

**Interfaces:**
- Consumes: the manifest's entry app id `e5166bc4-8bd1-45c8-9ab9-5618ae8f761b`; `scripts/register-snippet.ts`.
- Produces: `apps/forge/listing.json` (`{ "appId": "<uuid>" }`); `bash apps/forge/scripts/deploy-listing.sh <forge args…>`, which runs one Forge CLI command with the listing app id swapped in; query keys for the listing app.

- [ ] **Step 1: Ask, then create the listing app**

Ask: "Create a second Forge app named Seams in the Vestiarion developer space, for the Marketplace listing?" On yes, in Chrome open https://developer.atlassian.com/console/myapps/, switch to the Vestiarion developer space, **Create → Forge app**, name `Seams`, and copy its app id (the UUID in the app's URL or Overview). Write `apps/forge/listing.json`:
```json
{ "appId": "<the UUID>" }
```

- [ ] **Step 2: Write the failing test**

`apps/forge/test/listing-app.test.ts`:
```ts
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { QUERIES, type QueryName } from '../src/queries/cypher';
import { hashOf, KEYS } from '../src/queries/registry';

const ENTRY = 'e5166bc4-8bd1-45c8-9ab9-5618ae8f761b';
const read = (path: string) =>
  readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const listing = JSON.parse(read('../listing.json')) as { appId: string };

describe('the listing app', () => {
  it('keeps the Codegeist entry id in the committed manifest', () => {
    expect(read('../manifest.yml')).toContain(`  id: ari:cloud:ecosystem::app/${ENTRY}\n`);
  });

  it('is a different app with every query registered for the current text', () => {
    expect(listing.appId).toMatch(/^[0-9a-f-]{36}$/);
    expect(listing.appId).not.toBe(ENTRY);
    for (const app of [ENTRY, listing.appId]) {
      for (const name of Object.keys(QUERIES) as QueryName[]) {
        expect(KEYS[app]?.[name]?.sha256, `${app} ${name}`).toBe(hashOf(QUERIES[name]));
      }
    }
  });

  it('swaps the id for one command and restores it', () => {
    const script = read('../scripts/deploy-listing.sh');
    expect(script).toContain(`entry_id="${ENTRY}"`);
    expect(script).toContain('trap restore EXIT');
  });
});
```
Run: `npx vitest run apps/forge/test/listing-app.test.ts`
Expected: FAIL: no keys for the listing app; no `deploy-listing.sh`.

- [ ] **Step 3: The deploy script**

`apps/forge/scripts/deploy-listing.sh`:
```bash
#!/usr/bin/env bash
# Runs one Forge CLI command for the Marketplace listing app instead of the Codegeist entry.
# Usage: bash apps/forge/scripts/deploy-listing.sh deploy -e production --non-interactive
# The two apps run the same code; only app.id differs. The manifest in git always carries the
# entry's ID (test/listing-app.test.ts). The ID is swapped for this one command and restored on
# exit, also on Ctrl+C or a failed command.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
app="$(cd "$here/.." && pwd)"
root="$(cd "$app/../.." && pwd)"
entry_id="e5166bc4-8bd1-45c8-9ab9-5618ae8f761b"
listing_id="$(node -e "process.stdout.write(JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')).appId)" "$app/listing.json")"
manifest="$app/manifest.yml"
forge="${FORGE_BIN:-$root/node_modules/.bin/forge}"

if ! git -C "$root" diff --quiet -- "$manifest"; then
  echo "manifest.yml has uncommitted changes; commit or discard them first." >&2
  exit 2
fi
if ! grep -q "^  id: ari:cloud:ecosystem::app/$entry_id\$" "$manifest"; then
  echo "manifest.yml does not carry the entry's app ID; refusing to swap." >&2
  exit 2
fi

backup="$(mktemp)"
cp "$manifest" "$backup"
restore() { cp "$backup" "$manifest"; rm -f "$backup"; }
trap restore EXIT

sed -i "s#^  id: ari:cloud:ecosystem::app/$entry_id\$#  id: ari:cloud:ecosystem::app/$listing_id#" "$manifest"
echo "Entry app:   $entry_id (untouched)"
echo "Listing app: $listing_id -> forge $*"
cd "$app"
"$forge" "$@"
```

- [ ] **Step 4: Deploy the listing app to development, install it, register its queries, uninstall it**

```bash
cd /e/1Hackathon2026/seams
export FORGE_BIN=/e/1Hackathon2026/earshot/node_modules/.bin/forge
bash apps/forge/scripts/deploy-listing.sh deploy -e development --non-interactive
bash apps/forge/scripts/deploy-listing.sh install -e development --product jira --site "$SITE" --non-interactive --confirm-scopes
node scripts/register-snippet.ts "$(node -e "process.stdout.write(require('./apps/forge/listing.json').appId)")" > "$SCRATCH/register-listing.js"
git diff --quiet -- apps/forge/manifest.yml && echo "manifest restored"
```
Expected: both Forge commands succeed; `manifest restored`. Run the snippet in a signed-in Jira tab of the development site (Claude in Chrome, `javascript_tool`): it returns a JSON entry for the listing app. Merge that entry into `apps/forge/src/queries/keys.json` beside the entry app's (the entry app's keys stay as they are). Then uninstall the listing app from the development site, so only one Seams shows there for the video:
```bash
bash apps/forge/scripts/deploy-listing.sh uninstall -e development --product jira --site "$SITE"
```
(Persisted queries belong to the app id, not to an installation; Task 10 Step 2 confirms the listing app reads the graph before submitting.)

- [ ] **Step 5: Run the test, commit**

Run: `npx vitest run apps/forge/test/listing-app.test.ts && npm run check`
Expected: PASS; exit 0. In `docs/marketplace/listing.md` replace `<listing app id, Task 7>` with the UUID.
```bash
git add apps/forge/listing.json apps/forge/scripts/deploy-listing.sh apps/forge/test/listing-app.test.ts apps/forge/src/queries/keys.json docs/marketplace/listing.md
git commit -m "feat(forge): the Marketplace listing app id, its query keys and a one-command id swap

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Production, installation link and public repository

**Files:**
- Create: `docs/proof/plan-3/production.md`
- Modify: `README.md`, `JUDGES.md`, `docs/marketplace/listing.md`

**Interfaces:**
- Consumes: Tasks 1 to 7.
- Produces: production of the entry app; the installation link; the public repository URL; production of the listing app (for Task 10).

Steps 2 to 5 are outward actions: ask in chat first, one question per step, and wait for a clear yes.

- [ ] **Step 1: Scan what would be published**

```bash
git grep -nIiE -e 'atlassian\.net' -e '@(gmail|outlook|yahoo|hotmail)\.' -e '/c/Users' -e 'duong' -e 'nguyen' -e 'one-atlas' -- . ':!package-lock.json' || echo clean
git log --format='%an <%ae>' | sort -u
```
Expected: `clean` (or only `example.atlassian.net` in tests). The commit author list is published with the history: show it to the user and wait until they confirm it may be public.

- [ ] **Step 2: Production deploy of the entry (ask: "Deploy Seams to the production environment?")**

```bash
cd apps/forge && /e/1Hackathon2026/earshot/node_modules/.bin/forge deploy -e production --non-interactive
```
Expected: success (add `--approve MAJOR_VERSION_RULE` if asked).

- [ ] **Step 3: Installation link (ask: "Turn on sharing for Seams and create its installation link?")**

Developer console → Seams (the entry) → **Distribution** → enable sharing. Answer the privacy and security questions from `PRIVACY.md`: stores account IDs (asks, last team, page caches, demo lead); reports personal data weekly and erases closed accounts; no egress; data stays in Forge SQL and the Forge key-value store. Copy the installation link. Open it in a new tab: it must show Atlassian's install screen for Seams (do not install on the development site). Replace `<installation link, Task 8>` in `README.md` and `JUDGES.md`, and `<status line, Task 8>` in `README.md` with `in production; the judges' installation link is below`.

- [ ] **Step 4: Public repository (ask: "Create the public GitHub repository seams and push main?")**

```bash
gh repo create seams --public --source . --remote origin --push --description "See which teams are stuck on each other's work, and who to ask. Forge app for Jira on the Teamwork Graph."
gh run list --limit 1
```
Expected: the repository URL; the CI run (`.github/workflows/ci.yml`, `npm run check`) passes. Replace each `<repository URL, Task 8>` in `docs/marketplace/listing.md` with that URL.

- [ ] **Step 5: Production deploy of the listing app (ask: "Deploy the listing copy of Seams to production?")**

```bash
FORGE_BIN=/e/1Hackathon2026/earshot/node_modules/.bin/forge bash apps/forge/scripts/deploy-listing.sh deploy -e production --non-interactive
git diff --quiet -- apps/forge/manifest.yml && echo "manifest restored"
```

- [ ] **Step 6: Proof, commit and push**

`docs/proof/plan-3/production.md`: the date, each step's outcome, the version numbers Forge printed, the CI result, and where the installation link is. Then:
```bash
git add README.md JUDGES.md docs/marketplace/listing.md docs/proof/plan-3/production.md
git commit -m "docs: production, installation link and repository

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push
```

---

### Task 9: Demo video

**Files:**
- Create: `docs/submission/video-script.md`; `docs/submission/video/` (sources copied from `E:/1Hackathon2026/earshot/docs/submission/video/` without `node_modules`, renders or recordings, then adapted to Seams)
- Modify: `README.md`, `docs/marketplace/listing.md` (video link)

**Interfaces:**
- Consumes: the demo loaded in SEAMA on the development site; Earshot's video pipeline (Playwright over CDP for real mouse events, ffmpeg capture, ElevenLabs narration with character timestamps, Remotion 4.0.544, `prep.py`, `review.py`).
- Produces: an MP4 under 5 minutes; after the user's yes, a public YouTube link.

Rules: every scene between the cards is a live recording of Seams in Jira; a real-looking Windows pointer only (Playwright draws none; the pointer image follows the logged mouse path), never an automation cursor or action labels; no site address, email or notification from other windows in any frame (blur or cut); sped-up footage says so on screen; the ElevenLabs key is read from the environment and never written to a file or a commit.

- [ ] **Step 1: Write `docs/submission/video-script.md`**

Shot list (about 3 minutes):

| Scene | Length (s) | Screen |
|---|---|---|
| s01-title | 12 | Card. "Seams", "Which teams are stuck on each other's work, and who owns the seam?" |
| s02-why | 22 | Card. A blocks link between two teams' items, nobody watching it; "8 days" counting up. |
| s03-demo | 20 | Live, admin page: Load demo (sped up, marked), then "Demo loaded … across AWS Support, Front End Wizards, Legal and Marketing" and "The Teamwork Graph shows all 6 demo links between teams." |
| s04-map | 32 | Live, Apps → Seams, AWS Support: the map; pick Legal: the pair panel; Why on a row: the graph path. Real speed. |
| s05-ask | 30 | Live, SEAMA-7 → Seams panel → Ask: the suggested person and reason, the preview; recipient set to the test bot; Send; "Asked just now". Real speed. |
| s06-rovo | 26 | Live, Rovo → agent Seams: "What is my team waiting on from other teams?" → which team → "AWS Support" → the list. Sped up 2 to 4x, marked. |
| s07-admin | 16 | Live, admin page: Check asks now; the Privacy line. Real speed. |
| s08-close | 18 | Card. "One Cypher query: team → work item → blocks → work item → other team." "Runs on Atlassian. No egress." Repository link. |

Narration:

- **s01:** This is Seams, a Forge app for Jira. It shows a team lead which teams are stuck on each other's work, how long each side has waited, and who to ask. Everything after this card is the app running live, in Jira.
- **s02:** Cross-team blockers hide in links. One team's story waits on another team's task, and nobody on either side is watching the link. Eight days later, someone finally asks. Seams makes those seams visible, from the Teamwork Graph.
- **s03:** On the admin page, Load demo creates one project with twenty-four work items spread over my own teams, with real blocks links and epics between them. In under a minute the Teamwork Graph sees every link between teams.
- **s04:** This is the seam map for AWS Support. The teams we share work with sit around us. Pick Legal, and the pair panel shows who waits on whom, and the oldest wait. Every seam explains itself: Why shows the graph path it came from.
- **s05:** On a work item, the Seams panel lists the same seams. Ask suggests who to ask, and why: here, the assignee of the item we wait on. Send posts a normal Jira comment, as me, with a mention. Seams follows it every hour: answered, resolved, or no reply.
- **s06:** The Seams agent in Rovo answers the same questions. It asks which team I mean, then lists what we wait on, oldest first, with who to ask. It only reads.
- **s07:** The admin page checks asks on demand, and shows the weekly personal data report: Seams stores account IDs only, and erases closed accounts.
- **s08:** One persisted Cypher query walks team, work item, blocks, work item, other team, in a single call, as the person using it. Seams runs on Atlassian, with no egress. The code and every live proof are public.

The s03 scene needs a Load demo on camera: record it on the development site only after the rest is recorded, with Remove demo first (the next free key is used), or reuse the Plan 2 screenshot sequence as a card and say so on screen. Choose the first if the admin agrees to remove SEAMA; the ask in s05 must be recorded before.

- [ ] **Step 2: Record each live scene**

Start Chrome with remote debugging on the development site (signed in by the user), connect Playwright over CDP, size the page to 1920x1080, and drive each scene with `page.mouse.move` (about 25 steps for a natural path), `page.mouse.click` and `page.keyboard.type` (60 ms delay), while ffmpeg records the window (`gdigrab`, 30 fps). Log each mouse position with a timestamp to a JSON file per take, for the pointer overlay. The test bot is the only recipient in s05. Before s05, check that SEAMA-7's seam has no ask in the last 24 hours (the button must read Ask).

- [ ] **Step 3: Narration, edit and review**

Generate the narration per scene with ElevenLabs (Earshot's voice and model, character timestamps for captions) from the text in Step 1; cut the takes with `prep.py`; compose in Remotion (cards, captions, a "LIVE IN JIRA" label on live scenes, "2x" or "4x" labels on sped-up parts, the pointer drawn from the mouse logs); normalise loudness with ffmpeg. Run `review.py` and watch every scene: no hostname, email or other window; a normal pointer; captions match the voice; total under 5 minutes. Fix and render again until clean.

- [ ] **Step 4: Publish (ask: "Upload the Seams video to YouTube as Public?")**

On yes, the user uploads it (or Claude does it in the user's signed-in Chrome if they say so), title "Seams: which teams are stuck on each other's work (Codegeist 2026)". Put the link in `README.md` (a "Demo video" line under the title), in `docs/marketplace/listing.md` (replace `<YouTube link, Task 9>`) and in `docs/submission/video-script.md`.
```bash
git add docs/submission README.md docs/marketplace/listing.md
git commit -m "docs: demo video, script and sources

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push
```

---

### Task 10: Marketplace listing

**Files:**
- Create: `docs/marketplace/assets/logo-144.png`, `logo-512.png`, `highlight-1-map.png`, `highlight-2-panel.png`, `highlight-3-rovo.png`
- Modify: `docs/marketplace/listing.md` (Review)

**Interfaces:**
- Consumes: the listing app in production (Task 8 Step 5), `docs/marketplace/listing.md`, the plan 3 screenshots.
- Produces: a submitted listing and its review ticket.

- [ ] **Step 1: Images**

Logos from `apps/forge/assets/icons/seams.svg` with headless Chrome, through a small HTML page that fills the window:
```bash
mkdir -p docs/marketplace/assets "$SCRATCH/logo"
printf '<html><body style="margin:0"><img src="file:///E:/1Hackathon2026/seams/apps/forge/assets/icons/seams.svg" style="width:100vw;height:100vh"></body></html>' > "$SCRATCH/logo/logo.html"
CHROME="/c/Program Files/Google/Chrome/Application/chrome.exe"
for n in 144 512; do "$CHROME" --headless --disable-gpu --hide-scrollbars --window-size=$n,$n --default-background-color=00000000 --screenshot="$(pwd)/docs/marketplace/assets/logo-$n.png" "file:///$(cygpath -m "$SCRATCH/logo/logo.html")"; done
```
Highlights: the plan 3 screenshots `map.png`, `panel.png` and `rovo-did-you-mean.png`, placed on a white canvas of the size the listing form asks for (read it on the form; Nightround's were 1840x900), with PIL. Check each image for names, emails and hostnames before saving.

- [ ] **Step 2: Check the listing app reads the graph, then fill the form (ask before submitting: "Submit the Seams listing to the Atlassian Marketplace?")**

Install the listing app's production version on the development site through its own installation path (developer console → the listing app → Distribution, or `deploy-listing.sh install -e production …`), open Apps → Seams there, and check the map loads (no "queries are not registered" message); then uninstall it. In the developer console open the listing app's Marketplace listing (partner Vestiarion), fill every field from `docs/marketplace/listing.md`, upload the images, set Free, and stop before Submit. Show the user the filled form (a screenshot without personal data) and ask. On yes, submit and note the confirmation and any review ticket number.

- [ ] **Step 3: Record and commit**

In `docs/marketplace/listing.md`, replace `<submission date and review ticket, Task 10>` with the date and ticket. Then:
```bash
git add docs/marketplace
git commit -m "docs(marketplace): listing images and submission

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push
```

---

### Task 11: Fresh-site install test and Devpost

**Files:**
- Create: `docs/proof/plan-3/fresh-site.md`, `docs/submission/devpost-draft.md`, `docs/submission/devpost-state.md`
- Modify only if the fresh-site test fails: the failing behavior, test-first, then a production redeploy (ask) and the step again

**Interfaces:**
- Consumes: the installation link, `JUDGES.md`, the video link, the repository, the listing ticket.
- Produces: proof that the judges' path works on a site that never saw Seams; the Devpost entry.

- [ ] **Step 1: A fresh site (ask: "Create a new free Atlassian site to test the judges' install?")**

On yes, the user signs up for the new site (Claude never types credentials). On it: create two teams with the user as a member (Teams in the top bar), then follow `JUDGES.md` from step 1 with the installation link, in Chrome. Record each step's outcome and the Load demo time in `docs/proof/plan-3/fresh-site.md` (the site is "the fresh site"; no hostname, email or name). Expected: every step as written. Any difference is a finding: fix it test-first, ask before redeploying production, and repeat the step. Put the measured Load demo time into `JUDGES.md` step 2 and the README's Measured list.

- [ ] **Step 2: Write `docs/submission/devpost-draft.md`**

Sections, each written from this repository's facts only:
- **Elevator pitch** (under 200 characters): "Seams shows which teams are stuck on each other's Jira work, how long each side has waited and who to ask, from the Teamwork Graph, and asks in one click."
- **About the project**: Inspiration (cross-team blockers hide in links); What it does (README "What it does"); How we built it (README "How it works", the persisted Cypher queries, the demo over your own teams, the hourly ask check, the weekly personal data report); Challenges (the three live fixes of Plan 2 and any of Plan 3); Accomplishments (one query across team, item and blocks; every seam explains itself; Runs on Atlassian); What we learned; What's next (spec section 1 non-goals: pages written by both teams in Confluence, goals, team-to-space links).
- **Built with:** forge, jira, rovo, teamwork-graph, cypher, forge-sql, forge-kvs, custom-ui, react, typescript, node.js.
- **Testing instructions for judges:** `JUDGES.md`, as text.
- **Category:** Apps for Software Teams. **Bonus:** Best apps with Teamwork Graph integration, with one paragraph on which graph relationships Seams reads and why the graph does the core work (spec section 1, success criterion 5).
- **Links:** the repository, the installation link, the video, the Marketplace listing or its review ticket.

- [ ] **Step 3: Save the draft on Devpost (ask: "Save the Seams entry on Devpost as a draft?")**

On yes, in the user's signed-in Chrome on the Codegeist 2026 Devpost site, start a new project "Seams" and fill every field from `devpost-draft.md`: the App ID `ari:cloud:ecosystem::app/e5166bc4-8bd1-45c8-9ab9-5618ae8f761b`, the installation link, the video and the category. Save as draft; do not submit. Write `docs/submission/devpost-state.md` with a table of every field saved, as Earshot's.

- [ ] **Step 4: Submit (ask: "Submit Seams on Devpost now?")**

On a clear yes, submit, then record the project URL and the time in `devpost-state.md`.
```bash
git add docs/proof/plan-3/fresh-site.md docs/submission README.md JUDGES.md
git commit -m "docs: fresh-site test and the Devpost entry

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push
```
