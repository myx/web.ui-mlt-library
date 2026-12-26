// Plane owns the screen stack and walks it. Screens know nothing about their siblings.
// It does no layout: no measuring, no positioning, no getBoundingClientRect. Layout is CSS.

import { ScreenInitial } from "./screens.js";

const INTERACTIVE = new Set(["BUTTON", "LABEL", "INPUT", "SELECT", "TEXTAREA", "A", "SUMMARY"]);

/** Derive a command name from an empty `mlt-click`, as `click-<name>`. */
function derivedCommand(node) {
	const name = node.mltName || node.getAttribute("name") || node.classList[0];
	return name ? `click-${name}` : null;
}

function commandOf(node) {
	if (node.mltClick) {
		return node.mltClick;
	}
	if (!node.getAttribute) {
		return null;
	}
	const attr = node.getAttribute("mlt-click");
	if (attr) {
		return attr;
	}
	return node.hasAttribute("mlt-click") ? derivedCommand(node) : null;
}

/**
 * A plane is one interaction root holding one stack of screens.
 * Every screen it enters receives the plane through `activate`, never through a constructor.
 */
export class Plane {
	#controller = new AbortController();

	constructor(element, { templates, contextTemplate = null } = {}) {
		if (!element) {
			throw new TypeError("mlt: Plane needs its root element");
		}
		if (!templates) {
			throw new TypeError("mlt: Plane needs a TemplateSet");
		}
		this.element = element;
		this.templates = templates;
		this.view = null;
		this.screen = null;
		this.context = null;
		this.contextBody = null;

		if (element.mltInitialHTML === undefined) {
			element.mltInitialHTML = element.innerHTML;
		}

		const first = element.firstElementChild;
		if (first) {
			this.view = new ScreenInitial(first);
			this.view.plane = this;
			this.screen = this.view;
		}

		if (contextTemplate && templates.has(contextTemplate)) {
			this.context = templates.get(contextTemplate);
			this.contextBody = this.context.querySelector("context-body");
			element.append(this.context);
		}

		const signal = this.#controller.signal;
		element.addEventListener("click", this.#onClick.bind(this), { capture: true, signal });
		element.addEventListener("keydown", this.#onKeyDown.bind(this), { capture: true, signal });
	}

	/** Passed to anything registering listeners that must die with this plane. */
	get signal() {
		return this.#controller.signal;
	}

	/** Remove every listener this plane registered and drop its stack. */
	destroy() {
		this.#controller.abort();
		while (this.view) {
			const leaving = this.view;
			this.view = leaving.parent || null;
			leaving.dispose();
		}
		this.screen = null;
		return this;
	}

	/**
	 * Enter a screen. Every current view whose priority is at or below the entering
	 * screen's is destroyed first -- this walk is the plane's, not the screen's.
	 */
	enter(screen) {
		screen.plane = this;
		screen.create();

		while (this.view && this.view.priority <= screen.priority) {
			if (this.view === screen) {
				screen.activate(this);
				this.checkContext();
				return screen;
			}
			const leaving = this.view;
			this.view = leaving.parent || null;
			leaving.dispose();
		}

		if (screen.parent === null) {
			screen.parent = this.view;
		}
		screen.insert(this);
		if (screen.isView) {
			this.view && this.view.leave();
			this.view = screen;
		}
		screen.activate(this);
		this.checkContext();
		return screen;
	}

	/** Reset the plane to the markup the server sent. */
	reset() {
		this.destroy();
		this.element.innerHTML = this.element.mltInitialHTML;
		return this;
	}

	get focusedElement() {
		return (this.screen && this.screen.focusedElement) || null;
	}

	focusElement(node = null) {
		this.screen && this.screen.focusElement && this.screen.focusElement(node);
		return this;
	}

	/** Toggle a class on the context pane and its body at once. Returns the state applied. */
	contextClass(name, active) {
		for (const node of [this.context, this.contextBody]) {
			node && node.classList.toggle(name, Boolean(active));
		}
		return Boolean(active);
	}

	/** Whether CSS is currently showing the context pane. The stylesheet decides, not JS. */
	contextShown() {
		const value = getComputedStyle(this.element)
			.getPropertyValue("--lt-right-context-sz")
			.trim();
		return value !== "" && value !== "0" ? value : false;
	}

	checkContext() {
		this.contextClass("-lt-element-focused", this.focusedElement);
		return this;
	}

	/**
	 * Raise a command. The active screen gets first refusal; returning true stops it there.
	 * Otherwise it leaves as a bubbling `mlt:command` event -- the consumer's seam.
	 */
	command(name, node = null, data = undefined) {
		if (!name) {
			return false;
		}
		const screen = this.view;
		if (screen && screen.onEvent && screen.onEvent(name, data, node) === true) {
			return true;
		}
		return this.element.dispatchEvent(new CustomEvent("mlt:command", {
			detail: { command: name, target: node, data },
			bubbles: true,
			cancelable: true
		}));
	}

	/** Listen for commands raised on this plane. Torn down with the plane. */
	onCommand(handler) {
		this.element.addEventListener("mlt:command", handler, { signal: this.signal });
		return this;
	}

	#applyClickFocus(node) {
		if (!node.classList.contains("-lt-click-focus")) {
			if (this.screen === this.view) {
				this.focusElement(null);
			}
			return true;
		}
		for (let f = node; f && f !== this.element; f = f.parentElement) {
			if (f.classList.contains("-lt-click-focus-element")) {
				if (this.focusedElement === f) {
					if (this.screen !== this.view) {
						return false;
					}
					this.focusElement(null);
					return true;
				}
				this.focusElement(f);
				return true;
			}
			if (f.classList.contains("-lt-screen-events")) {
				break;
			}
		}
		return true;
	}

	#onClick(event) {
		for (let node = event.mltClickTarget || event.target; node && node !== this.element; node = node.parentElement) {
			const action = commandOf(node);
			if (action) {
				if (!this.#applyClickFocus(node)) {
					continue;
				}
				if (typeof action === "function") {
					action.call(node, event);
				} else {
					this.command(action, node);
				}
				this.checkContext();
				if (node.tagName === "LABEL") {
					return;
				}
				event.preventDefault();
				event.stopPropagation();
				return;
			}
			if (node.classList.contains("-lt-screen-events")) {
				this.focusElement(null);
				this.checkContext();
				event.preventDefault();
				event.stopPropagation();
				return;
			}
			if (INTERACTIVE.has(node.tagName)) {
				return;
			}
		}
	}

	#onKeyDown(event) {
		if (event.defaultPrevented) {
			return;
		}
		if (event.key === "Escape") {
			this.command("click-button-close", event.target);
			event.preventDefault();
			event.stopPropagation();
			return;
		}
		if (event.key !== "Enter") {
			return;
		}
		for (let node = event.target; node && node !== this.element; node = node.parentElement) {
			const enter = node.mltEnter || (node.getAttribute && node.getAttribute("mlt-enter"));
			if (enter) {
				if (typeof enter === "function") {
					enter.call(node, event);
				} else {
					this.command(enter, node);
				}
				event.preventDefault();
				event.stopPropagation();
				return;
			}
			const selector = node.mltEnterClick || (node.getAttribute && node.getAttribute("mlt-enter-click"));
			if (selector && node.parentElement) {
				const target = node.parentElement.querySelector(selector);
				if (target) {
					node.blur && node.blur();
					target.focus && target.focus();
					event.mltClickTarget = target;
					this.#onClick(event);
					return;
				}
			}
			if (commandOf(node) || INTERACTIVE.has(node.tagName)) {
				return;
			}
		}
	}
}
