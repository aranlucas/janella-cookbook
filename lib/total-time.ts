interface PartTimes {
  readonly prepTime?: number | null;
  readonly cookTime?: number | null;
}

interface RecipeTimes extends PartTimes {
  readonly totalTime?: number | null;
}

const handsOn = ({ prepTime, cookTime }: PartTimes) => (prepTime ?? 0) + (cookTime ?? 0);

/**
 * The total after the prep or cook time changes. A total that only added them up follows them. A
 * longer one also counts resting or chilling, so it stays, but never ends up below its parts.
 */
export function carryTotalTime(before: RecipeTimes, after: PartTimes): number | null {
  const sum = handsOn(after);
  const total = before.totalTime ?? 0;

  if (total > 0 && sum === handsOn(before)) {
    return total;
  }

  return (total > handsOn(before) ? Math.max(total, sum) : sum) || null;
}
