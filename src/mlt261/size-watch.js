// The parts whose size the library watches. A part takes its observer as `sizeObserver`, and is watched while it is in the page.

/** WebKit raises an error on the page for a watched part that has left it, so each stops being watched as it leaves. */
class WatchedPart extends HTMLElement {
	connectedCallback() {
		this.sizeObserver?.observe(this);
	}

	disconnectedCallback() {
		this.sizeObserver?.unobserve(this);
	}
}

// a page may load the library from two places
for (const partName of ["board-panel", "side-split", "item-calendar", "output-list", "talk-list"]) {
	customElements.get(partName) || customElements.define(partName, class extends WatchedPart {});
}
