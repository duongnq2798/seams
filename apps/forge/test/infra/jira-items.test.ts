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
      {
        id: 'customfield_10050',
        schema: { custom: 'com.atlassian.jira.plugin.system.customfieldtypes:textfield' },
      },
      {
        id: 'customfield_10001',
        schema: { custom: 'com.atlassian.jira.plugin.system.customfieldtypes:atlassian-team' },
      },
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
        {
          created: '2026-12-10T08:00:00.000+0000',
          items: [{ field: 'IssueParentAssociation', to: '10200', toString: 'EPIC-1' }],
        },
        {
          created: '2026-12-11T08:00:00.000+0000',
          items: [{ field: 'Link', from: 'API-40', fromString: 'This issue blocks API-40' }],
        },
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
          issue(key, {
            status: { statusCategory: { key: 'new' } },
            created: '2026-12-01T00:00:00.000+0000',
          }),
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
              issue('APP-3', {
                issuelinks: [{ type: { name: 'Blocks' }, outwardIssue: { key: 'API-7' } }],
              }),
            ],
          },
        };
      })
      .on('POST /rest/api/3/issue/bulkfetch', {
        status: 200,
        body: {
          issues: [
            issue('API-9', {
              customfield_10001: { id: OTHER },
              status: { statusCategory: { key: 'indeterminate' } },
            }),
            issue('APP-2', {
              customfield_10001: { id: TEAM },
              status: { statusCategory: { key: 'new' } },
            }),
            issue('API-7', {
              customfield_10001: { id: OTHER },
              status: { statusCategory: { key: 'done' } },
            }),
          ],
        },
      });
    const links = await new JiraWorkItems(jira.as).crossTeamBlocks(TEAM, 'customfield_10001');
    expect([...links.pairs]).toEqual(['API-9|APP-1']);
    expect(links.truncated).toBe(false);
  });

  it('marks the count truncated when search has more pages', async () => {
    const jira = new FakeJira().on('POST /rest/api/3/search/jql', {
      status: 200,
      body: { issues: [], nextPageToken: 'p2' },
    });
    const links = await new JiraWorkItems(jira.as).crossTeamBlocks(TEAM, 'customfield_10001');
    expect(links.truncated).toBe(true);
    expect(jira.calls.length).toBe(1);
  });
});
