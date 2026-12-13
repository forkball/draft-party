<script lang="ts">
  import type { RoomSettings } from "@draft/api";
  import { plural, money } from "#lib/format.ts";
  import {
    AUDIENCE_LABELS,
    VISIBILITY_LABELS,
    decadesLabel,
    genresLabel,
  } from "#lib/rooms/settings.ts";

  let { settings }: { settings: RoomSettings } = $props();

  // The same groups and titles as the owner's form.
  const groupTitle = "mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase";
  // A fixed label column keeps the values lined up across groups.
  const list = "grid grid-cols-[8.5rem_1fr] gap-x-4 gap-y-1.5 [&_dt]:text-muted-foreground";
</script>

<div class="flex flex-col gap-5 text-sm">
  <section>
    <h3 class={groupTitle}>Visibility</h3>
    <p>{VISIBILITY_LABELS[settings.visibility]}</p>
  </section>
  <section>
    <h3 class={groupTitle}>Players</h3>
    <dl class={list}>
      <dt>Max players</dt>
      <dd>{settings.maxPlayers}</dd>
    </dl>
  </section>
  <section>
    <h3 class={groupTitle}>Genres</h3>
    <p>{genresLabel(settings.genres)}</p>
  </section>
  <section>
    <h3 class={groupTitle}>Decades</h3>
    <!-- An API older than the web app (a preview against production) sends no decades. -->
    <p>{decadesLabel(settings.decades ?? [])}</p>
  </section>
  <section>
    <h3 class={groupTitle}>Auction</h3>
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
    <h3 class={groupTitle}>Voting</h3>
    <dl class={list}>
      <dt>Who can vote</dt>
      <dd>{AUDIENCE_LABELS[settings.votingAudience]}</dd>
      <dt>Voting window</dt>
      <dd>{plural(settings.votingWindowHours, "hour")}</dd>
    </dl>
  </section>
</div>
