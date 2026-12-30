// Runs in heat-calendar.html. A test passes when its function returns, and fails when it throws.

const { blockNode, updateBlock } = await import(`${new URLSearchParams(location.search).get("library") || "../src/mlt261-blocks"}/index.js`);

const testReport = document.getElementById("testReport"), testStage = document.getElementById("testStage");
let failedCount = 0;

function assertEqual(actualValue, expectedValue, checkedMatter) {
	const [actualText, expectedText] = [JSON.stringify(actualValue), JSON.stringify(expectedValue)];
	if (actualText !== expectedText) {
		throw new Error(`${checkedMatter}: expected ${expectedText}, got ${actualText}`);
	}
}

const dayMoment = (dayNumber) => `2026-05-${String(dayNumber).padStart(2, "0")}`;
/** From a Friday to the Tuesday of the second week after it. */
const TWELVE_DAYS = { moments: Array.from({ length: 12 }, (emptySlot, dayIndex) => dayMoment(dayIndex + 1)), values: [0, 1, null, 14, 28, 70, 7, 7, 7, 7, 7, 35] };
const heatData = (moreData) => ({ kind: "heat-calendar", id: "work", label: "Runs", measure: { kind: "number" }, ...moreData });
const drawHeat = (moreData, blockTools = {}) => testStage.appendChild(blockNode(heatData(moreData), "0", blockTools));
const weekHours = Array.from({ length: 7 }, (emptySlot, dayIndex) => Array.from({ length: 24 }, (otherSlot, hourNumber) => dayIndex * hourNumber));
const cellAt = (drawnNode, rowIndex, columnIndex) => drawnNode.querySelectorAll("tbody tr")[rowIndex].querySelectorAll("td")[columnIndex];
const pointAt = (cellNode, eventName = "pointermove", pointerType = "mouse") => cellNode.dispatchEvent(new PointerEvent(eventName, { bubbles: true, pointerType }));
const pressKeys = (drawnNode, ...keyNames) => keyNames.forEach((keyName) => drawnNode.querySelector("heat-grid").dispatchEvent(new KeyboardEvent("keydown", { key: keyName, bubbles: true, cancelable: true })));
const headText = (drawnNode) => drawnNode.querySelector("chart-head").textContent;
const heardMarks = [];
testStage.addEventListener("mlt:command", ({ detail: { command: commandName, data: commandData } }) => heardMarks.push([commandName, commandData]));

const testCases = {
	"days stand by weeks, from Monday"() {
		const drawnNode = drawHeat(TWELVE_DAYS), dayRows = [...drawnNode.querySelectorAll("tbody tr")];
		assertEqual([dayRows.length, dayRows.map((dayRow) => dayRow.querySelectorAll("td").length)], [7, Array(7).fill(3)], "seven days in three weeks");
		assertEqual([cellAt(drawnNode, 4, 0).textContent.includes("0"), cellAt(drawnNode, 3, 0).textContent, cellAt(drawnNode, 1, 2).textContent.includes("35")], [true, "", true], "the first Friday, nothing before it, and the last Tuesday");
	},

	"what is not known, nothing, and something each have their look"() {
		const drawnNode = drawHeat(TWELVE_DAYS), lookOf = (rowIndex, columnIndex) => { const { className, dataset } = cellAt(drawnNode, rowIndex, columnIndex); return [className, dataset.series ?? null]; };
		assertEqual([lookOf(4, 0), lookOf(5, 0), lookOf(6, 0), lookOf(2, 1), lookOf(1, 1)], [["heat-zero", null], ["", "scale-1"], ["heat-gap", null], ["", "scale-7"], ["", "scale-3"]], "zero, one, not known, the greatest, and two fifths of it");
		const backOf = (rowIndex, columnIndex) => getComputedStyle(cellAt(drawnNode, rowIndex, columnIndex)).backgroundColor;
		assertEqual(new Set([backOf(4, 0), backOf(6, 0)]).size, 2, "a gap does not look like zero");
	},

	"the scale stands under it, from zero to the greatest"() {
		const drawnNode = drawHeat(TWELVE_DAYS), scaleNode = drawnNode.querySelector("heat-scale");
		assertEqual([scaleNode.textContent, scaleNode.querySelectorAll("i").length], ["070", 8], "zero and seven steps");
		assertEqual(drawnNode.querySelector("chart-sentence").textContent.includes("70"), true, "and is said to a screen reader");
	},

	"hours stand by the days of the week"() {
		const drawnNode = drawHeat({ weekHours });
		assertEqual([drawnNode.querySelectorAll("tbody tr").length, cellAt(drawnNode, 6, 23).dataset.series, cellAt(drawnNode, 0, 5).className], [7, "scale-7", "heat-zero"], "Sunday at eleven in the evening");
		assertEqual(/Sunday.*138/.test(cellAt(drawnNode, 6, 23).textContent), true, "a cell says its day, its hour and its figure");
	},

	"the top says the pointed cell, and all of the time when nothing is pointed at"() {
		const drawnNode = drawHeat(TWELVE_DAYS), wholeText = headText(drawnNode);
		pointAt(cellAt(drawnNode, 2, 1));
		assertEqual([/70/.test(headText(drawnNode)), drawnNode.querySelectorAll("td.pointed").length], [true, 1], "the sixth of May");
		pointAt(cellAt(drawnNode, 3, 0));
		assertEqual(headText(drawnNode), wholeText, "an empty place is no day");
		pointAt(cellAt(drawnNode, 6, 0));
		assertEqual([/—/.test(headText(drawnNode)), /0/.test(headText(drawnNode).replace(/2026/, ""))], [true, false], "a day not known has no figure");
	},

	"a chart by day and the calendar point at one day"() {
		const drawnNode = drawHeat(TWELVE_DAYS), chartNode = testStage.appendChild(blockNode({ kind: "chart", label: "Load", measure: { kind: "number", addsUp: "always" }, eachLasts: "day", moments: TWELVE_DAYS.moments, sources: [{ id: "one", values: Array(12).fill(3) }] }, "1", {})), chartText = headText(chartNode);
		pointAt(cellAt(drawnNode, 2, 1));
		assertEqual(headText(chartNode) === chartText, false, "the chart follows");
		drawnNode.querySelector("heat-grid").dispatchEvent(new PointerEvent("pointerleave", { pointerType: "mouse" }));
		assertEqual([headText(chartNode), drawnNode.querySelectorAll("td.pointed").length], [chartText, 0], "and lets go");
		chartNode.querySelector("chart-plot").dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true, cancelable: true }));
		assertEqual(cellAt(drawnNode, 4, 0).classList.contains("pointed"), true, "the calendar follows the chart");
	},

	"the arrows go over the days, and Enter opens one"() {
		const drawnNode = drawHeat(TWELVE_DAYS, { markCommand: "open-mark" }), pointedCell = () => drawnNode.querySelector("td.pointed");
		pressKeys(drawnNode, "Home");
		assertEqual(pointedCell() === cellAt(drawnNode, 4, 0), true, "the first day");
		pressKeys(drawnNode, "ArrowUp");
		assertEqual(pointedCell() === cellAt(drawnNode, 4, 0), true, "no day stands above it");
		pressKeys(drawnNode, "ArrowRight", "ArrowDown");
		assertEqual(pointedCell() === cellAt(drawnNode, 5, 1), true, "a week on, and a day on");
		heardMarks.length = 0;
		pressKeys(drawnNode, "Enter", "Escape");
		assertEqual([heardMarks, pointedCell()], [[["open-mark", { chart: "work", askedFor: {}, moment: "2026-05-09" }]], null], "the ninth of May");
	},

	"a press opens an hour, and a finger points first"() {
		const drawnNode = drawHeat({ weekHours }, { markCommand: "open-mark" }), cellNode = cellAt(drawnNode, 1, 3), touchCell = () => { pointAt(cellNode, "pointerdown", "touch"); cellNode.click(); };
		heardMarks.length = 0;
		pointAt(cellNode, "pointerdown");
		cellNode.click();
		assertEqual(heardMarks, [["open-mark", { chart: "work", askedFor: {}, weekday: 2, hour: 3 }]], "a mouse");
		pressKeys(drawnNode, "Escape");
		heardMarks.length = 0;
		touchCell();
		assertEqual([heardMarks.length, cellNode.classList.contains("pointed")], [0, true], "the first touch says the figure");
		touchCell();
		assertEqual(heardMarks.length, 1, "the second one opens");
	},

	"newer data keeps the grid, the focus and the day pointed at"() {
		const drawnNode = drawHeat(TWELVE_DAYS), gridNode = drawnNode.querySelector("heat-grid");
		gridNode.focus();
		pressKeys(drawnNode, "Home");
		updateBlock(drawnNode, heatData({ ...TWELVE_DAYS, values: TWELVE_DAYS.values.map((oneFigure, dayIndex) => dayIndex === 0 ? 99 : oneFigure) }), "0", {});
		assertEqual([drawnNode.querySelector("heat-grid") === gridNode, document.activeElement === gridNode, /99/.test(headText(drawnNode))], [true, true, true], "in place");
	},

	"a day that is not over looks so"() {
		const drawnNode = drawHeat({ ...TWELVE_DAYS, isLastUnfinished: true });
		assertEqual([...drawnNode.querySelectorAll("td.heat-unfinished")].map((cellNode) => cellNode === cellAt(drawnNode, 1, 2)), [true], "the last one alone");
		assertEqual([cellAt(drawnNode, 1, 2), cellAt(drawnNode, 1, 1)].map((cellNode) => getComputedStyle(cellNode).backgroundColor === "rgba(0, 0, 0, 0)"), [true, false], "half of it is empty");
	},

	"a cell has room on a phone and in a wide place"() {
		testStage.style.width = "340px";
		const drawnNode = drawHeat({ weekHours }), { width: cellWidth, height: cellHeight } = cellAt(drawnNode, 0, 0).getBoundingClientRect(), { width: gridWidth } = drawnNode.querySelector("heat-grid").getBoundingClientRect();
		testStage.style.width = "";
		assertEqual([cellWidth >= 8, cellHeight >= 12, gridWidth <= 340], [true, true, true], "without a scroll");
		assertEqual(cellAt(drawnNode, 0, 1).getBoundingClientRect().left - cellAt(drawnNode, 0, 0).getBoundingClientRect().right >= 1, true, "and stands apart from the next one");
	},

	"the names of the months do not lie on each other on a phone"() {
		testStage.style.width = "340px";
		const moments = Array.from({ length: 360 }, (emptySlot, dayIndex) => new Date(Date.UTC(2026, 0, 1 + dayIndex)).toISOString().slice(0, 10)), drawnNode = drawHeat({ moments, values: moments.map(() => 1) });
		const nameBoxes = [...drawnNode.querySelectorAll("thead span")].map((nameNode) => nameNode.getBoundingClientRect()).filter(({ width: nameWidth }) => nameWidth > 0);
		testStage.style.width = "";
		assertEqual([nameBoxes.length >= 4, nameBoxes.every(({ left: nameLeft }, nameIndex) => nameIndex === 0 || nameLeft >= nameBoxes[nameIndex - 1].right)], [true, true], "fewer names, each with its room");
	},

	"data that does not fit says so in its place"() {
		const messageOf = (moreData) => drawHeat(moreData).querySelector("heat-body > [role=alert]")?.textContent ?? "";
		assertEqual([{}, { ...TWELVE_DAYS, weekHours }, { ...TWELVE_DAYS, values: [1] }, { weekHours: [[1]] }, { ...TWELVE_DAYS, values: TWELVE_DAYS.values.map((oneFigure, dayIndex) => dayIndex === 3 ? -1 : oneFigure) }, { moments: ["later"], values: [1] }].map((moreData) => messageOf(moreData) !== ""), Array(6).fill(true), "none, both, a wrong count twice, below zero, and no day");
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
document.title = `${failedCount === 0 ? "PASS" : "FAIL"} mlt261 heat calendar tests`;
document.documentElement.dataset.testResult = failedCount === 0 ? "pass" : "fail";
