import { describe, expect, it } from 'vitest';
import { DEMO_TEMPLATE, JiraDemo } from '../../src/infra/demo';
import { FakeJira } from '../fake-jira';

describe('JiraDemo', () => {
  it('checks a key with project validation, which also sees the trash', async () => {
    const taken = new FakeJira().on('GET /rest/api/3/projectvalidate/key', {
      status: 200,
      body: { errors: { projectKey: 'A project with that key already exists.' } },
    });
    expect(await new JiraDemo(taken.as).keyTaken('SEAM')).toBe(true);
    expect(taken.calls[0]).toMatchObject({
      as: 'app',
      path: '/rest/api/3/projectvalidate/key?key=SEAM',
    });
    const free = new FakeJira().on('GET /rest/api/3/projectvalidate/key', {
      status: 200,
      body: {},
    });
    expect(await new JiraDemo(free.as).keyTaken('SEAM')).toBe(false);
  });

  it('creates a company-managed software project as the app', async () => {
    const jira = new FakeJira().on('POST /rest/api/3/project', {
      status: 201,
      body: { key: 'SEAM', id: 10042 },
    });
    const id = await new JiraDemo(jira.as).createProject({
      key: 'SEAM',
      name: 'Seams demo',
      leadAccountId: 'acc-me',
    });
    expect(jira.calls[0]).toMatchObject({
      as: 'app',
      body: {
        key: 'SEAM',
        name: 'Seams demo',
        projectTypeKey: 'software',
        projectTemplateKey: DEMO_TEMPLATE,
        leadAccountId: 'acc-me',
      },
    });
    expect(id).toBe('10042');
  });

  it('reads a live project id and name, and a missing project as none', async () => {
    const jira = new FakeJira().on('GET /rest/api/3/project/SEAM', {
      status: 200,
      body: { id: '10042', key: 'SEAM', name: 'Seams demo' },
    });
    expect(await new JiraDemo(jira.as).project('SEAM')).toEqual({
      id: '10042',
      name: 'Seams demo',
    });
    const gone = new FakeJira().on('GET /rest/api/3/project/SEAM', { status: 404, body: {} });
    expect(await new JiraDemo(gone.as).project('SEAM')).toBeNull();
  });

  it('lists the items already in the demo project, as the app', async () => {
    const jira = new FakeJira().on('POST /rest/api/3/search/jql', {
      status: 200,
      body: {
        issues: [
          { key: 'SEAM-1', fields: { summary: 'Checkout revamp' } },
          { key: 'SEAM-2', fields: {} },
        ],
      },
    });
    expect(await new JiraDemo(jira.as).issuesIn('SEAM')).toEqual([
      { key: 'SEAM-1', summary: 'Checkout revamp' },
    ]);
    expect(jira.calls[0]).toMatchObject({
      as: 'app',
      body: { jql: 'project = "SEAM"', fields: ['summary'], maxResults: 100 },
    });
  });

  it('reads issue types by name', async () => {
    const jira = new FakeJira().on('GET /rest/api/3/project/SEAM', {
      status: 200,
      body: {
        issueTypes: [{ id: '1', name: 'Epic' }, { id: '2', name: 'Story' }, { name: 'broken' }],
      },
    });
    expect(await new JiraDemo(jira.as).issueTypes('SEAM')).toEqual(
      new Map([
        ['Epic', '1'],
        ['Story', '2'],
      ]),
    );
  });

  it('creates issues in one request as the viewer, children under their epic', async () => {
    const jira = new FakeJira().on('POST /rest/api/3/issue/bulk', {
      status: 201,
      body: { issues: [{ key: 'SEAM-3' }, { key: 'SEAM-4' }], errors: [] },
    });
    const keys = await new JiraDemo(jira.as).createIssues('SEAM', [
      { summary: 'One', typeId: '2' },
      { summary: 'Two', typeId: '2', parentKey: 'SEAM-1' },
    ]);
    expect(keys).toEqual(['SEAM-3', 'SEAM-4']);
    expect(jira.calls[0]).toMatchObject({
      as: 'user',
      body: {
        issueUpdates: [
          { fields: { project: { key: 'SEAM' }, summary: 'One', issuetype: { id: '2' } } },
          {
            fields: {
              project: { key: 'SEAM' },
              summary: 'Two',
              issuetype: { id: '2' },
              parent: { key: 'SEAM-1' },
            },
          },
        ],
      },
    });
    const failing = new FakeJira().on('POST /rest/api/3/issue/bulk', {
      status: 201,
      body: { issues: [], errors: [{ status: 400 }] },
    });
    await expect(
      new JiraDemo(failing.as).createIssues('SEAM', [{ summary: 'x', typeId: '2' }]),
    ).rejects.toThrow();
  });

  it('sets the Team field as the app, past the edit screen, without emails', async () => {
    const jira = new FakeJira().on('PUT /rest/api/3/issue/SEAM-1', { status: 204, body: null });
    await new JiraDemo(jira.as).setTeam('SEAM-1', 'customfield_10001', 'team-1');
    expect(jira.calls[0]).toMatchObject({
      as: 'app',
      path: '/rest/api/3/issue/SEAM-1?overrideScreenSecurity=true&notifyUsers=false',
      body: { fields: { customfield_10001: 'team-1' } },
    });
  });

  it('reports a refused assignee instead of failing', async () => {
    const accepted = new FakeJira().on('PUT /rest/api/3/issue/SEAM-1/assignee', {
      status: 204,
      body: null,
    });
    expect(await new JiraDemo(accepted.as).assign('SEAM-1', 'acc-alana')).toBe(true);
    expect(accepted.calls[0]).toMatchObject({ as: 'app', body: { accountId: 'acc-alana' } });
    const refused = new FakeJira().on('PUT /rest/api/3/issue/SEAM-1/assignee', {
      status: 400,
      body: {},
    });
    expect(await new JiraDemo(refused.as).assign('SEAM-1', 'acc-alana')).toBe(false);
    const broken = new FakeJira().on('PUT /rest/api/3/issue/SEAM-1/assignee', {
      status: 500,
      body: {},
    });
    await expect(new JiraDemo(broken.as).assign('SEAM-1', 'acc-alana')).rejects.toThrow();
  });

  it('links with the blocker as the inward issue, as the viewer', async () => {
    const jira = new FakeJira().on('POST /rest/api/3/issueLink', { status: 201, body: null });
    await new JiraDemo(jira.as).link('SEAM-9', 'SEAM-3');
    expect(jira.calls[0]).toMatchObject({
      as: 'user',
      body: {
        type: { name: 'Blocks' },
        inwardIssue: { key: 'SEAM-9' },
        outwardIssue: { key: 'SEAM-3' },
      },
    });
  });

  it('moves the project to the trash, and a missing project is fine', async () => {
    const jira = new FakeJira().on('DELETE /rest/api/3/project/SEAM', { status: 404, body: {} });
    await new JiraDemo(jira.as).deleteProject('SEAM');
    expect(jira.calls[0]).toMatchObject({
      as: 'app',
      path: '/rest/api/3/project/SEAM?enableUndo=true',
    });
    const refused = new FakeJira().on('DELETE /rest/api/3/project/SEAM', { status: 403, body: {} });
    await expect(new JiraDemo(refused.as).deleteProject('SEAM')).rejects.toThrow();
  });
  it('asks Jira whether the viewer is a Jira admin', async () => {
    const yes = new FakeJira().on('GET /rest/api/3/mypermissions', {
      status: 200,
      body: { permissions: { ADMINISTER: { havePermission: true } } },
    });
    expect(await new JiraDemo(yes.as).isAdmin()).toBe(true);
    expect(yes.calls[0]).toMatchObject({
      as: 'user',
      path: '/rest/api/3/mypermissions?permissions=ADMINISTER',
    });
    const no = new FakeJira().on('GET /rest/api/3/mypermissions', {
      status: 200,
      body: { permissions: { ADMINISTER: { havePermission: false } } },
    });
    expect(await new JiraDemo(no.as).isAdmin()).toBe(false);
  });
});
