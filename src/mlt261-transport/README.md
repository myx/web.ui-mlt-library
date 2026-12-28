# mlt261-transport

One WebSocket to a service, and the keys that sign a person in. Plain ES modules, with no build step and no dependencies. It needs nothing of `mlt261`, and knows no screen.

Audience: developers who connect a web application to a service.

## Use

```js
import { FrameTransport, BrowserKey, signInWithKey } from "./mlt261-transport/index.js";

const transport = new FrameTransport({ url: "/api" });
transport.addEventListener("session", ({ detail }) => showModel(detail));
transport.addEventListener("notice", ({ detail }) => applyChange(detail.command, detail.arguments));
transport.addEventListener("account", ({ detail }) => showSignIn(detail.providers));
transport.open();

await signInWithKey(transport, await BrowserKey.load());
const reply = await transport.ask("try-manage", { device: "s1" });
```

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

## Extend

A new kind of key extends `SshKey` in `ssh-key.js`. It gives its type, its public blob, and `signBytes`, which answers the SSH signature of some bytes.
