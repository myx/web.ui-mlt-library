# Buttons, commands and menus

What a person presses, and how the application hears of it. Back to [README.md](../README.md).

Audience: developers who build an application with MLT.

## How a press becomes a command

| On an element | What raises it |
|---|---|
| `mlt-click="save"` | A press. An empty `mlt-click` raises `click-<name>`, by the `name` or the first class of the element |
| `mlt-enter="save"` | The Enter key in it |
| `mlt-input="find"` | Typing in the field. The command has `{ text }` as its `data` |
| `mlt-enter-click="button.main"` | The Enter key presses the element beside it that the selector finds |
| `mlt-click-empty="unpick"`, on the plane | A press on empty space, unless a box is open or a text is selected |

- The open screen gets a command first, by its `onEvent`. Where that does not answer `true`, the plane raises the event `mlt:command`, which `plane.onCommand(handler)` hears. Its `detail` is `{ command, target, data }`.
- Escape closes the context pane where it lies over the page and no box is open. Else it raises `click-button-close`.
- The application, a service and an element of your own raise commands too, and a field hears its own. See "The bus" in [elements.md](elements.md).
- A function may stand in place of a name, as the property `mltClick` or `mltEnter` of the element. The property `mltEnterClick` is the selector of `mlt-enter-click`, and `mltName` the name of an empty `mlt-click`.
- MLT knows no service. The application, or `followCommands` of MPA, answers the commands.

## The set of buttons

A button is known by its name alone. The set gives its icon, and the stylesheet of the language gives its words, so a button looks and reads the same wherever it stands. The service says which buttons are shown, and nothing about how they look.

- `buttonNode(name, command, { argument, look, isPressed })` draws one: the class is `button-<name>`, with the words of `look` after it.
- `addButtons({ <icon>: [<name>, …] })` adds the buttons of an application. Those of the library stand in the table below.
- An entry of a menu and a command of a form take the icon of their name from the set. One that has a label, or an icon of its own, keeps that.
- `buttonIcon(name)` is the icon of a button, and `undefined` for a name the set does not hold.

**The picture stands in `::before`, and the words in `::after`.** `mlt.css` draws the picture of an element with `data-i` or `data-icon`, in the colour of its text. A stylesheet of a language that writes the words of a button in `::before` loses them behind the picture.

- The library has these pictures, in the folder `i`: `add`, `automatic`, `back`, `check`, `close`, `connect`, `copy`, `danger`, `edit`, `error`, `everyone`, `info`, `install`, `interface`, `key`, `language`, `letters`, `link`, `logout`, `menu`, `more`, `newest`, `next`, `offline`, `open`, `open-tab`, `palette`, `power`, `question`, `remove`, `reset`, `retry`, `run`, `save`, `search`, `send`, `side-end`, `side-start`, `stop`, `to-do`, `translate`, `turn` and `warn`. For persons and devices there are `account`, `person`, `person1` to `person4`, `group`, `group1` to `group4`, `device`, `device-ceiling`, `device-server`, `device-wifi2` and `device-wifi4`. A kind of group, device or person with no picture of its own has that of its family. `drag` is the handle, and `unknown` the neutral one.
- An application adds its own in a later layer: `[data-i="lamp"]::before { mask-image: url(i/lamp.svg); }`. A name with no picture shows a neutral one, a dot in a ring, so nothing is ever drawn as a hole.
- A button in a head shows its picture alone, and its word stays its accessible name. The class `worded` shows both.

| Picture | Buttons of the library |
|---|---|
| `check` | `ok`, `confirm`, `take-hours` |
| `close` | `cancel`, `close`, `clear`, `hide` |
| `back` | `back`, `calendar-back`, `move-earlier` |
| `retry` | `retry`, `refresh`, `new-version` |
| `logout` | `leave` |
| `key` | `sign-in` |
| `link` | `open-address` |
| `next` | `calendar-on`, `go`, `move-later`, `move-to`, `next-gone` |
| `copy` | `copy`, `copy-table`, `other-days` |
| `save` | `save` |
| `question` | `help` |
| `turn` | `turn-order` |
| `more` | `show-more` |
| The name of the button | `add`, `install`, `menu`, `newest`, `open`, `open-tab`, `remove`, `reset`, `run`, `send`, `stop` |

```js
addButtons({ lamp: ["light-lamp"] });
headSide.append(buttonNode("light-lamp", "light", { argument: "hall", look: "worded", isPressed: false }));
```

```css
@layer mlt.lang { button.button-light-lamp::after { content: "Light"; } }
```

## The set of commands

An application declares each command once, with the kinds of subject it fits. A menu, a box and the head of a screen then ask the set, and none of them lists commands by hand.

```js
addButtons({ stop: ["stop-lamp"] });
addCommands({ "stop-lamp": { kinds: ["lamp"], fits: ({ row }) => row.isLit, refusal: ({ row }) => row.isShared && "Others use it", isDanger: true, isAsking: true } });

const subject = { kind: "lamp", argument: "hall", row };
menu.show(() => [{ id: "lamp", subject: "hall", blocks: [commandEntries(subject)] }]);
headSide.append(...commandButtons(subject));
```

| Of a command | Meaning |
|---|---|
| `kinds` | The kinds of subject it fits. One that names none is an error |
| `fits` | Whether it fits this subject. What does not fit is not there |
| `refusal`, `value`, `isPressed` | Functions of the subject, which give what an entry of a menu has under the same names |
| `command`, `icon`, `label`, `isAsking`, `isDanger` | As of an entry of a menu |

- Every function gets the subject whole, so put there what they ask for. Its `argument` is what the command is raised with.
- The commands stand in the order they were declared. A later declaration of an ID takes the place of the first.
- A refused command raises nothing. A menu and a box show the reason under the word, and a head shows it as a [hint](controls.md#a-hint).
- The word of a command stands in the stylesheet of the language twice: `menu-<id>` for a menu, and `button-<id>` for a button.
- `isAsking` marks a command that opens a box. The box itself is opened by the application, where it answers the command.
- `entryButton(entry)` draws one entry of a menu as such a button, for an entry that comes from elsewhere.

## The buttons of a tool

An application may show the answers of tools that others write. Such a tool declares each of its buttons once, beside its calls. An item of an answer then names the button and brings what the call needs, so one button has one picture, one word and one question everywhere.

```js
const lampTool = { id: "lamps", buttons: [
	{ id: "switch", icon: "run", asks: "danger", words: { en: "Switch", de: "Schalten", it: "Commuta", ru: "Переключить" } },
	{ id: "remove", call: "drop", icon: "remove", asks: "danger", plan: "drop-plan", words: { en: "Take away" } }
] };
const answerItem = { button: "switch", values: { lampIndex: 0 }, about: "Hall" };
```

| Of a button | Meaning |
|---|---|
| `id` | Its name, which the items give as `button` |
| `words` | Its words by language. `en` is required, and stands where the language of the page has none |
| `call` | The call it makes. Left out, it is the `id` |
| `icon` | Its picture |
| `asks` | `warn` or `danger`: a box of that level asks first. Left out, nothing is asked |
| `plan` | A call that only reads. Its answer is shown before the person confirms |

| Of an item | Meaning |
|---|---|
| `button` | The button it stands for |
| `values` | What the call gets |
| `about` | The name of the thing, for the box that asks |
| `word` | What the person types first |
| `refusal` | Why it cannot be pressed now |

`toolItemReader(buttons)` gives the reader of the items. It makes an entry of each, as of a menu, and the application adds its own command:

```js
const readItem = toolItemReader(lampTool.buttons), shownEntries = new Map();
const blockTools = {
	itemNode(answerItem, itemPath) {
		const itemEntry = readItem(answerItem);
		itemEntry && shownEntries.set(itemPath, itemEntry);
		return itemEntry && entryButton({ ...itemEntry, id: "tool-item", argument: itemPath });
	}
};
// at the command `tool-item`, with the path as its argument
const { label, call, values, asks, isAsking, about, word, plan } = shownEntries.get(itemPath);
const sendCall = () => service.ask(call, values);
isAsking ? plane.openDialog(word ? "confirm-word" : "confirm", { kind: asks === "warn" ? "alert" : asks, title: label, text: about, word, plan, askPlan: (planName) => readPlan(planName, values), send: sendCall }) : sendCall();
```

- An entry has `label`, `icon`, `call`, `values`, `asks`, `isAsking`, `isDanger`, `word`, `plan`, `about` and `refusal`. In a menu give it as `{ ...itemEntry, id, command, argument }`, with an `id` of your own for each.
- **The declaration alone says what a button is.** A name, a picture, a call or a question that an item brings beside its `button` is left out, and no item can name a command of the application.
- The words are shown as text, never as markup. They are chosen as the item is read, so read the items again after a change of the language. `updateBlock` then draws the buttons of a block anew.
- An item whose button nobody declared gives `null`. It is not drawn, and the console of the browser names it once.
- An item with no `button` brings all of it itself: `name`, `icon`, `call`, `values`, `isDanger`, `word`, `plan`, `fields` and `text`. Its entry has `fields` and `text` too.
- **Who may make a call is decided by the service.** It leaves out the items of a call that the person may not make, and checks the call again when it comes.
- A button with no words in English, and an `asks` that is no such level, are errors.

## Menus

`MenuStack` shows several menus in the context pane at once, the nearest first: the open window, the selected item, its
group, the index, the account. The application describes them as data, and the stack draws them.

```js
const menu = new MenuStack(plane.contextBody, { openKeys: readKept(), keepOpen: writeKept });
menu.show(() => [
	selected && { id: "session", subject: selected.id, clearCommand: "unpick", about: describe(selected), blocks: [[{ id: "stop", argument: selected.id, isDanger: true }]] },
	{ id: "account", blocks: [[{ id: "language", icon: "language", entries: () => [{ id: "set-language", argument: "en", label: "English", isChosen: true }] }]] }
]);
model.addEventListener("change", () => menu.draw());
```

| Of a menu | Meaning |
|---|---|
| `id`, `label` | Its name. With no `label`, the head has the class `menu-<id>` for the stylesheet of the language |
| `subject` | What tells the thing it is about from others, such as the ID of a session. The pane goes to its top when a subject comes that was not shown before |
| `about` | An element that shows what the menu is about |
| `facts` | What is known of the thing, in one card: a list of `{ id, label, value, isLong }`. The name comes from `label`, or from the class `menu-<id>`, and a fact with neither has only its value. `value` is a text or an element. A value with `isLong` stands under its name, over the whole width. A fact that is `null` or `false` is left out |
| `blocks` | Lists of entries. An empty block, and an entry or a menu that is `null` or `false`, is left out |
| `icon` | The picture before its title, as `data-icon`, see "The set of buttons". Every title has one, in the stack and as a card: with no `icon`, the picture is that of the `id`, and a name with no picture shows the neutral one |
| `clearCommand` | The command of a button in the head that drops the selection. Where the pane has no room for its word, the button has its picture alone |
| `hasNoHead` | A menu that is always there and never folds |

| Of an entry | Meaning |
|---|---|
| `id`, `label` | As of a menu. `value` is a second text, such as the choice made |
| `command`, `argument` | What a click raises, and the `data-arg` of its element. The command is the `id` where none is given |
| `entries` | A function that gives the entries inside, to any depth. It is asked only while the entry is open |
| `isPressed`, `isChosen`, `isDanger` | A state, one choice of several, a look of its own. `icon` is its picture, as `data-icon`. That of a choice stands beside its ring. **Where each choice of a block has a picture, each stands alone, with its ring at the end.** Otherwise they share one box, under a title |
| `isAsking` | It opens a box first. The entry ends with three dots, and a screen reader is told of the box |
| `refusal` | Why the entry cannot be used now, a text or an element. It stands under the word, and the entry raises nothing. The keyboard still reaches it, so a screen reader reads the reason |
| `sample` | The name of a style, such as `soft`. The row then ends with a small sample of its head, its pane and a button. For a look of your own, set `--sample-head`, `--sample-pane` and `--sample-button` on `menu-sample[data-look="<name>"]` |
| `isHeading` | A line of text over the entries after it, such as the name over the choices of one block. `icon` is its picture, as of a menu |
| `isNote` | A small line of text with no picture, such as where the entries before it come from |
| `isGauge` | A slider for a number, with `value`, `min`, `max` and `step`. The value stands beside the word, with `unit` after it. Once the person lets go, the command comes with `{ text }` as its `data` |

- **Give every menu that fits what is chosen, the most relevant first**: the chosen item, its group, the view itself, then the rest. One that does not fit is `null`.
- **The place of a menu says whether it starts folded.** The first three stand open, as far as they begin on the screen. A later one stands open only where it fits whole. A menu with `hasNoHead`, and one that is not shown, have no place.
- What a person unfolds, a menu or an entry with entries, comes into view: the pane scrolls just far enough to show its rows. Where they do not all fit, its head stands at the top. The rows slide in, unless the person asked for less motion. Folding, `open` and `draw` do not scroll.
- A press on a head folds or unfolds its menu. That is kept until the place of the menu gives the same by itself: then the choice is forgotten.
- `keepOpen` gets the keys that differ from the start, and `openKeys` brings them back: an entry that is open, a menu that the person folded, and `+<id>` for one that the person unfolded. Keep them for the session of the browser.
- **Settings of the interface that belong to this client stand in a menu of their own, near the end.** `interfaceMenu` makes it, see "The menu of the interface".
- `openCard` puts one menu over the whole pane, with a way back. A card whose function returns `null` is gone.
- **For settings that would fill a block with their fields, give one entry for each**, with its `value` and `isAsking`. Its command opens a form for that one alone:

  ```js
  { id: "setting-mail", label: "E-mail", value: account.mail, command: "ask-setting", argument: "mail", isAsking: true }
  // at the command, with fieldOf[settingName] as the declaration of the field, see forms.md
  plane.openDialog("ask-value", { title: fieldOf[settingName].label, fields: [fieldOf[settingName]], values: { [settingName]: account[settingName] }, send: async (formValues) => { await saveSetting(formValues); menu.draw(); } });
  ```

  A refusal of `send` stands in the form, and what was typed stays. A value that is not set may be a word of yours, as an element.
- `draw` touches nothing where nothing changed, and keeps the focus where something did. The scroll stays too, but for a new `subject`.
- Up and down go through the entries, Home and End to the first and the last, right opens one, and left closes it or goes to the one above. On a slider, left, right, Home and End move it.

| Call | What it does |
|---|---|
| `new MenuStack(host, { openKeys, keepOpen })` | Makes the stack in an element, such as `plane.contextBody` |
| `show(readMenus)` | Takes the function that gives the menus, and draws them |
| `draw()` | Asks that function again, and draws what changed |
| `open(entryKey)` | Opens an entry by its key, such as `account/language`, and unfolds its menu |
| `openCard(readCard)`, `back()` | Puts one menu over the pane, and takes it off |
| `depth` | How many menus lie over the pane |

### The menu of the interface

`interfaceMenu` makes the menu of what a person sets for this browser: the language, the look, the side of the menu and the size of the text. It works before a sign-in too, and a sign-out leaves the choices.

```js
const readInterface = interfaceMenu(plane, {
	keptValues: new KeptValues("shop."),
	drawMenu: () => menu.draw(),
	language: { channels: [wordChannel, formWordChannel], labels: { en: "English", de: "Deutsch" } },
	look: { channels: [lookChannel], labels: { baseline: "Baseline", simple: "Simple" } }
});
menu.show(() => [...hallMenus(), readInterface()]);
```

| Option | Meaning |
|---|---|
| `keptValues` | Keeps the choices: `get(name)`, `undefined` for none, and `set(name, text)`. `KeptValues` of MPA has both. The names are `language`, `look`, `menu-side` and `text-size` |
| `keptNames` | Other names for these, such as `{ language: "lang", "menu-side": "side" }`, where an application kept them before |
| `drawMenu` | Draws the menus again after a choice |
| `onApplied` | Called with `{ setting, text }` after each setting that took hold, at the start too. `setting` is `language`, `look`, `menu-side` or `text-size`, whatever `keptNames` says. `text` is what was applied, such as `system` for a language, and the `lang` of the page then has the language itself. A page gives its `theme-color` the new colour of the head there. **After a `language`, draw again what shows a number**: words follow the stylesheet and the times of `valueNode` and `momentNode` follow the page, and numbers do not. Call `syncList`, the `show` of a list or a board, and `updateBlock` with the data you have |
| `language`, `look` | `channels` are the sheets that change together, each a `StyleChannel`, see [styles.md](styles.md), or an object with `apply(name)` that gives a promise. `labels` has the choices by name, in their order. With fewer than two, there is no such block |
| `labels` of `look` | May be a function, asked at each drawing. Give one where the looks on offer change while the page stands, or where a label is a word of yours: `() => ({ simple: el("span", { class: "word-simple" }) })` follows the language, and a plain text stays in the old one. A look with `null` for its label has the class `menu-interface-look-<name>`, and its word from the stylesheet |
| `everyone` of `look` and of `side` | A function that gives what is set for everyone, or `undefined`. The menu then has the choice `As set for everyone`, which is kept as an empty text. A side is `start` or `end` |
| `blocks` | Entries of your own, after the others, such as a `Reset` with the picture `power` |

- Give it as the last menu, after the account. Its title is a picture and signs, the same in every language, so that a person finds it on a page they cannot read. A screen reader says its word.
- The menu lies open and flat. The languages come first, then those of the browser and of the system, the looks, the sides and the size, with a gap between them. Each language and side has its own picture, so only the looks have a title. Each look shows a small sample of itself, see `sample` above.
- Call it once for a plane, at the start: it brings back what was chosen before. The function it gives makes the menu at each drawing.
- **Wait for `readInterface.ready`** before you read a word out of a stylesheet: this promise is kept when the choices of the start are in place. It fails when a sheet does not come, as with no connection, so go on in both cases.
- **Call `readInterface.refresh()` when a thing changes that you give**: the looks on offer, or what is set for everyone. It applies what is different, gives a promise too, and the menu shows it at its next drawing. A person who chose nothing follows, and an own choice holds.
- A look that is no longer on offer gives way to the one of everyone, else to the first. It stays kept, and comes back when it is on offer again.
- A language may be `Browser language`, kept as `browser`, which holds for a new person, or `System language`, kept as `system`. Each takes the first language that `labels` has, else the first of `labels`. Some browsers give their own language as that of the system. The `lang` of the page follows.
- **Name each language in itself**, such as `Deutsch`, so that a person finds it in a page of any language.
- With nothing set for everyone, the first look is the one of a new person. The link in the page names the same one.
- Where nobody has set a side, the style decides it.
- The size of the text goes from 80 to 150 percent, beside the zoom of the browser. It is the property `--lt-text-size`, a factor, see [page.md](page.md).
- A sheet that does not load is no choice: the earlier one comes back, and the error goes to the page as an `unhandledrejection`.
- The commands are `interface-language`, `interface-look`, `interface-side` and `interface-size`. Do not use these names for others: the menu takes them, and no other `onCommand` hears them.

## A button with a menu, and a panel

`openPanel(node, content, { isStaying })` opens `content` in a panel under a node, or over it where there is more room. It stands over everything, inside the window, and scrolls inside where it is long. It returns the function that closes it.

- The same call for a node that has its panel open closes it, so one handler of a button does both. The button has `aria-expanded`.
- It closes by a press on a command in it, by a press or the focus elsewhere, and by `Escape`. The focus goes back to its node, before the command is raised.
- With `isStaying` only its node, `Escape` in it and the function returned close it. Use that for a small form.

`menuButton(name, readBlocks, { look, argument, isPressed })` is a button of the set with a menu under it. `readBlocks` gives lists of entries as in "Menus", and is asked at each opening:

```js
headSide.append(menuButton("show-more", () => [commandEntries(subject)]));
```
