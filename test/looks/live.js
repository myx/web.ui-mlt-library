// A plane that lives, for a person who looks at motion: its pane lies over the page or stands beside it, and its boxes open and close.
// The address takes `style=<name>`, `scheme=<light or dark>`, and `moving` for motion also where the system asks for less.

import { ItemCalendar, MenuStack, Plane, ScreenFullView, ScreenModal, TemplateSet, buttonNode, clearNode, el, itemNode, syncList, testerMenu } from "../../src/mlt261/index.js";
import { basicDialogs } from "../../src/mlt261-forms/index.js";

const askedLook = new URLSearchParams(location.search);
document.documentElement.style.colorScheme = askedLook.get("scheme") ?? "";
await new Promise((loadDone, loadFailed) => document.head.append(el("link", { rel: "stylesheet", href: `../../src/mlt261-styles/mlt-style-${askedLook.get("style") ?? "baseline"}.css`, onload: loadDone, onerror: loadFailed })));

const liftMedia = (ruleList) => {
	for (const oneRule of ruleList) {
		if (oneRule.media?.mediaText === "(prefers-reduced-motion: no-preference)") {
			oneRule.media.mediaText = "all";
		}
		oneRule.cssRules && liftMedia(oneRule.cssRules);
	}
};
if (askedLook.has("moving")) {
	[...document.styleSheets].forEach((styleSheet) => liftMedia(styleSheet.cssRules));
}

const planeTemplates = new TemplateSet();
planeTemplates.adopt(new DOMParser().parseFromString(await (await fetch("../../src/mlt261/mlt-templates.html")).text(), "text/html"));
planeTemplates.adopt(document);
class LampScreen extends ScreenFullView {
	screen = planeTemplates.get("screen-lamps");

	get name() {
		return "lamps";
	}
}
const lampScreen = new LampScreen();
lampScreen.screen.querySelector("header-side").append(buttonNode("menu", "menu"));
lampScreen.screen.querySelector("search-field").append(clearNode(lampScreen.screen.querySelector("search-field > input")));
lampScreen.screen.querySelector("screen-body").append(el("view-commands", null, buttonNode("menu", "menu", { look: "command" }), buttonNode("retry", "box", { look: "command" }), buttonNode("add", "form", { look: "command" })));
const lampNames = ["Hall", "Kitchen", "Hall of the guests", "Yard"];
const drawLamps = (findText) => syncList(lampScreen.screen.querySelector("index-list"), ["", ...lampNames.filter((lampName) => lampName.toLowerCase().includes(findText.toLowerCase()))], { key: (lampName) => lampName, build: (lampName) => lampName ? itemNode({ icon: "person", name: lampName, lines: [{ icon: "group", text: "Ground floor" }], command: "pick", argument: lampName }) : el("index-header", null, el("span", null, "Lamps"), buttonNode("add", "form")) });
drawLamps("");

const livePlane = new Plane(document.querySelector("plane"), { templates: planeTemplates, contextTemplate: "context-pane", contextOver: "narrow" });
const lampOwners = ["Ada Hall", "Adam Yard", "Bob Stone", "Carla Stone"].map((ownerName) => ({ id: ownerName, name: ownerName, hint: "Garden" }));
livePlane.addDialogs(basicDialogs({ find: (fieldData, findText) => new Promise((foundOwners) => setTimeout(() => foundOwners({ rows: lampOwners.filter(({ name: ownerName }) => ownerName.toLowerCase().includes(findText.toLowerCase())), hasMore: findText.length < 4 }), 600)) }));
livePlane.enter(lampScreen);
// each night a copy, each half hour of today a sync, and one that failed
new ItemCalendar(lampScreen.screen.querySelector("screen-body"), { label: "Routines", zone: "Asia/Tokyo", readEntries: async ({ from: spanStart, until: spanEnd }) => {
	const startSecond = Date.parse(spanStart) / 1000, dayCount = Math.round((Date.parse(spanEnd) / 1000 - startSecond) / 86400), nowSecond = Date.now() / 1000;
	return [
		...Array.from({ length: dayCount }, (emptySlot, dayIndex) => ({ id: `night-${dayIndex}`, kind: "night", moment: startSecond + dayIndex * 86400 + 7200, until: startSecond + dayIndex * 86400 + 12600, name: "Nightly copy", icon: "copy", command: "box" })),
		...Array.from({ length: 48 }, (emptySlot, slotIndex) => ({ id: `sync-${slotIndex}`, kind: "sync", moment: startSecond + (Math.floor((nowSecond - startSecond) / 86400) * 48 + slotIndex) * 1800, name: "Sync", icon: "retry", command: "box" })),
		{ id: "bad", kind: "sync", moment: nowSecond - 3000, name: "Sync by hand", icon: "warn", state: "failed", command: "box" }
	];
} }).open();
livePlane.contextBody.replaceChildren();
const readTester = askedLook.has("tester") && testerMenu(livePlane, { dialogs: { "confirm-word": { word: "hall" }, "ask-value": { fields: [{ name: "name", kind: "text", label: "Name" }] } }, drawPage: () => livePlane.enter(lampScreen) });
new MenuStack(livePlane.contextBody).show(() => [readTester && readTester(), { id: "lamp", label: "Hall", icon: "info", blocks: [[{ id: "add", icon: "add", label: "Add" }, { id: "retry", icon: "retry", label: "Restart" }], [{ id: "copy", icon: "copy", label: "Copy" }], [{ isHeading: true, icon: "account", label: "Light" }, { id: "bright", label: "Bright light", isChosen: true }, { id: "soft", label: "Soft light", isChosen: false }], [{ id: "remove", icon: "remove", label: "Remove", isDanger: true, isAsking: true }]] }]);
livePlane.onCommand(({ detail: { command: commandName, data: commandData } }) => {
	if (commandName === "find") {
		drawLamps(commandData.text);
	} else if (commandName === "form") {
		livePlane.openDialog("ask-value", { title: "A new lamp", fields: [{ name: "name", kind: "text", label: "Name", hasGo: true }, { name: "room", kind: "choice", shows: "search", label: "Room", options: ["Hall", "Kitchen", "Yard"] }, { name: "owner", kind: "person", isRemote: true, label: "Owner" }], values: { room: "Hall" } });
	} else if (commandName === "menu") {
		livePlane.openContext();
	} else if (commandName === "box") {
		const boxScreen = livePlane.enter(new ScreenModal(planeTemplates));
		boxScreen.head.querySelector("header-body").textContent = "Restart";
		boxScreen.body.replaceChildren(el("view-image", { "data-i": "warn" }), el("view-text", null, "The hall is dark for a minute."), el("view-commands", null, buttonNode("cancel", "cancel"), buttonNode("retry", "ok")));
	} else {
		livePlane.closeModal();
	}
});
