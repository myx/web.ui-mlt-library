// Runs in chart.html. A test passes when its function returns, and fails when it throws.

const [{ chartFigures }, { blockNode }] = await Promise.all(["chart-figures.js", "index.js"].map((fileName) => import(`${new URLSearchParams(location.search).get("library") || "../src/mlt261-blocks"}/${fileName}`)));

const testReport = document.getElementById("testReport"), testStage = document.getElementById("testStage");
let failedCount = 0;

function assertEqual(actualValue, expectedValue, checkedMatter) {
	const [actualText, expectedText] = [JSON.stringify(actualValue), JSON.stringify(expectedValue)];
	if (actualText !== expectedText) {
		throw new Error(`${checkedMatter}: expected ${expectedText}, got ${actualText}`);
	}
}

function assertThrows(chartData, messagePattern, checkedMatter) {
	let thrownError = null;
	try {
		chartFigures(chartData);
	} catch (caughtError) {
		thrownError = caughtError;
	}
	assertEqual(messagePattern.test(String(thrownError?.message)), true, `${checkedMatter}, thrown: ${thrownError?.message}`);
}

const THREE_HOURS = { eachLasts: "hour", moments: ["2026-05-04T10:00:00Z", "2026-05-04T11:00:00Z", "2026-05-04T12:00:00Z"] };
const WEEK_DAYS = { categories: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((dayId) => ({ id: dayId, name: `Day ${dayId}` })) };
const AMOUNT = { measure: { kind: "number", addsUp: "always" } }, LEVEL = { measure: { kind: "number", addsUp: "notOverTime" } }, RATIO = { measure: { kind: "number", addsUp: "never" } };

/** So many sources. The first ones hold the most, and each has its figure in the middle bucket alone. */
const manySources = (sourceCount) => Array.from({ length: sourceCount }, (emptySlot, sourceIndex) => ({ id: `s${sourceIndex}`, name: `Source ${sourceIndex}`, values: [null, sourceCount - sourceIndex, null] }));
const rowIds = (rowList) => rowList.map(({ rowId, isRest }) => isRest ? "rest" : rowId);
const rowTotals = (rowList) => rowList.map(({ rowTotal }) => rowTotal);
const drawChart = (chartData) => testStage.appendChild(blockNode({ kind: "chart", label: "Visits", ...chartData }, "0", {}));
const textsOf = (drawnNode, cssSelector) => [...drawnNode.querySelectorAll(cssSelector)].map((foundNode) => foundNode.textContent);
const stylesOf = (drawnNode, cssSelector, ...styleNames) => [...drawnNode.querySelectorAll(cssSelector)].map((foundNode) => styleNames.map((styleName) => foundNode.style.getPropertyValue(styleName)).join(" "));
const pathsOf = (drawnNode) => [...drawnNode.querySelectorAll("path")].map((pathNode) => pathNode.getAttribute("d"));
/** So many days in a row from Friday, 1 May 2026. */
/** Points at the middle of one bucket of so many, as a mouse or a finger does. */
const pointAt = (placeNode, bucketIndex, bucketCount, eventName = "pointermove", pointerType = "mouse", pointerId = 1) => {
	const { left: leftEdge, width: placeWidth } = placeNode.getBoundingClientRect();
	placeNode.dispatchEvent(new PointerEvent(eventName, { bubbles: true, pointerType, pointerId, clientX: leftEdge + (bucketIndex + .5) / bucketCount * placeWidth }));
};
const pressKey = (placeNode, keyName, shiftKey = false) => placeNode.dispatchEvent(new KeyboardEvent("keydown", { key: keyName, shiftKey, bubbles: true, cancelable: true }));
const showWay = (drawnNode, wayName) => drawnNode.querySelector(`chart-ways [data-way=${wayName}]`).click();
/** The ways that a chart offers, and those that are pressed. */
const waysOf = (drawnNode) => ["", "[aria-pressed=true]"].map((pressedPart) => [...drawnNode.querySelectorAll(`chart-ways button:not([hidden])${pressedPart}`)].map(({ dataset }) => dataset.way).join(" "));
/** What a chart over time says and how many buckets it draws. */
const stretchOf = (drawnNode) => [textsOf(drawnNode, "chart-head > span").join(), textsOf(drawnNode, "chart-head > b").join(), drawnNode.querySelectorAll("chart-bucket").length, drawnNode.querySelector(".whole-time").getClientRects().length];
const manyDays = (dayCount) => ({ eachLasts: "day", moments: Array.from({ length: dayCount }, (emptySlot, dayIndex) => new Date(Date.UTC(2026, 4, 1 + dayIndex)).toISOString().slice(0, 10)) });
const addAll = (figureList) => figureList.reduce((figureSum, oneFigure) => figureSum + (oneFigure ?? 0), 0);

const roundRows = (figureList) => figureList.map((oneFigure) => oneFigure === null ? null : Math.round(oneFigure * 100) / 100);
/** Waiting times, each with how many were counted. An average of the averages would be another figure in every sum. */
const WAITING = { ...RATIO, ...THREE_HOURS, sources: [{ id: "desk", values: [10, 20, null], counts: [1, 3, 0] }, { id: "phone", values: [40, null, 30], counts: [1, 0, 2] }] };
/** Different visitors. One seen in two hours, or by two sources, is one visitor. */
const VISITORS = { ...RATIO, ...THREE_HOURS, sources: [{ id: "web", values: [5, 6, 7], total: 9 }, { id: "app", values: [1, 2, 3], total: 4 }], overallValues: [5, 7, 8], overallTotal: 11 };

const testCases = {
	"moments make a trend, categories make a distribution, and both or none is said"() {
		assertEqual(chartFigures({ ...AMOUNT, ...THREE_HOURS, sources: [] }).chartType, "trend", "with moments");
		assertEqual(chartFigures({ ...AMOUNT, ...WEEK_DAYS, sources: [] }).chartType, "distribution", "with categories");
		assertThrows({ ...AMOUNT, ...THREE_HOURS, ...WEEK_DAYS, sources: [] }, /moments or categories/, "with both");
		assertThrows({ ...AMOUNT, sources: [] }, /moments or categories/, "with none");
	},

	"76 sources give nine names and a rest that is the greatest of all, with its number and its true sum"() {
		const { sourceRows, grandTotal } = chartFigures({ ...AMOUNT, ...THREE_HOURS, sources: manySources(76).reverse() }), restRow = sourceRows.at(-1);
		assertEqual(rowIds(sourceRows), ["s0", "s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8", "rest"], "the order");
		assertEqual([restRow.rowCount, restRow.rowTotal, restRow.figures], [67, 67 * 68 / 2, [null, 67 * 68 / 2, null]], "the rest");
		assertEqual(restRow.rowTotal > sourceRows[0].rowTotal, true, "the rest is the greatest");
		assertEqual([grandTotal, addAll(rowTotals(sourceRows))], [76 * 77 / 2, 76 * 77 / 2], "the sum of all");
		assertEqual([restRow.memberRows.length, restRow.memberRows[0].rowId, restRow.memberRows[0].rowTotal, restRow.leftOutCount], [67, "s9", 67, 0], "what the rest opens into");
	},

	"what the service added up itself joins the rest, is counted and is not listed"() {
		const restRow = chartFigures({ ...AMOUNT, ...THREE_HOURS, maxNamed: 2, sources: manySources(3), leftOut: { sources: { count: 64, values: [5, 100, null] } } }).sourceRows.at(-1);
		assertEqual([restRow.rowCount, restRow.leftOutCount, rowIds(restRow.memberRows), restRow.figures, restRow.rowTotal], [65, 64, ["s2"], [5, 101, null], 106], "the rest");
		assertEqual(rowIds(chartFigures({ ...AMOUNT, ...THREE_HOURS, sources: manySources(3) }).sourceRows), ["s0", "s1", "s2"], "with nothing left over there is no rest");
	},

	"a level is ranked by its latest value, and is never added over time"() {
		const levelSources = [{ id: "was", values: [900, 800, 1] }, { id: "is", values: [1, 1, 50] }, { id: "gone", values: [999, 999, null] }];
		const { sourceRows, bucketRows, grandTotal } = chartFigures({ ...LEVEL, ...THREE_HOURS, sources: levelSources });
		assertEqual([rowIds(sourceRows), rowTotals(sourceRows)], [["is", "was", "gone"], [50, 1, null]], "the order and the totals");
		assertEqual([rowTotals(bucketRows), grandTotal], [[1900, 1800, 51], 51], "added over sources at each moment");
		assertThrows({ ...LEVEL, ...THREE_HOURS, sources: levelSources, rankBy: "sum" }, /rankBy/, "a level by its sum over time");
	},

	"a level over categories is added both ways"() {
		const { sourceRows, bucketRows, grandTotal } = chartFigures({ ...LEVEL, categories: [{ id: "north" }, { id: "south" }], sources: [{ id: "small", values: [1, 2] }, { id: "large", values: [10, 20] }] });
		assertEqual([rowIds(sourceRows), rowTotals(sourceRows), rowTotals(bucketRows), grandTotal], [["large", "small"], [30, 3], [11, 22], 33], "the totals");
	},

	"a ratio is never added: no total, a rest with a number alone, and the whole as the service gives it"() {
		const { sourceRows, bucketRows, grandTotal } = chartFigures({ ...RATIO, ...THREE_HOURS, maxNamed: 1, sources: [{ id: "low", values: [90, 90, 5] }, { id: "high", values: [1, 1, 30] }], leftOut: { sources: { count: 4 } }, overallValues: [40, 41, 12] });
		assertEqual([rowIds(sourceRows), rowTotals(sourceRows), sourceRows[0].figures], [["high", "rest"], [null, null], [1, 1, 30]], "ranked by the latest value");
		assertEqual([sourceRows[1].rowCount, sourceRows[1].figures], [5, [null, null, null]], "the rest");
		assertEqual([rowTotals(bucketRows), grandTotal], [[40, 41, 12], null], "the whole");
		assertEqual(rowTotals(chartFigures({ ...RATIO, ...THREE_HOURS, sources: [{ id: "one", values: [1, 2, 3] }] }).bucketRows), [null, null, null], "with no whole given");
		assertThrows({ ...RATIO, ...THREE_HOURS, sources: [], rankBy: "sum" }, /rankBy/, "a ratio by its sum");
	},

	"a gap is no zero"() {
		const { sourceRows, bucketRows } = chartFigures({ ...AMOUNT, ...THREE_HOURS, pinnedSources: ["none"], sources: [{ id: "one", values: [0, null, 2] }, { id: "two", values: [null, null, 1] }, { id: "none", values: [null, null, null] }] });
		assertEqual(sourceRows.map(({ figures }) => figures), [[0, null, 2], [null, null, 1], [null, null, null]], "the figures");
		assertEqual([rowTotals(sourceRows), rowTotals(bucketRows)], [[2, 1, null], [0, null, 3]], "the totals");
	},

	"an amount may be ranked by its latest value"() {
		const twoSources = [{ id: "much", values: [100, 100, 1] }, { id: "now", values: [0, 0, 9] }];
		assertEqual(rowIds(chartFigures({ ...AMOUNT, ...THREE_HOURS, sources: twoSources }).sourceRows), ["much", "now"], "by the sum");
		assertEqual(rowIds(chartFigures({ ...AMOUNT, ...THREE_HOURS, sources: twoSources, rankBy: "latest" }).sourceRows), ["now", "much"], "by the latest value");
		assertThrows({ ...AMOUNT, ...WEEK_DAYS, sources: [], rankBy: "latest" }, /rankBy/, "categories have no latest one");
	},

	"weekdays keep their order, and an empty Wednesday its place"() {
		const { bucketRows, sourceRows } = chartFigures({ ...AMOUNT, ...WEEK_DAYS, sources: [{ id: "visits", values: [1, 9, null, 4, 5, 0, 30] }] });
		assertEqual([rowIds(bucketRows), rowTotals(bucketRows)], [["mon", "tue", "wed", "thu", "fri", "sat", "sun"], [1, 9, null, 4, 5, 0, 30]], "the days");
		assertEqual([bucketRows[2].shownName, sourceRows[0].figures[2]], ["Day wed", null], "Wednesday");
	},

	"200 countries by rank give nine and a rest, and all of them in the order of the service without it"() {
		const countryChart = { ...AMOUNT, categories: Array.from({ length: 200 }, (emptySlot, countryIndex) => ({ id: `c${countryIndex}` })), sources: [{ id: "users", values: Array.from({ length: 200 }, (emptySlot, countryIndex) => countryIndex + 1) }] };
		const { bucketRows, sourceRows, grandTotal } = chartFigures({ ...countryChart, categoryOrder: "greatestFirst" });
		assertEqual(rowIds(bucketRows), ["c199", "c198", "c197", "c196", "c195", "c194", "c193", "c192", "c191", "rest"], "the order");
		assertEqual([bucketRows.at(-1).rowCount, bucketRows.at(-1).rowTotal, sourceRows[0].figures.at(-1), grandTotal], [191, 191 * 192 / 2, 191 * 192 / 2, 200 * 201 / 2], "the rest and the whole");
		assertEqual([bucketRows.at(-1).memberRows[0].rowId, bucketRows.at(-1).memberRows[0].rowTotal], ["c190", 191], "what the rest opens into");
		assertEqual(chartFigures(countryChart).bucketRows.length, 200, "with no order said nothing is cut");
	},

	"sources and categories both cut: the corner of both rests has its sum too"() {
		const { sourceRows, bucketRows, grandTotal } = chartFigures({
			...AMOUNT, maxNamed: 1, categoryOrder: "greatestFirst", categories: [{ id: "small" }, { id: "large" }],
			sources: [{ id: "minor", values: [1, 2] }, { id: "major", values: [10, 20] }],
			leftOut: { sources: { count: 3, values: [100, 200], inLeftOutCategories: 7 }, categories: { count: 5, values: [1000, 2000] } }
		});
		assertEqual([rowIds(sourceRows), rowIds(bucketRows)], [["major", "rest"], ["large", "rest"]], "the lines");
		assertEqual(sourceRows.map(({ figures }) => figures), [[20, 10 + 2000], [2 + 200, 1 + 100 + 1000 + 7]], "each source by each category");
		assertEqual([sourceRows[1].rowCount, bucketRows[1].rowCount, bucketRows[1].leftOutCount], [4, 6, 5], "the numbers");
		assertEqual([rowTotals(sourceRows), rowTotals(bucketRows), grandTotal], [[2030, 1310], [222, 3118], 3340], "one sum both ways");
	},

	"a pie by source and a pie by category have one and the same total"() {
		for (const chartNature of [AMOUNT, LEVEL]) {
			const { sourceRows, bucketRows, grandTotal } = chartFigures({ ...chartNature, ...WEEK_DAYS, maxNamed: 2, categoryOrder: "greatestFirst", sources: [[3, 1, null, 4, 1, 5, 9], [2, 6, 5, 3, 5, 8, 9], [7, 9, 3, 2, 3, 8, 4]].map((dayFigures, sourceIndex) => ({ id: `s${sourceIndex}`, values: dayFigures })) });
			assertEqual([addAll(rowTotals(sourceRows)), addAll(rowTotals(bucketRows)), grandTotal], [97, 97, 97], chartNature.measure.addsUp);
		}
	},

	"data that does not fit is said, with the name of what is wrong"() {
		assertThrows({ ...AMOUNT, ...THREE_HOURS, sources: [{ id: "short", values: [1, 2] }] }, /short/, "fewer values than buckets");
		assertThrows({ ...AMOUNT, ...WEEK_DAYS, sources: [], leftOut: { categories: { count: 2, values: [1] } } }, /leftOut.categories/, "left out categories with more values than sources");
		assertThrows({ ...AMOUNT, ...THREE_HOURS, sources: [], leftOut: { categories: { count: 2, values: [] } } }, /leftOut.categories/, "left out categories in a trend");
		assertThrows({ measure: { kind: "number" }, ...THREE_HOURS, sources: [] }, /addsUp/, "a measure that does not say what adds up");
		assertThrows({ ...AMOUNT, ...THREE_HOURS, sources: [], rankBy: "name" }, /rankBy/, "an unknown rank");
		assertThrows({ ...AMOUNT, ...WEEK_DAYS, sources: [], categoryOrder: "name" }, /categoryOrder/, "an unknown order");
	},

	"what adds up over time is drawn as stacked bars from zero, with round steps"() {
		const drawnNode = drawChart({ ...AMOUNT, ...manyDays(3), sources: [{ id: "hall", name: "Hall", values: [3, null, 6] }, { id: "yard", name: "Yard", values: [1, null, 0] }] });
		assertEqual(textsOf(drawnNode, "chart-scale > *"), ["6", "4", "2", "0"], "the scale");
		assertEqual(stylesOf(drawnNode, "chart-bucket > i", "inset-block-end", "block-size"), ["0% 50%", "50% 16.6667%", "0% 100%"], "the parts of the bars");
		assertEqual([...drawnNode.querySelectorAll("chart-bucket")].map((bucketNode) => [bucketNode.className, [...bucketNode.children].map(({ dataset }) => dataset.series).join()]), [["", "1,2"], ["unknown", ""], ["", "1"]], "a day nobody knows is marked, and a zero has no bar");
		assertEqual(textsOf(drawnNode, "chart-legend .show-part"), ["Hall9", "Yard1"], "the legend");
		assertEqual(textsOf(drawnNode, "chart-head > *"), ["May 1 – 3, 2026", "10"], "the span of time and the sum stand on top");
	},

	"the bars are narrow, and a chart stretches to its place"() {
		testStage.style.width = "640px";
		try {
			const drawnNode = drawChart({ ...AMOUNT, ...manyDays(4), sources: [{ id: "hall", values: [3, 4, 5, 6] }] }), frameBox = drawnNode.querySelector("chart-frame").getBoundingClientRect(), barBox = drawnNode.querySelector("chart-bucket > i").getBoundingClientRect(), bucketBox = drawnNode.querySelector("chart-bucket").getBoundingClientRect();
			assertEqual([Math.round(frameBox.width), barBox.width], [Math.round(drawnNode.getBoundingClientRect().width), 24], "the frame and a bar");
			assertEqual(Math.abs(barBox.left + barBox.right - bucketBox.left - bucketBox.right) < 1, true, "a bar stands in the middle of its place");
			assertEqual(drawChart({ ...AMOUNT, ...manyDays(120), sources: [{ id: "hall", values: Array(120).fill(1) }] }).scrollWidth <= 640, true, "many bars fit too");
		} finally {
			testStage.style.width = "";
		}
	},

	"steps are round for whole numbers, for time and for large amounts"() {
		const scaleOf = (measureData, ...figureList) => textsOf(drawChart({ measure: { addsUp: "always", ...measureData }, ...manyDays(figureList.length), sources: [{ id: "hall", values: figureList }] }), "chart-scale > *").reverse();
		assertEqual(scaleOf({ kind: "number" }, 1, 0), ["0", "1"], "one visit is not cut in parts");
		assertEqual(scaleOf({ kind: "number" }, 7), ["0", "2", "4", "6", "8"], "seven");
		assertEqual(scaleOf({ kind: "number" }, .35), ["0", "0.1", "0.2", "0.3", "0.4"], "less than one");
		assertEqual(scaleOf({ kind: "period" }, 5400), ["0 sec", "30 min", "1 hr", "1 hr 30 min"], "an hour and a half");
		assertEqual(scaleOf({ kind: "number" }, 3400000), ["0", "1M", "2M", "3M", "4M"], "millions");
		assertEqual(scaleOf({ kind: "number" }, 0, 0), ["0", "1"], "nothing but zeros");
		assertEqual(scaleOf({ kind: "number" }, 4100).at(-1), "5K", "the top is close to the greatest bar");
		assertEqual(scaleOf({ kind: "money", currency: "EUR" }, 1800), ["€0", "€500", "€1K", "€1.5K", "€2K"], "money has no cents where the steps have none");
	},

	"lines take a scale by powers of ten, and the axis says so"() {
		const byTens = (figureList, moreData) => drawChart({ measure: { kind: "number", addsUp: "never" }, scaleBy: "tens", ...manyDays(figureList.length), sources: [{ id: "hall", values: figureList }], ...moreData });
		const scaleOf = (drawnNode) => [textsOf(drawnNode, "chart-scale > *"), drawnNode.querySelectorAll("chart-base:not([hidden])").length], drawnNode = byTens([1, 100, 10000]);
		assertEqual([scaleOf(drawnNode), stylesOf(drawnNode, "chart-lines > i", "inset-block-end"), pathsOf(drawnNode)[0]], [[["10K", "1K", "100", "10", "1"], 1], ["0%", "25%", "50%", "75%", "100%"], "M16.6667 100L50 50L83.3333 0"], "each step is ten times the one before");
		assertEqual([scaleOf(byTens([.02, 5])), scaleOf(byTens([.001, .01]))], [[["10", "1", "0.1", "0.01"], 1], [["0.01", "0.001"], 1]], "less than one");
		assertEqual(scaleOf(byTens([100, 100])), [["1K", "100"], 1], "one figure alone has a step above it");
		const wideNode = byTens([1, 1e12]), wordNode = wideNode.querySelector("chart-base");
		assertEqual([textsOf(wideNode, "chart-scale > *").length <= 6, textsOf(wideNode, "chart-base"), textsOf(drawnNode, "chart-base")], [true, ["×1K"], ["×10"]], "a wide one leaves steps out, and says how large they are");
		assertEqual(wordNode.getBoundingClientRect().height < 4 * Number.parseFloat(getComputedStyle(wordNode).fontSize), true, "its words are whole");
		assertEqual([{ kind: "money", currency: "EUR" }, { kind: "period" }].map((measureData) => textsOf(byTens([1, 1000], { measure: { ...measureData, addsUp: "never" } }), "chart-base")[0]), ["×10", "×10"], "a factor has no unit");
	},

	"a scale by powers of ten gives way where it cannot be"() {
		const isByTens = (figureList, moreData) => drawChart({ measure: { kind: "number", addsUp: "always" }, scaleBy: "tens", drawAs: "lines", ...manyDays(figureList.length), sources: [{ id: "hall", values: figureList }], ...moreData }).querySelectorAll("chart-base:not([hidden])").length;
		assertEqual([isByTens([1, 1000]), isByTens([1, null, 1000]), isByTens([0, 1000]), isByTens([-1, 1000]), isByTens([1, 1000], { drawAs: "bars" }), isByTens([1, 1000], { drawAs: "areas" }), isByTens([1, 1000], { scaleBy: undefined }), isByTens([null, null])], [1, 1, 0, 0, 0, 0, 0, 0], "zero, a figure below it, bars, areas, not asked for, and nothing known");
	},

	"a level and a ratio are lines, a gap breaks them, and the scale need not begin at zero"() {
		const levelNode = drawChart({ ...LEVEL, ...manyDays(4), sources: [{ id: "disk", name: "Disk", values: [90, 95, null, 92] }] });
		assertEqual([levelNode.querySelectorAll("chart-bucket > i").length, textsOf(levelNode, "chart-scale > *")], [0, ["95", "94", "93", "92", "91", "90"]], "the scale");
		assertEqual(pathsOf(levelNode), ["M12.5 100L37.5 0M87.5 60Z"], "the line, and a point alone");
		const ratioNode = drawChart({ ...RATIO, ...manyDays(2), drawAs: "bars", sources: [{ id: "one", values: [1, 2] }, { id: "two", values: [2, 4] }] });
		assertEqual([ratioNode.querySelectorAll("chart-bucket > i").length, pathsOf(ratioNode).length, textsOf(ratioNode, "chart-head > *").length], [0, 2, 1], "a ratio is never stacked, whatever is asked, and has no sum");
	},

	"areas are stacked from zero"() {
		const drawnNode = drawChart({ ...AMOUNT, ...manyDays(2), drawAs: "areas", sources: [{ id: "low", values: [2, 2] }, { id: "top", values: [1, 2] }] });
		assertEqual([textsOf(drawnNode, "chart-scale > *"), pathsOf(drawnNode)], [["4", "3", "2", "1", "0"], ["M25 50L75 50L75 100L25 100Z", "M25 25L75 0L75 50L25 50Z"]], "the areas");
	},

	"as part of the whole every bar is full, and a day of zeros has none"() {
		const drawnNode = drawChart({ ...AMOUNT, ...manyDays(3), isPartOfWhole: true, sources: [{ id: "hall", values: [3, 1, 0] }, { id: "yard", values: [1, 1, 0] }] });
		assertEqual([textsOf(drawnNode, "chart-scale > *").at(0), stylesOf(drawnNode, "chart-bucket > i", "inset-block-end", "block-size")], ["100%", ["0% 75%", "75% 25%", "0% 50%", "50% 50%"]], "the parts");
		assertEqual(textsOf(drawnNode, "chart-legend b"), ["4", "2"], "the legend says the amounts");
	},

	"the rest is grey, last, and says how many it holds. One source alone has no legend"() {
		const drawnNode = drawChart({ ...AMOUNT, ...THREE_HOURS, sources: manySources(76) }), restNode = drawnNode.querySelector("chart-legend li:last-child");
		assertEqual([restNode.querySelector("i").dataset.series, restNode.querySelector("small").textContent, restNode.querySelector("b").textContent], ["other", "67", "2,278"], "the rest in the legend");
		assertEqual(getComputedStyle(restNode.querySelector(".chart-rest"), "::before").content, "\"The Rest\"", "its name");
		assertEqual([...drawnNode.querySelectorAll("chart-bucket > i")].at(-1).dataset.series, "other", "the outer edge of the stack");
		assertEqual(drawChart({ ...AMOUNT, ...manyDays(2), sources: [{ id: "hall", values: [1, 2] }] }).querySelectorAll("chart-legend").length, 0, "one source");
	},

	"a few marks of time stand at round places"() {
		const marksOf = (chartTime) => textsOf(drawChart({ ...AMOUNT, ...chartTime, sources: [{ id: "hall", values: chartTime.moments.map(() => 1) }] }), "chart-marks > *").map((markText) => markText.replace(/\s/g, " "));
		assertEqual(marksOf(manyDays(30)), ["May 4", "May 11", "May 18", "May 25"], "a month of days has its Mondays");
		assertEqual(marksOf(manyDays(7)), ["May 1", "May 3", "May 5", "May 7"], "a week has every other day");
		assertEqual(marksOf({ eachLasts: "month", moments: Array.from({ length: 12 }, (emptySlot, monthIndex) => `2026-${String(monthIndex + 1).padStart(2, "0")}-01`) }), ["2026", "Apr", "Jul", "Oct"], "a year has its quarters");
		const dayStart = new Date(2026, 4, 4).getTime();
		assertEqual(marksOf({ eachLasts: "hour", moments: Array.from({ length: 24 }, (emptySlot, hourIndex) => new Date(dayStart + hourIndex * 3600000).toISOString()) }), ["May 4", "6:00 AM", "12:00 PM", "6:00 PM"], "a day has its quarters, where the person is");
	},

	"a stretch that is not over looks unfinished"() {
		const openDays = { ...manyDays(3), isLastUnfinished: true, sources: [{ id: "hall", values: [1, 2, 1] }] };
		assertEqual([...drawChart({ ...AMOUNT, ...openDays }).querySelectorAll("chart-bucket")].map(({ className }) => className), ["", "", "unfinished"], "a bar");
		assertEqual([...drawChart({ ...LEVEL, ...openDays }).querySelectorAll("path")].map((pathNode) => [pathNode.getAttribute("class"), pathNode.getAttribute("d")]), [[null, "M16.6667 100L50 0"], ["unfinished", "M50 0L83.3333 100"]], "a line");
	},

	"what is below zero goes down from the line of zero"() {
		const drawnNode = drawChart({ ...AMOUNT, ...manyDays(1), sources: [{ id: "in", values: [6] }, { id: "out", values: [-2] }] });
		assertEqual([textsOf(drawnNode, "chart-scale > *"), stylesOf(drawnNode, "chart-bucket > i", "inset-block-end", "block-size")], [["6", "4", "2", "0", "-2"], ["25% 75%", "0% 25%"]], "the two parts");
		assertEqual(stylesOf(drawnNode, "chart-lines > .zero", "inset-block-end"), ["25%"], "the line of zero");
	},

	"the same figures stand in a table, where a gap is empty and a zero is a zero"() {
		const drawnNode = drawChart({ ...AMOUNT, ...manyDays(2), sources: [{ id: "hall", name: "Hall", values: [3, null] }, { id: "yard", name: "Yard", values: [0, 5] }] });
		showWay(drawnNode, "table");
		assertEqual([...drawnNode.querySelectorAll("tbody tr")].map((rowNode) => textsOf(rowNode, "td")), [["0", "3", "3"], ["5", "", "5"]], "the rows, with the greatest source first");
	},

	"a legend stands in rows from the edge, for a chart and for the bars by day"() {
		testStage.style.width = "480px";
		try {
			for (const legendNode of [
				drawChart({ ...AMOUNT, ...manyDays(2), sources: [{ id: "hall", values: [1, 2] }, { id: "yard", values: [1, 2] }] }).querySelector("chart-legend"),
				testStage.appendChild(blockNode({ kind: "day-bars", label: "Visits", groupings: [{ name: "room" }], rows: [{ day: "2026-05-04", room: "hall", value: 3 }, { day: "2026-05-04", room: "yard", value: 2 }] }, "0", {})).querySelector("bars-legend")]) {
				const [oneBox, otherBox] = [...legendNode.querySelectorAll("li:not(.legend-heads)")].map((itemNode) => itemNode.getBoundingClientRect());
				assertEqual([oneBox.left - legendNode.closest("view-block").getBoundingClientRect().left, oneBox.top === otherBox.top], [0, true], legendNode.localName);
			}
		} finally {
			testStage.style.width = "";
		}
	},

	"a short name in the legend stands in one line"() {
		const nameNodes = [...drawChart({ ...AMOUNT, ...manyDays(1), sources: ["Web", "App", "Shop desk"].map((sourceName) => ({ id: sourceName, name: sourceName, values: [5] })) }).querySelectorAll("chart-legend .show-part > span")];
		assertEqual(nameNodes.map((nameNode) => nameNode.getClientRects().length === 1 && nameNode.offsetHeight < 2 * parseFloat(getComputedStyle(nameNode).fontSize)), [true, true, true], "each name");
	},

	"a long name breaks in the legend, and its figure does not"() {
		testStage.style.width = "300px";
		try {
			const figureNode = drawChart({ ...AMOUNT, ...manyDays(1), sources: [{ id: "one", name: "A department with a very long name that goes on and on", values: [5571398] }, { id: "two", values: [1] }] }).querySelector("chart-legend b");
			assertEqual([figureNode.getClientRects().length, figureNode.offsetHeight < 1.5 * parseFloat(getComputedStyle(figureNode).fontSize) * 1.5], [1, true], "the figure stands in one line");
		} finally {
			testStage.style.width = "";
		}
	},

	"in the table every figure stands at the end of its column, and has a line below"() {
		for (const drawnNode of [
			drawChart({ ...AMOUNT, ...manyDays(2), sources: [{ id: "hall", values: [1, 2] }, { id: "yard", values: [1, 2] }] }),
			testStage.appendChild(blockNode({ kind: "day-bars", label: "Visits", groupings: [{ name: "room" }], rows: [{ day: "2026-05-04", room: "hall", value: 3 }, { day: "2026-05-04", room: "yard", value: 2 }] }, "0", {}))]) {
			drawnNode.dataset.kind === "chart" ? showWay(drawnNode, "table") : drawnNode.querySelector("details").open = true;
			const cellLooks = [...drawnNode.querySelectorAll("bars-table tbody tr:first-child > *")].map((cellNode) => getComputedStyle(cellNode)).map(({ textAlign, borderBottomWidth }) => `${textAlign} ${borderBottomWidth}`);
			assertEqual(cellLooks, ["start 1px", "end 1px", "end 1px", "end 1px"], drawnNode.dataset.kind);
		}
	},

	"the outer ends of a bar are round, up and down, and a full bar reaches the line of 100%"() {
		const roundEnds = (drawnNode) => [...drawnNode.querySelectorAll("chart-bucket > i")].map((partNode) => getComputedStyle(partNode)).map((partStyle) => [partStyle.borderTopLeftRadius, partStyle.borderBottomLeftRadius, partStyle.borderTopWidth, partStyle.borderBottomWidth].map(parseFloat).join(" "));
		assertEqual(roundEnds(drawChart({ ...AMOUNT, ...manyDays(1), sources: [{ id: "one", values: [6] }, { id: "two", values: [3] }, { id: "out", values: [-2] }] })), ["0 0 2 0", "4 0 0 0", "0 4 0 0"], "two parts up and one down");
	},

	"a source keeps its colour when the ranking changes, and in every chart of the page"() {
		const coloursOf = (figureById) => Object.fromEntries([...drawChart({ ...AMOUNT, ...manyDays(1), sources: Object.entries(figureById).map(([sourceId, oneFigure]) => ({ id: sourceId, values: [oneFigure] })) }).querySelectorAll("chart-legend li")].map((itemNode) => [itemNode.querySelector("span").textContent, itemNode.querySelector("i").dataset.series]));
		assertEqual(coloursOf({ ash: 9, birch: 5, cedar: 1 }), { ash: "1", birch: "2", cedar: "3" }, "at first the colours go by rank");
		assertEqual(coloursOf({ ash: 5, birch: 1, cedar: 9 }), { cedar: "3", ash: "1", birch: "2" }, "another ranking");
		assertEqual(coloursOf({ elm: 9, cedar: 5 }), { elm: "1", cedar: "3" }, "a new source takes the first colour that is free in its chart");
		assertEqual(coloursOf({ elm: 9, ash: 5 }), { elm: "1", ash: "2" }, "two of one colour never meet in one chart");
		assertEqual(coloursOf({ ash: 9, birch: 5 }), { ash: "1", birch: "2" }, "and a source that had to give way has its own again elsewhere");
	},

	"an average with its counts is joined by them, over sources, over buckets and in the rest"() {
		const { sourceRows, bucketRows, grandTotal } = chartFigures(WAITING);
		assertEqual([rowIds(sourceRows), roundRows(rowTotals(sourceRows)), roundRows(rowTotals(bucketRows)), roundRows([grandTotal])], [["phone", "desk"], [33.33, 17.5], [25, 20, 30], [24.29]], "no average of averages");
		const restRow = chartFigures({ ...WAITING, maxNamed: 1, leftOut: { sources: { count: 4, values: [5, 5, 5], counts: [2, 0, 2] } } }).sourceRows[1];
		assertEqual([restRow.rowCount, roundRows(restRow.figures), roundRows([restRow.rowTotal])], [5, [6.67, 20, 5], [11.25]], "the rest, with what the service left out");
		assertEqual(roundRows(rowTotals(chartFigures({ ...WAITING, overallValues: [1, 2, 3] }).bucketRows)), [1, 2, 3], "what the service says of all goes first");
		const { sourceRows: landRows, bucketRows: landBuckets } = chartFigures({ ...RATIO, categories: [{ id: "a" }, { id: "b" }, { id: "c" }], categoryOrder: "greatestFirst", maxNamed: 2, sources: [{ id: "low", values: [1, 9, 3], counts: [1, 1, 3] }, { id: "high", values: [5, 5, 5], counts: [1, 1, 1] }] });
		assertEqual([rowIds(landRows), rowIds(landBuckets), roundRows(rowTotals(landBuckets))], [["high", "low"], ["b", "c", "rest"], [7, 3.5, 3]], "categories stand by their average");
	},

	"an average joins the categories that the service left out"() {
		const { sourceRows, bucketRows, grandTotal } = chartFigures({ ...RATIO, categories: [{ id: "a" }], sources: [{ id: "one", values: [10], counts: [1] }], leftOut: { categories: { count: 4, values: [20], counts: [3] } } });
		assertEqual([rowTotals(sourceRows), rowTotals(bucketRows), grandTotal], [[17.5], [10, 20], 17.5], "by their counts");
	},

	"different things are counted by the service alone, for each source and for all"() {
		const { sourceRows, grandTotal } = chartFigures(VISITORS);
		assertEqual([rowTotals(sourceRows), grandTotal], [[9, 4], 11], "as sent, and never added");
		assertEqual(chartFigures({ ...VISITORS, maxNamed: 1, leftOut: { sources: { count: 2, values: [1, 1, 1], total: 2 } } }).sourceRows[1].rowTotal, null, "a rest that the chart made has none");
		assertEqual(chartFigures({ ...VISITORS, leftOut: { sources: { count: 2, values: [1, 1, 1], total: 2 } } }).sourceRows[2].rowTotal, 2, "a rest that the service made has its own");
	},

	"counts and totals that do not fit are an error"() {
		const [deskSource, phoneSource] = WAITING.sources;
		assertThrows({ ...AMOUNT, ...THREE_HOURS, sources: [deskSource] }, /counts.* never adds up/, "an amount with counts");
		assertThrows({ ...WAITING, sources: [deskSource, { id: "phone", values: [1, 2, 3] }] }, /phone has no counts/, "one source without");
		assertThrows({ ...WAITING, leftOut: { sources: { count: 1, values: [1, 1, 1] } } }, /leftOut.sources has no counts/, "the rest without");
		assertThrows({ ...WAITING, sources: [{ ...phoneSource, counts: [1] }] }, /counts of phone has 1 values/, "too few");
		assertThrows({ ...WAITING, sources: [{ id: "one", values: [1, 2, 3], counts: [1, null, 1] }] }, /counts of one lacks the count/, "a known value whose count is not known");
		assertThrows({ ...AMOUNT, ...THREE_HOURS, sources: [], overallTotal: 3 }, /overallTotal .* never adds up/, "an amount with a total of its own");
		assertThrows({ ...WAITING, overallTotal: 3 }, /counts or totals/, "both");
	},

	"the legend, the head and the table name an average and different things as what they are"() {
		const wordOf = (shownNode) => getComputedStyle(shownNode, "::before").content, legendOf = (drawnNode) => [...drawnNode.querySelectorAll("chart-legend .show-part")].map((partButton) => `${partButton.querySelector("span").textContent} ${partButton.querySelector("b").textContent}`);
		const headOf = (drawnNode) => textsOf(drawnNode, "chart-head > b").join(), headWords = (drawnNode) => [...drawnNode.querySelectorAll(".legend-heads > span")].map(wordOf);
		const waitingNode = drawChart({ ...WAITING, measure: { ...RATIO.measure, digits: 1 } }), visitorsNode = drawChart(VISITORS);
		assertEqual([headOf(waitingNode), legendOf(waitingNode), headWords(waitingNode)], ["24.3", ["phone 33.3", "desk 17.5"], ["\"Average\"", "\"Latest\"", "\"Least\"", "\"Greatest\""]], "averages");
		assertEqual([headOf(visitorsNode), legendOf(visitorsNode), headWords(visitorsNode)[0]], ["11", ["web 9", "app 4"], "\"Different\""], "different ones");
		const footOf = (drawnNode) => {
			showWay(drawnNode, "table");
			return [wordOf(drawnNode.querySelector("thead th:last-child > span")), wordOf(drawnNode.querySelector("tfoot th > span")), textsOf(drawnNode, "tfoot td")];
		};
		assertEqual(footOf(waitingNode), ["\"Average\"", "\"Average\"", ["33.3", "17.5", "24.3"]], "the table of averages");
		assertEqual(footOf(visitorsNode), ["\"Different\"", "\"Different\"", ["9", "4", "11"]], "the table of different ones");
		showWay(waitingNode, "lines");
		waitingNode.querySelector("chart-legend .show-part").click();
		assertEqual(headOf(waitingNode), "17.5", "without the hidden source, by the counts of the others");
		showWay(visitorsNode, "lines");
		const placeNode = visitorsNode.querySelector("chart-plot");
		pressKey(placeNode, "Home");
		assertEqual([headOf(visitorsNode), legendOf(visitorsNode)], ["5", ["web 5", "app 1"]], "one hour");
		pressKey(placeNode, "ArrowRight", true);
		assertEqual([headOf(visitorsNode), legendOf(visitorsNode)], ["", ["web –", "app –"]], "two hours together nobody can work out");
	},

	"the time before an average is joined by its own counts, and before different things by the service"() {
		const beforeOf = (chartData, compareWith) => drawChart({ ...chartData, measure: { ...RATIO.measure, digits: 1 }, compareWith: { name: "Before", moments: THREE_HOURS.moments, ...compareWith } });
		const pastOf = (drawnNode) => textsOf(drawnNode, "chart-legend .before-entry b").join(), waitingNode = beforeOf(WAITING, { sources: [{ id: "desk", values: [10, 40, 40], counts: [8, 1, 1] }, { id: "phone", values: [90, null, null], counts: [2, 0, 0] }] });
		assertEqual(pastOf(waitingNode), "28.3", "the whole time, by the counts");
		waitingNode.querySelector("chart-legend .show-part").click();
		assertEqual(pastOf(waitingNode), "16.0", "without the hidden source");
		const visitorsNode = beforeOf(VISITORS, { sources: [{ id: "web", values: [4, 4, 4], total: 6 }], overallValues: [4, 5, 6], overallTotal: 8 });
		assertEqual(pastOf(visitorsNode), "8.0", "as the service counted them");
		showWay(visitorsNode, "table");
		assertEqual(textsOf(visitorsNode, "tfoot td"), ["9.0", "4.0", "11.0", "8.0"], "and in the table");
	},

	"a table wider than its chart scrolls, and does not stand over the edge"() {
		const drawnNode = drawChart({ ...AMOUNT, ...manyDays(3), sources: Array.from({ length: 6 }, (emptySlot, sourceIndex) => ({ id: `s${sourceIndex}`, name: `A rather long name ${sourceIndex}`, values: [1, 2, 3] })) });
		drawnNode.style.inlineSize = "20em";
		showWay(drawnNode, "table");
		const tableNode = drawnNode.querySelector("bars-table");
		assertEqual([tableNode.getBoundingClientRect().right <= drawnNode.getBoundingClientRect().right + 1, tableNode.scrollWidth > tableNode.clientWidth], [true, true], "inside, and scrolling");
	},

	"figures taken at uneven moments count for the time they held"() {
		const levelTaken = { ...LEVEL, isUneven: true, eachLasts: "hour", takenUntil: "2026-05-04T13:30:00Z", moments: ["2026-05-04T10:30:00Z", "2026-05-04T10:45:00Z", "2026-05-04T11:30:00Z"] };
		const drawnNode = drawChart({ ...levelTaken, sources: [{ id: "one", values: [4, 8, 2] }] });
		showWay(drawnNode, "table");
		// 10 to 11: 4 and 8 for a quarter each. 11 to 12: 8 and 2 for a half each. Then 2 holds
		assertEqual(textsOf(drawnNode, "tbody td"), ["6", "5", "2", "2"], "by time, and never by how many were taken");
		const gapNode = drawChart({ ...levelTaken, sources: [{ id: "one", values: [4, null, 2] }, { id: "two", values: [1, null, null] }] });
		showWay(gapNode, "table");
		assertEqual(textsOf(gapNode, "tbody tr:nth-child(2) td"), ["2", "", "2"], "nothing taken counts for nothing");
		assertEqual(textsOf(gapNode, "tbody tr:nth-child(3) td"), ["2", "", "2"], "a bucket in which none held is a gap");
		const errorOf = (chartData) => textsOf(drawChart({ ...levelTaken, sources: [{ id: "one", values: [4, 8, 2] }], ...chartData }), "[role=alert]").join();
		assertEqual(errorOf({ ...RATIO, sources: [{ id: "one", values: [4, 8, 2], counts: [1, 1, 1] }] }), "Uneven moments have no counts, as a figure counts by the time it held", "two ways to weigh");
		assertEqual([errorOf(AMOUNT), errorOf({ eachLasts: "day" }), errorOf({ takenUntil: undefined }), errorOf({ moments: [...levelTaken.moments].reverse() }), errorOf({ eachLasts: 1 })], [
			"Uneven moments are for a measure that is not added over time", "Uneven moments go into buckets of minute, hour or a number of seconds, not day", "Uneven moments need takenUntil, not before the last one", "Uneven moments stand from the first to the last", "10800 buckets are too many, 5000 at most"
		], "what does not fit");
	},

	"hours, weekdays and ranges are groups in an order of their own, standing as columns"() {
		const groupsOf = (categories, valueCount, chartData) => {
			const drawnNode = drawChart({ ...AMOUNT, categories, sources: [{ id: "one", values: Array.from({ length: valueCount }, (emptySlot, valueIndex) => valueIndex + 1) }], ...chartData });
			const shownWay = waysOf(drawnNode)[1];
			shownWay && showWay(drawnNode, "table");
			return [shownWay, textsOf(drawnNode, "tbody th"), textsOf(drawnNode, "[role=alert]").join()];
		};
		assertEqual(groupsOf({ startsAt: 0, eachSpans: 10, unit: "ms" }, 3), ["columns", ["0 – 10 ms", "10 – 20 ms", "≥ 20 ms"], ""], "the last range is open");
		const [weekWay, weekNames] = groupsOf("weekdays", 7), [hourWay, hourNames] = groupsOf("hours", 24);
		assertEqual([weekWay, weekNames.length, weekNames[0], hourWay, hourNames.length, new Set(hourNames).size], ["columns", 7, new Date(Date.UTC(2024, 0, 1)).toLocaleDateString(document.documentElement.lang || undefined, { weekday: "long", timeZone: "UTC" }), "columns", 24, 24], "a week from Monday, and a day");
		assertEqual([groupsOf("weekdays", 6)[2], groupsOf("months", 12)[2], groupsOf({ startsAt: 0, eachSpans: 0 }, 2)[2], groupsOf("hours", 24, { categoryOrder: "greatestFirst" })[2]], [
			"one has 6 values for 7 buckets", "categories is a list, hours, weekdays or ranges, not months", "Ranges need startsAt, and eachSpans above zero", "hours, weekdays and ranges keep their order"
		], "what does not fit");
	},

	"the names below the columns stand in equal steps, and none over its neighbour"() {
		const marksOf = (categories, valueCount) => [...drawChart({ ...AMOUNT, categories, drawAs: "columns", sources: [{ id: "one", values: Array(valueCount).fill(2) }] }).querySelectorAll("chart-marks > *")];
		const placesOf = (markNodes) => markNodes.map((markNode) => markNode.style.getPropertyValue("--lt-place"));
		assertEqual([placesOf(marksOf("hours", 24)), placesOf(marksOf("weekdays", 7)).length], [["2.0833", "27.0833", "52.0833", "77.0833"], 4], "hours by six, and every other day");
		assertEqual(marksOf({ startsAt: 0, eachSpans: 10, unit: "ms" }, 3).map(({ textContent }) => textContent), ["0 – 10", "10 – 20", "≥ 20 ms"], "the unit once");
		const longMarks = marksOf(Array.from({ length: 5 }, (emptySlot, groupIndex) => ({ id: groupIndex, name: `A group with a name that is far too long ${groupIndex}` })), 5).map((markNode) => markNode.getBoundingClientRect());
		assertEqual(longMarks.slice(1).filter(({ left: markLeft }, markIndex) => markLeft < longMarks[markIndex].right), [], "long names are cut");
	},

	"a palette for states gives each state its own colour, whatever stands beside it"() {
		const statesOf = (sourceStates, chartData) => { const drawnNode = drawChart({ ...AMOUNT, ...manyDays(1), palette: "states", sources: sourceStates.map(([sourceId, stateName], sourceIndex) => ({ id: sourceId, state: stateName, values: [sourceIndex + 1] })), ...chartData }); return textsOf(drawnNode, "[role=alert]")[0] ?? [...drawnNode.querySelectorAll("chart-legend [data-series]")].map((seriesNode) => seriesNode.dataset.series).join(); };
		assertEqual([statesOf([["done"], ["running"], ["waiting"], ["queued"], ["failed"], ["suspended"]]), statesOf([["failed"], ["running"]]), statesOf([["a", "check-warning"], ["b", "check-well"]])], ["state-ok-1,state-ok-2,state-ask-1,state-ask-2,state-bad-1,state-bad-2", "state-bad-1,state-ok-2", "state-ask-1,state-ok-1"], "by its ID or its state, in the order sent");
		assertEqual([statesOf([["skipped"], ["failed"], ["held"]]), statesOf([["skipped"], ["held"], ["lost"]]), statesOf([["done"], ["a", "check-well"]])], ["state-calm-1,state-bad-1,state-calm-2", "The palette states has no colour left for lost", "The palette states has no colour left for a"], "states nobody knows are calm, and none looks like another");
		const pieNode = drawChart({ ...AMOUNT, drawAs: "pie", palette: "states", categories: [{ id: "f", name: "Failed", state: "failed" }, { id: "d", name: "Done", state: "done" }], sources: [{ id: "runs", values: [2, 9] }] });
		assertEqual([...pieNode.querySelectorAll("chart-legend [data-series]")].map((seriesNode) => seriesNode.dataset.series).sort(), ["state-bad-1", "state-ok-1"], "categories that are states, in a pie");
		const legendNode = drawChart({ ...AMOUNT, ...manyDays(1), palette: "states", sources: [{ id: "failed", values: [1] }, { id: "x", state: "done", name: "Finished", values: [2] }, { id: "skipped", values: [3] }] }).querySelector("chart-legend");
		assertEqual([textsOf(legendNode, ".show-part > span"), [...legendNode.querySelectorAll(".show-part > span > .state")].map((stateNode) => stateNode.dataset.state)], [["", "Finished", "skipped"], ["failed"]], "a state with no name says its own word");
		assertEqual(getComputedStyle(legendNode.querySelector(".state"), "::after").content, "\"Failed\"", "in the language of the page");
		const ownWords = document.head.appendChild(document.createElement("style"));
		ownWords.textContent = `@layer mlt.lang { [data-state="failed"]::after { content: "broken off"; } }`;
		assertEqual(getComputedStyle(legendNode.querySelector(".state"), "::after").content, "\"broken off\"", "and the words of an application win");
		ownWords.remove();
	},

	"a palette for a scale or for two directions keeps the order as given, and the colour follows the place"() {
		const orderedSources = (sourceCount) => Array.from({ length: sourceCount }, (emptySlot, sourceIndex) => ({ id: `step${sourceIndex}`, name: `Step ${sourceIndex}`, values: [sourceIndex === 1 ? 0 : sourceIndex + 1] }));
		const partsOf = (chartData) => [...drawChart({ ...AMOUNT, ...manyDays(1), ...chartData }).querySelectorAll("chart-legend li")].filter((itemNode) => itemNode.querySelector("i[data-series]")).map((itemNode) => `${itemNode.querySelector(".show-part > span").textContent.trim()} ${itemNode.querySelector("i").dataset.series}`);
		assertEqual(partsOf({ palette: "scale", sources: orderedSources(3) }), ["Step 0 scale-1", "Step 1 scale-4", "Step 2 scale-7"], "an order from least to most, and an empty step stays");
		assertEqual(partsOf({ palette: "split", sources: orderedSources(4) }).map((partText) => partText.slice(7)), ["split-1", "split-3", "split-5", "split-7"], "an even number has no middle");
		assertEqual(partsOf({ palette: "split", sources: orderedSources(7) }).map((partText) => partText.slice(-1)), ["1", "2", "3", "4", "5", "6", "7"], "seven steps");
		assertEqual(partsOf({ palette: "scale", sources: orderedSources(2), leftOut: { sources: { count: 3, values: [4] } } }).map((partText) => partText.split(" ").at(-1)), ["scale-1", "scale-7", "other"], "the rest is no step");
		assertEqual(textsOf(drawChart({ ...AMOUNT, ...manyDays(1), palette: "scale", sources: orderedSources(8) }), "[role=alert]"), ["A palette scale has 7 steps at most, not 8"], "no more than can be told apart");
		assertEqual(textsOf(drawChart({ ...AMOUNT, ...manyDays(1), palette: "rainbow", sources: orderedSources(2) }), "[role=alert]"), ["The palette of a chart is scale, split or states, not rainbow"], "a name nobody knows");
	},

	"a chart names nine sources at most, as there are nine colours"() {
		const drawnNode = drawChart({ ...AMOUNT, ...THREE_HOURS, maxNamed: 20, sources: manySources(30) });
		assertEqual([...drawnNode.querySelectorAll("chart-legend li i")].map(({ dataset }) => dataset.series), ["1", "2", "3", "4", "5", "6", "7", "8", "9", "other"], "the colours");
	},

	"whole days are written as days"() {
		const spanOf = (startHour, hourCount) => textsOf(drawChart({ ...AMOUNT, eachLasts: "hour", moments: Array.from({ length: hourCount }, (emptySlot, hourIndex) => new Date(2026, 4, 4, startHour + hourIndex).toISOString()), sources: [{ id: "hall", values: Array(hourCount).fill(1) }] }), "chart-head > span")[0].replace(/\s/g, " ");
		assertEqual([spanOf(0, 24), spanOf(0, 48), spanOf(9, 3)], ["May 4, 2026", "May 4 – 5, 2026", "May 4, 2026, 9:00 AM – 12:00 PM"], "the span");
	},

	"categories are bars beside their names, stacked by source, each with its sum"() {
		const drawnNode = drawChart({ ...AMOUNT, categories: [{ id: "nz", name: "New Zealand" }, { id: "lv", name: "Latvia" }, { id: "de", name: "Germany" }], categoryOrder: "greatestFirst", sources: [{ id: "web", name: "Web", values: [1, 6, null] }, { id: "app", name: "App", values: [2, 2, null] }] });
		assertEqual(textsOf(drawnNode, "chart-rows tr").map((rowText) => rowText.replace(/\s/g, " ")), ["Latvia8", "New Zealand3", "Germany–"], "the greatest first, and nothing known last");
		assertEqual(stylesOf(drawnNode, "chart-track > i", "inset-inline-start", "inline-size"), ["0% 75%", "75% 25%", "0% 12.5%", "12.5% 25%"], "the parts");
		assertEqual([textsOf(drawnNode, "chart-head > *"), drawnNode.querySelectorAll("chart-frame, svg").length, textsOf(drawnNode, "chart-legend b")], [["11"], 0, ["7", "4"]], "the sum on top, no axis, and the legend");
		const oneNode = drawChart({ ...AMOUNT, ...WEEK_DAYS, sources: [{ id: "visits", values: [1, 9, null, 4, 5, 0, 30] }] });
		assertEqual([oneNode.querySelectorAll("chart-rows tr").length, oneNode.querySelectorAll("details, chart-legend").length], [7, 0], "with one source the chart is its own table");
	},

	"a name stands in one line where there is room, breaks between its words where not, and leaves room for the bar"() {
		const rowsData = { ...AMOUNT, categories: [{ id: "bih", name: "Bosnia and Herzegovina" }, { id: "lv", name: "Latvia" }], sources: [{ id: "visits", values: [5, 3] }] };
		const looksAt = (stageWidth) => {
			testStage.style.width = stageWidth;
			try {
				const drawnNode = drawChart(rowsData), nameNode = drawnNode.querySelector("chart-rows th > span"), rowsWidth = drawnNode.querySelector("chart-rows").getBoundingClientRect().width;
				return [Math.round(nameNode.getBoundingClientRect().height / parseFloat(getComputedStyle(nameNode).fontSize) / 1.4), drawnNode.querySelector("chart-track").getBoundingClientRect().width > rowsWidth * .4];
			} finally {
				testStage.style.width = "";
			}
		};
		assertEqual([looksAt("640px"), looksAt("300px")], [[1, true], [2, true]], "lines of the name, and the bar");
	},

	"a mark of time stays in the middle of its bucket, and inside the plot"() {
		testStage.style.width = "400px";
		try {
			const drawnNode = drawChart({ ...AMOUNT, ...WEEK_DAYS, drawAs: "columns", sources: [{ id: "visits", values: [1, 2, 3, 4, 5, 6, 7] }] }), marksBox = drawnNode.querySelector("chart-marks").getBoundingClientRect();
			const [firstMark] = drawnNode.querySelectorAll("chart-marks > *"), [firstBucket] = drawnNode.querySelectorAll("chart-bucket"), middleOf = ({ left: leftEdge, right: rightEdge }) => (leftEdge + rightEdge) / 2;
			assertEqual(Math.abs(middleOf(firstMark.getBoundingClientRect()) - middleOf(firstBucket.getBoundingClientRect())) < 1 || Math.abs(firstMark.getBoundingClientRect().left - marksBox.left) < 1, true, "the first mark");
			firstMark.textContent = "A very long name of a day";
			assertEqual(Math.abs(firstMark.getBoundingClientRect().left - marksBox.left) < 1, true, "a long one begins with the plot");
			const lastMark = [...drawnNode.querySelectorAll("chart-marks > *")].at(-1);
			lastMark.textContent = "A very long name of a day";
			assertEqual(Math.abs(lastMark.getBoundingClientRect().right - marksBox.right) < 1, true, "and ends with it");
		} finally {
			testStage.style.width = "";
		}
	},

	"a ratio by category has a bar for each source, side by side, and no sum"() {
		const drawnNode = drawChart({ measure: { kind: "percent", addsUp: "never" }, categories: [{ id: "nz", name: "New Zealand" }, { id: "lv", name: "Latvia" }], sources: [{ id: "web", values: [50, 100] }, { id: "app", values: [25, null] }] });
		assertEqual([drawnNode.querySelectorAll("chart-track").length, stylesOf(drawnNode, "chart-track > i", "inset-inline-start", "inline-size"), drawnNode.querySelectorAll("chart-head, chart-legend b").length], [4, ["0% 50%", "0% 25%", "0% 100%"], 0], "the bars");
		assertEqual([...drawnNode.querySelectorAll("chart-rows td:last-child")].map((cellNode) => textsOf(cellNode, "span")), [["50%", "25%"], ["100%", "–"]], "each with its figure");
	},

	"what is below zero lies on the other side of zero"() {
		assertEqual(stylesOf(drawChart({ ...AMOUNT, categories: [{ id: "one" }, { id: "two" }], sources: [{ id: "change", values: [-.5, -.25] }] }), "chart-track > i", "inset-inline-start", "inline-size"), ["0% 100%", "50% 50%"], "with nothing above zero");
		assertEqual(stylesOf(drawChart({ ...AMOUNT, categories: [{ id: "up" }, { id: "down" }], sources: [{ id: "change", values: [30, -10] }] }), "chart-track > i", "inset-inline-start", "inline-size"), ["25% 75%", "0% 25%"], "the bars");
	},

	"columns stand in the order given, with a scale and a few names"() {
		const drawnNode = drawChart({ ...AMOUNT, ...WEEK_DAYS, drawAs: "columns", sources: [{ id: "visits", values: [1, 9, null, 4, 5, 0, 10] }] });
		assertEqual([textsOf(drawnNode, "chart-scale > *"), textsOf(drawnNode, "chart-marks > *"), drawnNode.querySelectorAll("chart-bucket").length, drawnNode.querySelectorAll("chart-bucket.unknown").length], [["10", "8", "6", "4", "2", "0"], WEEK_DAYS.categories.filter((emptySlot, dayIndex) => dayIndex % 2 === 0).map(({ name }) => name), 7, 1], "a week");
		assertEqual(drawChart({ ...RATIO, ...WEEK_DAYS, drawAs: "columns", sources: [{ id: "visits", values: [1, 9, null, 4, 5, 0, 10] }] }).querySelectorAll("chart-bucket > i").length, 5, "one ratio may stand too");
	},

	"a pie is the whole, by source or by category, and says every part"() {
		const pieData = { ...AMOUNT, categories: [{ id: "pie-nz", name: "New Zealand" }, { id: "pie-lv", name: "Latvia" }], drawAs: "pie", sources: [{ id: "pie-web", name: "Web", values: [30, 10] }, { id: "pie-app", name: "App", values: [20, 40] }] };
		const slicesOf = (drawnNode) => pathsOf(drawnNode.querySelector("chart-pie"));
		const byCategory = drawChart(pieData), bySource = drawChart({ ...pieData, pieBy: "source" });
		assertEqual([slicesOf(byCategory), textsOf(byCategory, "chart-legend li")], [["M50 50L50 0A50 50 0 0 1 50 100Z", "M50 50L50 100A50 50 0 0 1 50 0Z"], ["New Zealand5050%", "Latvia5050%"]], "by category");
		assertEqual([slicesOf(bySource), textsOf(bySource, "chart-legend li")], [["M50 50L50 0A50 50 0 1 1 20.6107 90.4508Z", "M50 50L20.6107 90.4508A50 50 0 0 1 50 0Z"], ["App6060%", "Web4040%"]], "by source");
		assertEqual(textsOf(drawChart({ ...LEVEL, ...manyDays(2), drawAs: "pie", sources: [{ id: "one", values: [5, 3] }, { id: "two", values: [9, 1] }] }), "chart-head > b, chart-legend b"), ["4", "3", "1"], "a level over time by its latest figure");
		assertEqual(slicesOf(drawChart({ ...pieData, pieBy: "source", sources: [{ id: "pie-web", values: [1, 1] }] })), ["M50 0A50 50 0 1 1 50 100A50 50 0 1 1 50 0Z"], "one part alone is a full circle");
		assertEqual(drawChart({ ...pieData, categories: manySources(30).map(({ id }) => ({ id })), sources: [{ id: "pie-web", values: manySources(30).map((emptySlot, partIndex) => partIndex + 1) }] }).querySelectorAll("chart-pie path").length, 10, "nine and the rest");
	},

	"the figures of a pie stand in line beside it"() {
		testStage.style.width = "640px";
		try {
			const drawnNode = drawChart({ ...AMOUNT, ...manyDays(1), drawAs: "pie", sources: [{ id: "one", name: "A name of some length", values: [1200] }, { id: "two", name: "Bo", values: [3] }] });
			const [oneEdge, otherEdge] = [...drawnNode.querySelectorAll("chart-legend b")].map((figureNode) => Math.round(figureNode.getBoundingClientRect().right)), pieBox = drawnNode.querySelector("svg").getBoundingClientRect(), legendBox = drawnNode.querySelector("chart-legend").getBoundingClientRect();
			assertEqual([oneEdge === otherEdge, legendBox.left > pieBox.right, legendBox.top < pieBox.bottom], [true, true, true], "the figures, and the place of the legend");
		} finally {
			testStage.style.width = "";
		}
	},

	"what cannot be a pie is drawn as it would be with nothing said"() {
		assertEqual([{ ...RATIO, ...manyDays(2), sources: [{ id: "one", values: [1, 2] }] }, { ...AMOUNT, ...manyDays(2), sources: [{ id: "one", values: [1, -2] }] }, { ...AMOUNT, ...manyDays(2), sources: [{ id: "one", values: [0, 0] }] }, { ...RATIO, ...WEEK_DAYS, sources: [{ id: "one", values: [1, 2, 3, 4, 5, 6, 7] }] }]
			.map((chartData) => drawChart({ ...chartData, drawAs: "pie" })).map((drawnNode) => [drawnNode.querySelectorAll("chart-pie path").length, drawnNode.querySelector("chart-plot, chart-rows").localName].join(" ")), ["0 chart-plot", "0 chart-plot", "0 chart-plot", "0 chart-rows"], "a ratio, a figure below zero, nothing at all");
		assertEqual(["lines", "columns"].map((drawAs, askIndex) => /drawAs/.test(textsOf(drawChart({ ...AMOUNT, ...askIndex === 0 ? WEEK_DAYS : manyDays(7), drawAs, sources: [{ id: "one", values: [1, 2, 3, 4, 5, 6, 7] }] }), "[role=alert]")[0])), [true, true], "lines are for time, columns for categories");
	},

	"with more than six sources of a ratio every bar still has its own figure"() {
		const drawnNode = drawChart({ ...RATIO, categories: [{ id: "north" }], sources: manySources(12).map(({ id }, sourceIndex) => ({ id, values: [sourceIndex + 1] })) });
		assertEqual([textsOf(drawnNode, "chart-rows td:last-child > span"), stylesOf(drawnNode, "chart-track > i", "inline-size").map((barSize) => Math.round(parseFloat(barSize) * .12))], [["12", "11", "10", "9", "8", "7", "–"], [12, 11, 10, 9, 8, 7]], "six and the rest");
	},

	"the moment that is pointed at has its figures on top and in the legend"() {
		const drawnNode = drawChart({ ...AMOUNT, ...manyDays(3), sources: [{ id: "hall", values: [3, 4, 2] }, { id: "yard", values: [1, null, 0] }] }), plotNode = drawnNode.querySelector("chart-plot");
		const shownNow = () => [...textsOf(drawnNode, "chart-head > *"), ...textsOf(drawnNode, "chart-legend b"), [...drawnNode.querySelectorAll("chart-bucket")].findIndex((bucketNode) => bucketNode.matches(".pointed"))], restingView = shownNow();
		assertEqual([restingView, plotNode.tabIndex, plotNode.getAttribute("role"), plotNode.getAttribute("aria-label"), drawnNode.querySelector("chart-head").getAttribute("role")], [["May 1 – 3, 2026", "10", "9", "1", -1], 0, "group", "Visits", "status"], "at rest");
		pointAt(plotNode, 1, 3);
		assertEqual(shownNow(), ["May 2, 2026", "4", "4", "–", 1], "by the mouse");
		plotNode.dispatchEvent(new PointerEvent("pointerleave", { pointerType: "mouse" }));
		assertEqual(shownNow(), restingView, "it goes");
		pressKey(plotNode, "ArrowRight");
		pressKey(plotNode, "End");
		pressKey(plotNode, "ArrowRight");
		assertEqual(shownNow(), ["May 3, 2026", "2", "2", "0", 2], "by keys, and it stops at the last");
		pressKey(plotNode, "Escape");
		assertEqual(shownNow(), restingView, "a key ends it");
		const backKey = new KeyboardEvent("keydown", { key: "ArrowLeft", altKey: true, bubbles: true, cancelable: true });
		plotNode.dispatchEvent(backKey);
		assertEqual([shownNow(), backKey.defaultPrevented], [restingView, false], "a key with a modifier is of the browser");
		pressKey(plotNode, "Home");
		plotNode.dispatchEvent(new FocusEvent("blur"));
		assertEqual(shownNow(), restingView, "and so does leaving");
	},

	"charts of the same time follow each other, by the moment and not by the place"() {
		testStage.replaceChildren();
		const [firstNode, laterNode, hourNode, landNode] = [{ ...AMOUNT, ...manyDays(3), sources: [{ id: "one", values: [1, 2, 3] }] }, { ...RATIO, eachLasts: "day", moments: ["2026-05-02", "2026-05-03", "2026-05-04"], sources: [{ id: "two", values: [20, 30, 40] }] }, { ...AMOUNT, ...THREE_HOURS, sources: [{ id: "one", values: [5, 5, 5] }] }, { ...AMOUNT, ...WEEK_DAYS, drawAs: "columns", sources: [{ id: "one", values: [1, 1, 1, 1, 1, 1, 1] }] }].map((chartData) => drawChart(chartData));
		const headsNow = () => [firstNode, laterNode, hourNode, landNode].map((drawnNode) => textsOf(drawnNode, "chart-head > b").join()), restingHeads = headsNow(), plotNode = firstNode.querySelector("chart-plot");
		pointAt(plotNode, 2, 3);
		assertEqual([headsNow(), laterNode.querySelector("chart-head").getAttribute("aria-live"), firstNode.querySelector("chart-head").getAttribute("aria-live")], [["3", "30", "15", "7"], "off", null], "May 3 in both, and only one of them is read aloud");
		pointAt(plotNode, 0, 3);
		assertEqual(headsNow(), ["1", "", "15", "7"], "a moment that the other one does not have");
		plotNode.dispatchEvent(new PointerEvent("pointerleave", { pointerType: "mouse" }));
		assertEqual([headsNow(), laterNode.querySelector("chart-head").getAttribute("aria-live")], [restingHeads, "off"], "it goes in both, and the other one stays silent");
		pressKey(laterNode.querySelector("chart-plot"), "Home");
		assertEqual([laterNode, firstNode].map((drawnNode) => drawnNode.querySelector("chart-head").getAttribute("aria-live")), [null, "off"], "until it is pointed at itself");
	},

	"a mouse chooses a stretch of time, the chart draws it alone, and a button brings the whole time back"() {
		const drawnNode = drawChart({ ...AMOUNT, ...manyDays(6), isLastUnfinished: true, sources: [{ id: "one", values: [10, 2, 3, 4, 50, 60] }, { id: "two", values: [1, 1, 1, 1, 1, 1] }] }), plotNode = drawnNode.querySelector("chart-plot"), wholeView = ["May 1 – 6, 2026", "135", 6, 0];
		assertEqual(stretchOf(drawnNode), wholeView, "at rest");
		pointAt(plotNode, 1, 6, "pointerdown");
		pointAt(plotNode, 3, 6);
		assertEqual([stretchOf(drawnNode), stylesOf(drawnNode, "chart-chosen", "inset-inline-start", "inline-size"), textsOf(drawnNode, "chart-legend b")], [["May 2 – 4, 2026", "12", 6, 0], ["16.6667% 50%"], ["9", "3"]], "while it is chosen");
		pointAt(plotNode, 3, 6, "pointerup");
		assertEqual([stretchOf(drawnNode), textsOf(drawnNode, "chart-legend b"), drawnNode.querySelectorAll("chart-chosen").length], [["May 2 – 4, 2026", "12", 3, 1], ["9", "3"], 0], "the stretch alone");
		assertEqual([textsOf(drawnNode, "chart-scale > span")[0], textsOf(drawnNode, "chart-marks > span").length, drawnNode.querySelectorAll("chart-bucket.unfinished").length], ["5", 3, 0], "a scale and marks of its own, and no unfinished bucket");
		pointAt(plotNode, 0, 3);
		assertEqual(stretchOf(drawnNode).slice(0, 2), ["May 2, 2026", "3"], "it is pointed at inside");
		drawnNode.querySelectorAll("chart-legend .show-part")[1].click();
		plotNode.dispatchEvent(new PointerEvent("pointerleave", { pointerType: "mouse" }));
		assertEqual(stretchOf(drawnNode), ["May 2 – 4, 2026", "9", 3, 1], "with a hidden source");
		drawnNode.querySelectorAll("chart-legend .show-part")[1].click();
		drawnNode.querySelector(".whole-time").click();
		assertEqual([stretchOf(drawnNode), drawnNode.querySelectorAll("chart-bucket.unfinished").length], [wholeView, 1], "the whole time");
	},

	"a stretch is chosen backwards and let go outside the plot, and a click chooses nothing"() {
		const drawnNode = drawChart({ ...AMOUNT, ...manyDays(6), sources: [{ id: "one", values: [1, 2, 3, 4, 5, 6] }] }), plotNode = drawnNode.querySelector("chart-plot");
		pointAt(plotNode, 4, 6, "pointerdown");
		pointAt(plotNode, 4, 6, "pointerup");
		assertEqual(stretchOf(drawnNode)[2], 6, "a click");
		pointAt(plotNode, 4, 6, "pointerdown");
		plotNode.dispatchEvent(new PointerEvent("pointerleave", { pointerType: "mouse" }));
		document.dispatchEvent(new PointerEvent("pointermove", { pointerType: "mouse", pointerId: 1, clientX: -500 }));
		document.dispatchEvent(new PointerEvent("pointerup", { pointerType: "mouse", pointerId: 1, clientX: -500 }));
		assertEqual(stretchOf(drawnNode), ["May 1 – 5, 2026", "15", 5, 1], "to the first bucket");
		pointAt(plotNode, 1, 5, "pointerdown");
		pointAt(plotNode, 3, 5);
		plotNode.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true, pointerType: "mouse", pointerId: 1 }));
		pointAt(plotNode, 3, 5, "pointerup");
		assertEqual(stretchOf(drawnNode), ["May 1 – 5, 2026", "15", 5, 1], "a cancelled one, and one stretch inside another");
		plotNode.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "mouse", pointerId: 1, button: 2, clientX: plotNode.getBoundingClientRect().left }));
		pointAt(plotNode, 3, 5);
		pointAt(plotNode, 3, 5, "pointerup");
		assertEqual(stretchOf(drawnNode)[2], 5, "the other button is of the browser");
	},

	"a level says its latest figure of the stretch, and a ratio has no sum"() {
		const [levelNode, ratioNode] = [LEVEL, RATIO].map((oneMeasure) => drawChart({ ...oneMeasure, ...manyDays(4), sources: [{ id: "one", values: [10, 20, 30, 40] }, { id: "two", values: [1, 2, 3, 4] }] }));
		for (const drawnNode of [levelNode, ratioNode]) {
			pressKey(drawnNode.querySelector("chart-plot"), "Home");
			pressKey(drawnNode.querySelector("chart-plot"), "ArrowRight", true);
			pressKey(drawnNode.querySelector("chart-plot"), "Enter");
			drawnNode.querySelector("chart-plot").dispatchEvent(new FocusEvent("blur"));
		}
		assertEqual([levelNode, ratioNode].map((drawnNode) => [textsOf(drawnNode, "chart-head > b").join(), textsOf(drawnNode, "chart-legend b")]), [["22", ["20", "2"]], ["", ["20", "2"]]], "the second day");
	},

	"two fingers choose what is between them, and one finger only points"() {
		const drawnNode = drawChart({ ...AMOUNT, ...manyDays(6), sources: [{ id: "one", values: [1, 2, 3, 4, 5, 6] }] }), plotNode = drawnNode.querySelector("chart-plot");
		pointAt(plotNode, 1, 6, "pointerdown", "touch", 7);
		pointAt(plotNode, 3, 6, "pointermove", "touch", 7);
		assertEqual([stretchOf(drawnNode)[1], drawnNode.querySelectorAll("chart-chosen").length], ["4", 0], "one finger");
		pointAt(plotNode, 5, 6, "pointerdown", "touch", 8);
		pointAt(plotNode, 2, 6, "pointermove", "touch", 7);
		assertEqual([stretchOf(drawnNode)[1], drawnNode.querySelectorAll("chart-chosen").length], ["18", 1], "two fingers");
		pointAt(plotNode, 2, 6, "pointerup", "touch", 7);
		pointAt(plotNode, 5, 6, "pointerup", "touch", 8);
		assertEqual(stretchOf(drawnNode), ["May 3 – 6, 2026", "18", 4, 1], "the stretch");
	},

	"the keys choose a stretch too"() {
		const drawnNode = drawChart({ ...AMOUNT, ...manyDays(6), sources: [{ id: "one", values: [1, 2, 3, 4, 5, 6] }] }), plotNode = drawnNode.querySelector("chart-plot");
		pressKey(plotNode, "Home");
		pressKey(plotNode, "ArrowRight");
		pressKey(plotNode, "ArrowRight", true);
		pressKey(plotNode, "ArrowRight", true);
		assertEqual(stretchOf(drawnNode).slice(0, 3), ["May 2 – 4, 2026", "9", 6], "chosen");
		pressKey(plotNode, "ArrowLeft", true);
		pressKey(plotNode, "ArrowLeft", true);
		assertEqual([stretchOf(drawnNode).slice(0, 2), drawnNode.querySelectorAll("chart-chosen").length], [["May 2, 2026", "2"], 0], "back to one");
		pressKey(plotNode, "End", true);
		pressKey(plotNode, "Escape");
		assertEqual(stretchOf(drawnNode), ["May 1 – 6, 2026", "21", 6, 0], "left alone");
		pressKey(plotNode, "End");
		pressKey(plotNode, "ArrowLeft", true);
		pressKey(plotNode, "Enter");
		assertEqual(stretchOf(drawnNode), ["May 5 – 6, 2026", "11", 2, 1], "drawn");
		drawnNode.querySelector(".whole-time").focus();
		drawnNode.querySelector(".whole-time").click();
		assertEqual(document.activeElement === plotNode, true, "the button goes, and the focus is on the plot");
	},

	"a stretch is shown in the other charts of the same time too"() {
		testStage.replaceChildren();
		const [firstNode, laterNode, apartNode, hourNode] = [[manyDays(5), 5], [{ eachLasts: "day", moments: ["2026-05-03", "2026-05-04", "2026-05-05", "2026-05-06"] }, 4], [{ eachLasts: "day", moments: ["2026-07-01", "2026-07-02"] }, 2], [THREE_HOURS, 3]].map(([timeData, bucketCount]) => drawChart({ ...AMOUNT, ...timeData, sources: [{ id: "one", values: Array(bucketCount).fill(1) }] }));
		const countsNow = () => [firstNode, laterNode, apartNode, hourNode].map((drawnNode) => drawnNode.querySelectorAll("chart-bucket").length);
		const plotNode = firstNode.querySelector("chart-plot");
		pointAt(plotNode, 1, 5, "pointerdown");
		pointAt(plotNode, 4, 5);
		pointAt(plotNode, 4, 5, "pointerup");
		assertEqual([countsNow(), textsOf(laterNode, "chart-head > span").join()], [[4, 3, 2, 3], "May 3 – 5, 2026"], "each shows what it has of that time");
		pressKey(laterNode.querySelector("chart-plot"), "Home");
		assertEqual(textsOf(firstNode, "chart-head > span").join(), "May 3, 2026", "a moment is still the same moment");
		laterNode.querySelector(".whole-time").click();
		assertEqual(countsNow(), [5, 4, 2, 3], "the whole time in all");
	},

	"an opened rest has the figures of the stretch"() {
		const drawnNode = drawChart({ ...AMOUNT, ...manyDays(3), maxNamed: 1, sources: [{ id: "one", values: [90, 90, 90] }, { id: "two", values: [1, 2, 3] }] }), restNode = drawnNode.querySelector("details.rest-members"), plotNode = drawnNode.querySelector("chart-plot");
		restNode.open = true;
		restNode.dispatchEvent(new Event("toggle"));
		pressKey(plotNode, "End");
		pressKey(plotNode, "ArrowLeft", true);
		pressKey(plotNode, "Enter");
		assertEqual(textsOf(restNode, "li b"), ["5"], "of the last two days");
	},

	"a chart offers only the ways to look that fit its measure"() {
		const twoSources = [{ id: "one", values: [1, 2] }, { id: "two", values: [3, 4] }], twoPlaces = { categories: [{ id: "a" }, { id: "b" }], sources: twoSources };
		const offeredWays = (chartData) => waysOf(drawChart(chartData));
		assertEqual(offeredWays({ ...AMOUNT, ...manyDays(2), sources: twoSources }), ["bars areas lines pie table share", "bars"], "an amount over time");
		assertEqual(offeredWays({ ...LEVEL, ...manyDays(2), sources: twoSources }), ["bars areas lines pie table share", "lines"], "a level");
		assertEqual(offeredWays({ ...RATIO, ...manyDays(2), sources: twoSources }), ["lines table", "lines"], "a ratio");
		assertEqual(offeredWays({ ...AMOUNT, ...manyDays(2), sources: [{ id: "one", values: [1, -2] }, { id: "two", values: [3, 4] }] }), ["bars lines table", "bars"], "with a figure below zero");
		assertEqual(offeredWays({ ...AMOUNT, ...manyDays(2), sources: [{ id: "one", values: [1, 2] }] }), ["bars areas lines table", "bars"], "one source is no pie and no share");
		assertEqual(offeredWays({ ...AMOUNT, ...twoPlaces }), ["bars pie table share", "bars"], "by category");
		assertEqual(offeredWays({ ...AMOUNT, ...twoPlaces, drawAs: "columns" }), ["columns bars pie table share", "columns"], "categories that the service draws as columns");
		assertEqual(offeredWays({ ...RATIO, ...twoPlaces }), ["", ""], "bars that say all their figures have no other way");
	},

	"a press on a way draws the chart so, and the focus and the hidden sources stay"() {
		const drawnNode = drawChart({ ...AMOUNT, ...manyDays(3), sources: [{ id: "one", values: [1, 2, 3] }, { id: "two", values: [4, 5, 6] }] }), linesButton = drawnNode.querySelector("chart-ways [data-way=lines]");
		drawnNode.querySelectorAll("chart-legend .show-part")[1].click();
		pressKey(drawnNode.querySelector("chart-plot"), "End");
		pressKey(drawnNode.querySelector("chart-plot"), "ArrowLeft", true);
		pressKey(drawnNode.querySelector("chart-plot"), "Enter");
		linesButton.focus();
		linesButton.click();
		assertEqual([drawnNode.querySelectorAll("chart-plot.lines").length, drawnNode.querySelectorAll("chart-bucket").length, document.activeElement === linesButton, waysOf(drawnNode)[1]], [1, 0, true, "lines"], "as lines");
		assertEqual([textsOf(drawnNode, "chart-head > *"), [...drawnNode.querySelectorAll("chart-legend .show-part")].map((partButton) => partButton.getAttribute("aria-pressed"))], [["May 2 – 3, 2026", "11"], ["true", "false"]], "the same source is hidden, in the same stretch");
		showWay(drawnNode, "table");
		assertEqual([drawnNode.querySelectorAll("chart-frame, chart-legend, chart-head").length, textsOf(drawnNode, "bars-table tbody tr:first-child td")], [0, ["4", "1", "5"]], "the table has all sources and the whole time");
		showWay(drawnNode, "bars");
		assertEqual(stretchOf(drawnNode).slice(0, 3), ["May 2 – 3, 2026", "11", 2], "and back");
		assertEqual([...drawnNode.querySelectorAll("chart-ways button")].map((wayButton) => getComputedStyle(wayButton, "::after").content), ["Bars", "Areas", "Lines", "Pie", "Table", "Share"].map((wayWord) => `"${wayWord}"`), "the words");
	},

	"the share fills every bucket, and a pie and a table have none"() {
		const drawnNode = drawChart({ ...AMOUNT, ...manyDays(2), sources: [{ id: "one", values: [1, 2] }, { id: "two", values: [3, 6] }] });
		showWay(drawnNode, "share");
		assertEqual([textsOf(drawnNode, "chart-scale > *")[0], waysOf(drawnNode)[1]], ["100%", "bars share"], "as a share");
		showWay(drawnNode, "pie");
		assertEqual(waysOf(drawnNode), ["bars areas lines pie table", "pie"], "a pie is a share itself");
		showWay(drawnNode, "areas");
		assertEqual([waysOf(drawnNode)[1], textsOf(drawnNode, "chart-scale > *")[0]], ["areas share", "100%"], "it is kept meanwhile");
		showWay(drawnNode, "share");
		assertEqual(textsOf(drawnNode, "chart-scale > *")[0], "8", "and goes with a second press");
	},

	"a chart with an ID is drawn anew as a person left it"() {
		const chartData = { id: "kept-visits", ...AMOUNT, ...manyDays(3), sources: [{ id: "one", values: [1, 2, 3] }, { id: "two", values: [4, 5, 6] }] }, firstNode = drawChart(chartData);
		firstNode.querySelectorAll("chart-legend .show-part")[0].click();
		pressKey(firstNode.querySelector("chart-plot"), "End");
		pressKey(firstNode.querySelector("chart-plot"), "ArrowLeft", true);
		pressKey(firstNode.querySelector("chart-plot"), "Enter");
		showWay(firstNode, "areas");
		const laterNode = drawChart({ ...chartData, moments: ["2026-05-02", "2026-05-03", "2026-05-04"], sources: [{ id: "new", values: [90, 90, 90] }, { id: "one", values: [2, 3, 1] }, { id: "two", values: [5, 6, 1] }] });
		assertEqual([waysOf(laterNode)[1], textsOf(laterNode, "chart-head > *"), [...laterNode.querySelectorAll("chart-legend [aria-pressed=false] > span")].map(({ textContent }) => textContent)], ["areas", ["May 2 – 3, 2026", "185"], ["two"]], "with newer figures");
		assertEqual(waysOf(drawChart({ ...chartData, ...RATIO }))[1], "lines", "a way that does not fit any more is left");
		assertEqual(stretchOf(drawChart({ ...chartData, moments: ["2026-06-01", "2026-06-02", "2026-06-03"] }))[3], 0, "and so is a stretch that is gone");
		const [otherNode, namelessNode] = [{ ...chartData, id: "kept-other" }, { ...chartData, id: undefined }].map((otherData) => drawChart(otherData));
		assertEqual([waysOf(otherNode)[1], waysOf(namelessNode)[1]], ["bars", "bars"], "another chart is its own");
	},

	"an application hears which way a person chose, and chooses one itself"() {
		const heardCommands = [], hearCommand = ({ detail: { command: commandName, argument: commandArgument, ...commandRest } }) => heardCommands.push([commandName, commandArgument ?? commandRest]);
		const drawnNode = testStage.appendChild(blockNode({ kind: "chart", label: "Visits", ...AMOUNT, ...manyDays(2), sources: [{ id: "one", values: [1, 2] }, { id: "two", values: [3, 4] }] }, "page/3", { chartCommand: "chart-way" }));
		testStage.addEventListener("mlt:command", hearCommand);
		showWay(drawnNode, "lines");
		showWay(drawnNode, "lines");
		testStage.removeEventListener("mlt:command", hearCommand);
		assertEqual([heardCommands.length, heardCommands[0][0], JSON.stringify(heardCommands[0]).includes('"chart":"page/3"') && JSON.stringify(heardCommands[0]).includes('"drawAs":"lines"')], [1, "chart-way", true], "told once");
		const waysNode = drawnNode.querySelector("chart-ways");
		waysNode.mltInput({ chart: "page/3", drawAs: "bars", isPartOfWhole: true });
		assertEqual(waysOf(drawnNode)[1], "bars share", "from outside");
		waysNode.mltInput({ chart: "page/4", drawAs: "lines" });
		waysNode.mltInput({ chart: "page/3", drawAs: "columns" });
		assertEqual(waysOf(drawnNode)[1], "bars share", "for another chart, or a way it does not have");
	},

	"the table has the sum of each column, where it may be added, and its heads stay"() {
		const twoSources = [{ id: "one", values: [1, 2, 3] }, { id: "two", values: [4, null, 6] }];
		const footOf = (chartData) => {
			const drawnNode = drawChart(chartData);
			showWay(drawnNode, "table");
			return [textsOf(drawnNode, "tfoot td"), textsOf(drawnNode, "tbody tr:first-child td"), [...drawnNode.querySelectorAll("thead th:last-child > span")].map((wordNode) => getComputedStyle(wordNode, "::before").content)];
		};
		assertEqual(footOf({ ...AMOUNT, ...manyDays(3), sources: twoSources }), [["10", "6", "16"], ["4", "1", "5"], ['"Total"']], "an amount");
		assertEqual(footOf({ ...LEVEL, ...manyDays(3), sources: twoSources })[0], [], "a level is not added over time");
		assertEqual(footOf({ ...RATIO, ...manyDays(3), overallValues: [2, 2, 5], sources: twoSources }), [[], ["4", "1", "2"], ['"All together"']], "a ratio has the figure of the service for all together");
		assertEqual(footOf({ ...AMOUNT, categories: [{ id: "a" }, { id: "b" }], sources: twoSources.map((sourceData) => ({ ...sourceData, values: sourceData.values.slice(1) })) })[0], ["6", "5", "11"], "by category");
		const drawnNode = drawChart({ ...AMOUNT, ...manyDays(3), sources: twoSources });
		pressKey(drawnNode.querySelector("chart-plot"), "End");
		pressKey(drawnNode.querySelector("chart-plot"), "ArrowLeft", true);
		pressKey(drawnNode.querySelector("chart-plot"), "Enter");
		showWay(drawnNode, "table");
		assertEqual([[...drawnNode.querySelectorAll("tbody tr")].map((rowNode) => rowNode.matches(".aside")), textsOf(drawnNode, "tfoot td")], [[true, false, false], ["6", "5", "11"]], "a chosen stretch is added alone, and the other rows step back");
		assertEqual(["tr.aside", "tr.aside > td"].map((cellPath) => Number(getComputedStyle(drawnNode.querySelector(cellPath)).opacity)).reduce((oneOpacity, otherOpacity) => oneOpacity * otherOpacity) >= .6, true, "and stay readable");
		assertEqual(["thead th", "tbody th", "tfoot td"].map((cellPath) => getComputedStyle(drawnNode.querySelector(cellPath)).position), ["sticky", "sticky", "sticky"], "the heads and the sums stay in sight");
		assertEqual(["tbody th", "tfoot th"].map((cellPath) => getComputedStyle(drawnNode.querySelector(cellPath)).textAlign), ["start", "start"], "the word of the sums stands under the names of the rows");
		showWay(drawnNode, "pie");
		assertEqual([textsOf(drawnNode, "chart-head > *"), textsOf(drawnNode, "chart-legend b"), drawnNode.querySelector(".whole-time").hidden], [["May 2 – 3, 2026", "11"], ["6", "5"], false], "a pie folds the stretch alone");
		drawnNode.querySelector(".whole-time").click();
		assertEqual([textsOf(drawnNode, "chart-head > *"), textsOf(drawnNode, "chart-legend small"), document.activeElement === drawnNode.querySelector(".show-part")], [["May 1 – 3, 2026", "16"], ["62.5%", "37.5%"], true], "and goes back to the whole time");
	},

	async "the table is copied as CSV, with plain figures"() {
		const writtenTexts = [], ownClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
		Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (writtenText) => { writtenTexts.push(writtenText); } } });
		try {
			for (const chartData of [
				{ ...AMOUNT, ...THREE_HOURS, sources: [{ id: "one", name: 'Hall, "big"', values: [1200.5, null, 0] }, { id: "two", name: "=1+1", values: [1, 2, 3] }], leftOut: { sources: { count: 4, values: [null, 1, null] } } },
				{ ...AMOUNT, ...manyDays(1), sources: Array.from({ length: 11 }, (emptySlot, sourceIndex) => ({ id: `t${sourceIndex}`, values: [sourceIndex < 9 ? 90 : 1] })), leftOut: { sources: { count: 2, values: [5] } } },
				{ ...LEVEL, categories: [{ id: "a", name: "-5" }, { id: "b" }], sources: [{ id: "one", values: [-1, 2] }, { id: "two", values: [3, 4] }] },
				{ ...AMOUNT, ...manyDays(1), palette: "states", sources: [{ id: "failed", values: [1] }, { id: "done", values: [2] }] }]) {
				const drawnNode = drawChart(chartData);
				showWay(drawnNode, "table");
				drawnNode.querySelector("value-copy > button").click();
				await new Promise((resolveWait) => setTimeout(resolveWait));
				assertEqual(drawnNode.querySelectorAll("value-copy.copied").length, 1, "it says so");
			}
		} finally {
			ownClipboard ? Object.defineProperty(navigator, "clipboard", ownClipboard) : delete navigator.clipboard;
		}
		assertEqual(writtenTexts.pop().split("\r\n")[0].split(",").slice(1, 3), ["Failed", "Done"], "a state by its word");
		assertEqual(writtenTexts.map((writtenText) => writtenText.split("\r\n")), [
			[',"Hall, ""big""",\'=1+1,The Rest 4,Total', "2026-05-04T10:00:00Z,1200.5,1,,1201.5", "2026-05-04T11:00:00Z,,2,1,3", "2026-05-04T12:00:00Z,0,3,,3", "Total,1200.5,6,1,1207.5"],
			[",t0,t1,t2,t3,t4,t5,t6,t7,t8,t9,t10,The Rest 2,Total", "2026-05-01,90,90,90,90,90,90,90,90,90,1,1,5,817"],
			[",two,one,Total", "'-5,3,-1,2", "b,4,2,6", "Total,7,1,8"]
		], "quoted where needed, no text is a formula, and a gap is empty");
	},

	"a sentence says what the eye sees first"() {
		const factsOf = (drawnNode) => [...drawnNode.querySelectorAll("chart-sentence > span")].map((factNode) => `${getComputedStyle(factNode, "::before").content} ${factNode.textContent}`);
		const drawnNode = drawChart({ ...AMOUNT, ...manyDays(3), sources: [{ id: "one", name: "One", values: [1, 2, 9] }, { id: "two", name: "Two", values: [4, null, 6] }] });
		assertEqual(factsOf(drawnNode), ['"Greatest: " One 12', '"Highest: " May 3, 2026 15', '"Lowest: " May 2, 2026 2'], "of a trend");
		drawnNode.querySelectorAll("chart-legend .show-part")[0].click();
		assertEqual(factsOf(drawnNode), ['"Highest: " May 3, 2026 6', '"Lowest: " May 1, 2026 4'], "of what is shown, where a gap is not the lowest");
		assertEqual(drawnNode.querySelector("chart-sentence").getBoundingClientRect().width, 1, "it is read, and not seen");
		assertEqual(factsOf(drawChart({ ...RATIO, ...manyDays(2), sources: [{ id: "one", values: [1, 2] }, { id: "two", values: [4, 1] }] })), ['"Greatest: " one 2'], "a ratio has no highest of all together");
	},

	"a small chart drops its switches and its scale, then its legend, and never its figure"() {
		const drawnNode = drawChart({ ...AMOUNT, ...manyDays(3), sources: [{ id: "one", values: [1, 2, 3] }, { id: "two", values: [4, 5, 6] }] });
		const seenParts = (stageWidth) => {
			testStage.style.width = stageWidth;
			return ["chart-ways", "chart-scale", "chart-marks", "chart-legend", "chart-plot", "chart-head > b"].map((partPath) => Math.min(1, drawnNode.querySelector(partPath).getClientRects().length)).join("");
		};
		try {
			assertEqual([seenParts("640px"), seenParts("340px"), seenParts("220px"), seenParts("120px")], ["111111", "111111", "000111", "000011"], "a page, a phone, a small panel, a cell");
			assertEqual(["900px", "340px", "220px", "120px"].map((stageWidth) => [seenParts(stageWidth), drawnNode.querySelector("chart-plot").offsetHeight][1]).every((plotHeight, sizeIndex, plotHeights) => sizeIndex === 0 || plotHeight < plotHeights[sizeIndex - 1]), true, "and is lower each time");
		} finally {
			testStage.style.width = "";
		}
	},

	"a ratio has the latest figure of all together on top, and with none a small chart keeps its legend"() {
		const ratioData = { ...RATIO, ...manyDays(3), sources: [{ id: "one", values: [1, 2, 3] }, { id: "two", values: [4, 5, 6] }] }, withWhole = drawChart({ ...ratioData, overallValues: [2, 3, 5] });
		assertEqual(textsOf(withWhole, "chart-head > b"), ["5"], "the latest");
		withWhole.querySelector("chart-legend .show-part").click();
		assertEqual(textsOf(withWhole, "chart-head > b"), [], "none for a part of them, as nobody can compute it");
		assertEqual(textsOf(drawChart({ ...RATIO, categories: [{ id: "a" }, { id: "b" }], overallValues: [1, 2], sources: ratioData.sources.map((sourceData) => ({ ...sourceData, values: [1, 2] })) }), "chart-head > b"), [], "categories have no latest");
		testStage.style.width = "120px";
		try {
			assertEqual([drawChart(ratioData), drawChart({ ...ratioData, overallValues: [2, 3, 5] })].map((drawnNode) => drawnNode.querySelector("chart-legend").getClientRects().length), [1, 0], "in a cell");
		} finally {
			testStage.style.width = "";
		}
	},

	"a limit line stands at its figure with its name, and the scale reaches it"() {
		const chartData = { ...AMOUNT, ...manyDays(2), limitLines: [{ name: "Paid for", value: 90, state: "failed" }, { value: 30 }], sources: [{ id: "one", values: [10, 20] }, { id: "two", values: [30, 40] }] }, drawnNode = drawChart(chartData);
		assertEqual([textsOf(drawnNode, "chart-scale > *")[0], stylesOf(drawnNode, "chart-limit", "inset-block-end"), textsOf(drawnNode, "chart-limit"), [...drawnNode.querySelectorAll("chart-limit")].map(({ dataset }) => dataset.state ?? "")], ["100", ["90%", "30%"], ["Paid for 90", "30"], ["failed", ""]], "over bars");
		drawnNode.querySelectorAll("chart-legend .show-part")[0].click();
		assertEqual(stylesOf(drawnNode, "chart-limit", "inset-block-end"), ["90%", "30%"], "it stays when a source is hidden");
		showWay(drawnNode, "share");
		assertEqual(drawnNode.querySelectorAll("chart-limit").length, 0, "a share has no limit in figures");
		showWay(drawnNode, "share");
		showWay(drawnNode, "pie");
		assertEqual(drawnNode.querySelectorAll("chart-limit").length, 0, "and a pie has none");
		assertEqual(stylesOf(drawChart({ ...RATIO, ...manyDays(2), limitLines: [{ value: 0 }], sources: [{ id: "one", values: [40, 50] }] }), "chart-limit", "inset-block-end"), ["0%"], "lines begin where the limit is");
		assertEqual(drawChart({ ...chartData, limitLines: [{ value: "90" }] }).querySelectorAll("[role=alert]").length, 1, "a limit that is no number is an error");
	},

	"an event stands at its moment, and is named when it is pointed at"() {
		const drawnNode = drawChart({ ...AMOUNT, ...THREE_HOURS, events: [{ moment: "2026-05-04T11:30:00Z", name: "Deploy", state: "done" }, { moment: "2026-05-04T11:45:00Z", name: "Restart" }, { moment: "2026-05-04T09:00:00Z", name: "Before" }, { moment: "2026-05-04T13:00:00Z", name: "After" }], sources: [{ id: "one", values: [1, 2, 3] }] });
		assertEqual(stylesOf(drawnNode, "chart-event", "inset-inline-start"), ["50%", "58.3333%"], "two are in this time");
		const plotNode = drawnNode.querySelector("chart-plot"), namedNow = () => textsOf(drawnNode, "chart-head > small");
		assertEqual(namedNow(), [], "at rest");
		pointAt(plotNode, 1, 3);
		assertEqual([namedNow(), drawnNode.querySelectorAll("chart-event.pointed").length, drawnNode.querySelector("chart-head").lastElementChild.localName], [["Deploy", "Restart"], 2, "b"], "pointed at, and the figure stays at the end");
		pointAt(plotNode, 2, 3);
		assertEqual([namedNow(), drawnNode.querySelectorAll("chart-event.pointed").length], [[], 0], "beside them");
		pressKey(plotNode, "End");
		pressKey(plotNode, "ArrowLeft", true);
		pressKey(plotNode, "Enter");
		assertEqual(stylesOf(drawnNode, "chart-event", "inset-inline-start"), ["25%", "37.5%"], "in a chosen stretch");
		assertEqual(stylesOf(drawChart({ ...LEVEL, ...manyDays(4), events: [{ moment: "2026-05-02", name: "Move" }], sources: [{ id: "one", values: [1, 2, 3, 4] }] }), "chart-event", "inset-inline-start"), ["37.5%"], "an event of a whole day stands in the middle of it");
	},

	"the time before is drawn weaker, compared by place"() {
		const chartData = {
			...AMOUNT, ...manyDays(3), sources: [{ id: "one", name: "One", values: [2, 3, 4] }, { id: "two", name: "Two", values: [4, 5, 6] }],
			compareWith: { name: "The days before", moments: ["2026-04-28", "2026-04-29"], sources: [{ id: "two", values: [10, 2] }, { id: "one", values: [6, null] }] }
		}, drawnNode = drawChart(chartData), plotNode = drawnNode.querySelector("chart-plot");
		const beforePaths = () => [...drawnNode.querySelectorAll(".time-before path")].map((pathNode) => `${pathNode.dataset.series} ${pathNode.getAttribute("d")}`), beforeEntry = () => textsOf(drawnNode, "chart-legend .before-entry > *").filter(Boolean);
		assertEqual([textsOf(drawnNode, "chart-scale > *")[0], beforePaths(), beforeEntry()], ["20", ["before M16.6667 20L50 90"], ["The days before", "18"]], "over bars one line of all together, on the same scale, and a missing day is a gap");
		assertEqual([textsOf(drawnNode, "chart-head > *"), drawnNode.querySelectorAll("chart-bucket").length], [["May 1 – 3, 2026", "24"], 3], "no change is counted against a time with a gap");
		pointAt(plotNode, 1, 3);
		assertEqual([beforeEntry(), textsOf(drawnNode, "chart-head > *")], [["The days before", "Apr 29, 2026", "2"], ["May 2, 2026", "+300%", "8"]], "at a moment, with how it changed");
		pointAt(plotNode, 2, 3);
		assertEqual([beforeEntry(), textsOf(drawnNode, "chart-head > *")], [["The days before", "–"], ["May 3, 2026", "10"]], "where there is none before");
		plotNode.dispatchEvent(new PointerEvent("pointerleave", { pointerType: "mouse" }));
		drawnNode.querySelectorAll("chart-legend .show-part")[0].click();
		assertEqual([beforePaths(), beforeEntry()], [["before M16.6667 0Z"], ["The days before", "6"]], "a hidden source is hidden there too");
		drawnNode.querySelectorAll("chart-legend .show-part")[0].click();
		const boxesOf = (...boxPaths) => boxPaths.map((boxPath) => drawnNode.querySelector(boxPath).getBoundingClientRect()).map((nodeBox) => [nodeBox.left, nodeBox.width, nodeBox.height].map(Math.round).join(" "));
		assertEqual([new Set(boxesOf("chart-plot", ".time-before")).size, drawnNode.querySelector("chart-bucket > i").offsetWidth > 4], [1, true], "it lies over the whole plot, and the bars keep their room");
		showWay(drawnNode, "areas");
		assertEqual([getComputedStyle(drawnNode.querySelector(".time-before path")).fill, drawnNode.querySelectorAll(".time-before path").length], ["none", 1], "over areas it is a line and no area");
		showWay(drawnNode, "lines");
		assertEqual(new Set(boxesOf("chart-plot", "chart-plot > svg:first-child", ".time-before")).size, 1, "both lie over each other");
		assertEqual(beforePaths().map((pathText) => pathText.split(" ")[0]), [...drawnNode.querySelectorAll("chart-plot > svg:first-child > path")].map(({ dataset }) => dataset.series), "a line has its own line before, in its colour");
		showWay(drawnNode, "table");
		assertEqual([textsOf(drawnNode, "thead th"), textsOf(drawnNode, "tbody tr:first-child td"), textsOf(drawnNode, "tbody tr:last-child td")], [["", "Two", "One", "", "The days before"], ["4", "2", "6", "16"], ["6", "4", "10", ""]], "in the table");
		for (const wayName of ["pie", "bars", "share"]) {
			showWay(drawnNode, wayName);
			assertEqual(drawnNode.querySelectorAll(".time-before, .before-entry").length, wayName === "bars" ? 2 : 0, wayName);
		}
		const oneNode = drawChart({ ...LEVEL, ...manyDays(2), sources: [{ id: "one", values: [2, 3] }], isLastUnfinished: true, compareWith: { name: "Before", moments: ["2026-04-28", "2026-04-29"], sources: [{ id: "one", values: [1, 6] }] } });
		assertEqual([textsOf(oneNode, "chart-legend .before-entry b"), textsOf(oneNode, "chart-head > *"), oneNode.querySelectorAll("chart-legend .show-part").length], [["6"], ["May 1 – 2, 2026", "3"], 0], "one source has this entry alone, and a day that is not over is not compared");
	},

	"a long time is thinned, and its peaks and gaps stay"() {
		const minuteCount = 6000, startTime = Date.UTC(2026, 4, 4) / 1000, moments = Array.from({ length: minuteCount }, (emptySlot, minuteIndex) => startTime + minuteIndex * 60);
		const longData = { measure: { kind: "number", addsUp: "notOverTime" }, eachLasts: "minute", moments, sources: [
			{ id: "one", values: moments.map((oneMoment, minuteIndex) => minuteIndex === 3333 ? 1000 : minuteIndex === 1111 ? null : 400 + minuteIndex % 7) },
			{ id: "two", values: moments.map((oneMoment, minuteIndex) => minuteIndex === 4444 ? 0 : 100) }] };
		const drawnNode = drawChart(longData), pathsNow = () => [...drawnNode.querySelectorAll("chart-plot path")].map((pathNode) => pathNode.getAttribute("d"));
		assertEqual(pathsNow().map((pathText) => pathText.split("L").length < 2600), [true, true], "fewer points than buckets");
		assertEqual([pathsNow()[0].includes("L55.5583 0L"), pathsNow()[1].includes("L74.075 100L"), pathsNow()[0].split("M").length - 1], [true, true, 2], "the greatest, the least, and the gap");
		showWay(drawnNode, "areas");
		assertEqual(new Set(pathsNow().map((pathText) => pathText.replace(/Z$/, "").split(/[ML]/).length)).size <= 2, true, "the areas meet at the same moments");
		assertEqual(waysOf(drawnNode), ["areas lines pie table share", "areas"], "bars have no room");
		assertEqual(waysOf(drawChart({ ...longData, measure: AMOUNT.measure, sources: [{ id: "one", values: moments.map(() => -1) }] })), ["lines table", "lines"], "and with a figure below zero there are lines");
		pointAt(drawnNode.querySelector("chart-plot"), 3333, minuteCount);
		assertEqual(textsOf(drawnNode, "chart-legend b"), ["1,000", "100"], "pointing finds every bucket");
	},

	"new figures come in, and the focus and what is pointed at stay"() {
		const chartData = (firstDay, ...figureLists) => ({ ...AMOUNT, eachLasts: "day", moments: figureLists[0].map((oneFigure, dayIndex) => `2026-05-0${firstDay + dayIndex}`), sources: figureLists.map((values, sourceIndex) => ({ id: `new-${sourceIndex}`, values })) });
		const drawnNode = drawChart(chartData(1, [1, 2, 3], [4, 5, 6])), bodyNode = drawnNode.querySelector("chart-body"), linesButton = drawnNode.querySelector("[data-way=lines]");
		drawnNode.querySelector("chart-plot").focus();
		pressKey(drawnNode.querySelector("chart-plot"), "End");
		pressKey(drawnNode.querySelector("chart-plot"), "ArrowLeft");
		bodyNode.mltUpdate(chartData(2, [2, 3, 7], [5, 6, 8]));
		assertEqual([document.activeElement === drawnNode.querySelector("chart-plot"), textsOf(drawnNode, "chart-head > *"), drawnNode.querySelectorAll("chart-bucket.pointed").length], [true, ["May 2, 2026", "7"], 1], "the same moment");
		assertEqual(linesButton === drawnNode.querySelector("[data-way=lines]"), true, "the switches stand where they stood");
		const secondButton = drawnNode.querySelectorAll(".show-part")[1];
		secondButton.focus();
		secondButton.click();
		bodyNode.mltUpdate(chartData(2, [2, 3, 70], [5, 6, 8]));
		const focusedButton = document.activeElement;
		assertEqual([focusedButton.matches(".show-part"), focusedButton.textContent.startsWith("new-0"), focusedButton.getAttribute("aria-pressed")], [true, true, "false"], "the same source, though it is the greatest now");
		bodyNode.mltUpdate({ ...chartData(2, [2, 3, 7]), drawAs: "rings" });
		assertEqual(drawnNode.querySelectorAll("[role=alert], chart-plot").length, 1, "an error stands there");
		bodyNode.mltUpdate(chartData(2, [2, 3, 7]));
		assertEqual([drawnNode.querySelectorAll("[role=alert]").length, waysOf(drawnNode)[0]], [0, "bars areas lines table"], "until good figures come, with the ways that fit them");
		const emptyNode = drawChart(chartData(1, [null, null]));
		emptyNode.querySelector("chart-body").mltUpdate(chartData(1, [1, 2], [3, 4]));
		assertEqual([waysOf(emptyNode)[1], emptyNode.querySelectorAll("chart-bucket").length], ["bars", 2], "and where nothing was");
	},

	async "updateBlock changes a drawn block in place"() {
		const { updateBlock } = await import("../src/mlt261-blocks/index.js");
		const chartData = (...values) => ({ kind: "chart", title: "Visits", ...AMOUNT, ...manyDays(values.length), sources: [{ id: "one", values }] }), drawnNode = drawChart(chartData(1, 2)), plotNode = drawnNode.querySelector("chart-plot"), linesButton = drawnNode.querySelector("[data-way=lines]");
		updateBlock(drawnNode, chartData(1, 2, 3), "0", {});
		assertEqual([drawnNode.isConnected, linesButton === drawnNode.querySelector("[data-way=lines]"), plotNode.isConnected, drawnNode.querySelectorAll("chart-bucket").length], [true, true, false, 3], "newer figures come into the chart that stands");
		updateBlock(drawnNode, { ...chartData(1, 2), title: "Calls" }, "0", {});
		assertEqual([textsOf(drawnNode, "h2"), drawnNode.querySelectorAll("chart-bucket").length], [["Calls"], 2], "another title");
		updateBlock(drawnNode, { kind: "text", id: "note", text: "None today" }, "0", {});
		assertEqual([drawnNode.dataset.kind, drawnNode.dataset.id, drawnNode.textContent], ["text", "note", "None today"], "another kind");
		updateBlock(drawnNode, chartData(4, 5), "0", {});
		assertEqual([drawnNode.dataset.kind, "id" in drawnNode.dataset, drawnNode.querySelectorAll("chart-bucket").length], ["chart", false, 2], "and a chart again");
	},

	"a source too small to be seen stands in the rest, and a pinned one never"() {
		const rowsOf = (figureList, moreData) => chartFigures({ ...AMOUNT, ...manyDays(1), sources: figureList.map((oneFigure, sourceIndex) => ({ id: `s${sourceIndex}`, values: [oneFigure] })), ...moreData }).sourceRows.map(({ isRest, isAll, rowId, rowCount }) => isRest ? `${isAll ? "all" : "rest"} ${rowCount}` : rowId);
		const againstWhole = { smallAgainst: "whole" };
		assertEqual(rowsOf([60, 34, 3, 2, 1], againstWhole), ["s0", "s1", "rest 3"], "below a twenty-fifth of all");
		assertEqual(rowsOf([60, 32, 4, 4], againstWhole), ["s0", "s1", "s2", "s3"], "a twenty-fifth is seen");
		assertEqual([rowsOf([50, 34, 2, 1.5, 1]), rowsOf([50, 34, 2, 1.5])], [["s0", "s1", "s2", "rest 2"], ["s0", "s1", "s2", "s3"]], "below a twenty-fifth of the greatest, and one alone keeps its name");
		assertEqual([rowsOf(Array.from({ length: 40 }, () => 5), againstWhole), rowsOf(Array.from({ length: 40 }, () => 5)).at(-1)], [["all 40"], "rest 31"], "with nobody left to name the grey one is all");
		assertEqual(rowsOf([60, 34, 3, 2, 1], { ...againstWhole, pinnedSources: ["s4", "gone"] }), ["s0", "s1", "s4", "rest 2"], "a pinned one is named, in its rank");
		assertEqual(rowsOf([50, 40, 30, 20], { maxNamed: 2, pinnedSources: ["s3"] }), ["s0", "s3", "rest 2"], "and takes the place of the least");
		assertEqual(rowsOf([60, -34, 30, -1, 1], againstWhole), ["s0", "s2", "s1", "rest 2"], "below zero the size counts");
		assertEqual(rowsOf([60, 34, 3, 2, 1], { maxNamed: Infinity }).length, 5, "with no limit all are named");
	},

	"a source with nothing in the time shown is left out before the limit is counted"() {
		const rowsOf = (someData) => chartFigures(someData).sourceRows.map(({ isRest, rowId, rowCount }) => isRest ? `rest ${rowCount}` : rowId);
		const withEmpty = [{ id: "one", values: [5, 6, 7] }, { id: "zero", values: [0, 0, 0] }, { id: "none", values: [null, null, null] }, { id: "both", values: [5, -5, 0] }];
		assertEqual(rowsOf({ ...AMOUNT, ...THREE_HOURS, sources: withEmpty, rankBy: "sum" }), ["one", "both"], "of an amount, and what goes up and down is something");
		assertEqual(rowsOf({ ...AMOUNT, ...THREE_HOURS, sources: withEmpty, maxNamed: 1 }), ["one", "rest 1"], "the rest does not count it");
		assertEqual(rowsOf({ ...RATIO, ...THREE_HOURS, sources: withEmpty }).includes("zero"), true, "no errors at all is something");
		assertEqual(rowsOf({ ...RATIO, ...THREE_HOURS, sources: withEmpty }).includes("none"), false, "and not known is not");
		assertEqual(rowsOf({ ...AMOUNT, ...THREE_HOURS, sources: withEmpty.slice(1, 3) }), ["zero", "none"], "where all have nothing they stay");
		assertEqual(rowsOf({ ...AMOUNT, ...THREE_HOURS, sources: withEmpty, pinnedSources: ["zero"] }).includes("zero"), true, "a pinned one stays");
		assertEqual(rowsOf({ ...AMOUNT, ...THREE_HOURS, sources: withEmpty, maxNamed: Infinity }).length, 4, "and a copy has every one");
	},

	"a service gives the figure of a rest that nobody can add"() {
		const givenData = { ...RATIO, ...THREE_HOURS, sources: [{ id: "one", values: [5, 6, 7] }, { id: "two", values: [1, 2, 3] }], leftOut: { sources: { count: 8, values: [4, null, 2] } } };
		assertEqual(chartFigures(givenData).sourceRows.at(-1).figures, [4, null, 2], "as it was sent");
		assertEqual(chartFigures({ ...givenData, maxNamed: 1 }).sourceRows.at(-1).figures, [null, null, null], "not known, where the chart puts one more into it");
		assertEqual(chartFigures({ ...givenData, leftOut: { sources: { count: 8 } } }).sourceRows.at(-1).figures, [null, null, null], "nor with a count alone");
		assertThrows({ ...givenData, leftOut: { sources: { count: 8, values: [4] } } }, /leftOut.sources has 1 values for 3/, "one for each bucket");
	},

	"who is small depends on the form"() {
		const drawnNode = drawChart({ ...AMOUNT, ...manyDays(2), sources: Array.from({ length: 30 }, (emptySlot, sourceIndex) => ({ id: `f${sourceIndex}`, values: [10, 10] })) }), legendCount = () => drawnNode.querySelectorAll("chart-legend .show-part").length;
		assertEqual([legendCount(), drawnNode.querySelectorAll(".chart-rest.all").length], [10, 0], "bars name nine");
		showWay(drawnNode, "areas");
		assertEqual([legendCount(), drawnNode.querySelectorAll("chart-legend .chart-rest.all, summary .chart-rest.all").length], [0, 1], "in areas nobody is seen, and all stand as one with no legend");
		assertEqual(drawChart({ ...RATIO, categories: [{ id: "a" }], sources: Array.from({ length: 9 }, (emptySlot, sourceIndex) => ({ id: `r${sourceIndex}`, values: [50] })) }).querySelectorAll("chart-legend .show-part").length, 7, "bars side by side name six");
	},

	"a person finds a source in the rest and pins it"() {
		const chartData = { kind: "chart", id: "pin-case", ...AMOUNT, ...manyDays(2), sources: Array.from({ length: 24 }, (emptySlot, sourceIndex) => ({ id: `host-${sourceIndex}`, values: [100 - sourceIndex, 1] })) }, drawnNode = drawChart(chartData);
		const restNode = () => drawnNode.querySelector(".rest-members"), memberNames = () => textsOf(restNode(), "li > span"), legendNames = () => textsOf(drawnNode, "chart-legend .show-part > span");
		restNode().open = true;
		restNode().dispatchEvent(new Event("toggle"));
		const findNode = () => restNode().querySelector("input[type=search]"), findMember = (findText) => { findNode().value = findText; findNode().dispatchEvent(new Event("input", { bubbles: true })); };
		assertEqual([memberNames().length, legendNames().length], [15, 10], "at rest");
		findMember("HOST-2");
		assertEqual(memberNames(), ["host-20", "host-21", "host-22", "host-23"], "found by a part of the name");
		restNode().querySelectorAll(".pin-source")[1].click();
		assertEqual([legendNames().slice(-3), memberNames(), restNode().open], [["host-7", "host-21", "15"], ["host-20", "host-22", "host-23"], true], "it is named now, and the list stands as it was");
		const pinnedButton = () => drawnNode.querySelector("chart-legend .pin-source");
		assertEqual([drawnNode.querySelectorAll("chart-legend .pin-source").length, pinnedButton().getAttribute("aria-pressed"), pinnedButton().closest("li").textContent.includes("host-21")], [1, "true", true], "its line lets it go");
		assertEqual(textsOf(drawChart(chartData), "chart-legend .show-part > span").includes("host-21"), true, "drawn anew it stays");
		findMember("nobody");
		assertEqual([memberNames(), restNode().querySelectorAll(".find-none").length], [[], 1], "nothing found is said");
		pinnedButton().focus();
		pinnedButton().click();
		assertEqual([legendNames().includes("host-21"), pinnedButton(), drawnNode.contains(document.activeElement)], [false, null, true], "let go, and the focus stays in the chart");
		assertEqual(drawChart({ ...chartData, id: "pin-fixed", isFixed: true, pinnedSources: ["host-21"] }).querySelectorAll(".pin-source").length, 0, "a fixed chart has no such buttons");
		assertEqual(drawChart({ ...AMOUNT, ...manyDays(1), maxNamed: 1, sources: [{ id: "a", values: [9] }, { id: "b", values: [8] }, { id: "c", values: [7] }] }).querySelectorAll(".rest-members input").length, 0, "a short list needs no search");
	},

	"the table names six sources and the rest"() {
		const drawnNode = drawChart({ ...AMOUNT, ...manyDays(2), sources: Array.from({ length: 9 }, (emptySlot, sourceIndex) => ({ id: `t${sourceIndex}`, values: [90 - sourceIndex, 10] })) });
		showWay(drawnNode, "table");
		assertEqual(textsOf(drawnNode, "thead th"), ["", "t0", "t1", "t2", "t3", "t4", "t5", "3", ""], "in columns");
		assertEqual(textsOf(drawnNode, "tbody tr:first-child td"), ["90", "89", "88", "87", "86", "85", "249", "774"], "with their sum");
	},

	"the legend of a trend has the latest, the least, the average and the greatest"() {
		const factsOf = (drawnNode) => [...drawnNode.querySelectorAll("chart-legend li:not(.legend-heads)")].map((lineNode) => [...lineNode.querySelectorAll(".part-fact")].map((factNode) => `${factNode.classList[1]} ${factNode.textContent}`).join(", "));
		const twoSources = [{ id: "one", name: "One", values: [2, 3, 7] }, { id: "two", name: "Two", values: [4, null, 6] }], drawnNode = drawChart({ ...AMOUNT, ...manyDays(3), sources: twoSources });
		assertEqual(factsOf(drawnNode), ["latest 7, least 2, average 4, greatest 7", "latest 6, least 4, average 5, greatest 6"], "of an amount, beside its sum");
		pressKey(drawnNode.querySelector("chart-plot"), "Home");
		pressKey(drawnNode.querySelector("chart-plot"), "ArrowRight", true);
		pressKey(drawnNode.querySelector("chart-plot"), "Enter");
		assertEqual(factsOf(drawnNode), ["latest 3, least 2, average 2.5, greatest 3", "latest –, least 4, average 4, greatest 4"], "of a chosen stretch");
		assertEqual(factsOf(drawChart({ ...LEVEL, ...manyDays(3), sources: twoSources, isLastUnfinished: true }))[0], "least 2, average 2.5, greatest 7", "a level has its latest already, and a day that is not over is no least and in no average");
		assertEqual(factsOf(drawChart({ ...RATIO, ...manyDays(3), sources: twoSources }))[0], "least 2, greatest 7", "nobody can average a ratio");
		assertEqual(factsOf(drawChart({ ...AMOUNT, categories: [{ id: "a" }], sources: [{ id: "one", values: [30] }, { id: "two", values: [10] }] })), ["share 75%", "share 25%"], "a distribution has the share");
		const wideNode = drawChart({ ...AMOUNT, ...manyDays(3), sources: twoSources }), isSeen = () => getComputedStyle(wideNode.querySelector(".part-fact")).display !== "none";
		wideNode.style.inlineSize = "50em";
		const wideSeen = isSeen();
		wideNode.style.inlineSize = "20em";
		assertEqual([wideSeen, isSeen()], [true, false], "where there is room");
	},

	"the sources of a trend stand by their latest figure, and lines have their names at their ends"() {
		const chartData = { ...AMOUNT, ...manyDays(2), sources: [{ id: "falls", name: "Falls", values: [90, 10] }, { id: "grows", name: "Grows", values: [5, 40] }] }, drawnNode = drawChart(chartData), legendNames = () => textsOf(drawnNode, "chart-legend .show-part > span");
		assertEqual([legendNames(), drawnNode.querySelectorAll("chart-ends").length], [["Grows", "Falls"], 0], "bars");
		showWay(drawnNode, "areas");
		assertEqual(legendNames(), ["Falls", "Grows"], "areas go by the whole");
		const coloursNow = () => [...drawnNode.querySelectorAll("chart-legend .show-part")].map((partButton) => `${partButton.querySelector("span").textContent} ${partButton.querySelector("i").dataset.series}`).sort(), areaColours = coloursNow();
		showWay(drawnNode, "lines");
		assertEqual([legendNames(), textsOf(drawnNode, "chart-ends > *")], [["Grows", "Falls"], ["Grows", "Falls"]], "lines");
		assertEqual(coloursNow(), areaColours, "and each keeps its colour");
		const placesOf = (someNode) => stylesOf(someNode, "chart-ends > *", "inset-block-end").map(parseFloat);
		assertEqual(placesOf(drawnNode), [40, 10], "each at its end");
		const closePlaces = placesOf(drawChart({ ...chartData, drawAs: "lines", sources: [0, 1, 2].map((sourceIndex) => ({ id: `c${sourceIndex}`, values: [100, 50 + sourceIndex] })) }));
		assertEqual(closePlaces.every((onePlace, placeIndex) => placeIndex === 0 || closePlaces[placeIndex - 1] - onePlace >= 9), true, "and none on another");
		assertEqual(drawChart({ ...chartData, drawAs: "lines", sources: [0, 1, 2, 3, 4].map((sourceIndex) => ({ id: `m${sourceIndex}`, values: [100, 50 + sourceIndex] })) }).querySelectorAll("chart-ends").length, 0, "five have the legend alone");
	},

	"a chart with isFixed has no switches"() {
		const drawnNode = drawChart({ ...AMOUNT, ...manyDays(2), isFixed: true, sources: [{ id: "one", values: [1, 2] }, { id: "two", values: [3, 4] }] });
		assertEqual([drawnNode.querySelectorAll("chart-ways").length, drawnNode.querySelectorAll("chart-plot").length], [0, 1], "the panel of a dashboard sets it");
	},

	async "an application adds a form by its ID, and takes the place of one"() {
		const { addChartForms } = await import("../src/mlt261-blocks/index.js");
		const { el } = await import("../src/mlt261/markup.js"), { CHART_FORMS } = await import("../src/mlt261-blocks/chart-forms.js"), { standing: ownStanding } = CHART_FORMS;
		const twoSources = [{ id: "one", values: [1, 2] }, { id: "two", values: [3, 4] }];
		try {
			addChartForms({ dots: {
				isTrend: true, fits: ({ sourceCount, hasNegative }) => sourceCount < 3 && !hasNegative,
				draw: ({ extentRows, seriesKeys, scalePlace }) => extentRows[0].map((emptySlot, bucketIndex) => el("chart-bucket", null, ...extentRows.map((sourceExtents, sourceIndex) => el("i", { "data-series": seriesKeys[sourceIndex], style: { "inset-block-end": `${scalePlace(sourceExtents[bucketIndex][1])}%` } }))))
			} });
			const drawnNode = drawChart({ ...AMOUNT, ...manyDays(2), sources: twoSources });
			assertEqual(waysOf(drawnNode)[0], "bars areas lines dots pie table share", "it is offered");
			showWay(drawnNode, "dots");
			assertEqual([drawnNode.querySelectorAll("chart-plot.dots > chart-bucket").length, stylesOf(drawnNode, "chart-bucket:last-child > i", "inset-block-end"), waysOf(drawnNode)[1]], [2, ["100%", "50%"], "dots"], "its marks on the scale of the chart, from zero, not on each other");
			pressKey(drawnNode.querySelector("chart-plot"), "End");
			assertEqual([textsOf(drawnNode, "chart-head > b"), drawnNode.querySelectorAll("chart-bucket.pointed").length], [["6"], 1], "it is pointed at like any other");
			assertEqual(drawChart({ ...AMOUNT, ...manyDays(2), drawAs: "dots", sources: twoSources }).querySelectorAll("chart-plot.dots").length, 1, "a service asks for it by its ID");
			assertEqual([waysOf(drawChart({ ...AMOUNT, ...manyDays(2), drawAs: "dots", sources: [{ id: "one", values: [1, -2] }] })), waysOf(drawChart({ ...AMOUNT, ...WEEK_DAYS, sources: [{ id: "one", values: [1, 2, 3, 4, 5, 6, 7] }] }))[0]], [["bars lines table", "bars"], "bars pie"], "where it does not fit it is not offered, and the usual one is drawn");
			addChartForms({ standing: { draw: () => [el("mark", null, "mine")] } });
			assertEqual(textsOf(drawChart({ ...AMOUNT, ...manyDays(2), sources: twoSources }), "chart-plot > mark"), ["mine"], "in the place of the bars");
		} finally {
			delete CHART_FORMS.dots;
			CHART_FORMS.standing = ownStanding;
		}
	},

	"what a finger points at stays until the next touch elsewhere, and a scroll ends it"() {
		const drawnNode = drawChart({ ...AMOUNT, ...manyDays(2), sources: [{ id: "hall", values: [3, 4] }] }), plotNode = drawnNode.querySelector("chart-plot"), sumNow = () => textsOf(drawnNode, "chart-head > b")[0];
		pointAt(plotNode, 1, 2, "pointerdown", "touch");
		plotNode.dispatchEvent(new PointerEvent("pointerleave", { pointerType: "touch" }));
		assertEqual(sumNow(), "4", "the finger is gone");
		testStage.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }));
		assertEqual(sumNow(), "7", "a touch elsewhere");
		pointAt(plotNode, 0, 2, "pointerdown", "touch");
		plotNode.dispatchEvent(new PointerEvent("pointercancel", { pointerType: "touch" }));
		assertEqual(sumNow(), "7", "a scroll");
	},

	"on lines a cursor stands at the moment, with a dot for each known figure"() {
		const drawnNode = drawChart({ ...RATIO, ...manyDays(2), sources: [{ id: "one", values: [0, 5] }, { id: "two", values: [4, null] }] }), plotNode = drawnNode.querySelector("chart-plot");
		pressKey(plotNode, "End");
		assertEqual([stylesOf(drawnNode, "chart-cursor", "inset-inline-start"), stylesOf(drawnNode, "chart-cursor > i", "inset-block-end")], [["75%"], ["100%"]], "the last day");
		pressKey(plotNode, "ArrowLeft");
		assertEqual([stylesOf(drawnNode, "chart-cursor", "inset-inline-start"), stylesOf(drawnNode, "chart-cursor > i", "inset-block-end")], [["25%"], ["0%", "80%"]], "the day before");
		pressKey(plotNode, "Escape");
		assertEqual(drawnNode.querySelectorAll("chart-cursor").length, 0, "nothing pointed at");
		const oneNode = drawChart({ ...RATIO, ...manyDays(2), sources: [{ id: "one", values: [1, 5] }] });
		pressKey(oneNode.querySelector("chart-plot"), "End");
		assertEqual(textsOf(oneNode, "chart-head > b"), ["5"], "one source has its figure on top");
	},

	"a row that is pointed at has its parts in the legend"() {
		const drawnNode = drawChart({ ...AMOUNT, categories: [{ id: "nz", name: "New Zealand" }, { id: "lv", name: "Latvia" }], sources: [{ id: "web", values: [1, 6] }, { id: "app", values: [2, 2] }] }), rowsNode = drawnNode.querySelector("chart-rows");
		drawnNode.querySelectorAll("chart-track")[1].dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerType: "mouse" }));
		assertEqual([textsOf(drawnNode, "chart-head > *"), textsOf(drawnNode, "chart-legend b"), rowsNode.querySelector(".pointed").rowIndex], [["Latvia", "8"], ["6", "2"], 1], "by the mouse");
		pressKey(rowsNode, "ArrowUp");
		assertEqual(textsOf(drawnNode, "chart-legend b"), ["1", "2"], "by a key");
	},

	"a source is hidden and shown in the legend, and the others keep their colours"() {
		const drawnNode = drawChart({ ...AMOUNT, ...manyDays(2), sources: [{ id: "hide-hall", name: "Hall", values: [70, 20] }, { id: "hide-yard", name: "Yard", values: [3, 4] }] }), [hallButton, yardButton] = drawnNode.querySelectorAll("chart-legend .show-part");
		const shownNow = () => [textsOf(drawnNode, "chart-head > b")[0], textsOf(drawnNode, "chart-scale > *")[0], new Set([...drawnNode.querySelectorAll("chart-bucket > i")].map(({ dataset }) => dataset.series)).size, [hallButton, yardButton].map((partButton) => partButton.getAttribute("aria-pressed")).join(" ")];
		const yardColour = yardButton.querySelector("i").dataset.series;
		hallButton.focus();
		hallButton.click();
		assertEqual([shownNow(), drawnNode.querySelector("chart-bucket > i").dataset.series === yardColour, document.activeElement === hallButton], [["7", "4", 1, "false true"], true, true], "one is hidden, and the scale fits the other");
		pressKey(drawnNode.querySelector("chart-plot"), "End");
		assertEqual(textsOf(drawnNode, "chart-head > b"), ["4"], "the sum of the shown at one moment");
		pressKey(drawnNode.querySelector("chart-plot"), "Escape");
		yardButton.click();
		assertEqual(shownNow(), ["97", "80", 2, "true true"], "hiding the last one shows all");
	},

	"a chart of lines draws no picture out of nothing when the shown source knows nothing"() {
		const drawnNode = drawChart({ ...RATIO, ...manyDays(2), pinnedSources: ["silent"], sources: [{ id: "known", values: [1, 2] }, { id: "silent", values: [null, null] }] });
		drawnNode.querySelector("chart-legend .show-part").click();
		assertEqual([drawnNode.querySelectorAll("path").length, textsOf(drawnNode, "chart-scale > *")], [0, ["1", "0"]], "the plot");
	},

	"one source is shown alone, and then all again"() {
		const drawnNode = drawChart({ ...AMOUNT, ...manyDays(2), sources: ["one", "two", "three"].map((sourceId, sourceIndex) => ({ id: sourceId, values: [9 - sourceIndex, 0] })) }), aloneButtons = [...drawnNode.querySelectorAll("chart-legend .show-alone")];
		const shownNow = () => [textsOf(drawnNode, "chart-head > b")[0], [...drawnNode.querySelectorAll("chart-legend .show-part")].map((partButton) => partButton.getAttribute("aria-pressed")).join(" "), aloneButtons.map((aloneButton) => getComputedStyle(aloneButton, "::after").content).join(" ")];
		assertEqual(shownNow(), ["24", "true true true", "\"Only\" \"Only\" \"Only\""], "at rest");
		aloneButtons[1].click();
		assertEqual(shownNow(), ["8", "false true false", "\"Only\" \"All\" \"Only\""], "the second");
		aloneButtons[2].click();
		assertEqual(shownNow()[1], "false false true", "from one to another");
		aloneButtons[2].click();
		assertEqual(shownNow()[1], "true true true", "all");
		drawnNode.querySelectorAll("chart-legend .show-part")[0].click();
		drawnNode.querySelectorAll("chart-legend .show-part")[1].click();
		assertEqual(shownNow()[2], "\"Only\" \"Only\" \"All\"", "alone because the others were hidden one by one");
	},

	"the rest opens into its members, with their figures, and says how many more there are"() {
		const drawnNode = drawChart({ ...AMOUNT, ...THREE_HOURS, sources: manySources(76), leftOut: { sources: { count: 5, values: [null, 1, null] } } }), restNode = drawnNode.querySelector("details.rest-members");
		assertEqual([restNode.querySelector("summary small").textContent, restNode.querySelectorAll("li").length], ["72", 0], "nothing is built before it is opened");
		restNode.open = true;
		restNode.dispatchEvent(new Event("toggle"));
		const memberTexts = textsOf(restNode, "li");
		assertEqual([memberTexts.length, memberTexts[0], memberTexts.at(-2), memberTexts.at(-1), getComputedStyle(restNode.querySelector("li:last-child .chart-rest"), "::before").content], [68, "Source 967", "Source 751", "5", "\"The Rest\""], "the members");
		assertEqual(drawChart({ ...AMOUNT, ...THREE_HOURS, sources: manySources(9) }).querySelectorAll(".rest-members").length, 0, "with no rest");
		assertEqual(drawChart({ ...AMOUNT, ...manyDays(1), sources: [{ id: "one", values: [2] }], leftOut: { sources: { count: 5, values: [1] } } }).querySelectorAll(".rest-members").length, 0, "of members nobody sent there is nothing to open");
	},

	"a long rest shows its first hundred, and the rest of categories opens too"() {
		const drawnNode = drawChart({ ...AMOUNT, categories: manySources(300).map(({ id }) => ({ id })), categoryOrder: "greatestFirst", sources: [{ id: "web", values: manySources(300).map((emptySlot, categoryIndex) => 300 - categoryIndex) }] }), restNode = drawnNode.querySelector("chart-rows + details.rest-members");
		restNode.open = true;
		restNode.dispatchEvent(new Event("toggle"));
		restNode.dispatchEvent(new Event("toggle"));
		assertEqual([restNode.querySelectorAll("li").length, restNode.querySelector("li:last-child small").textContent], [101, "191"], "the members");
	},

	"a part of a pie is hidden too, and the others make the whole"() {
		const drawnNode = drawChart({ ...AMOUNT, drawAs: "pie", categories: [{ id: "nz", name: "New Zealand" }, { id: "lv", name: "Latvia" }, { id: "de", name: "Germany" }], sources: [{ id: "web", values: [50, 30, 20] }] });
		drawnNode.querySelector("chart-legend .show-part").click();
		assertEqual([textsOf(drawnNode, "chart-head > b"), pathsOf(drawnNode).length, textsOf(drawnNode, "chart-legend small")], [["50"], 2, ["–", "60%", "40%"]], "the rest of the pie");
	},

	"a line of the legend and a part of a pie point at each other"() {
		const drawnNode = drawChart({ ...AMOUNT, drawAs: "pie", categories: [{ id: "nz", name: "New Zealand" }, { id: "lv", name: "Latvia" }], sources: [{ id: "web", values: [5, 3] }] }), asideNow = () => ["path", "chart-legend .show-part"].map((cssSelector) => [...drawnNode.querySelectorAll(cssSelector)].map((partNode) => partNode.matches(".aside")));
		const [firstButton] = drawnNode.querySelectorAll("chart-legend .show-part"), [, secondSlice] = drawnNode.querySelectorAll("path");
		firstButton.dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }));
		assertEqual(asideNow(), [[false, true], [false, true]], "from the legend");
		firstButton.dispatchEvent(new PointerEvent("pointerleave", { pointerType: "mouse" }));
		assertEqual(asideNow(), [[false, false], [false, false]], "it goes");
		secondSlice.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerType: "mouse" }));
		assertEqual(asideNow(), [[true, false], [true, false]], "from the pie");
	},

	"nothing jumps while a person points"() {
		testStage.style.width = "360px";
		try {
			const drawnNode = drawChart({ ...AMOUNT, ...manyDays(9), sources: [{ id: "one", name: "Reading rooms", values: Array(9).fill(123456) }, { id: "two", name: "Workshops", values: Array(9).fill(1) }] }), plotNode = drawnNode.querySelector("chart-plot");
			const placesNow = () => [plotNode, ...drawnNode.querySelectorAll("chart-legend li")].map((partNode) => partNode.getBoundingClientRect()).map(({ left: leftEdge, top: topEdge }) => [leftEdge, topEdge].map(Math.round).join(" ")), restingPlaces = placesNow();
			pressKey(plotNode, "Home");
			assertEqual(placesNow(), restingPlaces, "the plot and the legend");
		} finally {
			testStage.style.width = "";
		}
	},

	"wrong data says so in the place of the chart, no data says that, and a name is never markup"() {
		assertEqual(/short has 1 values for 2/.test(textsOf(drawChart({ ...AMOUNT, ...manyDays(2), sources: [{ id: "short", values: [1] }] }), "[role=alert]")[0]), true, "wrong data");
		assertEqual(/drawAs/.test(textsOf(drawChart({ ...AMOUNT, ...manyDays(1), drawAs: "rings", sources: [{ id: "hall", values: [1] }] }), "[role=alert]")[0]), true, "an unknown way to draw");
		assertEqual([[], [{ id: "hall", values: [null, null] }]].map((sourceList) => drawChart({ ...AMOUNT, ...manyDays(2), sources: sourceList }).querySelectorAll("bars-none").length), [1, 1], "no data");
		const badName = "<img src=x onerror=alert(1)>", badNode = drawChart({ ...AMOUNT, ...manyDays(1), sources: [{ id: "one", name: badName, values: [1] }, { id: "two", values: [1] }] });
		assertEqual([badNode.querySelectorAll("img").length, badNode.textContent.includes(badName)], [0, true], "a name");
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
document.title = `${failedCount === 0 ? "PASS" : "FAIL"} mlt261 chart tests`;
document.documentElement.dataset.testResult = failedCount === 0 ? "pass" : "fail";
