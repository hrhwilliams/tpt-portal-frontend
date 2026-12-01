import {
  EMPTY_QUERY,
  type AttributePair,
  type BoolOp,
  type FacetName,
  type RelatedTaxon,
  type SearchQuery,
  type TaxonPair,
} from "./types.ts";

/**
 * The row type that matches records with no attributes (`attr=null`) or no
 * parts (`part=null`) at all, and the relationship for records related to
 * nothing (`taxon=rank|name|null`)
 */
export const NULL_TYPE = "null";

/** The rank a new or rankless taxon row takes. */
export const DEFAULT_RANK = "scientific_name";

/** Types that are allowed in the detection attribute form */
export const DETECTION_ATTRIBUTE_TYPE_IDS = new Set(["detected", "not detected", "examined for", "not examined for"]);

/**
 * A `|` typed by the user is written as `\|`, so that the number of segments
 * always identifies the shape of the value. Doubling the pipe instead would be
 * ambiguous: a delimiter followed by an escaped pipe is indistinguishable from
 * an escaped pipe followed by a delimiter.
 */
export function escapePipes(s: string): string {
  return s.replace(/[\\|]/g, (c) => `\\${c}`);
}

/** Splits on `|`, honouring backslash escapes. */
export function splitPipes(raw: string): string[] {
  const out: string[] = [];
  let cur = "";

  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === "\\") {
      cur += raw[i + 1] ?? "";
      i++;
    } else if (raw[i] === "|") {
      out.push(cur);
      cur = "";
    } else {
      cur += raw[i];
    }
  }

  out.push(cur);
  return out;
}

/**
 * The row as the service gets it, or null when it searches nothing. The service
 * refuses a named taxon with no rank; "none" relates to nothing, so it has no
 * related taxa; and a row with no name of its own is still a search when it
 * names a relationship or the taxon on the other side.
 */
function searchable(t: TaxonPair): TaxonPair | null {
  if (t.name && !t.rank) return null;
  const relations = t.relations.filter(Boolean);
  const related = relations.includes(NULL_TYPE) ? [] : t.related.filter((r) => r.name && r.rank);
  if (!t.name && !relations.length && !related.length) return null;
  return { ...t, relations, related };
}

/**
 * `rank|name`, `rank|name|relation; relation`, or that followed by a related
 * rank and name for each related taxon.
 */
function decodeTaxon(raw: string): TaxonPair | null {
  const segments = splitPipes(raw).map((s) => s.trim());
  const [rank = "", name = "", rel = ""] = segments;
  const related: RelatedTaxon[] = [];

  for (let i = 3; i + 1 < segments.length; i += 2) {
    related.push({ rank: segments[i] || DEFAULT_RANK, name: segments[i + 1] });
  }

  return searchable({ rank: rank || DEFAULT_RANK, name, relations: rel.split(";").map((r) => r.trim()), related });
}

/**
 * `type|value|value`, also used for `part=field|value`
 */
function decodeAttr(raw: string): AttributePair | null {
  let s = raw;
  let negated = false;

  if (s.startsWith("!")) {
    negated = true;
    s = s.slice(1);
  }

  const [type = "", ...rest] = splitPipes(s).map((v) => v.trim());

  if (!type) {
    return null;
  }

  const values = rest.filter(Boolean);

  return { type, values, negated };
}

function allAttributes(q: SearchQuery): AttributePair[] {
  return [...q.detectionAttributes, ...q.otherAttributes];
}

/** `[!]type|value|value` per typed row, plus `<key>_op=or` when it changes anything */
function putRows(p: URLSearchParams, key: string, rows: AttributePair[], op: BoolOp = "and") {
  const typed = rows.filter((a) => a.type);

  for (const a of typed) {
    const v = a.values.map((x) => x.trim()).filter(Boolean);
    const head = `${a.negated ? "!" : ""}${escapePipes(a.type)}`;
    p.append(key, head + v.map((x) => `|${escapePipes(x)}`).join(""));
  }

  if (op === "or" && typed.length > 1) {
    p.set(`${key}_op`, "or");
  }
}

export function toParams(q: SearchQuery): URLSearchParams {
  const p = new URLSearchParams();

  const put = (k: string, v: string) => {
    if (v && v.trim()) p.set(k, v.trim());
  };

  for (const t of q.taxa.map(searchable)) {
    if (!t) continue;
    const segments = [escapePipes(t.rank), escapePipes(t.name)];

    if (t.relations.length || t.related.length) {
      segments.push(t.relations.map(escapePipes).join("; "));
    }

    for (const r of t.related) {
      segments.push(escapePipes(r.rank), escapePipes(r.name));
    }

    p.append("taxon", segments.join("|"));
  }

  if (q.synonyms) p.set("synonyms", "yes");

  putRows(p, "attr", allAttributes(q), q.attr_op);
  putRows(p, "part", q.parts);

  if (!hasNegatedRow(q)) {
    put("method", q.method);
  }

  for (const gp of q.guid_prefixes) {
    if (gp) p.append("prefix", gp);
  }

  put("locality", q.locality);

  for (const c of q.countries) {
    if (c) p.append("country", c);
  }

  for (const st of q.states) {
    if (st) p.append("state", st);
  }

  put("from", q.collected_from);
  put("to", q.collected_to);
  put("collector", q.agent);
  put("cols", q.cols.join(","));
  put("tab", q.tab);

  if (q.page > 1) {
    p.set("page", String(q.page));
  }

  return p;
}

/**
 * The service requests behind a search, one per table. `tab` is the page's,
 * except that the relations endpoint reads it as the one relationship to
 * follow. `page` belongs to whichever table is open; the summary has none.
 */
export function requestParams(q: SearchQuery, relations: string[]) {
  const pageOf = (tab: string) => (q.tab === tab ? q.page : 1);

  return {
    summary: toParams({ ...q, tab: "", page: 1 }),
    records: toParams({ ...q, tab: "", page: relations.includes(q.tab) ? 1 : q.page }),
    related: relations.map((relation) => ({
      relation,
      params: toParams({ ...q, tab: relation, page: pageOf(relation) }),
    })),
  };
}

/** Every page of one table, for export; `cols` takes a preset such as `map` in place of the chosen columns. */
export function exportParams(q: SearchQuery, tab: string, cols = q.cols): URLSearchParams {
  // the service knows the records table as no `tab` at all
  return toParams({ ...q, tab: tab === "records" ? "" : tab, page: 1, cols });
}

export function fromParams(p: URLSearchParams): SearchQuery {
  const taxa = p
    .getAll("taxon")
    .map(decodeTaxon)
    .filter((t): t is TaxonPair => t !== null);

  const attrs = p
    .getAll("attr")
    .map(decodeAttr)
    .filter((a): a is AttributePair => a !== null);

  const q: SearchQuery = {
    ...EMPTY_QUERY,
    taxa,
    synonyms: p.get("synonyms") === "yes",
    detectionAttributes: attrs.filter((a) => DETECTION_ATTRIBUTE_TYPE_IDS.has(a.type)),
    otherAttributes: attrs.filter((a) => !DETECTION_ATTRIBUTE_TYPE_IDS.has(a.type)),
    attr_op: (p.get("attr_op") === "or" ? "or" : "and") as BoolOp,
    parts: p
      .getAll("part")
      .map(decodeAttr)
      .filter((a): a is AttributePair => a !== null),
    guid_prefixes: p.getAll("prefix").filter(Boolean),
    method: p.get("method") ?? "",
    locality: p.get("locality") ?? "",
    countries: p.getAll("country").filter(Boolean),
    states: p.getAll("state").filter(Boolean),
    collected_from: p.get("from") ?? "",
    collected_to: p.get("to") ?? "",
    agent: p.get("collector") ?? "",
    cols: (p.get("cols") ?? "").split(",").filter(Boolean),
    tab: p.get("tab") ?? "",
    page: Math.max(1, Number(p.get("page") ?? 1) || 1),
  };

  if (hasNegatedRow(q)) q.method = "";

  return q;
}

/** A facet value; `type` is the attribute type or part field, for those facets. */
export type FacetValue = { value: string; type?: string };

/** The taxa facet lists records by this rank, so a picked taxon becomes a row of it. */
const PICKED_RANK = DEFAULT_RANK;

const LIST_FILTERS = { countries: "countries", states: "states", collections: "guid_prefixes" } as const;

function rowsKey(facet: FacetName, type: string): "detectionAttributes" | "otherAttributes" | "parts" {
  if (facet === "parts") return "parts";
  return DETECTION_ATTRIBUTE_TYPE_IDS.has(type) ? "detectionAttributes" : "otherAttributes";
}

/** Whether the query already filters on this facet value. */
export function isPicked(q: SearchQuery, facet: FacetName, v: FacetValue): boolean {
  if (facet === "taxa") {
    return q.taxa.some((t) => t.rank === PICKED_RANK && t.name === v.value);
  }

  if (facet === "collectors") return q.agent === v.value;

  if (facet in LIST_FILTERS) {
    return q[LIST_FILTERS[facet as keyof typeof LIST_FILTERS]].includes(v.value);
  }

  const type = v.type ?? "";
  return q[rowsKey(facet, type)].some((a) => a.type === type && !a.negated && a.values.includes(v.value));
}

/**
 * Adds a facet value to the query, or takes it out if it is already there. An
 * attribute or part value joins the row of its type as another OR'd value, and
 * taking out a row's last value drops the row rather than leaving it matching
 * any value of that type. The collector filter holds one name, so a picked
 * collector replaces any other.
 */
export function togglePick(q: SearchQuery, facet: Exclude<FacetName, "taxa">, v: FacetValue) {
  if (facet === "collectors") {
    q.agent = q.agent === v.value ? "" : v.value;
    return;
  }

  if (facet in LIST_FILTERS) {
    const key = LIST_FILTERS[facet as keyof typeof LIST_FILTERS];
    const cur = q[key];
    q[key] = cur.includes(v.value) ? cur.filter((x) => x !== v.value) : [...cur, v.value];
    return;
  }

  const type = v.type ?? "";
  const key = rowsKey(facet, type);
  const rows = q[key];
  const row = rows.find((a) => a.type === type && !a.negated);

  if (!row) {
    q[key] = [...rows, { type, values: [v.value], negated: false }];
  } else if (row.values.includes(v.value)) {
    const values = row.values.filter((x) => x !== v.value);
    q[key] = values.length ? rows.map((a) => (a === row ? { ...a, values } : a)) : rows.filter((a) => a !== row);
  } else {
    q[key] = rows.map((a) => (a === row ? { ...a, values: [...a.values, v.value] } : a));
  }
}

/**
 * Narrows a one-row taxon search to a picked name, or widens it back. `original`
 * is the row from before the first pick; each picked name becomes a row of its
 * own with the original's relationships and related taxa, the rows OR'd, and
 * taking out the last restores the original.
 */
export function toggleTaxon(q: SearchQuery, name: string, original: TaxonPair) {
  const picked = q.taxa.filter((t) => t.rank === PICKED_RANK).map((t) => t.name);
  const names = picked.includes(name) ? picked.filter((n) => n !== name) : [...picked, name];

  q.taxa = names.length
    ? names.map((n) => ({ ...structuredClone(original), rank: PICKED_RANK, name: n }))
    : [structuredClone(original)];
}

/**
 * Whether the taxa facet can pick names in this query: it searches one named
 * taxon row above the picked rank, or several picked names that share one
 * row's relationships and related taxa, as a reloaded pick leaves them.
 */
export function canPickTaxon(q: SearchQuery): boolean {
  const rows = q.taxa.map(searchable).filter((t) => t !== null);
  const links = (t: TaxonPair) => JSON.stringify([t.relations, t.related]);

  if (rows.length === 1) return !!rows[0].name && rows[0].rank !== PICKED_RANK;
  return rows.length > 1 && rows.every((t) => t.rank === PICKED_RANK && t.name && links(t) === links(rows[0]));
}

export function hasNegatedRow(q: SearchQuery): boolean {
  return allAttributes(q).some((a) => a.negated && a.type);
}

export function isEmpty(q: SearchQuery): boolean {
  return !(
    q.taxa.some(searchable) ||
    q.guid_prefixes.length > 0 ||
    allAttributes(q).some((a) => a.type) ||
    q.parts.some((a) => a.type) ||
    q.locality ||
    q.countries.length > 0 ||
    q.states.length > 0 ||
    q.collected_from ||
    q.collected_to ||
    q.agent
  );
}
