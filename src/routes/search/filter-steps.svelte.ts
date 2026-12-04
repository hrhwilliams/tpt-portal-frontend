import { untrack } from "svelte";
import { filterKey } from "$lib/facets";
import { canDropStep, withoutSteps } from "$lib/query";
import type { FilterStep, SearchQuery } from "$lib/types";

/** A step as listed: `off` when toggled out of the search, `remaining` null while its count is unknown. */
export type StepRow = Omit<FilterStep, "remaining"> & { remaining: number | null; off: boolean; toggleable: boolean };

/** A taxon step lists every synonym as `(also A, B, …)` or `(accepted as X; also …)` after its name; those collapse to one "and synonyms". */
export function shortLabel(label: string): string {
  const short = label.replace(/ \((?:accepted as |also )[^)]*\)/g, "");
  return short === label ? label : `${short} and synonyms`;
}

const stepKey = (s: Pick<FilterStep, "kind" | "raw">) => `${s.kind}|${s.raw ?? ""}`;

/**
 * Turning the search's filter steps off and on again. The query and steps from
 * before the first toggle are kept, so a step turned off stays listed, grayed,
 * to be turned back on. Any other change to the filters is a new search and drops them.
 */
export class FilterSteps {
  #base = $state.raw<{ query: SearchQuery; steps: FilterStep[] } | null>(null);
  #off = $state.raw<string[]>([]);
  // the filters as the last toggle left them
  #toggledKey: string;
  #query: () => SearchQuery;
  #steps: () => FilterStep[];

  constructor(query: () => SearchQuery, steps: () => FilterStep[]) {
    this.#query = query;
    this.#steps = steps;
    this.#toggledKey = untrack(() => filterKey(query()));

    $effect(() => {
      if (filterKey(query()) !== this.#toggledKey) {
        this.#base = null;
        this.#off = [];
      }
    });
  }

  get rows(): StepRow[] {
    const current = this.#steps();
    const remaining = (s: FilterStep) => current.find((c) => stepKey(c) === stepKey(s))?.remaining ?? null;

    return (this.#base?.steps ?? current).map((s) => {
      const off = this.#off.includes(stepKey(s));
      return {
        ...s,
        label: shortLabel(s.label),
        remaining: off ? null : remaining(s),
        off,
        toggleable: canDropStep(s),
      };
    });
  }

  toggle(step: Pick<FilterStep, "kind" | "raw">) {
    const q = this.#query();
    const base = (this.#base ??= { query: $state.snapshot(q), steps: this.#steps() });
    const key = stepKey(step);
    this.#off = this.#off.includes(key) ? this.#off.filter((k) => k !== key) : [...this.#off, key];

    const off = base.steps.filter((s) => this.#off.includes(stepKey(s)));
    Object.assign(q, { ...withoutSteps(structuredClone(base.query), off), tab: q.tab, page: q.page, cols: q.cols });
    this.#toggledKey = filterKey(q);
    if (!this.#off.length) this.#base = null;
  }
}
