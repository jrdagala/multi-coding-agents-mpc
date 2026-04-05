/**
 * Shared serialization helpers used across all handler modules.
 */

/**
 * Safely parse a JSON string. Returns the value unchanged if it is not a
 * string or if the string is not valid JSON.
 */
export function safeJsonParse(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

/**
 * Serialize a value to a JSON string. If the value is already a string it is
 * returned as-is (SQLite text columns store plain strings directly).
 */
export function serialize(value: unknown): string {
  if (typeof value === "string") return value;
  return JSON.stringify(value);
}
