<script lang="ts">
  import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@draft/api";
  import { Input } from "../ui/input/index.ts";
  import Field from "../ui/Field.svelte";

  /** A password being chosen, on signing up or resetting it. */
  let {
    value = $bindable(""),
    label = "Password",
    disabled,
  }: { value?: string; label?: string; disabled: boolean } = $props();

  const uid = $props.id();
</script>

<Field id="{uid}-password" {label}>
  <Input
    id="{uid}-password"
    class="h-10"
    type="password"
    bind:value
    required
    minlength={PASSWORD_MIN_LENGTH}
    maxlength={PASSWORD_MAX_LENGTH}
    autocomplete="new-password"
    aria-describedby="{uid}-password-hint"
    {disabled}
  />
  <p id="{uid}-password-hint" class="text-sm text-muted-foreground">
    At least {PASSWORD_MIN_LENGTH} characters.
  </p>
</Field>
