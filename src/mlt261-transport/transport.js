// One socket to a service, and nothing of screens or of what the service does. See README.

const RECONNECT_FIRST = 1000;
const RECONNECT_LAST = 30000;
/** The requests that `account-expected` answers; any other one was refused by it. */
const SESSION_COMMANDS = new Set(["restore-session", "invalidate-session"]);

/** Why a request has no answer. `isUnsent` is true only where the service surely never saw it. `fields` is a text by field name, or null. */
export class FrameError extends Error {
	constructor(commandName, detailText, isUnsent = false, fields = null) {
		super(`${commandName}: ${detailText}`);
		this.name = "FrameError";
		this.command = commandName;
		this.detail = detailText;
		this.isUnsent = isUnsent;
		this.fields = fields;
	}
}

/** How a service writes its messages. It translates and decides nothing. An application names only what its service does otherwise. */
export const FRAME_DIALECT = {
	/** `session` is the token, or null, for a service that wants it in every request. */
	writeRequest: ({ sequence, command, arguments: argumentData }) => JSON.stringify({ sequence, command, arguments: argumentData }),
	/** The frames of one message. `waitingSequences` are those of the requests with no answer yet, the oldest first. */
	readFrames: (messageText, waitingSequences) => [JSON.parse(messageText)]
};

/**
 * Requests, notifications and the session, over one WebSocket that is opened again when it breaks.
 *
 * Events, each a CustomEvent:
 *  - `state`: `detail` is one of `offline`, `connecting`, `guest`, `member`.
 *  - `session`: a session began or was restored; `detail` is the whole `session-data`. The model is replaced by it.
 *  - `account`: a sign-in is needed; `detail` is the `account-expected` arguments.
 *  - `notice`: `detail` is `{ command, arguments }` of a frame that answers no request.
 */
export class FrameTransport extends EventTarget {
	#url;
	#createSocket;
	#dialect;
	#connectTime;
	#replyTime;
	#socket = null;
	#state = "offline";
	#isWanted = false;
	#sequence = 0;
	#pending = new Map();
	#token = null;
	#failures = 0;
	#retryTimer = 0;
	#onOnline = () => this.#connect();
	#onOffline = () => this.#lose("the network is gone");

	constructor({ url, createSocket = (socketUrl) => new WebSocket(socketUrl), dialect = {}, connectTime = 10000, replyTime = 130000 }) {
		super();
		this.#url = new URL(url, location.href);
		this.#url.protocol = this.#url.protocol.replace("http", "ws");
		this.#createSocket = createSocket;
		this.#dialect = { ...FRAME_DIALECT, ...dialect };
		this.#connectTime = connectTime;
		this.#replyTime = replyTime;
	}

	get state() {
		return this.#state;
	}

	open() {
		if (this.#isWanted) {
			return;
		}
		this.#isWanted = true;
		addEventListener("online", this.#onOnline);
		addEventListener("offline", this.#onOffline);
		this.#connect();
	}

	close() {
		this.#isWanted = false;
		removeEventListener("online", this.#onOnline);
		removeEventListener("offline", this.#onOffline);
		this.#lose("closed");
	}

	/**
	 * Send a request; resolves to the `{ command, arguments }` that answers it.
	 * It is sent now or not at all: a late action is worse than a refused one.
	 */
	ask(commandName, argumentData = {}) {
		if (this.#state !== "guest" && this.#state !== "member") {
			return Promise.reject(new FrameError(commandName, "offline", true));
		}
		return this.#send(commandName, argumentData);
	}

	/** Keep the session past a reload: "visit", "week", or "none" to forget it. The token goes where no script reads it. */
	async keepSession(keepTime) {
		const keepUrl = new URL(this.#url);
		keepUrl.protocol = keepUrl.protocol.replace("ws", "http");
		const keepAnswer = await fetch(keepUrl, {
			method: "POST",
			headers: { "X-Portal-Keep": keepTime },
			body: keepTime === "none" ? "" : this.#token
		});
		if (!keepAnswer.ok) {
			throw new FrameError("keep-session", `status ${keepAnswer.status}`);
		}
	}

	#setState(stateName) {
		if (this.#state !== stateName) {
			this.#state = stateName;
			this.#tell("state", stateName);
		}
	}

	#tell(eventName, eventDetail) {
		this.dispatchEvent(new CustomEvent(eventName, { detail: eventDetail }));
	}

	#connect() {
		if (this.#socket) {
			return;
		}
		clearTimeout(this.#retryTimer);
		this.#setState("connecting");
		const socket = this.#createSocket(this.#url.href);
		this.#socket = socket;
		const connectTimer = setTimeout(() => this.#socket === socket && this.#lose("no connection"), this.#connectTime);
		socket.onopen = () => {
			clearTimeout(connectTimer);
			// A failed restore says nothing about the session, so the token stays and the connection is tried again.
			this.#send("restore-session", { session: this.#token }).catch((restoreError) => {
				if (this.#socket === socket && this.#state === "connecting") {
					this.#lose(restoreError.detail);
				}
			});
		};
		socket.onmessage = (messageEvent) => this.#dialect.readFrames(messageEvent.data, [...this.#pending.keys()]).forEach((readFrame) => this.#receive(readFrame));
		socket.onclose = () => {
			clearTimeout(connectTimer);
			if (this.#socket === socket) {
				this.#lose("the connection was lost");
			}
		};
	}

	#lose(reasonText) {
		const socket = this.#socket;
		this.#socket = null;
		if (socket) {
			socket.onopen = socket.onmessage = socket.onclose = null;
			socket.close();
		}
		clearTimeout(this.#retryTimer);
		const pendingEntries = [...this.#pending.values()];
		this.#pending.clear();
		this.#setState("offline");
		for (const pendingEntry of pendingEntries) {
			clearTimeout(pendingEntry.timer);
			pendingEntry.reject(new FrameError(pendingEntry.command, reasonText));
		}
		if (this.#isWanted) {
			// Spread over half the wait, so the clients of a restarted service do not all return at once.
			const waitTime = Math.min(RECONNECT_LAST, RECONNECT_FIRST * 2 ** this.#failures);
			this.#failures += 1;
			this.#retryTimer = setTimeout(() => this.#connect(), waitTime * (0.5 + Math.random() / 2));
		}
	}

	#send(commandName, argumentData) {
		this.#sequence += 1;
		const sequenceNumber = this.#sequence;
		return new Promise((resolve, reject) => {
			const timer = setTimeout(() => this.#lose("no answer"), this.#replyTime);
			this.#pending.set(sequenceNumber, { command: commandName, resolve, reject, timer });
			this.#socket.send(this.#dialect.writeRequest({ sequence: sequenceNumber, command: commandName, arguments: argumentData, session: this.#token }));
		});
	}

	#receive({ sequence, command, arguments: argumentData }) {
		const pendingEntry = this.#pending.get(sequence);
		if (!pendingEntry && sequence !== 0) {
			return;
		}
		this.#pending.delete(sequence);
		clearTimeout(pendingEntry?.timer);
		if (command === "session-data") {
			this.#token = argumentData.session;
			this.#failures = 0;
			this.#setState("member");
			this.#tell("session", argumentData);
		} else if (command === "account-expected") {
			this.#token = null;
			this.#failures = 0;
			this.#setState("guest");
			this.#tell("account", argumentData);
		} else if (!pendingEntry) {
			this.#tell("notice", { command, arguments: argumentData });
		}
		if (command === "notify-error") {
			pendingEntry?.reject(new FrameError(pendingEntry.command, argumentData.detail, false, argumentData.fields));
		} else if (command === "account-expected" && !SESSION_COMMANDS.has(pendingEntry?.command)) {
			pendingEntry?.reject(new FrameError(pendingEntry.command, argumentData.message, true));
		} else {
			pendingEntry?.resolve({ command, arguments: argumentData });
		}
	}
}
