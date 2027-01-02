# The page, its planes and screens

How a page is set up on MLT, and how its screens open, close and answer. Back to [README.md](../README.md).

Audience: developers who build an application with MLT.

## Set up a page

A page links the stylesheets, holds the templates and has one `plane`:

```html
<link rel="stylesheet" href="mlt261/mlt.css">
<link rel="stylesheet" href="mlt261-forms/mlt-forms.css">
<link rel="stylesheet" href="mlt261-blocks/mlt-blocks.css">
<link rel="stylesheet" href="app.css">
<link rel="stylesheet" id="look" href="mlt261-styles/mlt-style-baseline.css">
<link rel="stylesheet" href="mlt261/mlt-lang-en.css">
<link rel="stylesheet" href="mlt261-forms/mlt-forms-lang-en.css">
```

```js
import { Plane, TemplateSet } from "./mlt261/index.js";

const templates = new TemplateSet();
templates.adopt(document);
const plane = new Plane(document.querySelector("plane"), { templates, contextTemplate: "context-pane" });
```

- Copy the templates from `src/mlt261/mlt-templates.html` into the page. The library loads no template from an address.
- An import names the file with its ending `.js`. A bare name such as `"mlt261"` needs an import map.
- The server sends `.js` with a JavaScript type. A browser refuses a module that comes as `text/plain`.
- Do not set `html { font-size }`. The sizes of the library count from it. For larger or smaller text set `--lt-text-size` on the root element, a factor such as `1.2`. What a finger needs stays as large as it is.
- `--lt-clickable-sz` is the height that a finger needs, or less for a mouse. A `.command` and the buttons in `view-commands` and `form-commands` are at least as high in every style, but for the rows of `desktop` on a wide screen with a mouse. Give it to a button of your own as `min-block-size`.

| Template | Used by |
|---|---|
| `mlt-focus-plane` | `ScreenFocuser` |
| `mlt-modal-plane` | `ScreenBlocker`, the dimmed layer under a box |
| `mlt-modal-center-box` | `ScreenModal`, and so every dialog |
| `mlt-context-pane` | The pane of the menus, where `contextTemplate` names it |
| `mlt-screen-plain` | `ScreenNamed`, and the screens of a state |

`TemplateSet` takes every `<template>` whose ID begins with `mlt-`. `adopt(root)` may be called again, and a later template of one ID takes the place of the first. `new TemplateSet({ prefix })` takes another beginning than `mlt-`. `get(name)` gives a copy, by the name without `mlt-`.

### Before the script runs

The first screen stands in the page itself. With the class `loading` it is all in greys, so nobody takes it for a state of the service:

```html
<plane><screen class="loading"><screen-body><view-image data-i="connect"></view-image><view-text class="loading"></view-text></screen-body></screen></plane>
```

Put a whole screen into a `<noscript>` inside the plane too. It is drawn by the stylesheets alone, the words included, in the look of the style:

```html
<noscript><screen class="javascript"><screen-head><header-body>Lamps</header-body></screen-head><screen-body><view-image data-i="warn"></view-image><view-text class="javascript"></view-text></screen-body></screen></noscript>
```

Name the first pictures in the head of the page, so the first screen is whole at once: `<link rel="preload" href="mlt261/i/connect.svg" as="image">`.

### Browser floor

**The browsers of the middle of 2024 and later.** The youngest thing that nothing works without is `light-dark()`, by which the styles write their colours.

`mlt-check.js` tells a person whose browser misses something. It is a plain script, which an old browser can run. It stands after the plane and before the module of the application:

```html
<plane>…</plane>
<plane-obsolete hidden>Your own words, in the languages of your page.</plane-obsolete>
<script src="mlt261/mlt-check.js"></script>
```

It hides the plane and shows `plane-obsolete`, or an English sentence where the page has none. It sets `data-browser="obsolete"` on the root element, and a `Plane` made there throws. The state `obsolete` is another thing: a page that is too old for its service.

### Layers of the stylesheets

State this order in the first stylesheet of the application:

```css
@layer mlt.reset, mlt.metrics, mlt.layout, mlt.state, mlt.motion, mlt.app, mlt.look.element, mlt.look.layout, mlt.look.decor, mlt.look.colour, mlt.custom, mlt.lang;
```

The layout of the application goes into `mlt.app`, and rules of a customer into `mlt.custom`. A later layer wins, with no `!important`. The look is in [styles.md](styles.md).

## The plane

A plane is one root with one stack of screens.

| Member | What it does |
|---|---|
| `enter(screen)` | Opens a screen. Every open one with the same priority or a lower one goes first. The new one takes the focus, unless a part of it has it already, so the next Tab goes to its first control |
| `closeModal()` | Closes the box on top, with no question |
| `view`, `screen` | The screen on top, a box included. The full screen, below any box |
| `openDialog(id, data)`, `addDialogs({ <id>: open })` | See [dialogs.md](dialogs.md) |
| `openState(name)`, `addStates({ <name>: open })` | See "States" |
| `showConnection(word)` | See "The connection" |
| `showLine(id, { text, level, command, argument })` | See "A line that stays" |
| `command(name, node, data)`, `onCommand(handler)` | Raises a command, and hears each one. See [commands.md](commands.md) |
| `waitFor(node, promise)` | Marks what was pressed with `aria-busy` until the promise settles. The same press raises nothing meanwhile, until something else is pressed |
| `say(...parts)` | Tells shortly that something is done, for the eye and for a screen reader. Texts or elements, for four seconds or until the next press or key, which does its own work too |
| `showBalloon({ text, level }, actNode)`, `clearBalloons()` | Tells a news over any screen, and takes them all away. See [controls.md](controls.md), "A balloon" |
| `windows`, `onWindows(handler)` | See "Windows" |
| `context`, `contextBody` | The pane of the menus, and the place its content goes into |
| `openContext()`, `closeContext()`, `isContextOver` | Opens and closes the pane. Says whether it is open and lies over the page. See "The pane of the menus" |
| `contextClass(name, isActive)`, `contextShown()` | Puts a class on the pane. Says whether the pane is in sight |
| `focusedElement`, `focusElement(node)` | The chosen thing of the open screen |
| `signal` | For listeners that end with the plane |
| `destroy()`, `reset()` | Takes off the listeners and the screens. `reset` also puts back the markup the page came with |

```js
plane.onCommand(({ detail: { command, target } }) => {
	if (command === "save") {
		plane.waitFor(target, service.save().then(() => plane.say("Saved")));
	}
});
```

## Screens

| Class | What it is |
|---|---|
| `ScreenFullView` | A full screen. A class of your own extends it, and gives its `name` |
| `ScreenNamed` | A full screen with a picture, a text and buttons, with no class to write |
| `ScreenModal` | A box over the screen, on a dimmed layer. `new ScreenModal(templates, templateName)` draws it from another template than `modal-center-box`. The rest of the page but the balloons is `inert` while it is open |
| `ScreenInitial` | The markup that the page came with. The plane makes it. It is seen under a box, and hidden once a full screen covers it |
| `ScreenBlocker`, `ScreenFocuser` | The dimmed layer, and the ring around the chosen thing |
| `ScreenAbstract` | What all of them share |

```js
class OrderScreen extends ScreenFullView {
	constructor(templateSet, orderData) {
		super();
		this.screen = templateSet.get("order");
		setText(this.screen.querySelector("header-body"), orderData.name);
	}
	get name() { return "order"; }
}
plane.enter(new OrderScreen(templates, orderData));
plane.enter(new ScreenNamed(templates, "welcome", { icon: "info", buttons: ["add"] }));
```

- The words of a `ScreenNamed` stand in the stylesheet of the language, as `view-text.<name>::after`. Its `buttons` are names of the set, and each raises its name as the command.
- The body of the page has the class `screen-<name>` while a full screen is there.
- A `ScreenModal` is called by what stands in the `header-body` of its template, for a screen reader. A template of your own keeps that element.

### The application layout

After `onCreate()`, a `ScreenFullView` has `layout`. Its `menu`, `content` and `status` are `Container`s where the screen's template has `header-side`, `screen-body` and `screen-foot`.

- The three regions carry `data-layout-region` = `menu`, `content` or `status`. A stylesheet can select those stable names to change the layout and its elements.
- `layout.menu.setContent(node)` replaces the menu area, `layout.content.setContent(node)` replaces the screen content, and `layout.status.setContent(node)` replaces the status area.
- Replacing the content keeps the status region and its content.

| Override | When it is called |
|---|---|
| `onCreate()` | Before the screen is shown the first time, and once more where it is entered again after `onDestroy()`. Call `super.onCreate()` |
| `onEnter()` | Each time it becomes the open one, also when a box over it has closed. Call `super.onEnter()` |
| `onLeave()` | A box opens over it, or another screen takes its place |
| `onDestroy()` | It leaves its stack, also a window that is kept. Call `super.onDestroy()` |
| `onEvent(command, data, node)` | A command was raised. With `true` it goes no further |
| `takeMessage({ command, arguments })` | The service pushed a message while the screen is open. Answer `true` where the screen took it |

`PRIORITY` holds the numbers of the stack: `MODAL` 1000, `BLOCKER` 2000, `FOCUSER` 3000, `VIEW` 3100 and `INITIAL` 9999.

### Windows

A screen with `isKept = true` is a window. It stays in the page, out of sight, while another one is shown. A frame, a half-typed text and a scroll are then as they were when it is entered again.

- `plane.windows` lists them in the order they were opened, as `{ screen, isShown }`.
- `plane.onWindows(handler)` hears when one is opened, shown, put out of sight or let go. The event has the same list in `detail.windows`.
- `screen.release()` lets a window go. A box over a window changes nothing in it.

### States

`plane.openState(name)` opens the screen of a state:

| Name | Its command |
|---|---|
| `connecting`, `unknown` | None |
| `offline`, `error` | `retry` |
| `obsolete` | `refresh` |

`plane.addStates({ <name>: (plane) => plane.enter(…) })` replaces one or adds one. A name that nobody added is an error.

### The connection

`plane.showConnection(word)` puts the word on the plane as `data-net`. While it is `offline` or `connecting`, a line at the foot of the screen says so, with a button that raises `retry`. The screen ends above the line, so nothing is covered, and the head keeps its place and its buttons. The line stays away while the screen of that state is open.

### A line that stays

`plane.showLine(id, data)` puts a line at the foot of every screen, the one for nobody signed in too. It stays until it is closed, so use it for what a person must see and may answer later. The screen ends above it, and nothing is covered.

```js
plane.showLine("new-version", { level: "info", command: "new-version" });
const closeLine = plane.showLine("look", { text: "You see the page as Ada", command: "look-end" });
```

- Its words stand in the language file, `net-line.<id> > span::after`. `text` is data, such as a name. Those of `new-version` come with MLT.
- `level` is one of the [levels](controls.md#levels). With none it has the colour of the line of the connection, and no picture.
- `command` gives it one button, which raises that command with `argument`. With none it has no button.
- The same `id` again takes the place of its line. Lines of other names stand one under another, with that of the connection the lowest. Keep them few, because each takes room from the page.
- The call gives a function that closes the line. A press on its button does not close it.
- A text longer than two rows is cut.

### The line of the organisation

`plane.showFootLine("Lamps and Sons")` gives the line once for the whole application, a plain text. Each `<screen-foot></screen-foot>` shows it, small and centred. Place one as the last child of the `screen-body` of each screen that shall have it. It stands at the bottom of a short page and after the end of a long one, and leaves the rest of the page where it is. So the page itself scrolls: give the `screen-body` the class `-ui-scrollable`. A part with that class that stands right before the foot then scrolls with the page, not by itself. With no text or an empty one, nothing is drawn. Another part of the foot, such as a link, is a child of the `screen-foot`, and stands beside the text.

### A menu for a tester

`testerMenu` shows each screen without causing it. Give it only to who tests, for instance behind a word in the address:

```js
const readTester = testerMenu(plane, { dialogs: { "confirm-word": { word: "hall" } }, drawPage: () => plane.enter(new HallScreen()) });
menu.show(() => [...hallMenus(), readTester()]);
```

- It draws every state and every dialog the plane knows, those of the application among them. `dialogs` has what a dialog needs, by its ID.
- It sets the word of the connection, and changes nothing of the connection itself.
- It says the size of the page and which of the queries of a stylesheet hold, such as `(pointer: coarse)`. `menu.draw()` reads them again.
- `drawPage()` shows the page again after a state. With none there is no such entry.
- `blocks` are your own entries, for instance one that clears what the browser keeps.
- Call `testerMenu` once for a plane. The function it gives makes the menu at each drawing.

### Steps back

`BackSteps` makes the Back of the browser, and the key of a phone, close what lies on top:

```js
const backSteps = new BackSteps({ signal: plane.signal, readDepth: () => plane.view.isModal ? 1 : 0, stepBack: () => { plane.closeModal(); return true; } });
backSteps.update();
```

- `readDepth()` says how many things are open that can be closed. `stepBack()` closes the one on top, and answers `false` where it stays open.
- Call `update()` when something was opened or closed. The address of the page does not change.

## Build elements

| Call | For |
|---|---|
| `` html`<b class="new"></b>` `` | Markup of your own. It throws on any `${}` |
| `el(name, props, ...children)` | An element with data in it. A child is a text, an element or a list. What is `null` is left out |
| `text(value)`, `setText(node, value)`, `frag(...children)` | A text, the text of an element, a fragment |
| `replaceChildren(node, ...children)`, `removeNode(node)` | The content of an element, and its end |
| `safeUrl(address)` | The address, or nothing where it is not allowed |
| `openTab(address)` | Opens a tab, and says whether the browser did |
| `saveFile(fileName, content, { type })` | Saves text or a Blob as a download, in the turn of a person's press |

**Never put data into markup.** What a service, a file or a person gives goes through `el` or `setText`, which make texts of it.

`el` keeps an address only of `https`, `mailto`, `tel`, and `http` of the page's own origin. A relative address counts from the page. `javascript:` and `data:` are dropped.

A page may ask for Trusted Types in its security policy: `require-trusted-types-for 'script'; trusted-types mlt-chrome`. `html` makes that policy at its first call, and it lets through no text but the one `html` parses. `installTrustedTypes(name)`, called before, gives it another name.

## Motion

The layer `mlt.motion` holds all of it, and a style tunes it in a later layer. All of it is off where the system asks for less motion, and while the page is out of sight: a browser holds motions still there, and what leaves would stay. Nothing waits for a motion, and a press during one counts at once.

| What | How it moves | Time in `mlt.css` |
|---|---|---|
| A screen | The new one fades in over the old one, which stays until then | 155 ms |
| A box and its dimmed layer | The box grows and shrinks, and the layer fades | 155 ms in, 175 ms out |
| The menu pane | Slides in and out, and the cover of the page behind it fades. Its sections, entries and cards unfold | 165 ms in, 225 ms out. What unfolds takes 155 ms |
| A button, an entry, a tile | Lifts a hair under the pointer, and gives under the press | 140 ms |
| The chosen tile | Stays lifted. In a narrow place with the pane open the other tiles are dimmed, with less motion too | 220 ms |
| A row of `syncList` | Comes, goes, and lights up once when it changed | 155 ms, and 700 ms for the light |

- The classes are `ui-appear` and `ui-disappear` for a screen and a box, and `ui-row-in`, `ui-row-out` and `ui-row-light` for a row. Each is taken off when its motion is over.
- A list that is drawn for the first time does not move, and neither do more than 20 rows at once.
- A row that goes stays in the page, `inert`, until its motion is over. Count the items, not the elements.

## The pane of the menus

The option `contextOver` of `Plane` says where the pane stands:

| `contextOver` | The pane |
|---|---|
| Not given | Stands beside the page while it is open, and the page gives it room |
| `"narrow"` | Lies over the page in a plane narrower than 800 px. In a wider one it always stands beside the page. One that stood there does not fall over the page when the plane gets narrow: it closes, and one that a person opened over the page stays |
| `"always"` | Lies over the page at any width |

A pane that lies over the page:

- Dims the page behind a cover, `pane-shade`, and keeps the pointer and the keyboard out of it.
- Closes by a press on the cover, which a screen reader names as the button "Close", by Escape, by `closeContext()` and by a new screen. A box opens over it and leaves it open.
- Has a head with the title "Menu" and a button that closes it, where the template `mlt-context-pane` holds an empty `<menu-head></menu-head>` right before the `context-body`. The head is not shown while the pane stands beside the page.
- Takes the focus, and gives it back as it closes.
- Has the width `--lt-pane-size`, which an application may set. It follows the size of the letters and of the plane, and is a tenth more where the pane lies over the page.

Count `isContextOver` as one step in the `readDepth` of `BackSteps`, so the Back button closes the pane too.

## Room on the screen

- The side of the menu pane is one value, so a person may choose it, as in the menu of `interfaceMenu` ([commands.md](commands.md)): `document.documentElement.style.setProperty("--lt-pane-start", "1")`. `--lt-pane-start: 1` stands the menu pane at the start of the line, the left in a left-to-right page. It is `0` by default, the end of the line.
- With `viewport-fit=cover` a page reaches behind the notch of a phone. The head and the body of a screen, and the pane, keep their content clear of it. A `screen-body` with a `padding-inline` of its own adds `--lt-room-start` and `--lt-room-end` to it.
