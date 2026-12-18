"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { api } from "@/lib/api";

type Path = `/api/${string}`;
type Entry = { data?: unknown; error?: Error; loading: boolean };

const EMPTY: Entry = { loading: true };
const cache = new Map<string, Entry>();
const inFlight = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();
/** Bumped when the cache is emptied, so that late answers are not stored for the next account. */
let generation = 0;

const notify = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

function write(path: string, entry: Entry) {
  cache.set(path, entry);
  notify();
}

/** Asks the API again for a path. Screens showing it keep the old data meanwhile. */
export function revalidate(path: Path): Promise<void> {
  const running = inFlight.get(path);
  if (running) return running;

  const started = generation;
  const previous = cache.get(path);
  if (previous && !previous.loading) write(path, { ...previous, loading: true });

  const request = api<unknown>(path)
    .then(
      (data) => {
        if (started === generation) write(path, { data, loading: false });
      },
      (error: Error) => {
        if (started === generation) write(path, { data: cache.get(path)?.data, error, loading: false });
      },
    )
    .finally(() => {
      if (inFlight.get(path) === request) inFlight.delete(path);
    });
  inFlight.set(path, request);
  return request;
}

/** Changes what is shown for a path without asking the API, e.g. after deleting a row. */
export function mutate<T>(path: Path, update: (data: T) => T) {
  const entry = cache.get(path);
  if (entry?.data !== undefined) write(path, { ...entry, data: update(entry.data as T) });
}

/** Forgets everything. Called when the account changes: nobody sees the previous one's data. */
export function clearApiCache() {
  generation += 1;
  cache.clear();
  inFlight.clear();
  notify();
}

/** Data of one of our own GET endpoints, shared between components. Pass null to wait. */
export function useApi<T>(path: Path | null) {
  const entry = useSyncExternalStore(
    subscribe,
    () => (path ? (cache.get(path) ?? EMPTY) : EMPTY),
    () => EMPTY,
  );

  useEffect(() => {
    if (path) void revalidate(path);
  }, [path]);

  const reload = useCallback(() => (path ? revalidate(path) : Promise.resolve()), [path]);
  return { data: entry.data as T | undefined, error: entry.error, loading: entry.loading, reload };
}
