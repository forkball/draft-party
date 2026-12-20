<script lang="ts">
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { accountState } from "#lib/session/account.svelte.ts";
  import { apiClient, rooms, voting } from "#lib/api/endpoints.ts";
  import ResultsMeta from "#lib/components/results/ResultsMeta.svelte";
  import VoteView from "#lib/components/voting/VoteView.svelte";
  import type { VoteApi } from "#lib/voting/ballot.ts";
  import { openVoteWatch } from "#lib/live/connect.ts";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
  // The room's own address, without whatever query or hash this visit came with.
  const shareUrl = $derived(
    new URL(resolve("/vote/[code]", { code: data.code }), page.url.origin).href,
  );

  function apiFor(code: string): VoteApi {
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
</script>

<ResultsMeta
  code={data.code}
  results={data.results}
  title="Vote on room {data.code} · Draft Party"
  cardTitle="Vote on the best lineup · Draft Party"
/>

{#key data.code}
  <VoteView
    code={data.code}
    access={data.access}
    results={data.results}
    {shareUrl}
    api={apiFor(data.code)}
    guest={!!accountState.me && !accountState.account}
  />
{/key}
