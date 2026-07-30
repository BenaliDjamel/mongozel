import type { z } from "zod";
import type { aggregatePreviewSchema, stageInputSchema } from "./schemas/aggregate";
import type { loginRequestSchema } from "./schemas/auth";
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

// Request types are what the CLIENT sends — z.input, before defaults and
// transforms apply. The handlers see z.output; only the schemas know both.

export type LoginRequest = z.input<typeof loginRequestSchema>;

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

/** One pipeline stage as the client sends it: operator plus value text. */
export type AggregationStageInput = z.input<typeof stageInputSchema>;

export type AggregatePreviewRequest = z.input<typeof aggregatePreviewSchema>;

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
