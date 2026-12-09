<script lang="ts">
  import { SvelteSet } from "svelte/reactivity";
  import type { Attempt } from "$lib/api";
  import FailureText from "$lib/components/FailureText.svelte";
  import { abbreviate } from "$lib/description";
  import { facetRows, rowKey, type FacetRow } from "$lib/facets";
  import type { FacetName, Summary, SummaryBlock } from "$lib/types";
  import type { FacetPicks } from "./facet-picks.svelte";
  import type { FilterSteps } from "./filter-steps.svelte";
  import type { ExportLinks } from "./open-table";

  let {
    summary: loaded,
    exports,
    picks,
    steps,
  }: {
    summary: Attempt<Summary>;
    /** a table's links, by its tab: `records` or a relationship */
    exports: (tab: string) => ExportLinks;
    /** picks the matched records' facet values into the filters */
    picks: FacetPicks;
    /** how each filter narrowed the records, each but the first toggleable */
    steps: FilterSteps;
  } = $props();

  const summary = $derived(loaded.value);
  const related = $derived(summary?.related ?? []);
  // synonym lists opened, by their first hidden name
  const expanded = new SvelteSet<string>();

  const label = (r: FacetRow) => (r.type ? `${r.type}: ${r.value}` : r.value);

  const COLUMNS: [FacetName, string][] = [
    ["taxa", "Taxa"],
    ["countries", "Countries"],
    ["states", "States / provinces"],
    ["collections", "Collections"],
    ["collectors", "Collectors"],
    ["detections", "Examined for / detected"],
    ["attributes", "Other attributes"],
    ["parts", "Parts"],
  ];

  const n = (v: number) => v.toLocaleString();
  const years = (b: SummaryBlock) =>
    b.years === null ? "—" : b.years.min === b.years.max ? String(b.years.min) : `${b.years.min}–${b.years.max}`;
</script>

<!-- `filter` makes each value toggle in the query; only the matched records'
     facets get one, since the filters narrow those and not the related records -->
{#snippet facet(title: string, rows: FacetRow[], filter?: FacetName)}
  <div class="facet">
    <h4>{title}</h4>
    {#if rows.length}
      <!-- scaled to the values still matched; the grayed ones get no bar -->
      {@const max = Math.max(1, ...rows.filter((r) => !r.gone).map((r) => r.count))}
      <div class="rows">
        <table>
          <tbody>
            {#each rows as r (rowKey(r))}
              <tr style="--pct: {r.gone ? 0 : (r.count / max) * 100}%" class:gone={r.gone}>
                <td>
                  {#if filter}
                    <button
                      type="button"
                      class="pick"
                      aria-pressed={!!r.picked}
                      title={r.picked ? "Remove from the filter" : "Add to the filter"}
                      onclick={() => picks.toggle(filter, r)}
                    >
                      {label(r)}
                    </button>
                  {:else}
                    {label(r)}
                  {/if}
                </td>
                <td class="n">{n(r.count)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}
      <p class="note">None recorded.</p>
    {/if}
  </div>
{/snippet}

{#snippet filters()}
  {#if steps.rows.length > 1}
    <section>
      <h3>Filters</h3>
      <table class="steps">
        <tbody>
          {#each steps.rows as s (`${s.kind}|${s.raw}`)}
            <tr class:gone={s.off}>
              <td>
                {#if s.toggleable}
                  <button
                    type="button"
                    class="pick"
                    aria-pressed={!s.off}
                    title={s.off ? "Turn this filter back on" : "Turn this filter off"}
                    onclick={() => steps.toggle(s)}>{s.label}</button
                  >
                {:else}
                  <em>{s.label}</em>
                {/if}
              </td>
              <td class="n">{s.remaining === null ? "—" : n(s.remaining)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </section>
  {/if}
{/snippet}

{#snippet block(title: string, b: SummaryBlock, tab: string, pickable = false)}
  {@const links = exports(tab)}
  <section>
    <h3>
      {title} <span class="tally">{n(b.matched)}</span>
      <a class="link" href={links.csv} rel="external">Export as CSV</a>
      <a class="link" href={links.map} target="_blank" rel="external noreferrer">Map in BerkeleyMapper ↗</a>
    </h3>
    <dl class="stats">
      <div>
        <dt>Distinct taxa</dt>
        <dd>{n(b.distinct.taxa)}</dd>
      </div>
      <div>
        <dt>Collected</dt>
        <dd>{years(b)}</dd>
      </div>
    </dl>
    <div class="facets">
      {#each COLUMNS as [name, title] (name)}
        {@const rows = b.facets[name]}
        {#if pickable && picks.pickable(name)}
          {@render facet(title, picks.rows(name, rows), name)}
        {:else}
          {@render facet(title, facetRows(rows))}
        {/if}
      {/each}
    </div>
    {#if pickable}{@render filters()}{/if}
  </section>
{/snippet}

{#if loaded.failure}
  <FailureText failure={loaded.failure} />
{:else if summary}
  {#if summary.description}
    <p class="echo">
      <!-- &nbsp;: Svelte trims plain spaces at a block's edges -->
      {#each abbreviate(summary.description, summary.synonyms) as p, i (i)}{#if "text" in p}{p.text}{:else if expanded.has(p.hidden[0])}{`, ${p.hidden.join(", ")}`}&nbsp;<button
            type="button"
            class="more"
            onclick={() => expanded.delete(p.hidden[0])}>collapse</button
          >{:else}&nbsp;and <button type="button" class="more" onclick={() => expanded.add(p.hidden[0])}
            >{p.hidden.length} {p.hidden.length === 1 ? "other" : "others"}…</button
          >{/if}{/each}
    </p>
  {/if}
  {#if summary.synonyms}
    {@const syn = summary.synonyms}
    <div class="synonyms">
      {#each syn.taxa as t (t.name)}
        {#if (t.status === "synonym" || t.status === "accepted") && t.accepted}
          {@const a = t.accepted}
          {@const src = syn.sources.find((s) => s.key === a.source)}
          {@const authorship = a.authorship ? ` ${a.authorship}` : ""}
          <div>
            {#if t.status === "synonym"}<i>{t.name}</i> is a synonym of <i>{a.name}</i>{authorship}{:else}<i>{a.name}</i
              >{authorship} is the accepted name{/if}{#if src}{" in "}{#if a.link}<a href={a.link} target="_blank" rel="external noreferrer" title={src.title}
                  >{src.alias} (click for references)</a
                >{:else}<span title={src.title}>{src.alias}</span>{/if}{/if}{src ? " and " : " in "}<a href="https://www.catalogueoflife.org/" target="_blank" rel="external noreferrer"
              >{syn.release.title} ({syn.release.version})</a
            >.
          </div>
        {/if}
      {/each}
    </div>
  {/if}
  {#if summary.description || summary.synonyms}
    <hr />
  {/if}
  {@render block("Records", summary.records, "records", true)}
  {#each related as r (r.relation)}
    {@render block(`${r.relation} records`, r, r.relation)}
  {/each}
{/if}

<style>
  /* separates neighbouring summaries */
  section + section {
    border-top: 1px solid var(--line);
    margin-top: 1rem;
  }
  hr {
    border: none;
    border-top: 1px solid var(--line);
    margin: 0.8rem 0 0;
  }
  h3 {
    font-size: 0.95rem;
    margin: 1rem 0 0.4rem;
  }
  h4 {
    font-size: 0.85rem;
    margin: 0 0 0.3rem;
  }
  .tally {
    color: var(--muted);
    font-weight: 400;
    font-size: 0.85em;
  }
  .echo {
    font-style: italic;
    margin: 0.4rem 0;
  }
  .more {
    all: unset;
    cursor: pointer;
    color: var(--accent);
  }
  .more:hover {
    text-decoration: underline;
  }
  .more:focus-visible {
    outline: 2px solid var(--accent);
  }
  .synonyms {
    font-size: 0.85rem;
  }
  .stats {
    display: flex;
    flex-wrap: wrap;
    gap: 1.2rem;
    margin: 0 0 0.8rem;
  }
  dt {
    font-size: 0.75rem;
    color: var(--muted);
  }
  dd {
    margin: 0;
    font-size: 1.1rem;
    font-weight: 600;
  }
  /* at most five across: no column narrower than a fifth of the row */
  .facets {
    --gap: 1rem;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(max(13rem, calc((100% - 4 * var(--gap)) / 5)), 1fr));
    gap: var(--gap);
  }
  /* ten single-line rows (a line plus the cells' padding); the rest scroll */
  .rows {
    font-size: 0.8rem;
    max-height: calc(10 * (1lh + 0.3rem));
    overflow-y: auto;
  }
  table {
    width: 100%;
    border-collapse: collapse;
  }
  /* the count as a bar behind the row, no chart library */
  tr {
    background: linear-gradient(to right, var(--accent-soft) var(--pct), transparent var(--pct));
  }
  td {
    padding: 0.15rem 0.4rem;
    overflow-wrap: anywhere;
  }
  .pick {
    all: unset;
    cursor: pointer;
  }
  .pick:hover {
    text-decoration: underline;
  }
  .pick:focus-visible {
    outline: 2px solid var(--accent);
  }
  .pick[aria-pressed="true"] {
    font-weight: 600;
  }
  .pick[aria-pressed="true"]::before {
    /* alt text "": aria-pressed already says it is picked */
    content: "✓ " / "";
  }
  /* every step is on until toggled; only the facets mark their picks */
  .steps .pick[aria-pressed="true"] {
    font-weight: inherit;
  }
  .steps .pick[aria-pressed="true"]::before {
    content: none;
  }
  .steps {
    font-size: 0.85rem;
    max-width: 40rem;
  }
  .steps tr.gone .pick {
    text-decoration: line-through;
  }
  /* listed from before the facet picks, but matched by none of the records now */
  tr.gone {
    opacity: 0.45;
  }
  td.n {
    text-align: right;
    white-space: nowrap;
    color: var(--muted);
  }
  /* a table's actions, beside its count */
  .link {
    margin-left: 0.8rem;
    font-size: 0.85rem;
    font-weight: 400;
  }
</style>
