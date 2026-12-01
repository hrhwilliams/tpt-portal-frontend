import { flushSync } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { fromParams, toParams } from "$lib/query";
import type { CountedValue, Summary } from "$lib/types";
import { FacetPicks } from "./facet-picks.svelte.ts";

const counted = (...values: string[]): CountedValue[] => values.map((value) => ({ value, count: 1 }));

function summaryOf(facets: Partial<Summary["records"]["facets"]>): Summary {
  const empty = {
    taxa: [],
    countries: [],
    states: [],
    collections: [],
    collectors: [],
    detections: [],
    attributes: [],
    parts: [],
  };
  const records = {
    matched: 1,
    distinct: { taxa: 0, localities: 0, collectors: 0 },
    years: null,
    facets: { ...empty, ...facets },
  };
  return { records, related: [], description: null, synonyms: null };
}

/** Picks over the form's query, opened at `url` with `summary` as the current results. */
function open(url: string, summary: Summary) {
  const query = $state(fromParams(new URLSearchParams(url)));
  let picks!: FacetPicks;
  const current = () => summary;
  stops.push(
    $effect.root(() => {
      picks = new FacetPicks(() => query, current);
    }),
  );
  flushSync();
  const sent = () => decodeURIComponent(toParams(query).toString()).replaceAll("+", " ");
  return { query, picks, sent };
}

const stops: (() => void)[] = [];
afterEach(() => stops.splice(0).forEach((stop) => stop()));

describe("FacetPicks", () => {
  it("keeps the values from before the first pick listed, graying those no longer matched", () => {
    const { picks } = open("taxon=genus|Sorex", summaryOf({ countries: counted("Canada", "Mexico") }));
    picks.toggle("countries", { value: "Canada" });
    flushSync();
    expect(picks.rows("countries", counted("Canada"))).toEqual([
      { value: "Canada", count: 1, picked: true },
      { value: "Mexico", count: 1, gone: true },
    ]);
  });

  it("drops what it kept when any other filter changes", () => {
    const { query, picks } = open("taxon=genus|Sorex", summaryOf({ countries: counted("Canada", "Mexico") }));
    picks.toggle("countries", { value: "Canada" });
    flushSync();
    query.locality = "Fairbanks";
    flushSync();
    expect(picks.rows("countries", counted("Canada"))).toEqual([{ value: "Canada", count: 1, picked: true }]);
  });

  it("narrows a taxon row to picked names, keeping its links, and widens back to it", () => {
    const row = "Sorex|host of parasite|class|Cestoda";
    const { picks, sent } = open(`taxon=genus|${row}`, summaryOf({ taxa: counted("Sorex cinereus") }));
    picks.toggle("taxa", { value: "Sorex cinereus" });
    picks.toggle("taxa", { value: "Sorex monticolus" });
    expect(sent()).toBe(
      "taxon=scientific_name|Sorex cinereus|host of parasite|class|Cestoda" +
        "&taxon=scientific_name|Sorex monticolus|host of parasite|class|Cestoda",
    );
    expect(picks.rows("taxa", counted("Sorex cinereus", "Sorex arcticus")).map((r) => !!r.picked)).toEqual([
      true,
      false,
    ]);
    picks.toggle("taxa", { value: "Sorex cinereus" });
    picks.toggle("taxa", { value: "Sorex monticolus" });
    expect(sent()).toBe(`taxon=genus|${row}`);
  });

  it("lets picked names reloaded from a URL be taken out, all but the last", () => {
    const { picks, sent } = open(
      "taxon=scientific_name|Sorex cinereus|host of parasite&taxon=scientific_name|Sorex monticolus|host of parasite",
      summaryOf({}),
    );
    expect(picks.pickable("taxa")).toBe(true);
    picks.toggle("taxa", { value: "Sorex cinereus" });
    flushSync();
    expect(sent()).toBe("taxon=scientific_name|Sorex monticolus|host of parasite");
    expect(picks.pickable("taxa")).toBe(false);
  });

  it("never narrows a row already at the picked rank", () => {
    const { picks } = open("taxon=scientific_name|Sorex cinereus", summaryOf({}));
    expect(picks.pickable("taxa")).toBe(false);
    expect(picks.pickable("countries")).toBe(true);
  });
});
