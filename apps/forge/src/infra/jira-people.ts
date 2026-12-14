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
        check(
          await this.jiraAs('user').request(route`/rest/api/3/user/bulk?${params}`),
          'user bulk',
        ),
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
