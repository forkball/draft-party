// Where an artist plays, by tier: the billing a festival poster gives them (docs/festival.md).

const TIER_LABELS = ["Headliner", "Sub-headliner", "Mid-card", "Undercard", "Opener"];

/** A tier's name: 1 is the headliners. One past the list shows as its number. */
export function tierLabel(tier: number): string {
  return TIER_LABELS[tier - 1] ?? `Tier ${tier}`;
}
