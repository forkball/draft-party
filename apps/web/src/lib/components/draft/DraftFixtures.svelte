<script lang="ts">
  import { resolve } from "$app/paths";
  import { FIXTURE_T0, SCENARIOS, type ScenarioName } from "#lib/fixtures/draft.ts";
  import { SandboxDraft } from "#lib/draft/sandbox.svelte.ts";
  import { Button } from "../ui/button/index.ts";
  import * as Card from "../ui/card/index.ts";
  import { Label } from "../ui/label/index.ts";
  import DraftScreen from "./DraftScreen.svelte";
  import NativeSelect from "../ui/NativeSelect.svelte";
  import Checkbox from "../ui/Checkbox.svelte";

  const names = Object.keys(SCENARIOS) as ScenarioName[];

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
      <NativeSelect id="scenario" bind:value={scenario}>
        {#each names as name (name)}
          <option value={name}>{name}</option>
        {/each}
      </NativeSelect>
    </div>
    <div class="flex items-center justify-between gap-2">
      <Checkbox bind:checked={bots}>Bots open and bid</Checkbox>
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
      online={new Set(Object.keys(sandbox.state.players))}
      actions={sandbox.actions}
      feedback={sandbox.feedback}
      votingHref={resolve("/dev/draft")}
    />
  {/key}
{/if}
