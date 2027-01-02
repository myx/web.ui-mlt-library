// Runs in typed.html. A test passes when its function returns, and fails when it throws.

import { el, valueNode } from "../src/mlt261/index.js";
import { Form } from "../src/mlt261-forms/index.js";

const testReport = document.getElementById("testReport"), testStage = document.getElementById("testStage");
let failedCount = 0;

function assertEqual(actualValue, expectedValue, checkedMatter) {
	const [actualText, expectedText] = [JSON.stringify(actualValue), JSON.stringify(expectedValue)];
	if (actualText !== expectedText) {
		throw new Error(`${checkedMatter}: expected ${expectedText}, got ${actualText}`);
	}
}

/** A form of one field on screen, with what it sent. */
function drawField(fieldData, startValue) {
	const sentValues = [], fieldForm = new Form({ id: "typed", fields: [{ name: "field", ...fieldData }] }, { send: async (commandName, formValues) => { sentValues.push(formValues.field); }, values: { field: startValue } });
	testStage.append(fieldForm.node);
	return { fieldForm, sentValues, inputNodes: [...fieldForm.node.querySelectorAll("input, select")], readField: () => fieldForm.values().field };
}
const waitTurn = () => new Promise((resolveWait) => { setTimeout(resolveWait, 20); });
const typeInto = (inputNode, typedText, inputType = "insertText") => {
	inputNode.value = typedText;
	inputNode.dispatchEvent(new InputEvent("input", { bubbles: true, inputType }));
};
const faultWord = async (fieldForm) => {
	await fieldForm.submit("confirm");
	return fieldForm.node.querySelector(":scope > form-row > form-error").className;
};
const shownText = (shownValue, fieldData) => {
	const shownNode = valueNode(shownValue, fieldData);
	return (shownNode.textContent ?? shownNode).replace(/\s/g, " ");
};

const testCases = {
	"a text keeps its groups while it is typed, and is sent without them"() {
		const { inputNodes: [inputNode], readField } = drawField({ kind: "string", max: 12, format: { groups: [2], separator: ":", characters: "0-9A-F", isUpper: true } }, "a1b2");
		assertEqual([inputNode.value, readField()], ["A1:B2", "A1B2"], "at the start");
		typeInto(inputNode, "a1-b2 c3.d4:e5:f6 77");
		assertEqual([inputNode.value, readField()], ["A1:B2:C3:D4:E5:F6", "A1B2C3D4E5F6"], "any paste is taken, up to its length");
		typeInto(inputNode, "");
		assertEqual([inputNode.value, readField()], ["", ""], "emptied");
	},

	"groups of several sizes come in their order, and the last size goes on"() {
		const { inputNodes: [inputNode] } = drawField({ kind: "string", format: { groups: [3, 2], separator: "-" } });
		typeInto(inputNode, "abc12345");
		assertEqual(inputNode.value, "abc-12-34-5", "the groups");
		assertEqual(shownText("abc12345", { kind: "string", format: { groups: [3, 2], separator: "-" } }), "abc-12-34-5", "in a view too");
	},

	"the caret stays at the character where it was, and no key is stuck at a separator"() {
		const { inputNodes: [inputNode] } = drawField({ kind: "string", format: { groups: [3], separator: "-" } }, "123456");
		const typeAt = (typedText, caretPlace, inputType) => {
			inputNode.value = typedText;
			inputNode.setSelectionRange(caretPlace, caretPlace);
			inputNode.dispatchEvent(new InputEvent("input", { bubbles: true, inputType }));
			return [inputNode.value, inputNode.selectionStart];
		};
		assertEqual(typeAt("1923-456", 2, "insertText"), ["192-345-6", 2], "typed inside");
		assertEqual(typeAt("192345-6", 3, "deleteContentBackward"), ["192-345-6", 3], "a separator taken back");
		assertEqual(typeAt("192345-6", 3, "deleteContentForward"), ["192-345-6", 4], "a separator taken forward is stepped over");
	},

	async "a pattern is asked of the text without its separators"() {
		const licenceField = { kind: "string", pattern: "[A-Z]{6}", format: { groups: [3], separator: "-", isUpper: true } };
		const wrongField = drawField(licenceField, "abc"), rightField = drawField(licenceField, "abcdef");
		assertEqual([await faultWord(wrongField.fieldForm), await faultWord(rightField.fieldForm), rightField.sentValues], ["wrong", "", ["ABCDEF"]], "the faults");
	},

	async "a code for one use takes figures alone, a whole paste, and sends itself once it is complete"() {
		const { fieldForm, sentValues, inputNodes: [inputNode], readField } = drawField({ kind: "passcode", length: 6, isSending: true, required: true });
		assertEqual([inputNode.inputMode, inputNode.autocomplete], ["numeric", "one-time-code"], "the keys of a phone, and what it may fill in");
		typeInto(inputNode, "12a3");
		await waitTurn();
		assertEqual(fieldForm.node.querySelector("form-error").className, "", "no fault is told while a person types");
		assertEqual([inputNode.value, readField(), sentValues.length, await faultWord(fieldForm)], ["123", "123", 0, "wrong"], "not complete");
		typeInto(inputNode, "Your code: 123 456");
		await waitTurn();
		assertEqual([inputNode.value, sentValues], ["123456", ["123456"]], "complete");
		const waitingField = drawField({ kind: "passcode", length: 4 });
		typeInto(waitingField.inputNodes[0], "98765");
		await waitTurn();
		assertEqual([waitingField.readField(), waitingField.sentValues.length], ["9876", 0], "it waits for the press where nobody asked for more");
	},

	async "a span has two ends, and the second is never before the first"() {
		const { fieldForm, sentValues, inputNodes: [fromInput, toInput], readField } = drawField({ kind: "span", of: "day" }, { from: "2026-05-04", to: "2026-05-02" });
		assertEqual([fromInput.type, readField(), await faultWord(fieldForm)], ["date", { from: "2026-05-04", to: "2026-05-02" }, "order"], "turned round");
		typeInto(toInput, "");
		assertEqual([toInput.min, await faultWord(fieldForm)], ["2026-05-04", "required"], "one end alone");
		typeInto(fromInput, "2026-05-01");
		assertEqual(toInput.min, "2026-05-01", "the limit goes with the first end");
		typeInto(fromInput, "2026-05-04");
		typeInto(toInput, "2026-05-04");
		assertEqual([await faultWord(fieldForm), sentValues], ["", [{ from: "2026-05-04", to: "2026-05-04" }]], "one day");
		assertEqual(drawField({ kind: "span" }).readField(), null, "with nothing in it there is no span");
		const openField = drawField({ kind: "span", of: "moment", isOpen: true }, { from: "2026-05-04T09:30:00.000Z", to: null });
		assertEqual([openField.inputNodes[0].type, await faultWord(openField.fieldForm), openField.sentValues], ["datetime-local", "", [{ from: "2026-05-04T09:30:00.000Z", to: null }]], "an open one may have one end");
	},

	async "a month stands alone"() {
		const { fieldForm, inputNodes: [inputNode], readField } = drawField({ kind: "month" }, "2026-05");
		assertEqual([readField(), await faultWord(fieldForm), shownText("2026-05", { kind: "month" }), shownText("2026-13", { kind: "month" })], ["2026-05", "", "May 2026", "2026-13"], "read and written");
		const wrongField = drawField({ kind: "month" });
		// a browser with no picker for a month gives a plain text
		wrongField.inputNodes[0].type = "text";
		typeInto(wrongField.inputNodes[0], "2026-13");
		assertEqual([inputNode.localName, await faultWord(wrongField.fieldForm)], ["input", "wrong"], "a month that is none");
	},

	async "a length of time is typed in its units and sent as seconds"() {
		const { fieldForm, sentValues, inputNodes: [hourInput, minuteInput], readField } = drawField({ kind: "period", isTyped: true, max: 7200 }, 5430);
		assertEqual([hourInput.value, minuteInput.value, readField(), fieldForm.node.querySelector("form-period").textContent], ["1", "30", 5430, "hrmin"], "as it came, down to the second");
		typeInto(minuteInput, "90");
		assertEqual([readField(), await faultWord(fieldForm)], [9000, "high"], "too long");
		typeInto(hourInput, "");
		assertEqual([await faultWord(fieldForm), sentValues], ["", [5400]], "ninety minutes");
		const dayField = drawField({ kind: "period", isTyped: true, units: ["day"] });
		assertEqual([dayField.inputNodes.length, dayField.readField()], [1, null], "days alone, and nothing");
		typeInto(dayField.inputNodes[0], "-2");
		assertEqual(await faultWord(dayField.fieldForm), "wrong", "less than nothing");
		assertEqual(drawField({ kind: "period" }, 60).inputNodes.length, 0, "shown where nobody asked to type it");
	},

	async "money has its currency, which never changes by itself"() {
		const { fieldForm, sentValues, inputNodes: [amountInput, currencySelect], readField } = drawField({ kind: "money", currencies: ["NZD", "JPY"] }, { amount: 12.5, currency: "NZD" });
		assertEqual([readField(), currencySelect.value], [{ amount: 12.5, currency: "NZD" }, "NZD"], "as it came");
		typeInto(amountInput, "12.345");
		assertEqual(await faultWord(fieldForm), "wrong", "less than a cent");
		typeInto(amountInput, "12.34");
		typeInto(currencySelect, "JPY");
		assertEqual(await faultWord(fieldForm), "wrong", "less than a yen");
		typeInto(amountInput, "1200");
		assertEqual([await faultWord(fieldForm), sentValues], ["", [{ amount: 1200, currency: "JPY" }]], "whole yen");
		const otherField = drawField({ kind: "money", currencies: ["NZD"] }, { amount: 5, currency: "EUR" });
		assertEqual([otherField.readField(), await faultWord(otherField.fieldForm)], [{ amount: 5, currency: null }, "wrong"], "a currency that is not offered is chosen anew");
		assertEqual([drawField({ kind: "money", currencies: ["NZD"] }).readField(), shownText({ amount: 1234.5, currency: "EUR" }, { kind: "money" })], [null, "€1,234.50"], "none, and in a view");
	},

	async "a per cent is a number with its sign"() {
		const { fieldForm, readField } = drawField({ kind: "percent", max: 100 }, 12.5);
		assertEqual([readField(), fieldForm.node.querySelector("form-unit").textContent, shownText(12.5, { kind: "percent" }), shownText("half", { kind: "percent" })], [12.5, "%", "12.5%", "half"], "typed and written");
		assertEqual(await faultWord(drawField({ kind: "percent", max: 100 }, 101).fieldForm), "high", "more than all");
	},

	async "a network is an address with its mask, checked together"() {
		const faultsOf = async (networkList) => {
			const foundFaults = [];
			for (const networkText of networkList) {
				foundFaults.push(await faultWord(drawField({ kind: "network" }, networkText).fieldForm));
			}
			return foundFaults;
		};
		assertEqual(await faultsOf(["192.0.2.0/24", "0.0.0.0/0", "2001:db8::/32", "::/0", ""]), ["", "", "", "", ""], "right ones");
		assertEqual(await faultsOf(["192.0.2.0", "192.0.2.0/33", "192.0.2.256/24", "192.0.2/24", "192.0.02.0/24", "2001:db8::/129", "2001:::1/64", "lamp/24", "192.0.2.0/", "192.0.2.0/24/1"]), Array(10).fill("wrong"), "wrong ones");
		assertEqual([drawField({ kind: "network" }).readField(), drawField({ kind: "network" }, "192.0.2.0/24").readField()], [null, "192.0.2.0/24"], "the value");
	},

	"what is only to be read cannot be typed, in every part"() {
		for (const [fieldData, startValue] of [[{ kind: "span" }, { from: "2026-05-04", to: "2026-05-05" }], [{ kind: "period", isTyped: true }, 60], [{ kind: "money", currencies: ["NZD"] }, { amount: 1, currency: "NZD" }]]) {
			const { inputNodes } = drawField({ ...fieldData, readOnly: true }, startValue);
			assertEqual(inputNodes.every((inputNode) => inputNode.readOnly || inputNode.disabled), true, fieldData.kind);
		}
	},

	async "a phone number takes the groups of its country while it is typed, and is sent without them"() {
		const { fieldForm, inputNodes: [inputNode], readField } = drawField({ kind: "phone", isGrouped: true }, "+37255512345");
		assertEqual([inputNode.value, readField(), inputNode.type], ["+372 5551 2345", "+37255512345", "tel"], "at the start");
		for (const [typedText, shownNumber, sentNumber] of [["+1 (202) 555-01.23", "+1 202 555 0123", "+12025550123"], ["+79161234567", "+7 916 123 45 67", "+79161234567"], ["+33612345678", "+33 6 12 34 56 78", "+33612345678"], ["+3", "+3", "+3"], ["+37", "+37", "+37"], ["+372", "+372", "+372"], ["+3725", "+372 5", "+3725"], ["+999123456", "+999 123 456", "+999123456"], ["5551234", "555 123 4", "5551234"], ["12+34", "123 4", "1234"], ["", "", null]]) {
			typeInto(inputNode, typedText);
			assertEqual([inputNode.value, readField()], [shownNumber, sentNumber], `'${typedText}'`);
		}
		typeInto(inputNode, "+3725551234");
		inputNode.value = "+372 95551 234";
		inputNode.setSelectionRange(6, 6);
		inputNode.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
		assertEqual([inputNode.value, inputNode.selectionStart], ["+372 9555 1234", 6], "the caret stays behind the digit just typed");
		typeInto(inputNode, "+1");
		assertEqual(await faultWord(fieldForm), "wrong", "too short");
		const typedAsIs = drawField({ kind: "phone" }, "+372 (5) 12.34-56");
		assertEqual([typedAsIs.inputNodes[0].value, typedAsIs.readField()], ["+372 (5) 12.34-56", "+372 (5) 12.34-56"], "without the word nothing is changed");
		const shownLink = valueNode("+37255512345", { kind: "phone", isGrouped: true });
		assertEqual([shownLink.textContent, shownLink.getAttribute("href"), valueNode("+37255512345", { kind: "phone" }).textContent], ["+372 5551 2345", "tel:+37255512345", "+37255512345"], "in a view");
	},

	async "a week has its hours day by day, typed as rows"() {
		const { fieldForm, sentValues, readField } = drawField({ kind: "week" }, [{ day: 1, from: "08:00", to: "12:00" }, { day: 7, from: "22:00", to: "06:00" }]);
		const dayNodes = [...fieldForm.node.querySelectorAll("form-week > week-day")];
		assertEqual([dayNodes.map((dayNode) => dayNode.querySelector("b").textContent), dayNodes.map((dayNode) => dayNode.querySelectorAll("form-item").length)], [["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], [1, 0, 0, 0, 0, 0, 1]], "the days");
		assertEqual(readField(), [{ day: 1, from: "08:00", to: "12:00" }, { day: 7, from: "22:00", to: "06:00" }], "as it came");
		dayNodes[2].querySelector(".button-add").click();
		assertEqual(await faultWord(fieldForm), "inside", "hours with no ends");
		const [fromInput, toInput] = dayNodes[2].querySelectorAll("input");
		typeInto(fromInput, "09:00");
		typeInto(toInput, "10:30");
		dayNodes[0].querySelector(".button-remove").click();
		await fieldForm.submit("confirm");
		assertEqual(sentValues, [[{ day: 3, from: "09:00", to: "10:30" }, { day: 7, from: "22:00", to: "06:00" }]], "one more and one less");
		assertEqual([drawField({ kind: "week" }).readField(), await faultWord(drawField({ kind: "week", required: true }).fieldForm)], [[], "required"], "an empty one");
	},

	"the hours of a week are drawn along the bar of a day, and stand in its rows"() {
		const { fieldForm, readField } = drawField({ kind: "week" }, [{ day: 1, from: "08:00", to: "12:00" }, { day: 6, from: "22:00", to: "06:00" }]), weekNode = fieldForm.node.querySelector("form-week"), dayNodes = [...weekNode.querySelectorAll("week-day")];
		weekNode.style.inlineSize = "600px";
		let toldCount = 0;
		weekNode.addEventListener("input", () => { toldCount += 1; });
		const sendPointer = (targetNode, eventName, dayIndex, dayHour, eventData = {}) => {
			const { left, top, width, height } = dayNodes[dayIndex].querySelector("week-bar").getBoundingClientRect(), sentEvent = new PointerEvent(eventName, { bubbles: true, cancelable: true, button: 0, clientX: left + width * dayHour / 24, clientY: top + height / 2, ...eventData });
			targetNode.dispatchEvent(sentEvent);
			return sentEvent;
		};
		const pressBar = (dayIndex, dayHour, eventData) => sendPointer(dayNodes[dayIndex].querySelector("week-bar"), "pointerdown", dayIndex, dayHour, eventData);
		const drawHours = (dayIndex, startHour, endHour) => { pressBar(dayIndex, startHour); sendPointer(window, "pointermove", dayIndex, endHour); sendPointer(window, "pointerup", dayIndex, endHour); };
		const hoursOf = (dayNumber) => readField().filter(({ day: knownDay }) => knownDay === dayNumber).map(({ from: startClock, to: endClock }) => `${startClock}-${endClock}`).join();
		const barsOf = (dayIndex) => [...dayNodes[dayIndex].querySelectorAll("week-bar > i")].map((barNode) => `${Math.round(parseFloat(barNode.style.insetInlineStart))}+${Math.round(parseFloat(barNode.style.inlineSize))}`).join();
		assertEqual([barsOf(0), barsOf(5), barsOf(6), dayNodes[0].querySelector("week-bar").getAttribute("aria-hidden")], ["33+17", "92+8", "0+25", "true"], "as it came, over midnight too");
		assertEqual(pressBar(1, 6).defaultPrevented, true, "no text is chosen by it");
		sendPointer(window, "pointermove", 1, 9.1);
		assertEqual([barsOf(1), dayNodes[1].querySelector("week-hours").textContent.replace(/\s/g, " "), hoursOf(2), toldCount], ["25+13", "6:00 AM – 9:00 AM", "", 0], "what it would be, by quarters of an hour");
		sendPointer(window, "pointerup", 1, 9.1);
		assertEqual([hoursOf(2), dayNodes[1].querySelectorAll("form-item").length, dayNodes[1].querySelector("week-hours").textContent, toldCount], ["06:00-09:00", 1, "", 1], "drawn, and told once");
		drawHours(2, 15, 10.5);
		drawHours(3, 20, 30);
		assertEqual([hoursOf(3), hoursOf(4)], ["10:30-15:00", "20:00-00:00"], "from the right to the left, and over the end");
		drawHours(1, 8, 11);
		drawHours(1, 14, 15);
		drawHours(5, 20, 23);
		assertEqual([hoursOf(2), hoursOf(6)], ["06:00-11:00,14:00-15:00", "20:00-06:00"], "hours that meet are one, others stand beside them");
		dayNodes[4].querySelector(".button-add").click();
		typeInto(dayNodes[4].querySelector("input"), "07:00");
		drawHours(4, 1, 2);
		assertEqual([hoursOf(5), barsOf(4)], ["01:00-02:00,07:00-null", "4+4"], "a row that is half typed stays");
		typeInto(dayNodes[4].querySelectorAll("form-item")[1].querySelectorAll("input")[1], "13:00");
		assertEqual(barsOf(4), "4+4,29+25", "the bar follows what is typed");
		const hoursBefore = JSON.stringify(readField());
		toldCount = 0;
		drawHours(6, 12, 12);
		pressBar(6, 12);
		sendPointer(window, "pointermove", 6, 14);
		window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
		sendPointer(window, "pointerup", 6, 14);
		pressBar(6, 12, { button: 2 });
		sendPointer(window, "pointermove", 6, 14);
		sendPointer(window, "pointerup", 6, 14);
		assertEqual([JSON.stringify(readField()) === hoursBefore, toldCount, barsOf(6), dayNodes[6].querySelector("week-hours").textContent], [true, 0, "0+25", ""], "a mere press, Escape and another button draw nothing");
		const readOnlyBar = drawField({ kind: "week", readOnly: true }, [{ day: 1, from: "08:00", to: "12:00" }]).fieldForm.node.querySelector("week-bar"), readOnlyPress = new PointerEvent("pointerdown", { bubbles: true, cancelable: true, button: 0 });
		readOnlyBar.dispatchEvent(readOnlyPress);
		assertEqual([readOnlyPress.defaultPrevented, readOnlyBar.children.length], [false, 1], "one that is only read");
	},

	"the hours of one day are taken for others, in place of theirs, and told once"() {
		const { fieldForm, readField } = drawField({ kind: "week" }, [{ day: 1, from: "08:00", to: "12:00" }, { day: 1, from: "22:00", to: "06:00" }, { day: 2, from: "01:00", to: "02:00" }]);
		const weekNode = fieldForm.node.querySelector("form-week"), dayNodes = [...weekNode.querySelectorAll("week-day")], copyButtons = dayNodes.map((dayNode) => dayNode.querySelector(".button-other-days"));
		const openPanels = () => document.querySelectorAll("drop-panel:not([inert])"), hoursNow = () => readField().map(({ day: dayNumber, from: startClock, to: endClock }) => `${dayNumber} ${startClock}-${endClock}`).join();
		assertEqual(copyButtons.map((copyButton) => copyButton.checkVisibility()), [true, true, false, false, false, false, false], "only a day with hours has the button");
		let toldCount = 0;
		weekNode.addEventListener("input", () => { toldCount += 1; });
		copyButtons[0].click();
		const [panelNode] = openPanels(), dayBoxes = [...panelNode.querySelectorAll("input[type=checkbox]")];
		assertEqual([copyButtons[0].getAttribute("aria-expanded"), dayBoxes.map((dayBox) => dayBox.closest("label").textContent)], ["true", ["Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]], "the other days");
		dayBoxes[0].click();
		dayBoxes[3].click();
		assertEqual([toldCount, hoursNow()], [0, "1 08:00-12:00,1 22:00-06:00,2 01:00-02:00"], "a choice alone changes nothing");
		panelNode.querySelector("button").click();
		assertEqual([hoursNow(), toldCount, openPanels().length], ["1 08:00-12:00,1 22:00-06:00,2 08:00-12:00,2 22:00-06:00,5 08:00-12:00,5 22:00-06:00", 1, 0], "taken");
		assertEqual([copyButtons[4].checkVisibility(), dayNodes[4].querySelectorAll("week-bar > i").length, document.activeElement === copyButtons[0]], [true, 2, true], "the bar and the button of the day follow");
		copyButtons[0].click();
		openPanels()[0].querySelector("button").click();
		assertEqual(toldCount, 1, "with no day chosen nothing is told");
		dayNodes[1].querySelectorAll(".button-remove").forEach((removeButton) => removeButton.click());
		assertEqual(copyButtons[1].checkVisibility(), false, "with its hours the button goes");
		dayNodes[2].querySelector(".button-add").click();
		typeInto(dayNodes[2].querySelector("input"), "07:00");
		assertEqual(copyButtons[2].checkVisibility(), false, "half a span is no hours yet");
		assertEqual(drawField({ kind: "week", readOnly: true }, [{ day: 1, from: "08:00", to: "12:00" }]).fieldForm.node.querySelector(".button-other-days").checkVisibility(), false, "one that is only read has none");
		const { fieldForm: screenForm } = drawField({ kind: "week" }, [{ day: 1, from: "08:00", to: "12:00" }]), screenNode = testStage.appendChild(el("screen", null, screenForm.node));
		screenNode.querySelector(".button-other-days").click();
		const screenBox = screenNode.querySelector(":scope > drop-panel input");
		assertEqual([getComputedStyle(screenBox).appearance, screenBox.offsetWidth > 8], ["auto", true], "on a screen the panel stands outside the form, and its boxes are drawn");
	},

	"a week is read as bars, and hours past midnight go on in the next day"() {
		const weekNode = testStage.appendChild(valueNode([{ day: 1, from: "06:00", to: "12:00" }, { day: 7, from: "18:00", to: "06:00" }, { day: 3, from: "00:00", to: "00:00" }], { kind: "week" })), dayNodes = [...weekNode.querySelectorAll("week-day")];
		const barsOf = (dayNode) => [...dayNode.querySelectorAll("week-bar > i")].map((barNode) => [barNode.style.insetInlineStart, barNode.style.inlineSize]);
		assertEqual([0, 1, 2, 6].map((dayIndex) => barsOf(dayNodes[dayIndex])), [[["25%", "25%"], ["0%", "25%"]], [], [["0%", "100%"]], [["75%", "25%"]]], "the bars");
		assertEqual([dayNodes[0].querySelectorAll("time").length, dayNodes[6].querySelector("week-hours").textContent.replace(/\s/g, " "), valueNode([], { kind: "week" }).querySelectorAll("week-day").length], [2, "6:00 PM – 6:00 AM", 7], "its hours in words");
	},

	async "a flag may end by itself"() {
		const { fieldForm, sentValues, inputNodes: [boxInput, endInput], readField } = drawField({ kind: "flag", hasEnd: true });
		assertEqual([readField(), boxInput.type, endInput.type, endInput.closest("label").hidden], [false, "checkbox", "datetime-local", true], "off, and its end is out of sight");
		boxInput.click();
		assertEqual([readField(), endInput.closest("label").hidden], [true, false], "on with no end");
		typeInto(endInput, "2020-01-01T10:00");
		assertEqual(await faultWord(fieldForm), "past", "an end that is over");
		typeInto(endInput, "2100-01-01T10:00");
		await fieldForm.submit("confirm");
		assertEqual(sentValues, [{ until: new Date("2100-01-01T10:00").toISOString() }], "on until then");
		assertEqual([drawField({ kind: "flag", hasEnd: true }, { until: "2100-01-01T10:00:00.000Z" }).readField(), drawField({ kind: "flag", hasEnd: true }, true).readField()], [{ until: "2100-01-01T10:00:00.000Z" }, true], "as it came");
		const boxesOf = (untilText) => { const shownNode = valueNode({ until: untilText }, { kind: "flag", hasEnd: true }); return [shownNode.querySelector("input").checked, shownNode.querySelectorAll("time").length]; };
		assertEqual([boxesOf("2100-01-01T10:00:00.000Z"), boxesOf("2020-01-01T10:00:00.000Z"), valueNode(true, { kind: "flag", hasEnd: true }).localName], [[true, 1], [false, 1], "input"], "in a view, one that is over is off");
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

document.title = `${failedCount ? `FAIL ${failedCount} of` : "PASS"} ${testReport.childElementCount} typed kinds tests`;
document.documentElement.dataset.testResult = failedCount ? "fail" : "pass";
