// Runs in pane.html. A test passes when its function returns, and fails when it throws.

import * as mlt from "../src/mlt261/index.js";

const { el } = mlt, testReport = document.getElementById("testReport"), testStage = document.getElementById("testStage");
let failedCount = 0;

function assertEqual(actualValue, expectedValue, checkedMatter) {
	const [actualText, expectedText] = [JSON.stringify(actualValue), JSON.stringify(expectedValue)];
	if (actualText !== expectedText) {
		throw new Error(`${checkedMatter}: expected ${expectedText}, got ${actualText}`);
	}
}

const waitUntil = async (isTrue, checkedMatter) => { const lastMoment = Date.now() + 3000; while (!isTrue()) { if (Date.now() > lastMoment) { throw new Error(`${checkedMatter}: never came`); } await new Promise((shortWait) => setTimeout(shortWait, 20)); } };

/** The pane as `mlt-templates.html` has it, and a box, so no file is read here. */
const paneTemplates = new mlt.TemplateSet();
document.body.append(
	el("template", { id: "mlt-context-pane" }), el("template", { id: "mlt-headed-pane" }), el("template", { id: "mlt-modal-plane" }), el("template", { id: "mlt-modal-center-box" }));
document.getElementById("mlt-context-pane").content.append(el("context-screen", null, el("context-body", null, el("button", { class: "entry", "mlt-click": "chosen" }, "Entry"))));
document.getElementById("mlt-headed-pane").content.append(el("context-screen", null, el("menu-head"), el("context-body", null, el("button", { class: "entry", style: { "block-size": "900px" } }, "Entry"))));
document.getElementById("mlt-modal-plane").content.append(el("modal-plane"));
document.getElementById("mlt-modal-center-box").content.append(el("modal-screen", null, el("modal-body", null, el("button", null, "OK"))));
paneTemplates.adopt(document);

class NextScreen extends mlt.ScreenFullView {
	screen = el("screen", null, "Next");

	get name() {
		return "test-next";
	}
}

class LayoutScreen extends mlt.ScreenFullView {
	constructor() {
		super();
		this.screen = el("screen", null,
			el("screen-head", null, el("header-side")),
			el("screen-body", null, el("p", null, "Content"), el("screen-foot", null, "Status")));
	}

	get name() {
		return "test-layout";
	}
}

const drawPlane = (contextOver, planeWidth = 360, contextTemplate = "context-pane") => {
	const planeNode = testStage.appendChild(el("plane", { style: { position: "relative", "block-size": "300px", "inline-size": `${planeWidth}px` } }, el("screen", { class: "initial" }, el("button", { class: "opener", "mlt-click": "menu" }, "Menu"))));
	const testPlane = new mlt.Plane(planeNode, { templates: paneTemplates, contextTemplate, contextOver }), heardCommands = [];
	testPlane.onCommand(({ detail: { command: commandName } }) => { heardCommands.push(commandName); });
	return { planeNode, testPlane, heardCommands, screenNode: planeNode.querySelector("screen"), openerNode: planeNode.querySelector(".opener"), shadeNode: planeNode.querySelector("pane-shade") };
};
const nodeAt = (planeNode, leftPart) => { const { left, top, width } = planeNode.getBoundingClientRect(); return document.elementFromPoint(left + width * leftPart, top + 150)?.localName; };
/** Every motion is brought to its end, so the place of a thing is its last one. */
const endMotion = () => document.getAnimations().forEach((nodeAnimation) => nodeAnimation.finish());
const pressKey = (targetNode, keyName) => { const keyEvent = new KeyboardEvent("keydown", { key: keyName, bubbles: true, cancelable: true }); targetNode.dispatchEvent(keyEvent); return keyEvent; };

const testCases = {
	"a full screen has application-layout menu, content and status containers"() {
		const { testPlane } = drawPlane(null), layoutScreen = new LayoutScreen();
		testPlane.enter(layoutScreen);
		const regions = [...layoutScreen.screen.querySelectorAll("[data-layout-region]")].map((regionNode) => regionNode.dataset.layoutRegion);
		layoutScreen.layout.menu.setContent(el("button", { "mlt-click": "chosen" }, "Menu"));
		layoutScreen.layout.content.setContent(el("p", null, "Chosen content"));
		layoutScreen.layout.status.setContent(el("p", null, "Chosen status"));
		assertEqual([regions, layoutScreen.layout.menu.setContent === undefined], [["menu", "content", "status"], false], "the named regions");
		assertEqual([layoutScreen.screen.querySelector("[data-layout-region=menu]").textContent, layoutScreen.screen.querySelector("[data-layout-region=content]").firstElementChild.textContent, layoutScreen.screen.querySelector("[data-layout-region=status]").textContent], ["Menu", "Chosen content", "Chosen status"], "the content set in each region");
		const styleNode = el("style", null, '[data-layout-region="menu"] { order: 2; } [data-layout-region="status"] { display: none; }');
		document.head.append(styleNode);
		assertEqual([getComputedStyle(layoutScreen.screen.querySelector("[data-layout-region=menu]")).order, getComputedStyle(layoutScreen.screen.querySelector("[data-layout-region=status]")).display], ["2", "none"], "a selector changes the regions");
		styleNode.remove();
	},
	"the line of the organisation stands at the foot of a short page, after a long one, and moves nothing else"() {
		const { planeNode, testPlane, screenNode } = drawPlane(null), boxOf = (partNode) => partNode.getBoundingClientRect();
		const footNode = el("screen-foot"), partNode = el("p", null, "Lamps"), bodyNode = el("screen-body", null, partNode, footNode);
		screenNode.replaceChildren(bodyNode);
		const readLine = () => getComputedStyle(footNode, "::before").content;
		for (const emptyText of [undefined, null, "", "  "]) {
			testPlane.showFootLine("Lamps and Sons").showFootLine(emptyText);
			assertEqual([boxOf(footNode).height, readLine()], [0, "none"], `with ${JSON.stringify(emptyText)}`);
		}
		testPlane.showFootLine('Lamps "and"\n\\ <b>Sons</b>');
		assertEqual(readLine(), JSON.stringify('Lamps "and" \\ <b>Sons</b>'), "a text is a text, on one line");
		assertEqual([boxOf(footNode).height > 10, Math.round(boxOf(bodyNode).bottom - boxOf(footNode).bottom)], [true, 0], "a short page");
		const linkNode = footNode.appendChild(el("a", { href: "#" }, "Privacy")), lineHeight = boxOf(footNode).height;
		assertEqual([boxOf(linkNode).height, boxOf(footNode).right - boxOf(linkNode).right > 20], [lineHeight, true], "a link stands beside the text, as high as the line");
		testPlane.showFootLine("");
		assertEqual([boxOf(footNode).height, Math.abs(boxOf(linkNode).left - boxOf(footNode).left - (boxOf(footNode).right - boxOf(linkNode).right)) <= 1], [lineHeight, true], "the link alone, in the middle");
		linkNode.remove();
		testPlane.showFootLine("Lamps and Sons");
		partNode.style.margin = "auto";
		assertEqual(Math.abs((boxOf(partNode).top - boxOf(bodyNode).top) - (boxOf(footNode).top - boxOf(partNode).bottom)) <= 1, true, "what stands in the middle stays there");
		partNode.style.cssText = "flex: none; margin: 0; block-size: 900px";
		assertEqual(Math.round(boxOf(footNode).top - boxOf(partNode).bottom), 0, "a long page");
		planeNode.remove();
	},

	"the line of the organisation comes after a part that would scroll by itself, and takes no room before"() {
		const { planeNode, testPlane, screenNode } = drawPlane(null), boxOf = (partNode) => partNode.getBoundingClientRect();
		const footNode = el("screen-foot"), textNode = el("p", { style: { margin: 0, "block-size": "900px" } }, "Lamps"), partNode = el("div", { class: "-ui-scrollable" }, textNode), bodyNode = el("screen-body", { class: "-ui-scrollable" }, partNode, footNode);
		screenNode.replaceChildren(bodyNode);
		testPlane.showFootLine("Lamps and Sons");
		assertEqual([boxOf(footNode).top >= boxOf(bodyNode).bottom, boxOf(partNode).height], [true, 900], "a long page as it opens");
		bodyNode.scrollTop = bodyNode.scrollHeight;
		assertEqual([Math.round(boxOf(footNode).bottom - boxOf(bodyNode).bottom), Math.round(boxOf(footNode).top - boxOf(textNode).bottom)], [0, 0], "scrolled down");
		textNode.style.blockSize = "20px";
		assertEqual(Math.round(boxOf(footNode).bottom - boxOf(bodyNode).bottom), 0, "a page that fits");
		planeNode.remove();
	},

	"while the line for a lost connection shows, the head can be used and nothing of the page is covered"() {
		for (const [contextOver, planeWidth, isPaneOpen] of [["always", 390, false], ["narrow", 390, false], ["narrow", 1000, false], [null, 1000, true]]) {
			const { planeNode, testPlane, screenNode, openerNode } = drawPlane(contextOver, planeWidth), caseName = `${contextOver}, ${planeWidth}`, backNode = el("button", { type: "button" }, "Back");
			const headNode = el("screen-head", null, backNode, el("header-body"), el("header-side", null, openerNode)), bodyNode = el("screen-body", null, el("p", null, "Lamps")), lineNode = planeNode.querySelector("net-line");
			screenNode.replaceChildren(headNode, bodyNode);
			isPaneOpen && testPlane.openContext();
			endMotion();
			const boxOf = (partNode) => partNode.getBoundingClientRect(), headBefore = boxOf(headNode).top, bodyBefore = boxOf(bodyNode).bottom;
			testPlane.showConnection("offline");
			endMotion();
			const [lineBox, headBox, bodyBox, retryBox] = [lineNode, headNode, bodyNode, lineNode.querySelector("button")].map(boxOf), isOnTop = (partNode) => { const partBox = boxOf(partNode), foundNode = document.elementFromPoint((partBox.left + partBox.right) / 2, (partBox.top + partBox.bottom) / 2); return foundNode === partNode || partNode.contains(foundNode); };
			assertEqual([backNode, openerNode, lineNode.querySelector("button")].map(isOnTop), [true, true, true], `${caseName}: Back, the menu and Retry can be pressed`);
			assertEqual([headBox.top === headBefore && Math.abs(lineBox.bottom - boxOf(planeNode).bottom) <= 1, boxOf(screenNode).bottom <= lineBox.top + 1 && bodyBox.bottom <= lineBox.top + 1, retryBox.height >= 30, lineNode.scrollHeight <= lineNode.offsetHeight], [true, true, true, true], `${caseName}: it stands at the foot, ${lineBox.top} to ${lineBox.bottom}, and the head stays, the body ends at ${bodyBox.bottom}`);
			isPaneOpen && assertEqual(isOnTop(testPlane.context.querySelector(".entry")), true, `${caseName}: the pane beside it is not covered`);
			testPlane.showConnection("member");
			assertEqual(boxOf(bodyNode).bottom, bodyBefore, `${caseName}: the page goes back to its place`);
			planeNode.remove();
		}
	},

	"a pane that lies over the page dims it, blocks it, and leaves it its place"() {
		const { planeNode, testPlane, screenNode, shadeNode } = drawPlane("always", 1000), planeBox = planeNode.getBoundingClientRect();
		const placesNow = () => { endMotion(); const paneBox = testPlane.context.getBoundingClientRect(), screenStyle = getComputedStyle(screenNode); return [testPlane.isContextOver, testPlane.context.checkVisibility({ visibilityProperty: true }), Math.round(planeBox.right - paneBox.right), nodeAt(planeNode, .1), screenNode.inert, screenStyle.paddingLeft, screenStyle.paddingRight]; };
		assertEqual(placesNow().filter((placeData, placeIndex) => placeIndex !== 2), [false, false, "screen", false, "0px", "0px"], "closed");
		testPlane.openContext();
		assertEqual(placesNow(), [true, true, 0, "pane-shade", true, "0px", "0px"], "open");
		assertEqual([getComputedStyle(shadeNode).backgroundColor, getComputedStyle(shadeNode).opacity, Math.round(shadeNode.getBoundingClientRect().width)], ["rgba(0, 0, 0, 0.45)", "1", 1000], "the cover");
		const layerOf = (layerNode) => Number(getComputedStyle(layerNode).zIndex);
		assertEqual([layerOf(shadeNode) > layerOf(screenNode), layerOf(testPlane.context) > layerOf(shadeNode)], [true, true], "the cover lies over the page and under the pane");
		testPlane.closeContext();
		assertEqual(placesNow().filter((placeData, placeIndex) => placeIndex !== 2), [false, false, "screen", false, "0px", "0px"], "closed again");
	},

	async "a pane over the page has a head with a title and a button that closes it, and one beside the page has none"() {
		const { testPlane, heardCommands, openerNode } = drawPlane("narrow", 360, "headed-pane"), headNode = testPlane.context.querySelector("menu-head"), closeButton = headNode.querySelector("button.button-close");
		const motionEnds = () => waitUntil(() => document.getAnimations().length === 0, "the end of the motion");
		openerNode.focus();
		testPlane.openContext();
		await motionEnds();
		const [paneBox, headBox, bodyBox] = [testPlane.context, headNode, testPlane.contextBody].map((partNode) => partNode.getBoundingClientRect());
		assertEqual([headBox.top - paneBox.top, headBox.height > 20, bodyBox.top - headBox.bottom, bodyBox.bottom - paneBox.bottom], [0, true, 0, 0], "the head at the top, and the menus in the rest");
		assertEqual([getComputedStyle(headNode.querySelector("menu-title"), "::after").content, getComputedStyle(closeButton, "::after").content], ['"Menu"', '"Close"'], "its words");
		const pictureStyle = getComputedStyle(closeButton, "::before");
		assertEqual([pictureStyle.maskImage.includes("close.svg"), pictureStyle.display], [true, "block"], "the picture of the button, which shows only as a box");
		closeButton.click();
		await motionEnds();
		assertEqual([testPlane.isContextOver, document.activeElement === openerNode, heardCommands], [false, true, []], "closed, the focus back, and no command raised");
		const widePlane = drawPlane("narrow", 1000, "headed-pane").testPlane;
		assertEqual(widePlane.context.querySelector("menu-head").checkVisibility(), false, "beside the page");
		assertEqual(Math.round(widePlane.contextBody.getBoundingClientRect().height - widePlane.context.getBoundingClientRect().height), 0, "the menus have the whole pane there");
		assertEqual(drawPlane(null, 360, "headed-pane").testPlane.context.querySelector("menu-head").checkVisibility(), false, "a plane whose pane never lies over the page");
	},

	"the cover is a button with a name for a screen reader, which the eye does not see"() {
		const { testPlane, shadeNode } = drawPlane("always"), wordStyle = getComputedStyle(shadeNode, "::after");
		testPlane.openContext();
		assertEqual([shadeNode.getAttribute("role"), shadeNode.inert, wordStyle.content, wordStyle.fontSize], ["button", false, "\"Close\"", "0px"], "its name");
	},

	"a press on the cover and Escape close it, and raise no command of the page"() {
		const { testPlane, heardCommands, openerNode, shadeNode } = drawPlane("always");
		openerNode.focus();
		testPlane.openContext();
		assertEqual(testPlane.context.contains(document.activeElement), true, "the focus is in the pane");
		shadeNode.click();
		assertEqual([testPlane.isContextOver, document.activeElement === openerNode], [false, true], "by a press, and the focus is back");
		testPlane.openContext();
		assertEqual([pressKey(document.activeElement, "Escape").defaultPrevented, testPlane.isContextOver, document.activeElement === openerNode, heardCommands], [true, false, true, []], "by the key");
		pressKey(openerNode, "Escape");
		assertEqual(heardCommands, ["click-button-close"], "the next Escape is the page's");
	},

	/** Motion is turned on in the stylesheet itself, since the machine may ask for less. No frame is drawn here, so a move stands at its start. */
	"with motion the pane takes the focus as it opens, also while it still closes, and Escape closes it"() {
		const motionRules = [...document.styleSheets[0].cssRules].filter((layerRule) => layerRule.name === "mlt.motion").flatMap((layerRule) => [...layerRule.cssRules]).filter((mediaRule) => mediaRule.media?.mediaText === "(prefers-reduced-motion: no-preference)");
		motionRules.forEach((mediaRule) => { mediaRule.media.mediaText = "all"; });
		try {
			for (const contextOver of ["always", "narrow"]) {
				const { testPlane, openerNode, shadeNode } = drawPlane(contextOver), isSeen = (seenNode) => seenNode.checkVisibility({ visibilityProperty: true });
				openerNode.focus();
				for (const openingName of ["closed", "still closing"]) {
					testPlane.openContext();
					assertEqual([testPlane.context.getAnimations().length > 0, testPlane.context.contains(document.activeElement), isSeen(shadeNode)], [true, true, true], `${contextOver}, opened when ${openingName}: it moves, has the focus, and the cover is there`);
					pressKey(document.activeElement, "Escape");
					assertEqual([testPlane.isContextOver, document.activeElement === openerNode, isSeen(testPlane.context)], [false, true, true], `${contextOver}, Escape when ${openingName}: the focus is back, and the pane is seen until it is gone`);
				}
				endMotion();
				assertEqual([isSeen(testPlane.context), isSeen(shadeNode)], [false, false], `${contextOver}, at the end`);
			}
		} finally {
			motionRules.forEach((mediaRule) => { mediaRule.media.mediaText = "(prefers-reduced-motion: no-preference)"; });
		}
	},

	"in a narrow place it lies over the page, and in a wide one it stands beside it, also when the window turns"() {
		const { planeNode, testPlane, screenNode } = drawPlane("narrow", 1000), paddingNow = () => { endMotion(); return Math.round(parseFloat(getComputedStyle(screenNode).paddingRight)); };
		const paneWidth = () => Math.round(testPlane.context.getBoundingClientRect().width), isSeen = () => testPlane.context.checkVisibility({ visibilityProperty: true });
		assertEqual([isSeen(), testPlane.isContextOver, screenNode.inert, paddingNow() === paneWidth(), paneWidth() < 400, nodeAt(planeNode, .1)], [true, false, false, true, true, "screen"], "wide, with nothing opened");
		testPlane.openContext();
		assertEqual([testPlane.isContextOver, screenNode.inert], [false, false], "wide and opened");
		planeNode.style.inlineSize = "360px";
		// what stood beside the page was opened by nobody to lie over it
		return waitUntil(() => !testPlane.context.classList.contains("-lt-open"), "it does not fall over the page").then(() => {
			assertEqual([testPlane.isContextOver, screenNode.inert, paddingNow(), nodeAt(planeNode, .1)], [false, false, 0, "screen"], "narrow, and the page is free");
			testPlane.openContext();
			assertEqual([testPlane.isContextOver, screenNode.inert, paddingNow(), paneWidth() > 150 && paneWidth() <= 288, nodeAt(planeNode, .1)], [true, true, 0, true, "pane-shade"], "opened there");
			planeNode.style.inlineSize = "340px";
			return new Promise((sizeTold) => setTimeout(sizeTold, 100));
		}).then(() => {
			assertEqual(testPlane.isContextOver, true, "a little narrower it stays open");
			planeNode.style.inlineSize = "1000px";
			return waitUntil(() => !screenNode.inert, "the page is free");
		});
	},

	async "a pane that goes with the width of the window raises no error on the page, also where the page changes its size with it"() {
		const { planeNode, testPlane } = drawPlane("narrow", 1000), sizeStyle = testStage.appendChild(el("style", null, "plane:has(> context-screen.-lt-open) { block-size: 400px !important; }"));
		const heardErrors = [], hearError = ({ message: errorMessage }) => heardErrors.push(errorMessage), someFrames = () => new Promise((framesDone) => setTimeout(framesDone, 100));
		window.addEventListener("error", hearError);
		try {
			testPlane.openContext();
			await someFrames();
			planeNode.style.inlineSize = "360px";
			// a busy machine tells of a size late
			for (let waitCount = 0; waitCount < 20 && testPlane.context.classList.contains("-lt-open"); waitCount += 1) {
				await someFrames();
			}
			await someFrames();
			assertEqual([heardErrors, testPlane.context.classList.contains("-lt-open"), planeNode.offsetHeight], [[], false, 300], "the pane is gone, and the page has its other size");
		} finally {
			window.removeEventListener("error", hearError);
			sizeStyle.remove();
		}
	},

	"its width follows the letters and the place, and is a tenth more where it lies over the page"() {
		const letterSize = parseFloat(getComputedStyle(document.documentElement).fontSize);
		for (const [planeWidth, wantedWidth] of [[390, letterSize * 5.5 + 390 * .088], [780, letterSize * 5.5 + 780 * .088], [800, letterSize * 5 + 64], [1280, letterSize * 5 + 102.4]]) {
			const { testPlane } = drawPlane("narrow", planeWidth);
			testPlane.openContext();
			endMotion();
			assertEqual(Math.abs(testPlane.context.getBoundingClientRect().width - wantedWidth) < 1, true, `${planeWidth} px wide`);
		}
	},

	"a new screen closes it, and a box stands over it and leaves the page held as it was"() {
		const { testPlane, screenNode } = drawPlane("always");
		testPlane.openContext();
		testPlane.enter(new mlt.ScreenModal(paneTemplates));
		assertEqual([testPlane.isContextOver, testPlane.context.inert, screenNode.inert], [true, true, true], "under a box");
		pressKey(document.activeElement, "Escape");
		assertEqual(testPlane.isContextOver, true, "the key is the box's");
		testPlane.closeContext();
		assertEqual(screenNode.inert, true, "the box still holds the page");
		testPlane.closeModal();
		assertEqual(screenNode.inert, false, "nothing holds it");
		testPlane.openContext();
		testPlane.enter(new mlt.ScreenModal(paneTemplates));
		testPlane.closeModal();
		assertEqual([testPlane.isContextOver, testPlane.context.inert, screenNode.inert], [true, false, true], "the box is gone, the pane is there");
		testPlane.enter(new NextScreen());
		assertEqual([testPlane.isContextOver, [...testPlane.element.querySelectorAll("screen")].some((shownScreen) => shownScreen.inert)], [false, false], "a new screen");
	},

	"a box that closes gives the focus back to what opened it, whatever the pane does, and so does one that took the place of another"() {
		for (const contextOver of [null, "narrow", "always"]) {
			const { testPlane } = drawPlane(contextOver), openerNode = el("button", null, "Open"), pageScreen = new NextScreen();
			pageScreen.screen = el("screen", { tabindex: "-1" }, openerNode);
			testPlane.enter(pageScreen);
			for (const boxCount of [1, 2]) {
				openerNode.focus();
				for (let boxIndex = 0; boxIndex < boxCount; boxIndex += 1) {
					testPlane.enter(new mlt.ScreenModal(paneTemplates));
				}
				assertEqual([pageScreen.screen.inert, document.activeElement.localName], [true, "modal-screen"], `${contextOver}, ${boxCount}: the box has it`);
				testPlane.closeModal();
				assertEqual([pageScreen.screen.inert, document.activeElement === openerNode], [false, true], `${contextOver}, ${boxCount}: the opener has it back`);
			}
		}
	},

	"it comes from its own side, in both directions of a language, and a window that turns moves no page"() {
		// a machine may ask for less motion, so it is turned on for this case
		const motionMedia = [...document.styleSheets].flatMap((styleSheet) => [...styleSheet.cssRules]).filter((layerRule) => layerRule.name === "mlt.motion").flatMap((layerRule) => [...layerRule.cssRules]).find((mediaRule) => mediaRule.media).media, motionText = motionMedia.mediaText;
		motionMedia.mediaText = "all";
		const { planeNode, testPlane } = drawPlane("always"), planeBox = planeNode.getBoundingClientRect();
		for (const [textDirection, paneStart, wantedSide] of [["ltr", "0", "right"], ["ltr", "1", "left"], ["rtl", "0", "left"], ["rtl", "1", "right"]]) {
			planeNode.dir = textDirection;
			planeNode.style.setProperty("--lt-pane-start", paneStart);
			endMotion();
			const closedBox = testPlane.context.getBoundingClientRect();
			testPlane.openContext();
			endMotion();
			const openBox = testPlane.context.getBoundingClientRect();
			assertEqual([Math.abs(openBox[wantedSide] - planeBox[wantedSide]) < 1, Math.abs(closedBox.left - openBox.left - openBox.width * (wantedSide === "right" ? 1 : -1)) < 1], [true, true], `${textDirection} ${paneStart}`);
			testPlane.closeContext();
		}
		assertEqual(getComputedStyle(planeNode.querySelector("screen")).transitionDuration, "0s", "the page");
		motionMedia.mediaText = motionText;
	},

	"a plane that does not ask for it has no cover, and its pane is pushed in as before"() {
		const { testPlane, screenNode, shadeNode } = drawPlane(undefined);
		testPlane.openContext();
		endMotion();
		assertEqual([shadeNode, testPlane.isContextOver, screenNode.inert, parseFloat(getComputedStyle(screenNode).paddingRight) > 0], [null, false, false, true], "beside the page");
	}
};

for (const [caseName, caseBody] of Object.entries(testCases)) {
	let failureText = "";
	try {
		await caseBody();
	} catch (caughtError) {
		failedCount += 1;
		failureText = `: ${caughtError.message}`;
	}
	testStage.replaceChildren();
	testReport.append(el("li", null, `${failureText ? "FAIL" : "PASS"} ${caseName}${failureText}`));
}

document.title = `${failedCount ? `FAIL ${failedCount} of` : "PASS"} ${testReport.childElementCount} pane tests`;
document.documentElement.dataset.testResult = failedCount ? "fail" : "pass";
