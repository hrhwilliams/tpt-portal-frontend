import {
  EMPTY_QUERY,
  type AttributePair,
  type AttributeTypeDef,
  type BoolOp,
  type FacetName,
  type FilterStep,
  type RelatedTaxon,
  type Schema,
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

/** `escapePipes`, plus `;`, which separates a part from its attributes. */
function escapePart(s: string): string {
  return s.replace(/[\\|;]/g, (c) => `\\${c}`);
}

/** Splits a `part` param on `;`, unescaping only `\;` so that each section still splits on `|`. */
function splitSemicolons(raw: string): string[] {
  const out: string[] = [];
  let cur = "";

  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === "\\") {
      const next = raw[i + 1] ?? "";
      cur += next === ";" ? next : raw[i] + next;
      i++;
    } else if (raw[i] === ";") {
      out.push(cur);
      cur = "";
    } else {
      cur += raw[i];
    }
  }

  out.push(cur);
  return out;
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

/** A kind of filter row: the blank row "+ Add" makes, and the row's form in its URL param. */
export type RowKind<T> = {
  blank: () => T;
  /** null when the row searches nothing */
  encode: (row: T) => string | null;
  decode: (raw: string) => T | null;
};

/**
 * `rank|name`, `rank|name|relation; relation`, or that followed by a related
 * rank and name for each related taxon.
 */
export const TAXON: RowKind<TaxonPair> = {
  blank: () => ({ rank: DEFAULT_RANK, name: "", relations: [], related: [] }),

  encode(row) {
    const t = searchable(row);
    if (!t) return null;
    const segments = [escapePipes(t.rank), escapePipes(t.name)];

    if (t.relations.length || t.related.length) {
      segments.push(t.relations.map(escapePipes).join("; "));
    }

    for (const r of t.related) {
      segments.push(escapePipes(r.rank), escapePipes(r.name));
    }

    return segments.join("|");
  },

  decode(raw) {
    const segments = splitPipes(raw).map((s) => s.trim());
    const [rank = "", name = "", rel = ""] = segments;
    const related: RelatedTaxon[] = [];

    for (let i = 3; i + 1 < segments.length; i += 2) {
      related.push({ rank: segments[i] || DEFAULT_RANK, name: segments[i + 1] });
    }

    return searchable({ rank: rank || DEFAULT_RANK, name, relations: rel.split(";").map((r) => r.trim()), related });
  },
};

function encodeAttr(a: AttributePair, escape: (s: string) => string): string | null {
  if (!a.type) return null;
  const values = a.values.map((x) => x.trim()).filter(Boolean);
  return `${a.negated ? "!" : ""}${escape(a.type)}` + values.map((x) => `|${escape(x)}`).join("");
}

/** `[!]type|value|value` */
export const ATTRIBUTE: RowKind<AttributePair> = {
  blank: () => ({ type: "", values: [], negated: false }),

  encode: (a) => encodeAttr(a, escapePipes),

  decode(raw) {
    const negated = raw.startsWith("!");
    const [type = "", ...rest] = splitPipes(negated ? raw.slice(1) : raw).map((v) => v.trim());
    return type ? { type, values: rest.filter(Boolean), negated } : null;
  },
};

/** The attribute types a part row offers: those its picked part names have, or every type when none is picked. */
export function partAttributeTypes(
  schema: Pick<Schema, "part_attribute_types" | "part_attribute_types_by_part">,
  part: AttributePair,
): AttributeTypeDef[] {
  const names = part.type === "part_name" ? part.values : [];
  if (!names.length) return schema.part_attribute_types;
  const recorded = new Set(names.flatMap((n) => schema.part_attribute_types_by_part[n] ?? []));
  return schema.part_attribute_types.filter((t) => recorded.has(t.id));
}

/** Sets a part row's values, dropping its attribute rows of a type the new part names do not offer. */
export function setPartValues(
  schema: Pick<Schema, "part_attribute_types" | "part_attribute_types_by_part">,
  part: AttributePair,
  values: string[],
) {
  part.values = values;
  if (!part.attributes) return;
  const offered = new Set(partAttributeTypes(schema, part).map((t) => t.id));
  part.attributes = part.attributes.filter((a) => !a.type || offered.has(a.type));
}

const encodeAll = <T>(kind: RowKind<T>, rows: T[]) => rows.map(kind.encode).filter((r) => r !== null);
const decodeAll = <T>(kind: RowKind<T>, raw: string[]) => raw.map(kind.decode).filter((r) => r !== null);

/**
 * An attribute row whose type is a part field, then `;` and an attribute row
 * for each attribute the same part must have: `part_name|tissue;preservation|frozen`.
 */
export const PART: RowKind<AttributePair> = {
  blank: ATTRIBUTE.blank,

  encode(p) {
    const head = encodeAttr(p, escapePart);
    if (!head) return null;
    const attributes = (p.attributes ?? []).map((a) => encodeAttr(a, escapePart)).filter((a) => a !== null);
    return [head, ...attributes].join(";");
  },

  decode(raw) {
    const [head = "", ...rest] = splitSemicolons(raw);
    const part = ATTRIBUTE.decode(head);
    const attributes = decodeAll(ATTRIBUTE, rest);
    return part && attributes.length ? { ...part, attributes } : part;
  },
};

/** Both attribute fieldsets are one list to the service, under one `attr_op`. */
function allAttributes(q: SearchQuery): AttributePair[] {
  return [...q.detectionAttributes, ...q.otherAttributes];
}

/** Each row list as its URL param carries it */
function encodeRows(q: SearchQuery) {
  return {
    taxon: encodeAll(TAXON, q.taxa),
    attr: encodeAll(ATTRIBUTE, allAttributes(q)),
    part: encodeAll(PART, q.parts),
  };
}

export function toParams(q: SearchQuery): URLSearchParams {
  const p = new URLSearchParams();
  const rows = encodeRows(q);

  const put = (k: string, v: string) => {
    if (v && v.trim()) p.set(k, v.trim());
  };

  for (const t of rows.taxon) p.append("taxon", t);
  if (q.synonyms) p.set("synonyms", "yes");
  for (const a of rows.attr) p.append("attr", a);
  if (q.attr_op === "or" && rows.attr.length > 1) p.set("attr_op", "or");
  for (const a of rows.part) p.append("part", a);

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
  const attrs = decodeAll(ATTRIBUTE, p.getAll("attr"));

  const q: SearchQuery = {
    ...EMPTY_QUERY,
    taxa: decodeAll(TAXON, p.getAll("taxon")),
    synonyms: p.get("synonyms") === "yes",
    detectionAttributes: attrs.filter((a) => DETECTION_ATTRIBUTE_TYPE_IDS.has(a.type)),
    otherAttributes: attrs.filter((a) => !DETECTION_ATTRIBUTE_TYPE_IDS.has(a.type)),
    attr_op: (p.get("attr_op") === "or" ? "or" : "and") as BoolOp,
    parts: decodeAll(PART, p.getAll("part")),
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

const negates = (rows: AttributePair[]) => rows.some((a) => a.negated && a.type);

/** A negated attribute rules out `method`, which qualifies attributes only. */
export function hasNegatedRow(q: SearchQuery): boolean {
  return negates(allAttributes(q));
}

/** Whether the query sets anything only the advanced controls show. */
export function usesAdvanced(q: SearchQuery): boolean {
  return hasNegatedRow(q) || negates(q.parts) || q.attr_op === "or" || q.method.trim() !== "";
}

export function isEmpty(q: SearchQuery): boolean {
  const rows = encodeRows(q);
  return !(
    rows.taxon.length ||
    q.guid_prefixes.length > 0 ||
    rows.attr.length ||
    rows.part.length ||
    q.locality ||
    q.countries.length > 0 ||
    q.states.length > 0 ||
    q.collected_from ||
    q.collected_to ||
    q.agent
  );
}

const withoutRow = <T>(rows: T[], kind: RowKind<T>, raw: string | null) => rows.filter((r) => kind.encode(r) !== raw);

const withoutAttribute = (q: SearchQuery, raw: string | null) => ({
  detectionAttributes: withoutRow(q.detectionAttributes, ATTRIBUTE, raw),
  otherAttributes: withoutRow(q.otherAttributes, ATTRIBUTE, raw),
});

/** For each kind of filter step, the query without that filter. `all` has no filter to take out. */
const STEP_FILTERS: Record<string, (q: SearchQuery, raw: string | null) => Partial<SearchQuery>> = {
  prefix: () => ({ guid_prefixes: [] }),
  locality: () => ({ locality: "" }),
  country: () => ({ countries: [] }),
  state: () => ({ states: [] }),
  collector: () => ({ agent: "" }),
  dates: () => ({ collected_from: "", collected_to: "" }),
  taxon: () => ({ taxa: [] }),
  // OR'd attribute rows are one step, and method qualifies them
  attrs: () => ({ detectionAttributes: [], otherAttributes: [], method: "" }),
  detection: withoutAttribute,
  attr: withoutAttribute,
  part: (q, raw) => ({ parts: withoutRow(q.parts, PART, raw) }),
};

export const canDropStep = (s: FilterStep) => Object.hasOwn(STEP_FILTERS, s.kind);

/** The query without the filters these steps applied. */
export function withoutSteps(q: SearchQuery, steps: FilterStep[]): SearchQuery {
  return steps.reduce((acc, s) => ({ ...acc, ...(canDropStep(s) ? STEP_FILTERS[s.kind](acc, s.raw) : {}) }), q);
}
