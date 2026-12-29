// Runs in session.html. A test passes when its function returns, and fails when it throws.

const { FrameTransport, PersonSession } = await import(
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

const nextMessage = () => new Promise((shortWait) => setTimeout(shortWait, 100));
let channelCount = 0;
/** The name of a channel that no other case hears. */
const newChannel = () => `test.session.${channelCount += 1}`;
const PROVIDERS = { message: "signed out", providers: ["key"] };

/** One window of a browser: a transport on stand-in sockets with its session. `keepAnswer` answers what is to be kept past a reload. */
const openWindow = (channelName, { roleName, keepAnswer = () => new Response("") } = {}) => {
	const sockets = [], keptTimes = [], accountFrames = [];
	const transport = new FrameTransport({ url: "/api", ...roleName && { readRole: () => roleName }, createSocket: () => { sockets.push({ sent: [], send(messageText) { this.sent.push(JSON.parse(messageText)); }, close() {} }); return sockets.at(-1); } });
	transport.keepSession = async (keepTime) => { keptTimes.push(keepTime); if (!keepAnswer().ok) { throw new Error("not kept"); } };
	transport.addEventListener("account", ({ detail: accountFrame }) => accountFrames.push(accountFrame));
	const personSession = new PersonSession({ transport, channelName, readAccount: ({ user: signedUser }) => signedUser.account });
	const openedWindow = {
		transport, personSession, sockets, keptTimes, accountFrames,
		asked: () => sockets.flatMap(({ sent: sentFrames }) => sentFrames).map(({ command: commandName }) => commandName),
		answer: (commandName, answerData) => sockets.at(-1).onmessage({ data: JSON.stringify({ sequence: sockets.at(-1).sent.at(-1).sequence, command: commandName, arguments: answerData }) }),
		connect() { transport.open(); sockets.at(-1).onopen(); },
		enter(accountName) { openedWindow.connect(); openedWindow.answer("session-data", { session: `TOKEN-${accountName}`, user: { account: accountName } }); }
	};
	return openedWindow;
};

const testCases = {
	async "a session starts in the role that the application reads, by a restore and by a sign-in, and no other request has it"() {
		const ownWindow = openWindow(newChannel(), { roleName: "role:lamps" });
		ownWindow.connect();
		ownWindow.answer("account-expected", PROVIDERS);
		ownWindow.transport.ask("sign-in-verify", { code: "1" }).catch(() => {});
		ownWindow.transport.ask("setup-read").catch(() => {});
		ownWindow.transport.close();
		assertEqual(ownWindow.sockets[0].sent.map(({ command: commandName, arguments: argumentData }) => [commandName, argumentData.role]), [["restore-session", "role:lamps"], ["sign-in-verify", "role:lamps"], ["setup-read", undefined]], "what was asked");
	},

	async "one role is asked for at a time, and a refused one leaves the way free"() {
		const ownWindow = openWindow(newChannel());
		ownWindow.enter("ada");
		const firstAsk = ownWindow.personSession.actAs("role:one").catch((roleError) => roleError.detail);
		await ownWindow.personSession.actAs("role:two");
		assertEqual([ownWindow.personSession.askedRole, ownWindow.sockets[0].sent.at(-1).arguments], ["role:one", { role: "role:one" }], "while the first waits");
		ownWindow.answer("notify-error", { detail: "not yours" });
		assertEqual([await firstAsk, ownWindow.personSession.askedRole], ["not yours", null], "after the refusal");
		ownWindow.personSession.actAs("role:two").catch(() => {});
		assertEqual(ownWindow.asked(), ["restore-session", "act-as", "act-as"], "asked again");
		ownWindow.transport.close();
	},

	async "a sign-out ends the same person in every window, each with a session of its own, and nobody else"() {
		const channelName = newChannel(), ownWindow = openWindow(channelName), sameWindow = openWindow(channelName), otherWindow = openWindow(channelName), guestWindow = openWindow(channelName);
		ownWindow.enter("ada"); sameWindow.enter("ada"); otherWindow.enter("bert");
		guestWindow.connect(); guestWindow.answer("account-expected", PROVIDERS);
		const signOut = ownWindow.personSession.signOut();
		await nextMessage();
		ownWindow.answer("account-expected", PROVIDERS);
		await signOut;
		assertEqual([ownWindow, sameWindow, otherWindow, guestWindow].map((openedWindow) => openedWindow.asked().slice(1)), [["invalidate-session"], ["invalidate-session"], [], []], "whose session is ended");
		assertEqual([ownWindow.keptTimes, sameWindow.keptTimes], [["none"], []], "who drops the kept one");
		ownWindow.personSession.signOut().catch(() => {});
		await nextMessage();
		assertEqual(guestWindow.asked(), ["restore-session"], "a window with nobody in it, when nobody signs out");
		[ownWindow, sameWindow, otherWindow, guestWindow].forEach(({ transport }) => transport.close());
	},

	async "a window with no connection leaves the person too, and comes back signed out"() {
		const channelName = newChannel(), ownWindow = openWindow(channelName), lostWindow = openWindow(channelName);
		ownWindow.enter("ada"); lostWindow.enter("ada");
		lostWindow.sockets[0].onclose();
		ownWindow.personSession.signOut().catch(() => {});
		await nextMessage();
		assertEqual([lostWindow.accountFrames, lostWindow.transport.state], [[{ message: "signed out", providers: [] }], "offline"], "told at once");
		lostWindow.connect();
		assertEqual(lostWindow.sockets.at(-1).sent[0].arguments.session, null, "the session it asks for on its return");
		[ownWindow, lostWindow].forEach(({ transport }) => transport.close());
	},

	async "a session that is being restored at that moment does not come back"() {
		const channelName = newChannel(), ownWindow = openWindow(channelName), lateWindow = openWindow(channelName);
		ownWindow.enter("ada"); lateWindow.enter("ada");
		lateWindow.sockets[0].onclose();
		lateWindow.connect();
		const lateSocket = lateWindow.sockets.at(-1);
		ownWindow.personSession.signOut().catch(() => {});
		await nextMessage();
		assertEqual([lateSocket.onmessage === null, lateWindow.accountFrames.length], [true, 1], "the answer on its way has no receiver");
		[ownWindow, lateWindow].forEach(({ transport }) => transport.close());
	},

	async "a sign-out whose connection breaks half way still leaves nobody signed in"() {
		const ownWindow = openWindow(newChannel());
		ownWindow.enter("ada");
		const signOut = ownWindow.personSession.signOut();
		await nextMessage();
		ownWindow.sockets[0].onclose();
		await signOut;
		assertEqual(ownWindow.accountFrames, [{ message: "signed out", providers: [] }], "told");
		ownWindow.transport.close();
	},

	async "where the kept session cannot be dropped the person stays signed in everywhere, and is told"() {
		const channelName = newChannel(), ownWindow = openWindow(channelName, { keepAnswer: () => new Response("", { status: 502 }) }), sameWindow = openWindow(channelName);
		ownWindow.enter("ada"); sameWindow.enter("ada");
		assertEqual(await ownWindow.personSession.signOut().catch((keepError) => keepError.message), "not kept", "the refusal");
		await nextMessage();
		assertEqual([ownWindow.asked(), sameWindow.asked()], [["restore-session"], ["restore-session"]], "nothing ended");
		[ownWindow, sameWindow].forEach(({ transport }) => transport.close());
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
document.title = `${failedCount === 0 ? "PASS" : "FAIL"} mpa261 session tests`;
document.documentElement.dataset.testResult = failedCount === 0 ? "pass" : "fail";
