# mlt261-model

Keyed collections of records, and lists on screen that follow them. Plain ES modules, with no build step and no dependencies. It needs nothing of `mlt261` or `mlt261-transport`, and knows no command of a service.

Audience: developers who show the data of a service in a web application.

## Use

```js
import { Model, syncList } from "./mlt261-model/index.js";

const model = new Model();
transport.addEventListener("session", ({ detail }) => model.load({ sessions: detail.sessions }));
transport.addEventListener("notice", ({ detail }) => applyNotice(model, detail));

model.addEventListener("change", () => {
	syncList(document.querySelector("index-list"), model.all("sessions"), {
		build: (record) => el("button", null, record.name),
		update: (rowNode, record) => setText(rowNode, record.name)
	});
});
```

The application writes `applyNotice`: which command of its service changes which collection.

## The model

| Call | Does |
|---|---|
| `load({ name: [...] })` | Replaces the whole model. A collection it does not name becomes empty |
| `fill(name, records)` | Replaces one collection, in the order given |
| `put(name, record)` | Adds a record, or merges the given fields into it |
| `drop(name, key)` | Removes a record |
| `all(name)`, `get(name, key)` | Read the records, or one record or `null` |

- The key of a record is its `id`. `new Model({ keyFields: { people: "address" } })` names another field for a collection.
- **A record is frozen.** A change makes a new object, and a record that did not change stays the same object. A view compares by identity.
- The changes of one turn come in one `change` event. Its `detail` is a Map of the collection name to the Set of the changed keys. Data that is the same as before raises no event.

## The list

- `syncList` draws a row only where it is new or its stamp changed. Every other row keeps its element, with its focus, its scroll and its typed text.
- Give `update` where a row holds a field or scrolls. Without it, a changed row is built again: the focus returns to the same place in it, and a typed text is lost.
- A child that `syncList` did not make stays where it is.
- Two items with one key are an error, because one of them would vanish.
- A row that changes its place keeps its scroll where the browser has `moveBefore`. Elsewhere the focus and the selection return, and the scroll of that row starts again.
