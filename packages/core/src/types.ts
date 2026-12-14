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
