// Draws a sample of every decoration, by the rows of the table in the epic of the library, for a person who compares a style by eye.

import { FindBox, MenuStack, stepNode, TalkView, TreeList, buttonNode, el, itemNode } from "../../src/mlt261/index.js";

const headNode = (titleText) => el("screen-head", null, el("header-logo"), el("header-body", null, titleText), el("header-side", null, buttonNode("refresh"), buttonNode("menu")));
const screenNode = (screenClass, ...bodyNodes) => el("screen", { class: screenClass }, headNode(screenClass || "Lamps"), el("screen-body", null, bodyNodes));
const stateNode = (stateName, iconName) => screenNode(stateName, el("view-image", { "data-i": iconName }), el("view-text", { class: stateName }));
const paneNode = (...menuList) => {
	const bodyNode = el("context-body");
	new MenuStack(bodyNode).show(() => menuList);
	return el("context-screen", { class: "-lt-open" }, bodyNode);
};
const menuEntries = [[{ id: "add", icon: "add", label: "Add" }, { id: "retry", icon: "retry", label: "Restart", refusal: "Someone else uses it" }], [{ id: "remove", icon: "remove", label: "Remove", isDanger: true, isAsking: true }]];
const tileNode = (itemName, itemData) => itemNode({ icon: "info", name: itemName, lines: ["In the hall"], command: "show", ...itemData });
const boxNode = (boxKind) => el("modal-screen", { "data-kind": boxKind }, el("modal-head", null, el("header-body", null, boxKind ?? "a plain box"), el("header-side", null, buttonNode("close"))),
	el("modal-body", null, el("view-image", { "data-i": "warn" }), el("view-text", null, "Some words of the box."), el("view-commands", null, buttonNode("cancel"), Object.assign(buttonNode("ok"), { className: "button-ok main" }))));
const fieldNode = (labelText, fieldInput) => el("form-row", null, el("label", null, labelText), fieldInput);

const SAMPLES = [
	["The pane of the menus, each with its head", () => paneNode({ id: "top", label: "Lamps", icon: "menu", blocks: menuEntries.slice(0, 1) }, { id: "lamp", label: "Hall", icon: "info", blocks: menuEntries })],
	["The head of an opened thing", () => screenNode("session", el("p", null, "The stripes lean the other way."))],
	["The head and the body of a screen", () => screenNode("", el("p", null, "A shadow falls on the body, and a dark edge stands beside the pane."))],
	["The box of an item, a chosen one, one with no name", () => screenNode("", el("index-list", null, tileNode("Hall", { state: "running", count: 3 }), tileNode("Kitchen", { isPressed: true }), tileNode("")))],
	["Things inside one another", () => {
		const treeNode = el("tree-list");
		new TreeList(treeNode, { label: "House", openIds: new Set(["hall", "shelf"]) }).show([{ id: "hall", icon: "info", name: "Hall", count: 2, entries: [{ id: "lamp", icon: "info", name: "Lamp", lines: ["In the hall"], state: "running", command: "show", isPressed: true }, { id: "shelf", icon: "info", name: "Shelf", entries: [{ id: "book", icon: "info", name: "Book" }] }] }, { id: "yard", icon: "info", name: "Yard", command: "show", hasEntries: true }]);
		return screenNode("", treeNode);
	}],
	["A search, and what it found", () => {
		const fieldNode = el("search-field", { "data-i": "search" }, el("input", { type: "search" })), listNode = el("index-list");
		new FindBox(fieldNode, listNode, { label: "Find", groups: [
			{ id: "rooms", label: "Rooms", icon: "open", find: () => [{ id: 1, name: "Hall", icon: "info", lines: ["Two lamps"], command: "pick" }, { id: 2, name: "Small hall", icon: "info", command: "pick" }] },
			{ id: "papers", label: "Papers", isRemote: true, find: () => Promise.reject(new Error("No answer")) }
		] }).find("hall");
		return el("screen", null, el("screen-head", null, el("header-body", null, fieldNode)), el("screen-body", null, listNode));
	}],
	["Steps, and states with and without words", () => screenNode("", el("ol", { class: "steps" }, [{ name: "Read the plan", state: "done", moment: "2026-12-29T10:00:00Z" }, { name: "Write the files", state: "now", hint: "Two are left" }, { name: "Check them", state: "failed", hint: "No answer" }, { name: "Send them" }].map(stepNode)),
		el("p", null, ["running", "waiting", "failed", "idle"].map((stateName) => el("i", { class: "state", "data-state": stateName }))))],
	["What was said, and a line to write in", () => {
		const talkNode = el("talk-view");
		new TalkView(talkNode, { label: "House", onSend: () => Promise.reject(new Error("No connection")) }).show([{ id: 1, writer: "Ann", moment: "2026-12-29T10:00:00Z", text: "Is the lamp of the hall on?" }, { id: 2, writer: "Bob", moment: "2026-12-29T10:01:00Z", text: "It is. I left it on for the guests, who come late.", isOwn: true }]);
		return screenNode("", talkNode);
	}],
	["Commands: plain, main, chosen, harmful, refused", () => screenNode("", el("view-commands", null, buttonNode("add"), Object.assign(buttonNode("ok"), { className: "button-ok main" }), buttonNode("copy", null, { look: "command", isPressed: true }), Object.assign(buttonNode("remove"), { className: "button-remove danger" }), Object.assign(buttonNode("retry"), { ariaDisabled: "true" })))],
	...[undefined, "info", "success", "alert", "error", "danger"].map((boxKind) => [`A box: ${boxKind ?? "plain"}`, () => boxNode(boxKind)]),
	["Fields in a box", () => el("modal-screen", null, el("modal-head", null, el("header-body", null, "Fields")), el("modal-body", null, fieldNode("Name", el("input", { type: "text", value: "Hall" })), fieldNode("Kind", el("select", null, el("option", null, "Lamp"))), fieldNode("Wrong", el("input", { type: "text", "aria-invalid": "true" }))))],
	["The search field in a head", () => el("screen", null, el("screen-head", null, el("header-body", null, el("search-field", { "data-i": "search" }, el("input", { type: "search", value: "hall" })))), el("screen-body"))],
	["The head of a list, and the strip of lists", () => screenNode("", el("index-menu", null, buttonNode("show-more", null, { isPressed: true }), buttonNode("open")), el("index-header", null, "In the house"), el("index-list", null, tileNode("Hall")))],
	["A thin bar that scrolls", () => screenNode("", el("div", { class: "-ui-scrollable", style: { "block-size": "9rem" } }, Array.from({ length: 20 }, (emptySlot, lineIndex) => el("p", null, `Line ${lineIndex + 1}`))))],
	["Before the script runs", () => stateNode("loading", "connect")],
	["Connecting", () => stateNode("connecting", "connect")],
	["Offline", () => stateNode("offline", "offline")],
	["Error", () => stateNode("error", "warn")],
	["Unknown", () => stateNode("unknown", "question")],
	["Obsolete", () => stateNode("obsolete", "retry")],
	["Two ways to sign in, and the button of a provider", () => screenNode("", el("view-commands", null, buttonNode("sign-in")), el("or-line", null, el("b")), el("view-commands", null, el("button", { class: "provider", "data-i": "key", "aria-disabled": "true" }, "Not ready"), el("button", { class: "provider", "data-i": "key" }, "Ready")))],
	["The page of another address, still awaited", () => screenNode("", el("view-frame", { "data-i": "connect", "aria-busy": "true" }, el("iframe", { title: "sample" })))]
];

const [styleChoice, schemeChoice] = ["styleChoice", "schemeChoice"].map((choiceId) => document.getElementById(choiceId));
styleChoice.append(...(await (await fetch("../../styles/styles.list")).text()).trim().split("\n").map((listLine) => el("option", null, listLine.split(" ")[0])));
styleChoice.addEventListener("change", () => { document.getElementById("look").setAttribute("href", `../../src/mlt261-styles/mlt-style-${styleChoice.value}.css`); });
schemeChoice.addEventListener("change", () => { document.documentElement.style.colorScheme = schemeChoice.value; });
document.documentElement.style.colorScheme = "light";
document.querySelector("main").append(...SAMPLES.map(([sampleName, drawSample]) => el("figure", null, el("figcaption", null, sampleName), el("plane", null, drawSample()))));
