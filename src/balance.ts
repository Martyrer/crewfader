export type Side = "friends" | "content";

export type Balance = {
	/** How far the balance leans to content, from 0 (friends only) to 100 (content only). */
	share: number;
	muted: Record<Side, boolean>;
};

export const CENTER = 50;

/** Moves the balance. It always stops at the center first, so the middle is easy to find by feel. */
export function turn(balance: Balance, change: number): Balance {
	const share = Math.min(100, Math.max(0, balance.share + change));
	const crossesCenter = (balance.share - CENTER) * (share - CENTER) < 0;
	return { ...balance, share: crossesCenter ? CENTER : share };
}

export function center(balance: Balance): Balance {
	return { ...balance, share: CENTER };
}

export function toggleMute(balance: Balance, side: Side): Balance {
	return { ...balance, muted: { ...balance.muted, [side]: !balance.muted[side] } };
}

/** The number shown for a side. Both sides always add up to 100. */
export function shareOf(balance: Balance, side: Side): number {
	return side === "content" ? balance.share : 100 - balance.share;
}

/**
 * How loud a side plays, from 0 (silent) to 1 (the level the user set).
 * Only the side that loses is lowered. Squaring makes the change sound even
 * across the whole turn, since hearing is not linear.
 */
export function levelOf(balance: Balance, side: Side): number {
	if (balance.muted[side]) return 0;
	return Math.min(1, shareOf(balance, side) / CENTER) ** 2;
}
