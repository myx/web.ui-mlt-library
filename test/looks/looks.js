// Draws a sample of every decoration, by the rows of the table in the epic of the library, for a person who compares a style by eye.

import { blockNode } from "../../src/mlt261-blocks/index.js";
import { Form } from "../../src/mlt261-forms/index.js";
import { FindBox, MenuStack, OutputView, PanelBoard, RecordTable, StageBoard, problemNode, SectionList, stepNode, TalkView, TreeList, buttonNode, el, itemNode, linkNode, panelNode, showWays, addCommands, tagsNode, valueNode } from "../../src/mlt261/index.js";

const headNode = (titleText) => el("screen-head", null, el("header-logo"), el("header-body", null, titleText), el("header-side", null, buttonNode("refresh"), buttonNode("menu")));
const screenNode = (screenClass, ...bodyNodes) => el("screen", { class: screenClass }, headNode(screenClass || "Lamps"), el("screen-body", null, bodyNodes));
const stateNode = (stateName, iconName) => screenNode(stateName, el("view-image", { "data-i": iconName }), el("view-text", { class: stateName }));
const paneNode = (...menuList) => {
	const bodyNode = el("context-body");
	new MenuStack(bodyNode).show(() => menuList);
	return el("context-screen", { class: "-lt-open" }, bodyNode);
};
const menuEntries = [[{ id: "add", icon: "add", label: "Add" }, { id: "retry", icon: "retry", label: "Restart", refusal: "Someone else uses it" }], [{ id: "remove", icon: "remove", label: "Remove", isDanger: true, isAsking: true }]];
const tileNode = (itemName, itemData) => itemNode({ icon: "info", name: itemName, lines: ["In the hall"], command: "show", ...itemData });
const boxNode = (boxKind) => el("modal-screen", { "data-kind": boxKind }, el("modal-head", null, el("header-body", null, boxKind ?? "a plain box"), el("header-side", null, buttonNode("close"))),
	el("modal-body", null, el("view-image", { "data-i": "warn" }), el("view-text", null, "Some words of the box."), el("view-commands", null, buttonNode("cancel"), Object.assign(buttonNode("ok"), { className: "button-ok main" }))));
const fieldNode = (labelText, fieldInput) => el("form-row", null, el("label", null, labelText), fieldInput);

const SAMPLES = [
	["The pane of the menus, each with its head", () => paneNode({ id: "top", label: "Lamps", icon: "menu", blocks: menuEntries.slice(0, 1) }, { id: "lamp", label: "Hall", icon: "info", blocks: menuEntries })],
	["The head of an opened thing", () => screenNode("session", el("p", null, "The stripes lean the other way."))],
	["The head and the body of a screen", () => screenNode("", el("p", null, "A shadow falls on the body, and a dark edge stands beside the pane."))],
	["The box of an item, a chosen one, one with no name", () => screenNode("", el("index-list", null, tileNode("Hall", { state: "running", count: 3 }), tileNode("Kitchen", { isPressed: true }), tileNode("")))],
	["Things inside one another", () => {
		const treeNode = el("tree-list");
		new TreeList(treeNode, { label: "House", openIds: new Set(["hall", "shelf"]) }).show([{ id: "hall", icon: "info", name: "Hall", count: 2, entries: [{ id: "lamp", icon: "info", name: "Lamp", lines: ["In the hall"], state: "running", command: "show", isPressed: true }, { id: "shelf", icon: "info", name: "Shelf", entries: [{ id: "book", icon: "info", name: "Book" }] }] }, { id: "yard", icon: "info", name: "Yard", command: "show", hasEntries: true }]);
		return screenNode("", treeNode);
	}],
	["A search, and what it found", () => {
		const fieldNode = el("search-field", { "data-i": "search" }, el("input", { type: "search" })), listNode = el("index-list");
		new FindBox(fieldNode, listNode, { label: "Find", groups: [
			{ id: "rooms", label: "Rooms", icon: "open", find: () => [{ id: 1, name: "Hall", icon: "info", lines: ["Two lamps"], command: "pick" }, { id: 2, name: "Small hall", icon: "info", command: "pick" }] },
			{ id: "papers", label: "Papers", isRemote: true, find: () => Promise.reject(new Error("No answer")) }
		] }).find("hall");
		return el("screen", null, el("screen-head", null, el("header-body", null, fieldNode)), el("screen-body", null, listNode));
	}],
	["Tags that are pressed", () => screenNode("", el("dl", { class: "card menu-facts" },
		el("div", null, el("dt", null, "Tags"), el("dd", null, tagsNode(["Kids", "Second floor", "Guests"], "find-tag"))),
		el("div", null, el("dt", null, "Marks"), el("dd", null, tagsNode(["Kids", "Second floor"])))))],
	["The line of the organisation at the foot", () => screenNode("", el("p", { style: { margin: "auto" } }, "The sign-in stands in the middle"), el("screen-foot", { style: { "--ui-foot-line": "'Lamps and Sons, for all that shines'" } }))],
	["Balloons", () => screenNode("", el("balloon-stack", { style: { position: "static", display: "grid" } },
		...[["error", "stop", "The lamp in the hall does not answer", buttonNode("open", "open-lamp")], ["warn", "warn", "The key ends today"], ["done", "check", "Kitchen has connected"], ["info", "info", "A longer line of the service, to see how it stands where the place is narrow"]]
			.map(([levelName, iconName, toldText, actNode = null]) => el("balloon-note", { "data-level": levelName, "data-i": iconName }, el("balloon-text", null, toldText), actNode, buttonNode("close")))))],
	["Tags of an item, and the pictures of groups and devices", () => screenNode("", el("index-list", null,
		itemNode({ icon: "device-wifi4", name: "Hall", lines: ["Ground floor"], tags: ["Kids", "Second floor", "A tag that is much longer than the item is wide, and has more to say"], command: "pick" }),
		itemNode({ icon: "device-server", name: "Cellar", tags: ["Kids", "Guests"], command: "pick", isPressed: true }),
		...["device-wifi2", "device-ceiling", "device-mesh", "group1", "group2", "group3", "group4", "group9"].map((pictureName) => itemNode({ icon: pictureName, name: pictureName, command: "pick" }))))],
	["The commands of a subject under a block", () => {
		addCommands({ add: { kinds: ["look-lamp"] }, copy: { kinds: ["look-lamp"], refusal: () => "Others use it" }, remove: { kinds: ["look-lamp"], isDanger: true, isAsking: true } });
		return screenNode("", blockNode({ kind: "record", title: "The hall", fields: [["Lamps", 4]], commands: { kind: "look-lamp", argument: "hall" } }, 0, {}));
	}],
	["A link among commands", () => {
		const siteLink = linkNode("https://lamps.example/", "Lamps");
		siteLink.dataset.i = "open-tab";
		return screenNode("", el("view-commands", null, buttonNode("open"), siteLink, buttonNode("cancel")), el("p", null, "In a text: ", linkNode("https://lamps.example/", "Lamps")));
	}],
	["Help of a view", () => screenNode("", blockNode({ kind: "record", title: "The hall", help: "The number of lamps is what the plan says, and not what was counted.\n\nAsk before you change it.", fields: [["Lamps", 4], ["Floor", "Ground"]] }, 0, {}), blockNode({ kind: "text", text: "A block with no title", help: { kind: "list", items: ["It has help too", "Drawn as a block"] } }, 1, {}))],
	["A film, and one of a host that is not allowed", () => screenNode("", blockNode({ kind: "video", title: "The hall", name: "The hall", address: "https://films.example/hall.mp4" }, 0, { filmHosts: ["films.example"] }), blockNode({ kind: "video", title: "The yard", name: "The yard", address: "https://other.example/yard.mp4" }, 1, { filmHosts: ["films.example"] }))],
	["Hosts: well, warning, failed, unknown", () => screenNode("", el("index-list", null, ...[["check-well", "Answers in 12 ms", 40], ["check-warning", "The disk is 91 % full", 300], ["check-failed", "No answer on port 443", 65], ["check-unknown", "Never checked"]].map(([checkState, checkReason, secondsAgo], hostIndex) => itemNode({ name: ["north", "south", "east", "west"][hostIndex], state: checkState, lines: [checkReason], checked: secondsAgo && { time: Date.now() / 1000 - secondsAgo }, command: "noop", argument: String(hostIndex) }))))],
	["A deploy to two hosts, failed on one", () => screenNode("", el("ol", { class: "steps" }, [{ name: "Read the plan", parts: [{ name: "north", state: "done" }, { name: "south", state: "done" }], moment: "2026-12-29T10:00:00Z" }, { name: "Copy the files", hint: "120 files", parts: [{ name: "north", state: "done" }, { name: "south", state: "failed", reason: "cp: /data/www/index.html: No space left on device\nexit 1" }] }, { name: "Restart", parts: [{ name: "north", state: "now" }, { name: "south", state: "skipped" }] }, { name: "Check them" }].map(stepNode)))],
	["Steps, and states with and without words", () => screenNode("", el("ol", { class: "steps" }, [{ name: "Read the plan", state: "done", moment: "2026-12-29T10:00:00Z" }, { name: "Write the files", state: "now", hint: "Two are left" }, { name: "Check them", state: "failed", hint: "No answer" }, { name: "Send them" }].map(stepNode)),
		el("p", null, ["running", "waiting", "failed", "idle"].map((stateName) => el("i", { class: "state", "data-state": stateName }))))],
	["A long text with its contents", () => screenNode("", blockNode({ kind: "markdown", hasContents: true, findLabel: "Find in the text", text: "# House\n\nTwo floors. See [the yard](#yard).\n\n```\nlamp on hall\nlamp off yard\n```\n\n## The hall\n\nOne lamp.\n\n### Lamps\n\nBoth are on.\n\n## Yard\n\nDark." }, "text", {}))],
	["Output that grows, searched", () => {
		const outputNode = el("output-view");
		const buildOutput = new OutputView(outputNode, { label: "Build", findLabel: "Find in the output", buttons: [buttonNode("stop", "stop", { look: "command" })] });
		buildOutput.isRunning = true;
		buildOutput.show(Array.from({ length: 30 }, (emptySlot, lineIndex) => `Step ${lineIndex + 8} of 37 ${lineIndex % 9 === 5 ? "failed" : "is done"}`), 8);
		const findNode = outputNode.querySelector("input");
		findNode.value = "failed";
		findNode.dispatchEvent(new InputEvent("input"));
		findNode.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
		return screenNode("", outputNode);
	}],
	["What was said, and a line to write in", () => {
		const talkNode = el("talk-view");
		new TalkView(talkNode, { label: "House", onSend: () => Promise.reject(new Error("No connection")) }).show([{ id: 1, writer: "Ann", moment: "2026-12-29T10:00:00Z", text: "Is the lamp of the hall on?" }, { id: 2, writer: "Bob", moment: "2026-12-29T10:01:00Z", text: "It is. I left it on for the guests, who come late.", isOwn: true }]);
		return screenNode("", talkNode);
	}],
	["Commands: plain, main, chosen, harmful, refused", () => screenNode("", el("view-commands", null, buttonNode("add"), Object.assign(buttonNode("ok"), { className: "button-ok main" }), buttonNode("copy", null, { look: "command", isPressed: true }), Object.assign(buttonNode("remove"), { className: "button-remove danger" }), Object.assign(buttonNode("retry"), { ariaDisabled: "true" })))],
	...[undefined, "info", "success", "alert", "error", "danger"].map((boxKind) => [`A box: ${boxKind ?? "plain"}`, () => boxNode(boxKind)]),
	["Fields in a box", () => el("modal-screen", null, el("modal-head", null, el("header-body", null, "Fields")), el("modal-body", null, fieldNode("Name", el("input", { type: "text", value: "Hall" })), fieldNode("Kind", el("select", null, el("option", null, "Lamp"))), fieldNode("Wrong", el("input", { type: "text", "aria-invalid": "true" }))))],
	["The search field in a head", () => el("screen", null, el("screen-head", null, el("header-body", null, el("search-field", { "data-i": "search" }, el("input", { type: "search", value: "hall" })))), el("screen-body"))],
	["The head of a list, and the strip of lists", () => screenNode("", el("index-menu", null, buttonNode("show-more", null, { isPressed: true }), buttonNode("open")), el("index-header", null, "In the house"), el("index-list", null, tileNode("Hall")))],
	["A thin bar that scrolls", () => screenNode("", el("div", { class: "-ui-scrollable", style: { "block-size": "9rem" } }, Array.from({ length: 20 }, (emptySlot, lineIndex) => el("p", null, `Line ${lineIndex + 1}`))))],
	["Fields that are typed in groups and in parts", () => {
		const typedForm = new Form({ id: "typed", fields: [
			{ name: "licence", kind: "text", label: "Licence", value: "AB12CD34", format: { groups: [4], separator: "-", isUpper: true } }, { name: "code", kind: "passcode", label: "Code" }, { name: "call", kind: "phone", label: "Call", isGrouped: true, value: "+37255512345" },
			{ name: "stay", kind: "span", label: "Stay", value: { from: "2026-05-04", to: "2026-05-02" } }, { name: "since", kind: "month", label: "Since", value: "2026-05" },
			{ name: "wait", kind: "period", isTyped: true, label: "Wait", value: 5400 }, { name: "price", kind: "money", label: "Price", currencies: ["NZD", "EUR"], value: { amount: 12.5, currency: "EUR" } },
			{ name: "part", kind: "percent", label: "Part", value: 12.5 }, { name: "network", kind: "network", label: "Network", value: "192.0.2.0/24" }] }, { send: async () => {} });
		typedForm.submit("confirm");
		return screenNode("", typedForm.node);
	}],
	["The ways of a sign-in, in each state", () => {
		const waysNode = document.createElement("view-commands");
		showWays(waysNode, [{ id: "key", name: "Key of this browser" }, { id: "house", name: "The house", state: "waiting" }, { id: "street", name: "The street", state: "unready" }, { id: "town", name: "The town", state: "refused", reason: "It did not answer" }]);
		return screenNode("", waysNode);
	}],
	["A small line over time in a panel", () => screenNode("", panelNode({ id: "light", title: "Hours of light", moment: new Date(Date.now() - 60000).toISOString() }, blockNode({ kind: "line", label: "Hours of light", measure: { kind: "number", unit: "h" },
		points: Array.from({ length: 21 }, (emptySlot, dayIndex) => ({ moment: `2026-05-${String(dayIndex + 1).padStart(2, "0")}`, value: dayIndex === 8 || dayIndex === 10 ? null : 4 + dayIndex * 5 % 7 })) }, "line", {})))],
	["Two texts compared", () => screenNode("", blockNode({ kind: "compare", title: "What the plan changes", beforeName: "Running now", afterName: "Planned", around: 2,
		before: ["name: lamp-service", "place: hall", "ports:", "  - 443", "  - 80", "lamps: 4", "scenes:", "  evening: warm", "  morning: bright", "  night: off", "log: short", "retry: 3"].join("\n"),
		after: ["name: lamp-service", "place: hall", "ports:", "  - 8443", "lamps: 4", "scenes:", "  evening: warm", "  morning: bright", "  night: off", "log: short", "retry: 5", "owner: the house of the northern garden"].join("\n") }, 0, {}))],
	["Bars by day, stacked by a second choice", () => screenNode("", blockNode({ kind: "day-bars", label: "Hours of light", measure: { kind: "number", unit: "h" },
		groupings: [{ name: "room", label: "By room" }, { name: "keeper", label: "By keeper" }],
		rows: Array.from({ length: 84 }, (emptySlot, rowIndex) => ({ day: `2026-05-${String(1 + Math.floor(rowIndex / 4)).padStart(2, "0")}`, room: ["Hall", "Yard", "Roof", "Gate"][rowIndex % 4], keeper: ["Ada", "Bo", "Cy"][rowIndex % 3], value: rowIndex % 28 > 23 ? 0 : 1 + rowIndex * 7 % 5 })) }, "bars", {}))],
	["A week to read and to set, and a flag with its end", () => {
		const weekHours = [1, 2, 3, 4, 5].map((dayNumber) => ({ day: dayNumber, from: "08:00", to: "17:30" })).concat({ day: 6, from: "22:00", to: "06:00" });
		return screenNode("", valueNode(weekHours, { kind: "week" }), new Form({ id: "week", fields: [{ name: "isQuiet", kind: "flag", hasEnd: true, label: "Quiet", value: { until: "2100-01-01T10:00:00.000Z" } }, { name: "hours", kind: "week", label: "Hours", value: weekHours.slice(0, 2) }] }, { send: async () => {} }).node);
	}],
	["Settings with their source, and one that was changed", () => screenNode("", blockNode({ kind: "settings", items: [
		{ name: "hours", label: "Hours of light", kind: "number", unit: "h", value: 8, default: 6, source: "This house", hint: "In winter more", menu: [{ name: "reset", isReset: true }] },
		{ name: "way", label: "Way", value: "By day", default: "By day", source: "The street", menu: [{ name: "reset", isReset: true }] }, { name: "key", label: "Key of the gate", kind: "secret", value: true }, { name: "word", label: "Word of the gate", kind: "secret", value: false }
	] }, "settings", { itemNode: ({ name }) => buttonNode(name, null, { look: "command" }) }))],
	["The card of one person, with facts and lists", () => screenNode("", blockNode({ kind: "card", item: { icon: "info", name: "Ada", lines: ["Keeper of the hall"], state: "ready" }, menu: [{ name: "add" }, { name: "remove" }],
		fields: [["Room", "12"], ["Since", { time: 1767000000 }]], pages: [{ name: "Lamps", block: { kind: "list", items: ["Hall", "Yard"] } }, { name: "Notes", block: { kind: "text", text: "None" } }] }, "card", { itemNode: ({ name }) => buttonNode(name, null, { look: "command" }) }))],
	["Sections that fold, with what is done of the total", () => {
		const listNode = el("section-list");
		new SectionList(listNode, { closedIds: new Set(["later"]), build: ({ name, progress }) => itemNode({ icon: "to-do", name, progress, command: "open" }) }).show([
			{ id: "now", name: "This week", count: 2, progress: { done: 1, total: 2 }, items: [{ id: "a", name: "Lamps of the hall", progress: { done: 3, total: 4 } }, { id: "b", name: "The gate", progress: { done: 0, total: 6 } }] },
			{ id: "later", name: "Later", count: 5, progress: { done: 0, total: 5 }, items: [] }]);
		return screenNode("", listNode);
	}],
	["Problems, each with its cause and the next act", () => screenNode("", el("index-list", null,
		problemNode({ level: "error", name: "The hall is dark", cause: "The fuse is out since the morning", next: "Put in a new fuse", moment: "2026-12-29T10:00:00Z", command: "open" }, buttonNode("retry", "retry", { look: "command" })),
		problemNode({ level: "warn", name: "The gate answers late", cause: "Its battery is low" }), problemNode({ level: "info", name: "New lamps are there" })))],
	["Panels of a board, arranged by a person", () => {
		const boardNode = el("panel-board"), panelBoard = new PanelBoard(boardNode, { arrangement: { hidden: ["gate"] }, drawContent: ({ block: blockData }) => blockData && blockNode(blockData, "panel", {}) });
		panelBoard.show([
			{ id: "lamps", title: "Lamps", moment: new Date(Date.now() - 240000).toISOString(), command: "open", block: { kind: "figures", items: [{ name: "On", value: 12 }, { name: "Off", value: 3 }] } },
			{ id: "power", title: "Power by room", state: "old", reason: "Read again at night", moment: new Date(Date.now() - 90000000).toISOString(), block: { kind: "chart", items: [{ name: "Hall", value: 4 }, { name: "Yard", value: 9 }] } },
			{ id: "doors", title: "Doors", state: "failed", reason: "The gate does not answer" }, { id: "heat", title: "Heat", state: "loading" }, { id: "mail", title: "Mail", state: "empty" }, { id: "gate", title: "Gate" }
		]);
		panelBoard.isArranging = true;
		return screenNode("", boardNode);
	}],
	["A table of records, with two picked and one marked", () => {
		const hostNode = el("div", { style: { padding: "1em" } }), recordTable = new RecordTable(hostNode, {
			label: "Lamp log", hasNumbers: true, order: { by: "at", isDown: true }, readPage: () => new Promise(() => {}), menuNode: () => buttonNode("menu"), actNodes: () => [buttonNode("remove", "remove", { look: "command" })],
			columns: [{ name: "at", kind: "day", label: "Day", canSort: true }, { name: "who", label: "Who", icon: "person", canSort: true, canFilter: true }, { name: "state", kind: "choice", label: "State", options: [{ id: "on", name: "Lit" }, { id: "off", name: "Dark" }], canFilter: true }, { name: "hours", kind: "number", label: "Hours", group: "Light", canSort: true }, { name: "week", kind: "line", label: "By day", group: "Light", measure: { kind: "number" }, canSort: true }, { name: "light", kind: "command", label: "Light it", actNode: ({ cells }) => cells.state === "off" && el("button", { type: "button" }, "Light it") }]
		});
		recordTable.show([["a", "2026-05-06", "Bert", "on", 4, [1, 3, 2, 6, 5, 8, 4]], ["b", "2026-05-05", "Ada", "off", 12.5, [9, 7, null, null, 4, 10, 12.5]], ["c", "2026-05-04", "Zoe", "on", 9, [9]], ["d", "2026-05-03", "Eve", "off", 7, []]].map(([rowId, dayText, personName, stateId, hourCount, dayAmounts]) => ({ id: rowId, cells: { at: dayText, who: personName, state: stateId, hours: hourCount, week: dayAmounts.map((dayAmount, dayIndex) => ({ moment: `2026-05-0${dayIndex + 1}`, value: dayAmount })) }, isMarked: rowId === "c", command: "open" })), { hasMore: true, total: 340 });
		[...hostNode.querySelectorAll(".row-pick > input")].slice(0, 2).forEach((pickBox) => { pickBox.checked = true; pickBox.dispatchEvent(new Event("change")); });
		return screenNode("", hostNode);
	}],
	["A planning board, with one move refused", () => {
		const hostNode = el("div", { style: { padding: "1em" } }), stageBoard = new StageBoard(hostNode, {
			label: "Lamps", stages: [{ id: "new", name: "New" }, { id: "wired", name: "Wired" }, { id: "lit", name: "Lit" }], moveCard: () => Promise.reject(new Error("No wire is left")), menuNode: () => buttonNode("menu")
		});
		stageBoard.show([{ id: "a", stage: "new", name: "Hall lamp", lines: ["Ada, until Friday"], command: "open" }, { id: "b", stage: "new", name: "Gate lamp", state: "ask", command: "open" }, { id: "c", stage: "wired", name: "Yard lamp", command: "open" }]);
		hostNode.querySelector("stage-card").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", shiftKey: true, bubbles: true }));
		return screenNode("", hostNode);
	}],
	["Before the script runs", () => stateNode("loading", "connect")],
	["Connecting", () => stateNode("connecting", "connect")],
	["Offline", () => stateNode("offline", "offline")],
	["Error", () => stateNode("error", "warn")],
	["Unknown", () => stateNode("unknown", "question")],
	["Obsolete", () => stateNode("obsolete", "retry")],
	["Two ways to sign in, and the button of a provider", () => screenNode("", el("view-commands", null, buttonNode("sign-in")), el("or-line", null, el("b")), el("view-commands", null, el("button", { class: "provider", "data-i": "key", "aria-disabled": "true" }, "Not ready"), el("button", { class: "provider", "data-i": "key" }, "Ready")))],
	["The page of another address, still awaited", () => screenNode("", el("view-frame", { "data-i": "connect", "aria-busy": "true" }, el("iframe", { title: "sample" })))]
];

const [styleChoice, schemeChoice] = ["styleChoice", "schemeChoice"].map((choiceId) => document.getElementById(choiceId));
styleChoice.append(...(await (await fetch("../../styles/styles.list")).text()).trim().split("\n").map((listLine) => el("option", null, listLine.split(" ")[0])));
styleChoice.addEventListener("change", () => { document.getElementById("look").setAttribute("href", `../../src/mlt261-styles/mlt-style-${styleChoice.value}.css`); });
schemeChoice.addEventListener("change", () => { document.documentElement.style.colorScheme = schemeChoice.value; });
document.documentElement.style.colorScheme = "light";
document.querySelector("main").append(...SAMPLES.map(([sampleName, drawSample]) => el("figure", null, el("figcaption", null, sampleName), el("plane", null, drawSample()))));
