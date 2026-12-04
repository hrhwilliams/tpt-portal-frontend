<script lang="ts">
  import { tick } from "svelte";

  let { rows, columns }: { rows: Record<string, unknown>[]; columns: string[] } = $props();

  const cell = (v: unknown) => (v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));
  // Exact column names, not a "_guid" suffix match — the value can still be a
  // single guid (string) or several (an array), so one link per guid either
  // way, never one link wrapping the whole list.
  const GUID_COLUMNS = new Set(["guid", "related_guid", "related_guids"]);
  const guidHref = (guid: string) => `https://arctos.database.museum/guid/${guid}`;
  const JSON_COLUMNS = new Set([
    "relations",
    "events",
    "partdetail",
    "previousidentifications",
    "json_locality",
    "attributedetail",
    "media",
    "identifiers",
    "related_record_cache",
    "rights",
    "citations",
    "media_tags",
    "collector_agents",
    "transactions",
  ]);
  // A JSON cell as table rows: an object is one row, a scalar in a list is a `value` row.
  // Usually already parsed, but a string holding JSON is parsed too.
  function jsonRows(v: unknown): Record<string, unknown>[] {
    if (typeof v === "string") {
      try {
        v = JSON.parse(v);
      } catch {
        return [{ value: v }];
      }
    }
    if (v == null) return [];
    const items = Array.isArray(v) ? v : [v];
    return items.map((x) => (x && typeof x === "object" && !Array.isArray(x) ? x : { value: x }));
  }
  // every key any row has, in first-seen order
  const jsonCols = (rows: Record<string, unknown>[]) => [...new Set(rows.flatMap(Object.keys))];

  // The one row showing its full, un-truncated content and its JSON tables, and
  // within those the one nested row ("row-column-nestedRow").
  let expandedRow = $state<number | null>(null);
  let expandedNested = $state<string | null>(null);
  // new results mean the expanded keys point at different rows now
  $effect(() => {
    void rows;
    expandedRow = null;
    expandedNested = null;
  });

  // Expanding widens the clicked cell, often past the right edge, so it is
  // scrolled to the middle; one wider than the table's view lines up on the left.
  // Collapsing returns the table to where it was scrolled before any row expanded.
  let leftBeforeExpand = 0;
  async function toggleRow(i: number, e: MouseEvent) {
    const cell = (e.target as Element).closest("td");
    const scroller = cell?.closest(".scroll");
    if (expandedRow === null && scroller) leftBeforeExpand = scroller.scrollLeft;
    expandedRow = expandedRow === i ? null : i;
    if (!cell || !scroller) return;

    await tick();
    if (expandedRow === null) {
      scroller.scrollTo({ left: leftBeforeExpand, behavior: "smooth" });
      return;
    }

    const c = cell.getBoundingClientRect();
    const s = scroller.getBoundingClientRect();
    const start = scroller.scrollLeft + c.left - s.left;
    const left = c.width > s.width ? start : start + c.width / 2 - s.width / 2;
    scroller.scrollTo({ left, behavior: "smooth" });
  }
</script>

{#snippet nestedTable(rows: Record<string, unknown>[], prefix: string)}
  {@const keys = jsonCols(rows)}
  <table class="nested">
    <thead
      ><tr
        >{#each keys as k (k)}<th>{k}</th>{/each}</tr
      ></thead
    >
    <tbody>
      {#each rows as n, i (i)}
        {@const key = `${prefix}-${i}`}
        <!-- its own row, so a click here must not also collapse the outer one -->
        <tr
          class:expanded={expandedNested === key}
          onclick={(e) => {
            e.stopPropagation();
            expandedNested = expandedNested === key ? null : key;
          }}
          >{#each keys as k (k)}<td>{cell(n[k])}</td>{/each}</tr
        >
      {/each}
    </tbody>
  </table>
{/snippet}

<div class="scroll">
  <table>
    <thead>
      <tr
        >{#each columns as c (c)}<th>{c}</th>{/each}</tr
      >
    </thead>
    <tbody>
      {#each rows as hit, i (i)}
        <tr class:expanded={expandedRow === i} onclick={(e) => toggleRow(i, e)}
          >{#each columns as c (c)}<td class:guid={GUID_COLUMNS.has(c) && !Array.isArray(hit[c])}
              >{#if JSON_COLUMNS.has(c)}{@const nested = jsonRows(
                  hit[c],
                )}{#if !nested.length}{:else if expandedRow === i}{@render nestedTable(nested, `${i}-${c}`)}{:else}<span
                    class="more">…(click to expand {nested.length} {nested.length === 1 ? "entry" : "entries"})</span
                  >{/if}{:else if GUID_COLUMNS.has(c) && hit[c]}{#if Array.isArray(hit[c])}{#each hit[c] as g, gi (g)}{#if gi > 0},
                    {/if}<a href={guidHref(String(g))} target="_blank" rel="external noreferrer">{g}</a>{/each}{:else}<a
                    href={guidHref(String(hit[c]))}
                    target="_blank"
                    rel="external noreferrer">{cell(hit[c])}</a
                  >{/if}{:else}{cell(hit[c])}{/if}</td
            >{/each}</tr
        >
      {/each}
    </tbody>
  </table>
</div>

<style>
  .scroll {
    overflow-x: auto;
  }
  table {
    border-collapse: collapse;
    font-size: 0.8rem;
    white-space: nowrap;
  }
  th,
  td {
    border: 1px solid var(--line);
    padding: 0.25rem 0.5rem;
    text-align: left;
    vertical-align: top;
    max-width: 40ch;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  /* wraps within the same column width — the row grows to fit, nothing else does */
  /* a lone guid never needs wrapping, and a wrappable cell's width rounds up a pixel, nudging the column */
  tr.expanded > td:not(.guid) {
    white-space: normal;
    overflow: visible;
    overflow-wrap: anywhere;
  }
  th {
    background: var(--bg);
  }
  /* the nested table fills the cell; its outer edges merge into the cell's border */
  td:has(> .nested) {
    max-width: none;
    padding: 0;
  }
  .nested {
    font-size: 0.75rem;
    width: 100%;
    border-style: hidden;
  }
  .more {
    color: var(--muted);
    cursor: pointer;
  }
  tbody tr:hover {
    background: var(--accent-soft);
  }
</style>
