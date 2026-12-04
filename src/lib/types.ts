export type Rank = { id: string; label: string; field: string };

export type AttributeTypeDef = {
  id: string;
  label: string;
  description: string;
  vocabulary: string | null;
  units_table: string | null;
};

export type VocabValue = {
  value: string;
  description: string;
  documentation_url: string;
};

/** A value with its record count in the current snapshot. */
export type CountedValue = { value: string; count: number };

/** An attribute value or part field value, with the attribute type or part field it belongs to. */
export type TypedCount = CountedValue & { type: string };

export type GuidPrefix = CountedValue & {
  institution: string;
  collection_cde: string;
};

export type Schema = {
  snapshot_date: string;
  /** every column `cols` may name, in dump order */
  columns: string[];
  /** the columns `/search` returns when no `cols` is sent */
  default_columns: string[];
  ranks: Rank[];
  attribute_types: AttributeTypeDef[];
  /** part fields searchable by `part=field|value`, e.g. `part_name`, `disposition` */
  part_fields: AttributeTypeDef[];
  /** attributes a part carries, e.g. `preservation`; vocabularies are in `vocabularies` */
  part_attribute_types: AttributeTypeDef[];
  /** the `part_attribute_types` ids recorded for each part name */
  part_attribute_types_by_part: Record<string, string[]>;
  vocabularies: Record<string, VocabValue[]>;
  countries: CountedValue[];
  states: CountedValue[];
  collectors: CountedValue[];
  relations: { value: string; description: string }[];
  guid_prefixes: GuidPrefix[];
  sorts: { id: string; label: string }[];
  limits: {
    page_size: number;
    max_per_page: number;
    max_result_window: number;
    max_export_rows: number;
  };
  nonpublic_types_dropped: string[];
};

/** Statistics over one whole result set: the matched records, or the records related to them. */
export type SummaryBlock = {
  matched: number;
  distinct: { taxa: number; localities: number; collectors: number };
  /** collecting years, null when nothing in the set is dated */
  years: { min: number; max: number } | null;
  /** top values by record count, descending */
  facets: {
    taxa: CountedValue[];
    countries: CountedValue[];
    states: CountedValue[];
    collections: CountedValue[];
    /** by the names `collector=` matches */
    collectors: CountedValue[];
    /** pairs of the detection attribute types (`detected`, `examined for`, ...) */
    detections: TypedCount[];
    /** pairs of every other attribute type */
    attributes: TypedCount[];
    /** pairs of part field and value */
    parts: TypedCount[];
  };
};

export type FacetName = keyof SummaryBlock["facets"];

/** The records reached by one relationship, e.g. everything the matched records are a `host of parasite` to. */
export type RelationSummary = SummaryBlock & {
  relation: string;
  /**
   * Distinct (record, related record) links by this relationship. Not shown:
   * the gap between it and `matched` is an artefact of one animal catalogued
   * twice, which is a curation detail rather than something to act on.
   */
  pairings: number;
};

export type Summary = {
  records: SummaryBlock;
  /** one block per relationship the query names, empty when it names none */
  related: RelationSummary[];
  /** plain-English restatement of the query */
  description: string | null;
  /** null unless the query asked for synonyms */
  synonyms: Synonymy | null;
};

/** A name as ChecklistBank reports it; `source` is the `key` of one of `Synonymy.sources`. */
export type TaxonName = { name: string; authorship: string | null; link: string | null; source: number | null };

export type Synonymy = {
  /** one per searched name; unmatched and unavailable names were searched alone */
  taxa: {
    name: string;
    status: "accepted" | "synonym" | "unmatched" | "unavailable";
    accepted: (TaxonName & { references: string[] }) | null;
    synonyms: TaxonName[];
  }[];
  sources: Dataset[];
  /** the COL release every name was read through */
  release: Dataset;
};

/** A ChecklistBank dataset, cited by `citation`; `alias` is its short name, e.g. `ITIS`. */
export type Dataset = {
  key: number;
  alias: string;
  title: string;
  version: string;
  doi: string | null;
  citation: string;
};

export type Taxon = {
  rank: string;
  name: string;
  record_count: number;
  parent_rank: string | null;
  parent_name: string | null;
};

/** The other party in a pairwise relationship search. */
export type RelatedTaxon = {
  rank: string;
  name: string;
};

export type TaxonPair = {
  rank: string;
  name: string;
  relations: string[];
  related: RelatedTaxon[];
};

export type AttributePair = {
  type: string;
  values: string[];
  negated: boolean;
  /** a part row's attributes, all of which the same part must have */
  attributes?: AttributePair[];
  /** a typeless row added under the detection fieldset; never sent */
  detection?: boolean;
};

/**
 * One filter as the service applied it, in order. `remaining` counts the records
 * left after it and every step before it. `raw` is the row as its URL param
 * carries it, for a step that is one attribute or part row; a step over a whole
 * filter, such as every collection, has none.
 */
export type FilterStep = { kind: string; raw: string | null; label: string; remaining: number };

/** How the attribute rows combine. */
export type BoolOp = "and" | "or";

export type SearchQuery = {
  taxa: TaxonPair[];
  /** sent as `synonyms=yes` */
  synonyms: boolean;
  guid_prefixes: string[];
  /** detection and other attributes alike; the form splits them by type only */
  attributes: AttributePair[];
  attr_op: BoolOp;
  /** `type` is a part field; rows always AND */
  parts: AttributePair[];
  method: string;
  locality: string;
  countries: string[];
  states: string[];
  collected_from: string;
  collected_to: string;
  agent: string;
  /** columns to return, sent as `cols=a,b`; empty is the service's default set */
  cols: string[];
  /** The open tab: empty is the summary, `records` the records, anything else the relationship, e.g. `parasite of`. */
  tab: string;
  page: number;
};

export const EMPTY_QUERY: SearchQuery = {
  taxa: [],
  synonyms: false,
  guid_prefixes: [],
  attributes: [],
  attr_op: "and",
  parts: [],
  method: "",
  locality: "",
  countries: [],
  states: [],
  collected_from: "",
  collected_to: "",
  agent: "",
  cols: [],
  tab: "",
  page: 1,
};
