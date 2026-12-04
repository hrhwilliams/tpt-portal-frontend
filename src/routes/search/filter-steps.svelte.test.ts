import { flushSync } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { fromParams, toParams } from "$lib/query";
import type { FilterStep } from "$lib/types";
import { FilterSteps, shortLabel } from "./filter-steps.svelte.ts";

const URL = "prefix=MSB:Mamm&attr=detected|virus&part=part_name|tissue;preservation|frozen";

const STEPS: FilterStep[] = [
  { kind: "all", raw: null, label: "all records", remaining: 100 },
  { kind: "prefix", raw: null, label: "in MSB:Mamm", remaining: 50 },
  { kind: "detection", raw: "detected|virus", label: "detected virus", remaining: 10 },
  { kind: "part", raw: "part_name|tissue;preservation|frozen", label: "tissue, frozen", remaining: 4 },
];

/** Steps over the form's query, opened at `url`, with `results` standing in for the latest search's steps. */
function open(url: string) {
  const query = $state(fromParams(new URLSearchParams(url)));
  const results = { steps: STEPS };
  let steps!: FilterSteps;
  stops.push(
    $effect.root(() => {
      steps = new FilterSteps(
        () => query,
        () => results.steps,
      );
    }),
  );
  flushSync();
  const sent = () => decodeURIComponent(toParams(query).toString()).replaceAll("+", " ");
  return { query, steps, results, sent };
}

const stops: (() => void)[] = [];
afterEach(() => stops.splice(0).forEach((stop) => stop()));

describe("FilterSteps", () => {
  it("takes a toggled step's filter out of the search and lists it grayed", () => {
    const { steps, results, sent } = open(URL);

    steps.toggle(STEPS[2]);
    flushSync();
    expect(sent()).toBe("part=part_name|tissue;preservation|frozen&prefix=MSB:Mamm");

    // the search without it answers with fewer steps and new counts
    results.steps = [STEPS[0], STEPS[1], { ...STEPS[3], remaining: 7 }];
    expect(steps.rows.map((r) => [r.kind, r.off, r.remaining])).toEqual([
      ["all", false, 100],
      ["prefix", false, 50],
      ["detection", true, null],
      ["part", false, 7],
    ]);
  });

  it("puts the filter back when toggled again", () => {
    const { steps, sent } = open(URL);
    const before = sent();

    steps.toggle(STEPS[3]);
    steps.toggle(STEPS[1]);
    flushSync();
    expect(sent()).toBe("attr=detected|virus");

    steps.toggle(STEPS[3]);
    steps.toggle(STEPS[1]);
    flushSync();
    expect(sent()).toBe(before);
    expect(steps.rows.every((r) => !r.off)).toBe(true);
  });

  it("forgets toggled steps when any other filter changes", () => {
    const { query, steps } = open(URL);

    steps.toggle(STEPS[1]);
    flushSync();
    query.locality = "Rio";
    flushSync();

    expect(steps.rows.some((r) => r.off)).toBe(false);
  });

  it("collapses each taxon's synonym list into one 'and synonyms'", () => {
    expect(
      shortLabel(
        "genus Peromyscus (also Sitomys, Vesperimus), or genus Sorex (also Asorex) with relationship x to class C",
      ),
    ).toBe("genus Peromyscus, or genus Sorex with relationship x to class C and synonyms");
    expect(shortLabel("genus Clethrionomys (accepted as Myodes; also Craseomys, Eotomys)")).toBe(
      "genus Clethrionomys and synonyms",
    );
    expect(shortLabel("genus Sorex")).toBe("genus Sorex");
  });

  it("offers no toggle for the starting count", () => {
    const { steps } = open(URL);
    expect(steps.rows.map((r) => r.toggleable)).toEqual([false, true, true, true]);
  });
});
