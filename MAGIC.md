# MAGIC.md — ui-mlt-library

Maintainer notes for this package: what matters when you change the code, and that the code, the help and the docs do not readily tell you. Each entry has a name to cite and states what holds now.

## What goes where

Maintainer notes for the MLT library. How to use it, test it and integrate an application is in `README.md`, and in the `README.md` of each folder in `src`.

- The project belongs to the workspace `util.repository-myx`. Its applications take it from there, and hold no other version of it.
- The library holds what any application could use. A word, a colour or a screen of one service stays in that service's application.
- `src/<folder>` is served as it stands. Anything that must not be public stays outside `src`.
- The CSS is three blocks: the engine (`src/mlt261/mlt.css` and the sheets of the other libraries), the style, the brand. A change belongs to the first block that can hold it alone. Behaviour and geometry of an element go to the engine, appearance to the style, and the values of one organisation to the brand.
- An application that keeps the files beside its page has exact copies of them. A change is made and tested here first, and the changed files are then copied.

## MLT and MPA

This project holds MLT alone. MPA is a project of its own beside it, `ui-mpa-library`, and holds what most applications need besides their interface. An application takes each from its own project.

- **MLT draws and routes.** It holds all a person sees and touches: styles, screens, planes, menus, buttons, links, values, blocks, forms, fields and their choosers, the basic dialogs, and which press is which command.
- **MPA is all else that most applications need.** It holds logic, input and output, and flow: connection, messages, session, model, caches, sign-in and confirmation flows, addresses, worker, install, and the state of the view that the service steers.
- **The application** holds what is its own: its lists, commands, screens, words and the dialect of its service.
- The test of a piece: an element or a style makes it MLT. The service, the storage, the clock or the address line makes it MPA. Where it needs both, it is two pieces with a contract between them.
- Neither imports the other, and no code here names MPA. The application makes both and hands one to the other, so each is tested alone. `syncList` stands here, because it draws a list from records.
- **Everything that may be replaced has an ID**: a command, a kind of field, a kind of block, a form, a dialog, a state. It is defined once and used by the ID. The layers are MLT, MPA, the application, then the part of a project, and a later one takes an ID over or adds one. New kinds of thing follow the same form, `add<Kind>({ <id>: <definition> })`.
- The icon and the words of a command stand in MLT or in the language file of the application, and its action in MPA or the application. They meet by the ID, so MPA knows no look.
- `Open` shows a subject inside the application and never leads the page away. `Open in a new tab` goes to its own site. `Address` is an entry only for what no tab opens, never beside the second.
- An address that is known is used at once, with no request. The service is asked only for one that it must make, by the command of that kind of subject.
- The design, the contracts and the order of the moves are S118 of the epic `epic-blueprint-20261228T1820Z-mlt-library`. The floor both are measured by is S117 there.

## Styles

- `styles/styles.list` has one line for each style: its name, then its folders in `styles/source`, in the order they are joined. A later folder overrides an earlier one inside the same layer.
- `shared` is in every style. `tones` gives colours to the kinds of things, and `heads` gives them to the heads of blocks. Only a style that wants them lists them.
- A folder has a part for each aspect it sets: `element.css`, `layout.css`, `decor.css`, `colour.css`. A property stands in the part of its own aspect. The test refuses it anywhere else, because a customer who overrides one aspect must keep the other three.
- What each style is for decides what may go into it:
  - `baseline` is the default and the richest. A new decoration starts here. The table of its decorations is in S117 of the epic.
  - `simple` is `baseline` for a weak browser. It takes no gradient, soft shadow, filter, transform or movement, and the test holds it to that.
  - `desktop` is for a professional with a mouse and a large screen. Its dense sizes stand behind `pointer: fine` and a width, so a phone gets the common sizes.
  - `boring` is for a company: square, bare, greys and one colour. It takes no tones.
  - `soft` is a variation, with round corners and light shadows.
- `styles/saturate-style.awk` takes a built style, never a source. It tells a text or a state from a ground by the name of the property: `color`, `-ink` at the end, `--ui-title`, `--ui-ok`, `--ui-ask`, `--ui-bad`, `--tone-danger`, and the state screens by their class. A new property that must keep its colour gets a name of this form, or its place in the program and in its test.
- The built files are kept in the project, so an application needs no build to use a style. `styles/build-styles.sh` makes them, and a change to a source is not done until it has run.

## Traps

- A rule that sets a background and leaves the text colour to another block can become unreadable under a brand. Set both in the same rule.
- A brand sets inline properties on the root element, so they win over every layer.
- A shadow on a masked picture is cut by its mask. It is given to the element around the picture.
- `el()` refuses `data:` and `blob:` addresses. A picture kept as data is drawn by `valueNode` with the kind `image`.
- The tests run in a view that is not on screen, where `requestAnimationFrame` never comes. A test waits by a timer.
- WebKit now and then never reports that a frame has loaded. A test that waits for a frame puts a limit on the wait and asks again.
- A new test is run once against a copy with the fault in it, and must fail there: `index.html?library=<folder>` names the copy.
- The picture of an element with `data-i` or `data-icon` takes its `::before`, so a word of the language never stands there. The base rule of the pictures has an empty mask: a name with no picture would else be a filled square. An application that writes that rule again with a bare `mask` brings the square back.
- A rule of the layout that an application has too, in its own layer, changes nothing there. The Hub has such copies, so a repair here is seen in the Hub only once its copy is gone.
- A test that adds a stylesheet and fails leaves it in the page. The cases after it may then fail too, so the first failure is read first.
- `test/run-tests.py` and `test/run-page.js` have copies in `ui-mpa-library`. A repair of one goes into both. `python3 -m http.server` drops some of the many files of a page, and `run-tests.py --serve` does not.
- A motion has a case that runs it: `forceMotion` lifts the wanted rules out of their query, and `finishMotion` ends them, because no frame is drawn offscreen. A case that only reads the rules passed for a box that never grew. `getAnimations` finds nothing on a node that is not in the page yet, so a motion is asked for after the node stands there.
- A wait for the animations of a node leaves out those with no end. A turning picture inside would else hold the node for ever.

## Open

- The export to the CDNs is declared in `project.inf`, one line for each folder of `src`, and no build has run with it. The tree is not published to its repository yet: S102 of the epic. A new folder of `src` gets its line.
- The source of an export line ends with a slash. Without it the build puts the folder inside itself.
- The build that prepares the page of an application from its settings is planned. It will be a package of its own, not a part of this library.
