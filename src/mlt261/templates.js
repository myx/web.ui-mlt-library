// Templates are adopted from the page the server already sent. There is deliberately no
// remote loader: see README, "Why there is no template loader".

/**
 * Named `<template>` elements, adopted from a document.
 * Ids are `<prefix><name>`; the prefix keeps library names out of a consumer's id space.
 */
export class TemplateSet {
	#prefix;
	#map = new Map();

	constructor({ prefix = "mlt-" } = {}) {
		this.#prefix = prefix;
	}

	get prefix() {
		return this.#prefix;
	}

	get size() {
		return this.#map.size;
	}

	get names() {
		return [...this.#map.keys()].sort();
	}

	/**
	 * Register every prefixed `<template>` found under `root`. Returns how many were added.
	 * Call it again with another root to extend the set; later definitions win.
	 */
	adopt(root = document) {
		let added = 0;
		for (const node of root.querySelectorAll("template[id]")) {
			if (!node.id.startsWith(this.#prefix)) {
				continue;
			}
			this.#map.set(node.id.slice(this.#prefix.length), node);
			added += 1;
		}
		return added;
	}

	/** Register one template under an explicit name, bypassing the id convention. */
	define(name, template) {
		if (!(template instanceof HTMLTemplateElement)) {
			throw new TypeError(`mlt: template '${name}' must be an HTMLTemplateElement`);
		}
		this.#map.set(name, template);
		return this;
	}

	has(name) {
		return this.#map.has(name);
	}

	/** Throw unless every named template is present -- a consumer's own start-up check. */
	require(...names) {
		const missing = names.filter((name) => !this.#map.has(name));
		if (missing.length > 0) {
			throw new Error(
				`mlt: missing template(s) ${missing.join(", ")} ` +
				`-- expected <template id="${this.#prefix}${missing[0]}"> in the page`
			);
		}
		return this;
	}

	/** A fresh DocumentFragment for `name`. */
	fragment(name) {
		const template = this.#map.get(name);
		if (template === undefined) {
			throw new Error(
				`mlt: no template '${name}' (adopted: ${this.names.join(", ") || "none"})`
			);
		}
		return document.importNode(template.content, true);
	}

	/** The first element of a fresh clone of `name` -- the common case. */
	get(name) {
		const first = this.fragment(name).firstElementChild;
		if (first === null) {
			throw new Error(`mlt: template '${name}' holds no element`);
		}
		return first;
	}
}
