// Runs in option-words.html. A test passes when its function returns, and fails when it throws.

import { RecordTable, StyleChannel, el, optionId, optionName, valueNode } from "../src/mlt261/index.js";

const { Form } = await import(`${new URLSearchParams(location.search).get("library") || "../src/mlt261-forms"}/index.js`), { blockNode } = await import("../src/mlt261-blocks/index.js");

const testReport = document.getElementById("testReport"), testStage = document.getElementById("testStage");
const wordChannel = new StyleChannel({ id: "words", names: ["en", "de"], href: (languageName) => `option-words-${languageName}.css` });
let failedCount = 0;

function assertEqual(actualValue, expectedValue, checkedMatter) {
	const [actualText, expectedText] = [JSON.stringify(actualValue), JSON.stringify(expectedValue)];
	if (actualText !== expectedText) {
		throw new Error(`${checkedMatter}: expected ${expectedText}, got ${actualText}`);
	}
}

/** Waits until `readValue` gives what is expected, and says what it gave where it never does. */
async function waitEqual(readValue, expectedValue, checkedMatter) {
	for (const lastMoment = Date.now() + 2000 ; JSON.stringify(readValue()) !== JSON.stringify(expectedValue) && Date.now() < lastMoment ;) {
		await new Promise((resolve) => setTimeout(resolve, 10));
	}
	assertEqual(readValue(), expectedValue, checkedMatter);
}

/** Options as an application makes them once: the word of the first two stands in the stylesheet alone. */
const createOptions = () => [
	{ id: "runs", name: el("span", { "data-t": "runs" }) },
	{ id: "tokens", name: [el("span", { "data-t": "tokens" }), " (1000)"] },
	{ id: "cost", name: "Cost" }
];

function showForm(fieldList, formOptions = {}) {
	const shownForm = new Form({ id: "test", fields: fieldList }, { send: async () => "done", ...formOptions });
	testStage.append(shownForm.node);
	return shownForm;
}

const rowOf = (shownForm, rowIndex = 0) => shownForm.node.querySelectorAll("form-row")[rowIndex];
const wordAt = (nameNode) => getComputedStyle(nameNode.querySelector("[data-t]"), "::after").content;
const menuLabels = (hostNode) => [...hostNode.querySelectorAll("option")].map((menuOption) => menuOption.label);

function typeText(inputNode, typedText) {
	inputNode.focus();
	inputNode.value = typedText;
	inputNode.dispatchEvent(new InputEvent("input", { bubbles: true }));
}

const testCases = {
	"radios, tabs and boxes show the element itself"() {
		const shownForm = showForm([
			{ name: "one", kind: "choice", shows: "radio", required: true, options: createOptions() },
			{ name: "two", kind: "choice", shows: "tabs", required: true, options: createOptions() },
			{ name: "many", kind: "several", options: createOptions() }
		]);
		for (const rowIndex of [0, 1, 2]) {
			const nameNodes = [...rowOf(shownForm, rowIndex).querySelectorAll("option-name")];
			assertEqual([nameNodes.length, wordAt(nameNodes[0]), wordAt(nameNodes[1]), nameNodes[1].textContent, nameNodes[2].textContent, nameNodes[0].offsetWidth > 10, nameNodes.some((nameNode) => nameNode.title.includes("[object"))], [3, '"Runs"', '"Tokens"', " (1000)", "Cost", true, false], `the row ${rowIndex}`);
		}
	},

	"the same options drawn twice stand in both drawings"() {
		const fieldData = { name: "one", kind: "choice", shows: "radio", required: true, options: createOptions() };
		const wordCounts = [showForm([fieldData]), showForm([fieldData])].map((shownForm) => shownForm.node.querySelectorAll("option-name [data-t]").length);
		assertEqual([wordCounts, fieldData.options[0].name.isConnected], [[2, 2], false], "the words of each, and the element of the application stays its own");
	},

	async "a menu shows the words, and others once the language changes"() {
		const shownForm = showForm([{ name: "one", kind: "choice", shows: "menu", options: [...createOptions(), { id: "lost", name: el("span", { "data-t": "lost" }), refusal: "gone" }], value: "runs" }]);
		const selectNode = rowOf(shownForm).querySelector("select");
		assertEqual(menuLabels(selectNode), ["", "Runs", "Tokens (1000)", "Cost", "Lost (gone)"], "at once");
		await wordChannel.apply("de");
		await waitEqual(() => menuLabels(selectNode), ["", 'Läufe "neu"', "Marken (1000)", "Cost", "Verloren (gone)"], "in the other language");
		assertEqual([selectNode.value, shownForm.values(), selectNode.selectedOptions[0].label], ["runs", { one: "runs" }, 'Läufe "neu"'], "the choice stays");
		selectNode.remove();
		await wordChannel.apply("en");
		rowOf(shownForm).append(selectNode);
		assertEqual(menuLabels(selectNode)[1], "Runs", "one that was away reads its words as it comes back");
	},

	async "a search finds an option by the words shown, in the language of the page"() {
		const shownForm = showForm([{ name: "one", kind: "choice", shows: "search", options: createOptions(), value: "runs" }, { name: "many", kind: "several", shows: "search", options: createOptions(), value: ["tokens"] }]);
		const searchNode = rowOf(shownForm).querySelector("form-search"), inputNode = searchNode.querySelector("input");
		const foundWords = () => [...searchNode.querySelectorAll("list-option")].filter((optionNode) => optionNode.offsetHeight > 0).map((optionNode) => wordAt(optionNode));
		assertEqual([inputNode.value, wordAt(rowOf(shownForm, 1).querySelector("button.chosen-option"))], ["Runs", '"Tokens"'], "the chosen ones by their words");
		typeText(inputNode, "toke 1000");
		assertEqual(foundWords(), ['"Tokens"'], "found by its words");
		inputNode.blur();
		await wordChannel.apply("de");
		await waitEqual(() => inputNode.value, 'Läufe "neu"', "the chosen one in the other language");
		typeText(inputNode, "laufe");
		assertEqual(foundWords().length, 1, "found by the other words");
		typeText(inputNode, "marken");
		assertEqual(foundWords(), ['"Marken"'], "and the other one");
		await wordChannel.apply("en");
		await new Promise((resolve) => setTimeout(resolve, 50));
		assertEqual(inputNode.value, "marken", "what is being typed stays");
	},

	"a row of a table is named by the words"() {
		const [runsOption, tokensOption] = createOptions(), shownForm = showForm([{ name: "one", kind: "several", columns: [{ name: "what", label: "What" }, { name: "count", label: "Count" }], options: [{ ...runsOption, cells: { what: "r", count: 1 } }, tokensOption] }]);
		const bodyRows = [...rowOf(shownForm).querySelectorAll("tbody > tr")];
		assertEqual([bodyRows.map((bodyRow) => bodyRow.querySelector("input").getAttribute("aria-label")), wordAt(bodyRows[1].querySelector("option-name")), bodyRows[0].textContent.includes("[object")], [["Runs", "Tokens (1000)"], '"Tokens"', false], "the names, and the one with no cells");
	},

	"a view and the filter of a table show the same names"() {
		const fieldOptions = createOptions();
		const shownNodes = [["choice", "runs"], ["several", ["runs", "cost"]], ["person", "runs"]].map(([fieldKind, fieldValue]) => testStage.appendChild(el("p", null, valueNode(fieldValue, { kind: fieldKind, options: fieldOptions }))));
		assertEqual([shownNodes.map(wordAt), shownNodes[1].textContent, valueNode("cost", { kind: "choice", options: fieldOptions })], [Array(3).fill('"Runs"'), ", Cost", "Cost"], "a view");
		assertEqual(wordAt(testStage.appendChild(valueNode({ id: "a", name: el("span", { "data-t": "runs" }) }, { kind: "person" })).parentNode.lastElementChild), '"Runs"', "a person with a name of its own");
		assertEqual([optionName(fieldOptions[0]), optionName(fieldOptions[1]), optionName({ id: 1, name: "" })], ["runs", " (1000)", ""], "the text of a name, else the ID");
		assertEqual([optionId({ value: 0, title: "None" }), optionName({ value: 0, title: "None" }), optionName({ id: "a", name: "A", value: "b", title: "B" }), optionName({ value: "v", titleShort: "Short" }), optionName({ name: "A", title: "A title", titleShort: "AS" }), optionName({ name: "A", titleShort: "AS" })], ["0", "None", "B", "Short", "A title", "AS"], "title then titleShort, then name");
		const hostNode = testStage.appendChild(el("div"));
		new RecordTable(hostNode, { label: "Lamps", command: "lamps-view", columns: [{ name: "what", label: "What", kind: "choice", options: fieldOptions, canFilter: true }] }).show([]);
		assertEqual(menuLabels(hostNode.querySelector("record-filter")), ["What", "Runs", "Tokens (1000)", "Cost"], "the filter");
	},

	async "the controls of a chart show them, and a second drawing too"() {
		const askFields = [
			{ name: "measure", kind: "choice", shows: "menu", label: "Measure", value: "runs", options: createOptions() },
			{ name: "timeSpan", kind: "timeSpan", label: "Time", value: "P7D", options: [{ id: "P7D", name: el("span", { "data-t": "runs" }) }, "P30D"] }
		];
		for (const drawingName of ["the first", "the second"]) {
			const drawnNode = testStage.appendChild(blockNode({ kind: "chart", id: drawingName, title: "Runs", label: "Runs", measure: { kind: "number", addsUp: "always" }, eachLasts: "day", moments: ["2026-05-01", "2026-05-02"], sources: [{ id: "one", values: [1, 2] }], askFields }, "page/1", { askCommand: "ask-chart" }));
			await waitEqual(() => menuLabels(drawnNode), ["Runs", "Tokens (1000)", "Cost"], `the menu of ${drawingName}`);
			assertEqual(wordAt(drawnNode.querySelector("chart-span")), '"Runs"', `the span of ${drawingName}`);
		}
	}
};

for (const [caseName, runCase] of Object.entries(testCases)) {
	const reportNode = testReport.appendChild(document.createElement("li"));
	try {
		await runCase();
		reportNode.textContent = `PASS ${caseName}`;
	} catch (caseError) {
		failedCount += 1;
		reportNode.textContent = `FAIL ${caseName}: ${caseError.message}`;
	}
	testStage.replaceChildren();
	await wordChannel.apply("en");
}
document.title = `${failedCount === 0 ? "PASS" : "FAIL"} mlt261 option names tests`;
document.documentElement.dataset.testResult = failedCount === 0 ? "pass" : "fail";
