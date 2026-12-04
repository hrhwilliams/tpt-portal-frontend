<script lang="ts" generics="T extends object">
  import type { Snippet } from "svelte";

  let {
    rows = $bindable(),
    blank,
    noun,
    op = "and",
    note,
    nested,
    negated,
    controls,
    below,
  }: {
    rows: T[];
    /** a new, empty row for "+ Add" */
    blank: () => T;
    /** singular, lowercase name of what a row is */
    noun: string;
    /** shown between rows */
    op?: "and" | "or";
    /** shown under the list once it has more than one row */
    note?: string;
    /** label of a list nested under another row: indented, rows unboxed */
    nested?: string;
    negated?: (row: T) => boolean;
    /** the row's own inputs */
    controls: Snippet<[T, number]>;
    /** whatever opens under a row, e.g. a nested list */
    below?: Snippet<[T, number]>;
  } = $props();
</script>

<div class="rows" class:nested>
  {#if nested}<span class="lbl">{nested}</span>{/if}

  {#each rows as row, i (row)}
    {#if i > 0}<div class="op">{op.toUpperCase()}</div>{/if}
    <div class="row" class:negated={negated?.(row)}>
      <div class="controls">
        {@render controls(row, i)}
        <button
          type="button"
          class="rm"
          onclick={() => (rows = rows.filter((r) => r !== row))}
          aria-label="Remove this {noun}"
        >
          <!-- drawn, not "×": the glyph sits off-centre in most fonts -->
          <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"
            ><path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" /></svg
          >
        </button>
      </div>
      {@render below?.(row, i)}
    </div>
  {/each}

  <button type="button" class="add" onclick={() => (rows = [...rows, blank()])}>+ Add {noun}</button>

  {#if note && rows.length > 1}
    <p class="note">{note}</p>
  {/if}
</div>

<style>
  .row {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    padding: 0.5rem;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--panel);
    --btn-bg: var(--bg);
  }
  .row.negated {
    border-color: #b4544a;
    background: color-mix(in srgb, #b4544a 8%, var(--panel));
  }
  .controls {
    display: flex;
    gap: 0.6rem;
    align-items: flex-end;
  }
  /* the field a row is keyed by (rank, attribute type, part field) is one width in every list */
  .controls :global(.key) {
    flex: 0 0 12rem;
    min-width: 0;
  }
  .controls :global(.field > :is(input, select)) {
    width: 100%;
  }
  /* a field label's aside, such as "(optional)" */
  .controls :global(.hint) {
    font-style: normal;
    opacity: 0.7;
  }
  .nested {
    gap: 0.45rem;
    border-left: 2px solid var(--line);
    padding-left: 0.7rem;
    margin-left: 0.2rem;
  }
  .nested > .row {
    padding: 0;
    border: 0;
    background: none;
  }
  .op {
    font-size: 0.72rem;
    font-weight: 700;
    color: var(--muted);
    letter-spacing: 0.06em;
    padding-left: 0.5rem;
  }
  .rm {
    height: var(--control-h);
    padding: 0 0.75rem;
    display: grid;
    place-items: center;
  }
  .add {
    align-self: flex-start;
  }
  .note {
    margin: 0;
  }
</style>
