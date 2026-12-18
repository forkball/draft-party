import type { VotingView } from "@draft/api";

/** What the share sheet says with the vote link: an invitation to vote, or to the players only. */
export function voteShareText(audience: VotingView["audience"]): string {
  return audience === "players"
    ? "Our Draft Party lineups are in. Vote on who drafted best"
    : "Which Draft Party lineup is best? Vote here";
}
