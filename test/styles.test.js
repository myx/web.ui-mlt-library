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
	"mlt.look.layout": /^(display|align-|justify-|grid|row-gap|column-gap|gap|padding|margin|min-|max-|inline-size|block-size|font-size|line-height|order|z-index|scrollbar-width)/,
	"mlt.look.decor": /^(border-.*(width|style|radius)|outline|box-shadow|background-image|filter|transform|translate|scale|transition|animation|--look-)/,
	"mlt.look.colour": /^(color|background-color|border-.*color|stroke$|scrollbar-color|font-family|--(ui|tone)-)/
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

/** Every rule that moves something, as `selector`, with those a wish for less motion does not reach. A shape that hangs on no state stands still. */
function* restlessRules(ruleList, isWanted = false) {
	for (const oneRule of ruleList) {
		const isWantedHere = isWanted || oneRule.media?.mediaText === "(prefers-reduced-motion: no-preference)";
		if (!isWantedHere && [...oneRule.style ?? []].some((propertyName) => /^(transition|animation)/.test(propertyName) || /^(transform|translate|scale)/.test(propertyName) && /:(hover|active|focus)|\[/.test(oneRule.selectorText))) {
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

const mixRows = (rowList, colourVector) => rowList.map((rowNumbers) => rowNumbers.reduce((rowSum, rowNumber, placeIndex) => rowSum + rowNumber * colourVector[placeIndex], 0));

/** The least distance in OKLab, and what an eye makes of linear red, green and blue: all colours, protanopia, deuteranopia (Machado, Oliveira, Fernandes). */
const EYE_KINDS = [
	["every eye", 15, [[1, 0, 0], [0, 1, 0], [0, 0, 1]]],
	["protanopia", 8, [[.152286, 1.052583, -.204868], [.114503, .786281, .099216], [-.003882, -.048116, 1.051998]]],
	["deuteranopia", 8, [[.367322, .860646, -.227968], [.280085, .672501, .047413], [-.01182, .04294, .968881]]]
];

/** A colour as an eye of that kind sees it, in OKLab. */
const seenColour = (shownColour, eyeRows) => mixRows([[.2104542553, .793617785, -.0040720468], [1.9779984951, -2.428592205, .4505937099], [.0259040371, .7827717662, -.808675766]],
	mixRows([[.4122214708, .5363325363, .0514459929], [.2119034982, .6806995451, .1073969566], [.0883024619, .2817188376, .6299787005]],
		mixRows(eyeRows, colourParts(shownColour).map((colourPart) => colourPart / 255).map((lightPart) => lightPart <= .04045 ? lightPart / 12.92 : ((lightPart + .055) / 1.055) ** 2.4)).map((lightPart) => Math.min(1, Math.max(0, lightPart)))).map(Math.cbrt));

/** The neighbours that an eye of that kind cannot tell apart, by their keys. */
function alikePairs(markNodes, eyeRows, leastDistance) {
	const seenColours = markNodes.map((markNode) => seenColour(getComputedStyle(markNode).backgroundColor, eyeRows));
	return seenColours.slice(1).flatMap((laterColour, markIndex) => 100 * Math.hypot(...laterColour.map((labPart, partIndex) => labPart - seenColours[markIndex][partIndex])) < leastDistance ? [`${markNodes[markIndex].dataset.series} and ${markNodes[markIndex + 1].dataset.series}`] : []);
}

const readSheet = async (styleName) => new CSSStyleSheet().replace(await fetchText(`${libraryPath}/mlt-style-${styleName}.css`));

/** Draws `stageMarkup` in every style and scheme with the layout and the words, and gives each to `checkLook`. */
const hexOf = (shownColour) => `#${shownColour.match(/\d+/g).slice(0, 3).map((colourPart) => Number(colourPart).toString(16).padStart(2, "0")).join("")}`;
const contrastOf = (frontColour, backColour) => { const [darkLight, brightLight] = [frontColour, backColour].map(luminanceOf).sort((oneLight, otherLight) => oneLight - otherLight); return (brightLight + .05) / (darkLight + .05); };

async function eachLook(stageMarkup, checkLook) {
	const lookStage = document.getElementById("testStage"), rootStyle = document.documentElement.style, sharedSheets = await Promise.all(["mlt.css", "mlt-lang-en.css"].map(async (sheetName) => new CSSStyleSheet().replace(await fetchText(`../src/mlt261/${sheetName}`))));
	lookStage.innerHTML = stageMarkup;
	try {
		for (const [styleName] of styleRows) {
			document.adoptedStyleSheets = [...sharedSheets, await readSheet(styleName)];
			for (const schemeName of ["light", "dark"]) {
				rootStyle.colorScheme = schemeName;
				checkLook(lookStage, styleName, `${styleName} ${schemeName}`);
			}
		}
	} finally {
		document.adoptedStyleSheets = [];
		rootStyle.colorScheme = "";
		lookStage.replaceChildren();
	}
}

/** The parts of a computed colour. */
const colourParts = (shownColour) => shownColour.match(/[\d.]+/g).slice(0, 3).map(Number);

const testCases = {
	"the screen before the script runs is all in greys, with a word and a picture": () => eachLook("<plane style='position: relative; display: block; height: 300px'><screen class='loading'><screen-head></screen-head><screen-body><view-image data-i='connect'></view-image><view-text class='loading'></view-text></screen-body></screen></plane>", (lookStage, styleName, lookName) => {
		for (const greyNode of lookStage.querySelectorAll("screen, screen-head")) {
			const { backgroundColor, color } = getComputedStyle(greyNode);
			assertEqual([backgroundColor, color].map((shownColour) => Math.max(...colourParts(shownColour)) - Math.min(...colourParts(shownColour))), [0, 0], `${lookName}, ${greyNode.localName}`);
		}
		assertEqual(getComputedStyle(lookStage.querySelector("view-text"), "::after").content, '"Loading…"', `${lookName}, the word`);
	}),

	"a row to read stands as one that is pressed: the same width and place of the state, with no arrow and no hand, in every style": () => eachLook("<index-list><button type='button' class='tile' data-i='lamp'><b>Hall</b><span>on</span><i class='state' data-state='lit'>Lit</i></button><div class='tile' data-i='lamp'><b>Hall</b><span>on</span><i class='state' data-state='lit'>Lit</i></div></index-list>", (lookStage, styleName, lookName) => {
		const [pressedPlaces, readPlaces] = [...lookStage.querySelectorAll(".tile")].map((rowNode) => { const rowBox = rowNode.getBoundingClientRect(); return [rowBox.width, rowBox.height, ...[...rowNode.children].flatMap((partNode) => { const partBox = partNode.getBoundingClientRect(); return [partBox.left - rowBox.left, partBox.top - rowBox.top]; })].map(Math.round); });
		assertEqual(readPlaces, pressedPlaces, lookName);
		const readNode = lookStage.querySelector("div.tile");
		assertEqual([getComputedStyle(readNode, "::after").visibility, getComputedStyle(readNode).cursor], ["hidden", "auto"], `${lookName}, the arrow and the hand`);
	}),
	"the title, the choices and the gauge of a menu begin alike: pictures under pictures, words under words": () => eachLook("<menu-section><menu-block><menu-heading data-icon='palette'>Look</menu-heading><button role='radio' aria-checked='true'><menu-label>Soft</menu-label></button><button role='radio' aria-checked='false'><menu-label>Plain</menu-label></button><label class='menu-gauge' data-icon='letters'><menu-label>Size</menu-label><menu-value>100%</menu-value><input type='range'></label></menu-block><menu-block class='choice-cards'><button role='radio' aria-checked='false'><menu-picture data-icon='language'></menu-picture><menu-label>English</menu-label></button></menu-block></menu-section>", (lookStage, styleName, lookName) => {
		const wordRange = document.createRange(), sizeOf = (partStyle, ...partNames) => partNames.reduce((sizeSum, partName) => sizeSum + (parseFloat(partStyle[partName]) || 0), 0);
		const rowPlaces = [...lookStage.querySelectorAll("menu-heading, menu-block:not(.choice-cards) > [role=radio], .menu-gauge")].map((rowNode) => {
			const rowStyle = getComputedStyle(rowNode), pictureStyle = getComputedStyle(rowNode, "::before");
			const pictureSize = sizeOf(pictureStyle, "width", ...pictureStyle.boxSizing === "border-box" ? [] : ["paddingLeft", "paddingRight", "borderLeftWidth", "borderRightWidth"]);
			wordRange.selectNodeContents(rowNode.querySelector("menu-label") ?? rowNode);
			return [rowNode.getBoundingClientRect().left + sizeOf(rowStyle, "borderLeftWidth", "paddingLeft") + sizeOf(pictureStyle, "marginLeft") + pictureSize / 2, wordRange.getBoundingClientRect().left];
		});
		const widestStep = (placeIndex) => Math.max(...rowPlaces.map((rowPlace) => rowPlace[placeIndex])) - Math.min(...rowPlaces.map((rowPlace) => rowPlace[placeIndex]));
		assertEqual([0, 1].map((placeIndex) => widestStep(placeIndex) < .5 || widestStep(placeIndex)), [true, true], `${lookName}: the middles of the pictures, and the starts of the words`);
		const cardStep = Math.abs(lookStage.querySelector(".choice-cards menu-label").getBoundingClientRect().left - rowPlaces[0][1]);
		assertEqual(cardStep < 1.5 || cardStep, true, `${lookName}: the word of a card starts under those of a box`);
	}),

	"in baseline the rings and the pictures of the choices are black, as on the floor": () => eachLook("<menu-section><menu-block><menu-heading data-icon='palette'>Look</menu-heading><button role='radio' aria-checked='false'>Soft</button><button role='radio' aria-checked='true'>Plain</button></menu-block><menu-block><div class='menu-gauge' data-icon='letters'>Size</div></menu-block><menu-block class='choice-cards'><button role='radio' aria-checked='false'><menu-picture data-icon='language'></menu-picture>English</button></menu-block></menu-section>", (lookStage, styleName, lookName) => {
		if (styleName === "baseline") {
			const inkColours = [...lookStage.querySelectorAll("menu-heading, [role=radio], .menu-gauge, menu-picture")].map((partNode) => getComputedStyle(partNode, "::before").color);
			assertEqual([...new Set(inkColours)], [lookName.includes("dark") ? "rgb(241, 242, 247)" : "rgb(0, 0, 0)"], `${lookName}, ${inkColours.length} parts`);
		}
	}),

	"choices under one title are one box with low rows, and a choice with a picture has its ring at the end, in every style": () => eachLook("<menu-section style='display: block; width: 300px'><menu-block><menu-heading data-icon='palette'>Look</menu-heading><button role='radio' aria-checked='false'><menu-label>Soft</menu-label><menu-sample data-look='soft'></menu-sample></button><button role='radio' aria-checked='false'><menu-label>Plain</menu-label></button><button role='radio' aria-checked='true'><menu-label>Bare</menu-label></button></menu-block><menu-block class='choice-cards'><button role='radio' aria-checked='false'><menu-picture data-icon='language'></menu-picture><menu-label>English</menu-label></button></menu-block></menu-section>", (lookStage, styleName, lookName) => {
		const [firstRow, secondRow, , cardRow] = [...lookStage.querySelectorAll("[role=radio]")], rowPlaces = [firstRow, secondRow].map((rowNode) => rowNode.getBoundingClientRect()), letterSize = parseFloat(getComputedStyle(firstRow).fontSize);
		assertEqual([rowPlaces[1].top - rowPlaces[0].bottom, rowPlaces[0].height <= 2 * letterSize || rowPlaces[0].height, getComputedStyle(firstRow).backgroundColor, getComputedStyle(firstRow).boxShadow], [0, true, "rgba(0, 0, 0, 0)", "none"], `${lookName}, a row`);
		const { color: boxInk, backgroundColor: boxGround } = getComputedStyle(firstRow.parentNode), { color: cardInk, backgroundColor: cardGround } = getComputedStyle(cardRow);
		// baseline alone gives each kind of block a colour of its own
		styleName !== "baseline" && assertEqual([boxInk, boxGround], [cardInk, cardGround], `${lookName}, the ink and the ground of the box`);
		assertEqual(getComputedStyle(firstRow.parentNode.firstElementChild).fontWeight, "600", `${lookName}, the title of the box`);
		assertEqual(Math.abs(firstRow.getBoundingClientRect().left - cardRow.getBoundingClientRect().left) < 1.5, true, `${lookName}, the box is as wide as a card`);
		assertEqual(parseFloat(getComputedStyle(cardRow, "::before").marginLeft) > 5 * letterSize, true, `${lookName}, the ring at the end`);
	}),

	"the reason of an entry begins under its word, in every style": () => eachLook("<menu-section style='display: block; width: 300px'><menu-block><button data-icon='stop' aria-disabled='true'><menu-label>Stop</menu-label><menu-refusal>Others use it</menu-refusal></button><button aria-disabled='true'><menu-label>Go</menu-label><menu-refusal>Nothing to do</menu-refusal></button></menu-block></menu-section>", (lookStage, styleName, lookName) => {
		const wordRange = document.createRange(), startOf = (partNode) => { wordRange.selectNodeContents(partNode); return wordRange.getBoundingClientRect().left; };
		const wordSteps = [...lookStage.querySelectorAll("button")].map((rowNode) => Math.abs(startOf(rowNode.querySelector("menu-refusal")) - startOf(rowNode.querySelector("menu-label"))));
		assertEqual(wordSteps.map((wordStep) => wordStep < 1 || wordStep), [true, true], lookName);
	}),

	"the word of a heading stands over the words of the entries under it, in every style": () => eachLook("<menu-section style='display: block; width: 300px'><menu-block><menu-heading data-icon='open'><span>Tools</span></menu-heading><button data-icon='stop'><span>Stop</span></button></menu-block></menu-section>", (lookStage, styleName, lookName) => {
		const [headingStart, entryStart] = [...lookStage.querySelectorAll("span")].map((wordNode) => wordNode.getBoundingClientRect().left);
		assertEqual(Math.abs(headingStart - entryStart) < 1.5 || headingStart - entryStart, true, lookName);
		const headingNode = lookStage.querySelector("menu-heading");
		assertEqual(getComputedStyle(headingNode, "::before").color, getComputedStyle(headingNode).color, `${lookName}, the picture has the colour of its word`);
	}),

	"a heading of a menu breaks a long word": () => eachLook(`<menu-section style='display: block; width: 240px'><menu-block><menu-heading>${"long".repeat(30)}</menu-heading></menu-block></menu-section>`, (lookStage, styleName, lookName) => {
		const headingNode = lookStage.querySelector("menu-heading");
		assertEqual(headingNode.scrollWidth <= headingNode.clientWidth, true, lookName);
	}),

	"the ring of a choice is as high as its letters, with a dot in it when chosen, in every style": () => eachLook("<menu-section><menu-block><button role='radio' aria-checked='true'>Plain</button></menu-block></menu-section>", (lookStage, styleName, lookName) => {
		const choiceNode = lookStage.querySelector("[role=radio]"), ringStyle = getComputedStyle(choiceNode, "::before");
		assertEqual([parseFloat(ringStyle.inlineSize) >= parseFloat(getComputedStyle(choiceNode).fontSize), parseFloat(ringStyle.paddingTop) > 1], [true, true], `${lookName}, ${ringStyle.inlineSize}`);
	}),

	"the chosen row of a menu has a ground of its own over its whole width, in every style": () => eachLook("<menu-section><menu-block><button role='radio' aria-checked='false'>Soft</button><button role='radio' aria-checked='true'>Plain</button></menu-block><menu-block class='choice-cards'><button role='radio' aria-checked='false'>English</button><button role='radio' aria-checked='true'>Deutsch</button></menu-block></menu-section>", (lookStage, styleName, lookName) => {
		const rowGrounds = [...lookStage.querySelectorAll("[role=radio]")].map((rowNode) => getComputedStyle(rowNode).backgroundColor);
		assertEqual([rowGrounds[0] !== rowGrounds[1], rowGrounds[2] !== rowGrounds[3]], [true, true], `${lookName}, ${rowGrounds.join(" ")}`);
	}),

	"a choice in a menu has letters of the menu's size, and groups stand clearly apart, in every style": () => eachLook("<menu-section><menu-block class='choice-cards'><button role='radio'>English</button><button role='radio'>Deutsch</button></menu-block><menu-block class='choice-cards'><button role='radio'>Browser</button></menu-block><menu-block><button role='radio'>Soft</button></menu-block></menu-section>", (lookStage, styleName, lookName) => {
		const rowPlaces = [...lookStage.querySelectorAll("button")].map((rowNode) => rowNode.getBoundingClientRect());
		assertEqual([...lookStage.querySelectorAll("button")].map((rowNode) => getComputedStyle(rowNode).fontSize === getComputedStyle(rowNode.closest("menu-section")).fontSize), [true, true, true, true], `${lookName}, the letters`);
		assertEqual(rowPlaces[2].top - rowPlaces[1].bottom >= 2.5 * (rowPlaces[1].top - rowPlaces[0].bottom), true, `${lookName}, ${rowPlaces[2].top - rowPlaces[1].bottom} between groups, ${rowPlaces[1].top - rowPlaces[0].bottom} inside`);
	}),

	"a page of cards is one column in the middle, each card with room inside and an edge, and an empty page takes no place": () => eachLook("<div style='inline-size: 1200px; font-size: 16px'><page-cards><div class='card'><p>One</p><p>Two</p></div><div class='card'><p>Three</p></div></page-cards><page-cards></page-cards></div>", (lookStage, styleName, lookName) => {
		const [cardPage, emptyPage] = lookStage.querySelectorAll("page-cards"), [firstCard, secondCard] = [...cardPage.children].map((cardNode) => cardNode.getBoundingClientRect());
		const pagePlace = cardPage.getBoundingClientRect(), stagePlace = cardPage.parentNode.getBoundingClientRect(), textPlaces = [...cardPage.querySelectorAll("p")].map((textNode) => textNode.getBoundingClientRect());
		assertEqual([pagePlace.width < 1100, Math.abs((pagePlace.left - stagePlace.left) - (stagePlace.right - pagePlace.right)) < 1, getComputedStyle(emptyPage).display], [true, true, "none"], `${lookName}: the column`);
		assertEqual([secondCard.top - firstCard.bottom > 5, firstCard.width === secondCard.width], [true, true], `${lookName}: the cards under each other`);
		assertEqual([textPlaces[0].left - firstCard.left > 8, textPlaces[0].top - firstCard.top > 5, textPlaces[1].top - textPlaces[0].bottom > 3], [true, true, true], `${lookName}: the room inside`);
		assertEqual(getComputedStyle(cardPage.firstChild).borderTopStyle, "solid", `${lookName}: the edge`);
	}),

	"commands in words in the head of a list stand apart with an edge, and go under the name where there is no room": () => eachLook("<div style='font-size: 16px'><index-list><index-header><span>Work times of the hall, of the kitchen and of all the rooms on the second floor of the house</span><button class='worded'>Set the hours</button><button class='worded'>Overtime of all</button></index-header></index-list></div>", (lookStage, styleName, lookName) => {
		const headNode = lookStage.querySelector("index-header"), nameNode = headNode.querySelector("span"), buttonNodes = [...headNode.querySelectorAll("button")];
		const placesAt = (stageWidth) => {
			headNode.closest("div").style.inlineSize = stageWidth;
			return [headNode, nameNode, ...buttonNodes].map((partNode) => partNode.getBoundingClientRect());
		};
		const [wideHead, wideName, firstButton, secondButton] = placesAt("700px");
		assertEqual([firstButton.left >= wideName.right, secondButton.left - firstButton.right >= 4, wideHead.right - secondButton.right < 20, Math.abs(firstButton.top - secondButton.top) < 1], [true, true, true, true], `${lookName}: one row, at its end`);
		assertEqual(buttonNodes.map((commandNode) => [getComputedStyle(commandNode).borderTopStyle, parseFloat(getComputedStyle(commandNode).paddingInlineStart) > 4, getComputedStyle(commandNode).opacity, getComputedStyle(commandNode, "::after").fontSize !== "0px"]), [["solid", true, "1", true], ["solid", true, "1", true]], `${lookName}: a button with an edge, never faint, with its word`);
		assertEqual(firstButton.height >= 2.4 * parseFloat(getComputedStyle(headNode).fontSize) - .5, true, `${lookName}: as high as a button in the head of a page`);
		const [narrowHead, narrowName, ...narrowButtons] = placesAt("220px");
		assertEqual([narrowName.width > 100, narrowButtons[0].top >= narrowName.bottom - 1, ...narrowButtons.flatMap((buttonPlace) => [Math.max(0, Math.round(buttonPlace.right - narrowHead.right)), Math.max(0, Math.round(buttonPlace.bottom - narrowHead.bottom))])], [true, true, 0, 0, 0, 0], `${lookName}: under the name, inside the head`);
		assertEqual(narrowHead.right - narrowButtons.at(-1).right < 20, true, `${lookName}: the last one at the end of its row`);
	}),

	"the count of an item is a mark on a ground of its own, and its number is easy to read": () => eachLook("<div class='tile'><b>Lamps</b><i class='count'>3</i></div><pane-block><b>Lamps</b><i class='count'>3</i></pane-block>", (lookStage, styleName, lookName) => {
		for (const countNode of lookStage.querySelectorAll(".count")) {
			const { color: inkColour, backgroundColor: groundColour } = getComputedStyle(countNode);
			assertEqual([groundColour === "rgba(0, 0, 0, 0)", contrastOf(colourParts(inkColour), colourParts(groundColour)) >= 4.5], [false, true], `${lookName}: ${countNode.parentNode.localName}`);
		}
	}),

	"the head of a menu is hardly higher than its rows": () => eachLook("<menu-section><menu-head><button data-menu-toggle='lamps' data-icon='menu'><menu-label>Lamps</menu-label><menu-arrow></menu-arrow></button><button class='button-clear' data-i='clear'></button></menu-head></menu-section>", (lookStage, styleName, lookName) => {
		const headNode = lookStage.querySelector("menu-head"), headLetters = headNode.offsetHeight / parseFloat(getComputedStyle(headNode).fontSize);
		assertEqual(headLetters <= (styleName === "desktop" ? 3.1 : 2.4), true, `${lookName}, ${headLetters} letters high`);
	}),

	"the value of an entry stands at the end of its row, before an arrow, and under its word where there is no room": () => eachLook("<menu-section style='display: block; width: 300px'><menu-block><button data-icon='open'><menu-label>Inbox</menu-label><menu-value>4</menu-value></button><button><menu-label>Zone</menu-label><menu-value>Riga</menu-value><menu-arrow></menu-arrow></button><button><menu-label>A name of a setting as long as its whole row</menu-label><menu-value>Europe/Riga</menu-value></button></menu-block></menu-section>", (lookStage, styleName, lookName) => {
		const [plainEnd, arrowEnd] = [...lookStage.querySelectorAll("button")].map((rowNode) => {
			const rowStyle = getComputedStyle(rowNode), endNode = rowNode.querySelector("menu-arrow");
			const endPlace = endNode ? endNode.getBoundingClientRect().left - parseFloat(rowStyle.columnGap) : rowNode.getBoundingClientRect().right - parseFloat(rowStyle.paddingInlineEnd) - parseFloat(rowStyle.borderInlineEndWidth);
			return endPlace - rowNode.querySelector("menu-value").getBoundingClientRect().right;
		});
		// the corner of a turned arrow stands a little out of its box
		assertEqual([Math.abs(plainEnd) < 1, Math.abs(arrowEnd) < 4], [true, true], `${lookName}, ${plainEnd} and ${arrowEnd} from the end`);
		const [wordPlace, valuePlace] = [...lookStage.querySelectorAll("button:last-child > *")].map((partNode) => partNode.getBoundingClientRect());
		assertEqual([valuePlace.top >= wordPlace.bottom, Math.abs(valuePlace.left - wordPlace.left) < 1], [true, true], `${lookName}, under its word`);
	}),

	"the sample of a look has the colours of its style": () => eachLook("<menu-sample data-look='baseline'></menu-sample><menu-sample data-look='soft'></menu-sample><menu-sample data-look='simple'></menu-sample><menu-sample data-look='boring'></menu-sample><menu-sample data-look='desktop'></menu-sample><p style='color: var(--ui-head); background-color: var(--ui-pane)'></p><button class='command'>Open</button>", (lookStage, styleName, lookName) => {
		const sampleNode = lookStage.querySelector(`[data-look=${styleName}]`), sampleStyle = getComputedStyle(sampleNode), pageStyle = getComputedStyle(lookStage.querySelector("p"));
		assertEqual([sampleStyle.borderTopColor, sampleStyle.backgroundColor, getComputedStyle(sampleNode, "::before").backgroundColor, sampleNode.offsetWidth > 10], [pageStyle.color, pageStyle.backgroundColor, getComputedStyle(lookStage.querySelector(".command")).backgroundColor, true], lookName);
	}),

	"a thing with no name has a faded word in its place, in every style": () => eachLook("<index-list><button class='tile'><b></b></button><button class='tile'><b>Hall</b></button></index-list><pane-block><b></b></pane-block>", (lookStage, styleName, lookName) => {
		const [emptyName, fullName, paneName] = [...lookStage.querySelectorAll("b")].map((nameNode) => getComputedStyle(nameNode, "::after"));
		assertEqual([emptyName.content, fullName.content, paneName.content], ['"No name"', "none", '"No name"'], lookName);
		assertEqual([Number(emptyName.opacity) < 1, Number(paneName.opacity) < 1], [true, true], `${lookName}, faded`);
	}),

	"the page of another address has a frame, and a picture until it is there": () => eachLook("<div style='width: 300px; height: 200px; display: flex'><view-frame aria-busy='true' data-i='connect'><iframe></iframe></view-frame></div>", (lookStage, styleName, lookName) => {
		const frameNode = lookStage.querySelector("view-frame"), [outerBox, innerBox] = [frameNode, frameNode.firstElementChild].map((boxNode) => boxNode.getBoundingClientRect());
		assertEqual([outerBox.width, outerBox.height, innerBox.width > 280, innerBox.height > 180, getComputedStyle(frameNode.firstElementChild).borderTopWidth], [300, 200, true, true, "0px"], `${lookName}, fills its place`);
		assertEqual([innerBox.top > outerBox.top, getComputedStyle(frameNode).borderTopStyle], [styleName === "baseline", styleName === "baseline" ? "solid" : "none"], `${lookName}, the frame`);
		const { position, width, fontSize } = getComputedStyle(frameNode, "::before");
		assertEqual([position, parseFloat(width) >= 4 * parseFloat(fontSize)], ["absolute", true], `${lookName}, the picture`);
		frameNode.removeAttribute("aria-busy");
		assertEqual(getComputedStyle(frameNode, "::before").display, "none", `${lookName}, once it is there`);
		frameNode.setAttribute("aria-busy", "true");
	}),

	"a box of one line is as high with an arrow as without one, and not higher than one of two lines, in every style": () => eachLook("<plane style='width: 1000px'><tree-list><tree-row aria-expanded='false'><button class='tile' data-i='info'><b>Hall</b><menu-arrow></menu-arrow></button></tree-row><tree-row><button class='tile' data-i='info'><b>Lamp</b></button></tree-row><tree-row><button class='tile' data-i='info'><b>Door</b><span>In the hall</span></button></tree-row></tree-list></plane>", (lookStage, styleName, lookName) => {
		const [branchHeight, plainHeight, linedHeight] = [...lookStage.querySelectorAll(".tile")].map((tileNode) => tileNode.offsetHeight);
		assertEqual([branchHeight === plainHeight, plainHeight <= linedHeight], [true, true], `${lookName}, ${branchHeight} ${plainHeight} ${linedHeight} px`);
		const [arrowTile, plainTile] = lookStage.querySelectorAll(".tile"), nameNode = plainTile.querySelector("b");
		assertEqual([getComputedStyle(plainTile, "::before"), getComputedStyle(plainTile, "::after"), getComputedStyle(arrowTile.querySelector("menu-arrow"))].map(({ gridRowEnd }) => gridRowEnd === getComputedStyle(nameNode).gridRowEnd), [true, true, true], `${lookName}, the picture and the arrows stand in the rows of the name`);
	}),

	"the state and the count of a box stand apart, in every style": () => eachLook("<plane style='width: 1000px'><index-list><button class='tile' data-i='info'><b>Hall</b><span>In the hall</span><i class='state'>running</i><i class='count'>12</i></button></index-list></plane>", (lookStage, styleName, lookName) => {
		const [nameBox, stateBox, countBox] = ["b", ".state", ".count"].map((partSelector) => lookStage.querySelector(partSelector).getBoundingClientRect());
		assertEqual([stateBox.right <= countBox.left || stateBox.bottom <= countBox.top, nameBox.right <= stateBox.left], [true, true], lookName);
	}),

	"a state that the language has no words for is named by itself, and steps tell what is done from what failed, in every style": () => eachLook("<i class='state' data-state='odd'></i><ol class='steps'><li class='done' data-i='check'><b>Read</b></li><li class='failed' data-i='warn'><b>Check</b></li><li class='to-do' data-i='to-do'><b>Send</b></li></ol>", (lookStage, styleName, lookName) => {
		const pictureColour = (stepSelector) => getComputedStyle(lookStage.querySelector(stepSelector), "::before").backgroundColor;
		assertEqual([lookStage.querySelector(".state").offsetWidth > 20, new Set([".done", ".failed", ".to-do"].map(pictureColour)).size], [true, 3], lookName);
	}),

	"in a step that failed the part that went well is not red, and a name that is left out is struck through, in every style": () => eachLook("<ol class='steps'><li class='failed'><b>Copy</b><ul class='steps step-parts'><li class='done'><b>north</b></li><li class='failed'><b>south</b></li><li class='skipped'><b>west</b></li></ul></li></ol>", (lookStage, styleName, lookName) => {
		const [stepColour, northColour, southColour] = ["b", ".done > b", ".step-parts > .failed > b"].map((nameSelector) => getComputedStyle(lookStage.querySelector(nameSelector)).color);
		assertEqual([southColour === stepColour, northColour === stepColour, ...["skipped", "done"].map((stateName) => getComputedStyle(lookStage.querySelector(`.${stateName} > b`)).textDecorationLine)], [true, false, "line-through", "none"], lookName);
	}),

	"how recently somebody was there has a colour: now, a while ago, long ago, and darker for one who is away, readable in every style": () => eachLook(["running", "online", "waiting", "recently", "odd", "long-ago", "away"].map((stateName) => `<i class='state' data-state='${stateName}'></i>`).join(""), (lookStage, styleName, lookName) => {
		const [runningLook, onlineLook, waitingLook, recentLook, unknownLook, longLook, awayLook] = [...lookStage.children].map((stateNode) => { const { color: textColour, backgroundColor: groundColour } = getComputedStyle(stateNode); return [hexOf(textColour), hexOf(groundColour)]; });
		assertEqual([onlineLook, recentLook, longLook], [runningLook, waitingLook, unknownLook], `${lookName}: as the states that are there`);
		assertEqual([luminanceOf(awayLook[1]) < luminanceOf(longLook[1]), contrastOf(...awayLook) >= 4.5], [true, true], `${lookName}: away, ${awayLook}`);
	}),

	"a figure that is not known or old is paler than one of now, and still readable, in every style": () => eachLook("<screen><view-block data-kind='figures'><dl><div><dt>Runs</dt><dd>0</dd></div><div class='not-known'><dt>Runs</dt><dd>–</dd></div><div class='old'><dt>Runs</dt><dd>4</dd></div></dl></view-block></screen>", (lookStage, styleName, lookName) => {
		const [nowColour, ...paleColours] = [...lookStage.querySelectorAll("dd")].map((valueNode) => getComputedStyle(valueNode).color);
		assertEqual(paleColours.map((paleColour) => paleColour === nowColour), [false, false], `${lookName}: paler`);
		const paperColour = hexOf(getComputedStyle(lookStage.firstElementChild).backgroundColor);
		assertEqual(paleColours.map((paleColour) => contrastOf(hexOf(paleColour), paperColour) >= 3), [true, true], `${lookName}: readable, ${paleColours} on ${paperColour}`);
	}),

	"in the bar of a block a dangerous button has its colour, readable, and a refused one a dashed edge, in every style": () => eachLook("<screen><block-items><button data-i='run'>Show</button><button data-i='run' class='danger'>Switch</button><button data-i='run' aria-disabled='true'>Rename</button></block-items></screen>", (lookStage, styleName, lookName) => {
		const [plainLook, dangerLook, refusedLook] = [...lookStage.querySelectorAll("button")].map((buttonNode) => getComputedStyle(buttonNode));
		assertEqual([dangerLook.color === plainLook.color, contrastOf(hexOf(dangerLook.color), hexOf(getComputedStyle(lookStage.firstElementChild).backgroundColor)) >= 4.5], [false, true], `${lookName}: danger, ${dangerLook.color}`);
		assertEqual([refusedLook.borderTopStyle === "dashed", plainLook.borderTopStyle === "dashed"], [true, false], `${lookName}: refused`);
	}),

	"a check with no result never looks like one that went well, by its word, picture, colour, ground or edge, in every style": () => eachLook(["well", "warning", "failed", "unknown"].map((stateWord) => `<i class='state' data-state='check-${stateWord}' data-i='${{ well: "check", warning: "warn", failed: "close", unknown: "question" }[stateWord]}'></i>`).join(""), (lookStage, styleName, lookName) => {
		const markLooks = [...lookStage.querySelectorAll(".state")].map((markNode) => {
			const markStyle = getComputedStyle(markNode);
			return [getComputedStyle(markNode, "::after").content, getComputedStyle(markNode, "::before").maskImage, markStyle.color, markStyle.backgroundColor, markStyle.outlineStyle];
		});
		assertEqual([0, 1, 2, 3].map((partIndex) => new Set(markLooks.map((markLook) => markLook[partIndex])).size), [4, 4, 4, 4], `${lookName}: each differs from each`);
		assertEqual(markLooks.map((markLook) => markLook[4]), ["none", "none", "none", "dashed"], `${lookName}: the edge`);
		assertEqual(markLooks[3][0], '"Unknown"', `${lookName}: the word`);
	}),

	"a link among commands looks as the button beside it, in every style": () => eachLook("<view-commands><button type='button' data-i='open'><menu-label>Lamps</menu-label></button><a href='https://lamps.example/' data-i='open'>Lamps</a></view-commands><p><a href='https://lamps.example/'>Lamps</a></p>", (lookStage, styleName, lookName) => {
		const readLook = (lookNode) => {
			const { height: nodeHeight } = lookNode.getBoundingClientRect(), nodeStyle = getComputedStyle(lookNode);
			return [Math.round(nodeHeight), ...["color", "backgroundColor", "backgroundImage", "borderTopWidth", "borderTopColor", "borderTopLeftRadius", "boxShadow", "fontSize", "fontWeight", "paddingLeft", "textDecorationLine"].map((propertyName) => nodeStyle[propertyName])];
		};
		const [buttonLook, linkLook, plainLook] = [...lookStage.querySelectorAll("button, a")].map(readLook);
		assertEqual(linkLook, buttonLook, lookName);
		assertEqual(JSON.stringify(plainLook) === JSON.stringify(buttonLook), false, `${lookName}, a link in a text`);
	}),

	"a tag that is pressed is a mark as the others, and large enough for a finger, in every style": () => eachLook("<dl class='card menu-facts' style='inline-size: 220px'><div><dt>Tags</dt><dd><value-tags><value-tag>Kids</value-tag> <button type='button' class='value-tag'>Guests</button> <button type='button' class='value-tag'>A tag that is much longer than the item is wide</button></value-tags></dd></div></dl>", (lookStage, styleName, lookName) => {
		const [plainTag, pressedTag, longTag] = lookStage.querySelectorAll("value-tags > *"), readLook = (tagNode) => ["color", "borderTopStyle", "borderTopColor", "borderTopLeftRadius", "fontSize"].map((propName) => getComputedStyle(tagNode)[propName]).join();
		assertEqual([readLook(pressedTag), pressedTag.offsetHeight >= 24, getComputedStyle(pressedTag).cursor, longTag.getBoundingClientRect().right <= lookStage.firstChild.getBoundingClientRect().right], [readLook(plainTag), true, "pointer", true], lookName);
	}),

	"tags widen no item, and are read as its name is, chosen or not, in every style": () => eachLook("<div style='inline-size: 220px'><button class='tile' data-i='device'><b>Hall</b><span><value-tags><value-tag>Kids</value-tag> <value-tag>A tag that is much longer than the item is wide, and has more to say</value-tag> <value-tag>Second floor</value-tag> <value-tag>Guests</value-tag></value-tags></span></button><button class='tile' aria-pressed='true' data-i='device'><b>Hall</b><span><value-tags><value-tag>Kids</value-tag></value-tags></span></button></div>", (lookStage, styleName, lookName) => {
		for (const tileNode of lookStage.querySelectorAll(".tile")) {
			const tileEdge = tileNode.getBoundingClientRect().right, tagNodes = [...tileNode.querySelectorAll("value-tag")];
			assertEqual([tileNode.offsetWidth <= 220, tagNodes.every((tagNode) => tagNode.getBoundingClientRect().right <= tileEdge && tagNode.offsetHeight > 0 && tagNode.offsetHeight < 32), tagNodes.every((tagNode) => getComputedStyle(tagNode).color === getComputedStyle(tileNode.querySelector("b")).color && getComputedStyle(tagNode).borderTopStyle === "solid")], [true, true, true], lookName);
		}
		const lineNode = lookStage.querySelector("span");
		assertEqual(lineNode.scrollHeight <= lineNode.clientHeight + 1, true, `${lookName}, no line of tags is cut`);
	}),

	"a kind that the library does not know has the picture of its family, in every style": () => eachLook(["group1", "group2", "group3", "group4", "group9", "group", "device-wifi4", "device-wifi2", "device-server", "device-ceiling", "device-mesh", "device", "no-such"].map((pictureName) => `<b data-i="${pictureName}"></b>`).join(""), (lookStage, styleName, lookName) => {
		const pictureOf = (pictureName) => getComputedStyle(lookStage.querySelector(`[data-i="${pictureName}"]`), "::before").maskImage.match(/([\w-]+)\.svg/)?.[1];
		assertEqual([...lookStage.children].map(({ dataset: { i: pictureName } }) => pictureOf(pictureName)), ["group1", "group2", "group3", "group4", "group", "group", "device-wifi4", "device-wifi2", "device-server", "device-ceiling", "device", "device", "unknown"], lookName);
	}),

	"a balloon stands apart from the page, inside the window, and what it says is read, in every style": () => eachLook("<balloon-stack><balloon-note data-level='error' data-i='stop'><problem-level class='level-error'></problem-level><balloon-text>The lamp in the hall does not answer</balloon-text><i class='count'>3</i><button type='button' class='button-open' data-i='open'></button><button type='button' class='button-close' data-i='close'></button></balloon-note><balloon-note data-level='done'><balloon-text>Once</balloon-text><i class='count' hidden></i></balloon-note><balloon-note hidden data-level='done'><balloon-text>Later</balloon-text></balloon-note></balloon-stack>", (lookStage, styleName, lookName) => {
		const [shownNote, onceNote, waitingNote] = lookStage.querySelectorAll("balloon-note"), closeButton = shownNote.querySelector(".button-close"), noteStyle = getComputedStyle(shownNote), stackPlace = lookStage.firstChild.getBoundingClientRect();
		assertEqual([noteStyle.backgroundColor === "rgba(0, 0, 0, 0)", noteStyle.borderInlineStartWidth === "0px", waitingNote.offsetHeight, getComputedStyle(onceNote.querySelector(".count")).display, stackPlace.right <= innerWidth && stackPlace.left >= 0], [false, false, 0, "none", true], lookName);
		assertEqual([closeButton.offsetWidth >= 24 && closeButton.offsetHeight >= 24, getComputedStyle(closeButton, "::after").fontSize, noteStyle.pointerEvents, getComputedStyle(lookStage.firstChild).pointerEvents], [true, "0px", "auto", "none"], `${lookName}, its button`);
	}),

	"the button of a help shows its picture alone beside the title, and is large enough to press, in every style": () => eachLook("<view-block><h2>The hall<button type='button' class='button-help' data-i='question'></button></h2></view-block>", (lookStage, styleName, lookName) => {
		const helpButton = lookStage.querySelector("button"), { width: buttonWidth, height: buttonHeight } = helpButton.getBoundingClientRect(), pictureStyle = getComputedStyle(helpButton, "::before");
		assertEqual([pictureStyle.display, parseFloat(pictureStyle.width) >= 12, parseFloat(pictureStyle.width) <= 1.3 * parseFloat(getComputedStyle(helpButton.parentNode).fontSize), getComputedStyle(helpButton, "::after").fontSize, buttonWidth >= 24 && buttonHeight >= 24], ["block", true, true, "0px", true], lookName);
	}),

	async "a word among figures has the size of the line text in every style, and a figure is larger"() {
		const { blockNode } = await import("../src/mlt261-blocks/index.js"), blocksSheet = await new CSSStyleSheet().replace(await fetchText("../src/mlt261-blocks/mlt-blocks.css"));
		return eachLook(`<screen><screen-body><p>Line</p>${blockNode({ kind: "figures", items: [{ name: "Gate", value: "closed" }, { name: "Lamps", value: 12 }] }, "0", {}).outerHTML}</screen-body></screen>`, (lookStage, styleName, lookName) => {
			document.adoptedStyleSheets.includes(blocksSheet) || (document.adoptedStyleSheets = [...document.adoptedStyleSheets, blocksSheet]);
			const [lineSize, wordSize, figureSize] = [...lookStage.querySelectorAll("p, dd")].map((textNode) => parseFloat(getComputedStyle(textNode).fontSize));
			assertEqual([wordSize === lineSize, figureSize > lineSize * 1.5], [true, true], lookName);
		});
	},

	async "a sign in the hint of a record and in the note of a figure is drawn beside its words, in every style"() {
		const { blockNode } = await import("../src/mlt261-blocks/index.js"), blocksSheet = await new CSSStyleSheet().replace(await fetchText("../src/mlt261-blocks/mlt-blocks.css"));
		const signNode = () => { const madeNode = document.createElement("span"); madeNode.dataset.i = "warn"; madeNode.textContent = "Look at it"; return madeNode; };
		const blockList = [{ kind: "record", fields: [{ label: "Gate", value: "open", hint: signNode() }] }, { kind: "figures", items: [{ name: "Lamps", value: 12, note: signNode() }] }];
		return eachLook(`<screen><screen-body>${blockList.map((blockData, blockIndex) => blockNode(blockData, String(blockIndex), {}).outerHTML).join("")}</screen-body></screen>`, (lookStage, styleName, lookName) => {
			document.adoptedStyleSheets.includes(blocksSheet) || (document.adoptedStyleSheets = [...document.adoptedStyleSheets, blocksSheet]);
			const signLooks = [...lookStage.querySelectorAll("span[data-i]")].map((shownSign) => {
				const pictureStyle = getComputedStyle(shownSign, "::before"), textRange = document.createRange();
				textRange.selectNodeContents(shownSign);
				return [pictureStyle.display, parseFloat(pictureStyle.width) >= 10, pictureStyle.maskImage.includes("warn.svg"), pictureStyle.backgroundColor === getComputedStyle(shownSign).color, textRange.getBoundingClientRect().left - shownSign.getBoundingClientRect().left >= 12];
			});
			assertEqual(signLooks, [["inline-block", true, true, true, true], ["inline-block", true, true, true, true]], lookName);
		});
	},

	async "a change has its word, its colour and its place beside the name, in every style"() {
		const { blockNode } = await import("../src/mlt261-blocks/index.js"), blocksSheet = await new CSSStyleSheet().replace(await fetchText("../src/mlt261-blocks/mlt-blocks.css"));
		const changesBlock = blockNode({ kind: "changes", items: ["removed", "changed", "added"].map((changeName) => ({ name: `${"a long name of a file/".repeat(6)}hall.txt`, change: changeName, lines: ["dns"] })) }, "0", {});
		return eachLook(`<screen><screen-body>${changesBlock.outerHTML}</screen-body></screen>`, (lookStage, styleName, lookName) => {
			document.adoptedStyleSheets.includes(blocksSheet) || (document.adoptedStyleSheets = [...document.adoptedStyleSheets, blocksSheet]);
			const rowLooks = [...lookStage.querySelectorAll("li")].map((rowNode) => {
				const signNode = rowNode.querySelector(".state"), signStyle = getComputedStyle(signNode), [nameBox, signBox, lineBox] = ["b", ".state", "small"].map((partSelector) => rowNode.querySelector(partSelector).getBoundingClientRect());
				return { signColour: signStyle.color, partLooks: [getComputedStyle(signNode, "::after").content, signBox.left >= nameBox.right, lineBox.top >= nameBox.bottom - 1, rowNode.scrollWidth <= rowNode.clientWidth, contrastOf(colourParts(signStyle.color), colourParts(signStyle.backgroundColor)) >= 4.5] };
			});
			assertEqual([rowLooks.map(({ partLooks }) => partLooks), new Set(rowLooks.map(({ signColour }) => signColour)).size], [['"Removed"', '"Changed"', '"Added"'].map((signWord) => [signWord, true, true, true, true]), 3], lookName);
		});
	},

	async "the ring of the focus is there and whole, also in a place that scrolls, in every style"() {
		const blocksSheet = await new CSSStyleSheet().replace(await fetchText("../src/mlt261-blocks/mlt-blocks.css")), oneButton = "<button type='button'>Hall</button>";
		// no window is in front of this page, so a class stands for the focus of the keys
		const keyRules = (ruleList) => [...ruleList].forEach((oneRule) => {
			if (oneRule.selectorText?.includes(":focus-")) {
				oneRule.selectorText = oneRule.selectorText.replaceAll(":focus-visible", ".keyed").replaceAll(":focus-within", ":has(.keyed)");
			}
			oneRule.cssRules && keyRules(oneRule.cssRules);
		});
		return eachLook(`<plane style='position: relative; display: block; width: 400px; height: 1500px'><screen><screen-head><header-body><search-field data-i='search'><input class='keyed' type='search'></search-field></header-body></screen-head><screen-body><view-block>
			<tab-list>${oneButton}</tab-list><text-parts><nav><ol><li>${oneButton}</li></ol></nav></text-parts><block-table><table><tr><td>${oneButton}</td></tr></table></block-table></view-block>
			<stage-board><stage-tabs>${oneButton}</stage-tabs></stage-board><record-table><record-rows><table><tr><td>${oneButton}</td></tr></table></record-rows></record-table></screen-body></screen></plane>`, (lookStage, styleName, lookName) => {
			document.adoptedStyleSheets.includes(blocksSheet) || (document.adoptedStyleSheets = [...document.adoptedStyleSheets, blocksSheet]);
			document.adoptedStyleSheets.forEach(({ cssRules }) => keyRules(cssRules));
			assertEqual(getComputedStyle(lookStage.querySelector("search-field > input")).outlineStyle, "none", `${lookName}, a search has one ring, around the field`);
			for (const ringNode of lookStage.querySelectorAll("search-field, button")) {
				ringNode.localName === "button" && ringNode.classList.add("keyed");
				const { outlineStyle, outlineWidth, outlineOffset } = getComputedStyle(ringNode), ringRoom = Math.max(0, parseFloat(outlineWidth) + parseFloat(outlineOffset)), ringBox = ringNode.getBoundingClientRect(), placeName = `${lookName}, ${ringNode.parentNode.localName}`;
				assertEqual([outlineStyle, parseFloat(outlineWidth) >= 2], ["solid", true], placeName);
				// a glow outside is cut there, and one inside drowns pale letters
				assertEqual(ringNode.localName === "button" && getComputedStyle(ringNode).boxShadow.includes("rgb(119, 255, 255)"), false, `${placeName}, it glows`);
				for (let placeNode = ringNode.parentNode; placeNode !== lookStage; placeNode = placeNode.parentNode) {
					if (getComputedStyle(placeNode).overflow !== "visible") {
						const placeBox = placeNode.getBoundingClientRect();
						assertEqual([ringBox.left - placeBox.left, ringBox.top - placeBox.top, placeBox.right - ringBox.right, placeBox.bottom - ringBox.bottom].map((sideRoom) => sideRoom - ringRoom > -.5), [true, true, true, true], `${placeName}, cut by ${placeNode.localName}`);
					}
				}
			}
		});
	},

	"the button that empties a search shows its picture alone, in every style": () => eachLook("<search-field data-i='search'><input type='search'><button class='button-clear' data-i='close'></button></search-field>", (lookStage, styleName, lookName) => {
		const clearButton = lookStage.querySelector("button");
		// an inline picture has no size
		assertEqual([getComputedStyle(clearButton, "::before").display, getComputedStyle(clearButton, "::after").fontSize, clearButton.offsetWidth >= 24], ["block", "0px", true], lookName);
	}),

	"the head of a kind takes the whole width of its list, with its number at the end, in every style": () => eachLook("<plane style='width: 1000px'><index-list><index-header><button class='fold'><span>Rooms</span></button><small>2</small></index-header><button class='tile' data-i='info'><b>Hall</b></button><find-fault><span>No answer</span><button class='command button-retry' data-i='retry'></button></find-fault></index-list></plane>", (lookStage, styleName, lookName) => {
		const [headBox, countBox, listBox, faultBox] = ["index-header", "index-header > small", "index-list", "find-fault"].map((partSelector) => lookStage.querySelector(partSelector).getBoundingClientRect());
		assertEqual([headBox.width > listBox.width * .9, countBox.left > listBox.width * .8, faultBox.width > listBox.width * .9, getComputedStyle(lookStage.querySelector("find-fault")).color !== getComputedStyle(lookStage.querySelector(".tile")).color], [true, true, true, true], lookName);
	}),

	"in a conversation each message has a ground, an own one another, and a button its picture beside its words, in every style": () => eachLook("<screen><screen-body><talk-view><talk-list><talk-message>One</talk-message><talk-message class='own'>Two</talk-message></talk-list><button class='button-newest command' data-i='newest'></button><talk-line><label class='label-message'><textarea placeholder=' '></textarea></label><button class='button-send command' data-i='send'></button></talk-line></talk-view></screen-body></screen>", (lookStage, styleName, lookName) => {
		const groundOf = (partSelector) => getComputedStyle(lookStage.querySelector(partSelector)).backgroundColor;
		assertEqual(new Set([groundOf("screen-body"), groundOf("screen"), groundOf("talk-message"), groundOf("talk-message.own")].filter((groundColour) => groundColour !== "rgba(0, 0, 0, 0)")).size, 3, `${lookName}, the grounds`);
		for (const lineButton of lookStage.querySelectorAll("button")) {
			assertEqual([getComputedStyle(lineButton).display.endsWith("flex"), lineButton.offsetHeight < 60, lineButton.offsetWidth > lineButton.offsetHeight * 1.5], [true, true, true], `${lookName}, ${lineButton.className}`);
		}
	}),

	"a search field in a head has a picture, a ground of its own and its whole width, in every style": () => eachLook("<screen-head style='width: 300px'><header-body><search-field data-i='search'><input type='search'></search-field></header-body></screen-head>", (lookStage, styleName, lookName) => {
		const fieldNode = lookStage.querySelector("search-field"), fieldStyle = getComputedStyle(fieldNode), pictureStyle = getComputedStyle(fieldNode, "::before"), inputStyle = getComputedStyle(fieldNode.firstElementChild);
		assertEqual([pictureStyle.maskImage.includes("search.svg"), parseFloat(pictureStyle.width) > 5, fieldNode.offsetWidth > 250, fieldNode.firstElementChild.offsetWidth > 200], [true, true, true, true], `${lookName}, its parts`);
		assertEqual([fieldStyle.backgroundColor === "rgba(0, 0, 0, 0)", fieldStyle.borderTopStyle, inputStyle.borderTopStyle, inputStyle.color === fieldStyle.color], [false, "solid", "none", true], `${lookName}, its ground`);
	}),

	"the find over a long text lets nothing of the text through, in every style": () => eachLook("<screen><screen-body><text-parts><search-field data-i='search'><input type='search'></search-field><text-body><p>One</p></text-body></text-parts></screen-body></screen>", (lookStage, styleName, lookName) => {
		// a colour with an alpha is written as `rgba(…)`, or with a stroke before the alpha
		const fieldGround = getComputedStyle(lookStage.querySelector("search-field")).backgroundColor;
		assertEqual(/^rgba|\//.test(fieldGround), false, `${lookName}, its ground ${fieldGround}`);
	}),

	"the room of a bar with nothing done is seen on a tile, in every style": () => eachLook("<button class='tile'><b>One</b><span><progress-line><progress-bar></progress-bar></progress-line></span></button>", (lookStage, styleName, lookName) => {
		assertEqual(/20%|0\.2\)/.test(getComputedStyle(lookStage.querySelector("progress-bar")).backgroundColor), true, `${lookName}, ${getComputedStyle(lookStage.querySelector("progress-bar")).backgroundColor}`);
	}),

	"the hours of a week and the mark of a changed setting are seen, in every style": () => eachLook("<div><week-bar><i style='inline-size: 50%'></i></week-bar><setting-row class='changed'><b>One</b></setting-row></div>", (lookStage, styleName, lookName) => {
		const probeNode = lookStage.appendChild(document.createElement("b"));
		probeNode.style.color = "var(--ui-calm)";
		const calmColour = getComputedStyle(probeNode).color;
		assertEqual([getComputedStyle(lookStage.querySelector("week-bar > i")).backgroundColor, getComputedStyle(lookStage.querySelector("setting-row")).borderInlineStartColor], [calmColour, calmColour], `${lookName}, their colour`);
	}),

	"a way of a sign-in that is not ready looks weaker than one that is, in every style": () => eachLook("<view-commands><button class='provider' aria-disabled='true'>A</button><button class='provider'>B</button></view-commands>", (lookStage, styleName, lookName) => {
		const [closedNode, openNode] = lookStage.querySelectorAll("button");
		assertEqual([Number(getComputedStyle(closedNode).opacity) < .7, getComputedStyle(openNode).opacity], [true, "1"], lookName);
	}),

	"a button of a panel that leads nowhere looks weaker than the others, in every style": () => eachLook("<panel-board class='arranging'><board-panel><panel-head><b>One</b></panel-head><panel-bar><button class='button-move-earlier command' data-i='back' aria-disabled='true'></button><button class='button-move-later command' data-i='next'></button></panel-bar></board-panel></panel-board>", (lookStage, styleName, lookName) => {
		assertEqual([...lookStage.querySelectorAll("panel-bar > button")].map((barButton) => parseFloat(getComputedStyle(barButton).opacity) < 1), [true, false], `${lookName}, its strength`);
	}),

	"a plain search field in a head has round ends in baseline, and one inside the search box draws no line of its own": () => eachLook("<screen-head><input type='search'><search-field><input type='search'></search-field></screen-head>", (lookStage, styleName, lookName) => {
		const [plainNode, innerNode] = [...lookStage.querySelectorAll("input")].map((inputNode) => getComputedStyle(inputNode));
		if (styleName === "baseline") {
			assertEqual(parseFloat(plainNode.borderTopLeftRadius) > 10, true, `${lookName}, a plain one`);
		}
		assertEqual(innerNode.borderTopWidth, "0px", `${lookName}, one in the box`);
	}),

	"a line with the word or parts two ways": () => eachLook("<div style='width: 300px'><or-line><b></b></or-line></div>", (lookStage, styleName, lookName) => {
		const lineNode = lookStage.querySelector("or-line"), wordBox = lineNode.firstElementChild.getBoundingClientRect(), lineBox = lineNode.getBoundingClientRect();
		assertEqual([getComputedStyle(lineNode.firstElementChild, "::after").content, wordBox.width > 0, Math.abs(wordBox.left + wordBox.right - lineBox.left - lineBox.right) < 2], ['"or"', true, true], `${lookName}, the word in the middle`);
		for (const lineSide of ["::before", "::after"]) {
			const sideStyle = getComputedStyle(lineNode, lineSide);
			assertEqual([sideStyle.borderTopStyle, parseFloat(sideStyle.width) > 100], ["dashed", true], `${lookName}, ${lineSide}`);
		}
	}),

	"the button of a provider is grey until its script is ready, and ringed then, in baseline": () => eachLook("<view-commands><button class='provider' aria-disabled='true'>A</button><button class='provider'>B</button><button>C</button></view-commands>", (lookStage, styleName, lookName) => {
		if (styleName !== "baseline") {
			return;
		}
		const [greyStyle, readyStyle, plainStyle] = [...lookStage.querySelectorAll("button")].map((buttonNode) => { const { filter, opacity, borderTopColor } = getComputedStyle(buttonNode); return { filter, opacity, borderTopColor }; });
		assertEqual([greyStyle.filter, Number(greyStyle.opacity) < 1, readyStyle.filter, readyStyle.opacity], ["grayscale(1)", true, "none", "1"], lookName);
		assertEqual([readyStyle.borderTopColor === greyStyle.borderTopColor, readyStyle.borderTopColor === plainStyle.borderTopColor], [false, false], `${lookName}, its ring`);
	}),

	"a brand sets the space between the letters, and baseline scrolls with a thin bar": () => eachLook("<screen><p>words</p><div class='-ui-scrollable'></div></screen>", (lookStage, styleName, lookName) => {
		const readSpace = () => getComputedStyle(lookStage.querySelector("p")).letterSpacing;
		assertEqual(readSpace(), "normal", `${lookName}, with no brand`);
		document.documentElement.style.setProperty("--ui-font-space", "-1px");
		try {
			assertEqual(readSpace(), "-1px", `${lookName}, with one`);
		} finally {
			document.documentElement.style.removeProperty("--ui-font-space");
		}
		assertEqual(getComputedStyle(lookStage.querySelector(".-ui-scrollable")).scrollbarWidth, styleName === "baseline" ? "thin" : "auto", `${lookName}, its bar`);
	}),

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
		const rootStyle = document.documentElement.style;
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

	async "a style that sizes the text of the page itself takes the factor of the person"() {
		for (const [styleName] of styleRows) {
			const bodySizes = [...(await fetchText(`${libraryPath}/mlt-style-${styleName}.css`)).matchAll(/(?:^|[\s},])(?:html|body|:root)\s*\{[^}]*font-size:\s*([^;}]+)/g)].map(([, sizeText]) => sizeText);
			assertEqual(bodySizes.filter((sizeText) => !sizeText.includes("var(--lt-text-size)")), [], styleName);
		}
	},

	async "every language says each word that English says"() {
		for (const sheetStem of ["mlt261/mlt-lang", "mlt261-forms/mlt-forms-lang"]) {
			const readWords = async (languageName) => [...(await new CSSStyleSheet().replace(await fetchText(`../src/${sheetStem}-${languageName}.css`))).cssRules].flatMap((layerRule) => [...layerRule.cssRules ?? []]).map((wordRule) => [wordRule.selectorText, wordRule.style.content]);
			const englishWords = await readWords("en");
			for (const languageName of ["ru", "de", "it"]) {
				const ownWords = await readWords(languageName);
				assertEqual(ownWords.map(([wordSelector]) => wordSelector), englishWords.map(([wordSelector]) => wordSelector), `${sheetStem} ${languageName}, the same places`);
				assertEqual(ownWords.filter(([, ownWord], wordIndex) => ownWord === englishWords[wordIndex][1]).length < 12, true, `${sheetStem} ${languageName}, its own words`);
			}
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

	async "in every style nine sources and the rest are told apart from their neighbours, with colour blindness too"() {
		await eachLook([1, 2, 3, 4, 5, 6, 7, 8, 9, "other"].map((seriesKey) => `<i data-series="${seriesKey}"></i>`).join(""), (lookStage, styleName, lookName) => {
			const markNodes = [...lookStage.children], markColours = markNodes.map((markNode) => getComputedStyle(markNode).backgroundColor);
			assertEqual(markNodes.filter((markNode, markIndex) => markColours[markIndex] === getComputedStyle(lookStage).color).map((markNode) => markNode.dataset.series), [], `${lookName}, without a colour`);
			assertEqual(EYE_KINDS.flatMap(([eyeName, leastDistance, eyeRows]) => alikePairs(markNodes, eyeRows, leastDistance).map((pairText) => `${pairText}, ${eyeName}`)), [], `${lookName}, too much alike`);
		});
	},

	async "in every style the steps of a scale grow away from the ground, and two directions part from a grey middle"() {
		const stepsOf = (paletteName) => [1, 2, 3, 4, 5, 6, 7].map((stepNumber) => `<i data-series="${paletteName}-${stepNumber}"></i>`).join("");
		await eachLook(`<p style="background: var(--ui-back)">${stepsOf("scale")}</p><p>${stepsOf("split")}</p>`, (lookStage, styleName, lookName) => {
			const [scaleNodes, splitNodes] = [...lookStage.children].map((stepsNode) => [...stepsNode.children]), colourOf = (markNode) => getComputedStyle(markNode).backgroundColor, lightOf = (markNode) => seenColour(colourOf(markNode), EYE_KINDS[0][2])[0];
			const groundLight = lightOf(lookStage.firstElementChild), groundDistances = scaleNodes.map((scaleNode) => Math.abs(lightOf(scaleNode) - groundLight));
			assertEqual(groundDistances.slice(1).filter((groundDistance, stepIndex) => groundDistance - groundDistances[stepIndex] < .06), [], `${lookName}, steps of a scale too close`);
			const [stepLuminance, groundLuminance] = [scaleNodes[0], lookStage.firstElementChild].map((shownNode) => luminanceOf(`#${colourParts(colourOf(shownNode)).map((colourPart) => Math.round(colourPart).toString(16).padStart(2, "0")).join("")}`));
			assertEqual((Math.max(stepLuminance, groundLuminance) + .05) / (Math.min(stepLuminance, groundLuminance) + .05) >= 2, true, `${lookName}, the first step is seen`);
			// with an even number the third and the fifth stand side by side
			assertEqual(EYE_KINDS.flatMap(([eyeName, , eyeRows]) => [splitNodes, [splitNodes[2], splitNodes[4]]].flatMap((neighbourNodes) => alikePairs(neighbourNodes, eyeRows, 8)).map((pairText) => `${pairText}, ${eyeName}`)), [], `${lookName}, two directions too much alike`);
			assertEqual(Math.hypot(...seenColour(colourOf(splitNodes[3]), EYE_KINDS[0][2]).slice(1)) < .02, true, `${lookName}, the middle is grey`);
		});
	},

	async "in every style nothing is paler than the first step of a scale, and an unfinished cell is not full"() {
		await eachLook(`<p style="background: var(--ui-back)"><i class="heat-zero" style="background-color: currentColor"></i><i data-series="scale-1"></i></p><table><tr><td class="heat-unfinished" data-series="scale-3"></td></tr></table>`, (lookStage, styleName, lookName) => {
			const lightOf = (shownNode) => seenColour(getComputedStyle(shownNode).backgroundColor, EYE_KINDS[0][2])[0], groundNode = lookStage.firstElementChild, [zeroDistance, stepDistance] = [...groundNode.children].map((shownNode) => Math.abs(lightOf(shownNode) - lightOf(groundNode)));
			assertEqual([zeroDistance > .02, zeroDistance < stepDistance], [true, true], `${lookName}, the cell of zero`);
			assertEqual(getComputedStyle(lookStage.querySelector("td")).backgroundColor, "rgba(0, 0, 0, 0)", `${lookName}, the unfinished cell`);
		});
	},

	async "a style uses no colour name without a value, or it says what stands in its place"() {
		for (const [styleName] of styleRows) {
			const styleText = await fetchText(`${libraryPath}/mlt-style-${styleName}.css`), givenNames = new Set(styleText.match(/--ui-[a-z-]+(?=:)/g));
			assertEqual([...new Set(styleText.match(/(?<=var\()--ui-[a-z-]+(?=\))/g))].filter((usedName) => !givenNames.has(usedName)), [], styleName);
		}
	},

	async "in every style the line of now is seen on its strip"() {
		await eachLook(`<strip-line><strip-now></strip-now></strip-line>`, (lookStage, styleName, lookName) => {
			assertEqual(getComputedStyle(lookStage.querySelector("strip-now")).backgroundColor, getComputedStyle(lookStage).color, lookName);
		});
	},

	async "in every style any two states of a chart are told apart, with colour blindness too"() {
		const stateKeys = ["ok", "ask", "bad", "calm"].flatMap((groupName) => [`state-${groupName}-1`, `state-${groupName}-2`]).concat("other");
		await eachLook(stateKeys.map((stateKey) => `<i data-series="${stateKey}"></i>`).join(""), (lookStage, styleName, lookName) => {
			const markNodes = [...lookStage.children];
			assertEqual(markNodes.flatMap((oneNode, nodeIndex) => markNodes.slice(nodeIndex + 1).flatMap((otherNode) => EYE_KINDS.flatMap(([eyeName, leastDistance, eyeRows]) => alikePairs([oneNode, otherNode], eyeRows, leastDistance).map((pairText) => `${pairText}, ${eyeName}`)))), [], `${lookName}, too much alike`);
		});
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

	async "in every style a week and a month show the name of a fold whole, and a date is large enough to press"() {
		const monthNode = document.getElementById("testStage").appendChild(document.createElement("div"));
		monthNode.style.inlineSize = "770px";
		monthNode.innerHTML = `<calendar-sheet><table class='calendar-month'><tbody><tr>${"<td><button class='calendar-date'>3</button><calendar-entries data-day='2026-05-03'><details data-minute='0' data-when='past'><summary><b>Evenings</b><span>00:00</span><i class='count'>48</i></summary></details></calendar-entries></td>".repeat(7)}</tr></tbody></table><table><tbody><tr><th></th>${"<td><calendar-entries data-day='2026-05-03'><details data-minute='0' data-when='past'><summary><b>Evening</b><span>00:00</span><i class='count'>48</i></summary></details></calendar-entries></td>".repeat(7)}</tr></tbody></table></calendar-sheet>`;
		const failedStyles = [], layoutSheet = await new CSSStyleSheet().replace(await fetchText("../src/mlt261/mlt.css"));
		try {
			for (const [styleName] of styleRows) {
				document.adoptedStyleSheets = [layoutSheet, await readSheet(styleName)];
				const { width: dateWidth, height: dateHeight } = monthNode.querySelector(".calendar-date").getBoundingClientRect();
				for (const nameNode of [monthNode.querySelector("b"), monthNode.querySelector("th ~ td b")]) {
					nameNode.scrollWidth <= nameNode.clientWidth || failedStyles.push(`${styleName}: a name of ${nameNode.scrollWidth} in ${nameNode.clientWidth}`);
				}
				Math.min(dateWidth, dateHeight) >= 24 || failedStyles.push(`${styleName}: a date of ${dateWidth} by ${dateHeight}`);
			}
			assertEqual(failedStyles.join(), "", "failed");
		} finally {
			document.adoptedStyleSheets = [];
			monthNode.remove();
		}
	},

	async "in every style the button beside a text to copy is a small square, and an entry in a table of hours has one column"() {
		const blockNode = document.getElementById("testStage").appendChild(document.createElement("div"));
		blockNode.innerHTML = "<value-copy><span>text</span><button class='command button-copy' data-i='copy'></button></value-copy><calendar-sheet><table><tbody><tr><td data-day='2026-05-04'><calendar-entry><button class='tile'><b>name</b><span>02:00</span><i class='state' data-state='failed'></i></button></calendar-entry></td></tr></tbody></table></calendar-sheet>";
		const failedStyles = [], layoutSheet = await new CSSStyleSheet().replace(await fetchText("../src/mlt261/mlt.css"));
		try {
			for (const [styleName] of styleRows) {
				document.adoptedStyleSheets = [layoutSheet, await readSheet(styleName)];
				const { width: buttonWidth, height: buttonHeight } = blockNode.querySelector("button").getBoundingClientRect(), partBoxes = [...blockNode.querySelector(".tile").children].map((partNode) => partNode.getBoundingClientRect());
				Math.abs(buttonWidth - buttonHeight) < 1 || failedStyles.push(`${styleName}: a button of ${buttonWidth} by ${buttonHeight}`);
				partBoxes[1].top > partBoxes[0].top + partBoxes[0].height / 2 && partBoxes[2].top > partBoxes[1].top + partBoxes[1].height / 2 || failedStyles.push(`${styleName}: parts side by side`);
			}
			assertEqual(failedStyles.join(), "", "failed");
		} finally {
			document.adoptedStyleSheets = [];
			blockNode.remove();
		}
	},

	async "in every style and scheme the head of a menu covers what scrolls under it"() {
		const paneNode = document.getElementById("testStage").appendChild(document.createElement("context-screen")), rootStyle = document.documentElement.style, openHeads = [];
		paneNode.innerHTML = "<menu-section data-menu='lamp'><menu-head></menu-head></menu-section><menu-section data-menu='top'><menu-head></menu-head></menu-section>";
		try {
			for (const [styleName] of styleRows) {
				document.adoptedStyleSheets = [await readSheet(styleName)];
				for (const schemeName of ["light", "dark"]) {
					rootStyle.colorScheme = schemeName;
					for (const headNode of paneNode.querySelectorAll("menu-head")) {
						const { backgroundColor: headGround } = getComputedStyle(headNode);
						// a colour with an alpha is written as rgba() or with a slash
						/rgba|\/|transparent/.test(headGround) && openHeads.push(`${styleName} ${schemeName} ${headNode.parentNode.dataset.menu} ${headGround}`);
					}
				}
			}
			assertEqual(openHeads.join(), "", "heads that show what is under them");
		} finally {
			document.adoptedStyleSheets = [];
			rootStyle.colorScheme = "";
			paneNode.remove();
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

	async "a button under the pointer has its own tone, turned round, and is white in baseline"() {
		const buttonNode = document.createElement("button");
		buttonNode.className = "command pointed";
		buttonNode.style.cssText = "color-scheme: light; --tint: #eeddff; --tint-ink: #332255";
		document.getElementById("testStage").append(buttonNode);
		try {
			for (const [styleName, ...pointedColours] of [["baseline", "rgb(0, 0, 0)", "rgb(255, 255, 255)"], ["simple", "rgb(238, 221, 255)", "rgb(51, 34, 85)"], ["desktop", "rgb(238, 221, 255)", "rgb(51, 34, 85)"]]) {
				// no test can point, so the class stands for the pointer
				document.adoptedStyleSheets = [await new CSSStyleSheet().replace((await fetchText(`${libraryPath}/mlt-style-${styleName}.css`)).replaceAll(":hover", ".pointed").replace(/transition: [^;]+;/g, ""))];
				const { color, backgroundColor } = getComputedStyle(buttonNode);
				assertEqual([color, backgroundColor], pointedColours, styleName);
			}
		} finally {
			document.adoptedStyleSheets = [];
			buttonNode.remove();
		}
	},

	"baseline has the small things of its own, and no other style takes them": () => eachLook("<modal-screen><modal-head></modal-head><modal-body><view-commands><button data-i='retry'>Retry</button><button class='button-cancel' data-i='close'>Cancel</button></view-commands></modal-body></modal-screen>", (lookStage, styleName, lookName) => {
		const boxStyle = getComputedStyle(lookStage.querySelector("modal-screen")), headStyle = getComputedStyle(lookStage.querySelector("modal-head")), [retryStyle, cancelStyle] = [...lookStage.querySelectorAll("button")].map((oneButton) => getComputedStyle(oneButton));
		const smallThings = [boxStyle.boxShadow.includes("rgb(0, 0, 0)"), Math.abs(parseFloat(retryStyle.borderRadius) / parseFloat(retryStyle.fontSize) - .25) < .01, retryStyle.fontWeight === "400", headStyle.borderStartStartRadius !== "0px" && headStyle.borderStartStartRadius === boxStyle.borderStartStartRadius];
		assertEqual(smallThings, Array(4).fill(styleName === "baseline"), lookName);
		if (lookName === "baseline light") {
			assertEqual([boxStyle, headStyle, retryStyle, cancelStyle].flatMap((partStyle) => [partStyle.backgroundColor, partStyle.color]), ["rgb(236, 236, 236)", "rgb(35, 38, 46)", "rgb(204, 204, 204)", "rgb(51, 51, 51)", "rgb(238, 255, 238)", "rgb(0, 85, 0)", "rgb(204, 204, 204)", "rgb(51, 51, 51)"], "the grounds and the words of a plain box");
		}
	}),

	"a pane over the page stands on a light ground with a shadow in baseline, and a pane beside the page has its stripes": () => eachLook("<plane data-context-over='narrow' style='position: relative; block-size: 200px; inline-size: 360px'><context-screen class='-lt-open'></context-screen><pane-shade></pane-shade></plane>", (lookStage, styleName, lookName) => {
		if (styleName !== "baseline") {
			return;
		}
		const planeNode = lookStage.querySelector("plane"), paneStyle = getComputedStyle(lookStage.querySelector("context-screen")), paneLook = () => [paneStyle.backgroundImage === "none", paneStyle.boxShadow !== "none", paneStyle.borderStartStartRadius !== "0px"];
		planeNode.style.inlineSize = "360px";
		assertEqual(paneLook(), [true, true, true], `${lookName}, over the page`);
		planeNode.style.inlineSize = "1000px";
		assertEqual(paneLook(), [false, false, false], `${lookName}, beside the page`);
	}),

	"baseline tells a state in large letters and sinks a field, and no other style does": () => eachLook("<screen class='error'><screen-body><view-image data-i='error'></view-image><view-text>No answer</view-text><input></screen-body></screen><modal-screen><modal-body><view-text>Sure?</view-text></modal-body></modal-screen><menu-block><button role='radio' aria-checked='true'>One</button><button role='radio' aria-checked='false'>Two</button></menu-block>", (lookStage, styleName, lookName) => {
		const styleOf = (partSelector) => getComputedStyle(lookStage.querySelector(partSelector)), sizeOf = (partSelector) => parseFloat(styleOf(partSelector).fontSize);
		const fieldStyle = styleOf("screen-body > input"), blockStyle = styleOf("menu-block");
		assertEqual([
			Math.abs(sizeOf("screen-body > view-text") / sizeOf("screen-body") - 1.4) < .01,
			Math.abs(sizeOf("modal-body > view-text") / sizeOf("modal-body") - 1.2) < .01,
			parseFloat(styleOf("screen-body > view-image").inlineSize) > 8 * sizeOf("screen-body"),
			Math.abs(parseFloat(fieldStyle.borderRadius) / parseFloat(fieldStyle.fontSize) - .5) < .01 && fieldStyle.borderTopColor !== fieldStyle.borderBottomColor
		], Array(4).fill(styleName === "baseline"), lookName);
		lookName === "baseline light" && assertEqual([blockStyle.backgroundColor, blockStyle.color], ["rgb(255, 255, 204)", "rgb(85, 85, 51)"], "the box of the choices");
	}),

	"baseline draws the corners of a chosen item tight, writes large in the field of a box and ends the box with its buttons, and no other style does": () => eachLook("<index-list><button class='tile' aria-pressed='true'><b>Hall</b></button></index-list><modal-screen><modal-body><form-row><input></form-row><view-commands><button>OK</button></view-commands></modal-body></modal-screen>", (lookStage, styleName, lookName) => {
		const styleOf = (partSelector) => getComputedStyle(lookStage.querySelector(partSelector)), tileStyle = styleOf(".tile");
		assertEqual([
			Math.abs(parseFloat(tileStyle.borderRadius) / parseFloat(tileStyle.fontSize) - .25) < .01,
			Math.abs(parseFloat(styleOf("form-row > input").fontSize) / parseFloat(styleOf("modal-body").fontSize) - 1.3) < .01,
			styleOf("view-commands").justifyContent === "flex-end"
		], Array(3).fill(styleName === "baseline"), lookName);
	}),

	"the card at the head of a menu stands in line with the entries under it, and baseline has it see-through with a large pale picture": () => eachLook("<menu-section><pane-block data-i='person'><b>Ada</b></pane-block><menu-block><button data-icon='edit'>Edit</button></menu-block></menu-section>", (lookStage, styleName, lookName) => {
		const cardNode = lookStage.querySelector("pane-block"), cardBox = cardNode.getBoundingClientRect(), entryBox = lookStage.querySelector("button").getBoundingClientRect(), pictureStyle = getComputedStyle(cardNode, "::before");
		assertEqual([Math.abs(cardBox.left - entryBox.left) < 1, Math.abs(cardBox.right - entryBox.right) < 1], [true, true], `${lookName}: in line`);
		assertEqual([/\/ 0?\.\d+\)$|^rgba/.test(getComputedStyle(cardNode).backgroundColor), parseFloat(pictureStyle.inlineSize) > 2 * parseFloat(getComputedStyle(cardNode).fontSize), pictureStyle.opacity !== "1"], Array(3).fill(styleName === "baseline"), `${lookName}: see-through, a large picture, a pale one`);
	}),

	async "what a finger presses is as high as a finger needs, in every style"() {
		const lookStage = document.getElementById("testStage"), rootStyle = document.documentElement.style, readFinger = async (sheetPath) => new CSSStyleSheet().replace((await fetchText(sheetPath)).replaceAll("(pointer: coarse)", "all").replaceAll("(pointer: fine)", "not all"));
		const sharedSheets = await Promise.all(["mlt261/mlt.css", "mlt261-blocks/mlt-blocks.css"].map((sheetPath) => readFinger(`../src/${sheetPath}`)));
		lookStage.innerHTML = "<menu-section><menu-head><button data-menu-toggle='lamps'><menu-label>Lamps</menu-label></button><button class='button-clear'></button></menu-head></menu-section><div><button class='command'>By room</button></div><form-commands><button type='submit'>Send</button></form-commands><block-items><button>Rename</button></block-items><index-menu><button>All</button></index-menu><picked-bar><button>None</button></picked-bar><view-block><a href='#yard'>Yard</a></view-block><form-value><a href='#hall'>Hall</a></form-value><value-copy><a href='#gate'>Gate</a></value-copy><menu-section><menu-block><button role='radio'>Soft</button></menu-block></menu-section>";
		lookStage.insertAdjacentHTML("beforeend", "<view-block><details><summary class='more-items' data-count='3'></summary></details></view-block>");
		// the sizes on a phone, where the letters are half as high as a finger needs
		rootStyle.setProperty("--lt-clickable-sz", "30px");
		rootStyle.setProperty("--lt-readable-sz", "15px");
		try {
			for (const [styleName] of styleRows) {
				document.adoptedStyleSheets = [...sharedSheets, await readFinger(`${libraryPath}/mlt-style-${styleName}.css`)];
				assertEqual([...lookStage.querySelectorAll("button, a")].filter((buttonNode) => buttonNode.offsetHeight < 29).map((buttonNode) => `${buttonNode.textContent} ${buttonNode.offsetHeight}`), [], `${styleName}: too low`);
				assertEqual([...lookStage.querySelectorAll("menu-head > button")].map((buttonNode) => buttonNode.offsetHeight >= 44), [true, true], `${styleName}: the buttons of the head of a menu`);
				assertEqual(lookStage.querySelector("summary").offsetHeight >= 44, true, `${styleName}: a fold of ${lookStage.querySelector("summary").offsetHeight}`);
				assertEqual(lookStage.querySelector("[role=radio]").offsetHeight >= 44, true, `${styleName}: a choice of ${lookStage.querySelector("[role=radio]").offsetHeight}`);
				assertEqual([...lookStage.querySelectorAll(".command, form-commands > button")].filter((buttonNode) => parseFloat(getComputedStyle(buttonNode).paddingInlineStart) + parseFloat(getComputedStyle(buttonNode).paddingInlineEnd) < .95 * parseFloat(getComputedStyle(buttonNode).fontSize)).map((buttonNode) => buttonNode.textContent), [], `${styleName}: no room beside the words`);
			}
		} finally {
			rootStyle.removeProperty("--lt-clickable-sz");
			rootStyle.removeProperty("--lt-readable-sz");
			document.adoptedStyleSheets = [];
			lookStage.replaceChildren();
		}
	},

	"baseline sets letters closer and list heads lighter where the plane is narrow, and draws the name of an item taller, and no other style does": () => eachLook("<plane><screen><index-list><index-header><span>Rooms</span></index-header><button class='tile'><b>Hall</b></button></index-list></screen></plane>", (lookStage, styleName, lookName) => {
		const readLetters = (planeWidth) => {
			lookStage.querySelector("plane").style.inlineSize = planeWidth;
			return [parseFloat(getComputedStyle(lookStage.querySelector("screen")).letterSpacing) < 0, getComputedStyle(lookStage.querySelector("index-header")).fontWeight === "400"];
		};
		assertEqual([readLetters("390px"), readLetters("760px"), getComputedStyle(lookStage.querySelector(".tile > b")).scale], [Array(2).fill(styleName === "baseline"), [false, false], styleName === "baseline" ? "1 1.125" : "none"], lookName);
	}),

	async "a harmful entry of baseline is dark red on pale red, and white under the pointer with its words still red, and the box of choices is white as a whole"() {
		const pointedRules = [...(await readSheet("baseline")).cssRules].filter((layerRule) => layerRule.name === "mlt.look.colour").flatMap((layerRule) => [...layerRule.cssRules]).filter((mediaRule) => mediaRule.media?.mediaText === "(hover: hover)").flatMap((mediaRule) => [...mediaRule.cssRules]);
		for (const [partSelector, wantedGround] of [[".danger:not(:active):hover", "light-dark(rgb(255, 255, 255), rgb(107, 33, 30))"], ["menu-block:not(.choice-cards):has(> :is([role=\"radio\"], .menu-gauge)):hover", "light-dark(rgb(255, 255, 255), rgb(74, 74, 68))"]]) {
			assertEqual(pointedRules.filter((innerRule) => innerRule.selectorText.endsWith(partSelector)).map((innerRule) => innerRule.style.backgroundColor), [wantedGround], partSelector);
		}
		await eachLook("<menu-block><button class='danger'>Remove</button></menu-block>", (lookStage, styleName, lookName) => {
			const buttonStyle = getComputedStyle(lookStage.querySelector("button"));
			lookName.endsWith("light") && assertEqual(buttonStyle.color === "rgb(85, 0, 0)" && buttonStyle.backgroundColor === "rgb(255, 238, 238)", styleName === "baseline", lookName);
		});
	},

	async "baseline turns a box away as it closes, folds its cover and widens a pane, where motion is wanted"() {
		const [styleSheet, coreSheet] = await Promise.all([`${libraryPath}/mlt-style-baseline.css`, "../src/mlt261/mlt.css"].map(async (sheetPath) => new CSSStyleSheet().replace(await fetchText(sheetPath))));
		const frameNames = new Set([...coreSheet.cssRules].flatMap((layerRule) => [...layerRule.cssRules ?? []]).filter((frameRule) => frameRule instanceof CSSKeyframesRule).map((frameRule) => frameRule.name)), styleText = [...styleSheet.cssRules].map((layerRule) => layerRule.cssText).join("\n");
		assertEqual(["mlt-rise", "mlt-spin-out", "mlt-fold", "mlt-widen"].map((frameName) => [frameNames.has(frameName), styleText.includes(frameName)].join()), Array(4).fill("true,true"), "the frames and their use");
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
