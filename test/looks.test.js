// Runs in looks.html. A test passes when its function returns, and fails when it throws.

import { BLOCK_KINDS, addBlockKinds } from "../src/mlt261-blocks/index.js";
import { FIELD_KINDS, addFieldKinds } from "../src/mlt261-forms/index.js";

const testReport = document.getElementById("testReport");
let failedCount = 0;

/** The same drawings, each of which takes its own kind out of `openKinds`. */
const watchKinds = (drawByKind, openKinds) => Object.fromEntries(Object.entries(drawByKind).map(([kindName, drawKind]) => [kindName, (...drawValues) => {
	openKinds.delete(kindName);
	return drawKind(...drawValues);
}]));

const testCases = {
	async "each kind of block and of field has a sample on the page of the looks"() {
		const openBlocks = new Set(Object.keys(BLOCK_KINDS)), openFields = new Set(Object.keys(FIELD_KINDS));
		addBlockKinds(watchKinds(BLOCK_KINDS, openBlocks));
		addFieldKinds(watchKinds(FIELD_KINDS, openFields));
		await import("./looks/looks.js");
		if (openBlocks.size + openFields.size > 0) {
			throw new Error(`no sample of the blocks ${[...openBlocks].join(", ")}, and of the fields ${[...openFields].join(", ")}`);
		}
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
}
document.title = `${failedCount === 0 ? "PASS" : "FAIL"} mlt261 looks tests`;
document.documentElement.dataset.testResult = failedCount === 0 ? "pass" : "fail";
