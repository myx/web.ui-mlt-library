// A long list in sections that fold. See docs/controls.md, "Sections that fold".

import { el, replaceChildren } from "./markup.js";
import { syncList } from "./sync-list.js";
import { valueNode } from "./values.js";

export class SectionList {
	#listNode;
	#closedIds;
	#rowCalls;
	#sectionById = new Map();

	/** `closedIds` is the Set of the closed sections, which the application keeps. `build(item)` gives the element of a row, and `update(rowNode, item)` changes one in place, as in `syncList`. */
	constructor(listNode, { closedIds = new Set(), ...rowCalls }) {
		this.#listNode = listNode;
		this.#closedIds = closedIds;
		this.#rowCalls = rowCalls;
	}

	/** Shows these sections, each `{ id, name, count, progress, items }`. */
	show(sectionList) {
		this.#sectionById = new Map(sectionList.map((sectionData) => [sectionData.id, sectionData]));
		const updateSection = (sectionNode, { id: sectionId, name: shownName, count: shownCount, progress: shownProgress }) => {
			replaceChildren(sectionNode.firstElementChild, el("b", null, shownName), shownProgress && valueNode(shownProgress, { kind: "progress" }), shownCount ? el("i", { class: "count" }, shownCount) : null);
			this.#drawRows(sectionNode, sectionId);
			return sectionNode;
		};
		syncList(this.#listNode, sectionList, {
			build: (sectionData) => {
				const sectionNode = el("details", { open: !this.#closedIds.has(sectionData.id) }, el("summary"), el("index-list"));
				sectionNode.addEventListener("toggle", () => {
					sectionNode.open ? this.#closedIds.delete(sectionData.id) : this.#closedIds.add(sectionData.id);
					this.#drawRows(sectionNode, sectionData.id);
				});
				return updateSection(sectionNode, sectionData);
			},
			update: updateSection
		});
	}

	/** The rows of a closed section wait until it opens, so a long list costs what is seen of it. */
	#drawRows(sectionNode, sectionId) {
		const sectionData = this.#sectionById.get(sectionId);
		sectionNode.open && sectionData && syncList(sectionNode.lastElementChild, sectionData.items, this.#rowCalls);
	}
}
