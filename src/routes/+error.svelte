<script lang="ts">
  import { page } from "$app/state";
  import { resolve } from "$app/paths";
  import FailureText from "$lib/components/FailureText.svelte";
</script>

<svelte:head><title>Error — TPT portal</title></svelte:head>

<div class="panel errors">
  <h1>{page.status}</h1>
  <FailureText failure={page.error ?? { message: "Something went wrong." }} />
  <a href={resolve("/search")}>Back to search</a>
</div>

<style>
  h1 {
    margin: 0 0 0.3rem;
    font-size: 1.4rem;
  }
</style>
