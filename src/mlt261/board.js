// A panel that says one thing at a glance, and the board of them that a person arranges. See docs/controls.md, "Panels and their board".

import { buttonNode } from "./buttons.js";
import { el } from "./markup.js";
import { syncList } from "./sync-list.js";
import { valueNode } from "./values.js";

/** What is known of the content of a panel. With no state it is read and current. */
const PANEL_STATES = new Set(["loading", "old", "failed", "empty"]);

/** One panel. With a `command` a press anywhere on it opens what it counts, but for what can be pressed inside it. */
export function panelNode({ id: panelId, title: panelTitle, moment: readMoment, state: givenState, reason: stateReason, command: commandName, argument: commandArgument }, ...contentNodes) {
	const panelState = PANEL_STATES.has(givenState) ? givenState : null, titleNode = el("b", null, panelTitle);
	return el("board-panel", { "data-panel": panelId, "data-state": panelState, "aria-busy": panelState === "loading" && "true" },
		el("panel-head", null,
			commandName ? el("button", { type: "button", "mlt-click": commandName, "data-arg": commandArgument }, titleNode) : titleNode,
			readMoment && valueNode(readMoment, { kind: "elapsed" })),
		panelState && el("panel-state", { class: `panel-${panelState}` }, stateReason),
		contentNodes.length > 0 && el("panel-body", { onClick({ currentTarget: bodyNode, target: clickedNode }) {
			// a figure that answers the pointer lies above the button of the title, so its press is handed on
			commandName && !clickedNode.closest("a, button, input, select, textarea, summary") && bodyNode.parentNode.querySelector(":scope > panel-head > button").click();
		} }, ...contentNodes));
}

/** Panels in the order a person gave them. `arrangement` is `{ order, hidden }`, two lists of IDs, as `onArrange` told it before. */
export class PanelBoard {
	#boardNode;
	#panelOrder;
	#hiddenPanels;
	#onArrange;
	#drawContent;
	#panelList = [];

	constructor(boardNode, { arrangement: { order: panelOrder = [], hidden: hiddenPanels = [] } = {}, onArrange = () => {}, drawContent }) {
		this.#boardNode = boardNode;
		this.#panelOrder = panelOrder;
		this.#hiddenPanels = new Set(hiddenPanels);
		this.#onArrange = onArrange;
		this.#drawContent = drawContent;
		boardNode.addEventListener("click", ({ target: clickedNode }) => {
			const pressedButton = clickedNode.closest("panel-bar > button");
			if (!pressedButton || pressedButton.hasAttribute("aria-disabled")) {
				return;
			}
			const boardPanel = pressedButton.closest("board-panel"), panelId = boardPanel.dataset.panel;
			if (pressedButton.classList.contains("button-hide")) {
				this.#hiddenPanels.delete(panelId) || this.#hiddenPanels.add(panelId);
			} else {
				// it changes places with its neighbour on the board, so one that is not there today keeps its own
				const otherId = (pressedButton.classList.contains("button-move-later") ? boardPanel.nextElementSibling : boardPanel.previousElementSibling).dataset.panel;
				const ownPlace = this.#panelOrder.indexOf(panelId), otherPlace = this.#panelOrder.indexOf(otherId);
				this.#panelOrder[ownPlace] = otherId;
				this.#panelOrder[otherPlace] = panelId;
			}
			this.#draw();
			this.#onArrange({ order: [...this.#panelOrder], hidden: [...this.#hiddenPanels] });
		});
		boardNode.addEventListener("pointerdown", (pressEvent) => {
			const draggedPanel = pressEvent.button === 0 && pressEvent.target.closest("drag-handle")?.closest("board-panel");
			if (!draggedPanel) {
				return;
			}
			pressEvent.preventDefault();
			const dragEnd = new AbortController(), listenOptions = { signal: dragEnd.signal, capture: true };
			let targetPanel = null;
			const markTarget = (newTarget) => {
				targetPanel?.classList.remove("drop-before", "drop-after");
				targetPanel = newTarget;
				// it takes the place of the other, which gives way to the side that it came from
				targetPanel?.classList.add(draggedPanel.compareDocumentPosition(targetPanel) & Node.DOCUMENT_POSITION_FOLLOWING ? "drop-after" : "drop-before");
			};
			const endDrag = () => {
				dragEnd.abort();
				draggedPanel.classList.remove("dragged");
				markTarget(null);
			};
			draggedPanel.classList.add("dragged");
			window.addEventListener("pointermove", ({ clientX: pointerAcross, clientY: pointerDown }) => {
				const pointedPanel = document.elementFromPoint(pointerAcross, pointerDown)?.closest("board-panel");
				markTarget(pointedPanel?.parentNode === boardNode && pointedPanel !== draggedPanel ? pointedPanel : null);
				// a panel that is seen in part comes into view, so a long board goes along
				targetPanel?.scrollIntoView({ block: "nearest" });
			}, listenOptions);
			window.addEventListener("pointerup", () => {
				const targetId = targetPanel?.dataset.panel, isAfter = targetPanel?.classList.contains("drop-after"), panelId = draggedPanel.dataset.panel;
				endDrag();
				if (targetId !== undefined) {
					this.#panelOrder = this.#panelOrder.filter((orderedId) => orderedId !== panelId);
					this.#panelOrder.splice(this.#panelOrder.indexOf(targetId) + (isAfter ? 1 : 0), 0, panelId);
					this.#draw();
					this.#onArrange({ order: [...this.#panelOrder], hidden: [...this.#hiddenPanels] });
				}
			}, listenOptions);
			window.addEventListener("pointercancel", endDrag, listenOptions);
			window.addEventListener("keydown", (keyEvent) => {
				if (keyEvent.key === "Escape") {
					keyEvent.stopImmediatePropagation();
					keyEvent.preventDefault();
					endDrag();
				}
			}, listenOptions);
		});
	}

	get isArranging() {
		return this.#boardNode.classList.contains("arranging");
	}

	/** While a board is arranged each panel has its buttons, and the hidden ones are there to be brought back. */
	set isArranging(shallArrange) {
		this.#boardNode.classList.toggle("arranging", shallArrange);
	}

	/** Shows these panels. One is drawn anew where its record is another object. */
	show(panelList) {
		this.#panelList = panelList;
		// a panel that the person has not placed yet comes last
		this.#panelOrder = [...new Set([...this.#panelOrder, ...panelList.map(({ id: panelId }) => panelId)])];
		this.#draw();
	}

	#draw() {
		const panelById = new Map(this.#panelList.map((panelData) => [panelData.id, panelData])), shownPanels = this.#panelOrder.filter((panelId) => panelById.has(panelId));
		syncList(this.#boardNode, shownPanels.map((panelId) => panelById.get(panelId)), {
			build: (panelData) => {
				const madeNode = panelNode(panelData, ...[this.#drawContent(panelData)].flat().filter(Boolean));
				madeNode.append(el("panel-bar", null, ...["move-earlier", "move-later", "hide"].map((buttonName) => buttonNode(buttonName, null, { look: "command" })), el("drag-handle", { "data-i": "drag", "aria-hidden": "true" })));
				return madeNode;
			}
		});
		for (const boardPanel of this.#boardNode.querySelectorAll(":scope > board-panel")) {
			const panelId = boardPanel.dataset.panel, isHidden = this.#hiddenPanels.has(panelId), [earlierButton, laterButton, hideButton] = boardPanel.lastElementChild.children;
			boardPanel.classList.toggle("hidden-panel", isHidden);
			hideButton.setAttribute("aria-pressed", String(isHidden));
			for (const [moveButton, endPanel] of [[earlierButton, shownPanels[0]], [laterButton, shownPanels.at(-1)]]) {
				panelId === endPanel ? moveButton.setAttribute("aria-disabled", "true") : moveButton.removeAttribute("aria-disabled");
			}
		}
	}
}
