// Runs in chart.html. A test passes when its function returns, and fails when it throws.

const { chartFigures } = await import(`${new URLSearchParams(location.search).get("library") || "../src/mlt261-blocks"}/chart-figures.js`);

const testReport = document.getElementById("testReport");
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

const THREE_HOURS = { step: 3600, moments: ["2026-05-04T10:00:00Z", "2026-05-04T11:00:00Z", "2026-05-04T12:00:00Z"] };
const WEEK_DAYS = { groups: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((dayId) => ({ id: dayId, name: `Day ${dayId}` })) };
const AMOUNT = { measure: { kind: "number", nature: "amount" } }, LEVEL = { measure: { kind: "number", nature: "level" } }, RATIO = { measure: { kind: "number", nature: "ratio" } };

/** So many sources. The first ones hold the most, and each has its figure in the middle bucket alone. */
const manySources = (sourceCount) => Array.from({ length: sourceCount }, (emptySlot, sourceIndex) => ({ id: `s${sourceIndex}`, name: `Source ${sourceIndex}`, values: [null, sourceCount - sourceIndex, null] }));
const lineIds = (lineList) => lineList.map(({ lineId, isRest }) => isRest ? "rest" : lineId);
const lineTotals = (lineList) => lineList.map(({ totalFigure }) => totalFigure);
const addAll = (figureList) => figureList.reduce((figureSum, oneFigure) => figureSum + (oneFigure ?? 0), 0);

const testCases = {
	"moments make a trend, groups make a distribution, and both or none is said"() {
		assertEqual(chartFigures({ ...AMOUNT, ...THREE_HOURS, sources: [] }).chartType, "trend", "with moments");
		assertEqual(chartFigures({ ...AMOUNT, ...WEEK_DAYS, sources: [] }).chartType, "distribution", "with groups");
		assertThrows({ ...AMOUNT, ...THREE_HOURS, ...WEEK_DAYS, sources: [] }, /moments or groups/, "with both");
		assertThrows({ ...AMOUNT, sources: [] }, /moments or groups/, "with none");
	},

	"76 sources give nine names and a rest that is the greatest of all, with its number and its true sum"() {
		const { sourceLines, wholeTotal } = chartFigures({ ...AMOUNT, ...THREE_HOURS, sources: manySources(76).reverse() }), restLine = sourceLines.at(-1);
		assertEqual(lineIds(sourceLines), ["s0", "s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8", "rest"], "the order");
		assertEqual([restLine.lineCount, restLine.totalFigure, restLine.figures], [67, 67 * 68 / 2, [null, 67 * 68 / 2, null]], "the rest");
		assertEqual(restLine.totalFigure > sourceLines[0].totalFigure, true, "the rest is the greatest");
		assertEqual([wholeTotal, addAll(lineTotals(sourceLines))], [76 * 77 / 2, 76 * 77 / 2], "the sum of all");
		assertEqual([restLine.memberLines.length, restLine.memberLines[0].lineId, restLine.memberLines[0].totalFigure, restLine.unlistedCount], [67, "s9", 67, 0], "what the rest opens into");
	},

	"what the service added up itself joins the rest, is counted and is not listed"() {
		const restLine = chartFigures({ ...AMOUNT, ...THREE_HOURS, limit: 2, sources: manySources(3), rest: { sources: { count: 64, values: [5, 100, null] } } }).sourceLines.at(-1);
		assertEqual([restLine.lineCount, restLine.unlistedCount, lineIds(restLine.memberLines), restLine.figures, restLine.totalFigure], [65, 64, ["s2"], [5, 101, null], 106], "the rest");
		assertEqual(lineIds(chartFigures({ ...AMOUNT, ...THREE_HOURS, sources: manySources(3) }).sourceLines), ["s0", "s1", "s2"], "with nothing left over there is no rest");
	},

	"a level is ranked by its latest value, and is never added over time"() {
		const levelSources = [{ id: "was", values: [900, 800, 1] }, { id: "is", values: [1, 1, 50] }, { id: "gone", values: [999, 999, null] }];
		const { sourceLines, bucketLines, wholeTotal } = chartFigures({ ...LEVEL, ...THREE_HOURS, sources: levelSources });
		assertEqual([lineIds(sourceLines), lineTotals(sourceLines)], [["is", "was", "gone"], [50, 1, null]], "the order and the totals");
		assertEqual([lineTotals(bucketLines), wholeTotal], [[1900, 1800, 51], 51], "added over sources at each moment");
		assertThrows({ ...LEVEL, ...THREE_HOURS, sources: levelSources, rankBy: "sum" }, /rankBy/, "a level by its sum over time");
	},

	"a level over named groups is added both ways"() {
		const { sourceLines, bucketLines, wholeTotal } = chartFigures({ ...LEVEL, groups: [{ id: "north" }, { id: "south" }], sources: [{ id: "small", values: [1, 2] }, { id: "large", values: [10, 20] }] });
		assertEqual([lineIds(sourceLines), lineTotals(sourceLines), lineTotals(bucketLines), wholeTotal], [["large", "small"], [30, 3], [11, 22], 33], "the totals");
	},

	"a ratio is never added: no total, a rest with a number alone, and the whole as the service gives it"() {
		const { sourceLines, bucketLines, wholeTotal } = chartFigures({ ...RATIO, ...THREE_HOURS, limit: 1, sources: [{ id: "low", values: [90, 90, 5] }, { id: "high", values: [1, 1, 30] }], rest: { sources: { count: 4 } }, whole: { values: [40, 41, 12] } });
		assertEqual([lineIds(sourceLines), lineTotals(sourceLines), sourceLines[0].figures], [["high", "rest"], [null, null], [1, 1, 30]], "ranked by the latest value");
		assertEqual([sourceLines[1].lineCount, sourceLines[1].figures], [5, [null, null, null]], "the rest");
		assertEqual([lineTotals(bucketLines), wholeTotal], [[40, 41, 12], null], "the whole");
		assertEqual(lineTotals(chartFigures({ ...RATIO, ...THREE_HOURS, sources: [{ id: "one", values: [1, 2, 3] }] }).bucketLines), [null, null, null], "with no whole given");
		assertThrows({ ...RATIO, ...THREE_HOURS, sources: [], rankBy: "sum" }, /rankBy/, "a ratio by its sum");
	},

	"a gap is no zero"() {
		const { sourceLines, bucketLines } = chartFigures({ ...AMOUNT, ...THREE_HOURS, sources: [{ id: "one", values: [0, null, 2] }, { id: "two", values: [null, null, 1] }, { id: "none", values: [null, null, null] }] });
		assertEqual(sourceLines.map(({ figures }) => figures), [[0, null, 2], [null, null, 1], [null, null, null]], "the figures");
		assertEqual([lineTotals(sourceLines), lineTotals(bucketLines)], [[2, 1, null], [0, null, 3]], "the totals");
	},

	"an amount may be ranked by its latest value"() {
		const twoSources = [{ id: "much", values: [100, 100, 1] }, { id: "now", values: [0, 0, 9] }];
		assertEqual(lineIds(chartFigures({ ...AMOUNT, ...THREE_HOURS, sources: twoSources }).sourceLines), ["much", "now"], "by the sum");
		assertEqual(lineIds(chartFigures({ ...AMOUNT, ...THREE_HOURS, sources: twoSources, rankBy: "latest" }).sourceLines), ["now", "much"], "by the latest value");
		assertThrows({ ...AMOUNT, ...WEEK_DAYS, sources: [], rankBy: "latest" }, /rankBy/, "groups have no latest one");
	},

	"weekdays keep their order, and an empty Wednesday its place"() {
		const { bucketLines, sourceLines } = chartFigures({ ...AMOUNT, ...WEEK_DAYS, sources: [{ id: "visits", values: [1, 9, null, 4, 5, 0, 30] }] });
		assertEqual([lineIds(bucketLines), lineTotals(bucketLines)], [["mon", "tue", "wed", "thu", "fri", "sat", "sun"], [1, 9, null, 4, 5, 0, 30]], "the days");
		assertEqual([bucketLines[2].shownName, sourceLines[0].figures[2]], ["Day wed", null], "Wednesday");
	},

	"200 countries by rank give nine and a rest, and all of them in the order of the service without it"() {
		const countryChart = { ...AMOUNT, groups: Array.from({ length: 200 }, (emptySlot, countryIndex) => ({ id: `c${countryIndex}` })), sources: [{ id: "users", values: Array.from({ length: 200 }, (emptySlot, countryIndex) => countryIndex + 1) }] };
		const { bucketLines, sourceLines, wholeTotal } = chartFigures({ ...countryChart, groupOrder: "rank" });
		assertEqual(lineIds(bucketLines), ["c199", "c198", "c197", "c196", "c195", "c194", "c193", "c192", "c191", "rest"], "the order");
		assertEqual([bucketLines.at(-1).lineCount, bucketLines.at(-1).totalFigure, sourceLines[0].figures.at(-1), wholeTotal], [191, 191 * 192 / 2, 191 * 192 / 2, 200 * 201 / 2], "the rest and the whole");
		assertEqual([bucketLines.at(-1).memberLines[0].lineId, bucketLines.at(-1).memberLines[0].totalFigure], ["c190", 191], "what the rest opens into");
		assertEqual(chartFigures(countryChart).bucketLines.length, 200, "with no order said nothing is cut");
	},

	"sources and groups both cut: the corner of both rests has its sum too"() {
		const { sourceLines, bucketLines, wholeTotal } = chartFigures({
			...AMOUNT, limit: 1, groupOrder: "rank", groups: [{ id: "small" }, { id: "large" }],
			sources: [{ id: "minor", values: [1, 2] }, { id: "major", values: [10, 20] }],
			rest: { sources: { count: 3, values: [100, 200] }, groups: { count: 5, values: [1000, 2000] }, both: 7 }
		});
		assertEqual([lineIds(sourceLines), lineIds(bucketLines)], [["major", "rest"], ["large", "rest"]], "the lines");
		assertEqual(sourceLines.map(({ figures }) => figures), [[20, 10 + 2000], [2 + 200, 1 + 100 + 1000 + 7]], "each source by each group");
		assertEqual([sourceLines[1].lineCount, bucketLines[1].lineCount, bucketLines[1].unlistedCount], [4, 6, 5], "the numbers");
		assertEqual([lineTotals(sourceLines), lineTotals(bucketLines), wholeTotal], [[2030, 1310], [222, 3118], 3340], "one sum both ways");
	},

	"a pie by source and a pie by group have one and the same total"() {
		for (const chartNature of [AMOUNT, LEVEL]) {
			const { sourceLines, bucketLines, wholeTotal } = chartFigures({ ...chartNature, ...WEEK_DAYS, limit: 2, groupOrder: "rank", sources: [[3, 1, null, 4, 1, 5, 9], [2, 6, 5, 3, 5, 8, 9], [7, 9, 3, 2, 3, 8, 4]].map((dayFigures, sourceIndex) => ({ id: `s${sourceIndex}`, values: dayFigures })) });
			assertEqual([addAll(lineTotals(sourceLines)), addAll(lineTotals(bucketLines)), wholeTotal], [97, 97, 97], chartNature.measure.nature);
		}
	},

	"data that does not fit is said, with the name of what is wrong"() {
		assertThrows({ ...AMOUNT, ...THREE_HOURS, sources: [{ id: "short", values: [1, 2] }] }, /short/, "fewer values than buckets");
		assertThrows({ ...AMOUNT, ...WEEK_DAYS, sources: [], rest: { groups: { count: 2, values: [1] } } }, /rest of the groups/, "a rest of the groups with more values than sources");
		assertThrows({ ...AMOUNT, ...THREE_HOURS, sources: [], rest: { groups: { count: 2, values: [] } } }, /rest of the groups/, "a rest of the groups in a trend");
		assertThrows({ measure: { kind: "number" }, ...THREE_HOURS, sources: [] }, /nature/, "a measure of no nature");
		assertThrows({ ...AMOUNT, ...THREE_HOURS, sources: [], rankBy: "name" }, /rankBy/, "an unknown rank");
		assertThrows({ ...AMOUNT, ...WEEK_DAYS, sources: [], groupOrder: "name" }, /groupOrder/, "an unknown order");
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
	testReport.append(reportItem);
}
document.title = `${failedCount === 0 ? "PASS" : "FAIL"} mlt261 chart tests`;
document.documentElement.dataset.testResult = failedCount === 0 ? "pass" : "fail";
