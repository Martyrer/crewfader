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
		<sdpi-checkbox-list setting="friendsApps" global datasource="getApps" loading="Loading apps…"></sdpi-checkbox-list>
	</sdpi-item>
	<sdpi-item label="Leave alone">
		<sdpi-checkbox-list setting="leftAloneApps" global datasource="getApps" loading="Loading apps…"></sdpi-checkbox-list>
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
