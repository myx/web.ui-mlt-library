// Runs in styles.html. A test passes when its function returns, and fails when it throws.

const libraryPath = new URLSearchParams(location.search).get("library") || "../src/mlt261-styles";
const { brandProperties } = await import(`${libraryPath}/brand.js`);

const testReport = document.getElementById("testReport");
let failedCount = 0;

function assertEqual(actualValue, expectedValue, checkedMatter) {
	const [actualText, expectedText] = [JSON.stringify(actualValue), JSON.stringify(expectedValue)];
	if (actualText !== expectedText) {
		throw new Error(`${checkedMatter}: expected ${expectedText}, got ${actualText}`);
	}
}

async function fetchText(fileAddress) {
	const fileResponse = await fetch(fileAddress);
	return fileResponse.ok ? fileResponse.text() : null;
}

/** What each aspect of a style may set. A property has one aspect, so replacing an aspect replaces all of it. */
const ASPECT_PROPERTIES = {
	"mlt.look.element": /^(font-(weight|style)|opacity|letter-spacing|text-decoration)/,
	"mlt.look.layout": /^(display|align-|justify-|grid|row-gap|column-gap|gap|padding|margin|min-|max-|inline-size|block-size|font-size|line-height|order|z-index)/,
	"mlt.look.decor": /^(border-.*(width|style|radius)|outline|box-shadow|background-image|filter|transform|translate|scale|transition|animation|--look-)/,
	"mlt.look.colour": /^(color|background-color|border-.*color|scrollbar-color|font-family|--(ui|tone)-)/
};

/** Every property that a style sets, as `aspect property`, with the aspect empty outside a layer. */
function* setProperties(ruleList, aspectName = "") {
	for (const oneRule of ruleList) {
		for (const propertyName of oneRule.style ?? []) {
			yield [aspectName, propertyName, oneRule.selectorText];
		}
		if (oneRule.cssRules) {
			yield* setProperties(oneRule.cssRules, oneRule instanceof CSSLayerBlockRule ? oneRule.name : aspectName);
		}
	}
}

const styleRows = (await fetchText("../styles/styles.list")).trim().split("\n").map((listLine) => listLine.split(" "));

const SLOW_PAINT = /gradient\(|[\s;{](backdrop-filter|filter|transform|rotate|scale|translate|animation[a-z-]*|transition[a-z-]*):|(box|text)-shadow:(?! (none|inset 0 0 0 ))/;

/** Every rule that moves something, as `selector`, with those a wish for less motion does not reach. */
function* restlessRules(ruleList, isWanted = false) {
	for (const oneRule of ruleList) {
		const isWantedHere = isWanted || oneRule.media?.mediaText === "(prefers-reduced-motion: no-preference)";
		if (!isWantedHere && [...oneRule.style ?? []].some((propertyName) => /^(transform|translate|scale|transition|animation)/.test(propertyName))) {
			yield oneRule.selectorText;
		}
		if (oneRule.cssRules) {
			yield* restlessRules(oneRule.cssRules, isWantedHere);
		}
	}
}

/** The relative luminance of WCAG 2 for `#rgb` or `#rrggbb`. */
const luminanceOf = (hexColour) => (hexColour.length < 7 ? [...hexColour.slice(1)].map((hexDigit) => hexDigit + hexDigit) : hexColour.slice(1).match(/../g))
	.map((hexPair) => parseInt(hexPair, 16) / 255).map((lightPart) => lightPart <= .04045 ? lightPart / 12.92 : ((lightPart + .055) / 1.055) ** 2.4)
	.reduce((lightSum, lightPart, partIndex) => lightSum + lightPart * [.2126, .7152, .0722][partIndex], 0);

const readSheet = async (styleName) => new CSSStyleSheet().replace(await fetchText(`${libraryPath}/mlt-style-${styleName}.css`));

const testCases = {
	async "every style is one file, built from the parts as they stand"() {
		for (const [styleName, ...partFolders] of styleRows) {
			const partTexts = [await fetchText("../styles/source/header.css")];
			for (const partFolder of partFolders) {
				for (const aspectName of ["colour", "decor", "element", "layout"]) {
					partTexts.push(await fetchText(`../styles/source/${partFolder}/${aspectName}.css`) ?? "");
				}
			}
			const styleText = await fetchText(`${libraryPath}/mlt-style-${styleName}.css`);
			assertEqual(styleText === partTexts.join(""), true, `${styleName} is current`);
			assertEqual(/@import|url\(/.test(styleText), false, `${styleName} loads another file`);
		}
	},

	async "an aspect sets its own properties and no others"() {
		for (const [styleName] of styleRows) {
			const styleSheet = new CSSStyleSheet();
			await styleSheet.replace(await fetchText(`${libraryPath}/mlt-style-${styleName}.css`));
			const foundProperties = [...setProperties(styleSheet.cssRules)];
			assertEqual(foundProperties.length > 100, true, `${styleName} was read`);
			assertEqual(foundProperties.filter(([aspectName, propertyName]) => !ASPECT_PROPERTIES[aspectName]?.test(propertyName)).map((foundProperty) => foundProperty.join(" ")), [], `${styleName}, set in a wrong aspect`);
		}
	},

	async "each kind of a box has a ground, a text and a head of its own, readable in every style, whatever the brand is"() {
		const rootStyle = document.documentElement.style, hexOf = (shownColour) => `#${shownColour.match(/\d+/g).slice(0, 3).map((colourPart) => Number(colourPart).toString(16).padStart(2, "0")).join("")}`;
		const contrastOf = (frontColour, backColour) => { const [darkLight, brightLight] = [frontColour, backColour].map(luminanceOf).sort((oneLight, otherLight) => oneLight - otherLight); return (brightLight + .05) / (darkLight + .05); };
		rootStyle.setProperty("--ui-front", "#00f");
		try {
			for (const [styleName] of styleRows) {
				document.adoptedStyleSheets = [await readSheet(styleName)];
				for (const schemeName of ["light", "dark"]) {
					rootStyle.colorScheme = schemeName;
					const foundLooks = ["alert", "error", "danger", "info", "success"].map((kindName) => {
						const boxNode = document.getElementById("testStage").appendChild(document.createElement("modal-screen")), headNode = boxNode.appendChild(document.createElement("modal-head"));
						boxNode.dataset.kind = kindName;
						const [boxColours, headColours] = [boxNode, headNode].map((colouredNode) => { const nodeStyle = getComputedStyle(colouredNode); return [hexOf(nodeStyle.color), hexOf(nodeStyle.backgroundColor)]; });
						boxNode.remove();
						for (const [partName, partColours] of [["box", boxColours], ["head", headColours]]) {
							assertEqual(contrastOf(...partColours) >= 4.5, true, `${styleName} ${schemeName} ${kindName} ${partName} ${partColours}`);
						}
						return [...boxColours, ...headColours].join();
					});
					assertEqual(new Set(foundLooks).size, foundLooks.length, `${styleName} ${schemeName}, one like another`);
				}
			}
		} finally {
			document.adoptedStyleSheets = [];
			rootStyle.removeProperty("--ui-front");
			rootStyle.colorScheme = "";
		}
	},

	async "no style names a pseudo-element inside :is(), where it matches nothing"() {
		for (const [styleName] of styleRows) {
			assertEqual((await fetchText(`${libraryPath}/mlt-style-${styleName}.css`)).match(/:(is|where|not|has)\([^()]*::[^)]*\)/g), null, styleName);
		}
	},

	async "a style moves only where motion is wanted"() {
		for (const [styleName] of styleRows) {
			assertEqual([...restlessRules((await readSheet(styleName)).cssRules)], [], `${styleName}, moves without asking`);
		}
		const movedSelectors = [...restlessRules([...(await readSheet("baseline")).cssRules].flatMap((layerRule) => [...layerRule.cssRules ?? []]).filter((innerRule) => innerRule.media).flatMap((mediaRule) => [...mediaRule.cssRules]))].join();
		for (const movedName of [".tile::before", ".tile::after"]) {
			assertEqual(movedSelectors.includes(movedName), true, `baseline moves ${movedName}`);
		}
		// what every style moves alike stands in the layout sheet
		const layoutSheet = await new CSSStyleSheet().replace(await fetchText("../src/mlt261/mlt.css"));
		const sharedSelectors = [...restlessRules([...layoutSheet.cssRules].flatMap((layerRule) => [...layerRule.cssRules ?? []]).filter((innerRule) => innerRule.media).flatMap((mediaRule) => [...mediaRule.cssRules]))].join();
		for (const movedName of [".tile", "menu-block button", "menu-section", "index-menu > button"]) {
			assertEqual(sharedSelectors.includes(movedName), true, `every style moves ${movedName}`);
		}
	},

	async "a text is readable on its tone, and on the tone of a head"() {
		const toneText = await fetchText("../styles/source/tones/colour.css");
		const tonePairs = [...toneText.matchAll(/--tone-([a-z]+): (#[0-9a-f]+); --tone-\1-ink: (#[0-9a-f]+);/g)];
		const headPairs = [...toneText.matchAll(/--tone-(head-[a-z]+): (#[0-9a-f]+);/g)].map((headMatch) => ["", headMatch[1], headMatch[2], "#111"]);
		assertEqual([tonePairs.length > 10, headPairs.length > 5], [true, true], "the tones were read");
		assertEqual([...tonePairs, ...headPairs].filter(([, , toneFill, toneInk]) => (luminanceOf(toneFill) + .05) / (luminanceOf(toneInk) + .05) < 4.5).map(([, toneName]) => toneName), [], "tones nobody could read");
	},

	async "in every style an entry that cannot be used lies flat, and one that can does not look like it"() {
		const blockNode = document.createElement("menu-block");
		blockNode.innerHTML = `<button aria-disabled="true">Pause</button><button>Stop</button>`;
		document.body.append(blockNode);
		try {
			for (const [styleName] of styleRows) {
				document.adoptedStyleSheets = [await readSheet(styleName)];
				const [refusedLook, usableLook] = [...blockNode.children].map((buttonNode) => { const buttonStyle = getComputedStyle(buttonNode); return [buttonStyle.boxShadow, buttonStyle.borderTopStyle]; });
				assertEqual([refusedLook, usableLook[1] === "dashed"], [["none", "dashed"], false], styleName);
			}
		} finally {
			document.adoptedStyleSheets = [];
			blockNode.remove();
		}
	},

	async "the head of a block stands out from its screen and from its rows"() {
		const blockNode = document.createElement("screen");
		blockNode.style.cssText = "--menu-tone: #00cc99";
		blockNode.innerHTML = "<index-header></index-header><button class='tile'></button><div class='card'><h2>head</h2></div><div class='card'><view-block><h2>head</h2></view-block></div>";
		document.getElementById("testStage").append(blockNode);
		try {
			for (const styleName of ["baseline", "simple"]) {
				document.adoptedStyleSheets = [await readSheet(styleName)];
				for (const headSelector of ["index-header", ".card > h2", "view-block > h2"]) {
					const headLook = getComputedStyle(blockNode.querySelector(headSelector));
					assertEqual([headLook.color, headLook.backgroundColor], ["rgb(17, 17, 17)", "rgb(0, 204, 153)"], `${styleName}, ${headSelector}, the tone of the head of a menu`);
				}
			}
		} finally {
			document.adoptedStyleSheets = [];
			blockNode.remove();
		}
	},

	async "the glow of the chosen list is whole in its strip"() {
		const stripNode = document.createElement("index-menu");
		stripNode.style.cssText = "display: flex; overflow: auto hidden";
		stripNode.innerHTML = "<button aria-pressed='true'>list</button>";
		document.getElementById("testStage").append(stripNode);
		const cutStyles = [];
		try {
			for (const [styleName] of styleRows) {
				document.adoptedStyleSheets = [await readSheet(styleName)];
				// a computed shadow is its colour, then x, y, blur and spread in px
				const glowReach = Math.max(0, ...getComputedStyle(stripNode.firstChild).boxShadow.split(/,(?![^(]*\))/).filter((oneShadow) => !oneShadow.includes("inset")).map((oneShadow) => (oneShadow.match(/-?[\d.]+(?=px)/g) ?? []).slice(2).reduce((reachSum, lengthText) => reachSum + Number(lengthText), 0)));
				const [stripBox, buttonBox] = [stripNode, stripNode.firstChild].map((boxNode) => boxNode.getBoundingClientRect());
				styleName === "baseline" && assertEqual(glowReach > 0, true, "baseline has a glow");
				Math.min(buttonBox.top - stripBox.top, stripBox.bottom - buttonBox.bottom, buttonBox.left - stripBox.left) < glowReach && cutStyles.push(styleName);
			}
			assertEqual(cutStyles, [], "styles that cut the glow");
		} finally {
			document.adoptedStyleSheets = [];
			stripNode.remove();
		}
	},

	async "the input of a search looks as any other input of a dialog"() {
		const bodyNode = document.createElement("modal-body");
		bodyNode.innerHTML = "<form-row><input type='text'></form-row><form-row><form-search><input type='text'></form-search></form-row>";
		document.getElementById("testStage").append(bodyNode);
		const oddStyles = [];
		try {
			for (const [styleName] of styleRows) {
				document.adoptedStyleSheets = [await readSheet(styleName)];
				const [plainLook, searchLook] = [...bodyNode.querySelectorAll("input")].map((inputNode) => { const { color, backgroundColor, borderRadius, borderTopWidth, boxShadow } = getComputedStyle(inputNode); return [color, backgroundColor, borderRadius, borderTopWidth, boxShadow].join(); });
				searchLook === plainLook || oddStyles.push(styleName);
			}
			assertEqual(oddStyles, [], "styles where the two differ");
		} finally {
			document.adoptedStyleSheets = [];
			bodyNode.remove();
		}
	},

	async "a finger leaves no button in the colours of the pointer"() {
		const [restNode, tappedNode] = ["command", "command pointed"].map((className) => Object.assign(document.createElement("button"), { className }));
		document.getElementById("testStage").append(restNode, tappedNode);
		try {
			for (const [styleName] of styleRows) {
				// the class stands for the hover that a finger leaves behind, and the query for a screen with no pointer
				document.adoptedStyleSheets = [await new CSSStyleSheet().replace((await fetchText(`${libraryPath}/mlt-style-${styleName}.css`)).replaceAll("(hover: hover)", "(width < 0px)").replaceAll(":hover", ".pointed").replace(/transition: [^;]+;/g, ""))];
				assertEqual(["color", "backgroundColor", "borderColor"].map((lookName) => getComputedStyle(tappedNode)[lookName]), ["color", "backgroundColor", "borderColor"].map((lookName) => getComputedStyle(restNode)[lookName]), styleName);
			}
		} finally {
			document.adoptedStyleSheets = [];
			restNode.remove();
			tappedNode.remove();
		}
	},

	async "a button under the pointer has its own tone, turned round"() {
		const buttonNode = document.createElement("button");
		buttonNode.className = "command pointed";
		buttonNode.style.cssText = "color-scheme: light; --tint: #eeddff; --tint-ink: #332255";
		document.getElementById("testStage").append(buttonNode);
		try {
			for (const styleName of ["baseline", "simple", "desktop"]) {
				// no test can point, so the class stands for the pointer
				document.adoptedStyleSheets = [await new CSSStyleSheet().replace((await fetchText(`${libraryPath}/mlt-style-${styleName}.css`)).replaceAll(":hover", ".pointed").replace(/transition: [^;]+;/g, ""))];
				const { color, backgroundColor } = getComputedStyle(buttonNode);
				assertEqual([color, backgroundColor], ["rgb(238, 221, 255)", "rgb(51, 34, 85)"], styleName);
			}
		} finally {
			document.adoptedStyleSheets = [];
			buttonNode.remove();
		}
	},

	async "simple has nothing that is slow to paint"() {
		for (const slowRule of ["background-image: linear-gradient(red, blue)", "background: repeating-radial-gradient(red, blue)", "box-shadow: 0 1px 2px red", "box-shadow: inset 0 0 4px red", "text-shadow: 0 1px 2px red", "filter: blur(2px)", "backdrop-filter: blur(2px)", "transform: scale(2)", "rotate: 3deg", "scale: 2", "translate: 1px", "animation: turn 1s", "animation-name: turn", "transition: color 1s", "transition-duration: 1s"]) {
			assertEqual(SLOW_PAINT.test(`.tile { ${slowRule}; }`), true, `${slowRule} is slow`);
		}
		for (const quickRule of ["box-shadow: inset 0 0 0 1px red", "box-shadow: none", "text-shadow: none", "border-width: 1px"]) {
			assertEqual(SLOW_PAINT.test(`.tile { ${quickRule}; }`), false, `${quickRule} is quick`);
		}
		assertEqual((await fetchText(`${libraryPath}/mlt-style-simple.css`)).match(SLOW_PAINT)?.[0], undefined, "slow in simple");
	},

	"a brand names only what was entered, and picks a readable text"() {
		assertEqual(brandProperties({}), {}, "nothing entered");
		assertEqual(brandProperties({ colourPane: "#ffee00" }), { "--ui-pane": "#ffee00", "--ui-pane-ink": "#000000", "--ui-pane-stripe": "#fff129" }, "a bright pane");
		assertEqual(brandProperties({ colourBack: "#ffffff", colourInk: "#fafafa" })["--ui-ink"], "#000000", "a text that nobody could read");
		assertEqual(brandProperties({ colourBack: "#101418" })["color-scheme"], "dark", "a dark background");
		const blueBrand = brandProperties({ colourBack: "#ffffff", colourFront: "#0099dd" });
		assertEqual([blueBrand["--ui-head-ink"], blueBrand["--ui-main-ink"], blueBrand["--ui-front-ink"], blueBrand["--ui-title"]], ["#ffffff", "#ffffff", "#ffffff", "#0099dd"], "large bold texts keep the brand");
		assertEqual(brandProperties({ colourFront: "#ffee00" })["--ui-head-ink"], "#000000", "a bright front");
		assertEqual(brandProperties({ colourInk: "#224466" })["--ui-ink"], "light-dark(#224466, #ffffff)", "a text with no background entered");
	}
};

for (const [caseName, caseBody] of Object.entries(testCases)) {
	const reportLine = document.createElement("li");
	try {
		await caseBody();
		reportLine.textContent = `PASS ${caseName}`;
	} catch (caughtError) {
		failedCount += 1;
		reportLine.textContent = `FAIL ${caseName}: ${caughtError?.message ?? caughtError}`;
	}
	testReport.append(reportLine);
}
document.title = `${failedCount ? "FAIL" : "PASS"} mlt261-styles tests`;
document.documentElement.dataset.testResult = failedCount ? "fail" : "pass";
