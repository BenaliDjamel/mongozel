import type { z } from "zod";
import type { aggregatePreviewSchema, stageInputSchema } from "./schemas/aggregate";
import type { loginRequestSchema } from "./schemas/auth";
import type {
  disconnectSchema,
  testConnectionSchema,
} from "./schemas/connection";
import type { databasesRequestSchema } from "./schemas/databases";
import type {
  deleteDocumentSchema,
  deleteManySchema,
  exportDocumentsSchema,
  findDocumentsSchema,
  insertDocumentSchema,
  updateDocumentSchema,
  updateManySchema,
} from "./schemas/documents";
import type {
  createIndexSchema,
  dropIndexSchema,
  listIndexesSchema,
} from "./schemas/indexes";
import type { locateIdSchema } from "./schemas/locate-id";

// Request types are what the CLIENT sends — z.input, before defaults and
// transforms apply. The handlers see z.output; only the schemas know both.

export type LoginRequest = z.input<typeof loginRequestSchema>;

export type TestConnectionRequest = z.input<typeof testConnectionSchema>;

export type DisconnectRequest = z.input<typeof disconnectSchema>;

export type DatabasesRequest = z.input<typeof databasesRequestSchema>;

export type FindDocumentsRequest = z.input<typeof findDocumentsSchema>;

export type InsertDocumentRequest = z.input<typeof insertDocumentSchema>;

export type UpdateDocumentRequest = z.input<typeof updateDocumentSchema>;

export type DeleteDocumentRequest = z.input<typeof deleteDocumentSchema>;

export type UpdateManyRequest = z.input<typeof updateManySchema>;

export type DeleteManyRequest = z.input<typeof deleteManySchema>;

// The export endpoint answers with raw file text — JSON or CSV per `format` —
// so it has no response interface in the block below.
export type ExportDocumentsRequest = z.input<typeof exportDocumentsSchema>;

export type LocateIdRequest = z.input<typeof locateIdSchema>;

/** One pipeline stage as the client sends it: operator plus value text. */
export type AggregationStageInput = z.input<typeof stageInputSchema>;

export type AggregatePreviewRequest = z.input<typeof aggregatePreviewSchema>;

export type ListIndexesRequest = z.input<typeof listIndexesSchema>;

export type CreateIndexRequest = z.input<typeof createIndexSchema>;

export type DropIndexRequest = z.input<typeof dropIndexSchema>;

// Response shapes are plain interfaces: the wire format the handlers return.

export interface LoginResult {
  authenticated: true;
}

export interface LogoutResult {
  loggedOut: true;
}

export interface AuthSessionInfo {
  /** False when the instance runs without MONGOZEL_PASSWORD. */
  authRequired: boolean;
  authenticated: boolean;
  /** True when MONGOZEL_READONLY disables write endpoints instance-wide. */
  readOnly: boolean;
}

export interface TestConnectionResult {
  /** Server version, e.g. "7.0.5"; empty when the cluster withholds buildInfo. */
  serverVersion: string;
}

export interface DisconnectResult {
  /** False when the server held no open connection for this cluster. */
  wasConnected: boolean;
}

export interface CollectionInfo {
  name: string;
  count: number;
}

export interface DatabaseInfo {
  name: string;
  collections: CollectionInfo[];
}

export interface ClusterInfo {
  /** Server version, e.g. "7.0.5"; empty when the cluster withholds buildInfo. */
  serverVersion: string;
  databases: DatabaseInfo[];
}

export interface DocumentsPage {
  documents: Record<string, unknown>[];
  /** Documents matching the query — exact when a filter is set, the
   * collection's estimated size otherwise. Null when only the count failed
   * (views reject estimatedDocumentCount) so callers can still paginate. */
  total: number | null;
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

export interface UpdateManyResult {
  matchedCount: number;
  modifiedCount: number;
}

export interface DeleteManyResult {
  deletedCount: number;
}

export interface AggregatePreviewResult {
  documents: Record<string, unknown>[];
}

export interface LocateIdResult {
  /** Collections in the database holding a document with the given _id. */
  collections: string[];
}

export interface IndexKeyPart {
  field: string;
  /** 1 / -1 for sorted parts; "text", "2dsphere", "hashed", … otherwise. */
  value: number | string;
}

export interface IndexUsage {
  /** Operations that used the index since the counter last reset. */
  operations: number;
  /** When the counter last reset, as an ISO timestamp. */
  since?: string;
}

export interface IndexInfo {
  name: string;
  keyParts: IndexKeyPart[];
  unique: boolean;
  sparse: boolean;
  hidden: boolean;
  /** TTL indexes only: seconds after which documents expire. */
  expireAfterSeconds?: number;
  /** Partial indexes only: the filter, as relaxed-EJSON text. */
  partialFilterText?: string;
  /** On-disk size; missing when the server withholds storage stats. */
  sizeBytes?: number;
  /** Missing when $indexStats is unavailable (permissions, views). */
  usage?: IndexUsage;
}

export interface CreateIndexResult {
  /** The created index's name — derived from the fields unless customized. */
  name: string;
}

export interface DropIndexResult {
  dropped: true;
}
