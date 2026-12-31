// Runs in sync-list.html. A test passes when its function returns, and fails when it throws.

const { syncList } = await import(
	`${new URLSearchParams(location.search).get("library") || "../src/mlt261"}/index.js`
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

	"list: a row that was drawn in another language is drawn again, and is not lit as a change"() {
		const fieldList = createList(), plainList = createList({ update: null, stamp: ({ name }) => name }), classWatch = new MutationObserver(() => {});
		// a row that nothing moves has the class for a moment only
		const countLit = () => classWatch.takeRecords().filter(({ oldValue: oldClass }) => oldClass === "ui-row-light").length;
		[fieldList, plainList].forEach(({ listNode }) => classWatch.observe(listNode, { subtree: true, attributeFilter: ["class"], attributeOldValue: true }));
		const drawBoth = (itemList) => [fieldList, plainList].forEach(({ draw, counts }) => { counts.built.length = counts.updated.length = 0; draw(itemList); });
		drawBoth([ONE, TWO]);
		try {
			document.documentElement.lang = "de";
			drawBoth([ONE, TWO]);
			assertEqual([fieldList.counts, plainList.counts, countLit()], [{ built: [], updated: ["a", "b"] }, { built: ["a", "b"], updated: [] }, 0], "in the new language");
			drawBoth([ONE, { ...TWO, name: "Second" }]);
			assertEqual([fieldList.counts, plainList.counts, countLit()], [{ built: [], updated: ["b"] }, { built: ["b"], updated: [] }, 2], "a change of a name in the same language");
		} finally {
			document.documentElement.lang = "en";
		}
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

	"list: while the page is out of sight nothing that left stays, and what is on its way out goes with the sight"() {
		const styleNode = document.createElement("style");
		styleNode.textContent = "@keyframes test-out { to { opacity: 0; } } .ui-row-out { animation: test-out 1s; }";
		testStage.append(styleNode);
		let isHidden = false;
		Object.defineProperty(document, "hidden", { configurable: true, get: () => isHidden });
		try {
			const { draw, listNode } = createList();
			draw([ONE, TWO, THREE]);
			draw([ONE, TWO]);
			assertEqual(listNode.children.length, 3, "rows in sight, one on its way out");
			isHidden = true;
			document.dispatchEvent(new Event("visibilitychange"));
			assertEqual(listNode.children.length, 2, "rows once the page is out of sight");
			draw([ONE]);
			assertEqual(listNode.children.length, 1, "rows after a change out of sight");
		} finally {
			delete document.hidden;
		}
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
document.title = `${failedCount === 0 ? "PASS" : "FAIL"} mlt261 list tests`;
document.documentElement.dataset.testResult = failedCount === 0 ? "pass" : "fail";
