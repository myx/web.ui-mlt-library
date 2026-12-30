// Runs in hints.html. A test passes when its function returns, and fails when it throws. `?library=<folder>` takes another copy of the library.

const mlt = await import(`${new URLSearchParams(location.search).get("library") ?? "../src"}/mlt261/index.js`);
const { el, buttonNode } = mlt, testReport = document.getElementById("testReport"), testStage = document.getElementById("testStage");
let failedCount = 0;

function assertEqual(actualValue, expectedValue, checkedMatter) {
	const [actualText, expectedText] = [JSON.stringify(actualValue), JSON.stringify(expectedValue)];
	if (actualText !== expectedText) {
		throw new Error(`${checkedMatter}: expected ${expectedText}, got ${actualText}`);
	}
}

const waitUntil = async (isTrue, checkedMatter) => { for (const lastMoment = Date.now() + 3000; !isTrue(); await new Promise((shortWait) => setTimeout(shortWait, 20))) { if (Date.now() > lastMoment) { throw new Error(`${checkedMatter}: never came`); } } };
const waitLong = (waitTime) => new Promise((longWait) => setTimeout(longWait, waitTime));

const drawThings = () => {
	const planeNode = testStage.appendChild(el("plane", { style: { position: "relative", "block-size": "300px", "inline-size": "600px" } }, el("screen", null, el("screen-body", null,
		el("button", { class: "worded", "mlt-click": "light", "data-hint": "It takes a minute", "aria-describedby": "own-words" }, el("b", null, "Light")), el("button", { class: "plain", "mlt-click": "plain" }, "Plain")))));
	const testPlane = new mlt.Plane(planeNode, { templates: new mlt.TemplateSet() }), heardCommands = [];
	testPlane.onCommand(({ detail: { command: commandName } }) => { heardCommands.push(commandName); });
	return { planeNode, testPlane, heardCommands, lightNode: planeNode.querySelector(".worded"), plainNode: planeNode.querySelector(".plain"), shownHint: () => planeNode.querySelector("hint-note")?.textContent ?? null };
};
const point = (targetNode, eventName, pointerType = "mouse", eventData = {}) => {
	const pointerEvent = new PointerEvent(eventName, { bubbles: true, cancelable: true, composed: true, pointerType, clientX: 5, clientY: 5, ...eventData });
	targetNode.dispatchEvent(pointerEvent);
	return pointerEvent;
};
const pressKey = (targetNode, keyName) => { const keyEvent = new KeyboardEvent("keydown", { key: keyName, bubbles: true, cancelable: true }); targetNode.dispatchEvent(keyEvent); return keyEvent; };

const testCases = {
	async "the pointer brings the hint after a moment, may go onto it, and takes it away"() {
		const { planeNode, lightNode, plainNode, shownHint } = drawThings();
		point(lightNode, "pointerover");
		await waitLong(250);
		assertEqual(shownHint(), null, "too soon");
		await waitUntil(shownHint, "the hint");
		const hintNode = planeNode.querySelector("hint-note"), hintBox = hintNode.getBoundingClientRect(), lightBox = lightNode.getBoundingClientRect();
		assertEqual([shownHint(), hintNode.getAttribute("role"), hintNode.matches(":popover-open"), hintBox.top >= lightBox.bottom - .01], ["It takes a minute", "tooltip", true, true], "shown under its thing, over everything");
		assertEqual(lightNode.getAttribute("aria-describedby"), `own-words ${hintNode.id}`, "a screen reader has it beside what it had");
		point(plainNode, "pointerover");
		point(hintNode, "pointerover");
		await waitLong(300);
		assertEqual(shownHint(), "It takes a minute", "the pointer is on it");
		point(plainNode, "pointerover");
		await waitUntil(() => !shownHint(), "its end");
		assertEqual(lightNode.getAttribute("aria-describedby"), "own-words", "what it had is left");
	},

	async "a pointer that passes brings none, and a press ends the wait"() {
		const { lightNode, plainNode, shownHint, heardCommands } = drawThings();
		point(lightNode, "pointerover");
		point(plainNode, "pointerover");
		await waitLong(700);
		assertEqual(shownHint(), null, "passed by");
		point(lightNode, "pointerover");
		point(lightNode, "pointerdown");
		await waitLong(700);
		assertEqual(shownHint(), null, "held");
		lightNode.click();
		assertEqual([shownHint(), heardCommands], [null, ["light"]], "pressed");
	},

	async "a key that brings the focus brings the hint, and Escape takes away the hint alone"() {
		const { lightNode, plainNode, shownHint, heardCommands } = drawThings();
		lightNode.focus();
		assertEqual(shownHint(), null, "a focus with no key");
		plainNode.focus();
		pressKey(plainNode, "Tab");
		lightNode.focus();
		assertEqual(shownHint(), "It takes a minute", "by the key, at once");
		point(lightNode, "pointerover");
		point(plainNode, "pointerover");
		await waitLong(300);
		assertEqual(shownHint(), "It takes a minute", "the pointer that leaves does not end it");
		assertEqual([pressKey(lightNode, "Escape").defaultPrevented, shownHint(), heardCommands], [true, null, []], "Escape");
		pressKey(lightNode, "Escape");
		assertEqual(heardCommands, ["click-button-close"], "the next Escape is the page's");
		pressKey(plainNode, "Tab");
		plainNode.focus();
		lightNode.focus();
		plainNode.focus();
		assertEqual(shownHint(), null, "it goes with the focus");
	},

	async "a long press brings the hint and is no press, and a short one is a press"() {
		const { lightNode, plainNode, shownHint, heardCommands } = drawThings();
		point(lightNode, "pointerdown", "touch");
		await waitUntil(shownHint, "the hint");
		point(lightNode, "pointerup", "touch");
		lightNode.click();
		assertEqual([shownHint(), heardCommands], ["It takes a minute", []], "a long press");
		lightNode.click();
		assertEqual(heardCommands.splice(0), ["light"], "the press after it, as by a key");
		point(plainNode, "pointerdown", "touch");
		point(plainNode, "pointerup", "touch");
		plainNode.click();
		assertEqual([shownHint(), heardCommands], [null, ["plain"]], "the next press is one, and ends the hint");
		point(lightNode, "pointerdown", "touch");
		point(lightNode, "pointerup", "touch");
		lightNode.click();
		await waitLong(700);
		assertEqual([shownHint(), heardCommands], [null, ["plain", "light"]], "a short press");
		point(lightNode, "pointerdown", "touch");
		point(lightNode, "pointermove", "touch", { clientY: 40 });
		await waitLong(700);
		assertEqual(shownHint(), null, "a finger that scrolls");
		point(lightNode, "pointerdown", "touch");
		point(lightNode, "pointercancel", "touch");
		await waitLong(700);
		assertEqual(shownHint(), null, "a finger that the browser took");
		heardCommands.splice(0);
		point(lightNode, "pointerdown", "touch");
		assertEqual([point(lightNode, "contextmenu", "touch").defaultPrevented, shownHint()], [true, "It takes a minute"], "the menu of the browser gives way");
		pressKey(lightNode, "Enter");
		lightNode.click();
		assertEqual(heardCommands, ["light"], "no press follows such a one, and a key is heard at once");
		point(lightNode, "pointerdown");
		assertEqual(point(lightNode, "contextmenu").defaultPrevented, false, "but not to a mouse");
	},

	async "a button that shows its picture alone has its word for a hint, and one with the word in sight has none"() {
		const { planeNode, shownHint } = drawThings(), sideNode = planeNode.querySelector("screen").appendChild(el("header-side", null, buttonNode("copy", "copy"))), bodyButton = planeNode.querySelector("screen-body").appendChild(buttonNode("copy", "copy"));
		pressKey(planeNode, "Tab");
		sideNode.firstChild.focus();
		assertEqual(shownHint(), "Copy", "in a head");
		bodyButton.focus();
		assertEqual([shownHint(), getComputedStyle(bodyButton, "::after").content], [null, '"Copy"'], "in the page");
	},

	async "words that the thing shows are not said twice, and a refused command has its reason in a head"() {
		const { planeNode, shownHint } = drawThings();
		mlt.addCommands({ "test-break": { kinds: ["lamp"], label: "Break", refusal: () => "It is broken" } });
		const drawBreak = () => mlt.commandButtons({ kind: "lamp" })[0], headButton = planeNode.querySelector("screen").appendChild(el("header-side", null, drawBreak())).firstChild, bodyButton = planeNode.querySelector("screen-body").appendChild(drawBreak());
		pressKey(planeNode, "Tab");
		headButton.focus();
		assertEqual([shownHint(), headButton.title], ["It is broken", ""], "in a head, and by no title of the browser beside it");
		bodyButton.focus();
		assertEqual([shownHint(), bodyButton.innerText.includes("It is broken")], [null, true], "the reason stands under the word");
	},

	async "a hint goes with its plane and with a thing that is gone"() {
		const { planeNode, testPlane, lightNode, shownHint } = drawThings();
		point(lightNode, "pointerover");
		lightNode.remove();
		await waitLong(700);
		assertEqual(shownHint(), null, "nothing to stand at");
		planeNode.querySelector("screen-body").append(lightNode);
		pressKey(planeNode, "Tab");
		lightNode.focus();
		assertEqual(shownHint(), "It takes a minute", "there again");
		testPlane.destroy();
		assertEqual(document.querySelector("hint-note"), null, "the plane is gone");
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

document.title = `${failedCount ? `FAIL ${failedCount} of` : "PASS"} ${testReport.childElementCount} hint tests`;
document.documentElement.dataset.testResult = failedCount ? "fail" : "pass";
