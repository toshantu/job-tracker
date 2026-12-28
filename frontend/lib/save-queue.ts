// Two requests that are sent right after each other can arrive in either order, and then the older one would
// win. So saves that belong together wait for each other, in the order they were made.
export function createSaveQueue() {
  const last = new Map<number, Promise<unknown>>();

  // "save" must not reject, which is true for everything in applications-api.ts.
  return function inOrder<T>(id: number, save: () => Promise<T>): Promise<T> {
    const result = (last.get(id) ?? Promise.resolve()).then(save);
    last.set(id, result);
    return result;
  };
}
