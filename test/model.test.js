// Runs in model.html. A test passes when its function returns, and fails when it throws.

import { syncList } from "../src/mlt261/index.js";

const { Model } = await import(
	`${new URLSearchParams(location.search).get("library") || "../src/mpa261"}/mpa.js`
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

function assertThrows(calledBody, messagePattern, checkedMatter) {
	let thrownError = null;
	try {
		calledBody();
	} catch (caughtError) {
		thrownError = caughtError;
	}
	assertEqual(messagePattern.test(String(thrownError?.message)), true, `${checkedMatter}, thrown: ${thrownError?.message}`);
}

/** A model with two sessions, and the changes it told of, each as plain data. */
async function createModel() {
	const model = new Model();
	model.fill("sessions", [{ id: "a", name: "One", tags: ["x"] }, { id: "b", name: "Two", tags: [] }]);
	await null;
	const toldChanges = [];
	model.addEventListener("change", ({ detail }) => toldChanges.push(Object.fromEntries([...detail].map(([collectionName, changedKeys]) => [collectionName, [...changedKeys].sort()]))));
	return { model, toldChanges };
}

/** A list of rows with a text field each. `counts` tells how often a row was built and updated. */
function createList(listOptions = {}) {
	const listNode = document.createElement("div");
	testStage.append(listNode);
	const counts = { built: [], updated: [] };
	const rowOptions = {
		build(record) {
			counts.built.push(record.id);
			const rowNode = document.createElement("p");
			rowNode.append(document.createElement("b"), document.createElement("input"));
			rowNode.firstChild.textContent = record.name;
			return rowNode;
		},
		update(rowNode, record) {
			counts.updated.push(record.id);
			rowNode.firstChild.textContent = record.name;
		},
		...listOptions
	};
	return {
		listNode,
		counts,
		draw: (itemList) => syncList(listNode, itemList, rowOptions),
		names: () => [...listNode.querySelectorAll("b")].map((nameNode) => nameNode.textContent).join(" ")
	};
}

const [ONE, TWO, THREE] = ["One", "Two", "Three"].map((name, index) => Object.freeze({ id: "abc"[index], name }));

const testCases = {
	async "model: put merges fields, and the other records stay the same objects"() {
		const { model, toldChanges } = await createModel();
		const [oldFirst, oldSecond] = model.all("sessions");
		model.put("sessions", { id: "a", state: "running" });
		await null;
		assertEqual(model.get("sessions", "a"), { id: "a", name: "One", tags: ["x"], state: "running" }, "merged");
		assertEqual([model.get("sessions", "a") === oldFirst, model.get("sessions", "b") === oldSecond], [false, true], "same objects");
		assertEqual(oldFirst, { id: "a", name: "One", tags: ["x"] }, "the record before");
		assertEqual(toldChanges, [{ sessions: ["a"] }], "told");
	},

	async "model: the changes of one turn come in one event"() {
		const { model, toldChanges } = await createModel();
		model.put("sessions", { id: "a", state: "running" });
		model.put("people", { id: 7, name: "Seven" });
		model.drop("sessions", "b");
		assertEqual(toldChanges, [], "told within the turn");
		await null;
		assertEqual(toldChanges, [{ sessions: ["a", "b"], people: ["7"] }], "told");
		assertEqual([model.get("people", 7)?.name, model.get("people", "7")?.name], ["Seven", "Seven"], "a number as a key");
	},

	async "model: the same data again tells nothing"() {
		const { model, toldChanges } = await createModel();
		const oldRecords = model.all("sessions");
		model.put("sessions", { tags: ["x"], name: "One", id: "a" });
		model.fill("sessions", [{ id: "a", tags: ["x"], name: "One" }, { id: "b", name: "Two", tags: [] }]);
		model.drop("sessions", "none");
		await null;
		assertEqual(toldChanges, [], "told");
		assertEqual(model.all("sessions").every((record, index) => record === oldRecords[index]), true, "same objects");
	},

	async "model: fill tells what came, went, changed and moved"() {
		const { model, toldChanges } = await createModel();
		model.fill("sessions", [{ id: "a", name: "One", tags: ["x", "y"] }, { id: "c", name: "Three" }]);
		await null;
		model.fill("sessions", [{ id: "c", name: "Three" }, { id: "a", name: "One", tags: ["x", "y"] }]);
		await null;
		assertEqual(toldChanges, [{ sessions: ["a", "b", "c"] }, { sessions: ["a", "c"] }], "told");
		assertEqual(model.all("sessions").map((record) => record.id), ["c", "a"], "order");
	},

	async "model: load replaces everything, a collection it does not name too"() {
		const { model } = await createModel();
		model.put("people", { id: "p" });
		model.load({ sessions: [{ id: "c" }] });
		assertEqual([model.all("sessions"), model.all("people")], [[{ id: "c" }], []], "records");
	},

	async "model: a record cannot be changed in place, and needs its key"() {
		const { model } = await createModel();
		assertThrows(() => { model.get("sessions", "a").name = "Other"; }, /read ?only/, "a write into a record");
		assertThrows(() => { model.fill("people", [{ id: "p", name: "P" }]); model.get("people", "p").name = "Q"; }, /read ?only/, "a write into a filled record");
		assertThrows(() => { model.put("people", { id: "p", name: "R" }); model.get("people", "p").name = "Q"; }, /read ?only/, "a write into a merged record");
		assertThrows(() => model.put("sessions", { name: "No key" }), /'sessions' has no 'id'/, "no key");
		const otherModel = new Model({ keyFields: { people: "address" } });
		otherModel.put("people", { address: "a@example.org" });
		assertEqual(otherModel.get("people", "a@example.org") !== null, true, "another key field");
	},

	"list: only the changed row is touched"() {
		const { draw, counts, listNode, names } = createList();
		draw([ONE, TWO, THREE]);
		const oldNodes = [...listNode.children];
		counts.built.length = 0;
		const observer = new MutationObserver(() => {});
		observer.observe(listNode, { childList: true, subtree: true, characterData: true, attributes: true });
		draw([ONE, { ...TWO, name: "Second" }, THREE]);
		const touchedNodes = new Set(observer.takeRecords().map((mutation) => mutation.target));
		assertEqual([...touchedNodes].every((node) => oldNodes[1].contains(node)), true, "only the second row is touched");
		assertEqual([counts.built, counts.updated, names()], [[], ["b"], "One Second Three"], "built, updated, shown");
		assertEqual([...listNode.children].every((node, index) => node === oldNodes[index]), true, "same elements");
	},

	"list: focus, selection, scroll and typed text stay when a row changes and others come and go"() {
		const { draw, listNode, names } = createList();
		draw([ONE, TWO, THREE]);
		const inputNode = listNode.children[1].querySelector("input");
		inputNode.value = "half a sen";
		inputNode.focus();
		inputNode.setSelectionRange(2, 5);
		let focusLost = 0;
		inputNode.addEventListener("blur", () => { focusLost += 1; });
		draw([{ id: "n", name: "New" }, { ...TWO, name: "Second" }, { id: "m", name: "More" }]);
		assertEqual(names(), "New Second More", "shown");
		assertEqual([document.activeElement === inputNode, inputNode.value, inputNode.selectionStart, inputNode.selectionEnd, focusLost], [true, "half a sen", 2, 5, 0], "the field");
	},

	"list: a row that moves keeps focus and selection, with moveBefore and without"() {
		for (const hasMove of [true, false]) {
			const { draw, listNode, names } = createList();
			if (!hasMove) {
				listNode.moveBefore = undefined;
			}
			draw([ONE, TWO, THREE]);
			const inputNode = listNode.children[2].querySelector("input");
			inputNode.value = "text";
			inputNode.focus();
			inputNode.setSelectionRange(1, 3);
			draw([THREE, ONE, TWO]);
			assertEqual(names(), "Three One Two", `shown, moveBefore ${hasMove}`);
			assertEqual([document.activeElement === inputNode, inputNode.selectionStart, inputNode.selectionEnd], [true, 1, 3], `the field, moveBefore ${hasMove}`);
		}
	},

	"list: a row built again takes the focus back at the same place"() {
		const { draw, listNode, counts } = createList({ update: null });
		draw([ONE, TWO]);
		listNode.children[1].querySelector("input").focus();
		draw([ONE, { ...TWO, name: "Second" }]);
		assertEqual(counts.built, ["a", "b", "b"], "built");
		assertEqual(document.activeElement === listNode.children[1].querySelector("input"), true, "focus");
	},

	"list: a child of someone else stays, and one key twice is refused"() {
		const { draw, listNode, names } = createList();
		const headNode = document.createElement("h2");
		listNode.append(headNode);
		draw([ONE, TWO]);
		draw([TWO]);
		assertEqual([headNode.parentNode === listNode, listNode.firstElementChild === headNode, names()], [true, true, "Two"], "the other child");
		assertThrows(() => draw([ONE, TWO, { ...ONE }]), /two rows of one list have the key 'a'/, "one key twice");
		assertEqual(names(), "Two", "the list after the refusal");
	},

	async "model and list: a pushed change of one record redraws one row"() {
		const { model } = await createModel();
		const { draw, counts, names } = createList();
		model.addEventListener("change", () => draw(model.all("sessions")));
		draw(model.all("sessions"));
		model.put("sessions", { id: "b", name: "Second" });
		await null;
		assertEqual([counts.built, counts.updated, names()], [["a", "b"], ["b"], "One Second"], "built, updated, shown");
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
document.title = `${failedCount === 0 ? "PASS" : "FAIL"} mpa261 model tests`;
document.documentElement.dataset.testResult = failedCount === 0 ? "pass" : "fail";
