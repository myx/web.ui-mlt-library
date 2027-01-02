# Dialogs

The boxes that every interface needs, each known by its ID. Back to [README.md](../README.md).

Audience: developers who build an application with MLT.

## Open one

A dialog is a box known by its ID. `plane.openDialog(id, data)` opens it, and gives a promise.

```js
plane.addDialogs(basicDialogs({ controls, records, find }));
const answer = await plane.openDialog("confirm", { kind: "danger", text: "Stop the lamp?", commands: ["stop"], send: () => service.ask("stop") });
```

- The answer is `{ command, values, result }`: the command pressed, the values of the fields and what `send` gave. It is nothing where the box was closed.
- With `send(formValues, commandName)` the box stays open while the work is done, and a refusal stands in it. Where the box was closed meanwhile, the promise is refused with that error.

| ID | What it has by itself |
|---|---|
| `message` | The button OK. With nothing but words in it, any press closes it |
| `error`, `refused` | The button OK, or the commands of the data, such as `retry` |
| `confirm` | One command to agree |
| `confirm-word` | The same, and `word`, which a person types first. It is an error without one |
| `ask-value` | The fields of the data, and OK |
| `link` | `link`, an address with its copy button |
| `link-blocked` | The same, where the browser opened no tab for it |
| `leave` | The command `leave`, where typed text would be lost |
| `sign-in-ways` | The ways are the `commands` of the data |
| `sign-in-address`, `sign-in-code`, `sign-in-password` | Their fields, marked for the password store of the browser |
| `new-version`, `install` | The command `new-version`. The steps of an install are the `text` of the data |
| `offline`, `connecting`, `expired`, `obsolete` | The state, and the command that leads out of it. `connecting` has none |

What the data may hold, for each of them:

- `title`, `titleShort` and `text`: a text, or an element of the application. A dialog header uses `titleShort` when given, else `title`. Without a title the words come from the stylesheet of the language.
- `about`: an element or a list of them, shown after the text. `detail`: a text that is folded.
- `kind`: `alert`, `error`, `danger`, `info` or `success`. It gives the ground, the text colour, the head and the picture, and is one of the [levels](controls.md#levels): `alert` is `warn`, and `success` is `done`. `icon` is another picture. An `icon` with no `kind` gives the box the tone of that picture, as `data-tone`.
- `commands`: the names of its buttons. An empty list leaves OK alone. With the kind `danger` they are harmful ones, and the box starts on Cancel.
- `fields`, `values`, `word`, `plan` and `blocks`, as those of a form. `askPlan(planName, formValues)` gives the plan. `formId` names the form: one added with `addForms` brings its fields, its commands and its picture, and a template may lay it out. The `fields` follow those of that form.

An application makes one its own in two ways:

- **By a template** with the ID `mlt-dialog-<id>`. It holds a `modal-body`. `header-body`, `view-image`, `view-text`, `view-detail` and `view-commands` name the places. A text, a detail and commands with no place follow at the end.
- **By a function**: `plane.addDialogs({ "<id>": (plane, data) => <a promise> })`. A dialog of its own is added the same way, and may open a basic one. An ID that nobody added is an error, and `plane.dialogIds` lists those that are there.

Escape, a press beside the box and the button in its head close it. With something typed in it they ask first, in the box itself, with `Back` and `Leave`. The same again, or typing on, goes back to the text. `Cancel` closes at once, and while a command is under way nothing is asked. `plane.closeModal()` closes the box on top with no question, and `plane.view.isTouched` says whether something is typed there. One box is open at a time.

## Full screen and the dialog menu

A dialog has a menu when a command has `isExtra`, when a field has `menu`, or when the data says `hasMenu: true`. The data may also say `isFull: true` to start the dialog full screen. In the menu the block of the selected field stands first, while that field has `menu` entries. The dialog action block has every command, the extras among them, and `Close`.

- The buttons of the form hold the commands without `isExtra`. `form.submit(commandName)` runs an extra command too.
- A field menu entry is a normal [menu entry](commands.md#menus). Its command reaches the application, not the form, and the dialog stays open.
- The button `maximize` in the head turns the dialog to fill the plane and back. A dialog with a menu fills a plane narrower than 44em or lower than 32em by itself, and its menu stands beside its body.
- `dialog-submit` and `dialog-maximize` are the commands of the dialog menu itself. No dialog command reaches the application.
