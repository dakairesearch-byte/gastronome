/**
 * Helpers for PostgREST `.or()` filters.
 *
 * `.or()` takes a raw filter string in which commas, parentheses and dots are
 * syntax. An unquoted user value such as `Joe's Pizza, NYC` makes the whole
 * request fail to parse, so every value placed in one must be quoted.
 */

/** Quote a value for `.or()`, dropping ilike wildcards the user typed. */
export function orValue(value: string): string {
  return value.replace(/[%_*\\"]/g, '')
}

/** `column` equals any of `values`, ignoring case. */
export function ilikeAny(column: string, values: string[]): string {
  return values.map((v) => `${column}.ilike."${orValue(v)}"`).join(',')
}

/** Any of `columns` contains `term`, ignoring case. */
export function containsAny(columns: string[], term: string): string {
  return columns.map((c) => `${c}.ilike."%${orValue(term)}%"`).join(',')
}
