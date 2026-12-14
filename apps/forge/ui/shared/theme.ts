import { view } from '@forge/bridge';

/** Applies Jira's light or dark theme as design tokens (`--ds-*`) on this page. */
export function enableTheme(): void {
  view.theme.enable().catch(() => undefined);
}
