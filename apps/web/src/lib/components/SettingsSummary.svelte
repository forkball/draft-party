<script lang="ts">
  import type { RoomSettings } from "@draft/api";
  import { AUDIENCE_LABELS, VISIBILITY_LABELS } from "#lib/settings.ts";

  let { settings }: { settings: RoomSettings } = $props();
</script>

<dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm [&_dt]:text-muted-foreground">
  <dt>Visibility</dt>
  <dd>{VISIBILITY_LABELS[settings.visibility]}</dd>
  <dt>Budget per player</dt>
  <dd>${settings.budget}</dd>
  <dt>Opening offer</dt>
  <dd>{settings.openTimeoutSec}s</dd>
  <dt>Bid countdown</dt>
  <dd>{settings.bidTimeoutSec}s</dd>
  <dt>Who can vote</dt>
  <dd>{AUDIENCE_LABELS[settings.votingAudience]}</dd>
  <dt>Voting window</dt>
  <dd>{settings.votingWindowHours} hours</dd>
</dl>
