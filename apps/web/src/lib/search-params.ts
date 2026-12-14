type SearchParam = string | string[] | undefined;

/** Next.js passes an array when a parameter repeats, so this takes the first. */
export type PageSearchParams<Key extends string> = Promise<
  Partial<Record<Key, SearchParam>>
>;

export function getParam(value: SearchParam) {
  return Array.isArray(value) ? value[0] : value;
}
