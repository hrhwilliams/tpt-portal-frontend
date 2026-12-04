<script lang="ts">
  import MultiSelect from "./MultiSelect.svelte";
  import RowList from "./RowList.svelte";
  import TaxonCombobox from "./TaxonCombobox.svelte";
  import { DEFAULT_RANK, NULL_TYPE, TAXON } from "$lib/query";
  import type { RelatedTaxon, Schema, TaxonPair } from "$lib/types";

  let { rows = $bindable(), schema }: { rows: TaxonPair[]; schema: Schema } = $props();

  // "none" first: records related to nothing, so it excludes every other relationship
  const relationOptions = $derived([
    { value: NULL_TYPE, label: "none", italic: true, exclusive: true },
    ...schema.relations.map((r) => ({ value: r.value, label: r.value })),
  ]);

  // related taxa make no sense for "none", and their section hides
  function setRelations(row: TaxonPair, v: string[]) {
    row.relations = v;
    if (v.includes(NULL_TYPE)) row.related = [];
  }

  // a name picked at one rank rarely exists at another
  function setRank(row: { rank: string; name: string }, rank: string) {
    row.rank = rank;
    row.name = "";
  }
</script>

{#snippet taxon(t: { rank: string; name: string }, kind: string, key: string)}
  <div class="pair">
    <div class="field key">
      <label class="lbl" for="{kind}-rank-{key}">Rank</label>
      <select id="{kind}-rank-{key}" bind:value={() => t.rank, (v) => setRank(t, v)}>
        {#each schema.ranks as r (r.id)}
          <option value={r.id}>{r.label}</option>
        {/each}
      </select>
    </div>
    <div class="field grow">
      <label class="lbl" for="{kind}-name-{key}">Name</label>
      <TaxonCombobox id="{kind}-name-{key}" bind:value={t.name} rank={t.rank} />
    </div>
  </div>
{/snippet}

<RowList bind:rows noun="taxon" op="or" blank={() => ({ ...TAXON.blank(), rank: rows.at(-1)?.rank || DEFAULT_RANK })}>
  {#snippet controls(row, i)}
    {@render taxon(row, "taxon", `${i}`)}
    <div class="field grow">
      <span class="lbl">Relationship <em class="hint">(optional)</em></span>
      <MultiSelect
        id="taxon-relations-{i}"
        bind:selected={() => row.relations, (v) => setRelations(row, v)}
        options={relationOptions}
        placeholder="Any relationship"
        filterPlaceholder="Type to filter {schema.relations.length} relationships…"
      />
    </div>
  {/snippet}
  {#snippet below(row, i)}
    {#if row.relations.length && !row.relations.includes(NULL_TYPE)}
      <RowList
        bind:rows={row.related}
        nested="Restrict to specific related taxa"
        noun="related taxon"
        op="or"
        note="Matches a record related to any one of these taxa."
        blank={(): RelatedTaxon => ({ rank: DEFAULT_RANK, name: "" })}
      >
        {#snippet controls(rel, j)}
          {@render taxon(rel, "related", `${i}-${j}`)}
        {/snippet}
      </RowList>
    {/if}
  {/snippet}
</RowList>

<style>
  .pair {
    display: flex;
    gap: 0.6rem;
    align-items: flex-end;
    /* shares the row with Relationship; the 10em head start makes Relationship 5em narrower than an even split */
    flex: 1 1 10em;
    min-width: 0;
  }
</style>
