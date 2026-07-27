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
