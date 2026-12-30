// A chart drawn from the one shape of data: stacked bars, lines or areas over time. See docs/charts.md.

import { el } from "../mlt261/markup.js";
import { momentDate, pageLanguage, valueNode } from "../mlt261/values.js";
import { chartFigures } from "./chart-figures.js";

const SVG_SPACE = "http://www.w3.org/2000/svg";
/** So many colours stand apart. A source past them joins the rest. */
const MOST_COLOURS = 9;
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

const roundPlace = (placeNumber) => Number(placeNumber.toFixed(4));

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

/** The marks under the plot: at round places of the calendar where these are few, or else evenly. */
function markNodes(startDates, isDateOnly, stretchLength) {
	// a date with no time is the same day everywhere, any other is where the person is
	const partList = startDates.map((startDate) => isDateOnly
		? { monthDay: startDate.getUTCDate(), weekDay: startDate.getUTCDay(), monthCount: startDate.getUTCFullYear() * 12 + startDate.getUTCMonth(), minuteCount: 0 }
		: { monthDay: startDate.getDate(), weekDay: startDate.getDay(), monthCount: startDate.getFullYear() * 12 + startDate.getMonth(), minuteCount: startDate.getHours() * 60 + startDate.getMinutes() });
	const bucketIndexes = [...startDates.keys()];
	const markedIndexes = MARK_RULES.map((markRule) => bucketIndexes.filter((bucketIndex) => markRule(partList[bucketIndex]))).find(({ length: markCount }) => markCount >= 3 && markCount <= MOST_MARKS)
		?? bucketIndexes.filter((bucketIndex) => bucketIndex % Math.ceil(startDates.length / 4) === 0);
	const isByMonth = stretchLength === "month" || (startDates.length > 1 && markedIndexes.every((bucketIndex) => partList[bucketIndex].monthDay === 1 && partList[bucketIndex].minuteCount === 0));
	return markedIndexes.map((bucketIndex) => {
		const { minuteCount, monthCount } = partList[bucketIndex], markPlace = (bucketIndex + .5) / startDates.length * 100;
		return el("span", { class: startDates.length > 1 && (markPlace < 10 ? "first" : markPlace > 90 && "last"), style: { "inset-inline-start": `${roundPlace(markPlace)}%` } }, startDates[bucketIndex].toLocaleString(pageLanguage(), {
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

/** The outline of one row, `{ placeAcross, placeStart, placeEnd }` for each bucket, or null where it breaks. */
function pathText(placeList, isArea) {
	const partTexts = [], halfWidth = 25 / placeList.length;
	let placeRun = [];
	for (const onePlace of [...placeList, null]) {
		if (onePlace) {
			placeRun.push(onePlace);
			continue;
		}
		if (placeRun.length > 0) {
			// an area of one bucket alone gets a width of its own, and a line of one is closed, so that it is drawn as a dot
			const areaRun = placeRun.length === 1 && isArea ? [-halfWidth, halfWidth].map((sideStep) => ({ ...placeRun[0], placeAcross: placeRun[0].placeAcross + sideStep })) : placeRun;
			const outlineText = [...areaRun.map(({ placeAcross, placeEnd }) => [placeAcross, placeEnd]), ...isArea ? areaRun.map(({ placeAcross, placeStart }) => [placeAcross, placeStart]).reverse() : []]
				.map(([placeAcross, placeUp]) => `${roundPlace(placeAcross)} ${roundPlace(100 - placeUp)}`).join("L");
			partTexts.push(`M${outlineText}${isArea || placeRun.length === 1 ? "Z" : ""}`);
		}
		placeRun = [];
	}
	return partTexts.join("");
}

const rowName = ({ isRest, shownName, rowId, rowCount }) => isRest ? [el("span", { class: "chart-rest" }), el("small", null, valueNode(rowCount, { kind: "number" }))] : el("span", null, shownName ?? rowId);

function drawnNodes(blockData) {
	const { measure: givenMeasure, label: chartLabel, moments: momentList, eachLasts: stretchLength, isLastUnfinished, drawAs = givenMeasure.addsUp === "always" ? "bars" : "lines" } = blockData;
	const { chartType, sourceRows, bucketRows, grandTotal } = chartFigures({ ...blockData, maxNamed: Math.min(blockData.maxNamed ?? MOST_COLOURS, MOST_COLOURS) }), measureField = { kind: "number", ...givenMeasure }, isTrend = chartType === "trend", isAdded = measureField.addsUp !== "never";
	if (!["bars", "lines", "areas"].includes(drawAs)) {
		throw new TypeError(`The drawAs of a chart is bars, lines or areas, not ${drawAs}`);
	}
	const knownFigures = sourceRows.flatMap(({ figures }) => figures).filter((oneFigure) => oneFigure !== null);
	if (knownFigures.length === 0) {
		return el("bars-none");
	}
	const figureNode = (shownFigure, figureField = measureField) => valueNode(measureField.kind === "money" ? { amount: shownFigure, currency: measureField.currency } : shownFigure, figureField);
	const isDateOnly = isTrend && ["day", "week", "month"].includes(stretchLength), startDates = isTrend ? momentList.map(momentDate) : [];
	const tableNode = el("bars-table", null, el("table", { "aria-label": chartLabel },
		el("thead", null, el("tr", null, el("th"), ...sourceRows.map((sourceRow) => el("th", { scope: "col" }, rowName(sourceRow))), isAdded && sourceRows.length > 1 && el("th", { scope: "col" }, el("span", { class: "series-sum" })))),
		el("tbody", null, ...bucketRows.map((bucketRow, bucketIndex) => el("tr", null,
			el("th", { scope: "row" }, !isTrend ? rowName(bucketRow) : stretchLength === "month" ? valueNode(bucketRow.rowId.slice(0, 7), { kind: "month" }) : valueNode(bucketRow.rowId, { kind: isDateOnly ? "day" : "moment" })),
			...[...sourceRows.map(({ figures }) => figures[bucketIndex]), ...isAdded && sourceRows.length > 1 ? [bucketRow.rowTotal] : []].map((shownFigure) => el("td", null, shownFigure !== null && figureNode(shownFigure))))))));
	if (!isTrend) {
		return tableNode;
	}
	const hasNegative = knownFigures.some((oneFigure) => oneFigure < 0), isPart = isAdded && !hasNegative && blockData.isPartOfWhole === true;
	const formName = !isAdded ? "lines" : drawAs === "areas" && hasNegative ? "bars" : drawAs, isStacked = formName !== "lines";
	const upSums = bucketRows.map(() => 0), downSums = bucketRows.map(() => 0);
	/** Where each figure begins and ends on the scale. A stack grows away from zero both ways. */
	const extentRows = sourceRows.map(({ figures }) => figures.map((oneFigure, bucketIndex) => {
		const shownFigure = oneFigure === null || !isPart ? oneFigure : bucketRows[bucketIndex].rowTotal > 0 ? oneFigure / bucketRows[bucketIndex].rowTotal * 100 : null;
		if (shownFigure === null || !isStacked) {
			return shownFigure === null ? null : [shownFigure, shownFigure];
		}
		const sideSums = shownFigure < 0 ? downSums : upSums, stackStart = sideSums[bucketIndex];
		sideSums[bucketIndex] += shownFigure;
		return [stackStart, sideSums[bucketIndex]];
	}));
	const shownExtents = extentRows.flat(2).filter((oneFigure) => oneFigure !== null), scaleField = isPart ? { kind: "percent" } : measureField;
	const leastStep = measureField.digits !== undefined ? 10 ** -measureField.digits : knownFigures.every(Number.isInteger) ? 1 : 0;
	// not by spreading, as a long time has more figures than a call takes
	const [leastFigure, greatestFigure] = shownExtents.reduce(([leastSoFar, greatestSoFar], oneFigure) => [Math.min(leastSoFar, oneFigure), Math.max(greatestSoFar, oneFigure)], isStacked ? [0, isPart ? 100 : 0] : [Infinity, -Infinity]);
	const scaleList = isPart && isStacked ? [0, 25, 50, 75, 100] : scaleSteps(leastFigure, greatestFigure, isPart ? 0 : leastStep, scaleField.kind === "period");
	const scalePlace = (scaleFigure) => (scaleFigure - scaleList[0]) / (scaleList.at(-1) - scaleList[0]) * 100;
	const seriesKeys = sourceRows.map(({ isRest }, sourceIndex) => isRest ? "other" : String(sourceIndex + 1)), lastIndex = bucketRows.length - 1;
	const plotNode = el("chart-plot", { role: "img", "aria-label": chartLabel });
	if (formName === "bars") {
		plotNode.append(...bucketRows.map(({ rowTotal }, bucketIndex) => el("chart-bucket", { class: rowTotal === null ? "unknown" : isLastUnfinished && bucketIndex === lastIndex && "unfinished" }, ...extentRows.map((sourceExtents, sourceIndex) => {
			const [partStart, partEnd] = sourceExtents[bucketIndex] ?? [0, 0], [lowPlace, highPlace] = [Math.min(partStart, partEnd), Math.max(partStart, partEnd)].map(scalePlace);
			const isBelow = partEnd < partStart, isOuter = partEnd === (isBelow ? downSums : upSums)[bucketIndex];
			return partStart !== partEnd && el("i", { "data-series": seriesKeys[sourceIndex], class: [isBelow && "below", isOuter && "outer"].filter(Boolean).join(" "), style: { "inset-block-end": `${roundPlace(lowPlace)}%`, "block-size": `${roundPlace(highPlace - lowPlace)}%` } });
		}))));
	} else {
		const drawingNode = document.createElementNS(SVG_SPACE, "svg"), isArea = formName === "areas";
		drawingNode.setAttribute("viewBox", "0 0 100 100");
		drawingNode.setAttribute("preserveAspectRatio", "none");
		extentRows.forEach((sourceExtents, sourceIndex) => {
			const placeList = sourceExtents.map((oneExtent, bucketIndex) => oneExtent && { placeAcross: (bucketIndex + .5) / sourceExtents.length * 100, placeStart: scalePlace(oneExtent[0]), placeEnd: scalePlace(oneExtent[1]) });
			for (const [pathClass, pathPlaces] of isLastUnfinished ? [[null, placeList.map((onePlace, bucketIndex) => bucketIndex === lastIndex ? null : onePlace)], ["unfinished", placeList.map((onePlace, bucketIndex) => bucketIndex >= lastIndex - 1 ? onePlace : null)]] : [[null, placeList]]) {
				const outlineText = pathText(pathPlaces, isArea);
				if (outlineText) {
					const pathNode = document.createElementNS(SVG_SPACE, "path");
					pathNode.setAttribute("d", outlineText);
					pathNode.dataset.series = seriesKeys[sourceIndex];
					pathClass && pathNode.setAttribute("class", pathClass);
					drawingNode.append(pathNode);
				}
			}
		});
		plotNode.append(drawingNode);
		plotNode.className = formName;
	}
	const isMoney = scaleField.kind === "money" && scaleField.currency;
	const stepNode = (scaleFigure) => isMoney || scaleField.kind === "number" ? el("span", null, scaleFigure.toLocaleString(pageLanguage(), { notation: "compact", minimumFractionDigits: 0, maximumFractionDigits: 2, ...isMoney && { style: "currency", currency: isMoney } })) : el("span", null, isPart ? valueNode(scaleFigure, scaleField) : figureNode(scaleFigure, { ...measureField, unit: undefined }));
	return [
		el("chart-head", null, el("span", null, spanText(startDates, isDateOnly, stretchLength)), grandTotal !== null && el("b", null, figureNode(grandTotal))),
		el("chart-frame", null,
			el("chart-scale", { "aria-hidden": "true" }, ...scaleList.map(stepNode).reverse()),
			el("chart-lines", { "aria-hidden": "true" }, ...scaleList.map((scaleFigure) => el("i", { class: scaleFigure === 0 && "zero", style: { "inset-block-end": `${roundPlace(scalePlace(scaleFigure))}%` } }))),
			plotNode,
			el("chart-marks", { "aria-hidden": "true" }, ...markNodes(startDates, isDateOnly, stretchLength))),
		sourceRows.length > 1 && el("chart-legend", null, el("ul", null, ...sourceRows.map((sourceRow, sourceIndex) => {
			const legendFigure = measureField.addsUp === "always" ? sourceRow.rowTotal : sourceRow.figures.at(-1);
			return el("li", null, el("i", { "data-series": seriesKeys[sourceIndex] }), rowName(sourceRow), el("b", null, legendFigure === null ? "–" : figureNode(legendFigure)));
		}))),
		el("details", null, el("summary", { class: "as-table" }), tableNode)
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
