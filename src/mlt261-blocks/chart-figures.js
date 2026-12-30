// The arithmetic of a chart, with no drawing: who is named, what stands in the rest, and what may be added. See docs/charts.md.

/** What is not known adds nothing, and with nothing known there is no sum. */
const addFigures = (figureList) => figureList.reduce((figureSum, oneFigure) => oneFigure === null ? figureSum : (figureSum ?? 0) + oneFigure, null);

/** The first lines by rank, or as given with no `rankOf`. All others, and `unlistedLine` of the service, become one rest at the end. */
function foldLines(givenLines, unlistedLine, lineLimit, rankOf, isAdded, totalOf) {
	const totalLines = givenLines.map((givenLine) => ({ ...givenLine, totalFigure: totalOf(givenLine) }));
	const orderedLines = rankOf ? totalLines.map((totalLine) => ({ totalLine, rankFigure: rankOf(totalLine) ?? -Infinity })).sort((oneRank, otherRank) => oneRank.rankFigure === otherRank.rankFigure ? 0 : otherRank.rankFigure - oneRank.rankFigure).map(({ totalLine }) => totalLine) : totalLines;
	const memberLines = orderedLines.slice(lineLimit), unlistedCount = unlistedLine?.count ?? 0;
	if (memberLines.length + unlistedCount === 0) {
		return orderedLines;
	}
	const addedLines = unlistedLine ? [...memberLines, unlistedLine] : memberLines;
	const restLine = { isRest: true, lineCount: memberLines.length + unlistedCount, unlistedCount, memberLines, figures: addedLines[0].figures.map((emptySlot, figureIndex) => isAdded ? addFigures(addedLines.map(({ figures }) => figures[figureIndex])) : null) };
	return [...orderedLines.slice(0, lineLimit), { ...restLine, totalFigure: totalOf(restLine) }];
}

/** The lines of a chart by source and by bucket. `null` is not known. Data that does not fit is an error. */
export function chartFigures({ measure: { nature: measureNature }, moments: momentList, groups: groupList, groupOrder = "given", sources: sourceList, rest: { sources: restSources, groups: restGroups, both: bothFigure = null } = {}, whole: { values: wholeFigures } = {}, limit: lineLimit = 9, rankBy: rankName }) {
	const isTrend = momentList !== undefined, isAdded = measureNature !== "ratio", isAddedAcross = measureNature === "amount" || (isAdded && !isTrend);
	if (isTrend === (groupList !== undefined)) {
		throw new TypeError("A chart has moments or groups, and never both");
	}
	if (!["amount", "level", "ratio"].includes(measureNature)) {
		throw new TypeError(`The nature of a measure is amount, level or ratio, not ${measureNature}`);
	}
	if (![undefined, ...isAddedAcross ? ["sum"] : [], ...isTrend ? ["latest"] : []].includes(rankName)) {
		throw new TypeError(`This chart has no rankBy ${rankName}`);
	}
	if (!["given", "rank"].includes(groupOrder)) {
		throw new TypeError(`The groupOrder is given or rank, not ${groupOrder}`);
	}
	if (restGroups && (isTrend || (isAdded && restGroups.values.length !== sourceList.length))) {
		throw new RangeError("The rest of the groups is for a chart of groups, with one value for each source");
	}
	const bucketHeads = isTrend ? momentList.map((bucketMoment) => ({ lineId: bucketMoment })) : groupList.map(({ id: groupId, name: groupName }) => ({ lineId: groupId, shownName: groupName }));
	/** The figures a service sent for each bucket. They stand by place, so one missing would move all others. */
	const checkedFigures = (figureList, ownerName) => {
		if (figureList.length !== bucketHeads.length) {
			throw new RangeError(`${ownerName} has ${figureList.length} values for ${bucketHeads.length} buckets`);
		}
		return figureList;
	};
	const sourceFigures = sourceList.map(({ id: sourceId, values: figureList }) => checkedFigures(figureList, sourceId));
	restSources && isAdded && sourceFigures.push(checkedFigures(restSources.values, "The rest of the sources"));
	wholeFigures && checkedFigures(wholeFigures, "The whole");
	const bucketLines = foldLines(
		bucketHeads.map((bucketHead, bucketIndex) => ({ ...bucketHead, figures: sourceFigures.map((figureList) => figureList[bucketIndex]), wholeFigure: wholeFigures?.[bucketIndex] ?? null })),
		restGroups && { count: restGroups.count, figures: isAdded ? [...restGroups.values, ...restSources ? [bothFigure] : []] : sourceFigures.map(() => null) },
		groupOrder === "rank" ? lineLimit : Infinity,
		groupOrder === "rank" && (({ figures, totalFigure }) => totalFigure ?? (!isAdded && figures.length === 1 ? figures[0] : null)),
		isAdded, ({ figures, wholeFigure = null }) => isAdded ? addFigures(figures) : wholeFigure
	);
	const foldedFigures = (sourceIndex) => bucketLines.map(({ figures }) => figures[sourceIndex]), totalOf = (figureList) => isAddedAcross ? addFigures(figureList) : isAdded ? figureList.at(-1) ?? null : null;
	const sourceLines = foldLines(
		sourceList.map(({ id: sourceId, name: sourceName, state: sourceState }, sourceIndex) => ({ lineId: sourceId, shownName: sourceName, sourceState, figures: foldedFigures(sourceIndex) })),
		restSources && { count: restSources.count, figures: isAdded ? foldedFigures(sourceList.length) : bucketLines.map(() => null) },
		lineLimit,
		({ figures, totalFigure }) => isTrend && (rankName === "latest" || !isAddedAcross) ? figures.at(-1) : totalFigure ?? (!isAdded && figures.length === 1 ? figures[0] : null),
		isAdded, ({ figures }) => totalOf(figures)
	);
	return { chartType: isTrend ? "trend" : "distribution", sourceLines, bucketLines, wholeTotal: totalOf(bucketLines.map(({ totalFigure }) => totalFigure)) };
}
