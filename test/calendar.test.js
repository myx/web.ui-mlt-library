// Runs in calendar.html. A test passes when its function returns, and fails when it throws.

import * as mlt from "../src/mlt261/index.js";

const { el } = mlt, testReport = document.getElementById("testReport"), testStage = document.getElementById("testStage");
let failedCount = 0;

function assertEqual(actualValue, expectedValue, checkedMatter) {
	const [actualText, expectedText] = [JSON.stringify(actualValue), JSON.stringify(expectedValue)];
	if (actualText !== expectedText) {
		throw new Error(`${checkedMatter}: expected ${expectedText}, got ${actualText}`);
	}
}

const nextTurn = () => new Promise((resolve) => setTimeout(resolve));
/** Wednesday, 14:30 in the zone of the cases, which has one hour of summer time more than UTC+2. */
const NOW_TIME = Date.parse("2026-05-06T11:30:00Z"), CASE_ZONE = "Europe/Riga";
const utcOf = (dayNumber, clockText) => new Date(Date.parse(`2026-05-${String(dayNumber).padStart(2, "0")}T${clockText}:00Z`) - 3 * 3600000).toISOString();

/** A nightly run, a sync each half hour of Wednesday, and one that failed at 14:10. */
const caseEntries = () => [
	...[4, 5, 6, 7, 8, 9, 10].map((dayNumber) => ({ id: `night-${dayNumber}`, kind: "night", moment: utcOf(dayNumber, "02:00"), until: utcOf(dayNumber, "03:30"), name: "Nightly copy", command: "open", argument: `night-${dayNumber}`, state: dayNumber < 6 ? "done" : undefined })),
	...Array.from({ length: 48 }, (emptySlot, slotIndex) => ({ id: `sync-${slotIndex}`, kind: "sync", moment: new Date(Date.parse(utcOf(6, "00:00")) + slotIndex * 1800000).toISOString(), name: "Sync", command: "open", argument: `sync-${slotIndex}` })),
	{ id: "bad", kind: "sync", moment: utcOf(6, "14:10"), name: "Sync by hand", state: "failed", command: "open", argument: "bad" }
];

const drawCalendar = async (calendarTools = {}, hostWidth = 1000) => {
	const askedSpans = [], hostNode = testStage.appendChild(el("div", { style: { "inline-size": `${hostWidth}px` } }));
	const itemCalendar = new mlt.ItemCalendar(hostNode, { label: "Routines", zone: CASE_ZONE, readNow: () => NOW_TIME, readEntries: async (askedSpan) => { askedSpans.push(askedSpan); return caseEntries(); }, ...calendarTools });
	itemCalendar.open();
	await nextTurn();
	return { askedSpans, hostNode, itemCalendar };
};
const cellOf = (hostNode, dayText, hourNumber) => hostNode.querySelector(`td[data-day="${dayText}"][data-hour="${hourNumber}"]`);
const namesIn = (placeNode) => [...placeNode.querySelectorAll("b")].map((nameNode) => nameNode.textContent);
const viewButton = (hostNode, viewName) => hostNode.querySelector(`calendar-views > .view-${viewName}`);
const pressKey = (targetNode, keyName) => targetNode.dispatchEvent(new KeyboardEvent("keydown", { key: keyName, bubbles: true, cancelable: true }));

const testCases = {
	async "a week asks for its span once, from Monday, and puts each entry at its day and hour in the zone of the service"() {
		const { askedSpans, hostNode } = await drawCalendar();
		assertEqual(askedSpans, [{ from: "2026-05-03T21:00:00.000Z", until: "2026-05-10T21:00:00.000Z" }], "asked");
		assertEqual([hostNode.querySelectorAll("thead th[scope=col]").length, hostNode.querySelectorAll("tbody th[scope=row]").length], [7, 24], "a table with heads, for a screen reader");
		assertEqual([4, 10].map((dayNumber) => namesIn(cellOf(hostNode, `2026-05-${String(dayNumber).padStart(2, "0")}`, 2))), [["Nightly copy"], ["Nightly copy"]], "02:00 there, whatever the zone of the person");
		assertEqual([...cellOf(hostNode, "2026-05-04", 2).querySelectorAll("time")].map((timeNode) => timeNode.dateTime), [utcOf(4, "02:00"), utcOf(4, "03:30")], "with its end");
	},

	async "many of one kind in an hour are one with a count, and the failed one stands alone"() {
		const { hostNode } = await drawCalendar(), hourCell = cellOf(hostNode, "2026-05-06", 14), foldNode = hourCell.querySelector("details");
		assertEqual([foldNode.open, foldNode.querySelector("summary b").textContent, foldNode.querySelector("summary .count").textContent, foldNode.querySelectorAll(".tile").length], [false, "Sync", "2", 2], "the fold");
		assertEqual([[...hourCell.querySelectorAll("calendar-entry")].filter((entryNode) => !entryNode.closest("details")).map((entryNode) => [entryNode.querySelector("b").textContent, entryNode.querySelector(".state").dataset.state])], [[["Sync by hand", "failed"]]], "beside it");
	},

	async "a fold says when it is, as an entry does, and in the list with its times"() {
		const { hostNode } = await drawCalendar({}, 360), foldNodes = [...hostNode.querySelectorAll("calendar-day details")], summaryOf = (foldNode) => foldNode.querySelector("summary");
		assertEqual([foldNodes[0], foldNodes.at(-1)].map((foldNode) => [getComputedStyle(summaryOf(foldNode).querySelector("entry-when"), "::before").content, [...summaryOf(foldNode).querySelectorAll("time")].map((timeNode) => timeNode.dateTime), summaryOf(foldNode).querySelector("time").checkVisibility()]),
			[["\"Past\"", [utcOf(6, "00:00"), utcOf(6, "00:30")], true], ["\"To come\"", [utcOf(6, "23:00"), utcOf(6, "23:30")], true]], "the first and the last");
	},

	async "a fold that was opened stays open through a refresh, and what did not change is not drawn anew"() {
		const { hostNode, itemCalendar, askedSpans } = await drawCalendar(), foldNode = cellOf(hostNode, "2026-05-06", 14).querySelector("details");
		foldNode.open = true;
		foldNode.querySelectorAll(".tile")[1].focus();
		const focusedNode = document.activeElement;
		itemCalendar.refresh();
		await nextTurn();
		assertEqual([askedSpans.length, cellOf(hostNode, "2026-05-06", 14).querySelector("details") === foldNode, foldNode.open, document.activeElement === focusedNode], [2, true, true, true], "refreshed");
	},

	async "past, running and to come differ by a word and a line, not by colour alone, and a line marks now"() {
		const { hostNode } = await drawCalendar({ readEntries: async () => [...caseEntries(), { id: "long", moment: utcOf(6, "13:50"), until: utcOf(6, "15:00"), name: "Long" }] });
		const whenOf = (dayText, hourNumber, entryIndex = 0) => cellOf(hostNode, dayText, hourNumber).querySelectorAll("calendar-entry")[entryIndex], [pastNode, comingNode, runningNode] = [whenOf("2026-05-04", 2), whenOf("2026-05-08", 2), [...cellOf(hostNode, "2026-05-06", 13).querySelectorAll("calendar-entry")].at(-1)];
		assertEqual([pastNode, runningNode, comingNode].map((entryNode) => [entryNode.dataset.when, getComputedStyle(entryNode.querySelector("entry-when"), "::before").content, getComputedStyle(entryNode).borderInlineStartStyle]), [["past", "\"Past\"", "solid"], ["now", "\"Now\"", "double"], ["to-come", "\"To come\"", "dashed"]], "each");
		const lineNodes = hostNode.querySelectorAll("now-line"), cellBox = cellOf(hostNode, "2026-05-06", 14).getBoundingClientRect(), lineBox = lineNodes[0].getBoundingClientRect();
		assertEqual([lineNodes.length, lineNodes[0].closest("td").dataset.hour, Math.abs((lineBox.top - cellBox.top) / cellBox.height - .5) < .06], [1, "14", true], "at half of its hour");
	},

	async "a day, a week and a plain list, back, on and today, each asks for its own span"() {
		const { askedSpans, hostNode } = await drawCalendar(), spanDays = () => askedSpans.splice(0).map(({ from: fromText, until: untilText }) => [fromText, (Date.parse(untilText) - Date.parse(fromText)) / 86400000]);
		spanDays();
		viewButton(hostNode, "day").click();
		await nextTurn();
		assertEqual([spanDays(), hostNode.querySelectorAll("thead th[scope=col]").length, viewButton(hostNode, "day").getAttribute("aria-pressed")], [[["2026-05-05T21:00:00.000Z", 1]], 1, "true"], "today");
		hostNode.querySelector(".button-calendar-back").click();
		hostNode.querySelector(".button-calendar-back").click();
		await nextTurn();
		assertEqual([spanDays().at(-1), hostNode.querySelectorAll("now-line").length], [["2026-05-03T21:00:00.000Z", 1], 0], "two days before");
		viewButton(hostNode, "list").click();
		await nextTurn();
		assertEqual([spanDays(), hostNode.querySelectorAll("table").length, [...hostNode.querySelectorAll("calendar-day")].length], [[["2026-05-03T21:00:00.000Z", 7]], 0, 7], "the list of that week, by day");
		hostNode.querySelector(".button-calendar-on").click();
		hostNode.querySelector(".button-calendar-today").click();
		await nextTurn();
		assertEqual([spanDays().at(-1), hostNode.querySelector("calendar-day now-line") !== null], [["2026-05-03T21:00:00.000Z", 7], true], "today, with its line");
		viewButton(hostNode, "week").click();
		await nextTurn();
		hostNode.querySelectorAll("thead button")[4].click();
		await nextTurn();
		assertEqual([spanDays().at(-1), viewButton(hostNode, "day").getAttribute("aria-pressed")], [["2026-05-07T21:00:00.000Z", 1], "true"], "a press on the head of a day opens it");
	},

	async "on a phone there is the list alone, and the week comes back with the room"() {
		const { hostNode } = await drawCalendar({}, 360);
		assertEqual([hostNode.querySelectorAll("table").length, hostNode.querySelectorAll("calendar-day").length, viewButton(hostNode, "week").checkVisibility(), hostNode.scrollWidth <= 360], [0, 7, false, true], "narrow");
		hostNode.style.inlineSize = "1000px";
		await new Promise((sizeTold) => new ResizeObserver((sizeEntries, sizeObserver) => { sizeObserver.disconnect(); setTimeout(sizeTold); }).observe(hostNode));
		assertEqual([hostNode.querySelectorAll("table").length, viewButton(hostNode, "week").checkVisibility()], [1, true], "wide");
	},

	async "one stop of the Tab key, and the arrows go by time and by day"() {
		const { hostNode } = await drawCalendar({ readEntries: async () => caseEntries().filter(({ kind: entryKind, id: entryId }) => entryKind === "night" || entryId === "bad") });
		const stopNodes = () => [...hostNode.querySelectorAll("calendar-sheet button, calendar-sheet summary")].filter((stopNode) => stopNode.tabIndex === 0 && !stopNode.closest("thead")), focusedArgument = () => document.activeElement.dataset.arg;
		assertEqual(stopNodes().length, 1, "one stop");
		stopNodes()[0].focus();
		const walkedArguments = [focusedArgument()];
		for (const keyName of ["ArrowRight", "ArrowRight", "ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft", "ArrowLeft"]) { pressKey(document.activeElement, keyName); walkedArguments.push(focusedArgument()); }
		assertEqual([walkedArguments, stopNodes().length, stopNodes()[0] === document.activeElement], [["night-4", "night-5", "night-6", "bad", "night-7", "night-7", "night-6", "night-5"], 1, true], "walked");
	},

	async "the zone is named only where it is not the one of the person"() {
		const ownZone = new Intl.DateTimeFormat().resolvedOptions().timeZone, otherZone = ownZone === "Asia/Tokyo" ? "Europe/Riga" : "Asia/Tokyo";
		const zoneTexts = [];
		for (const givenZone of [ownZone, undefined, otherZone]) { zoneTexts.push((await drawCalendar({ zone: givenZone })).hostNode.querySelector("calendar-zone").textContent); }
		assertEqual([zoneTexts.slice(0, 2), zoneTexts[2].includes(otherZone)], [["", ""], true], "named");
	},

	async "a day of the change to summer time has its hours, and the span its true length"() {
		const { askedSpans, hostNode, itemCalendar } = await drawCalendar({ readEntries: async (askedSpan) => { askedSpans.push(askedSpan); return [{ id: "a", moment: "2026-03-29T01:30:00Z", name: "After the change" }]; } });
		askedSpans.length = 0;
		itemCalendar.open({ view: "day", day: "2026-03-29" });
		await nextTurn();
		assertEqual([askedSpans, namesIn(cellOf(hostNode, "2026-03-29", 4))], [[{ from: "2026-03-28T22:00:00.000Z", until: "2026-03-29T21:00:00.000Z" }], ["After the change"]], "23 hours");
	},

	async "a late answer to a span that was left is dropped, and a failure says why and is asked again by a press"() {
		const openAnswers = [], { hostNode } = await drawCalendar({ readEntries: () => new Promise((resolve, reject) => openAnswers.push({ resolve, reject })) });
		assertEqual(hostNode.firstElementChild.getAttribute("aria-busy"), "true", "it waits");
		hostNode.querySelector(".button-calendar-on").click();
		openAnswers[0].resolve(caseEntries());
		await nextTurn();
		assertEqual([namesIn(hostNode).length, hostNode.firstElementChild.getAttribute("aria-busy")], [0, "true"], "the week before");
		openAnswers[1].reject(new Error("The rig rests"));
		await nextTurn();
		const faultNode = hostNode.querySelector("find-fault");
		assertEqual([faultNode.firstChild.textContent, faultNode.getAttribute("role"), hostNode.firstElementChild.getAttribute("aria-busy")], ["The rig rests", "alert", null], "failed");
		faultNode.querySelector("button").click();
		openAnswers[2].resolve([]);
		await nextTurn();
		assertEqual([openAnswers.length, hostNode.querySelector("find-fault")], [3, null], "asked again");
	},

	async "what began before the span and still goes on stands at its start, and what had ended does not"() {
		const { hostNode } = await drawCalendar({ readEntries: async () => [{ id: "long", moment: "2026-05-02T10:00:00Z", until: utcOf(5, "09:00"), name: "Long" }, { id: "over", moment: "2026-05-02T10:00:00Z", until: "2026-05-02T12:00:00Z", name: "Over" }] });
		assertEqual([namesIn(hostNode), namesIn(cellOf(hostNode, "2026-05-04", 0)), hostNode.querySelector("time").dateTime], [["Long"], ["Long"], "2026-05-02T10:00:00.000Z"], "the first hour of Monday, with its true time");
	},

	async "each entry may have its own menu, and an entry raises its command as any item"() {
		const { hostNode } = await drawCalendar({ menuNode: ({ id: entryId }) => el("button", { type: "button", "mlt-click": "menu", "data-arg": entryId }) }), entryNode = cellOf(hostNode, "2026-05-04", 2).querySelector("calendar-entry");
		assertEqual([...entryNode.querySelectorAll("button")].map((buttonNode) => [buttonNode.getAttribute("mlt-click"), buttonNode.dataset.arg]), [["open", "night-4"], ["menu", "night-4"]], "its two buttons");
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

document.title = `${failedCount ? `FAIL ${failedCount} of` : "PASS"} ${testReport.childElementCount} calendar tests`;
document.documentElement.dataset.testResult = failedCount ? "fail" : "pass";
