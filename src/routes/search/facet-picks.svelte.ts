import { untrack } from "svelte";
import { facetRows, filterKey, type Bases, type FacetRow } from "$lib/facets";
import { canPickTaxon, togglePick, toggleTaxon, type FacetValue } from "$lib/query";
import type { FacetName, SearchQuery, Summary, TaxonPair } from "$lib/types";

/**
 * Picking facet values of the matched records into the search's filters. The
 * live search picks each change up like any other filter edit.
 */
export class FacetPicks {
  // Per facet, the summary from before its first pick, so the values not picked
  // there gray out rather than vanish. Facets not picked in follow the results.
  #bases = $state<Bases>({});
  // the taxon row from before the first taxa pick, restored when the last is taken out
  #taxonBase = $state.raw<TaxonPair | null>(null);
  // the filters as the last pick left them; any other change drops the bases
  #pickedKey: string;
  #query: () => SearchQuery;
  #summary: () => Summary | null;

  constructor(query: () => SearchQuery, summary: () => Summary | null) {
    this.#query = query;
    this.#summary = summary;
    this.#pickedKey = untrack(() => filterKey(query()));

    $effect(() => {
      if (filterKey(query()) !== this.#pickedKey) {
        this.#bases = {};
        this.#taxonBase = null;
      }
    });
  }

  pickable(facet: FacetName): boolean {
    return facet !== "taxa" || this.#taxonBase !== null || canPickTaxon(this.#query());
  }

  /** The facet's values as listed: picked ones marked, and the base's values kept. */
  rows(facet: FacetName, current: FacetRow[]): FacetRow[] {
    const base = this.#bases[facet]?.records.facets[facet];
    return facetRows(current, { query: this.#query(), facet, base });
  }

  toggle(facet: FacetName, v: FacetValue) {
    const q = this.#query();
    this.#bases[facet] ??= this.#summary();

    if (facet !== "taxa") {
      togglePick(q, facet, v);
    } else {
      const named = q.taxa.filter((t) => t.name);
      // One named row is the original. Picked names reloaded from a URL have
      // none, and stop being pickable before the last could be taken out.
      this.#taxonBase ??= named.length === 1 ? $state.snapshot(named[0]) : null;
      toggleTaxon(q, v.value, this.#taxonBase ?? $state.snapshot(named[0]));
    }

    this.#pickedKey = filterKey(q);
  }
}
