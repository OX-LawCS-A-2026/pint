export class DomainError extends Error {
  constructor(
    public readonly code: "invalid_input" | "not_found",
    message: string,
  ) {
    super(message);
  }
}
export function validKey(key: unknown): string {
  if (typeof key !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(key))
    throw new DomainError(
      "invalid_input",
      "Keys must contain 1–100 letters, numbers, underscores or hyphens.",
    );
  return key;
}
export function validText(value: unknown, max: number): string {
  if (typeof value !== "string" || !value.trim() || value.length > max)
    throw new DomainError(
      "invalid_input",
      `Provide a non-empty string up to ${max} characters.`,
    );
  return value;
}
