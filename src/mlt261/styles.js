// The look/language mechanism is a stylesheet swap: one <link> changes, nothing re-renders.
// Document-level, so it is not on Plane -- two planes share one document.

/**
 * One swappable `<link rel="stylesheet">`, addressed by name.
 * A consumer supplies its own names and its own name-to-href mapping, which is the
 * extension point: adding a look or a language is adding a stylesheet, never a code change.
 */
export class StyleChannel {
	#id;
	#href;
	#names;
	#fallback;
	#current = null;

	constructor({ id, href, names, fallback = null }) {
		if (!id || typeof href !== "function") {
			throw new TypeError("mlt: StyleChannel needs { id, href(name), names }");
		}
		this.#id = id;
		this.#href = href;
		this.#names = new Map();
		this.#fallback = fallback;
		for (const entry of names || []) {
			this.define(entry);
		}
	}

	get id() {
		return this.#id;
	}

	get current() {
		return this.#current;
	}

	get names() {
		return [...this.#names.keys()];
	}

	/**
	 * Declare a name. `{ name, use }` aliases one name onto another, so a consumer can
	 * map "handheld" onto "simple" without shipping a second stylesheet.
	 */
	define(entry) {
		const record = typeof entry === "string" ? { name: entry } : entry;
		if (!record || !record.name) {
			throw new TypeError("mlt: StyleChannel.define needs a name");
		}
		this.#names.set(record.name, record);
		return this;
	}

	/** The name this one resolves to, following one `use` alias, or null when unknown. */
	resolve(name) {
		const record = this.#names.get(name);
		if (record === undefined) {
			return null;
		}
		return record.use && this.#names.has(record.use) ? record.use : record.name;
	}

	/**
	 * Swap the stylesheet. Resolves once the new sheet has loaded, and only then removes
	 * the old one, so the swap never flashes an unstyled frame.
	 */
	apply(name) {
		const resolved = this.resolve(name) || this.resolve(this.#fallback);
		if (resolved === null) {
			throw new Error(
				`mlt: ${this.#id}: unknown name '${name}' (known: ${this.names.join(", ")})`
			);
		}
		const href = this.#href(resolved);
		const existing = document.getElementById(this.#id);
		if (existing && existing.getAttribute("href") === href) {
			this.#current = resolved;
			return Promise.resolve(resolved);
		}
		return new Promise((resolve, reject) => {
			const link = document.createElement("link");
			link.rel = "stylesheet";
			link.id = existing ? `${this.#id}-pending` : this.#id;
			link.href = href;
			link.addEventListener("load", () => {
				if (existing) {
					existing.remove();
					link.id = this.#id;
				}
				this.#current = resolved;
				resolve(resolved);
			}, { once: true });
			link.addEventListener("error", () => {
				link.remove();
				reject(new Error(`mlt: ${this.#id}: failed to load ${href}`));
			}, { once: true });
			(existing ? existing.parentNode : document.head).insertBefore(
				link,
				existing ? existing.nextSibling : null
			);
		});
	}
}

/**
 * The look channel. `mlt261` ships one reference look; a consumer declares whatever it
 * ships and gets the swap for free -- adding a look is adding a stylesheet.
 */
export function looks({ id = "mltLookCss", base = "", names = ["normal"], fallback = "normal" } = {}) {
	return new StyleChannel({
		id,
		fallback,
		href: (name) => `${base}mlt-look-${name}.css`,
		names: [...names, { name: "default", use: fallback }]
	});
}

/** The language channel. Chrome text only -- data text never comes from a stylesheet. */
export function languages({ id = "mltLanguageCss", base = "", names = ["en"], fallback = "en" } = {}) {
	const channel = new StyleChannel({
		id,
		fallback,
		href: (name) => `${base}mlt-lang-${name}.css`,
		names
	});
	channel.applyPreferred = function applyPreferred() {
		for (const tag of navigator.languages || [navigator.language]) {
			const hit = this.resolve(tag) || this.resolve(tag.split("-")[0]);
			if (hit !== null) {
				document.documentElement.lang = hit;
				return this.apply(hit);
			}
		}
		document.documentElement.lang = fallback;
		return this.apply(fallback);
	};
	return channel;
}
