import { tierLabel } from "@draft/festival";
import type { DraftArtists, DraftView } from "@draft/api";
import { money } from "#lib/format.ts";
import type { GameEvent, PlayerId } from "@draft/game";

/**
 * What a draft update means for one player: sentences to announce, whether they were outbid,
 * and whether someone else skipped opening.
 */
export interface UpdateFeedback {
  /** For the `aria-live` region, in the order they happened. */
  announcements: string[];
  /** Someone else took the high bid that this player held. */
  outbid: boolean;
  /** The latest skip by someone else, to flash: a skip changes who has to act, and it's quick to miss. */
  skip?: string;
}

/** Describes `events`, which turned `before` into the next view, for player `you`. */
export function describeUpdate(
  before: DraftView,
  events: readonly GameEvent[],
  you: PlayerId,
  artists: DraftArtists,
): UpdateFeedback {
  const name = (id: PlayerId) => (id === you ? "You" : (before.players[id]?.name ?? "Someone"));
  const artist = (id: string) => artists[id]?.name ?? "an artist";
  let highBidder = before.lot?.highBid?.playerId;
  let outbid = false;
  let skip: string | undefined;
  const announcements: string[] = [];

  for (const event of events) {
    switch (event.type) {
      case "lotStarted":
        announcements.push(
          `Up next: ${artist(event.artistId)}, ${tierLabel(event.tier).toLowerCase()}. ` +
            (event.openerId === you ? "You open." : `${name(event.openerId)} opens.`),
        );
        break;
      case "opened":
        highBidder = event.playerId;
        announcements.push(`${name(event.playerId)} opened at ${money(event.amount)}.`);
        break;
      case "bidAccepted":
        if (highBidder === you && event.playerId !== you) outbid = true;
        highBidder = event.playerId;
        announcements.push(`${name(event.playerId)} bid ${money(event.amount)}.`);
        break;
      case "passed":
        announcements.push(`${name(event.playerId)} passed.`);
        break;
      case "skipped": {
        const said =
          `${name(event.playerId)} skipped. ` +
          (event.openerId === you ? "You open." : `${name(event.openerId)} opens.`);
        announcements.push(said);
        if (event.playerId !== you) skip = said;
        break;
      }
      case "lotDiscarded":
        announcements.push(
          `${name(event.playerId)} skipped too. Nobody wanted ${artist(event.artistId)}, so the next artist comes up.`,
        );
        if (event.playerId !== you) {
          skip = `${name(event.playerId)} skipped too. Nobody gets ${artist(event.artistId)}.`;
        }
        break;
      case "lotWon":
        announcements.push(
          `${name(event.playerId)} won ${artist(event.artistId)} for ${money(event.price)}.`,
        );
        break;
      case "draftCompleted":
        announcements.push("The draft is over.");
        break;
      case "resumed":
        announcements.push("The server restarted. The countdown picks up from here.");
        break;
      case "offerChanged":
        // Only the opener sees their offer field, and they're the one typing it.
        break;
    }
  }
  return skip === undefined ? { announcements, outbid } : { announcements, outbid, skip };
}
