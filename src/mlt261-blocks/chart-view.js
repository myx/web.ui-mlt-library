// A chart drawn from the one shape of data: its scale, its marks of time, its legend and its table around a form. See docs/charts.md.

import { el } from "../mlt261/markup.js";
import { momentDate, pageLanguage, valueNode } from "../mlt261/values.js";
import { chartFigures } from "./chart-figures.js";
import { CHART_FORMS, roundPlace } from "./chart-forms.js";

/** So many colours stand apart. A source past them joins the rest. */
const MOST_COLOURS = 9;
/** The colour each source got first on this page, by its ID. The oldest is forgotten past the bound. */
const COLOUR_BY_SOURCE = new Map();
const MOST_REMEMBERED = 1000;
const LENGTH_SECONDS = { minute: 60, hour: 3600 };
/** Steps that a clock knows. Longer ones are counted in days. */
const CLOCK_STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 21600, 43200, 86400, 172800];
/** So many marks of time have room under a chart on a phone. */
const MOST_MARKS = 5;
/** Where a mark may stand, the closest first. */
const MARK_RULES = [
	() => true, ...[5, 10, 15, 30, 60].map((minuteStep) => ({ minuteCount }) => minuteCount % minuteStep === 0), ...[2, 3, 6, 12, 24].map((hourStep) => ({ minuteCount }) => minuteCount % (hourStep * 60) === 0),
	({ minuteCount, weekDay }) => minuteCount === 0 && weekDay === 1, ...[1, 3, 6, 12, 60, 120].map((monthStep) => ({ minuteCount, monthDay, monthCount }) => minuteCount === 0 && monthDay === 1 && monthCount % monthStep === 0)
];

/** A word under the plot, in the middle of its bucket, and inside the plot at both ends. */
function markNode(bucketIndex, bucketCount, ...markNodes) {
	return el("span", { style: { "--lt-place": roundPlace((bucketIndex + .5) / bucketCount * 100) } }, ...markNodes);
}

/** Round numbers from the least to the greatest or just past them: the closest steps that need five spaces at most. */
function scaleSteps(leastFigure, greatestFigure, leastStep, isPeriod) {
	const roughStep = (greatestFigure - leastFigure || Math.abs(greatestFigure) || 1) / 5, stepUnit = isPeriod && roughStep > 86400 ? 86400 : 1, tenPower = stepUnit * 10 ** Math.floor(Math.log10(roughStep / stepUnit));
	// a sum such as .1 + .2 is a little off, and must not open a step of its own
	const stepEnds = (knownStep) => [Math.floor(Number((leastFigure / knownStep).toPrecision(12))), Math.ceil(Number((greatestFigure / knownStep).toPrecision(12)))];
	const scaleStep = (isPeriod && roughStep <= 86400 ? CLOCK_STEPS : [1, 2, 5, 10, 20].map((stepFactor) => stepFactor * tenPower)).map((knownStep) => Math.max(leastStep, knownStep)).find((knownStep) => {
		const [firstStep, lastStep] = stepEnds(knownStep);
		return lastStep - firstStep <= 5;
	});
	const [firstStep, lastStep] = stepEnds(scaleStep);
	return Array.from({ length: Math.max(1, lastStep - firstStep) + 1 }, (emptySlot, stepIndex) => Number(((firstStep + stepIndex) * scaleStep).toPrecision(12)));
}

/** The marks of time under the plot: at round places of the calendar where these are few, or else evenly. */
function timeMarks(startDates, isDateOnly, stretchLength) {
	// a date with no time is the same day everywhere, any other is where the person is
	const partList = startDates.map((startDate) => isDateOnly
		? { monthDay: startDate.getUTCDate(), weekDay: startDate.getUTCDay(), monthCount: startDate.getUTCFullYear() * 12 + startDate.getUTCMonth(), minuteCount: 0 }
		: { monthDay: startDate.getDate(), weekDay: startDate.getDay(), monthCount: startDate.getFullYear() * 12 + startDate.getMonth(), minuteCount: startDate.getHours() * 60 + startDate.getMinutes() });
	const bucketIndexes = [...startDates.keys()];
	const markedIndexes = MARK_RULES.map((markRule) => bucketIndexes.filter((bucketIndex) => markRule(partList[bucketIndex]))).find(({ length: markCount }) => markCount >= 3 && markCount <= MOST_MARKS)
		?? bucketIndexes.filter((bucketIndex) => bucketIndex % Math.ceil(startDates.length / 4) === 0);
	const isByMonth = stretchLength === "month" || (startDates.length > 1 && markedIndexes.every((bucketIndex) => partList[bucketIndex].monthDay === 1 && partList[bucketIndex].minuteCount === 0));
	return markedIndexes.map((bucketIndex) => {
		const { minuteCount, monthCount } = partList[bucketIndex];
		return markNode(bucketIndex, startDates.length, startDates[bucketIndex].toLocaleString(pageLanguage(), {
			timeZone: isDateOnly ? "UTC" : undefined,
			...isByMonth ? monthCount % 12 === 0 ? { year: "numeric" } : { month: "short" } : isDateOnly || minuteCount === 0 ? { day: "numeric", month: "short" } : { timeStyle: "short" }
		}));
	});
}

/** From the first start to the last end, as the language of the page writes a span. Whole days have no time. */
function spanText(startDates, isDateOnly, stretchLength) {
	const lastEnd = new Date(startDates.at(-1).getTime() + (stretchLength === "week" ? 6 * 86400 : isDateOnly ? 0 : LENGTH_SECONDS[stretchLength] ?? stretchLength ?? 0) * 1000);
	const isWholeDays = !isDateOnly && lastEnd > startDates[0] && [startDates[0], lastEnd].every((endDate) => endDate.getHours() + endDate.getMinutes() === 0);
	return new Intl.DateTimeFormat(pageLanguage(), {
		timeZone: isDateOnly ? "UTC" : undefined, year: "numeric", month: "short",
		...stretchLength === "month" ? {} : { day: "numeric" }, ...isDateOnly || isWholeDays ? {} : { hour: "numeric", minute: "2-digit" }
	}).formatRange(startDates[0], isWholeDays ? new Date(lastEnd - 1) : lastEnd);
}

/** The colour of each row, `other` for the rest. Those with a colour of their own go first, and the others take what is free. */
function rowColours(sourceRows) {
	const freeColours = new Set(Array.from({ length: MOST_COLOURS }, (emptySlot, colourIndex) => String(colourIndex + 1)));
	const keptColours = sourceRows.map(({ isRest, rowId }) => isRest ? "other" : freeColours.delete(COLOUR_BY_SOURCE.get(rowId)) ? COLOUR_BY_SOURCE.get(rowId) : null);
	return keptColours.map((keptColour, rowIndex) => {
		if (keptColour) {
			return keptColour;
		}
		const [firstFree] = freeColours, { rowId } = sourceRows[rowIndex];
		freeColours.delete(firstFree);
		if (!COLOUR_BY_SOURCE.has(rowId)) {
			COLOUR_BY_SOURCE.set(rowId, firstFree);
			COLOUR_BY_SOURCE.size > MOST_REMEMBERED && COLOUR_BY_SOURCE.delete(COLOUR_BY_SOURCE.keys().next().value);
		}
		return firstFree;
	});
}

const rowName = ({ isRest, shownName, rowId, rowCount }) => isRest ? el("span", { class: "chart-rest" }, el("small", null, valueNode(rowCount, { kind: "number" }))) : el("span", null, shownName ?? rowId);

function drawnNodes(blockData) {
	const { measure: givenMeasure, label: chartLabel, moments: momentList, eachLasts: stretchLength, isLastUnfinished, pieBy = momentList ? "source" : "category" } = blockData;
	const isTrend = momentList !== undefined, usualForm = isTrend && givenMeasure.addsUp !== "always" ? "lines" : "bars", drawAs = blockData.drawAs ?? usualForm, isPieAsked = drawAs === "pie", knownForms = isTrend ? ["bars", "lines", "areas", "pie"] : ["bars", "columns", "pie"];
	if (!knownForms.includes(drawAs)) {
		throw new TypeError(`The drawAs of this chart is ${knownForms.join(", ")}, not ${drawAs}`);
	}
	if (!(isTrend ? ["source"] : ["source", "category"]).includes(pieBy)) {
		throw new TypeError(`This chart has no pieBy ${pieBy}`);
	}
	const { sourceRows, bucketRows, grandTotal } = chartFigures({
		...blockData, maxNamed: Math.min(blockData.maxNamed ?? MOST_COLOURS, MOST_COLOURS),
		...isPieAsked && pieBy === "category" && blockData.categories?.length > MOST_COLOURS && { categoryOrder: "greatestFirst" }
	});
	const measureField = { kind: "number", ...givenMeasure }, isAdded = measureField.addsUp !== "never", knownFigures = sourceRows.flatMap(({ figures }) => figures).filter((oneFigure) => oneFigure !== null);
	if (knownFigures.length === 0) {
		return el("bars-none");
	}
	const hasNegative = knownFigures.some((oneFigure) => oneFigure < 0), isPie = isPieAsked && isAdded && !hasNegative && grandTotal > 0, shownForm = isPieAsked ? usualForm : drawAs;
	const formName = isPie ? "pie" : !isTrend ? shownForm === "columns" && (isAdded || sourceRows.length === 1) ? "standing" : "lying" : !isAdded ? "lines" : shownForm === "bars" || (shownForm === "areas" && hasNegative) ? "standing" : shownForm;
	const isStacked = formName !== "lines" && (isAdded || sourceRows.length === 1), isPart = isAdded && !hasNegative && blockData.isPartOfWhole === true;
	const figureNode = (shownFigure, figureField = measureField) => valueNode(measureField.kind === "money" ? { amount: shownFigure, currency: measureField.currency } : shownFigure, figureField);
	const isDateOnly = isTrend && ["day", "week", "month"].includes(stretchLength), startDates = isTrend ? momentList.map(momentDate) : [];
	const upSums = bucketRows.map(() => 0), downSums = bucketRows.map(() => 0);
	/** Where each figure begins and ends on the scale. A stack grows away from zero both ways. */
	const extentRows = sourceRows.map(({ figures }) => figures.map((oneFigure, bucketIndex) => {
		const shownFigure = oneFigure === null || !isPart ? oneFigure : bucketRows[bucketIndex].rowTotal > 0 ? oneFigure / bucketRows[bucketIndex].rowTotal * 100 : null;
		if (shownFigure === null || !isStacked) {
			return shownFigure === null ? null : [formName === "lines" ? shownFigure : 0, shownFigure];
		}
		const sideSums = shownFigure < 0 ? downSums : upSums, stackStart = sideSums[bucketIndex];
		sideSums[bucketIndex] += shownFigure;
		return [stackStart, sideSums[bucketIndex]];
	}));
	const scaleField = isPart ? { kind: "percent" } : measureField, leastStep = measureField.digits !== undefined ? 10 ** -measureField.digits : knownFigures.every(Number.isInteger) ? 1 : 0;
	// not by spreading, as a long time has more figures than a call takes
	const [leastFigure, greatestFigure] = extentRows.flat(2).reduce(([leastSoFar, greatestSoFar], oneFigure) => oneFigure === null ? [leastSoFar, greatestSoFar] : [Math.min(leastSoFar, oneFigure), Math.max(greatestSoFar, oneFigure)], formName === "lines" ? [Infinity, -Infinity] : [0, isPart ? 100 : 0]);
	// a lying bar says its figure beside it, so it has no steps and takes the whole width
	const scaleList = formName === "lying" ? [leastFigure, greatestFigure || 1] : isPart && isStacked ? [0, 25, 50, 75, 100] : scaleSteps(leastFigure, greatestFigure, isPart ? 0 : leastStep, scaleField.kind === "period");
	const scalePlace = (scaleFigure) => (scaleFigure - scaleList[0]) / (scaleList.at(-1) - scaleList[0]) * 100;
	const seriesKeys = rowColours(sourceRows), isByCategory = isPie && pieBy === "category", partRows = isByCategory ? bucketRows : sourceRows, partKeys = isByCategory ? rowColours(bucketRows) : seriesKeys;
	const formNode = CHART_FORMS[formName]({ chartLabel, formName, bucketRows, extentRows, seriesKeys, scalePlace, isLastUnfinished, isStacked, rowName, figureNode, partRows, partKeys, grandTotal });
	const legendNode = (isPie || sourceRows.length > 1) && el("chart-legend", null, el("ul", null, ...partRows.map((partRow, partIndex) => {
		const legendFigure = isTrend && measureField.addsUp !== "always" ? partRow.figures.at(-1) : partRow.rowTotal;
		return el("li", null, el("i", { "data-series": partKeys[partIndex] }), rowName(partRow), (isTrend || isAdded) && el("b", null, legendFigure === null ? "–" : figureNode(legendFigure)),
			isPie && el("small", null, valueNode(Math.round((legendFigure ?? 0) / grandTotal * 1000) / 10, { kind: "percent" })));
	})));
	const isMoney = scaleField.kind === "money" && scaleField.currency;
	const stepNode = (scaleFigure) => isMoney || scaleField.kind === "number" ? el("span", null, scaleFigure.toLocaleString(pageLanguage(), { notation: "compact", minimumFractionDigits: 0, maximumFractionDigits: 2, ...isMoney && { style: "currency", currency: isMoney } })) : el("span", null, isPart ? valueNode(scaleFigure, scaleField) : figureNode(scaleFigure, { ...measureField, unit: undefined }));
	const markStep = Math.ceil(bucketRows.length / MOST_MARKS);
	return [
		(isTrend || grandTotal !== null) && el("chart-head", null, isTrend && el("span", null, spanText(startDates, isDateOnly, stretchLength)), grandTotal !== null && el("b", null, figureNode(grandTotal))),
		...isPie ? [el("chart-pie", null, formNode, legendNode)] : [
			formName === "lying" ? formNode : el("chart-frame", null,
				el("chart-scale", { "aria-hidden": "true" }, ...scaleList.map(stepNode).reverse()),
				el("chart-lines", { "aria-hidden": "true" }, ...scaleList.map((scaleFigure) => el("i", { class: scaleFigure === 0 && "zero", style: { "inset-block-end": `${roundPlace(scalePlace(scaleFigure))}%` } }))),
				el("chart-plot", { role: "img", "aria-label": chartLabel, class: formName }, ...[formNode].flat()),
				el("chart-marks", { "aria-hidden": "true" }, ...isTrend ? timeMarks(startDates, isDateOnly, stretchLength) : bucketRows.flatMap((bucketRow, bucketIndex) => bucketIndex % markStep === 0 ? [markNode(bucketIndex, bucketRows.length, rowName(bucketRow))] : []))),
			legendNode
		],
		(formName !== "lying" || (isStacked && sourceRows.length > 1)) && el("details", null, el("summary", { class: "as-table" }), el("bars-table", null, el("table", { "aria-label": chartLabel },
			el("thead", null, el("tr", null, el("th"), ...sourceRows.map((sourceRow) => el("th", { scope: "col" }, rowName(sourceRow))), isAdded && sourceRows.length > 1 && el("th", { scope: "col" }, el("span", { class: "series-sum" })))),
			el("tbody", null, ...bucketRows.map((bucketRow, bucketIndex) => el("tr", null,
				el("th", { scope: "row" }, !isTrend ? rowName(bucketRow) : stretchLength === "month" ? valueNode(bucketRow.rowId.slice(0, 7), { kind: "month" }) : valueNode(bucketRow.rowId, { kind: isDateOnly ? "day" : "moment" })),
				...[...sourceRows.map(({ figures }) => figures[bucketIndex]), ...isAdded && sourceRows.length > 1 ? [bucketRow.rowTotal] : []].map((shownFigure) => el("td", null, shownFigure !== null && figureNode(shownFigure)))))))))
	];
}

/** What a service sent wrong stands in the place of its chart, and the blocks around it stay. */
export function chartNodes(blockData) {
	try {
		return drawnNodes(blockData);
	} catch (chartError) {
		return el("p", { role: "alert" }, chartError.message);
	}
}
