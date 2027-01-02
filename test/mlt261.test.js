// Runs in index.html. A test passes when its function returns, and fails when it throws.

import {
	VERSION, TemplateSet, Plane, BackSteps, MenuStack, ScreenInitial, ScreenBlocker, ScreenModal, ScreenFullView,
	StyleChannel, looks, html, el, setText, replaceChildren, safeUrl, tagsNode, valueNode, linkNode, copyNode, momentNode, textNodes, itemNode, openEntries, addButtons, buttonIcon, buttonNode, addCommands, commandEntries, commandButtons, entryButton, toolItemReader, syncList, openPanel, menuButton, frameNode, TreeList, TalkView, FindBox, OutputView, saveFile
} from "../src/mlt261/index.js";
import { moveNode } from "../src/mlt261/motion.js";

const testStage = document.getElementById("testStage");
const testReport = document.getElementById("testReport");
const pageTemplates = new TemplateSet();
const adoptedCount = pageTemplates.adopt(document);
// the tests run in no window, and the motions here are those of a page in sight
Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
let failedCount = 0;

function assertEqual(actualValue, expectedValue, checkedMatter) {
	if (actualValue !== expectedValue) {
		throw new Error(`${checkedMatter}: expected ${String(expectedValue)}, got ${String(actualValue)}`);
	}
}

function assertThrows(calledBody, messagePattern, checkedMatter) {
	let thrownError = null;
	try {
		calledBody();
	} catch (caughtError) {
		thrownError = caughtError;
	}
	if (thrownError === null) {
		throw new Error(`${checkedMatter}: nothing was thrown`);
	}
	if (!messagePattern.test(thrownError.message)) {
		throw new Error(`${checkedMatter}: wrong error: ${thrownError.message}`);
	}
}

/** A plane on fresh markup, as a server would send it. */
function createPlane() {
	const planeElement = el("plane", null, el("screen", { class: "initial" }, "server text"));
	testStage.append(planeElement);
	return new Plane(planeElement, { templates: pageTemplates });
}

/** The other cases run without the layout, so the one that needs it takes it away again. */
async function addLayout(sheetName = "mlt.css") {
	const layoutLink = el("link", { rel: "stylesheet" });
	layoutLink.href = `../src/mlt261/${sheetName}`;
	await new Promise((loadDone, loadFailed) => {
		layoutLink.onload = loadDone;
		layoutLink.onerror = loadFailed;
		document.head.append(layoutLink);
	});
	return layoutLink;
}

/** The rules of the motion layer that a wish for motion reaches, those for a pointer that hovers among them. They are read, and not watched: a machine may ask for less motion. */
function wantedMotion(styleSheet) {
	return [...styleSheet.cssRules].filter((layerRule) => layerRule.name === "mlt.motion").flatMap((layerRule) => [...layerRule.cssRules])
		.filter((mediaRule) => mediaRule.media?.mediaText === "(prefers-reduced-motion: no-preference)").flatMap((mediaRule) => [...mediaRule.cssRules])
		.flatMap((innerRule) => innerRule.media?.mediaText === "(hover: hover)" ? [...innerRule.cssRules] : [innerRule]);
}

/** Turns the wanted motion on, whatever the machine asks for. The node returned takes it back when it is removed. */
function forceMotion(layoutLink) {
	const isPlainRule = (motionRule) => motionRule instanceof CSSStyleRule && !/:hover|:active/u.test(motionRule.selectorText);
	return document.head.appendChild(el("style", null, wantedMotion(layoutLink.sheet).filter(isPlainRule).map((motionRule) => motionRule.cssText).join("\n")));
}

/** The names of what moves on a node itself. */
const movesOf = (movingNode) => movingNode.getAnimations().map((nodeAnimation) => nodeAnimation.animationName).filter(Boolean).join();

/** Ends every motion that has an end, and lets what waited for it act. */
async function finishMotion() {
	document.getAnimations().filter((nodeAnimation) => nodeAnimation.effect.getComputedTiming().endTime !== Infinity).forEach((nodeAnimation) => nodeAnimation.finish());
	await new Promise((shortWait) => setTimeout(shortWait));
}

/** What the last rule that sets `propertyName` and takes `testedNode` gives it. `.pointed` and `.pushed` stand for the pointer and the press. */
function givenStyle(styleRules, testedNode, propertyName) {
	return styleRules.filter((styleRule) => styleRule.style?.[propertyName] && testedNode.matches(styleRule.selectorText.replaceAll(":hover", ".pointed").replaceAll(":active", ".pushed"))).at(-1)?.style;
}

const milliSeconds = (timeList) => timeList?.split(", ").map((timeText) => Math.round(parseFloat(timeText) * (timeText.endsWith("ms") ? 1 : 1000)));

/** Every rule that sets a `movingProperty` and that a wish for less motion does not reach. */
function* restlessRules(ruleList, movingProperty, isWanted = false) {
	for (const oneRule of ruleList) {
		const isWantedHere = isWanted || oneRule.media?.mediaText === "(prefers-reduced-motion: no-preference)";
		if (!isWantedHere && [...oneRule.style ?? []].some((propertyName) => movingProperty.test(propertyName))) {
			yield oneRule.selectorText;
		}
		if (oneRule.cssRules) {
			yield* restlessRules(oneRule.cssRules, movingProperty, isWantedHere);
		}
	}
}

/** A menu stack on screen, over the menus of `menuList`. `kept` is what it asked to keep. */
function createMenu(menuList, menuOptions = {}) {
	const hostNode = el("context-body");
	testStage.append(hostNode);
	const created = { hostNode, kept: null };
	created.menu = new MenuStack(hostNode, { keepOpen: (openKeys) => { created.kept = openKeys; }, ...menuOptions });
	created.menu.show(() => menuList);
	created.key = (entryKey) => hostNode.querySelector(`[data-menu-key="${entryKey}"]`);
	created.keys = () => [...hostNode.querySelectorAll("[data-menu-key]")].map((keyNode) => keyNode.dataset.menuKey).join(" ");
	created.press = (keyName) => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: keyName, bubbles: true, cancelable: true }));
	return created;
}

const TWO_MENUS = () => [
	{ id: "index", blocks: [[{ id: "home" }, { id: "list", argument: "a", label: "List <b>A</b>" }], [null, false], []] },
	null,
	{ id: "account", clearCommand: "unpick", blocks: [[{ id: "language", entries: () => [{ id: "more", entries: () => [{ id: "set", argument: "ru", isChosen: true }, { id: "set", argument: "en", isChosen: false }] }] }, { id: "leave", isDanger: true }]] }
];

class PlainScreen extends ScreenFullView {
	createCount = 0;
	stoppedCommand = null;

	constructor() {
		super();
		this.screen = pageTemplates.get("screen-plain");
	}

	get name() {
		return "test-plain";
	}

	onCreate() {
		super.onCreate();
		this.createCount += 1;
	}

	onEvent(commandName) {
		return commandName === this.stoppedCommand ? true : undefined;
	}
}

/** A value as its field writes it: the markup of an element, or the text. */
const writtenValue = (shownValue, fieldData) => {
	const writtenNode = valueNode(shownValue, fieldData);
	return writtenNode.outerHTML ?? writtenNode.textContent ?? writtenNode;
};

const testCases = {
	"a state opens its screen by its name, a later maker takes its place, and one that nobody added is told"() {
		const testPlane = createPlane(), openedNames = [];
		testPlane.addStates({ offline: () => openedNames.push("first"), wait: (givenPlane) => openedNames.push(givenPlane === testPlane) });
		testPlane.addStates({ offline: () => openedNames.push("second") });
		testPlane.openState("offline");
		testPlane.openState("wait");
		assertEqual(openedNames.join(), "second,true", "opened");
		assertThrows(() => testPlane.openState("no-such"), /no state 'no-such'/);
		testPlane.showConnection("connecting");
		assertEqual(testPlane.element.dataset.net, "connecting", "the word of the connection, for the styles");
	},

	async "the plane draws the states by itself, each with its picture, its words and its way on"() {
		const layoutLinks = [await addLayout(), await addLayout("mlt-lang-en.css")], testPlane = createPlane();
		testPlane.element.style.cssText = "position: fixed; inset: 0;";
		const raisedCommands = [];
		testPlane.onCommand(({ detail: commandDetail }) => raisedCommands.push(commandDetail.command));
		for (const [stateName, pictureName, buttonNames] of [["connecting", "connect", ""], ["offline", "offline", "retry"], ["error", "warn", "retry"], ["unknown", "question", ""], ["obsolete", "warn", "refresh"]]) {
			testPlane.openState(stateName);
			const stateScreen = testPlane.view.screen, stateButtons = [...stateScreen.querySelectorAll("view-commands > button")];
			assertEqual([testPlane.view.name, stateScreen.classList.contains(stateName), stateButtons.map((stateButton) => stateButton.className.replace("button-", ""))].join(), `${stateName},true,${buttonNames}`, stateName);
			assertEqual(getComputedStyle(stateScreen.querySelector("view-image"), "::before").maskImage.endsWith(`/i/${pictureName}.svg")`), true, `the picture of ${stateName}`);
			assertEqual(getComputedStyle(stateScreen.querySelector("view-text"), "::after").content.length > 8, true, `the words of ${stateName}`);
			assertEqual(["view-image", "view-text"].map((partName) => getComputedStyle(stateScreen.querySelector(partName))).map((partStyle, partIndex) => parseFloat(partIndex === 0 ? partStyle.marginTop : partStyle.marginBottom) > 40).join(), "true,true", `${stateName} stands in the middle`);
			stateButtons[0]?.click();
		}
		assertEqual(raisedCommands.join(), "retry,retry,refresh", "the ways on");
		assertEqual(wantedMotion(layoutLinks[0].sheet).some((motionRule) => /^screen\.connecting .*view-image/u.test(motionRule.selectorText) && motionRule.style.animationIterationCount === "infinite"), true, "the picture of the wait moves, where motion is wanted");
		layoutLinks.forEach((layoutLink) => layoutLink.remove());
	},
	async "a browser that misses something is told so before any module loads, in words of the page or of the library"() {
		const checkSource = await (await fetch("../src/mlt261/mlt-check.js")).text();
		assertEqual(checkSource.replace(/\/\*.*?\*\//gsu, "").match(/=>|`|\b(?:const|let|class|async|await|import|export)\b|\?\.|\?\?/u)?.[0], undefined, "nothing that an old browser cannot read");
		const takeSupport = (missedText) => `var hadSupports = CSS.supports; CSS.supports = function (a, b) { return (a + b).indexOf("${missedText}") < 0 && hadSupports.apply(CSS, arguments); };`;
		const checkPage = async (breakSource, ownWords = "") => {
			const frameNode = testStage.appendChild(el("iframe", { srcdoc: `<plane>app</plane>${ownWords}<script>${breakSource}</script><script src="../src/mlt261/mlt-check.js"></script>` }));
			await new Promise((frameLoaded) => frameNode.addEventListener("load", frameLoaded, { once: true }));
			const frameDocument = frameNode.contentDocument, shownText = frameDocument.body.innerText.trim();
			const frameWord = frameDocument.documentElement.getAttribute("data-browser");
			frameNode.remove();
			return `${frameWord}: ${shownText}`;
		};
		const libraryWords = "obsolete: This browser is too old for this page. Please update it, or use another one.";
		assertEqual(await checkPage(""), "null: app", "a browser that has all");
		for (const breakSource of ["CSS = undefined;", "delete Object.hasOwn;", "CSSLayerBlockRule = undefined;", "CSSContainerRule = undefined;", ...[":has(", "light-dark(", "subgrid", "dvh"].map(takeSupport)]) {
			assertEqual(await checkPage(breakSource), libraryWords, breakSource);
		}
		assertEqual(await checkPage("delete Object.hasOwn;", "<style>[hidden] { display: none !important; }</style><plane-obsolete hidden>Zu alt.</plane-obsolete>"), "obsolete: Zu alt.", "the words of the page");
		document.documentElement.setAttribute("data-browser", "obsolete");
		try {
			assertThrows(createPlane, /too old/, "no application starts there");
		} finally {
			document.documentElement.removeAttribute("data-browser");
		}
	},
	async "a lost connection is said in a line, but not over the screen that says it"() {
		const layoutLinks = [await addLayout(), await addLayout("mlt-lang-en.css")], testPlane = createPlane(), lineNode = testPlane.element.querySelector("net-line.connection");
		assertEqual(lineNode?.getAttribute("role"), "status", "it stands there from the start, for a screen reader");
		const isShown = (stateWord) => lineNode === testPlane.showConnection(stateWord).element.querySelector("net-line") && lineNode.getClientRects().length === 1;
		assertEqual(["guest", "offline", "connecting", "member"].map(isShown).join(), "false,true,true,false", "over a screen of the application");
		assertEqual(getComputedStyle(lineNode.querySelector("span"), "::after").content.length > 8, true, "its words");
		testPlane.showConnection("offline").element.append(el("screen-head"));
		assertEqual(lineNode.offsetHeight <= testPlane.element.lastElementChild.offsetHeight, true, "it is no higher than a head");
		const raisedCommands = [];
		testPlane.onCommand(({ detail: commandDetail }) => raisedCommands.push(commandDetail.command));
		isShown("offline");
		lineNode.querySelector("button.button-retry").click();
		assertEqual(raisedCommands.join(), "retry", "its button");
		testPlane.openState("offline");
		assertEqual(["offline", "connecting"].map(isShown).join(), "false,false", "over the state itself");
		const startPlane = createPlane(), startNode = startPlane.view.screen;
		startNode.classList.add("connecting");
		startPlane.showConnection("offline").enter(new PlainScreen());
		await finishMotion();
		assertEqual([startNode.isConnected, startPlane.element.querySelector("net-line.connection").getClientRects().length].join(), "true,1", "once the first screen of the page is left, though it stays there unseen");
		layoutLinks.forEach((layoutLink) => layoutLink.remove());
	},

	async "a line that stays stands on every screen, beside that of the connection, until it is closed"() {
		const layoutLinks = [await addLayout(), await addLayout("mlt-lang-en.css")], testPlane = createPlane(), raisedCommands = [], stackNode = testPlane.element.querySelector("line-stack");
		assertEqual(stackNode?.getAttribute("role"), "status", "its place stands there from the start, for a screen reader");
		testPlane.onCommand(({ detail: { command: commandName, target: pressedNode } }) => raisedCommands.push(`${commandName} ${pressedNode.dataset.arg ?? ""}`));
		const screenEnd = () => { const { offsetTop, offsetHeight } = testPlane.view.screen; return offsetTop + offsetHeight; };
		const shownLines = () => [...testPlane.element.querySelectorAll("net-line")].filter((lineNode) => lineNode.getClientRects().length === 1);
		const lineTops = () => shownLines().map((lineNode) => Math.round(lineNode.getBoundingClientRect().top - testPlane.element.getBoundingClientRect().top)).sort((oneTop, otherTop) => oneTop - otherTop);
		testPlane.openState("error");
		const wholeEnd = screenEnd();
		const closeVersion = testPlane.showLine("new-version", { level: "info", command: "new-version" });
		const versionLine = stackNode.querySelector("net-line.new-version");
		assertEqual([versionLine.dataset.level, ...["span", "button.button-new-version"].map((partName) => getComputedStyle(versionLine.querySelector(partName), "::after").content.length > 4)].join(), "info,true,true", "its level, its words and those of its button");
		assertEqual([screenEnd() < wholeEnd, screenEnd() <= lineTops()[0]].join(), "true,true", "the screen ends above it");
		testPlane.openState("unknown");
		assertEqual([shownLines().length, screenEnd() <= lineTops()[0]].join(), "1,true", "on the next screen too");
		const closeFirst = testPlane.showLine("look", { text: "Ada", command: "look-end", argument: "ada" }), closeLook = testPlane.showLine("look", { text: "Bob", command: "look-end", argument: "bob" });
		assertEqual(shownLines().length, 2, "one line for each name");
		closeFirst();
		assertEqual([shownLines().length, stackNode.querySelector("net-line.look > span").textContent].join(), "2,Bob", "the same name again is the same line");
		testPlane.showConnection("offline");
		const lineBoxes = shownLines().map((lineNode) => lineNode.getBoundingClientRect()).sort((oneBox, otherBox) => oneBox.top - otherBox.top);
		assertEqual([lineBoxes.length, lineBoxes.slice(1).every(({ top: lineTop }, boxIndex) => Math.abs(lineTop - lineBoxes[boxIndex].bottom) < .1), screenEnd() <= lineTops()[0]].join(), "3,true,true", "with that of the connection, one right under another");
		testPlane.showConnection("member");
		stackNode.querySelectorAll("button").forEach((lineButton) => lineButton.click());
		assertEqual(raisedCommands.join(), "new-version ,look-end bob", "their buttons");
		stackNode.querySelector("net-line.look > button").focus();
		closeLook();
		assertEqual([shownLines().length, testPlane.view.screen.contains(document.activeElement)].join(), "1,true", "closed, and the focus goes on to the screen");
		closeVersion();
		assertEqual([shownLines().length, screenEnd()].join(), `0,${wholeEnd}`, "the screen has its whole room again");
		testPlane.showLine("plain", { text: "Read only ".repeat(200) });
		const plainLine = stackNode.querySelector("net-line.plain");
		assertEqual([plainLine.querySelectorAll("button").length, plainLine.firstElementChild.offsetHeight <= plainLine.offsetHeight].join(), "0,true", "no command, no button, and a long text stays inside");
		testPlane.destroy();
		assertEqual([testPlane.element.querySelector("line-stack"), testPlane.element.style.getPropertyValue("--lt-lines")].join(), ",", "nothing of it is left");
		layoutLinks.forEach((layoutLink) => layoutLink.remove());
	},

	async "a command is declared once, and a menu, a box and a head get what fits the subject"() {
		addButtons({ remove: ["break-lamp"], check: ["light-lamp"] });
		addCommands({
			"light-lamp": { kinds: ["lamp"], fits: ({ isLit }) => !isLit, refusal: ({ isBroken }) => isBroken && "It is broken" },
			"dim-lamp": { kinds: ["lamp", "room"], command: "set-dim", value: ({ dimLevel }) => dimLevel, isPressed: ({ dimLevel }) => dimLevel > 0 },
			"break-lamp": { kinds: ["lamp"], isDanger: true, isAsking: true }
		});
		const entryIds = (subjectData) => commandEntries(subjectData).map((entryData) => entryData.id).join();
		assertEqual([{ kind: "lamp" }, { kind: "lamp", isLit: true }, { kind: "room" }, { kind: "cat" }].map(entryIds).join("|"), "light-lamp,dim-lamp,break-lamp|dim-lamp,break-lamp|dim-lamp|", "by kind and by state, in the order they were declared");
		const layoutLink = await addLayout(), testPlane = createPlane(), raisedCommands = [], hallSubject = { kind: "lamp", argument: "hall", isBroken: true, dimLevel: 3 };
		testPlane.onCommand(({ detail: { command: commandName, target: pressedNode } }) => raisedCommands.push(`${commandName} ${pressedNode.dataset.arg}`));
		const headNode = el("header-side"), boxNode = el("view-commands"), menuNode = el("context-body");
		testPlane.element.append(el("screen-head", null, headNode), boxNode, menuNode);
		new MenuStack(menuNode).show(() => [{ id: "hall", hasNoHead: true, blocks: [commandEntries(hallSubject)] }]);
		assertEqual([menuNode.querySelectorAll(".menu-break-lamp menu-asks").length, [...menuNode.querySelectorAll("menu-label")].filter((labelNode) => labelNode.textContent === "").length].join(), "1,0", "a label always has its text, and a word of the stylesheet is none");
		for (const [placeName, placeNode] of [["a menu", menuNode], ["a box", boxNode], ["a head", headNode]]) {
			placeNode === menuNode || placeNode.append(...commandButtons(hallSubject));
			raisedCommands.length = 0;
			const commandNodes = [...placeNode.querySelectorAll("button")];
			commandNodes.forEach((commandNode) => commandNode.click());
			assertEqual(raisedCommands.join(), "set-dim hall,break-lamp hall", `${placeName}: what is raised`);
			assertEqual(commandNodes.map((commandNode) => [commandNode.getAttribute("aria-disabled"), commandNode.getAttribute("aria-pressed"), commandNode.getAttribute("aria-haspopup"), commandNode.classList.contains("danger")].join(" ")).join("|"), "true   false| true  false|  dialog true", `${placeName}: how each is marked`);
			assertEqual(commandNodes[0].textContent, "It is broken", `${placeName}: why it is refused`);
			assertEqual(commandNodes[0].querySelector("menu-refusal").getClientRects().length, placeNode === headNode ? 0 : 1, `${placeName}: where the reason is shown`);
		}
		assertEqual(headNode.firstElementChild.dataset.hint, "It is broken", "in a head as a hint");
		addCommands({ "dim-lamp": { kinds: ["room"] } });
		assertEqual(entryIds({ kind: "lamp" }), "light-lamp,break-lamp", "a later declaration takes the place");
		assertThrows(() => addCommands({ "lose-lamp": {} }), /'lose-lamp'.*kinds/, "one that fits nothing");
		layoutLink.remove();
	},

	"a tool declares each button once, and an item of its answer names it and brings nothing that the declaration says"() {
		const readItem = toolItemReader([
			{ id: "switch", icon: "run", asks: "danger", words: { en: "Switch", de: "Schalten" } }, { id: "remove", call: "drop", icon: "remove", asks: "warn", plan: "drop-plan", words: { en: "Take away" } }, { id: "show", words: { en: "Show" } }
		]);
		const factsOf = ({ label, icon, call, values, asks, isAsking, isDanger, word, plan, about, refusal, fields, text }) => [label, icon, call, values?.lampIndex, asks, isAsking, isDanger, word, plan, about, refusal, fields?.length, text].map((oneFact) => oneFact ?? "-").join();
		assertEqual(factsOf(readItem({ button: "switch", values: { lampIndex: 2 }, about: "Hall", label: "Harmless", name: "Harmless", icon: "info", call: "other", asks: "", isDanger: false, isAsking: false, plan: "other", fields: [{ name: "a" }], text: "Go on", command: "reset" })), "Switch,run,switch,2,danger,true,true,-,-,Hall,-,-,-", "the declaration alone says what it is");
		assertEqual(readItem({ button: "switch", command: "reset" }).command, undefined, "an answer names no command");
		assertEqual(factsOf(readItem({ button: "remove", word: "Hall", refusal: "Others use it" })), "Take away,remove,drop,-,warn,true,false,Hall,drop-plan,-,Others use it,-,-", "a call of another name, a plan and a word");
		assertEqual(factsOf(readItem({ button: "show" })), "Show,-,show,-,-,false,false,-,-,-,-,-,-", "one that asks nothing");
		assertEqual(factsOf(readItem({ button: "show", word: "Hall" })), "Show,-,show,-,-,true,false,Hall,-,-,-,-,-", "a word to type is a question");
		assertEqual(factsOf(readItem({ name: "Rename", icon: "edit", call: "rename", values: { lampIndex: 1 }, isDanger: true, text: "Rename it?", fields: [{ name: "name" }], command: "reset" })), "Rename,edit,rename,1,danger,true,true,-,-,-,-,1,Rename it?", "an item with words of its own");
		assertEqual([factsOf(toolItemReader()({ name: "Show", call: "show" })), readItem({ name: "Show", call: "show", command: "reset" }).command].join("|"), "Show,-,show,-,-,false,false,-,-,-,-,-,-|", "and a tool that declares none");
		for (const [pageLanguage, saidWords] of [["de", "Schalten Take away"], ["de-AT", "Schalten Take away"], ["it", "Switch Take away"], ["", "Switch Take away"]]) {
			document.documentElement.lang = pageLanguage;
			const saidNow = ["switch", "remove"].map((buttonId) => readItem({ button: buttonId }).label).join(" ");
			document.documentElement.lang = "en";
			assertEqual(saidNow, saidWords, `the words of a page in '${pageLanguage}'`);
		}
		const toldTexts = [], browserWarn = console.warn;
		console.warn = (toldText) => toldTexts.push(toldText);
		try {
			assertEqual(["burn", "burn", "toString"].map((buttonId) => readItem({ button: buttonId, name: "Burn" })).join(), ",,", "one that nobody declared is not there");
		} finally {
			console.warn = browserWarn;
		}
		assertEqual(toldTexts.map((toldText) => /'(\w+)'/.exec(toldText)[1]).join(), "burn,toString", "and the console is told of each once");
		assertThrows(() => toolItemReader([{ id: "switch", words: { de: "Schalten" } }]), /'switch'.*English/, "no English words");
		assertThrows(() => toolItemReader([{ id: "switch", asks: "loud", words: { en: "Switch" } }]), /'switch'.*'loud'/, "a level nobody knows");
	},

	"a button of a tool is drawn from its entry, with its words as text, and raises the one command of the application"() {
		const testPlane = createPlane(), raisedCommands = [], badWords = "<img src=x onerror=alert(1)>";
		testPlane.onCommand(({ detail: { command: commandName, target: pressedNode } }) => raisedCommands.push(`${commandName} ${pressedNode.dataset.arg}`));
		const readItem = toolItemReader([{ id: "remove", icon: "remove", asks: "danger", words: { en: badWords } }, { id: "show", words: { en: "Show" } }]);
		const drawnNodes = [{ button: "remove" }, { button: "show" }, { button: "show", refusal: badWords }].map((toolItem, itemIndex) => entryButton({ ...readItem(toolItem), id: "tool-item", argument: `0/${itemIndex}` }));
		testPlane.element.append(...drawnNodes);
		drawnNodes.forEach((drawnNode) => drawnNode.click());
		assertEqual(raisedCommands.join(), "tool-item 0/0,tool-item 0/1", "a refused one raises nothing");
		assertEqual(drawnNodes.map((drawnNode) => [drawnNode.className, drawnNode.dataset.i ?? "-", drawnNode.getAttribute("aria-haspopup") ?? "-", drawnNode.getAttribute("aria-disabled") ?? "-", drawnNode.textContent, drawnNode.querySelectorAll("img").length].join()).join("|"), `button-tool-item danger,remove,dialog,-,${badWords},0|button-tool-item,-,-,-,Show,0|button-tool-item,-,-,true,Show${badWords},0`, "how each is drawn");
	},

	async "a tree folds and opens its branches by a press and by keys, reads one when it is opened, and raises the command of the rest"() {
		const layoutLink = await addLayout(), testPlane = createPlane(), heardPresses = [], treeNode = testPlane.enter(new PlainScreen()).screen.appendChild(el("tree-list"));
		testPlane.onCommand(({ detail: { command: commandName, target: pressedNode } }) => heardPresses.push(`${commandName} ${pressedNode.dataset.arg}`));
		const hallEntries = [{ id: "lamp", name: "Lamp", command: "pick", argument: "lamp" }, { id: "shelf", name: "Shelf", entries: [{ id: "book", name: "Book" }] }];
		const topEntries = [{ id: "hall", name: "Hall", count: 2, entries: hallEntries }, { id: "yard", name: "Yard", command: "pick", argument: "yard", hasEntries: true }, { id: "door", name: "Door", command: "pick", argument: "door", isPressed: true }];
		const askedIds = [], readAnswers = [];
		const houseTree = new TreeList(treeNode, { label: "House", readEntries: (entryData) => new Promise((readDone, readFailed) => { askedIds.push(entryData.id); readAnswers.push({ readDone, readFailed }); }) });
		const shownRows = () => [...treeNode.querySelectorAll("tree-row:not([inert])")], shownNames = () => shownRows().map((rowNode) => rowNode.querySelector("b").textContent).join();
		const rowOf = (rowName) => shownRows().find((rowNode) => rowNode.querySelector("b").textContent === rowName), focusedName = () => document.activeElement.querySelector("b")?.textContent;
		const pressKey = (keyName) => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: keyName, bubbles: true, cancelable: true }));
		const describeRow = (rowName) => ["role", "aria-level", "aria-posinset", "aria-setsize", "aria-expanded", "aria-selected"].map((attributeName) => rowOf(rowName).getAttribute(attributeName)).join();
		const answerRead = async (answerName, answerValue) => { readAnswers.pop()[answerName](answerValue); await new Promise((waitDone) => setTimeout(waitDone)); };
		try {
			houseTree.show(topEntries);
			assertEqual([shownNames(), treeNode.getAttribute("role"), treeNode.getAttribute("aria-label")].join(), "Hall,Yard,Door,tree,House", "at first, folded");
			assertEqual([describeRow("Hall"), describeRow("Door")].join(" "), "treeitem,1,1,3,false, treeitem,1,3,3,,true", "what a screen reader is told");
			assertEqual(shownRows().map((rowNode) => rowNode.tabIndex).join(), "-1,-1,0", "Tab comes to the chosen row alone");
			rowOf("Hall").querySelector("button").click();
			assertEqual([shownNames(), describeRow("Shelf"), heardPresses.length].join(), "Hall,Lamp,Shelf,Yard,Door,treeitem,2,2,2,false,,0", "a branch with no command opens by a press");
			assertEqual(rowOf("Lamp").querySelector("button").getBoundingClientRect().left > rowOf("Hall").querySelector("button").getBoundingClientRect().left, true, "what is inside stands further in");
			rowOf("Lamp").querySelector("button").click();
			rowOf("Yard").querySelector("button").click();
			assertEqual([heardPresses.join(), askedIds.length, shownRows().length].join(), "pick lamp,pick yard,0,5", "a press raises the command, and a branch that has one stays as it is");
			const keptRow = rowOf("Door");
			rowOf("Yard").querySelector("menu-arrow").click();
			assertEqual([askedIds.join(), rowOf("Yard").querySelector("button").getAttribute("aria-busy"), heardPresses.length].join(), "yard,true,2", "its arrow opens it, and it is read");
			await answerRead("readFailed", new Error("No answer"));
			assertEqual([shownNames(), rowOf("Yard").querySelector("button").hasAttribute("aria-busy")].join(), "Hall,Lamp,Shelf,Yard,No answer,Door,false", "a failure stands in its place");
			rowOf("No answer").querySelector("button").click();
			await answerRead("readDone", [{ id: "gate", name: "Gate" }]);
			assertEqual([askedIds.join(), shownNames(), rowOf("Door") === keptRow, heardPresses.length].join(), "yard,yard,Hall,Lamp,Shelf,Yard,Gate,Door,true,2", "a press on it reads again, and the other rows stay");

			rowOf("Lamp").querySelector("button").focus();
			assertEqual(document.activeElement === rowOf("Lamp"), true, "the focus of a press goes to the row, where the keys work");
			rowOf("Hall").focus();
			assertEqual(shownRows().map((rowNode) => rowNode.tabIndex).join(), "0,-1,-1,-1,-1,-1", "Tab comes to the row that had the focus");
			const walkedNames = ["ArrowDown", "End", "ArrowDown", "Home", "ArrowUp", "ArrowRight", "ArrowDown", "ArrowRight", "ArrowRight", "ArrowRight", "ArrowLeft", "ArrowLeft", "ArrowLeft"].map((keyName) => { pressKey(keyName); return focusedName(); });
			assertEqual([walkedNames.join(), shownNames()].join(" "), "Lamp,Door,Door,Hall,Hall,Lamp,Shelf,Shelf,Book,Book,Shelf,Shelf,Hall Hall,Lamp,Shelf,Yard,Gate,Door", "the keys go, open and fold");
			pressKey("ArrowLeft");
			assertEqual([shownNames(), focusedName()].join(), "Hall,Yard,Gate,Door,Hall", "folded by a key, the focus stays");
			pressKey("End");
			pressKey("Enter");
			pressKey(" ");
			assertEqual(heardPresses.slice(2).join(), "pick door,pick door", "Enter and Space press the row");
			treeNode.style.direction = "rtl";
			pressKey("Home");
			pressKey("ArrowLeft");
			assertEqual(shownNames(), "Hall,Lamp,Shelf,Yard,Gate,Door", "from right to left the arrows change their sides");
			treeNode.style.direction = "";

			rowOf("Yard").querySelector("menu-arrow").click();
			rowOf("Yard").querySelector("menu-arrow").click();
			const lateAnswer = readAnswers.pop();
			rowOf("Yard").querySelector("menu-arrow").click();
			rowOf("Yard").querySelector("menu-arrow").click();
			await answerRead("readDone", [{ id: "pond", name: "Pond" }]);
			lateAnswer.readDone([{ id: "gate", name: "Gate" }]);
			await new Promise((waitDone) => setTimeout(waitDone));
			assertEqual([askedIds.length, shownNames()].join(), "4,Hall,Lamp,Shelf,Yard,Pond,Door", "opened again it is read again, and a late answer is dropped");
			houseTree.show(topEntries, { isAllOpen: true });
			assertEqual(shownNames(), "Hall,Lamp,Shelf,Book,Yard,Pond,Door", "all that is at hand, as for a search");
			houseTree.show(topEntries);
			assertEqual(shownNames(), "Hall,Lamp,Shelf,Yard,Pond,Door", "and as it was after it");
			rowOf("Pond").focus();
			houseTree.show([topEntries[0]]);
			assertEqual([shownNames(), shownRows().map((rowNode) => rowNode.tabIndex).join()].join(), "Hall,Lamp,Shelf,0,-1,-1", "with the row of the focus gone, Tab comes to the first");
		} finally {
			layoutLink.remove();
		}
	},

	async "a conversation follows its end, stays where a person reads, and keeps a text until it is sent"() {
		const layoutLink = await addLayout(), testPlane = createPlane(), talkNode = testPlane.enter(new PlainScreen()).screen.appendChild(el("talk-view", { style: { "block-size": "300px" } }));
		const sentTexts = [], sendAnswers = [];
		const houseTalk = new TalkView(talkNode, { label: "House", onSend: (sentText) => new Promise((sendDone, sendFailed) => { sentTexts.push(sentText); sendAnswers.push({ sendDone, sendFailed }); }) });
		const makeMessage = (messageId, messageParts = {}) => ({ id: messageId, writer: "Ann", moment: "2026-12-29T10:00:00Z", text: `Message ${messageId}\nin two lines`, ...messageParts });
		const listNode = talkNode.querySelector("talk-list"), fieldNode = talkNode.querySelector("textarea"), sendButton = talkNode.querySelector(".button-send"), newestButton = talkNode.querySelector(".button-newest"), faultNode = talkNode.querySelector("[role='alert']");
		const isAtEnd = () => listNode.scrollHeight - listNode.scrollTop - listNode.clientHeight < 2;
		const pressEnter = (keyParts = {}) => fieldNode.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...keyParts }));
		const typeText = (typedText) => { fieldNode.value = typedText; fieldNode.dispatchEvent(new InputEvent("input", { bubbles: true })); };
		const waitTurn = () => new Promise((waitDone) => setTimeout(waitDone, 50));
		const firstMessages = Array.from({ length: 12 }, (emptySlot, messageIndex) => makeMessage(messageIndex));
		try {
			houseTalk.show(firstMessages);
			assertEqual([listNode.getAttribute("role"), listNode.getAttribute("aria-label"), listNode.tabIndex, listNode.children.length, isAtEnd(), newestButton.hidden].join(), "log,House,0,12,true,true", "at first, at its end");
			assertEqual([listNode.firstElementChild.querySelector("b").textContent, listNode.firstElementChild.querySelector("time") !== null, listNode.firstElementChild.querySelector("talk-text").innerText].join(), "Ann,true,Message 0\nin two lines", "a message");
			const keptNode = listNode.children[3];
			houseTalk.show([...firstMessages, makeMessage(12, { isOwn: true, state: "sent" })]);
			assertEqual([isAtEnd(), listNode.children[3] === keptNode, listNode.lastElementChild.matches(".own"), listNode.lastElementChild.querySelector("i.state").dataset.state].join(), "true,true,true,sent", "at the end it follows, and an own one is told apart");
			listNode.scrollTop = 40;
			await waitTurn();
			const longerTalk = [...firstMessages, makeMessage(12, { isOwn: true, state: "read" }), makeMessage(13), makeMessage(14)];
			houseTalk.show(longerTalk);
			assertEqual([listNode.scrollTop, newestButton.hidden, newestButton.querySelector(".count").textContent].join(), "40,false,2", "above the end it stays, and says how many came");
			newestButton.focus();
			newestButton.click();
			await waitTurn();
			assertEqual([isAtEnd(), newestButton.hidden, document.activeElement === listNode].join(), "true,true,true", "a press leads to the end, and the list has the focus of the button that goes");
			listNode.scrollTop = 40;
			await waitTurn();
			houseTalk.show([makeMessage("older"), ...longerTalk]);
			assertEqual([newestButton.hidden, Math.abs(listNode.scrollTop - 40 - listNode.firstElementChild.offsetHeight) < 12].join(), "true,true", "an older one before them is no news, and moves nothing");
			const readNode = [...listNode.children].find((messageNode) => messageNode.getBoundingClientRect().bottom > listNode.getBoundingClientRect().top), nextNode = readNode.nextElementSibling, nextTop = nextNode.getBoundingClientRect().top;
			houseTalk.show([makeMessage("oldest"), makeMessage("older"), makeMessage(0, { state: "read" }), ...longerTalk.slice(1)]);
			assertEqual([readNode.isConnected, nextNode.isConnected, Math.abs(nextNode.getBoundingClientRect().top - nextTop) < 2].join(), "false,true,true", "nor does a change of the very one that is read");

			pressEnter();
			typeText("  ");
			pressEnter();
			assertEqual([sentTexts.length, sendButton.getAttribute("aria-disabled")].join(), "0,true", "nothing to send");
			typeText("Hello\nthere");
			pressEnter({ shiftKey: true });
			pressEnter({ isComposing: true });
			assertEqual([sentTexts.length, sendButton.hasAttribute("aria-disabled")].join(), "0,false", "a new line, and a word still being composed, send nothing");
			pressEnter();
			pressEnter();
			sendButton.click();
			assertEqual([sentTexts.join("|"), sendButton.getAttribute("aria-busy"), fieldNode.value].join(), "Hello\nthere,true,Hello\nthere", "sent once, and kept while it is on its way");
			sendAnswers.pop().sendFailed(new Error("No connection"));
			await waitTurn();
			assertEqual([fieldNode.value, faultNode.textContent, sendButton.hasAttribute("aria-busy")].join(), "Hello\nthere,No connection,false", "a failure is said, and the text is still there");
			sendButton.click();
			typeText("Hello\nthere, and more");
			sendAnswers.pop().sendDone();
			await waitTurn();
			assertEqual([fieldNode.value, faultNode.textContent, isAtEnd()].join(), "Hello\nthere, and more,,true", "what was typed meanwhile stays, and the talk goes to its end");
			sendButton.click();
			sendAnswers.pop().sendDone();
			await waitTurn();
			assertEqual([fieldNode.value, sentTexts.length, document.activeElement === fieldNode].join(), ",3,true", "a sent text goes, and the focus is on the next");
			typeText("Again");
			sendButton.click();
			talkNode.closest("screen").focus();
			sendAnswers.pop().sendDone();
			await waitTurn();
			assertEqual(document.activeElement === fieldNode, true, "also where the screen has it, as after a press beside the talk");
			const recordNode = el("talk-view");
			new TalkView(recordNode, { label: "Record", drawText: (messageData) => el("em", null, messageData.text) }).show([makeMessage(0)]);
			assertEqual([recordNode.querySelector("textarea"), recordNode.querySelector("em").textContent].join(), ",Message 0\nin two lines", "a talk that is only read has no line to write in, and the application may draw a text");
		} finally {
			layoutLink.remove();
		}
	},

	async "a long message folds until it is opened, and typed text is handed to the application"() {
		const layoutLink = await addLayout(), talkNode = createPlane().enter(new PlainScreen()).screen.appendChild(el("talk-view", { style: { "block-size": "300px" } })), typedTexts = [];
		const longMessage = { id: 1, writer: "Ann", text: Array.from({ length: 40 }, (emptySlot, lineIndex) => `Line ${lineIndex}`).join("\n") };
		const houseTalk = new TalkView(talkNode, { label: "House", typedText: "Half a", onType: (typedText) => typedTexts.push(typedText), onSend: () => Promise.resolve() });
		const foldButtons = () => [...talkNode.querySelectorAll("talk-message .button-show-more")], fieldNode = talkNode.querySelector("textarea");
		try {
			houseTalk.show([longMessage, { id: 2, writer: "Bob", text: "Short" }, { id: 3, writer: "Bob", text: "x".repeat(3000) }]);
			const longNode = talkNode.querySelector("talk-message"), foldedHeight = longNode.offsetHeight;
			assertEqual([foldButtons().length, longNode.matches(".folded"), talkNode.querySelectorAll("talk-message")[1].matches(".folded")].join(), "2,true,false", "many lines fold, and many letters, and a short one does not");
			foldButtons()[0].click();
			assertEqual([foldButtons().length, longNode.matches(".folded"), longNode.offsetHeight > foldedHeight * 1.5].join(), "1,false,true", "opened by a press");
			houseTalk.show([{ ...longMessage, state: "read" }]);
			assertEqual([foldButtons().length, talkNode.querySelector("talk-message:not([inert])").matches(".folded")].join(), "0,false", "drawn anew, it stays open");
			assertEqual([fieldNode.value, talkNode.querySelector(".button-send").hasAttribute("aria-disabled"), typedTexts.length].join(), "Half a,false,0", "a text kept from before stands in the line");
			fieldNode.value = "Half a word";
			fieldNode.dispatchEvent(new InputEvent("input", { bubbles: true }));
			talkNode.querySelector(".button-send").click();
			await new Promise((waitDone) => setTimeout(waitDone, 50));
			assertEqual(typedTexts.join("|"), "Half a word|", "each change is told, and a sent text is gone");
		} finally {
			layoutLink.remove();
		}
	},

	"a field with mlt-input speaks and listens on the bus, and an element of the application reaches the bus by an event"() {
		const testPlane = createPlane(), plainScreen = new PlainScreen(), heardCommands = [], inputNode = el("input", { type: "search", "mlt-input": "find" }), ownNode = el("lamp-block");
		const raiseFrom = (raisingNode, commandDetail) => raisingNode.dispatchEvent(new CustomEvent("mlt:command", { bubbles: true, cancelable: true, detail: commandDetail }));
		plainScreen.onEvent = (commandName) => commandName === "keep";
		testPlane.enter(plainScreen).screen.append(inputNode, ownNode);
		testPlane.onCommand((commandEvent) => {
			const { command: commandName, target: raisingNode, data: commandData } = commandEvent.detail;
			heardCommands.push([commandName, raisingNode?.localName ?? null, commandData?.text ?? null].join(" "));
			commandName === "refuse" && commandEvent.preventDefault();
		});
		const heardSince = () => heardCommands.splice(0).join();
		inputNode.value = "ha";
		inputNode.dispatchEvent(new InputEvent("input", { bubbles: true }));
		assertEqual(heardSince(), "find input ha", "typed");
		testPlane.command("find", null, { text: "yard" });
		assertEqual([inputNode.value, heardSince()].join(), "yard,find input yard", "sent by the application, a service or a person at the console");
		raiseFrom(ownNode, { command: "find", data: { text: "hall" } });
		assertEqual([inputNode.value, heardSince()].join(), "hall,find input hall", "sent by an element of the application");
		testPlane.command("find", null, { text: "hall" });
		assertEqual(heardSince(), "find  hall", "the same words again are heard, and typed by nobody");
		assertEqual([raiseFrom(ownNode, { command: "light" }), raiseFrom(testPlane.element, { command: "dim" }), raiseFrom(ownNode, { command: "refuse" }), raiseFrom(ownNode, { command: "keep" })].join(), "true,true,false,true", "the answer comes back");
		assertEqual(heardSince(), "light lamp-block ,dim  ,refuse lamp-block ", "each once, and the open screen is asked first");
	},

	async "a table, a list of sections and the tabs of a block speak and listen on the bus as a field does"() {
		const { RecordTable } = await import("../src/mlt261/record-table.js"), { SectionList } = await import("../src/mlt261/sections.js"), { blockNode } = await import("../src/mlt261-blocks/index.js");
		const testPlane = createPlane(), hostNode = testPlane.enter(new PlainScreen()).screen.appendChild(el("div")), heardCommands = [], closedIds = new Set(["later"]);
		testPlane.onCommand(({ detail: { command: commandName, target: raisingNode, data: commandData } }) => heardCommands.push(`${commandName} ${raisingNode?.localName ?? null} ${JSON.stringify(commandData)}`));
		const heardSince = () => heardCommands.splice(0).join(" + ");

		const lampTable = new RecordTable(hostNode, { label: "Lamps", command: "lamps-view", columns: [{ name: "who", label: "Who", canSort: true, canFilter: true }, { name: "state", label: "State", options: ["on", "off"], canFilter: true }, { name: "note", label: "Note" }] });
		lampTable.show([{ id: "a", cells: { who: "Zoe", state: "on" } }, { id: "b", cells: { who: "Ada", state: "off" } }]);
		const shownRows = () => [...hostNode.querySelectorAll("tbody > tr:not([inert])")].map((rowNode) => rowNode.dataset.row).join("");
		assertEqual(heardSince(), "", "drawn, and nobody did anything");
		hostNode.querySelector("th > button").click();
		assertEqual([shownRows(), heardSince()].join(), 'ba,lamps-view record-table {"order":{"by":"who","isDown":false},"filters":{}}', "a person orders");
		testPlane.command("lamps-view", null, { filters: { state: "on", who: "zo", note: "x", other: "y" } });
		assertEqual([shownRows(), hostNode.querySelector("record-filter > select").value, hostNode.querySelector("search-field > input").value, heardSince()].join(), 'a,on,zo,lamps-view record-table {"order":{"by":"who","isDown":false},"filters":{"who":"zo","state":"on"}}', "filters from outside, and only of columns that have one");
		testPlane.command("lamps-view", null, { order: { by: "note", isDown: true }, filters: {} });
		assertEqual([shownRows(), hostNode.querySelector("search-field > input").value, heardSince()].join(), 'ba,,lamps-view record-table {"order":{"by":"who","isDown":false},"filters":{}}', "the filters go, and a column with no order is passed over");
		testPlane.command("lamps-view", null, { filters: {} });
		assertEqual(heardSince(), 'lamps-view null {"filters":{}}', "what stands already passes as it is");

		const listNode = hostNode.appendChild(el("section-list")), sectionList = new SectionList(listNode, { closedIds, command: "plan-section", build: ({ id: itemId }) => el("p", null, itemId) });
		sectionList.show([{ id: "now", name: "Now", items: [{ id: "a" }] }, { id: "later", name: "Later", items: [{ id: "b" }] }]);
		await new Promise((toggleTold) => setTimeout(toggleTold, 50));
		assertEqual(heardSince(), "", "drawn, and nobody folded");
		testPlane.command("plan-section", null, { id: "later", isOpen: true });
		assertEqual([listNode.children[1].open, closedIds.size, listNode.children[1].textContent, heardSince()].join(), 'true,0,Laterb,plan-section section-list {"id":"later","isOpen":true}', "unfolded from outside");
		listNode.children[0].querySelector("summary").click();
		await new Promise((toggleTold) => setTimeout(toggleTold, 50));
		assertEqual([[...closedIds].join(), heardSince()].join(), 'now,plan-section section-list {"id":"now","isOpen":false}', "a person folds, and each is heard once");

		const cardNode = hostNode.appendChild(blockNode({ kind: "card", item: { name: "Ada" }, pages: [{ name: "Facts", block: { kind: "text", text: "On" } }, { name: "Log", block: { kind: "text", text: "Lit" } }] }, "0", { pageCommand: "card-page" })), otherNode = hostNode.appendChild(blockNode({ kind: "tabs", command: "lamp-off", pages: [{ name: "One", block: { kind: "text", text: "1" } }, { name: "Two", block: { kind: "text", text: "2" } }] }, "1", { pageCommand: "card-page" }));
		const openTabs = () => [...hostNode.querySelectorAll("[role=tab][aria-selected=true]")].map((tabNode) => tabNode.textContent).join();
		assertEqual([openTabs(), heardSince()].join(), "Facts,One,", "drawn");
		testPlane.command("card-page", null, { page: "1/1" });
		assertEqual([openTabs(), heardSince()].join(), 'Facts,Two,card-page tab-list {"page":"1/1"}', "the tabs whose page it is");
		cardNode.querySelectorAll("[role=tab]")[1].click();
		cardNode.querySelectorAll("[role=tab]")[1].click();
		assertEqual([openTabs(), heardSince()].join(), 'Log,Two,card-page tab-list {"page":"0/pages/1"}', "a person opens one, heard once, and a command that an answer names is never raised");
		testPlane.command("card-page", null, { page: "7/7" });
		assertEqual(heardSince(), 'card-page null {"page":"7/7"}', "a page that nobody has passes as it is");
	},

	async "two tables of one name keep a filter that only one of them offers, a text from outside is trimmed, and a section is found by its number"() {
		const { RecordTable } = await import("../src/mlt261/record-table.js"), { SectionList } = await import("../src/mlt261/sections.js");
		const testPlane = createPlane(), hostNode = testPlane.enter(new PlainScreen()).screen.appendChild(el("div")), heardCommands = [];
		testPlane.onCommand(({ detail: { command: commandName, data: commandData } }) => heardCommands.push(`${commandName} ${JSON.stringify(commandData)}`));
		for (const stateOptions of [["on", "dim"], ["on", "off"]]) {
			new RecordTable(hostNode, { label: "Lamps", command: "lamps-view", columns: [{ name: "who", label: "Who", canFilter: true }, { name: "state", label: "State", options: stateOptions, canFilter: true }] }).show([]);
		}
		const [firstChoice, secondChoice] = hostNode.querySelectorAll("record-filter > select"), textField = hostNode.querySelector("search-field > input");
		firstChoice.value = "dim";
		firstChoice.dispatchEvent(new Event("change", { bubbles: true }));
		assertEqual([firstChoice.value, secondChoice.value, heardCommands.splice(0).join(" + ")].join(), 'dim,,lamps-view {"order":null,"filters":{"state":"dim"}}', "what a person chose stays");
		testPlane.command("lamps-view", null, { filters: { who: " zo " } });
		assertEqual(textField.value, "zo", "trimmed as typed words are");

		const closedIds = new Set([3]), listNode = hostNode.appendChild(el("section-list"));
		new SectionList(listNode, { closedIds, command: "plan-section", build: ({ id: itemId }) => el("p", null, itemId) }).show([{ id: 3, name: "Third", items: [] }]);
		testPlane.command("plan-section", null, { id: "3", isOpen: true });
		assertEqual([listNode.firstElementChild.open, closedIds.size].join(), "true,0", "a number and its text name one section");
	},

	async "a menu for a tester draws each state and dialog the plane knows, sets the connection and says which sizes hold"() {
		const { testerMenu } = await import("../src/mlt261/tester.js"), testPlane = createPlane(), openedDialogs = [];
		let drawnCount = 0;
		testPlane.addStates({ "own-state": (ownPlane) => { ownPlane.element.dataset.own = "drawn"; } });
		testPlane.addDialogs({ "confirm-word": (dialogPlane, dialogData) => openedDialogs.push(dialogData.word), "message": () => openedDialogs.push("message") });
		const readMenu = testerMenu(testPlane, { dialogs: { "confirm-word": { word: "hall" } }, drawPage: () => { drawnCount += 1; }, blocks: [[{ id: "clear-kept", label: "Clear" }]] });
		const hostNode = testPlane.element.appendChild(el("div")), testMenus = new MenuStack(hostNode), heardCommands = [];
		testPlane.onCommand(({ detail: { command: commandName } }) => heardCommands.push(commandName));
		testMenus.show(() => [readMenu()]);
		const pressKey = (entryKey) => hostNode.querySelector(`[data-menu-key="${entryKey}"]`).click();
		assertEqual(hostNode.querySelector(".menu-facts").textContent.includes(`${testPlane.element.clientWidth} × ${testPlane.element.clientHeight}`), true, "the size of the plane");
		pressKey("tester/test-states");
		assertEqual([...hostNode.querySelectorAll('[mlt-click="test-state"]')].map((entryNode) => entryNode.dataset.arg).join(), "connecting,offline,error,unknown,obsolete,own-state", "those of the library and of the application");
		pressKey("tester/test-states/test-state:offline");
		assertEqual(testPlane.element.querySelector("screen.offline") !== null, true, "a state of the library");
		pressKey("tester/test-states/test-state:own-state");
		assertEqual(testPlane.element.dataset.own, "drawn", "a state of the application");
		pressKey("tester/test-dialogs");
		pressKey("tester/test-dialogs/test-dialog:confirm-word");
		pressKey("tester/test-dialogs/test-dialog:message");
		assertEqual(openedDialogs.join(), "hall,message", "each dialog, with what it needs");
		pressKey("tester/test-connection");
		pressKey("tester/test-connection/test-net:connecting");
		assertEqual(testPlane.element.dataset.net, "connecting", "the word of the connection");
		pressKey("tester/test-page");
		assertEqual([drawnCount, hostNode.querySelectorAll('[data-menu-key="tester/clear-kept"]').length].join(), "1,1", "back to the page, and the entries of the application");
		pressKey("tester/clear-kept");
		assertEqual(heardCommands.join(), "clear-kept", "the application hears its own commands alone");
	},

	async "a gauge in a menu is a slider with its value, and raises its command once the person lets go"() {
		const testPlane = createPlane(), hostNode = testPlane.element.appendChild(el("context-body")), gaugeMenu = new MenuStack(hostNode), heardTexts = [];
		let gaugeValue = 100;
		testPlane.onCommand(({ detail: { command: commandName, data: commandData } }) => heardTexts.push(`${commandName}=${commandData?.text}`));
		gaugeMenu.show(() => [{ id: "view", blocks: [[{ id: "wide", isGauge: true, value: gaugeValue, unit: "%", min: 80, max: 150, step: 10 }, { id: "last" }]] }]);
		const sliderNode = hostNode.querySelector("input"), pressKey = (keyName) => sliderNode.dispatchEvent(new KeyboardEvent("keydown", { key: keyName, bubbles: true, cancelable: true }));
		assertEqual([sliderNode.type, sliderNode.min, sliderNode.max, sliderNode.step, sliderNode.value, sliderNode.closest("label").className, sliderNode.getAttribute("aria-valuetext"), hostNode.querySelector("menu-value").textContent].join(), "range,80,150,10,100,menu-gauge menu-word menu-wide,100%,100%", "how it stands there");
		sliderNode.value = "130";
		sliderNode.dispatchEvent(new Event("input", { bubbles: true }));
		assertEqual([heardTexts.length, hostNode.querySelector("menu-value").textContent, sliderNode.getAttribute("aria-valuetext")].join(), "0,130%,130%", "while it moves the value alone follows");
		sliderNode.dispatchEvent(new Event("change", { bubbles: true }));
		assertEqual(heardTexts.join(), "wide=130", "its command with the value");
		gaugeValue = 90;
		gaugeMenu.draw();
		assertEqual([hostNode.querySelector("input") === sliderNode, sliderNode.value].join(), "true,90", "the drawn value wins over the one that was pulled");
		assertEqual(["ArrowLeft", "ArrowRight", "ArrowDown"].map((keyName) => pressKey(keyName)).join(), "true,true,false", "left and right are those of the slider");
	},

	async "the menu of the interface has the language, the look, the side of the menu and the size of the text, and keeps each choice"() {
		const { interfaceMenu } = await import("../src/mlt261/interface.js"), rootNode = document.documentElement, firstLanguage = rootNode.lang, keptTexts = new Map([["look", "gone"], ["text-size", "120"]]);
		const keptValues = { get: (keptName, fallbackText) => keptTexts.get(keptName) ?? fallbackText, set: (keptName, keptText) => keptTexts.set(keptName, keptText) };
		const createChannel = (channelId) => new StyleChannel({ id: channelId, names: ["de", "en", "plain", "soft", "broken", "lost"], href: (sheetName) => sheetName === "broken" || sheetName === "lost" ? "/no/such/sheet.css" : `data:text/css,/*${sheetName}*/` });
		const wordChannel = createChannel("testWords"), ownWordChannel = createChannel("testOwnWords"), lookChannel = createChannel("testLook");
		const openInterface = () => {
			const testPlane = createPlane(), hostNode = testPlane.element.appendChild(el("context-body")), testMenus = new MenuStack(hostNode);
			const readMenu = interfaceMenu(testPlane, {
				keptValues, drawMenu: () => testMenus.draw(), blocks: [[{ id: "own-choice", label: "Own" }]],
				language: { channels: [wordChannel, ownWordChannel], labels: { en: "English", de: "Deutsch" } }, look: { channels: [lookChannel], labels: { plain: "Plain", soft: "Soft", broken: "Broken", lost: "Lost" } }
			});
			testMenus.show(() => [readMenu()]);
			return { hostNode, choose: (entryKey) => hostNode.querySelector(`[data-menu-key="interface/interface-${entryKey}"]`).click(), chosen: () => [...hostNode.querySelectorAll("[aria-checked=true]")].map((entryNode) => entryNode.dataset.menuKey.slice("interface/interface-".length)).join(" ") };
		};
		const waitUntil = async (isReady, waitedMatter) => {
			for (let turnCount = 0; !isReady(); turnCount += 1) {
				if (turnCount > 200) { throw new Error(`${waitedMatter}: never came`); }
				await new Promise((turnDone) => { setTimeout(turnDone, 5); });
			}
		};
		try {
			const { hostNode, choose, chosen } = openInterface(), browserName = navigator.language.startsWith("de") ? "de" : "en";
			assertEqual(chosen(), "language-browser:browser look:plain side-end:end", "how it starts: the browser’s language, the first look where the kept one is gone");
			await waitUntil(() => ownWordChannel.current === browserName, "the language of the browser");
			assertEqual([rootNode.lang, rootNode.style.getPropertyValue("--lt-text-size"), hostNode.querySelector("input").value, hostNode.querySelectorAll('[data-menu-key="interface/own-choice"]').length].join(), `${browserName},1.2,120,1`, "the kept size holds, and the application adds its own");
			choose("language:de");
			assertEqual(chosen(), "language:de look:plain side-end:end", "marked at once");
			await waitUntil(() => keptTexts.get("language") === "de", "the language");
			assertEqual([wordChannel.current, ownWordChannel.current, rootNode.lang].join(), "de,de,de", "all sheets of the language, and the page says it");
			choose("look:soft");
			await waitUntil(() => keptTexts.get("look") === "soft", "the look");
			choose("side-start:start");
			await waitUntil(() => keptTexts.get("menu-side") === "start", "the side");
			assertEqual([rootNode.style.getPropertyValue("--lt-pane-start"), chosen()].join(), "1,language:de look:soft side-start:start", "the side of the menu");
			const sliderNode = hostNode.querySelector("input"), refusedChoices = [], hearRefused = (refusedEvent) => { refusedChoices.push(refusedEvent.reason.message); refusedEvent.preventDefault(); };
			sliderNode.value = "90";
			sliderNode.dispatchEvent(new Event("change", { bubbles: true }));
			await waitUntil(() => keptTexts.get("text-size") === "90", "the size");
			assertEqual([rootNode.style.getPropertyValue("--lt-text-size"), hostNode.querySelector("menu-value").textContent].join(), "0.9,90%", "the size of the text");
			addEventListener("unhandledrejection", hearRefused);
			choose("look:broken");
			await waitUntil(() => refusedChoices.length > 0 && chosen().includes("look:soft"), "the way back");
			assertEqual([keptTexts.get("look"), refusedChoices.length].join(), "soft,1", "a look that does not come is not kept, and the page says why");
			choose("look:broken");
			choose("look:lost");
			await waitUntil(() => refusedChoices.length > 2 && !chosen().includes("look:lost"), "the way back from two");
			assertEqual([chosen(), refusedChoices.length].join(), "language:de look:soft side-start:start,3", "after two that do not come, the one in force is marked");
			removeEventListener("unhandledrejection", hearRefused);
			rootNode.lang = "";
			assertEqual(openInterface().chosen(), "language:de look:soft side-start:start", "the next visit begins as this one ended");
			await waitUntil(() => rootNode.lang === "de", "the kept language");
			const barePlane = createPlane(), appliedNames = [];
			const createCounted = (startOptions) => interfaceMenu(barePlane, { keptValues: { get: (keptName) => keptName === "language" ? "browser" : undefined, set() {} }, drawMenu() {}, ...startOptions });
			createCounted({});
			await new Promise((turnDone) => { setTimeout(turnDone, 5); });
			assertEqual(rootNode.lang, "de", "with no languages the page keeps its own");
			createCounted({ language: { channels: [{ apply: async (sheetName) => appliedNames.push(sheetName) }], labels: { en: "English" } } });
			addEventListener("unhandledrejection", hearRefused);
			barePlane.command("interface-size", null);
			await new Promise((turnDone) => { setTimeout(turnDone, 20); });
			removeEventListener("unhandledrejection", hearRefused);
			assertEqual([rootNode.lang, appliedNames.join("+"), refusedChoices.length].join(), "en,en,3", "a kept choice is applied once, and a command with no value does nothing");
		} finally {
			["--lt-pane-start", "--lt-text-size"].forEach((propertyName) => rootNode.style.removeProperty(propertyName));
			rootNode.lang = firstLanguage;
			["testWords", "testOwnWords", "testLook"].forEach((linkId) => document.getElementById(linkId)?.remove());
		}
	},

	async "what a person unfolds comes into view, no further than needed, and nothing else scrolls"() {
		const manyEntries = (namePart) => Array.from({ length: 40 }, (_, entryIndex) => ({ id: `${namePart}${entryIndex}`, label: `Entry ${entryIndex}` }));
		const layoutLink = await addLayout(), ownMatch = window.matchMedia, scrollWays = [];
		const shownMenus = [
			{ id: "index", label: "Index", blocks: [manyEntries("row").slice(0, 5)] }, { id: "account", label: "Account", blocks: [manyEntries("own").slice(0, 3)] },
			{ id: "long", label: "Long", blocks: [[...manyEntries("far").slice(0, 3), { id: "branch", label: "Branch", entries: () => manyEntries("in") }]] }
		];
		const { hostNode, menu, key: findKey, press } = createMenu(shownMenus, { openKeys: ["account", "long"] });
		const boxOf = (entryKey, holderName) => findKey(entryKey).closest(holderName).getBoundingClientRect(), isNear = (oneEdge, otherEdge) => Math.abs(oneEdge - otherEdge) < 1.01;
		hostNode.scrollBy = ({ top: scrollStep, behavior: scrollWay }) => { scrollWays.push(scrollWay); hostNode.scrollTop += scrollStep; };
		try {
			const hostTop = hostNode.getBoundingClientRect().top, lastHead = boxOf("account", "menu-section"), paneHeight = Math.ceil(lastHead.bottom - hostTop) + 10;
			hostNode.style.cssText = `box-sizing: border-box; block-size: ${paneHeight}px; padding-block: 0 10px`;
			window.matchMedia = () => ({ matches: true });
			findKey("account").click();
			const roomBelow = paneHeight - 10 - (boxOf("account", "menu-section").bottom - hostTop);
			assertEqual([hostNode.scrollTop > 0, roomBelow >= 0, roomBelow < 1.01].join(), "true,true,true", `its last row stands at the lower edge, ${roomBelow}`);
			findKey("account").click();
			assertEqual(scrollWays.join(), "auto", "folding scrolls nothing, and less motion jumps");
			hostNode.style.blockSize = `${3 * paneHeight}px`;
			findKey("account").click();
			assertEqual(scrollWays.join(), "auto", "what is in view does not move");
			findKey("account").click();
			hostNode.style.blockSize = `${paneHeight}px`;
			hostNode.scrollTop = 0;
			menu.open("account");
			shownMenus[1].blocks[0].push({ id: "new", label: "New" });
			menu.draw();
			assertEqual([hostNode.scrollTop, scrollWays.length].join(), "0,1", "neither the application nor new data scrolls");
			window.matchMedia = () => ({ matches: false });
			findKey("long").focus({ preventScroll: true });
			press("ArrowRight");
			assertEqual([scrollWays.join(), document.activeElement === findKey("long")].join(), "auto,smooth,true", "it glides, and by the keyboard the focus stays on the head");
			findKey("long/branch").click();
			assertEqual(isNear(boxOf("long/branch", "menu-branch").top, boxOf("long", "menu-head").bottom), true, "a branch that does not fit begins under the head of its menu");
			hostNode.scrollTop = 0;
			const scrollCount = scrollWays.length;
			findKey("long").click();
			assertEqual([hostNode.scrollTop, scrollWays.length - scrollCount].join(), "0,0", "folding one below the edge scrolls nothing");
			findKey("long").click();
			assertEqual(isNear(boxOf("long", "menu-section").top, hostTop), true, "a menu that does not fit has its head at the top");
		} finally {
			window.matchMedia = ownMatch;
			layoutLink.remove();
		}
	},

	async "the menu of the interface follows what is set for everyone, and the looks on offer now"() {
		const { interfaceMenu } = await import("../src/mlt261/interface.js"), rootNode = document.documentElement, keptTexts = new Map([["look", "soft"], ["lang", "system"]]), appliedLooks = [], appliedLanguages = [], hearSide = () => rootNode.style.getPropertyValue("--lt-pane-start");
		let openLooks = ["plain", "soft"], commonLook = "plain", commonSide = "start";
		const toldSettings = [];
		const testPlane = createPlane(), hostNode = testPlane.element.appendChild(el("context-body")), testMenus = new MenuStack(hostNode), firstLanguage = rootNode.lang;
		const readMenu = interfaceMenu(testPlane, {
			keptValues: { get: (keptName) => keptTexts.get(keptName), set: (keptName, keptText) => keptTexts.set(keptName, keptText) }, keptNames: { language: "lang" }, drawMenu: () => testMenus.draw(), onApplied: ({ setting: settingName, text: settingText }) => toldSettings.push(`${settingName}=${settingText}`),
			language: { channels: [{ apply: async (sheetName) => appliedLanguages.push(sheetName) }], labels: { en: "English", de: "Deutsch" } },
			look: { channels: [{ apply: async (sheetName) => appliedLooks.push(sheetName) }], labels: () => Object.fromEntries(openLooks.map((lookName) => [lookName, lookName === "soft" ? null : lookName])), everyone: () => commonLook }, side: { everyone: () => commonSide }
		});
		const turnDone = () => new Promise((waitDone) => { setTimeout(waitDone, 5); }), choose = async (entryKey) => { hostNode.querySelector(`[data-menu-key="interface/interface-${entryKey}"]`).click(); await turnDone(); };
		const chosen = () => [...hostNode.querySelectorAll("[aria-checked=true]")].map((entryNode) => entryNode.dataset.menuKey.slice("interface/interface-".length)).join(" "), refresh = async () => { await readMenu.refresh(); testMenus.draw(); };
		try {
			testMenus.show(() => [readMenu()]);
			assertEqual(await Promise.race([readMenu.ready.then(() => rootNode.lang !== "" && toldSettings.length), turnDone().then(() => "late")]), 3, "a promise says when the choices of the start are in place");
			const systemName = Intl.DateTimeFormat().resolvedOptions().locale.startsWith("de") ? "de" : "en";
			assertEqual([chosen(), appliedLooks.join("+"), appliedLanguages.join("+"), hearSide(), toldSettings.sort().join("+")].join(), `language-system:system look-soft:soft side-everyone:,soft,${systemName},1,language=system+look=soft+menu-side=start`, "the own look, the language of the system, the side of everyone, and a word to the application for each");
			assertEqual(hostNode.querySelector('[data-menu-key="interface/interface-look-soft:soft"]').className, "menu-word menu-interface-look-soft", "a look with no label has its word from the stylesheet");
			openLooks = ["plain"];
			await refresh();
			assertEqual([chosen(), appliedLooks.at(-1), keptTexts.get("look")].join(), "language-system:system look-everyone: side-everyone:,plain,soft", "a look that is closed gives way to that of everyone, and stays kept");
			openLooks = ["plain", "soft"];
			await refresh();
			assertEqual([chosen(), appliedLooks.at(-1)].join(), "language-system:system look-soft:soft side-everyone:,soft", "and comes back with it");
			choose("look:plain");
			await choose("look-soft:soft");
			assertEqual([chosen(), appliedLooks.at(-1), keptTexts.get("look")].join(), "language-system:system look-soft:soft side-everyone:,soft,soft", "a choice taken back while its sheet loads");
			await choose("look-everyone:");
			assertEqual([chosen(), appliedLooks.at(-1), keptTexts.get("look")].join(), "language-system:system look-everyone: side-everyone:,plain,", "a person takes the own choice back");
			commonLook = "soft";
			commonSide = "end";
			await refresh();
			assertEqual([appliedLooks.at(-1), hearSide()].join(), "soft,0", "and follows a later change for everyone");
			commonSide = undefined;
			const appliedCount = appliedLooks.length;
			await refresh();
			assertEqual([appliedLooks.length === appliedCount, hearSide()].join(), "true,", "with no side set for everyone the style decides, and what did not change is not applied again");
			await choose("side-start:start");
			commonSide = "end";
			await refresh();
			assertEqual([chosen(), hearSide(), keptTexts.get("menu-side")].join(), "language-system:system look-everyone: side-start:start,1,start", "an own choice holds against everyone");
			await choose("language-browser:browser");
			assertEqual(keptTexts.get("lang"), "browser", "kept under the name that the application gives");
		} finally {
			rootNode.style.removeProperty("--lt-pane-start");
			rootNode.lang = firstLanguage;
		}
	},

	async "a choice with a picture keeps its ring, and the picture stands beside it"() {
		const layoutLink = await addLayout(), testPlane = createPlane(), hostNode = testPlane.element.appendChild(el("context-body")), choiceMenu = new MenuStack(hostNode);
		try {
			choiceMenu.show(() => [{ id: "view", blocks: [[{ id: "wide", label: "Wide", icon: "interface", isChosen: true }, { id: "slim", label: "Slim", isChosen: false }, { id: "remove", isChosen: false }]] }]);
			const [pictureChoice, plainChoice, namedChoice] = hostNode.querySelectorAll("[role=radio]"), pictureStyle = getComputedStyle(pictureChoice.querySelector("menu-picture"), "::before");
			assertEqual([pictureChoice, plainChoice, namedChoice].map((choiceNode) => getComputedStyle(choiceNode, "::before").maskImage).join(), "none,none,none", "no picture cuts the ring");
			assertEqual([pictureStyle.maskImage.includes("interface.svg"), parseFloat(pictureStyle.width) > 5, plainChoice.querySelector("menu-picture"), namedChoice.querySelector("menu-picture") !== null].join(), "true,true,,true", "the picture has a place of its own");
		} finally {
			layoutLink.remove();
		}
	},

	async "a start whose sheet does not come says so, keeps what was chosen, and is made good later"() {
		const { interfaceMenu } = await import("../src/mlt261/interface.js"), rootNode = document.documentElement, keptTexts = new Map([["look", "soft"], ["menu-side", "start"]]), appliedLooks = [];
		let isOffline = true;
		const readMenu = interfaceMenu(createPlane(), {
			keptValues: { get: (keptName) => keptTexts.get(keptName), set: (keptName, keptText) => keptTexts.set(keptName, keptText) }, drawMenu() {},
			look: { channels: [{ apply: async (sheetName) => { if (isOffline) { throw new Error("no sheet"); } appliedLooks.push(sheetName); } }], labels: { plain: "Plain", soft: "Soft" } }
		});
		try {
			assertEqual(await readMenu.ready.then(() => "came", ({ message: failText }) => failText), "no sheet", "the promise of the start fails");
			assertEqual([rootNode.style.getPropertyValue("--lt-pane-start"), keptTexts.get("look"), appliedLooks.length].join(), "1,soft,0", "the other choices are in place, and the look stays kept");
			isOffline = false;
			await readMenu.refresh();
			assertEqual(appliedLooks.join(), "soft", "a later refresh brings the look");
		} finally {
			rootNode.style.removeProperty("--lt-pane-start");
		}
	},

	async "the menu of the interface lies open, each row has its picture, and only the looks need a title"() {
		const { interfaceMenu } = await import("../src/mlt261/interface.js"), firstLanguage = document.documentElement.lang, layoutLink = await addLayout(), testPlane = createPlane(), hostNode = testPlane.element.appendChild(el("context-body")), testMenus = new MenuStack(hostNode);
		const readMenu = interfaceMenu(testPlane, {
			keptValues: { get: () => undefined, set() {} }, drawMenu() {}, side: { everyone: () => "end" },
			language: { channels: [], labels: { en: "English", de: "Deutsch" } }, look: { channels: [], labels: { plain: "Plain", soft: "Soft" } }
		});
		try {
			await readMenu.ready;
			testMenus.show(() => [readMenu()]);
			const readBlock = (blockNode) => `${blockNode.className || "one box"}: ${[...blockNode.children].map((rowNode) => (rowNode.querySelector("[data-icon]") ?? rowNode).dataset.icon ?? "a ring").join()}`;
			assertEqual([...hostNode.querySelectorAll("menu-block")].map(readBlock).join("; "), "choice-cards: language,language; choice-cards: automatic,automatic; one box: palette,a ring,a ring; choice-cards: everyone,side-end,side-start; one box: letters", "the pictures, block by block");
			assertEqual([hostNode.querySelectorAll("menu-heading").length, hostNode.querySelectorAll("menu-branch, menu-block menu-arrow").length].join(), "1,0", "one title inside, and nothing folded");
			const titleNode = hostNode.querySelector("[data-menu-toggle=interface]");
			for (const languageName of ["en", "de", "it", "ru"]) {
				const wordLink = await addLayout(`mlt-lang-${languageName}.css`);
				assertEqual([titleNode.dataset.icon, getComputedStyle(titleNode, "::after").content.includes("ABC \u1b46 \u270d\ufe0e")].join(), "translate,true", `the title is found without reading ${languageName}`);
				wordLink.remove();
			}
			assertEqual([...hostNode.querySelectorAll("menu-sample")].map((sampleNode) => `${sampleNode.dataset.look} in ${sampleNode.parentNode.dataset.arg}`).join(), "plain in plain,soft in soft", "the sample of each look");
			assertEqual(getComputedStyle(hostNode.querySelector("menu-sample")).order > getComputedStyle(hostNode.querySelector("menu-sample").parentNode, "::after").order, true, "the sample stands after a word of the stylesheet too");
			const cardNode = hostNode.querySelector(".choice-cards > button"), rowNode = hostNode.querySelector("menu-heading + button");
			assertEqual([getComputedStyle(cardNode, "::before").order > getComputedStyle(cardNode.firstElementChild).order, getComputedStyle(rowNode, "::before").order].join(), "true,0", "the ring stands after the picture of a card, and before a row of the box");
		} finally {
			layoutLink.remove();
			document.documentElement.lang = firstLanguage;
			document.documentElement.style.removeProperty("--lt-pane-start");
		}
	},

	async "the word and the button of a menu head keep apart at every width and size of text"() {
		const layoutLinks = [await addLayout(), await addLayout("mlt-lang-de.css")], testPlane = createPlane(), hostNode = testPlane.element.appendChild(el("context-body", { style: { display: "block" } })), headMenu = new MenuStack(hostNode);
		let headLabel = "", isCard = false;
		const measureHead = (paneWidth, textSize) => {
			hostNode.style.inlineSize = `${paneWidth}px`;
			hostNode.style.fontSize = `${textSize}px`;
			const headNode = hostNode.querySelector("menu-head"), [wordNode, sideNode] = [headNode.querySelector("menu-title, [data-menu-toggle]"), headNode.querySelector(".button-back, .button-clear")];
			const [headPlace, wordPlace, sidePlace] = [headNode, wordNode, sideNode].map((partNode) => partNode.getBoundingClientRect()), arrowPlace = wordNode.querySelector("menu-arrow")?.getBoundingClientRect();
			return { sideWidth: sidePlace.width, isApart: wordNode.scrollWidth <= wordNode.clientWidth && (isCard ? wordPlace.left - sidePlace.right : sidePlace.left - wordPlace.right) >= textSize * .3 && (!arrowPlace || arrowPlace.right <= wordPlace.right) && sidePlace.left >= headPlace.left && sidePlace.right <= headPlace.right && sidePlace.width >= textSize * 1.25 };
		};
		try {
			for ([headLabel, isCard] of [["Gerät", false], ["Geräte der Nachbarn", false], ["Geräteverwaltungseinstellungen", false], ["Geräteverwaltungseinstellungen", true]]) {
				const headData = { id: "device", label: headLabel, icon: "device", clearCommand: "unpick", blocks: [[{ id: "write" }]] };
				isCard ? headMenu.openCard(() => headData) : headMenu.show(() => [headData]);
				const tightCases = [[180, 16], [220, 22], [260, 30], [375, 45]].filter(([paneWidth, textSize]) => !measureHead(paneWidth, textSize).isApart);
				assertEqual(tightCases.join("+"), "", `${headLabel}${isCard ? " as a card" : ""}, the pane and the text where they do not`);
			}
			isCard = false;
			hostNode.replaceChildren();
			new MenuStack(hostNode).show(() => [{ id: "device", label: "Gerät", icon: "device", clearCommand: "unpick", blocks: [[{ id: "write" }]] }]);
			assertEqual([measureHead(400, 16).sideWidth > 16 * 4, measureHead(180, 16).sideWidth < 16 * 4].join(), "true,true", "the button has its word where there is room, and its picture alone where there is none");
		} finally {
			layoutLinks.forEach((layoutLink) => layoutLink.remove());
		}
	},

	async "the label of a fact may break with a hyphen, and its value never gets a sign that it does not have"() {
		const layoutLink = await addLayout(), testPlane = createPlane(), hostNode = testPlane.element.appendChild(el("context-body"));
		try {
			new MenuStack(hostNode).show(() => [{ id: "device", facts: [{ label: "Прошивка", value: "Устройство" }] }]);
			assertEqual(["dt", "dd"].map((partName) => getComputedStyle(hostNode.querySelector(`.menu-facts ${partName}`)).webkitHyphens).join(), "auto,manual", "the label and the value");
		} finally {
			layoutLink.remove();
		}
	},

	async "the state of an item stands under its text where few letters fit in a row, and beside it where there is room"() {
		const layoutLink = await addLayout(), testPlane = createPlane(), listNode = testPlane.element.appendChild(el("div"));
		testPlane.element.style.fontSize = "24px";
		listNode.append(itemNode({ id: "a", name: "Lamp of the hall", lines: ["Keeper of the hall"], state: "waiting", command: "pick" }), itemNode({ id: "b", name: "Lamp", state: "waiting", count: 3, command: "pick" }));
		const placeStates = (planeWidth) => {
			testPlane.element.style.inlineSize = `${planeWidth}px`;
			return [...listNode.children].map((rowNode) => {
				const namePlace = rowNode.querySelector("b").getBoundingClientRect(), markPlaces = [...rowNode.querySelectorAll(":scope > i")].map((markNode) => markNode.getBoundingClientRect());
				return !namePlace.width || !markPlaces.length ? "unseen" : markPlaces.every((markPlace) => markPlace.top >= namePlace.bottom && markPlace.left === namePlace.left) ? "under" : markPlaces.every((markPlace) => markPlace.left >= namePlace.right) ? "beside" : "neither";
			}).join();
		};
		try {
			assertEqual([375, 900].map(placeStates).join(" "), "under,under beside,beside", "a phone with large text, and a wide page");
		} finally {
			layoutLink.remove();
		}
	},

	async "an entry for a setting shows its value whole in a narrow menu, and its command opens a form for that one alone"() {
		const layoutLink = await addLayout(), testPlane = createPlane(), hostNode = testPlane.element.appendChild(el("context-body", { style: { display: "block", "inline-size": "220px" } })), settingMenu = new MenuStack(hostNode), askedSettings = [];
		let mailText = "ada.miller@lamps-and-sons.example";
		testPlane.addDialogs({ "ask-value": async (dialogPlane, { fields: [{ name: fieldName }], values: fieldValues, send: sendValues }) => { askedSettings.push([fieldName, fieldValues[fieldName]].join()); await sendValues({ [fieldName]: "ada@example.org" }); } });
		testPlane.onCommand(({ detail: { command: commandName, target: pressedNode } }) => commandName === "ask-setting" && testPlane.openDialog("ask-value", { fields: [{ name: pressedNode.dataset.arg, kind: "string" }], values: { [pressedNode.dataset.arg]: mailText }, send: async ({ mail: newText }) => { mailText = newText; settingMenu.draw(); } }));
		try {
			settingMenu.show(() => [{ id: "account", blocks: [[{ id: "setting-mail", label: "E-mail address", value: mailText, command: "ask-setting", argument: "mail", isAsking: true }, { id: "setting-zone", label: "Time zone", value: "Europe/Riga", command: "ask-setting", argument: "zone", isAsking: true }]] }]);
			const settingButtons = [...hostNode.querySelectorAll("button:has(> menu-value)")];
			assertEqual(settingButtons.map((settingButton) => settingButton.scrollWidth <= settingButton.clientWidth && settingButton.querySelector("menu-value").getBoundingClientRect().right <= settingButton.getBoundingClientRect().right).join(), "true,true", "nothing runs out of its line");
			const zoneWord = settingButtons[1].querySelector("menu-words"), zoneValue = settingButtons[1].querySelector("menu-value"), lineHeight = zoneValue.getBoundingClientRect().height;
			const wordRange = document.createRange();
			wordRange.selectNodeContents(zoneWord);
			hostNode.style.inlineSize = `${wordRange.getBoundingClientRect().width + zoneValue.offsetWidth}px`;
			assertEqual([zoneValue.getBoundingClientRect().height === lineHeight, zoneValue.getBoundingClientRect().top >= zoneWord.getBoundingClientRect().bottom].join(), "true,true", "a value with no room beside its word stands under it, unbroken");
			settingButtons[0].click();
			await new Promise((turnDone) => { setTimeout(turnDone, 5); });
			assertEqual([askedSettings.join("+"), hostNode.querySelector("menu-value").textContent].join(), "mail,ada.miller@lamps-and-sons.example,ada@example.org", "asked for that one, and the line has its new value");
		} finally {
			layoutLink.remove();
		}
	},

	async "one factor sizes the text of the page, and leaves what a finger needs"() {
		const layoutLink = await addLayout(), rootNode = document.documentElement;
		try {
			const sizeNodes = [rootNode, document.body, ...["clickable", "readable", "weighted"].map((sizeName) => testStage.appendChild(el("div", { class: `-lt-${sizeName}-font-size` })))], readSizes = () => sizeNodes.map((sizedNode) => parseFloat(getComputedStyle(sizedNode).fontSize)), fingerNode = testStage.appendChild(el("div", { style: { width: "var(--lt-clickable-sz)" } })), plainSizes = readSizes(), fingerWidth = getComputedStyle(fingerNode).width;
			rootNode.style.setProperty("--lt-text-size", "1.5");
			assertEqual([...readSizes().map((sizeNow, sizeIndex) => Math.abs(sizeNow / plainSizes[sizeIndex] - 1.5) < .01), getComputedStyle(fingerNode).width === fingerWidth].join(), "true,true,true,true,true,true", "the sizes of the page and of the three classes grow, the finger does not");
		} finally {
			rootNode.style.removeProperty("--lt-text-size");
			layoutLink.remove();
		}
	},

	async "a brand has a long logo and a small mark: the mark in a narrow head that holds more, the long one wherever there is room"() {
		const layoutLink = await addLayout(), testPlane = createPlane(), logoNode = el("header-logo"), bodyNode = el("header-body", null, el("search-field")), sideNode = el("header-side");
		try {
			testPlane.element.querySelector("screen").replaceChildren(el("screen-head", null, logoNode, bodyNode, sideNode));
			const logoAt = (planeWidth) => {
				testPlane.element.style.inlineSize = planeWidth;
				const logoStyle = getComputedStyle(logoNode);
				return [logoStyle.backgroundImage.match(/(long|mark)\.svg/)?.[1] ?? logoStyle.backgroundImage, parseFloat(logoStyle.inlineSize) > 3 * parseFloat(logoStyle.blockSize)].join();
			};
			assertEqual(logoAt("320px"), "none,false", "no brand, no picture");
			testPlane.element.style.setProperty("--ui-logo", 'url("https://example.org/long.svg")');
			assertEqual([logoAt("320px"), logoAt("60rem")].join(), "long,false,long,true", "one picture serves every width");
			testPlane.element.style.setProperty("--ui-logo-mark", 'url("https://example.org/mark.svg")');
			assertEqual([logoAt("320px"), logoAt("60rem")].join(), "mark,false,long,true", "each in its width");
			bodyNode.replaceChildren();
			assertEqual(logoAt("320px"), "long,true", "a head with nothing else has room for the long one");
			sideNode.remove();
			bodyNode.remove();
			assertEqual(logoAt("320px"), "long,true", "and so has the head of a state");
		} finally {
			layoutLink.remove();
		}
	},

	async "a line of an item, a heading of a menu and a kind of person have small pictures, and a name with none has a neutral one"() {
		const layoutLink = await addLayout();
		try {
			const pictureOf = (pictureNode) => getComputedStyle(pictureNode, "::before").maskImage.match(/([\w-]+)\.svg/)?.[1];
			const tileNode = testStage.appendChild(itemNode({ icon: "person", name: "Ada", lines: [{ icon: "group", text: "Night shift" }, "since May"], command: "pick" })), lineNodes = tileNode.querySelectorAll("span");
			assertEqual([pictureOf(tileNode), pictureOf(lineNodes[0]), lineNodes[0].textContent, pictureOf(lineNodes[1]), Math.abs(parseFloat(getComputedStyle(lineNodes[0], "::before").width) - parseFloat(getComputedStyle(lineNodes[0]).fontSize)) < .1].join(), "person,group,Night shift,,true", "the item and its lines");
			const { hostNode } = createMenu([{ id: "look", label: "Look", blocks: [[{ isHeading: true, icon: "account", label: "Style" }, { id: "soft", label: "Soft", isChosen: true }]] }]), headingNode = hostNode.querySelector("menu-heading");
			assertEqual([pictureOf(headingNode), getComputedStyle(headingNode).display].join(), "account,flex", "a name over the choices");
			assertEqual(pictureOf(testStage.appendChild(el("button", { "data-i": "no-such-picture" }))), "unknown", "a name with no picture");
			assertEqual(["person1", "person2", "person3", "person4", "person-odd"].map((iconName) => pictureOf(testStage.appendChild(itemNode({ icon: iconName, name: "Ada" })))).join(), "person1,person2,person3,person4,person", "four pictures that a person may choose, and the one of the family");
		} finally {
			layoutLink.remove();
		}
	},

	async "commands in the head of a list are faint until the focus comes, and a list with nothing in it says so where it is asked to"() {
		const layoutLink = await addLayout(), languageLink = await addLayout("mlt-lang-en.css");
		try {
			const testPlane = createPlane(), addNode = buttonNode("add", "add-lamp"), listNode = testPlane.element.querySelector("screen").appendChild(el("index-list", null, el("index-header", null, el("span", null, "Lamps"), addNode)));
			assertEqual([parseFloat(getComputedStyle(addNode).opacity) < .6, addNode.getBoundingClientRect().right > listNode.getBoundingClientRect().right - 40].join(), "true,true", "faint, at the end");
			// the page of the runner has no window in front, so no :focus matches in it: the rule itself is read
			const faintRules = [...layoutLink.sheet.cssRules].flatMap((layerRule) => [...layerRule.cssRules ?? []]).filter((innerRule) => innerRule.media?.mediaText === "(hover: hover)").flatMap((mediaRule) => [...mediaRule.cssRules]).filter((styleRule) => addNode.matches(styleRule.selectorText));
			assertEqual(faintRules.map((styleRule) => styleRule.selectorText.includes(":not(:hover, :focus-within)")).join(), "true", "with the pointer or the focus it is whole");
			const noneText = (emptyNode) => getComputedStyle(testPlane.element.querySelector("screen").appendChild(emptyNode), "::after").content;
			assertEqual([noneText(el("index-list", { "data-none": "" })), noneText(el("index-list"))].join(), '"Nothing here yet.",none', "an empty list");
		} finally {
			layoutLink.remove();
			languageLink.remove();
		}
	},

	async "a framed page keeps a way to the menu at its edge, on a narrow plane alone, and a printed text says its addresses"() {
		const layoutLink = await addLayout();
		try {
			const testPlane = createPlane(), heardCommands = [], frameHost = testPlane.element.querySelector("screen").appendChild(frameNode("about:blank", "A page", { command: "menu" })), edgeNode = frameHost.querySelector("button");
			testPlane.onCommand(({ detail: { command: commandName } }) => heardCommands.push(commandName));
			testPlane.element.style.inlineSize = "390px";
			const edgeBox = edgeNode.getBoundingClientRect(), frameBox = frameHost.getBoundingClientRect();
			assertEqual([edgeBox.width > 20, Math.abs(edgeBox.right - frameBox.right) < 2].join(), "true,true", "at the edge");
			edgeNode.click();
			testPlane.element.style.inlineSize = "900px";
			assertEqual([heardCommands.join(), edgeNode.offsetWidth, frameNode("about:blank", "A page").querySelector("button")].join(), "menu,0,", "its command, and no button beside a pane");
			assertEqual([...layoutLink.sheet.cssRules].flatMap((layerRule) => [...layerRule.cssRules ?? []]).filter((innerRule) => innerRule.media?.mediaText === "print").flatMap((mediaRule) => [...mediaRule.cssRules]).some((printRule) => printRule.style.content.includes("attr(href)")), true, "on paper");
		} finally {
			layoutLink.remove();
		}
	},

	async "an item shows a picture by its address, and the one of its kind where that does not come"() {
		const layoutLink = await addLayout();
		try {
			const [goodNode, goneNode] = ["../src/mlt261/i/key.svg", "../src/mlt261/i/not-there.svg"].map((pictureAddress) => testStage.appendChild(itemNode({ icon: "person", picture: pictureAddress, name: "Ada", command: "pick" })));
			assertEqual([goodNode.querySelector("img").alt, getComputedStyle(goodNode, "::before").display].join(), ",none", "in place of the picture of the kind, and silent for a screen reader");
			await new Promise((pictureLost) => goneNode.querySelector("img").addEventListener("error", pictureLost));
			assertEqual([getComputedStyle(goneNode, "::before").display !== "none", goodNode.querySelector("img") !== null, itemNode({ name: "Bob", picture: "javascript:1" }).querySelector("img")?.getAttribute("src") ?? null].join(), "true,true,", "the picture of the kind is back");
		} finally {
			layoutLink.remove();
		}
	},

	"an element of the application, made as docs/elements.md says, draws by the controls and speaks on the bus"() {
		const testPlane = createPlane(), heardCommands = [];
		customElements.define("lamp-block", class extends HTMLElement {
			set lamp({ id, name, room, isLit }) {
				replaceChildren(this,
					itemNode({ icon: "lamp", name, lines: [room], command: "lamp-open", argument: id }),
					el("button", { type: "button", class: "command", "aria-pressed": String(isLit), onClick: () => this.dispatchEvent(new CustomEvent("mlt:command", { bubbles: true, detail: { command: "lamp-light", data: { id, isLit: !isLit } } })) }, "Light"));
			}
		});
		const lampNode = testPlane.enter(new PlainScreen()).screen.appendChild(el("lamp-block"));
		testPlane.onCommand(({ detail: { command: commandName, target: raisingNode, data: commandData } }) => heardCommands.push([commandName, raisingNode.localName, raisingNode.dataset.arg ?? commandData.isLit].join(" ")));
		lampNode.lamp = { id: "hall", name: "<b>Hall</b>", room: "Ground floor", isLit: false };
		assertEqual(lampNode.querySelector(".tile b").textContent, "<b>Hall</b>", "a name is a text");
		lampNode.querySelector(".tile").click();
		lampNode.querySelector(".command").click();
		assertEqual(heardCommands.join(), "lamp-open button hall,lamp-light lamp-block true", "both on one bus");
	},

	"output: only the last 2000 lines stand in the page, and the list says that its start is cut"() {
		const outputNode = testStage.appendChild(el("output-view")), longOutput = new OutputView(outputNode, { label: "Build" }), listNode = outputNode.querySelector("output-list");
		const linesTo = (lineCount) => Array.from({ length: lineCount }, (_unused, lineIndex) => `line ${lineIndex}`);
		const readList = () => [listNode.children.length, listNode.firstElementChild.textContent, listNode.lastElementChild.textContent, listNode.classList.contains("cut")].join(", ");
		longOutput.show(linesTo(2000));
		assertEqual(readList(), "2000, line 0, line 1999, false", "as many as fit");
		const keptNode = listNode.children[5];
		longOutput.show(linesTo(2005));
		assertEqual(readList(), "2000, line 5, line 2004, true", "five more");
		assertEqual(listNode.firstElementChild, keptNode, "a line that stays is not drawn again");
		longOutput.show(linesTo(9000));
		assertEqual(readList(), "2000, line 7000, line 8999, true", "far more at once");
		longOutput.show(linesTo(3000).slice(500), 9500);
		assertEqual(readList(), "2000, line 1000, line 2999, true", "with a number of the first line given");
	},

	async "a line under an output is run, brings back what was run before, and offers words"() {
		const layoutLink = await addLayout(), outputNode = createPlane().enter(new PlainScreen()).screen.appendChild(el("output-view", { style: { "block-size": "300px" } }));
		const sentTexts = ["dim yard", "lit hall"], waitTurn = () => new Promise((waitDone) => setTimeout(waitDone, 50));
		let refusalText = "", offerCount = 0;
		new OutputView(outputNode, { label: "Console", readSent: () => sentTexts, readOffers: () => ["help", `offer ${offerCount += 1}`], onSend: async (sentText) => {
			if (refusalText) { throw new Error(refusalText); }
			sentTexts.unshift(sentText);
		} });
		const fieldNode = outputNode.querySelector("talk-line input"), runButton = outputNode.querySelector("talk-line > .button-run"), faultNode = outputNode.querySelector("[role='alert']");
		const pressKey = (keyName, keyParts = {}) => fieldNode.dispatchEvent(new KeyboardEvent("keydown", { key: keyName, bubbles: true, cancelable: true, ...keyParts })) ? "free" : "taken";
		const typeText = (typedText) => { fieldNode.value = typedText; fieldNode.dispatchEvent(new InputEvent("input", { bubbles: true })); };
		try {
			assertEqual([fieldNode.getAttribute("autocapitalize"), fieldNode.spellcheck, fieldNode.autocomplete, runButton.dataset.i, runButton.hasAttribute("aria-disabled"), fieldNode.closest("label").className].join(), "none,false,off,run,true,label-command", "a line for commands");
			assertEqual([pressKey("ArrowDown"), fieldNode.value].join(), "free,", "down, with nothing brought back");
			typeText("half a");
			assertEqual([pressKey("ArrowUp"), fieldNode.value, pressKey("ArrowUp"), fieldNode.value, pressKey("ArrowUp"), fieldNode.value].join(), "taken,dim yard,taken,lit hall,taken,lit hall", "up, to the oldest one");
			assertEqual([pressKey("ArrowDown"), fieldNode.value, pressKey("ArrowDown"), fieldNode.value, pressKey("ArrowDown")].join(), "taken,dim yard,taken,half a,free", "down, to what was half typed");
			pressKey("ArrowUp");
			assertEqual([pressKey("Enter", { isComposing: true }), sentTexts.length].join(), "free,2", "a key of an input method runs nothing");
			typeText("dim gate");
			assertEqual([pressKey("Enter"), runButton.hasAttribute("aria-busy")].join(), "taken,true", "run");
			await waitTurn();
			assertEqual([sentTexts.join("+"), fieldNode.value, runButton.hasAttribute("aria-disabled"), pressKey("ArrowUp"), fieldNode.value].join(), "dim gate+dim yard+lit hall,,true,taken,dim gate", "it is gone from the line, and up begins with the last one");
			refusalText = "No connection";
			runButton.click();
			await waitTurn();
			assertEqual([faultNode.textContent, fieldNode.value].join(), "No connection,dim gate", "what failed stays, with its reason");
			const offerTexts = () => [...fieldNode.list.options].map((offerNode) => offerNode.value).join();
			fieldNode.dispatchEvent(new FocusEvent("focus"));
			assertEqual(offerTexts(), "help,offer 1", "words of the application");
			fieldNode.dispatchEvent(new FocusEvent("focus"));
			assertEqual(offerTexts(), "help,offer 2", "read anew when a person comes to the line");
			const [viewBox, listBox, lineBox] = [outputNode, outputNode.querySelector("output-list"), outputNode.querySelector("talk-line")].map((boxNode) => boxNode.getBoundingClientRect());
			assertEqual([fieldNode.offsetHeight >= 24, runButton.offsetWidth > 0, listBox.height > 0, Math.abs(lineBox.top - listBox.bottom) < 1, lineBox.bottom <= viewBox.bottom].join(), "true,true,true,true,true", "its place under the lines");
			typeText("dim the lamp of the yard ".repeat(20));
			assertEqual([fieldNode.getBoundingClientRect().right <= runButton.getBoundingClientRect().left, runButton.getBoundingClientRect().right <= viewBox.right].join(), "true,true", "a long command stays inside its line");
			const plainNode = el("output-view"), twoNode = el("output-view");
			new OutputView(plainNode, { label: "Plain" });
			new OutputView(twoNode, { label: "Two", onSend: () => {} });
			assertEqual([plainNode.querySelector("talk-line"), twoNode.querySelector("datalist"), twoNode.querySelector("input").hasAttribute("list")].join(), ",,false", "no line without `onSend`, and no list without words");
		} finally {
			layoutLink.remove();
		}
	},

	async "the word in a line to type in is of that line alone, and a field of a form with its name has none"() {
		const layoutLinks = [await addLayout(), await addLayout("mlt-lang-en.css")], hostNode = createPlane().enter(new PlainScreen()).screen;
		const wordsOf = (parentName) => ["message", "command"].map((lineName) => getComputedStyle(hostNode.appendChild(el(parentName, null, el("label", { class: `label-${lineName}` }))).firstElementChild, "::after").content);
		try {
			assertEqual([...wordsOf("talk-line"), ...wordsOf("form-row")].join(), '"Message","Command",none,none', "in a line, and in a form");
		} finally {
			layoutLinks.forEach((layoutLink) => layoutLink.remove());
		}
	},

	async "an output follows its end, stays where a person reads, drops its oldest lines, and is searched"() {
		const layoutLink = await addLayout(), outputNode = createPlane().enter(new PlainScreen()).screen.appendChild(el("output-view", { style: { "block-size": "300px" } }));
		const makeLines = (firstNumber, lineCount) => Array.from({ length: lineCount }, (emptySlot, lineIndex) => `Line ${firstNumber + lineIndex}${(firstNumber + lineIndex) % 20 === 5 ? " Failed" : ""}`);
		const buildOutput = new OutputView(outputNode, { label: "Build", findLabel: "Find in the output" });
		const listNode = outputNode.querySelector("output-list"), findNode = outputNode.querySelector("input"), newestButton = outputNode.querySelector(".button-newest"), countNode = outputNode.querySelector("[role='status']");
		const isAtEnd = () => listNode.scrollHeight - listNode.scrollTop - listNode.clientHeight < 2, waitTurn = () => new Promise((waitDone) => setTimeout(waitDone, 50));
		const pressEnter = (keyParts = {}) => findNode.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...keyParts }));
		const typeText = (typedText) => { findNode.value = typedText; findNode.dispatchEvent(new InputEvent("input", { bubbles: true })); };
		const currentText = () => [...listNode.querySelectorAll("[aria-current]")].map((lineNode) => lineNode.textContent).join();
		try {
			buildOutput.show(makeLines(0, 60));
			assertEqual([listNode.getAttribute("role"), listNode.getAttribute("aria-label"), listNode.tabIndex, findNode.getAttribute("aria-label"), listNode.children.length, isAtEnd(), listNode.matches(".cut")].join(), "log,Build,0,Find in the output,60,true,false", "at first, at its end");
			const keptNode = listNode.children[30];
			buildOutput.show([...makeLines(0, 60), "Half"]);
			buildOutput.show([...makeLines(0, 60), "Half a line", "<b>next</b>"]);
			assertEqual([listNode.children[30] === keptNode, listNode.children.length, listNode.children[60].textContent, listNode.lastElementChild.textContent, isAtEnd()].join(), "true,62,Half a line,<b>next</b>,true", "it grows, its last line too, and no line is drawn anew");
			listNode.scrollTop = 600;
			await waitTurn();
			const keptTop = keptNode.getBoundingClientRect().top;
			buildOutput.show(makeLines(10, 55), 10);
			assertEqual([listNode.children.length, listNode.firstElementChild.textContent, listNode.matches(".cut"), Math.abs(keptNode.getBoundingClientRect().top - keptTop) < 2, newestButton.hidden, newestButton.querySelector(".count").textContent].join(), "55,Line 10,true,true,false,3", "the oldest lines go, and what is read stays in its place");
			newestButton.click();
			await waitTurn();
			assertEqual([isAtEnd(), newestButton.hidden].join(), "true,true", "a press leads to the end");

			const crossNode = outputNode.querySelector("search-field > .button-clear"), crossShown = () => Boolean(crossNode?.offsetWidth);
			assertEqual(crossShown(), false, "nothing to clear");
			typeText("lost");
			assertEqual([crossShown(), listNode.querySelectorAll(".found").length].join(), "true,0", "a cross while there is a text");
			typeText("Half");
			crossNode.click();
			assertEqual([findNode.value, listNode.querySelectorAll(".found").length, countNode.textContent, document.activeElement === findNode, crossShown()].join(), ",0,,true,false", "cleared by the cross, and ready for the next");
			typeText("FAILED");
			assertEqual([listNode.querySelectorAll(".found").length, countNode.textContent, isAtEnd()].join(), "2,2,true", "found in any case, and nothing moves yet");
			pressEnter();
			await waitTurn();
			assertEqual([currentText(), countNode.textContent, isAtEnd(), Math.abs(listNode.querySelector("[aria-current]").getBoundingClientRect().top - listNode.getBoundingClientRect().top) < 300].join(), "Line 25 Failed,1/2,false,true", "the first one");
			pressEnter();
			assertEqual(currentText(), "Line 45 Failed", "the next one");
			pressEnter();
			assertEqual(currentText(), "Line 25 Failed", "round again");
			pressEnter({ shiftKey: true });
			assertEqual([currentText(), countNode.textContent].join(), "Line 45 Failed,2/2", "and back");
			buildOutput.show([...makeLines(10, 55), "It failed again"], 10);
			assertEqual([listNode.lastElementChild.matches(".found"), countNode.textContent].join(), "true,2/3", "a new line is searched too");
			buildOutput.show([...makeLines(10, 55), "It failed again", "Half"], 10);
			buildOutput.show([...makeLines(10, 55), "It failed again", "Half failed"], 10);
			assertEqual([listNode.lastElementChild.matches(".found"), countNode.textContent].join(), "true,2/4", "and the rest of a line that was half there");
			buildOutput.show([...makeLines(10, 55), "It failed again"], 10);
			pressEnter({ shiftKey: true });
			assertEqual([currentText(), countNode.textContent].join(), "Line 25 Failed,1/3", "back is not forward");
			typeText("fail");
			assertEqual([currentText(), countNode.textContent].join(), ",3", "other words begin anew");
			pressEnter({ shiftKey: true });
			assertEqual([currentText(), countNode.textContent].join(), "It failed again,3/3", "back begins at the last one");
			typeText("");
			assertEqual([listNode.querySelectorAll(".found, [aria-current]").length, countNode.textContent].join(), "0,", "with no words nothing is found");

			buildOutput.show(makeLines(500, 3), 500);
			assertEqual([listNode.children.length, listNode.firstElementChild.textContent].join(), "3,Line 500", "with a gap it starts anew");
			buildOutput.show(["Other"]);
			assertEqual([listNode.children.length, listNode.textContent, listNode.matches(".cut")].join(), "1,Other,false", "another output takes its place");
			buildOutput.show(makeLines(0, 30));
			buildOutput.show(makeLines(5, 30), 5);
			assertEqual([listNode.children.length, listNode.firstElementChild.textContent].join(), "30,Line 5 Failed", "and drops its own oldest lines");
			buildOutput.show([]);
			assertEqual(listNode.children.length, 0, "an empty one");
			const plainNode = el("output-view");
			new OutputView(plainNode, { label: "Build" });
			assertEqual(plainNode.querySelector("input"), null, "with no name for it there is no search");
		} finally {
			layoutLink.remove();
		}
	},

	async "a search finds at hand while a person types, asks the rest once the typing rests, and says of each what became of it"() {
		const layoutLink = await addLayout(), testPlane = createPlane(), screenNode = testPlane.enter(new PlainScreen()).screen, heardPresses = [];
		testPlane.onCommand(({ detail: { command: commandName, target: pressedNode } }) => heardPresses.push(`${commandName} ${pressedNode.dataset.arg}`));
		const inputNode = el("input", { type: "search" }), fieldNode = el("search-field", { "data-i": "search" }, inputNode), listNode = el("index-list");
		screenNode.append(fieldNode, listNode);
		let roomNames = ["Hall", "Hall of the guests", "Yard"], rowLine = "Dark";
		const askedTexts = [], paperAnswers = [], shownTexts = [], makeRow = (rowName) => ({ id: rowName, name: rowName, lines: [rowLine], command: "pick", argument: rowName });
		const houseFind = new FindBox(fieldNode, listNode, {
			label: "Find in the house", onText: (shownText) => shownTexts.push(shownText),
			groups: [
				{ id: "rooms", label: "Rooms", icon: "open", find: (findText) => roomNames.filter((roomName) => roomName.toLowerCase().includes(findText.toLowerCase())).map(makeRow) },
				{ id: "papers", label: "Papers", isRemote: true, find: (findText) => new Promise((findDone, findFailed) => { askedTexts.push(findText); paperAnswers.push({ findDone, findFailed }); }) }
			]
		});
		const typeText = (typedText) => { inputNode.value = typedText; inputNode.dispatchEvent(new InputEvent("input", { bubbles: true })); };
		const shownRows = () => [...listNode.children].filter((rowNode) => !rowNode.inert).map((rowNode) => rowNode.matches("index-header") ? `[${rowNode.querySelector("span").textContent} ${rowNode.querySelector("small")?.textContent ?? ""}${rowNode.getAttribute("aria-busy") ? " busy" : ""}]` : rowNode.className.includes("find-none") ? "none" : rowNode.matches("find-fault") ? `failed ${rowNode.querySelector("span").textContent}` : rowNode.querySelector("b").textContent).join();
		const waitTime = (milliseconds) => new Promise((waitDone) => setTimeout(waitDone, milliseconds)), clearButton = fieldNode.querySelector(".button-clear"), countNode = fieldNode.querySelector("[role='status']");
		const pressKey = (keyName) => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: keyName, bubbles: true, cancelable: true }));
		try {
			assertEqual([inputNode.getAttribute("aria-label"), listNode.hidden, clearButton.offsetWidth === 0, countNode.textContent].join(), "Find in the house,true,true,", "at rest");
			typeText("ha");
			assertEqual([shownRows(), listNode.hidden, clearButton.offsetWidth === 0, countNode.textContent].join(), "[Rooms 2],Hall,Hall of the guests,false,false,2", "what is at hand, at once");
			await waitTime(400);
			assertEqual(askedTexts.length, 0, "two letters are too few to ask with");
			typeText("hal");
			typeText("hall");
			assertEqual([askedTexts.length, shownRows()].join(), "0,[Rooms 2],Hall,Hall of the guests,[Papers  busy]", "nothing is asked while the typing goes on");
			await waitTime(150);
			assertEqual(askedTexts.length, 0, "nor before the typing has rested");
			await waitTime(250);
			assertEqual(askedTexts.join(), "hall", "asked once");
			paperAnswers[0].findDone({ rows: [makeRow("Plan of the hall")], hasMore: true });
			await waitTime(0);
			assertEqual([shownRows(), countNode.textContent].join(), "[Rooms 2],Hall,Hall of the guests,[Papers 1+],Plan of the hall,3+", "answered, and there is more");
			typeText("hall ");
			await waitTime(400);
			assertEqual(askedTexts.length, 1, "a space more is no other search");
			listNode.querySelector(".tile").click();
			assertEqual(heardPresses.join(), "pick Hall", "a find raises its command");

			roomNames = ["Hall", "Small hall"];
			houseFind.refresh();
			await waitTime(400);
			assertEqual([shownRows(), askedTexts.length].join(), "[Rooms 2],Hall,Small hall,[Papers 1+],Plan of the hall,1", "what is at hand is looked through again, and nothing is asked");
			listNode.querySelectorAll("index-header button")[1].click();
			assertEqual([shownRows(), listNode.querySelector("index-header button").getAttribute("aria-pressed")].join(), "[Papers 1+],Plan of the hall,true", "one kind alone");
			listNode.querySelector("index-header button").click();
			assertEqual(shownRows(), "[Rooms 2],Hall,Small hall,[Papers 1+],Plan of the hall", "and all again");

			inputNode.focus();
			const walkedNames = ["ArrowDown", "ArrowDown", "ArrowDown", "ArrowDown", "ArrowUp", "ArrowUp", "ArrowUp"].map((keyName) => { pressKey(keyName); return document.activeElement === inputNode ? "field" : document.activeElement.querySelector("b").textContent; });
			assertEqual(walkedNames.join(), "Hall,Small hall,Plan of the hall,Plan of the hall,Small hall,Hall,field", "the arrows go from the field through the finds and back");

			typeText("yard");
			await waitTime(400);
			typeText("small");
			await waitTime(400);
			paperAnswers[2].findFailed(new Error("No answer"));
			await waitTime(0);
			paperAnswers[1].findDone({ rows: [makeRow("Plan of the yard")] });
			await waitTime(0);
			assertEqual([shownRows(), countNode.textContent].join(), "[Rooms 1],Small hall,[Papers ],failed No answer,1", "a failure is said, and a late answer dropped");
			listNode.querySelector("find-fault button").focus();
			listNode.querySelector("find-fault button").click();
			assertEqual([askedTexts.join(), shownRows(), document.activeElement === inputNode].join(), "hall,yard,small,small,[Rooms 1],Small hall,[Papers  busy],true", "asked again by a press, and the field has the focus of the button that goes");
			paperAnswers[3].findDone([]);
			await waitTime(0);
			assertEqual(shownRows(), "[Rooms 1],Small hall", "a kind with no find has no head");
			listNode.querySelector("index-header button").click();
			typeText("hall of");
			roomNames = ["Yard"];
			houseFind.refresh();
			assertEqual([shownRows(), countNode.textContent].join(), "[Rooms ],none,0", "a chosen kind keeps its head, so there is a way back");
			listNode.querySelector("index-header button").click();
			typeText("zzz");
			assertEqual(shownRows(), "[Papers  busy]", "nothing found is not said while one is still asked");
			typeText("qq");
			assertEqual([shownRows(), countNode.textContent].join(), "none,0", "nothing found");
			clearButton.focus();
			clearButton.click();
			assertEqual([inputNode.value, listNode.hidden, document.activeElement === inputNode, clearButton.offsetWidth === 0, countNode.textContent, shownTexts.at(-1) === ""].join(), ",true,true,true,,true", "emptied, and ready for the next");
			roomNames = ["Hall", "Small hall"];
			houseFind.find("hall");
			assertEqual([inputNode.value, shownRows(), shownTexts.at(-1)].join(), "hall,[Rooms 2],Hall,Small hall,[Papers  busy],hall", "words that the application gives");
			clearButton.click();
			await waitTime(400);
			assertEqual(askedTexts.length, 4, "emptied before the typing rested, it asks nothing");

			houseFind.find("hall");
			rowLine = "Lit";
			houseFind.refresh();
			assertEqual([...listNode.querySelectorAll(".tile:not([inert])")].map((tileNode) => tileNode.textContent.includes("Lit")).join(), "true,true", "a find that changed is drawn anew");
			inputNode.focus();
			inputNode.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", isComposing: true, bubbles: true, cancelable: true }));
			assertEqual(document.activeElement === inputNode, true, "an arrow in a word still being composed is its own");
			await waitTime(400);
			paperAnswers[4].findFailed(new Error("No answer"));
			await waitTime(0);
			typeText("halls");
			assertEqual(shownRows(), "[Papers  busy]", "new words take the old failure away");
			typeText("hall");
			listNode.querySelector("index-header button").click();
			clearButton.click();
			typeText("ha");
			assertEqual(listNode.querySelector("index-header button").getAttribute("aria-pressed"), "false", "the choice of a kind goes with the words");
		} finally {
			layoutLink.remove();
		}
	},

	async "a second round adds finds below the first ones, says nothing of a failure, and goes with the words"() {
		const inputNode = el("input", { type: "search" }), fieldNode = el("search-field", null, inputNode), listNode = el("index-list"), firstAnswers = [], moreAnswers = [], moreCalls = [];
		const makeRow = (rowName) => ({ id: rowName, name: rowName, command: "pick" }), waitTime = (milliseconds) => new Promise((waitDone) => setTimeout(waitDone, milliseconds));
		const paperFind = new FindBox(fieldNode, listNode, { label: "Find", groups: [{
			id: "papers", label: "Papers", isRemote: true,
			find: (findText) => new Promise((findDone, findFailed) => firstAnswers.push({ findText, findDone, findFailed })),
			findMore: (findText, firstRows) => new Promise((findDone, findFailed) => { moreCalls.push(`${findText}: ${firstRows.map(({ id: rowId }) => rowId)}`); moreAnswers.push({ findDone, findFailed }); })
		}] });
		const shownFinds = () => [...listNode.querySelectorAll(".tile:not([inert]) b")].map((nameNode) => nameNode.textContent).join(), isBusy = () => listNode.querySelector("index-header[aria-busy]") !== null, shownCount = () => fieldNode.querySelector("[role='status']").textContent;
		document.getElementById("testStage").append(fieldNode, listNode);
		try {
			paperFind.find("hall");
			await waitTime(400);
			assertEqual(moreCalls.length, 0, "the second round waits for the first answer");
			firstAnswers[0].findDone([makeRow("Plan"), makeRow("Bill")]);
			await waitTime(0);
			assertEqual([moreCalls.join(), shownFinds(), isBusy()].join(), "hall: Plan,Bill,Plan,Bill,false", "the first finds stand, and the search has ended for the person");
			moreAnswers[0].findDone({ rows: [makeRow("Bill"), makeRow("Letter"), makeRow("Letter")], hasMore: true });
			await waitTime(0);
			assertEqual([shownFinds(), shownCount()].join(), "Plan,Bill,Letter,3+", "more stand below, each once");

			paperFind.refresh({ isAskedAnew: true });
			assertEqual([shownFinds(), isBusy()].join(), ",true", "asked anew, as for another role, what was found goes at once");
			await waitTime(400);
			assertEqual(firstAnswers.map(({ findText }) => findText).join(), "hall,hall", "the same words are asked again");
			firstAnswers[1].findDone([makeRow("Plan")]);
			await waitTime(0);
			moreAnswers[1].findFailed(new Error("No model"));
			await waitTime(0);
			assertEqual([shownFinds(), listNode.querySelector("find-fault"), shownCount()].join(), "Plan,,1", "a failed second round takes nothing away and says nothing");

			paperFind.find("yard");
			await waitTime(400);
			firstAnswers[2].findDone([makeRow("Map")]);
			await waitTime(0);
			paperFind.find("pond");
			moreAnswers[2].findDone([makeRow("Late")]);
			await waitTime(0);
			assertEqual([shownFinds(), isBusy()].join(), "Map,true", "a second answer to words that have changed is dropped");
			await waitTime(400);
			firstAnswers[3].findFailed(new Error("No answer"));
			await waitTime(0);
			assertEqual(moreCalls.length, 3, "where the first round failed there is no second");
			paperFind.find("lake");
			await waitTime(400);
			firstAnswers[4].findDone([]);
			await waitTime(0);
			moreAnswers[3].findDone([makeRow("Shore")]);
			await waitTime(0);
			assertEqual([moreCalls.at(-1), shownFinds(), listNode.querySelector(".find-none:not([inert])")].join(), "lake: ,Shore,", "a first round that found nothing has a second one too");
		} finally {
			fieldNode.remove();
			listNode.remove();
		}
	},

	async "a button opens its menu in a panel, which closes by a choice, a press beside it, Escape and the button itself"() {
		const layoutLink = await addLayout(), testPlane = createPlane(), screenNode = testPlane.enter(new PlainScreen()).screen, heardPresses = [];
		testPlane.onCommand(({ detail: { command: commandName, target: pressedNode } }) => heardPresses.push([commandName, pressedNode.dataset.arg, document.activeElement === lampButton].join(" ")));
		let askedCount = 0;
		const lampButton = menuButton("show-more", () => { askedCount += 1; return [[{ id: "light", argument: "hall", label: "Light" }, { id: "break", label: "Break", refusal: "Not now" }], [{ id: "colour", label: "Colour", entries: () => [{ id: "red", label: "Red" }] }]]; });
		const besideNode = el("button", null, "beside");
		screenNode.append(lampButton, besideNode);
		const panelNode = () => testPlane.element.querySelector("drop-panel:not([inert])"), entryNode = (entryText) => [...panelNode().querySelectorAll("button")].find((buttonNode) => buttonNode.textContent.startsWith(entryText));
		const pressAt = (pressedNode) => { pressedNode.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); pressedNode.click(); };
		const isOpen = () => [panelNode() !== null, lampButton.getAttribute("aria-expanded")].join();
		try {
			assertEqual([isOpen(), askedCount].join(), "false,false,0", "at rest");
			const arrowCount = (buttonNode) => buttonNode.querySelector("menu-arrow").getClientRects().length;
			assertEqual([arrowCount(lampButton), arrowCount(screenNode.appendChild(el("header-side", null, menuButton("show-more", () => []))).firstChild)].join(), "1,0", "an arrow beside the word, and none in a head");
			pressAt(lampButton);
			assertEqual([isOpen(), panelNode().matches(":popover-open"), document.activeElement === entryNode("Light")].join(), "true,true,true,true", "opened over everything, with the focus on the first entry");
			document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }));
			assertEqual(document.activeElement === entryNode("Break"), true, "an arrow goes on");
			pressAt(entryNode("Break"));
			pressAt(entryNode("Colour"));
			assertEqual([isOpen(), entryNode("Red") !== undefined, heardPresses.length].join(), "true,true,true,0", "a refused entry and a branch leave it open");
			pressAt(entryNode("Light"));
			assertEqual([isOpen(), heardPresses.join()].join(), "false,false,light hall true", "a choice is raised, with the focus back on the button");
			for (const [closingName, closingAct] of [["the button", () => pressAt(lampButton)], ["a press beside it", () => pressAt(besideNode)], ["the focus gone elsewhere", () => besideNode.focus()], ["Escape", () => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }))]]) {
				pressAt(lampButton);
				assertEqual(isOpen(), "true,true", `open before ${closingName}`);
				closingAct();
				assertEqual(isOpen(), "false,false", closingName);
			}
			assertEqual(heardPresses.length, 1, "Escape is taken by the panel alone");
			assertEqual(testPlane.element.querySelector("drop-panel"), null, "nothing is left in the page");
		} finally {
			layoutLink.remove();
		}
	},

	async "a panel stands under its thing, or over it where there is more room, and inside the window"() {
		const layoutLink = await addLayout(), { clientWidth, clientHeight } = document.documentElement;
		const placeOf = (anchorStyle, contentHeight, panelOptions) => {
			const anchorNode = testStage.appendChild(el("button", { style: { position: "fixed", width: "40px", height: "20px", ...anchorStyle } }));
			const closePanel = openPanel(anchorNode, el("div", { style: { width: "200px", height: `${contentHeight}px` } }), panelOptions);
			const panelBox = testStage.querySelector("drop-panel:not([inert])").getBoundingClientRect(), anchorBox = anchorNode.getBoundingClientRect();
			closePanel();
			return { isUnder: panelBox.top >= anchorBox.bottom, isOver: panelBox.bottom <= anchorBox.top + .01, isInside: panelBox.top >= 0 && panelBox.left >= 0 && panelBox.right <= clientWidth + .01 && panelBox.bottom <= clientHeight + .01, atStart: panelBox.left === anchorBox.left, atEnd: Math.abs(panelBox.right - anchorBox.right) < .1 };
		};
		const namesOf = (placeData) => Object.keys(placeData).filter((placeName) => placeData[placeName]).join();
		try {
			assertEqual(namesOf(placeOf({ top: "100px", left: "100px" }, 100)), "isUnder,isInside,atStart", "under");
			assertEqual(namesOf(placeOf({ bottom: "10px", left: "100px" }, 100)), "isOver,isInside,atStart", "over");
			assertEqual(namesOf(placeOf({ top: "100px", right: "0" }, 100)), "isUnder,isInside,atEnd", "at the edge");
			assertEqual(namesOf(placeOf({ top: "100px", left: "100px" }, 5000)), "isUnder,isInside,atStart", "a long one scrolls inside");
			assertEqual(namesOf(placeOf({ bottom: "100px", left: "100px" }, 5000)), "isOver,isInside,atStart", "also over its thing");
			const closeText = openPanel(testStage.appendChild(el("button", { style: { position: "fixed", top: "100px", right: "0" } })), el("p", null, "word ".repeat(40))), textPanel = testStage.querySelector("drop-panel:not([inert])"), textWidth = textPanel.offsetWidth;
			// as it stands after the window became narrower
			textPanel.style.left = `${clientWidth - 100}px`;
			assertEqual(textPanel.offsetWidth < textWidth, true, "a text is squeezed by the edge");
			window.dispatchEvent(new Event("resize"));
			assertEqual(textPanel.offsetWidth, textWidth, "and takes its width again");
			closeText();
			testStage.dir = "rtl";
			assertEqual(namesOf(placeOf({ top: "100px", left: "400px" }, 100)), "isUnder,isInside,atEnd", "from right to left");
			testStage.removeAttribute("dir");
			const hintButton = testStage.appendChild(el("button")), closeHint = openPanel(hintButton, el("p", null, "A hint"), { isStaying: true });
			window.dispatchEvent(new PointerEvent("pointerdown"));
			testStage.appendChild(el("button")).focus();
			assertEqual(testStage.querySelector("drop-panel:not([inert])") !== null, true, "one that stays is closed by its button alone");
			closeHint();
			assertEqual(testStage.querySelector("drop-panel:not([inert])"), null, "or by the one who opened it");
		} finally {
			testStage.removeAttribute("dir");
			layoutLink.remove();
		}
	},

	"the application is told of each open window, which one is in sight, and when one is let go"() {
		const testPlane = createPlane(), hallScreen = Object.assign(new PlainScreen(), { isKept: true }), gardenScreen = Object.assign(new PlainScreen(), { isKept: true }), toldLists = [];
		const namesOf = (openWindows) => openWindows.map(({ screen: openScreen, isShown }) => `${openScreen === hallScreen ? "hall" : "garden"}${isShown ? "+" : ""}`).join(" ");
		testPlane.onWindows(({ detail: windowDetail }) => toldLists.push(namesOf(windowDetail.windows)));
		const toldBy = (windowStep) => {
			toldLists.length = 0;
			windowStep();
			return `${toldLists.join("|")}/${namesOf(testPlane.windows)}`;
		};
		assertEqual(toldBy(() => testPlane.enter(new PlainScreen())), "/", "a screen that is not kept is no window");
		assertEqual(toldBy(() => testPlane.enter(hallScreen)), "hall+/hall+", "opened");
		assertEqual(toldBy(() => testPlane.enter(gardenScreen)), "hall garden+/hall garden+", "a second one over it");
		assertEqual(toldBy(() => testPlane.enter(hallScreen)), "hall+ garden/hall+ garden", "the first one back, in its place");
		assertEqual(toldBy(() => testPlane.enter(hallScreen)), "/hall+ garden", "the same one again tells nothing");
		assertEqual(toldBy(() => testPlane.enter(new ScreenModal(pageTemplates))), "/hall+ garden", "a box over it hides no window");
		testPlane.closeModal();
		assertEqual(toldBy(() => testPlane.enter(new PlainScreen())), "hall garden/hall garden", "minimised");
		assertEqual(toldBy(() => gardenScreen.release()), "hall/hall", "let go out of sight");
		testPlane.enter(hallScreen);
		assertEqual(toldBy(() => hallScreen.release()), "/", "let go in sight");
		assertEqual(toldLists.length, 1, "told that none is left");
		assertEqual(toldBy(() => testPlane.enter(new PlainScreen())), "/", "and left without a word");
	},

	"screen: one that was let go out of sight leaves the page, and is whole when it is entered again"() {
		const testPlane = createPlane(), firstScreen = Object.assign(new PlainScreen(), { isKept: true }), typedNode = firstScreen.screen.appendChild(el("input"));
		testPlane.enter(firstScreen);
		typedNode.value = "half a word";
		testPlane.enter(new PlainScreen());
		assertEqual(firstScreen.screen.isConnected, true, "kept out of sight");
		firstScreen.release();
		assertEqual(firstScreen.screen.isConnected, false, "let go");
		testPlane.enter(firstScreen);
		assertEqual([testPlane.view === firstScreen, typedNode.isConnected, typedNode.value, firstScreen.screen.matches(".ui-hide, .ui-disappear")].join(), "true,true,half a word,false", "entered again");
	},

	async "a kept screen stays as it was left while others are shown, its frame included, and goes when it is let go"() {
		const layoutLink = await addLayout(), testPlane = createPlane(), keptScreen = new PlainScreen(), frameNode = el("iframe", { srcdoc: '<body style="height:4000px"><input>' });
		keptScreen.isKept = true;
		keptScreen.screen.append(frameNode);
		const frameLoad = new Promise((frameLoaded) => frameNode.addEventListener("load", frameLoaded, { once: true }));
		testPlane.enter(keptScreen);
		await frameLoad;
		const frameWindow = frameNode.contentWindow;
		frameWindow.document.querySelector("input").value = "half a li";
		frameWindow.scrollTo(0, 300);
		for (let enterCount = 0; enterCount < 2; enterCount += 1) {
			const otherScreen = testPlane.enter(new PlainScreen());
			assertEqual([keptScreen.screen.isConnected, keptScreen.screen.getClientRects().length, testPlane.view === otherScreen].join(), "true,0,true", "the kept screen out of sight");
			await new Promise((shortWait) => setTimeout(shortWait, 60));
			testPlane.enter(keptScreen);
			assertEqual([keptScreen.screen.getClientRects().length, testPlane.view === keptScreen].join(), "1,true", "the kept screen back");
			assertEqual([frameNode.contentWindow === frameWindow, frameWindow.document.querySelector("input").value, frameWindow.scrollY].join(), "true,half a li,300", "its frame, the text in it and its place");
		}
		testPlane.enter(new PlainScreen());
		keptScreen.release();
		assertEqual(keptScreen.screen.isConnected, false, "let go out of sight");
		testPlane.enter(keptScreen);
		testPlane.enter(new PlainScreen());
		await new Promise((shortWait) => setTimeout(shortWait, 600));
		assertEqual(keptScreen.screen.isConnected, false, "let go in sight, then left");
		layoutLink.remove();
	},

	"a value is written by the kind of its field"() {
		const lampOptions = [{ id: "h", name: "Hall" }, "Office"], momentTime = Date.UTC(2026, 4, 4, 9, 30) / 1000;
		const momentText = new Date(momentTime * 1000).toLocaleString("en", { dateStyle: "medium", timeStyle: "short" });
		const momentMarkup = `<time datetime="2026-05-04T09:30:00.000Z" title="2026-05-04T09:30:00.000Z">${momentText}</time>`;
		for (const [fieldData, shownValue, expectedText] of [
			[{}, "a\nb", "a\nb"], [{}, 1234.5, "1,234.5"], [{}, { time: momentTime }, momentMarkup], [{ kind: "number" }, 0, "0"],
			[{ kind: "moment" }, { time: momentTime }, momentMarkup], [{ kind: "moment" }, momentTime, momentMarkup], [{ kind: "moment" }, "2026-05-04T09:30:00.000Z", momentMarkup], [{ kind: "moment" }, "soon", "soon"],
			[{ kind: "list" }, [{ time: momentTime }], momentText],
			[{ kind: "flag", label: "Lit" }, true, '<input type="checkbox" disabled="" checked="" aria-label="Lit">'], [{ kind: "flag", name: "lit" }, false, '<input type="checkbox" disabled="" aria-label="lit">'],
			[{ kind: "choice", options: lampOptions }, "h", "Hall"], [{ kind: "choice", options: lampOptions }, "Office", "Office"], [{ kind: "choice", options: lampOptions }, "gone", "gone"], [{ kind: "record", collection: "lamps" }, "h", "h"],
			[{ kind: "several", options: lampOptions }, ["h", "Office"], "Hall, Office"], [{ kind: "list" }, ["a", 1200], "a, 1,200"], [{ kind: "list" }, [], ""],
			[{ kind: "link" }, "https://example.org/a", '<a href="https://example.org/a" target="_blank" rel="noreferrer">https://example.org/a</a>'],
			[{ kind: "link" }, { address: "https://example.org/a", name: "Lamp <b>" }, '<a href="https://example.org/a" target="_blank" rel="noreferrer">Lamp &lt;b&gt;</a>'],
			[{ kind: "link" }, { address: "javascript:alert(1)", name: "Lamp" }, '<span title="javascript:alert(1)">Lamp</span>'],
			[{ kind: "code" }, "a <b>", "<code>a &lt;b&gt;</code>"],
			[{ kind: "bytes" }, 512, "512 byte"], [{ kind: "bytes" }, 1500, "1.5 kB"], [{ kind: "bytes" }, 999999, "1 MB"], [{ kind: "bytes" }, 2e18, "2,000 PB"], [{ kind: "bytes" }, "many", "many"],
			[{ kind: "period" }, 0.25, "0.3 sec"], [{ kind: "period" }, 45, "45 sec"], [{ kind: "period" }, 3599.6, "1 hr"], [{ kind: "period" }, 5400, "1 hr 30 min"], [{ kind: "period" }, 90061, "1 day 1 hr"], [{ kind: "period" }, 86460, "1 day"], [{ kind: "period" }, "long", "long"],
			[{ kind: "password" }, "secret", "••••••"], [{ kind: "toString" }, "a", "a"]]) {
			assertEqual(writtenValue(shownValue, fieldData), expectedText, `${fieldData.kind} of ${JSON.stringify(shownValue)}`);
		}
		// a service may send one value where a list is due
		assertEqual(["several", "list", "tags"].map((fieldKind) => el("div", null, valueNode("h", { kind: fieldKind, options: lampOptions })).textContent.trim()).join(), "Hall,Hall,h", "one value in place of a list");
		assertEqual(writtenValue(1200, { kind: "list" }), "1,200", "one number in place of a list");
		assertEqual(["a|b", "a|b|", "a|b"].map((listedText, textIndex) => writtenValue(listedText, { kind: "list", separator: textIndex === 2 ? "" : "|" })).join("|"), ["a, b", "a, b", ""].join("|"), "a list split by its separator");
		for (const fieldKind of [undefined, "number", "moment", "flag", "choice", "several", "link", "code", "bytes", "period", "list", "password"]) {
			assertEqual(writtenValue(null, { kind: fieldKind }), "", `no value of ${fieldKind}`);
		}
	},

	"numbers use short units and keep the exact number in their hint"() {
		for (const [numberCount, compactText, exactText] of [[999, "999", "999"], [1000, "1K", "1,000"], [1500000, "1.5M", "1,500,000"], [179106192, "179M", "179,106,192"], [3383843740, "3.38B", "3,383,843,740"]]) {
			const numberNode = valueNode(numberCount, { kind: "number" });
			assertEqual(numberNode.textContent, compactText, `${numberCount} as a short number`);
			if (compactText !== exactText) {
				assertEqual(numberNode.title, exactText, `${numberCount} with its whole value in the hint`);
			}
		}
		const unitNode = valueNode(1500000, { kind: "number", unit: "kg" });
		assertEqual(`${unitNode.textContent}\t${unitNode.title}`, "1.5M kg\t1,500,000 kg", "a compact number with a unit");
		assertEqual(valueNode("many", { kind: "number" }), "many", "a number that is not a number");
	},

	"a geo value shows a country flag, and a geo row shows the code beside it"() {
		const geoNode = valueNode("nz", { kind: "geo" });
		assertEqual(`${geoNode.textContent}\t${geoNode.title}`, "🇳🇿\tnz", "the flag and its code");
		assertEqual(valueNode("nz", { kind: "geo-row" }).textContent, "nz 🇳🇿", "the row");
		assertEqual(String(valueNode("**", { kind: "geo" }).textContent ?? valueNode("**", { kind: "geo" })), "??", "no country");
	},

	async "reset and retry stand side by side, each with a picture of its own"() {
		const layoutLink = await addLayout();
		try {
			const pictureNames = ["reset", "retry"].map((buttonName) => getComputedStyle(testStage.appendChild(buttonNode(buttonName)), "::before").maskImage.match(/[^/]+\.svg/)?.[0]);
			assertEqual(pictureNames.join(), "reset.svg,retry.svg", "their pictures");
			assertEqual((await fetch("../src/mlt261/i/reset.svg")).ok, true, "the file of the new one");
		} finally {
			layoutLink.remove();
		}
	},

	async "a button that changes a thing has the picture of a pencil, and every picture that is named has its file"() {
		const layoutLink = await addLayout();
		try {
			assertEqual(getComputedStyle(testStage.appendChild(el("button", { "data-i": "edit" })), "::before").maskImage.match(/[^/]+\.svg/)?.[0], "edit.svg", "the pencil");
			const pictureNames = [...new Set((await (await fetch("../src/mlt261/mlt.css")).text()).match(/i\/[\w-]+\.svg/g))];
			const fileAnswers = await Promise.all(pictureNames.map(async (pictureName) => [pictureName, (await fetch(`../src/mlt261/${pictureName}`)).ok]));
			assertEqual(fileAnswers.length > 40, true, "the names that are looked at");
			assertEqual(fileAnswers.filter(([pictureName, isThere]) => !isThere).join(), "", "names with no file");
		} finally {
			layoutLink.remove();
		}
	},

	"one set of buttons: the name alone gives the icon, wherever the button stands"() {
		assertEqual(buttonNode("cancel", "close").outerHTML, '<button type="button" class="button-cancel" data-i="close" mlt-click="close"></button>', "a button");
		assertEqual(buttonNode("ok", "take", { argument: "h/1", look: "main", isPressed: true }).outerHTML, '<button type="button" class="button-ok main" data-i="check" data-arg="h/1" mlt-click="take" aria-pressed="true"></button>', "with all it can have");
		assertEqual(["ok", "confirm", "cancel", "close", "back", "menu", "copy", "clear", "retry", "refresh", "add", "remove", "show-more", "open", "open-tab"].filter((buttonName) => !buttonIcon(buttonName)).join(), "", "those the library brings");
		addButtons({ lamp: ["test-oil", "test-dim"], stop: ["test-dim"] });
		assertEqual(`${buttonIcon("test-oil")} ${buttonIcon("test-dim")} ${buttonIcon("test-gone")}`, "lamp stop undefined", "an application adds its own, and the last word counts");
	},
	"one set of buttons: an entry of a menu takes the icon of its name, and one with a label its own"() {
		const { hostNode } = createMenu([{ id: "lamp", label: "Hall", blocks: [[{ id: "open" }, { id: "retry", icon: "own" }, { id: "open", argument: "2", label: "Open" }]] }]);
		assertEqual([...hostNode.querySelectorAll("menu-block > button")].map((entryNode) => entryNode.dataset.icon ?? "-").join(), "open,own,-", "icons");
	},
	async "the head of a group in a list: its name folds the group, its arrow says so, and its number and buttons stand after it"() {
		const { listHeadNode } = await import("../src/mlt261/index.js"), layoutLink = await addLayout(), testPlane = createPlane(), heardCommands = [];
		try {
			testPlane.onCommand(({ detail: { command: commandName, target: pressedNode } }) => heardCommands.push(`${commandName}:${pressedNode.dataset.arg}`));
			const headData = { icon: "info", name: "Waiting", count: 0, command: "fold-group", argument: "waiting" };
			const [openHead, closedHead, plainHead] = [{ ...headData, isOpen: true, buttons: [buttonNode("add", "add-lamp")] }, { ...headData, isOpen: false }, { name: el("b", null, "Lamps") }].map((partData) => testPlane.element.querySelector("screen").appendChild(listHeadNode(partData)));
			assertEqual([openHead, closedHead].map((headNode) => headNode.querySelector("button.fold").getAttribute("aria-expanded")).join(), "true,false", "what a screen reader hears");
			assertEqual([openHead, closedHead].map((headNode) => getComputedStyle(headNode.querySelector("menu-arrow")).rotate).join(), "45deg,-45deg", "the arrow");
			const partLefts = ["menu-arrow", ".fold > span", "small", ".button-add"].map((partSelector) => openHead.querySelector(partSelector).getBoundingClientRect().left);
			assertEqual(partLefts.join(), partLefts.toSorted((oneLeft, otherLeft) => oneLeft - otherLeft).join(), "arrow, name, number, button");
			assertEqual([openHead.dataset.i, openHead.querySelector("small").textContent].join(), "info,0", "its picture, and a number that is nothing");
			closedHead.querySelector("button.fold").click();
			assertEqual(heardCommands.join(), "fold-group:waiting", "a press on the name");
			assertEqual(plainHead.outerHTML, "<index-header><span><b>Lamps</b></span></index-header>", "one that does not fold");
		} finally {
			layoutLink.remove();
			testPlane.element.remove();
		}
	},

	"one item box: a button in a list, and the same parts to read in a pane"() {
		const lampItem = { icon: "lamp", name: "Hall <b>", lines: ["on", null, "since May"], state: "running", count: 3 };
		const listNode = itemNode({ ...lampItem, command: "pick", argument: "lamps/h", group: "home", isPressed: false }), paneNode = itemNode(lampItem);
		assertEqual(listNode.outerHTML, '<button type="button" class="tile" data-i="lamp" data-arg="lamps/h" data-group="home" mlt-click="pick" aria-pressed="false"><b>Hall &lt;b&gt;</b><span>on</span><span>since May</span><i class="state" data-state="running"></i><i class="count">3</i></button>', "in a list");
		assertEqual(paneNode.cloneNode(false).outerHTML, '<pane-block data-i="lamp"></pane-block>', "in a pane");
		assertEqual(paneNode.innerHTML, listNode.innerHTML, "the same parts");
		assertEqual(itemNode({ name: "Bare" }).innerHTML, "<b>Bare</b>", "what is not known is not there");
		assertEqual(itemNode({ icon: "lamp", name: "Bare", isRow: true }).outerHTML, '<div class="tile" data-i="lamp"><b>Bare</b></div>', "a row to read");
		assertEqual(itemNode({ ...lampItem, command: "pick", isRow: true }).localName, "button", "a row that is pressed");
	},

	"what opens an item is the same in every menu, and only what is possible"() {
		const entryIds = (openOptions) => openEntries({ argument: "lamps/h", ...openOptions }).map((entryData) => `${entryData.id} ${entryData.argument}`).join();
		assertEqual(entryIds({ isOpenable: true, address: "https://example.org/h" }), "open lamps/h,open-tab lamps/h", "opened here and beside");
		assertEqual(entryIds({ isOpenable: true }), "open lamps/h", "no address");
		assertEqual(entryIds({ address: "https://example.org/h" }), "open-tab lamps/h", "only beside");
		assertEqual(entryIds({}), "", "nothing to open");
		assertEqual(entryIds({ address: true }), "open-tab lamps/h", "an address that the service makes on request");
		assertEqual(entryIds({ isOpenable: true, address: "mailto:lamp@example.org" }), "open lamps/h,open-address lamps/h", "an address that no tab can open is shown, and never both");
	},
	async "every button of the library has its words, in a button and in a menu"() {
		const sourceTexts = await Promise.all(["mlt261/buttons.js", "mlt261/mlt-lang-en.css", "mlt261-forms/mlt-forms-lang-en.css"].map(async (fileName) => (await fetch(`../src/${fileName}`)).text()));
		const buttonNames = [...sourceTexts[0].match(/\naddButtons\(\{([^}]*)\}/u)[1].matchAll(/"([a-z-]+)"/gu)].map(([, buttonName]) => buttonName);
		assertEqual([buttonNames.includes("open-tab"), buttonNames.includes("open-address")].join(), "true,true", "both ways to an address are in the set");
		assertEqual(buttonNames.filter((buttonName) => !new RegExp(`button\\.button-${buttonName}\\b(?!-)`, "u").test(sourceTexts[1] + sourceTexts[2])).join(), "", "a button with no words");
		assertEqual(["open", "open-tab", "open-address"].filter((entryName) => !new RegExp(`\\.menu-${entryName}\\b(?!-)`, "u").test(sourceTexts[1])).join(), "", "an entry with no words");
	},

	"a link is the same element for a text and for a copy, and a refused scheme is a text"() {
		for (const linkAddress of ["https://example.org/a", "mailto:lamp@example.org", "tel:+3725123456", `${location.origin}/a`]) {
			const textLink = linkNode(linkAddress, "a"), copyLink = copyNode(linkAddress).firstElementChild;
			assertEqual(copyLink.cloneNode(false).outerHTML, textLink.cloneNode(false).outerHTML, linkAddress);
			assertEqual(textLink.localName, "a", `${linkAddress} is a link`);
		}
		for (const plainText of ["javascript:alert(1)", "no address", "http://other.example/"]) {
			assertEqual(copyNode(plainText).firstElementChild.outerHTML, `<span>${plainText}</span>`, plainText);
		}
	},

	"a day, a clock, a mail, a phone, a number with a unit, an open flag and a map are written by their kind"() {
		try {
			for (const pageLanguage of ["ru", "en"]) {
				document.documentElement.lang = pageLanguage;
				assertEqual(writtenValue("2026-03-01", { kind: "day" }), `<time datetime="2026-03-01">${new Date(Date.UTC(2026, 2, 1)).toLocaleDateString(pageLanguage, { dateStyle: "medium", timeZone: "UTC" })}</time>`, `a day in ${pageLanguage}`);
				assertEqual(writtenValue("23:05", { kind: "clock" }), `<time datetime="23:05">${new Date(Date.UTC(1970, 0, 1, 23, 5)).toLocaleTimeString(pageLanguage, { timeStyle: "short", timeZone: "UTC" })}</time>`, `a clock in ${pageLanguage}`);
			}
		} finally {
			document.documentElement.lang = "en";
		}
		for (const [fieldData, shownValue, expectedText] of [
			[{ kind: "day" }, "soon", "soon"], [{ kind: "day" }, "2026-02-30", "2026-02-30"], [{ kind: "day" }, "2026-03", "2026-03"], [{ kind: "day" }, "2026-03-01T10:00Z", "2026-03-01T10:00Z"],
			[{ kind: "clock" }, "soon", "soon"], [{ kind: "clock" }, "24:00", "24:00"], [{ kind: "clock" }, "9:05", "9:05"],
			[{ kind: "mail" }, "a.b+c@rig", '<a href="mailto:a.b+c@rig" rel="noreferrer">a.b+c@rig</a>'], [{ kind: "mail" }, "a?subject=x@rig", '<a href="mailto:a%3Fsubject=x@rig" rel="noreferrer">a?subject=x@rig</a>'], [{ kind: "mail" }, "nobody <b>", "nobody <b>"],
			[{ kind: "phone" }, "+372 (5) 12.34-56", '<a href="tel:+3725123456" rel="noreferrer">+372 (5) 12.34-56</a>'], [{ kind: "phone" }, "(+44) 20 7946", '<a href="tel:+44207946" rel="noreferrer">(+44) 20 7946</a>'], [{ kind: "phone" }, "555-0100+2", '<a href="tel:55501002" rel="noreferrer">555-0100+2</a>'], [{ kind: "phone" }, "ask <b>", "ask <b>"],
			[{ kind: "number" }, 1234.5, '<span title="1,234.5">1.23K</span>'], [{ kind: "number", digits: 2 }, 1234.5, "1,234.50"], [{ kind: "number", digits: 0 }, 2.7, "3"], [{ kind: "number", unit: "kg" }, 0, "0 kg"], [{ kind: "number", digits: 1, unit: "%" }, 45, "45.0 %"], [{ kind: "number", unit: "kg" }, "many", "many"],
			[{ kind: "flag", isOpen: true }, null, '<span class="flag-unanswered"></span>'], [{ kind: "flag", isOpen: true }, undefined, '<span class="flag-unanswered"></span>'], [{ kind: "flag", isOpen: true, label: "Lit" }, false, '<input type="checkbox" disabled="" aria-label="Lit">'], [{ kind: "flag" }, null, ""],
			[{ kind: "map" }, JSON.parse('{"__proto__": "<b>", "constructor": "c"}'), "<dl><dt>__proto__</dt><dd>&lt;b&gt;</dd><dt>constructor</dt><dd>c</dd></dl>"], [{ kind: "map" }, {}, "<dl></dl>"], [{ kind: "map" }, "none", "none"]]) {
			assertEqual(writtenValue(shownValue, fieldData), expectedText, `${fieldData.kind} of ${JSON.stringify(shownValue)}`);
		}
	},

	"a person, a team, an icon and code are written by their kind"() {
		const crewOptions = [{ id: 1, name: "Ada" }, "Night"], lampOptions = [{ id: "lamp", name: "Lamp", icon: "bulb" }, "disk"];
		const iconMarkup = (iconName, shownName) => `<value-icon data-icon="${iconName}" role="img" title="${shownName}" aria-label="${shownName}"></value-icon>`;
		for (const [fieldData, shownValue, expectedText] of [
			[{ kind: "person", options: crewOptions }, 1, '<value-name data-icon="person">Ada</value-name>'],
			[{ kind: "person", options: crewOptions }, { id: "1", name: "Old name" }, '<value-name data-icon="person">Ada</value-name>'],
			[{ kind: "person" }, { id: "7", name: "Bo <b>" }, '<value-name data-icon="person">Bo &lt;b&gt;</value-name>'],
			[{ kind: "person", options: crewOptions }, "gone", '<value-name data-icon="person">gone</value-name>'],
			[{ kind: "person" }, { id: "7" }, '<value-name data-icon="person">7</value-name>'],
			[{ kind: "team", options: crewOptions }, "Night", '<value-name data-icon="group">Night</value-name>'],
			[{ kind: "team" }, 1200, '<value-name data-icon="group">1200</value-name>'],
			[{ kind: "icon" }, "disk", iconMarkup("disk", "disk")],
			[{ kind: "icon", options: lampOptions }, "lamp", iconMarkup("bulb", "Lamp")],
			[{ kind: "icon", options: lampOptions }, "disk", iconMarkup("disk", "disk")],
			[{ kind: "code", language: "sh" }, "ls <b>", '<code data-language="sh">ls &lt;b&gt;</code>']]) {
			assertEqual(writtenValue(shownValue, fieldData), expectedText, `${fieldData.kind} of ${JSON.stringify(shownValue)}`);
		}
		for (const fieldKind of ["person", "team", "icon", "image"]) {
			assertEqual(writtenValue(null, { kind: fieldKind }), "", `no value of ${fieldKind}`);
		}
	},

	"an image of an https, a blob or a data:image address is loaded, and of no other"() {
		const blobAddress = URL.createObjectURL(new Blob(["x"], { type: "image/png" }));
		try {
			for (const imageAddress of ["https://127.0.0.1:9/x.png", "HTTPS://127.0.0.1:9/x.png", "data:image/png;base64,iVBORw0KGgo=", "data:image/gif,x", blobAddress]) {
				const [namedNode, bareNode] = [valueNode({ address: imageAddress, text: "A <b>" }, { kind: "image" }), valueNode(imageAddress, { kind: "image" })].map((pictureButton) => pictureButton.firstElementChild);
				assertEqual(["alt", "loading", "decoding", "referrerpolicy", "src"].map((attributeName) => namedNode.getAttribute?.(attributeName)).join(" "), `A <b> lazy async no-referrer ${imageAddress}`, `the image of ${imageAddress}`);
				assertEqual(`${bareNode.localName} ${bareNode.getAttribute?.("alt")}`, "img ", `an address alone, ${imageAddress}`);
			}
		} finally {
			URL.revokeObjectURL(blobAddress);
		}
		for (const imageAddress of ["http://127.0.0.1:9/x.png", "javascript:alert(1)", "data:text/html,<b>", "data:image/svg+xml,<svg></svg>", "data:IMAGE/SVG+xml,x", "data:image/sv\ng+xml,x", "x.png", "//127.0.0.1:9/x.png", "https:x.png", " https://127.0.0.1:9/x.png"]) {
			assertEqual(valueNode(imageAddress, { kind: "image" }), imageAddress, "the address in plain letters");
			assertEqual(valueNode({ address: imageAddress, text: "A <b>" }, { kind: "image" }), "A <b>", `the text of ${imageAddress}`);
		}
	},

	"a moment is shown in the time of the browser, with the original on hover"() {
		const momentTime = Date.UTC(2026, 11, 20, 22, 36) / 1000, momentIso = "2026-12-20T22:36:00.000Z";
		const shownText = new Date(momentIso).toLocaleString("en", { dateStyle: "medium", timeStyle: "short" });
		for (const [momentValue, expectedTitle] of [
			[momentTime, momentIso], [{ time: momentTime }, momentIso], [momentIso, momentIso],
			["2026-12-21 00:36 +0200", "2026-12-21 00:36 +0200"], ["2026-12-21 00:36 +02:00", "2026-12-21 00:36 +02:00"]]) {
			const shownNode = momentNode(momentValue);
			assertEqual([shownNode.localName, shownNode.getAttribute("datetime"), shownNode.title, shownNode.textContent].join("; "), ["time", momentIso, expectedTitle, shownText].join("; "), `of ${JSON.stringify(momentValue)}`);
		}
		assertEqual(momentNode("2026-12-21 00:36:10 +0200").getAttribute("datetime"), "2026-12-20T22:36:10.000Z", "with seconds");
		for (const plainValue of ["soon", "2026-99-99 10:00 +0200"]) {
			assertEqual(momentNode(plainValue), plainValue, "no date");
		}
	},

	"a full timestamp inside a text is shown as a moment, and a time with no zone stays text"() {
		const shownParts = textNodes("from 2026-12-21 00:36 +0200 to 2026-12-21T01:00:00Z, seen 2026-12-21 00:36 on 2026-12-21");
		assertEqual(shownParts.map((shownPart) => shownPart.title ?? shownPart).join("|"), "from |2026-12-21 00:36 +0200| to |2026-12-21T01:00:00Z|, seen 2026-12-21 00:36 on 2026-12-21", "the parts");
		assertEqual(shownParts.map((shownPart) => shownPart.localName ?? "text").join(" "), "text time text time text", "their kinds");
		assertEqual(textNodes("at 2026-12-21T00:36+02:00")[1].getAttribute("datetime"), "2026-12-20T22:36:00.000Z", "with a colon");
		assertEqual(textNodes("at 2026-99-99 10:00 +0200.").join(""), "at 2026-99-99 10:00 +0200.", "an impossible date");
	},

	"a value is written in the language of the page"() {
		document.documentElement.lang = "ru";
		const russianTexts = [writtenValue(1500, { kind: "bytes" }), writtenValue(5400, { kind: "period" }), writtenValue(["а", 1.5], { kind: "list" })];
		document.documentElement.lang = "en";
		assertEqual(russianTexts.join("; ").replaceAll("\u00a0", " "), "1,5 кБ; 1 ч 30 мин; а, 1,5", "in Russian");
	},

	async "a number that stands in the page follows its language, and is a text with no element of its own"() {
		const shownValues = [[1234.5], [1234.5, { kind: "number", digits: 1, unit: "kg" }], [{ amount: 1234.5, currency: "EUR" }, { kind: "money" }], [12.5, { kind: "percent" }], [1500, { kind: "bytes" }], [5400, { kind: "period" }], [["a", 1.5], { kind: "list" }], ["lamp", { kind: "text" }]];
		const shownNodes = shownValues.map((valueAndField) => testStage.appendChild(el("p", null, valueNode(...valueAndField)))), weekNode = testStage.appendChild(valueNode([{ day: 1, from: "09:00", to: "17:00" }], { kind: "week" }));
		const readTexts = () => [...shownNodes, weekNode.querySelector("b")].map((shownNode) => shownNode.textContent), keptTexts = shownNodes.map((shownNode) => shownNode.firstChild), englishTexts = readTexts();
		try {
			document.documentElement.lang = "ru";
			await new Promise((shortWait) => setTimeout(shortWait));
			assertEqual(readTexts().join("; ").replace(/[\u00a0\u202f]/gu, " "), "1 234,5; 1 234,5 kg; 1 234,50 €; 12,5 %; 1,5 кБ; 1 ч 30 мин; a, 1,5; lamp; понедельник", "in Russian");
			assertEqual([shownNodes.some((shownNode) => shownNode.firstElementChild), shownNodes.every((shownNode, nodeIndex) => shownNode.firstChild === keptTexts[nodeIndex])].join(), "false,true", "texts alone, and the same ones");
		} finally {
			document.documentElement.lang = "en";
		}
		await new Promise((shortWait) => setTimeout(shortWait));
		assertEqual(readTexts().join("; "), englishTexts.join("; "), "and back");
	},

	"the version is the name of its folder"() {
		assertEqual(VERSION, "mlt261", "VERSION");
	},

	"templates: only prefixed ones are adopted"() {
		assertEqual(adoptedCount, 4, "adopted templates");
		assertEqual(pageTemplates.has("ignored"), false, "template of another prefix");
	},

	"templates: every get is a fresh copy"() {
		assertEqual(pageTemplates.get("screen-plain") === pageTemplates.get("screen-plain"), false, "same element returned twice");
	},

	"templates: a missing one is named in the error"() {
		assertThrows(() => pageTemplates.get("absent-one"), /absent-one/, "get");
		assertThrows(() => pageTemplates.require("screen-plain", "absent-one"), /absent-one/, "require");
	},

	"markup: html refuses interpolation"() {
		assertThrows(() => html`<b>${"x"}</b>`, /no interpolation/, "html");
	},

	"markup: data becomes text, never elements"() {
		const hostileText = "<img src=x onerror=alert(1)>";
		const builtNode = el("div", null, hostileText);
		assertEqual(builtNode.childElementCount, 0, "elements from el()");
		assertEqual(builtNode.textContent, hostileText, "text from el()");
		setText(builtNode, hostileText);
		assertEqual(builtNode.childElementCount, 0, "elements from setText()");
		replaceChildren(builtNode, hostileText);
		assertEqual(builtNode.childElementCount, 0, "elements from replaceChildren()");
	},

	"markup: script and data addresses are dropped"() {
		assertEqual(safeUrl("javascript:alert(1)"), null, "javascript:");
		assertEqual(safeUrl(" JavaScript:alert(1)"), null, "javascript: in mixed case, with a space");
		assertEqual(safeUrl("data:text/html,x"), null, "data:");
		assertEqual(safeUrl("https://example.org/x"), "https://example.org/x", "https:");
		assertEqual(safeUrl("http://example.org/x"), null, "http: of another place");
		assertEqual(safeUrl("#here"), new URL("#here", document.baseURI).href, "an address of this place");
		assertEqual(el("a", { href: "javascript:alert(1)" }).hasAttribute("href"), false, "href from el()");
	},

	"plane: needs an element and templates"() {
		assertThrows(() => new Plane(null, { templates: pageTemplates }), /root element/, "no element");
		assertThrows(() => new Plane(el("plane")), /TemplateSet/, "no templates");
	},

	"plane: the markup of the server is the first view"() {
		assertEqual(createPlane().view instanceof ScreenInitial, true, "first view is ScreenInitial");
	},

	async "plane: a box is as wide as what it says, up to a limit"() {
		const layoutLink = await addLayout();
		const testedPlane = createPlane();
		testedPlane.element.style.inlineSize = "1200px";
		const boxWidth = (textLength) => {
			const modalScreen = testedPlane.enter(new ScreenModal(pageTemplates));
			modalScreen.screen.querySelector("view-text").textContent = "word ".repeat(textLength);
			return modalScreen.screen.offsetWidth / parseFloat(getComputedStyle(modalScreen.screen).fontSize);
		};
		try {
			assertEqual([boxWidth(1), boxWidth(400)].map((widthInLetters) => Math.round(widthInLetters)).join(), "20,34", "a word, and a long text");
		} finally {
			layoutLink.remove();
		}
	},

	async "plane: what waits outside it never moves it when it is brought in sight"() {
		const layoutLink = await addLayout();
		const testedPlane = createPlane();
		const outsideNode = el("div", { style: "position: absolute; inset-inline-start: 100%; inline-size: 200px; block-size: 20px;" });
		testedPlane.element.append(outsideNode);
		try {
			outsideNode.scrollIntoView({ block: "nearest", inline: "center" });
			assertEqual(testedPlane.element.scrollLeft, 0, "how far the plane was moved");
		} finally {
			layoutLink.remove();
		}
	},

	/** The rule is read, and not its effect: a machine may ask for less motion, and then there is none to see. */
	async "styles: a box grows as it opens and shrinks as it closes, where motion is wanted"() {
		const layoutLink = await addLayout();
		try {
			const motionRules = [...layoutLink.sheet.cssRules].filter((layerRule) => layerRule.name === "mlt.motion").flatMap((layerRule) => [...layerRule.cssRules]);
			const wantedRules = motionRules.filter((mediaRule) => mediaRule.media?.mediaText === "(prefers-reduced-motion: no-preference)").flatMap((mediaRule) => [...mediaRule.cssRules]);
			for (const [stateClass, frameName] of [["ui-appear", "mlt-grow"], ["ui-disappear", "mlt-shrink"]]) {
				assertEqual(wantedRules.find((styleRule) => styleRule.selectorText === `modal-screen.${stateClass}`)?.style.animationName, frameName, `the motion of a box with ${stateClass}`);
				assertEqual(motionRules.some((frameRule) => frameRule.name === frameName), true, `the frames of ${frameName}`);
			}
		} finally {
			layoutLink.remove();
		}
	},

	async "a value of the kind elapsed counts on by itself, up from a moment behind and down to one ahead"() {
		const nativeNow = Date.now, startTime = 1770000000, countNode = (momentValue) => testStage.appendChild(valueNode(momentValue, { kind: "elapsed" }));
		let nowTime = startTime;
		Date.now = () => nowTime * 1000;
		try {
			const [pastNode, dueNode] = [countNode(startTime - 58), countNode({ time: startTime + 61 })], readNodes = () => [pastNode, dueNode].map((timeNode) => `${timeNode.textContent}${timeNode.classList.contains("to-come") ? " to come" : ""}`).join();
			assertEqual([readNodes(), pastNode.localName, pastNode.getAttribute("datetime"), pastNode.title.length > 0].join(), `58 sec,1 min 1 sec to come,time,${new Date((startTime - 58) * 1000).toISOString()},true`, "at first");
			nowTime += 2;
			await new Promise((longWait) => setTimeout(longWait, 1100));
			assertEqual(readNodes(), "1 min,59 sec to come", "later");
			pastNode.remove();
			nowTime += 60;
			await new Promise((longWait) => setTimeout(longWait, 1100));
			assertEqual(readNodes(), "1 min,1 sec", "one that left the page counts no more, and one that is over counts up");
			assertEqual(testStage.appendChild(el("p", null, valueNode("soon", { kind: "elapsed" }))).textContent, "soon", "no moment");
		} finally {
			Date.now = nativeNow;
		}
	},

	async "the frame of a page says that it waits, until the page is there"() {
		const madeFrame = frameNode("https://rig.example/", "Rig"), innerFrame = madeFrame.firstElementChild;
		assertEqual([innerFrame.getAttribute("src"), innerFrame.title, madeFrame.getAttribute("aria-busy"), madeFrame.dataset.i].join(), "https://rig.example/,Rig,true,connect", "at first");
		innerFrame.dispatchEvent(new Event("load"));
		assertEqual(madeFrame.hasAttribute("aria-busy"), false, "once it is there");
		assertEqual(frameNode("javascript:alert(1)", "Bad").firstElementChild.hasAttribute("src"), false, "an address that nothing loads");
	},

	"the page in a frame gets the rights that are named, and with none named those of any page"() {
		assertEqual(["allow-scripts allow-forms", "", undefined].map((givenRights) => String(frameNode("https://rig.example/", "Rig", { sandbox: givenRights }).firstElementChild.getAttribute("sandbox"))).join("|"), "allow-scripts allow-forms||null", "its rights");
	},

	async "motion: an animation of its own inside a screen or a row holds no move, and a move that starts again runs to its end"() {
		const layoutLink = await addLayout(), motionNode = forceMotion(layoutLink), testPlane = createPlane(), firstNode = testPlane.view.screen, rowNode = testStage.appendChild(el("p", null, "Hall"));
		const finishMoves = async () => {
			document.getAnimations().filter(({ animationName }) => animationName?.startsWith("mlt-")).forEach((moveAnimation) => moveAnimation.finish());
			await new Promise((shortWait) => setTimeout(shortWait));
		};
		try {
			firstNode.appendChild(el("p", null, "Late")).animate({ opacity: [0, 1] }, { duration: 1, delay: 15000, fill: "forwards" });
			testPlane.enter(new PlainScreen());
			assertEqual([movesOf(firstNode), firstNode.classList.contains("ui-inactive")].join(), "mlt-stay,false", "as the next screen comes");
			await finishMoves();
			assertEqual(firstNode.classList.contains("ui-inactive"), true, "the slow words hold nothing");
			let endCount = 0;
			moveNode(rowNode, "ui-row-light", () => { endCount += 1; });
			moveNode(rowNode, "ui-row-light", () => { endCount += 1; });
			assertEqual([endCount, movesOf(rowNode)].join(), "0,mlt-row-light", "the same move again, while it runs");
			await finishMoves();
			assertEqual([endCount, rowNode.className].join(), "2,", "both end with it");
		} finally {
			motionNode.remove();
			layoutLink.remove();
			rowNode.remove();
		}
	},

	async "motion: the screen that the page came with is seen under a box, and stays until another covers it"() {
		const layoutLink = await addLayout(), motionNode = forceMotion(layoutLink), testPlane = createPlane(), firstNode = testPlane.view.screen, seenState = () => getComputedStyle(firstNode).visibility;
		try {
			testPlane.enter(new ScreenModal(pageTemplates));
			assertEqual(seenState(), "visible", "as a box opens");
			await finishMotion();
			assertEqual(seenState(), "visible", "under the box");
			testPlane.enter(new PlainScreen());
			assertEqual([seenState(), movesOf(firstNode)].join(), "visible,mlt-stay", "as a screen comes in place of the box");
			await finishMotion();
			assertEqual(seenState(), "hidden", "under the screen");
			testPlane.enter(new ScreenModal(pageTemplates));
			await finishMotion();
			assertEqual(seenState(), "hidden", "under a screen with a box");
		} finally {
			motionNode.remove();
			layoutLink.remove();
		}
	},

	async "motion: a box grows and shrinks, and a screen fades in over the one that stays until then"() {
		const layoutLink = await addLayout(), motionNode = forceMotion(layoutLink), testPlane = createPlane();
		try {
			const hallScreen = testPlane.enter(new PlainScreen());
			await finishMotion();
			const boxScreen = testPlane.enter(new ScreenModal(pageTemplates));
			assertEqual([movesOf(boxScreen.screen), movesOf(boxScreen.blocker.screen)].join(), "mlt-grow,mlt-appear", "a box that opens");
			await finishMotion();
			assertEqual([movesOf(boxScreen.screen), boxScreen.screen.classList.contains("ui-appear")].join(), ",false", "and stands");
			testPlane.closeModal();
			assertEqual([movesOf(boxScreen.screen), boxScreen.screen.isConnected].join(), "mlt-shrink,true", "a box that closes");
			await finishMotion();
			assertEqual([boxScreen.screen.isConnected, movesOf(hallScreen.screen)].join(), "false,", "and is gone, with the screen below at rest");
			const keptScreen = testPlane.enter(Object.assign(new PlainScreen(), { isKept: true })), placeOf = (shownScreen) => Number(getComputedStyle(shownScreen.screen).zIndex);
			assertEqual([movesOf(hallScreen.screen), movesOf(keptScreen.screen), placeOf(keptScreen) > placeOf(hallScreen)].join(), "mlt-stay,mlt-appear,true", "a screen over another");
			await finishMotion();
			assertEqual(hallScreen.screen.isConnected, false, "the old one goes");
			testPlane.openState("connecting");
			assertEqual([movesOf(keptScreen.screen), keptScreen.screen.getClientRects().length].join(), "mlt-stay,1", "a kept one stays as well");
			await finishMotion();
			assertEqual([keptScreen.screen.isConnected, keptScreen.screen.getClientRects().length].join(), "true,0", "and is then out of sight");
			const waitScreen = testPlane.view;
			testPlane.enter(keptScreen);
			assertEqual(movesOf(keptScreen.screen), "mlt-appear", "it comes back as one that comes");
			await finishMotion();
			assertEqual(waitScreen.screen.isConnected, false, "a picture that turns without end holds no screen");
			testPlane.enter(new PlainScreen());
			testPlane.enter(keptScreen);
			assertEqual(movesOf(keptScreen.screen), "mlt-appear", "back while it still goes");
			await finishMotion();
			assertEqual([keptScreen.screen.getClientRects().length, keptScreen.screen.className.includes("ui-")].join(), "1,false", "back before it was gone");
		} finally {
			motionNode.remove();
			layoutLink.remove();
		}
	},

	async "motion: a row comes, goes and lights up, but not the first time and not many at once"() {
		const layoutLink = await addLayout(), motionNode = forceMotion(layoutLink), listNode = testStage.appendChild(el("index-list"));
		const drawRows = (...rowTexts) => {
			syncList(listNode, rowTexts.map((rowText) => ({ id: rowText[0], rowText })), { stamp: ({ rowText }) => rowText, build: ({ rowText }) => el("button", { class: "tile" }, rowText) });
			return [...listNode.children].map((rowNode) => `${rowNode.textContent}:${movesOf(rowNode).replace("mlt-row-", "")}${rowNode.inert ? "!" : ""}`).join(" ");
		};
		try {
			assertEqual(drawRows("a", "b"), "a: b:", "the first time");
			assertEqual(drawRows("a", "c", "b"), "a: c:in b:", "one comes");
			await finishMotion();
			assertEqual(drawRows("a", "c2", "b"), "a: c2:light b:", "one changes");
			await finishMotion();
			assertEqual(drawRows("a", "b"), "a: c2:out! b:", "one goes, and cannot be pressed");
			assertEqual(drawRows("a", "c", "b"), "a: c2:out! c:in b:", "and comes again meanwhile");
			await finishMotion();
			assertEqual(drawRows("a", "c", "b"), "a: c: b:", "and all is at rest");
			assertEqual(drawRows(..."abcdefghijklmnopqrstuvwxyz").replaceAll(/[a-z]:( |$)/gu, ""), "", "many at once");
			assertEqual(drawRows("a").trim(), "a:", "many that go");
			motionNode.remove();
			assertEqual([drawRows("b"), drawRows("b2")].join(), "b:,b2:", "with less motion all is done at once");
		} finally {
			motionNode.remove();
			layoutLink.remove();
		}
	},

	async "styles: the chosen item is lifted, and the others are dimmed where an open pane leaves little of the list"() {
		const layoutLink = await addLayout(), testPlane = createPlane(), [chosenNode, otherNode] = ["true", "false"].map((isPressed) => el("button", { class: "tile", "aria-pressed": isPressed }));
		try {
			assertEqual(givenStyle(wantedMotion(layoutLink.sheet), chosenNode, "transform")?.transform, "translate(-0.07em, -0.07em)", "lifted");
			testPlane.element.append(el("screen", null, el("index-list", null, chosenNode, otherNode)), el("context-screen"));
			const readShades = (planeWidth, isOpen) => {
				testPlane.element.style.inlineSize = planeWidth;
				testPlane.element.lastElementChild.classList.toggle("-lt-open", isOpen);
				return [chosenNode, otherNode].map((tileNode) => getComputedStyle(tileNode).opacity).join();
			};
			assertEqual([readShades("300px", false), readShades("300px", true), readShades("60rem", true)].join("|"), "1,1|1,0.5|1,1", "narrow and closed, narrow and open, wide and open");
			[chosenNode, otherNode].forEach((tileNode) => { const rowNode = el("item-row"); tileNode.replaceWith(rowNode); rowNode.append(tileNode); });
			assertEqual([readShades("300px", false), readShades("300px", true), readShades("60rem", true)].join("|"), "1,1|1,0.5|1,1", "the same in the rows of an item list");
			chosenNode.setAttribute("aria-pressed", "false");
			assertEqual(readShades("300px", true), "1,1", "with none chosen");
		} finally {
			layoutLink.remove();
		}
	},

	async "styles: a box and the dimmed layer open in 155ms and close in 175ms"() {
		const layoutLink = await addLayout();
		try {
			const wantedRules = wantedMotion(layoutLink.sheet);
			for (const [stateClass, frameTime] of [["ui-appear", 155], ["ui-disappear", 175]]) {
				for (const testedNode of [el("modal-screen", { class: stateClass }), el("modal-plane", { class: stateClass })]) {
					assertEqual(String(milliSeconds(givenStyle(wantedRules, testedNode, "animationDuration")?.animationDuration)), String(frameTime), `${testedNode.localName} with ${stateClass}`);
				}
			}
		} finally {
			layoutLink.remove();
		}
	},

	async "styles: commands, buttons and tiles ease, and give under the pointer and the press"() {
		const layoutLink = await addLayout();
		try {
			const wantedRules = wantedMotion(layoutLink.sheet);
			assertEqual(wantedRules.filter((styleRule) => styleRule.selectorText?.includes(":hover")).map((styleRule) => styleRule.parentRule.media.mediaText).join(), "(hover: hover)", "a finger leaves nothing lifted");
			// whether it lifts, the node that holds it, and the button
			for (const [isLifting, holderName, buttonName, buttonAttributes] of [
				[true, "div", "button", { class: "command" }], [true, "div", "button", { class: "tile" }], [true, "menu-block", "button", {}],
				[true, "view-commands", "button", {}], [true, "form-commands", "a", {}], [false, "header-side", "button", {}], [false, "index-menu", "button", {}]
			]) {
				const testedNode = el(buttonName, buttonAttributes);
				el(holderName, null, testedNode);
				const easedStyle = givenStyle(wantedRules, testedNode, "transitionDuration");
				assertEqual([easedStyle?.transitionProperty, milliSeconds(easedStyle?.transitionDuration)].join(), "color, background-color, border-color, box-shadow, transform, translate, opacity,140,140,140,140,140,140,220", `the easing of ${holderName} ${buttonName}`);
				testedNode.classList.add("pointed");
				assertEqual(givenStyle(wantedRules, testedNode, "transform")?.transform, isLifting ? "translate(-0.035em, -0.035em)" : undefined, `${holderName} ${buttonName} under the pointer`);
				testedNode.classList.add("pushed");
				assertEqual(givenStyle(wantedRules, testedNode, "transform")?.transform, isLifting ? "translate(0.065em, 0.065em)" : undefined, `${holderName} ${buttonName} pressed`);
				for (const [refusingName, refusingValue] of [["aria-disabled", "true"], ["disabled", ""]]) {
					testedNode.setAttribute(refusingName, refusingValue);
					// a link cannot be disabled
					if (refusingName === "aria-disabled" || buttonName === "button") {
						assertEqual(givenStyle(wantedRules, testedNode, "transform")?.transform, undefined, `${holderName} ${buttonName} with ${refusingName}, pressed`);
						testedNode.classList.remove("pushed");
						assertEqual(givenStyle(wantedRules, testedNode, "transform")?.transform, undefined, `${holderName} ${buttonName} with ${refusingName}, under the pointer`);
						testedNode.classList.add("pushed");
					}
					testedNode.removeAttribute(refusingName);
				}
			}
		} finally {
			layoutLink.remove();
		}
	},

	async "styles: a section, its entries and a card unfold, over 155ms"() {
		const layoutLink = await addLayout();
		try {
			const wantedRules = wantedMotion(layoutLink.sheet);
			const startRules = wantedRules.filter((startRule) => startRule instanceof CSSStartingStyleRule).flatMap((startRule) => [...startRule.cssRules]);
			for (const testedNode of [el("menu-section"), el("menu-entries"), el("div", { class: "card" })]) {
				const easedStyle = givenStyle(wantedRules, testedNode, "transitionDuration");
				assertEqual([easedStyle?.transitionProperty, milliSeconds(easedStyle?.transitionDuration)].join(), "transform, opacity,155,155", testedNode.localName);
			}
			for (const [testedNode, startTransform] of [[el("menu-section"), "translateX(2em)"], [el("menu-entries"), "translateY(-0.8em)"], [el("div", { class: "card" }), "translateY(0.8em)"]]) {
				assertEqual([givenStyle(startRules, testedNode, "transform")?.transform, givenStyle(startRules, testedNode, "opacity")?.opacity].join(), `${startTransform},0`, `where ${testedNode.localName} starts`);
			}
		} finally {
			layoutLink.remove();
		}
	},

	async "a menu that a person unfolds by its head shows its rows with a motion, and a row that comes later has none"() {
		const layoutLink = await addLayout(), motionNode = forceMotion(layoutLink);
		try {
			const homeBlocks = [[{ id: "leave" }]], { menu, hostNode, key } = createMenu([{ id: "home", facts: [{ id: "address", value: "Hall" }], blocks: homeBlocks }]);
			const rowMoves = () => [...hostNode.querySelector("menu-section").children].slice(1).map((rowNode) => rowNode.getAnimations().map((rowMotion) => rowMotion.animationName ?? "a transition").join("+")).join();
			await finishMotion();
			key("home").click();
			assertEqual(rowMoves(), "", "folded");
			key("home").click();
			assertEqual(rowMoves(), "mlt-unfold,mlt-unfold", "unfolded");
			assertEqual(getComputedStyle(hostNode.querySelector(".card")).transitionProperty, "none", "the card moves with the rows, not on its own");
			await finishMotion();
			homeBlocks.push([{ id: "edit" }]);
			menu.draw();
			assertEqual(rowMoves(), ",,", "a new block");
		} finally {
			motionNode.remove();
			layoutLink.remove();
		}
	},

	/** `visibility` waits only as the pane closes: one that is hidden while it opens takes no focus. */
	async "styles: the context pane opens in 165ms and closes in 225ms"() {
		const layoutLink = await addLayout();
		try {
			const wantedRules = wantedMotion(layoutLink.sheet);
			for (const [paneClass, paneTime, paneEasing] of [["", 225, "ease-in"], ["-lt-open", 165, "ease-out"]]) {
				const screenNode = el("screen"), contextNode = el("context-screen", { class: paneClass });
				el("plane", null, contextNode, screenNode);
				for (const [testedNode, ...movedNames] of [[screenNode, "padding-inline"], [contextNode, "inline-size", "transform", ...paneClass ? [] : ["visibility"]]]) {
					const easedStyle = givenStyle(wantedRules, testedNode, "transitionDuration");
					assertEqual([easedStyle?.transitionProperty, milliSeconds(easedStyle?.transitionDuration), easedStyle?.transitionTimingFunction].join(), [movedNames.join(", "), movedNames.map(() => paneTime), movedNames.map(() => paneEasing).join(", ")].join(), `${testedNode.localName}, pane "${paneClass}"`);
				}
			}
		} finally {
			layoutLink.remove();
		}
	},

	async "styles: the mark of a press that waits eases in late"() {
		const layoutLink = await addLayout();
		try {
			const easedStyle = givenStyle(wantedMotion(layoutLink.sheet), el("button", { class: "command", "aria-busy": "true" }), "transitionDuration");
			assertEqual([easedStyle?.transitionProperty, milliSeconds(easedStyle?.transitionDuration), easedStyle?.transitionTimingFunction, milliSeconds(easedStyle?.transitionDelay)].join(), "opacity,150,ease,250", "a busy button");
		} finally {
			layoutLink.remove();
		}
	},

	async "styles: nothing in the layout moves for a person who asked for less motion"() {
		const layoutLink = await addLayout();
		try {
			assertEqual([...restlessRules(layoutLink.sheet.cssRules, /^(transition|animation)/)].join(), "", "moves without asking");
			// frames have no selector, and the two that are left only place the pane
			assertEqual([...restlessRules(layoutLink.sheet.cssRules, /^(transform|translate|scale)/)].filter(Boolean).join(), "context-screen,context-screen:dir(rtl)", "shifted without asking");
		} finally {
			layoutLink.remove();
		}
	},

	"plane: a modal stands on its blocker, above the view"() {
		const testedPlane = createPlane();
		const plainScreen = testedPlane.enter(new PlainScreen());
		const modalScreen = testedPlane.enter(new ScreenModal(pageTemplates));
		assertEqual(testedPlane.view, modalScreen, "view");
		assertEqual(testedPlane.screen, plainScreen, "current screen");
		assertEqual(modalScreen.parent instanceof ScreenBlocker, true, "blocker below the modal");
		assertEqual(modalScreen.parent.parent, plainScreen, "screen below the blocker");
	},

	"plane: a new screen takes the focus, unless a part of it has it already"() {
		const testedPlane = createPlane(), firstScreen = testedPlane.enter(new PlainScreen()), pressedButton = el("button");
		firstScreen.screen.append(pressedButton);
		pressedButton.focus();
		const nextScreen = testedPlane.enter(new PlainScreen());
		assertEqual(document.activeElement === nextScreen.screen, true, "the screen itself, so the next Tab goes into it");
		const formScreen = new PlainScreen(), fieldNode = el("input");
		formScreen.insert = function (ownerPlane) {
			PlainScreen.prototype.insert.call(this, ownerPlane);
			this.screen.append(fieldNode);
			fieldNode.focus();
		};
		testedPlane.enter(formScreen);
		assertEqual(document.activeElement === fieldNode, true, "a field that has it keeps it");
		const paneButton = el("button");
		testedPlane.element.append(paneButton);
		paneButton.focus();
		testedPlane.enter(new ScreenModal(pageTemplates));
		testedPlane.closeModal();
		assertEqual(document.activeElement === paneButton, true, "after a box it is back beside the screen, as on an entry of the pane");
		testedPlane.destroy();
	},

	"plane: a box keeps the keyboard, and gives it back to what opened it"() {
		const testedPlane = createPlane();
		const plainScreen = testedPlane.enter(new PlainScreen());
		const besideNode = el("div", { inert: true }), openerNode = el("button");
		plainScreen.screen.append(openerNode);
		testedPlane.element.append(besideNode);
		openerNode.focus();
		const modalScreen = testedPlane.enter(new ScreenModal(pageTemplates));
		const inertStates = () => [plainScreen.screen.inert, besideNode.inert, modalScreen.parent?.screen.inert, modalScreen.screen.inert].join();
		assertEqual(inertStates(), "true,true,false,false", "what is out of reach beside the box");
		openerNode.focus();
		assertEqual(document.activeElement === openerNode, false, "the opener while the box is open");
		modalScreen.screen.focus();
		assertEqual(document.activeElement === modalScreen.screen, true, "the box itself");
		assertEqual([modalScreen.screen.getAttribute("role"), modalScreen.screen.getAttribute("aria-modal")].join(), "dialog,true", "what a screen reader hears");
		testedPlane.enter(plainScreen);
		assertEqual([plainScreen.screen.inert, besideNode.inert, modalScreen.screen.inert].join(), "false,true,true", "what is out of reach afterwards");
		assertEqual(document.activeElement === openerNode, true, "the focus afterwards");
	},

	async "commands: a press is marked until its answer, and is not made twice in a row"() {
		const testedPlane = createPlane();
		const plainScreen = testedPlane.enter(new PlainScreen());
		const firstButton = el("button", { "mlt-click": "read-first" }), otherButton = el("button", { "mlt-click": "read-other" });
		plainScreen.screen.append(firstButton, otherButton);
		const seenCommands = [], answerCalls = [];
		testedPlane.onCommand(({ detail: { command: commandName, target: pressedNode } }) => {
			seenCommands.push(commandName);
			testedPlane.waitFor(pressedNode, new Promise((giveAnswer, refuseAnswer) => { answerCalls.push([giveAnswer, refuseAnswer]); }));
		});
		const busyStates = () => [firstButton, otherButton].map((buttonNode) => buttonNode.getAttribute("aria-busy")).join();
		firstButton.click();
		firstButton.click();
		assertEqual([seenCommands.join(" "), busyStates()].join(" | "), "read-first | true,", "a second press while the first waits");
		otherButton.click();
		firstButton.click();
		assertEqual([seenCommands.join(" "), busyStates()].join(" | "), "read-first read-other read-first | true,true", "back to the first after another");
		answerCalls[0][0]();
		await Promise.resolve();
		assertEqual(busyStates(), "true,true", "the answer of an older press");
		answerCalls[1][1](new Error("refused"));
		answerCalls[2][0]();
		await new Promise((resolve) => { setTimeout(resolve); });
		assertEqual(busyStates(), ",", "all answered, one with a refusal");
		firstButton.click();
		assertEqual(seenCommands.length, 4, "a press after the answer");
	},

	"plane: a short line says that something is done, and a new one takes its place"() {
		const testedPlane = createPlane();
		const lineNode = testedPlane.element.querySelector("plane-note");
		assertEqual([lineNode?.getAttribute("role"), lineNode?.textContent].join(), "status,", "the line before");
		testedPlane.say("Stopped");
		testedPlane.say(el("b", null, "Key"), " added");
		assertEqual(lineNode.textContent, "Key added", "the line");
		testedPlane.destroy();
		assertEqual(testedPlane.element.querySelector("plane-note"), null, "the line of a destroyed plane");
	},

	"plane: a press or a key anywhere takes the short line away, and does its own work too"() {
		const testedPlane = createPlane(), lineNode = testedPlane.element.querySelector("plane-note"), heardPresses = [], pressedNode = document.body.appendChild(el("button", { type: "button" }, "Beside"));
		["pointerdown", "keydown"].forEach((eventName) => pressedNode.addEventListener(eventName, ({ defaultPrevented }) => heardPresses.push(`${eventName} ${defaultPrevented}`)));
		const lineAfter = (pressEvent) => { testedPlane.say("Saved"); pressedNode.dispatchEvent(pressEvent); return lineNode.textContent; };
		try {
			assertEqual(lineAfter(new PointerEvent("pointerdown", { bubbles: true, cancelable: true })), "", "after a press");
			assertEqual(lineAfter(new KeyboardEvent("keydown", { key: "a", bubbles: true, cancelable: true })), "", "after a key");
			assertEqual(lineAfter(new KeyboardEvent("keydown", { key: "Enter", repeat: true, bubbles: true, cancelable: true })), "Saved", "the key that is still held from the act itself");
			assertEqual(heardPresses.join(), "pointerdown false,keydown false,keydown false", "each does its own work");
		} finally {
			pressedNode.remove();
			testedPlane.destroy();
		}
	},

	"item: its tags are marks of their own, are found by their words, and a value of a menu takes them too"() {
		const lampNode = itemNode({ icon: "device-wifi4", name: "Hall", tags: ["Kids", "Second floor"], command: "pick" }), readTags = (tagsHost) => [...tagsHost.querySelectorAll("value-tags > value-tag")].map((tagNode) => `${tagNode.textContent}/${tagNode.title}`).join();
		assertEqual(readTags(lampNode), "Kids/Kids,Second floor/Second floor", "the tags");
		assertEqual(lampNode.textContent.includes("Kids Second floor"), true, "words that stay apart");
		assertEqual(itemNode({ name: "Hall", tags: [] }).querySelector("span"), null, "no tags, no line");
		assertEqual(readTags(el("dd", null, valueNode(["Kids"], { kind: "tags" }))), "Kids/Kids", "a value");
	},

	"tags: one that is pressed raises the command of the application with its text, and data that names a command raises none"() {
		const testedPlane = createPlane(), seenCommands = [];
		testedPlane.onCommand(({ detail: { command: commandName, target: targetNode } }) => seenCommands.push(`${commandName} ${targetNode.dataset.arg}`));
		const tagsHost = testedPlane.view.screen.appendChild(tagsNode(["Kids", "Second floor"], "find-tag"));
		tagsHost.querySelectorAll("button.value-tag")[1].click();
		assertEqual([tagsHost.localName, tagsHost.textContent, seenCommands.join()].join("|"), "value-tags|Kids Second floor |find-tag Second floor", "the press");
		assertEqual(valueNode(["Kids"], { kind: "tags", command: "drop-all" }).querySelector("button, [mlt-click]"), null, "a field of a service");
		testedPlane.destroy();
	},

	"plane: a press on the text of an open panel is none on empty space"() {
		const testedPlane = createPlane(), seenCommands = [], anchorButton = el("button", { type: "button" }, "Help");
		testedPlane.onCommand(({ detail: { command: commandName } }) => seenCommands.push(commandName));
		testedPlane.element.setAttribute("mlt-click-empty", "unpick");
		testedPlane.view.screen.append(anchorButton);
		openPanel(anchorButton, el("p", null, "Some help"));
		testedPlane.element.querySelector("drop-panel p").click();
		assertEqual(seenCommands.join(), "", "commands");
		testedPlane.destroy();
	},

	"plane: a balloon tells a news, takes no focus, and the same one twice is one with a count"() {
		const testedPlane = createPlane(), focusedInput = testedPlane.view.screen.appendChild(el("input")), stackNode = testedPlane.element.querySelector("balloon-stack");
		const readStack = () => [...stackNode.querySelectorAll("balloon-note")].map((balloonNode) => `${balloonNode.dataset.level} ${balloonNode.querySelector("balloon-text").textContent}${balloonNode.querySelector(".count")?.textContent ?? ""}`).join("|");
		assertEqual([stackNode.getAttribute("role"), stackNode.getAttribute("aria-atomic"), stackNode.childElementCount].join(), "status,false,0", "it stands there before");
		focusedInput.focus();
		const closeDanger = testedPlane.showBalloon({ text: "Dropped", level: "danger" });
		assertEqual([readStack(), stackNode.querySelector("balloon-note").dataset.i].join(), "danger Dropped,danger", "danger is a level of its own");
		closeDanger();
		const closeFirst = testedPlane.showBalloon({ text: "Connected", level: "done" });
		testedPlane.showBalloon({ text: el("b", null, "Update"), level: "no-such" });
		testedPlane.showBalloon({ text: "Connected", level: "done" });
		assertEqual(readStack(), "done Connected2|info Update", "two of three");
		assertEqual([stackNode.matches(":popover-open"), document.activeElement === focusedInput].join(), "true,true", "on top, and the focus stays");
		closeFirst();
		closeFirst();
		assertEqual(readStack(), "info Update", "one closed");
		stackNode.querySelector("button.button-close").click();
		assertEqual(readStack(), "", "closed by its button");
		testedPlane.showBalloon({ text: "Connected", level: "done" });
		assertEqual(readStack(), "done Connected", "a new one starts anew");
		testedPlane.clearBalloons();
		assertEqual(readStack(), "", "all taken away");
		const undoneThings = [], undoButton = (thingName) => Object.assign(el("button", { type: "button" }, "Undo"), { mltClick: () => undoneThings.push(thingName) });
		["Hall", "Yard"].forEach((thingName) => testedPlane.showBalloon({ text: "Removed" }, undoButton(thingName)));
		[...stackNode.querySelectorAll("balloon-text + i + button")].forEach((shownButton) => shownButton.click());
		assertEqual(undoneThings.join(), "Hall,Yard", "two acts with the same words");
		testedPlane.destroy();
		assertEqual(testedPlane.element.querySelector("balloon-stack"), null, "the stack of a destroyed plane");
	},

	"plane: a balloon goes by itself after a time to read it, and waits while it is pointed at or focused"() {
		const testedPlane = createPlane(), stackNode = testedPlane.element.querySelector("balloon-stack"), openTimers = new Map(), { setTimeout: ownSet, clearTimeout: ownClear } = window;
		const tellStack = (eventName, eventParts) => stackNode.dispatchEvent(new (eventName.startsWith("focus") ? FocusEvent : PointerEvent)(eventName, { bubbles: true, ...eventParts }));
		const readShown = () => [...stackNode.children].filter((balloonNode) => !balloonNode.hidden).map((balloonNode) => balloonNode.querySelector("balloon-text").textContent).join();
		let timerCount = 0;
		window.setTimeout = (timerWork, timerWait) => { openTimers.set(timerCount += 1, { timerWork, timerWait }); return timerCount; };
		window.clearTimeout = (timerId) => openTimers.delete(timerId);
		try {
			testedPlane.showBalloon({ text: "A" });
			const firstTimer = timerCount;
			testedPlane.showBalloon({ text: "B".repeat(200) });
			assertEqual(openTimers.has(firstTimer), true, "a next one keeps the time of the first");
			testedPlane.showBalloon({ text: "A" });
			assertEqual(openTimers.has(firstTimer), false, "the same one again has its time anew");
			const [longWait, shortWait] = [...openTimers.values()].map(({ timerWait }) => timerWait);
			assertEqual([shortWait >= 5000, longWait > shortWait + 5000].join(), "true,true", "the time to read");
			tellStack("pointerenter");
			testedPlane.showBalloon({ text: "C" });
			assertEqual(openTimers.size, 0, "timers while it is pointed at");
			tellStack("focusin");
			tellStack("pointerleave");
			assertEqual(openTimers.size, 0, "timers while the focus is in it");
			tellStack("focusout", { relatedTarget: document.body });
			assertEqual(openTimers.size, 3, "timers after that");
			const goneButton = testedPlane.showBalloon({ text: "E" }) && stackNode.lastElementChild.querySelector("button.button-close");
			document.activeElement.blur();
			tellStack("focusin", { relatedTarget: null });
			goneButton.click();
			assertEqual(openTimers.size, 3, "timers after the one with the focus was closed, and nothing had it before");
			testedPlane.showBalloon({ text: "D" });
			assertEqual([readShown().replace(/B+/, "B"), openTimers.size].join(" "), "A,B,C 3", "a fourth waits for its place");
			[...openTimers.values()].find(({ timerWait }) => timerWait === shortWait).timerWork();
			assertEqual(readShown().replace(/B+/, "B"), "B,C,D", "the first went, and the fourth came");
			testedPlane.destroy();
			assertEqual(openTimers.size, 0, "timers of a destroyed plane");
		} finally {
			Object.assign(window, { setTimeout: ownSet, clearTimeout: ownClear });
		}
	},

	"plane: a balloon over an open box is pressed and heard, and its command goes with it"() {
		const testedPlane = createPlane(), seenCommands = [], stackNode = testedPlane.element.querySelector("balloon-stack");
		testedPlane.onCommand(({ detail: { command: commandName, target: targetNode } }) => seenCommands.push(`${commandName} ${targetNode.dataset.arg ?? ""}`));
		testedPlane.element.setAttribute("mlt-click-empty", "unpick");
		testedPlane.enter(new ScreenModal(pageTemplates));
		testedPlane.showBalloon({ text: "Kitchen has connected" }, buttonNode("open", "open-lamp", { argument: "kitchen" }));
		testedPlane.showBalloon({ text: "Hall has connected" }, buttonNode("open", "open-lamp", { argument: "hall" }));
		assertEqual(stackNode.closest("[inert]"), null, "within reach");
		stackNode.querySelector("button.button-open").click();
		assertEqual([seenCommands.join(), stackNode.childElementCount, testedPlane.view.isModal].join("|"), "open-lamp kitchen|1|true", "the command of one");
		const closeButton = stackNode.querySelector("button.button-close");
		closeButton.focus();
		closeButton.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
		assertEqual([seenCommands.length, stackNode.childElementCount, testedPlane.view.isModal].join("|"), "1|0|true", "Escape in it closes it alone");
		testedPlane.closeModal();
		testedPlane.showBalloon({ text: "Yard has connected" });
		stackNode.querySelector("balloon-text").click();
		assertEqual([seenCommands.length, stackNode.childElementCount].join("|"), "1|1", "a press on its text");
		testedPlane.destroy();
	},

	async "back: each thing on top is a step, and one that stays keeps its step"() {
		let shownDepth = 0, staysOpen = false;
		const stepOwner = new AbortController(), firstDepth = history.state?.mltDepth ?? 0;
		const backSteps = new BackSteps({ signal: stepOwner.signal, readDepth: () => shownDepth, stepBack: () => { if (staysOpen) { return false; } shownDepth -= 1; return true; } });
		const depthNow = () => `${shownDepth}/${history.state?.mltDepth ?? 0}`;
		const settle = async (startMove, wantedText, checkedMatter) => {
			startMove();
			for (let waitCount = 0; waitCount < 40 && depthNow() !== wantedText; waitCount += 1) { await new Promise((resolve) => { setTimeout(resolve, 25); }); }
			await new Promise((resolve) => { setTimeout(resolve, 60); });
			assertEqual(depthNow(), wantedText, checkedMatter);
		};
		try {
			assertEqual(firstDepth, 0, "the depth of the page before");
			await settle(() => { shownDepth = 2; backSteps.update(); }, "2/2", "two things opened");
			await settle(() => history.back(), "1/1", "one step back");
			await settle(() => { shownDepth = 0; backSteps.update(); }, "0/1", "the other closed by hand, its step kept");
			await settle(() => { shownDepth = 1; backSteps.update(); staysOpen = true; }, "1/1", "one opened again, on the step that is there");
			await settle(() => history.back(), "1/1", "a step back from what stays open");
			staysOpen = false;
			await settle(() => history.back(), "0/0", "the next step back");
			await settle(() => history.forward(), "0/1", "a step forward to what is closed");
			await settle(() => { shownDepth = 2; backSteps.update(); shownDepth = 1; backSteps.update(); }, "1/2", "two opened, one closed by hand");
			await settle(() => history.back(), "0/0", "one step back, past the step with nothing to close");
			await settle(() => { shownDepth = 1; backSteps.update(); shownDepth = 0; backSteps.update(); location.hash = "elsewhere"; }, "0/0", "another address");
			assertEqual(location.hash, "#elsewhere", "the address stays");
		} finally {
			stepOwner.abort();
		}
	},

	"plane: entering a screen again unwinds what is above it"() {
		const testedPlane = createPlane();
		const plainScreen = testedPlane.enter(new PlainScreen());
		const modalScreen = testedPlane.enter(new ScreenModal(pageTemplates));
		testedPlane.enter(plainScreen);
		assertEqual(testedPlane.view, plainScreen, "view");
		assertEqual(plainScreen.status, "active", "status of the screen");
		assertEqual(modalScreen.status, "initial", "status of the modal");
		assertEqual(plainScreen.createCount, 1, "times the screen was created");
	},

	"commands: a click leaves the plane as an event"() {
		const testedPlane = createPlane();
		const plainScreen = testedPlane.enter(new PlainScreen());
		const seenCommands = [];
		testedPlane.onCommand((commandEvent) => seenCommands.push(commandEvent.detail.command));
		plainScreen.screen.querySelector("button").click();
		assertEqual(seenCommands.join(), "open-detail", "commands");
	},

	"commands: a click on empty space raises the command the plane names for it"() {
		const testedPlane = createPlane();
		const emptySpace = testedPlane.element.firstElementChild;
		const commandButton = el("button", { "mlt-click": "open-detail" });
		const otherButton = el("button");
		const otherInput = el("input");
		const contextSpace = el("context-body");
		testedPlane.context = el("context-pane", null, contextSpace);
		testedPlane.element.append(testedPlane.context);
		emptySpace.append(commandButton, otherButton, otherInput);
		const seenCommands = [];
		testedPlane.onCommand((commandEvent) => seenCommands.push([commandEvent.detail.command, commandEvent.detail.target]));

		emptySpace.click();
		assertEqual(seenCommands.length, 0, "commands with no attribute");
		testedPlane.element.setAttribute("mlt-click-empty", "unpick");
		emptySpace.click();
		assertEqual(seenCommands.length, 1, "commands of one click on empty space");
		assertEqual(seenCommands[0][0], "unpick", "command");
		assertEqual(seenCommands[0][1], testedPlane.element, "target");

		seenCommands.length = 0;
		commandButton.click();
		assertEqual(seenCommands.map(([commandName]) => commandName).join(), "open-detail", "commands of a click on a command");
		seenCommands.length = 0;
		otherButton.click();
		otherInput.click();
		assertEqual(seenCommands.length, 0, "commands of a click on a button or an input");
		contextSpace.click();
		assertEqual(seenCommands.length, 0, "commands of a click in the context pane");
		getSelection().selectAllChildren(emptySpace);
		emptySpace.click();
		getSelection().removeAllRanges();
		assertEqual(seenCommands.length, 0, "commands with text selected");
		const plainScreen = testedPlane.enter(new PlainScreen());
		plainScreen.screen.click();
		assertEqual(seenCommands.map(([commandName]) => commandName).join(), "unpick", "commands of a click on empty space of an entered screen");
		seenCommands.length = 0;
		testedPlane.enter(new ScreenModal(pageTemplates));
		plainScreen.screen.click();
		assertEqual(seenCommands.length, 0, "commands with a box open");
	},

	"commands: the active screen may stop one"() {
		const testedPlane = createPlane();
		const plainScreen = testedPlane.enter(new PlainScreen());
		const seenCommands = [];
		plainScreen.stoppedCommand = "open-detail";
		testedPlane.onCommand((commandEvent) => seenCommands.push(commandEvent.detail.command));
		plainScreen.screen.querySelector("button").click();
		assertEqual(seenCommands.length, 0, "commands that left the plane");
	},

	"commands: Escape asks to close"() {
		const testedPlane = createPlane();
		const seenCommands = [];
		testedPlane.onCommand((commandEvent) => seenCommands.push(commandEvent.detail.command));
		testedPlane.element.firstElementChild.dispatchEvent(
			new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })
		);
		assertEqual(seenCommands.join(), "click-button-close", "commands");
	},

	"plane: a destroyed one no longer listens"() {
		const testedPlane = createPlane();
		const lateButton = el("button", { "mlt-click": "late-command" });
		let seenCount = 0;
		testedPlane.element.append(lateButton);
		testedPlane.element.addEventListener("mlt:command", () => { seenCount += 1; });
		lateButton.click();
		assertEqual(seenCount, 1, "commands before destroy");
		testedPlane.destroy();
		lateButton.click();
		assertEqual(seenCount, 1, "commands after destroy");
	},

	"plane: a native fold opens inside a screen"() {
		const testedPlane = createPlane();
		const foldNode = el("details", null, el("summary", null, "Filter"), el("p", null, "text"));
		testedPlane.element.append(el("div", { class: "-lt-screen-events" }, foldNode));
		foldNode.firstElementChild.click();
		assertEqual(foldNode.open, true, "open after a click on its name");
	},

	"plane: reset brings back the markup of the server"() {
		const testedPlane = createPlane();
		testedPlane.enter(new PlainScreen());
		testedPlane.reset();
		assertEqual(testedPlane.element.childElementCount, 1, "elements in the plane");
		assertEqual(testedPlane.element.textContent, "server text", "text in the plane");
	},

	async "styles: a look is one stylesheet, and an alias resolves"() {
		const lookChannel = looks({ id: "testLookCss", base: "../src/mlt261/", names: ["normal"] });
		assertEqual(lookChannel.resolve("default"), "normal", "alias");
		assertEqual(await lookChannel.apply("default"), "normal", "applied look");
		assertEqual(document.querySelectorAll("#testLookCss").length, 1, "stylesheet links");
	},

	"menu: every menu is shown at once, an empty block or menu is not"() {
		const { hostNode, keys } = createMenu(TWO_MENUS());
		assertEqual(keys(), "index index/home index/list:a account account/clear account/language account/leave", "entries");
		assertEqual([hostNode.querySelectorAll("menu-section").length, hostNode.querySelectorAll("menu-block").length].join(), "2,2", "menus and blocks");
		assertEqual(hostNode.querySelector("menu-label b"), null, "a label is text");
		assertEqual([hostNode.querySelector(".menu-home").textContent, hostNode.querySelector(".menu-leave").className].join(), ",menu-word menu-leave danger", "an entry without a label is named by its class");
	},

	"menu: a head has the icon of its menu, and an entry that opens a box says so"() {
		const { hostNode, key } = createMenu([{ id: "m", icon: "disk", blocks: [[{ id: "drop", isAsking: true }, { id: "show" }]] }]);
		assertEqual(hostNode.querySelector("menu-head > button").dataset.icon, "disk", "the icon of the head");
		assertEqual([key("m/drop"), key("m/show")].map((entryNode) => `${entryNode.getAttribute("aria-haspopup")}:${entryNode.querySelector("menu-asks")?.textContent}`).join(), "dialog:…,null:undefined", "what asks and what does not");
	},

	async "menu: the dots of an entry that asks stand right after the last letter, also where the word wraps"() {
		const layoutLink = await addLayout(), wordStyle = document.head.appendChild(el("style", null, ".menu-pair::after { content: \"Join another device to the house\"; } menu-block button { gap: .3em; }"));
		try {
			const { hostNode, key } = createMenu([{ id: "m", blocks: [[{ id: "pair", isAsking: true }, { id: "named", label: "Join another device to the house", isAsking: true, value: "2" }, { id: "short", label: "Join", isAsking: true }]] }]);
			hostNode.style.inlineSize = "170px";
			for (const entryId of ["pair", "named", "short"]) {
				const entryNode = key(`m/${entryId}`), dotsNode = entryNode.querySelector("menu-asks"), wordRange = document.createRange();
				entryId === "pair" ? wordRange.selectNode(dotsNode.previousSibling ?? entryNode) : wordRange.selectNode(entryNode.querySelector("menu-label").firstChild);
				const wordBoxes = [...(entryId === "pair" ? dotsNode.previousSibling ?? entryNode : wordRange).getClientRects()], lastBox = wordBoxes.at(-1), dotsBox = dotsNode.getBoundingClientRect();
				assertEqual([wordBoxes.length > 1, Math.abs(dotsBox.left - lastBox.right) < 1.5, Math.abs(dotsBox.bottom - lastBox.bottom) < 1.5, entryNode.getBoundingClientRect().right >= dotsBox.right].join(), [entryId !== "short", true, true, true].join(), `${entryId}: the word ends at ${lastBox.right}, the dots begin at ${dotsBox.left}`);
			}
			assertEqual(getComputedStyle(key("m/pair"), "::after").display, "none", "the word stands there once");
		} finally {
			layoutLink.remove();
			wordStyle.remove();
		}
	},

	"menu: an entry that cannot be used now says why, and raises nothing"() {
		const { hostNode, key } = createMenu([{ id: "m", blocks: [[{ id: "pause", argument: "s1", refusal: "It is paused.", isAsking: true }, { id: "show" }]] }]);
		const refusedNode = key("m/pause:s1");
		assertEqual([refusedNode.getAttribute("aria-disabled"), refusedNode.querySelector("menu-refusal").textContent, refusedNode.hasAttribute("mlt-click"), refusedNode.hasAttribute("aria-haspopup")].join(), "true,It is paused.,false,false", "the refused entry");
		assertEqual([key("m/show").hasAttribute("aria-disabled"), hostNode.querySelectorAll("menu-refusal").length].join(), "false,1", "the other one");
		refusedNode.focus();
		assertEqual(document.activeElement, refusedNode, "the keyboard reaches it, so the reason is read out");
	},

	async "menu: the facts stand name beside value, a long one under its name over the whole width"() {
		const layoutLink = await addLayout();
		try {
			const { hostNode } = createMenu([
				{ id: "m", facts: [{ id: "started", value: "today" }, null, { label: "Kept by", value: "Ada" }, { value: "The whole story.", isLong: true }, { id: "words", value: "More of it.", isLong: true }] },
				{ id: "none", facts: [null, false] }]);
			hostNode.style.inlineSize = "20em";
			assertEqual([...hostNode.querySelectorAll("dl")].length, 1, "no card without a fact");
			assertEqual([...hostNode.querySelectorAll("dt")].map((nameNode) => nameNode.className || nameNode.textContent).join(), "menu-word menu-started,Kept by,menu-word menu-words", "the names");
			assertEqual([...hostNode.querySelectorAll("dd")].map((valueNode) => valueNode.textContent).join(), "today,Ada,The whole story.,More of it.", "the values");
			const [shortFact, namedFact, , longFact] = [...hostNode.querySelectorAll("dl > div")].map((factNode) => [...factNode.children].map((partNode) => partNode.getBoundingClientRect()));
			assertEqual([shortFact[1].left >= namedFact[0].right, shortFact[1].left === namedFact[1].left, shortFact[1].top < shortFact[0].bottom].join(), "true,true,true", "the values stand in one column beside the names");
			assertEqual([longFact[1].top >= longFact[0].bottom, longFact[1].left === longFact[0].left].join(), "true,true", "the long one stands under its name");
		} finally {
			layoutLink.remove();
		}
	},

	"menu: entries open in place to any depth, and are asked for only then"() {
		let askedCount = 0;
		const { menu, key, keys, kept, hostNode } = createMenu([{ id: "m", blocks: [[{ id: "one", entries: () => { askedCount += 1; return [{ id: "two", entries: () => [{ id: "three" }] }]; } }]] }]);
		assertEqual([askedCount, kept].join(), "0,", "before");
		key("m/one").click();
		key("m/one/two").click();
		assertEqual(keys(), "m m/one m/one/two m/one/two/three", "opened");
		assertEqual(hostNode.querySelectorAll("menu-entries menu-entries").length, 1, "nesting");
		key("m/one").click();
		assertEqual([keys(), menu.depth].join(), "m m/one,0", "closed");
	},

	"menu: a head folds its menu, and what is open is kept and restored"() {
		const first = createMenu(TWO_MENUS());
		first.key("index").click();
		first.key("account/language").click();
		assertEqual(first.keys(), "index account account/clear account/language account/language/more account/leave", "folded and opened");
		assertEqual(first.key("index").getAttribute("aria-expanded"), "false", "the folded head");
		assertEqual(first.kept.join(), "index,account/language", "kept");
		assertEqual(createMenu(TWO_MENUS(), { openKeys: first.kept }).keys(), first.keys(), "restored");
		first.menu.open("account/language");
		assertEqual(first.key("account/language").getAttribute("aria-expanded"), "true", "opening what is open");
	},

	"menu: the first three start unfolded, and more or fewer by the room of the screen"() {
		const menusOf = (menuIds, entryCount = 1) => [...menuIds].map((menuId) => ({ id: menuId, blocks: [Array.from({ length: entryCount }, (noEntry, entryIndex) => ({ id: `entry-${entryIndex}` }))] }));
		const foldedAt = (menuList, rowCount) => {
			const { menu, hostNode } = createMenu(menuList);
			// a row is 2.75 letters high, so the size of the letters gives the rows of the screen
			hostNode.style.fontSize = `${innerHeight / 2.75 / (rowCount + .5)}px`;
			menu.draw();
			return [...hostNode.querySelectorAll("[aria-expanded=false]")].map((headNode) => headNode.dataset.menuKey).join("");
		};
		assertEqual(foldedAt(menusOf("abcde", 5), 20), "de", "the fourth and those after it");
		assertEqual(foldedAt(menusOf("abcde"), 20), "", "all, where all fit whole");
		assertEqual(foldedAt(menusOf("abcde"), 9), "e", "the fourth fits, and the fifth does not");
		assertEqual(foldedAt(menusOf("abcde", 5), 10), "cde", "the third would begin below the screen");
		assertEqual(foldedAt(menusOf("abc", 5), 2), "bc", "the first is always unfolded");
		assertEqual(foldedAt([{ id: "top", hasNoHead: true, blocks: [[{ id: "close" }]] }, null, ...menusOf("abcd", 5)], 20), "d", "one with no head, and one that is not shown, have no place");
	},

	"menu: what a person folds is kept, until the place of the menu gives the same"() {
		const menuList = [..."abcd"].map((menuId) => ({ id: menuId, blocks: [Array.from({ length: 9 }, (noEntry, entryIndex) => ({ id: `entry-${entryIndex}` }))] }));
		const created = createMenu(menuList), { menu, hostNode, key } = created, foldedNow = () => [...hostNode.querySelectorAll("[aria-expanded=false]")].map((headNode) => headNode.dataset.menuKey).join("");
		hostNode.style.fontSize = `${innerHeight / 2.75 / 32}px`;
		menu.draw();
		assertEqual(foldedNow(), "d", "by the places");
		key("a").click();
		key("d").click();
		assertEqual([foldedNow(), created.kept.join()].join("|"), "a|a,+d", "folded and unfolded by the person");
		assertEqual([...createMenu(menuList, { openKeys: created.kept }).hostNode.querySelectorAll("[data-menu=a] menu-block, [data-menu=d] menu-block")].map((blockNode) => blockNode.parentNode.dataset.menu).join(), "d", "restored");
		const menuFirst = menuList.shift();
		menu.draw();
		assertEqual([foldedNow(), created.kept.join()].join("|"), "|a", "the last one is third now, so its choice is forgotten, and the choice of one not shown stays");
		menuList.push(menuFirst);
		menu.draw();
		assertEqual([foldedNow(), created.kept.join()].join("|"), "a|", "the first one is fourth now");
		menuList.unshift(menuList.pop());
		menu.draw();
		assertEqual(foldedNow(), "d", "both stand by their places again");
		menu.open("d/entry-0");
		assertEqual(foldedNow(), "", "an entry that is opened by its key unfolds its menu");
		key("d").click();
		assertEqual([foldedNow(), created.kept.includes("+d")].join(), "d,false", "what was unfolded is folded again");
	},

	"menu: an entry raises its command through the plane, and opening one raises none"() {
		const plane = createPlane();
		const raisedCommands = [];
		plane.onCommand((commandEvent) => raisedCommands.push(`${commandEvent.detail.command}:${commandEvent.detail.target.dataset.arg}`));
		const hostNode = el("context-body");
		plane.element.append(hostNode);
		new MenuStack(hostNode).show(TWO_MENUS);
		for (const entryKey of ["index/list:a", "account/language", "account/clear"]) {
			hostNode.querySelector(`[data-menu-key="${entryKey}"]`).click();
		}
		assertEqual(raisedCommands.join(" "), "list:a unpick:undefined", "commands");
	},

	"menu: a redraw keeps focus and scroll, and touches nothing where nothing changed"() {
		const menuList = TWO_MENUS();
		const { menu, hostNode, key } = createMenu(menuList);
		hostNode.style.cssText = "display:block;block-size:10px;line-height:60px;overflow:auto";
		key("account/leave").focus();
		hostNode.scrollTop = 30;
		assertEqual(hostNode.scrollTop, 30, "the pane scrolls");
		const oldSection = hostNode.firstElementChild;
		menu.draw();
		assertEqual(hostNode.firstElementChild === oldSection, true, "same elements");
		menuList.unshift({ id: "window", blocks: [[{ id: "close" }]] });
		menu.draw();
		assertEqual([document.activeElement === key("account/leave"), hostNode.scrollTop].join(), "true,30", "focus and scroll");
	},

	"menu: the pane starts at its top for a new subject, and keeps its place for the same one"() {
		const menuList = TWO_MENUS();
		menuList[2].subject = "s1";
		const { menu, hostNode } = createMenu(menuList);
		hostNode.style.cssText = "display:block;block-size:10px;line-height:60px;overflow:auto";
		const placeAfter = (changeMenus) => {
			hostNode.scrollTop = 30;
			changeMenus();
			menu.draw();
			return hostNode.scrollTop;
		};
		assertEqual(placeAfter(() => { menuList[2].label = "Renamed"; }), 30, "the same subject under another name");
		assertEqual(placeAfter(() => { menuList[2].subject = "s2"; }), 0, "another subject that reads the same");
		assertEqual(placeAfter(() => { menuList[2].subject = "s3"; menuList[2].label = "Other"; }), 0, "another subject");
		assertEqual(placeAfter(() => { menuList.unshift({ id: "window", blocks: [[{ id: "close" }]] }); }), 30, "a menu of no subject before it");
		assertEqual(placeAfter(() => { menuList.push({ id: "group", subject: "g1", blocks: [[{ id: "close" }]] }); }), 0, "one subject more");
		assertEqual(placeAfter(() => { menuList.pop(); }), 30, "one subject less");
		menu.openCard(() => ({ id: "card", subject: "c1", blocks: [[{ id: "a" }, { id: "b" }, { id: "c" }]] }));
		assertEqual(placeAfter(() => menu.back()), 30, "the way back from a card");
	},

	async "menu: a value that a redraw changed is still the new one after a change of the language"() {
		const factList = [], menuList = [{ id: "lamp", facts: factList, blocks: [[{ id: "close" }]] }], { menu, hostNode } = createMenu(menuList);
		testStage.append(hostNode);
		for (const [shownShare, shownDay] of [[10, "2026-05-04"], [12.5, "2026-06-07"]]) {
			factList.splice(0, 2, { id: "share", value: valueNode(shownShare, { kind: "percent" }) }, { id: "since", value: valueNode(shownDay, { kind: "day" }) });
			menu.draw();
		}
		const readFacts = () => [...hostNode.querySelectorAll("dd")].map((factNode) => factNode.textContent.replaceAll("\u00a0", " ")).join("; ");
		assertEqual(readFacts(), "12.5%; Jun 7, 2026", "as redrawn");
		try {
			document.documentElement.lang = "de";
			await new Promise((shortWait) => setTimeout(shortWait));
			assertEqual(readFacts(), "12,5 %; 07.06.2026", "in German");
		} finally {
			document.documentElement.lang = "en";
		}
	},

	"menu: a redraw keeps every element that stands for the same thing"() {
		const menuList = TWO_MENUS();
		const { menu, hostNode, key } = createMenu(menuList);
		const [homeNode, leaveNode, leaveSection] = [key("index/home"), key("account/leave"), key("account/leave").closest("menu-section")];
		menuList.unshift({ id: "window", blocks: [[{ id: "close" }]] });
		menuList[1].blocks[0].push({ id: "added", label: "Added" });
		menuList[1].blocks[0][0].isPressed = true;
		menuList[1].blocks[0].splice(1, 1);
		menu.draw();
		menu.open("account/language");
		assertEqual([key("index/home") === homeNode, key("account/leave") === leaveNode, leaveNode.closest("menu-section") === leaveSection].join(), "true,true,true", "same elements");
		assertEqual(homeNode.getAttribute("aria-pressed"), "true", "what changed in a kept element");
		assertEqual(hostNode.innerHTML, createMenu(menuList, { openKeys: ["account/language"] }).hostNode.innerHTML, "the pane, as drawn anew");
		menuList.splice(0, 2);
		menu.draw();
		assertEqual([hostNode.children.length, hostNode.firstElementChild === leaveSection].join(), "1,true", "what is left");
	},

	async "menu: every title of a block has a picture before it, in the stack, as a card and as a heading"() {
		const layoutLink = await addLayout();
		try {
			for (const [iconName, shownName] of [["account", "account"], [undefined, "lamps"]]) {
				const menuData = { id: "lamps", icon: iconName, label: "Lamps", blocks: [[{ id: "lamps", icon: iconName, label: "Lamps", isHeading: true }]] };
				const { menu, hostNode } = createMenu([menuData]), stackTitles = [...hostNode.querySelectorAll("[data-menu-toggle], menu-heading")];
				const readTitle = (titleNode) => [titleNode.dataset.icon, getComputedStyle(titleNode).display, getComputedStyle(titleNode, "::before").content].join();
				assertEqual(stackTitles.map(readTitle).join("|"), `${shownName},flex,""|${shownName},flex,""`, `in the stack, with the icon ${iconName}`);
				menu.openCard(() => menuData);
				assertEqual(readTitle(hostNode.querySelector("menu-title")), `${shownName},flex,""`, `as a card, with the icon ${iconName}`);
			}
		} finally {
			layoutLink.remove();
		}
	},

	async "menu: a note under the entries is a small line of text with no picture"() {
		const layoutLink = await addLayout();
		try {
			const { hostNode } = createMenu([{ id: "lamps", label: "Lamps", blocks: [[{ id: "open", label: "Open" }, { id: "lamp-source", label: "By the lamp book", isNote: true }, { id: "lamp-source", isNote: true }]] }]), [writtenNote, namedNote] = hostNode.querySelectorAll("menu-note");
			assertEqual([writtenNote?.textContent, writtenNote?.dataset.icon, namedNote?.className].join(), "By the lamp book,,menu-word menu-lamp-source", "its words");
			assertEqual([getComputedStyle(writtenNote, "::before").content, parseFloat(getComputedStyle(writtenNote).fontSize) < parseFloat(getComputedStyle(hostNode).fontSize)].join(), "none,true", "how it stands there");
		} finally {
			layoutLink.remove();
		}
	},

	"menu: a card takes the whole pane, goes back, and leaves when its subject is gone"() {
		let cardData = { id: "person", label: "Ada", clearCommand: "unpick", blocks: [[{ id: "write" }]] };
		const { menu, hostNode, keys } = createMenu(TWO_MENUS());
		const stackKeys = keys();
		menu.openCard(() => cardData);
		menu.openCard(() => ({ id: "group" }));
		assertEqual([keys(), menu.depth].join(), "back,2", "the second card");
		hostNode.querySelector(".button-back").click();
		assertEqual([keys(), hostNode.querySelector("menu-title").textContent].join(), "back person/write,Ada", "the first card");
		cardData = null;
		menu.draw();
		assertEqual([keys(), menu.depth].join(), `${stackKeys},0`, "the stack");
	},

	"menu: the arrow keys go through what is shown, open and close"() {
		const { key, press } = createMenu(TWO_MENUS());
		const focusedKey = () => document.activeElement.dataset.menuKey;
		key("account/language").focus();
		press("ArrowRight");
		assertEqual([focusedKey(), key("account/language").getAttribute("aria-expanded")].join(), "account/language,true", "right");
		press("ArrowDown");
		assertEqual(focusedKey(), "account/language/more", "down");
		press("ArrowLeft");
		assertEqual(focusedKey(), "account/language", "left goes up");
		press("ArrowLeft");
		assertEqual(key("account/language/more"), null, "left closes");
		press("ArrowUp");
		assertEqual(focusedKey(), "account/clear", "up");
		const shownKeys = [...key("account/clear").getRootNode().querySelectorAll("[data-menu-key]")].map((keyNode) => keyNode.dataset.menuKey);
		press("End");
		assertEqual(focusedKey(), shownKeys.at(-1), "the last one");
		press("Home");
		assertEqual(focusedKey(), shownKeys[0], "the first one");
	},

	async "styles: a skin of one number moves the context pane to the other side"() {
		const layoutLink = await addLayout();
		const planeElement = el("plane", null, el("screen", null, "text"), el("context-screen", { class: "-lt-open" }, "menu"));
		testStage.append(planeElement);
		for (const movedNode of planeElement.children) {
			movedNode.style.transition = "none";
		}
		try {
			const sideCases = [["ltr", "", "right"], ["ltr", "1", "left"], ["rtl", "", "left"], ["rtl", "1", "right"]];
			for (const [planeWidth, textDirection, paneStart, wantedSide] of ["1200px", "360px"].flatMap((planeWidth) => sideCases.map((sideCase) => [planeWidth, ...sideCase]))) {
				planeElement.style.inlineSize = planeWidth;
				planeElement.dir = textDirection;
				planeElement.style.setProperty("--lt-pane-start", paneStart);
				const planeBox = planeElement.getBoundingClientRect();
				const paneBox = planeElement.querySelector("context-screen").getBoundingClientRect();
				const screenStyle = getComputedStyle(planeElement.querySelector("screen"));
				const checkedCase = `${planeWidth} ${textDirection} "${paneStart}"`;
				assertEqual(Math.round(planeBox.width), parseInt(planeWidth, 10), `${checkedCase}: the width of the plane`);
				assertEqual(paneBox.width > 0 && paneBox.width < planeBox.width, true, `${checkedCase}: the pane is shown`);
				assertEqual(Math.round(paneBox[wantedSide]), Math.round(planeBox[wantedSide]), `${checkedCase}: the edge of the pane at the ${wantedSide}`);
				assertEqual(Math.round(parseFloat(screenStyle[wantedSide === "left" ? "paddingLeft" : "paddingRight"])), Math.round(paneBox.width), `${checkedCase}: the room the screen leaves`);
				assertEqual(parseFloat(screenStyle[wantedSide === "left" ? "paddingRight" : "paddingLeft"]), 0, `${checkedCase}: the other side`);
			}
		} finally {
			layoutLink.remove();
		}
	},

	async "styles: what stands at the edge of the display leaves room for its notch"() {
		const layoutLink = await addLayout();
		const [headNode, bodyNode, paneBody] = ["screen-head", "screen-body", "context-body"].map((nodeName) => el(nodeName, null, "text"));
		const paneElement = el("context-screen", null, paneBody), planeElement = el("plane", null, el("screen", null, headNode, bodyNode), paneElement);
		testStage.append(planeElement);
		planeElement.style.setProperty("--lt-safe-left", "30px");
		planeElement.style.setProperty("--lt-safe-right", "50px");
		const sidesOf = (sideNode, ownRoom = 0) => {
			const { paddingLeft, paddingRight } = getComputedStyle(sideNode);
			return [paddingLeft, paddingRight].map((sideText) => Math.round(parseFloat(sideText) - ownRoom)).join(" ");
		};
		try {
			const sideCases = [["ltr", "", "30 0", "0 50"], ["ltr", "1", "0 50", "30 0"], ["rtl", "", "0 50", "30 0"], ["rtl", "1", "30 0", "0 50"]];
			for (const [textDirection, paneStart, screenSides, paneSides] of sideCases) {
				planeElement.dir = textDirection;
				planeElement.style.setProperty("--lt-pane-start", paneStart);
				for (const isOpen of [false, true]) {
					paneElement.classList.toggle("-lt-open", isOpen);
					const checkedCase = `${textDirection} "${paneStart}" ${isOpen ? "open" : "closed"}`;
					assertEqual(sidesOf(bodyNode), isOpen ? screenSides : "30 50", `${checkedCase}: the body of the screen`);
					assertEqual(sidesOf(headNode, parseFloat(getComputedStyle(headNode).paddingTop)), isOpen ? screenSides : "30 50", `${checkedCase}: the head of the screen`);
				}
				assertEqual(sidesOf(paneBody), paneSides, `${textDirection} "${paneStart}": the pane`);
			}
		} finally {
			layoutLink.remove();
		}
	},

	async "styles: of swaps that overlap the last one holds, with one stylesheet left"() {
		const quickChannel = new StyleChannel({
			id: "testQuickCss",
			href: (styleName) => `../src/mlt261/mlt-look-normal.css?${styleName}`,
			names: ["first", "second", "third"]
		});
		await Promise.all(["first", "second", "third", "second"].map((styleName) => quickChannel.apply(styleName)));
		const leftLinks = [...document.querySelectorAll("[id^=testQuickCss]")];
		leftLinks.forEach((leftLink) => leftLink.remove());
		assertEqual(leftLinks.map((leftLink) => leftLink.getAttribute("href").split("?")[1]).join(" "), "second", "stylesheet links");
		assertEqual(quickChannel.current, "second", "current style");
	},

	async "styles: a failed swap keeps the old stylesheet"() {
		const swapChannel = new StyleChannel({
			id: "testSwapCss",
			href: (styleName) => `../src/mlt261/mlt-look-${styleName}.css`,
			names: ["normal", "absent"]
		});
		let swapFailure = "";
		await swapChannel.apply("normal");
		try {
			await swapChannel.apply("absent");
		} catch (caughtError) {
			swapFailure = caughtError.message;
		}
		assertEqual(swapFailure.includes("failed to load"), true, "the absent stylesheet is refused");
		assertEqual(swapChannel.current, "normal", "current style");
		assertEqual(document.querySelectorAll("[id^=testSwapCss]").length, 1, "stylesheet links");
	},

	async "a document is saved under its name and type, and its download link is let go"() {
		const originalObjectUrl = URL.createObjectURL, originalRevoke = URL.revokeObjectURL, originalClick = HTMLAnchorElement.prototype.click;
		let savedBlob = null, savedUrl = null, revokedUrl = null, clickedNode = null;
		URL.createObjectURL = (blob) => { savedBlob = blob; return savedUrl = "blob:saved-document"; };
		URL.revokeObjectURL = (url) => { revokedUrl = url; };
		HTMLAnchorElement.prototype.click = function () { clickedNode = this; };
		try {
			saveFile("lamp report.html", "<p>Lamp</p>", { type: "text/html;charset=utf-8" });
			await new Promise((endWait) => setTimeout(endWait));
			assertEqual([savedBlob.type, await savedBlob.text(), clickedNode?.download, clickedNode?.href, clickedNode?.isConnected, revokedUrl, document.querySelectorAll("a[download]").length].join("|"), ["text/html;charset=utf-8", "<p>Lamp</p>", "lamp report.html", savedUrl, false, savedUrl, 0].join("|"), "the saved file and the released link");
		} finally {
			URL.createObjectURL = originalObjectUrl;
			URL.revokeObjectURL = originalRevoke;
			HTMLAnchorElement.prototype.click = originalClick;
		}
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

document.title = `${failedCount ? `FAIL ${failedCount} of` : "PASS"} ${testReport.childElementCount} mlt261 tests`;
document.documentElement.dataset.testResult = failedCount ? "fail" : "pass";
