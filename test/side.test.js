// Runs in side.html. A test passes when its function returns, and fails when it throws.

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

/** A screen of 1000 by 400 pixels with an opener in its content, and a side. */
const drawSide = (sideTools = {}, { planeWidth = 1000, textWay = "ltr" } = {}) => {
	const openerNode = el("button", { type: "button" }, "Notes"), hostNode = el("screen-body", null, openerNode, el("p", { style: { "block-size": "900px" } }, "A long text"));
	const planeNode = testStage.appendChild(el("plane", { dir: textWay, style: { position: "relative", "block-size": "400px", "inline-size": `${planeWidth}px` } }, el("screen", null, hostNode)));
	const toldSizes = [], toldStates = [], sidePane = new mlt.SidePane(hostNode, { label: "Notes of the lamp", size: 30, onSize: (newSize) => toldSizes.push(newSize), onToggle: (isOpen) => toldStates.push(isOpen), ...sideTools });
	sidePane.bodyNode.append(el("input", { "aria-label": "Note" }));
	return { hostNode, planeNode, openerNode, sidePane, toldSizes, toldStates, splitNode: hostNode.querySelector("side-split"), sideNode: hostNode.querySelector("side-pane"), edgeNode: hostNode.querySelector("side-edge"), shadeNode: hostNode.querySelector("side-shade") };
};
const endMotion = () => document.getAnimations().forEach((nodeAnimation) => nodeAnimation.finish());
/** Where the side stands in its split: left, top, right, bottom, in percent. */
const placeOf = ({ splitNode, sideNode }) => { endMotion(); const splitBox = splitNode.getBoundingClientRect(), sideBox = sideNode.getBoundingClientRect(); return [(sideBox.left - splitBox.left) / splitBox.width, (sideBox.top - splitBox.top) / splitBox.height, (sideBox.right - splitBox.left) / splitBox.width, (sideBox.bottom - splitBox.top) / splitBox.height].map((placePart) => Math.round(placePart * 100)); };
const pressKey = (targetNode, keyName) => { const keyEvent = new KeyboardEvent("keydown", { key: keyName, bubbles: true, cancelable: true }); targetNode.dispatchEvent(keyEvent); return keyEvent.defaultPrevented; };
const sendPointer = (targetNode, eventName, { across: pointerAcross, down: pointerDown }, splitNode) => { const splitBox = splitNode.getBoundingClientRect(); targetNode.dispatchEvent(new PointerEvent(eventName, { bubbles: true, cancelable: true, button: 0, clientX: splitBox.left + splitBox.width * pointerAcross / 100, clientY: splitBox.top + splitBox.height * pointerDown / 100 })); };

const testCases = {
	async "a side that goes with the width of the window raises no error on the page, also where the application changes a size then"() {
		const heardErrors = [], hearError = ({ message: errorMessage }) => heardErrors.push(errorMessage), someFrames = () => new Promise((framesDone) => setTimeout(framesDone, 100));
		const { hostNode, planeNode, sidePane, splitNode } = drawSide({ onToggle: (isOpen) => { hostNode.style.paddingBlockEnd = isOpen ? "" : "40px"; splitNode.style.maxBlockSize = isOpen ? "" : "200px"; } });
		window.addEventListener("error", hearError);
		try {
			sidePane.open();
			await someFrames();
			planeNode.style.inlineSize = "360px";
			await someFrames();
			assertEqual([heardErrors, sidePane.isOpen, splitNode.offsetHeight], [[], false, 200], "the side is gone, and the application was told");
		} finally {
			window.removeEventListener("error", hearError);
		}
	},

	"a side stands at each edge, takes its part, and leaves the rest to the content"() {
		const seenPlaces = ["start", "end", "top", "bottom"].map((edgeName) => {
			const drawnSide = drawSide({ edge: edgeName });
			drawnSide.sidePane.open();
			return placeOf(drawnSide);
		});
		assertEqual(seenPlaces, [[0, 0, 30, 100], [70, 0, 100, 100], [0, 0, 100, 30], [0, 70, 100, 100]], "left, top, right, bottom");
		const turnedSide = drawSide({ edge: "start" }, { textWay: "rtl" });
		turnedSide.sidePane.open();
		assertEqual(placeOf(turnedSide), [70, 0, 100, 100], "the start of a page from right to left is at the right");
	},

	"it is closed at first, has a name, a head and a button to close, and the content stays what it was"() {
		const { hostNode, sidePane, sideNode, openerNode, toldStates } = drawSide();
		assertEqual([sidePane.isOpen, sideNode.checkVisibility(), sidePane.contentNode.contains(openerNode), hostNode.children.length], [false, false, true, 1], "closed");
		sidePane.open();
		assertEqual([sidePane.isOpen, sideNode.checkVisibility(), sideNode.getAttribute("role"), sideNode.getAttribute("aria-label"), sideNode.querySelector("side-head > b").textContent], [true, true, "region", "Notes of the lamp", "Notes of the lamp"], "open");
		const closeButton = sideNode.querySelector("side-head > .button-close");
		assertEqual([closeButton.offsetWidth > 32, closeButton.offsetHeight > 32, getComputedStyle(closeButton, "::before").display === "inline", getComputedStyle(closeButton, "::after").fontSize], [true, true, false, "0px"], "the button shows its picture, and is large enough for a finger");
		sidePane.open();
		closeButton.click();
		assertEqual([sidePane.isOpen, sideNode.checkVisibility(), toldStates], [false, false, [true, false]], "closed by its button, and each change told once");
	},

	"the content and the side scroll each for itself"() {
		const { sidePane, splitNode, hostNode } = drawSide();
		sidePane.open();
		sidePane.contentNode.scrollTop = 200;
		assertEqual([sidePane.contentNode.scrollTop, sidePane.bodyNode.scrollTop, splitNode.offsetHeight <= hostNode.offsetHeight, hostNode.scrollHeight <= hostNode.offsetHeight], [200, 0, true, true], "nothing grows out of the screen");
	},

	"its edge is pulled to another size, at every edge, and the size is told once at the end"() {
		for (const [edgeName, textWay, pulledPlace, expectedSize] of [["end", "ltr", { across: 60, down: 50 }, 40], ["start", "ltr", { across: 45, down: 50 }, 45], ["end", "rtl", { across: 45, down: 50 }, 45], ["top", "ltr", { across: 50, down: 50 }, 50], ["bottom", "ltr", { across: 50, down: 75 }, 25]]) {
			const { sidePane, splitNode, edgeNode, sideNode, toldSizes } = drawSide({ edge: edgeName }, { textWay });
			sidePane.open();
			sendPointer(edgeNode, "pointerdown", { across: 50, down: 50 }, splitNode);
			sendPointer(window, "pointermove", { across: 52, down: 52 }, splitNode);
			sendPointer(window, "pointermove", pulledPlace, splitNode);
			assertEqual(toldSizes, [], `${edgeName} ${textWay}: not told while it is pulled`);
			sendPointer(window, "pointerup", pulledPlace, splitNode);
			assertEqual([toldSizes.map(Math.round), Math.round(placeOf({ splitNode, sideNode }).reduce((partSum, placePart, partIndex) => partSum + (["top", "bottom"].includes(edgeName) === (partIndex % 2 === 1) ? placePart * (partIndex > 1 ? 1 : -1) : 0), 0)), Number(edgeNode.getAttribute("aria-valuenow"))], [[expectedSize], expectedSize, expectedSize], `${edgeName} ${textWay}`);
		}
	},

	"a side is never pulled away nor over all, and Escape gives the pull up"() {
		const { sidePane, splitNode, edgeNode, toldSizes } = drawSide();
		sidePane.open();
		const pullTo = (acrossPart, endPull) => { sendPointer(edgeNode, "pointerdown", { across: 70, down: 50 }, splitNode); sendPointer(window, "pointermove", { across: acrossPart, down: 50 }, splitNode); endPull(acrossPart); return Number(edgeNode.getAttribute("aria-valuenow")); };
		const letGo = (acrossPart) => sendPointer(window, "pointerup", { across: acrossPart, down: 50 }, splitNode);
		assertEqual([pullTo(99, letGo), pullTo(2, letGo), toldSizes], [15, 70, [15, 70]], "the least and the greatest");
		assertEqual([pullTo(50, () => pressKey(document.body, "Escape")), toldSizes.length, sidePane.isOpen], [70, 2, true], "given up");
	},

	"the edge is moved by keys, the way the arrow points, and says its size"() {
		const { sidePane, edgeNode, toldSizes } = drawSide();
		sidePane.open();
		assertEqual(["role", "tabindex", "aria-label", "aria-orientation", "aria-valuemin", "aria-valuenow", "aria-valuemax"].map((partName) => edgeNode.getAttribute(partName)), ["separator", "0", "Notes of the lamp", "vertical", "15", "30", "70"], "for a screen reader");
		assertEqual(["ArrowLeft", "ArrowRight", "ArrowRight", "ArrowUp", "End", "Home", "Home"].map((keyName) => [pressKey(edgeNode, keyName), Number(edgeNode.getAttribute("aria-valuenow"))]), [[true, 35], [true, 30], [true, 25], [false, 25], [true, 70], [true, 15], [true, 15]], "a side at the right");
		assertEqual(toldSizes, [35, 30, 25, 70, 15], "a size that did not change is not told");
		const lowSide = drawSide({ edge: "bottom" });
		lowSide.sidePane.open();
		assertEqual([lowSide.edgeNode.getAttribute("aria-orientation"), ...["ArrowUp", "ArrowDown", "ArrowLeft"].map((keyName) => [pressKey(lowSide.edgeNode, keyName), Number(lowSide.edgeNode.getAttribute("aria-valuenow"))])], ["horizontal", [true, 35], [true, 30], [false, 30]], "a side below");
	},

	"on a phone it lies over the content behind a shade, holds the focus, and gives it back"() {
		for (const edgeName of ["start", "end", "top", "bottom"]) {
			const { sidePane, sideNode, openerNode, edgeNode, shadeNode, toldStates } = drawSide({ edge: edgeName }, { planeWidth: 390 }), contentWidth = sidePane.contentNode.offsetWidth;
			openerNode.focus();
			sidePane.open();
			endMotion();
			assertEqual([sidePane.contentNode.offsetWidth === contentWidth, sidePane.contentNode.inert, edgeNode.checkVisibility(), shadeNode.checkVisibility(), sideNode.contains(document.activeElement)], [true, true, false, true, true], `${edgeName}: over the content`);
			assertEqual(getComputedStyle(sidePane.contentNode).isolation, "isolate", "nothing of the content rises over the shade");
			shadeNode.click();
			assertEqual([sidePane.isOpen, sidePane.contentNode.inert, document.activeElement === openerNode, toldStates], [false, false, true, [true, false]], `${edgeName}: a press beside it closes it`);
			sidePane.open();
			assertEqual([pressKey(sidePane.bodyNode.querySelector("input"), "Escape"), sidePane.isOpen], [true, false], `${edgeName}: Escape closes it`);
		}
	},

	"inside a plane Escape closes it too, and first what is open in it, and raises no command of the page"() {
		const { sidePane, planeNode, openerNode } = drawSide({}, { planeWidth: 390 }), heardCommands = [];
		const testPlane = new mlt.Plane(planeNode, { templates: new mlt.TemplateSet() }).onCommand(({ detail: { command: commandName } }) => { heardCommands.push(commandName); });
		const menuNode = mlt.menuButton("menu", () => [[{ id: "add", label: "Add" }]]);
		sidePane.bodyNode.append(menuNode);
		openerNode.focus();
		sidePane.open();
		menuNode.click();
		pressKey(menuNode, "Escape");
		assertEqual([menuNode.getAttribute("aria-expanded"), sidePane.isOpen], ["false", true], "the menu of a button in it closes alone");
		pressKey(menuNode, "Escape");
		assertEqual([sidePane.isOpen, document.activeElement === openerNode, heardCommands], [false, true, []], "then the side");
		pressKey(openerNode, "Escape");
		assertEqual(heardCommands, ["click-button-close"], "a closed one leaves the key to the page");
		testPlane.destroy();
	},

	"it hears the keys of the page only while it is open and in the page"() {
		const keySignals = [], addListener = document.addEventListener;
		document.addEventListener = function (eventName, eventHandler, listenOptions) {
			eventName === "keydown" && keySignals.push(listenOptions.signal);
			addListener.call(this, eventName, eventHandler, listenOptions);
		};
		try {
			const { sidePane, planeNode } = drawSide();
			sidePane.open();
			sidePane.close();
			sidePane.open();
			assertEqual(keySignals.map(({ aborted: isDone }) => isDone), [true, false], "closed, and open again");
			planeNode.remove();
			pressKey(document.body, "Tab");
			assertEqual(keySignals.map(({ aborted: isDone }) => isDone), [true, true], "gone with its screen");
		} finally {
			delete document.addEventListener;
		}
	},

	"beside the content it takes no focus, holds nothing, and Escape leaves it"() {
		const { sidePane, openerNode, shadeNode } = drawSide();
		openerNode.focus();
		sidePane.open();
		assertEqual([document.activeElement === openerNode, sidePane.contentNode.inert, shadeNode.checkVisibility(), pressKey(sidePane.bodyNode, "Escape"), sidePane.isOpen], [true, false, false, false, true], "a person goes on in the content");
	},

	"a second side stands in the content of the first"() {
		const { sidePane, splitNode } = drawSide(), lowSide = new mlt.SidePane(sidePane.contentNode, { label: "Log", edge: "bottom" });
		sidePane.open();
		lowSide.open();
		endMotion();
		const [splitBox, lowBox] = [splitNode, lowSide.bodyNode.closest("side-pane")].map((boxNode) => boxNode.getBoundingClientRect());
		assertEqual([Math.round(lowBox.width / splitBox.width * 100), Math.round(lowBox.height / splitBox.height * 100), Math.round(lowBox.bottom - splitBox.bottom)], [70, 30, 0], "below the content, beside the first");
	},

	async "one that stood beside closes as the window gets narrow, and one opened over the content stays"() {
		const { sidePane, planeNode, toldStates } = drawSide();
		sidePane.open();
		planeNode.style.inlineSize = "390px";
		await waitUntil(() => !sidePane.isOpen, "closed as it gets narrow");
		sidePane.open();
		planeNode.style.inlineSize = "370px";
		await new Promise((shortWait) => setTimeout(shortWait, 150));
		assertEqual([sidePane.isOpen, sidePane.contentNode.inert], [true, true], "a little narrower");
		planeNode.style.inlineSize = "1000px";
		await waitUntil(() => !sidePane.contentNode.inert, "the content is free as it gets wide");
		assertEqual([sidePane.isOpen, toldStates], [true, [true, false, true]], "and the side stays");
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

document.title = `${failedCount ? `FAIL ${failedCount} of` : "PASS"} ${testReport.childElementCount} side tests`;
document.documentElement.dataset.testResult = failedCount ? "fail" : "pass";
