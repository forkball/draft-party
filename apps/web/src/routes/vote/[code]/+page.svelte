<script lang="ts">
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { accountState } from "#lib/session/account.svelte.ts";
  import ResultsMeta from "#lib/components/results/ResultsMeta.svelte";
  import VoteView from "#lib/components/voting/VoteView.svelte";
  import { voteApi } from "#lib/voting/api.ts";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
  // The room's own address, without whatever query or hash this visit came with.
  const shareUrl = $derived(
    new URL(resolve("/vote/[code]", { code: data.code }), page.url.origin).href,
  );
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
    api={voteApi(data.code)}
    guest={!!accountState.me && !accountState.account}
  />
{/key}
