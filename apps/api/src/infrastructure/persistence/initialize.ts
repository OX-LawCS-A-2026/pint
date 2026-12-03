// Coalesce concurrent initialization, cache success, and allow retries after failure.
export function initializer<T>(create: (name: string) => Promise<T>) {
  const pending = new Map<string, Promise<T>>();
  return (name: string): Promise<T> => {
    let result = pending.get(name);
    if (!result) {
      result = create(name).catch((error: unknown) => {
        pending.delete(name);
        throw error;
      });
      pending.set(name, result);
    }
    return result;
  };
}
export function isMissing(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (("statusCode" in error && error.statusCode === 404) ||
      ("code" in error && error.code === 404))
  );
}
