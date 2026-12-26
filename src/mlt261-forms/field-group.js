// The fields that stand together: those of a form, or those of one row in a list of rows. See README.

import { el } from "../mlt261/markup.js";
import { FIELD_KINDS } from "./field-kinds.js";

let lastNumber = 0;

export class FieldGroup {
	/** The element of each visible field, by its name. The form places them. */
	nodes = new Map();

	#fields = new Map();

	/** `formTools` holds `controls` and `records` of the form. `startValues` go before the defaults of the fields. */
	constructor(fieldList, formTools, startValues = {}) {
		for (const fieldData of fieldList) {
			if (this.#fields.has(fieldData.name)) {
				throw new Error(`mlt: two fields have the name '${fieldData.name}'`);
			}
			const startValue = startValues[fieldData.name] ?? fieldData.value ?? null;
			if (fieldData.hidden) {
				this.#fields.set(fieldData.name, { fieldData, startValue });
				continue;
			}
			const createControl = formTools.controls.byName?.[fieldData.name] ?? formTools.controls.byKind?.[fieldData.kind] ?? FIELD_KINDS[fieldData.kind];
			if (createControl === undefined) {
				throw new Error(`mlt: the field '${fieldData.name}' is of an unknown kind '${fieldData.kind}'`);
			}
			const control = createControl(fieldData, formTools);
			control.write(startValue);
			this.#fields.set(fieldData.name, { fieldData, startValue, control, errorNode: this.#buildRow(fieldData, control) });
		}
		this.#showFields();
	}

	/** The element of a field: label, control, hint and error. Returns the element of the error. */
	#buildRow(fieldData, control) {
		lastNumber += 1;
		const fieldId = `mlt-field-${lastNumber}`;
		const labelNode = el("label", { id: `${fieldId}-label`, for: fieldId, class: fieldData.label ? null : `label-${fieldData.name}` }, fieldData.label);
		const errorNode = el("form-error", { id: `${fieldId}-error`, role: "alert" });
		control.node.id = fieldId;
		control.node.setAttribute("aria-labelledby", labelNode.id);
		control.node.setAttribute("aria-describedby", `${fieldId}-hint ${errorNode.id}`);
		if (control.node.matches("input, select, textarea")) {
			fieldData.required && control.node.setAttribute("aria-required", "true");
		} else {
			control.node.setAttribute("role", "group");
		}
		if (fieldData.readOnly) {
			for (const partNode of [control.node, ...control.node.querySelectorAll("*")]) {
				if (partNode.matches("textarea, input:not([type=checkbox], [type=file])")) {
					partNode.readOnly = true;
				} else if (partNode.matches("input, select, button")) {
					partNode.disabled = true;
				}
			}
		}
		const rowNode = el("form-row", { "data-kind": fieldData.kind, class: fieldData.required ? "required" : null }, labelNode, control.node, el("form-hint", { id: `${fieldId}-hint` }, fieldData.hint), errorNode);
		rowNode.addEventListener("input", () => {
			this.#markField(fieldData.name, "");
			this.#showFields();
		});
		this.nodes.set(fieldData.name, rowNode);
		return errorNode;
	}

	/** A field with `when` is shown while the field it names is shown and has one of the values. That field is declared before it. */
	#showFields() {
		for (const fieldEntry of this.#fields.values()) {
			const showRule = fieldEntry.fieldData.when;
			const askedEntry = showRule && this.#fields.get(showRule.field);
			fieldEntry.isShown = !showRule || (askedEntry?.isShown === true && showRule.is.includes(this.#readField(askedEntry)));
			if (fieldEntry.control) {
				this.nodes.get(fieldEntry.fieldData.name).hidden = !fieldEntry.isShown;
			}
		}
	}

	#readField({ fieldData, startValue, control }) {
		return fieldData.hidden || fieldData.readOnly ? startValue : control.read();
	}

	/** `faultCode` is a word of the stylesheet of the language, `faultText` a text of the service. Both empty: the field is right. */
	#markField(fieldName, faultCode, faultText = "") {
		const { control, errorNode } = this.#fields.get(fieldName);
		errorNode.className = faultCode;
		errorNode.textContent = faultText;
		control.node.setAttribute("aria-invalid", String(faultCode !== "" || faultText !== ""));
	}

	/** The values by field name. A field that is not shown has none. */
	values() {
		const groupValues = {};
		for (const [fieldName, fieldEntry] of this.#fields) {
			const fieldValue = fieldEntry.isShown ? this.#readField(fieldEntry) : undefined;
			if (fieldValue !== undefined) {
				groupValues[fieldName] = fieldValue;
			}
		}
		return groupValues;
	}

	/** Mark every wrong field at itself. Returns whether all are right. */
	check() {
		let isRight = true;
		for (const [fieldName, { fieldData, control, isShown }] of this.#fields) {
			if (!isShown || !control || fieldData.readOnly) {
				continue;
			}
			const fieldValue = control.read();
			const isEmpty = fieldValue === null || fieldValue === false || (typeof fieldValue === "string" && fieldValue.trim() === "") || (Array.isArray(fieldValue) && fieldValue.length === 0);
			const faultCode = control.fault?.() || (fieldData.required && isEmpty ? "required" : "");
			this.#markField(fieldName, faultCode);
			isRight = isRight && faultCode === "";
		}
		return isRight;
	}

	/** Show what the service refused, at the fields it names. Returns the texts of the fields that are not on screen. */
	refuse(faultTexts) {
		const otherTexts = [];
		for (const [fieldName, faultText] of Object.entries(faultTexts)) {
			if (this.#fields.get(fieldName)?.isShown && this.nodes.has(fieldName)) {
				this.#markField(fieldName, "", faultText);
			} else {
				otherTexts.push(`${fieldName}: ${faultText}`);
			}
		}
		return otherTexts;
	}
}
