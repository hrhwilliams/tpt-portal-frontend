<script lang="ts">
  import MultiSelect from "./MultiSelect.svelte";
  import RowList from "./RowList.svelte";
  import AttributeRows from "./AttributeRows.svelte";
  import { ATTRIBUTE, NULL_TYPE, partAttributeTypes, setPartValues } from "$lib/query";
  import type { AttributePair, AttributeTypeDef, BoolOp, Schema } from "$lib/types";

  let {
    rows = $bindable(),
    op,
    advanced = false,
    schema,
    types = schema.attribute_types,
    noun = "attribute",
    nested,
    parts = false,
  }: {
    rows: AttributePair[];
    /** how rows combine; the page owns the switch, since it spans both attribute lists */
    op?: BoolOp;
    advanced?: boolean;
    schema: Schema;
    types?: AttributeTypeDef[];
    /** singular, lowercase name of what a row picks */
    noun?: string;
    /** label when nested under another row */
    nested?: string;
    /** rows are parts: a named part gets its own attribute rows */
    parts?: boolean;
  } = $props();

  const uid = $props.id();

  function typeDef(id: string) {
    return types.find((t) => t.id === id) ?? null;
  }

  /** The value input is a dropdown when the type uses a code table. */
  function vocabFor(id: string) {
    const table = typeDef(id)?.vocabulary;
    return table ? (schema.vocabularies[table] ?? null) : null;
  }

  function setValues(row: AttributePair, values: string[]) {
    if (parts) setPartValues(schema, row, values);
    else row.values = values;
  }
</script>

<RowList
  bind:rows
  {noun}
  {nested}
  op={op ?? "and"}
  note={op === "or" ? `Returned specimen may match any one ${noun}.` : "Returned specimens must match all rows"}
  negated={(row) => row.negated}
  blank={ATTRIBUTE.blank}
>
  {#snippet controls(row, i)}
    {@const vocab = vocabFor(row.type)}
    {#if advanced}
      <label class="neg" title="Require that the record does NOT have this {noun}">
        <input type="checkbox" bind:checked={row.negated} />
        <span>NOT</span>
      </label>
    {/if}

    <div class="field key">
      <label class="lbl" for="attr-type-{uid}-{i}">{noun[0].toUpperCase() + noun.slice(1)}</label>
      <select
        id="attr-type-{uid}-{i}"
        class:none={row.type === NULL_TYPE}
        bind:value={row.type}
        onchange={() => {
          row.values = [];
          row.attributes = [];
        }}
      >
        <!-- not re-pickable: a typeless row is filed by the fieldset it was added in -->
        <option value="" disabled>— choose —</option>
        {#each types as t (t.id)}
          <option value={t.id} title={t.description} class:none={t.id === NULL_TYPE}>{t.label}</option>
        {/each}
      </select>
    </div>

    <div class="field grow">
      <label class="lbl" for="attr-value-{uid}-{i}">
        Value <em class="hint">(optional)</em>
      </label>
      {#if vocab}
        <MultiSelect
          id="attr-value-{uid}-{i}"
          bind:selected={() => row.values, (v) => setValues(row, v)}
          options={vocab.map((v) => ({ value: v.value, label: v.value }))}
          placeholder="Any value"
          filterPlaceholder="Type to filter {vocab.length} values…"
        />
      {:else}
        <input
          id="attr-value-{uid}-{i}"
          type="text"
          autocomplete="off"
          value={row.values[0] ?? ""}
          oninput={(e) => setValues(row, [e.currentTarget.value])}
          disabled={!row.type || row.type === NULL_TYPE}
          placeholder={row.type === NULL_TYPE
            ? "takes no value"
            : row.type
              ? "free text"
              : `choose ${noun === "attribute" ? "an" : "a"} ${noun} first`}
        />
      {/if}
    </div>
  {/snippet}

  {#snippet below(row)}
    {@const def = typeDef(row.type)}
    {#if def?.description}
      <p class="desc">{def.description}</p>
    {/if}

    <!-- attributes stay in view while the row has any, since they are sent -->
    {#if parts && (row.attributes?.length || (row.type === "part_name" && row.values.some(Boolean)))}
      <AttributeRows
        bind:rows={() => row.attributes ?? [], (v) => (row.attributes = v)}
        {schema}
        types={partAttributeTypes(schema, row)}
        noun="part attribute"
        nested="Attributes of this part"
      />
    {/if}
  {/snippet}
</RowList>

<style>
  /* "none" is not a real type; italics set it apart, in the list and once picked */
  .none {
    font-style: italic;
  }
  /* the picked select is italic, but its other options are not */
  select.none option:not(.none) {
    font-style: normal;
  }
  .field label {
    flex-direction: row;
    align-items: baseline;
    gap: 0.35rem;
  }
  .neg {
    flex-direction: row;
    align-items: center;
    gap: 0.3rem;
    font-size: 0.75rem;
    font-weight: 600;
    padding-bottom: 0.4rem;
    white-space: nowrap;
  }
  .desc {
    margin: 0;
    font-size: 0.78rem;
    color: var(--muted);
    max-width: 70ch;
  }
</style>
