// Runs in state-bands.html. A test passes when its function returns, and fails when it throws.

const { blockNode, updateBlock } = await import(`${new URLSearchParams(location.search).get("library") || "../src/mlt261-blocks"}/index.js`);

const testReport = document.getElementById("testReport"), testStage = document.getElementById("testStage");
let failedCount = 0;

function assertEqual(actualValue, expectedValue, checkedMatter) {
	const [actualText, expectedText] = [JSON.stringify(actualValue), JSON.stringify(expectedValue)];
	if (actualText !== expectedText) {
		throw new Error(`${checkedMatter}: expected ${expectedText}, got ${actualText}`);
	}
}

const hourMoment = (hourNumber, clockRest = "00:00") => `2026-05-04T${String(hourNumber).padStart(2, "0")}:${clockRest}Z`;
/** Ten hours, all of them over. */
const TEN_HOURS = { eachLasts: "hour", moments: Array.from({ length: 10 }, (emptySlot, hourNumber) => hourMoment(hourNumber)), countedAt: hourMoment(10) };
const bandsData = (itemList, moreData) => ({ kind: "state-bands", id: "hosts", label: "Hosts", ...TEN_HOURS, items: itemList, ...moreData });
const drawBands = (itemList, moreData) => testStage.appendChild(blockNode(bandsData(itemList, moreData), "0", {}));
const SHORT_FAILURE = [{ at: hourMoment(0), state: "check-well" }, { at: hourMoment(5, "10:00"), state: "check-failed" }, { at: hourMoment(5, "12:00"), state: "check-well" }];
const spansOf = (drawnNode, rowIndex = 0) => [...drawnNode.querySelectorAll("band-row")[rowIndex].querySelectorAll("band-line > i")].map(({ dataset, style }) => [dataset.state, Number.parseFloat(style.insetInlineStart), Number.parseFloat(style.inlineSize)]);
const saidStates = (drawnNode) => [...drawnNode.querySelectorAll("band-row > .state")].map(({ dataset }) => dataset.state);
const pointAt = (drawnNode, placePart, eventName = "pointermove", placePath = "band-line") => {
	const placeNode = drawnNode.querySelector(placePath), { left: leftEdge, width: placeWidth } = placeNode.getBoundingClientRect();
	placeNode.dispatchEvent(new PointerEvent(eventName, { bubbles: true, pointerType: "mouse", pointerId: 1, clientX: leftEdge + placePart * placeWidth }));
};
const pressKey = (drawnNode, keyName) => drawnNode.querySelector("band-rows").dispatchEvent(new KeyboardEvent("keydown", { key: keyName, bubbles: true, cancelable: true }));
const headText = (drawnNode) => drawnNode.querySelector("chart-head").textContent;

const testCases = {
	"a state holds until the next change, and the row says the one of now"() {
		const drawnNode = drawBands([{ id: "a", name: "Host a", changes: [{ at: hourMoment(6), state: "running" }, { at: hourMoment(0), state: "running" }, { at: hourMoment(5), state: "failed" }] }]);
		assertEqual(drawnNode.querySelector("[role=alert]")?.textContent, undefined, "no error");
		assertEqual([spansOf(drawnNode), saidStates(drawnNode), drawnNode.querySelector("band-row > b").textContent], [[["running", 0, 50], ["failed", 50, 10], ["running", 60, 40]], ["running"], "Host a"], "in any order they were sent");
	},

	"what nobody knows is a gap, before the first change, under no state, and after the count"() {
		const drawnNode = drawBands([{ id: "a", changes: [{ at: hourMoment(2), state: "done" }, { at: hourMoment(4), state: null }, { at: hourMoment(6), state: "failed" }] }], { countedAt: hourMoment(8) });
		assertEqual([spansOf(drawnNode), drawnNode.querySelector("band-row > b").textContent], [[["done", 20, 20], ["failed", 60, 20]], "a"], "three gaps, and the ID in place of a name");
		assertEqual([saidStates(drawBands([{ id: "b", changes: [] }])), spansOf(testStage.lastElementChild)], [["check-unknown"], []], "nothing was ever known");
	},

	"a change before the time shown counts from its start"() {
		assertEqual(spansOf(drawBands([{ id: "a", changes: [{ at: "2026-05-01T00:00:00Z", state: "running" }, { at: "2026-05-09T00:00:00Z", state: "failed" }] }])), [["running", 0, 100]], "one state all the time");
	},

	"a day begins where the person is"() {
		const drawnNode = drawBands([{ id: "a", changes: [{ at: new Date(2026, 4, 2, 12).toISOString(), state: "running" }] }], { eachLasts: "day", moments: ["2026-05-01", "2026-05-02"], countedAt: "2026-06-01T00:00:00Z" });
		assertEqual(spansOf(drawnNode), [["running", 75, 25]], "from noon of the second of two days");
	},

	"a pointed bucket says the worst state it held, so a short failure is not hidden"() {
		const drawnNode = drawBands([{ id: "a", changes: SHORT_FAILURE }, { id: "b", changes: [{ at: hourMoment(6), state: "check-well" }] }]), wholeText = headText(drawnNode);
		pointAt(drawnNode, .55);
		assertEqual([saidStates(drawnNode), headText(drawnNode) === wholeText, drawnNode.querySelectorAll("band-rows.pointed").length], [["check-failed", "check-unknown"], false, 1], "in the sixth hour");
		pointAt(drawnNode, .55, "pointerleave", "band-rows");
		assertEqual([saidStates(drawnNode), headText(drawnNode), drawnNode.querySelectorAll("band-rows.pointed").length], [["check-well", "check-well"], wholeText, 0], "gone again");
	},

	"a short failure has a width a person can see"() {
		const drawnNode = drawBands([{ id: "a", changes: SHORT_FAILURE }]);
		assertEqual(drawnNode.querySelector("[data-state=check-failed]").getBoundingClientRect().width >= 2, true, "two pixels at least");
		const heightOf = (stateName) => drawnNode.querySelector(`band-line > [data-state=${stateName}]`).getBoundingClientRect().height;
		assertEqual(heightOf("check-failed") > heightOf("check-well"), true, "and stands higher, so the colour is not all");
	},

	"the marks of time stand under the bands, and what is done is lower than what runs"() {
		const drawnNode = drawBands([{ id: "a", changes: [{ at: hourMoment(0), state: "running" }, { at: hourMoment(5), state: "done" }] }]), boxOf = (nodePath) => drawnNode.querySelector(nodePath).getBoundingClientRect();
		const { left: lineLeft, width: lineWidth } = boxOf("band-line"), { left: marksLeft, width: marksWidth } = boxOf("chart-marks");
		assertEqual([Math.abs(marksLeft - lineLeft) < 1, Math.abs(marksWidth - lineWidth) < 1], [true, true], "as wide as the band");
		assertEqual(boxOf("[data-state=done]").height < boxOf("[data-state=running]").height, true, "busy and idle");
	},

	"the times under the bands stand clear of each other at any width, and all of them where there is room"() {
		const drawnNode = drawBands([{ id: "a", changes: SHORT_FAILURE }], { moments: Array.from({ length: 12 }, (emptySlot, hourNumber) => hourMoment(hourNumber)) }), textRange = document.createRange(), timeNodes = [...drawnNode.querySelectorAll("chart-marks > *")];
		const shownBoxes = (drawnWidth) => {
			drawnNode.style.inlineSize = `${drawnWidth}px`;
			return timeNodes.filter((timeNode) => timeNode.offsetWidth > 0).map((timeNode) => {
				textRange.selectNodeContents(timeNode);
				return textRange.getBoundingClientRect();
			});
		};
		const closeWidths = Array.from({ length: 30 }, (emptySlot, widthIndex) => 280 + 25 * widthIndex).filter((drawnWidth) => shownBoxes(drawnWidth).some(({ left: leftEdge }, boxIndex, boxList) => boxIndex > 0 && leftEdge - boxList[boxIndex - 1].right < 4));
		assertEqual([closeWidths, shownBoxes(280).length > 1, shownBoxes(1000).length === timeNodes.length], [[], true, true], "widths where two times touch");
	},

	"the keys go along the time"() {
		const drawnNode = drawBands([{ id: "a", changes: SHORT_FAILURE }]), wholeText = headText(drawnNode);
		["Home", ...Array(5).fill("ArrowRight")].forEach((keyName) => pressKey(drawnNode, keyName));
		assertEqual([saidStates(drawnNode), drawnNode.querySelector("band-rows").tabIndex], [["check-failed"], 0], "to the sixth hour");
		pressKey(drawnNode, "End");
		assertEqual(saidStates(drawnNode), ["check-well"], "the last one");
		pressKey(drawnNode, "Escape");
		assertEqual(headText(drawnNode), wholeText, "Escape stops");
	},

	"bands and charts of the same time point at one moment and draw one stretch"() {
		const drawnNode = drawBands([{ id: "a", changes: SHORT_FAILURE }]);
		const chartNode = testStage.appendChild(blockNode({ kind: "chart", label: "Load", measure: { kind: "number", addsUp: "always" }, ...TEN_HOURS, sources: [{ id: "one", values: Array(10).fill(3) }] }, "1", {})), plotNode = chartNode.querySelector("chart-plot");
		const chartText = headText(chartNode);
		pointAt(drawnNode, .55);
		assertEqual(headText(chartNode) === chartText, false, "the chart follows the bands");
		pointAt(drawnNode, 0, "pointerleave", "band-rows");
		assertEqual(headText(chartNode), chartText, "and lets go with them");
		pointAt(chartNode, .55, "pointermove", "chart-plot");
		assertEqual(saidStates(drawnNode), ["check-failed"], "the bands follow the chart");
		const pressPlot = (keyName, shiftKey) => plotNode.dispatchEvent(new KeyboardEvent("keydown", { key: keyName, shiftKey, bubbles: true, cancelable: true }));
		pressPlot("Home");
		Array(4).fill("ArrowRight").forEach((keyName) => pressPlot(keyName, true));
		pressPlot("Enter");
		assertEqual([spansOf(drawnNode), saidStates(drawnNode)], [[["check-well", 0, 100]], ["check-well"]], "the first five hours alone");
		chartNode.querySelector(".whole-time").click();
		assertEqual(spansOf(drawnNode).length, 3, "the whole time comes back");
		const otherNode = drawBands([{ id: "a", changes: SHORT_FAILURE }], { eachLasts: "day", moments: ["2026-05-04", "2026-05-05"] }), otherText = headText(otherNode);
		pointAt(drawnNode, .55);
		assertEqual(headText(otherNode), otherText, "buckets of another length do not follow");
	},

	"thousands of changes are drawn as a few hundred parts, and the worst of each place stays"() {
		const changeList = Array.from({ length: 5000 }, (emptySlot, changeIndex) => ({ at: new Date(Date.parse(hourMoment(0)) + changeIndex * 7200).toISOString(), state: changeIndex === 2500 ? "failed" : changeIndex % 2 === 0 ? "running" : "waiting" }));
		const drawnNode = drawBands([{ id: "a", changes: changeList }]);
		assertEqual([spansOf(drawnNode).length <= 300, spansOf(drawnNode).filter(([stateName]) => stateName === "failed").length], [true, 1], "one failure of seven seconds");
	},

	"more rows fold under their number, and stay open with newer data"() {
		const itemList = Array.from({ length: 15 }, (emptySlot, itemIndex) => ({ id: `h${itemIndex}`, changes: SHORT_FAILURE })), drawnNode = drawBands(itemList), moreNode = drawnNode.querySelector("details.more-bands");
		assertEqual([drawnNode.querySelectorAll("band-rows > band-row").length, moreNode.querySelectorAll("band-row").length, moreNode.querySelector("summary small").textContent], [12, 3, "3"], "twelve and three");
		moreNode.open = true;
		const rowNode = drawnNode.querySelector("band-row");
		updateBlock(drawnNode, bandsData(itemList, { countedAt: hourMoment(9) }), "0", {});
		assertEqual([drawnNode.querySelector("details.more-bands").open, drawnNode.querySelector("band-row") === rowNode, spansOf(drawnNode).at(-1)[0]], [true, true, "check-well"], "the same row");
		assertEqual(drawBands(itemList, { maxShown: 20 }).querySelector("details.more-bands"), null, "maxShown holds them all");
	},

	"all changes stand in a list, the latest first, with how long each lasted"() {
		const drawnNode = drawBands([{ id: "a", name: "Host a", changes: SHORT_FAILURE }, { id: "b", changes: [{ at: hourMoment(3), state: "running", note: "By hand" }] }]), listNode = drawnNode.querySelector("details.all-changes");
		assertEqual(listNode.querySelectorAll("li").length, 0, "nothing is built before it is opened");
		listNode.querySelector("summary").focus();
		listNode.open = true;
		listNode.dispatchEvent(new Event("toggle"));
		assertEqual(document.activeElement === listNode.querySelector("summary"), true, "the line that opened it keeps the focus");
		const rowTexts = [...listNode.querySelectorAll("li")].map((rowNode) => [rowNode.querySelector("b").textContent, rowNode.querySelector(".state").dataset.state]);
		assertEqual([rowTexts, listNode.querySelectorAll("li")[2].textContent.includes("By hand")], [[["Host a", "check-well"], ["Host a", "check-failed"], ["b", "running"], ["Host a", "check-well"]], true], "four of them");
	},

	"a press on a row runs its first command"() {
		const pressedPaths = [], itemNode = ({ name: itemName }, itemPath) => Object.assign(document.createElement("button"), { textContent: itemName, onclick: () => pressedPaths.push(itemPath) });
		const drawnNode = testStage.appendChild(blockNode(bandsData([{ id: "a", changes: SHORT_FAILURE, menu: [{ name: "Open" }] }, { id: "b", changes: [] }]), "0", { itemNode }));
		drawnNode.querySelectorAll("band-row > b").forEach((nameNode) => nameNode.click());
		assertEqual([pressedPaths, drawnNode.querySelectorAll("band-row.has-press").length], [["0/a/0"], 1], "by its path, and the row without commands has none");
	},

	"wrong data says so in its place"() {
		assertEqual([{ moments: [] }, { maxShown: 0 }].map((moreData) => drawBands([{ id: "a", changes: [] }], moreData).querySelectorAll("bands-body > [role=alert]").length), [1, 1], "no time, and no rows");
		assertEqual(/later/.test(drawBands([{ id: "a", changes: [{ at: "later", state: "running" }] }]).querySelector("[role=alert]")?.textContent), true, "a moment that is none is named");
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
}
document.title = `${failedCount === 0 ? "PASS" : "FAIL"} mlt261 state bands tests`;
document.documentElement.dataset.testResult = failedCount === 0 ? "pass" : "fail";
