import { apiClient, rooms, voting } from "#lib/api/endpoints.ts";
import { openVoteWatch } from "#lib/live/connect.ts";
import type { VoteApi } from "./ballot.ts";

/** Room `code`'s vote, over the API with this browser's token, and watched on the room server. */
export function voteApi(code: string): VoteApi {
  const client = apiClient();
  return {
    ballot: () => voting(client).ballot(code),
    votes: () => voting(client).votes(code),
    room: () => rooms(client).get(code),
    results: () => rooms(client).results(code),
    submit: (ranking) => voting(client).submit(code, ranking),
    abstain: () => voting(client).abstain(code),
    update: (patch) => voting(client).update(code, patch),
    close: () => voting(client).close(code),
    nameLineup: (lineupName) => voting(client).nameLineup(code, lineupName),
    watch: (handlers) => openVoteWatch(code, handlers),
  };
}
