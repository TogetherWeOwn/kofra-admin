// Cost page helpers. Pure functions.

export interface DayCost {
	usd: number;
	by_product: Partial<Record<string, number>>;
}

/**
 * Whether the days can be stacked by product: every day has a breakdown whose
 * parts add up to its total, to the cent. Otherwise totals are shown, so no
 * day is understated.
 */
export function stackable(days: DayCost[]): boolean {
	return (
		days.length > 0 &&
		days.every(
			(d) =>
				Math.abs(Object.values(d.by_product).reduce<number>((s, v) => s + (v ?? 0), 0) - d.usd) <
				0.01
		)
	);
}
