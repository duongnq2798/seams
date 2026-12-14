import { privacy } from '@forge/api';
import type { PrivacyPort } from '../ports';

/**
 * Atlassian's personal data reporting API (scope report:personal-data). The helper posts to
 * /app/report-accounts as the app, resolves to [] on 204, and rejects with the Response on any
 * status other than 200 or 204.
 */
export const forgePrivacy: PrivacyPort = {
  report: (accounts) =>
    privacy.reportPersonalData(
      accounts.map(({ accountId, updatedAt }) => ({ accountId, updatedAt })),
    ),
};
