# Controls

The elements that show things: items, links, lists, trees, searches, conversations, outputs, panels, steps and frames. Back to [README.md](../README.md).

Audience: developers who build an application with MLT.

Buttons and menus are in [commands.md](commands.md), fields in [fields.md](fields.md), and the blocks of an answer in [blocks.md](blocks.md).

| Control | For |
|---|---|
| `itemNode` | One thing, the same wherever it is met |
| `listHeadNode` | The head of a group in a list, which may fold it |
| `linkNode`, `copyNode` | An address, and a text to copy |
| `syncList` | A list that follows its data |
| `TreeList` | Things inside one another |
| `StageBoard` | Cards that move from stage to stage |
| `ItemCalendar` | Things at a time, by day, by week, by month or as a list |
| `FindBox` | A search in several kinds of things |
| `TalkView` | A conversation |
| `OutputView` | The lines a task writes |
| `stepNode` | A step with its state |
| `pathNode` | The way from the outermost place to the one that is shown |
| `ItemList` | Rows that a person chooses and puts in order |
| `SidePane` | A side beside the content of a screen, at any edge, with an edge to pull |
| `emptyNode` | A place with nothing in it yet |
| `shapeNode` | A place whose content is still being read |
| `pictureNode` | A picture that a press opens large |
| `data-hint` | A few words at a thing, for who asks |
| `frameNode` | The page of another address |

## An item

`itemNode({ icon, name, lines, state, count, progress, checked, command, argument, group, isPressed, isRow })` draws an item. With a `command` it is a button of a list, `button.tile`. Without one it is a `pane-block`, to be read at the head of a menu or in a box. In a list of your own give `isRow: true`: one with no `command` is then a row as the others, with no arrow. `ItemList`, `FindBox` and `TreeList` do so by themselves. What stands inside is the same in both, so a thing looks the same wherever it is met.

- The state and the count stand beside the text. On a plane narrower than 20 letter sizes, as a phone with larger text, they stand under it, so an application needs no rule of its own for that.
- `picture` is the address of a picture of the thing itself, such as a person's. It stands round in the place of `icon`. Where it does not come, the picture of `icon` stands there, so give both.
- `name` and each of `lines` is a text, an element or a list of these. An empty line is left out. A line `{ icon, text }` has a small picture before it.
- A kind of group has the pictures `group1` to `group4`, and a kind of device `device-wifi4`, `device-wifi2`, `device-server` and `device-ceiling`. A person may choose one of `person1` to `person4`: two game pads, a spaceship and a face. A kind that has no picture shows that of its family, `group`, `device` or `person`, so give the kind of a service as `` `device-${kindName}` ``. Any other unknown name shows a dot in a ring.
- The library has the pictures `person`, `group` and `account`. A person, a group and an account are items as any other: in a list with a `command`, at the head of a menu or in a card without one.
- Its layout comes with `mlt.css`, and that of `index-list`, the list of tiles, too.
- **A page that is read, not chosen from, is made of cards**: `<page-cards>` in a `screen-body`, and in it an element with the class `card` for each matter. An `h2` that stands first in a card is its head, with its picture as `data-i`. The cards stand in one column in the middle, and a page with none takes no place.
- `listHeadNode({ icon, name, count, command, argument, isOpen, buttons })` is the head of a group in a list. With a `command` its name is a button with an arrow, and `isOpen` says whether the group is unfolded. The application keeps which groups are open, and gives the rows of an open one after its head. For sections that fold by themselves take `SectionList`.
- A command of the whole list is one of the `buttons` of its head: `buttonNode("add", "add-lamp")`. It stands at the end as a picture, faint until the pointer or the focus comes to the head. Where nothing hovers it is always whole. With `look: "worded"` it shows its word too, has an edge and is never faint. It goes under the name where the head is too narrow for both.
- `<index-list data-none>` says "Nothing here yet." while it is empty. Set it once the application knows the list. `data-none="lamps"` leaves the words to the application: `index-list[data-none="lamps"]:empty::after { content: "No lamps."; }`.
- `state` is written by the stylesheet of the language, from `data-state`. One that the language has no words for stands by its own name. How recently somebody was there has the states `online`, `recently`, `long-ago` and `away`: green, yellow, grey and a darker grey. Their words are the application's. `count` is a number or an element, for what waits in the thing: it stands on the ground of a state that waits.
- **A thing that is checked**, such as a host, is an item whose `state` is `check-well`, `check-warning`, `check-failed` or `check-unknown`. Each has a word, a picture and a colour of its own, and `check-unknown` an empty ground with a dashed edge. Give `check-unknown` where no check has come, never no state. Put the reason into `lines`, and the moment of the check into `checked`, which shows how long ago it was:

  ```js
  itemNode({ name: "north", state: "check-warning", lines: ["The disk is 91 % full"], checked: checkMoment, command: "open-host", argument: "north" });
  ```

- `progress` is `{ done, total }`, shown as a bar with its numbers under the lines. With no `total` the end is not known.
- `tags` is a list of short texts, each a mark of its own under the lines. They take as many lines as they need. One that is longer than the place is cut, and whole on hover. A find over the items reads them with the other words, with a blank between two. Elsewhere, as in the facts of a menu, `valueNode(tagList, { kind: "tags" })` gives the same marks.
- `tagsNode(tagList, "find-tag")` gives tags that are pressed, for the facts of a menu or a card. Each raises that command with its text as the `argument`, such as to choose all items with it. In an item that is pressed itself the tags stay marks, because no button stands in a button. Data of a service can name no command, so its tags are marks too.
- `openEntries({ argument, isOpenable, address })` gives the entries that open the item. The application answers their commands, and each gets the `argument`.
  - `open` shows the item inside the application. It is there where the application has a view for it, `isOpenable`, and never leads the page away.
  - `open-tab` opens the item at its own site. It is there for an address of the web, and for `address: true`, an address that the service makes on request.
  - `open-address` shows the address in a box. It is there only for an address that no tab opens, such as `mailto:`, so a menu never has both. The application opens the tab for `open-tab`. The `addressCommands` of MPA does it, and shows the box `link-blocked` where the browser blocks the tab.

```js
itemNode({ icon: "lamp", name: "Hall", lines: ["Ground floor"], state: "lit", count: 2, command: "pick", argument: "hall", isPressed: true });
```

## A problem

`problemNode({ level, name, cause, next, moment, command, argument }, ...actNodes)` is a row that says what is wrong, why, and what to do next, without being opened.

```js
listNode.append(problemNode({ level: "error", name: "The hall is dark", cause: "The fuse is out", next: "Put in a new fuse", moment: "2026-05-04T09:30:00Z", command: "open", argument: "p1" },
	buttonNode("retry", "retry", { argument: "p1" })));
```

- `level` is one of the [levels](#levels). Any other is shown as `warn`.
- `cause`, `next` and `moment` may be left out, and take no place then.
- With a `command` a press anywhere on the row raises it. The `actNodes`, the buttons of the next act, keep their own press.

## The way back through nested places

`pathNode(label, places)` is a line of the places above the one that is shown. A press on one opens it.

```js
screenBody.prepend(pathNode("Where you are", [
	{ name: "Houses", icon: "group", command: "open-houses" },
	{ name: "Hall", command: "open-house", argument: "h1" },
	{ name: "Lamp" }
]));
```

- A place is `{ name, icon, command, argument }`, as those of an item. The outermost comes first.
- The last is the place that is shown. It cannot be pressed, and a screen reader calls it the current page.
- `label` is the name of the line for a screen reader, in the language of the page.
- In a narrow place the line goes on in the next row. No step is hidden.
- It shows where a thing belongs. The way that a person came is for the Back of the browser, see [page.md](page.md#steps-back).

## An empty place

`emptyNode({ icon, name, text }, ...actNodes)` says what comes to a place that has nothing yet, and offers the first step.

```js
listNode.append(emptyNode({ icon: "group", name: "No scenes yet", text: "A scene sets many lamps with one press." },
	buttonNode("add", "add-scene", { look: "command" })));
```

- Put it into the `index-list` once, after the head. The list hides it while it has a row, and shows it again with the last one gone. `syncList` leaves it where it is.
- `icon`, `text` and the buttons may be left out, and take no place then.
- Append it once the application knows that the list is empty, or has its rows. Before that the list is still being read, and not empty.
- `data-none` is the short form, for a list where nobody adds a thing.

## What is still being read

`shapeNode(shape, { count, columns })` stands in the place of a content that is on its way, in the shape that it will have.

```js
listNode.append(shapeNode("items", { count: 4 }));
```

| Shape | For |
|---|---|
| `items` | A list of items |
| `table` | A table, with `count` rows and `columns` columns |
| `chart` | A chart, with `count` bars, 12 where nothing is said. It takes the height of its place |
| `figures` | A few numbers with their names |
| `text` | Lines of a text. A name that is not here is shown so too |

- `count` and `columns` of the others are 3 where nothing is said. Take the number that the content had last time, where it is known.
- It keeps its room from the start and shows after a third of a second. So a quick answer shows no shape, and nothing moves when it comes.
- An `index-list` hides it while it has a row. In any other place, put the content in its stead. Remove it too where the answer is empty, and append an `emptyNode`.
- A screen reader hears "Loading…" once it shows. In a panel the state says it.
- The kind of block `tabs` shows it by itself for a page that is read when it is opened.

## A picture that opens large

`pictureNode(address, text)` shows a picture in its place, and a press shows it as large as the window allows, with its `text` under it.

- Every value of the kind `image` is drawn by it, so a view, a table and a form have it with nothing to do.
- Its close button, a press beside the picture and Escape close it. The focus goes back to the picture.
- It lies over a box and closes nothing under it, so a text that somebody types there is kept.
- Only an address that [values.md](values.md) names is loaded. For any other the answer is `null`.
- A manual loads no picture. An application that may fetch one puts it in the place of the `span.picture-name`, see [blocks.md](blocks.md).

## A hint

`data-hint="<text>"` gives a thing a few words that show at it when a person asks for them. The plane shows them, and an application calls nothing.

```js
el("button", { "mlt-click": "restart", "data-hint": "The lamps go out for a minute" }, "Restart");
```

- It comes to a pointer that rests on the thing for half a second, at once to the focus that a key brings, and to a finger that presses for half a second. That long press raises no command.
- It goes with the pointer, with the focus, with the next press and by Escape, which closes nothing else then. The pointer may go onto the hint to read it.
- A button that shows its picture alone, as in a head, has its word for a hint with no attribute.
- Words that the thing shows itself are not shown again.
- A hint is an addition. What a person must know to go on stands in the page.
- A screen reader reads it as the description of the thing.

## A balloon

`plane.showBalloon({ text, level }, actNode)` tells a news that needs no answer, such as a device that has connected. It stands over any screen and over an open box, below the head, and takes neither the focus nor a key.

```js
const closeBalloon = plane.showBalloon({ text: "Kitchen has connected", level: "done" }, buttonNode("open", "open-lamp", { argument: "kitchen" }));
```

- `text` is a text or an element. `level` is one of the [levels](#levels), and `info` where it is none of these.
- `actNode` is one button or link, where there is something to do. Its press raises its command and closes the balloon.
- The same news again is the same balloon with a count, and has its time anew. One whose button has a function in place of a command, such as an "Undo", is always a balloon of its own.
- It goes by itself after a time that grows with its length, five seconds at least. Nothing goes while the pointer or the focus is in one of them. Three stand at once, and the next ones wait for a place.
- Its cross closes it, and so does Escape while the focus is in it. The call gives a function that closes it too, for a news that is no longer true.
- A screen reader reads it politely, with the word of its level.
- `plane.clearBalloons()` takes all of them away. `Application` of MPA does it at a sign-out.
- What a person must answer or must not miss is a box or a problem, and "Saved" after a press is `plane.say`. What stays in sight and may wait is a line, see [page.md](page.md), "A line that stays".

## A link, and a text to copy

`linkNode(address, ...content)` is the one link. An address of `https`, or of `http` at the page's own origin, opens in a tab beside the page. A mail address and a phone number go to their application. Any other address is shown as a text, with the address on hover.

**A button with an address is that link among the commands.** In `view-commands` and `form-commands` it has the look of the buttons beside it, and `data-i` gives it a picture:

```js
const siteLink = linkNode("https://lamps.example/", "Lamps");
siteLink.dataset.i = "open-tab";
commandsNode.append(siteLink);
```

`copyNode(text, ownNode)` is a text with a small button that copies it, and an address in it is that link. `ownNode` may be left out. It is an element that shows the text in another way, and is never a link. A click on the link opens the tab. Where the browser blocks the tab, the address is copied and a line says so. A click with a key held is left to the browser. The element is `value-copy`, with the class `copied`, `blocked` or `refused`, and the words stand in the stylesheet of the language.

## A list that follows its data

```js
model.addEventListener("change", () => syncList(document.querySelector("index-list"), model.all("sessions"), {
	build: (record) => el("button", null, record.name),
	update: (rowNode, record) => setText(rowNode, record.name)
}));
```

- `syncList` draws a row only where it is new or its stamp changed. Every other row keeps its element, with its focus, its scroll and its typed text.
- **A row that was drawn in another language counts as changed**, so its numbers and times are written in the new one. Call `syncList` again when the `lang` of the page changes. `PanelBoard` draws its panels anew then too.
- Give `update` where a row holds a field or scrolls. Without it, a changed row is built again: the focus returns to the same place in it, and a typed text is lost.
- A child that `syncList` did not make stays where it is.
- Two items with one key are an error, because one of them would vanish.
- A row that changes its place keeps its scroll where the browser has `moveBefore`. Elsewhere the focus and the selection return, and the scroll of that row starts again.
- `key(item)` names a row, and is `item.id` where it is left out. `stamp(item)` is what a row is drawn from, and is the item itself where it is left out. So a changed item is a new object, as the `Model` of MPA gives it.

## Rows chosen and put in order

`ItemList` is a list of items, one below another, for work that a person puts in order, or does to several at once.

```js
const workList = new ItemList(document.querySelector("work-place"), {
	label: "Open work",
	actNodes: (chosenItems) => [el("button", { type: "button", onClick: () => closeAll(chosenItems) }, "Close")],
	moveItem: ({ id }, beforeId) => transport.ask("order-work", { id, before: beforeId })
});
workList.show([
	{ id: "hall", name: "Hang the lamp of the hall", command: "open-work", argument: "hall" },
	{ id: "gate", name: "Wire the gate", command: "open-work", argument: "gate" }
]);
```

| Option | Meaning |
|---|---|
| `label` | The name of the list for a screen reader |
| `actNodes(items)` | The buttons for the chosen items, in the order they stand. Without it nothing can be chosen |
| `moveItem(item, beforeId)` | Moves an item before another one, or to the end where `beforeId` is null. It gives a promise. Without it nothing can be moved |
| `menuNode(item)` | A button for the menu of one item |

- An item is that of `itemNode`, and its `id` is a text.
- **A row is moved in three ways**: by its two buttons, by dragging its handle with the mouse or a finger, and by keys. Shift with an arrow up or down moves it by one, and Shift with Home or End to an end. Escape gives a drag up.
- A row goes at once, and is marked as busy until the answer. Where the promise fails, the row goes back and says why. Where it gives `false`, the row goes back and says nothing.
- A row that is moved again before the answer goes on. The service then gets the last place, after its first answer. Where that answer refuses the move, the row goes back and the later place is not asked for.
- `show(items)` gives the list anew, in the order of the service. A row whose move is not answered stays where it goes.
- `pickedItems` are the chosen ones, and `unpick()` chooses none. An item that is gone is chosen no more.
- After a move a screen reader hears the place, such as "2 / 8".

## A side beside the content

`SidePane` puts a side at an edge of a screen, for notes, a preview or a log beside the work.

```js
const notesSide = new SidePane(noteScreen.screen.querySelector("screen-body"), {
	label: "Notes", edge: "end", size: keptSize,
	onSize: (newSize) => keepSize(newSize),
	onToggle: (isOpen) => notesButton.setAttribute("aria-pressed", String(isOpen))
});
notesSide.bodyNode.append(notesNode);
notesButton.addEventListener("click", () => notesSide.isOpen ? notesSide.close() : notesSide.open());
```

| Option | Meaning |
|---|---|
| `label` | Its title, and its name for a screen reader |
| `edge` | `start`, `end`, `top` or `bottom`. `end` where it is left out |
| `size` | Its part of the whole in percent, from 15 to 70. 30 where it is left out |
| `onSize(size)` | Hears a new size once a pull ends, and after a key. The application keeps it. A size that did not change is not told |
| `onToggle(isOpen)` | Hears each opening and closing, whoever did it |

- What stood in the host goes into `contentNode`. The application fills `bodyNode`. Both scroll each for itself.
- The host needs a height of its own, as a `screen-body` has it.
- **The edge is pulled** by the mouse or by a finger, and Escape gives the pull up. The arrow keys move it by 5 percent the way they point. Home and End give the least and the greatest size.
- **In a plane under 800 pixels wide the side lies over the content**, behind a shade. It takes the focus, and the content takes no press. The shade, the close button and Escape close it, and the focus goes back. It has a size of its own there. `isOver` says whether the side lies so.
- A side that stood beside the content closes as the window gets narrow. So on a phone open it only after a press.
- One host takes one side. For two, the second one gets the `contentNode` of the first as its host.

## Sections that fold

```js
const closedIds = new Set(["later"]);
const sectionList = new SectionList(document.querySelector("section-list"), { closedIds, build: ({ id, name, progress }) => itemNode({ icon: "to-do", name, progress, command: "open", argument: id }) });
sectionList.show([
	{ id: "now", name: "This week", count: 2, progress: { done: 1, total: 2 }, items: [{ id: "a", name: "Lamps", progress: { done: 3, total: 4 } }] },
	{ id: "later", name: "Later", items: [] }
]);
```

- A section has an `id`, a `name`, its `items`, and may have a `count` and a `progress`. `build(item)` gives the element of a row and `update(rowNode, item)`, where it is given, changes one in place, as in `syncList`. A focus in a row stays with that row either way.
- `closedIds` is the Set of the closed sections. The list changes it as the person folds, and the application keeps it.
- The rows of a closed section are drawn when it opens.
- The title of a section stays at the top of what scrolls while its own rows are in sight.
- `command` is its name on the bus, see "The bus" in [elements.md](elements.md). Each fold is told there, and one can be asked for.
- A section that comes anew stays open or closed as the person left it.

## A tree

```js
const folderTree = new TreeList(document.querySelector("tree-list"), { label: "Folders", openIds, readEntries: (entry) => readFolder(entry.id) });
folderTree.show(folders);
```

`TreeList` shows things that stand inside one another. An entry is an item as `itemNode` takes it, with an `id` that is its own in the whole tree. One that holds others has them in `entries`, or `hasEntries: true` where they are still to be read.

- A press on an entry raises its `command`, and its arrow folds and opens it. An entry with no command opens by a press anywhere on it.
- `readEntries(entry)` gives a promise of what stands inside. It is asked at each opening, so what is folded is fresh when it opens again. A failure stands in the tree by its message, and a press on it reads again.
- `openIds` is the set of what is open. Give one of your own to keep it, for instance between two visits.
- `show(entries, { isAllOpen: true })` opens all that is at hand, as for the finds of a search. What the person had opened comes back with the next `show` without it.
- `show` changes only the rows that changed, as `syncList` does. An entry that did not change is the same object.
- The keys are those of a tree on a desktop: the arrows go, open and fold, and `Home`, `End`, `Enter` and Space do what they say. Tab comes to one row.

## A search

```html
<search-field data-i="search"><input type="search"></search-field>
<index-list></index-list>
```

```js
const houseFind = new FindBox(document.querySelector("search-field"), document.querySelector("index-list"), {
	label: "Find in the house",
	groups: [
		{ id: "rooms", label: "Rooms", icon: "room", find: (text) => roomsWith(text) },
		{ id: "papers", label: "Papers", icon: "paper", isRemote: true, find: (text) => askPapers(text) }
	]
});
```

**Every search has a cross of its own**, inside it and only while there is a text: `FindBox`, the filters of `RecordTable`, the find inside a text and an output, and a searched choice in a form. For a plain `search-field`, append `clearNode(inputNode)`: it empties the field, raises its `input` event and gives it the focus.

`FindBox` finds in several kinds of things at once, and shows what it found under a head for each kind. A find is an item as `itemNode` takes it, with an `id` that is its own in its kind.

- A kind at hand is looked through at each letter. One with `isRemote` is asked from three letters on, once the typing has rested. It answers by a promise of the finds, or of `{ rows, hasMore }`. An answer to words that have changed since is dropped.
- `findMore(text, finds)` of such a kind is a second round, for instance with other words for the same thing. It starts once the first answer is shown, and gives a promise of more finds, or of an empty list. They come below the first ones, each `id` once. The search has ended for the person by then, so nothing waits on this round, and a failure of it is not said.
- A kind that did not answer says why, and is asked again by a press. The others stand.
- A press on a head shows that kind alone, and a second press shows all.
- `find(text)` searches for words that the application gives. `refresh()` looks again through what is at hand, after a change of it, and asks no service. `refresh({ isAskedAnew: true })` takes away what a service found and asks it again for the same words, as when the person takes another role.
- `onText(text)` hears each change of the words, for instance to keep them.
- The list is hidden while there are no words. The arrows go from the field through the finds and back.
- A head with no `label` takes its words from the language file, by the class `find-<id>`.

## A conversation

```js
const roomTalk = new TalkView(document.querySelector("talk-view"), { label: "Kitchen", onSend: (text) => sendText(text) });
roomTalk.show(messages);
```

`TalkView` shows what was said, the oldest first, with a line to write in. A message is `{ id, writer, moment, state, text, isOwn }`, and one that did not change is the same object, as with `syncList`.

- It stays at its end while a person is there. One who reads further up stays at the same message, also when older ones come before it, and the button `newest` says how many are new.
- `onSend(text)` gives a promise. The text stays in the line until it is sent, and a failure is said below it. What was typed meanwhile is not lost. Without `onSend` there is no line.
- `Enter` sends, and with Shift it makes a new line. On a phone `Enter` makes a new line, because its keyboard has no other key for that.
- The application shows a text of its own right away by a message with a `state`, and gives the same message without it once the service has it. The words of a state stand in the language file, as for an item.
- A message of more than 1200 letters or 16 lines shows its beginning, with the button `show-more`. Once opened it stays open.
- `onType(text)` hears each change of the line, and an empty text once it is sent. `typedText` is what stands in the line at the start. With these two an application keeps a half-typed text while the person is elsewhere, and knows that there is one before it closes.
- `drawText(message)` draws a text in another way, as with `markdownNodes`, see [blocks.md](blocks.md).

## An output

```js
const buildOutput = new OutputView(document.querySelector("output-view"), { label: "Build", findLabel: "Find in the output" });
buildOutput.show(lines, firstNumber);
```

`OutputView` shows the lines that a task writes, in their order. A line is a text, or `{ text, level }` with one of the [levels](#levels). Each call gives all lines that are kept, and only what is new is drawn. The last line may have grown since.

- It follows its end and stays where a person reads, as a conversation does, with the same button `newest`.
- `firstNumber` is the number of the first line given, and 0 when left out. An application that keeps only the last lines counts it up, and the list says that older lines are not kept.
- The last 2000 lines stand in the page. Of a longer output the older ones are left out, and the list says so too.
- An output that takes the place of another one is told from it by a gap in the numbers, or by a number that goes back. For one that starts at the same number make a new `output-view`.
- With a `findLabel` a search stands above the lines. It marks each line that holds the words, in any case, and says how many there are. `Enter` goes to the next one, and with Shift to the one before.

### A line for commands

```js
const consoleOutput = new OutputView(outputNode, { label: "Console", onSend: (text) => runCommand(text), readSent: () => sentTexts, readOffers: () => ["help", "clear"] });
```

With `onSend` a line to type in stands below the lines, with the button `run`.

- `onSend(text)` gives a promise, as in a conversation: the text stays in the line until it is taken, and a failure is said below it. The application adds what was typed to the lines, if it is to stand there.
- `Enter` runs the line, on a phone too.
- `readSent()` gives the texts of before, the newest first, and the application keeps them. The arrow up brings them back one by one. The arrow down goes the other way, and ends at what was half typed.
- `readOffers()` gives the words that the browser offers while a person types. It is asked each time a person comes to the line.

### A task that runs

```js
const buildOutput = new OutputView(outputNode, { label: "Build", findLabel: "Find in the output", buttons: [buttonNode("stop", "stop", { argument: "b1", look: "command" })] });
buildOutput.isRunning = true;
```

`buttons` stand in the bar over the lines while `isRunning` is true, and go when the application sets it to false. The application answers their commands.

## The ways of a sign-in

```js
showWays(document.querySelector("view-commands"), [
	{ id: "key", name: "Key of this browser" },
	{ id: "house", name: "The house", icon: "house", state: "waiting" }
], { command: "sign-in" });
```

- A press raises the `command` with the ID of the way as its argument. `sign-in` where nothing is said.
- `state` is `waiting` while a way is being opened, `unready` while it cannot be used yet, and `refused` with a `reason`. A refused way can be pressed again. With no state it is ready.
- Call it again with the new list as a state changes. The focus stays.
- The picture is `icon`, or the `key`. Each button has the class `button-way-<id>`, so a stylesheet of the application gives one its own mark.
- What a way does is no matter of MLT. In MPA `signInSteps` takes the command.

## Panels and their board

A panel says one thing at a glance, and leads to the rest.

```js
const panelBoard = new PanelBoard(document.querySelector("panel-board"), {
	arrangement: keptValues.get("dashboard"),
	onArrange: (arrangement) => keptValues.set("dashboard", arrangement),
	drawContent: ({ id, block }) => block && blockNode(block, id, {})
});
panelBoard.show([
	{ id: "lamps", title: "Lamps", moment: "2026-05-04T09:30:00Z", command: "open", argument: "lamps", block: { kind: "figures", items: [{ name: "On", value: 12 }] } },
	{ id: "doors", title: "Doors", state: "failed", reason: "The gate does not answer" }
]);
arrangeButton.addEventListener("click", () => { panelBoard.isArranging = !panelBoard.isArranging; });
```

Panels keep their own height, and each stands right below another with the gap alone between them. The next panel takes the highest free place, and no panel begins above the one before it. So the eye, the keyboard and a screen reader meet them in one order. Below the last panels the board ends as they do.

| Field of a panel | Meaning |
|---|---|
| `id`, `title` | Its ID on the board, and its name |
| `moment` | When its content was read. The panel shows how long ago |
| `state`, `reason` | `loading`, `old`, `cut`, `failed`, `refused` or `empty`, and why. `cut` is a content that is not whole. With none the content is read and current. What was read before may stay under each of them |
| `command`, `argument` | What a press anywhere on the panel raises. A link or a button inside it keeps its own press |

- `arrangement` is `{ order, hidden }`, two lists of IDs. `onArrange` gets it anew after each change. The application keeps it, for instance in the `KeptValues` of MPA.
- **A panel that the person has not placed yet comes last**, so a new one is seen. One that is not there today keeps its place.
- While `isArranging` is true, each panel has buttons to move it and to hide it, and the hidden ones are shown to be brought back. A handle beside them drags it to the place of another panel, by the mouse or by a finger. Escape gives the drag up. The keys use the buttons.
- `isHidden(id)` says whether the person has hidden a panel, and `bringBack(id)` shows it again in its place without arranging. `onArrange` is told. Ask the person first, for instance where a message leads to a panel that is hidden.
- A panel is drawn anew where its record is another object, as a row of `syncList`.
- `panelNode(panel, ...content)` makes one panel with no board.

## A table of records

`RecordTable` is for work over many records. A table inside an answer, only to be read, is the block `table` in [blocks.md](blocks.md).

```js
const lampTable = new RecordTable(document.querySelector("screen-body"), {
	label: "Lamp log", order: { by: "at", isDown: true },
	columns: [
		{ name: "at", kind: "day", label: "Day", canSort: true },
		{ name: "who", label: "Who", canSort: true, canFilter: true },
		{ name: "state", kind: "choice", label: "State", options: [{ id: "on", name: "Lit" }, { id: "off", name: "Dark" }], canFilter: true }
	],
	readPage: ({ order, filters, from, count }) => readLamps({ order, filters, from, count }),
	menuNode: (row) => menuButton("menu", () => [commandEntries({ kind: "lamp", argument: row.id })]),
	actNodes: (rows) => commandButtons({ kind: "lamps", argument: rows.map(({ id }) => id).join() })
});
lampTable.show(lampPage.rows, { hasMore: lampPage.hasMore, total: lampPage.total });
```

A row is `{ id, cells, isMarked, command, argument }`. `id` is a text, and `cells` has the values by the names of the columns. With a `command` a button opens it, in the first column that has no `actNode`.

| Given | Meaning |
|---|---|
| `columns` | Declared as fields. `canSort` makes the head a button, and `canFilter` gives a filter: a choice where the column has `options`, else a text to find |
| `order` | `{ by, isDown }`, the order it starts with |
| `readPage` | Reads rows from the service. It answers `{ rows, hasMore, total }`, and `total` may be left out. `from` is how many rows are there already. `count` comes only with `refresh()`, and asks for as many rows as there are |
| `menuNode(row)` | The menu of a row, or nothing |
| `command` | Its name on the bus, for the order and the filters, see "The bus" in [elements.md](elements.md) |
| `actNodes(rows)` | What can be done with the picked rows. With it each row has a box to pick it |
| `hasNumbers` | Each row has the number of its place, which follows the order and the filters |

- A column may have an `icon` beside its name. Columns side by side with the same `group` stand under one common head of that name. In a narrow place, where a row is a list of values, each value says both.
- A column with `kind: "command"` and `actNode(row)` holds one act of the row, such as a button. It answers nothing where the row has none. The button that opens a row stands in the first column with no `actNode`.
- **With every row at hand the table orders and filters by itself.** Where the service said `hasMore`, it asks the service for each order, filter and next page. The rows stand until the answer, and only the newest answer counts. A text is asked for once the typing rests.
- A row with no value in the ordered column stands last, in both directions.
- `filters` has the ID of an option or the typed text, by the name of the column.
- A refused read shows its reason over the rows, with a button to try again.
- Where a pressed button goes away, the focus stays in the table: after the last page on the last of the rows before it, after a new try on the table, and with nothing picked any more on the box for all.
- An act gets only rows that are seen: one that a filter takes away is picked no more. `pickedRows` gives them, and `unpick()` clears them.
- `refresh()` reads as many rows again as there are. A row is drawn anew only where it changed.
- On a narrow plane a row is a small card, and a choice over the rows orders them. For this the table stands inside a plane.

## A planning board

```js
const lampBoard = new StageBoard(document.querySelector("screen-body"), {
	label: "Lamps", stages: [{ id: "new", name: "New" }, { id: "wired", name: "Wired" }, { id: "lit", name: "Lit" }],
	movesOf: ({ stage }) => stage === "new" ? ["wired"] : ["new", "lit"],
	moveCard: async ({ id }, stageId) => stageId === "lit" && !await askLight(id) ? false : moveLamp(id, stageId)
});
lampBoard.show([{ id: "a", stage: "new", name: "Hall lamp", lines: ["Ada, until Friday"], command: "open", argument: "a" }]);
```

- A column stands for each stage, with the count of its cards. A card is `{ id, stage }` with the fields of [an item](#an-item). `id` is a text. A card whose stage is not among `stages` is not shown.
- A card moves by its button `move-to`, by `Shift` with the left or right arrow key, and by its handle, with the mouse or a finger. All three offer only what `movesOf(card)` gives. Without `movesOf` every other stage is allowed, and a card with no move has no handle.
- `moveCard(card, stageId)` does the move, and may ask the person first. **The card goes to its new column at once.** Where the call throws, it goes back and shows the message of the error. With the answer `false` it goes back with no reason.
- A card whose move is not answered takes no other one. `show()` leaves it where it goes.
- `menuNode(card)` gives a card its own menu.
- On a narrow plane one column is shown, and the names of all with their counts choose it. A card can be dragged onto a name.

## A calendar

```js
const runCalendar = new ItemCalendar(document.querySelector("screen-body"), {
	label: "Routines", zone: "Europe/Riga",
	readEntries: ({ from, until }) => service.ask("runs", { from, until })
});
runCalendar.open();
```

`ItemCalendar` shows things at a time: as a day, a week, a month or a plain list. The block `calendar` puts one into the answer of a service, see [blocks.md](blocks.md). `readEntries` gives a promise of these entries:

```js
{ id: "n4", kind: "night", moment: "2026-05-04T02:00:00+03:00", until: "2026-05-04T03:30:00+03:00", name: "Nightly copy", state: "failed", command: "open", argument: "n4" }
```

- `view` is the first view, `week` where it is left out. `readNow()` gives the time now in place of `Date.now`, as in a test.
- An entry is `{ id, kind, moment, until }` with the fields of [an item](#an-item). `moment` and `until` take each form that `momentNode` takes. `until` may be left out.
- `readEntries({ from, until })` is asked for a span when that span is opened, and never for more. Both are texts in UTC. An answer to a span that was left meanwhile is dropped. Where the call fails, its message stands there with a button to try again.
- `refresh()` asks for the shown span again, as when the service says that something changed. What is shown stays until the answer, and an open fold and the focus stay as well.
- `open({ view, day })` shows another view, `day`, `week`, `month` or `list`, and the span that holds the day, a text such as `2026-05-04`. A week begins on Monday.
- **Entries of one `kind` and `state` in one hour are one row with their count**, which opens. So one that failed never hides among those that did not. An entry with no `kind` stands alone.
- **A month shows whole weeks**, so it asks for the days of the months beside it too. Those have another ground, and the first day of each month is named with it. There a day has one row for each `kind` and `state`, and four rows at most. The last one then counts the others, and says `failed` where one of them failed. A press on it, or on a date, opens that day.
- A line marks now in a day, a week and a list. A past entry has a whole line at its side, one that runs a double line, and one to come a broken line. The list says it in a word too, and a screen reader hears that word in every view.
- With less than 600 px of room a day, a week and a month are lists by day. The table comes back with the room. The list of a month has the days alone that hold something.
- All times are those of `zone`, by default the zone of the browser. Its name stands above only where the two differ. On a day when the clock changes the span asked for has its true length, and the table keeps its 24 rows.
- The Tab key stops once in the entries. The up and down arrows go by time, and the left and right ones to the nearest entry of another day. In a list there are only up and down. In a month the up and down arrows go through a day, then to the week beside it, and the left and right ones to the date beside.
- `menuNode(entry)` gives an entry its own menu.
- An entry that began before the span and still goes on stands at the start of the span.

## Steps

```js
syncList(document.querySelector("ol.steps"), steps, { stamp: JSON.stringify, build: stepNode });
```

Call it again with the whole list as the work goes on. With this `stamp` a step is drawn again only where its data differs, also where the service sends every step anew.

`stepNode` gives one step of an `ol` with the class `steps`. A step is `{ id, name, state, hint, moment, reason, parts }`. Its `state` is `done`, `now`, `failed` or `skipped`, and any other is still to do. A `reason` stands open under its step and keeps its lines. `parts` are steps within a step, such as the hosts of a deploy. They are listed only where their states differ or one has a `hint` or a `reason`. A step with no `state` of its own has the one of its parts that matters most. A picture shows it, and a screen reader hears its word from the language file. The block `steps` draws a whole list by it, see [blocks.md](blocks.md).

## A page in a frame

`frameNode(address, title)` shows the page of another address inside the application. It fills its place, and a picture stands there until the page has come. An address that `el` refuses loads nothing. `frameNode(address, title, { sandbox: "allow-scripts allow-forms" })` gives its page these rights and no others, in the words of the attribute `sandbox` of an `iframe`. Without `allow-top-navigation` the page cannot lead the application away. With no `sandbox` the page has the rights of any framed page. With `frameNode(address, title, { command: "menu" })` a half-round button stands at its edge on a plane narrower than 800 px, where the menus are behind the page, and raises that command. Put it into a screen with `isKept`, and it does not load again when a person returns, see "Windows" in [page.md](page.md).

## Small elements

These are markup alone, drawn by the stylesheets:

| Markup | What it is |
|---|---|
| `<search-field data-i="search"><input type="search"></search-field>` | A search field with its picture, for the head of a screen |
| `<or-line><b></b></or-line>` | A broken line with the word "or", between two ways |
| `<button class="provider" aria-disabled="true">` in `view-commands` | The button of a sign-in provider. It is grey while `aria-disabled` says that its script is not there yet |

## Levels

A colour says how grave a thing is, and never stands for looks alone. A dialog, a problem in a list, a balloon, a block of text and a line of a log have the same five levels.

| Level | What it says | In a dialog, `kind` |
|---|---|---|
| `info` | Good to know | `info` |
| `done` | It worked | `success` |
| `warn` | Look at this, nothing is lost | `alert` |
| `error` | It failed | `error` |
| `danger` | An act that cannot be undone, or that reaches a system in use, other people or a paid service | `danger` |

- Each has one picture and one word, so no level is told by its colour alone. A screen reader reads the word. That of `danger` is seen by everybody.
- A dialog of the kind `danger` starts on Cancel, so a stray Enter does nothing.
- `setLevel(node, level)` marks an element of the application, such as a row of its own list. It gives the picture and the word. The colour of such an element is the stylesheet of the application's own, by `[data-level=danger]`.
