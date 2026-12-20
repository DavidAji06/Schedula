import { beforeEach, vi } from "vitest";

// Minimal in-memory localStorage for the Node test environment.
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
};
globalThis.window = globalThis.window ?? { dispatchEvent: () => true };

beforeEach(() => {
  store.clear();
  vi.restoreAllMocks();
});
