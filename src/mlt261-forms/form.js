// A form built from its declaration, on a template of the application where there is one. See README.

import { el } from "../mlt261/markup.js";
import { FieldGroup } from "./field-group.js";

export class Form {
	/** The `<form>`, for the application to put on screen. */
	node;

	#group;
	#messageNode = el("form-message", { role: "alert" });
	#commandList;
	#sendValues;
	#askPlan;
	/** What stands before a command that asks first: `{ commandName, reviewNode, wordGroup }`. */
	#openReview = null;
	#changeCount = 0;
	#state = "open";
	#isTouched = false;

	/**
	 * `declaration` is `{ id, title, fields, commands }`, as the service gives it.
	 * `send(commandName, formValues)` does the work and returns a promise. It rejects with an Error that may carry `fields`: a text by field name.
	 * `plan(planName, formValues)` gives what to show before a command that names a plan: an element or a list, or a promise of it.
	 * `values` start the fields, as those of an earlier run. `templates` is a TemplateSet: `form-<id>` in it replaces the layout.
	 * `controls` is `{ byName, byKind }`, and `records(collectionName)` gives the options of a field of the kind `record`.
	 */
	constructor(declaration, { send, plan, values = {}, templates = null, controls = {}, records = () => [] }) {
		this.#sendValues = send;
		this.#askPlan = plan;
		this.#commandList = declaration.commands ?? [{ name: "confirm" }];
		this.#group = new FieldGroup(declaration.fields, { controls, records }, values);
		const commandNodes = this.#commandList.map(({ name, label, isDanger }) =>
			el("button", { type: "submit", value: name, class: [label ? "" : `button-${name}`, isDanger ? "danger" : ""].filter(Boolean).join(" ") || null }, label));
		const freeNodes = new Map([
			...[...this.#group.nodes].map(([fieldName, rowNode]) => [`form-field ${fieldName}`, rowNode]),
			["form-message", this.#messageNode],
			["form-commands", el("form-commands", null, ...commandNodes)]
		]);
		const titleNode = declaration.title ? el("form-title", null, declaration.title) : null;
		this.node = el("form", { novalidate: true, autocomplete: "off", "data-form": declaration.id });
		if (templates?.has(`form-${declaration.id}`)) {
			this.node.append(templates.get(`form-${declaration.id}`));
			for (const placeNode of this.node.querySelectorAll("form-field, form-message, form-commands")) {
				const placeKey = placeNode.matches("form-field") ? `form-field ${placeNode.getAttribute("name")}` : placeNode.localName;
				placeNode.replaceWith(...(freeNodes.has(placeKey) ? [freeNodes.get(placeKey)] : []));
				freeNodes.delete(placeKey);
			}
			const titlePlace = this.node.querySelector("form-title");
			titlePlace?.replaceWith(...(titleNode ? [titleNode] : []));
		} else if (titleNode) {
			this.node.append(titleNode);
		}
		// a field the template does not name follows after it, so a new field is never lost
		this.node.append(...freeNodes.values());
		this.node.addEventListener("input", (inputEvent) => {
			this.#isTouched = true;
			// a plan holds for the values it was made of
			if (!inputEvent.target.closest("form-review")) {
				this.#changeCount += 1;
				this.#closeReview();
			}
		});
		this.node.addEventListener("submit", (submitEvent) => {
			submitEvent.preventDefault();
			this.submit(submitEvent.submitter?.value ?? commandNodes[0].value);
		});
	}

	/** `open`, `busy` while a command is under way, `sent` once one has succeeded. */
	get state() {
		return this.#state;
	}

	/** Whether something is typed that no command has taken yet. A page asks it before it reloads. */
	get isTouched() {
		return this.#isTouched;
	}

	values() {
		return this.#group.values();
	}

	/** Focus the first wrong field, or the first field where none is wrong. */
	focus() {
		const openNodes = [...this.node.querySelectorAll("input:not([readonly], [disabled]), select:not([disabled]), textarea:not([readonly])")]
			.filter((inputNode) => !inputNode.closest("form-row[hidden]"));
		const wrongNode = openNodes.find((inputNode) => inputNode.getAttribute("aria-invalid") === "true")
			?? openNodes.find((inputNode) => inputNode.closest("[aria-invalid=true]"));
		(wrongNode ?? openNodes[0] ?? this.node.querySelector("button[type=submit]"))?.focus();
	}

	/**
	 * Check the fields and run a command. Resolves to `{ isSent, result }`.
	 * A command with a `word` or a `plan` shows them at the first call, and runs at the next one.
	 * Nothing runs while a command is under way or after one has succeeded, so one click too many starts nothing twice.
	 * After a refusal or a broken connection everything typed stays, and the person may send it again.
	 */
	async submit(commandName) {
		if (this.#state !== "open") {
			return { isSent: false };
		}
		this.#messageNode.textContent = "";
		if (!this.#group.check()) {
			this.focus();
			return { isSent: false };
		}
		const commandData = this.#commandList.find((knownCommand) => knownCommand.name === commandName);
		const isReviewed = this.#openReview?.commandName === commandName;
		if (isReviewed && !this.#openReview.wordGroup.check()) {
			this.focus();
			return { isSent: false };
		}
		this.#setState("busy");
		try {
			if (!isReviewed && (commandData?.word || commandData?.plan)) {
				await this.#showReview(commandData);
				return { isSent: false };
			}
			const result = await this.#sendValues(commandName, this.values());
			this.#isTouched = false;
			this.#setState("sent");
			return { isSent: true, result };
		} catch (sendError) {
			this.#setState("open");
			this.#closeReview();
			const otherTexts = this.#group.refuse(sendError.fields ?? {});
			this.#messageNode.textContent = (sendError.fields ? otherTexts : [sendError.detail ?? sendError.message]).join("\n");
			sendError.fields && this.focus();
			return { isSent: false };
		}
	}

	async #showReview({ name: commandName, word: neededWord, plan: planName }) {
		const askedCount = this.#changeCount, planNodes = planName ? await this.#askPlan(planName, this.values()) : null;
		this.#setState("open");
		if (askedCount !== this.#changeCount) {
			return;
		}
		this.#closeReview();
		const wordGroup = new FieldGroup(neededWord ? [{ name: "word", kind: "text", required: true, hint: neededWord, pattern: neededWord.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&") }] : [], { controls: {} });
		const reviewNode = el("form-review", { tabindex: "-1" }, planNodes, ...wordGroup.nodes.values());
		// the Enter key would run the first command of the form
		reviewNode.addEventListener("keydown", (keyEvent) => {
			if (keyEvent.key === "Enter" && keyEvent.target.matches("input")) {
				keyEvent.preventDefault();
				this.submit(commandName);
			}
		});
		this.node.querySelector("form-commands").before(reviewNode);
		this.#openReview = { commandName, reviewNode, wordGroup };
		(reviewNode.querySelector("form-row input") ?? reviewNode).focus();
	}

	#closeReview() {
		this.#openReview?.reviewNode.remove();
		this.#openReview = null;
	}

	#setState(newState) {
		this.#state = newState;
		this.node.dataset.state = newState;
		this.node.setAttribute("aria-busy", String(newState === "busy"));
		// not `disabled`, which would drop the focus from the button just pressed
		for (const commandNode of this.node.querySelectorAll("button[type=submit]")) {
			commandNode.setAttribute("aria-disabled", String(newState !== "open"));
		}
	}
}
