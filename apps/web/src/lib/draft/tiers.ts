const TIER_LABELS = ["Headliner", "Sub-headliner", "Mid-card", "Undercard", "Opener"];

/** A tier's name, from docs/festival.md: 1 is the headliners. */
export function tierLabel(tier: number): string {
  return TIER_LABELS[tier - 1] ?? `Tier ${tier}`;
}
