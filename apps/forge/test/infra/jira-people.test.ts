import { describe, expect, it } from 'vitest';
import { JiraComments, JiraUsers } from '../../src/infra/jira-people';
import { FakeJira } from '../fake-jira';

describe('JiraComments', () => {
  it('posts as the user and returns the comment id', async () => {
    const jira = new FakeJira().on('POST /rest/api/3/issue/API-39/comment', {
      status: 201,
      body: { id: '777' },
    });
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
      .on('GET /rest/api/3/issue/API-5', {
        status: 200,
        body: { key: 'API-5', fields: { parent: { key: 'EPIC-1' } } },
      })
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
