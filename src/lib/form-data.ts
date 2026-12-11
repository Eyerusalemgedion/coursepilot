// Reads FormData as plain strings. Missing fields become "" so Zod schemas
// see one consistent type; files (never expected here) are ignored.
export function formText(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export function formValues<K extends string>(formData: FormData, keys: readonly K[]): Record<K, string> {
  return Object.fromEntries(keys.map((k) => [k, formText(formData, k)])) as Record<K, string>;
}
