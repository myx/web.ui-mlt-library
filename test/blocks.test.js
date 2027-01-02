// Runs in blocks.html. A test passes when its function returns, and fails when it throws.

import { addCommands, el, entryButton, itemNode, stepNode, syncList, toolItemReader, valueNode, ZOOM_NAMES, zoomOf } from "../src/mlt261/index.js";

const { addBlockKinds, blockNode, readerDocument, showPart, updateBlock } = await import(
	`${new URLSearchParams(location.search).get("library") || "../src/mlt261-blocks"}/index.js`
);

const testReport = document.getElementById("testReport");
const testStage = document.getElementById("testStage");
let failedCount = 0;

function assertEqual(actualValue, expectedValue, checkedMatter) {
	const [actualText, expectedText] = [JSON.stringify(actualValue), JSON.stringify(expectedValue)];
	if (actualText !== expectedText) {
		throw new Error(`${checkedMatter}: expected ${expectedText}, got ${actualText}`);
	}
}

const testTools = {
	itemNode: (menuItem, itemPath) => el("button", { "data-path": itemPath }, menuItem.name),
	menuNode: (rowPath) => el("button", { "data-row": rowPath }, "menu"),
	formNode: (blockData, blockIndex) => el("form", { "data-path": blockIndex }, blockData.command)
};
function drawBlock(blockData, blockTools = testTools) {
	const drawnNode = blockNode(blockData, 4, blockTools);
	testStage.append(drawnNode);
	return drawnNode;
}
const textsOf = (drawnNode, cssSelector) => [...drawnNode.querySelectorAll(cssSelector)].map((foundNode) => foundNode.textContent);
/** The markup a text of Markdown gives, inside its block, with its code outside the copy button around it. */
const markupOf = (markdownText) => {
	const drawnNode = drawBlock({ kind: "markdown", text: markdownText });
	drawnNode.querySelectorAll("value-copy").forEach((copyNode) => copyNode.replaceWith(copyNode.firstElementChild));
	return drawnNode.innerHTML;
};

const testCases = {
	"an item of a tool with `isMore` stands behind More in the bar, and one that nobody declared stands nowhere"() {
		const readItem = toolItemReader([{ id: "rename", words: { en: "Rename" } }, { id: "remove", words: { en: "Take away" } }]), blockTools = { itemNode: (toolItem, itemPath) => { const itemEntry = readItem(toolItem); return itemEntry && entryButton({ ...itemEntry, id: "tool-item", argument: itemPath }); } };
		const barNode = testStage.appendChild(blockNode({ kind: "record", fields: [["Lamps", 4]], commands: [{ button: "rename" }, { button: "burn" }, { button: "remove", isMore: true }] }, "0", blockTools)).querySelector("block-items");
		assertEqual([textsOf(barNode, ":scope > button"), textsOf(barNode, "details button"), barNode.querySelectorAll("button").length, barNode.querySelector("details button").dataset.arg], [["Rename"], ["Take away"], 2, "0/commands/2"], "where each stands, by its place in the answer");
	},

	"a refused button in the bar of a block has its reason under its word, which stays on one line, and takes no press"() {
		const drawnBlock = testStage.appendChild(blockNode({ kind: "record", fields: [["Lamps", 4]], commands: ["Rename", "Take away"] }, "0", { itemNode: (buttonLabel, itemPath) => entryButton({ id: "tool-item", icon: "remove", label: buttonLabel, argument: itemPath, refusal: buttonLabel === "Take away" && "Others use it" }) }));
		const [freeButton, refusedButton] = drawnBlock.querySelectorAll("block-items > button"), [freeLabel, refusedLabel, reasonBox] = [freeButton.querySelector("menu-label"), refusedButton.querySelector("menu-label"), refusedButton.querySelector("menu-refusal")].map((partNode) => partNode.getBoundingClientRect());
		assertEqual([Math.round(refusedLabel.height) === Math.round(freeLabel.height), reasonBox.top >= refusedLabel.bottom - 1, getComputedStyle(refusedButton).pointerEvents, getComputedStyle(freeButton).pointerEvents], [true, true, "none", "auto"], "one line, the reason below, no press");
		const reasonWords = document.createRange();
		reasonWords.selectNodeContents(refusedButton.querySelector("menu-refusal"));
		assertEqual(Math.abs(reasonWords.getBoundingClientRect().left - reasonBox.left) < 2, true, "the reason starts at the edge");
	},

	"the buttons of a block that changes in place have the words of the language the page has now, and are kept while it stays"() {
		const wordTools = { ...testTools, itemNode: ({ words: buttonWords }) => el("button", null, buttonWords[document.documentElement.lang]) }, blockData = { kind: "figures", items: [{ id: "a", name: "Power", value: 4, menu: [{ words: { en: "Switch", de: "Schalten" } }] }] };
		const drawnBlock = testStage.appendChild(blockNode(blockData, "0", wordTools)), firstButton = drawnBlock.querySelector("button");
		try {
			updateBlock(drawnBlock, blockData, "0", wordTools);
			assertEqual(drawnBlock.querySelector("button") === firstButton, true, "the same button in the same language");
			document.documentElement.lang = "de";
			updateBlock(drawnBlock, blockData, "0", wordTools);
			const germanButton = drawnBlock.querySelector("button");
			assertEqual(textsOf(drawnBlock, "button"), ["Schalten"], "in another language");
			updateBlock(drawnBlock, blockData, "0", wordTools);
			assertEqual(drawnBlock.querySelector("button") === germanButton, true, "and it is kept from then on");
		} finally {
			document.documentElement.lang = "en";
		}
	},

	"a block instance updates itself in place and keeps its listener"() {
		const drawnBlock = testStage.appendChild(blockNode({ kind: "text", text: "first" }, "account", testTools));
		let heardCount = 0;
		drawnBlock.addEventListener("mlt:command", () => { heardCount += 1; });
		drawnBlock.mltUpdate({ kind: "text", text: "second" });
		assertEqual([drawnBlock.querySelector("p").textContent, heardCount], ["second", 0], "the same block with its new text");
		drawnBlock.dispatchEvent(new CustomEvent("mlt:command", { detail: { command: "account-refresh" } }));
		assertEqual(heardCount, 1, "the listener stays on the instance");
	},

	"a table exposes its cells as containers that accept any component"() {
		const tableBlock = drawBlock({ kind: "table", columns: [{ name: "a", label: "A" }, { name: "b", label: "B" }], rows: [["a0", "b0"], ["a1", "b1"]] });
		const cellContainer = tableBlock.cell(0, 1);
		assertEqual(typeof cellContainer?.setContent, "function", "a container for the cell");
		cellContainer.setContent(blockNode({ kind: "text", text: "in the cell" }, "cell", testTools));
		assertEqual(textsOf(tableBlock, "tbody tr:first-child td[data-column]"), ["a0", "in the cell"], "the cell takes the component");
		const innerBlock = blockNode({ kind: "table", columns: [{ name: "c", label: "C" }], rows: [["nested"]] }, "inner", testTools);
		cellContainer.setContent(innerBlock);
		innerBlock.cell(0, 0).setContent(blockNode({ kind: "text", text: "deep" }, "deep", testTools));
		assertEqual(textsOf(innerBlock, "tbody td[data-column]"), ["deep"], "a table in a table cell gives its own cell containers");
	},

	"a block carries its zoom, and what stands inside inherits it"() {
		const outerBlock = drawBlock({ kind: "text", text: "outer", zoom: "compact" });
		const innerBlock = outerBlock.appendChild(blockNode({ kind: "text", text: "inner" }, "inner", testTools));
		assertEqual([outerBlock.dataset.zoom, zoomOf(outerBlock)], ["compact", "compact"], "the block's own zoom");
		assertEqual(zoomOf(innerBlock.querySelector("p")), "compact", "the zoom it inherits");
		innerBlock.dataset.zoom = "row";
		assertEqual(zoomOf(innerBlock.querySelector("p")), "row", "a closer zoom of its own");
		assertEqual(zoomOf(document.body), "window", "the default zoom");
	},

	"an application drawing keeps its data at every zoom at the root and in a nested table cell"() {
		const zoomDrawings = { byKind: { "test-zoom": (blockData) => el("p", null, blockData.value) } };
		for (const zoomName of ZOOM_NAMES) {
			const blockTools = { ...testTools, drawings: zoomDrawings };
			const rootBlock = drawBlock({ kind: "test-zoom", value: "account", zoom: zoomName }, blockTools);
			assertEqual([textsOf(rootBlock, "p"), zoomOf(rootBlock.querySelector("p"))], [["account"], zoomName], `the root at ${zoomName}`);
			const tableBlock = drawBlock({ kind: "table", columns: ["Data"], rows: [["base"]], zoom: zoomName });
			const cellBlock = blockNode({ kind: "test-zoom", value: "account" }, "cell", blockTools);
			tableBlock.cell(0, 0).setContent(cellBlock);
			assertEqual([textsOf(tableBlock, "tbody td p"), zoomOf(cellBlock.querySelector("p"))], [["account"], zoomName], `the nested cell at ${zoomName}`);
		}
	},

	"a block that changes in place has its numbers and times in the language the page has now, also with the same data"() {
		const tenDays = Array.from({ length: 10 }, (emptySlot, dayIndex) => `2026-05-${String(dayIndex + 1).padStart(2, "0")}`), bigMeasure = { kind: "number", digits: 1 }, bigFigures = tenDays.map((dayText, dayIndex) => 1234567.5 + dayIndex);
		const textsWithin = (blockNodes) => [...blockNodes.querySelectorAll("*")].flatMap((partNode) => [partNode.getAttribute("aria-label"), partNode.title, partNode.getAttribute("aria-valuetext"), ...[...partNode.childNodes].filter(({ nodeType }) => nodeType === Node.TEXT_NODE).map(({ data }) => data)]).filter(Boolean).join("|");
		const staleKinds = [], blockList = [
			{ kind: "figures", items: [{ id: "a", name: "Power", value: 1234567.5, countedAt: "2026-05-04T11:00:00Z", compareWith: { name: "Before", value: 1000000.5 } }] },
			{ kind: "gauges", measure: bigMeasure, items: [{ id: "a", name: "Power", value: 1234567.5, limit: 2345678.5, warnFrom: 2000000.5, badFrom: 2200000.5 }] },
			{ kind: "parts", measure: bigMeasure, whole: 2345678.5, parts: [{ id: "a", name: "Hall", value: 1234567.5 }] },
			{ kind: "ranked", measure: bigMeasure, items: [{ id: "a", name: "Hall", value: 1234567.5 }] },
			{ kind: "state-bands", label: "Hosts", eachLasts: "day", moments: tenDays, items: [{ id: "a", name: "north", changes: [{ at: "2026-05-02", state: "done" }] }] },
			{ kind: "heat-calendar", label: "Lamps", measure: bigMeasure, moments: tenDays, values: bigFigures },
			{ kind: "day-strip", label: "Today", from: "2026-05-04T00:00:00Z", until: "2026-05-05T00:00:00Z", items: [{ id: "a", name: "Night lamps", at: "2026-05-04T15:00:00Z", state: "done" }] },
			{ kind: "day-bars", label: "Power", measure: bigMeasure, groupings: [{ name: "room", label: "By room" }], rows: [{ day: "2026-05-04", room: "Hall", value: 1234567.5 }] },
			{ kind: "chart", label: "Power", measure: { ...bigMeasure, addsUp: "always" }, eachLasts: "day", moments: tenDays, sources: [{ id: "hall", name: "Hall", values: bigFigures }] }
		];
		try {
			for (const blockData of blockList) {
				document.documentElement.lang = "en";
				const drawnBlock = testStage.appendChild(drawBlock(blockData)), englishTexts = textsWithin(drawnBlock);
				document.documentElement.lang = "ru";
				updateBlock(drawnBlock, blockData, "0", testTools);
				const russianTexts = textsWithin(testStage.appendChild(drawBlock(blockData)));
				assertEqual(russianTexts === englishTexts, false, `${blockData.kind} says something of a language`);
				textsWithin(drawnBlock) === russianTexts || staleKinds.push([blockData.kind, textsWithin(drawnBlock).slice(0, 160), russianTexts.slice(0, 160)]);
			}
		} finally {
			document.documentElement.lang = "en";
		}
		assertEqual(staleKinds, [], "those that stay in the old one");
	},

	"a block carries its kind and its title"() {
		const drawnNode = drawBlock({ kind: "text", title: "Lamps", text: "Two" });
		assertEqual([drawnNode.localName, drawnNode.dataset.kind, textsOf(drawnNode, "h2"), textsOf(drawnNode, "p")], ["view-block", "text", ["Lamps"], ["Two"]], "the block");
		assertEqual(textsOf(drawBlock({ kind: "text", text: "Two" }), "h2"), [], "no title");
	},

	"data is never markup, in any kind"() {
		const badText = "<img src=x onerror=alert(1)>";
		for (const blockData of [
			{ kind: "text", title: badText, text: badText }, { kind: "message", text: badText }, { kind: "record", fields: [[badText, badText]] }, { kind: "compare", before: badText, after: `${badText} 2`, beforeName: badText, afterName: badText },
			{ kind: "table", columns: [badText], rows: [[badText]] }, { kind: "figures", items: [{ name: badText, value: badText, note: badText }] },
			{ kind: "chart", items: [{ name: badText, value: 1, label: badText }] }, { kind: "markdown", text: `${badText}\n\n# ${badText}\n\n- ${badText}\n\n> ${badText}\n\n\`\`\`\n${badText}\n\`\`\`` }]) {
			const drawnNode = drawBlock(blockData);
			assertEqual([drawnNode.querySelectorAll("img").length, drawnNode.textContent.includes(badText)], [0, true], blockData.kind);
		}
	},

	"a value may be an element of the application, wherever a value stands, and a secret stays unsaid"() {
		const lampNode = () => el("em", null, "Hall"), lampField = { name: "lamp", label: "Lamp" };
		const drawnBlocks = [
			{ kind: "record", fields: [["Lamp", lampNode()]] }, { kind: "record", fields: [{ ...lampField, value: lampNode() }] }, { kind: "record", fields: [{ ...lampField, kind: "string" }], values: { lamp: lampNode() } },
			{ kind: "table", columns: [lampField], rows: [[lampNode()]] }, { kind: "list", items: [lampNode()] }, { kind: "value", value: lampNode() }
		].map((blockData) => drawBlock(blockData));
		assertEqual(drawnBlocks.map((drawnNode) => drawnNode.querySelector(":is(dd, td, li, block-value) > em")?.textContent), Array(6).fill("Hall"), "the element itself");
		const secretNode = drawBlock({ kind: "record", fields: [{ ...lampField, kind: "secret", value: lampNode() }] });
		assertEqual([secretNode.querySelectorAll("em").length, secretNode.querySelectorAll(".secret-there").length], [0, 1], "a secret");
	},

	"a text and a message keep their level and their lines"() {
		const textNode = drawBlock({ kind: "text", level: "warn", text: "one\ntwo" }).querySelector("p"), messageNode = drawBlock({ kind: "message", level: "error", text: "Off" }).querySelector("p");
		assertEqual([textNode.dataset.level, textNode.innerText, textNode.getAttribute("role")], ["warn", "one\ntwo", null], "the text");
		assertEqual([messageNode.dataset.level, messageNode.getAttribute("role")], ["error", "status"], "the message");
		const levelLooks = ["info", "done", "warn", "error", "danger"].map((levelName) => {
			const levelText = drawBlock({ kind: "text", level: levelName, text: "Hall" }).querySelector("p"), pictureStyle = getComputedStyle(levelText, "::before"), wordNode = levelText.querySelector("problem-level");
			return [levelText.dataset.i, pictureStyle.position, parseFloat(pictureStyle.width) > 9, getComputedStyle(wordNode, "::after").content, wordNode.getBoundingClientRect().width > 9].join(" ");
		});
		assertEqual(levelLooks, ['info absolute true "Note" false', 'check absolute true "Done" false', 'warn absolute true "Warning" false', 'error absolute true "Error" false', 'danger absolute true "Danger" true'], "a level has a picture and a word, never its colour alone");
		assertEqual([drawBlock({ kind: "text", level: "odd", text: "Hall" }).querySelector("p").outerHTML, drawBlock({ kind: "message", level: "error", icon: "lamp", text: "Off" }).querySelector("p").dataset.i], ["<p>Hall</p>", undefined], "no such level, and a message with a picture of its own");
	},

	"a record shows its fields in pairs"() {
		assertEqual(textsOf(drawBlock({ kind: "record", fields: [["Name", "Hall"], ["Lamps", 0], ["Note", null]] }), "dl > *"), ["Name", "Hall", "Lamps", "0", "Note", ""], "the pairs");
	},

	"an ae3 field keeps its title and reads its variant as the MLT field kind"() {
		const recordNode = drawBlock({ kind: "record", fields: [
			{ name: "valid", title: "Is Valid?", variant: "boolean" },
			{ name: "size", title: "Size", variant: "bytes" },
			{ name: "kind", title: "Kind of thing", type: "boolean" },
			{ name: "location", title: "Current Location", titleShort: "Where" }
		], values: { valid: true, size: 1500, kind: false } });
		assertEqual(textsOf(recordNode, "dt"), ["Is Valid?", "Size", "Kind of thing", "Where"], "the ae3 titles and short title");
		assertEqual(textsOf(recordNode, "dd"), ["", "1.5 kB", "", ""], "the variant and type kinds");
		assertEqual(recordNode.querySelectorAll("dd input:checked").length, 1, "the selected boolean");
	},

	"ae3 data-view and data-table returns draw through the MLT record and table blocks"() {
		const viewBlock = drawBlock({ layout: "data-view", attributes: { title: "License Check" }, fields: [
			{ name: "key", title: "License Key" },
			{ name: "valid", title: "Is Valid?", variant: "boolean" }
		], values: { key: "ABC", valid: true } });
		assertEqual([textsOf(viewBlock, "h2"), textsOf(viewBlock, "dt")], [["License Check"], ["License Key", "Is Valid?"]], "the view title and field titles");
		assertEqual(viewBlock.querySelectorAll("dd input:checked").length, 1, "the view value");
		const tableBlock = drawBlock({ layout: "data-table", columns: [
			{ id: "name", title: "Service Name" },
			{ id: "enabled", title: "Is Enabled?", type: "boolean", variant: "boolean" }
		], rows: [{ name: "lamps", enabled: true }] });
		assertEqual(textsOf(tableBlock, "th"), ["Service Name", "Is Enabled?"], "the table titles");
		assertEqual(tableBlock.querySelectorAll("td input:checked").length, 1, "the table value");
		const listBlock = drawBlock({ layout: "data-list", columns: [{ id: "host", title: "Host Name" }], rows: [{ host: "node-1" }] });
		assertEqual(textsOf(listBlock, "th"), ["Host Name"], "the data-list column");
		assertEqual(textsOf(listBlock, "tbody td"), ["node-1"], "the data-list row");
	},

	"an ae3 data-form return enters the form block with its fields and labels"() {
		let seenForm = null;
		const formTools = { ...testTools, formNode: (formData) => { seenForm = formData; return el("form"); } };
		const formBlock = drawBlock({ layout: "data-form", attributes: { title: "Reset NDMP Data" }, fields: [
			{ name: "operation", title: "Reset", type: "select", icon: "zoom", options: [{ value: "all", title: "All NDMP Data", titleShort: "All" }] },
			{ name: "license", title: "License", type: "string", value: "123" },
			{ name: "note", title: "Note", type: "text", value: "A note" },
			{ name: "back", title: "Back", type: "hidden", value: "home" }
		], submit: { icon: "cross", title: "Reset NDMP Data" } }, formTools);
		assertEqual([seenForm.kind, seenForm.title, textsOf(formBlock, "h2")], ["form", "Reset NDMP Data", ["Reset NDMP Data"]], "the form block and title");
		assertEqual(seenForm.fields.map((fieldData) => [fieldData.name, fieldData.label, fieldData.kind, fieldData.hidden]), [
			["operation", "Reset", "choice", undefined],
			["license", "License", "string", undefined],
			["note", "Note", "text", undefined],
			["back", "Back", "string", true]
		], "the field names, labels and kinds");
		assertEqual([seenForm.fields[0].options[0].id, seenForm.fields[0].options[0].name, seenForm.fields[0].options[0].titleShort], ["all", "All NDMP Data", "All"], "the option id, name and short name");
		assertEqual(seenForm.fields[0].options[0].icon, "zoom", "the field icon reaches its option");
		assertEqual(seenForm.submit.title, "Reset NDMP Data", "the submit label");
		assertEqual(seenForm.commands.map((command) => [command.name, command.label, command.icon]), [["Reset NDMP Data", "Reset NDMP Data", "cross"]], "the submit command");
	},

	"an ae3 select-view return draws its options as an MLT select block"() {
		const selectBlock = drawBlock({ layout: "select-view", attributes: { title: "Choose one" }, options: [
			{ title: "Upgrades", value: 1, icon: "info", layout: "data-form", fields: [{ name: "license", title: "License", type: "string" }] },
			{ title: "Settings", value: 2, layout: "data-form", fields: [{ name: "mode", title: "Mode", type: "select", options: [{ value: "a", title: "A" }] }] }
		] });
		assertEqual([textsOf(selectBlock, ":scope > h2"), textsOf(selectBlock, "summary"), selectBlock.querySelectorAll("form").length, selectBlock.querySelector("summary").dataset.icon], [["Choose one"], ["Upgrades", "Settings"], 2, "info"], "the select title, option names, icons and nested blocks");
	},

	"an ae3 view return draws its wrapped fields as an MLT record"() {
		const viewBlock = drawBlock({ layout: "view", fields: { field: [{ name: "state", title: "State" }, { name: "alias", title: "Alias" }] }, values: { state: "ready", alias: "abc" } });
		assertEqual([textsOf(viewBlock, "dt"), textsOf(viewBlock, "dd")], [["State", "Alias"], ["ready", "abc"]], "the wrapped fields and values");
		const inlineView = drawBlock({ layout: "view", fields: { field: [{ name: "alias", title: "Alias" }] }, alias: "abc" });
		assertEqual(textsOf(inlineView, "dd"), ["abc"], "a view with values at the top");
	},

	"an ae3 form layout draws its wrapped fields and submit commands"() {
		let seenForm = null;
		const formTools = { ...testTools, formNode: (formData) => { seenForm = formData; return el("form"); } };
		const formBlock = drawBlock({ layout: "form", attributes: { title: "Search" }, fields: {
			field: [{ name: "keyword", title: "Keyword" }, { name: "ui", title: "User", type: "hidden", value: true }],
			submit: [{ icon: "zoom", title: "Search..." }]
		} }, formTools);
		assertEqual([seenForm.kind, textsOf(formBlock, "h2")], ["form", ["Search"]], "the form block and title");
		assertEqual(seenForm.fields.map((fieldData) => [fieldData.name, fieldData.label, fieldData.kind, fieldData.hidden]), [
			["keyword", "Keyword", "string", undefined],
			["ui", "User", "string", true]
		], "the default field kind and hidden field");
		assertEqual(seenForm.commands.map((command) => [command.name, command.label, command.icon]), [["Search...", "Search...", "zoom"]], "the submit command");
	},

	"an ae3 formatted link or icon is drawn by valueNode"() {
		const linkBlock = valueNode({ layout: "formatted", variant: "link", href: "https://example.org/products", value: [
			{ layout: "formatted", variant: "icon", icon: "images" },
			" Product List"
		] });
		assertEqual([linkBlock.localName, linkBlock.getAttribute("href"), linkBlock.textContent, linkBlock.querySelector("value-icon")?.dataset.icon], ["a", "https://example.org/products", " Product List", "images"], "the link and its icon and text");
		const iconBlock = valueNode({ layout: "formatted", variant: "icon", icon: "zoom_in" });
		assertEqual([iconBlock.localName, iconBlock.dataset.icon], ["value-icon", "zoom_in"], "the icon value");
		const booleanBlock = valueNode({ layout: "formatted", variant: "boolean", value: true });
		assertEqual([booleanBlock.localName, booleanBlock.type, booleanBlock.checked], ["input", "checkbox", true], "the boolean value");
		const sequenceBlock = valueNode({ layout: "formatted", variant: "sequence", elementName: "span", sequence: { span: ["Jump to ", { layout: "formatted", variant: "icon", icon: "images" }, " list"] } });
		assertEqual([sequenceBlock.textContent, sequenceBlock.querySelector("value-icon")?.dataset.icon], ["Jump to  list", "images"], "the sequence and its nested icon");
		const xmlBlock = valueNode("<device/>", { layout: "formatted", variant: "xml-source-code" });
		assertEqual([xmlBlock.localName, xmlBlock.textContent], ["code", "<device/>"], "the xml source code value");
	},

	"an ae3 document-url field builds a link from its prefix and field"() {
		const documentLink = valueNode({ "ui-state": "mode=readState" }, { variant: "document-url", prefix: "https://example.org/read?", field: "ui-state" });
		assertEqual([documentLink.localName, documentLink.getAttribute("href"), documentLink.textContent], ["a", "https://example.org/read?mode=readState", "https://example.org/read?mode=readState"], "the document-url link");
		const formattedLink = valueNode({ layout: "formatted", variant: "document-url", prefix: "https://example.org/read?", field: "ui-state", value: { "ui-state": "mode=readState" } });
		assertEqual([formattedLink.localName, formattedLink.getAttribute("href")], ["a", "https://example.org/read?mode=readState"], "the formatted document-url link");
	},

	"an ae3 data-list dot column reads the whole row"() {
		const listBlock = drawBlock({ layout: "data-list", columns: [{ id: ".", title: "Service Status Report", variant: "document-url", prefix: "https://example.org/read?", field: "ui-state" }], rows: [{ "ui-state": "mode=readState" }] });
		assertEqual([textsOf(listBlock, "th"), listBlock.querySelector("a")?.getAttribute("href")], [["Service Status Report"], "https://example.org/read?mode=readState"], "the dot column and its document-url");
	},

	"an ae3 view field value draws its nested fields as a record"() {
		const outerRecord = drawBlock({ kind: "record", fields: [
			{ name: "info", title: "Info", variant: "view", fields: { field: [{ name: "state", title: "State" }] } }
		], values: { info: { state: "ready" } } });
		assertEqual([textsOf(outerRecord, ":scope > dl > dt"), textsOf(outerRecord, "dd dl > dt"), textsOf(outerRecord, "dd dl > dd")], [["Info"], ["State"], ["ready"]], "the nested view field");
	},

	"a formatted view value draws its fields as a record"() {
		const formattedView = drawBlock({ kind: "value", value: { layout: "formatted", variant: "view", fields: { field: [{ name: "state", title: "State" }] }, value: { state: "ready" } } });
		assertEqual([textsOf(formattedView, "dt"), textsOf(formattedView, "dd")], [["State"], ["ready"]], "the formatted view record");
	},

	"an ae3 layout prefix section is drawn before its main content"() {
		const composedView = drawBlock({ layout: "data-view", attributes: { title: "Check" }, fields: [{ name: "state", title: "State" }], values: { state: "ready" }, prefix: { layout: "data-view", attributes: { title: "Query Parameters" }, fields: [{ name: "license", title: "License" }], values: {} } });
		assertEqual([textsOf(composedView, "dt"), textsOf(composedView, "h2")], [["License", "State"], ["Query Parameters", "Check"]], "the prefix then the main view");
	},

	"formatted rows and list values with fields draw as tables"() {
		const formattedRows = drawBlock({ kind: "value", value: { layout: "formatted", variant: "rows", fields: [{ name: "port", title: "Port" }], value: [{ port: 80 }] } });
		assertEqual(textsOf(formattedRows, "th"), ["Port"], "the formatted rows table");
		const formattedList = drawBlock({ kind: "value", value: { layout: "formatted", variant: "list", columns: [{ id: "name", title: "Name" }], value: [{ name: "lamp" }] } });
		assertEqual(textsOf(formattedList, "th"), ["Name"], "the formatted list table");
	},

	"an ae3 list field with columns draws rows as an MLT table"() {
		const servicesBlock = drawBlock({ kind: "record", fields: [
			{ name: "services", title: "Services", variant: "list", columns: [{ id: "id", title: "Service" }, { id: "available", title: "Available?", variant: "boolean" }] }
		], values: { services: [{ id: "x", available: true }] } });
		assertEqual([textsOf(servicesBlock, "th"), textsOf(servicesBlock, "tbody td")], [["Service", "Available?"], ["x", ""]], "the list field table");
	},

	"an ae3 rows field with fields draws as an MLT table"() {
		const portsBlock = drawBlock({ kind: "record", fields: [
			{ name: "ports", title: "Ports", variant: "rows", fields: [{ name: "port", title: "Port" }, { name: "open", title: "Open", variant: "boolean" }] }
		], values: { ports: [{ port: 80, open: true }] } });
		assertEqual([textsOf(portsBlock, "th"), textsOf(portsBlock, "tbody td")], [["Port", "Open"], ["80", ""]], "the rows field table");
	},

	"a reader block keeps its content and omits its commands and help control"() {
		const readerBlock = drawBlock({ kind: "text", title: "Lamp", text: "On", commands: [{ name: "Off" }], help: "Read the lamp." }, { ...testTools, isReader: true });
		assertEqual([textsOf(readerBlock, "p"), readerBlock.querySelectorAll("button").length, readerBlock.querySelector("view-commands")], [["On"], 0, null], "the reader content and no controls");
		const liveBlock = drawBlock({ kind: "text", title: "Lamp", text: "On", commands: [{ name: "Off" }], help: "Read the lamp." });
		assertEqual(liveBlock.querySelectorAll("button").length, 2, "the live help and command controls");
	},

	"a reader form becomes a record of its field values without a form control"() {
		const readerForm = drawBlock({ kind: "form", fields: [
			{ name: "name", label: "Name", kind: "string", value: "Ada" },
			{ name: "lit", label: "Lit", kind: "flag", value: true }
		], commands: ["save"] }, { ...testTools, isReader: true, formNode: () => { throw new Error("reader draws no form control"); } });
		assertEqual([textsOf(readerForm, "dt"), readerForm.querySelector("form"), readerForm.querySelector("view-commands")], [["Name", "Lit"], null, null], "the read-only field record");
	},

	"a reader omits a menu block entirely"() {
		assertEqual(blockNode({ kind: "menu", title: "Commands", items: [{ name: "Off" }] }, "menu", { ...testTools, isReader: true }), null, "the menu is control only");
	},

	"a reader tabs block shows all page content without tab controls"() {
		const readerTabs = drawBlock({ kind: "tabs", pages: [{ name: "One", block: { kind: "text", text: "1" } }, { name: "Two", block: { kind: "text", text: "2" } }] }, { ...testTools, isReader: true });
		assertEqual([textsOf(readerTabs, "p"), readerTabs.querySelectorAll("button").length], [["1", "2"], 0], "all pages without tabs");
	},

	"a reader select block shows all option content without details controls"() {
		const readerSelect = drawBlock({ kind: "select", options: [{ name: "One", block: { kind: "text", text: "1" } }, { name: "Two", block: { kind: "text", text: "2" } }] }, { ...testTools, isReader: true });
		assertEqual([textsOf(readerSelect, "p"), readerSelect.querySelectorAll("details, summary, button").length], [["1", "2"], 0], "all options without details controls");
	},

	"a reader table omits its row menus and other itemsNode controls"() {
		const tableData = { kind: "table", columns: ["A"], rows: [{ cells: ["x"], menu: [{ name: "Open" }] }] };
		const liveTable = drawBlock(tableData), readerTable = drawBlock(tableData, { ...testTools, isReader: true });
		assertEqual([liveTable.querySelectorAll("button").length > 0, readerTable.querySelectorAll("button").length], [true, 0], "only the live table has a row menu");
	},

	"a reader link keeps the link and omits its copy button"() {
		const readerLink = drawBlock({ kind: "link", address: "https://example.org/", name: "Example", hasCopy: true }, { ...testTools, isReader: true });
		assertEqual([textsOf(readerLink, "a"), readerLink.querySelector("button")], [["Example"], null], "the reader link without a copy control");
	},

	"one page tree draws live and as reader with a field, list, view, form and block"() {
		const pageData = { kind: "columns", blocks: [
			{ kind: "record", fields: [{ name: "name", label: "Name" }], values: { name: "Ada" } },
			{ kind: "list", items: ["Lamp", { kind: "text", text: "Two lamps" }] },
			{ layout: "data-view", attributes: { title: "View" }, fields: [{ name: "state", title: "State" }], values: { state: "ready" } },
			{ kind: "form", fields: [{ name: "note", label: "Note", kind: "string", value: "hi" }], commands: ["save"] },
			{ kind: "text", text: "a block" }
		] };
		const livePage = drawBlock(pageData), readerPage = drawBlock(pageData, { ...testTools, isReader: true });
		assertEqual([textsOf(readerPage, "dt"), textsOf(readerPage, "dd")], [["Name", "State", "Note"], ["Ada", "ready", "hi"]], "the reader fields and values");
		assertEqual([readerPage.querySelectorAll("button, form, view-commands").length, livePage.querySelectorAll("button, form, view-commands").length > 0], [0, true], "the reader keeps the content and omits controls");
	},

	"a columns block exposes its child array as containers and keeps them across updates"() {
		const columnsBlock = drawBlock({ kind: "columns", blocks: [{ kind: "text", text: "one" }, { kind: "text", text: "two" }] });
		columnsBlock.column(1).setContent(blockNode({ kind: "text", text: "changed" }, "changed", testTools));
		assertEqual([textsOf(columnsBlock, "p"), columnsBlock.column(5)], [["one", "changed"], null], "the second column container");
		columnsBlock.mltUpdate({ kind: "columns", blocks: [{ kind: "text", text: "new" }] });
		columnsBlock.column(0).setContent(blockNode({ kind: "text", text: "updated" }, "updated", testTools));
		assertEqual(textsOf(columnsBlock, "p"), ["updated"], "the containers follow a block update");
	},

	"a tabs block exposes its rendered pages as containers"() {
		const tabsBlock = drawBlock({ kind: "tabs", pages: [{ name: "One", block: { kind: "text", text: "1" } }, { name: "Two", block: { kind: "text", text: "2" } }] });
		tabsBlock.page(1).setContent(blockNode({ kind: "text", text: "two changed" }, "changed", testTools));
		assertEqual(textsOf(tabsBlock, "tab-page p"), ["1", "two changed"], "the second tab page container");
		tabsBlock.mltUpdate({ kind: "tabs", pages: [{ name: "New", block: { kind: "text", text: "new" } }] });
		tabsBlock.page(0).setContent(blockNode({ kind: "text", text: "updated" }, "updated", testTools));
		assertEqual(textsOf(tabsBlock, "tab-page p"), ["updated"], "the pages follow a block update");
	},

	"a select block exposes its option blocks as containers"() {
		const selectBlock = drawBlock({ kind: "select", options: [{ name: "One", block: { kind: "text", text: "1" } }, { name: "Two", block: { kind: "text", text: "2" } }] });
		selectBlock.option(1).setContent(blockNode({ kind: "text", text: "two changed" }, "changed", testTools));
		assertEqual(textsOf(selectBlock, "details > view-block p"), ["1", "two changed"], "the second option container");
		selectBlock.mltUpdate({ kind: "select", options: [{ name: "New", block: { kind: "text", text: "new" } }] });
		selectBlock.option(0).setContent(blockNode({ kind: "text", text: "updated" }, "updated", testTools));
		assertEqual(textsOf(selectBlock, "details > view-block p"), ["updated"], "the options follow a block update");
	},

	"a card block exposes its pages as containers"() {
		const cardBlock = drawBlock({ kind: "card", item: { name: "Ada" }, pages: [{ name: "One", block: { kind: "text", text: "1" } }, { name: "Two", block: { kind: "text", text: "2" } }] });
		cardBlock.page(1).setContent(blockNode({ kind: "text", text: "two changed" }, "changed", testTools));
		assertEqual(textsOf(cardBlock, "tab-page p"), ["1", "two changed"], "the second card page container");
		cardBlock.mltUpdate({ kind: "card", item: { name: "Ada" }, pages: [{ name: "New", block: { kind: "text", text: "new" } }] });
		cardBlock.page(0).setContent(blockNode({ kind: "text", text: "updated" }, "updated", testTools));
		assertEqual(textsOf(cardBlock, "tab-page p"), ["updated"], "the card pages follow a block update");
	},

	"a list block exposes its items as containers"() {
		const listBlock = drawBlock({ kind: "list", items: [{ kind: "text", text: "one" }, { kind: "text", text: "two" }] });
		listBlock.item(1).setContent(blockNode({ kind: "text", text: "two changed" }, "changed", testTools));
		assertEqual(textsOf(listBlock, "li > view-block p"), ["one", "two changed"], "the second list item container");
		listBlock.mltUpdate({ kind: "list", items: [{ kind: "text", text: "new" }] });
		listBlock.item(0).setContent(blockNode({ kind: "text", text: "updated" }, "updated", testTools));
		assertEqual(textsOf(listBlock, "li > view-block p"), ["updated"], "the items follow a block update");
	},

	"a record block exposes its field values as containers"() {
		const recordBlock = drawBlock({ kind: "record", fields: [{ name: "name", label: "Name" }, { name: "note", label: "Note" }], values: { name: "Ada", note: "first" } });
		recordBlock.field("note").setContent(blockNode({ kind: "text", text: "changed" }, "changed", testTools));
		assertEqual([textsOf(recordBlock, "dd"), recordBlock.field("missing")], [["Ada", "changed"], null], "the note field container");
		recordBlock.mltUpdate({ kind: "record", fields: [{ name: "name", label: "Name" }], values: { name: "Ada" } });
		recordBlock.field("name").setContent(blockNode({ kind: "text", text: "updated" }, "updated", testTools));
		assertEqual(textsOf(recordBlock, "dd"), ["updated"], "the field containers follow a block update");
	},

	"nested group fields are drawn by their own declarations"() {
		const fieldList = [{ name: "site", label: "Site", kind: "group", fields: [
			{ name: "name", label: "Name", kind: "string" },
			{ name: "address", label: "Address", kind: "group", fields: [
				{ name: "city", label: "City", kind: "string" },
				{ name: "size", label: "Size", kind: "number" }
			] }
		] }], shownValues = { site: { name: "Hall", address: { city: "Riga", size: 1500 } } };
		for (const drawnNode of [drawBlock({ kind: "record", fields: fieldList, values: shownValues }), drawBlock({ kind: "table", columns: fieldList, rows: [{ cells: shownValues }] })]) {
			const groupNode = drawnNode.querySelector("view-block view-block[data-kind=record]");
			assertEqual([textsOf(groupNode, "dt"), groupNode.textContent.includes("Riga"), groupNode.querySelectorAll("dl").length], [["Name", "Address", "City", "Size"], true, 2], "the group and its nested group");
		}
	},

	"a field declared once is drawn in a record and in a table"() {
		const fieldList = [{ name: "id", kind: "string", hidden: true }, { name: "size", label: "Size", kind: "bytes" }, { name: "lit", kind: "flag" }, { name: "place", label: "Place", kind: "choice", options: [{ id: "h", name: "Hall" }], value: "h" }];
		const recordNode = drawBlock({ kind: "record", fields: fieldList, values: { id: "7", size: 1500, lit: true } });
		assertEqual([textsOf(recordNode, "dt"), textsOf(recordNode, "dd"), recordNode.querySelectorAll("dd input:checked").length], [["Size", "lit", "Place"], ["1.5 kB", "", "Hall"], 1], "the record");
		const tableNode = drawBlock({ kind: "table", columns: fieldList, rows: [["7", 1500, true, "h"], { cells: { place: "h", size: 2000 } }] });
		assertEqual([textsOf(tableNode, "th"), textsOf(tableNode, "td")], [["Size", "lit", "Place"], ["1.5 kB", "", "Hall", "2 kB", "", "Hall"]], "the table, a row by place and one by name");
		assertEqual(textsOf(drawBlock({ kind: "table", columns: [{ label: "Size", kind: "bytes" }], rows: [[1500]] }), ":is(th, td)"), ["Size", "1.5 kB"], "a column with no name");
		assertEqual([...tableNode.querySelectorAll("tr:first-child > *")].slice(0, 5).map((cellNode) => [cellNode.dataset.kind, cellNode.dataset.column ?? null, getComputedStyle(cellNode).textAlign]), [["bytes", null, "end"], ["flag", null, "start"], ["choice", null, "start"], ["bytes", "Size", "end"], ["flag", "lit", "start"]], "sizes stand at the end");
	},

	"a record and a table write the new kinds, and an open flag with no answer in words"() {
		const fieldList = [{ name: "born", kind: "day" }, { name: "call", kind: "phone" }, { name: "weight", kind: "number", unit: "kg", digits: 1 }, { name: "seen", kind: "flag", isOpen: true }, { name: "tags", kind: "map" }];
		const shownValues = { born: "2026-03-01", call: "+1 555", weight: 2, seen: null, tags: { constructor: "c", kind: "text" } };
		const expectedTexts = [new Date(Date.UTC(2026, 2, 1)).toLocaleDateString("en", { dateStyle: "medium", timeZone: "UTC" }), "+1 555", "2.0 kg", "", "constructorckindtext"];
		for (const [drawnNode, cellSelector] of [[drawBlock({ kind: "record", fields: fieldList, values: shownValues }), "dd:not(dd dd)"], [drawBlock({ kind: "table", columns: fieldList, rows: [{ cells: shownValues }] }), "td"]]) {
			assertEqual(textsOf(drawnNode, cellSelector), expectedTexts, cellSelector);
			assertEqual([drawnNode.querySelector("input"), getComputedStyle(drawnNode.querySelector(".flag-unanswered"), "::after").content], [null, '"Not answered"'], "no empty box");
		}
	},

	"a record and a table write a person, a team, an icon, an image and code alike"() {
		const fieldList = [{ name: "owner", kind: "person" }, { name: "crew", kind: "team", options: [{ id: "g", name: "Night" }] }, { name: "mark", kind: "icon" }, { name: "photo", kind: "image" }, { name: "plan", kind: "image" }, { name: "run", kind: "code", language: "sh" }];
		const shownValues = { owner: { id: "a", name: "Ada" }, crew: "g", mark: "disk", photo: { address: "data:image/png;base64,iVBORw0KGgo=", text: "A lamp" }, plan: { address: "data:image/svg+xml,x", text: "No plan" }, run: "ls" };
		const expectedMarkup = ['<value-name data-icon="person">Ada</value-name>', '<value-name data-icon="group">Night</value-name>', '<value-icon data-icon="disk" role="img" title="disk" aria-label="disk"></value-icon>',
			'<button type="button" class="picture-open" aria-haspopup="dialog"><img alt="A lamp" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="data:image/png;base64,iVBORw0KGgo="></button>', "No plan", '<code data-language="sh">ls</code>'];
		for (const [drawnNode, cellSelector] of [[drawBlock({ kind: "record", fields: fieldList, values: shownValues }), "dd"], [drawBlock({ kind: "table", columns: fieldList, rows: [{ cells: shownValues }] }), "td"]]) {
			assertEqual([...drawnNode.querySelectorAll(cellSelector)].map((cellNode) => cellNode.innerHTML), expectedMarkup, cellSelector);
		}
	},

	async "on a phone a picture in a table gives way to the name of its column"() {
		const planeNode = testStage.appendChild(el("plane", { style: { "inline-size": "300px" } }));
		planeNode.append(drawBlock({ kind: "table", columns: [{ name: "photo", label: "Photograph", kind: "image" }], rows: [{ photo: el("canvas", { width: 1000, height: 10 }).toDataURL() }] }));
		const imageNode = planeNode.querySelector("img");
		imageNode.loading = "eager";
		await imageNode.decode();
		const cellNode = imageNode.closest("td"), cellBox = cellNode.getBoundingClientRect(), imageBox = imageNode.getBoundingClientRect();
		assertEqual([getComputedStyle(cellNode).display, cellNode.scrollWidth <= cellNode.clientWidth, imageBox.width > 100, imageBox.left > cellBox.left + 50, imageBox.right <= cellBox.right + 1], ["flex", true, true, true, true], "the name before it, and nothing over the side");
	},

	"two texts compared stand line beside line, and a line without its like has an empty place"() {
		const drawnNode = drawBlock({ kind: "compare", beforeName: "Running", afterName: "Planned", before: "a\nb\nc\nd", after: "a\nB\nc\nx\nd" });
		assertEqual(textsOf(drawnNode, "th"), ["Running", "Planned"], "the names");
		assertEqual([...drawnNode.querySelectorAll("tbody tr")].map((rowNode) => [rowNode.dataset.change ?? "", ...textsOf(rowNode, "td")].join("|")), ["|1|a|1|a", "changed|2|b|2|B", "|3|c|3|c", "new|||4|x", "|4|d|5|d"], "the rows");
		assertEqual([textsOf(drawnNode, "del"), textsOf(drawnNode, "ins")], [["b"], ["B", "x"]], "what is gone and what is new is told to a screen reader");
	},

	"in a line that changed a little the words that differ are marked, and in one that is another none"() {
		const drawnNode = drawBlock({ kind: "compare", before: "listen port 443 on the wide side\nalpha one", after: "listen port 8443 on the wide side\nsomething one else" });
		assertEqual([textsOf(drawnNode, "del mark"), textsOf(drawnNode, "ins mark"), textsOf(drawnNode, "del")], [["443"], ["8443"], ["listen port 443 on the wide side", "alpha one"]], "the marks");
	},

	"lines that are the same fold, and a press shows them and folds them again"() {
		const beforeLines = Array.from({ length: 20 }, (emptyLine, lineIndex) => `line ${lineIndex + 1}`), afterLines = beforeLines.with(9, "other");
		const drawnNode = drawBlock({ kind: "compare", before: beforeLines.join("\n"), after: afterLines.join("\n"), around: 2 }), foldButtons = [...drawnNode.querySelectorAll("button.same-lines")];
		const shownNumbers = () => [...drawnNode.querySelectorAll("tr td:nth-child(3)")].filter((cellNode) => cellNode.getClientRects().length > 0).map((cellNode) => cellNode.textContent).join();
		assertEqual([foldButtons.map((buttonNode) => buttonNode.dataset.count), shownNumbers()], [["7", "8"], "8,9,10,11,12"], "folded");
		foldButtons[0].focus();
		foldButtons[0].click();
		assertEqual([foldButtons[0].getAttribute("aria-expanded"), shownNumbers(), document.activeElement === foldButtons[0]], ["true", "1,2,3,4,5,6,7,8,9,10,11,12", true], "opened");
		foldButtons[0].click();
		assertEqual([foldButtons[0].getAttribute("aria-expanded"), shownNumbers()], ["false", "8,9,10,11,12"], "folded again");
		assertEqual(drawBlock({ kind: "compare", before: "a\nb\nc", after: "a\nb\nX", around: 1 }).querySelectorAll("button.same-lines").length, 0, "one line alone is shown, for the button would take its room");
	},

	"equal texts say so, a new text is new from its first line, and an end of line that cannot be seen is shown"() {
		const sameNode = drawBlock({ kind: "compare", before: "a\nb", after: "a\nb" });
		assertEqual([sameNode.querySelectorAll("table").length, getComputedStyle(sameNode.querySelector("p.compare-same"), "::after").content.length > 8], [0, true], "the same");
		assertEqual([{ before: "" }, { after: "" }, {}].map((givenTexts) => drawBlock({ kind: "compare", ...givenTexts }).querySelectorAll("p.compare-same").length), [1, 1, 1], "an empty text and none");
		assertEqual([...drawBlock({ kind: "compare", after: "a\nb" }).querySelectorAll("tr")].map((rowNode) => [rowNode.dataset.change, ...textsOf(rowNode, "td")].join("|")), ["new|||1|a", "new|||2|b"], "new");
		assertEqual([...drawBlock({ kind: "compare", before: "a" }).querySelectorAll("tr")].map((rowNode) => [rowNode.dataset.change, ...textsOf(rowNode, "td")].join("|")), ["gone|1|a||"], "gone");
		assertEqual(textsOf(drawBlock({ kind: "compare", before: "a\r\nb", after: "a\nb" }), "del"), ["a\u240d"], "the end of a line");
	},

	"two large texts with nothing in common are compared too, and one change in a large one is found"() {
		const manyLines = (lineWord) => Array.from({ length: 4000 }, (emptyLine, lineIndex) => `${lineWord} ${lineIndex}`);
		assertEqual(drawBlock({ kind: "compare", before: manyLines("a").join("\n"), after: manyLines("b").join("\n") }).querySelectorAll('tr[data-change="changed"]').length, 4000, "nothing in common");
		assertEqual(textsOf(drawBlock({ kind: "compare", before: manyLines("a").join("\n"), after: manyLines("a").with(2000, "other").join("\n") }), "ins"), ["other"], "one change");
	},

	"what is the same is found whole, against a plain count over many small texts"() {
		let randomSeed = 7;
		const nextNumber = (numberLimit) => { randomSeed = (randomSeed * 1103515245 + 12345) % 2147483648; return Math.floor(randomSeed / 65536) % numberLimit; };
		for (let textNumber = 0; textNumber < 300; textNumber += 1) {
			const [beforeLines, afterLines] = [0, 1].map(() => Array.from({ length: 1 + nextNumber(12) }, () => "abcd"[nextNumber(4)]));
			const sameCounts = Array.from({ length: beforeLines.length + 1 }, () => new Array(afterLines.length + 1).fill(0));
			beforeLines.forEach((beforeLine, beforeIndex) => afterLines.forEach((afterLine, afterIndex) => {
				sameCounts[beforeIndex + 1][afterIndex + 1] = beforeLine === afterLine ? sameCounts[beforeIndex][afterIndex] + 1 : Math.max(sameCounts[beforeIndex][afterIndex + 1], sameCounts[beforeIndex + 1][afterIndex]);
			}));
			if (beforeLines.join() !== afterLines.join()) {
				const drawnNode = blockNode({ kind: "compare", before: beforeLines.join("\n"), after: afterLines.join("\n") }, 0, testTools);
				const sideText = (cellName) => textsOf(drawnNode, `td.${cellName}`).filter(Boolean).join();
				assertEqual([sideText("line-before"), sideText("line-after"), drawnNode.querySelectorAll("tr:not([data-change]) > .line-after").length], [beforeLines.join(), afterLines.join(), sameCounts[beforeLines.length][afterLines.length]], `${beforeLines.join("")} against ${afterLines.join("")}`);
			}
		}
	},

	"two texts stand side by side where there is room, and one under the other on a phone"() {
		const longLine = "a word ".repeat(40) + "x".repeat(200);
		for (const [planeSize, isBeside] of [["1000px", true], ["340px", false]]) {
			const planeNode = testStage.appendChild(el("plane", { style: { position: "relative", "inline-size": planeSize } }));
			planeNode.append(drawBlock({ kind: "compare", beforeName: "Running", afterName: "Planned", before: `same\n${longLine}`, after: `same\n${longLine} more` }));
			const [goneBox, newBox] = ["del", "ins"].map((nodeName) => planeNode.querySelector(nodeName).getBoundingClientRect()), planeBox = planeNode.getBoundingClientRect();
			assertEqual([newBox.left > goneBox.right - 1, newBox.top >= goneBox.bottom - 1, goneBox.left >= planeBox.left, newBox.right <= planeBox.right + 1, planeNode.querySelector("ins").scrollWidth <= planeNode.querySelector("ins").clientWidth], [isBeside, !isBeside, true, true, true], planeSize);
			assertEqual([...planeNode.querySelectorAll("tbody tr:first-child td")].filter((cellNode) => cellNode.textContent === "same" && cellNode.getClientRects().length > 0).length, isBeside ? 2 : 1, `${planeSize}: a line that is the same stands there once on a phone`);
		}
	},

	async "an image is never wider than its place"() {
		const widePicture = el("canvas", { width: 1000, height: 10 }).toDataURL(), fieldList = [{ name: "photo", label: "Photo", kind: "image" }];
		for (const blockData of [{ kind: "record", fields: fieldList, values: { photo: widePicture } }, { kind: "table", columns: fieldList, rows: [[widePicture]] }]) {
			for (const planeSize of ["320px", "700px"]) {
				const planeNode = el("div", { style: { "inline-size": planeSize, "container": "plane / inline-size" } });
				planeNode.append(blockNode(blockData, 0, testTools));
				testStage.append(planeNode);
				const imageNode = planeNode.querySelector("img");
				// a lazy image of a place out of sight is never loaded, so it is asked for at once
				imageNode.loading = "eager";
				await imageNode.decode();
				assertEqual([imageNode.offsetWidth > 100, imageNode.getBoundingClientRect().right <= planeNode.getBoundingClientRect().right + 1], [true, true], `${blockData.kind} at ${planeSize}`);
			}
		}
	},

	"a declared field may hold a block, or rows of fields"() {
		const drawnNode = drawBlock({ kind: "record", fields: [{ name: "act", kind: "string" }, { name: "lamps", kind: "rows", fields: [{ name: "name", label: "Lamp", kind: "string" }, { name: "use", label: "Use", kind: "period" }] }], values: { act: { kind: "menu", items: [{ name: "Off" }] }, lamps: [{ name: "Hall", use: 60 }] } });
		assertEqual([drawnNode.querySelector("[data-path]").dataset.path, textsOf(drawnNode, "th"), textsOf(drawnNode, "td")], ["4/0/0", ["Lamp", "Use"], ["Hall", "1 min"]], "inside");
	},

	"a figure and a bar are written by their kind"() {
		assertEqual(textsOf(drawBlock({ kind: "figures", items: [{ name: "Disk", kind: "bytes", value: 1500 }] }), "dd"), ["1.5 kB"], "a figure");
		assertEqual(textsOf(drawBlock({ kind: "chart", items: [{ name: "Mon", kind: "period", value: 90 }] }), "td:last-child"), ["1 min 30 sec"], "a bar");
	},

	"of several offers a person opens one, and each block keeps its path"() {
		const offerNode = drawBlock({ kind: "select", options: [{ name: "By name", block: { kind: "form", command: "by-name" } }, { name: "By place", isOpen: true, block: { kind: "form", command: "by-place" } }] });
		const secondNode = drawBlock({ kind: "select", options: [{ name: "Other", isOpen: true, block: { kind: "text", text: "Other" } }] });
		const openNames = () => [offerNode, secondNode].map((drawnNode) => textsOf(drawnNode, "details[open] > summary"));
		assertEqual([textsOf(offerNode, "summary"), openNames(), [...offerNode.querySelectorAll("form")].map((formNode) => formNode.dataset.path)], [["By name", "By place"], [["By place"], ["Other"]], ["4/0", "4/1"]], "at first");
		offerNode.querySelector("summary").click();
		assertEqual(openNames(), [["By name"], ["Other"]], "another opened, and the other block left alone");
	},

	"of the pages behind tabs one is shown, and the arrows go round them"() {
		const tabsNode = drawBlock({ kind: "tabs", title: "Lamp", pages: [{ name: "Facts", icon: "info", block: { kind: "text", text: "On" } }, { name: "Rules", isOpen: true, block: { kind: "form", command: "by-rule" } }, { name: "Log", block: { kind: "text", text: "None" } }] });
		const tabNodes = [...tabsNode.querySelectorAll("[role=tab]")], openTexts = () => [...tabsNode.querySelectorAll("[role=tabpanel]:not([hidden])")].map((pageNode) => pageNode.textContent);
		const tabStates = () => tabNodes.map((tabNode) => `${tabNode.ariaSelected} ${tabNode.tabIndex}`);
		assertEqual([tabNodes.map((tabNode) => tabNode.textContent), tabNodes[0].dataset.icon, tabStates(), openTexts(), tabsNode.querySelector("form").dataset.path], [["Facts", "Rules", "Log"], "info", ["false -1", "true 0", "false -1"], ["by-rule"], "4/1"], "at first");
		assertEqual(tabNodes.map((tabNode) => document.getElementById(tabNode.getAttribute("aria-controls")).getAttribute("aria-labelledby") === tabNode.id), [true, true, true], "each tab names its page, and the page its tab");
		tabNodes[2].click();
		assertEqual([tabStates(), openTexts()], [["false -1", "false -1", "true 0"], ["None"]], "a tab pressed");
		for (const [keyName, pageText] of [["ArrowRight", "On"], ["ArrowLeft", "None"], ["Home", "On"], ["End", "None"]]) {
			document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: keyName, bubbles: true, cancelable: true }));
			assertEqual([openTexts(), document.activeElement.ariaSelected], [[pageText], "true"], keyName);
		}
	},

	async "a page with an address is read when it is first opened, and again after a failure"() {
		const readAsked = [], readAnswers = [Promise.reject(new Error("The rig is away")), Promise.resolve([el("p", null, "Two lines")])];
		const tabsNode = drawBlock({ kind: "tabs", pages: [{ name: "Facts", block: { kind: "text", text: "On" } }, { name: "Log", address: "log", values: { lamp: "hall" } }] }, { ...testTools, readBlocks: (...askedWords) => { readAsked.push(askedWords); return readAnswers.shift(); } });
		const [factsTab, logTab] = tabsNode.querySelectorAll("[role=tab]"), logPage = document.getElementById(logTab.getAttribute("aria-controls"));
		assertEqual(readAsked, [], "nothing is read before");
		logTab.click();
		assertEqual([readAsked, logPage.ariaBusy, [...logPage.children].map((partNode) => partNode.localName)], [[["log", { lamp: "hall" }]], "true", ["wait-shape"]], "while it is read");
		await new Promise((resolveWait) => setTimeout(resolveWait));
		assertEqual([logPage.querySelector("[role=alert]")?.textContent, logPage.ariaBusy], ["The rig is away", null], "a failure is said");
		factsTab.click();
		logTab.click();
		assertEqual(logPage.querySelector("[role=alert]"), null, "the failure is gone while it is read again");
		await new Promise((resolveWait) => setTimeout(resolveWait));
		factsTab.click();
		logTab.click();
		assertEqual([readAsked.length, logPage.textContent], [2, "Two lines"], "read again once, and then kept");
	},

	"a page that cannot be shown has no tab, and tabs with no page are no block"() {
		const readTools = { itemNode: () => null, menuNode: () => null, formNode: () => null }, formPage = { name: "Add", block: { kind: "form", command: "add" } };
		assertEqual(textsOf(drawBlock({ kind: "tabs", pages: [formPage, { name: "Facts", block: { kind: "text", text: "On" } }, { name: "Log", address: "log" }] }, readTools), "[role=tab]"), ["Facts"], "a form and an address nobody reads");
		assertEqual([blockNode({ kind: "tabs", pages: [formPage] }, 4, readTools), blockNode({ kind: "columns", blocks: [formPage.block] }, 4, readTools)], [null, null], "nothing left");
	},

	"blocks stand in as many columns as asked for, and in fewer where the place is narrow"() {
		const columnsNode = drawBlock({ kind: "columns", columnCount: 2, blocks: ["One", "Two", "Three"].map((blockText) => ({ kind: "text", text: blockText })) });
		const rowCounts = [900, 200].map((placeWidth) => {
			columnsNode.style.inlineSize = `${placeWidth}px`;
			return new Set([...columnsNode.querySelectorAll("view-block")].map((innerNode) => innerNode.getBoundingClientRect().top)).size;
		});
		assertEqual([textsOf(columnsNode, "view-block"), rowCounts], [["One", "Two", "Three"], [2, 3]], "two in a row, then one");
	},

	"a moment is shown in the language of the page"() {
		const momentTime = Date.UTC(2026, 4, 4, 9, 30) / 1000;
		for (const pageLanguage of ["en", "ru"]) {
			document.documentElement.lang = pageLanguage;
			const shownText = new Date(momentTime * 1000).toLocaleString(pageLanguage, { dateStyle: "medium", timeStyle: "short" });
			assertEqual(textsOf(drawBlock({ kind: "record", fields: [["Seen", { time: momentTime }]] }), "dd"), [shownText], `the record in ${pageLanguage}`);
			assertEqual(textsOf(drawBlock({ kind: "table", rows: [[{ time: momentTime }]] }), "td"), [shownText], `the table in ${pageLanguage}`);
		}
		document.documentElement.lang = "en";
	},

	"a table has row numbers, a common head, a picture in a head, and an act of a row as a column"() {
		const drawnNode = drawBlock({ kind: "table", hasNumbers: true, columns: [{ name: "lamp", label: "Lamp", icon: "info" }, { name: "secret", hidden: true, group: "Light" }, { name: "warm", label: "Warm", group: "Light" }, { name: "cold", label: "Cold", group: "Light" }, { name: "act", kind: "command", label: "Act" }],
			rows: [{ cells: { lamp: "Hall", warm: "1", cold: "2", act: { name: "Light it" } } }, { cells: { lamp: "Gate", warm: "3", cold: "4" } }] });
		assertEqual([...drawnNode.querySelectorAll("tr")].map((rowNode) => [...rowNode.children].map((cellNode) => `${cellNode.textContent}${cellNode.colSpan > 1 ? `*${cellNode.colSpan}` : ""}`).join("|")), ["*2|Light*2|", "|Lamp|Warm|Cold|Act", "1|Hall|1|2|Light it", "2|Gate|3|4|"], "the lines");
		assertEqual([drawnNode.querySelector('th [data-icon="info"]').textContent, drawnNode.querySelector("td > button").dataset.path, drawnNode.querySelector("th[colspan]").scope], ["Lamp", "4/0/4", "colgroup"], "the picture, the path of the act, the common head");
		testStage.append(el("div", { style: { "inline-size": "320px", "container": "plane / inline-size" } }, drawnNode));
		assertEqual([...drawnNode.querySelectorAll("tbody > tr:first-child > td[data-column]")].map((cellNode) => getComputedStyle(cellNode, "::before").content.replaceAll('"', "").replace(/ *: */, ": ")), ["Lamp", "Light: Warm", "Light: Cold", "Act"], "in a narrow place each value says its common head too");
	},

	"the menu button of a row shows its picture"() {
		const menuNode = testStage.appendChild(blockNode({ kind: "table", columns: ["Lamp"], rows: [{ cells: ["Hall"], menu: [{ name: "Off" }] }] }, 0, { ...testTools, menuNode: () => el("button", { type: "button", class: "button-menu", "data-i": "menu" }) })).querySelector(".row-menu > button");
		assertEqual(getComputedStyle(menuNode, "::before").display, "block", "an inline picture has no size");
	},

	"a table with menus has a column for them, and one without has none"() {
		const menuTable = drawBlock({ kind: "table", columns: ["Lamp", "State"], rows: [{ cells: ["Hall", "on"], menu: [{ name: "Off" }] }, { cells: ["Office", "off"] }] });
		assertEqual([textsOf(menuTable, "th"), textsOf(menuTable, "td")], [["Lamp", "State", ""], ["Hall", "on", "menu", "Office", "off", ""]], "with menus");
		assertEqual([...menuTable.querySelectorAll("[data-row]")].map((buttonNode) => buttonNode.dataset.row), ["4/0"], "the path of a row");
		assertEqual([...menuTable.querySelectorAll("td")].slice(0, 2).map((cellNode) => cellNode.dataset.column), ["Lamp", "State"], "each cell names its column");
		const plainTable = drawBlock({ kind: "table", rows: [["Hall", "on"], ["Office", "off"]] });
		assertEqual([textsOf(plainTable, "th"), textsOf(plainTable, "td")], [[], ["Hall", "on", "Office", "off"]], "without");
	},

	"a menu and a form are drawn by the application, with their path"() {
		const menuNode = drawBlock({ kind: "menu", items: [{ name: "On" }, { name: "Off" }] });
		assertEqual([...menuNode.querySelectorAll("button")].map((buttonNode) => [buttonNode.textContent, buttonNode.dataset.path]), [["On", "4/0"], ["Off", "4/1"]], "the menu");
		const formNode = drawBlock({ kind: "form", name: "Find", command: "find", isFolded: true });
		assertEqual([textsOf(formNode, "summary"), textsOf(formNode, "form"), formNode.querySelector("details").open], [["Find"], ["find"], false], "a folded form");
		assertEqual(drawBlock({ kind: "form", name: "Find" }).querySelector("details").open, true, "an open form");
	},

	"a value of a record, a cell and the detail of a message may each be a block"() {
		const lampMenu = { kind: "menu", items: [{ name: "Off" }] };
		const recordNode = drawBlock({ kind: "record", fields: [["Lamp", "Hall"], ["Act", lampMenu]] });
		assertEqual([...recordNode.querySelectorAll("dd:nth-of-type(2) > view-block[data-kind=menu] button")].map((buttonNode) => buttonNode.dataset.path), ["4/1/0"], "in a record");
		const tableNode = drawBlock({ kind: "table", rows: [["Hall", lampMenu], { cells: [{ kind: "table", rows: [{ cells: ["60 W"], menu: [{ name: "Mend" }] }] }] }] });
		assertEqual([...tableNode.querySelectorAll("td > view-block [data-path]")].map((buttonNode) => buttonNode.dataset.path), ["4/0/1/0"], "in a cell");
		assertEqual([...tableNode.querySelectorAll("td > view-block [data-row]")].map((buttonNode) => buttonNode.dataset.row), ["4/1/0/0"], "a table in a cell");
		const messageNode = drawBlock({ kind: "message", level: "error", text: "No lamp", detail: { kind: "record", fields: [["Lamp", "Hall"], ["Act", lampMenu]] } });
		assertEqual([textsOf(messageNode, ":scope > p"), textsOf(messageNode, ":scope > view-block dt"), messageNode.querySelector("[data-path]").dataset.path], [["No lamp"], ["Lamp", "Act"], "4/detail/1/0"], "in a message");
		assertEqual(textsOf(drawBlock({ kind: "message", text: "No lamp", detail: "Hall" }), "p"), ["No lamp", "Hall"], "a detail in words");
		assertEqual(drawBlock({ kind: "message", text: "No lamp" }).childNodes.length, 1, "no detail");
	},

	"the application gets the menu of a row, wherever the table stands"() {
		const rowMenus = [], innerTable = { kind: "table", rows: [{ cells: ["60 W"], menu: [{ name: "Mend" }] }] };
		drawBlock({ kind: "table", rows: [{ cells: ["Hall", innerTable], menu: [{ name: "Off" }] }] }, { ...testTools, menuNode: (rowPath, tableRow) => (rowMenus.push([rowPath, tableRow.menu[0].name]), null) });
		assertEqual(rowMenus.sort(), [["4/0", "Off"], ["4/0/1/0", "Mend"]], "the menus");
	},

	"what the application gives no node for leaves nothing behind"() {
		const readTools = { itemNode: () => null, menuNode: () => null, formNode: () => null }, lampMenu = { kind: "menu", items: [{ name: "Off" }] }, lampForm = { kind: "form", name: "Add", command: "add" };
		assertEqual([lampMenu, lampForm, { kind: "select", options: [{ name: "Add", block: lampForm }] }].map((blockData) => blockNode(blockData, 4, readTools)), [null, null, null], "a menu, a form and a choice of forms");
		assertEqual(textsOf(drawBlock({ kind: "select", options: [{ name: "Add", block: lampForm }, { name: "Rules", block: { kind: "text", text: "None" } }] }, readTools), "summary"), ["Rules"], "a choice with a text in it");
		const recordNode = drawBlock({ kind: "record", fields: [["Lamp", "Hall"], ["Note", null], ["Act", lampMenu]] }, readTools);
		assertEqual([textsOf(recordNode, "dt"), textsOf(recordNode, "dd")], [["Lamp", "Note"], ["Hall", ""]], "a view, where an empty value stays");
		assertEqual(drawBlock({ kind: "table", columns: ["Lamp"], rows: [{ cells: ["Hall"], menu: [{ name: "Off" }] }] }, readTools).querySelectorAll("th, td").length, 2, "a table with no column for menus");
		const oneTools = { ...testTools, itemNode: (menuItem) => (menuItem.name === "Off" ? null : el("button", null, menuItem.name)), menuNode: (rowPath) => (rowPath === "4/0" ? null : el("button")) };
		assertEqual(textsOf(drawBlock({ kind: "menu", items: [{ name: "On" }, { name: "Off" }] }, oneTools), "button"), ["On"], "a menu with one item left");
		assertEqual(drawBlock({ kind: "table", columns: ["Lamp"], rows: [{ cells: ["Hall"], menu: [{ name: "Off" }] }, { cells: ["Office"], menu: [{ name: "On" }] }] }, oneTools).querySelectorAll("td.row-menu").length, 2, "a table with one menu left");
	},

	"a view of the application replaces one block by its id, nested or not, and no other"() {
		const drawings = { byId: { "lamp-state": (blockData, blockPath) => el("b", null, `${blockPath} ${blockData.text}`) } }, blockTools = { ...testTools, drawings };
		const stateBlock = { kind: "text", id: "lamp-state", title: "State", text: "on" };
		const drawnNode = drawBlock(stateBlock, blockTools);
		assertEqual([drawnNode.dataset.id, textsOf(drawnNode, "h2"), textsOf(drawnNode, "b"), textsOf(drawnNode, "p")], ["lamp-state", ["State"], ["4 on"], []], "by id");
		assertEqual(textsOf(drawBlock({ kind: "record", fields: [["State", stateBlock], ["Note", { kind: "text", text: "new" }]] }, blockTools), ":is(b, p)"), ["4/0 on", "new"], "a nested one");
		assertEqual(textsOf(drawBlock({ kind: "text", id: "other", text: "on" }, blockTools), "p"), ["on"], "another id");
		assertEqual(textsOf(drawBlock({ kind: "text", id: "toString", text: "on" }, blockTools), "p"), ["on"], "an id every object has");
	},

	"a view by id goes before one by kind, and that before the one of the library"() {
		const drawingOf = (shownText) => () => el("b", null, shownText), blockTools = { ...testTools, drawings: { byId: { hall: drawingOf("id") }, byKind: { text: drawingOf("kind"), lamp: drawingOf("lamp") } } };
		assertEqual([{ kind: "text", id: "hall" }, { kind: "text" }, { kind: "lamp" }].map((blockData) => drawBlock(blockData, blockTools).textContent), ["id", "kind", "lamp"], "the order");
		assertEqual(textsOf(drawBlock({ kind: "message", text: "on" }, blockTools), "p"), ["on"], "a kind of the library");
	},

	"a kind of block is known by its name in every answer, and the last word counts"() {
		const drawingOf = (shownText) => () => el("b", null, shownText), lampBlock = { kind: "test-lamp", text: "plain" };
		assertEqual(textsOf(drawBlock(lampBlock), "p"), ["plain"], "before it is added");
		addBlockKinds({ "test-lamp": drawingOf("first") });
		assertEqual([textsOf(drawBlock(lampBlock), "b"), textsOf(drawBlock({ kind: "record", fields: [["Lamp", lampBlock]] }), "b")], [["first"], ["first"]], "alone and nested");
		addBlockKinds({ "test-lamp": drawingOf("own") });
		assertEqual([textsOf(drawBlock(lampBlock), "b"), textsOf(drawBlock(lampBlock, { ...testTools, drawings: { byKind: { "test-lamp": drawingOf("here") } } }), "b")], [["own"], ["here"]], "a later layer, and one place alone");
	},

	"on a narrow plane a block inside a cell keeps its own shape"() {
		const planeNode = el("div", { style: { "inline-size": "360px", "container": "plane / inline-size" } }), chartBlock = { kind: "chart", items: [{ name: "Mon", value: 5 }, { name: "Tue", value: 9 }] };
		planeNode.append(blockNode({ kind: "table", columns: ["Lamp", "Use"], rows: [["Hall", chartBlock]] }, 0, testTools));
		testStage.append(planeNode);
		assertEqual([getComputedStyle(planeNode.querySelector("block-table > table > tbody > tr > td")).display, getComputedStyle(planeNode.querySelector("[data-kind=chart] td")).display, planeNode.scrollWidth <= planeNode.clientWidth], ["flex", "block", true], "the chart, whose rows are a grid");
		assertEqual(planeNode.querySelector("chart-track > i").getBoundingClientRect().width > 20, true, "the width of a bar");
	},

	"any block has a bar of commands, and what is marked stands under More"() {
		const barNode = drawBlock({ kind: "text", text: "Two", commands: [{ name: "Off" }, { name: "Mend", isMore: true }, { name: "Count" }] });
		assertEqual(textsOf(barNode, ":scope > block-items > button"), ["Off", "Count"], "at once");
		assertEqual(textsOf(barNode, ":scope > block-items > details:not([open]) > block-items > button"), ["Mend"], "under More");
		assertEqual([...barNode.querySelectorAll("button")].map((buttonNode) => buttonNode.dataset.path), ["4/commands/0", "4/commands/2", "4/commands/1"], "the paths");
		assertEqual(getComputedStyle(barNode.querySelector("summary.more-items"), "::after").content, '"More"', "the word");
		assertEqual(textsOf(drawBlock({ kind: "menu", items: [{ name: "Off" }, { name: "Mend", isMore: true }] }), "details button"), ["Mend"], "a menu folds alike");
		assertEqual(drawBlock({ kind: "text", text: "Two", commands: [{ name: "Off" }] }, { ...testTools, itemNode: () => null }).childNodes.length, 1, "no bar where nothing may be done");
	},

	"a link stands on its own, with its icon, its hint and its copy"() {
		const linkBlock = { kind: "link", address: "https://example.org/a", name: "Lamp <b>", icon: "lamp", hint: "The shop" };
		const plainNode = drawBlock(linkBlock), copyBlock = drawBlock({ ...linkBlock, hasCopy: true }), noCopyNode = drawBlock({ ...linkBlock, hasCopy: false });
		assertEqual([plainNode.querySelector("a").target, plainNode.querySelector("a").dataset.icon, textsOf(plainNode, "a"), textsOf(plainNode, "small")], ["_blank", "lamp", ["Lamp <b>"], ["The shop"]], "the link");
		assertEqual([textsOf(copyBlock, "b"), textsOf(copyBlock, "value-copy > a"), copyBlock.querySelectorAll("button.button-copy").length], [["Lamp <b>"], ["https://example.org/a"], 1], "with the address to copy");
		assertEqual([plainNode.querySelectorAll("button.button-copy").length, noCopyNode.querySelectorAll("button.button-copy").length], [1, 0], "a copy button by default, and hasCopy false hides it");
		assertEqual([drawBlock({ kind: "link", address: "javascript:alert(1)", name: "Lamp" }).querySelectorAll("a").length, textsOf(drawBlock({ kind: "link", address: "https://example.org/a" }), "a")], [0, ["https://example.org/a"]], "no address of a page is none, and no name shows the address");
	},

	"one value stands on its own, of any kind"() {
		assertEqual(drawBlock({ kind: "value", value: "person1", field: { kind: "icon" } }).querySelector("value-icon").offsetWidth > 9, true, "an icon is seen");
		assertEqual(["bytes", "flag", "icon"].map((fieldKind) => drawBlock({ kind: "value", value: 1500, field: { kind: fieldKind } }).querySelector("block-value").firstChild.nodeName), ["#text", "INPUT", "VALUE-ICON"], "as its kind writes it");
		assertEqual([textsOf(drawBlock({ kind: "value", value: 0 }), "block-value"), textsOf(drawBlock({ kind: "value", value: null }), "block-value")], [["0"], [""]], "with no field");
	},

	"changes stand the removed first, each with its sign, and a removed one never folds"() {
		const readChanges = (listNode) => [...listNode.querySelectorAll(":scope > li")].map((rowNode) => { const signNode = rowNode.querySelector(":scope > .state"); return [rowNode.querySelector(":scope > b").textContent, signNode && `${signNode.dataset.state} ${signNode.dataset.i}`, rowNode.querySelector("del") !== null, textsOf(rowNode, ":scope > small")]; });
		const changeItems = [{ name: "new.txt", change: "added" }, { name: "plain.txt" }, { name: "hall", change: "changed", lines: ["dns", el("i", null, "target")] }, { name: "old.txt", change: "removed" }, { name: "odd.txt", change: "moved" }, { name: "gone.txt", change: "removed" }];
		const allRows = [["old.txt", "removed remove", true, []], ["gone.txt", "removed remove", true, []], ["hall", "changed edit", false, ["dns", "target"]], ["new.txt", "added add", false, []], ["plain.txt", null, false, []], ["odd.txt", null, false, []]];
		const wholeNode = drawBlock({ kind: "changes", items: changeItems });
		assertEqual([readChanges(wholeNode.querySelector("ul")), wholeNode.querySelector("details")], [allRows, null], "all of them, with nothing folded");
		const foldedNode = drawBlock({ kind: "changes", items: changeItems, maxShown: 3 });
		assertEqual([readChanges(foldedNode.querySelector("ul")), foldedNode.querySelector("summary.more-items").dataset.count, readChanges(foldedNode.querySelector("details > ul"))], [allRows.slice(0, 3), "3", allRows.slice(3)], "the rest folds under its number");
		assertEqual(readChanges(drawBlock({ kind: "changes", items: changeItems, maxShown: 1 }).querySelector("ul")), allRows.slice(0, 2), "both removed ones stay open");
	},

	"a list holds values and blocks, plain or numbered"() {
		const listNode = drawBlock({ kind: "list", isNumbered: true, items: ["Hall", 1200, { kind: "menu", items: [{ name: "Off" }] }, { kind: "text", text: "Two" }] });
		assertEqual([textsOf(listNode, ":scope > ol > li"), listNode.querySelector("[data-path]").dataset.path], [["Hall", "1,200", "Off", "Two"], "4/2/0"], "numbered");
		assertEqual(textsOf(drawBlock({ kind: "list", items: ["Hall", { kind: "menu", items: [{ name: "Off" }] }] }, { ...testTools, itemNode: () => null }), ":scope > ul > li"), ["Hall"], "plain, and what nobody may do is left out");
		const readFold = (listData, blockTools) => {
			const drawnList = drawBlock({ kind: "list", ...listData }, blockTools), foldNode = drawnList.querySelector(":scope > details");
			return [textsOf(drawnList, ":scope > :is(ul, ol) > li"), foldNode && [foldNode.open, foldNode.querySelector(":scope > summary.more-items").dataset.count, textsOf(foldNode, ":scope > :is(ul, ol) > li"), foldNode.lastElementChild.getAttribute("start")]];
		};
		assertEqual(readFold({ maxShown: 2, items: ["a", "b", "c", "d", "e"] }), [["a", "b"], [false, "3", ["c", "d", "e"], null]], "what is over the number folds, and is counted");
		assertEqual(readFold({ maxShown: 2, isNumbered: true, items: ["a", "b", "c"] }), [["a", "b"], [false, "1", ["c"], "3"]], "a numbered list goes on with its numbers");
		assertEqual([readFold({ maxShown: 2, items: ["a", "b"] }), readFold({ items: ["a", "b", "c"] })], [[["a", "b"], null], [["a", "b", "c"], null]], "as many as fit, and with no number given, nothing folds");
		assertEqual(readFold({ maxShown: 1, items: ["a", { kind: "menu", items: [{ name: "Off" }] }] }, { ...testTools, itemNode: () => null }), [["a"], null], "what nobody may do is not counted");
		const longList = { kind: "list", maxShown: 1, items: ["a", "b"] }, standingList = drawBlock(longList), isOpen = () => standingList.querySelector(":scope > details").open;
		updateBlock(standingList, longList, 4, testTools);
		const openStates = [isOpen()];
		standingList.querySelector(":scope > details").open = true;
		updateBlock(standingList, { ...longList, items: ["a", "b", "c"] }, 4, testTools);
		assertEqual([...openStates, isOpen(), textsOf(standingList, "li")], [false, true, ["a", "b", "c"]], "what a person opened stays open under newer data");
	},

	"a message carries its icon, its reason and its code, and folds a long detail"() {
		const messageNode = drawBlock({ kind: "message", level: "error", icon: "warn", reason: "No lamp", code: "E-7", text: "The hall is dark", detail: "x".repeat(400) });
		assertEqual([messageNode.querySelector("p[role=status] > message-head").dataset.icon, textsOf(messageNode, "message-head > *"), messageNode.querySelector("p").lastChild.data], ["warn", ["No lamp", "E-7"], "The hall is dark"], "the head");
		assertEqual([messageNode.querySelector("details").open, textsOf(messageNode, "details > p")[0].length, getComputedStyle(messageNode.querySelector("summary.more-detail"), "::after").content], [false, 400, '"Details"'], "a long detail");
		assertEqual(drawBlock({ kind: "message", text: "Off", detail: { kind: "record", fields: [["Lamp", "Hall"]] }, isFolded: true }).querySelectorAll("details:not([open]) dt").length, 1, "a detail folded by its service");
		assertEqual(drawBlock({ kind: "message", text: "Off", detail: "Hall" }).querySelectorAll("details, message-head").length, 0, "a short one");
	},

	"a view shows the hint, the icon and the mark of a field, and keeps the rest under All fields"() {
		const viewNode = drawBlock({ kind: "record", fields: [{ name: "lamp", label: "Name of the lamp", titleShort: "Lamp", icon: "lamp", hint: "As the shop calls it", isMarked: true }, { name: "size", kind: "bytes", isExtra: true }], values: { lamp: "Hall", size: 1500 } });
		const nameNode = viewNode.querySelector("dt");
		assertEqual([nameNode.textContent, nameNode.title, nameNode.dataset.icon, nameNode.className], ["Lamp", "Name of the lamp", "lamp", "marked"], "the name");
		assertEqual([textsOf(viewNode, ":scope > dl > dd > small"), textsOf(viewNode, "details:not([open]) > dl > *"), getComputedStyle(viewNode.querySelector("summary.all-fields"), "::after").content], [["As the shop calls it"], ["size", "1.5 kB"], '"All fields"'], "the hint and the rest");
		assertEqual(drawBlock({ kind: "record", fields: [["Lamp", "Hall"]] }).querySelectorAll("details, small, [title], [class]").length, 0, "nothing more where nothing is said");
	},

	"a value is a link by the address in another field, in a view and in a table"() {
		const fieldList = [{ name: "lamp", addressFrom: "page" }, { name: "page", hidden: true }], lampRow = { lamp: "Hall", page: "https://example.org/h" };
		for (const drawnNode of [drawBlock({ kind: "record", fields: fieldList, values: lampRow }), drawBlock({ kind: "table", columns: fieldList, rows: [lampRow] }), drawBlock({ kind: "table", columns: fieldList, rows: [["Hall", "https://example.org/h"]] })]) {
			assertEqual([...drawnNode.querySelectorAll("a")].map((linkedNode) => [linkedNode.textContent, linkedNode.getAttribute("href"), linkedNode.target]), [["Hall", "https://example.org/h", "_blank"]], drawnNode.dataset.kind);
		}
		assertEqual(drawBlock({ kind: "record", fields: fieldList, values: { lamp: "Hall" } }).querySelector("dd").innerHTML, "Hall", "no address");
	},

	"a gauge says its value, its limit and its share, and how near it is"() {
		const drawnNode = drawBlock({ kind: "gauges", measure: { kind: "bytes" }, items: [
			{ id: "root", name: "Root", value: 412e9, limit: 460e9, warnFrom: 368e9, badFrom: 437e9 }, { id: "data", name: "Data", value: 100e9, limit: 400e9, warnFrom: 320e9, badFrom: 380e9 },
			{ id: "load", name: "Load", value: 14, limit: 8, limitName: "8 processors", measure: { kind: "number" }, warnFrom: 8, badFrom: 16 }, { id: "free", name: "Battery", value: 9, limit: 100, badEnd: "low", warnFrom: 30, badFrom: 10, measure: { kind: "percent" } },
			{ id: "queue", name: "Queue", value: 3, limit: 12, measure: { kind: "number", unit: "tasks" } }] });
		const meterNodes = [...drawnNode.querySelectorAll("gauge-scale")];
		assertEqual(drawnNode.querySelector("gauge-list").className, "bars", "several are bars");
		assertEqual(textsOf(drawnNode, "gauge-value"), ["412 GB460 GB", "100 GB400 GB", "148 processors", "9%", "312 tasks"], "the values with their limits");
		assertEqual(textsOf(drawnNode, "gauge-share"), ["90%", "25%", "175%", "25%"], "the shares, and none twice");
		assertEqual([...drawnNode.querySelectorAll("gauge-item")].map((gaugeItem) => gaugeItem.querySelector(".gauge-level")?.dataset.state ?? null), ["check-warning", "check-well", "check-warning", "check-failed", null], "the levels");
		assertEqual(meterNodes.map((meterNode) => meterNode.querySelector(".gauge-fill").style.inlineSize), ["89.5652%", "25%", "100%", "9%", "25%"], "the fill");
		assertEqual(meterNodes.map((meterNode) => meterNode.querySelectorAll(".gauge-mark").length), [2, 2, 0, 2, 0], "a mark at the limit or past it has no place");
		assertEqual(textsOf(drawnNode, ".gauge-from"), ["16"], "and the next one that is not reached is said in words");
		assertEqual(meterNodes.slice(0, 3).map((meterNode) => [meterNode.getAttribute("role"), meterNode.getAttribute("aria-label"), meterNode.getAttribute("aria-valuenow"), meterNode.getAttribute("aria-valuemax"), meterNode.getAttribute("aria-valuetext")]),
			[["meter", "Root", "412000000000", "460000000000", "412 GB / 460 GB, 90%"], ["meter", "Data", "100000000000", "400000000000", "100 GB / 400 GB, 25%"], ["meter", "Load", "8", "8", "14 / 8 processors, 175%"]], "for a screen reader");
		assertEqual(getComputedStyle(drawnNode.querySelector(".gauge-level.low"), "::after").content, "\"Too low\"", "which end is said");
	},

	"a gauge says the next level that has no place on its scale, and one alone"() {
		const saidAt = (gaugeValue, ...gaugeFacts) => { const drawnNode = drawBlock({ kind: "gauges", items: [Object.assign({ id: "load", name: "Load", value: gaugeValue, limit: 8, warnFrom: 8, badFrom: 16 }, ...gaugeFacts)] }); return [...drawnNode.querySelectorAll(".gauge-from")].map((fromNode) => `${fromNode.dataset.state} ${fromNode.textContent}`).join(); };
		assertEqual([saidAt(4), saidAt(9), saidAt(20), saidAt(4, { warnFrom: 6 }), saidAt(4, { badFrom: undefined })], ["check-warning 8", "check-failed 16", "", "check-failed 16", "check-warning 8"], "from well to too high");
		const wideNode = drawBlock({ kind: "gauges", drawAs: "bars", items: [{ id: "load", name: "Load, 1 minute", value: 4, limit: 8, limitName: "8 processors", warnFrom: 8, badFrom: 16 }] });
		wideNode.style.inlineSize = "70em";
		const [levelBox, fromBox] = [".gauge-level", ".gauge-from"].map((partSelector) => wideNode.querySelector(partSelector).getBoundingClientRect());
		assertEqual([fromBox.left > levelBox.right, fromBox.top < levelBox.bottom], [true, true], "beside its level where there is room");
	},

	async "the name and the limit of a gauge may be nodes, whose words come from the stylesheet"() {
		const { updateBlock } = await import("../src/mlt261-blocks/index.js"), wordNode = (wordName) => el("span", { "data-t": wordName });
		const blockOf = (gaugeValue, firstWord = "one") => ({ kind: "gauges", items: [{ name: [wordNode(firstWord), " ", wordNode("used")], value: gaugeValue, limit: 8, limitName: wordNode("processors") }, { name: wordNode("two"), value: 1, limit: 8 }, { id: "text", name: "Text", value: 1, limit: 8, limitName: "8 lamps" }] });
		const drawnNode = drawBlock(blockOf(2)), factsNow = () => [...drawnNode.querySelectorAll("gauge-item")].map((gaugeItem) => {
			const meterNode = gaugeItem.querySelector("gauge-scale"), pointsTo = (factName, partName) => meterNode.hasAttribute(factName) ? document.getElementById(meterNode.getAttribute(factName)) === gaugeItem.querySelector(partName) : null;
			return [meterNode.getAttribute("aria-label"), pointsTo("aria-labelledby", "gauge-name"), pointsTo("aria-describedby", ".gauge-limit"), meterNode.getAttribute("aria-valuetext")];
		});
		const firstFill = drawnNode.querySelector(".gauge-fill"), firstId = drawnNode.querySelector("gauge-name").id;
		assertEqual(factsNow(), [[null, true, true, "2, 25%"], [null, true, null, "1 / 8, 13%"], ["Text", null, null, "1 / 8 lamps, 13%"]], "for a screen reader");
		updateBlock(drawnNode, blockOf(4), "0", testTools);
		assertEqual([drawnNode.querySelector(".gauge-fill") === firstFill, drawnNode.querySelector("gauge-name").id === firstId, factsNow()[0]], [true, true, [null, true, true, "4, 50%"]], "a newer value moves the same one");
		updateBlock(drawnNode, blockOf(4, "other"), "0", testTools);
		assertEqual(drawnNode.querySelector(".gauge-fill") === firstFill, false, "another name is another gauge");
		assertEqual(textsOf(drawBlock({ kind: "gauges", items: [{ id: "load-1", name: wordNode("one"), value: 1 }, { id: "load-2", name: wordNode("two"), value: 1, limit: 8, badEnd: "odd" }] }), "[role=alert]").map((alertText) => alertText.match(/gauge (\S+)/)[1]), ["load-1", "load-2"], "an error names its ID");
	},

	"the states of narrow gauges stand below one another at the end of their line"() {
		const drawnNode = drawBlock({ kind: "gauges", drawAs: "bars", items: [
			{ id: "disk", name: "Disk", value: 27, limit: 32, warnFrom: 26, badFrom: 30 },
			{ id: "load", name: "Load", value: 18, limit: 8, limitName: "Limit: 8 lamps in the hall", warnFrom: 8, badFrom: 16 }
		] });
		drawnNode.style.inlineSize = "11em";
		const lineEnd = Math.round(drawnNode.querySelector("gauge-text").getBoundingClientRect().right);
		assertEqual([...drawnNode.querySelectorAll(".gauge-level")].map((levelNode) => [levelNode.getBoundingClientRect().top >= levelNode.parentNode.querySelector("gauge-name").getBoundingClientRect().bottom, Math.round(levelNode.getBoundingClientRect().right) === lineEnd]), [[true, true], [true, true]], "below its name, at the end");
	},

	"a gauge that is not known, old or failed does not look like zero"() {
		const drawnNode = drawBlock({ kind: "gauges", measure: { kind: "number" }, items: [{ id: "none", name: "None", value: null, limit: 8, warnFrom: 6 }, { id: "old", name: "Old", value: 4, limit: 8, warnFrom: 6, isOld: true, countedAt: "2026-05-04T10:00:00Z" }, { id: "fault", name: "Fault", value: null, problem: "No answer" }, { id: "zero", name: "Zero", value: 0, limit: 8 }] });
		const gaugeItems = [...drawnNode.querySelectorAll("gauge-item")];
		assertEqual(gaugeItems.map((gaugeItem) => gaugeItem.className), ["not-known", "old", "not-known", ""], "each has its look");
		assertEqual(textsOf(drawnNode, "gauge-value").map((valueText) => valueText.slice(0, 1)), ["–", "4", "–", "0"], "and its text");
		assertEqual(gaugeItems.map((gaugeItem) => [...gaugeItem.querySelectorAll(".gauge-level")].map(({ dataset, classList }) => `${dataset.state} ${classList.contains("not-read")}`).join()), ["check-unknown false", "check-well false", "check-failed true", ""], "what is said");
		assertEqual([gaugeItems[1].querySelectorAll(".gauge-counted time").length, gaugeItems[2].querySelector(".gauge-problem").textContent], [1, "No answer"], "when it was counted, and what went wrong");
		assertEqual(gaugeItems.map((gaugeItem) => gaugeItem.querySelector("gauge-scale").hasAttribute("aria-valuenow")), [false, true, false, true], "no figure is told that nobody knows");
	},

	async "a gauge says when its limit is reached at the pace of the last days, or that it is not"() {
		const { updateBlock } = await import("../src/mlt261-blocks/index.js"), blockOf = (...gaugeFacts) => ({ kind: "gauges", drawAs: "bars", items: [Object.assign({ id: "disk", name: "Disk", value: 4, limit: 8 }, ...gaugeFacts)] });
		const saidOf = (drawnNode) => [...drawnNode.querySelectorAll(".gauge-forecast")].map((forecastNode) => [getComputedStyle(forecastNode, "::before").content, forecastNode.querySelector("time")?.dateTime].filter(Boolean).join("|")).join(), saidAt = (...gaugeFacts) => saidOf(drawBlock(blockOf(...gaugeFacts)));
		assertEqual([saidAt({ reachedAt: "2999-01-12" }), saidAt({ reachedAt: "2999-01-12T10:00:00Z" }), saidAt({ reachedAt: null }), saidAt()], ['"At this pace the limit is reached on "|2999-01-12', '"At this pace the limit is reached on "|2999-01-12T10:00:00.000Z', '"At this pace the limit is not reached"', ""], "a day, a moment, none, and nothing sent");
		assertEqual([saidAt({ badEnd: "low", reachedAt: "2999-01-12" }), saidAt({ badEnd: "low", reachedAt: null })], ['"At this pace it runs out on "|2999-01-12', '"At this pace it does not run out"'], "what is bad when low runs out");
		assertEqual([saidAt({ value: null, reachedAt: "2999-01-12" }), saidAt({ value: 8, reachedAt: null }), saidAt({ value: 0, badEnd: "low", reachedAt: null }), saidAt({ reachedAt: "2026-05-04" }), saidAt({ value: 0, reachedAt: null })], ["", "", "", "", '"At this pace the limit is not reached"'], "nothing of what is not known, is there already or was to be before now");
		assertEqual(saidAt({ reachedAt: new Date().toISOString().slice(0, 10) }) !== "", true, "today is still to come");
		assertEqual(textsOf(drawBlock(blockOf({ reachedAt: "soon" })), "[role=alert]"), ["The reachedAt of the gauge Disk is a moment or null, not soon"], "what is no moment says so");
		const drawnNode = drawBlock(blockOf({ reachedAt: "2999-01-12" })), fillNode = drawnNode.querySelector(".gauge-fill");
		updateBlock(drawnNode, blockOf({ reachedAt: null }), "0", testTools);
		assertEqual([drawnNode.querySelector(".gauge-fill") === fillNode, saidOf(drawnNode)], [true, '"At this pace the limit is not reached"'], "newer figures bring a newer one");
	},

	"a gauge with no limit says that it is a figure, and the others stay"() {
		const drawnNode = drawBlock({ kind: "gauges", items: [{ id: "one", name: "Users", value: 5 }, { id: "zero", name: "Zero", value: 5, limit: 0 }, { id: "two", name: "Runs", value: 5, limit: 10 }] });
		assertEqual([textsOf(drawnNode, "[role=alert]").map((alertText) => /^The gauge (Users|Zero) has no limit.*figure/.test(alertText)), drawnNode.querySelectorAll("gauge-scale").length], [[true, true], 1], "in its place");
	},

	async "one gauge is an arc, and new figures move it in place"() {
		const { updateBlock } = await import("../src/mlt261-blocks/index.js"), blockData = { kind: "gauges", title: "Memory", items: [{ id: "memory", name: "Memory", value: 2, limit: 8, warnFrom: 6, badFrom: 7, menu: [{ name: "Open", command: "x" }] }] };
		const drawnNode = drawBlock(blockData), fillNode = drawnNode.querySelector(".gauge-fill"), menuButton = drawnNode.querySelector("gauge-item button");
		assertEqual([drawnNode.querySelector("gauge-list").className, fillNode.localName, fillNode.style.strokeDasharray, drawnNode.querySelectorAll("svg .gauge-mark").length], ["arcs", "path", "25, 100", 2], "an arc");
		menuButton?.focus();
		updateBlock(drawnNode, { ...blockData, items: [{ ...blockData.items[0], value: 7.5 }] }, "0", testTools);
		assertEqual([drawnNode.querySelector(".gauge-fill") === fillNode, fillNode.style.strokeDasharray, textsOf(drawnNode, "gauge-share"), drawnNode.querySelector(".gauge-level").dataset.state], [true, "93.75, 100", ["94%"], "check-failed"], "the same arc moved");
		assertEqual([Boolean(menuButton), document.activeElement === menuButton], [true, true], "and the focus stays");
		updateBlock(drawnNode, { ...blockData, drawAs: "bars" }, "0", testTools);
		assertEqual([drawnNode.querySelector("gauge-list").className, drawnNode.querySelectorAll("gauge-item").length], ["bars", 1], "another form is drawn anew");
	},

	async "a gauge keeps its commands through an error and back"() {
		const { updateBlock } = await import("../src/mlt261-blocks/index.js"), gaugeData = { id: "disk", name: "Disk", value: 2, limit: 8, menu: [{ name: "Open", command: "x" }] }, blockOf = (gaugeLimit) => ({ kind: "gauges", items: [{ ...gaugeData, limit: gaugeLimit }] });
		const drawnNode = drawBlock(blockOf(8)), partsNow = () => ["gauge-scale", "[role=alert]", "button"].map((partSelector) => drawnNode.querySelectorAll(`gauge-item ${partSelector}`).length);
		assertEqual(partsNow(), [1, 0, 1], "a good value");
		updateBlock(drawnNode, blockOf(0), "0", testTools);
		assertEqual(partsNow(), [0, 1, 1], "an error");
		updateBlock(drawnNode, blockOf(8), "0", testTools);
		assertEqual(partsNow(), [1, 0, 1], "and a good value again");
	},

	"a ranked list has the greatest first, a bar behind each, and the Rest"() {
		const rowsOf = (drawnNode) => [...drawnNode.querySelectorAll("ranked-row")].map((rowNode) => [rowNode.querySelector(":scope > span").textContent, rowNode.querySelector(":scope > b").textContent, rowNode.querySelector(":scope > i").style.inlineSize].join("|"));
		const drawnNode = drawBlock({ kind: "ranked", maxNamed: 2, items: [{ id: "a", value: 10 }, { id: "b", name: "Host b", value: 40 }, { id: "c", value: 5 }, { id: "d", value: 3 }], leftOut: { count: 3, value: 2 } });
		assertEqual(rowsOf(drawnNode), ["Host b|40|100%", "a|10|25%", "5|10|25%"], "by their figure, and the Rest last with its count");
		assertEqual([textsOf(drawnNode, "details [role=listitem] > span"), textsOf(drawnNode, "details b")], [["c", "d"], ["5", "3"]], "the Rest opens into its members");
		drawnNode.querySelector("details").open = true;
		const [barBox, listBox] = [drawnNode.querySelector("ranked-row:has(details) > i"), drawnNode.querySelector("details")].map((partNode) => partNode.getBoundingClientRect());
		assertEqual([barBox.height > 0, barBox.bottom <= listBox.top + 1], [true, true], "its bar stands behind its own line alone");
		assertEqual(rowsOf(drawBlock({ kind: "ranked", items: [{ id: "a", value: null }, { id: "b", value: 7 }] })), ["b|7|100%", "a|–|"], "one that is not known stands last and has no bar");
		assertEqual(rowsOf(drawBlock({ kind: "ranked", maxNamed: 1, measure: { addsUp: "never" }, items: [{ id: "a", value: 7 }, { id: "b", value: 6 }, { id: "c", value: 5 }] })), ["a|7|100%", "2|–|"], "figures that never add up give the Rest none");
		assertEqual(textsOf(drawBlock({ kind: "ranked", items: [{ id: "a", value: -1 }] }), "[role=alert]"), ["The value of a is a number from zero up, or null"], "less than nothing");
	},

	async "newer figures move the rows of a ranked list, and keep the focus and what is open"() {
		const { updateBlock } = await import("../src/mlt261-blocks/index.js"), blockOf = (firstValue) => ({ kind: "ranked", maxNamed: 2, items: [{ id: "a", value: firstValue, menu: [{ name: "Open" }] }, { id: "b", value: 20 }, { id: "c", value: 5 }, { id: "d", value: 5 }] });
		const drawnNode = drawBlock(blockOf(10)), menuButton = drawnNode.querySelector("ranked-row button"), rowNode = menuButton.closest("ranked-row"), barNode = rowNode.querySelector("i"), pressedPaths = [];
		menuButton.addEventListener("click", () => { pressedPaths.push(menuButton.dataset.path); });
		rowNode.querySelector("b").click();
		menuButton.click();
		assertEqual(pressedPaths, ["4/a/0", "4/a/0"], "a press on the row runs its first command, and one on the command runs it once");
		drawnNode.querySelector("details").open = true;
		menuButton.focus();
		updateBlock(drawnNode, blockOf(40), 4, testTools);
		assertEqual([drawnNode.querySelector("ranked-row") === rowNode, rowNode.querySelector("i") === barNode, barNode.style.inlineSize, document.activeElement === menuButton, drawnNode.querySelector("details").open], [true, true, "100%", true, true], "it moved to the front");
	},

	"a grid of states has the worst first, and a count for each state"() {
		const drawnNode = drawBlock({ kind: "states", items: [{ id: "a", state: "done" }, { id: "b", name: "Host b", state: "failed", note: "since noon" }, { id: "c", state: "running" }, { id: "d", state: "paused" }, { id: "e" }, { id: "f", state: "done" }, { id: "g", state: "check-warning" }] });
		assertEqual([...drawnNode.querySelectorAll("state-tile")].map((tileNode) => [tileNode.querySelector("b").textContent, tileNode.querySelector(".state").dataset.state].join("|")), ["Host b|failed", "g|check-warning", "e|check-unknown", "d|paused", "c|running", "a|done", "f|done"], "the worst first, and as given within one state");
		assertEqual([...drawnNode.querySelectorAll("states-counts > [role=listitem]")].map((countNode) => [countNode.querySelector(".state").dataset.state, countNode.querySelector("b").textContent].join("|")), ["failed|1", "check-warning|1", "check-unknown|1", "paused|1", "running|1", "done|2"], "the counts");
		assertEqual(textsOf(drawnNode, "state-tile small"), ["since noon"], "its note");
		assertEqual(textsOf(drawBlock({ kind: "states", items: [{ id: "a", state: "done" }], maxShown: 0 }), "[role=alert]"), ["The maxShown of states is a whole number above zero, not 0"], "a wrong bound");
	},

	"many of one state fold into one tile with their number"() {
		const drawnNode = drawBlock({ kind: "states", maxShown: 2, items: [{ id: "x", state: "failed" }, ...["a", "b", "c"].map((hostId) => ({ id: hostId, state: "done" }))] }), foldNode = drawnNode.querySelector("details");
		assertEqual([[...drawnNode.querySelector("states-grid").children].map(({ localName }) => localName), foldNode.open, textsOf(foldNode, "summary b"), textsOf(foldNode, "state-tile b")], [["state-tile", "details"], false, ["3"], ["a", "b", "c"]], "one tile that opens into them");
		assertEqual(getComputedStyle(foldNode.querySelector("summary"), "::after").content.includes("▸"), true, "it shows that it opens");
	},

	async "newer states move the tiles, and keep the focus and what is open"() {
		const { updateBlock } = await import("../src/mlt261-blocks/index.js"), blockOf = (firstState) => ({ kind: "states", maxShown: 2, items: [{ id: "a", state: firstState, menu: [{ name: "Open" }] }, ...["b", "c", "d"].map((hostId) => ({ id: hostId, state: "running" }))] });
		const drawnNode = drawBlock(blockOf("done")), menuButton = drawnNode.querySelector("state-tile button"), tileNode = menuButton.closest("state-tile"), pressedPaths = [];
		menuButton.addEventListener("click", () => { pressedPaths.push(menuButton.dataset.path); });
		tileNode.querySelector("b").click();
		menuButton.click();
		assertEqual(pressedPaths, ["4/a/0", "4/a/0"], "a press on the tile runs its first command, and one on the command runs it once");
		drawnNode.querySelector("details").open = true;
		menuButton.focus();
		updateBlock(drawnNode, blockOf("failed"), 4, testTools);
		assertEqual([drawnNode.querySelector("states-grid").firstElementChild === tileNode, document.activeElement === menuButton, drawnNode.querySelector("details").open, tileNode.querySelector(".state").dataset.state], [true, true, true, "failed"], "it moved to the front");
	},

	"the parts of a whole stand in one bar, with the rest and what is free"() {
		const partsOf = (blockFacts) => drawBlock({ kind: "parts", measure: { kind: "bytes" }, ...blockFacts }), rowsOf = (drawnNode) => [...drawnNode.querySelectorAll("part-row")].map((rowNode) => [rowNode.querySelector("i").dataset.series ?? "free", rowNode.querySelector(".part-name").textContent, ...textsOf(rowNode, "b, .part-share")].join("|"));
		const barOf = (drawnNode) => [...drawnNode.querySelectorAll("parts-bar > i:not(.whole-mark)")].map((partNode) => partNode.style.flexGrow);
		const diskNode = partsOf({ whole: 100e9, parts: [{ id: "disk-logs", name: "Logs", value: 10e9 }, { id: "disk-data", name: "Data", value: 50e9 }] });
		assertEqual([rowsOf(diskNode).map((rowText) => rowText.replace(/^\d/, "#")), barOf(diskNode)], [["#|Data|50 GB|50%", "#|Logs|10 GB|10%", "free||40 GB|40%"], ["50", "10", "40"]], "the greatest first, and free last");
		assertEqual([getComputedStyle(diskNode.querySelector(".part-name.free"), "::before").content, textsOf(diskNode, "parts-head > *"), diskNode.querySelector("parts-bar").getAttribute("aria-hidden")], ['"Free"', ["60 GB", "100 GB"], "true"], "its words, and the head");
		assertEqual([rowsOf(partsOf({ parts: [{ id: "a", value: 3e9 }, { id: "b", value: 1e9 }] })).map((rowText) => rowText.slice(1)), textsOf(partsOf({ parts: [{ id: "a", value: 3e9 }] }), "parts-head > *")], [["|a|3 GB|75%", "|b|1 GB|25%"], ["3 GB"]], "with no whole the sum is the whole");
		const pastNode = partsOf({ whole: 4e9, parts: [{ id: "a", value: 5e9 }] });
		assertEqual([rowsOf(pastNode).map((rowText) => rowText.slice(1)), pastNode.querySelector(".whole-mark").style.insetInlineStart], [["|a|5 GB|125%"], "80%"], "past its whole the figures stay true, and the whole is marked");
		const unknownNode = partsOf({ whole: 10e9, parts: [{ id: "a", value: 5e9 }, { id: "b", value: null }] });
		assertEqual([rowsOf(unknownNode).map((rowText) => rowText.replace(/^\d/, "#")), unknownNode.querySelectorAll("parts-bar > .not-known").length], [["#|a|5 GB|50%", "free|b|–"], 1], "one that is not known is no zero, and nothing is called free");
		assertEqual([...unknownNode.querySelectorAll(".not-known")].map((partNode) => getComputedStyle(partNode).backgroundImage.startsWith("repeating-linear-gradient")), [true, true], "it is hatched, as in a gauge");
	},

	"small parts of a whole join the rest, which opens into them"() {
		const drawnNode = drawBlock({ kind: "parts", whole: 200, parts: [{ id: "a", value: 90 }, { id: "b", value: 2 }, { id: "c", value: 1 }], leftOut: { count: 4, value: 7 } }), restRow = drawnNode.querySelector("part-row:has(.chart-rest)");
		assertEqual([textsOf(restRow, "b"), textsOf(restRow, ".chart-rest"), textsOf(restRow, "details [role=listitem] > span"), textsOf(restRow, "details b")], [["10", "2", "1"], ["6"], ["b", "c"], ["2", "1"]], "its figure, its count and its members");
		restRow.querySelector("details").open = true;
		assertEqual(Math.abs(restRow.querySelector("details b").getBoundingClientRect().right - restRow.querySelector(":scope > b").getBoundingClientRect().right) < 1, true, "their figures stand under its own");
		assertEqual(textsOf(drawBlock({ kind: "parts", whole: 0, parts: [{ id: "a", value: 1 }] }), "[role=alert]"), ["The whole of the parts is a number above zero, not 0"], "a whole of nothing");
		assertEqual(textsOf(drawBlock({ kind: "parts", parts: [{ id: "a", value: -1 }] }), "[role=alert]"), ["The value of the part a is a number from zero up, or null"], "less than nothing");
	},

	async "a press on a part runs its first command, and newer parts keep the focus"() {
		const { updateBlock } = await import("../src/mlt261-blocks/index.js"), pressedPaths = [], blockOf = (firstValue) => ({ kind: "parts", whole: 100, parts: [{ id: "a", value: firstValue, menu: [{ name: "Open" }] }, { id: "b", value: 20 }] });
		const drawnNode = drawBlock(blockOf(50)), menuButton = drawnNode.querySelector("part-row button"), firstPart = drawnNode.querySelector("parts-bar > i");
		menuButton.addEventListener("click", () => { pressedPaths.push(menuButton.dataset.path); });
		drawnNode.querySelectorAll("parts-bar > i").forEach((partNode) => partNode.click());
		assertEqual(pressedPaths, ["4/a/0"], "only the part that has one");
		menuButton.focus();
		updateBlock(drawnNode, blockOf(60), 4, testTools);
		assertEqual([document.activeElement === menuButton, drawnNode.querySelector("parts-bar > i") === firstPart, firstPart.style.flexGrow, textsOf(drawnNode, "part-row b")], [true, true, "60", ["60", "20", "20"]], "moved in place");
		updateBlock(drawnNode, blockOf(10), 4, testTools);
		assertEqual([drawnNode.querySelector("parts-bar > i") === firstPart, textsOf(drawnNode, "part-row b")], [false, ["20", "10", "70"]], "another order is drawn anew");
	},

	"a figure has a small line of its last time, with its gaps"() {
		const pathOf = (lastValues) => drawBlock({ kind: "figures", items: [{ name: "Runs", value: 4, lastValues }] }).querySelector("dd.figure-line path")?.getAttribute("d");
		assertEqual(pathOf([0, 10, null, 5]), "M0 22h0L33.3333 2M100 12h0", "from the least to the greatest, and a gap is no zero");
		assertEqual([pathOf([3, 3]), pathOf([null, null]), pathOf([]), pathOf(undefined), pathOf([7])], ["M0 12h0L100 12", undefined, undefined, undefined, undefined], "a level one in the middle, and none of less than two");
		const lineNode = drawBlock({ kind: "figures", items: [{ name: "Runs", value: 4, lastValues: [1, 2] }] }).querySelector("dd.figure-line svg");
		assertEqual([lineNode.getAttribute("aria-hidden"), lineNode.querySelectorAll(".figure-now").length], ["true", 1], "the figure says it in words, and now is marked");
	},

	"the change of a figure says by its own record whether more is good"() {
		const changeOf = (figureData) => { const changeNode = drawBlock({ kind: "figures", items: [{ name: "Runs", ...figureData }] }).querySelector("dd.figure-change"); return changeNode && [changeNode.dataset.change, changeNode.querySelector("span")?.textContent ?? "", ...[...changeNode.querySelectorAll(".figure-points, i")].map((wordNode) => getComputedStyle(wordNode, "::after").content)].join("|"); };
		assertEqual([changeOf({ value: 112, compareWith: { value: 100 }, moreIs: "good" }), changeOf({ value: 112, compareWith: { value: 100 }, moreIs: "bad" }), changeOf({ value: 80, compareWith: { value: 100 }, moreIs: "bad" }), changeOf({ value: 80, compareWith: { value: 100 } })],
			['better|+12%|"better"', 'worse|+12%|"worse"', 'better|-20%|"better"', 'less|-20%|"less"'], "the meaning follows the record, and with none it has none");
		assertEqual([changeOf({ value: 100, compareWith: { value: 100 }, moreIs: "good" }), changeOf({ value: 1500, kind: "bytes", compareWith: { value: 0 } }), changeOf({ value: 12.5, kind: "percent", compareWith: { value: 10 }, moreIs: "bad" })], ['same||"unchanged"', 'more|+1.5 kB|"more"', 'worse|+2.5|"points"|"worse"'], "no change, a change from nothing, and a change of a share");
		assertEqual([changeOf({ value: 69.04, kind: "percent", compareWith: { value: 69 }, moreIs: "bad" }), changeOf({ value: 0.2, kind: "percent", compareWith: { value: 0.1 }, moreIs: "bad" })], ['same||"unchanged"', 'worse|+0.1|"points"|"worse"'], "a change that would be written as nothing is none");
		assertEqual([changeOf({ value: 5 }), changeOf({ value: null, compareWith: { value: 4 } }), changeOf({ value: 5, compareWith: { value: null } }), changeOf({ value: { amount: 30, currency: "EUR" }, kind: "money", compareWith: { value: { amount: 20, currency: "EUR" } }, moreIs: "bad" })], [null, null, null, 'worse|+50%|"worse"'], "nothing is said where one is not known");
		assertEqual(textsOf(drawBlock({ kind: "figures", items: [{ name: "Runs", value: 112, compareWith: { name: "Yesterday", value: 100 } }] }), "dd.figure-before"), ["Yesterday 100"], "the time before by its name");
		assertEqual(textsOf(drawBlock({ kind: "figures", items: [{ name: "Runs", value: null }] }), "dd:not([class])"), ["–"], "not known is no zero");
		const rowNode = drawBlock({ kind: "figures", items: [{ name: "Load", value: 12.5, kind: "percent", lastValues: [1, 2], compareWith: { name: "Yesterday", value: 10 } }, { name: "Runs", value: 1, lastValues: [1, 2] }] });
		rowNode.style.inlineSize = "40em";
		const [pointsBox, wayBox, ...lineBoxes] = [rowNode.querySelector(".figure-points"), rowNode.querySelector(".figure-change > i"), ...rowNode.querySelectorAll(".figure-line")].map((partNode) => partNode.getBoundingClientRect());
		assertEqual([wayBox.left > pointsBox.right, Math.abs(lineBoxes[0].bottom - lineBoxes[1].bottom) < 1], [true, true], "the change is one line, and the small lines of a row stand at one height");
	},

	async "a figure that is not known, old or failed says so, and when it was read"() {
		const { updateBlock } = await import("../src/mlt261-blocks/index.js"), readAt = "2026-05-04T10:00:00Z", blockOf = (...givenItems) => ({ kind: "figures", items: givenItems.map((givenFacts, itemIndex) => ({ id: `f${itemIndex}`, name: "Runs", ...givenFacts })) });
		const looksOf = (drawnNode) => [...drawnNode.querySelectorAll("dl > div")].map((figureNode) => [figureNode.className, figureNode.querySelector("dd:not([class])").textContent, ...[...figureNode.querySelectorAll(".figure-level")].map((levelNode) => `${levelNode.dataset.state} ${getComputedStyle(levelNode, "::after").content}`), ...textsOf(figureNode, ".figure-problem"), figureNode.querySelectorAll(".figure-counted time").length].join("|"));
		const drawnNode = drawBlock(blockOf({ value: 0, countedAt: readAt }, { value: null }, { value: 4, isOld: true, countedAt: readAt }, { value: 4, problem: "No answer", countedAt: readAt }, { problem: "No answer" }));
		assertEqual(looksOf(drawnNode), ["|0|1", 'not-known|–|check-unknown "Unknown"|0', 'old|4|check-warning "Not up to date"|1', 'old|4|check-failed "Not read"|No answer|1', 'not-known|–|check-failed "Not read"|No answer|0'], "each says what it is");
		assertEqual(getComputedStyle(drawnNode.querySelector(".figure-counted"), "::before").content, '"Counted "', "the moment has its word");
		const listNode = drawnNode.querySelector("dl");
		updateBlock(drawnNode, blockOf({ value: null }, { value: 1 }, { value: 5, countedAt: readAt }, { value: 6 }, { value: 7 }), "0", testTools);
		assertEqual([drawnNode.querySelector("dl") === listNode, looksOf(drawnNode)], [true, ['not-known|–|check-unknown "Unknown"|0', "|1|0", "|5|1", "|6|0", "|7|0"]], "and newer figures take it off");
	},

	async "newer figures stand in the same place, and the focus stays on their commands"() {
		const { updateBlock } = await import("../src/mlt261-blocks/index.js"), blockOf = (firstValue, ...moreFacts) => ({ kind: "figures", items: [Object.assign({ id: "runs", name: "Runs", value: firstValue, lastValues: [1, firstValue], menu: [{ name: "Open", command: "x" }] }, ...moreFacts), { name: el("span", { "data-t": "two" }), value: 1 }] });
		const drawnNode = drawBlock(blockOf(2)), listNode = drawnNode.querySelector("dl"), menuButton = drawnNode.querySelector("dl button");
		menuButton?.focus();
		updateBlock(drawnNode, blockOf(9, { state: "failed", note: "since noon" }), "0", testTools);
		assertEqual([drawnNode.querySelector("dl") === listNode, Boolean(menuButton) && document.activeElement === menuButton, textsOf(drawnNode, "dd").slice(0, 1), listNode.firstElementChild.dataset.state, textsOf(drawnNode, ".note")], [true, true, ["9"], "failed", ["since noon"]], "moved");
		updateBlock(drawnNode, blockOf(9), "0", testTools);
		assertEqual([listNode.firstElementChild.dataset.state ?? null, textsOf(drawnNode, ".note")], [null, []], "and what is gone is gone");
		updateBlock(drawnNode, { kind: "figures", items: [{ id: "other", name: "Other", value: 1 }] }, "0", testTools);
		assertEqual([drawnNode.querySelector("dl") === listNode, textsOf(drawnNode, "dt")], [false, ["Other"]], "other figures are drawn anew");
	},

	"a word or a long text among figures is written in the letters of a text, and a figure in large ones"() {
		const blockNode = drawBlock({ kind: "figures", items: [{ name: "Folder", value: "/srv/lamps/workspace.lamps/.local/agents/team-data-root" }, { name: "Lamp", value: "on" }, { name: "Mode", kind: "choice", options: [{ id: "n", name: "Night" }], value: "n" }, { name: "Lamps", value: 1234567 }, { name: "Used", kind: "bytes", value: 1500 }, { name: "Version", value: "v2.1" }, { name: "Gate", value: null }] });
		const plainSize = parseFloat(getComputedStyle(blockNode.querySelector("dl")).fontSize);
		assertEqual([...blockNode.querySelectorAll("dd:not([class])")].map((valuePart) => parseFloat(getComputedStyle(valuePart).fontSize) > plainSize * 1.5), [false, false, false, true, true, true, true], "which are large");
	},

	"figures show the value, its name, its note and its state"() {
		const drawnNode = drawBlock({ kind: "figures", items: [{ name: "Running", value: 1234, state: "running" }, { name: "Failed", value: 0, note: "since noon" }] });
		assertEqual(textsOf(drawnNode, "dt"), ["Running", "Failed"], "names");
		assertEqual(textsOf(drawnNode, "dd"), ["1,234", "0", "since noon"], "values and notes");
		assertEqual([...drawnNode.querySelectorAll("dl > div")].map((figureNode) => figureNode.dataset.state ?? null), ["running", null], "states");
	},

	"the bars of a chart follow its values, and each value stands in words"() {
		const drawnNode = drawBlock({ kind: "chart", items: [{ name: "Mon", value: 50 }, { name: "Tue", value: 2000 }, { name: "Wed", value: 1000, label: "1000 s" }, { name: "Thu", value: 0 }] });
		assertEqual([...drawnNode.querySelectorAll("chart-rows chart-track")].map((trackNode) => [...trackNode.children].map((barNode) => [barNode.style.inlineSize, barNode.dataset.series, barNode.className])), [[["2.5%", "1", "outer"]], [["100%", "1", "outer"]], [["50%", "1", "outer"]], []], "the bars, as in every chart, and none for zero");
		assertEqual([textsOf(drawnNode, "th"), textsOf(drawnNode, "td:last-child")], [["Mon", "Tue", "Wed", "Thu"], ["50", "2,000", "1000 s", "0"]], "names and values");
		assertEqual([...drawBlock({ kind: "chart", items: [{ name: "Mon", value: 0 }] }).querySelectorAll("chart-track")].map((trackNode) => trackNode.children.length), [0], "nothing but zero");
	},

	"a kind the library does not know shows its text"() {
		const drawnNode = drawBlock({ kind: "constructor", title: "New", text: "Still to be read" });
		assertEqual([textsOf(drawnNode, "h2"), textsOf(drawnNode, "p")], [["New"], ["Still to be read"]], "the text");
	},

	"an application adds a kind of its own"() {
		const drawnNode = drawBlock({ kind: "lamp", name: "Hall" }, { ...testTools, drawings: { byKind: { lamp: (blockData, blockPath) => el("b", null, `${blockData.name} ${blockPath}`) } } });
		assertEqual(textsOf(drawnNode, "b"), ["Hall 4"], "the kind of the application");
	},

	"Markdown: headings stand below the title of the block"() {
		assertEqual(markupOf("# One\n### Three ##\n###### Six\nText"), "<h3>One</h3><h5>Three</h5><h6>Six</h6><p>Text</p>", "headings");
		assertEqual(markupOf("#no heading"), "<p>#no heading</p>", "no space, no heading");
	},

	"Markdown: paragraphs, line ends and rules"() {
		assertEqual(markupOf("one\ntwo\n\nthree  \nfour\\\nfive\r\n\r\nsix"), "<p>one two</p><p>three<br>four<br>five</p><p>six</p>", "paragraphs");
		assertEqual(markupOf("one\n\n---\n\n* * *\ntwo"), "<p>one</p><hr><hr><p>two</p>", "rules");
		assertEqual(markupOf("In the year\n2026. It was"), "<p>In the year 2026. It was</p>", "a number that begins a line starts no list");
	},

	"Markdown: marks inside a line"() {
		assertEqual(markupOf("a **b** __c__ *d* _e_ ~~f~~ `g*h*` ``i`j``"), "<p>a <strong>b</strong> <strong>c</strong> <em>d</em> <em>e</em> <del>f</del> <code>g*h*</code> <code>i`j</code></p>", "marks");
		assertEqual(markupOf("**a *b* c** and [**d**](https://example.org/)"), "<p><strong>a <em>b</em> c</strong> and <a href=\"https://example.org/\" target=\"_blank\" rel=\"noreferrer\"><strong>d</strong></a></p>", "one inside another");
		assertEqual(markupOf("some_file_name a_b_ 2 * 3 * 4 \\*x\\* `**`"), "<p>some_file_name a_b_ 2 * 3 * 4 *x* <code>**</code></p>", "no marks");
	},

	"Markdown: a long text has its contents beside it, with a way to each heading"() {
		const longText = "# House\n\nOne\n\n## The *hall*\n\n> # Said\n\n### Lamps\n\nTwo\n\n## Yard\n\nThree", drawnNode = drawBlock({ kind: "markdown", hasContents: true, text: longText });
		assertEqual([...drawnNode.querySelectorAll("nav li")].map((entryNode) => `${entryNode.className} ${entryNode.querySelector("button[type=button]").textContent}`), ["h3 House", "h4 The hall", "h5 Lamps", "h4 Yard"], "the headings of the text itself, each by its level");
		assertEqual(drawnNode.querySelector("text-body").innerHTML.replaceAll(/ (?:tabindex|data-part)="[^"]*"/g, ""), markupOf(longText), "the text is the same");
		const scrollNode = testStage.appendChild(el("div", { style: { "block-size": "40px", "overflow": "auto" } }, drawnNode));
		drawnNode.querySelectorAll("nav button")[2].click();
		assertEqual([document.activeElement.localName, document.activeElement.textContent, scrollNode.scrollTop > 0], ["h5", "Lamps", true], "a press leads to its heading");
		assertEqual([drawBlock({ kind: "markdown", hasContents: true, text: "# House\n\nOne" }), drawBlock({ kind: "markdown", text: longText })].map((plainNode) => plainNode.querySelector("nav")), [null, null], "one heading needs none, and a text that asks for none has none");
	},

	"Markdown: a heading has a key, and a link to it in the text leads there"() {
		const manualText = "# House\n\nSee [the yard](#yard), [the attic](#attic) and [the second](#the-hall-1).\n\n## The *hall*!\n\nOne\n\n## The hall\n\nTwo\n\n## Yard\n\nThree\n\n## Двор 2";
		const drawnNode = drawBlock({ kind: "markdown", hasContents: true, text: manualText }), partKeys = [...drawnNode.querySelectorAll("text-body > [data-part]")].map((headingNode) => headingNode.dataset.part);
		assertEqual(partKeys, ["house", "the-hall", "the-hall-1", "yard", "двор-2"], "a key of its words, and each one once");
		const wayNodes = [...drawnNode.querySelectorAll("p .part-link")];
		assertEqual([wayNodes.map((wayNode) => `${wayNode.localName} ${wayNode.textContent}`), textsOf(drawnNode, "p > span")], [["button the yard", "button the second"], ["the attic"]], "a way to a heading that is there, and the name alone of another");
		wayNodes[1].click();
		assertEqual(document.activeElement.dataset.part, "the-hall-1", "a press leads there");
		assertEqual([showPart(drawnNode, "yard"), document.activeElement.dataset.part, showPart(drawnNode, "attic"), document.activeElement.dataset.part], [true, "yard", false, "yard"], "the application leads there too, and hears where there is none");
	},

	"Markdown: with an address for each heading its ways are links, and a plain press stays on the page"() {
		const drawnNode = drawBlock({ kind: "markdown", hasContents: true, text: "# House\n\n[Yard](#yard)\n\n## Yard\n\nOne" }, { ...testTools, partAddress: (partKey) => `#manual:${partKey}` });
		const wayNodes = [...drawnNode.querySelectorAll("nav li > a, p > a.part-link")];
		assertEqual(wayNodes.map((wayNode) => [wayNode.textContent, wayNode.hash]), [["House", "#manual:house"], ["Yard", "#manual:yard"], ["Yard", "#manual:yard"]], "the addresses");
		const pressWay = (pressKeys) => {
			const pressEvent = new MouseEvent("click", { bubbles: true, cancelable: true, ...pressKeys });
			// a press that is left to the browser goes nowhere in a test
			testStage.addEventListener("click", (stageEvent) => { pressEvent.wasPrevented = stageEvent.defaultPrevented; stageEvent.preventDefault(); }, { once: true });
			wayNodes[1].dispatchEvent(pressEvent);
			return pressEvent.wasPrevented;
		};
		assertEqual([pressWay({}), document.activeElement.dataset.part, pressWay({ metaKey: true }), pressWay({ ctrlKey: true })], [true, "yard", false, false], "a plain press, and those that open a tab");
	},

	async "Markdown: code has the button that copies it, and nothing else with it"() {
		const drawnNode = drawBlock({ kind: "markdown", text: "```sh\nls -l\n  cd ..\n```\n\n```\nhttps://example.org/\n```" }), copyNodes = [...drawnNode.querySelectorAll("value-copy")], writtenTexts = [];
		assertEqual([copyNodes.map((copyNode) => copyNode.firstElementChild.outerHTML), copyNodes.map((copyNode) => copyNode.querySelectorAll("button.button-copy").length)], [["<pre><code>ls -l\n  cd ..</code></pre>", "<pre><code>https://example.org/</code></pre>"], [1, 1]], "the code as it was, an address in it too");
		const ownClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
		Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (writtenText) => { writtenTexts.push(writtenText); } } });
		copyNodes[0].querySelector("button").click();
		await new Promise((shortWait) => setTimeout(shortWait));
		ownClipboard ? Object.defineProperty(navigator, "clipboard", ownClipboard) : delete navigator.clipboard;
		assertEqual([writtenTexts, copyNodes.map((copyNode) => copyNode.className)], [["ls -l\n  cd .."], ["copied", ""]], "what is copied");
	},

	"Markdown: a find inside the text marks each part that has it, and steps through them"() {
		const drawnNode = drawBlock({ kind: "markdown", findLabel: "Find in the manual", text: "# Lamp\n\nA *la*mp here.\n\n- a lamp\n  - dark\n- none\n  - LAMP\n\n| Lamp | b |\n|---|---|\n| c | lamp |\n\n```\nlamp on\n```\n\n> lamp said" });
		const findInput = drawnNode.querySelector("search-field input"), foundNodes = () => [...drawnNode.querySelectorAll(".found")], countText = () => drawnNode.querySelector("search-field .count").textContent;
		const findText = (typedText) => { findInput.value = typedText; findInput.dispatchEvent(new Event("input")); };
		const pressEnter = (pressKeys) => findInput.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", cancelable: true, ...pressKeys }));
		assertEqual([findInput.getAttribute("aria-label"), findInput.type, foundNodes().length, countText()], ["Find in the manual", "search", 0, ""], "before");
		findText(" lamp ");
		assertEqual([foundNodes().map((foundNode) => foundNode.localName), countText()], [["h3", "p", "li", "li", "th", "td", "pre", "p"], "8"], "each part once, an item without the items inside it");
		pressEnter({});
		pressEnter({});
		assertEqual([textsOf(drawnNode, "[aria-current]"), countText()], [["A lamp here."], "2/8"], "a step on");
		pressEnter({ shiftKey: true });
		pressEnter({ shiftKey: true });
		assertEqual([textsOf(drawnNode, "[aria-current]"), countText()], [["lamp said"], "8/8"], "a step back goes round");
		findText("");
		assertEqual([foundNodes().length, countText(), drawnNode.querySelectorAll("[aria-current]").length], [0, "", 0], "nothing looked for");
		assertEqual(drawBlock({ kind: "markdown", text: "a" }).querySelector("search-field"), null, "none where nobody asked for it");
	},

	"Markdown: what a find or a way leads to stands below the find, never under it"() {
		const drawnNode = drawBlock({ kind: "markdown", hasContents: true, findLabel: "Find", text: Array.from({ length: 12 }, (_, partNumber) => `## Part ${partNumber}\n\nlamp ${partNumber}`).join("\n\n") });
		const scrollNode = testStage.appendChild(el("div", { style: { "block-size": "200px", "overflow": "auto" } }, drawnNode)), findInput = drawnNode.querySelector("search-field input");
		const gapBelowFind = (partNode) => partNode.getBoundingClientRect().top - findInput.parentElement.getBoundingClientRect().bottom;
		findInput.value = "lamp";
		findInput.dispatchEvent(new Event("input"));
		// from the first one back to the last, and then up again
		for (let stepCount = 0; stepCount < 6; stepCount += 1) {
			findInput.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", shiftKey: true, cancelable: true }));
		}
		assertEqual([textsOf(drawnNode, "[aria-current]"), gapBelowFind(drawnNode.querySelector("[aria-current]")) >= 0], [["lamp 6"], true], "a step up");
		showPart(drawnNode, "part-4");
		const headingGap = gapBelowFind(document.activeElement);
		assertEqual([document.activeElement.textContent, headingGap >= 0, headingGap < 40], ["Part 4", true, true], "a heading, with its text under it");
		scrollNode.remove();
	},

	"Markdown: only a full address becomes a link"() {
		// on a page of https a relative address would resolve to a safe one
		const baseNode = el("base", { href: "https://hub.example.org/" });
		document.head.append(baseNode);
		const linkNode = drawBlock({ kind: "markdown", text: "[a](https://example.org/a_b) <https://example.org/c> https://example.org/d. [e](javascript:alert) [f](../g.md) ![h](https://example.org/h.png) [i](http://example.org/)" });
		assertEqual([...linkNode.querySelectorAll("a")].map((anchorNode) => [anchorNode.textContent, anchorNode.getAttribute("href")]), [["a", "https://example.org/a_b"], ["https://example.org/c", "https://example.org/c"], ["https://example.org/d", "https://example.org/d"]], "links");
		assertEqual([...linkNode.querySelectorAll("span")].map((textNode) => [textNode.textContent, textNode.title]), [["e", "javascript:alert"], ["f", "../g.md"], ["h", "https://example.org/h.png"], ["i", "http://example.org/"]], "names with the address beside");
		assertEqual([...linkNode.querySelectorAll(".picture-name")].map((nameNode) => nameNode.textContent), ["h"], "the picture among them");
		baseNode.remove();
	},

	"Markdown: lists, one inside another"() {
		assertEqual(markupOf("- a\n- b\n  more\n  - c\n    - d\n- e"), "<ul><li>a</li><li>b more<ul><li>c<ul><li>d</li></ul></li></ul></li><li>e</li></ul>", "bullets");
		assertEqual(markupOf("3. a\n4. b\n\n   second\n\n5. c\n\nafter"), "<ol start=\"3\"><li>a</li><li>b<p>second</p></li><li>c</li></ol><p>after</p>", "numbers");
		assertEqual(markupOf("text\n- a\n1. b"), "<p>text</p><ul><li>a</li></ul><ol start=\"1\"><li>b</li></ol>", "a list right after a text, and another kind after it");
		assertEqual(markupOf("- [x] a\n- [ ] b"), "<ul><li class=\"done\">a</li><li class=\"open\">b</li></ul>", "tasks");
	},

	"Markdown: quotes and code keep what they hold"() {
		assertEqual(markupOf("> a\n> - b\n>\n> c\n\nd"), "<blockquote><p>a</p><ul><li>b</li></ul><p>c</p></blockquote><p>d</p>", "a quote");
		assertEqual(markupOf("```sh\r\n# a\r\n\r\n  - **b**\r\n```\r\nc"), "<pre><code># a\n\n  - **b**</code></pre><p>c</p>", "code");
		assertEqual(markupOf("- a\n  ```\n  b\n   c\n  ```"), "<ul><li>a<pre><code>b\n c</code></pre></li></ul>", "code in a list");
		assertEqual(markupOf("~~~\na\n```\nb"), "<pre><code>a\n```\nb</code></pre>", "code with no end");
	},

	"Markdown: tables"() {
		const tableNode = drawBlock({ kind: "markdown", text: "Before\n\n| Lamp | State |\n|---|:-:|\n| Hall \\| big | **on** |\n| Office |\n\nAfter" });
		assertEqual([textsOf(tableNode, "th"), textsOf(tableNode, "td"), textsOf(tableNode, "td strong"), textsOf(tableNode, "p")], [["Lamp", "State"], ["Hall | big", "on", "Office", ""], ["on"], ["Before", "After"]], "the table");
		assertEqual(markupOf("a | b\nc | d"), "<p>a | b c | d</p>", "lines with a bar are no table");
	},

	"Markdown: a text made to be slow or deep is drawn all the same"() {
		const startTime = performance.now();
		for (const hardText of ["*".repeat(20000), "[".repeat(20000), "`".repeat(20001), "_a".repeat(10000), "**a".repeat(8000), ">".repeat(20000), `${"- ".repeat(20000)}a`, "| ".repeat(10000), `# a${" ".repeat(20000)}b`, `${" #".repeat(10000)}`]) {
			assertEqual(drawBlock({ kind: "markdown", text: hardText }).childNodes.length > 0, true, `${hardText.slice(0, 6)}…`);
		}
		const usedTime = performance.now() - startTime;
		assertEqual(usedTime < 3000, true, `the time, ${Math.round(usedTime)} ms`);
	},

	"a long head of a column wraps, so no column of short values is out of sight"() {
		const planeNode = el("div", { style: { "inline-size": "500px", "container": "plane / inline-size" } }), drawnNode = blockNode({ kind: "table", columns: ["Lamp", "Watts", "What a thousand hours of its light cost in this house, by the meter at its door"], rows: [{ cells: ["The lamp above the long table", 60, 18], menu: [{ name: "Switch", call: "switch" }] }] }, 0, testTools);
		planeNode.append(drawnNode);
		testStage.append(planeNode);
		const tablePlace = drawnNode.querySelector("block-table"), wordRange = document.createRange();
		wordRange.selectNodeContents(drawnNode.querySelectorAll("thead th")[1]);
		assertEqual([tablePlace.scrollWidth <= tablePlace.clientWidth, getComputedStyle(drawnNode.querySelector("tbody td")).whiteSpace, wordRange.getClientRects().length], [true, "pre", 1], "the head wraps between its words, and a value does not");
	},

	"a state is the same mark in a table, in a record and alone"() {
		const markText = '<i class="state" data-state="running"></i>';
		assertEqual(blockNode({ kind: "table", columns: [{ label: "State", kind: "state" }], rows: [["running"], [null]] }, 0, testTools).querySelectorAll("td")[0].innerHTML, markText, "in a table");
		assertEqual(blockNode({ kind: "table", columns: [{ label: "State", kind: "state" }], rows: [["running"], [null]] }, 0, testTools).querySelectorAll("td")[1].innerHTML, "", "no state, no mark");
		assertEqual(blockNode({ kind: "record", fields: [{ name: "state", kind: "state" }], values: { state: "running" } }, 0, testTools).querySelector("dd").innerHTML, markText, "in a record");
		assertEqual(blockNode({ kind: "value", value: "running", field: { kind: "state" } }, 0, testTools).querySelector("block-value").innerHTML, markText, "alone");
	},

	"the state of a check has its own picture on a card and as a value, and any other state has none"() {
		const checkStates = ["check-well", "check-warning", "check-failed", "check-unknown", "running"], markOf = (parentNode) => { const { className, dataset } = parentNode.querySelector(".state"); return [className, dataset.state, dataset.i ?? null]; };
		const expectedMarks = [["state", "check-well", "check"], ["state", "check-warning", "warn"], ["state", "check-failed", "close"], ["state", "check-unknown", "question"], ["state", "running", null]];
		assertEqual(checkStates.map((stateName) => markOf(itemNode({ name: "north", lines: ["The disk is 91 % full"], state: stateName }))), expectedMarks, "on a card");
		assertEqual(checkStates.map((stateName) => markOf(el("div", null, valueNode(stateName, { kind: "state" })))), expectedMarks, "as a value");
		const checkedNode = itemNode({ name: "north", state: "check-well", lines: ["Answers"], checked: { time: Date.now() / 1000 - 300 } }), ageNode = testStage.appendChild(checkedNode).querySelector("check-age");
		assertEqual([checkedNode.querySelectorAll("span").length, getComputedStyle(ageNode, "::before").content, ageNode.textContent.startsWith("5"), getComputedStyle(ageNode, "::after").content, itemNode({ name: "west", state: "check-unknown" }).querySelector("check-age")], [2, '"Checked "', true, '" ago"', null], "the age of the check, and none where it never came");
	},

	"the commands of a block that name a subject are the ones of the application's set, and no others"() {
		addCommands({ "dim-lamp": { kinds: ["test-lamp"], fits: ({ isLit }) => isLit, icon: "stop", label: "Dim" }, "drop-lamp": { kinds: ["test-lamp"], refusal: ({ isShared }) => isShared && "Others use it", isDanger: true, isAsking: true }, "drop-house": { kinds: ["test-house"] } });
		const readBar = (blockData) => [...blockNode(blockData, 0, {}).querySelectorAll("view-commands > button")].map((barButton) => [barButton.classList[0], barButton.getAttribute("mlt-click"), barButton.dataset.arg, barButton.getAttribute("aria-haspopup"), barButton.getAttribute("aria-disabled")]);
		const lampSubject = { kind: "test-lamp", argument: "hall", isLit: true };
		assertEqual(readBar({ kind: "text", text: "Lamp", commands: lampSubject }), [["button-dim-lamp", "dim-lamp", "hall", null, null], ["button-drop-lamp", "drop-lamp", "hall", "dialog", null]], "a bar");
		assertEqual(readBar({ kind: "text", text: "Lamp", commands: { kind: "test-lamp", argument: "yard", isShared: true, command: "drop-house" } }), [["button-drop-lamp", null, "yard", null, "true"]], "one refused, and no command that the data names");
		assertEqual(readBar({ kind: "card", item: { name: "Hall" }, menu: lampSubject }).length, 2, "the row of a card");
		assertEqual([blockNode({ kind: "menu", items: { kind: "no-such-kind" } }, 0, {}), blockNode({ kind: "text", text: "Lamp", commands: { kind: "no-such-kind" } }, 0, {}).querySelector("view-commands")], [null, null], "nothing that fits");
	},

	"a block with help has a button beside its title, which shows the help and takes the focus back"() {
		const stageNode = testStage.appendChild(el("div")), pressEscape = () => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
		stageNode.append(blockNode({ kind: "record", title: "The hall", help: "What each lamp needs.\nAsk before a change.", fields: [["Lamps", 4]] }, 0, testTools), blockNode({ kind: "text", text: "No title", help: { kind: "list", items: ["one", "two"] } }, 1, testTools));
		const [titledButton, plainButton] = stageNode.querySelectorAll("button.button-help"), openedPanel = () => stageNode.querySelector("drop-panel:not([inert])");
		assertEqual([titledButton.parentNode.localName, titledButton.parentNode.parentNode.localName, titledButton.parentNode.textContent, titledButton.dataset.i, plainButton.parentNode.localName, titledButton.getAttribute("aria-expanded"), openedPanel()], ["h2", "view-block", "The hall", "question", "view-block", "false", null], "closed");
		titledButton.click();
		assertEqual([openedPanel().textContent, openedPanel().contains(document.activeElement), titledButton.getAttribute("aria-expanded")], ["What each lamp needs.\nAsk before a change.", true, "true"], "a text");
		pressEscape();
		assertEqual([openedPanel(), document.activeElement === titledButton], [null, true], "Escape");
		plainButton.click();
		assertEqual([...openedPanel().querySelectorAll("view-block li")].map((listItem) => listItem.textContent), ["one", "two"], "a block");
		plainButton.click();
		assertEqual([openedPanel(), blockNode({ kind: "text", title: "Yard", text: "None" }, 2, testTools).querySelector("button")], [null, null], "a second press, and a block with no help");
	},

	"a film of an allowed host has a player that loads nothing before it is pressed, and any other address stays a link"() {
		const filmHosts = ["films.example", "own.example:8443"], drawFilm = (filmData, filmTools = { filmHosts }) => blockNode({ kind: "video", name: "The hall", ...filmData }, 0, filmTools);
		const filmNode = drawFilm({ address: "https://films.example/hall.mp4", poster: "https://films.example/hall.jpg" }).querySelector("video");
		assertEqual([filmNode.getAttribute("src"), filmNode.getAttribute("poster"), filmNode.controls, filmNode.preload, filmNode.autoplay, filmNode.getAttribute("aria-label")], ["https://films.example/hall.mp4", "https://films.example/hall.jpg", true, "none", false, "The hall"], "the player");
		const filmPlayers = (filmAddress, filmTools) => { const drawnNode = drawFilm({ address: filmAddress }, filmTools); return [drawnNode.querySelectorAll("video").length, drawnNode.querySelectorAll("a").length]; };
		assertEqual(["https://own.example:8443/a.mp4", "https://own.example/a.mp4", "http://films.example/a.mp4", "https://films.example.evil.example/a.mp4", "https://films.example@evil.example/a.mp4", "https://sub.films.example/a.mp4"].map((filmAddress) => filmPlayers(filmAddress)), [[1, 0], [0, 1], [0, 0], [0, 1], [0, 1], [0, 1]], "the host is the whole one, and http: is no address to open");
		assertEqual([filmPlayers("https://films.example/a.mp4", {}), filmPlayers("javascript:alert(1)"), filmPlayers(undefined)], [[0, 1], [0, 0], [0, 0]], "no allowed hosts, and no address to open");
	},

	"a film that does not play gives its place to the link, with the focus"() {
		const drawnNode = testStage.appendChild(blockNode({ kind: "video", name: "The hall", address: "https://films.example/hall.mp4" }, 0, { filmHosts: ["films.example"] })), filmNode = drawnNode.querySelector("video");
		filmNode.focus();
		filmNode.dispatchEvent(new Event("error"));
		assertEqual([drawnNode.querySelectorAll("video").length, drawnNode.querySelector("a").getAttribute("href"), document.activeElement === drawnNode.querySelector("a")], [0, "https://films.example/hall.mp4", true], "the link");
	},

	"a routing change of 1200 lines: the head counts what goes and what comes, and leads from one place that goes to the next"() {
		const runningLines = Array.from({ length: 1200 }, (emptySlot, lineIndex) => `route ${lineIndex}`), plannedLines = [...runningLines];
		plannedLines.splice(1000, 1, "address 1000 stays no more");
		plannedLines.splice(400, 2);
		plannedLines.splice(100, 0, "route new");
		const scrollNode = testStage.appendChild(el("div", { style: { "block-size": "500px", "inline-size": "360px", overflow: "auto" } }, blockNode({ kind: "compare", before: runningLines.join("\n"), after: plannedLines.join("\n") }, 0, testTools)));
		const headNode = scrollNode.querySelector("compare-head"), jumpButton = headNode.querySelector(".button-next-gone"), currentText = () => scrollNode.querySelector("[aria-current] del")?.textContent;
		assertEqual(getComputedStyle(jumpButton, "::before").display, "block", "its picture has a size");
		assertEqual([...headNode.querySelectorAll("compare-count")].map((countNode) => [countNode.className, countNode.dataset.count]), [["count-gone", "3"], ["count-new", "2"]], "a line that is another counts on both sides");
		const jumpedPlaces = [1, 2, 3].map(() => {
			jumpButton.click();
			const { top: rowTop, bottom: rowBottom } = scrollNode.querySelector("[aria-current]").getBoundingClientRect(), { top: boxTop, bottom: boxBottom } = scrollNode.getBoundingClientRect();
			return [currentText(), headNode.querySelector("output").textContent, rowTop >= headNode.getBoundingClientRect().bottom && rowBottom <= boxBottom, Math.abs(headNode.getBoundingClientRect().top - boxTop) < 2, scrollNode.querySelectorAll("[aria-current]").length];
		});
		assertEqual(jumpedPlaces, [["route 400", "1 / 2", true, true, 1], ["route 1000", "2 / 2", true, true, 1], ["route 400", "1 / 2", true, true, 1]], "each place in view under the head, then the first again");
		assertEqual([...scrollNode.querySelectorAll("del")].filter((goneNode) => getComputedStyle(goneNode).outlineStyle === "solid").map((goneNode) => goneNode.textContent), ["route 400"], "the line itself is framed, for its colour covers a frame of the row");
	},

	"where no line goes there is nothing to jump to"() {
		const addedNode = blockNode({ kind: "compare", before: "one", after: "one\ntwo" }, 0, testTools);
		assertEqual([[...addedNode.querySelectorAll("compare-count")].map((countNode) => countNode.dataset.count), addedNode.querySelector(".button-next-gone")], [["0", "1"], null], "only a new line");
	},

	"a deploy of sixty steps to two hosts: the step that failed on one of them stands open with its reason, and the others stay short"() {
		const hostStates = (firstState, secondState, secondReason) => [{ name: "north", state: firstState }, { name: "south", state: secondState, reason: secondReason }];
		const deploySteps = Array.from({ length: 60 }, (emptySlot, stepIndex) => ({ id: String(stepIndex), name: `Step ${stepIndex + 1}`, parts: stepIndex < 40 ? hostStates("done", "done") : stepIndex === 40 ? hostStates("done", "failed", "No space left\n  on /data") : hostStates("now", "skipped") }));
		const stepsNode = blockNode({ kind: "steps", items: deploySteps }, 0, testTools), stepNodes = [...stepsNode.querySelector("ol.steps").children];
		testStage.append(stepsNode);
		assertEqual([stepNodes.length, stepNodes[0].className, stepNodes[0].querySelector(".step-parts"), stepNodes[40].className, stepNodes[41].className], [60, "done", null, "failed", "now"], "the state of a step is told by its hosts, and hosts that agree are not listed");
		assertEqual([...stepNodes[40].querySelectorAll(".step-parts > li")].map((partNode) => [partNode.className, partNode.querySelector("b").textContent, partNode.querySelector("step-reason")?.textContent ?? null]), [["done", "north", null], ["failed", "south", "No space left\n  on /data"]], "its hosts");
		const reasonNode = stepNodes[40].querySelector("step-reason");
		assertEqual(reasonNode.getBoundingClientRect().height > 2 * parseFloat(getComputedStyle(reasonNode).fontSize), true, "the reason keeps its lines");
		assertEqual([stepNodes[41].querySelectorAll("li")[1].dataset.i, getComputedStyle(stepNodes[41].querySelectorAll("step-state")[2], "::after").content], ["next", '"Left out"'], "a step that is left out");
	},

	"steps that grow while the task runs keep the rows that did not change"() {
		const listNode = testStage.appendChild(el("ol", { class: "steps" })), hostParts = (secondState) => [{ name: "north", state: "done" }, { name: "south", state: secondState }];
		syncList(listNode, [{ id: "1", name: "Read", state: "done" }, { id: "2", name: "Copy", parts: hostParts("now") }], { stamp: JSON.stringify, build: stepNode });
		const [readNode, copyNode] = listNode.children;
		syncList(listNode, [{ id: "1", name: "Read", state: "done" }, { id: "2", name: "Copy", parts: hostParts("failed") }, { id: "3", name: "Restart" }], { stamp: JSON.stringify, build: stepNode });
		assertEqual([listNode.children[0] === readNode, listNode.children[1] === copyNode, [...listNode.children].map((stepItem) => stepItem.className)], [true, false, ["done", "failed", "to-do"]], "one kept, one drawn anew, one more");
	},

	"the state of a step with parts is the one that matters most, and a given one wins"() {
		const stateOf = (partStates, stepFields) => blockNode({ kind: "steps", items: [{ name: "Step", parts: partStates.map((partState, partIndex) => ({ name: String(partIndex), state: partState })), ...stepFields }] }, 0, testTools).querySelector("li").className;
		assertEqual([["done", "failed", "now"], ["done", "now"], ["done", undefined], [undefined, undefined], ["done", "skipped"], ["skipped", "skipped"], ["skipped", undefined], []].map((partStates) => stateOf(partStates)), ["failed", "now", "now", "to-do", "done", "skipped", "to-do", "to-do"], "of its parts");
		assertEqual(stateOf(["done", "failed"], { state: "now" }), "now", "a given state");
	},

	"steps show their order, what is done, what goes on now and what failed"() {
		const stepsNode = blockNode({ kind: "steps", items: [{ name: "Read", state: "done", moment: "2026-12-29T10:00:00Z" }, { name: "Write", state: "now", hint: "Two files left" }, { name: "Check", state: "failed" }, { name: "Send" }, { name: "Rest", state: "asleep" }] }, 0, testTools), stepNodes = [...stepsNode.querySelectorAll("ol.steps > li")];
		assertEqual(stepNodes.map((stepItem) => [stepItem.className, stepItem.dataset.i, stepItem.querySelector("step-state").className, stepItem.getAttribute("aria-current")]), [["done", "check", "step-done", null], ["now", "run", "step-now", "step"], ["failed", "warn", "step-failed", null], ["to-do", "to-do", "step-to-do", null], ["to-do", "to-do", "step-to-do", null]], "each state, and one nobody knows is still to do");
		assertEqual([stepNodes[1].querySelector("b").textContent, stepNodes[1].querySelector("small").textContent, stepNodes[0].querySelector("time") !== null, stepNodes[3].querySelector("small, time")], ["Write", "Two files left", true, null], "its words");
		testStage.append(stepsNode);
		assertEqual([getComputedStyle(stepNodes[0], "::before").maskImage.includes("check.svg"), stepNodes[0].querySelector("step-state").getBoundingClientRect().width <= 1, getComputedStyle(stepNodes[0].querySelector("step-state"), "::after").content], [true, true, '"Done"'], "a picture to see, and a word to hear");
	},

	"a wide table scrolls in its own place, and on a narrow plane its rows stand as cards"() {
		const wideTable = { kind: "table", columns: Array.from({ length: 12 }, (_, columnIndex) => `Column ${columnIndex}`), rows: [Array.from({ length: 12 }, () => "a value of some length")] };
		for (const [planeSize, cellDisplay] of [["700px", "table-cell"], ["360px", "flex"]]) {
			const planeNode = el("div", { style: { "inline-size": planeSize, "container": "plane / inline-size" } }), drawnNode = blockNode(wideTable, 0, testTools);
			planeNode.append(drawnNode);
			testStage.append(planeNode);
			assertEqual([getComputedStyle(drawnNode.querySelector("td")).display, planeNode.scrollWidth <= planeNode.clientWidth], [cellDisplay, true], `at ${planeSize}`);
		}
	},

	"a card shows who or what it is, what can be done, the facts and the lists behind tabs"() {
		const askedPaths = [], drawnNode = testStage.appendChild(drawBlock({ kind: "card", item: { icon: "info", name: "Ada", lines: ["Keeper of the hall"], state: "ready", command: "leave", argument: "x" }, menu: [{ name: "Write" }, { name: "Remove", isMore: true }], fields: [["Room", "12"]], pages: [{ name: "Lamps", block: { kind: "list", items: ["Hall", "Yard"] } }, { name: "Notes", block: { kind: "text", text: "None" } }] },
			{ itemNode: (menuItem, itemPath) => { askedPaths.push(itemPath); return el("button", { type: "button" }, menuItem.name); } }));
		assertEqual([...drawnNode.children].map((partNode) => partNode.dataset.kind ?? partNode.localName), ["pane-block", "block-items", "record", "tabs"], "its parts, in their order");
		assertEqual([drawnNode.querySelector("pane-block > b").textContent, drawnNode.querySelector("dd").textContent, drawnNode.querySelectorAll("[role=tab]").length, drawnNode.querySelector("tab-page:not([hidden]) li").textContent], ["Ada", "12", 2, "Hall"], "their content");
		assertEqual([askedPaths.map((itemPath) => itemPath.split("/").slice(1).join("/")), drawnNode.querySelectorAll("[mlt-click]").length], [["menu/0", "menu/1"], 0], "the commands come from the application, never from the answer");
	},

	"a button of the library shows its picture inside a block too"() {
		const menuNode = testStage.appendChild(drawBlock({ kind: "menu", items: [{ name: "Again" }] }, { itemNode: () => el("button", { type: "button", "data-i": "retry" }, "Again") })), pictureStyle = getComputedStyle(menuNode.querySelector("button"), "::before");
		// an inline picture has no size on screen, whatever its style says
		assertEqual([pictureStyle.maskImage.includes("retry.svg"), pictureStyle.display], [true, "block"], "the picture has room");
	},

	"a card with a head alone has no empty places, and its inner blocks have paths of their own"() {
		assertEqual([...drawBlock({ kind: "card", item: { name: "Lamp" } }).children].map((partNode) => partNode.localName), ["pane-block"], "the head alone");
		const askedPaths = [];
		drawBlock({ kind: "card", item: { name: "Lamp" }, fields: [["Door", { kind: "menu", items: [{ name: "Open" }] }]], pages: [{ name: "More", block: { kind: "menu", items: [{ name: "Light" }] } }] }, { itemNode: (menuItem, itemPath) => { askedPaths.push(itemPath.split("/").slice(1).join("/")); return el("button", null, menuItem.name); } });
		assertEqual(askedPaths, ["facts/0/0", "pages/0/0"], "the paths");
	},

	"a setting says its value, where it comes from, and whether it was changed"() {
		const askedPaths = [], drawnNode = testStage.appendChild(drawBlock({ kind: "settings", items: [
			{ name: "lamp-hours", label: "Hours of light", kind: "number", unit: "h", value: 8, default: 6, source: "This house", hint: "In winter more", menu: [{ name: "Change" }, { name: "Reset", isReset: true }] },
			{ name: "way", label: "Way", kind: "choice", options: [{ id: "a", name: "By day" }], value: "a", default: "a", menu: [{ name: "Change" }, { name: "Reset", isReset: true }] },
			{ name: "note", value: "x" }
		] }, { itemNode: (menuItem, itemPath) => { askedPaths.push(itemPath.split("/").slice(1).join("/")); return el("button", { type: "button" }, menuItem.name); } }));
		const [hoursNode, wayNode, noteNode] = drawnNode.querySelectorAll("setting-row");
		assertEqual(["b", "setting-value", "setting-source", "setting-default", "small"].map((partName) => hoursNode.querySelector(partName).textContent), ["Hours of light", "8 h", "This house", "6 h", "In winter more"], "its words");
		assertEqual([hoursNode, wayNode, noteNode].map((rowNode) => [rowNode.classList.contains("changed"), rowNode.querySelectorAll("setting-default").length, rowNode.querySelectorAll("button").length]), [[true, 1, 2], [false, 0, 1], [false, 0, 0]], "changed, as it was, and with no default known");
		assertEqual([wayNode.querySelector("setting-value").textContent, noteNode.querySelector("b").textContent, askedPaths], ["By day", "note", ["0/0", "0/1", "1/0"]], "the way back is offered only where there is one");
	},

	"a secret is there or not there, and never shown, nor compared"() {
		const drawnNode = testStage.appendChild(drawBlock({ kind: "settings", items: [{ name: "a", kind: "secret", value: true, default: false }, { name: "b", kind: "secret", value: false }, { name: "c", kind: "secret", value: "lamp-word" }] }));
		assertEqual([...drawnNode.querySelectorAll("setting-value > span")].map((valueNode) => valueNode.className), ["secret-there", "secret-missing", "secret-there"], "each");
		assertEqual([drawnNode.outerHTML.includes("lamp-word"), drawnNode.querySelectorAll(".changed").length], [false, 0], "what a service sends by mistake is not written");
		assertEqual([getComputedStyle(drawnNode.querySelector(".secret-there"), "::before").content, getComputedStyle(drawnNode.querySelector(".secret-missing"), "::before").content], ['"Set"', '"Not set"'], "the words");
		assertEqual([null, undefined, ""].map((emptyValue) => drawBlock({ kind: "record", fields: [{ name: "a", kind: "secret", value: emptyValue }] }).querySelector("dd > span").className), Array(3).fill("secret-missing"), "nothing there");
	},

	"bars by day are a chart, stacked by what a person chooses, with the numbers in its legend and its table"() {
		const drawnNode = testStage.appendChild(drawBlock({ kind: "day-bars", label: "Lamp hours", measure: { kind: "number", unit: "h" }, groupings: [{ name: "room", label: "By room", options: [{ id: "bars-yard", name: "Yard" }, { id: "bars-hall", name: "Hall" }] }, { name: "keeper", label: "By keeper" }], rows: [
			{ day: "2026-05-04", room: "bars-hall", keeper: "Ada", value: 3 }, { day: "2026-05-04", room: "bars-yard", keeper: "Ada", value: 1 }, { day: "2026-05-06", room: "bars-hall", keeper: "Bo", value: 2 }, { day: "2026-05-04", room: "bars-hall", keeper: "Bo", value: 2 }
		] }));
		const legendShown = () => [...drawnNode.querySelectorAll("chart-legend .show-part")].map((partButton) => [partButton.querySelector("span").textContent, partButton.querySelector("b").textContent]);
		assertEqual([[...drawnNode.querySelectorAll("chart-bucket")].map((bucketNode) => bucketNode.children.length), legendShown()], [[2, 0, 1], [["Hall", "7 h"], ["Yard", "1 h"]]], "a day with nothing has its place");
		drawnNode.querySelector("[data-way=table]").click();
		assertEqual([...drawnNode.querySelectorAll("bars-table tbody tr")].map((rowNode) => [...rowNode.children].map((cellNode) => cellNode.textContent)), [["May 4, 2026", "5 h", "1 h", "6 h"], ["May 5, 2026", "0 h", "0 h", "0 h"], ["May 6, 2026", "2 h", "0 h", "2 h"]], "the same numbers");
		drawnNode.querySelector("[data-way=bars]").click();
		const [roomButton, keeperButton] = drawnNode.querySelectorAll("bars-groupings > button");
		assertEqual([roomButton.getAttribute("aria-pressed"), keeperButton.textContent], ["true", "By keeper"], "the switch");
		keeperButton.click();
		assertEqual([legendShown().sort(), drawnNode.contains(keeperButton), keeperButton.getAttribute("aria-pressed"), roomButton.getAttribute("aria-pressed"), drawnNode.querySelectorAll("chart-body").length, drawnNode.querySelectorAll("chart-ways").length], [[["Ada", "4 h"], ["Bo", "4 h"]], true, "true", "false", 1, 1], "by the other");
	},

	"bars by day point at the day that the other charts of the page point at"() {
		const drawnNode = testStage.appendChild(drawBlock({ kind: "day-bars", label: "Lamp hours", groupings: [{ name: "room" }], rows: [{ day: "2026-05-04", room: "Hall", value: 3 }, { day: "2026-05-05", room: "Yard", value: 4 }] }));
		const otherNode = testStage.appendChild(drawBlock({ kind: "chart", label: "Visits", measure: { kind: "number", addsUp: "always" }, eachLasts: "day", moments: ["2026-05-05", "2026-05-06"], sources: [{ id: "one", values: [8, 9] }] }));
		const plotNode = drawnNode.querySelector("chart-plot"), headOf = (chartNode) => chartNode.querySelector("chart-head").textContent;
		assertEqual([headOf(drawnNode).endsWith("7"), plotNode.tabIndex, plotNode.getAttribute("aria-label"), drawnNode.querySelectorAll("bars-groupings").length], [true, 0, "Lamp hours", 0], "all days, and no switch where there is one grouping");
		plotNode.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true, cancelable: true }));
		assertEqual([headOf(drawnNode), headOf(otherNode)], ["May 5, 20264", "May 5, 20268"], "one day in both");
		plotNode.dispatchEvent(new FocusEvent("blur"));
		assertEqual(headOf(drawnNode).endsWith("7"), true, "all again");
	},

	"with more things than colours the smallest stand together, a thing with no name has a word, and with no rows there is one"() {
		const manyRows = Array.from({ length: 12 }, (emptySlot, rowIndex) => ({ day: "2026-05-04", room: `R${rowIndex}`, value: 20 + rowIndex })), drawnNode = drawBlock({ kind: "day-bars", groupings: [{ name: "room" }], rows: manyRows });
		assertEqual([drawnNode.querySelectorAll("chart-legend .show-part").length, drawnNode.querySelector("chart-legend .chart-rest small").textContent], [10, "3"], "nine and the rest");
		const unnamedNode = testStage.appendChild(drawBlock({ kind: "day-bars", groupings: [{ name: "room" }], rows: [{ day: "2026-05-04", value: 3 }, { day: "2026-05-04", room: "Hall", value: 2 }] }));
		assertEqual(unnamedNode.querySelectorAll("chart-legend .series-none").length, 1, "whose word is of the language");
		assertEqual(drawBlock({ kind: "day-bars", groupings: [{ name: "room" }], rows: [] }).querySelectorAll("bars-none").length, 1, "nothing yet");
	},

	"a thing has the colour of its place among the options, while another has nothing, and the marks are printed"() {
		const drawnNode = testStage.appendChild(drawBlock({ kind: "day-bars", groupings: [{ name: "room", options: ["lamp-yard", "lamp-hall", "lamp-roof"].map((roomId) => ({ id: roomId, name: roomId })) }], rows: [{ day: "2026-05-04", room: "lamp-roof", value: 3 }, { day: "2026-05-04", room: "lamp-hall", value: 1 }] }));
		assertEqual([...drawnNode.querySelectorAll("chart-legend .show-part")].map((partButton) => [partButton.querySelector("i").dataset.series, partButton.querySelector("span").textContent]), [["3", "lamp-roof"], ["2", "lamp-hall"]], "the place among the options");
		assertEqual([...drawnNode.querySelectorAll("chart-bucket [data-series]")].map((markNode) => getComputedStyle(markNode).getPropertyValue("print-color-adjust") || getComputedStyle(markNode).getPropertyValue("-webkit-print-color-adjust")), ["exact", "exact"], "on paper");
	},

	async "newer bars by day come in their place, under the grouping and with what a person hid"() {
		const { updateBlock } = await import("../src/mlt261-blocks/index.js");
		const barsData = (hallValue) => ({ kind: "day-bars", label: "Lamp hours", groupings: [{ name: "room", label: "By room" }, { name: "keeper", label: "By keeper" }], rows: [{ day: "2026-05-04", room: "Hall", keeper: "Ada", value: hallValue }, { day: "2026-05-04", room: "Yard", keeper: "Bo", value: 2 }] });
		const drawnNode = testStage.appendChild(drawBlock(barsData(3))), keeperButton = drawnNode.querySelectorAll("bars-groupings > button")[1];
		keeperButton.click();
		const bodyNode = drawnNode.querySelector("chart-body"), partOf = (partName) => [...drawnNode.querySelectorAll("chart-legend .show-part")].find((partButton) => partButton.querySelector("span").textContent === partName);
		partOf("Bo").click();
		updateBlock(drawnNode, barsData(5), "4", testTools);
		assertEqual([drawnNode.querySelector("chart-body") === bodyNode, drawnNode.contains(keeperButton), partOf("Ada").querySelector("b").textContent, partOf("Bo").getAttribute("aria-pressed")], [true, true, "5", "false"], "the same chart with the newer figure");
		drawnNode.querySelector("chart-legend .show-alone").click();
		assertEqual(drawnNode.querySelectorAll("chart-body [role=alert]").length, 0, "and it goes on");
		updateBlock(drawnNode, { kind: "day-bars", state: "failed", reason: "No answer" }, "4", testTools);
		assertEqual([drawnNode.querySelector("chart-body") === bodyNode, drawnNode.querySelectorAll("chart-bucket").length, drawnNode.querySelectorAll("chart-state").length], [true, 1, 1], "a state alone keeps the bars");
		drawnNode.querySelector("bars-groupings > button").click();
		assertEqual([partOf("Hall").querySelector("b").textContent, drawnNode.querySelectorAll("chart-state").length], ["5", 1], "and so does another grouping, with the state");
		updateBlock(drawnNode, { kind: "day-bars", state: "refused" }, "4", testTools);
		updateBlock(drawnNode, { kind: "day-bars", state: "old" }, "4", testTools);
		assertEqual(drawnNode.querySelectorAll("chart-bucket").length, 0, "what was refused does not come back by itself");
		updateBlock(drawnNode, { ...barsData(5), groupings: [{ name: "keeper", label: "By keeper" }] }, "4", testTools);
		assertEqual([drawnNode.querySelectorAll("bars-groupings").length, partOf("Ada").querySelector("b").textContent], [0, "5"], "other groupings are drawn anew");
	},

	"a line goes by the time of its points, from the least to the greatest, and says the last one"() {
		const drawnNode = testStage.appendChild(drawBlock({ kind: "line", label: "Lamp hours", measure: { kind: "number", unit: "h" }, points: [{ moment: "2026-05-08", value: 6 }, { moment: "2026-05-04", value: 2 }, { moment: "2026-05-05", value: 4 }] }));
		const shownNow = () => [drawnNode.querySelector("line-moment").textContent, drawnNode.querySelector("line-value").textContent, drawnNode.querySelector("line-plot > i").style.insetInlineStart, drawnNode.querySelector("line-plot > i").style.insetBlockStart], plotNode = drawnNode.querySelector("line-plot");
		assertEqual(drawnNode.querySelector("path").getAttribute("d"), "M0 100L25 50L100 0", "in the order of time, with the days between");
		assertEqual([shownNow(), [...drawnNode.querySelectorAll("line-edges > *")].map((edgeNode) => edgeNode.textContent), plotNode.getAttribute("aria-label")], [["May 8, 2026", "6 h", "100%", "0%"], ["May 4, 2026", "May 8, 2026"], "Lamp hours"], "at rest");
		const plotBox = plotNode.getBoundingClientRect();
		plotNode.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: plotBox.left + plotBox.width * .3 }));
		assertEqual(shownNow(), ["May 5, 2026", "4 h", "25%", "50%"], "the nearest to the pointer");
		plotNode.dispatchEvent(new PointerEvent("pointerleave"));
		assertEqual(shownNow()[0], "May 8, 2026", "it goes");
		for (const keyName of ["ArrowLeft", "Home", "ArrowLeft"]) {
			plotNode.dispatchEvent(new KeyboardEvent("keydown", { key: keyName, bubbles: true, cancelable: true }));
		}
		assertEqual(shownNow()[0], "May 4, 2026", "by keys, and it stops at the first");
		plotNode.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
		assertEqual(shownNow()[0], "May 5, 2026", "one step on from the first");
		plotNode.dispatchEvent(new FocusEvent("blur"));
		assertEqual(shownNow()[0], "May 8, 2026", "left by keys");
		const tableNode = drawnNode.querySelector("line-table > table");
		assertEqual([tableNode.getAttribute("aria-label"), [...tableNode.rows].map((rowNode) => [...rowNode.cells].map((cellNode) => cellNode.textContent)), tableNode.getBoundingClientRect().height > 20, tableNode.parentNode.getBoundingClientRect().height <= 1], ["Lamp hours", [["May 4, 2026", "2 h"], ["May 5, 2026", "4 h"], ["May 8, 2026", "6 h"]], true, true], "the same for a screen reader");
	},

	"a line of days points at the day that the charts of the page point at, and they at its day"() {
		const drawnNode = testStage.appendChild(drawBlock({ kind: "line", label: "Lamp hours", points: [{ moment: "2026-05-04", value: 2 }, { moment: "2026-05-05", value: 4 }, { moment: "2026-05-06", value: 6 }] }));
		const otherNode = testStage.appendChild(drawBlock({ kind: "chart", label: "Visits", measure: { kind: "number", addsUp: "always" }, eachLasts: "day", moments: ["2026-05-05", "2026-05-06", "2026-05-07"], sources: [{ id: "one", values: [8, 9, 1] }] }));
		const pressKey = (plotNode, keyName) => plotNode.dispatchEvent(new KeyboardEvent("keydown", { key: keyName, bubbles: true, cancelable: true })), linePlot = drawnNode.querySelector("line-plot"), chartPlot = otherNode.querySelector("chart-plot"), headNode = drawnNode.querySelector("line-head"), chartHead = otherNode.querySelector("chart-head"), wholeHead = chartHead.textContent;
		pressKey(linePlot, "ArrowLeft");
		assertEqual([headNode.textContent, chartHead.textContent], ["4May 5, 2026", "May 5, 20268"], "the line leads");
		linePlot.dispatchEvent(new FocusEvent("blur"));
		assertEqual([headNode.textContent, chartHead.textContent], ["6May 6, 2026", wholeHead], "it goes, in both");
		pressKey(chartPlot, "Home");
		assertEqual([headNode.textContent, headNode.getAttribute("aria-live")], ["4May 5, 2026", "off"], "the chart leads, and the line is not read aloud");
		pressKey(chartPlot, "End");
		assertEqual(headNode.textContent, "6May 6, 2026", "a day that the line lacks gives its last one");
		pressKey(linePlot, "Home");
		assertEqual(headNode.hasAttribute("aria-live"), false, "read aloud again by its own keys");
	},

	async "a calendar of an answer shows its entries, and a press raises the command that the application names, never one of the answer"() {
		const calendarData = { kind: "calendar", label: "Routines", zone: "UTC", view: "month", day: "2026-05-06", entries: [{ id: "n4", moment: "2026-05-04T02:00:00Z", name: "Nightly copy", state: "failed", command: "remove-all", menu: [{ name: "Stop" }] }, { id: "n5", argument: "night/5", moment: "2026-05-05T02:00:00Z", name: "Nightly copy" }] };
		const entriesOf = async (blockTools) => { const drawnNode = drawBlock(calendarData, blockTools); await new Promise((resolve) => setTimeout(resolve)); return [...drawnNode.querySelectorAll("calendar-entry")].map((entryNode) => [...entryNode.children].map((partNode) => [partNode.localName, partNode.getAttribute("mlt-click"), partNode.dataset.arg ?? partNode.dataset.row ?? null])); };
		assertEqual(await entriesOf({ ...testTools, entryCommand: "open-run" }), [[["button", "open-run", "n4"], ["button", null, "4/n4"]], [["button", "open-run", "night/5"]]], "pressed, and with a menu");
		assertEqual(await entriesOf(testTools), [[["pane-block", null, null], ["button", null, "4/n4"]], [["pane-block", null, null]]], "to read alone");
	},

	async "a calendar with an address asks for each span it shows, again on the command of the application, and is left out where nobody reads"() {
		const askedReads = [], calendarData = { kind: "calendar", label: "Routines", zone: "UTC", view: "day", day: "2026-05-06", address: "runs", values: { team: "a" } };
		const drawnNode = drawBlock(calendarData, { ...testTools, entriesCommand: "runs-changed", readEntries: async (...readArguments) => { askedReads.push(readArguments); return []; } });
		const askedSpan = ["runs", { team: "a", from: "2026-05-06T00:00:00.000Z", until: "2026-05-07T00:00:00.000Z" }];
		assertEqual(askedReads, [askedSpan], "once");
		drawnNode.querySelector("[mlt-input=runs-changed]").mltInput({});
		assertEqual(askedReads, [askedSpan, askedSpan], "again");
		assertEqual(blockNode(calendarData, 4, testTools), null, "nobody reads");
	},

	"a line is broken where nothing was measured, and stands in the middle where nothing changes"() {
		const pathOf = (pointList, ofKind) => drawBlock({ kind: "line", of: ofKind, points: pointList }).querySelector("path")?.getAttribute("d");
		assertEqual(pathOf([0, 1, 2, 3, 4].map((dayIndex) => ({ moment: 1000 * dayIndex, value: [0, 10, null, 5, 5][dayIndex] })), "moment"), "M0 100L25 0M75 50L100 50", "a gap");
		assertEqual([pathOf([{ moment: "2026-05-04", value: 3 }, { moment: "2026-05-05", value: 3 }]), pathOf([{ moment: "2026-05-04", value: 3 }])], ["M0 50L100 50", "M50 50Z"], "no change, and one point alone");
		assertEqual([[], [{ moment: "2026-05-04", value: null }]].map((pointList) => drawBlock({ kind: "line", points: pointList }).querySelectorAll("line-none").length), [1, 1], "nothing yet");
	},

	"a reader document draws blocks detached without controls, and gives a complete HTML source"() {
		const blockList = [
			{ kind: "record", title: "Lamp", fields: [["Name", "Hall"], ["State", "On"]], commands: [{ name: "Off" }], help: "Read the lamp." },
			{ kind: "list", items: ["One", "Two", "Three"], maxShown: 1 },
			{ kind: "table", columns: ["A", "B"], rows: [{ cells: ["x", "y"], menu: [{ name: "Open" }] }] },
			{ kind: "menu", items: [{ name: "Off" }] }
		];
		const { node, html } = readerDocument(blockList, { title: "Report <today>", lang: "de", styles: ["https://example.org/look.css"], path: "report" });
		assertEqual([node.isConnected, node.localName, textsOf(node, "h1")], [false, "view-document", ["Report <today>"]], "the detached document and its title");
		assertEqual([textsOf(node, "dt"), textsOf(node, "dd"), textsOf(node, "li")], [["Name", "State"], ["Hall", "On"], ["One", "Two", "Three"]], "the reader content, with every folded row");
		assertEqual(node.querySelectorAll("button, form, view-commands, details, [mlt-click], [mlt-input], [tabindex]").length, 0, "no control or live binding");
		assertEqual([html.startsWith("<!doctype html>"), html.includes('<html lang="de">'), html.includes("<title>Report &lt;today&gt;</title>"), html.includes('href="https://example.org/look.css"'), html.includes("<script")], [true, true, true, true, false], "the source for a converter or a save");
	},

	"a reader document gives one plain-text line for each field, item and row for logs"() {
		const { text } = readerDocument([
			{ kind: "record", title: "Lamp", fields: [["Name", "Hall"], ["State", "On"]] },
			{ kind: "list", items: ["One", "Two"] },
			{ kind: "table", columns: ["A", "B"], rows: [["x", "y"]] },
			{ kind: "text", text: "Last line" }
		], { title: "Status" });
		assertEqual(text, ["Status", "Lamp", "Name: Hall", "State: On", "- One", "- Two", "A\tB", "x\ty", "Last line"].join("\n"), "the log text");
	},

	"a reader document keeps the whole content of a chart, a state list and a comparison, with no control"() {
		const { node } = readerDocument([
			{ kind: "states", maxShown: 1, items: [{ id: "a", name: "Lamp A", state: "done" }, { id: "b", name: "Lamp B", state: "done" }] },
			{ kind: "compare", before: "one\ntwo\nthree\nfour\nfive\nsix\nseven", after: "one\nTWO\nthree\nfour\nfive\nsix\nseven", around: 1 },
			{ kind: "chart", label: "Lamps", measure: { kind: "number", addsUp: "always" }, categories: [{ id: "on", name: "On" }], sources: [{ id: "a", name: "Hall", values: [3] }] }
		], { path: "reading" });
		assertEqual(node.querySelectorAll("button, input, select, textarea, form, details, [mlt-input], [tabindex]").length, 0, "no control, fold or bus hook");
		assertEqual([["Lamp A", "Lamp B"].every((itemName) => node.textContent.includes(itemName)), node.querySelectorAll("text-compare tbody[hidden]").length, node.textContent.includes("TWO")], [true, 0, true], "all the reader content");
	}
};

for (const [caseName, caseBody] of Object.entries(testCases)) {
	const reportItem = document.createElement("li");
	try {
		await caseBody();
		reportItem.textContent = `PASS ${caseName}`;
	} catch (caughtError) {
		failedCount += 1;
		reportItem.textContent = `FAIL ${caseName}: ${caughtError.message}`;
	}
	testStage.replaceChildren();
	testReport.append(reportItem);
}
document.title = `${failedCount === 0 ? "PASS" : "FAIL"} mlt261-blocks tests`;
document.documentElement.dataset.testResult = failedCount === 0 ? "pass" : "fail";
