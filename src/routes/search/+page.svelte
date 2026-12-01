<script lang="ts">
  import { afterNavigate } from "$app/navigation";
  import { navigating, page } from "$app/state";
  import { berkeleyMapperConfigUrl, downloadUrl } from "$lib/api";
  import AttributeRows from "$lib/components/AttributeRows.svelte";
  import FailureText from "$lib/components/FailureText.svelte";
  import CollectorCombobox from "$lib/components/CollectorCombobox.svelte";
  import MultiSelect from "$lib/components/MultiSelect.svelte";
  import TaxonRows from "$lib/components/TaxonRows.svelte";
  import { filterKey, type Bases } from "$lib/facets";
  import {
    DETECTION_ATTRIBUTE_TYPE_IDS,
    NULL_TYPE,
    canPickTaxon,
    exportParams,
    hasNegatedRow,
    togglePick,
    toggleTaxon,
    type FacetValue,
  } from "$lib/query";
  import ResultTable from "./ResultTable.svelte";
  import SearchSummary, { type ExportLinks } from "./SearchSummary.svelte";
  import { SearchQueryState } from "./query-state.svelte.ts";
  import type { FacetName, TaxonPair } from "$lib/types";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const queryState = new SearchQueryState(() => data.query);
  const q = $derived(queryState.query);
  const advanced = $derived(queryState.advanced);
  const detectionTypes = $derived(data.schema.attribute_types.filter((t) => DETECTION_ATTRIBUTE_TYPE_IDS.has(t.id)));
  // a pseudo-type, first in the list, for records with none of these at all
  const noneType = (noun: string) => ({
    id: NULL_TYPE,
    label: "none",
    description: `Records with no ${noun}`,
    vocabulary: null,
    units_table: null,
  });
  const otherTypes = $derived([
    noneType("attributes"),
    ...data.schema.attribute_types.filter((t) => !DETECTION_ATTRIBUTE_TYPE_IDS.has(t.id)),
  ]);
  const partTypes = $derived([noneType("parts"), ...data.schema.part_fields]);
  const negated = $derived(hasNegatedRow(q));
  const opts = (vals: { value: string; count: number }[]) =>
    vals.map((v) => ({ value: v.value, label: v.value, hint: v.count.toLocaleString() }));
  const collectionOptions = $derived(opts(data.schema.guid_prefixes));
  const countryOptions = $derived(opts(data.schema.countries));
  const stateOptions = $derived(opts(data.schema.states));
  const columnOptions = $derived(data.schema.columns.map((c) => ({ value: c, label: c })));
  const defaultColumns = $derived(data.schema.default_columns);
  // No `cols` means the defaults, so they show checked, and picking exactly
  // them again sends nothing rather than spelling them out in the URL.
  const getCols = () => (q.cols.length ? q.cols : defaultColumns);
  const setCols = (v: string[]) => {
    const isDefault = v.length === defaultColumns.length && v.every((c) => defaultColumns.includes(c));
    q.cols = isDefault ? [] : v;
  };
  const searching = $derived(navigating.to !== null);
  // `tab` names a preview; anything else, including nothing, is the summary
  const found = $derived(data.records?.value ?? null);
  const openRelated = $derived(data.related.find((r) => r.relation === data.query.tab) ?? null);
  const recordsOpen = $derived(data.query.tab === "records");
  const summaryOpen = $derived(!recordsOpen && !openRelated);
  // Per facet, the summary from before its first pick, so the values not picked
  // there gray out rather than vanish. Facets not picked in follow the results.
  // Any other change to the query drops them all.
  let bases = $state<Bases>({});
  // the taxon row from before the first taxa pick, restored when the last is taken out
  let taxonBase = $state.raw<TaxonPair | null>(null);
  let pickedKey = "";
  $effect(() => {
    if (filterKey(q) !== pickedKey) {
      bases = {};
      taxonBase = null;
    }
  });
  const taxaPickable = $derived(taxonBase !== null || canPickTaxon(q));
  // the live search picks the change up like any other filter edit
  function toggleFilter(facet: FacetName, v: FacetValue) {
    bases[facet] ??= data.summary?.value ?? null;
    if (facet === "taxa") {
      taxonBase ??= $state.snapshot(q.taxa.find((t) => t.name) ?? q.taxa[0]);
      toggleTaxon(q, v.value, taxonBase);
    } else {
      togglePick(q, facet, v);
    }
    pickedKey = filterKey(q);
  }
  // A search opened from outside the site (a link in a paper, a bookmark) lands
  // on its results. A reload or Back keeps the scroll the browser restores.
  afterNavigate(({ type }) => {
    const load = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (type === "enter" && load?.type === "navigate" && data.submitted) {
      document.getElementById("results")?.scrollIntoView({ behavior: "smooth" });
    }
  });
  let copied = $state("");
  // the clipboard is missing over plain http, e.g. the dev server reached by its LAN address
  async function copyUrl() {
    copied = await (navigator.clipboard?.writeText(page.url.href) ?? Promise.reject()).then(
      () => "Copied",
      () => "Copy failed",
    );
    setTimeout(() => (copied = ""), 1500);
  }
  // BerkeleyMapper's own server fetches both files, so these URLs have to be
  // publicly reachable — a localhost API base maps nothing. The config names
  // the columns of the `map` export preset, including which hold the coordinates.
  function exportLinks(tab: string): ExportLinks {
    const csv = downloadUrl(exportParams(data.query, tab));
    const map =
      "https://berkeleymapper.berkeley.edu/index.html" +
      `?tabfile=${encodeURIComponent(downloadUrl(exportParams(data.query, tab, ["map"])))}` +
      `&configfile=${encodeURIComponent(berkeleyMapperConfigUrl())}`;

    return { csv, map };
  }
  // the open preview's own links
  const preview = $derived(exportLinks(data.query.tab));
  const limits = $derived(data.schema.limits);
  // the pager drives whichever tab is open
  const shownMatched = $derived((openRelated ? openRelated.value?.matched : found?.matched) ?? 0);
  const pageCount = $derived(Math.ceil(shownMatched / limits.page_size));
  const lastPage = $derived(Math.min(pageCount, Math.floor(limits.max_result_window / limits.page_size)));
</script>

<svelte:head><title>Search specimens — Arctos reciprocal relationship portal</title></svelte:head>

<h1>Arctos Reciprocal Relationship Portal</h1>
<p class="snapshot">
  Data current as of {data.schema.snapshot_date}.
</p>

<form
  onsubmit={async (e) => {
    e.preventDefault();
    await queryState.search();
    document.getElementById("results")?.scrollIntoView({ behavior: "smooth" });
  }}
>
  <fieldset>
    <legend>Global filters</legend>
    <div class="grid two">
      <div class="field">
        <span class="lbl">Held by collection</span>
        <MultiSelect
          id="collections"
          bind:selected={q.guid_prefixes}
          options={collectionOptions}
          placeholder="Any collection"
          filterPlaceholder="Type to filter {data.schema.guid_prefixes.length} collections…"
        />
      </div>
      <label>
        <span class="lbl">Locality</span>
        <input type="text" bind:value={q.locality} autocomplete="off" placeholder="Any locality string" />
      </label>
      <div class="field">
        <span class="lbl">Country</span>
        <MultiSelect
          id="countries"
          bind:selected={q.countries}
          options={countryOptions}
          placeholder="Any country"
          filterPlaceholder="Type to filter {data.schema.countries.length} countries…"
        />
      </div>
      <div class="field">
        <span class="lbl">State / province</span>
        <MultiSelect
          id="states"
          bind:selected={q.states}
          options={stateOptions}
          placeholder="Any state or province"
          filterPlaceholder="Type to filter {data.schema.states.length} states…"
        />
      </div>
      <div class="field">
        <label class="lbl" for="collector">Collector</label>
        <CollectorCombobox id="collector" bind:value={q.agent} options={data.schema.collectors} />
      </div>
      <label>
        <span class="lbl">Collected from</span>
        <input type="date" bind:value={q.collected_from} />
      </label>
      <label>
        <span class="lbl">Collected to</span>
        <input type="date" bind:value={q.collected_to} />
      </label>
      <div class="field">
        <span class="lbl">Columns</span>
        <MultiSelect
          id="columns"
          bind:selected={getCols, setCols}
          options={columnOptions}
          filterPlaceholder="Type to filter {data.schema.columns.length} columns…"
        />
      </div>
    </div>
  </fieldset>

  <fieldset>
    <legend>Search by host or parasite taxonomy and relationship</legend>
    <TaxonRows bind:rows={q.taxa} schema={data.schema} />
    <label class="adv">
      <input type="checkbox" bind:checked={q.synonyms} />
      <span>Include synonyms</span>
    </label>
  </fieldset>

  <fieldset>
    <legend>Examined for/detected attributes</legend>
    <AttributeRows
      bind:rows={q.detectionAttributes}
      bind:op={q.attr_op}
      {advanced}
      schema={data.schema}
      types={detectionTypes}
    />

    <label class="adv">
      <input type="checkbox" checked={advanced} onchange={(e) => queryState.toggleAdvanced(e.currentTarget.checked)} />
      <span>Advanced</span>
      <em>negate a row, switch <strong>AND</strong>/<strong>OR</strong>, filter by method</em>
    </label>

    {#if advanced}
      <label class="method">
        <span class="lbl">Method contains</span>
        <input type="text" bind:value={q.method} disabled={negated} autocomplete="off" placeholder="e.g. immunoblot" />
      </label>
      {#if negated}
        <p class="note warn">
          Method is unavailable while a row is negated. &ldquo;No <em>detected</em> row
          <em>by this method</em>&rdquo; would still match a specimen whose positive was found another way.
        </p>
      {:else}
        <p class="note">Method is recorded as prose, so matching is approximate.</p>
      {/if}
    {/if}
  </fieldset>

  <fieldset>
    <legend>Other record attributes</legend>
    <AttributeRows
      bind:rows={q.otherAttributes}
      bind:op={q.attr_op}
      {advanced}
      schema={data.schema}
      types={otherTypes}
    />
  </fieldset>

  <fieldset>
    <legend>Parts</legend>
    <AttributeRows bind:rows={q.parts} {advanced} schema={data.schema} types={partTypes} noun="part field" />
  </fieldset>

  <div class="actions">
    <button type="submit" class="primary">Search</button>
    <button type="button" onclick={() => queryState.reset()}>Clear</button>
  </div>
</form>

<div id="results"></div>

{#if data.records?.failure}
  <div class="panel errors">
    <h2>This search cannot run</h2>
    <FailureText failure={data.records.failure} />
  </div>
{/if}

{#if found}
  <div class="panel wide" class:stale={searching}>
    <div class="tabbar">
      <div class="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={summaryOpen} onclick={() => queryState.setTab("")}
          >Summary</button
        >
        <button type="button" role="tab" aria-selected={recordsOpen} onclick={() => queryState.setTab("records")}>
          Records
          <span class="tally">{found.matched.toLocaleString()}</span>
        </button>
        {#each data.related as r (r.relation)}
          <button
            type="button"
            role="tab"
            aria-selected={openRelated === r}
            onclick={() => queryState.setTab(r.relation)}
          >
            <em>{r.relation} records</em>
            <span class="tally">{(r.value?.matched ?? 0).toLocaleString()}</span>
          </button>
        {/each}
      </div>
      {#if !summaryOpen && lastPage > 1}
        <nav class="pager">
          <button type="button" disabled={data.query.page <= 1} onclick={() => queryState.goPage(data.query.page - 1)}
            >← Previous</button
          >
          <span>
            Page {data.query.page.toLocaleString()} of {lastPage.toLocaleString()}
          </span>
          <button
            type="button"
            disabled={data.query.page >= lastPage}
            onclick={() => queryState.goPage(data.query.page + 1)}>Next →</button
          >
        </nav>
      {:else if summaryOpen}
        <button type="button" onclick={copyUrl}>{copied || "Copy search URL"}</button>
      {/if}
    </div>

    <!-- the summary states its own counts -->
    {#if !summaryOpen}
      <h2>
        {shownMatched.toLocaleString()} result{shownMatched === 1 ? "" : "s"}
        {#if found.records.length}
          <a class="csv" href={preview.csv}>Export as CSV</a>
          <a class="csv" href={preview.map} target="_blank" rel="noreferrer">Map in BerkeleyMapper ↗</a>
        {/if}
      </h2>
      {#if pageCount > lastPage}
        <p class="note">
          Only the first {limits.max_result_window.toLocaleString()} results can be browsed. Narrow the search, or export.
        </p>
      {/if}
    {/if}

    {#if summaryOpen && data.summary}
      <SearchSummary
        summary={data.summary}
        {bases}
        exports={exportLinks}
        query={q}
        {taxaPickable}
        toggle={toggleFilter}
      />
    {:else if recordsOpen && found.records.length}
      <ResultTable rows={found.records} columns={found.columns} />
    {:else if openRelated}
      {#if openRelated.failure}
        <FailureText failure={openRelated.failure} />
      {:else if openRelated.value.records.length}
        <ResultTable rows={openRelated.value.records} columns={openRelated.value.columns} />
      {:else}
        <p class="note">Nothing is related to these records by that relationship.</p>
      {/if}
    {/if}
  </div>
{:else if data.submitted && !data.records}
  <div class="panel">
    <p>No filters set.</p>
  </div>
{/if}

<style>
  h1 {
    margin-bottom: 0.2rem;
  }
  .snapshot {
    margin-top: 0;
    color: var(--muted);
    font-size: 0.85rem;
  }
  fieldset {
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 0.9rem 1rem 1rem;
    margin: 0 0 1rem;
  }
  legend {
    font-weight: 700;
    padding: 0 0.4rem;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
  }
  .grid.two {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
    gap: 0.7rem;
  }
  .adv {
    flex-direction: row;
    align-items: baseline;
    gap: 0.4rem;
    margin-top: 0.8rem;
    font-size: 0.85rem;
    width: fit-content;
    cursor: pointer;
  }
  .adv em {
    font-style: normal;
    font-size: 0.78rem;
    color: var(--muted);
  }
  .method {
    margin-top: 0.7rem;
    max-width: 24rem;
  }
  .note.warn {
    color: #b4544a;
  }
  .actions {
    display: flex;
    gap: 0.6rem;
    align-items: center;
    flex-wrap: wrap;
    margin-bottom: 1.4rem;
  }
  .panel {
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 0.8rem 1rem;
    background: var(--panel);
    margin-bottom: 1.2rem;
  }
  .panel h2 {
    font-size: 1rem;
    margin: 0 0 0.3rem;
  }
  /* 80% of the window, centred past the page column; never narrower than the form */
  .wide {
    margin-inline: min(0px, calc(50% - 40vw));
  }
  .errors {
    border-color: #b4544a;
  }
  .tabbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
    margin-bottom: 0.6rem;
  }
  .csv {
    font-weight: 400;
    font-size: 0.85rem;
    margin-left: 0.5rem;
  }
  .pager {
    display: flex;
    gap: 0.6rem;
    align-items: center;
    font-size: 0.85rem;
  }
  .stale {
    opacity: 0.5;
  }
  .tabs {
    display: flex;
    gap: 0.3rem;
  }
  .tabs button[aria-selected="true"] {
    border-color: var(--fg);
    font-weight: 600;
  }
  .tally {
    color: var(--muted);
    font-weight: 400;
    font-size: 0.85em;
  }
</style>
