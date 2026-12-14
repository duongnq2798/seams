import type { Seam } from './types.js';

export interface Contact {
  accountId: string | null;
  reason: string;
}

export interface ContactInput {
  seam: Seam;
  myTeamName: string;
  viewerAccountId: string;
  /** People in both the viewer's team and the other team. */
  sharedMemberIds: readonly string[];
  isHuman: (accountId: string) => boolean;
}

/** Shared members are suggested only when the two teams share this many people or fewer. */
export const MAX_SHARED = 3;

/** Who to ask about a seam, and why (spec section 10). */
export function suggestContact(input: ContactInput): Contact {
  const { seam, myTeamName, viewerAccountId, sharedMemberIds, isHuman } = input;
  const usable = (id: string | null): id is string =>
    id !== null && id !== '' && id !== viewerAccountId && isHuman(id);
  if (usable(seam.waitingOnAssignee)) {
    return { accountId: seam.waitingOnAssignee, reason: `Assigned to ${seam.waitingOnKey}` };
  }
  if (sharedMemberIds.length >= 1 && sharedMemberIds.length <= MAX_SHARED) {
    const pick = [...sharedMemberIds].sort().find(usable);
    if (pick) {
      return { accountId: pick, reason: `In both ${myTeamName} and ${seam.otherTeam.name}` };
    }
  }
  const pick = `Pick someone from ${seam.otherTeam.name}.`;
  if (seam.waitingOnAssignee === viewerAccountId) {
    return { accountId: null, reason: `Assigned to you. ${pick}` };
  }
  return { accountId: null, reason: seam.waitingOnAssignee ? pick : `No assignee. ${pick}` };
}
