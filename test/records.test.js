// Runs in records.html. A test passes when its function returns, and fails when it throws.

import * as mlt from "../src/mlt261/index.js";

const { el } = mlt, testReport = document.getElementById("testReport"), testStage = document.getElementById("testStage");
let failedCount = 0;

function assertEqual(actualValue, expectedValue, checkedMatter) {
	const [actualText, expectedText] = [JSON.stringify(actualValue), JSON.stringify(expectedValue)];
	if (actualText !== expectedText) {
		throw new Error(`${checkedMatter}: expected ${expectedText}, got ${actualText}`);
	}
}

const LOG_COLUMNS = [
	{ name: "at", kind: "day", label: "Day", canSort: true },
	{ name: "who", label: "Who", canSort: true, canFilter: true },
	{ name: "state", kind: "choice", label: "State", options: [{ id: "on", name: "Lit" }, { id: "off", name: "Dark" }], canFilter: true },
	{ name: "hours", kind: "number", label: "Hours", canSort: true }
];
const LOG_ROWS = [
	{ id: "a", cells: { at: "2026-05-04", who: "Zoe", state: "on", hours: 10 } },
	{ id: "b", cells: { at: "2026-05-05", who: "ada", state: "off", hours: 9 } },
	{ id: "c", cells: { at: "2026-05-06", who: "Bert", state: "on" }, isMarked: true }
];
const drawTable = (tableTools = {}) => {
	const hostNode = testStage.appendChild(el("div"));
	return { hostNode, recordTable: new mlt.RecordTable(hostNode, { label: "Lamp log", columns: LOG_COLUMNS, ...tableTools }) };
};
const shownWho = (hostNode) => [...hostNode.querySelectorAll("tbody > tr:not([inert])")].map((rowNode) => rowNode.querySelector("[data-column=Who]").textContent);
const headButton = (hostNode, headText) => [...hostNode.querySelectorAll("th > button")].find((buttonNode) => buttonNode.textContent === headText);
const typeInto = (fieldNode, fieldValue) => { fieldNode.value = fieldValue; fieldNode.dispatchEvent(new Event("input", { bubbles: true })); fieldNode.dispatchEvent(new Event("change", { bubbles: true })); };
const waitUntil = async (isTrue, checkedMatter) => { const lastMoment = Date.now() + 3000; while (!isTrue()) { if (Date.now() > lastMoment) { throw new Error(`${checkedMatter}: never came`); } await new Promise((shortWait) => setTimeout(shortWait, 20)); } };
/** A service with more rows than it sends at once. Each ask is kept, and answered where the case says so. */
const slowService = () => { const askedPages = []; return { askedPages, readPage: (pageRequest) => new Promise((resolve, reject) => askedPages.push({ pageRequest, resolve, reject })) }; };

const TREND_COLUMNS = [{ name: "who", label: "Who" }, { name: "used", kind: "line", label: "Used", measure: { kind: "number", unit: "h" }, canSort: true }];
const trendCell = (hostNode, rowId) => hostNode.querySelector(`tr[data-row="${rowId}"] > [data-kind="line"]`);

const testCases = {
	"a cell of the kind line has a small line over time, its last amount, and its ends in words"() {
		const { hostNode, recordTable } = drawTable({ columns: TREND_COLUMNS });
		recordTable.show([
			{ id: "a", cells: { who: "Ada", used: [{ moment: "2026-05-08", value: 6 }, { moment: "2026-05-04", value: 2 }, { moment: "2026-05-06", value: null }, { moment: "2026-05-05", value: 4 }] } },
			{ id: "b", cells: { who: "Ben", used: [{ moment: "2026-05-04", value: 3 }] } },
			{ id: "c", cells: { who: "Cid", used: [] } },
			{ id: "d", cells: { who: "Dora", used: [{ moment: "2026-05-04", value: null }] } },
			{ id: "e", cells: { who: "Eva", used: "not counted" } },
			{ id: "f", cells: { who: "Finn", used: [{ moment: "some day", value: 9 }, { moment: "2026-05-04", value: 1 }] } }
		]);
		assertEqual(["a", "b", "c", "d", "e", "f"].map((rowId) => trendCell(hostNode, rowId).textContent), ["6 h", "3 h", "", "", "not counted", "1 h"], "the last amount that is known");
		assertEqual(["a", "b", "f"].map((rowId) => trendCell(hostNode, rowId).querySelector("path").getAttribute("d")), ["M0 100L25 50M100 0Z", "M50 50Z", "M50 50Z"], "by time, with a gap where nothing is known");
		const plotNode = trendCell(hostNode, "a").querySelector("line-plot"), dayText = (dayValue) => mlt.valueNode(dayValue, { kind: "day" }).textContent;
		assertEqual([plotNode.getAttribute("role"), plotNode.getAttribute("aria-label"), plotNode.title], ["img", ...Array(2).fill(`${dayText("2026-05-04")} – ${dayText("2026-05-08")}: 2 h – 6 h`)], "for a screen reader and for the pointer");
		assertEqual(trendCell(hostNode, "b").querySelector("line-plot").title, `${dayText("2026-05-04")}: 3 h`, "one day is said once");
		assertEqual([plotNode.querySelector("i").style.insetInlineStart, plotNode.querySelector("i").style.insetBlockStart], ["100%", "0%"], "the mark stands at the last amount");
	},

	"a small line has a size of its own in a cell, and makes no row higher"() {
		const { hostNode, recordTable } = drawTable({ columns: TREND_COLUMNS });
		recordTable.show([{ id: "a", cells: { who: "Ada", used: [{ moment: "2026-05-04", value: 2 }, { moment: "2026-05-05", value: 4 }] } }, { id: "b", cells: { who: "Ben" } }]);
		const { offsetWidth: plotWidth, offsetHeight: plotHeight } = trendCell(hostNode, "a").querySelector("line-plot"), rowHeights = ["a", "b"].map((rowId) => trendCell(hostNode, rowId).parentNode.offsetHeight);
		assertEqual([plotWidth > 50, plotWidth < 160, plotHeight > 10, rowHeights[0] - rowHeights[1] < 2], [true, true, true, true], `${plotWidth} by ${plotHeight}, rows of ${rowHeights}`);
	},

	"rows are put in order by the last amount of their line, with those that have none at the end"() {
		const { hostNode, recordTable } = drawTable({ columns: TREND_COLUMNS });
		recordTable.show([["Ada", [[4, 9], [5, 2]]], ["Ben", []], ["Cid", [[5, 10], [4, 1]]], ["Dora", [[4, 5], [5, null]]]].map(([whoName, dayAmounts]) => ({ id: whoName, cells: { who: whoName, used: dayAmounts.map(([dayNumber, dayAmount]) => ({ moment: `2026-05-0${dayNumber}`, value: dayAmount })) } })));
		headButton(hostNode, "Used").click();
		assertEqual(shownWho(hostNode), ["Ada", "Dora", "Cid", "Ben"], "up");
		headButton(hostNode, "Used").click();
		assertEqual(shownWho(hostNode), ["Cid", "Dora", "Ada", "Ben"], "down");
	},

	"a table has its name, its heads, its rows, the count and the marked row"() {
		const { hostNode, recordTable } = drawTable();
		recordTable.show(LOG_ROWS);
		assertEqual([hostNode.querySelector("table").getAttribute("aria-label"), [...hostNode.querySelectorAll("th")].map((headNode) => headNode.textContent), shownWho(hostNode)], ["Lamp log", ["Day", "Who", "State", "Hours"], ["Zoe", "ada", "Bert"]], "what stands there");
		assertEqual([hostNode.querySelector("record-count").textContent, getComputedStyle(hostNode.querySelector("record-count"), "::before").content, [...hostNode.querySelectorAll("tbody > tr")].map((rowNode) => rowNode.getAttribute("aria-current"))], ["3", '"Found: "', [null, null, "true"]], "the count and the mark");
		assertEqual(hostNode.querySelectorAll("tbody input, picked-bar:not([hidden]), .button-show-more:not([hidden])").length, 0, "nothing to pick and no more to read");
	},

	"the filter of a column has a cross while there is a text, and the cross shows every row again"() {
		const { hostNode, recordTable } = drawTable();
		recordTable.show(LOG_ROWS);
		const fieldNode = hostNode.querySelector("search-field"), crossNode = fieldNode.querySelector(".button-clear"), inputNode = fieldNode.querySelector("input");
		assertEqual([Boolean(crossNode), crossNode?.offsetWidth], [true, 0], "nothing to clear");
		typeInto(inputNode, "zo");
		assertEqual([shownWho(hostNode), crossNode.offsetWidth > 0], [["Zoe"], true], "filtered");
		crossNode.click();
		assertEqual([shownWho(hostNode), inputNode.value, crossNode.offsetWidth, document.activeElement === inputNode], [["Zoe", "ada", "Bert"], "", 0, true], "cleared");
	},

	"a press on a head orders by the value, turns at the second press, and what has no value stands last"() {
		const { hostNode, recordTable } = drawTable({ order: { by: "at", isDown: true } });
		recordTable.show(LOG_ROWS);
		const sortNow = () => [...hostNode.querySelectorAll("th")].map((headNode) => headNode.getAttribute("aria-sort"));
		assertEqual([shownWho(hostNode), sortNow()], [["Bert", "ada", "Zoe"], ["descending", null, null, null]], "as it was asked for");
		headButton(hostNode, "Who").click();
		assertEqual([shownWho(hostNode), sortNow()], [["ada", "Bert", "Zoe"], [null, "ascending", null, null]], "by a text, whatever its letters");
		headButton(hostNode, "Hours").click();
		assertEqual(shownWho(hostNode), ["ada", "Zoe", "Bert"], "9 is less than 10, and nothing is last");
		headButton(hostNode, "Hours").click();
		assertEqual([shownWho(hostNode), sortNow()], [["Zoe", "ada", "Bert"], [null, null, null, "descending"]], "turned, and nothing is last again");
		recordTable.show([-1, -3, 2].map((hourCount) => ({ id: String(hourCount), cells: { who: String(hourCount), hours: hourCount } })));
		assertEqual(shownWho(hostNode), ["2", "-1", "-3"], "below zero too");
		assertEqual(headButton(hostNode, "State"), undefined, "a column that is not to be ordered has no button");
	},

	"a filter finds in the text of a column or by its option, two hold together, and nothing found is said"() {
		const { hostNode, recordTable } = drawTable();
		recordTable.show(LOG_ROWS);
		const [textField, choiceField] = hostNode.querySelectorAll("record-bar :is(input[type=search], record-filter > select)");
		assertEqual([textField.getAttribute("aria-label"), choiceField.getAttribute("aria-label"), [...choiceField.options].map((optionNode) => optionNode.textContent)], ["Who", "State", ["State", "Lit", "Dark"]], "the filters");
		typeInto(textField, " E");
		assertEqual([shownWho(hostNode), hostNode.querySelector("record-count").textContent], [["Zoe", "Bert"], "2"], "by a text");
		typeInto(textField, "zO");
		assertEqual(shownWho(hostNode), ["Zoe"], "whatever its letters");
		typeInto(textField, "e");
		typeInto(choiceField, "off");
		assertEqual([shownWho(hostNode), hostNode.querySelectorAll("p.find-none:not([hidden])").length], [[], 1], "by both");
		typeInto(textField, "");
		assertEqual([shownWho(hostNode), hostNode.querySelectorAll("p.find-none:not([hidden])").length], [["ada"], 0], "by the option alone");
	},

	async "where the service has more, it orders and filters, and brings the next page after the last row"() {
		const { askedPages, readPage } = slowService(), { hostNode, recordTable } = drawTable({ readPage, order: { by: "at", isDown: false } }), moreButton = hostNode.querySelector(".button-show-more");
		recordTable.show(LOG_ROWS.slice(0, 2), { hasMore: true, total: 40 });
		assertEqual([hostNode.querySelector("record-count").textContent, moreButton.hidden], ["2 / 40", false], "a part of the whole");
		moreButton.click();
		moreButton.click();
		assertEqual([askedPages.map(({ pageRequest }) => pageRequest), hostNode.querySelector("record-table").getAttribute("aria-busy")], [[{ order: { by: "at", isDown: false }, filters: {}, from: 2 }], "true"], "one ask at a time");
		askedPages[0].resolve({ rows: [LOG_ROWS[1], LOG_ROWS[2]], hasMore: true, total: 40 });
		await waitUntil(() => shownWho(hostNode).length === 3, "the next page");
		assertEqual([shownWho(hostNode), hostNode.querySelector("record-table").getAttribute("aria-busy")], [["Zoe", "ada", "Bert"], null], "a row that came twice stands once");
		headButton(hostNode, "Who").click();
		typeInto(hostNode.querySelector("record-filter > select"), "on");
		assertEqual([shownWho(hostNode), askedPages.slice(1).map(({ pageRequest }) => pageRequest)], [["Zoe", "ada", "Bert"], [{ order: { by: "who", isDown: false }, filters: {}, from: 0 }, { order: { by: "who", isDown: false }, filters: { state: "on" }, from: 0 }]], "the rows stand until the answer");
		askedPages[2].resolve({ rows: [LOG_ROWS[2]], hasMore: false, total: 1 });
		await waitUntil(() => shownWho(hostNode).length === 1, "the answer");
		askedPages[1].resolve({ rows: LOG_ROWS, hasMore: true });
		await new Promise((shortWait) => setTimeout(shortWait, 30));
		assertEqual([shownWho(hostNode), hostNode.querySelector("record-count").textContent, moreButton.hidden], [["Bert"], "1", true], "an older answer is dropped");
		typeInto(hostNode.querySelector("record-filter > select"), "");
		assertEqual(askedPages.at(-1).pageRequest.filters, {}, "the found ones are not the whole, so it is asked again");
	},

	async "a text is asked for once the typing rests, and a refusal keeps the rows and can be tried again"() {
		const { askedPages, readPage } = slowService(), { hostNode, recordTable } = drawTable({ readPage }), textField = hostNode.querySelector("input[type=search]");
		recordTable.show(LOG_ROWS, { hasMore: true });
		assertEqual(hostNode.querySelector("record-count").textContent, "3+", "no total is known");
		typeInto(textField, "a");
		typeInto(textField, "ad");
		assertEqual(askedPages.length, 0, "while typing");
		await waitUntil(() => askedPages.length > 0, "the ask");
		assertEqual(askedPages.map(({ pageRequest }) => pageRequest.filters), [{ who: "ad" }], "once");
		askedPages[0].reject(new Error("The hall does not answer"));
		await waitUntil(() => hostNode.querySelector("record-fault"), "the refusal");
		assertEqual([hostNode.querySelector("record-fault > span").textContent, shownWho(hostNode).length], ["The hall does not answer", 3], "why, over the rows");
		hostNode.querySelector("record-fault .button-retry").click();
		assertEqual([askedPages.length, askedPages[1].pageRequest.filters, hostNode.querySelector("record-fault")], [2, { who: "ad" }, null], "again");
		askedPages[1].resolve({ rows: [LOG_ROWS[1]] });
		await waitUntil(() => shownWho(hostNode).length === 1, "the answer");
		const refreshDone = recordTable.refresh();
		assertEqual(askedPages[2].pageRequest, { order: null, filters: { who: "ad" }, from: 0, count: 1 }, "as many as there were");
		askedPages[2].resolve({ rows: [LOG_ROWS[1]] });
		await refreshDone;
	},

	"several rows are picked, one act has them all, and a row out of sight is picked no more"() {
		const actedRows = [], { hostNode, recordTable } = drawTable({ actNodes: (pickedRows) => [el("button", { type: "button", class: "act", onClick: () => actedRows.push(pickedRows.map(({ id }) => id)) }, "Off")] });
		recordTable.show(LOG_ROWS);
		const pickBoxes = () => [...hostNode.querySelectorAll("tbody input")], allBox = hostNode.querySelector(".pick-all input"), pickedBar = hostNode.querySelector("picked-bar");
		assertEqual([pickedBar.hidden, pickBoxes().map((pickBox) => pickBox.getAttribute("aria-label"))], [true, ["May 4, 2026", "May 5, 2026", "May 6, 2026"]], "at first");
		pickBoxes()[1].click();
		assertEqual([pickedBar.hidden, pickedBar.querySelector("picked-count").textContent, allBox.indeterminate, hostNode.querySelectorAll("tr.picked").length], [false, "1", true, 1], "one");
		allBox.click();
		hostNode.querySelector(".act").click();
		assertEqual([actedRows, allBox.checked, allBox.indeterminate], [[["a", "b", "c"]], true, false], "all");
		typeInto(hostNode.querySelector("record-filter > select"), "on");
		hostNode.querySelector(".act").click();
		assertEqual([actedRows.at(-1), pickedBar.querySelector("picked-count").textContent], [["a", "c"], "2"], "only what is seen");
		typeInto(hostNode.querySelector("record-filter > select"), "");
		assertEqual(recordTable.pickedRows.map(({ id }) => id), ["a", "c"], "what came back is not picked by itself");
		recordTable.show(LOG_ROWS.slice(1));
		assertEqual(recordTable.pickedRows.map(({ id }) => id), ["c"], "a row that is gone");
		pickedBar.querySelector(".button-clear").click();
		assertEqual([recordTable.pickedRows, pickedBar.hidden, hostNode.querySelectorAll("tr.picked, tbody input:checked").length], [[], true, 0], "none");
	},

	async "a button that goes away by its press leaves the focus in the table"() {
		const actNodes = () => [el("button", { type: "button", class: "act" }, "Off")], { hostNode: pickHost, recordTable: pickTable } = drawTable({ actNodes });
		pickTable.show(LOG_ROWS);
		pickHost.querySelector("tbody input").click();
		const actButton = pickHost.querySelector(".act");
		actButton.focus();
		pickTable.show(LOG_ROWS.map((rowData) => ({ ...rowData })));
		assertEqual(document.activeElement === actButton, true, "newer data with the same picked rows leaves their buttons alone");
		pickTable.unpick();
		assertEqual(document.activeElement === pickHost.querySelector(".pick-all input"), true, "the bar of the picked rows goes, and the box for all has the focus");

		const { askedPages, readPage } = slowService(), { hostNode, recordTable } = drawTable({ readPage }), moreButton = hostNode.querySelector(".button-show-more"), tableNode = hostNode.querySelector("record-table");
		const pressButton = (pressedButton) => { pressedButton.focus(); pressedButton.click(); };
		recordTable.show(LOG_ROWS.slice(0, 2), { hasMore: true });
		pressButton(moreButton);
		askedPages[0].reject(new Error("The hall does not answer"));
		await waitUntil(() => hostNode.querySelector("record-fault"), "the refusal");
		pressButton(hostNode.querySelector(".button-retry"));
		assertEqual(document.activeElement === tableNode, true, "the table holds the focus while it asks again");
		askedPages[1].reject(new Error("The hall does not answer"));
		await waitUntil(() => hostNode.querySelector("record-fault"), "the second refusal");
		assertEqual(document.activeElement === hostNode.querySelector(".button-retry"), true, "refused again, the button has it back");
		pressButton(moreButton);
		askedPages[2].resolve({ rows: [LOG_ROWS[2]], hasMore: false });
		await waitUntil(() => moreButton.hidden, "the last page");
		assertEqual(document.activeElement === hostNode.querySelectorAll("tbody > tr")[1], true, "the last of the rows before, so the next key goes into the new ones");
	},

	"a box to pick and a choice are drawn as such, and each button has its picture beside its word"() {
		const { hostNode, recordTable } = drawTable({ order: { by: "at", isDown: false }, readPage: () => new Promise(() => {}), actNodes: () => [mlt.buttonNode("remove")], menuNode: () => mlt.buttonNode("menu") });
		recordTable.show(LOG_ROWS, { hasMore: true });
		hostNode.querySelector(".row-pick > input").click();
		Object.assign(hostNode.style, { containerName: "plane", containerType: "inline-size", inlineSize: "320px" });
		assertEqual([...hostNode.querySelectorAll("input[type=checkbox], select")].filter((fieldNode) => getComputedStyle(fieldNode).appearance === "none").length, 0, "fields nobody would know");
		const pictureButtons = [...hostNode.querySelectorAll("button[data-i]")].filter((buttonNode) => buttonNode.checkVisibility());
		assertEqual([pictureButtons.length > 5, pictureButtons.filter((buttonNode) => parseFloat(getComputedStyle(buttonNode, "::before").width) < 5 || !getComputedStyle(buttonNode).display.includes("flex")).map((buttonNode) => buttonNode.className)], [true, []], "buttons with no picture");
	},

	"a row opens by its first cell and has its menu, and only a row that changed is drawn anew"() {
		const { hostNode, recordTable } = drawTable({ menuNode: ({ id }) => id !== "b" && el("button", { class: "row-act" }, id) });
		recordTable.show([{ ...LOG_ROWS[0], command: "open", argument: "lamp-a" }, ...LOG_ROWS.slice(1)]);
		const [firstRow, secondRow] = hostNode.querySelectorAll("tbody > tr"), openButton = firstRow.querySelector("td > button");
		assertEqual([openButton.getAttribute("mlt-click"), openButton.dataset.arg, openButton.textContent, [...hostNode.querySelectorAll(".row-menu")].map((cellNode) => cellNode.textContent)], ["open", "lamp-a", "May 4, 2026", ["a", "", "c"]], "the parts of a row");
		recordTable.show([{ ...LOG_ROWS[0], cells: { ...LOG_ROWS[0].cells, who: "Eve" } }, ...structuredClone(LOG_ROWS.slice(1))]);
		assertEqual([hostNode.querySelectorAll("tbody > tr")[1] === secondRow, hostNode.querySelectorAll("tbody > tr")[0] === firstRow, shownWho(hostNode)[0]], [true, false, "Eve"], "after a change");
	},

	"a row has the number of its place, which follows the order and the filter"() {
		const { hostNode, recordTable } = drawTable({ hasNumbers: true }), shownNumbers = () => [...hostNode.querySelectorAll("tbody > tr:not([inert])")].map((rowNode) => `${rowNode.querySelector(".row-number").textContent}${rowNode.dataset.row}`).join();
		recordTable.show(LOG_ROWS);
		assertEqual([shownNumbers(), hostNode.querySelectorAll("thead > tr > *").length], ["1a,2b,3c", LOG_COLUMNS.length + 1], "at first");
		headButton(hostNode, "Who").click();
		assertEqual([shownNumbers(), hostNode.querySelector("th[aria-sort]").textContent], ["1b,2c,3a", "Who"], "ordered");
		typeInto(hostNode.querySelector("record-filter > select"), "on");
		assertEqual(shownNumbers(), "1c,2a", "filtered");
		hostNode.querySelector("tbody").prepend(el("tr", { inert: true }, el("td", { class: "row-number" })));
		headButton(hostNode, "Who").click();
		assertEqual(shownNumbers(), "1a,2c", "a row on its way out has no place");
	},

	"columns stand under a common head, a head has its picture, and the order still finds its own head"() {
		const { hostNode, recordTable } = drawTable({ actNodes: () => [], menuNode: () => null, hasNumbers: true, columns: [LOG_COLUMNS[0], { ...LOG_COLUMNS[1], group: "Watch", icon: "person" }, { ...LOG_COLUMNS[2], group: "Watch" }, LOG_COLUMNS[3]] });
		recordTable.show(LOG_ROWS);
		const [groupLine, headLine] = hostNode.querySelectorAll("thead > tr"), groupNode = groupLine.querySelector("th"), boxOf = (partNode) => partNode.getBoundingClientRect();
		assertEqual([groupLine.querySelectorAll("th").length, groupNode.textContent, groupNode.colSpan, groupNode.scope, [...groupLine.children].reduce((columnCount, cellNode) => columnCount + cellNode.colSpan, 0), headLine.children.length], [1, "Watch", 2, "colgroup", 7, 7], "the common head");
		assertEqual([Math.abs(boxOf(groupNode).left - boxOf(headLine.children[3]).left) < 1, Math.abs(boxOf(groupNode).right - boxOf(headLine.children[4]).right) < 1], [true, true], "over its columns");
		const iconNode = headLine.querySelector('[data-icon="person"]');
		assertEqual([iconNode.textContent, parseFloat(getComputedStyle(iconNode, "::before").width) > 8], ["Who", true], "the picture");
		Object.assign(hostNode.style, { containerName: "plane", containerType: "inline-size", inlineSize: "320px" });
		assertEqual(getComputedStyle(hostNode.querySelector("td[data-column=Who]"), "::before").content.replaceAll('"', "").replace(/ *: */, ": "), "Watch: Who", "in a narrow place a value says its common head too");
		Object.assign(hostNode.style, { containerName: "", containerType: "", inlineSize: "" });
		headButton(hostNode, "Who").click();
		assertEqual([shownWho(hostNode), hostNode.querySelector("th[aria-sort]").textContent], [["ada", "Bert", "Zoe"], "Who"], "the order");
		assertEqual(drawTable().hostNode.querySelectorAll("thead > tr").length, 1, "with no common head there is one line");
	},

	"one act of a row stands in a column of its own, and never inside the button that opens the row"() {
		const { hostNode, recordTable } = drawTable({ actNodes: () => [], columns: [{ name: "light", kind: "command", label: "Light", actNode: ({ id, cells }) => cells.state === "off" && mlt.buttonNode("run", "light-lamp", { argument: id }) }, ...LOG_COLUMNS] });
		recordTable.show(LOG_ROWS.map((rowData) => ({ ...rowData, command: "open", argument: rowData.id })));
		assertEqual([...hostNode.querySelectorAll('td[data-kind="command"]')].map((cellNode) => [...cellNode.querySelectorAll("button")].map((buttonNode) => `${buttonNode.getAttribute("mlt-click")}:${buttonNode.dataset.arg}`).join()), ["", "light-lamp:b", ""], "the acts");
		assertEqual([hostNode.querySelectorAll("button button").length, [...hostNode.querySelectorAll('[mlt-click="open"]')].map((buttonNode) => buttonNode.textContent), hostNode.querySelector(".row-pick > input").getAttribute("aria-label")], [0, ["May 4, 2026", "May 5, 2026", "May 6, 2026"], "May 4, 2026"], "the first value opens the row");
		const actButton = hostNode.querySelector('td[data-kind="command"] > button');
		assertEqual([getComputedStyle(actButton).textDecorationLine, actButton.offsetHeight >= 24], ["none", true], "it looks like a button");
		Object.assign(hostNode.style, { containerName: "plane", containerType: "inline-size", inlineSize: "320px" });
		assertEqual([...hostNode.querySelectorAll('td[data-kind="command"]')].map((cellNode) => cellNode.checkVisibility()), [false, true, false], "on a phone a row with no act has no line for it");
	},

	"on a phone a row is a card with the name of each value, the order has its own choice, and nothing runs out sideways"() {
		const { hostNode, recordTable } = drawTable({ order: { by: "at", isDown: false }, actNodes: () => [] }), orderBar = hostNode.querySelector("record-order");
		recordTable.show(LOG_ROWS);
		assertEqual(orderBar.checkVisibility(), false, "on a wide screen the heads are enough");
		Object.assign(hostNode.style, { containerName: "plane", containerType: "inline-size", inlineSize: "320px" });
		const cellNode = hostNode.querySelector("td[data-column=Who]"), scrollNode = hostNode.querySelector("record-rows");
		assertEqual([orderBar.checkVisibility(), hostNode.querySelector("thead").checkVisibility(), getComputedStyle(cellNode, "::before").content, scrollNode.scrollWidth <= scrollNode.clientWidth], [true, false, '"Who"', true], "narrow");
		const orderChoice = orderBar.querySelector("select");
		assertEqual([[...orderChoice.options].map((optionNode) => optionNode.textContent), orderChoice.value], [["Day", "Who", "Hours"], "at"], "the choice of the order");
		typeInto(orderChoice, "who");
		assertEqual(shownWho(hostNode), ["ada", "Bert", "Zoe"], "by a name");
		orderBar.querySelector(".button-turn-order").click();
		assertEqual(shownWho(hostNode), ["Zoe", "Bert", "ada"], "turned");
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

document.title = `${failedCount ? `FAIL ${failedCount} of` : "PASS"} ${testReport.childElementCount} records tests`;
document.documentElement.dataset.testResult = failedCount ? "fail" : "pass";
