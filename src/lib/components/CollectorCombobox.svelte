<script lang="ts">
  import Combobox, { type Match } from "./Combobox.svelte";
  import { getCollectors } from "$lib/api";

  let { value = $bindable(), id }: { value: string; id?: string } = $props();

  async function search(q: string, signal: AbortSignal): Promise<Match[]> {
    const matches = await getCollectors(fetch, q, signal);
    return matches.map((m) => ({ key: m.value, label: m.value, count: m.count }));
  }
</script>

<Combobox {id} bind:value {search} placeholder="Any collector name" noMatchText="No match." />
