// Runs in chart-ask.html. A test passes when its function returns, and fails when it throws.

const { blockNode, updateBlock, readAskedChart } = await import(`${new URLSearchParams(location.search).get("library") || "../src/mlt261-blocks"}/index.js`);

const testReport = document.getElementById("testReport"), testStage = document.getElementById("testStage"), heardAsks = [];
let failedCount = 0;

function assertEqual(actualValue, expectedValue, checkedMatter) {
	const [actualText, expectedText] = [JSON.stringify(actualValue), JSON.stringify(expectedValue)];
	if (actualText !== expectedText) {
		throw new Error(`${checkedMatter}: expected ${expectedText}, got ${actualText}`);
	}
}

testStage.addEventListener("mlt:command", ({ detail: { command: commandName, data: commandData } }) => heardAsks.push([commandName, commandData]));

const ASK_FIELDS = [
	{ name: "measure", kind: "choice", label: "Measure", value: "runs", options: [{ id: "runs", name: "Runs" }, { id: "tokens", name: "Tokens" }] },
	{ name: "timeSpan", kind: "timeSpan", label: "Time", value: "P7D", options: ["PT24H", "P7D", "P30D"], takesDates: true },
	{ name: "eachLasts", kind: "choice", label: "Each bar", value: "day", options: ["hour", "day", "week"] },
	{ name: "member", kind: "several", label: "Member", isDimension: true, options: [{ id: "a", name: "Ada" }, { id: "b", name: "Ben" }] },
	{ name: "leastRuns", kind: "number", label: "At least", min: 0 }
];
const chartData = (moreData) => ({ kind: "chart", id: "runs", title: "Runs", label: "Runs", measure: { kind: "number", addsUp: "always" }, eachLasts: "day", moments: ["2026-05-01", "2026-05-02"], sources: [{ id: "one", values: [1, 2] }, { id: "two", values: [3, 4] }], askFields: ASK_FIELDS, ...moreData });
const CHART_TOOLS = { askCommand: "ask-chart" };

/** Waits for a part that comes with the lazy script of the controls. */
async function partOf(drawnNode, partPath) {
	for (let turnCount = 0; turnCount < 200; turnCount += 1) {
		const partNode = drawnNode.querySelector(partPath);
		if (partNode) {
			return partNode;
		}
		await new Promise((endTurn) => { setTimeout(endTurn, 10); });
	}
	throw new Error(`no ${partPath}`);
}
async function drawAsked(moreData, chartTools = CHART_TOOLS) {
	heardAsks.length = 0;
	const drawnNode = testStage.appendChild(blockNode(chartData(moreData), "page/1", chartTools));
	await partOf(drawnNode, "chart-ask form-row");
	return drawnNode;
}
const rowOf = (drawnNode, labelText) => [...drawnNode.querySelectorAll("chart-ask form-row")].find((rowNode) => rowNode.querySelector("label").textContent === labelText);
/** A chart whose marks can be opened. */
function drawMarks(moreData) {
	heardAsks.length = 0;
	return testStage.appendChild(blockNode(chartData({ id: "marks", askFields: undefined, askedFor: { member: ["a"] }, ...moreData }), "page/1", { markCommand: "open-mark" }));
}
/** An hour as the page writes it. */
const clockText = (hourNumber) => new Date(2026, 0, 1, hourNumber).toLocaleTimeString("en", { timeStyle: "short" });
/** The hours of a day: 100 in each from 6 to 22, and 10 in the others. */
const drawHours = (chartId, moreData) => drawMarks({
	id: chartId, askedFor: undefined, moments: undefined, eachLasts: undefined, categories: "hours",
	sources: [["one", .75], ["two", .25]].map(([sourceId, sourceShare]) => ({ id: sourceId, values: Array.from({ length: 24 }, (emptySlot, hourNumber) => (hourNumber >= 6 && hourNumber < 22 ? 100 : 8) * sourceShare + (hourNumber >= 6 && hourNumber < 22 ? 0 : 1)) })), ...moreData
});
const seriesOf = (drawnNode, sourceName) => [...drawnNode.querySelectorAll(".show-part")].find((partButton) => partButton.querySelector("span").textContent === sourceName).querySelector("i").dataset.series;
/** Presses at a place counted in buckets, lets go there or elsewhere, and gives what was raised. */
function pressMark(markNode, downBucket, pointerType = "mouse", upBucket = downBucket) {
	heardAsks.length = 0;
	const placeNode = markNode.closest("chart-plot, chart-rows, chart-disc"), { left: placeLeft, width: placeWidth } = placeNode.getBoundingClientRect(), bucketCount = placeNode.localName === "chart-plot" ? placeNode.querySelectorAll("chart-bucket").length : 2;
	const [downPlace, upPlace] = [downBucket, upBucket].map((bucketPlace) => placeLeft + bucketPlace / bucketCount * placeWidth), sharedData = { bubbles: true, pointerType, pointerId: 1, button: 0 };
	markNode.dispatchEvent(new PointerEvent("pointerdown", { ...sharedData, clientX: downPlace }));
	downPlace === upPlace || document.dispatchEvent(new PointerEvent("pointermove", { ...sharedData, clientX: upPlace }));
	document.dispatchEvent(new PointerEvent("pointerup", { ...sharedData, clientX: upPlace }));
	markNode.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1, clientX: upPlace }));
	return [...heardAsks];
}
const lastAsked = () => heardAsks.at(-1)?.[1].askedFor;
function setField(fieldNode, newValue) {
	fieldNode.type === "checkbox" || fieldNode.type === "radio" ? fieldNode.checked = newValue : fieldNode.value = newValue;
	["input", "change"].forEach((eventName) => fieldNode.dispatchEvent(new Event(eventName, { bubbles: true })));
}
const chosenSpan = (drawnNode) => rowOf(drawnNode, "Time").querySelector("input:checked").value;
const lengthsOf = (drawnNode) => [...rowOf(drawnNode, "Each bar").querySelectorAll("option")].map(({ value: lengthId }) => lengthId);

const testCases = {
	async "a chart with fields to ask has controls, and a fixed one or one with no command has none"() {
		const drawnNode = await drawAsked();
		assertEqual([...drawnNode.querySelectorAll("chart-ask form-row[data-kind] > label")].map(({ textContent }) => textContent), ["Measure", "Time", "Each bar", "Member", "", "At least"], "the fields in their order, and the switch that joins");
		const bareNodes = [[{ isFixed: true }, CHART_TOOLS], [{}, {}], [{ askFields: undefined }, CHART_TOOLS]].map(([moreData, chartTools]) => testStage.appendChild(blockNode(chartData(moreData), "page/2", chartTools)));
		await new Promise((endTurn) => { setTimeout(endTurn, 50); });
		assertEqual(bareNodes.map((bareNode) => bareNode.querySelectorAll("chart-ask form-row").length), [0, 0, 0], "and none elsewhere");
		assertEqual(heardAsks, [], "drawing asks for nothing");
	},

	async "a change raises one command with the whole record, and only what differs from the start"() {
		const drawnNode = await drawAsked();
		setField(rowOf(drawnNode, "Measure").querySelector("select"), "tokens");
		assertEqual(heardAsks, [["ask-chart", { chart: "runs", askedFor: { measure: "tokens" } }]], "one change, once");
		setField(rowOf(drawnNode, "Member").querySelector("[value=b]"), true);
		assertEqual(lastAsked(), { measure: "tokens", member: ["b"] }, "with what was asked before");
		setField(drawnNode.querySelector("chart-ask form-row[data-kind=flag] input"), true);
		assertEqual(lastAsked(), { measure: "tokens", member: ["b"], joined: ["member"] }, "joined");
		setField(rowOf(drawnNode, "Measure").querySelector("select"), "runs");
		assertEqual(lastAsked(), { member: ["b"], joined: ["member"] }, "back at the start it is not named");
	},

	async "what is typed is asked for once it is done, and never while it is wrong"() {
		const drawnNode = await drawAsked(), numberNode = rowOf(drawnNode, "At least").querySelector("input");
		numberNode.value = "1";
		numberNode.dispatchEvent(new Event("input", { bubbles: true }));
		assertEqual(heardAsks.length, 0, "not at each key");
		setField(numberNode, "12");
		assertEqual([heardAsks.length, lastAsked()], [1, { leastRuns: 12 }], "once");
		setField(numberNode, "-3");
		assertEqual([heardAsks.length, numberNode.getAttribute("aria-invalid")], [1, "true"], "a wrong one says so and asks nothing");
	},

	async "only the lengths that fit the time are offered, and one that no longer fits gives way"() {
		const drawnNode = await drawAsked(), spanNode = (spanId) => rowOf(drawnNode, "Time").querySelector(`[value="${spanId}"]`);
		assertEqual(lengthsOf(drawnNode), ["hour", "day"], "seven days have no two weeks");
		setField(spanNode("P30D"), true);
		assertEqual([lengthsOf(drawnNode), lastAsked()], [["day", "week"], { timeSpan: "P30D" }], "thirty days have too many hours");
		setField(spanNode("PT24H"), true);
		assertEqual([lengthsOf(drawnNode), lastAsked()], [["hour"], { timeSpan: "PT24H", eachLasts: "hour" }], "a day has hours alone");
	},

	async "a fixed time starts as the moving one stands, and is two dates in one text"() {
		const drawnNode = await drawAsked(), timeRow = rowOf(drawnNode, "Time"), datesNode = timeRow.querySelector("form-span");
		assertEqual(getComputedStyle(datesNode).display, "none", "the dates stand aside");
		setField(timeRow.querySelector("[value=dates]"), true);
		const [fromNode, toNode] = datesNode.querySelectorAll("input");
		assertEqual([getComputedStyle(datesNode).display === "none", (Date.parse(toNode.value) - Date.parse(fromNode.value)) / 86400000, lastAsked()], [false, 6, { timeSpan: `${fromNode.value}/${toNode.value}` }], "seven days, both ends counted");
		setField(fromNode, "2026-05-01");
		setField(toNode, "2026-05-31");
		assertEqual(lastAsked(), { timeSpan: "2026-05-01/2026-05-31" }, "the dates");
		const askCount = heardAsks.length;
		setField(toNode, "");
		assertEqual(heardAsks.length, askCount, "half a time asks nothing");
	},

	async "the record of the service stands in the controls and in the way to look"() {
		const drawnNode = await drawAsked({ askedFor: { measure: "tokens", timeSpan: "2026-05-01/2026-05-31", member: ["a"], joined: ["member"], drawAs: "lines", topSecret: 1 } });
		assertEqual([rowOf(drawnNode, "Measure").querySelector("select").value, chosenSpan(drawnNode), rowOf(drawnNode, "Member").querySelector("input:checked").value, drawnNode.querySelector("chart-ask form-row[data-kind=flag] input").checked, drawnNode.querySelector("chart-ways [aria-pressed=true]").dataset.way], ["tokens", "dates", "a", true, "lines"], "each in its place");
		setField(rowOf(drawnNode, "Measure").querySelector("select"), "runs");
		assertEqual(Object.entries(lastAsked()).sort(), Object.entries({ drawAs: "lines", member: ["a"], timeSpan: "2026-05-01/2026-05-31", topSecret: 1, joined: ["member"] }).sort(), "what has no control here stays in the record");
	},

	async "another way to look is part of the record, and back at the start it is not"() {
		const drawnNode = await drawAsked(), pressWay = (wayName) => drawnNode.querySelector(`chart-ways [data-way=${wayName}]`).click();
		pressWay("table");
		assertEqual(lastAsked(), { drawAs: "table" }, "a way");
		pressWay("bars");
		assertEqual(lastAsked(), {}, "the first way");
		pressWay("share");
		assertEqual(lastAsked(), { isPartOfWhole: true }, "the share");
	},

	async "an answer that was overtaken leaves the controls, and another record of the service is taken"() {
		const drawnNode = await drawAsked(), measureNode = () => rowOf(drawnNode, "Measure").querySelector("select");
		const answerWith = (askedFor) => updateBlock(drawnNode, chartData({ askedFor }), "page/1", CHART_TOOLS);
		setField(measureNode(), "tokens");
		measureNode().focus();
		answerWith(undefined);
		answerWith({});
		assertEqual([measureNode().value, document.activeElement === measureNode()], ["tokens", true], "older figures change no control");
		answerWith({ measure: "tokens" });
		assertEqual([measureNode().value, document.activeElement === measureNode()], ["tokens", true], "nor does the answer itself");
		const askCount = heardAsks.length;
		answerWith({ timeSpan: "P30D" });
		await partOf(drawnNode, "chart-ask [value=P30D]:checked");
		assertEqual([measureNode().value, heardAsks.length], ["runs", askCount], "a record from elsewhere stands in the controls and is not asked again");
	},

	async "newer options come into the controls and the focus stays"() {
		const drawnNode = await drawAsked();
		rowOf(drawnNode, "At least").querySelector("input").focus();
		updateBlock(drawnNode, chartData({ askFields: ASK_FIELDS.map((fieldData) => fieldData.name === "member" ? { ...fieldData, options: [...fieldData.options, { id: "c", name: "Cy" }] } : fieldData) }), "page/1", CHART_TOOLS);
		await partOf(drawnNode, "chart-ask [value=c]");
		assertEqual(document.activeElement === rowOf(drawnNode, "At least").querySelector("input"), true, "the focus");
	},

	async "a record asked from outside is shown and raised, and one for another chart is left"() {
		const drawnNode = await drawAsked(), askNode = drawnNode.querySelector("chart-ask");
		assertEqual([askNode.mltInput({ chart: "other", askedFor: { measure: "tokens" } }), heardAsks.length], [undefined, 0], "another chart");
		askNode.mltInput({ chart: "runs", askedFor: { measure: "tokens", drawAs: "lines" } });
		await partOf(drawnNode, "chart-ask option[value=tokens]:checked");
		assertEqual([drawnNode.querySelector("chart-ways [aria-pressed=true]").dataset.way, heardAsks], ["lines", [["ask-chart", { chart: "runs", askedFor: { measure: "tokens", drawAs: "lines" } }]]], "this one");
	},

	async "a chart with a table below it has both, and no way to look that is a table"() {
		const threeDays = { id: "own-view", hasTable: true, moments: ["2026-05-01", "2026-05-02", "2026-05-03"], sources: [{ id: "one", values: [1, 2, 3] }, { id: "two", values: [3, 4, 5] }] };
		const drawnNode = await drawAsked({ ...threeDays, askedFor: { drawAs: "table" } }), rowsOf = () => [...drawnNode.querySelectorAll("bars-table tbody tr")].map(({ className }) => className);
		assertEqual([drawnNode.querySelectorAll("chart-plot").length, rowsOf(), [...drawnNode.querySelectorAll("chart-ways > button")].map(({ dataset }) => dataset.way)], [1, ["", "", ""], ["bars", "areas", "lines", "pie", "share"]], "the chart, its rows and the ways");
		assertEqual(Boolean(drawnNode.querySelector("chart-plot").compareDocumentPosition(drawnNode.querySelector("bars-table")) & Node.DOCUMENT_POSITION_FOLLOWING), true, "the table comes after");
		pressMark(drawnNode.querySelector("chart-plot"), 1.5, "mouse", 2.5);
		assertEqual([rowsOf(), drawnNode.querySelector("bars-table tfoot td:last-child").textContent], [["aside", "", ""], "14"], "a stretch of the chart is the stretch of the table");
		drawnNode.querySelector(".whole-time").click();
		assertEqual([rowsOf(), drawnNode.querySelector("bars-table tfoot td:last-child").textContent], [["", "", ""], "18"], "and the whole time again");
		drawnNode.querySelector("chart-ways [data-way=lines]").click();
		assertEqual([drawnNode.querySelectorAll("chart-plot.lines").length, drawnNode.querySelectorAll("bars-table").length], [1, 1], "another way keeps it");
		updateBlock(drawnNode, chartData({ ...threeDays, state: "refused", sources: undefined }), "page/1", CHART_TOOLS);
		assertEqual(drawnNode.querySelectorAll("bars-table").length, 0, "with no figures there is none");
	},

	"the settings of a chart come back from the text of an address, and a text that is none gives nothing"() {
		const askedData = { chart: "runs", askedFor: { measure: "tokens", leastRuns: 5, isPartOfWhole: true, member: ["a"] } };
		assertEqual(readAskedChart(JSON.stringify(askedData)), askedData, "as they were asked");
		assertEqual(readAskedChart('{"chart":"runs"}'), { chart: "runs", askedFor: {} }, "a chart as it begins");
		assertEqual(["runs", "", "null", "[]", '{"askedFor":{}}', '{"chart":{}}', '{"chart":"runs","askedFor":[]}', '{"chart":"runs","askedFor":{"measure":{"a":1}}}', '{"chart":"runs","askedFor":{"member":[["a"]]}}'].map(readAskedChart), Array(9).fill(null), "what is none");
	},

	async "a setting that is not offered leaves the controls at their start, and the next change drops it"() {
		const drawnNode = await drawAsked({ askedFor: { measure: "gone", timeSpan: "soon", member: ["a"] } });
		assertEqual([rowOf(drawnNode, "Measure").querySelector("select").value, chosenSpan(drawnNode)], ["runs", "P7D"], "the start");
		setField(rowOf(drawnNode, "Each bar").querySelector("select"), "hour");
		assertEqual(lastAsked(), { member: ["a"], eachLasts: "hour" }, "the next record");
	},

	async "another title is written where the title stands, and the focus stays in the controls"() {
		const drawnNode = await drawAsked(), measureNode = rowOf(drawnNode, "Measure").querySelector("select");
		measureNode.focus();
		updateBlock(drawnNode, chartData({ title: "Tokens" }), "page/1", CHART_TOOLS);
		assertEqual([drawnNode.querySelector("h2").textContent, document.activeElement === measureNode], ["Tokens", true], "the title and the focus");
	},

	"the title of a fixed chart, and a mouse on its plot, open its own view"() {
		heardAsks.length = 0;
		const openTools = { askCommand: "ask-chart", openCommand: "open-chart" }, fixedNode = testStage.appendChild(blockNode(chartData({ isFixed: true, askedFor: { member: ["a"] } }), "page/1", openTools));
		const pressAt = (pointerType, downPlace, upPlace) => {
			const plotNode = fixedNode.querySelector("chart-plot"), eventOf = (EventClass, eventName, clientX) => new EventClass(eventName, { bubbles: true, pointerType, pointerId: 1, button: 0, clientX });
			plotNode.dispatchEvent(eventOf(PointerEvent, "pointerdown", downPlace));
			document.dispatchEvent(eventOf(PointerEvent, "pointerup", upPlace));
			plotNode.dispatchEvent(eventOf(MouseEvent, "click", upPlace));
			return heardAsks.length;
		};
		const { left: plotLeft } = fixedNode.querySelector("chart-plot").getBoundingClientRect();
		fixedNode.querySelector("h2 > button").click();
		assertEqual(heardAsks, [["open-chart", { chart: "runs", askedFor: { member: ["a"] } }]], "the title");
		assertEqual([pressAt("mouse", plotLeft + 5, plotLeft + 5), pressAt("touch", plotLeft + 5, plotLeft + 5), pressAt("mouse", plotLeft + 5, plotLeft + 60)], [2, 2, 2], "a mouse opens, a finger points, and a pull chooses a stretch");
		updateBlock(fixedNode, chartData({ isFixed: true, title: "Other", askedFor: { member: ["b"] } }), "page/1", openTools);
		fixedNode.querySelector("h2 > button").click();
		assertEqual([fixedNode.querySelector("h2").textContent, lastAsked()], ["Other", { member: ["b"] }], "with the newest record");
		assertEqual([[{}, openTools], [{ isFixed: true }, {}]].map(([moreData, chartTools]) => blockNode(chartData(moreData), "page/2", chartTools).querySelector("h2 > button")), [null, null], "a chart that is not fixed, and one with no command, has a plain title");
	},

	"a press on a mark opens its source and its bucket, and a pull does not"() {
		const drawnNode = drawMarks(), plotNode = drawnNode.querySelector("chart-plot"), sourceKey = seriesOf(drawnNode, "two");
		assertEqual(pressMark(plotNode.children[1].querySelector(`[data-series="${sourceKey}"]`), 1.5), [["open-mark", { chart: "marks", askedFor: { member: ["a"] }, source: "two", moment: "2026-05-02" }]], "the bar of one source on one day");
		assertEqual(pressMark(plotNode, .5), [["open-mark", { chart: "marks", askedFor: { member: ["a"] }, moment: "2026-05-01" }]], "beside the bars it is the day alone");
		assertEqual(pressMark(plotNode, .5, "mouse", 1.5), [], "a pull chooses a stretch");
		drawnNode.querySelector(".open-source").click();
		assertEqual(heardAsks.at(-1)[1].stretchEnds, undefined, "the whole time has no ends");
	},

	"a finger points first, and its second press opens"() {
		const plotNode = drawMarks().querySelector("chart-plot");
		assertEqual([pressMark(plotNode, .5, "touch").length, pressMark(plotNode, 1.5, "touch").length, pressMark(plotNode, 1.5, "touch").length], [0, 0, 1], "another day is pointed at first");
	},

	"the keys open the bucket that is pointed at, and a button in the legend its source"() {
		const drawnNode = drawMarks(), plotNode = drawnNode.querySelector("chart-plot"), pressKey = (keyName) => plotNode.dispatchEvent(new KeyboardEvent("keydown", { key: keyName, bubbles: true, cancelable: true }));
		pressKey("Enter");
		assertEqual(heardAsks, [], "nothing is pointed at");
		pressKey("Home");
		pressKey("Enter");
		assertEqual(heardAsks.at(-1)[1].moment, "2026-05-01", "Enter opens the day");
		const openButtons = [...drawnNode.querySelectorAll("chart-legend .open-source")];
		openButtons[0].click();
		assertEqual([openButtons.length, heardAsks.at(-1)[1].source, heardAsks.at(-1)[1].moment], [2, "two", undefined], "each source has its button");
	},

	"a source opened in a chosen stretch says the stretch"() {
		const drawnNode = drawMarks({ moments: ["2026-05-01", "2026-05-02", "2026-05-03"], sources: [{ id: "one", values: [1, 2, 3] }, { id: "two", values: [3, 4, 5] }] }), plotNode = drawnNode.querySelector("chart-plot");
		pressMark(plotNode, 1.5, "mouse", 2.5);
		drawnNode.querySelector(".open-source").click();
		assertEqual(heardAsks.at(-1)[1].stretchEnds, ["2026-05-02", "2026-05-03"], "the first and the last bucket");
	},

	"a category, a slice and a row of bars open too"() {
		const shopData = { moments: undefined, eachLasts: undefined, categories: [{ id: "nz", name: "New Zealand" }, { id: "de", name: "Germany" }], sources: [{ id: "one", values: [5, 3] }] };
		const barsNode = drawMarks(shopData);
		barsNode.querySelector("th > .open-mark").click();
		assertEqual(heardAsks, [["open-mark", { chart: "marks", askedFor: { member: ["a"] }, source: "one", category: "nz" }]], "the name of a row is a button");
		assertEqual(pressMark(barsNode.querySelectorAll("chart-rows tr")[1], .5)[0][1].category, "de", "and the whole row can be pressed");
		const pieNode = drawMarks({ ...shopData, id: "slices", drawAs: "pie" });
		assertEqual(pressMark(pieNode.querySelector("chart-disc path"), .5, "touch").map(([, markData]) => [markData.source, markData.category]), [[undefined, "nz"]], "a slice by category");
	},

	"the rest opens its members in the chart, and each of them can be opened"() {
		const drawnNode = drawMarks({ id: "rested", maxNamed: 2, sources: ["one", "two", "three", "four"].map((sourceId, sourceIndex) => ({ id: sourceId, values: [9 - sourceIndex, 9 - sourceIndex] })) }), restNode = drawnNode.querySelector(".rest-members");
		assertEqual([pressMark(drawnNode.querySelector("chart-plot [data-series=other]"), .5), restNode.open], [[], true], "nothing is asked for the rest");
		restNode.dispatchEvent(new Event("toggle"));
		restNode.querySelector("li .open-source").click();
		assertEqual(heardAsks.at(-1)[1].source, "three", "a member by its ID");
	},

	"a fixed chart, and one with no command, has nothing to open by its marks"() {
		assertEqual([drawMarks({ isFixed: true }), testStage.appendChild(blockNode(chartData({ id: "bare" }), "page/3", {}))].map((drawnNode) => [drawnNode.querySelectorAll(".open-source, .open-mark").length, pressMark(drawnNode.querySelector("chart-plot"), .5).length]), [[0, 0], [0, 0]], "no button and no command");
	},

	"a stretch of the hours is drawn alone, and the others go round the end"() {
		const drawnNode = drawHours("day-part"), keysOf = (keyList) => keyList.forEach((keyName, keyIndex) => drawnNode.querySelector("chart-plot").dispatchEvent(new KeyboardEvent("keydown", { key: keyName, shiftKey: keyIndex > 6 && keyName !== "Enter", bubbles: true, cancelable: true })));
		keysOf(["Home", ...Array(6).fill("ArrowRight"), ...Array(15).fill("ArrowRight"), "Enter"]);
		assertEqual([drawnNode.querySelectorAll("chart-bucket").length, drawnNode.querySelector("chart-head").textContent], [16, `${clockText(6)} – ${clockText(22)}1,600`], "from 6 to 22 hours");
		drawnNode.querySelector(".other-groups").focus();
		drawnNode.querySelector(".other-groups").click();
		assertEqual([drawnNode.querySelectorAll("chart-bucket").length, drawnNode.querySelector("chart-head").textContent, document.activeElement.className], [8, `${clockText(22)} – ${clockText(6)}80`, "other-groups"], "the others go round the end, and the focus stays");
		drawnNode.querySelector("[data-way=pie]").click();
		assertEqual(drawnNode.querySelector("chart-head > b").textContent, "80", "a pie counts the stretch alone");
		drawnNode.querySelector("[data-way=table]").click();
		const tableRows = [...drawnNode.querySelectorAll("tbody tr")];
		assertEqual([tableRows.length, tableRows.filter((rowNode) => !rowNode.matches(".aside")).map((rowNode) => rowNode.querySelector("th").textContent).join(), drawnNode.querySelector("tfoot td:last-child").textContent], [24, [0, 1, 2, 3, 4, 5, 22, 23].map(clockText).join(), "80"], "the table keeps all in their order, and its sum is of the stretch");
		drawnNode.querySelector("[data-way=columns]").click();
		drawnNode.querySelector(".whole-time").click();
		assertEqual([drawnNode.querySelectorAll("chart-bucket").length, drawnNode.querySelector(".whole-time, .other-groups"), document.activeElement.localName], [24, null, "chart-plot"], "all of them come back");
	},

	"a stretch round the end is pulled in two again, and a mark in it says its ends"() {
		const drawnNode = drawHours("night-part");
		pressMark(drawnNode.querySelector("chart-plot"), 6.5, "mouse", 21.5);
		drawnNode.querySelector(".other-groups").click();
		pressMark(drawnNode.querySelector("chart-plot"), 1.5, "mouse", 3.5);
		assertEqual([drawnNode.querySelectorAll("chart-bucket").length, drawnNode.querySelector("chart-head > span").textContent], [3, `${clockText(23)} – ${clockText(2)}`], "a part of it goes round too");
		drawnNode.querySelector(".open-source").click();
		assertEqual(heardAsks.at(-1)[1], { chart: "night-part", askedFor: {}, source: "one", stretchEnds: [23, 1] }, "the IDs of the first and the last hour");
	},

	"ranges have a stretch and no others, and a list of categories has none"() {
		const rangesNode = drawHours("wide-part", { categories: { startsAt: 0, eachSpans: 10 }, sources: [{ id: "one", values: [1, 2, 3, 4] }, { id: "two", values: [0, 1, 0, 1] }] });
		pressMark(rangesNode.querySelector("chart-plot"), 1.5, "mouse", 2.5);
		assertEqual([rangesNode.querySelectorAll("chart-bucket").length, rangesNode.querySelector("chart-head").textContent, rangesNode.querySelector(".other-groups")], [2, "10 – 306", null], "two ranges");
		const listNode = drawHours("listed", { drawAs: "columns", categories: ["x", "y", "z"].map((groupId) => ({ id: groupId })), sources: [{ id: "one", values: [1, 2, 3] }, { id: "two", values: [0, 1, 0] }] });
		pressMark(listNode.querySelector("chart-plot"), .5, "mouse", 1.5);
		assertEqual(listNode.querySelectorAll("chart-bucket").length, 3, "a list has no order to go through");
	},

	"a state stands above the figures, with its reason and the time they were counted"() {
		for (const stateName of ["loading", "old", "cut", "failed"]) {
			const drawnNode = drawMarks({ id: `state-${stateName}`, state: stateName, reason: "The hall is slow", countedAt: "2026-05-04T09:30:00Z" }), stateNode = drawnNode.querySelector("chart-body > chart-state");
			assertEqual([stateNode?.firstChild.className, stateNode?.firstChild.textContent, stateNode?.querySelectorAll(".counted-at time").length, drawnNode.querySelector("chart-body > :first-child") === stateNode, drawnNode.querySelectorAll("chart-plot").length, drawnNode.querySelector("chart-note")], [`panel-${stateName}`, "The hall is slow", 1, true, 1, null], stateName);
		}
		assertEqual(drawMarks({ id: "state-none", state: "asleep" }).querySelector("chart-state"), null, "a state nobody knows is none");
	},

	"figures that are current say below them when they were counted, and that the role sees less"() {
		const drawnNode = drawMarks({ id: "counted", countedAt: "2026-05-04T09:30:00Z", isLimitedByRole: true }), noteNode = drawnNode.querySelector("chart-body > chart-note");
		assertEqual([noteNode === drawnNode.querySelector("chart-body").lastElementChild, noteNode?.querySelectorAll(".counted-at time").length, noteNode?.querySelectorAll(".limited-by-role").length], [true, 1, 1], "both in one line, last");
		assertEqual(drawMarks({ id: "plain-figures" }).querySelector("chart-note"), null, "nothing to say, no line");
		assertEqual(drawMarks({ id: "old-limited", state: "old", isLimitedByRole: true }).querySelectorAll("chart-note > .limited-by-role").length, 1, "the limit is said under an old answer too");
	},

	"with no figures the state fills the place of the chart"() {
		for (const [stateName, partName] of [["loading", "wait-shape[data-shape=chart]"], ["failed", "panel-state.panel-failed"], ["refused", "panel-state.panel-refused"], ["empty", "panel-state.panel-empty"], ["old", "panel-state.panel-old"], ["cut", "panel-state.panel-cut"]]) {
			const drawnNode = testStage.appendChild(blockNode({ kind: "chart", id: `none-${stateName}`, title: "Visits", label: "Visits", state: stateName, reason: "Ask the keeper" }, "0", {})), placeNode = drawnNode.querySelector("chart-body > chart-none");
			assertEqual([placeNode?.querySelectorAll(partName).length, drawnNode.querySelectorAll("chart-plot, chart-state, [role=alert]").length, placeNode?.getBoundingClientRect().height > 100, drawnNode.querySelectorAll("chart-ways > button").length], [1, 0, true, 0], stateName);
		}
		const emptyNode = drawMarks({ id: "none-known", sources: [] });
		assertEqual(emptyNode.querySelectorAll("chart-none > bars-none").length, 1, "figures nobody has yet stand in the same place");
	},

	"a refused chart draws no figure, even where one was sent"() {
		const drawnNode = drawMarks({ id: "refused-sent", state: "refused" });
		assertEqual([drawnNode.querySelectorAll("chart-plot, chart-legend").length, drawnNode.querySelectorAll("chart-none > .panel-refused").length], [0, 1], "only the refusal");
	},

	"an answer with a state alone keeps the figures before, but not under refused or empty"() {
		const drawnNode = drawMarks({ id: "kept-figures", countedAt: "2026-05-04T09:30:00Z" }), bodyNode = drawnNode.querySelector("chart-body"), nextAnswer = (stateName) => updateBlock(drawnNode, { kind: "chart", id: "kept-figures", label: "Runs", title: "Runs", state: stateName }, "0", {});
		nextAnswer("failed");
		assertEqual([drawnNode.querySelector("chart-body") === bodyNode, bodyNode.querySelectorAll("chart-plot").length, bodyNode.querySelectorAll("chart-state > .panel-failed").length, bodyNode.querySelectorAll("chart-state time").length], [true, 1, 1, 1], "failed");
		nextAnswer("loading");
		assertEqual([bodyNode.querySelectorAll("chart-plot").length, bodyNode.getAttribute("aria-busy")], [1, "true"], "loading");
		nextAnswer("refused");
		assertEqual([bodyNode.querySelectorAll("chart-plot").length, bodyNode.getAttribute("aria-busy")], [0, null], "refused");
		nextAnswer("failed");
		assertEqual([bodyNode.querySelectorAll("chart-plot").length, bodyNode.querySelectorAll("chart-none > .panel-failed").length], [0, 1], "what was refused does not come back by itself");
	},

	"on paper the marks keep their colours, and what can be pressed is left out"() {
		const drawnNode = drawMarks({ id: "printed" }), tableNode = drawMarks({ id: "printed-table", drawAs: "bars" }), printRules = [];
		tableNode.querySelector("[data-way=table]").click();
		const gatherRules = (ruleList) => [...ruleList].forEach((oneRule) => oneRule.media?.mediaText === "print" ? printRules.push(oneRule) : oneRule.styleSheet ? gatherRules(oneRule.styleSheet.cssRules) : oneRule.cssRules && gatherRules(oneRule.cssRules));
		[...document.styleSheets].forEach(({ cssRules }) => gatherRules(cssRules));
		const seenParts = () => [...[drawnNode.querySelector("chart-ways"), drawnNode.querySelector(".show-alone"), drawnNode.querySelector(".open-source"), tableNode.querySelector("value-copy > button")].map((partNode) => getComputedStyle(partNode).display === "none"), getComputedStyle(drawnNode.querySelector("chart-body")).webkitPrintColorAdjust === "exact"];
		const onScreen = seenParts();
		printRules.forEach(({ media: mediaList }) => { mediaList.mediaText = "all"; });
		const onPaper = seenParts();
		printRules.forEach(({ media: mediaList }) => { mediaList.mediaText = "print"; });
		assertEqual([onScreen, onPaper], [Array(5).fill(false), Array(5).fill(true)], "on the screen, then on paper");
	},

	async "a field that is declared wrong says so in the place of the controls, and the chart stands"() {
		const drawnNode = testStage.appendChild(blockNode(chartData({ askFields: [{ name: "timeSpan", kind: "timeSpan", options: ["a week"] }] }), "page/1", CHART_TOOLS));
		assertEqual([/a week/.test((await partOf(drawnNode, "chart-ask [role=alert]")).textContent), drawnNode.querySelectorAll("chart-plot").length], [true, 1], "the message and the plot");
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
document.title = `${failedCount === 0 ? "PASS" : "FAIL"} mlt261 chart controls tests`;
document.documentElement.dataset.testResult = failedCount === 0 ? "pass" : "fail";
