<script lang="ts">
  import { EMAIL_MAX_LENGTH } from "@draft/api";
  import { Input } from "../ui/input/index.ts";
  import Field from "../ui/Field.svelte";

  /** A username or an email, whichever the player signs in with. */
  let { value = $bindable(""), disabled }: { value?: string; disabled: boolean } = $props();

  const uid = $props.id();
</script>

<Field id="{uid}-login" label="Username or email">
  <Input
    id="{uid}-login"
    class="h-10"
    bind:value
    required
    maxlength={EMAIL_MAX_LENGTH}
    autocomplete="username"
    autocapitalize="none"
    {disabled}
  />
</Field>
