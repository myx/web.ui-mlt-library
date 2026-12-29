# mpa261

What most applications need besides their interface: one WebSocket to a service, the keys that sign a person in, the model of what the service said, the choices a person made, what the service offers them, the requests on their way, the messages that the service pushes, what a person sees of a lost connection, and the session with its end in every window. One ES module, `mpa.js`, with no build step and no dependencies. It imports nothing of `mlt261`, and knows no element and no style. An application makes both and joins them.

Audience: developers who connect a web application to a service.

## Use

```js
import { FrameTransport, BrowserKey, Model, signInWithKey } from "./mpa261/mpa.js";

const model = new Model();
const transport = new FrameTransport({ url: "/api" });
transport.addEventListener("session", ({ detail }) => model.load({ sessions: detail.sessions }));
transport.addEventListener("notice", ({ detail }) => applyNotice(model, detail));
transport.addEventListener("account", ({ detail }) => showSignIn(detail.providers));
transport.open();

await signInWithKey(transport, await BrowserKey.load());
const reply = await transport.ask("try-manage", { device: "s1" });
```

The application writes `applyNotice`: which command of its service changes which collection. It draws at the event `change` of the model, with `syncList` of `mlt261`.

## The frame

Every message, both ways, is `{"sequence": n, "command": "...", "arguments": {...}}`. A reply carries the sequence of its request. A notification carries 0. A failure is `notify-error`, with `message` and `detail`. It may add `fields`, a text by field name, for the form that sent the request.

### A service that writes otherwise

`new FrameTransport({ url, dialect })` takes a dialect, for a service with a protocol of its own. It has two functions, and one left out stays as above.

| Function | Gives |
|---|---|
| `writeRequest({ sequence, command, arguments, session })` | The text of one message. `session` is the token, or `null`, for a service that wants it in every request |
| `readFrames(messageText, waitingSequences)` | The list of frames in one message, in the form above. It may be empty |

- **A dialect translates and decides nothing.** The session, the reconnection and the errors stay with the transport.
- The transport knows five names of commands. It sends `restore-session`, treats `invalidate-session` as a request of the session, and reads `session-data`, `account-expected` and `notify-error`. A dialect turns other names into these.
- A failure that does not say which request it answers goes to every request in `waitingSequences`. With none waiting it takes the sequence 0 and becomes a notice.

## The transport

| Event | When | `detail` |
|---|---|---|
| `state` | The connection changed | `offline`, `connecting`, `guest` or `member` |
| `session` | A session began, or was restored after a break | The whole model. It replaces the one on screen |
| `account` | A sign-in is needed | The reason, and the ways to sign in as `providers` |
| `notice` | The service told of a change | `{ command, arguments }` |

- `ask` resolves to the reply, and rejects with a `FrameError`. Its `isUnsent` is true only where the service surely did not act. Its `fields` are those of the failure, or `null`.
- **Nothing is sent later or sent twice.** With no connection, `ask` fails at once. After a break the transport restores the session, and never a request: the person decides whether to act again.
- A broken connection is opened again after 1 second, then 2, 4 and so on up to 30, each shortened by a random part. The return of the network opens it at once, and so does `open` called again.
- `keepSession("visit")` or `keepSession("week")` keeps the session past a reload, in a cookie no script can read. `keepSession("none")` forgets it.

## The keys

| Class | What it is | Where it works |
|---|---|---|
| `BrowserKey` | A key of this browser. Its private half cannot be exported | A browser with Ed25519 in WebCrypto |
| `Passkey` | A passkey of the device or of a security key. Each use asks the person | A browser with passkeys, at a host name and not at an IP address |

`publicLine` is what the owner of the service registers. Both keys sign in the form of OpenSSH, so a service checks them with `ssh-keygen -Y verify`.

A passkey signs in from the browser it was made in. A reply does not name its public key, so another browser that shares the passkey does not know which line to name.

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

## The kept values

`new KeptValues("<prefix>", "<reach>")` keeps the choices of a person as text, in the storage of the browser. Each key begins with the prefix, so two applications of one host do not meet.

| Reach | Read from | Written to | For |
|---|---|---|---|
| `browser`, with none given | The browser | The browser | A style, a language |
| `window` | This window, else the browser | Both | A role: each window has its own, and a new one starts with the last of any |
| `visit` | This window | This window | An address kept over a sign-in |

| Call | Does |
|---|---|
| `get(name, fallback)` | The text, or the fallback where there is none. An empty text is a value |
| `set(name, text)` | Keeps it |
| `take(name, fallback)` | Reads it and forgets it |
| `getData(name, fallback)`, `setData(name, data)` | The same for a list or a record. One that cannot be read counts as not there |
| `clear()` | Forgets every value under the prefix, in the places of this reach. The reach `window` covers all of them |

- A full storage, or one that the browser closes to the page, stops nothing. The values then hold as long as the page.
- **Keep no secret and no record of the service here.** Any script of the page reads it, and it outlives a sign-out.

## What the service offers

```js
const personOffers = new PersonOffers({ listNames: ["sessions", "people", "asks"], listCommands: { asks: "asks-read" } });
const { mayCall, isHidden } = personOffers;
transport.addEventListener("session", ({ detail }) => personOffers.take(detail.user));
```

- `take({ offers, lists })` takes the commands and the lists of the role held. `take()` leaves the person none.
- `mayCall(command)` says whether the service carries out a command.
- `isHidden(list)` says whether the service gives no such list. `listCommands` names, for a list that a command reads, that command. A list that `listNames` does not have is the application's own, and is never hidden.
- **They hide, and protect nothing.** The service refuses by itself what a person may not do.

## Tasks and commands

```js
const tasks = new TaskRunner();
const page = await tasks.read("runs", () => transport.ask("runs-read", { state }));
if (!page) { return; }

followCommands(plane, { stop: (sessionId) => transport.ask("stop", { device: sessionId }) }, tellRefusal);
```

| Call | Does |
|---|---|
| `read(name, body, { isPressed })` | Gives the answer of `body(isWanted)`, or nothing where it came too late. A failure that came too late is dropped, any other is thrown |
| `start(name)` | Begins a task without a read, and gives the function `isWanted` |
| `cancel(prefix)` | Drops every task whose name begins so. With nothing, all of them |

- **A newer task of a name takes the place of the older.** Two reads that fill one list share a name.
- Call `cancel()` where the person or the role changes. An answer for the one before is then dropped.
- A request that was not sent, `isUnsent`, is dropped too, because a list that opens with no connection says nothing. With `isPressed` it is thrown: a person who pressed is told.
- A body of several requests asks `isWanted()` between them, and stops.
- **An act is no read.** It goes as a command and is never dropped, because the service may have done it.

`followCommands(plane, actions, tellRefusal)` joins the commands of a plane to what they do. An action gets the argument, the node pressed and the data. Where it gives a promise, the node waits for it. `tellRefusal(error)` hears of each failure once. A name that `actions` does not have is left to another listener.

## The lists and the messages of the service

```js
const serviceLists = new ServiceLists({ groups: {}, members: { rowName: "member", keyNames: ["group", "account"] }, status: { rowMessage: "notify-status", keyNames: ["device"] } });
serviceLists.addEventListener("change", () => model.fill("groups", serviceLists.all("groups")));
transport.addEventListener("session", ({ detail }) => serviceLists.load(detail));

const router = new MessageRouter({ transport, serviceLists, openScreen: () => currentScreen });
router.onMessage("notify-user", ({ user }) => showPerson(user));
```

An answer goes to the request that waits for it, and a late one is dropped. That is the work of the transport. A pushed message goes to the first of these that takes it:

1. The open screen, where its `takeMessage({ command, arguments })` answers true. A screen of `mlt` answers false until it is overridden.
2. The lists.
3. The application, by the name of the command, with `onMessage`.

A message that nobody takes is dropped, because a newer service may say more than this page knows.

| Rule of a list | Message | Effect |
|---|---|---|
| Always | `notify-<list>` with `{ <list>: rows }` | The list comes anew, and the others stay |
| `rowName` | `notify-<rowName>-add` and `-del` with `{ <rowName>: row }` | One row changes in its place, is added at the end, or goes |
| `rowMessage` | That command, which is itself the row | The same as an added row |

- `keyNames` are the fields that tell the rows of a list apart.
- `all(list)` gives the rows as they were sent. The application makes the records of its `Model` out of them.
- `load(answer)` takes every list at once, and `load({})` empties them. Call it where the person changes.
- The event `change` has the message in its `detail`, or nothing after a `load`.

## The break and the return

```js
plane.addStates({ connecting: showConnecting, offline: showOffline });
new ConnectionGuide({ transport, plane, isOccupied: () => isAnythingOpen, onConnect: () => readSetup() });
transport.open();
```

| Case | What a person sees |
|---|---|
| The start | The state `connecting`, where nothing is open yet |
| A loss while something is open or typed | All of it stays. The plane has the word `offline`, for a line |
| A loss with nothing open | The state `offline`, once for all the tries that follow |
| The return | The session is restored and the lists come anew, by the event `session` of the transport |

- `isOccupied()` is asked at each loss, so it answers for that moment.
- `onConnect()` is called once for each connection that the service answered, whoever is signed in.
- A request that was on its way is refused without `isUnsent`: it may have been done. Nothing is sent again by itself.
- The guide needs of the plane only `showConnection(word)` and `openState(name)`.

## The session

```js
const transport = new FrameTransport({ url: "/api", readRole: () => keptRole });
const session = new PersonSession({ transport, channelName: "shop.session", readAccount: ({ user }) => user.account });
await session.actAs("role:cashier");
await session.signOut();
```

- `readRole()` gives the role a session starts in. It goes with a restore and with a sign-in, and the service decides.
- `actAs(role)` asks for one role at a time. A second ask is dropped while the first waits, and `askedRole` names that one for the screen.
- `signOut()` drops the kept session first. Where that fails nobody is signed out, and the caller is told.
- After that nobody stays signed in here, also where the connection breaks half way.
- The other windows of the browser with the same `channelName` and the same person end too, each with its own session. One with no connection leaves at once by `transport.forgetSession()`, and asks for no session on its return.
- Each end comes as the event `account` of the transport. The application drops there what it holds of the person.

## Extend

A new kind of key extends `SshKey`, and writes its parts with `packParts`. It gives its type, its public blob, and `signBytes`, which answers the SSH signature of some bytes.
