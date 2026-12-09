import type { CountedValue, FilterStep, Schema, Summary, Taxon } from "./types.ts";

/** A failed request, as plain data so a load can return it. `id` comes with a 500 and identifies it in the server's logs. */
export type Failure = { message: string; status?: number; id?: string };

/** What every request to the service throws, however it failed. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly id?: string,
    cause?: unknown,
  ) {
    super(message, { cause });
  }

  get failure(): Failure {
    return { message: this.message, status: this.status, id: this.id };
  }
}

/** A request's answer, or the failure to show in its place. Anything but an ApiError is a bug, and propagates. */
export type Attempt<T> = { value: T; failure: null } | { value: null; failure: Failure };

export function attempt<T>(p: Promise<T>): Promise<Attempt<T>> {
  return p.then(
    (value) => ({ value, failure: null }),
    (e) => {
      if (!(e instanceof ApiError)) throw e;
      return { value: null, failure: e.failure };
    },
  );
}

export function reportUrl(id: string, page: string): string {
  const params = new URLSearchParams({
    labels: "bug",
    title: `Bug report - ${id}`,
    body: `Page: ${page}

### What I was doing
`,
  });
  return `https://github.com/ArctosDB/reciprocal-relationship-portal/issues/new?${params}`;
}

/** One service request's JSON. */
async function request<T>(fetch: typeof globalThis.fetch, path: string, init?: RequestInit): Promise<T> {
  let res: Response;

  try {
    res = await fetch(`${__API_BASE__}/${path}`, init);
  } catch (e) {
    throw new ApiError(`Could not reach the search service at ${__API_BASE__}.`, undefined, undefined, e);
  }

  // the service answers in JSON, a proxy in front of it may not
  const body = await res.json().catch(() => undefined);

  if (!res.ok) {
    throw new ApiError(body?.message ?? `The search service failed (${res.status}).`, res.status, body?.id);
  }

  if (body === undefined) {
    throw new ApiError("The search service sent an answer that could not be read.");
  }

  return body;
}

export function getSchema(fetch: typeof globalThis.fetch): Promise<Schema> {
  return request(fetch, "schema");
}

export type SearchResult = {
  records: Record<string, unknown>[];
  /** the order the records' columns should be shown in */
  columns: string[];
  matched: number;
  /** how each filter narrowed the matched records; `relations` has none */
  steps: FilterStep[];
};

/**
 * `search` is the matched records; `relations` the records they are related
 * to, by the relationship `tab` names. Same query, same envelope, paged on its own.
 */
export async function search(
  fetch: typeof globalThis.fetch,
  path: "search" | "relations",
  params: URLSearchParams,
): Promise<SearchResult> {
  const body = await request<{
    records: Record<string, unknown>[];
    column_order?: string[];
    summary: { matched: number; steps?: FilterStep[] };
  }>(fetch, `${path}?${params}`);

  return {
    records: body.records,
    // older responses have no column_order; fall back to the record's own key order
    columns: body.column_order ?? Object.keys(body.records[0] ?? {}),
    matched: body.summary.matched,
    steps: body.summary.steps ?? [],
  };
}

/** Statistics over the whole result set; same query parameters as `/api/search`, no paging. */
export function getSummary(fetch: typeof globalThis.fetch, params: URLSearchParams): Promise<Summary> {
  return request(fetch, `summary?${params}`);
}

export async function getTaxa(
  fetch: typeof globalThis.fetch,
  q: string,
  opts: { rank?: string; signal?: AbortSignal } = {},
): Promise<Taxon[]> {
  const rankParam = opts.rank ? `&rank=${encodeURIComponent(opts.rank)}` : "";
  const body = await request<{ matches: Taxon[] }>(fetch, `taxa?q=${encodeURIComponent(q)}&limit=10${rankParam}`, {
    signal: opts.signal,
  });
  return body.matches;
}

export async function getLocalities(
  fetch: typeof globalThis.fetch,
  q: string,
  signal?: AbortSignal,
): Promise<CountedValue[]> {
  const body = await request<{ matches: CountedValue[] }>(fetch, `localities?q=${encodeURIComponent(q)}`, { signal });
  return body.matches;
}

export async function getCollectors(
  fetch: typeof globalThis.fetch,
  q: string,
  signal?: AbortSignal,
): Promise<CountedValue[]> {
  const body = await request<{ matches: CountedValue[] }>(fetch, `collectors?q=${encodeURIComponent(q)}`, { signal });
  return body.matches;
}

export function downloadUrl(params: URLSearchParams): string {
  return `${__API_BASE__}/download?${params}`;
}

/** The BerkeleyMapper XML config describing the export's columns. */
export function berkeleyMapperConfigUrl(): string {
  return `${__API_BASE__}/berkeleymapper.xml`;
}
