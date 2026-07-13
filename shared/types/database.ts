export interface CollectionInfo {
  name: string;
  count: number;
}

export interface DatabaseInfo {
  name: string;
  collections: CollectionInfo[];
}
