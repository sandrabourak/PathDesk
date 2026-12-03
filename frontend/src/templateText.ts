export type TextRange = { start: number; end: number };
export type ContributionLocation =
  | { kind: "intact"; start: number; end: number }
  | { kind: "changed" | "deleted" };

export function trackContribution(
  before: string, after: string, location: ContributionLocation, insertedText: string,
): ContributionLocation {
  if (before === after) return location;
  if (!after && insertedText) return { kind: "deleted" };
  if (location.kind !== "intact") return location;
  if (before.slice(location.start, location.end) !== insertedText) return { kind: "changed" };

  const limit = Math.min(before.length, after.length);
  let prefix = 0;
  let suffix = 0;
  while (prefix < limit && before[prefix] === after[prefix]) prefix++;
  while (suffix < limit && before[before.length - 1 - suffix] === after[after.length - 1 - suffix]) suffix++;
  // Repeated text can make more than one minimal single edit possible.
  const kept = Math.min(limit, prefix + suffix);
  const earliest = Math.max(0, kept - suffix);
  const latest = Math.min(kept, prefix);
  const removed = before.length - kept;
  const inserted = after.length - kept;
  if (earliest >= location.end) return location;
  if (latest + removed <= location.start) {
    const shift = inserted - removed;
    const shifted = { kind: "intact" as const, start: location.start + shift, end: location.end + shift };
    if (after.slice(shifted.start, shifted.end) === insertedText) return shifted;
  }
  if (!inserted && latest <= location.start && earliest + removed >= location.end) return { kind: "deleted" };
  return { kind: "changed" };
}

export function intersects(range: TextRange, contribution: TextRange): boolean {
  return range.start < contribution.end && range.end > contribution.start;
}
