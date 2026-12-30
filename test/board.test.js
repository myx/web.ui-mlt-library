// Runs in board.html. A test passes when its function returns, and fails when it throws.

import * as mlt from "../src/mlt261/index.js";

const { el } = mlt, testReport = document.getElementById("testReport"), testStage = document.getElementById("testStage");
let failedCount = 0;

function assertEqual(actualValue, expectedValue, checkedMatter) {
	const [actualText, expectedText] = [JSON.stringify(actualValue), JSON.stringify(expectedValue)];
	if (actualText !== expectedText) {
		throw new Error(`${checkedMatter}: expected ${expectedText}, got ${actualText}`);
	}
}

const drawPanel = (panelData, ...contentNodes) => testStage.appendChild(mlt.panelNode(panelData, ...contentNodes));
const housePanels = [{ id: "lamps", title: "Lamps" }, { id: "doors", title: "Doors" }, { id: "heat", title: "Heat" }];
const drawBoard = (boardTools = {}, panelList = housePanels) => {
	const boardNode = testStage.appendChild(el("panel-board")), panelBoard = new mlt.PanelBoard(boardNode, { drawContent: ({ title }) => el("p", null, `All ${title}`), ...boardTools });
	panelBoard.show(panelList);
	return { boardNode, panelBoard };
};
const shownTitles = (boardNode) => [...boardNode.children].filter((panelNode) => panelNode.checkVisibility()).map((panelNode) => panelNode.querySelector("b").textContent);
const barButton = (boardNode, panelId, buttonName) => boardNode.querySelector(`board-panel[data-panel=${panelId}] .button-${buttonName}`);

const testCases = {
	"a panel has a title, its content and the age of what it shows"() {
		const panelNode = drawPanel({ id: "lamps", title: "Lamps", moment: new Date(Date.now() - 7200000).toISOString() }, el("p", null, "Two"));
		assertEqual([panelNode.localName, panelNode.dataset.panel, panelNode.querySelector("panel-head b").textContent, panelNode.querySelector("panel-body").textContent], ["board-panel", "lamps", "Lamps", "Two"], "its parts");
		assertEqual([panelNode.querySelectorAll("panel-head time").length, panelNode.querySelectorAll("panel-state, button").length], [1, 0], "an age, no state, and nothing to press");
	},

	"each state has its word, and what was read before stays under it"() {
		const stateWords = { loading: "Loading", old: "Not up to date", failed: "Not read", empty: "Nothing here" };
		for (const [stateName, stateWord] of Object.entries(stateWords)) {
			const panelNode = drawPanel({ id: "lamps", title: "Lamps", state: stateName, reason: "The hall does not answer" }, el("p", null, "Two")), stateNode = panelNode.querySelector("panel-state");
			assertEqual([panelNode.dataset.state, panelNode.getAttribute("aria-busy"), getComputedStyle(stateNode, "::before").content, stateNode.textContent, panelNode.querySelector("panel-body").textContent], [stateName, stateName === "loading" ? "true" : null, `"${stateWord}"`, "The hall does not answer", "Two"], stateName);
		}
		assertEqual([drawPanel({ id: "a", title: "A", state: "asleep" }).querySelector("panel-state"), drawPanel({ id: "a", title: "A", state: "loading" }).querySelector("panel-body")], [null, null], "a state nobody knows is none, and a panel with no content has no place for it");
	},

	"a press anywhere on a panel opens what it counts, and a press on something inside it does not"() {
		const panelNode = drawPanel({ id: "lamps", title: "Lamps", command: "open", argument: "lamps" }, el("p", null, "Two"), el("p", null, el("button", { class: "inner" }, "Off")));
		const openButton = panelNode.querySelector("panel-head > button");
		assertEqual([openButton.type, openButton.getAttribute("mlt-click"), openButton.dataset.arg, openButton.textContent, panelNode.querySelectorAll("[mlt-click]").length], ["button", "open", "lamps", "Lamps", 1], "one button, named by the title");
		const nodeAt = (innerNode) => { const innerBox = innerNode.getBoundingClientRect(); return document.elementFromPoint(innerBox.left + innerBox.width / 2, innerBox.top + innerBox.height / 2); };
		panelNode.scrollIntoView();
		assertEqual([nodeAt(panelNode.querySelector("p")) === openButton, nodeAt(panelNode.querySelector(".inner")).className], [true, "inner"], "what lies under the pointer");
	},

	"a board shows its panels in the order a person gave, without the hidden ones, and a new one at the end"() {
		const { boardNode } = drawBoard({ arrangement: { order: ["heat", "gone", "lamps"], hidden: ["lamps"] } }, [...housePanels, { id: "new", title: "New" }]);
		assertEqual(shownTitles(boardNode), ["Heat", "Doors", "New"], "the panels");
		assertEqual(boardNode.querySelector("[data-panel=doors] panel-body").textContent, "All Doors", "what the application draws");
	},

	"a person moves a panel by its buttons, keeps the focus, and the application hears of it"() {
		const toldArrangements = [], { boardNode, panelBoard } = drawBoard({ arrangement: { order: ["gone", "lamps"] }, onArrange: (newArrangement) => toldArrangements.push(newArrangement) });
		assertEqual(barButton(boardNode, "lamps", "move-later").checkVisibility(), false, "no buttons before the board is arranged");
		panelBoard.isArranging = true;
		assertEqual([panelBoard.isArranging, barButton(boardNode, "lamps", "move-later").checkVisibility()], [true, true], "the buttons");
		barButton(boardNode, "lamps", "move-later").focus();
		barButton(boardNode, "lamps", "move-later").click();
		assertEqual([shownTitles(boardNode), document.activeElement === barButton(boardNode, "lamps", "move-later")], [["Doors", "Lamps", "Heat"], true], "one place on");
		barButton(boardNode, "heat", "move-earlier").click();
		const thrownErrors = [], noteError = (errorEvent) => { thrownErrors.push(errorEvent.message); errorEvent.preventDefault(); };
		addEventListener("error", noteError);
		barButton(boardNode, "doors", "move-earlier").click();
		removeEventListener("error", noteError);
		assertEqual(thrownErrors, [], "a press at the end is no error");
		assertEqual(shownTitles(boardNode), ["Doors", "Heat", "Lamps"], "one place back, and the first one stays");
		assertEqual([barButton(boardNode, "doors", "move-earlier"), barButton(boardNode, "doors", "move-later"), barButton(boardNode, "lamps", "move-later")].map((moveButton) => moveButton.getAttribute("aria-disabled")), ["true", null, "true"], "the ends");
		assertEqual(["move-earlier", "move-later", "hide"].map((buttonName) => getComputedStyle(barButton(boardNode, "heat", buttonName), "::before").maskImage.match(/([\w-]+)\.svg/)?.[1]), ["back", "next", "close"], "the pictures");
		assertEqual([toldArrangements.length, toldArrangements.at(-1)], [2, { order: ["gone", "doors", "heat", "lamps"], hidden: [] }], "a panel that is not there today keeps its place");
	},

	"a person hides a panel and brings it back while the board is arranged"() {
		const toldArrangements = [], { boardNode, panelBoard } = drawBoard({ onArrange: (newArrangement) => toldArrangements.push(newArrangement.hidden) });
		panelBoard.isArranging = true;
		barButton(boardNode, "doors", "hide").click();
		assertEqual([shownTitles(boardNode), barButton(boardNode, "doors", "hide").getAttribute("aria-pressed"), barButton(boardNode, "lamps", "hide").getAttribute("aria-pressed")], [["Lamps", "Doors", "Heat"], "true", "false"], "still there to be brought back");
		panelBoard.isArranging = false;
		assertEqual(shownTitles(boardNode), ["Lamps", "Heat"], "hidden after that");
		panelBoard.isArranging = true;
		barButton(boardNode, "doors", "hide").click();
		panelBoard.isArranging = false;
		assertEqual([shownTitles(boardNode), toldArrangements], [["Lamps", "Doors", "Heat"], [["doors"], []]], "back in its place");
	},

	"a problem says what is wrong, why, and what to do next, without being opened"() {
		const rowNode = testStage.appendChild(mlt.problemNode({ id: "p1", level: "error", name: "The hall is dark", cause: "The fuse is out", next: "Put in a new fuse", moment: "2026-12-29T10:00:00Z", command: "open", argument: "p1" }, mlt.buttonNode("retry", "retry", { argument: "p1" })));
		assertEqual([rowNode.localName, rowNode.dataset.level, rowNode.dataset.i, getComputedStyle(rowNode.querySelector("problem-level"), "::after").content], ["problem-row", "error", "close", '"Error"'], "how bad it is, to see and to hear");
		assertEqual(["button b", "problem-cause", "problem-next"].map((partSelector) => rowNode.querySelector(partSelector).textContent), ["The hall is dark", "The fuse is out", "Put in a new fuse"], "its words");
		assertEqual([rowNode.querySelectorAll("time").length, [...rowNode.querySelectorAll("[mlt-click]")].map((commandNode) => `${commandNode.getAttribute("mlt-click")} ${commandNode.dataset.arg}`)], [1, ["open p1", "retry p1"]], "its moment and its commands");
		rowNode.scrollIntoView();
		const nodeAt = (innerNode) => { const innerBox = innerNode.getBoundingClientRect(); return document.elementFromPoint(innerBox.left + innerBox.width / 2, innerBox.top + innerBox.height / 2); };
		assertEqual([nodeAt(rowNode.querySelector("problem-cause")).getAttribute("mlt-click"), nodeAt(rowNode.querySelector(".button-retry")).className], ["open", "button-retry"], "a press on the row opens it, and one on its act does not");
	},

	"a problem with a name alone has no empty places, and a level nobody knows is a warning"() {
		const rowNode = testStage.appendChild(mlt.problemNode({ name: "Dark", level: "odd" }));
		assertEqual([rowNode.dataset.level, rowNode.querySelectorAll("problem-cause, problem-next, problem-acts, time, button").length, rowNode.querySelector("b").textContent], ["warn", 0, "Dark"], "the row");
	},

	"an output that runs can be stopped from its bar, and one that has ended cannot"() {
		const outputNode = testStage.appendChild(el("output-view")), buildOutput = new mlt.OutputView(outputNode, { label: "Build", findLabel: "Find", buttons: [mlt.buttonNode("stop", "stop", { argument: "b1", look: "danger" })] });
		buildOutput.show(["One"]);
		const stopButton = outputNode.querySelector("output-bar > button.button-stop"), listNode = outputNode.querySelector("output-list");
		assertEqual([outputNode.firstElementChild.localName, outputNode.querySelectorAll("output-bar > search-field").length, stopButton.checkVisibility(), stopButton.dataset.i, listNode.getAttribute("aria-busy")], ["output-bar", 1, false, "stop", null], "before anything runs");
		buildOutput.isRunning = true;
		assertEqual([buildOutput.isRunning, stopButton.checkVisibility(), stopButton.getAttribute("mlt-click"), stopButton.dataset.arg, listNode.getAttribute("aria-busy")], [true, true, "stop", "b1", "true"], "while it runs");
		buildOutput.isRunning = false;
		assertEqual([buildOutput.isRunning, stopButton.checkVisibility(), listNode.getAttribute("aria-busy")], [false, false, null], "after its end");
		const plainNode = el("output-view");
		new mlt.OutputView(plainNode, { label: "Build" });
		assertEqual(plainNode.querySelector("output-bar"), null, "with nothing in it there is no bar");
	},

	"what is done of the total is a bar with its numbers, in a row and as a value"() {
		const rowNode = testStage.appendChild(mlt.itemNode({ name: "Lamps", command: "open", progress: { done: 3, total: 4 } })), progressNode = rowNode.querySelector("progress-line");
		const partsOf = (lineNode) => { const barNode = lineNode.querySelector("[role=progressbar]"); return [lineNode.textContent, barNode.getAttribute("aria-valuenow"), barNode.getAttribute("aria-valuemax"), barNode.firstElementChild?.style.inlineSize]; };
		assertEqual(partsOf(progressNode), ["3/4", "3", "4", "75%"], "in a row");
		assertEqual(Math.round(progressNode.querySelector("[role=progressbar]").firstElementChild.getBoundingClientRect().width / progressNode.querySelector("[role=progressbar]").getBoundingClientRect().width * 100), 75, "as wide as it says");
		assertEqual([partsOf(mlt.valueNode({ done: 0, total: 0 }, { kind: "progress" })), partsOf(mlt.valueNode({ done: 9, total: 4 }, { kind: "progress" }))], [["0/0", "0", "0", "0%"], ["9/4", "9", "4", "100%"]], "as a value, with nothing to do, and with more than all");
		assertEqual(partsOf(mlt.valueNode({ done: 5 }, { kind: "progress" })), ["5", null, null, undefined], "with no end known it is busy and has no part");
		assertEqual(mlt.valueNode("half", { kind: "progress" }).textContent ?? mlt.valueNode("half", { kind: "progress" }), "half", "what is no progress is a text");
	},

	"the sections of a long list fold, keep that, and draw their rows when they open"() {
		const closedIds = new Set(["later"]), builtRows = [], listNode = testStage.appendChild(el("section-list"));
		const sectionList = new mlt.SectionList(listNode, { closedIds, build: (rowData) => { builtRows.push(rowData.id); return el("p", null, rowData.name); } });
		const planSections = (nowName) => [{ id: "now", name: nowName, count: 2, progress: { done: 1, total: 2 }, items: [{ id: "a", name: "Hall" }, { id: "b", name: "Yard" }] }, { id: "later", name: "Later", items: [{ id: "c", name: "Roof" }] }];
		sectionList.show(planSections("Now"));
		const [nowNode, laterNode] = listNode.children;
		assertEqual([nowNode.localName, nowNode.open, laterNode.open, builtRows], ["details", true, false, ["a", "b"]], "one open, and only its rows are drawn");
		assertEqual([nowNode.querySelector("summary > b").textContent, nowNode.querySelector("summary > .count").textContent, nowNode.querySelectorAll("summary > progress-line").length, laterNode.querySelectorAll("summary > .count").length], ["Now", "2", 1, 0], "the heads");
		laterNode.open = true;
		laterNode.dispatchEvent(new Event("toggle"));
		assertEqual([builtRows, laterNode.querySelector("index-list").textContent, closedIds.size], [["a", "b", "c"], "Roof", 0], "opened");
		nowNode.open = false;
		nowNode.dispatchEvent(new Event("toggle"));
		sectionList.show(planSections("Today"));
		assertEqual([[...closedIds], listNode.children[0] === nowNode, nowNode.open, nowNode.querySelector("b").textContent], [["now"], true, false, "Today"], "closed by the person, it stays so when the list comes anew");
		sectionList.show(planSections("Today").slice(1));
		assertEqual([...listNode.children].filter((sectionNode) => !sectionNode.inert).length, 1, "a section that is gone goes");
	},

	"a focused row of a section keeps the focus through a change of its data, of its section and of the rows before it"() {
		const listNode = testStage.appendChild(el("section-list")), sectionList = new mlt.SectionList(listNode, { build: (rowData) => mlt.itemNode({ name: rowData.name, command: "pick", argument: rowData.id }) });
		const showRows = (rowList, countText) => sectionList.show([{ id: "now", name: "Now", count: countText, items: rowList }]), focusedArgument = () => document.activeElement.dataset.arg;
		showRows([{ id: "a", name: "Hall" }, { id: "b", name: "Yard" }]);
		listNode.querySelector("[data-arg=b]").focus();
		showRows([{ id: "a", name: "Hall" }, { id: "b", name: "Yard, lit" }], "2");
		assertEqual(focusedArgument(), "b", "changed, and its section got a count");
		showRows([{ id: "new", name: "Attic" }, { id: "a", name: "Hall" }, { id: "b", name: "Yard, dark" }], "3");
		assertEqual(focusedArgument(), "b", "a row came before it");
	},

	"a section changes a row in place where it is told how"() {
		const listNode = testStage.appendChild(el("section-list")), sectionList = new mlt.SectionList(listNode, { build: (rowData) => el("p", null, rowData.name), update: (rowNode, rowData) => { rowNode.textContent = rowData.name; } });
		sectionList.show([{ id: "now", name: "Now", items: [{ id: "a", name: "Hall" }] }]);
		const rowNode = listNode.querySelector("p");
		sectionList.show([{ id: "now", name: "Now", items: [{ id: "a", name: "Hall, lit" }] }]);
		assertEqual([listNode.querySelector("p") === rowNode, rowNode.textContent], [true, "Hall, lit"], "the same element");
	},

	"each way of a sign-in says by itself whether it can be pressed"() {
		const listNode = testStage.appendChild(el("view-commands"));
		mlt.showWays(listNode, [{ id: "key", name: "Key of this browser", icon: "key" }, { id: "lamp", name: "Lamp house", state: "waiting" }, { id: "gate", name: "Gate", state: "unready" }, { id: "hall", name: "Hall", state: "refused", reason: "Not known there" }], { command: "sign-in" });
		assertEqual([...listNode.children].map((wayNode) => [wayNode.className, wayNode.getAttribute("mlt-click"), wayNode.dataset.arg ?? null, wayNode.getAttribute("aria-disabled"), wayNode.getAttribute("aria-busy")]), [
			["provider button-way-key", "sign-in", "key", null, null], ["provider button-way-lamp", null, null, "true", "true"], ["provider button-way-gate", null, null, "true", null], ["provider button-way-hall", "sign-in", "hall", null, null]
		], "ready, waiting, not ready, and refused, which may be tried again");
		assertEqual([listNode.children[0].dataset.i, listNode.children[1].dataset.i, listNode.children[3].querySelector("small").textContent, listNode.children[0].querySelectorAll("small").length], ["key", "key", "Not known there", 0], "the pictures and the reason");
	},

	"a way that changes its state keeps the focus and the others"() {
		const listNode = testStage.appendChild(el("view-commands")), keyWay = { id: "key", name: "Key" };
		mlt.showWays(listNode, [keyWay, { id: "lamp", name: "Lamp house" }]);
		const keyNode = listNode.firstElementChild;
		listNode.lastElementChild.focus();
		mlt.showWays(listNode, [keyWay, { id: "lamp", name: "Lamp house", state: "waiting" }]);
		assertEqual([listNode.firstElementChild === keyNode, document.activeElement === listNode.lastElementChild, listNode.lastElementChild.getAttribute("aria-busy")], [true, true, "true"], "after the press");
	},

	"a panel that did not change stays the same element, and a changed one is drawn anew"() {
		const { boardNode, panelBoard } = drawBoard(), [lampsNode, doorsNode] = boardNode.children;
		panelBoard.show([housePanels[0], { id: "doors", title: "Gates" }]);
		assertEqual([boardNode.children[0] === lampsNode, boardNode.children[1] === doorsNode, boardNode.children[1].querySelector("b").textContent], [true, false, "Gates"], "the panels");
	},

	"a figure that answers the pointer is reached inside a panel, and a press on it still opens the panel"() {
		const pressedNodes = [], figureNode = el("p", { tabindex: "0" }, "Two"), innerNode = el("button", null, "Off"), panelNode = drawPanel({ id: "lamps", title: "Lamps", command: "open" }, figureNode, innerNode), figureBox = (panelNode.scrollIntoView(), figureNode.getBoundingClientRect());
		assertEqual(document.elementFromPoint(figureBox.left + 5, figureBox.top + 5) === figureNode, true, "under the pointer");
		panelNode.querySelector("panel-head > button").addEventListener("click", () => pressedNodes.push("title"));
		innerNode.click();
		assertEqual(pressedNodes, [], "a press on a button inside");
		figureNode.click();
		assertEqual(pressedNodes, ["title"], "a press");
	},

	"a panel is dragged by its handle to the place of another, and the application hears of it once"() {
		const toldArrangements = [], { boardNode, panelBoard } = drawBoard({ onArrange: (newArrangement) => toldArrangements.push(newArrangement) });
		const handleOf = (panelId) => boardNode.querySelector(`[data-panel=${panelId}] drag-handle`), sendPointer = (targetNode, eventName, pointNode, eventData = {}) => {
			const pointBox = pointNode.getBoundingClientRect(), sentEvent = new PointerEvent(eventName, { bubbles: true, cancelable: true, button: 0, clientX: pointBox.left + pointBox.width / 2, clientY: pointBox.top + pointBox.height / 2, ...eventData });
			targetNode.dispatchEvent(sentEvent);
			return sentEvent;
		};
		const panelOf = (panelId) => boardNode.querySelector(`[data-panel=${panelId}]`), marksNow = () => [...boardNode.children].map((panelNode) => ["dragged", "drop-before", "drop-after"].filter((markName) => panelNode.classList.contains(markName)).join());
		assertEqual(handleOf("lamps").checkVisibility(), false, "no handle before the board is arranged");
		panelBoard.isArranging = true;
		boardNode.scrollIntoView();
		assertEqual([handleOf("lamps").checkVisibility(), handleOf("lamps").getAttribute("aria-hidden"), getComputedStyle(handleOf("lamps")).touchAction], [true, "true", "none"], "the handle, and the buttons are for the keys");
		assertEqual(sendPointer(handleOf("lamps"), "pointerdown", handleOf("lamps")).defaultPrevented, true, "no text is chosen by it");
		sendPointer(window, "pointermove", panelOf("lamps"));
		assertEqual(marksNow(), ["dragged", "", ""], "over its own place");
		sendPointer(window, "pointermove", panelOf("heat"));
		assertEqual([marksNow(), toldArrangements.length], [["dragged", "", "drop-after"], 0], "where it would go");
		sendPointer(window, "pointerup", panelOf("heat"));
		assertEqual([shownTitles(boardNode), toldArrangements, marksNow()], [["Doors", "Heat", "Lamps"], [{ order: ["doors", "heat", "lamps"], hidden: [] }], ["", "", ""]], "later");
		sendPointer(handleOf("lamps"), "pointerdown", handleOf("lamps"));
		sendPointer(window, "pointermove", panelOf("doors"));
		assertEqual(marksNow(), ["drop-before", "", "dragged"], "before it");
		sendPointer(window, "pointerup", panelOf("doors"));
		assertEqual([shownTitles(boardNode), toldArrangements.length], [["Lamps", "Doors", "Heat"], 2], "earlier");
		sendPointer(window, "pointermove", panelOf("heat"));
		assertEqual(marksNow(), ["", "", ""], "nothing follows the pointer once it is let go");
	},

	"a drag that is given up changes nothing"() {
		const toldArrangements = [], heardKeys = [], { boardNode, panelBoard } = drawBoard({ onArrange: (newArrangement) => toldArrangements.push(newArrangement) }), handleNode = boardNode.querySelector("drag-handle"), lastBox = () => boardNode.lastElementChild.getBoundingClientRect();
		panelBoard.isArranging = true;
		boardNode.scrollIntoView();
		const listenKeys = (keyEvent) => heardKeys.push(keyEvent.key);
		document.addEventListener("keydown", listenKeys, true);
		for (const endEvent of [new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }), new PointerEvent("pointercancel", { bubbles: true })]) {
			handleNode.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, button: 0 }));
			window.dispatchEvent(new PointerEvent("pointermove", { clientX: lastBox().left + 5, clientY: lastBox().top + 5 }));
			assertEqual(boardNode.lastElementChild.className, "drop-after", "on its way");
			document.body.dispatchEvent(endEvent);
			window.dispatchEvent(new PointerEvent("pointerup", { clientX: lastBox().left + 5, clientY: lastBox().top + 5 }));
			assertEqual([shownTitles(boardNode), toldArrangements.length, boardNode.querySelectorAll(".dragged, .drop-after").length], [["Lamps", "Doors", "Heat"], 0, 0], "given up");
		}
		document.removeEventListener("keydown", listenKeys, true);
		handleNode.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, button: 2 }));
		assertEqual([heardKeys, boardNode.querySelectorAll(".dragged").length], [[], 0], "the key closes nothing else, and another button of the mouse drags nothing");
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

document.title = `${failedCount ? `FAIL ${failedCount} of` : "PASS"} ${testReport.childElementCount} board tests`;
document.documentElement.dataset.testResult = failedCount ? "fail" : "pass";
