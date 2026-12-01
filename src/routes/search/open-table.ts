import type { Attempt, SearchResult } from "$lib/api";
import { berkeleyMapperConfigUrl, downloadUrl } from "$lib/api";
import { exportParams } from "$lib/query";
import type { Schema, SearchQuery } from "$lib/types";
import type { RelatedTable } from "./+page";

/** One whole table's export links. */
export type ExportLinks = { csv: string; map: string };

/** The table `tab` shows, `records` or a relationship, as export links. */
export function exportLinks(q: SearchQuery, tab: string): ExportLinks {
  // BerkeleyMapper's own server fetches both files, so these URLs have to be
  // publicly reachable — a localhost API base maps nothing. The config names
  // the columns of the `map` export preset, including which hold the coordinates.
  const map =
    "https://berkeleymapper.berkeley.edu/index.html" +
    `?tabfile=${encodeURIComponent(downloadUrl(exportParams(q, tab, ["map"])))}` +
    `&configfile=${encodeURIComponent(berkeleyMapperConfigUrl())}`;

  return { csv: downloadUrl(exportParams(q, tab)), map };
}

export type OpenTable =
  | { kind: "summary" }
  | {
      kind: "records" | "related";
      table: Attempt<SearchResult>;
      matched: number;
      /** the last page the service will serve */
      lastPage: number;
      /** whether there are more pages than that */
      truncated: boolean;
      exports: ExportLinks;
    };

/** What the results panel shows: `tab` names a table; anything else, including nothing, is the summary. */
export function openTable(
  q: SearchQuery,
  records: Attempt<SearchResult>,
  related: RelatedTable[],
  limits: Schema["limits"],
): OpenTable {
  const table = q.tab === "records" ? records : related.find((r) => r.relation === q.tab);
  if (!table) return { kind: "summary" };

  const matched = table.value?.matched ?? 0;
  const pageCount = Math.ceil(matched / limits.page_size);
  const lastPage = Math.min(pageCount, Math.floor(limits.max_result_window / limits.page_size));

  return {
    kind: q.tab === "records" ? "records" : "related",
    table,
    matched,
    lastPage,
    truncated: pageCount > lastPage,
    exports: exportLinks(q, q.tab),
  };
}
