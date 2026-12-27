/** Ships with Windows. Stream Deck reads a single name here, not a list with fallbacks. */
const FONT = "Bahnschrift";
/** What a color fades into. Dark instead of see-through, so it works on any wallpaper. */
const FADED = "#242630";
export const MUTED_COLOR = "#7c808d";

type Text = {
	x: number;
	y: number;
	size: number;
	color: string;
	anchor?: "start" | "middle" | "end";
	/** Draws a dark edge, so the text stays readable on any wallpaper. */
	outline?: boolean;
};

export function text(value: string, style: Text): string {
	const { x, y, size, color, anchor = "middle", outline } = style;
	const shape = `x="${x}" y="${y}" font-family="${FONT}" font-size="${size}" font-weight="600" text-anchor="${anchor}"`;
	const content = escape(value);
	const edge = outline
		? `<text ${shape} fill="none" stroke="#000000" stroke-width="3" stroke-linejoin="round" opacity="0.6">${content}</text>`
		: "";
	return `${edge}<text ${shape} fill="${color}">${content}</text>`;
}

export function bar(
	centerX: number,
	top: number,
	width: number,
	height: number,
	color: string,
	opacity = 1,
): string {
	const x = round(centerX - width / 2);
	return `<rect x="${x}" y="${round(top)}" width="${width}" height="${round(height)}" rx="${width / 2}" fill="${color}" opacity="${round(opacity)}"/>`;
}

/** A 26 × 24 speaker, crossed out when `off`. */
export function speaker(x: number, y: number, scale: number, color: string, off: boolean): string {
	const waves = off ? "M17 8l7 8M24 8l-7 8" : "M17 9a4 4 0 0 1 0 6M20.500 5.500a9 9 0 0 1 0 13";
	return `<g transform="translate(${x} ${y}) scale(${scale})" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M1 8h5l6-5v18l-6-5H1z" fill="${color}"/><path d="${waves}"/></g>`;
}

export function document(width: number, height: number, ...parts: string[]): string {
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${parts.join("")}</svg>`;
}

export function toDataUrl(svg: string): string {
	return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

/** Fades a color, from 0 (gone dark) to 1 (full color). */
export function fade(color: string, strength: number): string {
	return mix(FADED, color, strength);
}

/** A color between two others, from 0 (the first) to 1 (the second). */
export function mix(from: string, to: string, amount: number): string {
	const channels = [1, 3, 5].map((start) => {
		const [first, second] = [from, to].map((color) =>
			Number.parseInt(color.slice(start, start + 2), 16),
		) as [number, number];
		return Math.round(first + (second - first) * amount)
			.toString(16)
			.padStart(2, "0");
	});
	return `#${channels.join("")}`;
}

export function shorten(label: string, length: number): string {
	// By character, so an emoji is never cut in half.
	const characters = [...label];
	return characters.length > length ? `${characters.slice(0, length - 1).join("")}…` : label;
}

function round(value: number): number {
	return Math.round(value * 100) / 100;
}

function escape(value: string): string {
	return value.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
}
