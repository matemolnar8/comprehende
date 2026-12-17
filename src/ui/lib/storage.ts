import { useSyncExternalStore } from "react";

export function readKey(store: Storage, key: string): string | null {
  try {
    return store.getItem(key);
  } catch {
    return null;
  }
}

export function writeKey(store: Storage, key: string, value: string): void {
  try {
    store.setItem(key, value);
  } catch {
    // quota / private mode
  }
}

export function removeKey(store: Storage, key: string): void {
  try {
    store.removeItem(key);
  } catch {
    // private mode
  }
}

export type PersistedStore<T> = {
  get: () => T;
  set: (next: T) => void;
  use: () => T;
};

/** Module-level reactive store backed by localStorage. */
export function persistedStore<T>(
  key: string,
  parse: (raw: string | null) => T,
  serialize: (value: T) => string = String,
): PersistedStore<T> {
  const listeners = new Set<() => void>();
  let initialized = false;
  let value: T;
  const get = (): T => {
    if (!initialized) {
      value = parse(readKey(localStorage, key));
      initialized = true;
    }
    return value;
  };
  const set = (next: T): void => {
    value = next;
    initialized = true;
    writeKey(localStorage, key, serialize(next));
    for (const listener of listeners) listener();
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  return { get, set, use: () => useSyncExternalStore(subscribe, get) };
}
