<script lang="ts">
  import { resolve } from "$app/paths";
  import { FIXTURE_T0, PLAYERS, SCENARIOS, type ScenarioName } from "#lib/draft/fixtures.ts";
  import { SandboxDraft } from "#lib/draft/sandbox.svelte.ts";
  import { Button } from "../ui/button/index.ts";
  import * as Card from "../ui/card/index.ts";
  import { Label } from "../ui/label/index.ts";
  import DraftScreen from "./DraftScreen.svelte";

  const names = Object.keys(SCENARIOS) as ScenarioName[];
  const online = new Set(PLAYERS.map((player) => player.id));

  let scenario = $state<ScenarioName>("Opener during opening");
  let bots = $state(true);
  let restarts = $state(0);
  let sandbox = $state<SandboxDraft>();

  // Each scenario starts now, so its countdowns run from where the fixture left them.
  $effect(() => {
    void restarts;
    const { build, viewer } = SCENARIOS[scenario];
    const at = build(FIXTURE_T0).now - FIXTURE_T0;
    const draft = new SandboxDraft(build(Date.now() - at), viewer, bots);
    sandbox = draft;
    draft.start();
    return () => draft.stop();
  });
</script>

<Card.Root class="border-dashed">
  <Card.Header>
    <Card.Title><h1>Draft screen fixtures</h1></Card.Title>
    <Card.Description>
      Only in development and preview builds. The draft runs in this tab with the real rules: no
      server, and the other players are bots.
    </Card.Description>
  </Card.Header>
  <Card.Content class="flex flex-col gap-3">
    <div class="flex flex-col gap-1.5">
      <Label for="scenario">Start from</Label>
      <select
        id="scenario"
        bind:value={scenario}
        class="h-10 rounded-md border border-input bg-background px-3 text-sm"
      >
        {#each names as name (name)}
          <option value={name}>{name}</option>
        {/each}
      </select>
    </div>
    <div class="flex items-center justify-between gap-2">
      <label class="flex items-center gap-2 text-sm">
        <input type="checkbox" bind:checked={bots} class="size-4 accent-primary" />
        Bots open and bid
      </label>
      <Button variant="outline" size="sm" onclick={() => restarts++}>Restart</Button>
    </div>
  </Card.Content>
</Card.Root>

{#if sandbox}
  <!-- A new screen per run, so nothing carries over from the last one. -->
  {#key sandbox}
    <DraftScreen
      view={sandbox.view}
      artists={sandbox.artists}
      you={sandbox.you}
      serverOffset={0}
      {online}
      actions={sandbox.actions}
      feedback={sandbox.feedback}
      resultsHref={resolve("/dev/draft")}
    />
  {/key}
{/if}
