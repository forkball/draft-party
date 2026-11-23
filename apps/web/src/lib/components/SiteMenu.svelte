<script lang="ts">
  import type { AccountView } from "@draft/api";
  import { resolve } from "$app/paths";
  import MenuIcon from "@lucide/svelte/icons/menu";
  import { DropdownMenu } from "bits-ui";
  import { buttonVariants } from "./ui/button/index.ts";

  let {
    account,
    loaded,
    signOut,
  }: {
    account: AccountView | null;
    /** Whether it's known yet who this browser is. */
    loaded: boolean;
    signOut: () => Promise<void>;
  } = $props();

  // bits-ui's menu, styled like the shadcn-svelte components in ui/. The
  // shadcn CLI can't reach its registry from every environment.
  const item =
    "flex cursor-default items-center rounded-sm px-2 py-1.5 text-sm text-popover-foreground outline-hidden select-none hover:no-underline data-highlighted:bg-accent data-highlighted:text-accent-foreground";
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger
    class={buttonVariants({ variant: "ghost", size: "icon" })}
    aria-label="Menu"
    title="Menu"
  >
    <MenuIcon class="size-5" aria-hidden="true" />
  </DropdownMenu.Trigger>
  <DropdownMenu.Portal>
    <DropdownMenu.Content
      align="end"
      sideOffset={4}
      class="z-50 min-w-44 rounded-md bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10"
    >
      {#if account}
        <DropdownMenu.Group>
          <DropdownMenu.GroupHeading
            class="px-2 py-1.5 text-xs text-muted-foreground [overflow-wrap:anywhere]"
          >
            Signed in as {account.username}
          </DropdownMenu.GroupHeading>
        </DropdownMenu.Group>
        <DropdownMenu.Separator class="-mx-1 my-1 h-px bg-border" />
      {/if}
      {#if account}
        <DropdownMenu.Item class={item}>
          {#snippet child({ props })}<a {...props} href={resolve("/account")}>Account</a>{/snippet}
        </DropdownMenu.Item>
        <DropdownMenu.Item class={item}>
          {#snippet child({ props })}
            <a {...props} href={resolve("/account/settings")}>Settings</a>
          {/snippet}
        </DropdownMenu.Item>
      {/if}
      <DropdownMenu.Item class={item}>
        {#snippet child({ props })}<a {...props} href={resolve("/submissions")}>Feedback</a
          >{/snippet}
      </DropdownMenu.Item>
      {#if account}
        <DropdownMenu.Separator class="-mx-1 my-1 h-px bg-border" />
        <DropdownMenu.Item class={item} onSelect={() => void signOut()}>Sign out</DropdownMenu.Item>
      {:else if loaded}
        <!-- Nothing about the account until it's known, rather than "Sign in" flashing for a signed-in player. -->
        <DropdownMenu.Item class={item}>
          {#snippet child({ props })}<a {...props} href={resolve("/sign-in")}>Sign in</a>{/snippet}
        </DropdownMenu.Item>
        <DropdownMenu.Item class={item}>
          {#snippet child({ props })}
            <a {...props} href={resolve("/sign-up")}>Create an account</a>
          {/snippet}
        </DropdownMenu.Item>
      {/if}
    </DropdownMenu.Content>
  </DropdownMenu.Portal>
</DropdownMenu.Root>
