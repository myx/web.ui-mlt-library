# mlt261

Layout machinery for multi-page applications. Plain ES modules, no build step, latest browsers only.

`mlt261` is written fresh. It is not a port of `mlt201` and not a subset of it, and it is the
foundation the next `js-webapp` is built on rather than a copy of the current one.

## The premise: CSS defines the layout

**The JavaScript does no layout.** There is no measuring, no computing of positions, no
`getBoundingClientRect`, no runtime style injection and no inline styles. Every visual decision is a
class name and a stylesheet. If a layout needs JavaScript to work, the CSS is wrong.

What the JavaScript surface actually is, in full:

- the screen lifecycle (`create` / `enter` / `leave` / `destroy`),
- the screen stack, ordered by a numeric priority,
- template instantiation from templates already in the page,
- the data path that turns values into text nodes,
- a stylesheet swap for looks and languages,
- an answer to every press: `waitFor` marks what was pressed until its promise settles, and `say` tells shortly that something is done,
- steps of the history for what lies on top.

That is the whole library. Everything else is CSS.

This is not a preference. It is what the working `keenetic.click` system does, and that system is the
simpler of the two branches in its own repository — the branch that added an identity-provider SDK is
the one that never reached production.

## Browser floor

**Baseline Widely Available as of 2024-01.** Stated here as an assumption so that someone who
disagrees can correct it rather than discover it.

Assumed present, and used:

- ES2022 modules — class fields, private `#` fields, top-level `await`
- `:has()`, `:is()`, `:where()`
- `@layer` cascade layers
- `@container` and container query units (`cqi`)
- `@property` typed custom properties
- `env(safe-area-inset-*)`, `dvh` units, logical properties (`inset`, `inline-size`, `padding-block`)
- `AbortController` / `AbortSignal` on `addEventListener`
- `Element.getAnimations()`, `Element.replaceChildren()`, `Element.toggleAttribute()`

Deliberately **not** assumed, and therefore never load-bearing:

- **Trusted Types** — Chromium only. Wired as a development-time detector, never as the source of the
  safety property; see below.
- `@scope` — not yet interoperable.
- View transitions and `popover` — not needed by anything here.

Deleted because the floor makes them dead code, with no replacement required: conditional comments and
`html5shiv`, the `XMLHttpRequest` fallback, `navigator.userLanguage`, capability probes for
`sessionStorage` / `WebSocket` / `indexedDB` / `JSON` / `getElementsByClassName` / `<template>`,
vendor prefixes, `<template-block>` in place of `<template>`, callback `then` parameters, the
triple-write `localStorage` + `sessionStorage` + cookie dance, and fixed `setTimeout` guards paired
with transition and animation events.

Deleted because CSS now does the job, which is the same rule applied to behaviour: the scroll handler
(`overscroll-behavior: contain`, `touch-action`), and the blanket mouse-event prevention
(`user-select: none`, `-webkit-touch-callout: none`). `mlt261` listens for `click` and `keydown`, and
nothing else.

## Two ways to build DOM, and they are deliberately different

This is the trust boundary, made visible in the source. Do not unify them.

**Chrome — content the library or the application authored.** Use the `` html`` `` tagged template.
It is **fully static: it throws on any interpolation.**

```js
const node = html`<view-text class="empty"></view-text>`;
```

The invariant is mechanical and checkable with one grep: **no `${` inside an `` html`` `` template,
anywhere.** An axiom that is checked holds; an axiom that is restated does not.

**Data — anything from a server, a file or a person.** Use `el()`, `text()`, `setText()` and
`replaceChildren()`, which build DOM directly.

```js
setText(row.querySelector("view-text"), item.title);
const row = el("div", null, el("strong", null, item.title), text(" · "), item.owner);
```

These are not two flavours of one idea. A tagged template parses a string as markup, so its safety
depends on escaping being correct in every HTML context — text node, quoted attribute, unquoted
attribute, URL-bearing attribute, inside `<style>`, inside `<script>` — and a single escape of
`& < > " '` is right for the first two and wrong for the rest. `textContent` and `createTextNode`
have **no context at all**. There is nothing to get right, so the unsafe thing is not expressible.

Why this matters here rather than in the abstract: the system this replaces has 21 `innerHTML` sites,
and **12 of them assign server-supplied `email`, `name`, `token` and `alias` fields directly**. The
data path exists to make those twelve call sites unnecessary, not to discourage them.

`el()` additionally routes `href`, `src`, `action`, `formaction` and `poster` through `safeUrl()`,
which resolves the value and keeps only `https:`, `mailto:` and `tel:`. A `javascript:` or `data:`
URL is dropped rather than escaped.

**Trusted Types** is registered by `installTrustedTypes()` when the engine has it. Chromium enforces
and Safari does not, which makes a Chromium browser a violation detector during development and
catches the slip Safari would ship. It is never the reason the code is safe — the DOM path is.

## Why there is no template loader

`mlt261` adopts templates from the document the server already sent. There is no `load(url)`.

`mlt201` fetched template markup with `mode: "cors"`, assigned it to a detached `<div>`'s
`innerHTML`, and moved the parsed nodes into the live document. A detached `<div>` is not a sandbox:
`innerHTML` does not run `<script>`, but event-handler content attributes survive parsing and fire the
moment the nodes are adopted. `<template>` is genuinely inert, and that inertness ends at adoption
too — so it is the better parse primitive and not a safety boundary.

The working system never takes that path. It inlines its templates into the served page, so the
library's embedded branch fires and the fetch never happens. `mlt261` makes that the only path.
Shipping a loader would mean every consumer inherits the attack surface whether or not it uses one; a
consumer that genuinely needs remote templates can add it and own that decision.

## Extending it

A consumer extends by adding CSS and its own screen types. There is no layout code to patch.

- **Layout** — write rules in your own `@layer` after `mlt.reset, mlt.metrics, mlt.layout, mlt.state,
  mlt.motion`. A later layer wins with no specificity fight and no `!important`.
- **Looks and languages** — `looks({ names: [...] })` and `languages({ names: [...] })` take the names
  you ship. Adding either is adding a stylesheet, never a code change. `StyleChannel` is the general
  form if you want a third swappable channel of your own.
- **Screen types** — subclass `ScreenFullView`, `ScreenModal` or `ScreenAbstract`, supply a `name` and
  a `priority`, and hand it to `plane.enter()`. `demo.html` does exactly this. With `isKept` set to true
  it stays in the page, out of sight, while another is shown, so a frame, a half-typed text and a scroll
  are as they were when it is entered again. `release()` lets it go.
- **States** — `plane.addStates({ <name>: (plane) => <enters its screen> })` names a whole screen, such as
  `connecting`, `offline` or `unknown`. `plane.openState(name)` opens it, and a name that nobody added throws.
- **The connection** — `plane.showConnection(word)` puts the word on the plane as `data-net`, and a style
  shows a line by it.
- **Pushed messages** — a screen that overrides `takeMessage({ command, arguments })` takes what the service
  pushes while it is open. It answers true where it took the message.
- **Templates** — add `<template id="mlt-...">` blocks to your page. `adopt()` may be called repeatedly
  and later definitions win.
- **Commands** — `mlt-click` on an element raises a command. The active screen gets first refusal via
  `onEvent`, then it leaves the plane as a bubbling `mlt:command` event. That event is the seam: there
  is no transport in this library, and no assumption that one exists. A click on empty space raises the
  command of `mlt-click-empty` on the plane's element, unless a box is open or a text is selected.

## The menu stack

`MenuStack` shows several menus in the context pane at once, the nearest first: the open window, the selected item, its
group, the index, the account. The application describes them as data, and the stack draws them.

```js
const menu = new MenuStack(plane.contextBody, { openKeys: readKept(), keepOpen: writeKept });
menu.show(() => [
	selected && { id: "session", clearCommand: "unpick", about: describe(selected), blocks: [[{ id: "stop", argument: selected.id, isDanger: true }]] },
	{ id: "account", blocks: [[{ id: "language", icon: "globe", entries: () => [{ id: "set-language", argument: "en", label: "English", isChosen: true }] }]] }
]);
model.addEventListener("change", () => menu.draw());
```

| Of a menu | Meaning |
|---|---|
| `id`, `label` | Its name. With no `label`, the head has the class `menu-<id>` for the stylesheet of the language |
| `about` | An element that shows what the menu is about |
| `facts` | What is known of the thing, in one card: a list of `{ id, label, value, isLong }`. The name comes from `label`, or from the class `menu-<id>`, and a fact with neither has only its value. `value` is a text or an element. A value with `isLong` stands under its name, over the whole width. A fact that is `null` or `false` is left out |
| `blocks` | Lists of entries. An empty block, and an entry or a menu that is `null` or `false`, is left out |
| `icon` | The `data-icon` of its head, for the application's stylesheet |
| `clearCommand` | The command of a button in the head that drops the selection |
| `hasNoHead` | A menu that is always there and never folds |

| Of an entry | Meaning |
|---|---|
| `id`, `label` | As of a menu. `value` is a second text, such as the choice made |
| `command`, `argument` | What a click raises, and the `data-arg` of its element. The command is the `id` where none is given |
| `entries` | A function that gives the entries inside, to any depth. It is asked only while the entry is open |
| `isPressed`, `isChosen`, `isDanger` | A state, one choice of several, a look of its own. `icon` is the `data-icon` for the application's stylesheet |
| `isAsking` | It opens a box first. The entry ends with three dots, and a screen reader is told of the box |
| `refusal` | Why the entry cannot be used now, a text or an element. It stands under the word, and the entry raises nothing. The keyboard still reaches it, so a screen reader reads the reason |
| `isHeading` | A line of text over the entries after it |

- A head folds its menu. `keepOpen` gets the keys that differ from the start, and `openKeys` brings them back.
- `openCard` puts one menu over the whole pane, with a way back. A card whose function returns `null` is gone.
- `draw` touches nothing where nothing changed, and keeps the focus and the scroll where something did.
- Up and down go through the entries, right opens one, and left closes it or goes to the one above.

## One item, one box

`itemNode({ icon, name, lines, state, count, command, argument, group, isPressed })` draws an item. With a `command` it is a button of a list, `button.tile`. Without one it is a `pane-block`, to be read at the head of a menu or in a box. What stands inside is the same in both, so a thing looks the same wherever it is met.

- `name` and each of `lines` is a text, an element or a list of these. An empty line is left out.
- `state` is written by the stylesheet of the language, from `data-state`. `count` is a number or an element.
- `openEntries({ argument, isOpenable, address })` gives the entries that open the item: `open`, `open-tab` and `open-address`. The last two are there with an address alone. The application answers the three commands, and each gets the `argument`.

## One set of buttons

A button is known by its name alone. The set gives its icon, and the stylesheet of the language gives its words, so a button looks and reads the same wherever it stands. The service says which buttons are shown, and nothing about how they look.

- `buttonNode(name, command, { argument, look, isPressed })` draws one: the class is `button-<name>`, with the words of `look` after it.
- `addButtons({ <icon>: [<name>, …] })` adds the buttons of an application. The library brings those every interface has: `ok`, `confirm`, `cancel`, `close`, `clear`, `back`, `leave`, `menu`, `copy`, `retry`, `refresh`, `new-version`, `install`, `sign-in`, `add`, `remove`, `show-more`, `open`, `open-tab` and `open-address`.
- An entry of a menu and a command of a form take the icon of their name from the set. One that has a label, or an icon of its own, keeps that.
- `buttonIcon(name)` is the icon of a button, and `undefined` for a name the set does not hold.

## One link

`linkNode(address, ...content)` is the one link. An address of the web opens in a tab beside the page. A mail address and a phone number go to their application. Any other address is shown as a text, with the address on hover.

`copyNode(text)` is a text with a small button that copies it, and an address in it is that link. A click on the link opens the tab. Where the browser blocks the tab, the address is copied and a line says so. A click with a key held is left to the browser. The element is `value-copy`, with the class `copied`, `blocked` or `refused`, and the words stand in the stylesheet of the language.

## One list that follows its data

```js
model.addEventListener("change", () => syncList(document.querySelector("index-list"), model.all("sessions"), {
	build: (record) => el("button", null, record.name),
	update: (rowNode, record) => setText(rowNode, record.name)
}));
```

- `syncList` draws a row only where it is new or its stamp changed. Every other row keeps its element, with its focus, its scroll and its typed text.
- Give `update` where a row holds a field or scrolls. Without it, a changed row is built again: the focus returns to the same place in it, and a typed text is lost.
- A child that `syncList` did not make stays where it is.
- Two items with one key are an error, because one of them would vanish.
- A row that changes its place keeps its scroll where the browser has `moveBefore`. Elsewhere the focus and the selection return, and the scroll of that row starts again.

## What this fixes

`mlt201` exports eleven symbols and imports nothing. Ten of them cannot run from a real `import`,
because `ui` (40 uses), `rm`, `ae` and `ev` are free identifiers with no declaration, no parameter and
no import anywhere in the file — under module strict mode, a guaranteed `ReferenceError` at first use.
They resolve only inside the consumer's own closure, which is why the consumer keeps forked copies of
every one of them. `ScreenModal` additionally read the ambient plane **in its constructor**, so the
object's identity depended on when it was constructed.

In `mlt261`: no module-level mutable state anywhere; the plane arrives at `activate(plane)` and never
at a constructor; and the priority stack walk lives on `Plane`, which is the object that owns the
stack, so a screen knows nothing about its siblings.

**`demo.html` is the acceptance test.** It imports the published entry point once, with no forked copy
beside it, and reports pass or fail in the page. Serve the directory and open it.

## Files

| File | |
|---|---|
| `index.js` | the only public specifier — pure re-exports, no behaviour |
| `plane.js` | the interaction root; owns and walks the screen stack, and opens a dialog by its ID, see "Dialogs" of `mlt261-forms` |
| `back.js` | `BackSteps`: Back closes what lies on top, a step at a time |
| `screens.js` | the lifecycle base and five screen types |
| `templates.js` | `TemplateSet` — adopt-from-page only |
| `markup.js` | the two DOM paths, `safeUrl`, Trusted Types; `openTab`, which opens a tab and says whether the browser did |
| `values.js` | `valueNode` — how a value is written, by the kind of its field, among them `day`, `clock`, `mail`, `phone`, `number`, `flag`, `map`, `person`, `team`, `icon`, `image` and `code`. A `person` or a `team` is a `value-name` and an `icon` is a `value-icon`, each with a `data-icon` for the application's stylesheet. An `image` is loaded only from an `https:`, a `blob:` or a `data:image/` address that is not SVG. The module also gives `linkNode`, `momentDate` and the texts of an option; `momentNode`, a moment in the time of the browser with the original on hover, and `textNodes`, a text whose full timestamps are such moments. An open `flag` with no answer is `span.flag-unanswered`, whose words the stylesheet of the language gives |
| `copy.js` | `copyNode` — a text or a link with the button that copies it, see "One link" |
| `buttons.js` | `buttonNode`, `addButtons` and `buttonIcon`, see "One set of buttons" |
| `items.js` | `itemNode` and `openEntries`, see "One item, one box" |
| `sync-list.js` | `syncList`, see "One list that follows its data" |
| `styles.js` | `StyleChannel` and the look/language channels |
| `mlt.css` | the layout vocabulary, in five cascade layers |
| `mlt-look-normal.css` | reference look — colour and weight only, never position |
| `mlt-lang-en.css` | reference chrome language |
| `mlt-templates.html` | copy source for the templates, to inline into your page |
| `demo.html` | the standalone-import acceptance test |

`markup.js`, `values.js` and `styles.js` are modules of their own: each is one thing, and none belongs to
the screen classes. The six screen classes stay in one file, because they share a base and a lifecycle
and splitting them would be structure added to organise rather than because the code has it.

`mlt-templates.html` ships five templates. Three are instantiated by the library
(`focus-plane` by `ScreenFocuser`, `modal-plane` by `ScreenBlocker`, `modal-center-box` as
`ScreenModal`'s default); `context-pane` is opt-in through `Plane`'s `contextTemplate` option; and
`screen-plain` is a starting point for a consumer's own screen type.

A skin sets the side of the context pane by one number. `--lt-pane-start: 1` stands it at the start of
the line, the left in a left-to-right page. It is `0` by default, the end of the line. Markup and scripts
assume no side.

## Shipping it, and one open decision

There is no build. `image-prepare:sync-source-files` copies this directory verbatim to a static share,
so every file is directly servable and every import specifier resolves from the published layout. The
version lives in the directory name: `mlt261` ships alongside `mlt201`, and a consumer moves when it
chooses to.

No `project.inf` change is needed here. A consumer names `src/mlt261` in its own sync line, exactly as
`ndns-ndm` names `src/ndmpa192` today.

Three mechanics that bite a no-build setup, each worth confirming once against the share rather than
on first deploy:

- Import specifiers need the **`.js` extension**. There is no resolver without a bundler.
- **No bare specifiers.** `import x from "mlt261"` needs an import map; `"./index.js"` does not. Note
  that `<script src="mpa.js">` is a *URL* and follows different rules — the existing entry point models
  the form that does not transfer to an `import`.
- The share must serve `.js` with a **JavaScript MIME type**. A module served as `text/plain` is
  refused, and the console error reads like a missing file rather than a content-type problem.

**Open, and not settled here.** A consumer in another distro project reaches this library either by a
relative specifier, which requires both projects to land in a known relative position in the published
layout and couples their `image-prepare` targets, or by an absolute CDN URL, which always resolves and
pins the library's host into consumer source — what the current system does with
`import('https://cdn777.ndm9.xyz/mlt201/mlt.js')`. Both work. The choice affects whoever publishes
`mlt261` and whoever consumes it, so it is recorded here rather than papered over with an import map
or a resolver.
