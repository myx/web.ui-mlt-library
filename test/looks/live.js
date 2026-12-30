// A plane that lives, for a person who looks at motion: its pane lies over the page or stands beside it, and its boxes open and close.
// The address takes `style=<name>`, `scheme=<light or dark>`, and `moving` for motion also where the system asks for less.

import { MenuStack, Plane, ScreenFullView, ScreenModal, TemplateSet, buttonNode, el } from "../../src/mlt261/index.js";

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
lampScreen.screen.querySelector("screen-body").append(el("view-commands", null, buttonNode("menu", "menu", { look: "command" }), buttonNode("retry", "box", { look: "command" })));

const livePlane = new Plane(document.querySelector("plane"), { templates: planeTemplates, contextTemplate: "context-pane", contextOver: "narrow" });
livePlane.enter(lampScreen);
livePlane.contextBody.replaceChildren();
new MenuStack(livePlane.contextBody).show(() => [{ id: "lamp", label: "Hall", icon: "info", blocks: [[{ id: "add", icon: "add", label: "Add" }, { id: "retry", icon: "retry", label: "Restart" }], [{ id: "copy", icon: "copy", label: "Copy" }], [{ id: "remove", icon: "remove", label: "Remove", isDanger: true, isAsking: true }]] }]);
livePlane.onCommand(({ detail: { command: commandName } }) => {
	if (commandName === "menu") {
		livePlane.openContext();
	} else if (commandName === "box") {
		const boxScreen = livePlane.enter(new ScreenModal(planeTemplates));
		boxScreen.head.querySelector("header-body").textContent = "Restart";
		boxScreen.body.replaceChildren(el("view-image", { "data-i": "warn" }), el("view-text", null, "The hall is dark for a minute."), el("view-commands", null, buttonNode("cancel", "cancel"), buttonNode("retry", "ok")));
	} else {
		livePlane.closeModal();
	}
});
