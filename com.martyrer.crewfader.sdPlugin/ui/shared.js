/**
 * Color pairs for the left and right side. Each was measured to stay readable on
 * black and easy to tell apart, also with the common kinds of color blindness.
 */
const COLOR_PAIRS = [
	["Dusk", "#8593ff", "#ffae35"],
	["Beach", "#5cb8ff", "#ffe04d"],
	["Peach", "#5f9dff", "#ffc7a0"],
	["Ember", "#8fd0ff", "#ff8148"],
	["Aurora", "#a78bff", "#7df0b0"],
	["Neon", "#b590ff", "#c9ee4f"],
	["Orchid", "#ee7ce8", "#d4f25a"],
	["Sunrise", "#ff78a8", "#ffe65c"],
];

document.getElementById("shared").innerHTML = `
	<style>
		.pairs {
			display: grid;
			grid-template-columns: repeat(4, 1fr);
			gap: 6px;
		}
		.pairs button {
			height: 24px;
			padding: 0;
			border: 0;
			border-radius: 4px;
			cursor: pointer;
		}
		.pairs button[aria-pressed="true"] {
			box-shadow: 0 0 0 2px #2d2d2d, 0 0 0 4px #ffffff;
		}
		.pairs button:focus-visible {
			outline: 2px solid #ffffff;
			outline-offset: 2px;
		}
		.apps {
			display: flex;
			flex-wrap: wrap;
			gap: 4px;
			font: 9pt "Segoe UI", Arial, sans-serif;
		}
		.apps button,
		.apps select {
			box-sizing: border-box;
			border: 0;
			color: #d8d8d8;
			background: #3d3d3d;
			font: inherit;
			cursor: pointer;
		}
		.apps button {
			max-width: 100%;
			padding: 4px 8px;
			border-radius: 4px;
			color: #ffffff;
			background: #50508f;
			overflow-wrap: anywhere;
			text-align: left;
		}
		.apps button::after {
			content: "×";
			margin-left: 6px;
		}
		.apps button:hover {
			background: #6464b4;
		}
		.apps select {
			width: 100%;
			height: 30px;
			padding: 0;
		}
		.apps select:disabled {
			opacity: 0.5;
			cursor: default;
		}
		.apps :focus-visible {
			outline: 2px solid #ffffff;
		}
	</style>
	<sdpi-item label="Colors">
		<div class="pairs" role="group" aria-label="Color pairs"></div>
	</sdpi-item>
	<sdpi-item label="Left side">
		<sdpi-textfield setting="friendsLabel" global placeholder="Friends" maxlength="11"></sdpi-textfield>
	</sdpi-item>
	<sdpi-item label="Left color">
		<sdpi-color id="left-color" setting="friendsColor" global default="#8593ff"></sdpi-color>
	</sdpi-item>
	<sdpi-item label="Right side">
		<sdpi-textfield setting="contentLabel" global placeholder="Content" maxlength="11"></sdpi-textfield>
	</sdpi-item>
	<sdpi-item label="Right color">
		<sdpi-color id="right-color" setting="contentColor" global default="#ffae35"></sdpi-color>
	</sdpi-item>
	<sdpi-item label="Friends apps">
		<div class="apps" data-setting="friendsApps" role="group" aria-label="Friends apps">
			<select aria-label="Add an app" disabled><option>Loading apps…</option></select>
		</div>
	</sdpi-item>
	<sdpi-item label="Leave alone">
		<div class="apps" data-setting="leftAloneApps" role="group" aria-label="Leave alone">
			<select aria-label="Add an app" disabled><option>Loading apps…</option></select>
		</div>
	</sdpi-item>
`;

const leftColor = document.getElementById("left-color");
const rightColor = document.getElementById("right-color");

const pairButtons = COLOR_PAIRS.map(([name, left, right]) => {
	const button = document.createElement("button");
	button.type = "button";
	button.title = name;
	button.ariaLabel = name;
	button.style.background = `linear-gradient(90deg, ${left} 50%, ${right} 50%)`;
	button.addEventListener("click", () => {
		// The pickers save their value by themselves.
		leftColor.value = left;
		rightColor.value = right;
	});
	return button;
});
document.querySelector(".pairs").append(...pairButtons);

const markCurrentPair = () => {
	const [, defaultLeft, defaultRight] = COLOR_PAIRS[0];
	const current = `${leftColor.value ?? defaultLeft} ${rightColor.value ?? defaultRight}`;
	COLOR_PAIRS.forEach(([, left, right], index) => {
		pairButtons[index].ariaPressed = String(current.toLowerCase() === `${left} ${right}`);
	});
};
leftColor.addEventListener("valuechange", markCurrentPair);
rightColor.addEventListener("valuechange", markCurrentPair);
markCurrentPair();

const { streamDeckClient, useGlobalSettings } = window.SDPIComponents;

/** Every app to choose from, once the plugin has sent them. */
let apps;

const appFields = [...document.querySelectorAll(".apps")].map((element) => {
	const select = element.querySelector("select");
	const field = { element, select, chosen: undefined };
	const receive = (chosen) => {
		field.chosen = chosen ?? [];
		showApps();
	};
	// Saved without a delay, or a turn of the dial could bring back the old choice.
	const [, save] = useGlobalSettings(element.dataset.setting, receive, 0);
	field.choose = (chosen) => {
		receive(chosen);
		save(chosen);
	};
	select.addEventListener("change", () => field.choose([...field.chosen, select.value]));
	return field;
});

function showApps() {
	if (!apps || appFields.some(({ chosen }) => !chosen)) return;
	const taken = new Set(appFields.flatMap(({ chosen }) => chosen));
	const free = apps.filter(({ value }) => !taken.has(value));
	for (const { element, select, chosen, choose } of appFields) {
		const tags = chosen.map((id) => {
			const name = apps.find(({ value }) => value === id)?.label ?? id;
			const tag = document.createElement("button");
			tag.type = "button";
			tag.textContent = name;
			tag.title = `Remove ${name}`;
			tag.ariaLabel = tag.title;
			tag.addEventListener("click", () => {
				choose(chosen.filter((other) => other !== id));
				select.focus();
			});
			return tag;
		});
		for (const tag of element.querySelectorAll("button")) tag.remove();
		element.prepend(...tags);

		const hint = new Option(free.length ? "Add an app…" : "No other apps with sound", "");
		hint.disabled = true;
		hint.hidden = true;
		select.replaceChildren(hint, ...free.map(({ label, value }) => new Option(label, value)));
		select.value = "";
		select.disabled = !free.length;
	}
}

streamDeckClient.sendToPropertyInspector.subscribe(({ payload }) => {
	if (payload?.event !== "getApps") return;
	apps = payload.items;
	showApps();
});
streamDeckClient.send("sendToPlugin", { event: "getApps" });
