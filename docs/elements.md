# An element of your own

How an application adds a visual part that MLT does not have, and how the parts speak to each other. Back to [README.md](../README.md).

Audience: developers who build an application with MLT.

First look whether an ID does it: a button, a kind of field, a form, a dialog, a kind of block or a state is replaced or added by its ID, see [override.md](override.md). Make an element where a thing of your application is met in several places, such as a lamp in a list, in a menu and in a box.

## Its name

- Two words with a hyphen, the first one your application's or your thing's: `lamp-block`, `shop-basket`. A browser takes no custom element without a hyphen.
- Not a name that MLT has. Its elements have plain names such as `index-list`, `menu-block`, `form-row` and `screen-head`, and it registers none of them.
- The same first word for the commands, the classes and the pictures of the thing: `lamp-light`, `data-i="lamp"`.

## Make and register it

```js
import { el, itemNode, replaceChildren } from "./mlt261/index.js";

class LampBlock extends HTMLElement {
	set lamp({ id, name, room, isLit }) {
		replaceChildren(this,
			itemNode({ icon: "lamp", name, lines: [room], command: "lamp-open", argument: id }),
			el("button", { type: "button", class: "command", "aria-pressed": String(isLit), onClick: () => this.dispatchEvent(new CustomEvent("mlt:command", { bubbles: true, detail: { command: "lamp-light", data: { id, isLit: !isLit } } })) }, "Light"));
	}
}
customElements.define("lamp-block", LampBlock);
```

```css
@layer mlt.app {
	lamp-block { display: grid; gap: var(--lt-gap); }
	[data-i="lamp"]::before { mask-image: url(i/lamp.svg); }
}
```

- Register it once, in the module that defines it, before the first one is drawn.
- Leave out a shadow root. The stylesheets of MLT, the style that a person chose and the language reach only what stands in the page itself.
- Build the content with `el` and the controls of MLT. They write data as text, so a name with a tag in it stays a name.
- Say the layout in `mlt.app`, and leave the colours to the style, by its tones. See [styles.md](styles.md).

## The bus

The plane is the bus. A part says what happened, hears what is wanted, and knows no other part.

| Who speaks | How |
|---|---|
| A button or an item | `mlt-click="lamp-open"`, with `data-arg` for the subject |
| A field | `mlt-input="find"`: each typed letter raises `find` with `{ text }` |
| An element of your own | The event `mlt:command`, with `bubbles: true` and `detail: { command, data }`. It needs no hold of the plane |
| The application, for a message of its service | `plane.command("lamp-open", null, { id: "hall" })` |
| A person or a test at the console | `document.querySelector("plane").dispatchEvent(new CustomEvent("mlt:command", { detail: { command: "find", data: { text: "hall" } } }))` |

```js
plane.onCommand(({ detail: { command, target, data } }) => { … });
```

- All of them go the same way: the open screen is asked first, by its `onEvent`, and then every `onCommand` hears it.
- `target` is the element that raised it, and `null` where there is none.
- A handler that calls `preventDefault()` refuses. `plane.command` then gives `false` to the one who raised it. `dispatchEvent` does so too where the event was made with `cancelable: true`.
- **A command with a text goes into the field that has its name.** `find` with `{ text: "hall" }` writes the word into the field with `mlt-input="find"`, and the field raises the command, so it is heard once. Where the word stands there already, the command passes as it is.
- **A part with a state takes part as a field does.** It has its name on the bus from the application, raises the command when a person changes it, and follows the same command from outside. Then it raises it itself, so it is heard once. What stands there already passes as it is.

| Part | Its name on the bus | `data` |
|---|---|---|
| `RecordTable` | `command` | `{ order: { by, isDown }, filters }`. From outside either may be left out and then stays. `filters` are all of them, so one that is not named goes |
| `SectionList` | `command` | `{ id, isOpen }` of one section |
| `chart` with `sources`, a block | `chartCommand` of the tools given to `blockNode`, never of the block | `{ chart, drawAs, isPartOfWhole }`, with the path of the block |
| `chart` with `askFields`, a block | `askCommand` of the tools given to `blockNode`, never of the block | `{ chart, askedFor }`, with the `id` of the block, or its path, and the whole record of settings |
| `chart` with `isFixed`, a block | `openCommand` of the tools given to `blockNode`, never of the block | `{ chart, askedFor }`, when a person opens the chart. It follows nothing from outside |
| `chart` with `sources`, a block | `markCommand` of the tools given to `blockNode`, never of the block | `{ chart, askedFor }` with `source`, `moment`, `category` or `stretchEnds`, when a person opens a mark. It follows nothing from outside |
| `tabs` and `card`, blocks | `pageCommand` of the tools given to `blockNode`, never of the block | `{ page }`, its path: `<block>/<page>` of `tabs`, `<block>/pages/<page>` of a `card` |

- A part of your own does the same with the attribute `mlt-input="<name>"` and the property `mltInput(data)`. It gives `undefined` where it has nothing to change, else it raises the command and gives the answer of `dispatchEvent`.
- With this an application keeps a view of a person and brings it back: `keptValues.setData("lamps-view", data)` in `onCommand`, and `plane.command("lamps-view", null, keptValues.getData("lamps-view", {}))` at the next start.
- A message of a service is data. Let it raise only the commands that you list, and never one that changes something. `ServiceViews` of MPA does this by its list `commands`.
