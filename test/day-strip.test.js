// Runs in day-strip.html. A test passes when its function returns, and fails when it throws.

const { blockNode, updateBlock } = await import(`${new URLSearchParams(location.search).get("library") || "../src/mlt261-blocks"}/index.js`);

const testReport = document.getElementById("testReport"), testStage = document.getElementById("testStage");
let failedCount = 0;

function assertEqual(actualValue, expectedValue, checkedMatter) {
	const [actualText, expectedText] = [JSON.stringify(actualValue), JSON.stringify(expectedValue)];
	if (actualText !== expectedText) {
		throw new Error(`${checkedMatter}: expected ${expectedText}, got ${actualText}`);
	}
}

const realNow = Date.now, realTimeout = window.setTimeout;
/** Noon of a day, where the person is. */
const noonTime = new Date(2026, 4, 4, 12).getTime(), atHour = (hourNumber) => new Date(noonTime + (hourNumber - 12) * 3600000).toISOString();
const DAY_ITEMS = [
	{ id: "late", name: "Evening report", at: atHour(18), state: "queued" },
	{ id: "early", name: "Night sync", at: atHour(3), state: "done" },
	{ id: "long", name: "Build", at: atHour(11), until: atHour(13), state: "running" },
	{ id: "bad", name: "Backup", at: atHour(6), state: "failed" }
];
const stripData = (itemList, moreData) => ({ kind: "day-strip", id: "today", label: "Today", from: atHour(0), until: atHour(24), items: itemList, ...moreData });
const itemNode = ({ name: itemName }, itemPath) => Object.assign(document.createElement("button"), { textContent: itemName, onclick: () => pressedPaths.push(itemPath) }), pressedPaths = [];
const drawStrip = (itemList, moreData) => testStage.appendChild(blockNode(stripData(itemList, moreData), "0", { itemNode }));
const marksOf = (drawnNode) => [...drawnNode.querySelectorAll(".strip-mark")], placeOf = ({ style }) => Number.parseFloat(style.insetInlineStart);
const namesIn = (drawnNode, listPath) => [...drawnNode.querySelectorAll(`${listPath} > strip-row > b`)].map((nameNode) => nameNode.textContent);
const headText = (drawnNode) => drawnNode.querySelector("chart-head").textContent;

const testCases = {
	"each thing stands at its time, and now is marked"() {
		const drawnNode = drawStrip(DAY_ITEMS);
		assertEqual(marksOf(drawnNode).map((markNode) => [placeOf(markNode), markNode.dataset.state]), [[12.5, "done"], [25, "failed"], [45.8333, "running"], [75, "queued"]], "from the first to the last");
		assertEqual([Number.parseFloat(marksOf(drawnNode)[2].style.inlineSize), placeOf(drawnNode.querySelector("strip-now"))], [8.3333, 50], "what lasts has its length, and it is noon");
	},

	"the list has what runs and what comes, and what is over folds"() {
		const drawnNode = drawStrip(DAY_ITEMS);
		assertEqual([namesIn(drawnNode, "strip-rows"), namesIn(drawnNode, ".strip-earlier > strip-more")], [["Build", "Evening report"], ["Backup", "Night sync"]], "the last one that was is the first of the fold");
		assertEqual(drawnNode.querySelector(".strip-earlier summary small").textContent, "2", "with its number");
	},

	"what should have begun and still waits is said to be late"() {
		const drawnNode = drawStrip([{ id: "a", name: "Slow", at: atHour(9), state: "queued" }, { id: "b", name: "Next", at: atHour(15), state: "queued" }]);
		assertEqual([namesIn(drawnNode, "strip-rows"), [...drawnNode.querySelectorAll("strip-row")].map((rowNode) => rowNode.classList.contains("overdue")), marksOf(drawnNode).map((markNode) => markNode.classList.contains("overdue"))], [["Slow", "Next"], [true, false], [true, false]], "it stays in the list");
	},

	"things too close to part stand in one mark with their number"() {
		const drawnNode = drawStrip([{ id: "a", name: "One", at: atHour(15), state: "done" }, { id: "b", name: "Two", at: new Date(noonTime + 10860000).toISOString(), state: "failed" }, { id: "c", name: "Three", at: atHour(20), state: "queued" }]);
		assertEqual(marksOf(drawnNode).map((markNode) => [markNode.textContent, markNode.dataset.state]), [["2", "failed"], ["", "queued"]], "the worse one gives the colour");
		assertEqual(/One.*Two/.test(marksOf(drawnNode)[0].getAttribute("aria-label")), true, "and both are named");
	},

	"what lasts does not take the state of a moment beside it, and two that last together share a mark"() {
		const drawnNode = drawStrip([{ id: "a", at: atHour(10.8), state: "check-warning" }, { id: "b", at: atHour(11), until: atHour(14), state: "running" }, { id: "c", at: atHour(11.2), until: atHour(15), state: "running" }]);
		assertEqual(marksOf(drawnNode).map((markNode) => [markNode.textContent, markNode.dataset.state, Number.parseFloat(markNode.style.inlineSize) || 0]), [["", "check-warning", 0], ["2", "running", 16.6667]], "two marks");
	},

	"on a phone two marks an hour apart do not cover each other, and a waiting name starts where the others do"() {
		testStage.style.width = "340px";
		const drawnNode = drawStrip([{ id: "a", name: "Late", at: atHour(9), state: "queued" }, { id: "b", name: "One", at: atHour(15), state: "queued" }, { id: "c", name: "Two", at: new Date(noonTime + 14430000).toISOString(), state: "queued" }]);
		const [firstBox, secondBox] = marksOf(drawnNode).slice(1).map((markNode) => markNode.getBoundingClientRect()), nameStarts = [...drawnNode.querySelectorAll("strip-row > b")].map((nameNode) => Math.round(nameNode.getBoundingClientRect().left));
		testStage.style.width = "";
		assertEqual([Math.max(0, Math.round(10 * (firstBox.right - secondBox.left)) / 10), new Set(nameStarts).size], [0, 1], `each with its room, a mark is ${firstBox.width} wide`);
	},

	"the top says what a person points at"() {
		const drawnNode = drawStrip(DAY_ITEMS), wholeText = headText(drawnNode);
		marksOf(drawnNode)[1].dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }));
		assertEqual(/Backup/.test(headText(drawnNode)), true, "the second one");
		marksOf(drawnNode)[1].dispatchEvent(new PointerEvent("pointerleave", { pointerType: "mouse" }));
		assertEqual(headText(drawnNode), wholeText, "and the day again");
	},

	"a press on a mark or a row runs the first command, and without one it goes to the row"() {
		const drawnNode = drawStrip([{ ...DAY_ITEMS[0], menu: [{ name: "Open" }] }, DAY_ITEMS[1]]);
		pressedPaths.length = 0;
		marksOf(drawnNode)[1].click();
		drawnNode.querySelector("strip-row.has-press > b").click();
		assertEqual(pressedPaths, ["0/late/0", "0/late/0"], "by its path");
		marksOf(drawnNode)[0].click();
		assertEqual([drawnNode.querySelector(".strip-earlier").open, document.activeElement.querySelector("b")?.textContent], [true, "Night sync"], "the fold opens");
	},

	"what lies outside of the time has no mark, and what goes over its end is cut"() {
		const drawnNode = drawStrip([{ id: "a", at: atHour(-5), until: atHour(6), state: "done" }, { id: "b", at: atHour(30), state: "queued" }]);
		assertEqual([marksOf(drawnNode).map((markNode) => [placeOf(markNode), Number.parseFloat(markNode.style.inlineSize)]), drawnNode.querySelectorAll("strip-row").length], [[[0, 25]], 1], "one of two");
	},

	"now moves on by itself, and what is over goes to its fold"() {
		const heardTimers = [], drawnTimers = (timerCall, timerDelay) => heardTimers.push([timerCall, timerDelay]);
		window.setTimeout = drawnTimers;
		const drawnNode = drawStrip([{ id: "a", name: "Soon", at: new Date(noonTime + 30000).toISOString() }, DAY_ITEMS[0]]), markNode = marksOf(drawnNode)[0];
		markNode.focus();
		Date.now = () => noonTime + 60000;
		heardTimers.at(-1)[0]();
		assertEqual([heardTimers[0][1], heardTimers.length, namesIn(drawnNode, "strip-rows"), marksOf(drawnNode)[0] === markNode, document.activeElement === markNode], [60000, 2, ["Evening report"], true, true], "a minute later, with the focus where it was");
		drawnNode.remove();
		heardTimers.at(-1)[0]();
		assertEqual(heardTimers.length, 2, "no clock runs for a strip that is gone");
	},

	"newer data keeps the marks, the focus and the open fold"() {
		const drawnNode = drawStrip(DAY_ITEMS), markNode = marksOf(drawnNode)[3];
		drawnNode.querySelector(".strip-earlier").open = true;
		markNode.focus();
		updateBlock(drawnNode, stripData(DAY_ITEMS.map((itemData) => itemData.id === "late" ? { ...itemData, state: "failed" } : itemData)), "0", { itemNode });
		assertEqual([marksOf(drawnNode)[3] === markNode, markNode.dataset.state, document.activeElement === markNode, drawnNode.querySelector(".strip-earlier").open], [true, "failed", true, true], "in place");
	},

	"more of what comes folds under its number"() {
		const drawnNode = drawStrip(Array.from({ length: 9 }, (emptySlot, itemIndex) => ({ id: `i${itemIndex}`, at: atHour(13 + itemIndex), state: "queued" })));
		assertEqual([namesIn(drawnNode, "strip-rows").length, namesIn(drawnNode, ".strip-later > strip-more").length], [6, 3], "six and three");
	},

	"with nothing planned it says so, and with no time given it is today"() {
		const drawnNode = drawStrip([], { from: undefined, until: undefined });
		assertEqual([drawnNode.querySelectorAll("strip-body panel-state.panel-empty").length, placeOf(drawnNode.querySelector("strip-now"))], [1, 50], "noon of today");
	},

	"wrong data says so in its place"() {
		assertEqual([[[{ id: "a", at: "soon" }]], [[], { until: atHour(-1) }], [[], { until: atHour(24 * 9) }]].map((givenParts) => drawStrip(...givenParts).querySelectorAll("strip-body > [role=alert]").length), [1, 1, 1], "no moment, an end before the start, and more than a week");
	}
};
for (const [caseName, runCase] of Object.entries(testCases)) {
	const reportNode = testReport.appendChild(document.createElement("li"));
	Date.now = () => noonTime;
	try {
		await runCase();
		reportNode.textContent = `PASS ${caseName}`;
	} catch (caseError) {
		failedCount += 1;
		reportNode.textContent = `FAIL ${caseName}: ${caseError.message}`;
	}
	[Date.now, window.setTimeout] = [realNow, realTimeout];
	testStage.replaceChildren();
}
document.title = `${failedCount === 0 ? "PASS" : "FAIL"} mlt261 day strip tests`;
document.documentElement.dataset.testResult = failedCount === 0 ? "pass" : "fail";
