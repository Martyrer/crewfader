import { expect, test } from "bun:test";

import { throttle } from "../src/throttle";

test("runs at once, then once more with the latest state", async () => {
	const seen: number[] = [];
	let value = 1;
	const update = throttle(() => seen.push(value), 20);
	update();
	for (value = 2; value < 5; value++) update();
	expect(seen).toEqual([1]);
	await Bun.sleep(70);
	expect(seen).toEqual([1, 5]);
});
