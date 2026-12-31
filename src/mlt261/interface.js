// The menu of the settings that belong to this browser and to no person. See docs/commands.md, "The menu of the interface".

const SIZE_RANGE = { min: 80, max: 150, step: 10 };

/**
 * Gives the function that makes the menu, for the list of a `MenuStack`, and brings back what was chosen before.
 * `language` and `look` are `{ channels, labels }`: the sheets that change together, and the choices by name. `keptValues` has `get(name, fallback)` and `set(name, text)`.
 */
export function interfaceMenu(menuPlane, { language: { channels: languageChannels, labels: languageLabels } = { channels: [], labels: {} }, look: { channels: lookChannels, labels: lookLabels } = { channels: [], labels: {} }, keptValues, drawMenu, blocks: ownBlocks = [] }) {
	const rootNode = document.documentElement, languageNames = Object.keys(languageLabels), lookNames = Object.keys(lookLabels), chosenTexts = new Map(), heldTexts = new Map();
	const swapSheets = (sheetChannels, sheetName) => Promise.all(sheetChannels.map((sheetChannel) => sheetChannel.apply(sheetName)));
	// `startText` is what holds for a person who chose nothing. `firstText` is applied then, where the page itself does not have it yet
	const settingRules = {
		"interface-language": {
			keptName: "language", firstText: "", startText: () => "", isKnown: (languageName) => languageName === "" ? languageNames.length > 0 : languageNames.includes(languageName),
			async take(languageName) {
				const shownName = languageName || (navigator.languages.flatMap((languageTag) => [languageTag, languageTag.split("-")[0]]).find((wantedName) => languageNames.includes(wantedName)) ?? languageNames[0]);
				await swapSheets(languageChannels, shownName);
				rootNode.lang = shownName;
			}
		},
		"interface-look": { keptName: "look", startText: () => lookNames[0], isKnown: (lookName) => lookNames.includes(lookName), take: (lookName) => swapSheets(lookChannels, lookName) },
		"interface-side": {
			keptName: "menu-side", startText: () => getComputedStyle(rootNode).getPropertyValue("--lt-pane-start").trim() === "1" ? "start" : "end", isKnown: (sideName) => sideName === "start" || sideName === "end",
			take: (sideName) => rootNode.style.setProperty("--lt-pane-start", sideName === "start" ? "1" : "0")
		},
		"interface-size": {
			keptName: "text-size", startText: () => "100", isKnown: (sizeText) => Number(sizeText) >= SIZE_RANGE.min && Number(sizeText) <= SIZE_RANGE.max,
			take: (sizeText) => rootNode.style.setProperty("--lt-text-size", String(sizeText / 100))
		}
	};
	const chosenText = (settingName) => chosenTexts.get(settingName) ?? settingRules[settingName].startText();

	for (const [settingName, { keptName, firstText, isKnown, take: takeText }] of Object.entries(settingRules)) {
		const keptText = [keptValues.get(keptName), firstText].find(isKnown);
		if (keptText !== undefined) {
			chosenTexts.set(settingName, keptText);
			heldTexts.set(settingName, keptText);
			takeText(keptText);
		}
	}

	menuPlane.onCommand(async (commandEvent) => {
		const { command: settingName, target: pressedNode, data: commandData } = commandEvent.detail;
		if (!Object.hasOwn(settingRules, settingName)) {
			return;
		}
		// an application may close its box at a command it does not know
		commandEvent.stopImmediatePropagation();
		const { keptName, isKnown, take: takeText } = settingRules[settingName], wantedText = commandData?.text ?? pressedNode?.dataset.arg;
		if (!isKnown(wantedText)) {
			return;
		}
		chosenTexts.set(settingName, wantedText);
		drawMenu();
		try {
			await takeText(wantedText);
			heldTexts.set(settingName, wantedText);
			keptValues.set(keptName, wantedText);
		} catch (takeError) {
			// some sheets of a language may have come and others not, so all go back to the last choice that came whole
			if (chosenText(settingName) === wantedText) {
				const heldText = heldTexts.get(settingName) ?? settingRules[settingName].startText();
				chosenTexts.set(settingName, heldText);
				takeText(heldText);
			}
			throw takeError;
		} finally {
			drawMenu();
		}
	});

	const choiceEntries = (settingName, choiceLabels) => Object.entries(choiceLabels).map(([choiceName, choiceLabel]) => ({ id: settingName, argument: choiceName, label: choiceLabel, isChosen: chosenText(settingName) === choiceName }));
	const sideEntry = (sideName) => ({ id: `interface-side-${sideName}`, command: "interface-side", argument: sideName, isChosen: chosenText("interface-side") === sideName });
	return () => ({
		id: "interface", icon: "interface",
		blocks: [
			languageNames.length > 1 ? [{ id: "interface-languages", isHeading: true, icon: "language" }, { id: "interface-language", argument: "", isChosen: chosenText("interface-language") === "" }, ...choiceEntries("interface-language", languageLabels)] : [],
			lookNames.length > 1 ? [{ id: "interface-looks", isHeading: true, icon: "palette" }, ...choiceEntries("interface-look", lookLabels)] : [],
			[{ id: "interface-sides", isHeading: true, icon: "menu" }, sideEntry("end"), sideEntry("start")],
			[{ id: "interface-size", isGauge: true, icon: "letters", value: Number(chosenText("interface-size")), unit: "%", ...SIZE_RANGE }],
			...ownBlocks
		]
	});
}
