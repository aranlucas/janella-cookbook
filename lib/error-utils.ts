export function isAbortError<Value>(value: Value): boolean {
  return value instanceof Error && value.name === "AbortError";
}
