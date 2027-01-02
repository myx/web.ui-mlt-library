// Runs in forms.html. A test passes when its function returns, and fails when it throws.

import { Plane, TemplateSet, buttonNode, el, itemNode } from "../src/mlt261/index.js";
import { ScreenModal } from "../src/mlt261/screens.js";

const { Form, addFieldKinds, addForms, basicDialogs, foldText } = await import(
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
		{ name: "title", kind: "string", label: "Title" },
		{ name: "address", kind: "group", label: "Address", fields: [
			{ name: "city", kind: "string", label: "City", required: true },
			{ name: "zip", kind: "string", label: "Zip", value: "000" }
		] }
	] },
	{ name: "ports", kind: "rows", label: "Ports", fields: [{ name: "port", kind: "number", label: "Port" }] },
	{ name: "note", kind: "string", label: "Note" }
];
const NESTED_VALUES = { site: { title: "t", address: { city: "c" } }, ports: [{ port: 1 }, { port: 2 }] };

const HINTED_OPTIONS = [{ id: "a", name: "Ay", hint: "first" }, { id: "b", name: "Bee", hint: "second" }];
const REFUSED_OPTIONS = [{ id: "a", name: "Ay", hint: "first" }, { id: "b", name: "Bee", hint: "second", refusal: "Full" }];

const TWO_FIELDS = [{ name: "first", kind: "string", label: "First", required: true }, { name: "second", kind: "string", label: "Second" }];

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

/** A plane with the basic dialogs. `box` is the open one, `press` presses in it, and `partsOf` gives its kind, its fields and its commands. */
function createDialogs() {
	const plane = new Plane(testStage.appendChild(el("plane", null, el("screen"))), { templates: pageTemplates });
	plane.addDialogs(basicDialogs());
	const box = () => plane.element.querySelector("modal-screen:not([inert])");
	return {
		plane, box,
		press: (nodeSelector) => box().querySelector(nodeSelector).click(),
		partsOf: () => [box().dataset.kind, [...box().querySelectorAll("form-row label")].map((labelNode) => labelNode.className.replace("label-", "")), [...box().querySelectorAll("form-commands > button[type=submit]")].map((buttonNode) => buttonNode.value)]
	};
}

const testCases = {
	async "every basic dialog is drawn by its ID alone, with its kind, its fields and its commands"() {
		const { plane, box, partsOf } = createDialogs();
		const wantedDialogs = {
			"message": ["info", [], []], "error": ["error", [], []], "confirm": [undefined, [], ["confirm"]], "ask-value": [undefined, [], ["ok"]], "link": [undefined, [], []], "link-blocked": [undefined, [], []],
			"leave": ["alert", [], ["leave"]], "sign-in-ways": [undefined, [], []], "sign-in-address": [undefined, ["address"], ["sign-in"]], "sign-in-code": [undefined, ["code"], ["sign-in"]],
			"sign-in-password": [undefined, ["address", "password"], ["sign-in"]], "new-version": ["info", [], ["new-version"]], "install": [undefined, [], []],
			"offline": ["alert", [], ["retry"]], "connecting": ["info", [], []], "expired": ["alert", [], ["sign-in"]], "refused": ["error", [], []], "obsolete": ["alert", [], ["refresh"]]
		};
		for (const [dialogId, wantedParts] of Object.entries(wantedDialogs)) {
			plane.openDialog(dialogId);
			assertEqual([box().querySelector("header-body > b").className, ...partsOf()], [`dialog-${dialogId}`, ...wantedParts], dialogId);
			assertEqual(getComputedStyle(box().querySelector("header-body > b"), "::before").content.length > 4, true, `the title of ${dialogId}`);
		}
		plane.openDialog("confirm-word", { word: "hall" });
		await nextTurn();
		assertEqual([partsOf()[2], box().querySelector("form-review label") !== null], [["confirm"], true], "confirm-word");
		assertEqual([...document.querySelectorAll("modal-screen:not([inert])")].length, 1, "one box at a time");
	},
	async "every button and every basic dialog has its picture from the library, and a button its words beside it"() {
		const { plane, box } = createDialogs();
		const pictureOf = (pictureNode) => getComputedStyle(pictureNode, "::before").maskImage.match(/^url\("(.*)"\)$/u)?.[1];
		const sourceTexts = await Promise.all(["mlt261/buttons.js", "mlt261-forms/dialogs.js"].map(async (fileName) => (await fetch(`../src/${fileName}`)).text()));
		const rowNode = plane.element.querySelector("screen").appendChild(el("view-commands", null, [...sourceTexts[0].match(/\naddButtons\(\{([^}]*)\}/u)[1].matchAll(/"([a-z-]+)"/gu)].map(([, buttonName]) => buttonNode(buttonName, "none"))));
		assertEqual([...rowNode.children].filter((shownButton) => getComputedStyle(shownButton, "::before").content !== '""' || getComputedStyle(shownButton, "::after").content.length < 4).map((shownButton) => shownButton.className), [], "a button with no words after its picture");
		const pictureAddresses = [...rowNode.children].map((shownButton) => pictureOf(shownButton) ?? shownButton.className);
		for (const [, dialogId] of sourceTexts[1].match(/\nconst BASIC_DIALOGS = \{([^;]*)\};/u)[1].matchAll(/\n\t"([a-z-]+)"/gu)) {
			plane.openDialog(dialogId, { word: "hall" });
			pictureAddresses.push(pictureOf(box().querySelector("view-image") ?? box()) ?? dialogId);
		}
		const goneAddresses = await Promise.all([...new Set(pictureAddresses)].map(async (pictureAddress) => (await (await fetch(pictureAddress)).text()).startsWith("<svg ") ? null : pictureAddress));
		assertEqual(goneAddresses.filter(Boolean), ["install"], "pictures that are not there; the install of this page has a template with no picture");
		assertEqual(new Set(["open", "open-tab", "open-address"].map((buttonName) => pictureOf(rowNode.querySelector(`.button-${buttonName}`)))).size, 3, "three ways to open, three pictures");
		rowNode.firstChild.dataset.i = "unknown";
		assertEqual(pictureOf(rowNode.firstChild)?.endsWith("/i/unknown.svg"), true, "an unknown name has the neutral picture, and no filled square");
	},
	async "a dialog in full screen carries the chosen field actions and every dialog action, the extras only there"() {
		const { plane, box } = createDialogs(), heardCommands = [], sent = [];
		plane.element.style.cssText = "position: fixed; inset: 0;";
		plane.onCommand(({ detail: { command: commandName, target: targetNode } }) => heardCommands.push(`${commandName} ${targetNode?.dataset.arg ?? ""}`));
		const answer = plane.openDialog("ask-value", {
			title: "Edit lamp", isFull: true,
			fields: [
				{ name: "place", kind: "string", label: "Place", menu: [{ id: "lookup", label: "Look up", icon: "search", command: "lookup-place", argument: "place" }] },
				{ name: "note", kind: "string", label: "Note" }
			],
			values: { place: "hall" },
			commands: [{ name: "save", label: "Save" }, { name: "save-pdf", label: "Save as PDF", isExtra: true }, { name: "share", label: "Share", isExtra: true }],
			send: (formValues, commandName) => { sent.push([commandName, formValues]); return "done"; }
		});
		await nextTurn();
		const menuOf = (menuName) => box().querySelector(`dialog-menu menu-section[data-menu="${menuName}"]`), menuActions = () => menuOf("dialog-actions");
		assertEqual([...box().querySelectorAll("form-commands > button[type=submit]")].map((commandNode) => commandNode.value), ["save"], "only the normal command is a button of the form");
		assertEqual([...menuActions().querySelectorAll("menu-block button")].map((entryNode) => entryNode.dataset.arg), ["save", "save-pdf", "share", "close"], "every command and close in the dialog actions");
		assertEqual([menuOf("dialog-field").querySelector("menu-head").textContent, ...box().querySelectorAll("dialog-menu menu-section[data-menu=dialog-field] menu-block button")].map((partNode) => partNode.dataset?.arg ?? partNode), ["Place", "place"], "the chosen field and its entries, first");
		box().querySelector("menu-section[data-menu=dialog-field] menu-block button").click();
		assertEqual([heardCommands, Boolean(box())], [["lookup-place place"], true], "a field action goes to the application and keeps the dialog");
		box().querySelector("form-row[data-field=note] input").focus();
		assertEqual(menuOf("dialog-field"), null, "a field without actions has no field block");
		box().querySelector("form-row[data-field=place] input").focus();
		assertEqual(menuOf("dialog-field")?.querySelector("menu-head").textContent, "Place", "the block follows the selected field");
		const [planeRect, fullRect] = [plane.element, box()].map((shownNode) => shownNode.getBoundingClientRect());
		assertEqual([fullRect.x, fullRect.y, fullRect.width, fullRect.height], [planeRect.x, planeRect.y, planeRect.width, planeRect.height], "the full screen dialog fills its plane");
		const maximizeNode = box().querySelector(".button-maximize");
		maximizeNode.click();
		assertEqual([box().classList.contains("-lt-dialog-full"), maximizeNode.getAttribute("aria-pressed")], [false, "false"], "the head turns full screen back");
		maximizeNode.click();
		box().querySelector('dialog-menu menu-section[data-menu="dialog-actions"] button[data-arg="save-pdf"]').click();
		assertEqual(await answer, { command: "save-pdf", values: { place: "hall", note: "" }, result: "done" }, "an extra command runs from the menu and closes the dialog");
		assertEqual([sent, heardCommands], [[["save-pdf", { place: "hall", note: "" }]], ["lookup-place place"]], "the command sent its values, and no dialog command reached the application");
	},
	"a box stands in the middle of its plane, with a small picture above the text"() {
		const { plane, box } = createDialogs();
		plane.element.style.cssText = "position: fixed; inset: 0;";
		plane.openDialog("confirm", { text: "Stop the lamp?" });
		const [planeRect, boxRect, pictureRect, textRect] = [plane.element, box(), box().querySelector("view-image"), box().querySelector("view-text")].map((shownNode) => shownNode.getBoundingClientRect());
		assertEqual([Math.abs(boxRect.left - planeRect.left - planeRect.right + boxRect.right) <= 1, Math.abs(boxRect.top - planeRect.top - planeRect.bottom + boxRect.bottom) <= 1, boxRect.height < planeRect.height / 2 + 100], [true, true, true], "in the middle, and as high as what is in it");
		assertEqual([Math.round(pictureRect.width / parseFloat(getComputedStyle(box()).fontSize)), pictureRect.bottom <= textRect.top + 1], [5, true], "the picture, in letters of the box");
	},
	"an item has its picture at the side of its lines, in a list and in a pane"() {
		const lampItem = { icon: "key", name: "Hall", lines: ["since May"], state: "on" };
		const placeNode = testStage.appendChild(el("div", { style: "inline-size: 300px" }, el("index-list", null, itemNode({ ...lampItem, command: "pick" })), itemNode(lampItem)));
		for (const shownNode of [placeNode.querySelector(".tile"), placeNode.querySelector("pane-block")]) {
			const [itemRect, nameRect, lineRect] = [shownNode, shownNode.querySelector("b"), shownNode.querySelector("span")].map((partNode) => partNode.getBoundingClientRect());
			assertEqual([nameRect.left - itemRect.left > 32, nameRect.left === lineRect.left, lineRect.top >= nameRect.bottom - 1, itemRect.width > 250], [true, true, true, true], shownNode.localName);
		}
	},
	async "a dialog gives the command and the values, and nothing where it was closed"() {
		const { plane, box, press } = createDialogs();
		const sentValues = [];
		const givenAnswer = plane.openDialog("ask-value", { title: "Name of the lamp", titleShort: "Name", text: "How is it called?", fields: [{ name: "first", kind: "string", required: true }], values: { first: "hall" }, commands: ["add"], send: async (formValues, commandName) => { sentValues.push([commandName, formValues]); return "kept"; } });
		assertEqual([box().querySelector("header-body").textContent, box().querySelector("view-text").textContent, document.activeElement.localName], ["Name", "How is it called?", "input"], "its words, and the focus in the first field");
		press("button[type=submit]");
		assertEqual([await givenAnswer, sentValues], [{ command: "add", values: { first: "hall" }, result: "kept" }, [["add", { first: "hall" }]]], "sent");
		assertEqual([box(), plane.view.isModal], [null, false], "the box is gone");
		for (const closingPress of [() => press(".button-cancel"), () => press(".button-close"), () => plane.element.querySelector("modal-plane").click(), () => box().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })), () => plane.closeModal(), () => plane.openDialog("message")]) {
			const closedAnswer = plane.openDialog("confirm");
			closingPress();
			assertEqual(await closedAnswer, undefined, String(closingPress));
			plane.closeModal();
		}
	},
	async "a refusal stays in the box, and one that comes after the box was closed is told to the caller"() {
		const { plane, box, press } = createDialogs();
		let refuseSend;
		const openRefused = () => plane.openDialog("confirm", { send: () => new Promise((_, rejectSend) => { refuseSend = rejectSend; }) });
		let boxAnswer = openRefused();
		press("button[type=submit]");
		refuseSend(new Error("no lamp"));
		await nextTurn();
		assertEqual(box().querySelector("form-message").textContent, "no lamp", "in the box");
		press(".button-cancel");
		assertEqual(await boxAnswer, undefined, "closed after it");
		boxAnswer = openRefused();
		press("button[type=submit]");
		press(".button-cancel");
		refuseSend(new Error("no hall"));
		assertEqual(await boxAnswer.catch((sendError) => sendError.message), "no hall", "after the box");
		let finishSend;
		boxAnswer = plane.openDialog("confirm", { send: () => new Promise((resolveSend) => { finishSend = resolveSend; }) });
		press("button[type=submit]");
		press(".button-cancel");
		finishSend("done");
		assertEqual((await boxAnswer).result, "done", "done after the box");
	},
	async "a typed text is not lost by Escape or a press beside the box, and Cancel still closes"() {
		const { plane, box, press } = createDialogs();
		const boxAnswer = plane.openDialog("ask-value", { fields: [{ name: "first", kind: "string" }] });
		assertEqual(plane.view.isTouched, false, "nothing typed");
		const inputNode = box().querySelector("input");
		inputNode.value = "x";
		inputNode.dispatchEvent(new Event("input", { bubbles: true }));
		inputNode.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
		plane.element.querySelector("modal-plane").click();
		assertEqual([plane.view.isTouched, box().querySelector("input").value], [true, "x"], "it stays");
		press(".button-cancel");
		assertEqual([await boxAnswer, box()], [undefined, null], "closed by its button");
	},
	async "a box with something typed asks before Escape, its head or a press beside it closes it"() {
		const { plane, box, press } = createDialogs();
		const pressEscape = () => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
		const closingPresses = { "Escape": pressEscape, "the head": () => press(".button-close"), "beside it": () => plane.element.querySelector("modal-plane").click() };
		const isAsked = () => box().querySelector("view-text.leave") !== null;
		const areCommandsShown = () => getComputedStyle(box().querySelector("form-commands")).display !== "none";
		let finishSend;
		const openTyped = () => {
			const boxAnswer = plane.openDialog("ask-value", { fields: [{ name: "first", kind: "string" }, { name: "second", kind: "string" }], send: () => new Promise((resolveSend) => { finishSend = resolveSend; }) });
			const secondInput = box().querySelectorAll("input")[1];
			secondInput.focus();
			secondInput.value = "x";
			secondInput.dispatchEvent(new Event("input", { bubbles: true }));
			return { boxAnswer, secondInput };
		};
		for (const [pressName, closingPress] of Object.entries(closingPresses)) {
			const { boxAnswer, secondInput } = openTyped();
			closingPress();
			assertEqual([isAsked(), areCommandsShown(), document.activeElement.matches(".button-back"), box().querySelector(".leave").getAttribute("role")], [true, false, true, "alert"], `${pressName} asks`);
			press("button.button-back");
			assertEqual([isAsked(), areCommandsShown(), secondInput.value], [false, true, "x"], `${pressName}, back to the text`);
			closingPress();
			press("button.button-leave");
			assertEqual([await boxAnswer, box()], [undefined, null], `${pressName}, left`);
		}
		const { boxAnswer, secondInput } = openTyped();
		pressEscape();
		pressEscape();
		assertEqual([isAsked(), document.activeElement === secondInput], [false, true], "a second Escape goes back to the same field");
		pressEscape();
		secondInput.focus();
		secondInput.dispatchEvent(new Event("input", { bubbles: true }));
		assertEqual([isAsked(), areCommandsShown()], [false, true], "who types on is asked no more");
		press("button[type=submit]");
		pressEscape();
		assertEqual([isAsked(), box() !== null], [false, true], "what is being sent is not called unsent");
		press(".button-close");
		assertEqual(box(), null, "the head closes a box that is sending");
		finishSend("kept");
		assertEqual((await boxAnswer).result, "kept", "sent");
	},
	async "a dialog that cannot be undone starts on Cancel, and one with a word asks for it at once"() {
		const { plane, box } = createDialogs();
		plane.openDialog("confirm", { kind: "danger" });
		assertEqual([document.activeElement.className, box().querySelector("button[type=submit]").classList.contains("danger"), box().dataset.kind], ["button-cancel", true, "danger"], "harm");
		plane.openDialog("confirm");
		assertEqual([document.activeElement.type, box().dataset.kind, box().dataset.tone], ["submit", undefined, "question"], "no harm");
		plane.openDialog("confirm-word", { kind: "danger", word: "hall" });
		await nextTurn();
		assertEqual(document.activeElement.closest("form-review") !== null, true, "the word");
		assertEqual(await plane.openDialog("confirm-word").catch((openError) => /word/.test(openError.message)), true, "no word to type is an error");
	},
	async "the words, the picture, what it is about, the detail and the link stand in their places"() {
		const { plane, box } = createDialogs();
		plane.openDialog("error", { text: el("view-text", { "data-t": "own" }), about: [el("p", null, "a lamp"), el("p", null, "a hall")], detail: "line 7", commands: ["retry"] });
		assertEqual([...box().querySelector("modal-body").children].map((partNode) => partNode.localName), ["view-image", "problem-level", "view-text", "p", "p", "view-detail", "form"], "the order");
		assertEqual([box().querySelector("view-text").dataset.t, box().querySelector("details").open, box().querySelector("details > p").textContent, box().querySelector("view-image").dataset.i], ["own", false, "line 7", "error"], "each");
		plane.openDialog("link", { link: "https://rig.example/i/1" });
		assertEqual([document.activeElement.href, box().querySelector("view-commands > button").className], ["https://rig.example/i/1", "button-ok main"], "a link has the focus");
		plane.openDialog("message", { icon: "person" });
		assertEqual([box().dataset.tone, box().dataset.kind], ["person", undefined], "a picture of the application has its own tone");
		const pictureOf = (dialogData) => { plane.openDialog("confirm", dialogData); return box().querySelector("view-image").dataset.i; };
		assertEqual([pictureOf({}), pictureOf({ kind: "danger" }), pictureOf({ kind: "success" }), pictureOf({ kind: "danger", icon: "trash" })], ["question", "danger", "check", "trash"], "a kind brings its picture");
		const levelOf = (dialogData) => { pictureOf(dialogData); const levelNode = box().querySelector("modal-body > problem-level"); const [levelBox, bodyBox] = [levelNode, box().querySelector("modal-body")].map((partNode) => partNode?.getBoundingClientRect()); return [levelNode?.className ?? "", levelBox ? levelBox.width > 9 && Math.abs(levelBox.left + levelBox.right - bodyBox.left - bodyBox.right) < 4 : false]; };
		assertEqual([levelOf({ kind: "danger" }), levelOf({ kind: "alert" }), levelOf({})], [["level-danger", true], ["level-warn", false], ["", false]], "and the word of its level, which danger shows to everybody");
	},
	async "a press anywhere closes a message of words alone"() {
		const { plane, box } = createDialogs();
		const messageAnswer = plane.openDialog("message", { text: "Done" });
		box().querySelector("view-text").click();
		assertEqual([await messageAnswer, box()], [undefined, null], "words alone");
		plane.openDialog("message", { text: "Keys", about: el("p", null, "one key") });
		box().querySelector("view-text").click();
		assertEqual(box() !== null, true, "one that shows more stays");
	},
	async "an application replaces a dialog by a template or by a function, and an unknown ID is an error"() {
		const { plane, box } = createDialogs();
		plane.openDialog("install", { text: "Press Share" });
		assertEqual([box().className.includes("own-install"), box().querySelector("own-place > view-text").textContent, box().querySelector("modal-body").lastElementChild.localName], [true, "Press Share", "view-commands"], "its template, and what it does not name follows");
		plane.addDialogs({ "sign-in-code": async (dialogPlane, dialogData) => [dialogPlane === plane, dialogData.length], "own-dialog": (dialogPlane) => dialogPlane.openDialog("ask-value", { title: "Own" }) });
		assertEqual(await plane.openDialog("sign-in-code", { length: 6 }), [true, 6], "its function");
		plane.openDialog("own-dialog");
		assertEqual(box().querySelector("header-body").textContent, "Own", "one of its own");
		assertEqual(await plane.openDialog("no-such").catch((openError) => openError.message), "mlt: no dialog 'no-such'", "unknown");
	},
	async "the fields of a sign-in tell the browser what they hold"() {
		const { plane, box } = createDialogs();
		plane.openDialog("sign-in-password", { fields: [{ name: "note", kind: "string" }] });
		assertEqual([...box().querySelectorAll("form-row input")].map((inputNode) => [inputNode.type, inputNode.autocomplete]), [["email", "username"], ["password", "current-password"], ["text", "off"]], "password, and a field added by the data");
		plane.openDialog("sign-in-code");
		assertEqual(box().querySelector("input").autocomplete, "one-time-code", "code");
	},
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
		const startValues = { string: "a", text: "b\nc", password: "p ", number: 0, flag: true, choice: "1", several: ["1", "two"], moment: "2026-05-04T09:30:00.000Z", record: "r2", colour: "#1177cc", rows: [{ port: 80 }, { port: 443 }] };
		const fieldList = Object.keys(startValues).map((kind) => ({ name: kind, kind, label: kind, options, collection: "rigs", fields: [{ name: "port", kind: "number" }] }));
		const toolOptions = { records: (collectionName) => (collectionName === "rigs" ? [{ id: "r1", name: "R1" }, { id: "r2", name: "R2" }] : []) };
		assertEqual(createForm([...fieldList, { name: "file", kind: "file" }], { ...toolOptions, values: startValues }).form.values(), { ...startValues, file: null }, "given values");
		assertEqual(createForm(fieldList, toolOptions).form.values(), { string: "", text: "", password: "", number: null, flag: false, choice: null, several: [], moment: null, record: null, colour: null, rows: [] }, "no values");
	},

	"a value of an earlier run goes before the default, and data is text"() {
		const { form } = createForm([{ name: "one", kind: "string", label: "<b>One</b>", hint: "<i>hint</i>", value: "default" }, { name: "two", kind: "string", value: "default" }], { values: { one: "earlier" } });
		assertEqual(form.values(), { one: "earlier", two: "default" }, "values");
		assertEqual([form.node.querySelector("b, i"), form.node.querySelector("form-hint").textContent, form.node.querySelectorAll("label")[1].className], [null, "<i>hint</i>", "label-two"], "texts");
	},

	async "limits, patterns and needed fields each have their word"() {
		const { form } = createForm([
			{ name: "low", kind: "number", label: "Low", min: 5 }, { name: "high", kind: "number", label: "High", max: 5 },
			{ name: "long", kind: "string", label: "Long", max: 3 }, { name: "wrong", kind: "string", label: "Wrong", pattern: "[a-z]+" },
			{ name: "agree", kind: "flag", label: "Agree", required: true }, { name: "pick", kind: "several", label: "Pick", options: ["x"], required: true },
			{ name: "blank", kind: "string", label: "Blank", required: true }, { name: "zero", kind: "number", label: "Zero", required: true },
			{ name: "free", kind: "string", label: "Free", pattern: "[a-z]+", max: 3 }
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
			{ name: "version", kind: "number", hidden: true, value: 7 }, { name: "terms", kind: "text", label: "Terms", readOnly: true, value: "The text", required: true },
			{ name: "rig", kind: "choice", label: "Rig", options: ["a"], value: "gone", readOnly: true, required: true }
		]);
		assertEqual([rowOf(form, "Terms").querySelector("textarea").readOnly, rowOf(form, "Rig").querySelector("select").disabled, form.node.querySelectorAll("form-row").length], [true, true, 2], "on screen");
		await form.submit("confirm");
		assertEqual(sent, [["confirm", { version: 7, terms: "The text", rig: "gone" }]], "sent");
	},

	async "rows are added, removed and checked"() {
		const { form, sent } = createForm([{ name: "ports", kind: "rows", label: "Ports", fields: [{ name: "port", kind: "number", label: "Port", required: true }] }], { values: { ports: [{ port: 1 }, { port: 2 }] } });
		assertEqual([".button-remove", ".button-add"].map((buttonPath) => getComputedStyle(form.node.querySelector(buttonPath), "::before").display), ["block", "block"], "their pictures have a size");
		form.node.querySelector(".button-remove").click();
		form.node.querySelector(".button-add").click();
		assertEqual([form.values(), form.isTouched], [{ ports: [{ port: 2 }, { port: null }] }, true], "values");
		await form.submit("confirm");
		const portErrors = [...form.node.querySelectorAll("form-item form-error")];
		assertEqual([faultOf(form, "Ports"), portErrors.map((errorNode) => errorNode.className), sent], ["inside", ["", "required"], []], "faults");
		assertEqual(document.activeElement === form.node.querySelectorAll("form-item input")[1], true, "focus on the wrong one");
	},

	"a command has its icon where one is declared"() {
		const { form } = createForm(TWO_FIELDS, {}, { commands: [{ name: "save", icon: "disk" }, { name: "drop" }, { name: "confirm" }, { name: "retry", label: "Once more" }] });
		assertEqual([...form.node.querySelectorAll("form-commands > button")].map((commandNode) => commandNode.dataset.icon ?? "none").join(), "disk,none,check,none", "its own, else that of its name in the one set of buttons");
	},

	"the buttons of rows take their icons from the one set of buttons"() {
		const { form } = createForm([{ name: "ports", kind: "rows", label: "Ports", fields: [{ name: "port", kind: "number", label: "Port" }] }], { values: { ports: [{ port: 1 }] } });
		assertEqual(["remove", "add"].map((buttonName) => form.node.querySelector(`.button-${buttonName}`).dataset.i), ["remove", "add"], "icons");
	},

	"a template places what it names, and nothing is lost"() {
		const { form } = createForm([...TWO_FIELDS, { name: "newer", kind: "string", label: "Newer" }], {}, { id: "placed", title: "Title" });
		const layoutNode = form.node.querySelector("form-layout.two-columns");
		assertEqual([...layoutNode.children].map((partNode) => partNode.querySelector("label")?.textContent ?? partNode.localName), ["Second", "form-commands", "First"], "in the template");
		assertEqual([...form.node.children].map((partNode) => partNode.querySelector(":scope > label")?.textContent ?? partNode.localName), ["form-layout", "Newer", "form-message"], "after it");
	},

	"a control by name goes before one by kind, and that before the library's"() {
		const createMarked = (markText) => () => {
			const inputNode = el("input", { type: "text", "data-mark": markText });
			return { node: inputNode, read: () => `${markText}:${inputNode.value}`, write(newValue) { inputNode.value = newValue ?? ""; } };
		};
		const { form } = createForm([{ name: "host", kind: "string", value: "h" }, { name: "other", kind: "string", value: "o" }, { name: "plain", kind: "text", value: "p" }], { controls: { byName: { host: createMarked("name") }, byKind: { string: createMarked("kind") } } });
		assertEqual(form.values(), { host: "name:h", other: "kind:o", plain: "p" }, "values");
	},

	"a kind of field is known by its name in every form, and the last word counts"() {
		const createLevel = (markText) => () => {
			const inputNode = el("input", { type: "range" });
			return { node: inputNode, read: () => `${markText}:${inputNode.value}`, write(newValue) { inputNode.value = newValue; } };
		};
		const levelField = [{ name: "level", kind: "test-level", value: 7 }], levelOf = (...formParts) => createForm(levelField, ...formParts).form.values().level;
		assertThrows(() => createForm(levelField), /unknown kind 'test-level'/u, "before it is added");
		addFieldKinds({ "test-level": createLevel("first") });
		assertEqual([levelOf(), levelOf({}, { id: "other" })], ["first:7", "first:7"], "in two forms");
		addFieldKinds({ "test-level": createLevel("own") });
		assertEqual([levelOf(), levelOf({ controls: { byKind: { "test-level": createLevel("here") } } })], ["own:7", "here:7"], "a later layer, and one form alone");
	},

	"a kind of field may bring a picture, and the fields of that kind show it"() {
		const createStars = () => ({ node: el("input", { type: "range", min: 1, max: 5 }), read: () => 3, write() {} });
		addFieldKinds({ "test-stars": { create: createStars, icon: "info" } });
		const { form } = createForm([{ name: "rating", kind: "test-stars", label: "Rating" }, { name: "plain", kind: "string", label: "Plain" }]);
		assertEqual([...form.node.querySelectorAll("form-row > label")].map((labelNode) => labelNode.dataset.icon ?? null), ["info", null], "the kind picture on its labels");
		assertEqual(getComputedStyle(form.node.querySelector("form-row > label"), "::before").display, "inline-block", "the picture is shown");
		addFieldKinds({ "test-stars": createStars });
		const { form: plainStars } = createForm([{ name: "rating", kind: "test-stars", label: "Rating" }]);
		assertEqual(plainStars.node.querySelector("form-row > label").dataset.icon ?? null, null, "a later declaration without a picture removes it");
	},

	async "a form is known by its ID, with its fields and its commands, and what is given goes before"() {
		const formOptions = { send: async () => {} }, partsOf = (formData) => { const { node } = new Form(formData, formOptions); return [[...node.querySelectorAll("form-row label")].map((labelNode) => labelNode.className), [...node.querySelectorAll("form-commands > button")].map((buttonNode) => buttonNode.value)]; };
		assertThrows(() => new Form({ id: "test-lamp" }, formOptions), /no form 'test-lamp'/u, "before it is added");
		addForms({ "test-lamp": { icon: "lamp", fields: [{ name: "place", kind: "string" }], commands: ["add"] } });
		assertEqual(partsOf({ id: "test-lamp" }), [["label-place"], ["add"]], "by the ID alone");
		assertEqual(partsOf({ id: "test-lamp", fields: [{ name: "colour", kind: "string" }] }), [["label-colour"], ["add"]], "other fields are given");
		const { plane, box } = createDialogs();
		plane.openDialog("ask-value", { formId: "test-lamp", fields: [{ name: "note", kind: "string" }] });
		assertEqual([box().querySelector("header-body > b").className, box().dataset.tone, [...box().querySelectorAll("form-row label")].map((labelNode) => labelNode.className), box().querySelector("button[type=submit]").value], ["dialog-test-lamp", "lamp", ["label-place", "label-note"], "add"], "in a box, with one field more");
		plane.closeModal();
		addForms({ "test-lamp": { fields: [{ name: "room", kind: "string" }], commands: ["save"] } });
		assertEqual(partsOf({ id: "test-lamp" }), [["label-room"], ["save"]], "a later layer takes its place");
	},

	async "commands: the pressed one is sent, a broken connection keeps the form"() {
		const created = createForm([{ name: "text", kind: "string", label: "Text" }], {}, { commands: [{ name: "save", label: "Save" }, { name: "stop", isDanger: true }] });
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
			assertEqual([Math.abs(copyButton.offsetWidth - iconWidth) < 8, copyButton.offsetWidth < 64, getComputedStyle(form.node.querySelector("value-copy"), "::after").content], [true, true, '"Copied"'], "the button stays an icon, and a line of its own says it is copied");
		} finally {
			delete navigator.clipboard;
			form.node.remove();
		}
		assertEqual([copiedTexts, form.node.querySelector("value-copy").className, form.values()], [["https://rig.example/i/1"], "copied", {}], "copied, values");
		assertEqual(Object.keys(form.values()), [], "names of the values");
	},

	async "an address to copy is a link: a click opens a tab, a blocked tab is copied, and a click with a key is left to the browser"() {
		const copiedTexts = [], openedTabs = [], nativeOpen = window.open;
		let openedTab = { opener: window };
		const { form } = createForm([{ name: "link", kind: "copy", label: "Link", value: "https://rig.example/i/1" }, { name: "word", kind: "copy", label: "Word", value: "no address" }, { name: "mail", kind: "copy", label: "Mail", value: "mailto:rig@example.org?subject=Lamps" }]);
		const [linkCopy, wordCopy, mailCopy] = form.node.querySelectorAll("value-copy"), linkNode = linkCopy.firstElementChild;
		document.body.append(form.node);
		Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (copiedText) => copiedTexts.push(copiedText) } });
		window.open = (...openWords) => { openedTabs.push(openWords); return openedTab; };
		try {
			assertEqual([linkNode.href, linkNode.target, linkNode.rel, linkNode.textContent], ["https://rig.example/i/1", "_blank", "noreferrer", "https://rig.example/i/1"], "the link");
			assertEqual([wordCopy.querySelector("a[href]"), wordCopy.firstElementChild.textContent], [null, "no address"], "a text that is no address");
			const mailLink = mailCopy.firstElementChild;
			let isMailLeft = false;
			assertEqual([mailLink.getAttribute("href"), mailLink.target, mailLink.textContent], ["mailto:rig@example.org?subject=Lamps", "", "rig@example.org"], "a mail address is a link with no tab, and its words are the address alone");
			form.node.addEventListener("click", (clickEvent) => { isMailLeft = !clickEvent.defaultPrevented; clickEvent.preventDefault(); }, { once: true });
			mailLink.click();
			assertEqual([isMailLeft, openedTabs.length], [true, 0], "a click on a mail address is left to the browser");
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

	async "a flag may end by itself: at a moment that comes, or never"() {
		const { form, sent } = createForm([{ name: "quiet", kind: "flag", hasEnd: true, label: "Quiet", value: { until: "2100-01-01T10:00:00.000Z" } }]);
		const flagRow = rowOf(form, "Quiet"), endNode = flagRow.querySelector(".flag-until"), [flagInput, endInput] = flagRow.querySelectorAll("input");
		assertEqual([form.values().quiet, endNode.hidden, Number.parseFloat(getComputedStyle(endNode, "::before").marginInlineEnd) > 2], [{ until: "2100-01-01T10:00:00.000Z" }, false, true], "its end, whose word stands clear of the date");
		endInput.value = "2020-01-01T10:00";
		await form.submit("confirm");
		assertEqual([faultOf(form, "Quiet"), sent], ["past", []], "an end that is over");
		endInput.value = "";
		assertEqual(form.values().quiet, true, "no end");
		flagInput.click();
		assertEqual([form.values().quiet, endNode.hidden], [false, true], "off");
	},

	async "a colour is picked or typed, and one that is none is refused"() {
		const { form, sent } = createForm([{ name: "front", kind: "colour", label: "Front" }]);
		const [pickerNode, codeNode] = rowOf(form, "Front").querySelectorAll("input");
		assertEqual(pickerNode.offsetHeight, codeNode.offsetHeight, "the picker is as high as the code beside it");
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
		assertEqual(["Size", "Up", "Home", "Key", "Tags"].map((labelText) => rowOf(form, labelText).querySelector("form-value").innerHTML), ["1.5 kB", "1 hr 30 min", '<a href="https://example.org/a" target="_blank" rel="noreferrer">https://example.org/a</a>', "<code>k1</code>", "a, b"], "shown");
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
		const frozenRecord = { line: "x", pick: "a", deep: { flag: true } };
		const { form, sent } = createForm([{ name: "frozen", kind: "group", label: "Frozen", readOnly: true, value: frozenRecord, fields: [{ name: "line", kind: "string", required: true }, { name: "pick", kind: "choice", options: HINTED_OPTIONS }, { name: "deep", kind: "group", fields: [{ name: "flag", kind: "flag" }] }] }]);
		assertEqual([...form.node.querySelectorAll("input")].map((inputNode) => inputNode.readOnly || inputNode.disabled), [true, true, true, true, true], "nothing can be changed");
		await form.submit("confirm");
		assertEqual(sent, [["confirm", { frozen: frozenRecord }]], "sent");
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
				{ name: "at", kind: "string", label: "At", required: true },
				{ name: "again", kind: "choice", label: "Again", options: [{ id: "no", name: "No" }, { id: "yes", name: "Yes", fields: [{ name: "days", kind: "number", label: "Days", required: true }] }] }
			] },
			{ id: "mail", name: "Mail", fields: [{ name: "copy", kind: "flag", label: "Copy" }, { name: "to", kind: "string", label: "To", required: true, when: { field: "copy", is: [true] } }] }
		] }, { name: "after", kind: "string", label: "After" }];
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
		const keptForm = createForm([{ name: "one", kind: "choice", readOnly: true, value: 1, options: [{ id: 1, name: "One", fields: [{ name: "part", kind: "string", value: "p" }] }] }]);
		assertEqual(keptForm.form.values(), { one: 1, part: "p" }, "a read-only choice with a number as its id");
		assertThrows(() => createForm([{ name: "a", kind: "choice", options: [{ id: 1, name: "One", fields: [{ name: "b", kind: "string" }] }, { id: 2, name: "Two", fields: [{ name: "b", kind: "string" }] }] }]), /two fields have the name 'b'/, "one name in two options");
	},

	"a choice is a menu, radios or tabs, as it says or as its options need"() {
		const many = (optionCount) => Array.from({ length: optionCount }, (_, optionIndex) => ({ id: optionIndex, name: `n${optionIndex}`, hint: "h" }));
		const declaredChoices = {
			plain: { options: ["x", "y"] }, hinted: { options: HINTED_OPTIONS }, bringing: { options: [{ id: 1, name: "One", fields: [] }] },
			seven: { options: many(7) }, eight: { options: many(8) },
			menu: { shows: "menu", options: HINTED_OPTIONS }, radio: { shows: "radio", options: ["x", "y"] }, tabs: { shows: "tabs", options: many(8) },
			record: { kind: "record", collection: "rigs" }
		};
		const { form } = createForm(Object.entries(declaredChoices).map(([fieldName, fieldData]) => ({ name: fieldName, kind: "choice", label: fieldName, ...fieldData })), { records: () => HINTED_OPTIONS });
		assertEqual(Object.keys(declaredChoices).map((fieldName) => rowOf(form, fieldName).querySelector(":scope > select, :scope > form-choice").dataset.shows ?? "menu"), ["menu", "radio", "radio", "radio", "menu", "menu", "radio", "tabs", "radio"], "how each is shown");
		const labelNode = rowOf(form, "hinted").querySelector("form-choice > label:nth-child(2)");
		assertEqual([[...labelNode.children].map((partNode) => partNode.localName), labelNode.textContent], [["input", "option-name", "small"], "Ayfirst"], "the parts of an option");
		const groupNames = ["hinted", "radio"].map((fieldName) => [...new Set([...rowOf(form, fieldName).querySelectorAll("input[type=radio]")].map((inputNode) => inputNode.name))]);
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
		const { form, sent } = createForm([{ name: "free", kind: "choice", label: "Free", options: HINTED_OPTIONS }, { name: "need", kind: "choice", label: "Need", required: true, options: HINTED_OPTIONS }]);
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

	async "the focus goes to the first wrong field, a choice too, and to the option that is chosen"() {
		const { form } = createForm([{ name: "free", kind: "choice", label: "Free", options: HINTED_OPTIONS, value: "b" }, { name: "need", kind: "choice", label: "Need", required: true, options: HINTED_OPTIONS }, ...TWO_FIELDS]);
		form.focus();
		assertEqual([document.activeElement.type, document.activeElement.value, document.activeElement.checked], ["radio", "b", true], "the chosen option");
		await form.submit("confirm");
		assertEqual([faultOf(form, "Need"), faultOf(form, "First"), document.activeElement === inputOf(form, "Need")], ["required", "required", true], "the choice stands before the text");
	},

	async "an option that cannot be chosen says why, and one chosen already stays chosen"() {
		const fieldList = [{ name: "radio", kind: "choice", label: "Radio", options: REFUSED_OPTIONS }, { name: "menu", kind: "choice", label: "Menu", shows: "menu", options: REFUSED_OPTIONS }, { name: "many", kind: "several", label: "Many", options: REFUSED_OPTIONS }];
		const emptyForm = createForm(fieldList).form;
		pickOption(emptyForm, "Radio", "b");
		pickOption(emptyForm, "Many", "b");
		assertEqual(emptyForm.values(), { radio: null, menu: null, many: [] }, "cannot be chosen");
		const { form, sent } = createForm(fieldList, { values: { radio: "b", menu: "b", many: ["b"] } });
		assertEqual(["Radio", "Many"].map((labelText) => rowOf(form, labelText).querySelector("input[value=b]").disabled), [true, true], "disabled");
		assertEqual(["Radio", "Many"].map((labelText) => [...rowOf(form, labelText).querySelectorAll("small")].map((smallNode) => smallNode.textContent)), [["first", "Full"], ["first", "Full"]], "the reason in place of the hint");
		assertEqual([...inputOf(form, "Menu").options].map((optionNode) => [optionNode.textContent, optionNode.disabled, optionNode.title]), [["", false, ""], ["Ay", false, "first"], ["Bee (Full)", true, "second"]], "in a menu");
		await form.submit("confirm");
		assertEqual(sent, [["confirm", { radio: "b", menu: "b", many: ["b"] }]], "stays chosen");
	},

	"an option has its icon, its hint and its short name"() {
		const shownOptions = [{ id: "a", name: "Alpha long", title: "Alpha long", titleShort: "A", icon: "disk", hint: "first" }, "plain"];
		const { form } = createForm([{ name: "tabs", kind: "choice", label: "Tabs", shows: "tabs", required: true, options: shownOptions }, { name: "radio", kind: "choice", label: "Radio", required: true, options: shownOptions }, { name: "many", kind: "several", label: "Many", options: shownOptions, value: ["a"] }]);
		const shownName = (labelText) => [...rowOf(form, labelText).querySelectorAll("option-name")].map((nameNode) => [nameNode.textContent, nameNode.title, nameNode.dataset.icon ?? null]);
		assertEqual(shownName("Tabs"), [["A", "Alpha long", "disk"], ["plain", "", null]], "tabs");
		assertEqual(shownName("Radio"), [["Alpha long", "", "disk"], ["plain", "", null]], "radios");
		assertEqual(shownName("Many"), [["Alpha long", "", "disk"], ["plain", "", null]], "several");
		assertEqual([rowOf(form, "Radio").querySelector("option-full")?.textContent, rowOf(form, "Radio").querySelector("option-short")?.dataset.short], ["Alpha long", "A"], "the full and short labels for a narrow plane");
		assertEqual([rowOf(form, "Many").querySelector("small").textContent, form.values().many], ["first", ["a"]], "the hint of several");
	},

	async "a clipboard that is refused or missing is told, and a later press that works takes it back"() {
		const { form } = createForm([{ name: "link", kind: "copy", label: "Link", value: "https://rig.example/i/1" }]);
		const copyNode = form.node.querySelector("value-copy"), copyButton = copyNode.querySelector("button"), unhandledReasons = [], nativeOpen = window.open;
		const noteUnhandled = (rejectionEvent) => unhandledReasons.push(String(rejectionEvent.reason));
		const pressWith = async (clipboardValue, pressedNode = copyButton) => {
			Object.defineProperty(navigator, "clipboard", { configurable: true, value: clipboardValue });
			getSelection().removeAllRanges();
			pressedNode.click();
			await nextTurn();
			return [copyNode.className, copyButton.dataset.i, String(getSelection())];
		};
		const refusingClipboard = { writeText: () => Promise.reject(new Error("not allowed")) }, workingClipboard = { writeText: async () => {} };
		addEventListener("unhandledrejection", noteUnhandled);
		window.open = () => null;
		try {
			assertEqual(await pressWith(refusingClipboard), ["refused", "copy", "https://rig.example/i/1"], "refused");
			assertEqual(getComputedStyle(copyNode, "::after").content, "\"Selected. Copy it with the keyboard.\"", "the line below");
			assertEqual(await pressWith(workingClipboard), ["copied", "check", "https://rig.example/i/1"], "a later press that works");
			assertEqual(await pressWith(undefined), ["refused", "copy", "https://rig.example/i/1"], "no clipboard, after a copy");
			assertEqual(await pressWith(refusingClipboard, copyNode.querySelector("a")), ["refused", "copy", "https://rig.example/i/1"], "a blocked tab and a refused clipboard");
			await nextTurn();
			assertEqual(unhandledReasons, [], "no promise left");
		} finally {
			removeEventListener("unhandledrejection", noteUnhandled);
			window.open = nativeOpen;
			delete navigator.clipboard;
		}
	},

	async "a number with a step is wrong off it, counted from its min or from 0, and its unit stands after the input"() {
		const { form, sent } = createForm([
			{ name: "weight", kind: "number", label: "Weight", min: 0.25, step: 0.5, digits: 2, unit: "kg" },
			{ name: "count", kind: "number", label: "Count", step: 5, value: 10 },
			{ name: "plain", kind: "number", label: "Plain", min: 1 },
			{ name: "kept", kind: "number", label: "Kept", step: 5, value: 7, readOnly: true }
		]);
		assertEqual(["Weight", "Count", "Plain"].map((labelText) => [inputOf(form, labelText).step, inputOf(form, labelText).min]), [["0.5", "0.25"], ["5", ""], ["any", ""]], "the step and the min of the input");
		assertEqual(form.values(), { weight: null, count: 10, plain: null, kept: 7 }, "the start values");
		const unitNode = inputOf(form, "Weight").nextElementSibling;
		assertEqual([unitNode.localName, unitNode.textContent, inputOf(form, "Weight").getAttribute("aria-describedby").split(" ").includes(unitNode.id), rowOf(form, "Plain").querySelector("form-unit")], ["form-unit", "kg", true, null], "the unit");
		assertEqual([unitNode.offsetLeft > inputOf(form, "Weight").offsetLeft, unitNode.offsetTop < inputOf(form, "Weight").offsetTop + inputOf(form, "Weight").offsetHeight], [true, true], "on the line of the input");
		enterValue(form, "Weight", "1");
		enterValue(form, "Count", "7");
		enterValue(form, "Plain", "1.2345");
		await form.submit("confirm");
		assertEqual([["Weight", "Count", "Plain", "Kept"].map((labelText) => faultOf(form, labelText)), sent], [["wrong", "wrong", "", ""], []], "off the step");
		enterValue(form, "Weight", "0");
		await form.submit("confirm");
		assertEqual(faultOf(form, "Weight"), "low", "under the min");
		enterValue(form, "Weight", "1.25");
		enterValue(form, "Count", "");
		await form.submit("confirm");
		assertEqual(sent, [["confirm", { weight: 1.25, count: null, plain: 1.2345, kept: 7 }]], "sent");
	},

	"short options of several stand in columns, as many as there is room for"() {
		const dayNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], { form } = createForm([{ name: "days", kind: "several", label: "Days", shows: "grid", options: dayNames, value: ["Friday"] }]);
		const optionNodes = [...form.node.querySelectorAll("form-options > label")], columnsAt = (formWidth) => {
			form.node.style.inlineSize = formWidth;
			return new Set(optionNodes.map((optionNode) => Math.round(optionNode.getBoundingClientRect().left))).size;
		};
		assertEqual([columnsAt("640px") > 2, columnsAt("150px")], [true, 1], "the columns of a wide form and of a narrow one");
		assertEqual(form.node.scrollWidth <= form.node.clientWidth, true, "nothing goes over the edge of a narrow form");
		assertEqual([optionNodes.length, form.values().days], [7, ["Friday"]], "the options and the value are those of any several");
	},

	"the word of a switch stands as far from its box as the word of an option"() {
		const { form: { node: formNode } } = createForm([{ name: "isLit", kind: "flag", label: "Lit" }, { name: "rooms", kind: "several", label: "Rooms", options: ["Hall"] }]);
		const gapOf = (boxNode, wordNode) => Math.round(wordNode.getBoundingClientRect().left - boxNode.getBoundingClientRect().right), switchRow = formNode.querySelector("form-row[data-kind=flag]"), optionNode = formNode.querySelector("form-options > label");
		const switchGap = gapOf(switchRow.querySelector("input"), switchRow.querySelector("label"));
		assertEqual([switchGap > 0, switchGap], [true, gapOf(optionNode.querySelector("input"), optionNode.querySelector("option-name"))], "the two gaps");
	},

	async "a flag that is open has Yes and No and no answer at the start, and No is an answer"() {
		const { form, sent } = createForm([
			{ name: "answer", kind: "flag", isOpen: true, label: "Answer", required: true },
			{ name: "why", kind: "string", label: "Why", when: { field: "answer", is: [false] } },
			{ name: "free", kind: "flag", isOpen: true, label: "Free" },
			{ name: "kept", kind: "flag", isOpen: true, label: "Kept", value: false, readOnly: true },
			{ name: "told", kind: "flag", isOpen: true, label: "Told", value: true }
		]);
		const radioList = [...rowOf(form, "Answer").querySelectorAll(":scope > form-choice[data-shows=radio] > label > input[type=radio]")];
		assertEqual([radioList.map((inputNode) => [inputNode.value, inputNode.checked, inputNode.required]), radioList.map((inputNode) => getComputedStyle(inputNode.nextElementSibling, "::before").content)], [[["true", false, true], ["false", false, true]], ['"Yes"', '"No"']], "the two radios");
		assertEqual([radioList[0].name === radioList[1].name, radioList[0].parentNode.offsetHeight >= 2.4 * parseFloat(getComputedStyle(radioList[0].parentNode).fontSize) - 1], [true, true], "one group, high enough to press");
		const groupNode = rowOf(form, "Answer").querySelector("form-choice");
		assertEqual([groupNode.getAttribute("role"), groupNode.getAttribute("aria-labelledby") === rowOf(form, "Answer").querySelector("label").id, groupNode.getAttribute("aria-describedby").endsWith("-error")], ["group", true, true], "named and described");
		assertEqual([...rowOf(form, "Kept").querySelectorAll("input")].map((inputNode) => [inputNode.disabled, inputNode.checked]), [[true, false], [true, true]], "read only");
		assertEqual(form.values(), { answer: null, free: null, kept: false, told: true }, "the start values");
		await form.submit("confirm");
		assertEqual([faultOf(form, "Answer"), faultOf(form, "Free"), sent], ["required", "", []], "no answer");
		pickOption(form, "Answer", "false");
		await form.submit("confirm");
		assertEqual(sent, [["confirm", { answer: false, why: "", free: null, kept: false, told: true }]], "No is sent");
	},

	async "a map is rows of names and values, and gives a record with any name"() {
		const { form, sent } = createForm([{ name: "tags", kind: "map", label: "Tags", value: JSON.parse('{"__proto__": "p", "constructor": "c"}') }, { name: "none", kind: "map", label: "None" }]);
		const inputList = () => [...rowOf(form, "Tags").querySelectorAll("form-item input")];
		assertEqual(inputList().map((inputNode) => inputNode.value), ["__proto__", "p", "constructor", "c"], "the start rows");
		assertEqual([...rowOf(form, "Tags").querySelector("form-item").querySelectorAll("label")].map((labelNode) => getComputedStyle(labelNode, "::before").content), ['"Name"', '"Value"'], "the labels");
		assertEqual(JSON.stringify(form.values()), '{"tags":{"__proto__":"p","constructor":"c"},"none":{}}', "the record");
		rowOf(form, "None").querySelector(".button-add").click();
		await form.submit("confirm");
		assertEqual(JSON.stringify(sent), '[["confirm",{"tags":{"__proto__":"p","constructor":"c"},"none":{}}]]', "a row with neither is left out");
	},

	async "a map marks the second of two names and a value with no name, at the name"() {
		const { form, sent } = createForm([{ name: "tags", kind: "map", label: "Tags", required: true }]);
		await form.submit("confirm");
		assertEqual([faultOf(form, "Tags"), sent], ["required", []], "needed");
		for (const rowTexts of [["__proto__", "a"], ["__proto__", "b"], ["", "c"], ["constructor", ""], ["", ""]]) {
			rowOf(form, "Tags").querySelector(".button-add").click();
			[...rowOf(form, "Tags").querySelector("form-item:last-child").querySelectorAll("input")].forEach((inputNode, inputIndex) => {
				inputNode.value = rowTexts[inputIndex];
				inputNode.dispatchEvent(new Event("input", { bubbles: true }));
			});
		}
		await form.submit("confirm");
		const errorList = [...rowOf(form, "Tags").querySelectorAll("form-item form-error")];
		assertEqual([faultOf(form, "Tags"), errorList.map((errorNode) => errorNode.className), sent], ["inside", ["", "", "wrong", "", "wrong", "", "", "", "", ""], []], "the second and the nameless");
		assertEqual(document.activeElement === rowOf(form, "Tags").querySelectorAll("form-item input")[2], true, "focus");
		for (const rowNode of [...rowOf(form, "Tags").querySelectorAll("form-item")].slice(1, 3)) {
			rowNode.querySelector(".button-remove").click();
		}
		await form.submit("confirm");
		assertEqual(JSON.stringify(sent), '[["confirm",{"tags":{"__proto__":"a","constructor":""}}]]', "sent");
	},

	async "a map that is read only is sent as it was, and a refusal of one of its names keeps its path"() {
		const { form, sent } = createForm([{ name: "kept", kind: "map", label: "Kept", readOnly: true, value: { a: "1" } }]);
		assertEqual([[...form.node.querySelectorAll("form-item input")].map((inputNode) => inputNode.readOnly), [...form.node.querySelectorAll("form-rows button")].map((buttonNode) => buttonNode.disabled)], [[true, true], [true, true]], "nothing can be changed");
		await form.submit("confirm");
		assertEqual(sent, [["confirm", { kept: { a: "1" } }]], "sent");
		const created = createForm([{ name: "tags", kind: "map", label: "Tags", value: { a: "1" } }]);
		created.answer = () => Promise.reject(Object.assign(new Error("refused"), { fields: { tags: { 0: { mapName: "Odd" }, color: "Unknown" } } }));
		await created.form.submit("confirm");
		assertEqual(messageOf(created.form), "tags.0.mapName: Odd\ntags.color: Unknown", "by name, never by the number of a row");
	},

	"the new kinds keep within 320 px, and their inputs are high enough to press"() {
		testStage.style.width = "320px";
		try {
			const longText = "w".repeat(80);
			const { form } = createForm([
				...["day", "clock", "mail", "phone"].map((kind) => ({ name: kind, kind, label: kind })),
				{ name: "weight", kind: "number", label: "Weight", unit: longText },
				{ name: "answer", kind: "flag", isOpen: true, label: "Answer" },
				{ name: "tags", kind: "map", label: "Tags", value: { [longText]: longText } }
			]);
			assertEqual([form.node.scrollWidth <= 320, inputOf(form, "Weight").offsetWidth > 100], [true, true], "nothing over the side");
			assertEqual(["day", "clock", "mail", "phone"].map((labelText) => inputOf(form, labelText).offsetHeight >= 2.4 * parseFloat(getComputedStyle(inputOf(form, labelText)).fontSize) - 1), [true, true, true, true], "high");
		} finally {
			testStage.style.width = "";
		}
	},

	"a declaration that cannot work is refused"() {
		assertThrows(() => createForm([{ name: "a", kind: "string" }, { name: "a", kind: "string" }]), /two fields have the name 'a'/, "one name twice");
		assertThrows(() => createForm([{ name: "a", kind: "shade" }]), /'a' is of an unknown kind 'shade'/, "an unknown kind");
	}
};
/** A kind typed or picked as one text: its input, a right value, and values it marks as wrong. */
for (const [fieldKind, inputType, rightValue, wrongValues] of [
	["day", "date", "2026-03-01", ["12026-03-01"]],
	["clock", "time", "23:05", ["23:05:10"]],
	["mail", "email", "a.b+c@rig", ["a.b", "a@", "@rig", "a@b@c", "a b@rig"]],
	["phone", "tel", "+372 (5) 12.34-56", ["12", "+() -", "12a456", "123/456"]]
]) {
	testCases[`the kind ${fieldKind} starts with its value, marks a wrong one, sends it, and is null where empty`] = async () => {
		const { form, sent } = createForm([{ name: "one", kind: fieldKind, label: "One", value: rightValue }, { name: "none", kind: fieldKind, label: "None" }, { name: "kept", kind: fieldKind, label: "Kept", value: rightValue, readOnly: true }]);
		assertEqual([inputOf(form, "One").type, inputOf(form, "One").value, inputOf(form, "Kept").readOnly, inputOf(form, "None").autocomplete], [inputType, rightValue, true, inputType === "email" || inputType === "tel" ? "off" : ""], "the input");
		assertEqual(form.values(), { one: rightValue, none: null, kept: rightValue }, "the values");
		for (const wrongValue of wrongValues) {
			enterValue(form, "One", wrongValue);
			await form.submit("confirm");
			assertEqual([faultOf(form, "One"), sent], ["wrong", []], `of '${wrongValue}'`);
		}
		enterValue(form, "One", rightValue);
		await form.submit("confirm");
		assertEqual(sent, [["confirm", { one: rightValue, none: null, kept: rightValue }]], "sent");
		const needed = createForm([{ name: "need", kind: fieldKind, label: "Need", required: true }]);
		await needed.form.submit("confirm");
		assertEqual(faultOf(needed.form, "Need"), "required", "needed");
		// what a person has typed only in part is no value, and only the browser knows it
		Object.defineProperty(inputOf(needed.form, "Need"), "validity", { configurable: true, value: { badInput: true } });
		await needed.form.submit("confirm");
		assertEqual(faultOf(needed.form, "Need"), "wrong", "typed in part");
	};
}

testCases["the kind mail keeps its max and its pattern, and has a keyboard of its own"] = async () => {
	const { form } = createForm([{ name: "long", kind: "mail", label: "Long", max: 5, value: "abc@rig" }, { name: "odd", kind: "mail", label: "Odd", pattern: ".+@rig", value: "a@sea" }]);
	await form.submit("confirm");
	assertEqual([faultOf(form, "Long"), faultOf(form, "Odd"), inputOf(form, "Long").inputMode], ["long", "wrong", "email"], "words");
};

testCases["a typed link is checked, opened by the link beside it, sent as a text, and null where empty"] = async () => {
	const rightAddress = "https://rig.example/i/1", { form, sent } = createForm([
		{ name: "one", kind: "link", label: "One", isTyped: true, value: rightAddress }, { name: "none", kind: "link", label: "None", isTyped: true },
		{ name: "kept", kind: "link", label: "Kept", isTyped: true, value: rightAddress, readOnly: true }, { name: "long", kind: "link", label: "Long", isTyped: true, max: 29 }, { name: "shown", kind: "link", label: "Shown", value: rightAddress }
	]);
	const openLink = (labelText) => rowOf(form, labelText).querySelector("form-address > a");
	const linkState = (labelText) => [openLink(labelText)?.getAttribute("href"), openLink(labelText)?.target].join();
	assertEqual([inputOf(form, "One").type, inputOf(form, "One").value, inputOf(form, "Kept").readOnly, inputOf(form, "Shown")], ["url", rightAddress, true, null], "typed only where it says so");
	assertEqual([linkState("One"), linkState("None"), linkState("Kept"), openLink("One").rel], [`${rightAddress},_blank`, ",", `${rightAddress},_blank`, "noreferrer"], "the links at the start");
	for (const wrongAddress of ["rig.example", "javascript:alert(1)", "https:", "https://", "https:rig.example", "https://rig example", "data:text/html,a", "/i/1", "mailto:"]) {
		enterValue(form, "One", wrongAddress);
		assertEqual(linkState("One"), ",", `no link to '${wrongAddress}'`);
		await form.submit("confirm");
		assertEqual([faultOf(form, "One"), sent], ["wrong", []], `of '${wrongAddress}'`);
	}
	enterValue(form, "One", "mailto:ada@rig");
	assertEqual(linkState("One"), "mailto:ada@rig,", "a mail address opens in its application");
	enterValue(form, "Long", `${rightAddress}/longer`);
	await form.submit("confirm");
	assertEqual([faultOf(form, "One"), faultOf(form, "Long")], ["", "long"], "its max");
	enterValue(form, "Long", "");
	await form.submit("confirm");
	document.body.append(form.node);
	const shownNodes = [inputOf(form, "One"), openLink("One")], [inputBox, linkBox] = shownNodes.map((shownNode) => shownNode.getBoundingClientRect());
	form.node.remove();
	assertEqual([linkBox.width > 0, linkBox.left >= inputBox.right, Math.abs(linkBox.top - inputBox.top) < 1], [true, true, true], "the link stands beside the input");
	assertEqual(sent, [["confirm", { one: "mailto:ada@rig", none: null, kept: rightAddress, long: null, shown: rightAddress }]], "sent");
};

/** A kind that chooses a record: the kind, and the collection it takes where the field names none. */
for (const [fieldKind, collectionName] of [["person", "people"], ["team", "groups"]]) {
	testCases[`the kind ${fieldKind} is chosen of ${collectionName} or of a named collection, sends the id, and is null where empty`] = async () => {
		const askedNames = [];
		const { form, sent } = createForm([{ name: "one", kind: fieldKind, label: "One", value: 7 }, { name: "none", kind: fieldKind, label: "None" }, { name: "named", kind: fieldKind, label: "Named", collection: "rigs" }, { name: "kept", kind: fieldKind, label: "Kept", value: "b", readOnly: true }, { name: "need", kind: fieldKind, label: "Need", required: true }], { records: (askedName) => (askedNames.push(askedName), [{ id: 7, name: "Ada" }, { id: "b", name: "Bo" }]) });
		assertEqual(askedNames, [collectionName, collectionName, "rigs", collectionName, collectionName], "the collections");
		assertEqual(form.values(), { one: "7", none: null, named: null, kept: "b", need: null }, "the start values");
		assertEqual([[...inputOf(form, "One").options].map((optionNode) => optionNode.textContent), inputOf(form, "Kept").disabled, inputOf(form, "One").getAttribute("aria-labelledby") === rowOf(form, "One").querySelector("label").id], [["", "Ada", "Bo"], true, true], "the menu");
		await form.submit("confirm");
		assertEqual([faultOf(form, "Need"), sent], ["required", []], "needed");
		enterValue(form, "Need", "b");
		enterValue(form, "One", "");
		await form.submit("confirm");
		assertEqual(sent, [["confirm", { one: null, none: null, named: null, kept: "b", need: "b" }]], "sent");
	};
}

testCases["the kind icon is picked among radios, each with its icon, sends its name, and is null where empty"] = async () => {
	const options = ["disk", { id: "lamp", name: "Lamp", icon: "bulb" }, { id: "fan", name: "Fan" }];
	const { form, sent } = createForm([{ name: "one", kind: "icon", label: "One", options, value: "lamp" }, { name: "none", kind: "icon", label: "None", options, shows: "menu" }, { name: "kept", kind: "icon", label: "Kept", options, value: "disk", readOnly: true }, { name: "need", kind: "icon", label: "Need", options, required: true }]);
	const shownNames = (labelText) => [...rowOf(form, labelText).querySelectorAll("form-choice[data-shows=radio] option-name")].map((nameNode) => [nameNode.textContent, nameNode.dataset.icon ?? null]);
	assertEqual([shownNames("None"), shownNames("Need")], [[["", null], ["disk", "disk"], ["Lamp", "bulb"], ["Fan", "fan"]], [["disk", "disk"], ["Lamp", "bulb"], ["Fan", "fan"]]], "the radios");
	assertEqual([...rowOf(form, "Kept").querySelectorAll("input")].map((inputNode) => inputNode.disabled), [true, true, true, true], "read only");
	assertEqual(form.values(), { one: "lamp", none: null, kept: "disk", need: null }, "the start values");
	await form.submit("confirm");
	assertEqual([faultOf(form, "Need"), sent], ["required", []], "needed");
	pickOption(form, "Need", "fan");
	await form.submit("confirm");
	assertEqual(sent, [["confirm", { one: "lamp", none: null, kept: "disk", need: "fan" }]], "sent");
};

testCases["the kind image is shown as a view shows it, sent as it came, and is null where empty"] = async () => {
	const lampPicture = { address: "data:image/png;base64,iVBORw0KGgo=", text: "A lamp" };
	const { form, sent } = createForm([{ name: "one", kind: "image", label: "One", value: lampPicture }, { name: "none", kind: "image", label: "None" }, { name: "kept", kind: "image", label: "Kept", value: lampPicture.address, readOnly: true }]);
	assertEqual(["One", "None", "Kept"].map((labelText) => rowOf(form, labelText).querySelector("form-value > .picture-open > img")?.alt ?? null), ["A lamp", null, ""], "shown");
	assertEqual([form.node.querySelector("input, textarea, select"), rowOf(form, "One").querySelector("form-value").getAttribute("aria-labelledby") === rowOf(form, "One").querySelector("label").id], [null, true], "nobody types it");
	await form.submit("confirm");
	assertEqual(sent, [["confirm", { one: lampPicture, none: null, kept: lampPicture.address }]], "sent");
};

testCases["the kind code is typed where the field says so, keeps its max and its pattern, sends it, and is null where empty"] = async () => {
	const { form, sent } = createForm([{ name: "one", kind: "code", label: "One", isTyped: true, language: "sh", value: "a\n\tb" }, { name: "none", kind: "code", label: "None", isTyped: true }, { name: "kept", kind: "code", label: "Kept", isTyped: true, value: "k", readOnly: true }, { name: "shown", kind: "code", label: "Shown", language: "sh", value: "k1" }, { name: "long", kind: "code", label: "Long", isTyped: true, max: 3, value: "abcd" }, { name: "odd", kind: "code", label: "Odd", isTyped: true, pattern: "[a-z]+", value: "A1" }]);
	const codeNode = inputOf(form, "One");
	assertEqual([codeNode.localName, ...["spellcheck", "autocomplete", "autocapitalize", "wrap", "data-language"].map((attributeName) => codeNode.getAttribute(attributeName))], ["textarea", "false", "off", "off", "off", "sh"], "the field");
	assertEqual([inputOf(form, "None").hasAttribute("data-language"), inputOf(form, "Kept").readOnly, rowOf(form, "Shown").querySelector("form-value").innerHTML], [false, true, '<code data-language="sh">k1</code>'], "no language, read only, not typed");
	assertEqual(codeNode.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true })), true, "Tab is left to the browser");
	assertEqual(form.values(), { one: "a\n\tb", none: null, kept: "k", shown: "k1", long: "abcd", odd: "A1" }, "the start values");
	await form.submit("confirm");
	assertEqual([faultOf(form, "Long"), faultOf(form, "Odd"), sent], ["long", "wrong", []], "words");
	enterValue(form, "Long", "abc");
	enterValue(form, "Odd", "");
	await form.submit("confirm");
	assertEqual(sent, [["confirm", { one: "a\n\tb", none: null, kept: "k", shown: "k1", long: "abc", odd: null }]], "sent");
	const needed = createForm([{ name: "need", kind: "code", label: "Need", isTyped: true, required: true }]);
	await needed.form.submit("confirm");
	assertEqual(faultOf(needed.form, "Need"), "required", "needed");
};

testCases["a person, a team, an icon, an image and code keep within 320 px, and are high enough to press"] = async () => {
	testStage.style.width = "320px";
	try {
		const longText = "w".repeat(200);
		const { form } = createForm([{ name: "person", kind: "person", label: "Person" }, { name: "team", kind: "team", label: "Team" }, { name: "icon", kind: "icon", label: "Icon", options: ["disk"] }, { name: "image", kind: "image", label: "Image", value: el("canvas", { width: 1000, height: 10 }).toDataURL() }, { name: "code", kind: "code", label: "Code", isTyped: true, value: longText }], { records: () => [{ id: "a", name: longText }] });
		const codeNode = inputOf(form, "Code"), imageNode = form.node.querySelector("img");
		await imageNode.decode();
		assertEqual([form.node.scrollWidth <= 320, imageNode.offsetWidth > 200 && imageNode.offsetWidth <= 320], [true, true], "nothing over the side");
		assertEqual([codeNode.offsetWidth <= 320, codeNode.scrollWidth > codeNode.clientWidth, getComputedStyle(codeNode).fontFamily.includes("monospace")], [true, true, true], "code scrolls inside its field, in a fixed width");
		assertEqual([inputOf(form, "Person"), inputOf(form, "Team"), inputOf(form, "Icon").parentNode, codeNode].map((pressedNode) => pressedNode.offsetHeight >= 2.4 * parseFloat(getComputedStyle(pressedNode).fontSize) - 1), [true, true, true, true], "high");
		assertEqual([...form.node.querySelectorAll("select")].map((selectNode) => getComputedStyle(selectNode).minBlockSize.endsWith("px") && parseFloat(getComputedStyle(selectNode).minBlockSize) >= 2.4 * parseFloat(getComputedStyle(selectNode).fontSize) - 1), [true, true], "the floor of a menu");
	} finally {
		testStage.style.width = "";
	}
};

testCases["a menu has an arrow at its inline end, room kept for it, and the height of a text input"] = () => {
	const manyNode = () => ({ node: el("select", { multiple: true }), read: () => null, write() {} });
	const { form } = createForm([{ name: "menu", kind: "choice", label: "Menu", options: ["a"] }, { name: "person", kind: "person", label: "Person" }, { name: "text", kind: "string", label: "Text" }, { name: "many", kind: "string", label: "Many" }], { records: () => [], controls: { byName: { many: manyNode } } });
	for (const textDirection of ["ltr", "rtl"]) {
		form.node.dir = textDirection;
		for (const labelText of ["Menu", "Person"]) {
			const menuNode = inputOf(form, labelText), menuStyle = getComputedStyle(menuNode), endRoom = parseFloat(menuStyle.paddingInlineEnd);
			assertEqual([menuStyle.backgroundImage.split("gradient(").length - 1, menuStyle.backgroundImage.includes("url("), menuStyle.backgroundRepeat.startsWith("no-repeat"), menuStyle.backgroundPosition.includes("100%")], [2, false, true, textDirection === "ltr"], `the arrow of ${labelText}, ${textDirection}`);
			assertEqual([endRoom >= parseFloat(menuStyle.paddingInlineStart) + parseFloat(menuStyle.fontSize), menuNode.offsetHeight], [true, inputOf(form, "Text").offsetHeight], `the room and the height of ${labelText}, ${textDirection}`);
		}
	}
	assertEqual(getComputedStyle(inputOf(form, "Many")).backgroundImage, "none", "a list of many keeps its look");
	// the runner cannot force colours, so the rule itself is read: the browser draws its own arrow there
	assertEqual([...document.styleSheets].flatMap((styleSheet) => [...styleSheet.cssRules]).flatMap((layerRule) => [...layerRule.cssRules ?? []]).filter((mediaRule) => mediaRule.media?.mediaText === "(forced-colors: active)").flatMap((mediaRule) => [...mediaRule.cssRules]).map((styleRule) => [inputOf(form, "Menu").matches(styleRule.selectorText), styleRule.style.appearance, styleRule.style.backgroundImage]), [[true, "auto", "none"]], "in forced colours");
};

testCases["the reason of a refused option keeps its full ink, and its control and name are dimmed"] = () => {
	const { form } = createForm([{ name: "radio", kind: "choice", label: "Radio", options: REFUSED_OPTIONS }, { name: "tabs", kind: "choice", label: "Tabs", shows: "tabs", options: REFUSED_OPTIONS }, { name: "many", kind: "several", label: "Many", options: REFUSED_OPTIONS }]);
	const inkOf = (shownNode) => (shownNode ? Number(getComputedStyle(shownNode).opacity) * inkOf(shownNode.parentElement) : 1);
	for (const labelText of ["Radio", "Tabs", "Many"]) {
		const inputNode = rowOf(form, labelText).querySelector("input[value=b]");
		const [nameNode, reasonNode] = [...inputNode.parentNode.children].slice(1);
		assertEqual([inkOf(reasonNode), inkOf(nameNode) < 1, inkOf(inputNode) < 1], [1, true, true], labelText);
	}
	assertEqual(getComputedStyle(rowOf(form, "Tabs").querySelector("input[value=b]")).opacity, "0", "the input of a tab stays out of sight");
};

const TABLE_COLUMNS = ["Rig", { name: "since", label: "Since", kind: "day" }];
const TABLE_ROWS = [{ id: "a", cells: ["Ada", "2026-03-01"] }, { id: "b", cells: ["Bo", "2026-04-02"] }, { id: "c", cells: ["Cy", "2026-05-03"] }];
const REFUSED_ROWS = [{ id: "a", cells: ["Ada"], hint: "first" }, { id: "b", cells: ["Bo"], hint: "second", refusal: "Full" }, { id: "c", cells: ["Cy"] }];

const rowsOf = (form, labelText) => [...rowOf(form, labelText).querySelectorAll("tbody > tr")];
const picksOf = (form, labelText) => rowsOf(form, labelText).map((rowNode) => rowNode.querySelector("input"));
/** Press a row beside its input, as a person does. */
const pressRow = (form, labelText, rowIndex) => rowsOf(form, labelText)[rowIndex].cells[1].click();
const allOf = (form, labelText) => rowOf(form, labelText).querySelector("thead input");
/** The least height of a press target, in pixels. */
const pressHeight = (shownNode) => Math.max(2.4 * parseFloat(getComputedStyle(shownNode).fontSize), parseFloat(getComputedStyle(shownNode).getPropertyValue("--lt-clickable-sz")));

testCases["a choice with columns is a table with a radio a row, takes one by a press anywhere on the row, and sends its id"] = async () => {
	const { form, sent } = createForm([{ name: "rig", kind: "choice", label: "Rig", required: true, columns: TABLE_COLUMNS, options: TABLE_ROWS }]);
	const groupNode = rowOf(form, "Rig").querySelector("form-choice[data-shows=table]"), pickList = picksOf(form, "Rig");
	assertEqual([...groupNode.querySelectorAll("thead th")].map((headNode) => headNode.textContent), ["", "Rig", "Since"], "the head");
	assertEqual(pickList.map((inputNode) => [inputNode.type, inputNode.value, inputNode.parentNode === inputNode.closest("tr").cells[0], inputNode.name === pickList[0].name]), ["a", "b", "c"].map((rowId) => ["radio", rowId, true, true]), "a radio first in each row, of one name");
	assertEqual([groupNode.getAttribute("role"), allOf(form, "Rig"), form.values()], ["group", null, { rig: null }], "named, no box for all, nothing taken");
	pressRow(form, "Rig", 2);
	rowsOf(form, "Rig")[1].click();
	assertEqual([form.values(), pickList.map((inputNode) => inputNode.checked), form.isTouched], [{ rig: "b" }, [false, true, false], true], "one row is taken");
	await form.submit("confirm");
	assertEqual(sent, [["confirm", { rig: "b" }]], "sent");
};

testCases["a choice with columns that is not needed has a first row None, and a needed one that is empty is marked"] = async () => {
	const { form, sent } = createForm([{ name: "free", kind: "choice", label: "Free", columns: TABLE_COLUMNS, options: TABLE_ROWS }, { name: "need", kind: "choice", label: "Need", required: true, columns: TABLE_COLUMNS, options: TABLE_ROWS }]);
	const [noneRow] = rowsOf(form, "Free"), noneInput = noneRow.querySelector("input"), noneName = document.getElementById(noneInput.getAttribute("aria-labelledby"));
	assertEqual([rowsOf(form, "Free").length, rowsOf(form, "Need").length, noneInput.value, noneInput.checked, noneRow.cells[1].colSpan], [4, 3, "", true, 2], "the first row");
	assertEqual([noneName?.localName, noneName && getComputedStyle(noneName, "::before").content, noneRow.contains(noneName)], ["option-name", "\"None\"", true], "the word, which names its radio");
	await form.submit("confirm");
	assertEqual([faultOf(form, "Free"), faultOf(form, "Need"), sent], ["", "required", []], "the needed one");
	pressRow(form, "Free", 2);
	assertEqual(form.values().free, "b", "chosen");
	pressRow(form, "Free", 0);
	pressRow(form, "Need", 0);
	await form.submit("confirm");
	assertEqual(sent, [["confirm", { free: null, need: "a" }]], "none is null");
};

testCases["several with columns has a box a row and one in the head for all, ticked, in part or not at all"] = async () => {
	const { form, sent } = createForm([{ name: "rigs", kind: "several", label: "Rigs", required: true, columns: TABLE_COLUMNS, options: TABLE_ROWS }]);
	const allNode = allOf(form, "Rigs"), allState = () => [allNode.checked, allNode.indeterminate];
	assertEqual([picksOf(form, "Rigs").map((inputNode) => inputNode.type), allNode.parentNode.className, getComputedStyle(allNode.nextElementSibling, "::before").content], [["checkbox", "checkbox", "checkbox"], "option-all", "\"All\""], "the boxes, and the name of the one for all");
	assertEqual([form.values().rigs, allState()], [[], [false, false]], "none");
	await form.submit("confirm");
	assertEqual([faultOf(form, "Rigs"), sent], ["required", []], "needed");
	pressRow(form, "Rigs", 2);
	picksOf(form, "Rigs")[0].click();
	assertEqual([form.values().rigs, allState(), faultOf(form, "Rigs")], [["a", "c"], [false, true], ""], "some, in the order of the rows");
	allNode.click();
	assertEqual([form.values().rigs, allState()], [["a", "b", "c"], [true, false]], "all, from in part");
	allNode.click();
	assertEqual([form.values().rigs, allState()], [[], [false, false]], "none again");
	allNode.click();
	pressRow(form, "Rigs", 1);
	assertEqual([form.values().rigs, allState()], [["a", "c"], [false, true]], "a press takes a row out");
	await form.submit("confirm");
	assertEqual(sent, [["confirm", { rigs: ["a", "c"] }]], "sent");
};

testCases["a refused row is never taken, by its press or by the box for all, and says why in full ink"] = () => {
	const { form } = createForm([{ name: "one", kind: "choice", label: "One", columns: ["Rig"], options: REFUSED_ROWS }, { name: "many", kind: "several", label: "Many", columns: ["Rig"], options: REFUSED_ROWS }]);
	pressRow(form, "One", 2);
	pressRow(form, "Many", 1);
	assertEqual(form.values(), { one: null, many: [] }, "its own press");
	allOf(form, "Many").click();
	assertEqual([form.values().many, allOf(form, "Many").checked, allOf(form, "Many").indeterminate], [["a", "c"], true, false], "the box for all");
	allOf(form, "Many").click();
	assertEqual(form.values().many, [], "and none");
	const inkOf = (shownNode) => (shownNode ? Number(getComputedStyle(shownNode).opacity) * inkOf(shownNode.parentElement) : 1);
	for (const labelText of ["One", "Many"]) {
		const rowNode = rowsOf(form, labelText).at(-2), inputNode = rowNode.querySelector("input"), reasonNode = rowNode.querySelector("small");
		assertEqual([inputNode.disabled, reasonNode.textContent, inkOf(reasonNode), inkOf(inputNode) < 1, inkOf(rowNode.querySelector("option-name")) < 1], [true, "Full", 1, true, true], labelText);
		assertEqual(rowsOf(form, labelText).at(-3).cells[1].querySelector("small").textContent, "first", `the hint below the first cell of ${labelText}`);
	}
};

testCases["a table starts with its value, leaves out a value that is no row any more, and keeps it where read only"] = () => {
	const rowFields = { columns: ["Rig"], options: REFUSED_ROWS };
	const { form } = createForm([{ name: "one", kind: "choice", label: "One", ...rowFields }, { name: "gone", kind: "choice", label: "Gone", ...rowFields }, { name: "many", kind: "several", label: "Many", ...rowFields }, { name: "full", kind: "several", label: "Full", ...rowFields }], { values: { one: "c", gone: "x", many: ["c", "x"], full: ["c", "b", "a"] } });
	assertEqual(form.values(), { one: "c", gone: null, many: ["c"], full: ["a", "b", "c"] }, "the start values, and a refused one stays chosen");
	assertEqual(["Many", "Full"].map((labelText) => [allOf(form, labelText).checked, allOf(form, labelText).indeterminate]), [[false, true], [true, false]], "the box for all");
	allOf(form, "Full").click();
	assertEqual(form.values().full, ["b"], "none leaves the refused one");
	const kept = createForm([{ name: "one", kind: "choice", label: "One", readOnly: true, value: "c", ...rowFields }, { name: "many", kind: "several", label: "Many", readOnly: true, value: ["a"], ...rowFields }]);
	pressRow(kept.form, "One", 1);
	pressRow(kept.form, "Many", 2);
	allOf(kept.form, "Many").click();
	assertEqual(kept.form.values(), { one: "c", many: ["a"] }, "read only");
};

testCases["a press on a link or a button in a cell does that alone, and a press on a flag takes the row"] = () => {
	const columns = ["Rig", { name: "home", label: "Home", kind: "link" }, { name: "on", label: "On", kind: "flag" }];
	const { form } = createForm([{ name: "many", kind: "several", label: "Many", columns, options: [{ id: "a", cells: ["Ada", "https://rig.example/a", true] }] }]);
	const rowNode = rowsOf(form, "Many")[0], buttonNode = rowNode.cells[1].appendChild(el("button", { type: "button" }, el("span", null, "more")));
	const pressedNames = [];
	rowNode.addEventListener("click", (clickEvent) => { pressedNames.push(clickEvent.target.localName); clickEvent.target.closest("a") && clickEvent.preventDefault(); });
	rowNode.querySelector("a").click();
	buttonNode.firstElementChild.click();
	assertEqual([form.values().many, pressedNames], [[], ["a", "span"]], "not taken");
	assertEqual(getComputedStyle(rowNode.cells[3].querySelector("input")).pointerEvents, "none", "a press goes through a flag to its row");
	rowNode.cells[3].click();
	assertEqual(form.values().many, ["a"], "taken by the cell of the flag");
};

testCases["the fields a row brings are shown, checked and sent below the table only while it is chosen"] = async () => {
	const { form, sent } = createForm([{ name: "how", kind: "choice", label: "How", value: "now", columns: ["When"], options: [{ id: "now", cells: ["Now"] }, { id: "later", cells: ["Later"], fields: [{ name: "at", kind: "string", label: "At", required: true }] }] }]);
	assertEqual([shownLabels(form), form.values()], [["How"], { how: "now" }], "now");
	pressRow(form, "How", 2);
	assertEqual([shownLabels(form), rowOf(form, "At").getBoundingClientRect().top >= rowOf(form, "How").getBoundingClientRect().bottom], [["How", "At"], true], "below the table");
	await form.submit("confirm");
	assertEqual([faultOf(form, "At"), sent], ["required", []], "checked");
	pressRow(form, "How", 1);
	await form.submit("confirm");
	assertEqual(sent, [["confirm", { how: "now" }]], "neither checked nor sent");
};

testCases["an option with no cells is a row of its name, else of its id"] = () => {
	const { form } = createForm([{ name: "rig", kind: "choice", label: "Table", required: true, columns: ["Rig", "Load"], options: [{ id: "a", name: "First" }, { id: "b" }, "c"] }]);
	assertEqual(rowsOf(form, "Table").map((rowNode) => [...rowNode.cells].slice(1).map((cellNode) => cellNode.textContent)), [["First", ""], ["b", ""], ["c", ""]]);
};

testCases["the picture of an option is seen beside its name, and an option with none has no room for one"] = () => {
	const nameOptions = [{ id: "a", name: "Ada", icon: "person1" }, { id: "b", name: "Ada" }];
	for (const fieldData of [{ kind: "icon", options: ["person1"] }, { kind: "choice", shows: "radio" }, { kind: "choice", shows: "tabs" }, { kind: "choice", shows: "search" }, { kind: "several" }]) {
		const { form } = createForm([{ name: "who", label: "Who", required: true, options: nameOptions, ...fieldData }]);
		fieldData.shows === "search" && typeText(form, "Who", "ada");
		assertEqual([...rowOf(form, "Who").querySelectorAll("option-name")].map((nameNode) => {
			const textRange = document.createRange();
			textRange.selectNodeContents(nameNode);
			nameNode.style.justifySelf = "start";
			return Math.round((nameNode.getBoundingClientRect().width - textRange.getBoundingClientRect().width) / parseFloat(getComputedStyle(nameNode).fontSize));
		}), fieldData.kind === "icon" ? [2] : [2, 0], `${fieldData.kind} ${fieldData.shows ?? ""}, in letters`);
	}
};

testCases["an option with an id alone shows its id, in a menu, among radios and in a search"] = () => {
	assertEqual([["menu", "select > option:last-child"], ["radio", "label:last-child > option-name"], ["search", "list-option:last-child > option-name"]].map(([showsAs, namePlace]) => {
		const { form } = createForm([{ name: "rig", kind: "choice", label: "Rig", required: true, shows: showsAs, options: [{ id: "a", name: "First" }, { id: "b" }] }]);
		return [showsAs, rowOf(form, "Rig").querySelector(namePlace).textContent];
	}), [["menu", "b"], ["radio", "b"], ["search", "b"]]);
};

testCases["a field with a way on has it inside, only with a text, and a press runs the first command"] = async () => {
	const { form, sent } = createForm([{ name: "place", kind: "string", label: "Place", hasGo: true }, { name: "plain", kind: "string", label: "Plain" }], {}, { commands: ["ok", "cancel"] });
	const [goNode, noNode] = [...form.node.querySelectorAll("form-row")].map((rowNode) => rowNode.querySelector(".button-go")), inputNode = form.node.querySelector("input");
	assertEqual([noNode, goNode.offsetWidth], [null, 0], "an empty field has none");
	inputNode.value = "hall";
	inputNode.dispatchEvent(new InputEvent("input", { bubbles: true }));
	const goBox = goNode.getBoundingClientRect(), inputBox = inputNode.getBoundingClientRect();
	assertEqual([goBox.width > 15, goBox.top >= inputBox.top - 1, goBox.bottom <= inputBox.bottom + 1, goBox.right <= inputBox.right + 1], [true, true, true, true], "inside the field");
	goNode.click();
	await nextTurn();
	assertEqual(sent, [["ok", { place: "hall", plain: "" }]], "the first command");
};

testCases["a search has the arrow of a menu, and room before it for its cross"] = () => {
	const { form } = createForm([{ name: "one", kind: "choice", label: "Menu", options: ["a"] }, { name: "two", kind: "choice", label: "Search", shows: "search", options: ["a"] }]);
	const [menuArrow, searchArrow] = [rowOf(form, "Menu").querySelector("select"), comboOf(form, "Search")].map((controlNode) => { const { backgroundImage, backgroundPosition, paddingInlineEnd, fontSize } = getComputedStyle(controlNode); return [backgroundImage, backgroundPosition, Math.round(parseFloat(paddingInlineEnd) / parseFloat(fontSize) * 10) / 10]; });
	assertEqual([menuArrow[0].startsWith("linear-gradient"), searchArrow], [true, [menuArrow[0], menuArrow[1], menuArrow[2] + 2]]);
};

testCases["a search opens where its chosen option is in sight"] = () => {
	const { form } = createForm([{ name: "place", kind: "choice", label: "Place", options: PLACE_OPTIONS }], { values: { place: "p150" } });
	comboOf(form, "Place").focus();
	pressKey(form, "Place", "ArrowDown");
	const [listBox, chosenBox] = ["option-list", "list-option[aria-selected=true]"].map((boxName) => searchOf(form, "Place").querySelector(boxName).getBoundingClientRect());
	assertEqual([nameOf(searchOf(form, "Place").querySelector("list-option[aria-selected=true]")), chosenBox.top >= listBox.top, chosenBox.bottom <= listBox.bottom], ["Place 150", true, true]);
};

testCases["cells as a list and as a record are written by the kinds of their columns, and name their input"] = () => {
	const columns = [{ name: "rig", label: "Rig" }, { name: "key", hidden: true }, { name: "since", label: "Since", kind: "day" }, { name: "load", label: "Load", kind: "number", digits: 2, unit: "kg" }, { name: "state", kind: "choice", options: [{ id: "up", name: "Running" }] }];
	const { form } = createForm([{ name: "rig", kind: "choice", label: "Table", required: true, columns, options: [
		{ id: "a", cells: ["Ada", "secret", "2026-03-01", 1.5, "up"] },
		{ id: "b", name: "Second rig", cells: { state: "up", load: 1.5, since: "2026-03-01", rig: "Ada", key: "secret" } }
	] }]);
	const [listRow, recordRow] = rowsOf(form, "Table"), cellsOf = (rowNode) => [...rowNode.cells].slice(1).map((cellNode) => cellNode.innerHTML);
	assertEqual([...listRow.cells].slice(1).map((cellNode) => cellNode.textContent), ["Ada", listRow.querySelector("time[datetime='2026-03-01']")?.textContent, `${(1.5).toLocaleString(document.documentElement.lang || undefined, { minimumFractionDigits: 2 })} kg`, "Running"], "the texts, and no hidden column");
	assertEqual(cellsOf(recordRow), cellsOf(listRow), "a record as a list");
	assertEqual([...listRow.cells].slice(1).map((cellNode) => [cellNode.dataset.column, cellNode.dataset.kind ?? null]), [["Rig", null], ["Since", "day"], ["Load", "number"], ["state", "choice"]], "the column of each cell");
	assertEqual(picksOf(form, "Table").map((inputNode) => inputNode.getAttribute("aria-label")), ["Ada", "Second rig"], "the names of the inputs");
};

testCases["a script tag in a cell, a column, a hint or a reason is text"] = () => {
	const scriptText = "<script>window.mltRan = true</script>";
	const { form } = createForm([{ name: "rig", kind: "choice", label: "Rig", required: true, columns: [scriptText, { name: "note", label: "<b>Note</b>" }], options: [{ id: "a", cells: [scriptText, "<img src=x onerror=alert(1)>"], hint: scriptText }, { id: "b", name: scriptText, cells: ["x", scriptText], refusal: "<i>no</i>" }] }]);
	const [firstRow, secondRow] = rowsOf(form, "Rig");
	assertEqual([form.node.querySelector("script, img, b, i"), window.mltRan], [null, undefined], "nothing made of data");
	assertEqual([firstRow.cells[1].querySelector("option-name").textContent, firstRow.cells[2].textContent, secondRow.querySelector("small").textContent, rowOf(form, "Rig").querySelector("th:nth-child(2)").textContent], [scriptText, "<img src=x onerror=alert(1)>", "<i>no</i>", scriptText], "as written");
};

testCases["the focus goes to the table: to the chosen row, else to the first that can be taken"] = async () => {
	const columns = ["Rig", { name: "on", label: "On", kind: "flag" }];
	const options = [{ id: "a", cells: ["Ada", true], refusal: "Full" }, { id: "b", cells: ["Bo", true] }, { id: "c", cells: ["Cy", false] }];
	for (const [fieldKind, startValue, focusedId] of [["choice", null, "b"], ["choice", "c", "c"], ["choice", "a", "b"], ["several", null, "b"], ["several", ["c"], "c"], ["several", ["a"], "b"]]) {
		const { form } = createForm([{ name: "rig", kind: fieldKind, label: "Rig", required: true, columns, options, value: startValue }, ...TWO_FIELDS]);
		document.activeElement.blur();
		form.focus();
		assertEqual([document.activeElement.closest("tbody") !== null, document.activeElement.value], [true, focusedId], `${fieldKind} of ${startValue}`);
	}
	const { form } = createForm([{ name: "text", kind: "string", label: "Text" }, { name: "rig", kind: "several", label: "Rig", required: true, columns, options }]);
	await form.submit("confirm");
	assertEqual([faultOf(form, "Rig"), document.activeElement === picksOf(form, "Rig")[1]], ["required", true], "at a fault");
};

testCases["a long table scrolls in its own place with its head in sight, and marks the chosen row by weight"] = () => {
	testStage.style.width = "700px";
	try {
		const options = Array.from({ length: 60 }, (_, rowIndex) => ({ id: rowIndex, cells: [`rig ${rowIndex}`, "2026-03-01"] }));
		const { form } = createForm([{ name: "rigs", kind: "several", label: "Rigs", columns: TABLE_COLUMNS, options }, { name: "rig", kind: "choice", label: "Rig", columns: TABLE_COLUMNS, options, value: 1 }]);
		const groupNode = rowOf(form, "Rigs").querySelector("form-options"), headNode = groupNode.querySelector("th:nth-child(2)");
		assertEqual([groupNode.offsetHeight <= 24 * parseFloat(getComputedStyle(groupNode).fontSize) + 1, groupNode.scrollHeight > groupNode.clientHeight, getComputedStyle(groupNode).overflowY], [true, true, "auto"], "at most 24em");
		groupNode.scrollTop = 400;
		assertEqual([groupNode.scrollTop, Math.abs(headNode.getBoundingClientRect().top - groupNode.getBoundingClientRect().top) <= 2], [400, true], "the head stays");
		assertEqual([...rowsOf(form, "Rigs").slice(0, 3), allOf(form, "Rigs").parentNode].map((pressedNode) => pressedNode.offsetHeight >= pressHeight(pressedNode) - 1), [true, true, true, true], "high enough to press");
		const [, firstRow, chosenRow] = rowsOf(form, "Rig"), [firstInput, chosenInput] = [firstRow, chosenRow].map((rowNode) => rowNode.querySelector("input"));
		const nameWeight = (rowNode) => Number(getComputedStyle(rowNode.querySelector("option-name")).fontWeight);
		assertEqual([nameWeight(chosenRow) > nameWeight(firstRow), getComputedStyle(chosenRow.cells[2]).fontWeight === getComputedStyle(firstRow.cells[2]).fontWeight, chosenInput.checked, firstInput.checked], [true, true, true, false], "the weight of its name alone");
		assertEqual([getComputedStyle(firstInput).appearance, firstInput.offsetWidth > 8], ["auto", true], "a radio is seen");
	} finally {
		testStage.style.width = "";
	}
};

testCases["200 rows on a phone 320 px wide are cards with nothing over the side, one listener, and give their ids in the order of the rows"] = () => {
	const planeNode = el("div", { style: { "inline-size": "320px", "container": "plane / inline-size" } });
	testStage.append(planeNode);
	const longText = "w".repeat(80), rowIds = Array.from({ length: 200 }, (_, rowIndex) => `r${rowIndex}`);
	const options = rowIds.map((rowId, rowIndex) => ({ id: rowId, cells: [rowIndex === 0 ? longText : rowId, "2026-03-01"], hint: rowIndex === 1 ? longText : undefined }));
	const nativeListen = EventTarget.prototype.addEventListener, listenedNodes = [];
	EventTarget.prototype.addEventListener = function (...listenWords) {
		listenedNodes.push(this);
		return nativeListen.apply(this, listenWords);
	};
	let form;
	try {
		({ form } = createForm([{ name: "rigs", kind: "several", label: "Rigs", columns: TABLE_COLUMNS, options }]));
	} finally {
		EventTarget.prototype.addEventListener = nativeListen;
	}
	planeNode.append(form.node);
	const groupNode = rowOf(form, "Rigs").querySelector("form-options"), shownRows = rowsOf(form, "Rigs"), allNode = allOf(form, "Rigs");
	// asked after the drawing, so a listener set before its node stood in the table counts too
	assertEqual(listenedNodes.filter((heardNode) => heardNode instanceof Element && heardNode.closest("table")).map((heardNode) => heardNode.localName), ["table"], "one listener");
	for (const rowIndex of [199, 7, 100]) {
		pressRow(form, "Rigs", rowIndex);
	}
	assertEqual(form.values().rigs, ["r7", "r100", "r199"], "in the order of the rows, not of the presses");
	allNode.click();
	assertEqual(form.values().rigs, rowIds, "all of 200");
	const planeEnd = planeNode.getBoundingClientRect().right;
	assertEqual([form.node.scrollWidth <= 320, groupNode.scrollWidth <= groupNode.clientWidth, shownRows.slice(0, 3).flatMap((rowNode) => [...rowNode.cells]).every((cellNode) => cellNode.getBoundingClientRect().right <= planeEnd + 0.5)], [true, true, true], "nothing over the side");
	const [cardRow] = shownRows, [pickCell, firstCell, secondCell] = cardRow.cells;
	assertEqual([getComputedStyle(cardRow).display, secondCell.getBoundingClientRect().top >= firstCell.getBoundingClientRect().bottom - 1, getComputedStyle(secondCell, "::before").content], ["block", true, "\"Since\""], "a card, a value beside the name of its column");
	assertEqual([pickCell.getBoundingClientRect().right <= firstCell.getBoundingClientRect().left + 1, pickCell.getBoundingClientRect().top < firstCell.getBoundingClientRect().bottom], [true, true], "the input at its start");
	assertEqual([shownRows[2], allNode.parentNode].map((pressedNode) => pressedNode.offsetHeight >= pressHeight(pressedNode) - 1), [true, true], "high enough to press");
	groupNode.scrollTop = 400;
	assertEqual([groupNode.scrollTop, allNode.offsetHeight > 0, Math.abs(allNode.closest("thead").getBoundingClientRect().top - groupNode.getBoundingClientRect().top) <= 2, getComputedStyle(allNode.nextElementSibling).opacity], [400, true, true, "1"], "the box for all stays in sight, with its word");
	assertEqual(createForm([{ name: "rigs", kind: "several", label: "Rigs", columns: TABLE_COLUMNS, options }], { values: { rigs: rowIds.slice().reverse() } }).form.values().rigs, rowIds, "200 written");
};

const PLACE_OPTIONS = [{ id: "zh", name: "Zürich Main", title: "Zürich Main", titleShort: "ZRH", hint: "by the lake" }, ...Array.from({ length: 199 }, (_, placeIndex) => ({ id: `p${placeIndex + 1}`, name: `Place ${placeIndex + 1}` }))];

const searchOf = (form, labelText) => rowOf(form, labelText).querySelector("form-search");
const comboOf = (form, labelText) => searchOf(form, labelText).querySelector("input");
const nameOf = (optionNode) => optionNode?.querySelector("option-name").textContent ?? null;
const shownOptions = (form, labelText) => [...searchOf(form, labelText).querySelectorAll("list-option")].filter((optionNode) => optionNode.offsetHeight > 0);
const optionNamed = (form, labelText, shownName) => [...searchOf(form, labelText).querySelectorAll("list-option")].find((optionNode) => nameOf(optionNode) === shownName);
const activeName = (form, labelText) => nameOf(document.getElementById(comboOf(form, labelText).getAttribute("aria-activedescendant")));
const chosenNames = (form, labelText) => [...searchOf(form, labelText).querySelectorAll("button.chosen-option")].map((chosenNode) => chosenNode.textContent);
const isOpenOf = (form, labelText) => comboOf(form, labelText).getAttribute("aria-expanded") === "true";

/** Type into the input of a search, as a person does. */
function typeText(form, labelText, typedText) {
	const inputNode = comboOf(form, labelText);
	inputNode.focus();
	inputNode.value = typedText;
	inputNode.dispatchEvent(new InputEvent("input", { bubbles: true }));
	inputNode.dispatchEvent(new Event("change", { bubbles: true }));
}

/** Press one key in the input of a search. Gives the event, which tells whether the browser still does its own work. */
function pressKey(form, labelText, keyName) {
	const keyEvent = new KeyboardEvent("keydown", { key: keyName, bubbles: true, cancelable: true });
	comboOf(form, labelText).dispatchEvent(keyEvent);
	return keyEvent;
}

/** The `input` and `change` events that reach the form. */
function hearForm(form) {
	const heardNames = [];
	for (const eventName of ["input", "change"]) {
		form.node.addEventListener(eventName, () => heardNames.push(eventName));
	}
	return heardNames;
}

testCases["a choice and several are searched where asked, and with more than 20 options, and columns stay a table"] = () => {
	const many = (optionCount) => Array.from({ length: optionCount }, (_, optionIndex) => `o${optionIndex}`);
	const declaredFields = {
		twenty: { kind: "choice", options: many(20) }, more: { kind: "choice", options: many(21) },
		asked: { kind: "choice", shows: "search", options: many(2) }, menu: { kind: "choice", shows: "menu", options: many(21) },
		table: { kind: "choice", columns: ["Rig"], options: many(21) }, record: { kind: "record", collection: "rigs" },
		icon: { kind: "icon", options: many(21) },
		few: { kind: "several", options: many(20) }, lot: { kind: "several", options: many(21) },
		wanted: { kind: "several", shows: "search", options: many(2) }, rows: { kind: "several", columns: ["Rig"], options: many(21) }
	};
	const { form } = createForm(Object.entries(declaredFields).map(([fieldName, fieldData]) => ({ name: fieldName, label: fieldName, ...fieldData })), { records: () => many(21) });
	assertEqual(Object.keys(declaredFields).map((fieldName) => {
		const controlNode = rowOf(form, fieldName).querySelector(":scope > label").nextElementSibling;
		return controlNode.dataset.shows ?? controlNode.localName;
	}), ["select", "form-search", "form-search", "select", "table", "form-search", "radio", "form-options", "form-search", "form-search", "table"], "how each is shown");
};

testCases["200 options of a choice are used with no pointer: the keys open, move, take and close"] = () => {
	const { form } = createForm([{ name: "place", kind: "choice", label: "Place", required: true, options: PLACE_OPTIONS }]);
	const inputNode = comboOf(form, "Place"), listNode = searchOf(form, "Place").querySelector("option-list"), heardNames = hearForm(form);
	inputNode.focus();
	assertEqual([isOpenOf(form, "Place"), listNode.offsetHeight], [false, 0], "focus alone opens nothing");
	assertEqual(["type", "role", "aria-autocomplete", "autocomplete", "spellcheck"].map((attributeName) => inputNode.getAttribute(attributeName)), ["text", "combobox", "list", "off", "false"], "the input");
	assertEqual([inputNode.getAttribute("aria-controls") === listNode.id, listNode.getAttribute("role"), listNode.getAttribute("aria-multiselectable"), inputNode.getAttribute("aria-labelledby") === rowOf(form, "Place").querySelector("label").id], [true, "listbox", null, true], "the list and the name");
	assertEqual([pressKey(form, "Place", "ArrowDown").defaultPrevented, isOpenOf(form, "Place"), shownOptions(form, "Place").length, activeName(form, "Place")], [true, true, 200, null], "opened");
	pressKey(form, "Place", "ArrowDown");
	assertEqual(activeName(form, "Place"), "Zürich Main", "the first");
	pressKey(form, "Place", "ArrowUp");
	assertEqual([activeName(form, "Place"), listNode.scrollTop > 0], ["Place 199", true], "round to the last, in sight");
	pressKey(form, "Place", "ArrowDown");
	assertEqual([activeName(form, "Place"), searchOf(form, "Place").querySelectorAll(".active-option").length], ["Zürich Main", 1], "round to the first");
	typeText(form, "Place", "place 19");
	assertEqual([shownOptions(form, "Place").map(nameOf).slice(0, 3), shownOptions(form, "Place").length, activeName(form, "Place"), heardNames], [["Place 19", "Place 119", "Place 190"], 12, "Place 19", []], "narrowed, and typed text is no value");
	assertEqual([form.values().place, form.isTouched], [null, false], "nothing taken");
	pressKey(form, "Place", "ArrowDown");
	assertEqual([pressKey(form, "Place", "Enter").defaultPrevented, form.values().place, inputNode.value, isOpenOf(form, "Place"), document.activeElement === inputNode], [true, "p119", "Place 119", false, true], "taken");
	assertEqual([heardNames, form.isTouched, optionNamed(form, "Place", "Place 119").getAttribute("aria-selected"), inputNode.hasAttribute("aria-activedescendant")], [["input", "change"], true, "true", false], "told once");
	assertEqual([pressKey(form, "Place", "Enter").defaultPrevented, pressKey(form, "Place", "Escape").defaultPrevented], [false, false], "a closed one leaves both keys");
	typeText(form, "Place", "lake");
	assertEqual([pressKey(form, "Place", "Escape").defaultPrevented, isOpenOf(form, "Place"), inputNode.value, form.values().place], [true, false, "Place 119", "p119"], "closed, the text put back");
	pressKey(form, "Place", "ArrowUp");
	assertEqual([isOpenOf(form, "Place"), shownOptions(form, "Place").length], [true, 200], "an arrow shows all");
};

testCases["200 options of several are used with no pointer, and the values are in the order of the options"] = () => {
	const { form } = createForm([{ name: "places", kind: "several", label: "Places", options: PLACE_OPTIONS }]);
	const inputNode = comboOf(form, "Places"), heardNames = hearForm(form);
	typeText(form, "Places", "place 77");
	pressKey(form, "Places", "Enter");
	assertEqual([form.values().places, isOpenOf(form, "Places"), inputNode.value, shownOptions(form, "Places").length, searchOf(form, "Places").querySelector("option-list").getAttribute("aria-multiselectable")], [["p77"], true, "", 200, "true"], "taken, and still open");
	typeText(form, "Places", "place 3");
	pressKey(form, "Places", "Enter");
	assertEqual([form.values().places, chosenNames(form, "Places"), heardNames], [["p3", "p77"], ["Place 77", "Place 3"], ["input", "change", "input", "change"]], "in the order of the options");
	typeText(form, "Places", "place 5");
	assertEqual([pressKey(form, "Places", "Backspace").defaultPrevented, chosenNames(form, "Places").length], [false, 2], "Backspace in a text is the text's own");
	typeText(form, "Places", "");
	pressKey(form, "Places", "Backspace");
	assertEqual([form.values().places, chosenNames(form, "Places"), optionNamed(form, "Places", "Place 3").getAttribute("aria-selected")], [["p77"], ["Place 77"], "false"], "the last chosen is out");
	pressKey(form, "Places", "Escape");
	assertEqual([isOpenOf(form, "Places"), inputNode.value, form.values().places], [false, "", ["p77"]], "closed");
	const chosenNode = searchOf(form, "Places").querySelector("button.chosen-option");
	assertEqual([chosenNode.type, getComputedStyle(chosenNode, "::after").content.includes("×")], ["button", true], "a chosen one is a button with a cross");
	chosenNode.click();
	assertEqual([form.values().places, chosenNames(form, "Places"), isOpenOf(form, "Places"), document.activeElement === inputNode], [[], [], false, true], "a press takes it out");
};

testCases["a box is called by its title for a screen reader, also while the one before it goes"] = () => {
	const { plane, box } = createDialogs();
	const titleOf = () => document.getElementById(box().getAttribute("aria-labelledby"))?.querySelector("b");
	plane.openDialog("ask-value", { title: "Name of the lamp", fields: [{ name: "first", kind: "string" }] });
	const firstBox = box();
	assertEqual(titleOf()?.textContent, "Name of the lamp", "a title of the application");
	plane.openDialog("confirm");
	assertEqual([titleOf()?.className, box().contains(titleOf())], ["dialog-confirm", true], "a title of the library");
	assertEqual(firstBox.getAttribute("aria-labelledby") === box().getAttribute("aria-labelledby"), false, "each has an ID of its own");
};

testCases["a text is compared with its case and accents left out"] = () => {
	assertEqual(["Zürich", "GENÈVE", "Ёлка й", "abc 1"].map(foldText), ["zurich", "geneve", "елка и", "abc 1"], "the texts");
};

testCases["typed words are all found, in any order, with case and accents left out, and nothing found says so"] = () => {
	const { form } = createForm([{ name: "place", kind: "choice", label: "Place", required: true, options: [...PLACE_OPTIONS, { id: "Ge-9", name: "Geneve" }] }]);
	const foundBy = (typedText) => (typeText(form, "Place", typedText), shownOptions(form, "Place").map(nameOf));
	assertEqual(["zur", "MAIN  zür", "lake main", "zrh", "zh", "genève", "ge-9"].map(foundBy), [["Zürich Main"], ["Zürich Main"], ["Zürich Main"], ["Zürich Main"], ["Zürich Main"], ["Geneve"], ["Geneve"]], "found");
	const noneNode = searchOf(form, "Place").querySelector("search-none");
	const stateNode = noneNode.closest("[role=status]");
	assertEqual([stateNode?.getClientRects().length, stateNode?.offsetHeight, searchOf(form, "Place").contains(stateNode)], [1, 0, true], "the place where a screen reader hears it is there before");
	assertEqual(searchOf(form, "Place").getBoundingClientRect().bottom, searchOf(form, "Place").querySelector("option-list").getBoundingClientRect().bottom, "and takes no row");
	assertEqual([foundBy("zur lake nowhere"), noneNode.offsetHeight > 0, searchOf(form, "Place").querySelector("option-list").offsetHeight, getComputedStyle(noneNode, "::before").content], [[], true, 0, "\"Nothing found\""], "nothing found");
	assertEqual([pressKey(form, "Place", "Enter").defaultPrevented, form.values().place, isOpenOf(form, "Place")], [true, null, true], "Enter takes nothing and sends nothing");
	foundBy("zur");
	assertEqual(noneNode.offsetHeight, 0, "found again");
};

testCases["a refused option is passed over by the arrows, is not taken, and says why"] = () => {
	const options = [{ id: "a", name: "Ay" }, { id: "b", name: "Bee", refusal: "Full" }, { id: "c", name: "Sea" }];
	const fieldList = [{ name: "one", kind: "choice", label: "One", shows: "search", required: true, options }, { name: "many", kind: "several", label: "Many", shows: "search", options }];
	const { form } = createForm(fieldList);
	for (const labelText of ["One", "Many"]) {
		comboOf(form, labelText).focus();
		pressKey(form, labelText, "ArrowDown");
		pressKey(form, labelText, "ArrowDown");
		pressKey(form, labelText, "ArrowDown");
		assertEqual(activeName(form, labelText), "Sea", `${labelText}: passed over`);
		const refusedNode = optionNamed(form, labelText, "Bee");
		refusedNode.click();
		assertEqual([refusedNode.getAttribute("aria-disabled"), refusedNode.querySelector("small").textContent, form.values()[labelText.toLowerCase()]?.length ?? 0], ["true", "Full", 0], `${labelText}: not taken`);
		typeText(form, labelText, "bee");
		pressKey(form, labelText, "Enter");
		assertEqual([activeName(form, labelText), form.values()[labelText.toLowerCase()]?.length ?? 0], [null, 0], `${labelText}: not taken by Enter`);
		pressKey(form, labelText, "Escape");
	}
	const keptForm = createForm(fieldList, { values: { one: "b", many: ["b"] } }).form;
	searchOf(keptForm, "Many").querySelector("button.chosen-option").click();
	typeText(keptForm, "Many", "");
	pressKey(keptForm, "Many", "Backspace");
	assertEqual(keptForm.values(), { one: "b", many: ["b"] }, "a chosen one stays chosen");
};

testCases["a searched choice that is not needed has None first, which is null"] = () => {
	const { form } = createForm([{ name: "place", kind: "choice", label: "Place", value: "p2", options: PLACE_OPTIONS }, { name: "need", kind: "choice", label: "Need", required: true, options: PLACE_OPTIONS }]);
	const [noneNode] = searchOf(form, "Place").querySelectorAll("list-option"), heardNames = hearForm(form);
	assertEqual([noneNode.className, searchOf(form, "Need").querySelector(".option-none"), comboOf(form, "Place").value], ["option-none", null, "Place 2"], "the first entry");
	comboOf(form, "Place").focus();
	comboOf(form, "Place").click();
	assertEqual([getComputedStyle(noneNode.querySelector("option-name"), "::before").content, shownOptions(form, "Place")[0] === noneNode], ["\"None\"", true], "its word");
	noneNode.click();
	assertEqual([form.values().place, comboOf(form, "Place").value, isOpenOf(form, "Place"), heardNames], [null, "", false, ["input", "change"]], "none");
	typeText(form, "Place", "place");
	assertEqual(noneNode.offsetHeight, 0, "typed words find no None");
};

testCases["a press opens with all options, takes one, and leaving puts the text back and keeps the value"] = () => {
	const { form } = createForm([{ name: "place", kind: "choice", label: "Place", value: "p2", options: PLACE_OPTIONS }, { name: "places", kind: "several", label: "Places", options: PLACE_OPTIONS }, ...TWO_FIELDS]);
	const inputNode = comboOf(form, "Place");
	inputNode.focus();
	assertEqual([inputNode.selectionStart, inputNode.selectionEnd], [0, 7], "the name is selected");
	inputNode.click();
	assertEqual([isOpenOf(form, "Place"), shownOptions(form, "Place").length], [true, 201], "all, whatever name stands");
	const pressEvent = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
	optionNamed(form, "Place", "Place 5").dispatchEvent(pressEvent);
	optionNamed(form, "Place", "Place 5").querySelector("option-name").click();
	assertEqual([pressEvent.defaultPrevented, form.values().place, isOpenOf(form, "Place"), inputNode.value], [true, "p5", false, "Place 5"], "a press takes it");
	typeText(form, "Place", "zur");
	inputOf(form, "First").focus();
	assertEqual([isOpenOf(form, "Place"), inputNode.value, form.values().place], [false, "Place 5", "p5"], "left");
	typeText(form, "Places", "zur");
	inputOf(form, "First").focus();
	assertEqual([isOpenOf(form, "Places"), comboOf(form, "Places").value, form.values().places], [false, "", []], "left, several");
};

/** A service that finds: `askedTexts` is what it was asked, and `answerNext` answers the oldest question. */
function createFinder() {
	const askedTexts = [], askedFrom = [], openAnswers = [];
	let tellAsked = () => {};
	const askNext = (fieldData, askedMatter) => new Promise((resolveFind, rejectFind) => { askedTexts.push([fieldData.collection, askedMatter]); openAnswers.push({ resolveFind, rejectFind }); tellAsked(); });
	return {
		askedTexts,
		askedFrom,
		openAnswers,
		find: (fieldData, findText, { from: firstIndex }) => { askedFrom.push(firstIndex); return askNext(fieldData, findText); },
		findChosen: askNext,
		untilAsked: (wantedCount) => new Promise((askedEnough) => { tellAsked = () => askedTexts.length >= wantedCount && askedEnough(); tellAsked(); }),
		answerNext: async (foundPage) => { const { resolveFind, rejectFind } = openAnswers.shift(); foundPage instanceof Error ? rejectFind(foundPage) : resolveFind(foundPage); await nextTurn(); }
	};
}
const stateOf = (form, labelText) => { const stateNode = searchOf(form, labelText).querySelector("search-none"); return stateNode.offsetHeight ? stateNode.className || "none" : ""; };

testCases["one person is found at the service: asked from three letters on, once the typing rests, and the name stays"] = async () => {
	const personFinder = createFinder(), { form } = createForm([{ name: "lead", kind: "person", label: "Lead", isRemote: true, value: "ada", options: [{ id: "ada", name: "Ada Hall" }] }], { find: personFinder.find });
	assertEqual([comboOf(form, "Lead").value, form.values().lead], ["Ada Hall", "ada"], "the one that stands, by the name that came with it");
	typeText(form, "Lead", "bo");
	assertEqual([stateOf(form, "Lead"), searchOf(form, "Lead").getAttribute("aria-busy")], ["few", null], "two letters ask for more");
	typeText(form, "Lead", "bob");
	typeText(form, "Lead", "bobb");
	assertEqual([stateOf(form, "Lead"), searchOf(form, "Lead").getAttribute("aria-busy")], ["busy", "true"], "on its way");
	await personFinder.untilAsked(1);
	await personFinder.answerNext({ rows: [{ id: "bob", name: "Bobby Yard", hint: "Garden" }, { id: "rob", name: "Robert" }], hasMore: true });
	assertEqual([personFinder.askedTexts, shownOptions(form, "Lead").map(nameOf), stateOf(form, "Lead"), activeName(form, "Lead"), searchOf(form, "Lead").getAttribute("aria-busy")], [[["people", "bobb"]], ["Bobby Yard", "Robert"], "more", "Bobby Yard", null], "found, also what only the service sees as fitting");
	pressKey(form, "Lead", "Enter");
	assertEqual([form.values().lead, comboOf(form, "Lead").value, isOpenOf(form, "Lead")], ["bob", "Bobby Yard", false], "taken");
	comboOf(form, "Lead").click();
	assertEqual(shownOptions(form, "Lead").map(nameOf), [null, "Ada Hall", "Bobby Yard"].map((shownName) => shownName ?? ""), "at hand stay the ones that came with the field and the taken one");
};

testCases["several are found at the service, and stay chosen through the next searches, in the order they were taken"] = async () => {
	const teamFinder = createFinder(), { form } = createForm([{ name: "teams", kind: "several", label: "Teams", isRemote: true, collection: "groups", value: ["old", "ada"], options: [{ id: "ada", name: "Ada" }] }], { find: teamFinder.find });
	assertEqual([chosenNames(form, "Teams"), form.values().teams], [["old", "Ada"], ["old", "ada"]], "one with no name shows its ID, none is lost, and the order stays");
	for (const [askNumber, teamName] of ["zulu", "alfa"].entries()) {
		typeText(form, "Teams", teamName);
		await teamFinder.untilAsked(askNumber + 1);
		await teamFinder.answerNext([{ id: teamName, name: teamName.toUpperCase() }]);
		pressKey(form, "Teams", "Enter");
	}
	assertEqual([form.values().teams, chosenNames(form, "Teams"), teamFinder.askedTexts], [["old", "ada", "zulu", "alfa"], ["old", "Ada", "ZULU", "ALFA"], [["groups", "zulu"], ["groups", "alfa"]]], "both");
};

testCases["an answer to older words, or to a list that was left, is dropped, and a failure says why and is asked again by a press"] = async () => {
	const personFinder = createFinder(), { form } = createForm([{ name: "lead", kind: "record", collection: "projects", label: "Lead", isRemote: true }, ...TWO_FIELDS], { find: personFinder.find });
	typeText(form, "Lead", "hall");
	await personFinder.untilAsked(1);
	typeText(form, "Lead", "yard");
	await personFinder.answerNext([{ id: "hall", name: "Hall" }]);
	assertEqual([shownOptions(form, "Lead").length, stateOf(form, "Lead")], [0, "busy"], "older words");
	await personFinder.untilAsked(2);
	await personFinder.answerNext(new Error("The register rests"));
	const faultNode = searchOf(form, "Lead").querySelector("search-none");
	assertEqual([stateOf(form, "Lead"), faultNode.firstChild.textContent, isOpenOf(form, "Lead")], ["fault", "The register rests", true], "failed");
	faultNode.querySelector("button").click();
	await personFinder.untilAsked(3);
	await personFinder.answerNext([]);
	assertEqual([stateOf(form, "Lead"), personFinder.askedTexts.at(-1), document.activeElement === comboOf(form, "Lead")], ["none", ["projects", "yard"], true], "asked again, and there is none");
	typeText(form, "Lead", "roof");
	await personFinder.untilAsked(4);
	inputOf(form, "First").focus();
	await personFinder.answerNext([{ id: "roof", name: "Roof" }]);
	assertEqual([isOpenOf(form, "Lead"), shownOptions(form, "Lead").length, form.values().lead, searchOf(form, "Lead").getAttribute("aria-busy")], [false, 0, null, null], "left");
	assertThrows(() => createForm([{ name: "lead", kind: "person", label: "Lead", isRemote: true }]), /'lead'.*find/, "a form that cannot ask");
};

const projectRows = (...rowNames) => rowNames.map((rowName) => ({ id: rowName.toLowerCase(), name: rowName }));
const createProjects = (fieldParts = {}) => {
	const projectFinder = createFinder();
	return { projectFinder, ...createForm([{ name: "project", kind: "record", collection: "projects", label: "Project", isRemote: true, ...fieldParts }, ...TWO_FIELDS], { find: projectFinder.find, findChosen: projectFinder.findChosen }) };
};

testCases["a list that the service gives in pages opens with the first one, and reads on by a press, which keeps the focus"] = async () => {
	const { form, projectFinder } = createProjects({ isPaged: true });
	comboOf(form, "Project").focus();
	comboOf(form, "Project").click();
	assertEqual(stateOf(form, "Project"), "busy", "no letter is needed");
	await projectFinder.untilAsked(1);
	await projectFinder.answerNext({ rows: projectRows("Alfa", "Bravo"), hasMore: true });
	const moreNode = searchOf(form, "Project").querySelector("search-none > .button-show-more");
	assertEqual([shownOptions(form, "Project").map(nameOf), stateOf(form, "Project")], [["", "Alfa", "Bravo"], "more"], "the first page");
	assertEqual(moreNode.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true })), false, "a press takes no focus from the input, in a browser that gives a button none");
	moreNode.click();
	assertEqual(document.activeElement === comboOf(form, "Project"), true, "the pressed button goes away");
	await projectFinder.untilAsked(2);
	await projectFinder.answerNext(new Error("The register rests"));
	assertEqual([shownOptions(form, "Project").length, stateOf(form, "Project")], [3, "fault"], "what was read stays");
	searchOf(form, "Project").querySelector("search-none button").click();
	await projectFinder.untilAsked(3);
	await projectFinder.answerNext({ rows: projectRows("Bravo", "Charlie"), hasMore: false });
	assertEqual([shownOptions(form, "Project").map(nameOf), stateOf(form, "Project"), activeName(form, "Project")], [["", "Alfa", "Bravo", "Charlie"], "", "Bravo"], "the next page, none twice, and the keys go on there");
	typeText(form, "Project", "c");
	await projectFinder.untilAsked(4);
	await projectFinder.answerNext({ rows: projectRows("Charlie") });
	pressKey(form, "Project", "Enter");
	assertEqual([form.values().project, projectFinder.askedTexts.map(([, askedText]) => askedText), projectFinder.askedFrom], ["charlie", ["", "", "", "c"], [0, 2, 2, 0]], "asked from the first letter, and other words begin anew");
};

testCases["of 150 people two letters find the right ones, whichever answer comes first, and a refusal of the service is said in the field"] = async () => {
	const personFinder = createFinder(), { form } = createForm([{ name: "lead", kind: "person", label: "Lead", isRemote: true, isPaged: true, required: true }], { find: personFinder.find });
	const peoplePage = (findText) => ({ rows: Array.from({ length: 150 }, (emptySlot, personIndex) => ({ id: `p${personIndex}`, name: `${["Ada", "Ann", "Dan"][personIndex % 3]} ${personIndex}` })).filter(({ name: personName }) => personName.toLowerCase().includes(findText)).slice(0, 20), hasMore: true });
	typeText(form, "Lead", "a");
	await personFinder.untilAsked(1);
	typeText(form, "Lead", "an");
	await personFinder.untilAsked(2);
	personFinder.openAnswers.reverse();
	const seenLists = [];
	for (const answeredText of ["an", "a"]) {
		await personFinder.answerNext(peoplePage(answeredText));
		seenLists.push([shownOptions(form, "Lead").map(nameOf), stateOf(form, "Lead")]);
	}
	assertEqual(seenLists, Array(2).fill([peoplePage("an").rows.map(({ name: personName }) => personName), "more"]), "the answer to the last words, and the late one changes nothing");
	typeText(form, "Lead", "dan");
	await personFinder.untilAsked(3);
	await personFinder.answerNext(new Error("The register rests"));
	assertEqual([stateOf(form, "Lead"), searchOf(form, "Lead").querySelector("search-none").firstChild.textContent], ["fault", "The register rests"], "refused");
};

testCases["Enter in a paged list that was only opened takes nothing, and so loses no choice"] = async () => {
	const { form, projectFinder } = createProjects({ isPaged: true, value: "alfa", options: projectRows("Alfa") });
	comboOf(form, "Project").click();
	await projectFinder.untilAsked(1);
	await projectFinder.answerNext({ rows: projectRows("Bravo", "Charlie") });
	assertEqual(activeName(form, "Project"), null, "nothing is marked");
	pressKey(form, "Project", "Enter");
	assertEqual(form.values().project, "alfa", "the choice stays");
};

testCases["several taken from the pages of one list leave the list where it is"] = async () => {
	const { form, projectFinder } = createProjects({ kind: "several", isPaged: true });
	comboOf(form, "Project").click();
	await projectFinder.untilAsked(1);
	await projectFinder.answerNext({ rows: projectRows("Alfa", "Bravo"), hasMore: true });
	searchOf(form, "Project").querySelector("search-none > .button-show-more").click();
	await projectFinder.untilAsked(2);
	await projectFinder.answerNext({ rows: projectRows("Charlie") });
	shownOptions(form, "Project")[2].click();
	assertEqual([form.values().project, shownOptions(form, "Project").map(nameOf), stateOf(form, "Project")], [["charlie"], ["Alfa", "Bravo", "Charlie"], ""], "taken");
};

testCases["a chosen ID that came with no name gets it from the service, and one that is there no more is refused"] = async () => {
	const { form, projectFinder } = createProjects({ value: "p7", options: projectRows("Alfa") });
	assertEqual([comboOf(form, "Project").value, searchOf(form, "Project").getAttribute("aria-busy"), projectFinder.askedTexts], ["p7", "true", [["projects", ["p7"]]]], "the ID meanwhile, asked once");
	await projectFinder.answerNext([{ id: "p7", name: "Seventh" }]);
	assertEqual([comboOf(form, "Project").value, form.values().project, faultOf(form, "Project"), searchOf(form, "Project").getAttribute("aria-busy")], ["Seventh", "p7", "", null], "named");
	const { form: goneForm, projectFinder: goneFinder } = createProjects({ value: "p8" });
	await goneFinder.answerNext([]);
	assertEqual([comboOf(goneForm, "Project").value, goneForm.values().project, faultOf(goneForm, "Project")], ["p8", "p8", "gone"], "said at once, and nothing is lost");
	assertEqual(getComputedStyle(rowOf(goneForm, "Project").querySelector("form-error"), "::after").content, "\"This is not there any more.\"", "the word on screen");
	await goneForm.submit("confirm");
	assertEqual([goneForm.state, faultOf(goneForm, "Project")], ["open", "gone"], "never sent");
	searchOf(goneForm, "Project").querySelector(".button-clear").click();
	assertEqual([goneForm.values().project, faultOf(goneForm, "Project")], [null, ""], "taken out");
	const { projectFinder: knownFinder } = createProjects({ value: "alfa", options: projectRows("Alfa") });
	assertEqual(knownFinder.askedTexts, [], "a name that came with the form is not asked for");
};

testCases["a name that cannot be read now says why, is asked for again by a press, and refuses nothing"] = async () => {
	const { form, projectFinder } = createProjects({ value: "p7" });
	await projectFinder.answerNext(new Error("The register rests"));
	assertEqual([comboOf(form, "Project").value, stateOf(form, "Project"), faultOf(form, "Project")], ["p7", "fault", ""], "failed");
	comboOf(form, "Project").focus();
	inputOf(form, "First").focus();
	assertEqual(stateOf(form, "Project"), "fault", "it stays through a visit");
	searchOf(form, "Project").querySelector("search-none button").click();
	assertEqual(projectFinder.askedTexts.at(-1), ["projects", ["p7"]], "the name again, and no search");
	await projectFinder.answerNext([{ id: "p7", name: "Seventh" }]);
	assertEqual([comboOf(form, "Project").value, stateOf(form, "Project")], ["Seventh", ""], "named");
};

testCases["a name that comes while the list is open leaves the typed words, and a find names a chosen ID too"] = async () => {
	const { form, projectFinder } = createProjects({ value: "p7" });
	typeText(form, "Project", "sev");
	await projectFinder.untilAsked(2);
	await projectFinder.answerNext([{ id: "p7", name: "Seventh" }]);
	assertEqual([comboOf(form, "Project").value, isOpenOf(form, "Project")], ["sev", true], "typed on");
	await projectFinder.answerNext([{ id: "p7", name: "Seventh" }]);
	assertEqual(shownOptions(form, "Project").map(nameOf), ["Seventh"], "once in the list");
	pressKey(form, "Project", "Escape");
	assertEqual(comboOf(form, "Project").value, "Seventh", "back");
	const lateFinder = createFinder(), { form: lateForm } = createForm([{ name: "project", kind: "record", collection: "projects", label: "Project", isRemote: true, value: "p7" }], { find: lateFinder.find });
	typeText(lateForm, "Project", "sev");
	await lateFinder.untilAsked(1);
	await lateFinder.answerNext([{ id: "p7", name: "Seventh" }]);
	pressKey(lateForm, "Project", "Escape");
	assertEqual([comboOf(lateForm, "Project").value, lateForm.values().project], ["Seventh", "p7"], "named by the find alone");
};

testCases["Escape in an open list goes no further, and in a closed one it does"] = () => {
	const { form } = createForm([{ name: "place", kind: "choice", label: "Place", options: PLACE_OPTIONS }]);
	const heardKeys = [], hearKey = (keyEvent) => heardKeys.push(keyEvent.key);
	testStage.addEventListener("keydown", hearKey);
	try {
		typeText(form, "Place", "zur");
		pressKey(form, "Place", "Escape");
		assertEqual([heardKeys, isOpenOf(form, "Place")], [[], false], "open");
		pressKey(form, "Place", "Escape");
		assertEqual(heardKeys, ["Escape"], "closed");
	} finally {
		testStage.removeEventListener("keydown", hearKey);
	}
};

testCases["Escape in an open list asks no dialog of the plane to close, and in a closed one it does"] = () => {
	const planeElement = el("plane", null, el("screen", { class: "initial" }));
	testStage.append(planeElement);
	const testPlane = new Plane(planeElement, { templates: pageTemplates }), modalScreen = new ScreenModal(pageTemplates);
	try {
		const askedCommands = [];
		testPlane.onCommand((commandEvent) => askedCommands.push(commandEvent.detail.command));
		testPlane.enter(modalScreen);
		const { form } = createForm([{ name: "place", kind: "choice", label: "Place", options: PLACE_OPTIONS }]);
		modalScreen.body.append(form.node);
		typeText(form, "Place", "zur");
		pressKey(form, "Place", "Escape");
		assertEqual([askedCommands, isOpenOf(form, "Place")], [[], false], "open: the dialog is not asked");
		pressKey(form, "Place", "Escape");
		assertEqual(askedCommands, ["click-button-close"], "closed: it is asked");
	} finally {
		testPlane.destroy();
	}
};

testCases["a searched field is marked, focused and kept read only as the other shapes"] = async () => {
	const { form, sent } = createForm([{ name: "place", kind: "choice", label: "Place", required: true, options: PLACE_OPTIONS }, { name: "places", kind: "several", label: "Places", required: true, options: PLACE_OPTIONS }]);
	await form.submit("confirm");
	assertEqual([faultOf(form, "Place"), faultOf(form, "Places"), sent, document.activeElement === comboOf(form, "Place")], ["required", "required", [], true], "needed, and focused");
	assertEqual([searchOf(form, "Place").getAttribute("aria-invalid"), getComputedStyle(searchOf(form, "Place")).outlineStyle, comboOf(form, "Place").getAttribute("aria-required")], ["true", "solid", "true"], "marked");
	typeText(form, "Place", "zur");
	assertEqual(faultOf(form, "Place"), "required", "typing is no change");
	pressKey(form, "Place", "Enter");
	assertEqual(faultOf(form, "Place"), "", "taking is one");
	const keptForm = createForm([{ name: "place", kind: "choice", label: "Place", readOnly: true, value: "p2", options: PLACE_OPTIONS }, { name: "places", kind: "several", label: "Places", readOnly: true, value: ["p2"], options: PLACE_OPTIONS }]).form;
	for (const labelText of ["Place", "Places"]) {
		comboOf(keptForm, labelText).focus();
		comboOf(keptForm, labelText).click();
		pressKey(keptForm, labelText, "ArrowDown");
		assertEqual([comboOf(keptForm, labelText).readOnly, isOpenOf(keptForm, labelText)], [true, false], `${labelText}: read only`);
	}
	searchOf(keptForm, "Places").querySelector("button.chosen-option").click();
	assertEqual(keptForm.values(), { place: "p2", places: ["p2"] }, "kept");
};

testCases["a searched field starts with its value and leaves out what is no option, and a taken option brings its fields"] = () => {
	const options = [...PLACE_OPTIONS, { id: "own", name: "Own", fields: [{ name: "at", kind: "string", label: "At" }] }];
	const { form } = createForm([{ name: "one", kind: "choice", label: "One", options }, { name: "gone", kind: "choice", label: "Gone", options: PLACE_OPTIONS }, { name: "many", kind: "several", label: "Many", options }], { values: { gone: "x", many: ["p9", "x", "zh"] } });
	assertEqual([form.values(), comboOf(form, "Gone").value, chosenNames(form, "Many")], [{ one: null, gone: null, many: ["zh", "p9"] }, "", ["Zürich Main", "Place 9"]], "the start values");
	assertEqual(shownLabels(form), ["One", "Gone", "Many"], "not brought yet");
	typeText(form, "One", "own");
	pressKey(form, "One", "Enter");
	assertEqual([shownLabels(form), form.values().one, form.values().at], [["One", "At", "Gone", "Many"], "own", ""], "brought");
};

testCases["a script tag in a name, a hint or a reason of a searched option is text"] = () => {
	const scriptText = "<script>window.mltRan = true</script>";
	const { form } = createForm([{ name: "many", kind: "several", label: "Many", shows: "search", value: ["a"], options: [{ id: "a", name: scriptText, hint: "<img src=x onerror=alert(1)>" }, { id: "b", name: "B", refusal: scriptText }] }]);
	const [firstNode, secondNode] = searchOf(form, "Many").querySelectorAll("list-option");
	assertEqual([form.node.querySelector("script, img"), window.mltRan], [null, undefined], "nothing made of data");
	assertEqual([nameOf(firstNode), firstNode.querySelector("small").textContent, secondNode.querySelector("small").textContent, chosenNames(form, "Many")], [scriptText, "<img src=x onerror=alert(1)>", scriptText, [scriptText]], "as written");
};

testCases["the cross of a searched option clears the words, takes an optional choice back, and stands in the input before its arrow"] = () => {
	const options = [{ id: "a", name: "Hall" }, { id: "b", name: "Yard" }];
	const { form } = createForm([{ name: "free", kind: "choice", label: "Free", shows: "search", value: "a", options }, { name: "must", kind: "choice", label: "Must", shows: "search", required: true, value: "a", options }, { name: "many", kind: "several", label: "Many", shows: "search", value: ["a"], options }]);
	const crossOf = (labelText) => searchOf(form, labelText).querySelector(":scope > .button-clear"), heardNames = hearForm(form);
	assertEqual(["Free", "Must", "Many"].map((labelText) => Boolean(crossOf(labelText)?.offsetWidth)), [true, true, false], "only where there is a text");
	const [crossBox, inputBox] = [crossOf("Free"), comboOf(form, "Free")].map((boxNode) => boxNode.getBoundingClientRect());
	assertEqual([crossBox.top >= inputBox.top, crossBox.bottom <= inputBox.bottom, crossBox.left > inputBox.left, crossBox.right <= inputBox.right - parseFloat(getComputedStyle(comboOf(form, "Free")).fontSize)], [true, true, true, true], "in the input, before the arrow");
	crossOf("Free").click();
	assertEqual([form.values().free, comboOf(form, "Free").value, isOpenOf(form, "Free"), document.activeElement === comboOf(form, "Free"), heardNames.splice(0)], [null, "", false, true, ["input", "change"]], "an optional choice is taken back");
	crossOf("Must").click();
	assertEqual([form.values().must, comboOf(form, "Must").value, shownOptions(form, "Must").length, isOpenOf(form, "Must"), heardNames.splice(0)], ["a", "", 2, true, []], "a required one stays, and every option is there to pick another");
	typeText(form, "Many", "ya");
	assertEqual([shownOptions(form, "Many").length, crossOf("Many").offsetWidth > 0], [1, true], "words typed");
	crossOf("Many").click();
	assertEqual([shownOptions(form, "Many").length, chosenNames(form, "Many"), crossOf("Many").offsetWidth, crossOf("Many").tabIndex, heardNames], [2, ["Hall"], 0, -1, []], "the words go, and what is chosen stays");
};

testCases["200 searched options have no listener each, stand within 320 px, and the active one has an outline"] = () => {
	testStage.style.width = "320px";
	const nativeListen = EventTarget.prototype.addEventListener, listenedNodes = [];
	EventTarget.prototype.addEventListener = function (...listenWords) {
		listenedNodes.push(this);
		return nativeListen.apply(this, listenWords);
	};
	try {
		const longText = "w".repeat(80);
		const { form } = createForm([{ name: "places", kind: "several", label: "Places", value: ["long"], options: [{ id: "long", name: longText, hint: longText }, ...PLACE_OPTIONS] }]);
		typeText(form, "Places", "");
		pressKey(form, "Places", "ArrowDown");
		const searchNode = searchOf(form, "Places"), listNode = searchNode.querySelector("option-list"), inputNode = comboOf(form, "Places");
		assertEqual([...new Set(listenedNodes.filter((heardNode) => heardNode instanceof Element && heardNode.closest("form-search")).map((heardNode) => heardNode.localName))], ["form-search"], "the listeners");
		assertEqual([form.node.scrollWidth <= 320, listNode.scrollWidth <= listNode.clientWidth, searchNode.querySelector("button").offsetWidth <= 320], [true, true, true], "nothing over the side");
		assertEqual([listNode.offsetHeight <= 14 * parseFloat(getComputedStyle(listNode).fontSize) + 1, listNode.scrollHeight > listNode.clientHeight, listNode.offsetTop >= inputNode.offsetTop + inputNode.offsetHeight], [true, true, true], "at most 14em, under the input");
		assertEqual([searchNode.querySelector("button"), inputNode, ...shownOptions(form, "Places").slice(0, 3)].map((pressedNode) => pressedNode.offsetHeight >= pressHeight(pressedNode) - 1), [true, true, true, true, true], "high enough to press");
		assertEqual(getComputedStyle(searchNode.querySelector(".active-option")).outlineStyle, "solid", "the active one");
	} finally {
		EventTarget.prototype.addEventListener = nativeListen;
		testStage.style.width = "";
	}
};

/** The rows of the blocks of a form, in their order. */
const blockRows = (form) => [...form.node.querySelectorAll("form-row[data-kind=block]")];
/** What stands in each block of a form. */
const blockTexts = (form) => blockRows(form).map((rowNode) => rowNode.querySelector("form-block").textContent);
/** Waits until the browser has told what of a node is in view, and so has told every observer made before. */
const seenBy = (watchedNode) => new Promise((resolve) => {
	const viewObserver = new IntersectionObserver(() => {
		viewObserver.disconnect();
		resolve();
	});
	viewObserver.observe(watchedNode);
});
/** Brings a node into view, and waits until that is told. */
async function bringIntoView(shownNode) {
	shownNode.scrollIntoView({ block: "center" });
	await seenBy(shownNode);
	await nextTurn();
}

testCases["a block given at once is shown at once: its label and what the application gives, and no hint, unit or error"] = () => {
	const askedFields = [];
	const blockFields = [{ name: "table", kind: "block", label: "Rigs", block: "one", hint: "no", unit: "no" }, { name: "note", kind: "block", block: "two" }];
	const { form } = createForm([...blockFields, { name: "first", kind: "string", label: "First" }], {
		blocks(fieldData) {
			askedFields.push(fieldData.name);
			return fieldData.block === "one" ? el("p", null, "a table") : [el("p", null, "a "), el("p", null, "warning")];
		}
	});
	const [tableRow, noteRow] = blockRows(form);
	assertEqual([askedFields, blockTexts(form), [tableRow, noteRow].map((rowNode) => [...rowNode.children].map((childNode) => childNode.localName)),
		[tableRow, noteRow].map((rowNode) => rowNode.querySelector("form-block").getAttribute("role")),
		tableRow.querySelector("form-block").getAttribute("aria-labelledby") === tableRow.querySelector("label").id, noteRow.querySelector("form-block").hasAttribute("aria-labelledby"),
		tableRow.hasAttribute("aria-busy")],
		[["table", "note"], ["a table", "a warning"], [["label", "form-block"], ["form-block"]], ["group", null], true, false, false], "as built");
};

testCases["a block with an address is read when it comes into view, not before, and once"] = async () => {
	const askedAddresses = [];
	testStage.append(el("div", { style: { "block-size": "300vh" } }));
	const { form } = createForm([{ name: "seen", kind: "flag", label: "Seen", value: true }, { name: "later", kind: "block", label: "Later", address: "/later", when: { field: "seen", is: [true] } }], {
		blocks(fieldData) {
			askedAddresses.push(fieldData.address);
			return el("p", null, "read");
		}
	});
	const [blockRow] = blockRows(form);
	window.scrollTo(0, 0);
	await seenBy(blockRow);
	await nextTurn();
	const askedBefore = [...askedAddresses];
	await bringIntoView(blockRow);
	const askedInView = [...askedAddresses];
	window.scrollTo(0, 0);
	await seenBy(blockRow);
	await bringIntoView(blockRow);
	enterValue(form, "Seen", false);
	await seenBy(blockRow);
	enterValue(form, "Seen", true);
	await bringIntoView(blockRow);
	assertEqual([askedBefore, askedInView, askedAddresses, blockTexts(form)], [[], ["/later"], ["/later"], ["read"]], "read");
};

testCases["a block hidden by `when` is not read, and is read when it is shown"] = async () => {
	const askedAddresses = [];
	const { form } = createForm([{ name: "more", kind: "flag", label: "More" }, { name: "later", kind: "block", label: "Later", address: "/later", when: { field: "more", is: [true] } }], {
		blocks: (fieldData) => (askedAddresses.push(fieldData.address), el("p", null, "read"))
	});
	const [blockRow] = blockRows(form);
	await bringIntoView(rowOf(form, "More"));
	await seenBy(blockRow);
	const askedHidden = [...askedAddresses];
	enterValue(form, "More", true);
	await bringIntoView(blockRow);
	assertEqual([askedHidden, askedAddresses, blockTexts(form)], [[], ["/later"], ["read"]], "read");
};

testCases["a block is busy while its promise is open, and then shows what came"] = async () => {
	const finishers = [];
	const { form } = createForm([{ name: "now", kind: "block", label: "Now", block: "now" }, { name: "later", kind: "block", label: "Later", address: "/later" }], {
		blocks: () => new Promise((resolve) => finishers.push(resolve))
	});
	const rowNodes = blockRows(form), busyMarks = () => rowNodes.map((rowNode) => rowNode.getAttribute("aria-busy"));
	const builtMarks = busyMarks();
	await bringIntoView(rowNodes[1]);
	const readMarks = busyMarks();
	finishers.forEach((finish) => finish(el("p", null, "came")));
	await nextTurn();
	assertEqual([builtMarks, readMarks, busyMarks(), blockTexts(form)], [["true", null], ["true", "true"], [null, null], ["came", "came"]], "busy, then not");
};

testCases["a block that fails, or throws at once, leaves its text and a retry, and the rest of the form works and is sent"] = async () => {
	const failures = {
		late: () => Promise.reject(Object.assign(new Error("refused"), { detail: "The rigs are away" })),
		now: () => { throw new Error("No such rig"); }
	};
	const { form, sent } = createForm([{ name: "late", kind: "block", label: "Late", block: "late" }, { name: "now", kind: "block", label: "Now", block: "now" }, { name: "first", kind: "string", label: "First" }], {
		blocks: (fieldData) => failures[fieldData.block]()
	});
	await nextTurn();
	const retryNodes = blockRows(form).map((rowNode) => rowNode.querySelector("button.button-retry"));
	assertEqual([blockTexts(form), retryNodes.map((retryNode) => retryNode?.getAttribute("type")), retryNodes.map((retryNode) => retryNode && getComputedStyle(retryNode, "::after").content), blockRows(form).map((rowNode) => rowNode.getAttribute("aria-busy"))],
		[["The rigs are away", "No such rig"], ["button", "button"], ["\"Retry\"", "\"Retry\""], [null, null]], "the lines");
	enterValue(form, "First", "x");
	const outcome = await form.submit("confirm");
	assertEqual([outcome.isSent, sent], [true, [["confirm", { first: "x" }]]], "sent beside them");
	failures.late = () => Promise.resolve(el("p", null, "back"));
	failures.now = () => el("p", null, "found");
	retryNodes.forEach((retryNode) => retryNode.click());
	await nextTurn();
	assertEqual([blockTexts(form), sent.length], [["back", "found"], 1], "asked again, and nothing sent");
};

testCases["a retry that fails again leaves one line, with the new text"] = async () => {
	let askedCount = 0;
	const { form } = createForm([{ name: "late", kind: "block", label: "Late", block: "late" }], {
		blocks: () => Promise.reject(new Error(`try ${askedCount += 1}`))
	});
	await nextTurn();
	blockRows(form)[0].querySelector("button.button-retry").click();
	await nextTurn();
	assertEqual([blockTexts(form), form.node.querySelectorAll("button.button-retry").length], [["try 2"], 1], "again");
};

testCases["a block is no value: not sent, not checked, and no field hangs on it"] = async () => {
	const { form, sent } = createForm([
		{ name: "table", kind: "block", label: "Rigs", block: "one", value: "x", required: true },
		{ name: "after", kind: "string", label: "After", when: { field: "table", is: ["x", "y"] } },
		{ name: "unseen", kind: "block", block: "one", value: "x", hidden: true }
	], { values: { table: "y" }, blocks: () => el("p", null, "a table") });
	const outcome = await form.submit("confirm");
	assertEqual([form.values(), outcome.isSent, sent, blockRows(form)[0].querySelector("[aria-invalid], form-error"), shownLabels(form), blockRows(form).length],
		[{}, true, [["confirm", {}]], null, ["Rigs"], 1], "no value");
};

testCases["a refusal that names a block is shown in the message of the form"] = async () => {
	const created = createForm([{ name: "table", kind: "block", label: "Rigs", block: "one" }, { name: "first", kind: "string", label: "First" }], { blocks: () => el("p", null, "a table") });
	created.answer = () => Promise.reject(Object.assign(new Error("refused"), { fields: { table: "Gone", first: "Taken" } }));
	await created.form.submit("confirm");
	const plainTexts = [messageOf(created.form), faultOf(created.form, "First")];
	created.answer = () => Promise.reject(Object.assign(new Error("refused"), { fields: { table: { row: "Old" } } }));
	await created.form.submit("confirm");
	assertEqual([plainTexts, messageOf(created.form), blockRows(created.form)[0].querySelector("[aria-invalid], form-error")], [["table: Gone", "Taken"], "table.row: Old", null], "the texts");
};

testCases["typing in a block touches nothing: not the form, not a review, not a `when`, not a mark of a list"] = async () => {
	const insideBlock = () => el("input", { type: "text", class: "inside" });
	const { form } = createForm([
		{ name: "more", kind: "flag", label: "More" },
		{ name: "after", kind: "string", label: "After", when: { field: "more", is: [true] } },
		{ name: "table", kind: "block", label: "Rigs", block: "one" },
		{ name: "ports", kind: "rows", label: "Ports", value: [{}], fields: [{ name: "port", kind: "number", label: "Port", required: true }, { name: "seen", kind: "block", block: "one" }] }
	], { blocks: insideBlock, plan: () => el("p", null, "planned") }, { commands: [{ name: "drop", plan: "drop-plan" }] });
	const typeInside = () => {
		for (const inputNode of form.node.querySelectorAll("input.inside")) {
			inputNode.dispatchEvent(new Event("input", { bubbles: true }));
		}
	};
	const portsMarked = () => rowOf(form, "Ports").querySelector(":scope > form-error").className;
	await form.submit("drop");
	const markBefore = portsMarked();
	// ticked with no event, so only a new read of `when` shows the field
	inputOf(form, "More").checked = true;
	typeInside();
	const markAfter = portsMarked();
	// written with no event too, so the form stays untouched
	rowOf(form, "Port").querySelector("input").value = "1";
	await form.submit("drop");
	typeInside();
	assertEqual([form.isTouched, form.node.querySelector("form-review") !== null, rowOf(form, "After").hidden, markBefore, markAfter], [false, true, true, "inside", "inside"], "nothing touched");
};

testCases["a form that a block shows keeps its own typing and its own focus"] = () => {
	const { form: innerForm } = createForm([{ name: "inner", kind: "string", label: "Inner" }]);
	const { form } = createForm([{ name: "table", kind: "block", label: "Rigs", block: "one" }], { blocks: () => innerForm.node });
	innerForm.focus();
	const isFocused = document.activeElement === inputOf(innerForm, "Inner");
	enterValue(innerForm, "Inner", "x");
	assertEqual([isFocused, innerForm.isTouched, form.isTouched], [true, true, false], "its own");
};

testCases["the first focus of a form never lands in a block"] = () => {
	const blocks = () => [el("input", { type: "text" }), el("button", { type: "submit" }, "inside")];
	const { form } = createForm([{ name: "table", kind: "block", label: "Rigs", block: "one" }, { name: "first", kind: "string", label: "First" }], { blocks });
	form.focus();
	const fieldFocused = document.activeElement === rowOf(form, "First").querySelector("input");
	const bare = createForm([{ name: "table", kind: "block", label: "Rigs", block: "one" }], { blocks }).form;
	bare.focus();
	assertEqual([fieldFocused, document.activeElement === bare.node.querySelector("form-commands button")], [true, true], "focus");
};

testCases["a block stands in each row of a list, and among the fields an option brings"] = async () => {
	const askedNames = [];
	const { form } = createForm([
		{ name: "ports", kind: "rows", label: "Ports", value: [{}], fields: [{ name: "port", kind: "number", label: "Port" }, { name: "seen", kind: "block", label: "Seen", block: "row" }] },
		{ name: "way", kind: "choice", label: "Way", shows: "radio", options: [{ id: "a", name: "Ay" }, { id: "b", name: "Bee", fields: [{ name: "brought", kind: "block", label: "Brought", address: "/brought" }] }] }
	], { blocks: (fieldData) => (askedNames.push(fieldData.name), el("p", null, fieldData.name)) });
	rowOf(form, "Ports").querySelector("button.button-add").click();
	const broughtRow = blockRows(form).at(-1);
	await seenBy(broughtRow);
	const askedFirst = [...askedNames];
	pickOption(form, "Way", "b");
	await bringIntoView(broughtRow);
	assertEqual([askedFirst, askedNames, blockTexts(form), form.values()], [["seen", "seen"], ["seen", "seen", "brought"], ["seen", "seen", "brought"], { ports: [{ port: null }, { port: null }], way: "b" }], "both places");
};

testCases["the Enter key in an input of a block sends no form around it, and every other input keeps it"] = () => {
	const { form: innerForm } = createForm([{ name: "inner", kind: "string", label: "Inner" }]);
	const { form } = createForm([{ name: "table", kind: "block", label: "Rigs", block: "one" }, { name: "held", kind: "block", label: "Held", block: "two" }, { name: "first", kind: "string", label: "First" }], {
		blocks: (fieldData) => fieldData.block === "one" ? [el("input", { type: "text" }), el("input", { type: "checkbox" }), el("input", { type: "button" })] : innerForm.node
	});
	// a made-up key sends nothing by itself, so the case reads whether the browser would still do its own work
	const isStopped = (inputNode) => {
		const keyEvent = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
		inputNode.dispatchEvent(keyEvent);
		return keyEvent.defaultPrevented;
	};
	assertEqual([...[...blockRows(form)[0].querySelectorAll("input")].map(isStopped), isStopped(inputOf(form, "First")), isStopped(inputOf(innerForm, "Inner"))], [true, true, false, false, false], "stopped");
};

testCases["the focus stays in a block whose retry is pressed, and goes to the new retry where it fails again"] = async () => {
	const pendingReads = [];
	const { form } = createForm([{ name: "late", kind: "block", label: "Late", block: "late" }, { name: "now", kind: "block", label: "Now", block: "now" }, { name: "first", kind: "string", label: "First" }], {
		blocks(fieldData) {
			if (fieldData.block === "now") {
				throw new Error("away");
			}
			return new Promise((resolve, reject) => pendingReads.push({ resolve, reject }));
		}
	});
	const [lateNode, nowNode] = blockRows(form).map((rowNode) => rowNode.querySelector("form-block"));
	const retryOf = (blockNode) => blockNode.querySelector("button.button-retry");
	const pressRetry = (blockNode) => {
		retryOf(blockNode).focus();
		retryOf(blockNode).click();
	};
	const failRead = async () => {
		pendingReads.at(-1).reject(new Error("away"));
		await nextTurn();
	};
	inputOf(form, "First").focus();
	await failRead();
	const unpressed = [document.activeElement === inputOf(form, "First"), lateNode.hasAttribute("tabindex"), nowNode.hasAttribute("tabindex")];
	pressRetry(lateNode);
	const whileRead = [document.activeElement === lateNode, lateNode.getAttribute("tabindex")];
	await failRead();
	const failedAgain = document.activeElement === retryOf(lateNode);
	pressRetry(nowNode);
	const thrownAgain = document.activeElement === retryOf(nowNode);
	pressRetry(lateNode);
	inputOf(form, "First").focus();
	await failRead();
	const movedAway = document.activeElement === inputOf(form, "First");
	pressRetry(lateNode);
	pendingReads.at(-1).resolve(el("p", null, "back"));
	await nextTurn();
	assertEqual([unpressed, whileRead, failedAgain, thrownAgain, movedAway, document.activeElement === lateNode],
		[[true, false, false], [true, "-1"], true, true, true, true], "the focus");
};

testCases["Add sets the focus on the first input of the new row that is of no block, else it stays"] = () => {
	const blocks = () => el("input", { type: "text", class: "inside" });
	const fieldList = [
		{ name: "ports", kind: "rows", label: "Ports", fields: [{ name: "table", kind: "block", label: "Rigs", block: "one" }, { name: "port", kind: "number", label: "Port" }] },
		{ name: "bare", kind: "rows", label: "Bare", fields: [{ name: "table", kind: "block", label: "Rigs", block: "one" }] }
	];
	const addButton = (form, labelText) => rowOf(form, labelText).querySelector("button.button-add");
	const pressAdd = (form, labelText) => {
		addButton(form, labelText).focus();
		addButton(form, labelText).click();
		return document.activeElement;
	};
	const { form } = createForm(fieldList, { blocks });
	const portFocus = pressAdd(form, "Ports"), bareFocus = pressAdd(form, "Bare");
	// a list of a form that a block holds is inside a block as a whole, and still has inputs of its own
	const innerForm = createForm(fieldList, { blocks }).form;
	createForm([{ name: "held", kind: "block", label: "Held", block: "one" }], { blocks: () => innerForm.node });
	const innerFocus = pressAdd(innerForm, "Ports");
	assertEqual([portFocus === rowOf(form, "Port").querySelector("input"), bareFocus === addButton(form, "Bare"), innerFocus === rowOf(innerForm, "Port").querySelector("input")], [true, true, true], "the focus");
};

testCases["a template places a block by its name"] = () => {
	const { form } = createForm([{ name: "gone", kind: "block", block: "one" }, ...TWO_FIELDS], { blocks: () => el("p", null, "a table") }, { id: "placed" });
	assertEqual([...form.node.querySelector("form-layout").children].map((childNode) => childNode.dataset.kind ?? childNode.localName), ["string", "block", "form-commands", "string"], "placed");
};

testCases["a form with a block and no `blocks` is an error"] = () => {
	assertThrows(() => createForm([{ name: "table", kind: "block", block: "one" }]), /the field 'table' is of the kind 'block'.*blocks/, "no option");
};

testCases["in a read-only group a block keeps its own buttons, so its retry asks again"] = async () => {
	let askedCount = 0;
	const { form } = createForm([{ name: "site", kind: "group", label: "Site", readOnly: true, fields: [{ name: "table", kind: "block", label: "Rigs", block: "one" }] }], {
		blocks() {
			if ((askedCount += 1) === 1) {
				throw new Error("away");
			}
			return el("button", { type: "button" }, "open");
		}
	});
	form.node.querySelector("button.button-retry").click();
	await nextTurn();
	assertEqual([askedCount, blockRows(form)[0].querySelector("button").disabled], [2, false], "asked again");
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
