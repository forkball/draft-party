/**
 * `list` with `value` added if it wasn't there, or removed if it was. New values
 * go last, or, given `order`, every value keeps its place in `order`.
 */
export function toggled<T>(list: readonly T[], value: T, order?: readonly T[]): T[] {
  const on = list.includes(value);
  if (order) return order.filter((v) => (v === value ? !on : list.includes(v)));
  return on ? list.filter((v) => v !== value) : [...list, value];
}
