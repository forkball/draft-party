<script lang="ts">
  import type { RoomSettings } from "@draft/api";
  import { plural, money } from "#lib/format.ts";
  import {
    AUDIENCE_LABELS,
    TIER_ORDER_LABELS,
    VISIBILITY_LABELS,
    tierOrderOf,
    decadesLabel,
    genresLabel,
  } from "#lib/rooms/settings.ts";
  import GroupTitle from "../ui/GroupTitle.svelte";

  let { settings }: { settings: RoomSettings } = $props();

  // The same groups and titles as the owner's form.
  // A fixed label column keeps the values lined up across groups.
  const list = "grid grid-cols-[8.5rem_1fr] gap-x-4 gap-y-1.5 [&_dt]:text-muted-foreground";
</script>

<div class="flex flex-col gap-5 text-sm">
  <section>
    <GroupTitle class="mb-2">Visibility</GroupTitle>
    <p>{VISIBILITY_LABELS[settings.visibility]}</p>
  </section>
  <section>
    <GroupTitle class="mb-2">Shared display</GroupTitle>
    <p>
      {settings.display ? "On: a shared screen plays the music" : "Off: each phone plays its own"}
    </p>
  </section>
  <section>
    <GroupTitle class="mb-2">Players</GroupTitle>
    <dl class={list}>
      <dt>Max players</dt>
      <dd>{settings.maxPlayers}</dd>
    </dl>
  </section>
  <section>
    <GroupTitle class="mb-2">Genres</GroupTitle>
    <p>{genresLabel(settings.genres)}</p>
  </section>
  <section>
    <GroupTitle class="mb-2">Decades</GroupTitle>
    <!-- An API older than the web app (a preview against production) sends no decades. -->
    <p>{decadesLabel(settings.decades ?? [])}</p>
  </section>
  <section>
    <GroupTitle class="mb-2">Running order</GroupTitle>
    <p>{TIER_ORDER_LABELS[tierOrderOf(settings)]}</p>
  </section>
  <section>
    <GroupTitle class="mb-2">Auction</GroupTitle>
    <dl class={list}>
      <dt>Budget per player</dt>
      <dd>{money(settings.budget)}</dd>
      <dt>Skips per player</dt>
      <dd>{settings.skipsPerPlayer}</dd>
      <dt>Opening offer</dt>
      <dd>{settings.openTimeoutSec}s</dd>
      <dt>Bid countdown</dt>
      <dd>{settings.bidTimeoutSec}s</dd>
    </dl>
  </section>
  <section>
    <GroupTitle class="mb-2">Voting</GroupTitle>
    <dl class={list}>
      <dt>Who can vote</dt>
      <dd>{AUDIENCE_LABELS[settings.votingAudience]}</dd>
      <dt>Voting window</dt>
      <dd>{plural(settings.votingWindowHours, "hour")}</dd>
    </dl>
  </section>
</div>
