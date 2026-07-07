import { openDB, type IDBPDatabase } from "idb";
import type { PersistStorage, StorageValue } from "zustand/middleware";

const DB_NAME = "itr-assistant";
const STORE_NAME = "state";

let dbPromise: Promise<IDBPDatabase> | null = null;
function db(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, 1, {
      upgrade(database) {
        database.createObjectStore(STORE_NAME);
      },
    });
  }
  return dbPromise;
}

/**
 * A zustand persist storage backed by IndexedDB so the taxpayer's data stays on
 * device and survives reloads. All data is local — nothing leaves the browser.
 */
export function createIdbStorage<T>(): PersistStorage<T> {
  return {
    async getItem(name) {
      const value = await (await db()).get(STORE_NAME, name);
      return (value ?? null) as StorageValue<T> | null;
    },
    async setItem(name, value) {
      await (await db()).put(STORE_NAME, value, name);
    },
    async removeItem(name) {
      await (await db()).delete(STORE_NAME, name);
    },
  };
}
