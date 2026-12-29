// Runs in tasks.html. A test passes when its function returns, and fails when it throws.

const { FrameError, TaskRunner, followCommands } = await import(
	`${new URLSearchParams(location.search).get("library") || "../src/mpa261"}/mpa.js`
);

const testReport = document.getElementById("testReport");
let failedCount = 0;

function assertEqual(actualValue, expectedValue, checkedMatter) {
	const [actualText, expectedText] = [JSON.stringify(actualValue), JSON.stringify(expectedValue)];
	if (actualText !== expectedText) {
		throw new Error(`${checkedMatter}: expected ${expectedText}, got ${actualText}`);
	}
}

/** An answer that the test gives when it wants. */
const createAnswer = () => {
	const laterAnswer = {};
	laterAnswer.promise = new Promise((giveAnswer, failAnswer) => Object.assign(laterAnswer, { giveAnswer, failAnswer }));
	return laterAnswer;
};

/** What a promise came to: `["gave", value]` or `["failed", message]`. */
const resultOf = (startedTask) => startedTask.then((taskAnswer) => ["gave", taskAnswer], (taskError) => ["failed", taskError.message]);

/** A plane that only tells what was asked of it, and `press` for a command. */
const createPlane = () => {
	const waitedNodes = [];
	let commandListener = null;
	return { waitedNodes, onCommand: (newListener) => { commandListener = newListener; }, waitFor: (pressedNode) => waitedNodes.push(pressedNode), press: (command, target, data) => commandListener({ detail: { command, target, data } }) };
};

const testCases = {
	async "a newer read of one name takes the place of the older, whichever answers first"() {
		const hubTasks = new TaskRunner(), [firstAnswer, secondAnswer, otherAnswer] = [createAnswer(), createAnswer(), createAnswer()];
		const startedReads = [["runs", firstAnswer], ["runs", secondAnswer], ["asks", otherAnswer]].map(([taskName, laterAnswer]) => resultOf(hubTasks.read(taskName, () => laterAnswer.promise)));
		secondAnswer.giveAnswer("second");
		otherAnswer.giveAnswer("other");
		await startedReads[1];
		firstAnswer.giveAnswer("first");
		assertEqual(await Promise.all(startedReads), [["gave", undefined], ["gave", "second"], ["gave", "other"]], "what each gave");
	},

	async "a failure is told, and one that nobody wants any more is not"() {
		const hubTasks = new TaskRunner(), [lateAnswer, lastAnswer] = [createAnswer(), createAnswer()];
		const [lateRead, lastRead] = [lateAnswer, lastAnswer].map((laterAnswer) => resultOf(hubTasks.read("runs", () => laterAnswer.promise)));
		lateAnswer.failAnswer(new Error("late"));
		lastAnswer.failAnswer(new Error("refused"));
		assertEqual([await lateRead, await lastRead], [["gave", undefined], ["failed", "refused"]], "late, then wanted");
		assertEqual(await resultOf(hubTasks.read("runs", () => { throw new Error("at once"); })), ["failed", "at once"], "one that fails at once");
	},

	async "a list that opens with no connection stays quiet, and a press is told that nothing was sent"() {
		const hubTasks = new TaskRunner(), notSent = async () => { throw new FrameError("runs-read", "offline", true); };
		assertEqual(await resultOf(hubTasks.read("runs", notSent)), ["gave", undefined], "a list");
		assertEqual((await resultOf(hubTasks.read("runs", notSent, { isPressed: true })))[0], "failed", "a press");
	},

	async "cancel drops what is on its way, by the start of the name, and a new read is wanted again"() {
		const hubTasks = new TaskRunner(), readNames = ["brought/inbox", "brought/home", "runs"], laterAnswers = readNames.map(createAnswer);
		const startedReads = readNames.map((taskName, taskIndex) => resultOf(hubTasks.read(taskName, () => laterAnswers[taskIndex].promise)));
		hubTasks.cancel("brought/");
		laterAnswers.forEach((laterAnswer, taskIndex) => laterAnswer.giveAnswer(taskIndex));
		assertEqual(await Promise.all(startedReads), [["gave", undefined], ["gave", undefined], ["gave", 2]], "one family");
		const lastAnswer = createAnswer(), lastRead = resultOf(hubTasks.read("runs", () => lastAnswer.promise));
		hubTasks.cancel();
		lastAnswer.giveAnswer("late");
		assertEqual([await lastRead, await resultOf(hubTasks.read("runs", async () => "new"))], [["gave", undefined], ["gave", "new"]], "all of them");
	},

	async "a read of several requests stops once nobody wants it"() {
		const hubTasks = new TaskRunner(), firstPage = createAnswer();
		let askedPages = 0;
		const longRead = hubTasks.read("closed", async (isWanted) => {
			do { askedPages += 1; await firstPage.promise; } while (isWanted() && askedPages < 5);
		});
		hubTasks.cancel("closed");
		firstPage.giveAnswer();
		await longRead;
		assertEqual(askedPages, 1, "pages asked for");
		const isWanted = hubTasks.start("search"), wasWanted = isWanted();
		hubTasks.start("search");
		assertEqual([wasWanted, isWanted()], [true, false], "a start with no read");
	},

	async "a pressed command gets its argument, waits on what was pressed, and tells a refusal once"() {
		const plane = createPlane(), calledWith = [], toldErrors = [], pressedNode = document.createElement("button"), laterAnswer = createAnswer();
		pressedNode.dataset.arg = "s1";
		followCommands(plane, {
			stop: (...callArguments) => { calledWith.push(callArguments); return laterAnswer.promise; },
			fold: () => "not a promise",
			broken: () => { throw new Error("broken at once"); }
		}, (commandError) => toldErrors.push(commandError.message));
		plane.press("stop", pressedNode, { force: true });
		assertEqual([calledWith[0][0], calledWith[0][1] === pressedNode, calledWith[0][2]], ["s1", true, { force: true }], "the argument, the node and the data");
		assertEqual([plane.waitedNodes.length, plane.waitedNodes[0] === pressedNode], [1, true], "what waits");
		laterAnswer.failAnswer(new Error("refused"));
		await resultOf(laterAnswer.promise);
		await null;
		assertEqual(toldErrors, ["refused"], "told");
		plane.press("fold", pressedNode);
		plane.press("no-such", pressedNode);
		plane.press("fold", null);
		assertEqual([plane.waitedNodes.length, toldErrors.length], [1, 1], "one with nothing to wait for, one that another listener knows, and one with no node");
		plane.press("broken", pressedNode);
		assertEqual(toldErrors, ["refused", "broken at once"], "one that fails at once");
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
document.title = `${failedCount === 0 ? "PASS" : "FAIL"} mpa261 task tests`;
document.documentElement.dataset.testResult = failedCount === 0 ? "pass" : "fail";
