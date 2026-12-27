/** Elgato asks plugins to update a key or touch strip at most 10 times a second. */
export const REDRAW_INTERVAL = 100;

/**
 * Runs `task` at once, then at most every `interval` ms, ending with the latest state.
 * A waiting call does not keep the plugin alive: stopping must restore volumes right away.
 */
export function throttle(task: () => void, interval: number): () => void {
	let timer: ReturnType<typeof setTimeout> | undefined;
	let waiting = false;

	const run = () => {
		waiting = false;
		timer = setTimeout(() => {
			timer = undefined;
			if (waiting) run();
		}, interval);
		timer.unref();
		task();
	};

	return () => {
		if (timer) waiting = true;
		else run();
	};
}
