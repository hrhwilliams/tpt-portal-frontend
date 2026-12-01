import { describe, expect, it } from "vitest";
import type { SearchResult } from "$lib/api";
import { EMPTY_QUERY } from "$lib/types";
import { openTable } from "./open-table";

const LIMITS = { page_size: 100, max_result_window: 1000, max_export_rows: 0, max_per_page: 0 };
const result = (matched: number): SearchResult => ({ records: [{ guid: "x" }], columns: ["guid"], matched });
const ok = (matched: number) => ({ value: result(matched), failure: null });
const rel = "host of parasite";
const related = [{ relation: rel, ...ok(250) }];

const open = (tab: string, records = ok(30)) =>
  openTable({ ...EMPTY_QUERY, agent: "x", tab }, records, related, LIMITS);

describe("openTable", () => {
  it("is the summary for no tab, or a relationship the search does not name", () => {
    expect(open("")).toEqual({ kind: "summary" });
    expect(open("parasite of")).toEqual({ kind: "summary" });
  });

  it("pages whichever table is open", () => {
    expect(open("records")).toMatchObject({ kind: "records", matched: 30, lastPage: 1, truncated: false });
    expect(open(rel)).toMatchObject({ kind: "related", matched: 250, lastPage: 3, truncated: false });
  });

  it("stops at the last page the service will serve", () => {
    expect(open("records", ok(5000))).toMatchObject({ lastPage: 10, truncated: true });
  });

  it("exports the open table", () => {
    const exportOf = (tab: string) => {
      const t = open(tab);
      return t.kind === "summary" ? null : new URL(t.exports.csv).searchParams.get("tab");
    };
    expect(exportOf("records")).toBeNull();
    expect(exportOf(rel)).toBe(rel);
  });

  it("has nothing to count when the open table failed", () => {
    const failed = { relation: rel, value: null, failure: { message: "asked for by /api/error", status: 400 } };
    expect(openTable({ ...EMPTY_QUERY, tab: rel }, ok(30), [failed], LIMITS)).toMatchObject({
      kind: "related",
      table: failed,
      matched: 0,
      lastPage: 0,
    });
  });
});
