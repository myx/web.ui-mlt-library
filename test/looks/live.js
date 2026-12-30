// A plane that lives, for a person who looks at motion: its pane lies over the page or stands beside it, and its boxes open and close.
// The address takes `style=<name>`, `scheme=<light or dark>`, and `moving` for motion also where the system asks for less.

import { MenuStack, Plane, ScreenFullView, ScreenModal, TemplateSet, buttonNode, clearNode, el, itemNode, syncList } from "../../src/mlt261/index.js";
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
livePlane.addDialogs(basicDialogs());
livePlane.enter(lampScreen);
livePlane.contextBody.replaceChildren();
new MenuStack(livePlane.contextBody).show(() => [{ id: "lamp", label: "Hall", icon: "info", blocks: [[{ id: "add", icon: "add", label: "Add" }, { id: "retry", icon: "retry", label: "Restart" }], [{ id: "copy", icon: "copy", label: "Copy" }], [{ isHeading: true, icon: "account", label: "Light" }, { id: "bright", label: "Bright light", isChosen: true }, { id: "soft", label: "Soft light", isChosen: false }], [{ id: "remove", icon: "remove", label: "Remove", isDanger: true, isAsking: true }]] }]);
livePlane.onCommand(({ detail: { command: commandName, data: commandData } }) => {
	if (commandName === "find") {
		drawLamps(commandData.text);
	} else if (commandName === "form") {
		livePlane.openDialog("ask-value", { title: "A new lamp", fields: [{ name: "name", kind: "text", label: "Name", hasGo: true }, { name: "room", kind: "choice", shows: "search", label: "Room", options: ["Hall", "Kitchen", "Yard"] }], values: { room: "Hall" } });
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
