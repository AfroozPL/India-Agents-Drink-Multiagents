import { fileStore } from './file';
import type { RunStore } from './types';

export * from './types';

/**
 * The one place a different backend would be wired in.
 *
 * A deployed, multi-user Aarambh Studio would want Postgres or Supabase here.
 * Every caller talks to the `RunStore` interface, so that change touches this
 * function and nothing else — which is the entire argument for the adapter
 * pattern, made concrete in eight lines.
 */
export function getStore(): RunStore {
  return fileStore;
}
