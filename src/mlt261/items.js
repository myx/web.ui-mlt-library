// An item as it is shown and opened, the same everywhere. See README, "One item, one box".

import { el } from "./markup.js";
import { momentNode } from "./values.js";

/** The picture of each state of a step. A state that is not here is still to do. */
const STEP_ICONS = { done: "check", now: "run", failed: "warn" };

/** The one box of an item. With a `command` it is a button of a list, else it stands in a menu or in a box, to be read. */
export function itemNode({ icon: iconName, name: shownName, lines: shownLines = [], state: stateName, count: shownCount, command: commandName, argument: commandArgument, group: groupName, isPressed }) {
	return el(commandName ? "button" : "pane-block", commandName
		? { type: "button", class: "tile", "data-i": iconName, "data-arg": commandArgument, "data-group": groupName, "mlt-click": commandName, "aria-pressed": isPressed === undefined ? null : String(isPressed) }
		: { "data-i": iconName },
		el("b", null, shownName), shownLines.filter(Boolean).map((shownLine) => el("span", null, shownLine)),
		stateName ? el("i", { class: "state", "data-state": stateName }) : null, shownCount ? el("i", { class: "count" }, shownCount) : null);
}

/** One step of `ol.steps`: `{ name, state, hint, moment }`. */
export function stepNode({ name: stepName, state: givenState, hint: stepHint, moment: stepMoment }) {
	const stepState = Object.hasOwn(STEP_ICONS, givenState) ? givenState : "to-do";
	return el("li", { class: stepState, "data-i": STEP_ICONS[stepState] ?? "to-do", "aria-current": stepState === "now" && "step" },
		el("step-state", { class: `step-${stepState}` }), el("b", null, stepName), stepMoment && momentNode(stepMoment), stepHint && el("small", null, stepHint));
}

/** The entries that open an item: here, and by its address. An address is a text, or `true` where the service makes it on request. One that no tab opens is only shown, so a menu never has both. */
export const openEntries = ({ argument: itemArgument, isOpenable = false, address: itemAddress = "" }) => [
	isOpenable && { id: "open", argument: itemArgument },
	itemAddress && { id: itemAddress === true || /^https?:/iu.test(itemAddress) ? "open-tab" : "open-address", argument: itemArgument }
].filter(Boolean);
