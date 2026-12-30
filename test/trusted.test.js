// Runs in trusted.html, whose security policy asks for Trusted Types. A test passes when its function returns, and fails when it throws.

import { Plane, TemplateSet, el, html, installTrustedTypes } from "../src/mlt261/index.js";

const testReport = document.getElementById("testReport"), testStage = document.getElementById("testStage");
let failedCount = 0;

function assertEqual(actualValue, expectedValue, checkedMatter) {
	const [actualText, expectedText] = [JSON.stringify(actualValue), JSON.stringify(expectedValue)];
	if (actualText !== expectedText) {
		throw new Error(`${checkedMatter}: expected ${expectedText}, got ${actualText}`);
	}
}

function assertThrows(calledBody, checkedMatter) {
	try {
		calledBody();
	} catch {
		return;
	}
	throw new Error(`${checkedMatter}: nothing was thrown`);
}

const testCases = {
	"this page refuses a plain text as markup"() {
		assertThrows(() => { el("div").innerHTML = "<b></b>"; }, "a plain text");
	},

	"html makes its elements, anew at each call"() {
		const [firstPart, secondPart] = [1, 2].map(() => html`<b class="new">word</b><i></i>`);
		assertEqual([firstPart, secondPart].map((madePart) => [madePart.childElementCount, madePart.firstElementChild.className, madePart.textContent]), [[2, "new", "word"], [2, "new", "word"]], "the elements");
		assertEqual(firstPart.firstElementChild === secondPart.firstElementChild, false, "one element twice");
	},

	"the policy makes markup of no other text, before and after html was called"() {
		const trustedPolicy = installTrustedTypes();
		assertThrows(() => trustedPolicy.createHTML("<b></b>"), "a text of a caller");
		html`<u></u>`;
		assertThrows(() => trustedPolicy.createHTML("<u></u>"), "a text that html had");
		assertEqual(installTrustedTypes("other") === trustedPolicy, true, "one policy for a page");
	},

	"a plane goes back to the markup of the server, each time"() {
		const planeNode = testStage.querySelector("plane"), serverMarkup = planeNode.innerHTML, testPlane = new Plane(planeNode, { templates: new TemplateSet() });
		for (const resetWord of ["first", "second"]) {
			planeNode.firstElementChild.replaceChildren(resetWord);
			testPlane.reset();
			assertEqual(planeNode.innerHTML, serverMarkup, `the ${resetWord} time`);
		}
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
	testReport.append(el("li", null, `${failureText ? "FAIL" : "PASS"} ${caseName}${failureText}`));
}

document.title = `${failedCount ? `FAIL ${failedCount} of` : "PASS"} ${testReport.childElementCount} trusted types tests`;
document.documentElement.dataset.testResult = failedCount ? "fail" : "pass";
