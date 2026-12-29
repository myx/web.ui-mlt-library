// What was said, in its order, with a line to write in. See README, "A conversation".

import { buttonNode } from "./buttons.js";
import { el, setText } from "./markup.js";
import { syncList } from "./sync-list.js";
import { momentNode, textNodes } from "./values.js";

/** So near to its end a list counts as being there. A browser rounds its sizes. */
const END_ROOM = 2;

export class TalkView {
	#talkNode;
	#listNode;
	#drawText;
	#newestButton = buttonNode("newest", null, { look: "command" });
	#newestCount = el("i", { class: "count" });
	/** The last message that a person saw at the end of the list. */
	#seenId;
	#lastId;

	constructor(talkNode, { label: talkLabel, onSend: sendText = null, drawText = (messageData) => textNodes(messageData.text) }) {
		this.#talkNode = talkNode;
		this.#drawText = drawText;
		this.#listNode = el("talk-list", { role: "log", "aria-label": talkLabel, tabindex: "0", onScroll: () => this.#isAtEnd() && this.#noteEnd() });
		this.#newestButton.append(this.#newestCount);
		this.#newestButton.hidden = true;
		this.#newestButton.mltClick = () => this.#goToEnd();
		talkNode.append(this.#listNode, this.#newestButton);
		sendText && this.#addLine(sendText);
		// a line that grows takes its room from the list
		let shownHeight = 0;
		new ResizeObserver(() => {
			const wasAtEnd = this.#listNode.scrollHeight - this.#listNode.scrollTop - shownHeight < END_ROOM;
			shownHeight = this.#listNode.clientHeight;
			wasAtEnd && this.#goToEnd();
		}).observe(this.#listNode);
	}

	/** Show these messages, the oldest first: `{ id, writer, moment, state, text, isOwn }`. */
	show(messageList) {
		const listNode = this.#listNode, wasAtEnd = this.#lastId === undefined || this.#isAtEnd(), listTop = listNode.getBoundingClientRect().top;
		const readNode = wasAtEnd ? null : [...listNode.children].find((messageNode) => messageNode.getBoundingClientRect().bottom > listTop), readTop = readNode?.getBoundingClientRect().top;
		syncList(listNode, messageList, { build: (messageData) => el("talk-message", { class: messageData.isOwn && "own" },
			el("talk-head", null, el("b", null, messageData.writer), messageData.moment && momentNode(messageData.moment), messageData.state && el("i", { class: "state", "data-state": messageData.state })),
			el("talk-text", null, this.#drawText(messageData))) });
		this.#lastId = messageList.at(-1)?.id;
		if (wasAtEnd) {
			this.#goToEnd();
			return;
		}
		// what is being read stays where it is, whatever came before it
		if (readNode?.isConnected) {
			listNode.scrollTop += readNode.getBoundingClientRect().top - readTop;
		}
		const seenIndex = messageList.findIndex(({ id: messageId }) => messageId === this.#seenId), newCount = seenIndex < 0 ? 0 : messageList.length - 1 - seenIndex;
		setText(this.#newestCount, newCount);
		this.#newestButton.hidden = newCount === 0;
	}

	#isAtEnd() {
		return this.#listNode.scrollHeight - this.#listNode.scrollTop - this.#listNode.clientHeight < END_ROOM;
	}

	#noteEnd() {
		this.#seenId = this.#lastId;
		this.#newestButton.hidden = true;
	}

	#goToEnd() {
		// the button that goes gives its room to the list, so it goes first
		this.#noteEnd();
		this.#listNode.scrollTop = this.#listNode.scrollHeight;
	}

	#addLine(sendText) {
		const fieldNode = el("textarea", { rows: "1", placeholder: " " }), sendButton = buttonNode("send", null, { look: "command" }), faultNode = el("p", { role: "alert" });
		const followText = () => {
			// for a browser with no `field-sizing`
			fieldNode.rows = Math.min(8, fieldNode.value.split("\n").length);
			fieldNode.value.trim() ? sendButton.removeAttribute("aria-disabled") : sendButton.setAttribute("aria-disabled", "true");
		};
		const sendLine = async () => {
			const sentText = fieldNode.value;
			if (!sentText.trim() || sendButton.hasAttribute("aria-busy")) {
				return;
			}
			sendButton.setAttribute("aria-busy", "true");
			setText(faultNode, "");
			try {
				await sendText(sentText);
				// what was typed meanwhile is not sent yet
				if (fieldNode.value === sentText) {
					fieldNode.value = "";
					followText();
				}
				this.#goToEnd();
				if (document.activeElement === document.body || this.#talkNode.contains(document.activeElement)) {
					fieldNode.focus({ preventScroll: true });
				}
			} catch (sendError) {
				setText(faultNode, sendError.message);
			}
			sendButton.removeAttribute("aria-busy");
		};
		sendButton.mltClick = sendLine;
		fieldNode.addEventListener("input", followText);
		fieldNode.addEventListener("keydown", (keyEvent) => {
			// the keyboard of a phone has no other key for a new line
			if (keyEvent.key === "Enter" && !keyEvent.shiftKey && !keyEvent.isComposing && !matchMedia("(pointer: coarse)").matches) {
				keyEvent.preventDefault();
				sendLine();
			}
		});
		followText();
		this.#talkNode.append(el("talk-line", null, el("label", { class: "label-message" }, fieldNode), sendButton), faultNode);
	}
}
