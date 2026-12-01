import { browser } from "$app/environment";
import { getSummary, search, searchRelations, toFailure, type Failure } from "$lib/api";
import { NULL_TYPE, fromParams, isEmpty, requestParams } from "$lib/query";
import type { Summary } from "$lib/types";
import type { PageLoad } from "./$types";

/** One tab of records related to the matched ones by a single relationship. */
export type RelatedTable = {
  relation: string;
  records: Record<string, unknown>[] | null;
  columns: string[];
  matched: number;
  error: Failure | null;
};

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
  const errors: Failure[] = [];

  let records: Record<string, unknown>[] | null = null;
  let columns: string[] = [];
  let matched = 0;
  let related: RelatedTable[] = [];
  let summary: Summary | null = null;
  let summaryError: Failure | null = null;
  // one tab per relationship the search names; "none" relates to nothing, so has no tab
  const relations = [...new Set(query.taxa.flatMap((t) => t.relations))].filter((r) => r !== NULL_TYPE);

  if (submitted && !isEmpty(query)) {
    const requests = requestParams(url.searchParams, relations);
    // failures are caught as each request starts, or one that fails while
    // `search` is still pending surfaces as an unhandled rejection
    const summaryPromise = reuse(`summary?${requests.summary}`, () => getSummary(fetch, requests.summary)).then(
      (s) => {
        summary = s;
      },
      (e) => {
        // the previews still work without it
        summaryError = toFailure(e, "The summary failed to load.");
      },
    );

    // ponytail: fetches a full first page of every tab just for its count;
    // the service has no count-only request
    // a failure here must not take the main results down with it
    const relatedPromise = Promise.all(
      requests.related.map(({ relation, params }) =>
        reuse(`relations?${params}`, () => searchRelations(fetch, params)).then(
          (r): RelatedTable => ({ relation, ...r, error: null }),
          (e): RelatedTable => ({
            relation,
            records: null,
            columns: [],
            matched: 0,
            error: toFailure(e, "Related records failed to load."),
          }),
        ),
      ),
    );

    try {
      ({ records, columns, matched } = await reuse(`search?${requests.records}`, () =>
        search(fetch, requests.records),
      ));
    } catch (e) {
      errors.push(toFailure(e, "Search failed."));
    }

    related = await relatedPromise;
    await summaryPromise;
  }

  return {
    query,
    submitted,
    errors,
    records,
    columns,
    matched,
    related,
    summary,
    summaryError,
  };
};
