// Runs in index.html. A test passes when its function returns, and fails when it throws.

import {
	VERSION, TemplateSet, Plane, BackSteps, MenuStack, ScreenInitial, ScreenBlocker, ScreenModal, ScreenFullView,
	StyleChannel, looks, html, el, setText, replaceChildren, safeUrl, valueNode, linkNode, copyNode, momentNode, textNodes, itemNode, openEntries, addButtons, buttonIcon, buttonNode
} from "../src/mlt261/index.js";

const testStage = document.getElementById("testStage");
const testReport = document.getElementById("testReport");
const pageTemplates = new TemplateSet();
const adoptedCount = pageTemplates.adopt(document);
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
async function addLayout() {
	const layoutLink = el("link", { rel: "stylesheet" });
	layoutLink.href = "../src/mlt261/mlt.css";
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
	return writtenNode.outerHTML ?? writtenNode;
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
		for (const fieldKind of [undefined, "number", "moment", "flag", "choice", "several", "link", "code", "bytes", "period", "list", "password"]) {
			assertEqual(writtenValue(null, { kind: fieldKind }), "", `no value of ${fieldKind}`);
		}
	},

	"one set of buttons: the name alone gives the icon, wherever the button stands"() {
		assertEqual(buttonNode("cancel", "close").outerHTML, '<button type="button" class="button-cancel" data-i="close" mlt-click="close"></button>', "a button");
		assertEqual(buttonNode("ok", "take", { argument: "h/1", look: "main", isPressed: true }).outerHTML, '<button type="button" class="button-ok main" data-i="check" data-arg="h/1" mlt-click="take" aria-pressed="true"></button>', "with all it can have");
		assertEqual(["ok", "confirm", "cancel", "close", "back", "menu", "copy", "clear", "retry", "refresh", "add", "remove", "show-more", "open", "open-tab", "open-address"].filter((buttonName) => !buttonIcon(buttonName)).join(), "", "those the library brings");
		addButtons({ lamp: ["test-oil", "test-dim"], stop: ["test-dim"] });
		assertEqual(`${buttonIcon("test-oil")} ${buttonIcon("test-dim")} ${buttonIcon("test-gone")}`, "lamp stop undefined", "an application adds its own, and the last word counts");
	},
	"one set of buttons: an entry of a menu takes the icon of its name, and one with a label its own"() {
		const { hostNode } = createMenu([{ id: "lamp", label: "Hall", blocks: [[{ id: "open" }, { id: "retry", icon: "own" }, { id: "open", argument: "2", label: "Open" }]] }]);
		assertEqual([...hostNode.querySelectorAll("menu-block > button")].map((entryNode) => entryNode.dataset.icon ?? "-").join(), "open,own,-", "icons");
	},
	"one item box: a button in a list, and the same parts to read in a pane"() {
		const lampItem = { icon: "lamp", name: "Hall <b>", lines: ["on", null, "since May"], state: "running", count: 3 };
		const listNode = itemNode({ ...lampItem, command: "pick", argument: "lamps/h", group: "home", isPressed: false }), paneNode = itemNode(lampItem);
		assertEqual(listNode.outerHTML, '<button type="button" class="tile" data-i="lamp" data-arg="lamps/h" data-group="home" mlt-click="pick" aria-pressed="false"><b>Hall &lt;b&gt;</b><span>on</span><span>since May</span><i class="state" data-state="running"></i><i class="count">3</i></button>', "in a list");
		assertEqual(paneNode.cloneNode(false).outerHTML, '<pane-block data-i="lamp"></pane-block>', "in a pane");
		assertEqual(paneNode.innerHTML, listNode.innerHTML, "the same parts");
		assertEqual(itemNode({ name: "Bare" }).innerHTML, "<b>Bare</b>", "what is not known is not there");
	},

	"what opens an item is the same in every menu, and only what is possible"() {
		const entryIds = (openOptions) => openEntries({ argument: "lamps/h", ...openOptions }).map((entryData) => `${entryData.id} ${entryData.argument}`).join();
		assertEqual(entryIds({ isOpenable: true, address: "https://example.org/h" }), "open lamps/h,open-tab lamps/h,open-address lamps/h", "opened here and beside");
		assertEqual(entryIds({ isOpenable: true }), "open lamps/h", "no address");
		assertEqual(entryIds({ address: "https://example.org/h" }), "open-tab lamps/h,open-address lamps/h", "only beside");
		assertEqual(entryIds({}), "", "nothing to open");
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
			[{ kind: "number" }, 1234.5, "1,234.5"], [{ kind: "number", digits: 2 }, 1234.5, "1,234.50"], [{ kind: "number", digits: 0 }, 2.7, "3"], [{ kind: "number", unit: "kg" }, 0, "0 kg"], [{ kind: "number", digits: 1, unit: "%" }, 45, "45.0 %"], [{ kind: "number", unit: "kg" }, "many", "many"],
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
				const [namedNode, bareNode] = [valueNode({ address: imageAddress, text: "A <b>" }, { kind: "image" }), valueNode(imageAddress, { kind: "image" })];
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

	async "styles: a section, its entries, a card and a tile unfold, over 155ms"() {
		const layoutLink = await addLayout();
		try {
			const wantedRules = wantedMotion(layoutLink.sheet);
			const startRules = wantedRules.filter((startRule) => startRule instanceof CSSStartingStyleRule).flatMap((startRule) => [...startRule.cssRules]);
			for (const testedNode of [el("menu-section"), el("menu-entries"), el("div", { class: "card" })]) {
				const easedStyle = givenStyle(wantedRules, testedNode, "transitionDuration");
				assertEqual([easedStyle?.transitionProperty, milliSeconds(easedStyle?.transitionDuration)].join(), "transform, opacity,155,155", testedNode.localName);
			}
			for (const [testedNode, startTransform] of [[el("menu-section"), "translateX(2em)"], [el("menu-entries"), "translateY(-0.8em)"], [el("div", { class: "card" }), "translateY(0.8em)"], [el("button", { class: "tile" }), "scale(0.94)"]]) {
				assertEqual([givenStyle(startRules, testedNode, "transform")?.transform, givenStyle(startRules, testedNode, "opacity")?.opacity].join(), `${startTransform},0`, `where ${testedNode.localName} starts`);
			}
		} finally {
			layoutLink.remove();
		}
	},

	async "styles: the context pane opens in 165ms and closes in 225ms"() {
		const layoutLink = await addLayout();
		try {
			const wantedRules = wantedMotion(layoutLink.sheet);
			for (const [paneClass, paneTime, paneEasing] of [["", 225, "ease-in"], ["-lt-open", 165, "ease-out"]]) {
				const screenNode = el("screen"), contextNode = el("context-screen", { class: paneClass });
				el("plane", null, contextNode, screenNode);
				for (const [testedNode, ...movedNames] of [[screenNode, "padding-inline"], [contextNode, "inline-size", "transform", "visibility"]]) {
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
