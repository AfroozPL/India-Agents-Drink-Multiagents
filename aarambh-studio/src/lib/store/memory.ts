import type { RunRecord, RunStore } from './types';

/**
 * IN-MEMORY STORE — for tests only.
 *
 * Never select this on the day. It does not survive a page refresh, which is
 * the single most likely thing to happen to a browser sitting on a projector
 * for forty-five minutes.
 */
export function createMemoryStore(): RunStore {
  const runs = new Map<string, RunRecord>();
  const clone = (r: RunRecord) => JSON.parse(JSON.stringify(r)) as RunRecord;

  return {
    async create(run) {
      runs.set(run.id, clone(run));
    },
    async get(id) {
      const r = runs.get(id);
      return r ? clone(r) : null;
    },
    async save(run) {
      runs.set(run.id, clone(run));
    },
    async list() {
      return [...runs.values()]
        .map((r) => ({ id: r.id, city: r.city, createdAt: r.createdAt, status: r.status }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
  };
}
