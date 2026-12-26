// Two authoring paths, deliberately different: `html` for static chrome, el/text for data. See README.

const STATIC_SOURCES = new WeakSet();
const PARSED = new WeakMap();

let policy = null;

/**
 * Trusted Types policy, when the engine has them. Chromium enforces, Safari does not,
 * so a violation is loud on Chromium and silent on Safari -- Chromium is the detector.
 */
export function installTrustedTypes(name = "mlt-chrome") {
	if (policy || typeof self.trustedTypes === "undefined") {
		return policy;
	}
	policy = self.trustedTypes.createPolicy(name, {
		createHTML(source) {
			throw new TypeError("mlt: createHTML is not a public path; use html`` or el()");
		}
	});
	return policy;
}

/**
 * Static-only tagged template for library-authored chrome.
 * Any interpolation throws: that keeps the invariant greppable (`no ${ inside html``).
 */
export function html(strings, ...values) {
	if (values.length > 0) {
		throw new TypeError(
			"mlt: html`` takes no interpolation -- build data-bearing DOM with el()/text() instead"
		);
	}
	if (!Array.isArray(strings) || !Array.isArray(strings.raw)) {
		throw new TypeError("mlt: html`` is a tag function, call it as html`<x></x>`");
	}
	let parsed = PARSED.get(strings);
	if (parsed === undefined) {
		const source = strings.raw[0];
		STATIC_SOURCES.add(strings);
		const template = document.createElement("template");
		template.innerHTML = source;
		parsed = template;
		PARSED.set(strings, parsed);
	}
	return document.importNode(parsed.content, true);
}

/** A Text node. No markup context exists here, so nothing needs escaping. */
export function text(value) {
	return document.createTextNode(value === null || value === undefined ? "" : String(value));
}

/** Replace a node's content with one text node. The only supported way to show data text. */
export function setText(node, value) {
	node.textContent = value === null || value === undefined ? "" : String(value);
	return node;
}

function appendChild(node, child) {
	if (child === null || child === undefined || child === false) {
		return;
	}
	if (Array.isArray(child)) {
		for (const one of child) {
			appendChild(node, one);
		}
		return;
	}
	node.append(child instanceof Node ? child : text(child));
}

const URL_ATTRIBUTES = new Set(["href", "src", "action", "formaction", "poster", "xlink:href"]);
const SAFE_SCHEMES = new Set(["https:", "mailto:", "tel:"]);

/**
 * Reject javascript:/data: before they reach a URL-bearing attribute.
 * Relative values resolve against the document and are kept.
 */
export function safeUrl(value) {
	const raw = String(value === null || value === undefined ? "" : value).trim();
	if (raw === "") {
		return null;
	}
	let parsed;
	try {
		parsed = new URL(raw, document.baseURI);
	} catch {
		return null;
	}
	return SAFE_SCHEMES.has(parsed.protocol) ? parsed.href : null;
}

/**
 * Build an element. Attributes go through setAttribute, children through text nodes --
 * there is no markup context anywhere in this function, by construction.
 */
export function el(tagName, props = null, ...children) {
	const node = document.createElement(tagName);
	if (props) {
		for (const [key, value] of Object.entries(props)) {
			if (value === null || value === undefined || value === false) {
				continue;
			}
			if (key === "class") {
				node.className = String(value);
			} else if (key === "dataset") {
				Object.assign(node.dataset, value);
			} else if (key === "style" && typeof value === "object") {
				for (const [prop, v] of Object.entries(value)) {
					node.style.setProperty(prop, String(v));
				}
			} else if (key.startsWith("on") && typeof value === "function") {
				node.addEventListener(key.slice(2).toLowerCase(), value);
			} else if (URL_ATTRIBUTES.has(key)) {
				const url = safeUrl(value);
				if (url !== null) {
					node.setAttribute(key, url);
				}
			} else if (value === true) {
				node.setAttribute(key, "");
			} else {
				node.setAttribute(key, String(value));
			}
		}
	}
	for (const child of children) {
		appendChild(node, child);
	}
	return node;
}

/** A DocumentFragment holding the given children. */
export function frag(...children) {
	const f = document.createDocumentFragment();
	for (const child of children) {
		appendChild(f, child);
	}
	return f;
}

/** Replace a node's children in one operation. */
export function replaceChildren(node, ...children) {
	node.replaceChildren();
	for (const child of children) {
		appendChild(node, child);
	}
	return node;
}

/** Remove a node from its parent, tolerating a detached or null node. */
export function removeNode(node) {
	node && node.remove();
	return node;
}
