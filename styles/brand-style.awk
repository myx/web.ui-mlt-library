## brand-style.awk -- takes a style on stdin and BRAND_BACK, BRAND_FRONT, BRAND_PANE and BRAND_INK, each `#rrggbb` or empty, and gives the style with one more rule: the colours of the brand on the root element.
## The rule is what `brandProperties` of src/mlt261-styles/brand.js gives for these colours, and test/brand-style.test.sh holds the two together: a change of one goes into both.

function colourPart(colourCode, digitPlace) {
	colourCode = tolower(colourCode);
	return ( index("0123456789abcdef", substr(colourCode, digitPlace, 1)) - 1 ) * 16 + index("0123456789abcdef", substr(colourCode, digitPlace + 1, 1)) - 1;
}

function channelLight(colourCode, digitPlace, channelLevel) {
	channelLevel = colourPart(colourCode, digitPlace) / 255;
	return channelLevel <= 0.04045 ? channelLevel / 12.92 : ( ( channelLevel + 0.055 ) / 1.055 ) ^ 2.4;
}

function lightOf(colourCode) {
	return 0.2126 * channelLight(colourCode, 2) + 0.7152 * channelLight(colourCode, 4) + 0.0722 * channelLight(colourCode, 6);
}

function plainInk(backCode) {
	return lightOf(backCode) > 0.179 ? "#000000" : "#ffffff";
}

function readableInk(wantedCode, backCode, leastContrast, wantedLight, backLight) {
	wantedLight = lightOf(wantedCode) + 0.05;
	backLight = lightOf(backCode) + 0.05;
	return ( wantedLight > backLight ? wantedLight / backLight : backLight / wantedLight ) >= leastContrast ? wantedCode : plainInk(backCode);
}

## with no ground given the browser chooses a light or a dark one, so a text needs an answer for each
function inkOnBack(wantedCode, leastContrast) {
	return brandBack != "" ? readableInk(wantedCode, brandBack, leastContrast) : "light-dark(" readableInk(wantedCode, "#ffffff", leastContrast) ", " readableInk(wantedCode, "#14161c", leastContrast) ")";
}

function mixColours(baseCode, addedCode, addedShare, digitPlace, basePart, mixedCode) {
	mixedCode = "#";
	for (digitPlace = 2; digitPlace < 8; digitPlace += 2) {
		basePart = colourPart(baseCode, digitPlace);
		mixedCode = mixedCode sprintf("%02x", int(basePart + ( colourPart(addedCode, digitPlace) - basePart ) * addedShare + 0.5));
	}
	return mixedCode;
}

## a later value of one property goes over the earlier one, in its place
function setProperty(propertyName, propertyValue) {
	if (!( propertyName in brandValues )) {
		brandNames[++nameCount] = propertyName;
	}
	brandValues[propertyName] = propertyValue;
}

{ print; }

END {
	brandBack = ENVIRON["BRAND_BACK"];
	brandFront = ENVIRON["BRAND_FRONT"];
	brandPane = ENVIRON["BRAND_PANE"];
	brandInk = ENVIRON["BRAND_INK"];
	if (brandBack != "") {
		isDark = plainInk(brandBack) == "#ffffff";
		inkCode = inkOnBack(brandInk != "" ? brandInk : isDark ? "#e9ecf3" : "#23262e", 4.5);
		titleCode = inkOnBack(brandFront != "" ? brandFront : isDark ? "#9db4ff" : "#1f3fb8", 3);
		commandCode = mixColours(brandBack, inkCode, 0.14);
		setProperty("color-scheme", isDark ? "dark" : "light");
		setProperty("--ui-back", brandBack);
		setProperty("--ui-login-back", brandBack);
		setProperty("--ui-raised", isDark ? mixColours(brandBack, "#ffffff", 0.06) : brandBack);
		setProperty("--ui-sunken", mixColours(brandBack, inkCode, 0.08));
		setProperty("--ui-ink", inkCode);
		setProperty("--ui-line", mixColours(brandBack, inkCode, 0.4));
		setProperty("--ui-title", titleCode);
		setProperty("--ui-pick", mixColours(brandBack, titleCode, 0.18));
		setProperty("--ui-command", commandCode);
		setProperty("--ui-command-ink", readableInk(inkCode, commandCode, 4.5));
	} else if (brandInk != "") {
		setProperty("--ui-ink", inkOnBack(brandInk, 4.5));
	}
	if (brandFront != "") {
		frontInk = lightOf(brandFront) > 0.3 ? "#000000" : "#ffffff";
		setProperty("--ui-front", brandFront);
		setProperty("--ui-front-ink", frontInk);
		setProperty("--ui-head", brandFront);
		setProperty("--ui-head-ink", frontInk);
		setProperty("--ui-main", brandFront);
		setProperty("--ui-main-ink", frontInk);
		setProperty("--ui-title", inkOnBack(brandFront, 3));
	}
	if (brandPane != "") {
		paneInk = plainInk(brandPane);
		setProperty("--ui-pane", brandPane);
		setProperty("--ui-pane-ink", paneInk);
		## the stripe goes away from the text, so the text is read on it as well as beside it
		setProperty("--ui-pane-stripe", mixColours(brandPane, paneInk == "#ffffff" ? "#000000" : "#ffffff", 0.16));
	}
	if (nameCount) {
		ruleText = ":root { ";
		for (nameNumber = 1; nameNumber <= nameCount; nameNumber++) {
			ruleText = ruleText brandNames[nameNumber] ": " brandValues[brandNames[nameNumber]] "; ";
		}
		print ruleText "}";
	}
}
