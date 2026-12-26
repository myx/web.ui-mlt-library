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
	"mlt.look.layout": /^(display|grid|row-gap|column-gap|gap|padding|margin|min-|max-|inline-size|block-size|font-size|line-height|order|z-index)/,
	"mlt.look.decor": /^(border-.*(width|style|radius)|box-shadow|background-image|filter|transform|--look-)/,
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
