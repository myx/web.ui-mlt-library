// No module-level mutable state and no ambient plane: a screen receives its Plane in activate().
// The priority stack walk itself lives in Plane, which is the object that owns the stack.

/** Priority bands. A screen entering destroys every current view whose priority is <= its own. */
export const PRIORITY = Object.freeze({
	MODAL: 1000,
	BLOCKER: 2000,
	FOCUSER: 3000,
	VIEW: 3100,
	INITIAL: 9999
});

/** Wait for a node's own animations to finish, then remove it. Replaces a fixed timeout. */
async function fadeAndRemove(node) {
	node.classList.add("ui-disappear");
	const animations = node.getAnimations ? node.getAnimations({ subtree: true }) : [];
	if (animations.length > 0) {
		await Promise.allSettled(animations.map((a) => a.finished));
	}
	node.remove();
}

function announce(node) {
	node.classList.add("ui-appear");
	const animations = node.getAnimations ? node.getAnimations({ subtree: true }) : [];
	if (animations.length === 0) {
		node.classList.remove("ui-appear");
		return;
	}
	Promise.allSettled(animations.map((a) => a.finished)).then(() => {
		node.classList.remove("ui-appear");
	});
}

/**
 * Lifecycle: initial -> ready -> active. `create`/`leave`/`destroy` are callable by anyone;
 * `activate`/`dispose` are called by Plane as it walks the stack and are not a consumer API.
 */
export class ScreenAbstract {
	status = "initial";
	plane = null;
	parent = null;
	screen = null;
	_focusedElement = null;

	get priority() {
		return 0;
	}

	/** false keeps a screen off the view stack (a focuser decorates the view it sits on). */
	get isView() {
		return true;
	}

	get isBlocker() {
		return false;
	}

	get isModal() {
		return false;
	}

	get name() {
		return "screen-abstract";
	}

	/** When non-null, only the named command elements stay visible. */
	get viewElements() {
		return null;
	}

	create() {
		if (this.status === "initial") {
			this.status = "ready";
			this.onCreate();
		}
		return this;
	}

	/** Convenience: the plane owns the walk, so this forwards rather than implementing it. */
	enter(plane) {
		if (!plane) {
			throw new TypeError(`mlt: ${this} cannot enter without a Plane`);
		}
		return plane.enter(this);
	}

	leave() {
		if (this.status === "active") {
			this.status = "ready";
			this.onLeave();
		}
		return this;
	}

	destroy() {
		if (this.status === "active") {
			this.status = "ready";
			this.onLeave();
		}
		if (this.status === "ready") {
			this.status = "initial";
			this.onDestroy();
		}
		return this;
	}

	/** Called by Plane. Attaches this screen's element; overridden where placement differs. */
	insert(plane) {
		plane.element.append(this.screen);
	}

	/** Called by Plane once this screen is placed and is the current view. */
	activate(plane) {
		this.plane = plane;
		if (this.status === "initial") {
			this.status = "ready";
			this.onCreate();
		}
		if (this.status !== "active") {
			this.status = "active";
			this.onEnter();
		}
		return this;
	}

	/** Called by Plane when the stack walk pops this screen off. */
	dispose() {
		this.destroy();
		this.plane = null;
		return this;
	}

	onCreate() {
		if (!this.screen) {
			return;
		}
		const allowed = this.viewElements;
		const selector = "view-commands > button, header-side > button, view-text > span[name]";
		for (const node of this.screen.querySelectorAll(selector)) {
			node.mltName = node.mltName || node.getAttribute("name") || node.classList[0];
			if (allowed && !allowed[node.mltName]) {
				node.classList.add("ui-hide");
			}
		}
	}

	onEnter() {}

	onEvent(command) {
		return undefined;
	}

	onLeave() {}

	onDestroy() {
		this.screen && fadeAndRemove(this.screen);
	}

	get focusedElement() {
		return this._focusedElement || null;
	}

	focusElement(node = null) {
		this._focusedElement = node;
		return this;
	}

	toString() {
		return `${this.constructor.name}(${this.name}, ${this.status})`;
	}
}

/** Decorates the screen below it with a focus ring; never becomes the view itself. */
export class ScreenFocuser extends ScreenAbstract {
	focused = null;

	constructor(templates) {
		super();
		this.screen = templates.get("focus-plane");
	}

	get priority() {
		return PRIORITY.FOCUSER;
	}

	get isView() {
		return false;
	}

	get name() {
		return "focuser";
	}

	insert(plane) {
		(this.parent ? this.parent.screen : plane.element).append(this.screen);
	}

	onCreate() {
		super.onCreate();
		announce(this.screen);
		this.screen.addEventListener("click", () => {
			this.parent && this.parent.focusElement(null);
			this.plane && this.plane.checkContext();
		}, { capture: true, signal: this.plane && this.plane.signal });
	}

	onEnter() {
		this.checkFocused();
	}

	onDestroy() {
		super.onDestroy();
		this.focused && this.focused.classList.remove("ui-focused", "-lt-focused");
		this.focused = null;
	}

	checkFocused() {
		const wanted = this.parent ? this.parent.focusedElement : null;
		if (wanted === this.focused) {
			return;
		}
		this.focused && this.focused.classList.remove("ui-focused", "-lt-focused");
		this.focused = wanted;
		this.focused && this.focused.classList.add("ui-focused", "-lt-focused");
	}
}

/** The dimmed layer a modal sits on. Swallows interaction with whatever is underneath. */
export class ScreenBlocker extends ScreenAbstract {
	focused = null;

	constructor(templates) {
		super();
		this.screen = templates.get("modal-plane");
	}

	get priority() {
		return PRIORITY.BLOCKER;
	}

	get isBlocker() {
		return true;
	}

	get name() {
		return "blocker";
	}

	onCreate() {
		super.onCreate();
		this.checkFocused();
		announce(this.screen);
	}

	onEnter() {
		this.checkFocused();
	}

	onDestroy() {
		super.onDestroy();
		this.focused && this.focused.classList.remove("ui-exclusive");
		this.focused = null;
	}

	checkFocused() {
		const wanted = this.plane ? this.plane.focusedElement : null;
		if (wanted === this.focused) {
			return;
		}
		this.focused && this.focused.classList.remove("ui-exclusive");
		this.screen.classList.toggle("ui-blocker-focused", Boolean(wanted));
		this.screen.classList.toggle("ui-blocker-exclusive", Boolean(wanted));
		this.focused = wanted;
		this.focused && this.focused.classList.add("ui-exclusive");
	}
}

/** A modal. Reuses the blocker below it when there is one, otherwise raises its own. */
export class ScreenModal extends ScreenAbstract {
	blocker = null;
	head = null;
	body = null;

	constructor(templates, templateName = "modal-center-box") {
		super();
		this.templates = templates;
		this.screen = templates.get(templateName);
	}

	get priority() {
		return PRIORITY.MODAL;
	}

	get isModal() {
		return true;
	}

	get name() {
		return "screen-modal";
	}

	insert(plane) {
		const below = this.parent;
		if (below && below.isBlocker) {
			this.blocker = below;
			below.checkFocused();
		} else {
			const blocker = new ScreenBlocker(this.templates);
			blocker.parent = below;
			this.blocker = blocker;
			this.parent = blocker;
			plane.enter(blocker);
		}
		super.insert(plane);
	}

	onCreate() {
		super.onCreate();
		this.head = this.screen.querySelector("modal-head");
		this.body = this.screen.querySelector("modal-body");
		for (const node of [this.screen, this.head]) {
			node && node.classList.add(this.name);
		}
		announce(this.screen);
	}

	onEnter() {
		const anchor = this.body && this.body.querySelector("a.-lt-modal-anchor");
		anchor && anchor.focus();
	}
}

/** A full-height screen that becomes the plane's current screen. */
export class ScreenFullView extends ScreenAbstract {
	get priority() {
		return PRIORITY.VIEW;
	}

	get name() {
		throw new Error("mlt: ScreenFullView subclasses must override 'name'");
	}

	onCreate() {
		super.onCreate();
		document.body.classList.add(`screen-${this.name}`);
	}

	onEnter() {
		this.plane.screen = this;
		if (this.screen) {
			this.screen.classList.add("-lt-screen-events");
			this.screen.focus && this.screen.focus();
		}
	}

	onDestroy() {
		super.onDestroy();
		document.body.classList.remove(`screen-${this.name}`);
		if (this.plane && this.plane.screen === this) {
			this.plane.screen = this.parent;
		}
	}
}

/** Wraps markup already in the page, so first paint is the server's HTML rather than a blank plane. */
export class ScreenInitial extends ScreenFullView {
	constructor(screenElement) {
		super();
		if (!screenElement) {
			throw new TypeError("mlt: ScreenInitial requires the element already in the page");
		}
		this.screen = screenElement;
		this.status = "ready";
	}

	get priority() {
		return PRIORITY.INITIAL;
	}

	get name() {
		return "initial";
	}

	insert() {}

	activate(plane) {
		this.plane = plane;
		this.status = "active";
		this.screen.classList.remove("ui-inactive");
		return this;
	}

	leave() {
		this.status = "ready";
		this.screen.classList.add("ui-inactive");
		return this;
	}

	onDestroy() {
		this.screen.classList.add("ui-inactive");
	}
}
