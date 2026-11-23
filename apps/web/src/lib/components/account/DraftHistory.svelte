<script lang="ts">
  import type { HistoryResponse, HistoryRoom, PickOutcome } from "@draft/api";
  import { resolve } from "$app/paths";
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import TrophyIcon from "@lucide/svelte/icons/trophy";
  import { tierLabel } from "#lib/draft/tiers.ts";
  import { errorMessage } from "#lib/errors.ts";
  import ErrorAlert from "../ErrorAlert.svelte";
  import * as Card from "../ui/card/index.ts";

  let { load }: { load: () => Promise<HistoryResponse> } = $props();

  const history = $derived(load());
  const names = new Intl.ListFormat("en", { type: "conjunction" });

  /** The other players, by the names they used in that room. */
  function opponents(room: HistoryRoom): string {
    const others = room.players.filter((name) => name !== room.displayName);
    return others.length > 0 ? `With ${names.format(others)}` : "";
  }

  function outcome({ winners, youWon }: PickOutcome): string {
    if (youWon) return winners.length > 1 ? "You shared it" : "You won";
    if (winners.length > 1) return `${names.format(winners)} shared it`;
    return `${winners[0]} won`;
  }

  const drafted = (iso: string) =>
    new Date(iso).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
</script>

<section class="flex flex-col gap-3" aria-labelledby="history-heading">
  <h2 id="history-heading" class="text-lg font-semibold">Your drafts</h2>
  {#await history}
    <div class="flex justify-center py-8" role="status">
      <LoaderCircleIcon class="size-6 animate-spin text-muted-foreground" aria-hidden="true" />
      <span class="sr-only">Loading your drafts…</span>
    </div>
  {:then { totals, rooms }}
    <dl class="grid grid-cols-3 gap-2 text-center">
      {#each [{ label: "Drafts", value: totals.drafts }, { label: "Players' pick wins", value: totals.playersPickWins }, { label: "Crowd pick wins", value: totals.crowdPickWins }] as stat (stat.label)}
        <div class="flex flex-col-reverse rounded-xl bg-card px-2 py-3 ring-1 ring-foreground/10">
          <dt class="text-xs text-muted-foreground">{stat.label}</dt>
          <dd class="font-mono text-2xl font-semibold tabular-nums">{stat.value}</dd>
        </div>
      {/each}
    </dl>

    {#if rooms.length === 0}
      <p class="text-muted-foreground">
        Your finished drafts show here, on any device you sign in on.
      </p>
    {:else}
      <ul class="flex flex-col gap-3">
        {#each rooms as room (room.code)}
          <li>
            <Card.Root>
              <Card.Header>
                <Card.Title>
                  <h3 class="flex items-baseline justify-between gap-3">
                    <a
                      href={resolve("/vote/[code]", { code: room.code })}
                      class="font-mono tracking-widest">{room.code}</a
                    >
                    <span class="text-sm font-normal text-muted-foreground">
                      {drafted(room.draftedAt)}
                    </span>
                  </h3>
                </Card.Title>
                <Card.Description class="[overflow-wrap:anywhere]">
                  {opponents(room)}
                </Card.Description>
              </Card.Header>
              <Card.Content class="flex flex-col gap-3">
                {#if room.playersPick}
                  <dl class="flex flex-col gap-1 text-sm">
                    {#each [{ label: "Players' pick", pick: room.playersPick }, { label: "Crowd pick", pick: room.crowdPick }] as { label, pick } (label)}
                      <div class="flex justify-between gap-3">
                        <dt class="text-muted-foreground">{label}</dt>
                        <dd
                          class="text-right [overflow-wrap:anywhere]"
                          class:font-semibold={pick?.youWon}
                        >
                          {#if pick}
                            {#if pick.youWon}<TrophyIcon
                                class="mr-1 inline size-4 align-[-3px]"
                                aria-hidden="true"
                              />{/if}{outcome(pick)}
                          {:else}
                            <span class="text-muted-foreground">No crowd votes</span>
                          {/if}
                        </dd>
                      </div>
                    {/each}
                  </dl>
                {:else}
                  <p class="text-sm">
                    Voting's still open.
                    <a href={resolve("/vote/[code]", { code: room.code })}>Go to the vote</a>
                  </p>
                {/if}
                <div class="flex flex-col gap-1">
                  <p class="text-sm text-muted-foreground">
                    As {room.displayName} · Spent ${room.spent}
                  </p>
                  <ol class="flex flex-col divide-y" aria-label="Your lineup in {room.code}">
                    {#each room.lineup as entry (entry.artistId)}
                      <li class="flex items-center gap-3 py-1.5">
                        <span class="w-24 shrink-0 text-xs text-muted-foreground">
                          {tierLabel(entry.tier)}
                        </span>
                        <span class="flex-1 font-medium [overflow-wrap:anywhere]">{entry.name}</span
                        >
                        <span class="font-mono text-sm tabular-nums">${entry.price}</span>
                      </li>
                    {:else}
                      <li class="text-sm text-muted-foreground italic">No artists</li>
                    {/each}
                  </ol>
                </div>
              </Card.Content>
            </Card.Root>
          </li>
        {/each}
      </ul>
    {/if}
  {:catch error}
    <ErrorAlert message={errorMessage(error)} />
  {/await}
</section>
