// Runs in board.html. A test passes when its function returns, and fails when it throws.

const mlt = await import(`${new URLSearchParams(location.search).get("library") ?? "../src"}/mlt261/index.js`);
const { EndList } = await import(`${new URLSearchParams(location.search).get("library") ?? "../src"}/mlt261/end-list.js`);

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

/** Every part whose size the library watches. */
const partMakers = {
	"board-panel": (hostNode) => new mlt.PanelBoard(hostNode.appendChild(el("panel-board")), { drawContent: () => el("p", null, "All") }).show(housePanels),
	"side-split": (hostNode) => new mlt.SidePane(hostNode, { label: "Notes" }),
	"item-calendar": (hostNode) => new mlt.ItemCalendar(hostNode, { label: "Routines", zone: "UTC", readEntries: async () => [] }),
	"output-list": (hostNode) => new mlt.OutputView(hostNode.appendChild(el("output-view")), { label: "Output" }).show([{ id: 1, text: "A line" }]),
	"talk-list": (hostNode) => new mlt.TalkView(hostNode.appendChild(el("talk-view")), { label: "Talk" })
};

const testCases = {
	"a panel has a title, its content and the age of what it shows"() {
		const panelNode = drawPanel({ id: "lamps", title: "Lamps", moment: new Date(Date.now() - 7200000).toISOString() }, el("p", null, "Two"));
		assertEqual([panelNode.localName, panelNode.dataset.panel, panelNode.querySelector("panel-head b").textContent, panelNode.querySelector("panel-body").textContent], ["board-panel", "lamps", "Lamps", "Two"], "its parts");
		assertEqual([panelNode.querySelectorAll("panel-head time").length, panelNode.querySelectorAll("panel-state, button").length], [1, 0], "an age, no state, and nothing to press");
	},

	"each state has its word, and what was read before stays under it"() {
		const stateWords = { loading: "Loading", old: "Not up to date", cut: "Incomplete", failed: "Not read", refused: "Not allowed", empty: "Nothing here" };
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

	"the application asks whether a panel is hidden, and brings that one back to its place"() {
		const toldArrangements = [], { boardNode, panelBoard } = drawBoard({ arrangement: { order: ["heat", "doors", "lamps"], hidden: ["doors", "lamps"] }, onArrange: (newArrangement) => toldArrangements.push(newArrangement) });
		assertEqual([shownTitles(boardNode), panelBoard.isHidden("doors"), panelBoard.isHidden("heat"), panelBoard.isHidden("gone")], [["Heat"], true, false, false], "which are hidden");
		panelBoard.bringBack("doors");
		assertEqual([shownTitles(boardNode), panelBoard.isHidden("doors"), panelBoard.isArranging], [["Heat", "Doors"], false, false], "in its place, and nothing is arranged");
		assertEqual(toldArrangements, [{ order: ["heat", "doors", "lamps"], hidden: ["lamps"] }], "the application is told once, and the other one stays hidden");
		panelBoard.bringBack("heat");
		assertEqual(toldArrangements.length, 1, "one that is not hidden changes nothing");
	},

	"a problem says what is wrong, why, and what to do next, without being opened"() {
		const rowNode = testStage.appendChild(mlt.problemNode({ id: "p1", level: "error", name: "The hall is dark", cause: "The fuse is out", next: "Put in a new fuse", moment: "2026-12-29T10:00:00Z", command: "open", argument: "p1" }, mlt.buttonNode("retry", "retry", { argument: "p1" })));
		assertEqual([rowNode.localName, rowNode.dataset.level, rowNode.dataset.i, getComputedStyle(rowNode.querySelector("problem-level"), "::after").content], ["problem-row", "error", "error", '"Error"'], "how bad it is, to see and to hear");
		assertEqual(["button b", "problem-cause", "problem-next"].map((partSelector) => rowNode.querySelector(partSelector).textContent), ["The hall is dark", "The fuse is out", "Put in a new fuse"], "its words");
		assertEqual([rowNode.querySelectorAll("time").length, [...rowNode.querySelectorAll("[mlt-click]")].map((commandNode) => `${commandNode.getAttribute("mlt-click")} ${commandNode.dataset.arg}`)], [1, ["open p1", "retry p1"]], "its moment and its commands");
		rowNode.scrollIntoView();
		const nodeAt = (innerNode) => { const innerBox = innerNode.getBoundingClientRect(); return document.elementFromPoint(innerBox.left + innerBox.width / 2, innerBox.top + innerBox.height / 2); };
		assertEqual([nodeAt(rowNode.querySelector("problem-cause")).getAttribute("mlt-click"), nodeAt(rowNode.querySelector(".button-retry")).className], ["open", "button-retry"], "a press on the row opens it, and one on its act does not");
	},

	"two blocks in one panel do not touch"() {
		const bodyNode = testStage.appendChild(el("board-panel", null, el("panel-body", null, el("p", null, "one"), el("p", null, "two")))).firstChild, [oneBox, twoBox] = [...bodyNode.children].map((partNode) => { partNode.style.margin = "0"; return partNode.getBoundingClientRect(); });
		assertEqual(twoBox.top - oneBox.bottom >= 4, true, "a gap");
		bodyNode.parentNode.remove();
	},

	"a problem with a name alone has no empty places, and a level nobody knows is a warning"() {
		const levelRow = testStage.appendChild(mlt.problemNode({ name: "Drop the hall", level: "danger", cause: "It cannot be undone" })), partTops = ["b", "problem-level", "problem-cause"].map((partName) => levelRow.querySelector(partName).getBoundingClientRect().top);
		assertEqual([levelRow.dataset.level, levelRow.dataset.i, partTops.join() === [...partTops].sort((oneTop, otherTop) => oneTop - otherTop).join()], ["danger", "danger", true], "danger, its word under the name");
		levelRow.remove();
		const rowNode = testStage.appendChild(mlt.problemNode({ name: "Dark", level: "odd" }));
		assertEqual([rowNode.dataset.level, rowNode.querySelectorAll("problem-cause, problem-next, problem-acts, time, button").length, rowNode.querySelector("b").textContent], ["warn", 0, "Dark"], "the row");
	},

	"an empty place says what comes there and offers the first step, and is gone while the list has a row"() {
		const placeNode = mlt.emptyNode({ icon: "calendar", name: "No lamps yet", text: "A lamp shows here once it is added." }, mlt.buttonNode("add", "add-lamp", { argument: "hall" }));
		const listNode = testStage.appendChild(el("index-list", { "data-none": "" }, el("index-header", null, "Lamps"), placeNode)), isSeen = () => placeNode.checkVisibility();
		assertEqual([placeNode.localName, placeNode.dataset.i, placeNode.querySelector("b").textContent, placeNode.querySelector("empty-text").textContent, placeNode.querySelector("button").getAttribute("mlt-click"), placeNode.querySelector("button").dataset.arg], ["empty-place", "calendar", "No lamps yet", "A lamp shows here once it is added.", "add-lamp", "hall"], "its words and its step");
		const [placeBox, listBox] = [placeNode, listNode].map((boxNode) => boxNode.getBoundingClientRect());
		assertEqual([isSeen(), getComputedStyle(listNode, "::after").content, Math.abs(placeBox.left + placeBox.right - listBox.left - listBox.right) < 2], [true, "none", true], "in a list with nothing but its head, in the middle of it, and the list says nothing beside it");
		const showLamps = (lampList) => { mlt.syncList(listNode, lampList, { build: ({ name }) => mlt.itemNode({ icon: "lamp", name, command: "open" }) }); listNode.getAnimations({ subtree: true }).forEach((nodeAnimation) => nodeAnimation.finish()); };
		showLamps([{ id: "hall", name: "Hall" }]);
		assertEqual(isSeen(), false, "with a row");
		listNode.querySelectorAll(".tile").forEach((rowNode) => rowNode.remove());
		assertEqual([isSeen(), listNode.contains(placeNode)], [true, true], "with none again");
		const plainNode = testStage.appendChild(mlt.emptyNode({ name: "Nothing" }));
		assertEqual([plainNode.children.length, plainNode.dataset.i], [1, undefined], "with a name alone it has no empty parts");
	},

	async "the shape of what is still read keeps its room at once, shows after a moment, and says so to a reader once"() {
		const listNode = testStage.appendChild(el("index-list", { style: { "inline-size": "400px" } }, el("index-header", null, "Lamps"), mlt.shapeNode("items", { count: 4 }))), shapeNode = listNode.lastElementChild, isSeen = () => shapeNode.checkVisibility({ visibilityProperty: true });
		const roomBefore = shapeNode.getBoundingClientRect().height;
		assertEqual([shapeNode.localName, shapeNode.dataset.shape, shapeNode.getAttribute("role"), shapeNode.querySelectorAll("wait-part").length, shapeNode.querySelector("wait-word"), isSeen(), roomBefore > 100], ["wait-shape", "items", "status", 4, null, false, true], "at once");
		await new Promise((longWait) => setTimeout(longWait, 150));
		assertEqual(isSeen(), false, "a quick answer comes before it");
		await new Promise((longWait) => setTimeout(longWait, 300));
		assertEqual([isSeen(), shapeNode.getBoundingClientRect().height === roomBefore, getComputedStyle(shapeNode.querySelector("wait-word"), "::after").content], [true, true, '"Loading…"'], "after a moment, and nothing has moved");
		mlt.syncList(listNode, [{ id: "hall" }], { build: () => mlt.itemNode({ icon: "lamp", name: "Hall", command: "open" }) });
		assertEqual(shapeNode.checkVisibility(), false, "a row takes its place in a list");
	},

	"each shape has its own parts, and one that nobody knows is a text"() {
		const partsOf = (...shapeWords) => { const shapeNode = testStage.appendChild(mlt.shapeNode(...shapeWords)); return [shapeNode.dataset.shape, shapeNode.querySelectorAll("wait-part").length, new Set([...shapeNode.querySelectorAll("wait-part")].map((partNode) => Math.round(partNode.getBoundingClientRect().top))).size]; };
		testStage.style.inlineSize = "600px";
		assertEqual([partsOf("table", { count: 4, columns: 3 }), partsOf("table"), partsOf("figures", { count: 2 }), partsOf("text"), partsOf("odd")], [["table", 12, 4], ["table", 9, 3], ["figures", 2, 1], ["text", 3, 3], ["text", 3, 3]], "the parts and their rows");
		testStage.style.inlineSize = "";
	},

	async "a picture opens large by a press, over a box that stays, and gives the focus back"() {
		const pageTemplates = new mlt.TemplateSet();
		pageTemplates.adopt(new DOMParser().parseFromString(await (await fetch("../src/mlt261/mlt-templates.html")).text(), "text/html"));
		const widePicture = el("canvas", { width: 1000, height: 10 }).toDataURL(), raisedCommands = [];
		const planeNode = testStage.appendChild(el("plane", { style: { "inline-size": "300px" } })), testPlane = new mlt.Plane(planeNode, { templates: pageTemplates }).onCommand(({ detail: { command: commandName } }) => raisedCommands.push(commandName));
		const boxScreen = testPlane.enter(new mlt.ScreenModal(pageTemplates)), typedNode = boxScreen.body.appendChild(el("input", { value: "typed" }));
		boxScreen.body.append(mlt.valueNode({ address: widePicture, text: "A lamp" }, { kind: "image" }), mlt.valueNode(widePicture, { kind: "image" }));
		const [namedButton, plainButton] = boxScreen.body.querySelectorAll(".picture-open"), openBox = () => document.querySelector("dialog.picture-box");
		assertEqual(namedButton.offsetWidth <= 300, true, "the button keeps to its place");
		namedButton.click();
		const largeNode = openBox().querySelector("img");
		await largeNode.decode();
		assertEqual([openBox().open, openBox().ariaLabel, openBox().querySelector("picture-text").textContent, largeNode.src === widePicture, largeNode.referrerPolicy, largeNode.offsetWidth > namedButton.offsetWidth, largeNode.offsetWidth <= innerWidth].join(), "true,A lamp,A lamp,true,no-referrer,true,true", "it is large, with its name, and inside the window");
		assertEqual([document.activeElement === openBox().querySelector(".button-close"), testPlane.view === boxScreen, typedNode.value].join(), "true,true,typed", "the box under it stays");
		const largeBox = openBox().getBoundingClientRect(), closeStyle = getComputedStyle(openBox().querySelector(".button-close"));
		assertEqual([Math.abs(largeBox.left + largeBox.right - innerWidth) < 20, Math.abs(largeBox.top + largeBox.bottom - innerHeight) < 20, closeStyle.display].join(), "true,true,flex", "in the middle of the window, and its button has a picture beside the word");
		largeNode.click();
		assertEqual(openBox()?.open, true, "a press on the picture keeps it");
		openBox().querySelector(".button-close").click();
		await new Promise((closeDone) => setTimeout(closeDone, 50));
		assertEqual([openBox(), document.activeElement === namedButton, raisedCommands.length].join(), ",true,0", "closed by its button");
		plainButton.click();
		assertEqual([openBox().ariaLabel, openBox().querySelector("picture-text")].join(), ",", "without a name it has no empty line");
		openBox().click();
		await new Promise((closeDone) => setTimeout(closeDone, 50));
		assertEqual([openBox(), document.activeElement === plainButton].join(), ",true", "closed by a press beside it");
		testPlane.destroy();
	},

	"a picture that opens large says so to a reader, and takes no room for it"() {
		const pictureButton = testStage.appendChild(mlt.pictureNode(el("canvas", { width: 40, height: 20 }).toDataURL(), "A lamp")), wordStyle = getComputedStyle(pictureButton, "::after");
		assertEqual([wordStyle.content, wordStyle.position, wordStyle.inlineSize, mlt.pictureNode("http://example.org/a.png")], ['"Show large"', "absolute", "1px", null], "its word, and none for an address that is not loaded");
	},

	"a path line has a step to each place above, and the place one is at is no step"() {
		const pathNode = testStage.appendChild(mlt.pathNode("Where you are", [{ name: "Houses", icon: "group", command: "open-houses" }, { name: "Hall", command: "open-house", argument: "h1" }, { name: "Lamp <b>", command: "open-lamp", argument: "l1" }]));
		const placeNode = pathNode.querySelector("[aria-current]");
		assertEqual([pathNode.localName, pathNode.ariaLabel, pathNode.querySelectorAll("ol > li").length], ["nav", "Where you are", 3], "a reader hears a list with its name");
		assertEqual([...pathNode.querySelectorAll("button")].map((stepButton) => [stepButton.type, stepButton.textContent, stepButton.dataset.i ?? null, stepButton.getAttribute("mlt-click"), stepButton.dataset.arg ?? null]), [["button", "Houses", "group", "open-houses", null], ["button", "Hall", null, "open-house", "h1"]], "the steps");
		assertEqual([placeNode.localName, placeNode.getAttribute("aria-current"), placeNode.textContent, placeNode.hasAttribute("mlt-click")], ["b", "page", "Lamp <b>", false], "the place itself");
	},

	"a path line stands in one row, and in a narrow place it goes on in the next and hides nothing"() {
		const longSteps = ["The houses of the northern garden", "Hall", "Ground floor", "w".repeat(80)].map((placeName) => ({ name: placeName, command: "open" })), stageNode = testStage.appendChild(el("div")), rowsOf = (stageWidth, pathSteps) => {
			stageNode.style.inlineSize = stageWidth;
			stageNode.replaceChildren(mlt.pathNode("Path", pathSteps));
			return [new Set([...stageNode.querySelectorAll("li")].map((stepNode) => Math.round(stepNode.getBoundingClientRect().top))).size > 1, stageNode.scrollWidth <= stageNode.clientWidth];
		};
		assertEqual([rowsOf("900px", longSteps.slice(0, 3)), rowsOf("300px", longSteps)], [[false, true], [true, true]], "more than one row, and nothing over the side");
		assertEqual([...stageNode.querySelectorAll("button")].map((stepButton) => stepButton.offsetHeight >= 2.4 * parseFloat(getComputedStyle(stepButton).fontSize) - 1), [true, true, true], "high enough for a finger beside others");
		assertEqual([...stageNode.querySelectorAll("li")].map((stepNode) => getComputedStyle(stepNode, "::after").content !== "none"), [true, true, true, false], "a mark after each step, so no row begins with one");
	},

	"in a panel the state has the word, and the shape is not said beside it"() {
		const panelNode = testStage.appendChild(mlt.panelNode({ id: "p1", title: "Lamps", state: "loading" }, mlt.shapeNode("figures", { count: 1 })));
		assertEqual([panelNode.querySelector("panel-body > wait-shape").getAttribute("role"), panelNode.querySelector("panel-state").className], ["status", "panel-loading"], "both are there");
		panelNode.querySelector("wait-shape").append(el("wait-word"));
		assertEqual(getComputedStyle(panelNode.querySelector("wait-word")).display, "none", "the word of the shape");
	},

	"an output that runs can be stopped from its bar, and one that has ended cannot"() {
		const levelOutput = new mlt.OutputView(testStage.appendChild(el("output-view")), { label: "Levels" }), lineLooks = () => [...testStage.querySelectorAll("output-line")].map((lineNode) => [lineNode.textContent, lineNode.dataset.level, lineNode.dataset.i, lineNode.querySelectorAll("problem-level").length].join(" "));
		levelOutput.show(["one", { text: "two", level: "warn" }]);
		const firstLooks = lineLooks(), keptLine = testStage.querySelector("output-line:last-child").firstChild;
		levelOutput.show(["one", { text: "two", level: "warn" }, { text: "three", level: "danger" }]);
		assertEqual([firstLooks, keptLine.isConnected, lineLooks()], [["one   0", "two warn warn 1"], true, ["one   0", "two warn warn 1", "three danger danger 1"]], "a line may have a level");
		levelOutput.show(["one", { text: "two", level: "warn" }, "three and more"]);
		assertEqual(lineLooks().at(-1), "three and more   0", "and lose it as it grows");
		testStage.querySelector("output-view").remove();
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

	"the title of a section stays at the top of what scrolls while its own rows are in sight"() {
		const scrollBox = testStage.appendChild(el("div", { style: { "block-size": "200px", "overflow-y": "auto" } })), listNode = scrollBox.appendChild(el("section-list"));
		new mlt.SectionList(listNode, { build: ({ id, name }) => mlt.itemNode({ icon: "info", name, command: "pick", argument: id }) })
			.show(["Now", "Later"].map((sectionName) => ({ id: sectionName, name: sectionName, items: Array.from({ length: 30 }, (emptySlot, rowIndex) => ({ id: `${sectionName}-${rowIndex}`, name: `Lamp ${rowIndex}` })) })));
		scrollBox.scrollIntoView();
		for (const sectionNode of listNode.children) {
			scrollBox.scrollTop += sectionNode.getBoundingClientRect().top - scrollBox.getBoundingClientRect().top + 400;
			const titleNode = sectionNode.querySelector("summary"), titleBox = titleNode.getBoundingClientRect();
			assertEqual([Math.abs(titleBox.top - scrollBox.getBoundingClientRect().top) <= 2, titleNode.contains(document.elementFromPoint(titleBox.left + titleBox.width / 2, titleBox.top + titleBox.height / 2))], [true, true], `${titleNode.textContent}: at the top, and over its rows`);
		}
		assertEqual(listNode.firstElementChild.querySelector("summary").getBoundingClientRect().bottom <= scrollBox.getBoundingClientRect().top, true, "the title of the section before left with its rows");
	},

	async "a time that stands is written again as the page changes its language, in its own form"() {
		const shownValues = [["2026-05-04T09:30:00Z", { kind: "moment" }], ["2026-05-04", { kind: "day" }], ["2026-05", { kind: "month" }], ["17:30", { kind: "clock" }], [{ from: "2026-05-04", to: "2026-05-09" }, { kind: "span" }], ["2020-05-04T09:30:00Z", { kind: "elapsed" }]];
		const drawValues = () => el("p", null, ...shownValues.map((valueArguments) => mlt.valueNode(...valueArguments)), ...mlt.textNodes("At 2026-05-04T09:30:00Z")), textsOf = (hostNode) => [...hostNode.querySelectorAll("time")].map((timeNode) => `${timeNode.textContent} | ${timeNode.title}`);
		const standingNode = testStage.appendChild(drawValues()), ownNode = testStage.appendChild(el("time", { datetime: "2026-05-04" }, "Monday")), englishTexts = textsOf(standingNode), firstTime = standingNode.querySelector("time");
		try {
			document.documentElement.lang = "de";
			await new Promise((resolveWait) => setTimeout(resolveWait));
			const germanTexts = textsOf(drawValues());
			assertEqual(textsOf(standingNode), germanTexts, "as if it were drawn now");
			assertEqual(germanTexts.filter((germanText, textIndex) => germanText === englishTexts[textIndex]), [], "every one differs from the English");
			assertEqual([standingNode.querySelector("time") === firstTime, ownNode.textContent], [true, "Monday"], "the same element, and a time of the application is left alone");
		} finally {
			document.documentElement.lang = "en";
		}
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

	async "panels that change size raise no error on the page, also where the place around the board is watched"() {
		const heardErrors = [], hearError = ({ message: errorMessage }) => heardErrors.push(errorMessage), watchedNode = testStage.appendChild(el("div", { style: { width: "900px" } })), outerObserver = new ResizeObserver(() => {});
		// a page with no window gives no animation frame
		const someFrames = () => new Promise((framesDone) => setTimeout(framesDone, 100));
		window.addEventListener("error", hearError);
		outerObserver.observe(watchedNode);
		const { boardNode, panelBoard } = drawBoard({ drawContent: ({ id: panelId }) => el("p", { style: { height: panelId === "doors" ? "300px" : "40px" } }) });
		watchedNode.append(boardNode);
		await someFrames();
		for (const boardWidth of ["500px", "300px", "900px"]) {
			watchedNode.style.width = boardWidth;
			await someFrames();
		}
		boardNode.querySelector("p").style.height = "500px";
		await someFrames();
		panelBoard.show([...housePanels, { id: "roof", title: "Roof" }]);
		await someFrames();
		window.removeEventListener("error", hearError);
		outerObserver.disconnect();
		assertEqual([heardErrors, boardNode.classList.contains("packed")], [[], true], "it is drawn, narrower, wider, with a higher panel and with one more");
	},

	async "a part that leaves the page as its sizes are told raises no error, and is watched again once it is back"() {
		const heardErrors = [], hearError = ({ message: errorMessage }) => heardErrors.push(errorMessage), someFrames = () => new Promise((framesDone) => setTimeout(framesDone, 100));
		window.addEventListener("error", hearError);
		try {
			for (const [partName, makePart] of Object.entries(partMakers)) {
				const hostNode = testStage.appendChild(el("div", { style: { "inline-size": "600px", "block-size": "300px" } }));
				makePart(hostNode);
				let toldWidth = 0;
				const firstTold = new ResizeObserver(([{ contentRect: toldBox }]) => { toldWidth = toldBox.width; firstTold.disconnect(); hostNode.remove(); });
				firstTold.observe(hostNode.querySelector(partName));
				await someFrames();
				assertEqual([toldWidth > 0, hostNode.isConnected, heardErrors], [true, false, []], partName);
			}
			const { boardNode } = drawBoard(), rowsNow = () => Number(boardNode.firstChild.style.getPropertyValue("--panel-rows"));
			await someFrames();
			const rowsBefore = rowsNow();
			boardNode.remove();
			boardNode.querySelector("p").style.height = "500px";
			await someFrames();
			testStage.append(boardNode);
			await someFrames();
			assertEqual([rowsBefore < 500, rowsNow() > 500], [true, true], "a panel that grew while it was away has its rows");
		} finally {
			window.removeEventListener("error", hearError);
		}
	},

	async "a kept screen that is hidden as the sizes of its parts are told raises no error, and its parts are watched again once it is back"() {
		const heardErrors = [], hearError = ({ message: errorMessage }) => heardErrors.push(errorMessage), someFrames = () => new Promise((framesDone) => setTimeout(framesDone, 100));
		const testPlane = new mlt.Plane(testStage.appendChild(el("plane", { style: { "inline-size": "600px", "block-size": "300px" } })), { templates: new mlt.TemplateSet() });
		class KeptScreen extends mlt.ScreenFullView {
			isKept = true;
			screen = el("screen", null, el("div", { style: { "inline-size": "600px", "block-size": "300px" } }));

			get name() {
				return "test-kept";
			}
		}
		window.addEventListener("error", hearError);
		try {
			for (const [partName, makePart] of Object.entries(partMakers)) {
				const keptScreen = new KeptScreen(), hostNode = keptScreen.screen.firstChild;
				makePart(hostNode);
				testPlane.enter(keptScreen);
				const watchedPart = hostNode.querySelector(partName), toldWidths = [];
				const firstTold = new ResizeObserver(([{ contentRect: toldBox }]) => { toldWidths.push(toldBox.width); firstTold.disconnect(); testPlane.enter(new KeptScreen()); });
				firstTold.observe(watchedPart);
				await someFrames();
				assertEqual([toldWidths[0] > 0, watchedPart.isConnected, watchedPart.checkVisibility(), heardErrors], [true, true, false, []], partName);
			}
			const boardScreen = new KeptScreen(), { boardNode } = drawBoard(), rowsNow = () => Number(boardNode.firstChild.style.getPropertyValue("--panel-rows"));
			boardScreen.screen.append(boardNode);
			testPlane.enter(boardScreen);
			await someFrames();
			const rowsBefore = rowsNow();
			testPlane.enter(new KeptScreen());
			boardNode.querySelector("p").style.height = "500px";
			await someFrames();
			testPlane.enter(boardScreen);
			await someFrames();
			assertEqual([rowsBefore < 500, rowsNow() > 500], [true, true], "a panel that grew out of sight has its rows");
		} finally {
			window.removeEventListener("error", hearError);
		}
	},

	async "a list whose lines get room, so that its end is in view, raises no error on the page"() {
		const heardErrors = [], hearError = ({ message: errorMessage }) => heardErrors.push(errorMessage), someFrames = () => new Promise((framesDone) => setTimeout(framesDone, 100));
		const hostNode = testStage.appendChild(el("div", { style: { display: "flex", "flex-direction": "column", "block-size": "200px", "inline-size": "150px" } })), listNode = el("div", { style: { flex: "1 1 0", "min-block-size": "0", overflow: "hidden auto", "line-height": "20px" } });
		const endList = new EndList(hostNode, listNode), newestButton = hostNode.querySelector(".button-newest"), drawLines = (lineCount) => endList.show(lineCount, (seenId) => lineCount - seenId, () => listNode.replaceChildren(...Array.from({ length: lineCount }, () => el("div", null, "A line that is broken into some more where the list is narrow"))));
		window.addEventListener("error", hearError);
		try {
			drawLines(7);
			await someFrames();
			listNode.scrollTop = 0;
			await someFrames();
			drawLines(8);
			await someFrames();
			assertEqual(newestButton.hidden, false, "away from the end the button leads there");
			hostNode.style.inlineSize = "900px";
			await someFrames();
			assertEqual([heardErrors, newestButton.hidden, listNode.offsetHeight], [[], true, 200], "all lines are in view, and the list has the room of the button");
		} finally {
			window.removeEventListener("error", hearError);
		}
	},

	"a panel stands right below the other from the first picture on"() {
		const { boardNode } = drawBoard();
		assertEqual([boardNode.classList.contains("packed"), [...boardNode.children].every((boardPanel) => Number(boardPanel.style.getPropertyValue("--panel-rows")) >= boardPanel.getBoundingClientRect().height)], [true, true], "with no frame between");
		testStage.style.scale = ".5";
		const smallBoard = drawBoard().boardNode;
		testStage.style.scale = "";
		assertEqual([...smallBoard.children].every((boardPanel) => Number(boardPanel.style.getPropertyValue("--panel-rows")) >= boardPanel.offsetHeight), true, "one that is still growing has the rows of its full height");
	},

	async "panels of unequal height leave no hole, and the eye reads them in their order"() {
		testStage.style.inlineSize = "900px";
		const panelHeights = { team: 60, machine: 300, disks: 80, tasks: 40, spending: 120, hosts: 30 }, { boardNode } = drawBoard({ drawContent: ({ id: panelId }) => el("div", { style: { "block-size": `${panelHeights[panelId]}px` } }) }, Object.keys(panelHeights).map((panelId) => ({ id: panelId, title: panelId })));
		const nextLayout = () => new Promise((resolveNow) => { const layoutObserver = new ResizeObserver(() => { layoutObserver.disconnect(); setTimeout(resolveNow); }); layoutObserver.observe(boardNode); });
		const boxesNow = () => [...boardNode.children].map((boardPanel) => boardPanel.getBoundingClientRect()), boardGap = parseFloat(getComputedStyle(boardNode).columnGap);
		const holesNow = () => boxesNow().flatMap((upperBox, upperIndex, boxList) => {
			const lowerBox = boxList.slice(upperIndex + 1).find(({ left: lowerLeft }) => Math.abs(lowerLeft - upperBox.left) < 1);
			return lowerBox && Math.abs(lowerBox.top - upperBox.bottom - boardGap) > 1.5 ? [lowerBox.top - upperBox.bottom] : [];
		});
		const isInOrder = () => boxesNow().every((panelBox, panelIndex, boxList) => panelIndex === 0 || panelBox.top > boxList[panelIndex - 1].top || (panelBox.top === boxList[panelIndex - 1].top && panelBox.left > boxList[panelIndex - 1].left));
		try {
			await nextLayout();
			assertEqual([new Set(boxesNow().map(({ left: panelLeft }) => Math.round(panelLeft))).size > 1, holesNow(), isInOrder()], [true, [], true], "side by side, with the gap alone between them");
			boardNode.querySelector("[data-panel=team] panel-body > div").style.blockSize = "200px";
			await nextLayout();
			assertEqual([holesNow(), isInOrder()], [[], true], "and after one has grown");
		} finally {
			testStage.style.removeProperty("inline-size");
		}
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
