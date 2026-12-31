# Styles, languages and brand

How the look of an application is chosen and changed. Back to [README.md](../README.md).

Audience: developers who give an application its look, or make a style of their own.

## Three blocks, each replaceable alone

| Block | What it holds | Whose it is |
|---|---|---|
| Engine: `mlt261`, `mlt261-forms`, `mlt261-blocks` | Where things stand, and what a state does | The library |
| Style: `mlt-style-<name>.css` | How things look and how dense they are | The library, or a style of your own |
| Brand: the values of `brand.js` | Colours, font and logo of an organisation | The organisation, entered at run time |

The application's own layout goes in the layer `mlt.app`, between the engine and the style.

## The styles

| Name | What it is |
|---|---|
| `baseline` | The default, and the richest: striped pane, glossy raised buttons, shadows, a tint for each kind of thing |
| `simple` | `baseline` with nothing that is slow to paint, for a weak browser: no pattern, soft shadow or filter, and no movement of its own |
| `desktop` | For a professional with a mouse and a large screen: dense rows, two columns where there is room, only the meaning of a thing coloured |
| `boring` | Bare and strict, for a company: square corners, greys and one colour |
| `soft` | A variation with round corners and light shadows, and no tints |

## Use

```html
<link rel="stylesheet" href="mlt261/mlt.css">
<link rel="stylesheet" href="app.css">
<link rel="stylesheet" id="look" href="mlt261-styles/mlt-style-baseline.css">
```

The style stands in the page, so a page whose script does not run has it too. A `StyleChannel` with the id `look` swaps it. Take the folder of the other styles from the address of this link: then one line of the page decides whether the styles come from a CDN or from a copy beside the page.

## Swap a style or a language

```js
import { StyleChannel, languages } from "./mlt261/index.js";

const lookChannel = new StyleChannel({ id: "look", names: ["baseline", "simple", "soft"], fallback: "baseline", href: (lookName) => `mlt261-styles/mlt-style-${lookName}.css` });
await lookChannel.apply("soft");

const languageChannel = languages({ base: "mlt261/", names: ["en", "ru", "de", "it"] });
await languageChannel.applyPreferred();
```

- A swap changes one stylesheet, and nothing is drawn again. It settles when the new sheet is there, and the old one goes only then. A sheet that does not load rejects it.
- `names`, `current` and `define(name)` say and extend what there is. `resolve(name)` gives the name that would be applied, and `id` is that of the link. `{ name: "handheld", use: "simple" }` is another name for a style.
- `interfaceMenu` offers the styles and the languages to a person, and keeps the choice: [commands.md](commands.md), "The menu of the interface".
- An unknown name gives the `fallback`. With none, it is an error.
- `looks({ id, base, names, fallback })` is the same for files named `mlt-look-<name>.css`, and `languages({ id, base, names, fallback })` for `mlt-lang-<name>.css`. `applyPreferred()` takes the first language of the person that is there, and writes it as the `lang` of the page.

The words of the library are there in English, Russian, German and Italian: `mlt-lang-<name>.css`, and `mlt-forms-lang-<name>.css` for the forms. A language of your own is a copy of the English sheet with other words.

**A language is a stylesheet.** The words of the interface stand in `content` of `::after` or `::before`, in the layer `mlt.lang`, by the class of a button, a field, a dialog or a state. A text of a service is never there. `mlt-lang-en.css` and `mlt-forms-lang-en.css` have every word of the library: a language of your own has the same classes.

## Four aspects of a style

There is a layer for each aspect, and a style has those in which it differs. An aspect sets its own properties and no others, so one aspect can be overridden and the rest stays.

| Layer | What it sets |
|---|---|
| `mlt.look.element` | Weight, slant and opacity of texts and pictures, and the space between letters |
| `mlt.look.layout` | Sizes, spaces, columns, order |
| `mlt.look.decor` | Corners, line widths, shadows, patterns, and movement, which stands inside `@media (prefers-reduced-motion: no-preference)` |
| `mlt.look.colour` | Colours and fonts, all as properties |

The full order is `mlt.reset, mlt.metrics, mlt.layout, mlt.state, mlt.motion, mlt.app, mlt.look.element, mlt.look.layout, mlt.look.decor, mlt.look.colour, mlt.custom, mlt.lang`. Rules of a customer go in `mlt.custom`, and win over every style. State this order in the application's first own stylesheet.

## Tones: a colour with a meaning

`baseline`, `simple` and `desktop` give each kind of thing a tone, such as `--tone-person` with `--tone-person-ink`, and each kind of menu one, such as `--tone-head-device`. The application says which of its things has which tone:

```css
@layer mlt.app {
	[data-i=person] { --tint: var(--tone-person); --tint-ink: var(--tone-person-ink); }
	:is(menu-section[data-menu=person], :is(index-header, h2)[data-i=person]) { --menu-tone: var(--tone-head-person); }
}
```

In `baseline` and `simple`, `--menu-tone` colours the head of a block too: an `index-header` of a list, and an `h2` that stands first in a `.card` or in its `view-block`. A menu, a list and a card of one kind of thing then have one colour.

A style with no tones paints all things alike, with no change in the application.

## Brand

`brandProperties({ colourBack, colourFront, colourPane, colourInk })` gives the properties to set on the root element. Each colour is `#rrggbb`, and one left out stays as the style has it.

- A text has a contrast of at least 4.5 on its background. A head, a heading and a main button are large and bold, and have at least 3. An entered text colour that is harder to read gives way to black or white.
- `colourBack` decides whether the interface is light or dark. Without it, the browser decides.
- The screens that say a state keep their own heads. In `boring` they have the head of the style, and so that of a brand.
- `--ui-logo` is the logo, and `--ui-logo-mark` a small square mark, each as `url("https://…")` with the whole address. The mark stands in a narrow head beside other things, and the logo wherever there is room. With one of them alone it serves both.
- `--ui-font` names a font that the application has loaded, and `--ui-font-space` the space between its letters, such as `-.02em`.
- The line of the organisation at the foot of a page is no part of the style: `plane.showFootLine(text)`, in [page.md](page.md).

Set the colours of a brand on the style that the organisation chose, and take them away on every other one. A person who takes another style then gets it as it was made.

A brand may also set a colour of the style by its property on the root element, as `--ui-line: light-dark(#a9adb8, #49505f)`:

| Properties | What they colour |
|---|---|
| `--ui-back`, `--ui-raised`, `--ui-sunken`, `--ui-ink`, `--ui-line`, `--ui-title` | The page: its ground, what stands above and below it, the text, the lines and the headings |
| `--ui-pane`, `--ui-pane-stripe`, `--ui-pane-ink` | The pane of the menus |
| `--ui-head`, `--ui-head-ink` | The head of a screen and of a box |
| `--ui-command`, `--ui-command-ink`, `--ui-main`, `--ui-main-ink` | A command, and the main one |
| `--ui-pick` | What is chosen |
| `--ui-ok`, `--ui-ask`, `--ui-bad`, `--ui-calm`, each also with `-back` | The text and the ground of a state |

### The colours of a brand before a script runs

`styles/brand-style.awk` of the project writes the same properties into a built style, for `BRAND_BACK`, `BRAND_FRONT`, `BRAND_PANE` and `BRAND_INK`:

```sh
BRAND_BACK="#102030" BRAND_FRONT="#ffcc00" awk -f styles/brand-style.awk < src/mlt261-styles/mlt-style-baseline.css > mlt-style-baseline-own.css
```

- The page has the colours of the brand from its first moment, and with no JavaScript too. A script that sets `brandProperties` of the same colours changes nothing then.
- They stand in the file of that style alone. A person who takes another style gets it as it was made, and no script has to take them away.
- To have a paler style as well, make it paler first. The colours of a brand stay as they were entered.

## Density of the colours

`styles/saturate-style.awk` of the project makes a paler style out of a built one. `STYLE_SATURATION` is the per cent of the colour that is left: `100` is the style as it is, and `0` is all greys.

```sh
STYLE_SATURATION=17 awk -f styles/saturate-style.awk < src/mlt261-styles/mlt-style-baseline.css > mlt-style-baseline-own.css
```

- Grounds, borders, stripes and tones lose colour. Each moves towards the grey that is as bright, so every text has the contrast it had.
- Texts, pictures, marks of a state, a dangerous command and the screens that say a state keep their colours. So do the colours of a brand.
- The real colours stand in the new file. It is made where the files of an application are prepared, so a browser computes nothing.

## A style of your own

1. In the project folder, make `styles/source/<name>/` with the aspects that differ: `element.css`, `layout.css`, `decor.css`, `colour.css`.
2. Add a line to `styles/styles.list`: the name, then the folders it is joined from. Start from `shared`.
3. Run `styles/build-styles.sh`, then the tests.

A style outside this project is one file with the same layers. The library needs no change for it.

`--lt-ring-gap` is the room between an element and the ring of the focus around it. In a place of yours that scrolls, such as a strip of buttons, set it to `-.2em`: the ring then lies inside each button, and nothing cuts it. Set `--lt-ring-glow` to `none` there too, for a style whose ring glows. A style that draws a ring of its own takes both: `outline-offset: var(--lt-ring-gap, .1em)` and `box-shadow: var(--lt-ring-glow, 0 0 .5em #7ff)`.
