<script lang="ts">
  import { page } from "$app/state";
  import { reportUrl, type Failure } from "$lib/api";

  let { failure }: { failure: Failure } = $props();
</script>

{failure.message}
{#if failure.id}
  <a href={reportUrl(failure.id, page.url.href)} target="_blank" rel="external noreferrer">Report this</a>
{/if}
