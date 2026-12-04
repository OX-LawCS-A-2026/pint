export interface Document {
  id: string;
}
export interface DocumentCollection<T extends Document> {
  create(document: T): Promise<void>;
  get(id: string): Promise<T | undefined>;
  /** Replace an existing document; false means it was missing. */
  update(id: string, document: T): Promise<boolean>;
  delete(id: string): Promise<void>;
}
export interface DocumentDatabase {
  createOrGetContainer<T extends Document>(
    name: string,
  ): Promise<DocumentCollection<T>>;
}
export interface NoSqlStorage {
  createOrGetDatabase(): Promise<DocumentDatabase>;
}
export interface KeyValueTable {
  set(partitionKey: string, rowKey: string, value: string): Promise<void>;
  get(partitionKey: string, rowKey: string): Promise<string | undefined>;
  delete(partitionKey: string, rowKey: string): Promise<void>;
}
export interface KeyValueStorage {
  createOrGetTable(name: string): Promise<KeyValueTable>;
}
export interface StoredObject {
  bytes: Uint8Array;
  contentType: string;
}
export interface ObjectContainer {
  put(key: string, object: StoredObject): Promise<void>;
  get(key: string): Promise<StoredObject | undefined>;
  delete(key: string): Promise<void>;
}
export interface ObjectStorage {
  createOrGetContainer(name: string): Promise<ObjectContainer>;
}

/** Implemented by infrastructure; application components use the facade instead. */
export interface PersistenceAdapters {
  nosql: NoSqlStorage;
  kv: KeyValueStorage;
  objects: ObjectStorage;
}
