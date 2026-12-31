// Runs in item-list.html. A test passes when its function returns, and fails when it throws.

/** `?library=<folder>` runs the cases on another copy. */
const mlt = await import(`${new URLSearchParams(location.search).get("library") || "../src/mlt261"}/index.js`);

const { el } = mlt, testReport = document.getElementById("testReport"), testStage = document.getElementById("testStage");
let failedCount = 0;

function assertEqual(actualValue, expectedValue, checkedMatter) {
	const [actualText, expectedText] = [JSON.stringify(actualValue), JSON.stringify(expectedValue)];
	if (actualText !== expectedText) {
		throw new Error(`${checkedMatter}: expected ${expectedText}, got ${actualText}`);
	}
}

const nextTurn = () => new Promise((resolve) => setTimeout(resolve));
const WORK_ITEMS = [
	{ id: "a", name: "Hall lamp", lines: ["Ada"], command: "open", argument: "lamp-a" },
	{ id: "b", name: "Yard lamp", command: "open", argument: "lamp-b" },
	{ id: "c", name: "Gate lamp", command: "open", argument: "lamp-c" },
	{ id: "d", name: "Attic lamp", command: "open", argument: "lamp-d" }
];
/** A list whose moves are kept, and settled where the case says so. */
const drawList = (listTools = {}) => {
	const askedMoves = [], hostNode = testStage.appendChild(el("div")), itemList = new mlt.ItemList(hostNode, {
		label: "Open work", moveItem: ({ id: itemId }, beforeId) => new Promise((resolve, reject) => askedMoves.push({ itemId, beforeId, resolve, reject })), ...listTools
	});
	itemList.show(WORK_ITEMS);
	return { askedMoves, hostNode, itemList };
};
const rowOf = (hostNode, itemId) => hostNode.querySelector(`item-row[data-item="${itemId}"]:not([inert])`);
const shownOrder = (hostNode) => [...hostNode.querySelectorAll("item-row:not([inert])")].map((rowNode) => rowNode.dataset.item).join("");
const movesIn = (askedMoves) => askedMoves.map(({ itemId, beforeId }) => [itemId, beforeId]);
const pressKey = (keyName, keyData = {}) => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: keyName, bubbles: true, cancelable: true, ...keyData }));
const pickItem = (hostNode, itemId) => rowOf(hostNode, itemId).querySelector(".row-pick > input").click();
/** Presses the handle of one row and holds the pointer over the middle of another. */
const dragOver = (hostNode, itemId, targetId) => {
	rowOf(hostNode, itemId).querySelector("drag-handle").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, button: 0 }));
	rowOf(hostNode, targetId).scrollIntoView({ block: "center" });
	const targetBox = rowOf(hostNode, targetId).getBoundingClientRect();
	window.dispatchEvent(new PointerEvent("pointermove", { clientX: targetBox.left + targetBox.width / 2, clientY: targetBox.top + targetBox.height / 2 }));
};

const testCases = {
	async "a thing that is only read stands as a row of the list, of the finds and of the tree"() {
		const readRow = { id: "e", name: "Old lamp" }, { itemList, hostNode } = drawList(), findNode = el("search-field", null, el("input")), foundNode = el("index-list"), treeNode = el("tree-list");
		testStage.append(findNode, foundNode, treeNode);
		itemList.show([WORK_ITEMS[0], readRow]);
		new mlt.TreeList(treeNode, { label: "House" }).show([WORK_ITEMS[0], readRow]);
		new mlt.FindBox(findNode, foundNode, { label: "Find", groups: [{ id: "lamps", name: "Lamps", find: () => [WORK_ITEMS[0], readRow] }] });
		findNode.firstChild.value = "lamp";
		findNode.firstChild.dispatchEvent(new Event("input", { bubbles: true }));
		for (let turnCount = 0; turnCount < 60 && foundNode.querySelectorAll(".tile").length < 2; turnCount += 1) { await new Promise((resolve) => setTimeout(resolve, 20)); }
		assertEqual([hostNode, treeNode, foundNode].map((listNode) => [...listNode.querySelectorAll(".tile")].map((rowNode) => rowNode.localName)), [["button", "div"], ["button", "div"], ["button", "div"]], "the rows");
		[hostNode, findNode, foundNode, treeNode].forEach((madeNode) => madeNode.remove());
	},

	"a row is the one box of an item, and has only what the application asked for"() {
		const { hostNode } = drawList({ moveItem: null }), tileNode = rowOf(hostNode, "a").querySelector(".tile");
		assertEqual([hostNode.firstElementChild.localName, hostNode.firstElementChild.getAttribute("aria-label"), shownOrder(hostNode)], ["item-list", "Open work", "abcd"], "the list in the order given");
		assertEqual([tileNode.getAttribute("mlt-click"), tileNode.dataset.arg, tileNode.textContent], ["open", "lamp-a", "Hall lampAda"], "a press opens it");
		assertEqual(hostNode.querySelectorAll("input, drag-handle, item-bar, .pick-all").length, 0, "nothing to choose, nothing to move");
	},

	"rows are chosen one by one or all, and one command gets them in the order they stand"() {
		const takenIds = [], { hostNode, itemList } = drawList({ actNodes: (pickedItems) => [el("button", { type: "button", class: "act-close", onClick: () => takenIds.push(pickedItems.map(({ id: itemId }) => itemId).join("")) }, "Close")] });
		const barNode = hostNode.querySelector("picked-bar"), allBox = hostNode.querySelector(".pick-all > input");
		assertEqual([barNode.checkVisibility(), rowOf(hostNode, "a").querySelector(".row-pick > input").getAttribute("aria-label")], [false, "Hall lamp"], "none is chosen, and a box has the name of its item");
		pickItem(hostNode, "c");
		pickItem(hostNode, "a");
		assertEqual([barNode.checkVisibility(), barNode.querySelector("picked-count").textContent, rowOf(hostNode, "a").classList.contains("picked"), allBox.indeterminate], [true, "2", true, true], "two are chosen");
		barNode.querySelector(".act-close").click();
		allBox.click();
		barNode.querySelector(".act-close").click();
		assertEqual(takenIds, ["ac", "abcd"], "what the command gets");
		itemList.show(WORK_ITEMS.slice(1));
		assertEqual([itemList.pickedItems.map(({ id: itemId }) => itemId).join(""), allBox.checked], ["bcd", true], "one that is gone is chosen no more");
		itemList.show(WORK_ITEMS);
		assertEqual([itemList.pickedItems.map(({ id: itemId }) => itemId).join(""), allBox.indeterminate], ["bcd", true], "nor when it comes back");
		barNode.querySelector(".act-close").focus();
		itemList.unpick();
		assertEqual(document.activeElement === allBox, true, "the bar goes, and the box for all has the focus");
		pickItem(hostNode, "a");
		barNode.querySelector(".button-clear").click();
		assertEqual([itemList.pickedItems.length, barNode.checkVisibility(), hostNode.querySelectorAll("input:checked").length], [0, false, 0], "none again");
	},

	async "a button moves a row by one, at once, and the ends say that it goes no further"() {
		const { askedMoves, hostNode } = drawList(), buttonOf = (itemId, wayName) => rowOf(hostNode, itemId).querySelector(`.button-move-${wayName}`);
		assertEqual([["a", "earlier"], ["a", "later"], ["d", "earlier"], ["d", "later"]].map(([itemId, wayName]) => buttonOf(itemId, wayName).getAttribute("aria-disabled")), ["true", null, null, "true"], "the ends");
		buttonOf("a", "earlier").click();
		buttonOf("c", "earlier").focus();
		buttonOf("c", "earlier").click();
		assertEqual([shownOrder(hostNode), movesIn(askedMoves), rowOf(hostNode, "c").getAttribute("aria-busy")], ["acbd", [["c", "b"]], "true"], "there before the answer, and the first one was not moved");
		assertEqual([document.activeElement === buttonOf("c", "earlier"), hostNode.querySelector("item-place").textContent, hostNode.querySelector("item-place").getAttribute("role")], [true, "2 / 4", "status"], "the focus goes along, and a reader hears the place");
		askedMoves[0].resolve();
		await nextTurn();
		assertEqual([shownOrder(hostNode), rowOf(hostNode, "c").hasAttribute("aria-busy")], ["acbd", false], "it stays");
	},

	async "keys pressed one after another move a row as many places, and the service gets the last place"() {
		const { askedMoves, hostNode } = drawList();
		rowOf(hostNode, "a").querySelector(".tile").focus();
		pressKey("ArrowDown");
		assertEqual(askedMoves.length, 0, "an arrow alone moves nothing");
		["ArrowDown", "ArrowDown", "ArrowDown", "ArrowDown"].forEach((keyName) => pressKey(keyName, { shiftKey: true }));
		assertEqual([shownOrder(hostNode), movesIn(askedMoves), document.activeElement.dataset.arg], ["bcda", [["a", "c"]], "lamp-a"], "to the end, with the focus, and one question on its way");
		askedMoves[0].resolve();
		await nextTurn();
		assertEqual([movesIn(askedMoves).slice(1), shownOrder(hostNode)], [[["a", null]], "bcda"], "then the place it has now");
		askedMoves[1].resolve();
		await nextTurn();
		assertEqual([askedMoves.length, rowOf(hostNode, "a").hasAttribute("aria-busy")], [2, false], "no more is asked");
		pressKey("Home", { shiftKey: true });
		assertEqual([shownOrder(hostNode), movesIn(askedMoves).at(-1)], ["abcd", ["a", "b"]], "to the first place");
	},

	async "a refused move puts the row back with the reason, news of the others do not, and one given up says nothing"() {
		const { askedMoves, hostNode, itemList } = drawList();
		rowOf(hostNode, "d").querySelector(".tile").focus();
		pressKey("Home", { shiftKey: true });
		itemList.show([...WORK_ITEMS, { id: "e", name: "Cellar lamp" }]);
		assertEqual(shownOrder(hostNode), "dabce", "a new one comes, and the moved one stays where it goes");
		askedMoves[0].reject(new Error("The hall comes first"));
		await nextTurn();
		const refusalNode = rowOf(hostNode, "d").querySelector("item-refusal");
		assertEqual([shownOrder(hostNode), refusalNode.textContent, refusalNode.getAttribute("role"), rowOf(hostNode, "d").contains(document.activeElement)], ["abcde", "The hall comes first", "alert", true], "back, with the reason and the focus");
		pressKey("ArrowUp", { shiftKey: true });
		assertEqual([shownOrder(hostNode), hostNode.querySelector("item-refusal")], ["abdce", null], "the next try takes the reason away");
		askedMoves[1].resolve(false);
		await nextTurn();
		assertEqual([shownOrder(hostNode), hostNode.querySelector("item-refusal")], ["abcde", null], "given up");
	},

	async "two rows move at once, and the answer to one leaves the other where it goes"() {
		const { askedMoves, hostNode } = drawList();
		rowOf(hostNode, "a").querySelector(".button-move-later").click();
		rowOf(hostNode, "d").querySelector(".button-move-earlier").click();
		assertEqual([shownOrder(hostNode), movesIn(askedMoves)], ["badc", [["a", "c"], ["d", "c"]]], "both");
		askedMoves[1].reject(new Error("Not now"));
		await nextTurn();
		assertEqual(shownOrder(hostNode), "bacd", "one came back");
		askedMoves[0].resolve();
		await nextTurn();
		assertEqual(shownOrder(hostNode), "bacd", "the other stays");
	},

	"a row that is dragged takes the place of the one it is let go on, both ways, and Escape gives it up"() {
		const { askedMoves, hostNode } = drawList();
		dragOver(hostNode, "a", "c");
		assertEqual([rowOf(hostNode, "a").classList.contains("dragged"), rowOf(hostNode, "c").classList.contains("drop-after")], [true, true], "it is seen where it goes");
		window.dispatchEvent(new PointerEvent("pointerup"));
		dragOver(hostNode, "d", "b");
		window.dispatchEvent(new PointerEvent("pointerup"));
		assertEqual([shownOrder(hostNode), movesIn(askedMoves)], ["dbca", [["a", "d"], ["d", "b"]]], "down, then up");
		dragOver(hostNode, "b", "a");
		window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
		assertEqual([askedMoves.length, hostNode.querySelectorAll(".dragged, .drop-after, .drop-before").length], [2, 0], "given up");
		assertEqual(getComputedStyle(hostNode.querySelector("drag-handle")).touchAction, "none", "a finger on the handle drags, and does not scroll");
	},

	"on a phone nothing goes over the side, a long name is whole, and all is large enough for a finger"() {
		const { hostNode, itemList } = drawList({ actNodes: () => [], menuNode: () => mlt.buttonNode("menu", null) });
		hostNode.style.inlineSize = "320px";
		itemList.show([{ id: "a", name: `Lamp ${"w".repeat(60)}`, command: "open" }, ...WORK_ITEMS.slice(1)]);
		assertEqual([hostNode.scrollWidth <= 320, [...hostNode.querySelectorAll("item-row *")].every((partNode) => partNode.getBoundingClientRect().right <= hostNode.getBoundingClientRect().right + 1)], [true, true], "inside");
		assertEqual([...rowOf(hostNode, "b").querySelectorAll(".row-pick, item-bar > *")].map((partNode) => { const { width: partWidth, height: partHeight } = partNode.getBoundingClientRect(); return Math.min(partWidth, partHeight) >= 24; }), [true, true, true, true, true], "the box, the menu, two buttons and the handle");
		hostNode.style.inlineSize = "27em";
		assertEqual([rowOf(hostNode, "c").querySelector(".tile").offsetWidth > 240, rowOf(hostNode, "c").querySelector("item-bar").offsetTop > rowOf(hostNode, "c").querySelector(".tile").offsetTop + 24], [true, true], "the name has the width, and the buttons stand below it");
	},

	"the pictures of the two buttons point up and down, as the rows go"() {
		const { hostNode } = drawList();
		assertEqual(["earlier", "later"].map((wayName) => getComputedStyle(rowOf(hostNode, "b").querySelector(`.button-move-${wayName}`), "::before").rotate), ["90deg", "90deg"], "the arrows back and on, turned");
	},

	"a script in a name is text, and 200 rows have no listener each"() {
		const { hostNode, itemList } = drawList(), { addEventListener } = EventTarget.prototype, heardNodes = [];
		EventTarget.prototype.addEventListener = function (...listenWords) { this instanceof Element && heardNodes.push(this); return addEventListener.apply(this, listenWords); };
		try {
			itemList.show(Array.from({ length: 200 }, (emptySlot, itemIndex) => ({ id: `n${itemIndex}`, name: "<img src=x onerror=alert(1)>", command: "open" })));
		} finally {
			EventTarget.prototype.addEventListener = addEventListener;
		}
		assertEqual([hostNode.querySelectorAll("item-row:not([inert])").length, hostNode.querySelectorAll("img").length, heardNodes.length], [200, 0, 0], "drawn");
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

document.title = `${failedCount ? `FAIL ${failedCount} of` : "PASS"} ${testReport.childElementCount} item-list tests`;
document.documentElement.dataset.testResult = failedCount ? "fail" : "pass";
