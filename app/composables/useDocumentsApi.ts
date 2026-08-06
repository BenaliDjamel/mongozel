import type {
  AggregatePreviewRequest,
  AggregatePreviewResult,
  AggregationStageInput,
  CreateIndexRequest,
  CreateIndexResult,
  DeleteDocumentRequest,
  DeleteManyRequest,
  DeleteManyResult,
  DropIndexRequest,
  DropIndexResult,
  ExportDocumentsRequest,
  FindDocumentsRequest,
  InsertDocumentRequest,
  InsertResult,
  ListIndexesRequest,
  LocateIdRequest,
  LocateIdResult,
  UpdateDocumentRequest,
  UpdateManyRequest,
  UpdateManyResult,
} from "#shared/api/types";

export interface FindQueryOptions {
  /** Shell-syntax texts; "" means "not set" and is omitted from the wire. */
  filter: string;
  project: string;
  sort: string;
}

/**
 * The document and index endpoints for the current collection context. Every
 * endpoint URL and request body lives here and only here — components express
 * intent (insertDocument(text)), this layer owns the wire. Write methods
 * refuse in read-only mode: one enforcement point behind the hidden
 * affordances.
 */
export function useDocumentsApi() {
  const { uri, db, collection } = useCollectionContext();
  const { settings } = useSettings();

  /** Target of the database-level endpoints, mirroring databaseRequestSchema. */
  function databaseTarget() {
    return {
      uri: uri.value,
      db: db.value,
    };
  }

  function target() {
    return {
      ...databaseTarget(),
      collection: collection.value,
    };
  }

  function assertWritable() {
    if (settings.value.readOnly) {
      throw new Error("Read-only mode is on — turn it off in Settings to write.");
    }
  }

  function findDocumentsBody(
    query: FindQueryOptions,
    page: { skip: number; limit: number },
  ): FindDocumentsRequest {
    return {
      ...target(),
      filter: query.filter || undefined,
      project: query.project || undefined,
      sort: query.sort || undefined,
      skip: page.skip,
      limit: page.limit,
    };
  }

  async function insertDocument(documentText: string): Promise<InsertResult> {
    assertWritable();

    return await $fetch("/api/documents/insert", {
      method: "POST",
      body: {
        ...target(),
        document: documentText,
      } satisfies InsertDocumentRequest,
    });
  }

  async function updateDocument(id: unknown, documentText: string) {
    assertWritable();

    return await $fetch("/api/documents/update", {
      method: "POST",
      body: {
        ...target(),
        id,
        document: documentText,
      } satisfies UpdateDocumentRequest,
    });
  }

  async function deleteDocument(id: unknown) {
    assertWritable();

    return await $fetch("/api/documents/delete", {
      method: "POST",
      body: { ...target(), id } satisfies DeleteDocumentRequest,
    });
  }

  async function updateMany(
    filter: string,
    updateText: string,
  ): Promise<UpdateManyResult> {
    assertWritable();

    return await $fetch("/api/documents/update-many", {
      method: "POST",
      body: {
        ...target(),
        filter: filter || undefined,
        update: updateText,
      } satisfies UpdateManyRequest,
    });
  }

  async function deleteMany(filter: string): Promise<DeleteManyResult> {
    assertWritable();

    return await $fetch("/api/documents/delete-many", {
      method: "POST",
      body: {
        ...target(),
        filter: filter || undefined,
      } satisfies DeleteManyRequest,
    });
  }

  async function exportDocuments(
    format: "json" | "csv",
    query: FindQueryOptions,
  ): Promise<string> {
    return await $fetch<string>("/api/documents/export", {
      method: "POST",
      responseType: "text",
      body: {
        ...target(),
        filter: query.filter || undefined,
        project: query.project || undefined,
        sort: query.sort || undefined,
        format,
      } satisfies ExportDocumentsRequest,
    });
  }

  function aggregatePreviewBody(
    stages: AggregationStageInput[],
    sampleSize: number,
  ): AggregatePreviewRequest {
    return { ...target(), stages, sampleSize };
  }

  async function aggregatePreview(
    body: AggregatePreviewRequest,
    signal: AbortSignal,
  ): Promise<AggregatePreviewResult> {
    return await $fetch("/api/documents/aggregate", {
      method: "POST",
      body,
      signal,
    });
  }

  /** Which collections of the current database hold a document with this
   * _id — database-wide on purpose: a reference can point anywhere. */
  async function locateObjectId(objectIdHex: string): Promise<LocateIdResult> {
    return await $fetch("/api/documents/locate-id", {
      method: "POST",
      body: {
        ...databaseTarget(),
        objectId: objectIdHex,
      } satisfies LocateIdRequest,
    });
  }

  function listIndexesBody(): ListIndexesRequest {
    return target();
  }

  async function createIndex(
    index: Omit<CreateIndexRequest, "uri" | "db" | "collection">,
  ): Promise<CreateIndexResult> {
    assertWritable();

    return await $fetch("/api/indexes/create", {
      method: "POST",
      body: { ...target(), ...index } satisfies CreateIndexRequest,
    });
  }

  async function dropIndex(name: string): Promise<DropIndexResult> {
    assertWritable();

    return await $fetch("/api/indexes/drop", {
      method: "POST",
      body: { ...target(), name } satisfies DropIndexRequest,
    });
  }

  return {
    findDocumentsBody,
    insertDocument,
    updateDocument,
    deleteDocument,
    updateMany,
    deleteMany,
    exportDocuments,
    aggregatePreviewBody,
    aggregatePreview,
    locateObjectId,
    listIndexesBody,
    createIndex,
    dropIndex,
  };
}
