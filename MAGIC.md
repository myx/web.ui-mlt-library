# MAGIC.md — ui-mlt-library

Maintainer notes for this package: what matters when you change the code, and that the code, the help and the docs do not readily tell you. Each entry has a name to cite and states what holds now.

## What goes where

`README.md` is for who takes the library up, `docs/` for who builds with it, and this file for who changes it. Each thing is said in one of them. A folder of `src` has a short `README.md` that points to the pages.

- The project belongs to the workspace `util.repository-myx`. Its applications take it from there, and hold no other version of it.
- The library holds what any application could use. A word, a colour or a screen of one service stays in that service's application.
- `src/<folder>` is served as it stands. Anything that must not be public stays outside `src`.
- The CSS is three blocks: the engine (`src/mlt261/mlt.css` and the sheets of the other libraries), the style, the brand. A change belongs to the first block that can hold it alone. Behaviour and geometry of an element go to the engine, appearance to the style, and the values of one organisation to the brand.
- An application that keeps the files beside its page has exact copies of them. A change is made and tested here first, and the changed files are then copied.
- A change of what an application sees changes its page of `docs/` in the same work. What is only planned stands in `docs/planned.md` alone, and moves to its page once it is there.
- A comment in the source names a page and its heading. A heading that is renamed is searched for in `src` first.
- The test of what `src/` says about the browser floor is `mlt-check.js`: a new feature that nothing works without is added there and in `docs/page.md`.
- `src/mlt261/library-files.txt` is built by `build-library-files.py` from every file of `src`, and a worker of an application refuses a file that does not fit it. A change in `src` is not done until it has run, after every other build. The whole test run fails on a list that does not fit. The program has a copy in the other library, and a repair of one goes into both.
- A place that takes text alone, such as an `option` or an accessible name, gets the words of an element from `src/mlt261/option-words.js`. Nothing else reads the name of an option out of a stylesheet.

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

- **The plane is the bus.** `Plane.command` is the one way of a command, whoever raises it: a press, typing in a field with `mlt-input`, a message of a service, an element of the application by the event `mlt:command`, a person at the console. `raisedEvents` marks what a plane raised itself, so its own event is not taken for one from outside. A new part with a state speaks and listens there, and gets no channel of its own.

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
- `styles/brand-style.awk` writes the colours of a brand into a built style. It is `brandProperties` of `src/mlt261-styles/brand.js` once more, because no browser runs where a site is built. A change of one goes into both, and `test/brand-style.test.sh` compares them over many colours.
- **The colours of a chart are measured, not judged by eye.** There are nine for distinct sources and a grey for the rest, in each style, light and dark. `styles.test.js` holds each apart from its neighbour, with protanopia and deuteranopia too. Not every pair of the nine is, so a legend, a label or a table always stands beside the colour. Of the states every pair is held apart, and from the rest.
- The built files are kept in the project, so an application needs no build to use a style. `styles/build-styles.sh` makes them, and a change to a source is not done until it has run.
- A size of the text of the whole page, on `html` or `body`, is multiplied by `--lt-text-size`, in the engine and in a style. The test refuses one that is not, because the choice of a person would then do nothing in that style.

## Traps

- A rule that sets a background and leaves the text colour to another block can become unreadable under a brand. Set both in the same rule.
- A brand sets inline properties on the root element, so they win over every layer.
- A shadow on a masked picture is cut by its mask. It is given to the element around the picture.
- `el()` refuses `data:` and `blob:` addresses. A picture kept as data is drawn by `valueNode` with the kind `image`.
- The tests run in a view that is not on screen, where `requestAnimationFrame` never comes. A test waits by a timer.
- What changes a size while a `ResizeObserver` tells of sizes raises an error event on the window, and nothing in the page shows it. Such a change waits for a timer. A case counts the error events with a second observer around the part, as in `board.test.js`.
- WebKit now and then raises the same error for a watched part that has left the page, or whose screen is hidden. A part whose size the library watches is named in `src/mlt261/size-watch.js` and takes its observer as `sizeObserver`, so it is watched only while it is in the page and its screen is shown.
- WebKit now and then never reports that a frame has loaded. A test that waits for a frame puts a limit on the wait and asks again.
- A new test is run once against a copy with the fault in it, and must fail there: `index.html?library=<folder>` names the copy.
- The picture of an element with `data-i` or `data-icon` takes its `::before`, so a word of the language never stands there. The base rule of the pictures has the mask of `i/unknown.svg`: a name with no picture would else be a filled square. An application that writes that rule again with a bare `mask` brings the square back.
- A rule of the layout that an application has too, in its own layer, changes nothing there. The Hub has such copies, so a repair here is seen in the Hub only once its copy is gone.
- A test that adds a stylesheet and fails leaves it in the page. The cases after it may then fail too, so the first failure is read first.
- `test/run-tests.py` and `test/run-page.js` have copies in `ui-mpa-library`. A repair of one goes into both. `python3 -m http.server` drops some of the many files of a page, and `run-tests.py --serve` does not.
- A motion has a case that runs it: `forceMotion` lifts the wanted rules out of their query, and `finishMotion` ends them, because no frame is drawn offscreen. A case that only reads the rules passed for a box that never grew. `getAnimations` finds nothing on a node that is not in the page yet, so a motion is asked for after the node stands there.
- The test pages run in no window, so `document.hidden` is true there and a motion never ends by itself. `moveNode` ends each move at once on a page out of sight, so a case about a motion defines `document.hidden` as false. A case about memory needs a page that hoards on purpose beside it, and `top -stats mem`: the resident size falls as the machine swaps.
- A wait for the animations of a node leaves out those with no end. A turning picture inside would else hold the node for ever.
- The page of the test runner has no window in front, so no `:focus` matches in it. A case on a look with the focus reads the rule, and the look itself is seen in a browser.
- A search shows its cross by `:placeholder-shown`, so its input needs a placeholder, if only a space. `clearNode` and `hasGo` set it.
- A `visibility` that takes time as a part opens leaves the part hidden at the first moment, and a hidden part takes no focus. Let it take time only as the part closes. A machine that asks for less motion does not show the fault, so a case about the focus turns the motion rules on, as in `pane.test.js`.
- Plant a fault only in a copy of the whole project outside the repository, with a run of the untouched copy as its control. A fault planted here can be committed with the work.
- Before a publish that touches menus, forms or tables, run the sample page of the Hub in a copy that has the new files. Its cases read texts and elements that no case here reads.
- A counted time (`elapsed`) that left the page is held by `values.js` until its next count, a second later at most, and then let go. So a list drawn many times without a pause takes more memory for a moment, and that is no leak.
- The times and the numbers of `values.js` are written again by its one watcher of `lang`, and only while they stand in the page. A number is a text node of its own, never an element: beside an element, a text in a flex row becomes an item with a gap. A text that a script composes, such as a hint or an `aria-label`, stays in the old language. What changes nodes in place, as the redraw of a menu, replaces such a node: with new text in it, it would go back to its first value at the next change of the language. What keeps a drawn part while its data is the same must compare the language too, as `syncList` does, or write its values again at each update, as the blocks do.
- A button that its own press hides, removes or puts in again loses the focus, and the next Tab starts at the top of the page. Give the focus on before the button goes. A case focuses the button first, because `click()` alone does not.
- A place that scrolls cuts the ring of the focus. `--lt-ring-gap` draws it inside the buttons there. A new place that scrolls is added to the case on the ring in `test/styles.test.js`.
- The plane takes Escape on its way down. A part inside a plane that closes by Escape listens at the window or at the document, and leaves a key with `defaultPrevented` alone. A case of such a part stands in a real `Plane`.
- The focus cannot go to a node that is still `inert`, and nothing tells of it. A box notes what it holds before its layer comes, because the plane holds the page from then on.

## Open

- The folders of `src` stand in the CDN repository `myx/web-static-cdn.myx`, branch `master`, under `www-root`, byte for byte. They are laid there from `src`. `project.inf` declares the export, one line for each folder, and no build has run with it. A new folder of `src` gets its line.
- After a publish, compare what the address serves with `library-files.txt`, file by file.
- Two routers answer for `static.myx.nz`, and each takes a publish at its own time. One can be two publishes behind the other, and why is not known. A page that loads the library from there in between can get files of two versions.
- Its cache of a year is wanted and stays. A version in development changes under its URL, and a release gets a new one.
- `raw.githubusercontent.com` serves a script as `text/plain` with `nosniff`, so a browser runs no module from it. It is an address for a host to download from. A page needs an address that serves a JavaScript type and `Access-Control-Allow-Origin`.
- The source of an export line ends with a slash. Without it the build puts the folder inside itself.
- The build that makes an application ready for its hosts is `build-application.py` of `ui-mpa-library`. This library has none.
- The plan of the library is the epic `epic-blueprint-20261228T1820Z-mlt-library`: S102 for the way to the CDN, S106 for the controls, S117 for the floor that MLT and MPA are measured by, S118 for the split and the contracts.

## Rules of the source

- **The stylesheet lays out.** A position, a size or a place is a rule of CSS. Three things alone are measured and set by script: a panel at a thing (`panel.js`), a list that stays at its end or where a person reads (`end-list.js`), and the rows that a panel of a board takes (`board.js`). A fourth one needs its reason.
- **Markup and data go two ways.** `html` takes no `${}`, and `el`, `text` and `setText` make texts. No other `innerHTML` takes anything that came from outside.
- **Templates come with the page.** There is no loader, because event attributes in fetched markup run once its nodes are adopted.
- No module holds a plane or a screen. A screen gets its plane when it is entered, and the walk through the stack belongs to the plane.
- `mlt261-forms` and `mlt261-blocks` import from `mlt261`, never from each other. A form shows a block only by the `blocks` that the application gives.
- `index.js` of a folder is its one public file, and holds no behaviour.
- A name that the library keeps for itself, such as a class that a script sets, stands in the page of `docs/` only where an application may use it.
