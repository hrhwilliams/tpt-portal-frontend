import type { Schema, Summary, Taxon } from "./types.ts";

/** A failed request, as plain data so a load can return it. `id` comes with a 500 and identifies it in the server's logs. */
export type Failure = { message: string; status?: number; id?: string };

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly id?: string,
  ) {
    super(message);
  }

  static async from(res: Response, fallback: string): Promise<ApiError> {
    // an error body is JSON when the service answered, and not when a proxy did
    const body = await res.json().catch(() => undefined);
    return new ApiError(body?.message ?? `${fallback} (${res.status}).`, res.status, body?.id);
  }
}

export function toFailure(e: unknown, fallback: string): Failure {
  if (e instanceof ApiError) return { message: e.message, status: e.status, id: e.id };
  return { message: e instanceof Error ? e.message : fallback };
}

export function reportUrl(id: string, page: string): string {
  const body = `Error id: ${id}\nPage: ${page}\n\nWhat I was doing:\n`;
  return (
    "https://github.com/ArctosDB/reciprocal-relationship-portal/issues/new" +
    `?title=${encodeURIComponent(`Internal error ${id}`)}&body=${encodeURIComponent(body)}`
  );
}

export async function getSchema(fetch: typeof globalThis.fetch): Promise<Schema> {
  let res: Response;

  try {
    res = await fetch(`${__API_BASE__}/schema`);
  } catch {
    throw new Error(`Could not load the search form from ${__API_BASE__}.`);
  }

  if (!res.ok) {
    throw new Error(`Could not load the search form from ${__API_BASE__}.`);
  }

  return (await res.json()) as Schema;
}

export type SearchResult = {
  records: Record<string, unknown>[];
  /** the order the records' columns should be shown in */
  columns: string[];
  matched: number;
};

export async function search(fetch: typeof globalThis.fetch, params: URLSearchParams): Promise<SearchResult> {
  return searchPath(fetch, "search", params);
}

/**
 * The records the matched records are related to. Same query, same envelope,
 * paged on its own.
 */
export async function searchRelations(fetch: typeof globalThis.fetch, params: URLSearchParams): Promise<SearchResult> {
  return searchPath(fetch, "relations", params);
}

async function searchPath(
  fetch: typeof globalThis.fetch,
  path: string,
  params: URLSearchParams,
): Promise<SearchResult> {
  let res: Response;

  try {
    res = await fetch(`${__API_BASE__}/${path}?${params}`);
  } catch {
    throw new Error(`Could not reach the search service at ${__API_BASE__}.`);
  }

  if (!res.ok) {
    throw await ApiError.from(res, "Search failed");
  }

  const body = await res.json();

  const records: Record<string, unknown>[] = body.records;

  return {
    records,
    // older responses have no column_order; fall back to the record's own key order
    columns: body.column_order ?? Object.keys(records[0] ?? {}),
    matched: body.summary.matched,
  };
}

/** Statistics over the whole result set; same query parameters as `/api/search`, no paging. */
export async function getSummary(fetch: typeof globalThis.fetch, params: URLSearchParams): Promise<Summary> {
  let res: Response;

  try {
    res = await fetch(`${__API_BASE__}/summary?${params}`);
  } catch {
    throw new Error(`Could not reach the search service at ${__API_BASE__}.`);
  }

  if (!res.ok) {
    throw await ApiError.from(res, "Summary failed");
  }

  return (await res.json()) as Summary;
}

export async function getTaxa(
  fetch: typeof globalThis.fetch,
  q: string,
  opts: { rank?: string; signal?: AbortSignal } = {},
): Promise<Taxon[]> {
  const rankParam = opts.rank ? `&rank=${encodeURIComponent(opts.rank)}` : "";

  const res = await fetch(`${__API_BASE__}/taxa?q=${encodeURIComponent(q)}&limit=10${rankParam}`, {
    signal: opts.signal,
  });

  if (!res.ok) {
    throw new Error(`Taxa lookup failed (${res.status}).`);
  }

  const body = await res.json();
  return body.matches as Taxon[];
}

export function downloadUrl(params: URLSearchParams): string {
  return `${__API_BASE__}/download?${params}`;
}

/** The BerkeleyMapper XML config describing the export's columns. */
export function berkeleyMapperConfigUrl(): string {
  return `${__API_BASE__}/berkeleymapper.xml`;
}
