import { flushSync } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fromParams } from "$lib/query";
import { SearchQueryState } from "./query-state.svelte.ts";

/** The form over a page whose `data.query` follows each navigation, as the load would. */
function open(url = "") {
  let query = $state.raw(fromParams(new URLSearchParams(url)));
  const sent: { params: URLSearchParams; replaceState?: boolean }[] = [];
  let form!: SearchQueryState;

  const stop = $effect.root(() => {
    form = new SearchQueryState(
      () => query,
      async (search, opts) => {
        sent.push({ params: new URLSearchParams(search), replaceState: opts?.replaceState });
        query = fromParams(new URLSearchParams(search));
      },
    );
  });
  flushSync();
  cleanups.push(stop);

  const settle = () => {
    flushSync();
    vi.advanceTimersByTime(500);
    flushSync();
  };
  // a pasted URL, Back, or any other navigation the form did not make
  const visit = (url: string) => (query = fromParams(new URLSearchParams(url)));
  return { visit, sent, form, settle };
}

const cleanups: (() => void)[] = [];
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanups.splice(0).forEach((stop) => stop());
  vi.useRealTimers();
});

describe("SearchQueryState", () => {
  it("sends nothing for a page it was opened on", () => {
    const { sent, settle } = open("taxon=genus|Sorex&page=2");
    settle();
    expect(sent).toEqual([]);
  });

  it("sends an edit once, after the delay, back at page 1 and in place of the current entry", () => {
    const { sent, form, settle } = open("taxon=genus|Sorex&tab=records&page=3");
    form.query.locality = "Alaska";
    flushSync();
    expect(sent).toEqual([]);

    settle();
    settle();
    expect(sent).toHaveLength(1);
    expect(sent[0].replaceState).toBe(true);
    expect(sent[0].params.get("locality")).toBe("Alaska");
    expect(sent[0].params.get("tab")).toBe("records");
    expect(sent[0].params.get("page")).toBeNull();
    expect(form.query.page).toBe(1);
  });

  it("sends a Search at once, leaving the delayed send nothing to do", async () => {
    const { sent, form, settle } = open("taxon=genus|Sorex");
    form.query.countries = ["Canada"];
    flushSync();
    await form.search();
    settle();
    expect(sent).toHaveLength(1);
    expect(sent[0].replaceState).toBeUndefined();
    expect(sent[0].params.getAll("country")).toEqual(["Canada"]);
  });

  it("takes up a navigation it did not make, without sending it back", () => {
    const { visit, sent, form, settle } = open("taxon=genus|Sorex");
    const pasted = visit("taxon=genus|Myodes|host of parasite|family|Ixodidae");
    settle();
    expect(form.query.taxa).toEqual(pasted.taxa);
    expect(sent).toEqual([]);
  });

  it("pages and switches tabs without a second send", () => {
    const { sent, form, settle } = open("taxon=genus|Sorex&tab=records");
    form.goPage(2);
    settle();
    form.setTab("");
    settle();
    expect(sent.map((s) => [s.params.get("tab"), s.params.get("page")])).toEqual([
      ["records", "2"],
      [null, null],
    ]);
  });
});
