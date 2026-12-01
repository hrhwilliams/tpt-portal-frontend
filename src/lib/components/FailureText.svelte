<script lang="ts">
  import { page } from "$app/state";
  import { reportUrl, type Failure } from "$lib/api";

  let { failure }: { failure: Failure } = $props();
</script>

<p class="failure">
  {#if failure.id}
    Something went wrong on our end!
    <a href={reportUrl(failure.id, page.url.href)} target="_blank" rel="external noreferrer"
      >Please submit a bug report ↗</a
    >.
  {:else}
    {failure.message}
  {/if}
</p>

<style>
  .failure {
    color: #b4544a;
  }
</style>
