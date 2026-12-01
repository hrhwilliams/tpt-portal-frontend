import { browser } from "$app/environment";
import { attempt, getSummary, search, type Attempt, type SearchResult } from "$lib/api";
import { NULL_TYPE, fromParams, isEmpty, requestParams } from "$lib/query";
import type { PageLoad } from "./$types";

/** One tab of records related to the matched ones by a single relationship. */
export type RelatedTable = Attempt<SearchResult> & { relation: string };

// Switching between the summary and records tabs, or paging, changes the URL
// but not every request behind it, so the client reuses the last load's answer
// to an unchanged request. Each load keeps only its own requests.
let previous = new Map<string, Promise<unknown>>();

export const load: PageLoad = async ({ url, fetch }) => {
  const last = previous;
  const current = new Map<string, Promise<unknown>>();
  if (browser) previous = current;
  const reuse = <T>(key: string, run: () => Promise<T>): Promise<T> => {
    const p = (last.get(key) as Promise<T> | undefined) ?? run();
    current.set(key, p);
    // a failed request is sent again next time
    p.catch(() => current.delete(key));
    return p;
  };

  const query = fromParams(url.searchParams);
  const submitted = url.searchParams.toString().length > 0;
  // one tab per relationship the search names; "none" relates to nothing, so has no tab
  const relations = [...new Set(query.taxa.flatMap((t) => t.relations))].filter((r) => r !== NULL_TYPE);

  if (!submitted || isEmpty(query)) {
    return { query, submitted, records: null, related: [], summary: null };
  }

  const requests = requestParams(url.searchParams, relations);
  // ponytail: fetches a full first page of every tab just for its count;
  // the service has no count-only request
  const [records, summary, related] = await Promise.all([
    attempt(reuse(`search?${requests.records}`, () => search(fetch, "search", requests.records))),
    attempt(reuse(`summary?${requests.summary}`, () => getSummary(fetch, requests.summary))),
    Promise.all(
      requests.related.map(({ relation, params }) =>
        attempt(reuse(`relations?${params}`, () => search(fetch, "relations", params))).then((r): RelatedTable => ({
          ...r,
          relation,
        })),
      ),
    ),
  ]);

  return { query, submitted, records, related, summary };
};
