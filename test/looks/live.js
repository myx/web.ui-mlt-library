// A plane that lives, for a person who looks at motion: its pane lies over the page or stands beside it, and its boxes open and close.
// The address takes `style=<name>`, `scheme=<light or dark>`, and `moving` for motion also where the system asks for less.

import { ItemCalendar, ItemList, MenuStack, SidePane, Plane, ScreenFullView, ScreenModal, TemplateSet, buttonNode, clearNode, el, emptyNode, itemNode, panelNode, pathNode, pictureNode, shapeNode, syncList, testerMenu } from "../../src/mlt261/index.js";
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
lampScreen.screen.querySelector("screen-body").prepend(pathNode("Where you are", [{ name: "Houses", icon: "group", command: "menu" }, { name: "The house of the northern garden", command: "menu" }, { name: "Ground floor", command: "menu" }, { name: "Lamps" }]));
const planCanvas = el("canvas", { width: 1600, height: 900 }), planBrush = planCanvas.getContext("2d");
planBrush.fillStyle = "#e8eef8";
planBrush.fillRect(0, 0, 1600, 900);
planBrush.strokeStyle = "#1f3fb8";
planBrush.lineWidth = 12;
[[60, 60, 900, 380], [60, 440, 500, 400], [560, 440, 400, 400], [960, 60, 580, 780]].forEach((roomBox) => planBrush.strokeRect(...roomBox));
lampScreen.screen.querySelector("view-commands").before(el("p", null, pictureNode(planCanvas.toDataURL(), "The plan of the ground floor")));
lampScreen.screen.querySelector("view-commands").before(el("index-list", { class: "read-late" }, el("index-header", null, "Doors"), shapeNode("items", { count: 4 })),
	panelNode({ id: "use", title: "Use", state: "loading" }, shapeNode("figures")), shapeNode("text"), shapeNode("table", { columns: 4 }));
lampScreen.screen.querySelector("view-commands").before(el("index-list", { class: "scenes" }, el("index-header", null, "Scenes"), emptyNode({ icon: "group", name: "No scenes yet", text: "A scene sets many lamps with one press. It stands here once you have made one." }, buttonNode("add", "form", { look: "command" }))));

const livePlane = new Plane(document.querySelector("plane"), { templates: planeTemplates, contextTemplate: "context-pane", contextOver: "narrow" });
const lampOwners = ["Ada Hall", "Adam Yard", "Bob Stone", "Carla Stone"].map((ownerName) => ({ id: ownerName, name: ownerName, hint: "Garden" }));
const lampProjects = Array.from({ length: 23 }, (emptySlot, projectIndex) => ({ id: `p${projectIndex + 1}`, name: `Project ${projectIndex + 1}`, hint: projectIndex % 3 ? "Open" : "Done" }));
const answerLate = (lateAnswer) => new Promise((answerNow) => setTimeout(() => answerNow(lateAnswer), 600));
livePlane.addDialogs(basicDialogs({
	find({ collection: collectionName }, findText, { from: firstIndex }) {
		const fittingRows = (collectionName === "projects" ? lampProjects : lampOwners).filter(({ name: rowName }) => rowName.toLowerCase().includes(findText.toLowerCase()));
		return answerLate({ rows: fittingRows.slice(firstIndex, firstIndex + 8), hasMore: fittingRows.length > firstIndex + 8 });
	},
	findChosen: (fieldData, chosenIds) => answerLate(lampProjects.filter(({ id: projectId }) => chosenIds.includes(projectId)))
}));
livePlane.enter(lampScreen);
// each night a copy, each half hour of today a sync, and one that failed
const workNode = el("div", { class: "work-list" });
lampScreen.screen.querySelector(".path-line").after(workNode);
new ItemList(workNode, {
	label: "Open work",
	actNodes: () => [buttonNode("remove", null, { look: "command" })],
	menuNode: () => buttonNode("menu", "menu"),
	moveItem: ({ id: itemId }) => new Promise((moveDone, moveRefused) => setTimeout(() => itemId === "gate" ? moveRefused(new Error("The gate waits for the electrician")) : moveDone(), 600))
}).show([
	{ id: "hall", icon: "to-do", name: "Hang the lamp of the hall", lines: ["Ada"], state: "running", command: "menu" },
	{ id: "gate", icon: "to-do", name: "Wire the gate", lines: ["Ben", "since Monday"], command: "menu" },
	{ id: "yard", icon: "to-do", name: "Lay the cable of the yard to the house of the northern garden", command: "menu" },
	{ id: "attic", icon: "to-do", name: "Attic", command: "menu" }
]);
new ItemCalendar(lampScreen.screen.querySelector("screen-body"), { label: "Routines", zone: "Asia/Tokyo", readEntries: async ({ from: spanStart, until: spanEnd }) => {
	const startSecond = Date.parse(spanStart) / 1000, dayCount = Math.round((Date.parse(spanEnd) / 1000 - startSecond) / 86400), nowSecond = Date.now() / 1000;
	return [
		...Array.from({ length: dayCount }, (emptySlot, dayIndex) => ({ id: `night-${dayIndex}`, kind: "night", moment: startSecond + dayIndex * 86400 + 7200, until: startSecond + dayIndex * 86400 + 12600, name: "Nightly copy", icon: "copy", command: "box" })),
		...Array.from({ length: 48 }, (emptySlot, slotIndex) => ({ id: `sync-${slotIndex}`, kind: "sync", moment: startSecond + (Math.floor((nowSecond - startSecond) / 86400) * 48 + slotIndex) * 1800, name: "Sync", icon: "retry", command: "box" })),
		{ id: "bad", kind: "sync", moment: nowSecond - 3000, name: "Sync by hand", icon: "warn", state: "failed", command: "box" }
	];
} }).open();
livePlane.contextBody.replaceChildren();
const readTester = askedLook.has("tester") && testerMenu(livePlane, { dialogs: { "confirm-word": { word: "hall" }, "ask-value": { fields: [{ name: "name", kind: "string", label: "Name" }] } }, drawPage: () => livePlane.enter(lampScreen) });
new MenuStack(livePlane.contextBody).show(() => [readTester && readTester(), { id: "lamp", label: "Hall", icon: "info", blocks: [[{ id: "add", icon: "add", label: "Add" }, { id: "retry", icon: "retry", label: "Restart" }], [{ id: "copy", icon: "copy", label: "Copy" }], [{ isHeading: true, icon: "account", label: "Light" }, { id: "bright", label: "Bright light", isChosen: true }, { id: "soft", label: "Soft light", isChosen: false }], [{ id: "remove", icon: "remove", label: "Remove", isDanger: true, isAsking: true }]] }]);
livePlane.onCommand(({ detail: { command: commandName, data: commandData } }) => {
	if (commandName === "find") {
		drawLamps(commandData.text);
	} else if (commandName === "form") {
		livePlane.openDialog("ask-value", { title: "A new lamp", fields: [{ name: "name", kind: "string", label: "Name", hasGo: true }, { name: "room", kind: "choice", shows: "search", label: "Room", options: ["Hall", "Kitchen", "Yard"] }, { name: "owner", kind: "person", isRemote: true, label: "Owner" }, { name: "project", kind: "record", collection: "projects", isRemote: true, isPaged: true, label: "Project" }, { name: "before", kind: "record", collection: "projects", isRemote: true, isPaged: true, label: "Project before" }], values: { room: "Hall", project: "p7", before: "p99" } });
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

// `?side=end` puts a side at that edge
const sideEdge = new URLSearchParams(location.search).get("side");
if (sideEdge) {
	const lampSide = new SidePane(lampScreen.screen.querySelector("screen-body"), { label: "Notes of the lamp", edge: sideEdge });
	lampSide.bodyNode.append(el("p", null, "The switch of the hall is behind the door."), el("p", null, "The cable to the yard was laid in May."), el("view-commands", null, buttonNode("add", null, { look: "command" })));
	lampSide.contentNode.prepend(el("view-commands", null, el("button", { type: "button", class: "command open-side", onClick: () => lampSide.open() }, "Notes")));
}
