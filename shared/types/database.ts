/**
 * Base of every document API request: the connection string and the target
 * collection. Sent as a POST body — the URI may carry credentials, which
 * must not end up in URLs.
 */
export interface CollectionRequest {
  uri: string;
  db: string;
  collection: string;
}

export interface FindDocumentsRequest extends CollectionRequest {
  /** Shell-syntax filter; omitted means "match all documents". */
  filter?: string;
  /** Shell-syntax projection; omitted means all fields. */
  project?: string;
  /** Shell-syntax sort; omitted means natural order. */
  sort?: string;
  skip: number;
  limit: number;
}

export interface InsertDocumentRequest extends CollectionRequest {
  /** Shell-syntax text of the document to insert. */
  document: string;
}

export interface UpdateDocumentRequest extends CollectionRequest {
  /** Relaxed-EJSON `_id` of the document, exactly as find returned it. */
  id: unknown;
  /** Shell-syntax text of the replacement document. */
  document: string;
}

export interface DeleteDocumentRequest extends CollectionRequest {
  /** Relaxed-EJSON `_id` of the document, exactly as find returned it. */
  id: unknown;
}

export interface UpdateManyRequest extends CollectionRequest {
  /** Shell-syntax filter; omitted means "all documents". */
  filter?: string;
  /** Shell-syntax update document using atomic operators ($set, ...). */
  update: string;
}

export interface UpdateManyResult {
  matchedCount: number;
  modifiedCount: number;
}

export interface DeleteManyRequest extends CollectionRequest {
  /** Shell-syntax filter; omitted means "all documents". */
  filter?: string;
}

export interface DeleteManyResult {
  deletedCount: number;
}

/** Response is the raw file text, typed by the format. */
export interface ExportDocumentsRequest extends CollectionRequest {
  /** Shell-syntax find options, as the query bar sends them. */
  filter?: string;
  project?: string;
  sort?: string;
  format: "json" | "csv";
}

/** One pipeline stage as the client sends it: operator plus value text. */
export interface AggregationStageInput {
  /** Stage operator name, e.g. "$match". */
  operator: string;
  /** Shell-syntax text of the operator's value. */
  text: string;
}

export interface AggregatePreviewRequest extends CollectionRequest {
  /** The enabled, parseable stages forming the pipeline prefix to preview. */
  stages: AggregationStageInput[];
  /** How many documents to sample; the server clamps it. */
  sampleSize?: number;
}

export interface AggregatePreviewResult {
  documents: Record<string, unknown>[];
}

export interface CollectionInfo {
  name: string;
  count: number;
}

export interface DatabaseInfo {
  name: string;
  collections: CollectionInfo[];
}

export interface DocumentsPage {
  documents: Record<string, unknown>[];
  /** Estimated size of the whole collection, not of this page. */
  total: number;
}

export interface InsertResult {
  /** String form of the new document's _id. */
  insertedId: string;
}

export interface UpdateResult {
  updated: true;
}

export interface DeleteResult {
  deleted: true;
}
