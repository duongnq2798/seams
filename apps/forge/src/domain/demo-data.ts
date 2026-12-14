/**
 * The demo (spec section 13): a checkout program spread over four teams. Slot 0 is the first of
 * the admin's teams by name, the team the Seams page opens on. Refs are stable names for items.
 */
export type DemoType = 'Epic' | 'Story' | 'Task' | 'Bug';

export interface DemoIssue {
  ref: string;
  slot: 0 | 1 | 2 | 3;
  type: DemoType;
  summary: string;
  /** The ref of this item's epic. */
  parent?: string;
  /** Left without an assignee, so the seam shows as unowned. */
  unassigned?: boolean;
}

export interface DemoLink {
  blocker: string;
  blocked: string;
}

export const DEMO_PROJECT_NAME = 'Seams demo';
/** A project in the Jira trash keeps its name as well as its key, so later demos add the key. */
export const demoProjectName = (key: string): string =>
  key === DEMO_KEYS[0] ? DEMO_PROJECT_NAME : `${DEMO_PROJECT_NAME} ${key}`;
/** Keys tried in order; a project in the Jira trash still holds its key. */
export const DEMO_KEYS = ['SEAM', 'SEAMA', 'SEAMB', 'SEAMC', 'SEAMD', 'SEAME'] as const;
export const DEMO_SLOTS = 4;

export const DEMO_ISSUES: readonly DemoIssue[] = [
  { ref: 'A1', slot: 0, type: 'Epic', summary: 'Checkout v2 launch' },
  { ref: 'A2', slot: 0, type: 'Story', summary: 'Show saved cards at checkout' },
  { ref: 'A3', slot: 0, type: 'Task', summary: 'Retry failed payment webhooks' },
  { ref: 'A4', slot: 0, type: 'Story', summary: 'Order history export' },
  { ref: 'A5', slot: 0, type: 'Bug', summary: 'Cart total rounds wrong for yen' },
  { ref: 'A6', slot: 0, type: 'Task', summary: 'Feature flag for one-click buy' },
  { ref: 'A7', slot: 0, type: 'Story', summary: 'Checkout analytics events', parent: 'D1' },
  { ref: 'B1', slot: 1, type: 'Story', summary: 'Card vault API v3', unassigned: true },
  { ref: 'B2', slot: 1, type: 'Task', summary: 'Rotate webhook signing keys' },
  { ref: 'B3', slot: 1, type: 'Story', summary: 'Refund API pagination', parent: 'A1' },
  { ref: 'B4', slot: 1, type: 'Bug', summary: 'Currency minor units table is out of date' },
  { ref: 'B5', slot: 1, type: 'Task', summary: 'Reset the payments sandbox nightly' },
  { ref: 'B6', slot: 1, type: 'Task', summary: 'PCI scan follow-ups' },
  { ref: 'C1', slot: 2, type: 'Story', summary: 'Wallet button in the iOS app', parent: 'A1' },
  { ref: 'C2', slot: 2, type: 'Story', summary: 'Push notifications for order updates' },
  {
    ref: 'C3',
    slot: 2,
    type: 'Bug',
    summary: 'Android checkout crashes on resume',
    unassigned: true,
  },
  { ref: 'C4', slot: 2, type: 'Task', summary: 'Release train 5.2' },
  { ref: 'C5', slot: 2, type: 'Story', summary: 'Deep links to orders' },
  { ref: 'D1', slot: 3, type: 'Epic', summary: 'Revenue dashboard rebuild' },
  { ref: 'D2', slot: 3, type: 'Story', summary: 'Partition the orders table' },
  { ref: 'D3', slot: 3, type: 'Task', summary: 'Event schema registry' },
  { ref: 'D4', slot: 3, type: 'Story', summary: 'Daily revenue job', parent: 'D1' },
  { ref: 'D5', slot: 3, type: 'Task', summary: 'Backfill order events' },
  { ref: 'D6', slot: 3, type: 'Bug', summary: 'Late events are dropped' },
];

export const DEMO_LINKS: readonly DemoLink[] = [
  { blocker: 'B1', blocked: 'A2' },
  { blocker: 'B2', blocked: 'A3' },
  { blocker: 'C3', blocked: 'A6' },
  { blocker: 'A5', blocked: 'B4' },
  { blocker: 'A4', blocked: 'C2' },
  { blocker: 'B5', blocked: 'C5' },
  { blocker: 'B6', blocked: 'B5' },
  { blocker: 'D3', blocked: 'D5' },
];

/** The team filling a slot; with fewer than four teams, slots wrap around. */
export const slotTeam = <T>(teams: readonly T[], slot: number): T =>
  teams[slot % teams.length] as T;

/** The links whose two items end up with different teams. */
export function crossTeamLinks(teamCount: number): DemoLink[] {
  const slotOf = new Map(DEMO_ISSUES.map((i) => [i.ref, i.slot % teamCount]));
  return DEMO_LINKS.filter((l) => slotOf.get(l.blocker) !== slotOf.get(l.blocked));
}
