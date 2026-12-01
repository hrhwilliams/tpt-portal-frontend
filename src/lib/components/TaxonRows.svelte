<script lang="ts">
  import MultiSelect from "./MultiSelect.svelte";
  import TaxonCombobox from "./TaxonCombobox.svelte";
  import { DEFAULT_RANK, NULL_TYPE } from "$lib/query";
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

  function addRow() {
    const last = rows[rows.length - 1];
    rows = [...rows, { rank: last?.rank || DEFAULT_RANK, name: "", relations: [], related: [] }];
  }

  // a name picked at one rank rarely exists at another
  function setRank(row: { rank: string; name: string }, rank: string) {
    row.rank = rank;
    row.name = "";
  }

  function removeRow(i: number) {
    rows = rows.filter((_, n) => n !== i);
  }

  function addRelated(row: TaxonPair) {
    row.related = [...row.related, { rank: DEFAULT_RANK, name: "" }];
  }

  function removeRelated(row: TaxonPair, target: RelatedTaxon) {
    row.related = row.related.filter((r) => r !== target);
  }
</script>

<div class="rows">
  {#each rows as row, i (row)}
    {#if i > 0}<div class="op">OR</div>{/if}
    <div class="row">
      <div class="controls">
        <div class="pair">
          <div class="field rank">
            <label class="lbl" for="taxon-rank-{i}">Rank</label>
            <select id="taxon-rank-{i}" bind:value={() => row.rank, (v) => setRank(row, v)}>
              {#each schema.ranks as r (r.id)}
                <option value={r.id}>{r.label}</option>
              {/each}
            </select>
          </div>
          <div class="field name">
            <label class="lbl" for="taxon-name-{i}">Name</label>
            <TaxonCombobox id="taxon-name-{i}" bind:value={row.name} rank={row.rank} />
          </div>
        </div>
        <div class="field grow">
          <span class="lbl">Related to another record as</span>
          <MultiSelect
            id="taxon-relations-{i}"
            bind:selected={() => row.relations, (v) => setRelations(row, v)}
            options={relationOptions}
            placeholder="Any relationship"
            filterPlaceholder="Type to filter {schema.relations.length} relationships…"
          />
        </div>
        <button type="button" class="rm" onclick={() => removeRow(i)} aria-label="Remove this taxon"> × </button>
      </div>

      {#if row.relations.length && !row.relations.includes(NULL_TYPE)}
        <div class="related">
          <span class="lbl">Restrict to specific related taxa</span>

          {#each row.related as rel, j (rel)}
            {#if j > 0}<div class="op">OR</div>{/if}
            <div class="pair">
              <div class="field rank">
                <label class="lbl" for="related-rank-{i}-{j}">Rank</label>
                <select id="related-rank-{i}-{j}" bind:value={() => rel.rank, (v) => setRank(rel, v)}>
                  {#each schema.ranks as r (r.id)}
                    <option value={r.id}>{r.label}</option>
                  {/each}
                </select>
              </div>
              <div class="field name">
                <label class="lbl" for="related-name-{i}-{j}">Name</label>
                <TaxonCombobox id="related-name-{i}-{j}" bind:value={rel.name} rank={rel.rank} />
              </div>
              <button
                type="button"
                class="rm"
                onclick={() => removeRelated(row, rel)}
                aria-label="Remove this related taxon"
              >
                ×
              </button>
            </div>
          {/each}

          <button type="button" class="add" onclick={() => addRelated(row)}>+ Add related taxon</button>

          {#if row.related.length > 1}
            <p class="note">Matches a record related to any one of these taxa.</p>
          {/if}
        </div>
      {/if}
    </div>
  {/each}

  <button type="button" class="add" onclick={addRow}>+ Add taxon</button>

  {#if rows.length > 1}
    <p class="note">Returned specimens may match any of these taxa.</p>
  {/if}
</div>

<style>
  .note {
    margin: 0;
  }
  .row {
    flex-direction: column;
    align-items: stretch;
    gap: 0.45rem;
  }
  .controls {
    display: flex;
    gap: 0.6rem;
    align-items: flex-end;
  }
  .pair {
    display: flex;
    gap: 0.6rem;
    align-items: flex-end;
    flex: 1;
    min-width: 0;
  }
  .rank {
    flex: 1;
    min-width: 0;
  }
  .name {
    flex: 2;
    min-width: 0;
  }
  .rank select {
    width: 100%;
  }
  .related {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    border-left: 2px solid var(--line);
    padding-left: 0.7rem;
    margin-left: 0.2rem;
  }
</style>
