// Runs in forms.html. A test passes when its function returns, and fails when it throws.

import { TemplateSet, el } from "../src/mlt261/index.js";

const { Form, ScreenLink } = await import(
	`${new URLSearchParams(location.search).get("library") || "../src/mlt261-forms"}/index.js`
);

const testReport = document.getElementById("testReport");
const testStage = document.getElementById("testStage");
const pageTemplates = new TemplateSet();
pageTemplates.adopt(document);
let failedCount = 0;

function assertEqual(actualValue, expectedValue, checkedMatter) {
	const [actualText, expectedText] = [JSON.stringify(actualValue), JSON.stringify(expectedValue)];
	if (actualText !== expectedText) {
		throw new Error(`${checkedMatter}: expected ${expectedText}, got ${actualText}`);
	}
}

function assertThrows(calledBody, messagePattern, checkedMatter) {
	let thrownError = null;
	try {
		calledBody();
	} catch (caughtError) {
		thrownError = caughtError;
	}
	assertEqual(messagePattern.test(String(thrownError?.message)), true, `${checkedMatter}, thrown: ${thrownError?.message}`);
}

/** A form on screen. `sent` keeps what it sent, and `answer` is what the service does with it. */
function createForm(fieldList, formOptions = {}, declarationParts = {}) {
	const created = { sent: [], answer: async () => "done" };
	created.form = new Form({ id: "test", fields: fieldList, ...declarationParts }, {
		send(commandName, formValues) {
			created.sent.push([commandName, formValues]);
			return created.answer();
		},
		templates: pageTemplates,
		...formOptions
	});
	testStage.append(created.form.node);
	return created;
}

const rowOf = (form, labelText) => [...form.node.querySelectorAll("form-row")].find((rowNode) => rowNode.querySelector("label").textContent === labelText);
const faultOf = (form, labelText) => {
	const errorNode = rowOf(form, labelText).querySelector(":scope > form-error");
	return errorNode.className || errorNode.textContent;
};

/** Type into a field, or set it, as a person does. */
function enterValue(form, labelText, newValue) {
	const inputNode = rowOf(form, labelText).querySelector("input, select, textarea");
	if (inputNode.type === "checkbox") {
		inputNode.checked = newValue;
	} else {
		inputNode.value = newValue;
	}
	inputNode.dispatchEvent(new Event("input", { bubbles: true }));
	return inputNode;
}

const inputOf = (form, labelText) => rowOf(form, labelText).querySelector("input, select, textarea");
const shownLabels = (form) => [...form.node.querySelectorAll("form-row")].filter((rowNode) => rowNode.offsetHeight > 0).map((rowNode) => rowNode.querySelector("label").textContent);
/** Press one option of a choice or of several, as a person does. */
const pickOption = (form, labelText, optionValue) => rowOf(form, labelText).querySelector(`input[value="${optionValue}"]`).click();
const messageOf = (form) => form.node.querySelector("form-message").textContent;
const nextTurn = () => new Promise((resolve) => setTimeout(resolve));

/** A group in a group, beside a list of rows. */
const NESTED_FIELDS = [
	{ name: "site", kind: "group", label: "Site", fields: [
		{ name: "title", kind: "text", label: "Title" },
		{ name: "address", kind: "group", label: "Address", fields: [
			{ name: "city", kind: "text", label: "City", required: true },
			{ name: "zip", kind: "text", label: "Zip", value: "000" }
		] }
	] },
	{ name: "ports", kind: "rows", label: "Ports", fields: [{ name: "port", kind: "number", label: "Port" }] },
	{ name: "note", kind: "text", label: "Note" }
];
const NESTED_VALUES = { site: { title: "t", address: { city: "c" } }, ports: [{ port: 1 }, { port: 2 }] };

const HINTED = [{ id: "a", name: "Ay", hint: "first" }, { id: "b", name: "Bee", hint: "second" }];
const REFUSED = [{ id: "a", name: "Ay", hint: "first" }, { id: "b", name: "Bee", hint: "second", refusal: "Full" }];

const TWO_FIELDS = [{ name: "first", kind: "text", label: "First", required: true }, { name: "second", kind: "text", label: "Second" }];

/** The rules every form keeps, with a template of its own and without. */
const sharedCases = {
	async "a wrong value is marked at its field and nothing is sent"(formId) {
		const { form, sent } = createForm(TWO_FIELDS, {}, { id: formId });
		assertEqual(await form.submit("confirm"), { isSent: false }, "outcome");
		assertEqual([faultOf(form, "First"), faultOf(form, "Second"), sent], ["required", "", []], "faults, sent");
		assertEqual(document.activeElement === rowOf(form, "First").querySelector("input"), true, "focus");
		enterValue(form, "First", "x");
		assertEqual([faultOf(form, "First"), rowOf(form, "First").querySelector("input").getAttribute("aria-invalid")], ["", "false"], "the mark after a change");
	},

	async "a command under way or done cannot be sent twice"(formId) {
		const created = createForm(TWO_FIELDS, { values: { first: "x" } }, { id: formId });
		let finishSend;
		created.answer = () => new Promise((resolve) => { finishSend = resolve; });
		const buttonNode = created.form.node.querySelector("button[type=submit]");
		buttonNode.click();
		buttonNode.click();
		assertEqual([created.sent.length, created.form.state], [1, "busy"], "sent while busy");
		finishSend("done");
		await new Promise((resolve) => setTimeout(resolve));
		buttonNode.click();
		assertEqual([created.sent, created.form.state], [[["confirm", { first: "x", second: "" }]], "sent"], "sent after success");
	},

	async "a refusal is shown at its field, and everything typed stays"(formId) {
		const created = createForm(TWO_FIELDS, {}, { id: formId });
		enterValue(created.form, "First", "typed");
		created.answer = () => Promise.reject(Object.assign(new Error("refused"), { fields: { first: "Taken already", other: "Not allowed" } }));
		assertEqual(await created.form.submit("confirm"), { isSent: false }, "outcome");
		assertEqual([faultOf(created.form, "First"), created.form.node.querySelector("form-message").textContent], ["Taken already", "other: Not allowed"], "texts");
		assertEqual(document.activeElement === rowOf(created.form, "First").querySelector("input"), true, "focus");
		assertEqual([created.form.values().first, created.form.isTouched, created.form.state], ["typed", true, "open"], "the form");
		created.answer = async () => "done";
		assertEqual(await created.form.submit("confirm"), { isSent: true, result: "done" }, "sent again");
		assertEqual([created.form.isTouched, created.form.node.querySelector("form-message").textContent], [false, ""], "after success");
	},

	async "a refusal with fields and a reason of its own shows both"(formId) {
		const created = createForm(TWO_FIELDS, { values: { first: "x" } }, { id: formId });
		created.answer = () => Promise.reject(Object.assign(new Error("refused"), { detail: "The lamp is sealed", fields: { first: "Taken already", other: "Not allowed" } }));
		await created.form.submit("confirm");
		assertEqual([faultOf(created.form, "First"), created.form.node.querySelector("form-message").textContent], ["Taken already", "other: Not allowed\nThe lamp is sealed"], "texts");
	},

	async "a command with a word and a plan shows both first, and runs only after the word"(formId) {
		const askedPlans = [], planNode = () => el("p", null, "Two lamps go");
		const { form, sent } = createForm(TWO_FIELDS, { values: { first: "x" }, plan: async (planName, formValues) => (askedPlans.push([planName, formValues]), [planNode()]) }, { id: formId, commands: [{ name: "drop", isDanger: true, word: "a.b (1)", plan: "drop-plan" }] });
		assertEqual(form.node.querySelector("form-review"), null, "nothing asked at first");
		assertEqual(await form.submit("drop"), { isSent: false }, "the first press");
		assertEqual([askedPlans, sent, form.state, form.node.querySelector("form-review > p").textContent, form.node.querySelector("form-review form-hint").textContent], [[["drop-plan", { first: "x", second: "" }]], [], "open", "Two lamps go", "a.b (1)"], "the plan and the word");
		const wordInput = form.node.querySelector("form-review input");
		assertEqual([document.activeElement === wordInput, form.node.querySelector("form-review").nextElementSibling.localName], [true, "form-commands"], "the focus, and the place above the commands");
		for (const typedWord of ["", "aXb (1)", "a.b (1) "]) {
			wordInput.value = typedWord;
			wordInput.dispatchEvent(new Event("input", { bubbles: true }));
			await form.submit("drop");
			assertEqual([sent.length, wordInput.getAttribute("aria-invalid"), askedPlans.length], [0, "true", 1], `'${typedWord}'`);
		}
		wordInput.value = "a.b (1)";
		assertEqual(await form.submit("drop"), { isSent: true, result: "done" }, "the right word");
		assertEqual(sent, [["drop", { first: "x", second: "" }]], "sent without the word");
	},

	async "a change after the plan takes it away, and the plan is asked again"(formId) {
		const created = createForm(TWO_FIELDS, { values: { first: "x" }, plan: async (_, formValues) => el("p", null, `plan of ${formValues.first}`) }, { id: formId, commands: [{ name: "drop", plan: "drop-plan" }] });
		const planText = () => created.form.node.querySelector("form-review")?.textContent ?? null;
		await created.form.submit("drop");
		assertEqual([planText(), document.activeElement === created.form.node.querySelector("form-review")], ["plan of x", true], "the plan is read first");
		enterValue(created.form, "First", "y");
		assertEqual(planText(), null, "after a change");
		await created.form.submit("drop");
		assertEqual([planText(), created.sent], ["plan of y", []], "asked again");
		created.answer = () => Promise.reject(new Error("refused"));
		await created.form.submit("drop");
		assertEqual([planText(), created.form.node.querySelector("form-message").textContent, created.sent.length], [null, "refused", 1], "after a refusal the plan is old");
	}
};

const testCases = {
	async "a plan that cannot be made runs nothing, and a change while it is made drops it"() {
		let finishPlan;
		const { form, sent } = createForm(TWO_FIELDS, { values: { first: "x" }, plan: () => new Promise((resolve, reject) => { finishPlan = { resolve, reject }; }) }, { commands: [{ name: "drop", plan: "drop-plan" }] });
		let pressedCommand = form.submit("drop");
		assertEqual([form.state, await form.submit("drop")], ["busy", { isSent: false }], "while it is made");
		finishPlan.reject(Object.assign(new Error("no"), { fields: { first: "No such lamp" } }));
		await pressedCommand;
		assertEqual([faultOf(form, "First"), form.node.querySelector("form-review"), form.state], ["No such lamp", null, "open"], "refused");
		pressedCommand = form.submit("drop");
		enterValue(form, "First", "y");
		finishPlan.resolve(el("p", null, "plan of x"));
		await pressedCommand;
		assertEqual([form.node.querySelector("form-review"), sent, form.state], [null, [], "open"], "a plan of other values");
	},

	async "one command asks for a word, and the other does not"() {
		const { form, sent } = createForm(TWO_FIELDS, { values: { first: "x" } }, { commands: [{ name: "save" }, { name: "drop", word: "x" }] });
		await form.submit("drop");
		const wordInput = form.node.querySelector("form-review input");
		wordInput.value = "x";
		const enterEvent = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
		wordInput.dispatchEvent(enterEvent);
		assertEqual(enterEvent.defaultPrevented, true, "the browser does not run the first command");
		await new Promise((resolve) => setTimeout(resolve));
		assertEqual(sent.map(([commandName]) => commandName), ["drop"], "Enter in the word runs the command it stands for");
		const other = createForm(TWO_FIELDS, { values: { first: "x" } }, { commands: [{ name: "save" }, { name: "drop", word: "x" }] });
		await other.form.submit("drop");
		await other.form.submit("save");
		assertEqual(other.sent.map(([commandName]) => commandName), ["save"], "the other command");
	},

	"every kind starts with its value and gives it back"() {
		const options = [{ id: 1, name: "One" }, "two"];
		const startValues = { text: "a", long: "b\nc", password: "p ", number: 0, flag: true, choice: "1", several: ["1", "two"], moment: "2026-05-04T09:30:00.000Z", record: "r2", colour: "#1177cc", rows: [{ port: 80 }, { port: 443 }] };
		const fieldList = Object.keys(startValues).map((kind) => ({ name: kind, kind, label: kind, options, collection: "rigs", fields: [{ name: "port", kind: "number" }] }));
		const toolOptions = { records: (collectionName) => (collectionName === "rigs" ? [{ id: "r1", name: "R1" }, { id: "r2", name: "R2" }] : []) };
		assertEqual(createForm([...fieldList, { name: "file", kind: "file" }], { ...toolOptions, values: startValues }).form.values(), { ...startValues, file: null }, "given values");
		assertEqual(createForm(fieldList, toolOptions).form.values(), { text: "", long: "", password: "", number: null, flag: false, choice: null, several: [], moment: null, record: null, colour: null, rows: [] }, "no values");
	},

	"a value of an earlier run goes before the default, and data is text"() {
		const { form } = createForm([{ name: "one", kind: "text", label: "<b>One</b>", hint: "<i>hint</i>", value: "default" }, { name: "two", kind: "text", value: "default" }], { values: { one: "earlier" } });
		assertEqual(form.values(), { one: "earlier", two: "default" }, "values");
		assertEqual([form.node.querySelector("b, i"), form.node.querySelector("form-hint").textContent, form.node.querySelectorAll("label")[1].className], [null, "<i>hint</i>", "label-two"], "texts");
	},

	async "limits, patterns and needed fields each have their word"() {
		const { form } = createForm([
			{ name: "low", kind: "number", label: "Low", min: 5 }, { name: "high", kind: "number", label: "High", max: 5 },
			{ name: "long", kind: "text", label: "Long", max: 3 }, { name: "wrong", kind: "text", label: "Wrong", pattern: "[a-z]+" },
			{ name: "agree", kind: "flag", label: "Agree", required: true }, { name: "pick", kind: "several", label: "Pick", options: ["x"], required: true },
			{ name: "blank", kind: "text", label: "Blank", required: true }, { name: "zero", kind: "number", label: "Zero", required: true },
			{ name: "free", kind: "text", label: "Free", pattern: "[a-z]+", max: 3 }
		], { values: { low: 4, high: 6, long: "abcd", wrong: "abc1", blank: "  ", zero: 0 } });
		await form.submit("confirm");
		assertEqual(["Low", "High", "Long", "Wrong", "Agree", "Pick", "Blank", "Zero", "Free"].map((labelText) => faultOf(form, labelText)), ["low", "high", "long", "wrong", "required", "required", "required", "", ""], "words");
		assertEqual(getComputedStyle(rowOf(form, "Low").querySelector("form-error"), "::after").content, "\"This is too small.\"", "the word on screen");
	},

	async "a field shown for some values of another one"() {
		const { form, sent } = createForm([
			{ name: "mode", kind: "choice", label: "Mode", options: ["later", "now"], value: "now" },
			{ name: "repeat", kind: "flag", label: "Repeat", when: { field: "mode", is: ["later"] } },
			{ name: "days", kind: "number", label: "Days", required: true, when: { field: "repeat", is: [true] } }
		]);
		const shownRows = () => ["Mode", "Repeat", "Days"].filter((labelText) => rowOf(form, labelText).offsetHeight > 0);
		assertEqual([shownRows(), form.values()], [["Mode"], { mode: "now" }], "now");
		enterValue(form, "Mode", "later");
		enterValue(form, "Repeat", true);
		assertEqual(shownRows(), ["Mode", "Repeat", "Days"], "later and repeated");
		await form.submit("confirm");
		assertEqual([faultOf(form, "Days"), sent], ["required", []], "a shown field is checked");
		enterValue(form, "Mode", "now");
		assertEqual(shownRows(), ["Mode"], "a field that hangs on a hidden one");
		await form.submit("confirm");
		assertEqual(sent, [["confirm", { mode: "now" }]], "a hidden field is neither checked nor sent");
	},

	async "read only is shown and sent as it was, hidden is only sent"() {
		const { form, sent } = createForm([
			{ name: "version", kind: "number", hidden: true, value: 7 }, { name: "terms", kind: "long", label: "Terms", readOnly: true, value: "The text", required: true },
			{ name: "rig", kind: "choice", label: "Rig", options: ["a"], value: "gone", readOnly: true, required: true }
		]);
		assertEqual([rowOf(form, "Terms").querySelector("textarea").readOnly, rowOf(form, "Rig").querySelector("select").disabled, form.node.querySelectorAll("form-row").length], [true, true, 2], "on screen");
		await form.submit("confirm");
		assertEqual(sent, [["confirm", { version: 7, terms: "The text", rig: "gone" }]], "sent");
	},

	async "rows are added, removed and checked"() {
		const { form, sent } = createForm([{ name: "ports", kind: "rows", label: "Ports", fields: [{ name: "port", kind: "number", label: "Port", required: true }] }], { values: { ports: [{ port: 1 }, { port: 2 }] } });
		form.node.querySelector(".button-remove").click();
		form.node.querySelector(".button-add").click();
		assertEqual([form.values(), form.isTouched], [{ ports: [{ port: 2 }, { port: null }] }, true], "values");
		await form.submit("confirm");
		const portErrors = [...form.node.querySelectorAll("form-item form-error")];
		assertEqual([faultOf(form, "Ports"), portErrors.map((errorNode) => errorNode.className), sent], ["inside", ["", "required"], []], "faults");
		assertEqual(document.activeElement === form.node.querySelectorAll("form-item input")[1], true, "focus on the wrong one");
	},

	"a command has its icon where one is declared"() {
		const { form } = createForm(TWO_FIELDS, {}, { commands: [{ name: "save", icon: "disk" }, { name: "drop" }] });
		assertEqual([...form.node.querySelectorAll("form-commands > button")].map((commandNode) => commandNode.dataset.icon ?? "none").join(), "disk,none", "icons");
	},

	"a template places what it names, and nothing is lost"() {
		const { form } = createForm([...TWO_FIELDS, { name: "newer", kind: "text", label: "Newer" }], {}, { id: "placed", title: "Title" });
		const layoutNode = form.node.querySelector("form-layout.two-columns");
		assertEqual([...layoutNode.children].map((partNode) => partNode.querySelector("label")?.textContent ?? partNode.localName), ["Second", "form-commands", "First"], "in the template");
		assertEqual([...form.node.children].map((partNode) => partNode.querySelector(":scope > label")?.textContent ?? partNode.localName), ["form-layout", "Newer", "form-message"], "after it");
	},

	"a control by name goes before one by kind, and that before the library's"() {
		const createMarked = (markText) => () => {
			const inputNode = el("input", { type: "text", "data-mark": markText });
			return { node: inputNode, read: () => `${markText}:${inputNode.value}`, write(newValue) { inputNode.value = newValue ?? ""; } };
		};
		const { form } = createForm([{ name: "host", kind: "text", value: "h" }, { name: "other", kind: "text", value: "o" }, { name: "plain", kind: "long", value: "p" }], { controls: { byName: { host: createMarked("name") }, byKind: { text: createMarked("kind") } } });
		assertEqual(form.values(), { host: "name:h", other: "kind:o", plain: "p" }, "values");
	},

	async "commands: the pressed one is sent, a broken connection keeps the form"() {
		const created = createForm([{ name: "text", kind: "text", label: "Text" }], {}, { commands: [{ name: "save", label: "Save" }, { name: "stop", isDanger: true }] });
		const [saveNode, stopNode] = created.form.node.querySelectorAll("form-commands > button");
		assertEqual([saveNode.textContent, saveNode.className, stopNode.textContent, stopNode.className], ["Save", "", "", "button-stop danger"], "buttons");
		enterValue(created.form, "Text", "typed");
		created.answer = () => Promise.reject(Object.assign(new Error("save: the connection is closed"), { detail: "the connection is closed" }));
		stopNode.click();
		await new Promise((resolve) => setTimeout(resolve));
		assertEqual([created.form.node.querySelector("form-message").textContent, created.form.state, stopNode.getAttribute("aria-disabled")], ["the connection is closed", "open", "false"], "after the break");
		created.answer = async () => "done";
		created.form.node.requestSubmit();
		assertEqual(created.sent, [["stop", { text: "typed" }], ["save", { text: "typed" }]], "sent, the first one by the Enter key");
	},

	async "a text to copy is copied, and is no value"() {
		const copiedTexts = [];
		const { form } = createForm([{ name: "link", kind: "copy", label: "Link", value: "https://rig.example/i/1" }]);
		Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (copiedText) => copiedTexts.push(copiedText) } });
		try {
			document.body.append(form.node);
			const copyButton = form.node.querySelector(".button-copy"), iconWidth = copyButton.offsetWidth;
			copyButton.click();
			await new Promise((resolve) => setTimeout(resolve));
			assertEqual([Math.abs(copyButton.offsetWidth - iconWidth) < 8, copyButton.offsetWidth < 64, getComputedStyle(form.node.querySelector("form-copy"), "::after").content], [true, true, '"Copied"'], "the button stays an icon, and a line of its own says it is copied");
		} finally {
			delete navigator.clipboard;
			form.node.remove();
		}
		assertEqual([copiedTexts, form.node.querySelector("form-copy").className, form.values()], [["https://rig.example/i/1"], "copied", {}], "copied, values");
		assertEqual(Object.keys(form.values()), [], "names of the values");
	},

	async "an address to copy is a link: a click opens a tab, a blocked tab is copied, and a click with a key is left to the browser"() {
		const copiedTexts = [], openedTabs = [], nativeOpen = window.open;
		let openedTab = { opener: window };
		const { form } = createForm([{ name: "link", kind: "copy", label: "Link", value: "https://rig.example/i/1" }, { name: "word", kind: "copy", label: "Word", value: "no address" }]);
		const [linkCopy, wordCopy] = form.node.querySelectorAll("form-copy"), linkNode = linkCopy.firstElementChild;
		document.body.append(form.node);
		Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (copiedText) => copiedTexts.push(copiedText) } });
		window.open = (...openWords) => { openedTabs.push(openWords); return openedTab; };
		try {
			assertEqual([linkNode.href, linkNode.target, linkNode.rel, linkNode.textContent], ["https://rig.example/i/1", "_blank", "noopener", "https://rig.example/i/1"], "the link");
			assertEqual([wordCopy.querySelector("a[href]"), wordCopy.firstElementChild.textContent], [null, "no address"], "a text that is no address");
			linkNode.click();
			await new Promise((resolve) => setTimeout(resolve));
			assertEqual([openedTabs, openedTab.opener, copiedTexts, linkCopy.className], [[["https://rig.example/i/1", "_blank"]], null, [], ""], "opened, and nothing copied");
			const keyClick = new MouseEvent("click", { bubbles: true, cancelable: true, metaKey: true });
			let isLeftToBrowser = false;
			form.node.addEventListener("click", (clickEvent) => { isLeftToBrowser = !clickEvent.defaultPrevented; clickEvent.preventDefault(); }, { once: true });
			linkNode.dispatchEvent(keyClick);
			assertEqual([isLeftToBrowser, openedTabs.length], [true, 1], "a click with a key");
			openedTab = null;
			linkNode.click();
			await new Promise((resolve) => setTimeout(resolve));
			assertEqual([copiedTexts, linkCopy.className], [["https://rig.example/i/1"], "copied blocked"], "blocked, so copied");
		} finally {
			delete navigator.clipboard;
			window.open = nativeOpen;
			form.node.remove();
		}
	},

	"the box of an address shows its link after the text, and names it for the focus"() {
		const { screen: boxNode, focusNode } = new ScreenLink(pageTemplates, "https://rig.example/i/1");
		assertEqual([boxNode.querySelector("view-text").nextElementSibling.localName, boxNode.querySelector("form-copy > a").href], ["form-copy", "https://rig.example/i/1"], "the link in the box");
		assertEqual(focusNode === boxNode.querySelector("form-copy > a"), true, "the node for the focus is the link");
	},

	async "a colour is picked or typed, and one that is none is refused"() {
		const { form, sent } = createForm([{ name: "front", kind: "colour", label: "Front" }]);
		const [pickerNode, codeNode] = rowOf(form, "Front").querySelectorAll("input");
		const enterPart = (inputNode, newValue) => { inputNode.value = newValue; inputNode.dispatchEvent(new Event("input", { bubbles: true })); };
		enterPart(pickerNode, "#0099dd");
		assertEqual([codeNode.value, form.values().front], ["#0099dd", "#0099dd"], "picked");
		enterPart(codeNode, " #0AF ");
		assertEqual([pickerNode.value, form.values().front], ["#00aaff", "#00aaff"], "typed short");
		enterPart(codeNode, "blue-ish");
		await form.submit("confirm");
		assertEqual([faultOf(form, "Front"), sent], ["wrong", []], "no colour");
		enterPart(codeNode, "");
		await form.submit("confirm");
		assertEqual(sent, [["confirm", { front: null }]], "left empty");
	},

	async "a kind that nobody types is shown as a view shows it, and sent as it came"() {
		const { form, sent } = createForm([{ name: "size", kind: "bytes", label: "Size" }, { name: "uptime", kind: "period", label: "Up", value: 5400 }, { name: "home", kind: "link", label: "Home" }, { name: "key", kind: "code", label: "Key" }, { name: "tags", kind: "list", label: "Tags", required: true }], { values: { size: 1500, home: "https://example.org/a", key: "k1", tags: ["a", "b"] } });
		assertEqual(["Size", "Up", "Home", "Key", "Tags"].map((labelText) => rowOf(form, labelText).querySelector("form-value").innerHTML), ["1.5 kB", "1 hr 30 min", '<a href="https://example.org/a" rel="noreferrer">https://example.org/a</a>', "<code>k1</code>", "a, b"], "shown");
		await form.submit("confirm");
		assertEqual(sent, [["confirm", { size: 1500, uptime: 5400, home: "https://example.org/a", key: "k1", tags: ["a", "b"] }]], "sent");
	},

	"a moment may come as seconds, as a view takes it"() {
		const { form } = createForm([{ name: "seen", kind: "moment", label: "Seen", value: { time: Date.UTC(2026, 4, 4, 9, 30) / 1000 } }]);
		assertEqual(form.values(), { seen: "2026-05-04T09:30:00.000Z" }, "the value");
	},

	async "a group in a group starts with its values, marks a wrong inner field at itself and gives a record"() {
		const { form, sent } = createForm(NESTED_FIELDS, { values: NESTED_VALUES });
		assertEqual(form.values().site, { title: "t", address: { city: "c", zip: "000" } }, "the start values");
		assertEqual(rowOf(form, "Address").querySelector(":scope > form-group > form-row > label").textContent, "City", "the nodes of the inner group");
		enterValue(form, "City", "");
		await form.submit("confirm");
		assertEqual(["Site", "Title", "Address", "City", "Zip"].map((labelText) => faultOf(form, labelText)), ["inside", "", "inside", "required", ""], "the marks");
		assertEqual([sent, document.activeElement === inputOf(form, "City")], [[], true], "nothing sent, the focus");
		enterValue(form, "City", "d");
		assertEqual(["Site", "Address", "City"].map((labelText) => faultOf(form, labelText)), ["", "", ""], "the marks after a change");
		await form.submit("confirm");
		assertEqual(sent[0][1].site, { title: "t", address: { city: "d", zip: "000" } }, "sent");
	},

	async "read only holds for all inside a group"() {
		const frozen = { line: "x", pick: "a", deep: { flag: true } };
		const { form, sent } = createForm([{ name: "frozen", kind: "group", label: "Frozen", readOnly: true, value: frozen, fields: [{ name: "line", kind: "text", required: true }, { name: "pick", kind: "choice", options: HINTED }, { name: "deep", kind: "group", fields: [{ name: "flag", kind: "flag" }] }] }]);
		assertEqual([...form.node.querySelectorAll("input")].map((inputNode) => inputNode.readOnly || inputNode.disabled), [true, true, true, true, true], "nothing can be changed");
		await form.submit("confirm");
		assertEqual(sent, [["confirm", { frozen }]], "sent");
	},

	async "what the service refuses reaches an inner field, and a row, and the rest has its whole path"() {
		const created = createForm(NESTED_FIELDS, { values: NESTED_VALUES });
		created.answer = () => Promise.reject(Object.assign(new Error("refused"), { fields: {
			site: { address: { city: "No such city", street: "Gone" }, phone: "Missing" },
			ports: { 1: { port: "Taken", extra: "Odd" }, 7: { port: "No row" } },
			note: { deep: "Not a record" },
			other: { one: { two: "Unknown" } }
		} }));
		await created.form.submit("confirm");
		assertEqual([faultOf(created.form, "City"), [...created.form.node.querySelectorAll("form-item form-error")].map((errorNode) => errorNode.textContent)], ["No such city", ["", "Taken"]], "at the inner fields");
		assertEqual(messageOf(created.form), "site.address.street: Gone\nsite.phone: Missing\nports.1.extra: Odd\nports.7.port: No row\nnote.deep: Not a record\nother.one.two: Unknown", "the rest");
		assertEqual(document.activeElement === inputOf(created.form, "City"), true, "focus");
	},

	async "the fields of an option are shown, checked and sent only while it is chosen, and an option brings options"() {
		const fieldList = [{ name: "how", kind: "choice", label: "How", value: "now", options: [
			{ id: "now", name: "Now" },
			{ id: "later", name: "Later", fields: [
				{ name: "at", kind: "text", label: "At", required: true },
				{ name: "again", kind: "choice", label: "Again", options: [{ id: "no", name: "No" }, { id: "yes", name: "Yes", fields: [{ name: "days", kind: "number", label: "Days", required: true }] }] }
			] },
			{ id: "mail", name: "Mail", fields: [{ name: "copy", kind: "flag", label: "Copy" }, { name: "to", kind: "text", label: "To", required: true, when: { field: "copy", is: [true] } }] }
		] }, { name: "after", kind: "text", label: "After" }];
		const { form, sent } = createForm(fieldList);
		assertEqual([...form.node.querySelectorAll("form-row > label")].map((labelNode) => labelNode.textContent), ["How", "At", "Again", "Days", "Copy", "To", "After"], "the order");
		assertEqual([shownLabels(form), form.values()], [["How", "After"], { how: "now", after: "" }], "now");
		pickOption(form, "How", "later");
		assertEqual(shownLabels(form), ["How", "At", "Again", "After"], "later");
		await form.submit("confirm");
		assertEqual([faultOf(form, "At"), sent], ["required", []], "checked while chosen");
		enterValue(form, "At", "noon");
		pickOption(form, "Again", "yes");
		assertEqual(shownLabels(form), ["How", "At", "Again", "Days", "After"], "an option of an option");
		await form.submit("confirm");
		assertEqual([faultOf(form, "Days"), sent], ["required", []], "the inner one checked");
		enterValue(form, "Days", 3);
		pickOption(form, "How", "mail");
		assertEqual(shownLabels(form), ["How", "Copy", "After"], "another option, with a rule of its own");
		enterValue(form, "Copy", true);
		assertEqual(shownLabels(form), ["How", "Copy", "To", "After"], "its own rule");
		pickOption(form, "How", "now");
		await form.submit("confirm");
		assertEqual(sent, [["confirm", { how: "now", after: "" }]], "neither checked nor sent");
		const kept = createForm([{ name: "one", kind: "choice", readOnly: true, value: 1, options: [{ id: 1, name: "One", fields: [{ name: "part", kind: "text", value: "p" }] }] }]);
		assertEqual(kept.form.values(), { one: 1, part: "p" }, "a read-only choice with a number as its id");
		assertThrows(() => createForm([{ name: "a", kind: "choice", options: [{ id: 1, name: "One", fields: [{ name: "b", kind: "text" }] }, { id: 2, name: "Two", fields: [{ name: "b", kind: "text" }] }] }]), /two fields have the name 'b'/, "one name in two options");
	},

	"a choice is a menu, radios or tabs, as it says or as its options need"() {
		const many = (optionCount) => Array.from({ length: optionCount }, (_, optionIndex) => ({ id: optionIndex, name: `n${optionIndex}`, hint: "h" }));
		const declared = {
			plain: { options: ["x", "y"] }, hinted: { options: HINTED }, bringing: { options: [{ id: 1, name: "One", fields: [] }] },
			seven: { options: many(7) }, eight: { options: many(8) },
			menu: { shows: "menu", options: HINTED }, radio: { shows: "radio", options: ["x", "y"] }, tabs: { shows: "tabs", options: many(8) },
			record: { kind: "record", collection: "rigs" }
		};
		const { form } = createForm(Object.entries(declared).map(([name, fieldData]) => ({ name, kind: "choice", label: name, ...fieldData })), { records: () => HINTED });
		assertEqual(Object.keys(declared).map((name) => rowOf(form, name).querySelector(":scope > select, :scope > form-choice").dataset.shows ?? "menu"), ["menu", "radio", "radio", "radio", "menu", "menu", "radio", "tabs", "radio"], "how each is shown");
		const labelNode = rowOf(form, "hinted").querySelector("form-choice > label:nth-child(2)");
		assertEqual([[...labelNode.children].map((partNode) => partNode.localName), labelNode.textContent], [["input", "option-name", "small"], "Ayfirst"], "the parts of an option");
		const groupNames = ["hinted", "radio"].map((name) => [...new Set([...rowOf(form, name).querySelectorAll("input[type=radio]")].map((inputNode) => inputNode.name))]);
		assertEqual([groupNames[0].length, groupNames[1].length, groupNames[0][0] !== groupNames[1][0]], [1, 1, true], "one name a control");
		assertEqual(labelNode.offsetHeight >= 2.4 * parseFloat(getComputedStyle(labelNode).fontSize) - 1, true, "high enough to press");
		const radioNode = labelNode.querySelector("input");
		assertEqual([getComputedStyle(radioNode).appearance, radioNode.offsetWidth > 8], ["auto", true], "a radio is seen");
	},

	"tabs stand side by side and wrap, their input is hidden from the eye alone, and the focus is seen"() {
		testStage.style.width = "320px";
		try {
			const { form } = createForm([{ name: "tabs", kind: "choice", label: "Tabs", shows: "tabs", value: "0", options: Array.from({ length: 9 }, (_, optionIndex) => ({ id: optionIndex, name: `Option number ${optionIndex}` })) }]);
			const choiceNode = form.node.querySelector("form-choice"), [noneLabel, firstLabel] = choiceNode.children, lastLabel = choiceNode.lastElementChild;
			assertEqual([noneLabel.offsetTop === firstLabel.offsetTop, lastLabel.offsetTop > firstLabel.offsetTop, choiceNode.scrollWidth <= choiceNode.clientWidth], [true, true, true], "side by side, wrapped, within 320 px");
			const inputNode = firstLabel.querySelector("input"), inputStyle = getComputedStyle(inputNode);
			assertEqual([inputStyle.opacity, inputStyle.display !== "none", inputStyle.visibility, inputNode.offsetWidth <= 1], ["0", true, "visible", true], "the input");
			// the page of the runner has no window in front, so no :focus matches in it: the rule itself is read
			inputNode.focus();
			const focusRules = [...document.styleSheets].flatMap((styleSheet) => [...styleSheet.cssRules]).flatMap((layerRule) => [...layerRule.cssRules ?? []]).filter((styleRule) => styleRule.selectorText?.includes(":has(:focus-visible)"));
			assertEqual([document.activeElement === inputNode, focusRules.map((styleRule) => [firstLabel.matches(styleRule.selectorText.replace(":has(:focus-visible)", "")), styleRule.style.outline.startsWith("2px solid")])], [true, [[true, true]]], "the focus");
			assertEqual(getComputedStyle(firstLabel).fontWeight !== getComputedStyle(lastLabel).fontWeight, true, "the chosen one");
		} finally {
			testStage.style.width = "";
		}
	},

	async "a choice that is not needed has None among its radios, and may be left empty"() {
		const { form, sent } = createForm([{ name: "free", kind: "choice", label: "Free", options: HINTED }, { name: "need", kind: "choice", label: "Need", required: true, options: HINTED }]);
		const noneLabel = rowOf(form, "Free").querySelector("form-choice > label");
		assertEqual([noneLabel.className, noneLabel.querySelector("input").value, noneLabel.querySelector("input").checked, getComputedStyle(noneLabel.querySelector("option-name"), "::before").content], ["option-none", "", true, "\"None\""], "the first option");
		assertEqual([rowOf(form, "Need").querySelector("label.option-none"), form.values()], [null, { free: null, need: null }], "none where one is needed");
		await form.submit("confirm");
		assertEqual([faultOf(form, "Free"), faultOf(form, "Need"), sent], ["", "required", []], "the needed one");
		assertEqual([getComputedStyle(rowOf(form, "Need").querySelector("form-choice")).outlineStyle, document.activeElement === inputOf(form, "Need")], ["solid", true], "marked and focused");
		pickOption(form, "Free", "b");
		assertEqual(form.values().free, "b", "chosen");
		pickOption(form, "Free", "");
		pickOption(form, "Need", "a");
		await form.submit("confirm");
		assertEqual(sent, [["confirm", { free: null, need: "a" }]], "sent");
	},

	async "an option that cannot be chosen says why, and one chosen already stays chosen"() {
		const fieldList = [{ name: "radio", kind: "choice", label: "Radio", options: REFUSED }, { name: "menu", kind: "choice", label: "Menu", shows: "menu", options: REFUSED }, { name: "many", kind: "several", label: "Many", options: REFUSED }];
		const empty = createForm(fieldList).form;
		pickOption(empty, "Radio", "b");
		pickOption(empty, "Many", "b");
		assertEqual(empty.values(), { radio: null, menu: null, many: [] }, "cannot be chosen");
		const { form, sent } = createForm(fieldList, { values: { radio: "b", menu: "b", many: ["b"] } });
		assertEqual(["Radio", "Many"].map((labelText) => rowOf(form, labelText).querySelector("input[value=b]").disabled), [true, true], "disabled");
		assertEqual(["Radio", "Many"].map((labelText) => [...rowOf(form, labelText).querySelectorAll("small")].map((smallNode) => smallNode.textContent)), [["first", "Full"], ["first", "Full"]], "the reason in place of the hint");
		assertEqual([...inputOf(form, "Menu").options].map((optionNode) => [optionNode.textContent, optionNode.disabled, optionNode.title]), [["", false, ""], ["Ay", false, "first"], ["Bee (Full)", true, "second"]], "in a menu");
		await form.submit("confirm");
		assertEqual(sent, [["confirm", { radio: "b", menu: "b", many: ["b"] }]], "stays chosen");
	},

	"an option has its icon, its hint and its short name"() {
		const options = [{ id: "a", name: "Alpha long", shortName: "A", icon: "disk", hint: "first" }, "plain"];
		const { form } = createForm([{ name: "tabs", kind: "choice", label: "Tabs", shows: "tabs", required: true, options }, { name: "radio", kind: "choice", label: "Radio", required: true, options }, { name: "many", kind: "several", label: "Many", options, value: ["a"] }]);
		const shownName = (labelText) => [...rowOf(form, labelText).querySelectorAll("option-name")].map((nameNode) => [nameNode.textContent, nameNode.title, nameNode.dataset.icon ?? null]);
		assertEqual(shownName("Tabs"), [["A", "Alpha long", "disk"], ["plain", "", null]], "tabs");
		assertEqual(shownName("Radio"), [["Alpha long", "", "disk"], ["plain", "", null]], "radios");
		assertEqual(shownName("Many"), [["Alpha long", "", "disk"], ["plain", "", null]], "several");
		assertEqual([rowOf(form, "Many").querySelector("small").textContent, form.values().many], ["first", ["a"]], "the hint of several");
	},

	async "a clipboard that is refused or missing is told, and a later press that works takes it back"() {
		const { form } = createForm([{ name: "link", kind: "copy", label: "Link", value: "https://rig.example/i/1" }]);
		const copyNode = form.node.querySelector("form-copy"), copyButton = copyNode.querySelector("button"), unhandled = [], nativeOpen = window.open;
		const noteUnhandled = (rejectionEvent) => unhandled.push(String(rejectionEvent.reason));
		const pressWith = async (clipboardValue, pressedNode = copyButton) => {
			Object.defineProperty(navigator, "clipboard", { configurable: true, value: clipboardValue });
			getSelection().removeAllRanges();
			pressedNode.click();
			await nextTurn();
			return [copyNode.className, copyButton.dataset.i, String(getSelection())];
		};
		const refusing = { writeText: () => Promise.reject(new Error("not allowed")) }, working = { writeText: async () => {} };
		addEventListener("unhandledrejection", noteUnhandled);
		window.open = () => null;
		try {
			assertEqual(await pressWith(refusing), ["refused", "copy", "https://rig.example/i/1"], "refused");
			assertEqual(getComputedStyle(copyNode, "::after").content, "\"Selected. Copy it with the keyboard.\"", "the line below");
			assertEqual(await pressWith(working), ["copied", "check", "https://rig.example/i/1"], "a later press that works");
			assertEqual(await pressWith(undefined), ["refused", "copy", "https://rig.example/i/1"], "no clipboard, after a copy");
			assertEqual(await pressWith(refusing, copyNode.querySelector("a")), ["refused", "copy", "https://rig.example/i/1"], "a blocked tab and a refused clipboard");
			await nextTurn();
			assertEqual(unhandled, [], "no promise left");
		} finally {
			removeEventListener("unhandledrejection", noteUnhandled);
			window.open = nativeOpen;
			delete navigator.clipboard;
		}
	},

	"a declaration that cannot work is refused"() {
		assertThrows(() => createForm([{ name: "a", kind: "text" }, { name: "a", kind: "text" }]), /two fields have the name 'a'/, "one name twice");
		assertThrows(() => createForm([{ name: "a", kind: "shade" }]), /'a' is of an unknown kind 'shade'/, "an unknown kind");
	}
};
for (const [caseName, caseBody] of Object.entries(sharedCases)) {
	testCases[`${caseName}, without a template`] = () => caseBody("test");
	testCases[`${caseName}, with a template`] = () => caseBody("placed");
}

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
document.title = `${failedCount === 0 ? "PASS" : "FAIL"} mlt261-forms tests`;
document.documentElement.dataset.testResult = failedCount === 0 ? "pass" : "fail";
