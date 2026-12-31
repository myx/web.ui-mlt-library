// brand-rules.js -- `osascript -l JavaScript brand-rules.js <path of brand.js>`: for each row of BRAND_ROWS, back, front, pane and ink with `-` for none, the rule of what `brandProperties` gives.
ObjC.import("Foundation");

function run([brandPath]) {
	const scriptText = $.NSString.stringWithContentsOfFileEncodingError(brandPath, $.NSUTF8StringEncoding, null).js;
	const brandProperties = new Function(`${scriptText.replace("export function", "function")}\nreturn brandProperties;`)();
	return $.NSProcessInfo.processInfo.environment.objectForKey("BRAND_ROWS").js.split("\n").map((brandRow) => {
		const [colourBack, colourFront, colourPane, colourInk] = brandRow.split(" ").map((colourCode) => colourCode === "-" ? undefined : colourCode);
		return `:root { ${Object.entries(brandProperties({ colourBack, colourFront, colourPane, colourInk })).map(([propertyName, propertyValue]) => `${propertyName}: ${propertyValue}; `).join("")}}`;
	}).join("\n");
}
