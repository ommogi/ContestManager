const normalize = (value: string) => value.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");

/** Case and accent insensitive: every word of the query has to appear somewhere. */
export function matches(query: string, ...fields: (string | null | undefined)[]): boolean {
  const haystack = normalize(fields.filter(Boolean).join(" "));
  return normalize(query).split(/\s+/).every((word) => haystack.includes(word));
}
