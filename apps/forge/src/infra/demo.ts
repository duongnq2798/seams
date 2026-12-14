import { route } from '@forge/api';
import type { DemoIssueInput, DemoPort } from '../ports';
import { check, type JiraAs, JiraError, ok } from './jira';
import { list, obj, str } from './json';

/** Company-managed Kanban: it has Epic, Story, Task and Bug, and the Team field works on it. */
/** Jira sends project ids as numbers or strings. */
const idOf = (v: unknown): string =>
  typeof v === 'number' ? String(v) : typeof v === 'string' ? v : '';

export const DEMO_TEMPLATE = 'com.pyxis.greenhopper.jira:gh-simplified-kanban-classic';

export class JiraDemo implements DemoPort {
  constructor(private readonly jiraAs: JiraAs) {}

  /** Project setup, the Team field and assignees: as the app (manage:jira-configuration). */
  private get app() {
    return this.jiraAs('app');
  }

  /** Items and links a person would make: as the admin who pressed Load demo. */
  private get user() {
    return this.jiraAs('user');
  }

  async keyTaken(key: string): Promise<boolean> {
    // GET project/{key} answers 404 for a project in the trash, which still holds the key.
    const body = obj(
      check(
        await this.app.request(route`/rest/api/3/projectvalidate/key?key=${key}`),
        'project key check',
      ),
    );
    return str(obj(body.errors).projectKey) !== '';
  }

  async createProject(input: {
    key: string;
    name: string;
    leadAccountId: string;
  }): Promise<string> {
    const body = obj(
      check(
        await this.app.request(route`/rest/api/3/project`, {
          method: 'POST',
          body: {
            key: input.key,
            name: input.name,
            projectTypeKey: 'software',
            projectTemplateKey: DEMO_TEMPLATE,
            leadAccountId: input.leadAccountId,
            assigneeType: 'UNASSIGNED',
          },
        }),
        'project create',
      ),
    );
    return idOf(body.id);
  }

  async project(key: string): Promise<{ id: string; name: string } | null> {
    const reply = await this.app.request(route`/rest/api/3/project/${key}`);
    if (reply.status === 404) return null;
    const body = obj(check(reply, 'project read'));
    const id = idOf(body.id);
    return id ? { id, name: str(body.name) } : null;
  }

  async issuesIn(projectKey: string): Promise<{ key: string; summary: string }[]> {
    const body = obj(
      check(
        await this.app.request(route`/rest/api/3/search/jql`, {
          method: 'POST',
          body: { jql: `project = "${projectKey}"`, fields: ['summary'], maxResults: 100 },
        }),
        'issue search',
      ),
    );
    return list(body.issues).flatMap((raw) => {
      const i = obj(raw);
      const key = str(i.key);
      const summary = str(obj(i.fields).summary);
      return key && summary ? [{ key, summary }] : [];
    });
  }

  async issueTypes(projectKey: string): Promise<Map<string, string>> {
    const body = obj(
      check(await this.app.request(route`/rest/api/3/project/${projectKey}`), 'project read'),
    );
    const types = new Map<string, string>();
    for (const raw of list(body.issueTypes)) {
      const t = obj(raw);
      if (str(t.id) && str(t.name)) types.set(str(t.name), str(t.id));
    }
    return types;
  }

  async createIssues(projectKey: string, issues: readonly DemoIssueInput[]): Promise<string[]> {
    const body = obj(
      check(
        await this.user.request(route`/rest/api/3/issue/bulk`, {
          method: 'POST',
          body: {
            issueUpdates: issues.map((i) => ({
              fields: {
                project: { key: projectKey },
                summary: i.summary,
                issuetype: { id: i.typeId },
                ...(i.parentKey ? { parent: { key: i.parentKey } } : {}),
              },
            })),
          },
        }),
        'issue create',
      ),
    );
    if (list(body.errors).length > 0) throw new JiraError(400, 'issue create');
    return list(body.issues).map((i) => str(obj(i).key));
  }

  async setTeam(issueKey: string, fieldId: string, teamId: string): Promise<void> {
    check(
      await this.app.request(
        route`/rest/api/3/issue/${issueKey}?overrideScreenSecurity=true&notifyUsers=false`,
        { method: 'PUT', body: { fields: { [fieldId]: teamId } } },
      ),
      'team set',
    );
  }

  async assign(issueKey: string, accountId: string): Promise<boolean> {
    const reply = await this.app.request(route`/rest/api/3/issue/${issueKey}/assignee`, {
      method: 'PUT',
      body: { accountId },
    });
    if (ok(reply)) return true;
    if (reply.status === 400 || reply.status === 403) return false;
    throw new JiraError(reply.status, 'assign');
  }

  async link(blockerKey: string, blockedKey: string): Promise<void> {
    // Seen live in Plan 1: the inward issue is the one that blocks.
    check(
      await this.user.request(route`/rest/api/3/issueLink`, {
        method: 'POST',
        body: {
          type: { name: 'Blocks' },
          inwardIssue: { key: blockerKey },
          outwardIssue: { key: blockedKey },
        },
      }),
      'issue link',
    );
  }

  async deleteProject(idOrKey: string): Promise<void> {
    const reply = await this.app.request(route`/rest/api/3/project/${idOrKey}?enableUndo=true`, {
      method: 'DELETE',
    });
    if (reply.status !== 404) check(reply, 'project delete');
  }

  async isAdmin(): Promise<boolean> {
    const body = obj(
      check(
        await this.user.request(route`/rest/api/3/mypermissions?permissions=ADMINISTER`),
        'permission check',
      ),
    );
    return obj(obj(body.permissions).ADMINISTER).havePermission === true;
  }
}
