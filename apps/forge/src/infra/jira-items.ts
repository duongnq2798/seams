import { route } from '@forge/api';
import type { ItemFacts, LinkEvent } from '@seams/core';
import type { CrossTeamLinks, WorkItemsPort } from '../ports';
import { check, type JiraAs } from './jira';
import { list, obj, str } from './json';

export const TEAM_FIELD_TYPE = 'com.atlassian.jira.plugin.system.customfieldtypes:atlassian-team';
const KEY_RE = /\b([A-Z][A-Z0-9_]+-\d+)\b/;
const LINK_FIELDS = new Set([
  'Link',
  'IssueParentAssociation',
  'Parent',
  'Parent Link',
  'Epic Link',
]);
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

  /** Bulk fetch, 100 keys per request, the requests in parallel. */
  private async bulk(keys: readonly string[], fields: string[], expand: string[] = []) {
    const chunks: string[][] = [];
    for (let i = 0; i < keys.length; i += BATCH) chunks.push(keys.slice(i, i + BATCH));
    const bodies = await Promise.all(
      chunks.map(async (chunk) =>
        check(
          await this.user.request(route`/rest/api/3/issue/bulkfetch`, {
            method: 'POST',
            body: { issueIdsOrKeys: chunk, fields, expand },
          }),
          'issue bulk fetch',
        ),
      ),
    );
    return bodies.flatMap((body) => list(obj(body).issues));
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
