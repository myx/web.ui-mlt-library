// Runs in stages.html. A test passes when its function returns, and fails when it throws.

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
const LAMP_STAGES = [{ id: "new", name: "New" }, { id: "wired", name: "Wired" }, { id: "lit", name: "Lit" }];
const LAMP_CARDS = [
	{ id: "a", stage: "new", name: "Hall lamp", lines: ["Ada"], command: "open", argument: "lamp-a" },
	{ id: "b", stage: "wired", name: "Yard lamp", command: "open", argument: "lamp-b" },
	{ id: "c", stage: "new", name: "Gate lamp", command: "open", argument: "lamp-c" }
];
/** A board whose moves are kept, and settled where the case says so. */
const drawStages = (boardTools = {}) => {
	const askedMoves = [], hostNode = testStage.appendChild(el("div")), stageBoard = new mlt.StageBoard(hostNode, {
		label: "Lamps", stages: LAMP_STAGES, moveCard: ({ id: cardId }, stageId) => new Promise((resolve, reject) => askedMoves.push({ cardId, stageId, resolve, reject })), ...boardTools
	});
	stageBoard.show(LAMP_CARDS);
	return { askedMoves, hostNode, stageBoard };
};
const cardNames = (hostNode) => [...hostNode.querySelectorAll("stage-column")].map((columnNode) => [...columnNode.querySelectorAll("stage-card:not([inert]) b")].map((nameNode) => nameNode.textContent).join());
const cardOf = (hostNode, cardId) => hostNode.querySelector(`stage-card[data-card=${cardId}]:not([inert])`);
const pressKey = (targetNode, keyName, keyData = {}) => { const keyEvent = new KeyboardEvent("keydown", { key: keyName, bubbles: true, cancelable: true, ...keyData }); targetNode.dispatchEvent(keyEvent); return keyEvent; };
const makeNarrow = (hostNode) => Object.assign(hostNode.style, { containerName: "plane", containerType: "inline-size", inlineSize: "320px" });

const testCases = {
	"each stage is a column with its count, and a card is the one box of an item"() {
		const { hostNode } = drawStages(), columnNodes = [...hostNode.querySelectorAll("stage-column")];
		assertEqual([hostNode.firstElementChild.getAttribute("aria-label"), columnNodes.map((columnNode) => [columnNode.getAttribute("aria-label"), columnNode.querySelector("stage-head").textContent])], ["Lamps", [["New", "New2"], ["Wired", "Wired1"], ["Lit", "Lit0"]]], "the columns");
		assertEqual(cardNames(hostNode), ["Hall lamp,Gate lamp", "Yard lamp", ""], "the cards in the order given");
		const tileNode = cardOf(hostNode, "a").querySelector(".tile");
		assertEqual([tileNode.getAttribute("mlt-click"), tileNode.dataset.arg, tileNode.textContent], ["open", "lamp-a", "Hall lampAda"], "a press opens it");
		const columnBoxes = columnNodes.map((columnNode) => columnNode.getBoundingClientRect());
		assertEqual([columnBoxes[0].top === columnBoxes[2].top, columnBoxes[0].right <= columnBoxes[1].left, hostNode.querySelector("stage-tabs").checkVisibility()], [true, true, false], "side by side on a wide screen");
	},

	async "the menu of a card has the moves the application allows, and the card goes at once"() {
		const { askedMoves, hostNode } = drawStages({ movesOf: ({ stage: stageId }) => ({ new: ["wired", "lit"], wired: ["lit"] })[stageId] ?? [] }), moveButton = () => cardOf(hostNode, "a").querySelector(".button-move-to");
		moveButton().click();
		const entryNodes = [...testStage.querySelectorAll("drop-panel:not([inert]) button")];
		assertEqual(entryNodes.map((entryNode) => entryNode.textContent), ["Wired", "Lit"], "where it may go");
		entryNodes[1].click();
		assertEqual([askedMoves.map(({ cardId, stageId }) => [cardId, stageId]), cardNames(hostNode), cardOf(hostNode, "a").getAttribute("aria-busy")], [[["a", "lit"]], ["Gate lamp", "Yard lamp", "Hall lamp"], "true"], "there before the answer");
		assertEqual([cardOf(hostNode, "a").contains(document.activeElement), [...hostNode.querySelectorAll("stage-head stage-count")].map((countNode) => countNode.textContent)], [true, ["1", "1", "1"]], "the focus goes along, and the counts");
		askedMoves[0].resolve();
		await waitUntil(() => !cardOf(hostNode, "a").hasAttribute("aria-busy"), "the answer");
		assertEqual([cardNames(hostNode), moveButton()], [["Gate lamp", "Yard lamp", "Hall lamp"], null], "it stays, and from there it goes nowhere");
	},

	async "a refused move puts the card back with the reason, and one given up puts it back with none"() {
		const { askedMoves, hostNode, stageBoard } = drawStages(), startNode = cardOf(hostNode, "a").querySelector(".tile");
		startNode.focus();
		pressKey(startNode, "ArrowRight", { shiftKey: true });
		assertEqual(cardNames(hostNode), ["Gate lamp", "Hall lamp,Yard lamp", ""], "moved");
		pressKey(cardOf(hostNode, "a").querySelector(".tile"), "ArrowRight", { shiftKey: true });
		assertEqual(askedMoves.length, 1, "one move at a time");
		stageBoard.show([...LAMP_CARDS, { id: "d", stage: "lit", name: "Attic lamp" }]);
		assertEqual(cardNames(hostNode), ["Gate lamp", "Hall lamp,Yard lamp", "Attic lamp"], "news of the others do not throw it back");
		askedMoves[0].reject(new Error("No wire is left"));
		await waitUntil(() => hostNode.querySelector("stage-refusal"), "the refusal");
		assertEqual([cardNames(hostNode), cardOf(hostNode, "a").querySelector("stage-refusal").textContent, hostNode.querySelector("stage-refusal").getAttribute("role"), cardOf(hostNode, "a").contains(document.activeElement)], [["Hall lamp,Gate lamp", "Yard lamp", "Attic lamp"], "No wire is left", "alert", true], "back, and why");
		pressKey(cardOf(hostNode, "a").querySelector(".tile"), "ArrowRight", { shiftKey: true });
		assertEqual(hostNode.querySelector("stage-refusal"), null, "the next try takes the reason away");
		askedMoves[1].resolve(false);
		await waitUntil(() => cardNames(hostNode)[0] === "Hall lamp,Gate lamp", "given up");
		assertEqual(hostNode.querySelector("stage-refusal"), null, "nobody refused it");
	},

	"the keys go to the next stage that is allowed, and leave the rest alone"() {
		const { askedMoves, hostNode } = drawStages({ movesOf: ({ id: cardId }) => cardId === "a" ? ["lit"] : ["new"] }), tileOf = (cardId) => cardOf(hostNode, cardId).querySelector(".tile");
		assertEqual([pressKey(tileOf("a"), "ArrowRight").defaultPrevented, pressKey(tileOf("a"), "ArrowLeft", { shiftKey: true }).defaultPrevented, askedMoves.length], [false, false, 0], "without Shift, and with nowhere to go");
		assertEqual(pressKey(tileOf("a"), "ArrowRight", { shiftKey: true }).defaultPrevented, true, "taken");
		pressKey(tileOf("b"), "ArrowLeft", { shiftKey: true });
		assertEqual(askedMoves.map(({ cardId, stageId }) => [cardId, stageId]), [["a", "lit"], ["b", "new"]], "over the one that is not allowed, and back");
		const otherBoard = drawStages();
		otherBoard.stageBoard.show([{ ...LAMP_CARDS[0], stage: "lit" }]);
		pressKey(cardOf(otherBoard.hostNode, "a").querySelector(".tile"), "ArrowLeft", { shiftKey: true });
		assertEqual(otherBoard.askedMoves[0].stageId, "wired", "to the nearest, not to the first");
	},

	"a card is dragged by its handle to a column that takes it, and to no other"() {
		const { askedMoves, hostNode } = drawStages({ movesOf: ({ stage: stageId }) => stageId === "new" ? ["lit"] : [], menuNode: () => mlt.buttonNode("menu") }), columnOf = (stageId) => hostNode.querySelector(`stage-column[data-stage=${stageId}]`);
		const sendPointer = (targetNode, eventName, pointNode) => { const { left, top, width } = pointNode.getBoundingClientRect(); targetNode.dispatchEvent(new PointerEvent(eventName, { bubbles: true, cancelable: true, button: 0, clientX: left + width / 2, clientY: top + 10 })); };
		const marksNow = () => [...hostNode.querySelectorAll("stage-column")].map((columnNode) => ["can-drop", "drop-here"].filter((markName) => columnNode.classList.contains(markName)).join());
		assertEqual(cardOf(hostNode, "b").querySelector("drag-handle"), null, "one that goes nowhere has no handle");
		const handleNode = cardOf(hostNode, "a").querySelector("drag-handle");
		sendPointer(handleNode, "pointerdown", handleNode);
		sendPointer(window, "pointermove", columnOf("wired"));
		assertEqual(marksNow(), ["", "", "can-drop"], "who takes it");
		sendPointer(window, "pointerup", columnOf("wired"));
		assertEqual([askedMoves.length, marksNow(), hostNode.querySelectorAll(".dragged").length], [0, ["", "", ""], 0], "dropped where it may not go");
		sendPointer(handleNode, "pointerdown", handleNode);
		sendPointer(window, "pointermove", columnOf("lit"));
		assertEqual(marksNow(), ["", "", "can-drop,drop-here"], "over it");
		sendPointer(window, "pointerup", columnOf("lit"));
		assertEqual([askedMoves.map(({ cardId, stageId }) => [cardId, stageId]), hostNode.querySelectorAll(".dragged, .can-drop, .drop-here").length], [[["a", "lit"]], 0], "dropped");
	},

	"on a phone one column is shown at a time, chosen by its name with the count"() {
		const { hostNode } = drawStages();
		makeNarrow(hostNode);
		const tabButtons = [...hostNode.querySelectorAll("stage-tabs > button")], shownColumns = () => [...hostNode.querySelectorAll("stage-column")].filter((columnNode) => columnNode.checkVisibility()).map((columnNode) => columnNode.dataset.stage);
		assertEqual([tabButtons.map((tabButton) => tabButton.textContent), shownColumns(), tabButtons.map((tabButton) => tabButton.getAttribute("aria-pressed"))], [["New2", "Wired1", "Lit0"], ["new"], ["true", "false", "false"]], "the first");
		tabButtons[1].click();
		assertEqual([shownColumns(), tabButtons.map((tabButton) => tabButton.getAttribute("aria-pressed")), hostNode.scrollWidth <= hostNode.clientWidth], [["wired"], ["false", "true", "false"], true], "another");
		const tileNode = cardOf(hostNode, "b").querySelector(".tile");
		tileNode.focus();
		pressKey(tileNode, "ArrowRight", { shiftKey: true });
		assertEqual([shownColumns(), document.activeElement === tabButtons[1], tabButtons.map((tabButton) => tabButton.textContent)], [["wired"], true, ["New2", "Wired0", "Lit1"]], "the column stays, and the focus is not lost");
	},

	"only a card that changed is drawn anew, and each button has its picture"() {
		const { hostNode, stageBoard } = drawStages({ menuNode: () => mlt.buttonNode("menu") }), firstCard = cardOf(hostNode, "a"), secondCard = cardOf(hostNode, "c");
		stageBoard.show(structuredClone(LAMP_CARDS).map((cardData) => cardData.id === "a" ? { ...cardData, name: "Hall light" } : cardData));
		assertEqual([cardOf(hostNode, "a") === firstCard, cardOf(hostNode, "c") === secondCard, cardNames(hostNode)[0]], [false, true, "Hall light,Gate lamp"], "after a change");
		assertEqual([...secondCard.querySelectorAll("stage-bar > button")].map((buttonNode) => [buttonNode.className, parseFloat(getComputedStyle(buttonNode, "::before").width) > 5, getComputedStyle(buttonNode).display.includes("flex"), getComputedStyle(buttonNode).whiteSpace]), [["button-menu", true, true, "nowrap"], ["button-move-to", true, true, "nowrap"]], "the bar");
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

document.title = `${failedCount ? `FAIL ${failedCount} of` : "PASS"} ${testReport.childElementCount} stages tests`;
document.documentElement.dataset.testResult = failedCount ? "fail" : "pass";
