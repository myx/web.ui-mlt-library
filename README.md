# ui-mlt-library

MLT draws what a person sees and touches in a web application: screens, menus, buttons, forms, tables, dialogs, looks and languages. An application describes these as data, and MLT draws them, moves the focus, answers the keys and says which command was pressed.

It is plain ES modules and stylesheets, with no dependencies and no build step for the application. It runs in the browsers of the middle of 2024 and later.

Audience: developers who consider MLT for an application, or start with it.

## What it holds

| Folder in `src/` | Holds |
|---|---|
| `mlt261/` | The plane with its screens, menus, buttons, commands, items, links, lists, trees, searches, conversations and outputs |
| `mlt261-forms/` | Forms built from a declaration, with their fields and choosers, and the basic dialogs |
| `mlt261-blocks/` | The blocks of an answer: text, Markdown, records, tables, lists, steps, tabs, figures, charts and more |
| `mlt261-styles/` | Five styles, one file each, and the brand of an organisation over them |

MLT knows no service, no storage and no address line. For these there is MPA, in the project `ui-mpa-library`: connection, session, sign-in, model and kept files. Neither needs the other, and an application may use one alone.

## A first page

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Lamps</title>
<link rel="stylesheet" href="mlt261/mlt.css">
<link rel="stylesheet" href="mlt261-forms/mlt-forms.css">
<link rel="stylesheet" href="mlt261-styles/mlt-style-baseline.css">
<link rel="stylesheet" href="mlt261/mlt-lang-en.css">
<link rel="stylesheet" href="mlt261-forms/mlt-forms-lang-en.css">
<template id="mlt-modal-plane"><modal-plane class="-lt-screen-events" mlt-click="click-button-close"></modal-plane></template>
<template id="mlt-modal-center-box">
	<modal-screen class="-lt-modal-center-box">
		<modal-head class="-lt-modal-center-box"><header-body></header-body><header-side><button class="button-close" data-i="close" mlt-click></button></header-side></modal-head>
		<modal-body class="-lt-modal-center-box -ui-scrollable"><view-image></view-image><view-text></view-text></modal-body>
	</modal-screen>
</template>
</head>
<body>
<plane>
	<screen>
		<screen-head><header-body>Lamps</header-body><header-side><button class="button-add" data-i="add" mlt-click="add"></button></header-side></screen-head>
		<screen-body><index-list></index-list></screen-body>
	</screen>
	<noscript><screen class="javascript"><screen-head><header-body>Lamps</header-body></screen-head><screen-body><view-image data-i="warn"></view-image><view-text class="javascript"></view-text></screen-body></screen></noscript>
</plane>
<script type="module">
import { Plane, TemplateSet, itemNode, syncList } from "./mlt261/index.js";
import { basicDialogs } from "./mlt261-forms/index.js";

const templates = new TemplateSet();
templates.adopt(document);
const plane = new Plane(document.querySelector("plane"), { templates });
plane.addDialogs(basicDialogs());

let lampList = [{ id: 1, name: "Hall" }, { id: 2, name: "Kitchen" }];
const drawLamps = () => syncList(document.querySelector("index-list"), lampList, { build: ({ id, name }) => itemNode({ icon: "info", name, command: "pick", argument: id }) });
drawLamps();

plane.onCommand(async ({ detail: { command, target } }) => {
	if (command === "pick") {
		plane.say(`Lamp ${target.dataset.arg}`);
	} else if (command === "add") {
		const answer = await plane.openDialog("ask-value", { title: "A new lamp", fields: [{ name: "place", kind: "string", label: "Place", required: true }] });
		if (answer) {
			lampList = [...lampList, { id: lampList.length + 1, name: answer.values.place }];
			drawLamps();
		}
	}
});
</script>
</body>
</html>
```

Save it as a file in `src/`, and open it through the server of "Test" below: a browser loads no module from `file:`. `example/` of `ui-mpa-library` is a whole application on both libraries, with a sign-in and a service, and its `docs/application.md` goes from an empty folder to a built application.

## Take it into an application

1. Take the folders it needs, all of one version: from a CDN by address, or as a copy beside the page.
2. From another host, the page's content security policy allows that host for scripts, styles and images, and the host answers with `Access-Control-Allow-Origin`, because modules are always loaded with CORS.
3. Put the link of the style and a `<noscript>` with a whole screen into the page itself, so both work with no script.
4. Put the layout of the application in the layer `mlt.app`, map its things to the tones of the style, and leave every other colour to the style.

One folder is one version, and its name is the version. A published version is not changed in a way that breaks its users: such a change goes into a new folder, and an application moves when it chooses to.

## Which part for which page

| Page | Parts |
|---|---|
| Overview | `PanelBoard` with `figures`, `gauges`, `chart`, `states` and `ranked` in its panels |
| Schedule | `ItemCalendar`, the blocks `calendar` and `day-strip`, the fields `clock`, `day`, `moment` and `week` |
| Spending, use over time | `chart`, `heat-calendar`, `state-bands`, `table` |
| Work and its stages | `SectionList`, `TreeList`, `StageBoard`, a `table` with a menu for each row |
| A subsystem and its tasks | `steps`, `OutputView`, the states, `commandButtons` |
| A person, a product, a contact | The block `card`, `record` |
| Problems | `problemNode`, the block `message` |
| Settings of the interface: language, look, side of the menu, size of the text | `interfaceMenu` |
| Help and manuals | `markdown` with contents and a find, `TreeList`, `FindBox` |
| Settings | `Form`, the blocks `record` and `settings`, the kind of value `secret` |

## Documents

| Page | What it says |
|---|---|
| [docs/page.md](docs/page.md) | The setup of a page, the plane, screens, windows, states, motion |
| [docs/commands.md](docs/commands.md) | Buttons, commands, menus and panels |
| [docs/controls.md](docs/controls.md) | Items, links, lists, trees, searches, conversations, outputs, boards, tables of records, steps |
| [docs/forms.md](docs/forms.md), [docs/fields.md](docs/fields.md) | Forms, and every kind of field |
| [docs/dialogs.md](docs/dialogs.md) | The dialogs, by their IDs |
| [docs/blocks.md](docs/blocks.md), [docs/values.md](docs/values.md) | The blocks of an answer, and how a value is written |
| [docs/documents.md](docs/documents.md) | A reader document, its HTML source for a converter or save, and its plain text for a log |
| [docs/charts.md](docs/charts.md) | Charts: their data, their forms, their controls, and pointing at a moment |
| [docs/gauges.md](docs/gauges.md) | Values of now against their limits |
| [docs/parts.md](docs/parts.md) | What fills a whole, in one bar |
| [docs/heat.md](docs/heat.md) | A calendar of heat, days by weeks or hours by the days of the week |
| [docs/strip.md](docs/strip.md) | The strip of what comes, a day on one line of time with now marked |
| [docs/ranked.md](docs/ranked.md) | The greatest few, and the Rest |
| [docs/states.md](docs/states.md) | A grid of states, the worst first, and bands of states over time |
| [docs/elements.md](docs/elements.md) | An element of your own, its name, and the bus between the parts |
| [docs/styles.md](docs/styles.md) | Styles, languages, brand, and a style of your own |
| [docs/override.md](docs/override.md) | How an application replaces any of these by its ID |
| [docs/planned.md](docs/planned.md) | What is to come |

`MAGIC.md` is for those who change the library itself.

## Check an application

```sh
python3 check-application.py <folder of the application>
```

It reads the scripts there and names each element that they make by hand while MLT has a control for it, with its line and the control: `shop.js:74 button: buttonNode`. It exits 1 where it finds one. Pages are not read, and neither are the folders of MLT beside the scripts.

A control of your own, such as one in a kind of field, may need a plain element. Its line then says why: `// mlt-own: a slider for the kind of field "stars"`.

Leave out a whole script with `--leave-out <script>`, once for each, by the name the check shows: `--leave-out maker/sign-in.js`. This is for a script of another maker, and for one that runs with no library, such as that of a page for a fault. A name that no script has stops the check, so a script that was renamed is read again.

## Test

One command runs every test page in the WebKit of macOS, and exits non-zero on a failure:

```sh
python3 test/run-tests.py
```

It also takes the pages to run, such as `forms.html`. With none it checks `src/mlt261/library-files.txt` too, the list of every published file with its hash. `python3 build-library-files.py` writes that list, after any change in `src`. `saturate-style.test.sh` and `brand-style.test.sh` test the programs that change a built style.

For a look in any browser, serve the pages:

```sh
python3 test/run-tests.py --serve
```

Then open `http://127.0.0.1:8262/ui-mlt-library/test/`, and `forms.html`, `blocks.html`, `styles.html` or `sync-list.html` beside it. Each page lists its tests, and its title starts with `PASS` or `FAIL`. `looks/index.html` shows every decoration in every style, and `looks.html` fails while a kind of block or of field has no sample there. `src/mlt261/demo.html` tests the published entry point alone. `looks/live.html` has a menu and a box that open: its address takes `style=<name>`, `scheme=dark`, and `moving` for motion where the system asks for less.
