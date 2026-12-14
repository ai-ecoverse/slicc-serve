# slicc-serve

`scserve` puts a directory, or a server that already runs on this machine, on the web at a public URL on `sliccy.now`. `scserve ./dist` prints `https://<label>.sliccy.now/` and returns; anyone with the URL sees the files, fetched from this machine on demand while it is online. `scserve --port 5173` does the same for vite, `python -m http.server` or any other local server, every request relayed whole. `scserve --ttl 7d ./dist` uploads an immutable snapshot that stays up while this machine is off.

It exists so that a person or an agent can show work in progress to anyone with a link, with nothing to deploy, configure or sign up for. The URL is the capability: whoever holds it sees the preview, and nobody else can find it. The previews go through the SLICC serve hub, which [sliccy-ai](https://github.com/ai-ecoverse/sliccy-ai#previews-on-sliccynow-the-serve-hub) runs. In SLICC the same program is `serve` and `scserve`, and seven's page publishes for it ([In SLICC](#in-slicc)).

## Install

```sh
curl -fsSL https://get.sliccy.ai/serve | sh
```

On Windows, in PowerShell:

```powershell
irm https://get.sliccy.ai/serve.ps1 | iex
```

Both run the latest release's installer, which checks the binary against the release's `SHA256SUMS` before it installs anything. Options go after `sh -s --`, for example `curl -fsSL https://get.sliccy.ai/serve | sh -s -- --dir ~/bin`; [The installers](#the-installers) lists them, and `https://github.com/ai-ecoverse/slicc-serve/releases/latest/download/install.sh` (or `install.ps1`) works directly too.

With npm (Node 18 or later), which picks the binary for the platform from an optional dependency:

```sh
npm install -g @ai-ecoverse/slicc-serve
```

In SLICC, `pnpm add -g @ai-ecoverse/slicc-serve` puts `serve` and `scserve` in `/usr/bin` (it needs slicc-kernel 1.153.0 or later). seven's pnpm installs a release only once it is 24 hours old (`minimumReleaseAge=1440`); to take a newer one sooner:

```sh
pnpm add -g @ai-ecoverse/slicc-serve --config.minimumReleaseAgeExclude='@ai-ecoverse/slicc-serve*'
```

Binaries: macOS (arm64, x86-64, signed and notarized), Linux (arm64, x86-64, static musl) and Windows (arm64, x86-64). `scserve --upgrade` updates a `scserve` from the installers in place; from npm it prints the command to run.

## Using it

```
$ scserve ./site
https://3f0c…-a91e….sliccy.now/
scserve: /home/me/site is public at https://3f0c…-a91e….sliccy.now/ (here: http://127.0.0.1:52811/)
scserve: stop it with: scserve --stop 3f0c…-a91e…
```

stdout is the URL alone, so `url=$(scserve ./site)` works, and `--json` prints the whole record instead. A small background process, the relay, keeps the preview up after `scserve` returns.

| to | run |
| --- | --- |
| publish a directory while this machine is online | `scserve ./dist` |
| publish a server on `127.0.0.1` | `scserve --port 5173` |
| publish a snapshot for a week, without this machine | `scserve --ttl 7d ./dist` |
| open a page other than the index | `scserve --entry docs/start.html ./dist` |
| stay attached and log each visit; Ctrl-C stops it | `scserve --foreground ./dist` |
| serve on this machine only, nothing public | `scserve --local ./dist` |
| see and stop what this machine published | `scserve --list`, `scserve --stop <token, URL or port>` |

**Driving the visitor's tab.** With `--bridge`, each tab a visitor opens on the URL becomes a CDP target on this machine, so a CDP client such as [slicc-cdp](https://github.com/ai-ecoverse/slicc-cdp#use)'s `playwright-cli` can read, click, type into and screenshot it, and the page's `window.slicc.emit(name, detail)` calls show up in `scserve --logs`. Share a bridged URL only with people who expect their tab to be driven. See [The bridge](#the-bridge---bridge).

**In SLICC**, `serve ./dist` works the same way, but the program never talks to the hub: it asks seven's page over `/dev/embedder`, and the page asks you before it publishes unless you typed the command in seven's terminal. See [In SLICC](#in-slicc).

## What you can rely on

- **Only what you name is public.** The built-in static server answers `GET` and `HEAD` on `127.0.0.1` only, as the user who ran `scserve`. It never serves outside the directory: no `..`, no symlink out of it, and no hidden file or directory (`.env`, `.git`; `.well-known` excepted), live or in a snapshot.
- **Credentials stay put.** This machine's host secret is only ever sent to the serve hub's origin, never along a redirect to another one. `host.json`, the preview records and the relay's control token are files only the user can read (`0600`).
- **The relay is private to you.** Its control socket needs a token from a `0600` file. The bridge's CDP endpoint listens on `127.0.0.1` behind a secret path and refuses other `Host` headers and web-page origins, so neither a web page nor another user can drive the bridged tabs.
- **Previews end cleanly.** `--stop`, the end of a `--foreground` run, or the expiry of a snapshot takes the preview off the hub. A snapshot is limited to 1,000 files, 25 MiB per file and 50 MiB in total, at most 30 days.
- **Visitor input is untrusted.** Text from a visitor's browser (emits, user agents) is escaped before it reaches your terminal.
- **Scripts can depend on the exit status:** 0 ok, 1 failure, 2 usage error, 3 sign-in needed or refused, 4 quota used up ([Exit status](#exit-status)).

## Where to go next

- [sliccy-ai](https://github.com/ai-ecoverse/sliccy-ai#previews-on-sliccynow-the-serve-hub): the serve hub, its API, and [the bridge on `sliccy.now`](https://github.com/ai-ecoverse/sliccy-ai#the-bridge-on-sliccynow).
- [slicc-bios](https://github.com/ai-ecoverse/slicc-bios#requests-from-programs-devembedder): seven's page, which answers `serve`'s requests in SLICC.
- [slicc-kernel](https://github.com/ai-ecoverse/slicc-kernel#devembedder): `/dev/embedder`, the device `serve` asks the page through.
- [slicc-cdp](https://github.com/ai-ecoverse/slicc-cdp#use): `playwright-cli` and `curlwright`, which drive bridged tabs.
- [slicc-open](https://github.com/ai-ecoverse/slicc-open): `open`, which `--open` follows in SLICC.

---

## Reference

The rest of this README is the spec of `scserve` and `serve`: the command line, the static server, the relay, the hub calls and how their answers map to exits, the bridge, the state on disk, the installers, and the requests `serve` sends seven's page. Tests in `test/integration/` check it.

## Usage

```
scserve [--entry FILE] [--ttl DURATION] [--local] [--foreground] [--open] [--json] DIRECTORY
scserve --port PORT [--entry PATH] [--local] [--foreground] [--open] [--json]
scserve --bridge [--max-tabs N] [--quiet] [other options] DIRECTORY | --port PORT
scserve --list [--json]
scserve --stop TOKEN|URL|PORT [--json]
scserve --logs [TOKEN|URL] [--lines N] [--json]
scserve --truncate [TOKEN|URL] [--json]
scserve --version | --upgrade | --help
```

| option | does |
| --- | --- |
| `DIRECTORY` | serves its files with the built-in static server and publishes them |
| `--port PORT` | publishes the server already on `127.0.0.1:PORT` instead (1 to 65535) |
| `--entry FILE` | the page the URL opens, relative to the directory (or a path on the server); default: the directory's index |
| `--ttl DURATION` | publishes an immutable snapshot for `DURATION`: a whole number and `m`, `h`, `d` or `w`, at most `30d` |
| `--local` | no serve hub: prints `http://127.0.0.1:PORT/` only |
| `--foreground` | stays attached instead of returning; Ctrl-C (or the end of the process) stops the preview |
| `--open` | opens the URL with the platform's opener once published (and a sign-in page, see [The serve hub](#the-serve-hub)) |
| `--json` | prints the result, or the error, as one JSON object (an array for `--list`) |
| `--bridge` | makes every visitor's tab a CDP target on this machine and passes on the page's `window.slicc.emit()` calls (see [The bridge](#the-bridge---bridge)) |
| `--no-bridge` | the default: no bridge |
| `--max-tabs N` | with `--bridge`: at most `N` visitor tabs bridged at once, 1 to 100 (default 20); the hub refuses more |
| `--quiet` | with `--bridge`: no first-visit announcement (the visit is still recorded for `--logs`) |
| `--logs [TOKEN\|URL]` | prints the bridge's lifecycle records (connects, disconnects, emits), of one preview or of all |
| `--lines N` | with `--logs`: only the newest `N` records |
| `--truncate [TOKEN\|URL]` | clears those records and re-arms the first-visit announcement |
| `--list` | lists the previews this machine published |
| `--stop TOKEN\|URL\|PORT` | stops a preview by its token, public URL, local URL or local port |
| `--version` | prints the version alone (`1.2.0`) |
| `--upgrade` | see [`--upgrade`](#--upgrade) |
| `-h`, `--help` | prints the usage and options to stdout and exits 0, wherever it appears among the options |

Options come before or after the directory; `--name=value` works for options with a value, and `--` ends the options. Give a directory or `--port`, exactly one. `--ttl` needs a directory and excludes `--local` and `--foreground`. `--list` and `--stop` take only `--json`; `--logs` only a target, `--lines` and `--json`; `--truncate` only a target and `--json`; `--version` and `--upgrade` nothing else. `--bridge` excludes `--ttl` (a snapshot has no visitor sockets), `--local` and `--no-bridge`; `--max-tabs` and `--quiet` need `--bridge`. `--entry` must stay inside the directory: no leading `/` or `\`, no `..`, no `:`; `./` and doubled slashes are dropped, and `\` counts as `/`. `--project` is refused with `scserve: --project is obsolete: give the directory to serve itself`.

### Exit status

**0** ok, **1** failure (a missing directory, the hub's error, an unreachable hub), **2** usage error (`scserve: <what is wrong>` and the usage on stderr), **3** the serve hub wants a sign-in or refused the request, **4** a quota of the serve hub is used up. With `--json`, a failure also prints `{"ok":false,"exit":N,"lines":[…],"signIn":URL|null}` to stdout.

### Output

On success, stdout is the URL alone (so `url=$(scserve dist)` works), and stderr says what it means: the directory, the public and local URLs, and the `--stop` command. `--json` prints the record instead: `mode` (`live`, `persistent` or `local`), `previewToken`, `url`, `localUrl`, `root`, `port`, `entry`, `hostId`, `createdAt`, `expiresAt`, `foreground`, and for a snapshot `files` and `bytes`.

Without `--entry`, the URL ends in `/` and opens what the server answers there: `index.html`, else a directory listing (the hub's `entry` is `/`). With `--entry`, the URL names the entry, each segment percent-encoded (`--entry 'docs/a b.html'` is `/docs/a%20b.html`). The URL's host, `<previewToken>.sliccy.now`, is the capability: the preview token is the host's 20 hex digits, `-` and 32 random hex digits.

## What runs where

```
scserve DIR ──spawn──► relay (scserve __relay, detached, one per user)
                         ├─ static server on 127.0.0.1:<random> per directory
                         └─ publisher WebSocket of this machine's host ◄── serve hub ◄── visitor
                              http.request ──the same request──► 127.0.0.1:<port> ──► http.response + body
```

- **The relay.** The hub keeps one publisher socket per host, so one process holds it for every preview. `scserve` starts `scserve __relay` detached (its own session on Unix, `DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP` on Windows, the caller's standard handles not inherited), hands it the preview over a loopback control socket, prints the answer and exits. The relay runs the static servers, holds the publisher WebSocket, relays each visitor's request to the preview's origin, and exits 5 s after its last preview stops. The control socket is on `127.0.0.1` at a random port, with a 48-hex-digit token in `relay.json` (`0600`); a request without the token is dropped. `relay.lock` keeps one relay per state directory; its stderr goes to `relay.log`.
- **`--foreground`** keeps the control connection open: the relay streams one line per visit to stderr (`scserve: GET /app.js?v=2 200 1234`: method, path and query, status, body bytes), and when the connection ends (Ctrl-C, the process killed, the terminal closed) it stops the preview on the hub and stops its server. A `--stop` from elsewhere ends it with `scserve: stopped: <reason>` and exit 0.
- **`--local`** never talks to the hub. `--local DIR` runs the static server in the relay (listed, stopped with `--stop <local URL>`); `--local --foreground DIR` runs it in the `scserve` process itself and logs each request; `--local --port PORT` only prints `http://127.0.0.1:PORT/[ENTRY]`, with `scserve: nothing answers on 127.0.0.1:PORT yet` when nothing does.
- **`--port`** publishes an existing server: the relay passes each request to `127.0.0.1:PORT` as it came and the answer back as it went, and warns the same way when nothing answers yet. A directory goes through the same relay to its static server.
- **`--ttl`** needs nothing running: `scserve` walks the directory, mints the snapshot, uploads the files, finalizes it and exits.

### The static server

It answers `GET` and `HEAD` (anything else is `405` with `Allow: GET, HEAD`) on `127.0.0.1` only, as the user who ran `scserve`, so file permissions hold.

- **Paths** are percent-decoded once and split on `/`. A segment that is `.` or `..`, or holds `\`, `:` or NUL, or a path that isn't UTF-8 once decoded, is `400`. A segment starting with `.` (`.env`, `.git`) is hidden: `404`, never listed, never snapshotted; `.well-known` is the exception. The file must lie inside the directory after symlinks are resolved, with no hidden segment in its resolved path: a symlink out of it, or to a hidden file or directory (`public.txt -> .env`), is `404`, and `--entry` naming either is `entry file not found`. Names that aren't UTF-8 are skipped.
- **Directories:** a path without its trailing `/` is `301` to the path with it (query kept); with it, `index.html` if there is one, else an HTML listing of the visible entries.
- **Files** get `Content-Type` from the extension (`text/html; charset=utf-8`, `text/css`, `text/javascript`, `application/json`, `image/*`, `font/*`, `video/*`, `audio/*`, `application/wasm`, …; unknown is `application/octet-stream`), `Content-Length`, `Last-Modified`, `Accept-Ranges: bytes`, `Cache-Control: no-cache` and `X-Content-Type-Options: nosniff`.
- **Ranges:** one `bytes=a-b`, `bytes=a-` or `bytes=-n` range is `206` with `Content-Range`; one outside the file is `416` with `Content-Range: bytes */size`; several ranges, another unit or an `If-Range` get the whole file (`200`).
- **Connections:** HTTP/1.1 keep-alive, a 16 KiB limit on the request head (`431`), and a 30 s idle timeout. A request body with a `Content-Length` of at most 1 MiB is read and dropped before the answer, keeping the connection; a larger or chunked one, or one held back for `Expect: 100-continue`, gets its answer, then the connection is closed after reading what is left for up to 2 s (64 MiB at most), so the client sees the answer instead of a reset.

### The relay's answers

The hub relays every request to a live preview over the publisher socket as a stream ([sliccy-ai: Full HTTP over the publisher's socket](https://github.com/ai-ecoverse/sliccy-ai#full-http-over-the-publishers-socket)); the relay is a plain reverse proxy in front of the preview's origin.

- **The request.** `http.request {id, previewToken, method, url, path, headers, body}` opens stream `id`. A token the relay doesn't serve (any more) is `404`. The relay connects to `127.0.0.1:<port>` and sends `method` and `path` (path and query, still percent-encoded, as the visitor sent them) as HTTP/1.1 with the visitor's headers in order, repeats kept, plus `Host: 127.0.0.1:<port>` (which dev servers that check `Host` accept), `X-Forwarded-Host: <label>.sliccy.now`, `X-Forwarded-Proto: https` and `Connection: close`. Hop-by-hop headers, the visitor's `Host` and `X-Forwarded-*`, and any header whose name isn't a token or whose value holds CR, LF or NUL are dropped. A `method` that isn't a token, or a `path` that doesn't start with `/` or holds a space or control character, is `400`.
- **The request body.** With `body: true`, the binary frames that follow (a 4-byte big-endian stream id, then the bytes) go to the origin as they come, with the visitor's `Content-Length`, or chunked when there was none, until `http.request.end`. The relay answers each frame with `http.ack {id, bytes}` once the origin has taken it, so the hub never has more than 1 MiB in flight. When the origin stops reading (it answered early, or closed), the rest is acknowledged and dropped.
- **The answer.** The origin's status and headers go back unchanged as `http.response {id, status, headers, body}` (`[name, value]` pairs, lowercase names, repeats kept, so several `Set-Cookie` lines survive), except `Connection`, `Keep-Alive` and `Transfer-Encoding` (the body goes out de-chunked), and a `Location` on the origin itself (`http://127.0.0.1:<port>/x?y`, `http://localhost:<port>/x?y`), which becomes `/x?y` so the redirect stays on the preview. Redirects are passed on, never followed; `1xx` interim answers are skipped; `Range`, conditional requests and cookies are the origin's to answer. The body follows in binary frames of at most 64 KiB, framed by the origin's `Content-Length`, chunked encoding or the end of the connection, then `http.response.end`; `HEAD`, `204` and `304` have `body: false` and no frames. There is no size limit: the relay keeps at most 1 MiB unacknowledged and waits for the hub's `http.ack` as the visitor reads, so a long download or a server-sent event stream runs as long as the visitor reads it.
- **Early answers.** The relay reads the origin's answer while it still sends the body, so an answer before the body is read (a `413`, a refused login, `Expect: 100-continue`) reaches the visitor at once; the rest of the body is then acknowledged and dropped and the connection closed. The origin's 120 s read timeout (`SCSERVE_ORIGIN_TIMEOUT_MS` replaces it for tests) starts once the body is sent, so a slow upload isn't cut off.
- **Failures.** An origin that doesn't answer is `502` `nothing answers on 127.0.0.1:PORT: …`; one that answers something that isn't HTTP/1.x (or headers over 64 KiB or 256 lines, a `101`, a status outside 200 to 599, an invalid `Content-Length`) is `502` `127.0.0.1:PORT gave no valid answer: …`. A body that breaks off (shorter than its `Content-Length`, a broken chunk) is `http.cancel {id, reason}`, which ends the visitor's body in an error.
- **Cancels.** The hub's `http.cancel` (the visitor left, or a hub timeout: 30 s for the answer's head, 120 s between frames, 60 s without acknowledgements) closes the connection to the origin and ends the stream. When the publisher socket drops, every open stream is cancelled the same way.
- **The socket.** The relay opens `wss://seven.sliccy.ai/api/serve/host/<hostId>/ws` with `Authorization: Bearer <secret>`, gets `hello {hostId}` first, and sends the text frame `ping` every 30 s (the hub answers `pong`). `preview.revoked {previewToken}` (a preview stopped through the API) stops the preview locally: its server, its record and a foreground holder. Other message types are ignored.
- **When the socket drops**, the relay reconnects after 1, 2, 5, 10, then every 30 s, while it has public previews; visitors get the hub's `502` meanwhile, since a live preview stays minted while its publisher is offline. A refused or gone host stops its live previews. A close with `4000` (another socket for the same host replaced this one) stops the live previews without reconnecting, so two relays sharing a `host.json` don't take the socket from each other in turn; `4001` (the host was deleted) stops them and forgets the host. On each (re)connect, the relay lists the host's previews and stops every live one whose `tag` matches none it serves: leftovers of a relay that died.

### Snapshots (`--ttl`)

`scserve --ttl 7d DIR` collects the visible files, sorted (hidden ones, symlinks out of the directory and symlinks to hidden files excluded). A directory reachable by several paths (`latest -> v2`) is collected under each, as the live preview serves it; only a symlink back to a directory the walk is inside (`v2/up -> ..`) is skipped, so links can't loop, and the limits below plus 10,000 directories walked bound what repeats.

Before anything is sent, it refuses more than 1,000 files, a file over 25 MiB or more than 50 MiB in total, and needs its entry file (`index.html` by default; `scserve: DIR has no index.html; a --ttl snapshot needs its entry file (give one with --entry)`). Then it mints with `ttlMs` (`POST …/previews {entry, tag, ttlMs}`), uploads the files four at a time (`PUT …/previews/<token>/files/<path>`, each segment percent-encoded, with the host's bearer, the file's `Content-Length` and type; the same path replaces the file, so a failed upload can be retried), finalizes (`POST …/previews/<token>/finalize`) and prints the URL. If an upload or the finalize fails, it stops the snapshot (`DELETE …/previews/<token>`) before it exits. The hub's limits match the walker's (`413` `FILE_TOO_LARGE`, `TOO_MANY_FILES`, `SNAPSHOT_TOO_LARGE`), and a finalize without the entry file is `400` `ENTRY_MISSING`, all exit 1. The TTL counts from the finalize; the hub serves the snapshot without this machine (`GET` and `HEAD`; a path ending in `/` is its `index.html`, and a directory path without the `/` is `301` to it).

### `--list` and `--stop`

`--list` asks the hub for this host's previews (`GET …/previews`), joins them with the local records, and prints `TOKEN MODE EXPIRES URL ROOT`: `live`, `snapshot`, `uploading` or `local`, with `(foreground)` for an attached one, or `no previews`. Records whose relay is gone, snapshots past their expiry and previews the hub no longer has are dropped.

`--stop` takes a preview token, a public URL (its host's first label is the token), a local URL, a port or a record id. A local URL on a loopback name (`127.0.0.1`, any `127.x.y.z`, `localhost`, `*.localhost`) matches by its port, so `http://localhost:61489/` and `61489` both stop the preview on `127.0.0.1:61489`; a port matches a preview's static server or the server a `--port` preview publishes. When several previews match, it stops none and exits 1 with `scserve: X matches N previews; stop one by its token`. A hub preview is stopped with `DELETE /api/serve/host/<hostId>/previews/<token>`; the relay then gets `preview.revoked` and stops its server. The record is removed once the hub has stopped it (or answers `404 PREVIEW_NOT_FOUND`); when the `DELETE` fails, the record stays, so it can be listed and stopped again. A local preview is stopped through the relay. It prints `stopped <token or URL>`; these exit 1: `scserve: no preview matches X`, `scserve: <token> is not a preview of this machine's host` (its first 20 hex digits aren't this `hostId`), and `scserve: the serve hub has no preview <token> (already stopped or expired)` (`404 PREVIEW_NOT_FOUND`).

## The bridge (`--bridge`)

With `scserve --bridge ./app`, every tab a visitor opens on the public URL becomes a CDP target on this machine, `preview:<token>:<connId>`, that a CDP client (`playwright-cli`, a script with `chrome-remote-interface`) can evaluate in, query, click, type into, screenshot and navigate, and the page's `window.slicc.emit(name, detail)` calls arrive here. The hub injects [the bootstrap](#the-bootstrap) (`<script src="/__slicc/preview-bridge.js">`) into every `200` `text/html` answer without a `Content-Encoding` of a bridged preview (asking the origin for `identity` so it can), holds one `/__slicc/bridge` WebSocket per visitor tab, and relays between those sockets and the publisher socket, the relay's ([sliccy-ai: The bridge on sliccy.now](https://github.com/ai-ecoverse/sliccy-ai#the-bridge-on-sliccynow)).

```
visitor tab ──wss /__slicc/bridge──► serve hub ──publisher WS──► relay ◄──ws──── CDP client
  (bootstrap answers cdp.req)           bridge.connected / .disconnected          http://127.0.0.1:<port>/<secret>/
                                        bridge.cdp.request / .response / .close
                                        bridge.emit
```

**The mint** adds `bridge: true`, `maxTabs` (`--max-tabs`, default 20) and `quiet` (`--quiet`) to `POST …/previews`. Emits arrive as `bridge.emit {previewToken, connId, name, detail, at}`, and count only from a tab connected to that preview right now: the hub's beacon emits (`connId: null`, posted to `/__slicc/emit` while the tab's socket is down) and emits for a tab the relay doesn't know are dropped.

**The CDP endpoint.** The relay runs one CDP server for all its bridged previews, on `127.0.0.1` at a random port (never 9222 to 9229), from the first bridged preview until it exits. Every path carries a 32-hex-digit secret, fresh each time the relay starts and kept in `relay.json` (`0600`). A request without it is `404`; one whose `Host` isn't `127.0.0.1:<port>` or `localhost:<port>` is `403` (no DNS rebinding); a WebSocket upgrade with a web page's `Origin` is `403`. So neither a page in the user's browser nor another user without the secret can reach it.

| path | answers |
| --- | --- |
| `GET /<secret>/json/version` | `{"Browser": "scserve/<version>", "Protocol-Version": "1.3", "webSocketDebuggerUrl": "ws://127.0.0.1:<port>/<secret>/devtools/browser"}` |
| `GET /<secret>/json/list`, `/<secret>/json` | one entry per bridged tab: `{"id": "preview:<token>:<connId>", "type": "page", "title": <the preview's directory, or 127.0.0.1:PORT>, "url": <the preview's public URL; the hub doesn't say which page the tab is on>, "description": "<origin> <userAgent>"}`; no per-target sockets |
| `GET /<secret>/devtools/browser` (WebSocket) | a browser-level CDP connection, below |

`scserve --bridge` prints the endpoint with the URL (`scserve: its visitor tabs are CDP targets at http://127.0.0.1:<port>/<secret>/`), and `--json` and `--list --json` give it as `cdpUrl`. The secret is a capability: whoever has it can drive the bridged tabs while the relay runs.

**The browser connection** emulates the `Target` domain over the bridged tabs, with flattened sessions:

- `Target.getTargets` lists the tabs (`type: "page"`, `attached` when a session is on it); `Target.setDiscoverTargets {discover: true}` sends `Target.targetCreated` for each tab there is and each that connects, and `Target.targetDestroyed` for each that goes; `Target.attachToTarget {targetId, flatten: true}` answers a `sessionId` and sends `Target.attachedToTarget`; `Target.setAutoAttach` attaches every tab, now and later; `Target.detachFromTarget` ends a session (`Target.detachedFromTarget`); `Target.closeTarget` closes the visitor's bridge (`bridge.close`). `Target.createTarget`, `Target.createBrowserContext` and `Browser.close` are `-32000`, `a preview bridge can't open or close the visitor's browser`; `Browser.getVersion` answers as `/json/version`; any other method without a `sessionId` is `-32601`.
- **In a session**, `Page.enable`, `DOM.enable`, `Page.bringToFront`, `Runtime.disable`, `Runtime.runIfWaitingForDebugger` and `Target.setAutoAttach` answer `{}`; `Runtime.enable` answers `{}` and sends `Runtime.executionContextCreated` for the main world (once per enable); `Page.getFrameTree` and `Page.createIsolatedWorld` answer from the tab's URL and origin. Everything else goes to the tab as `bridge.cdp.request {connId, id, method, params, sessionId}`, and the tab's `bridge.cdp.response` is the answer. The bootstrap answers `Runtime.evaluate`, `DOM.getDocument`, `DOM.querySelector`, `DOM.getBoxModel`, `Input.dispatchMouseEvent`, `Input.dispatchKeyEvent`, `Page.captureScreenshot` (html2canvas), `Page.navigate` and `Target.createTarget` (`{"targetId": "cherry-opened"}`; it opens nothing), and `-32601` for the rest. Since the hub relays no CDP events from the tab, after a `Page.navigate` the relay sends `Page.frameNavigated`, a new execution context (when `Runtime` is on) and `Page.loadEventFired` itself. A tab that doesn't answer within 30 s is `-32000`, `the visitor's tab didn't answer within 30 s`; a tab that is gone is `-32000`, `the visitor's tab is gone` (the hub's `Preview bridge connection is gone`).
- When a tab disconnects, its sessions end (`Target.detachedFromTarget`, `Target.targetDestroyed`) and its pending calls fail. When the preview stops, the hub closes its tabs' sockets. A CDP client closing its socket detaches its sessions and changes nothing for the visitor.
- **When the relay's publisher socket drops**, the visitor sockets stay on the hub and the relay keeps its targets. On reconnect the hub replays `bridge.connected {…, replay: true}` for the tabs still there, which keep their target ids and sessions. A tab not replayed within 3 s closed meanwhile: the relay drops it (`Target.targetDestroyed`, and a `disconnected` record with the reason `the serve hub no longer had it after the relay reconnected`).

### The bootstrap

The bootstrap is `bridge/` in this repository, built with esbuild into one classic script (html2canvas-pro inside) and published with every release as `@ai-ecoverse/slicc-serve-bridge`, whose `preview-bridge.js` the hub serves at `/__slicc/preview-bridge.js`. In the visitor's tab it:

- reads `data-slicc-ws` and `data-slicc-token` from the last `<script>` that has both, and does nothing without them;
- sets `window.slicc`, and `window.__slicc` to the same object, before the socket opens: `emit(name, detail)` sends `{"t": "emit", "name", "detail"}` over the socket, or with `navigator.sendBeacon('/__slicc/emit', …)` while it isn't open, and `on(name, callback)` calls `callback(event.detail)` for each `name` event on `window`;
- opens a WebSocket to `data-slicc-ws` and answers each `{"t": "cdp.req", "id", "method", "params"}` with `{"t": "cdp.res", "id", "result"}` or `{"t": "cdp.res", "id", "error": {"code", "message"}}`: `-32601`, `Cherry: unsupported CDP method '<method>'`, for a method it doesn't answer, and `-32603` for an error without a numeric code; an answer for a socket that closed meanwhile is dropped;
- sends the literal `ping` every 30 s while the socket is open, and once when the tab is hidden, and ignores the hub's `pong`;
- reconnects after a close, 1 s, 2 s, 4 s and 8 s after it, then every 16 s, starting over after a `pong` or a `cdp.req`; a `1000` close with the reason `closed by leader` or `preview revoked` is final;
- closes the socket on `pagehide`, and on `pageshow`, or when the tab is visible again, pings an open socket or reconnects.

**What a client can do through the bridge.** The relay builds what [slicc-cdp](https://github.com/ai-ecoverse/slicc-cdp)'s `playwright-cli` and `curlwright` need on top of the bootstrap's `Runtime.evaluate`, so `tab-list`, `eval` (expressions and functions), `snapshot`, `click`, `fill`, `type`, `press`, `screenshot`, `goto` and `curlwright` requests work on `preview:<token>:<connId>` targets (`playwright-cli --cdp <the endpoint's ws URL>`), each action exactly once:

- **Results:** every `Runtime.evaluate` goes to the tab as `(0, eval)(<the expression>)`, and the page describes the awaited result as JSON: with `returnByValue`, its value (`NaN`, `Infinity`, `-0` and BigInts as `unserializableValue`; inside arrays and objects as `JSON.stringify` writes them); without, its type, subtype (`null`, `array`, `node`, `error`), class, description, and a handle for an object or function.
- **Object handles** name entries in the page's own registry (`globalThis[Symbol.for('scserve.bridge')]`). `Runtime.callFunctionOn` calls the function on the object itself, with handles and values as arguments, so a handle's expression never runs again; the page's indirect `eval` compiles the function at global scope, so it sees the page's globals and none of the bridge's names. `Runtime.getProperties` lists own string-keyed properties from their descriptors, reporting accessors' `get` and `set` without calling them (only accessors with `accessorPropertiesOnly`). `DOM.describeNode` (by `objectId` or `backendNodeId`) and `DOM.resolveNode` (by `backendNodeId`) work for DOM nodes, with backend node ids the page numbers itself. `Runtime.releaseObject` and `Runtime.releaseObjectGroup` drop entries (a handle joins the `objectGroup` of the call that made it); a navigation drops them all, and a handle used after that is `-32000` (`the object is gone from the visitor's page`). Other methods given a bridge `objectId` are `-32000`.
- **One world:** one execution context, renewed by each navigation; `Page.createIsolatedWorld` answers it, so isolated-world scripts run in the page's own and see its globals.
- **No trusted input:** a page script can only dispatch untrusted events, so `Input.dispatchMouseEvent`, `Input.dispatchKeyEvent` and `Input.insertText` answer `{}` and dispatch nothing (the bootstrap's own would act a second time). `playwright-cli` sees its trusted input didn't land and dispatches the events in the page, once. A client that relies on `Input.*` alone does nothing, and a page that ignores untrusted events (`if (!event.isTrusted) return`) doesn't react.
- **No network domain:** `Inspector.enable`, `Fetch.enable`, `Fetch.disable`, `Network.enable`, `Network.disable` and `Network.setBypassServiceWorker` answer `{}` and no event follows; `Network.getAllCookies`, `Network.getCookies` and `Storage.getCookies` answer no cookies. The visitor's cookies, requests and responses never reach the relay.
- **Not through the bridge:** console, network and dialog events, the `DOM` domain's node ids (`DOM.getDocument` and `DOM.querySelector` are the bootstrap's), PDF, screencasts, downloads, and pages whose CSP forbids `eval`.

**The lifecycle records.** The relay keeps the last 500 records of its bridged previews in memory (gone when it exits): `connected` (the visitor's `origin`, `userAgent`, `connectedAt`), `disconnected` (the hub's `reason`, if any) and `emit` (`name`, and `detail` as JSON cut to 1,000 characters). These fields are untrusted text from a stranger's browser (the hub limits each emit to 16 KiB and 20 per tab every 10 s), so every line printed for a person (`--foreground` events, `--logs`, the first-visit line) escapes their control characters (C0, DEL, C1) as JSON does (`\u001b`); `--json` output is JSON already.

**The first visit.** Unless the preview is `--quiet`, the first tab to connect is announced: its record is `announced` (later ones `suppressed`), a `--foreground` `scserve` prints `scserve: first visitor on <url>: <origin> (<userAgent>)`, and the relay sends `preview.state.update {previewToken, announced: true}` so the hub keeps the latch across relay restarts. After `hello`, the hub replays `preview.state {previewToken, quiet, announced}`, and `bridge.connected {…, replay: true}` for tabs already there, which are neither recorded nor announced again.

**Where events go:**

- `--foreground` prints one line per event to stderr: `scserve: connected <connId> <origin> <userAgent>`, `scserve: disconnected <connId> <reason>`, `scserve: emit <connId> <name> <detail>`; with `--json`, stdout has one object per event after the record, `{"event": "connected"|"disconnected"|"emit", "previewToken", "connId", "at", …}` with the record's fields.
- `--logs [TOKEN|URL] [--lines N]` prints `Preview lifecycle records (oldest to newest):`, then `<at>  <event>  <announced|suppressed|->  preview=<token> conn=<connId> <origin=… userAgent=…|reason=…|name=… detail=…>` per record, or `no lifecycle records (the relay keeps them in memory, so they are gone when it restarts)` (also when no relay runs); `--json` prints the array. A stopped preview's records stay until `--truncate` or the relay's exit.
- `--truncate [TOKEN|URL]` clears them (of that preview, or all), re-arms the announcement of each matching bridged preview (`preview.state.update {announced: false}`), and prints `cleared <n> records, re-armed <m> previews` (`--json`: `{"cleared": n, "rearmed": m}`).
- For both, a target matching no preview the relay bridged is `scserve: no preview matches X` (exit 1).

## The serve hub

`scserve` talks to the serve hub at `https://seven.sliccy.ai` (`SLICC_SERVE_HUB` replaces it, for tests and staging), whose API [sliccy-ai](https://github.com/ai-ecoverse/sliccy-ai#previews-on-sliccynow-the-serve-hub) defines:

| call | what for |
| --- | --- |
| `POST /api/serve/host` | a publisher host of this machine's own, `201 {hostId, secret}`, created once and kept in `host.json` |
| `GET /api/serve/host/<hostId>/ws` (WebSocket) | the relay's publisher socket, on the hub's origin as `ws:`/`wss:` |
| `POST /api/serve/host/<hostId>/previews` `{entry, tag, bridge?, maxTabs?, quiet?, ttlMs?}` | mints a preview: `entry` is the URL path it opens (`/` without `--entry`); `tag` is `/srv/serve/<16 hex>`, opaque to the hub and never the real path, so a restarted relay can tell its leftovers |
| `PUT …/previews/<token>/files/<path>` and `POST …/previews/<token>/finalize` | a snapshot's files and its publication |
| `DELETE …/previews/<token>`, `GET …/previews` | `--stop`, `--list` and the relay's tidying |

Every call but the first sends `Authorization: Bearer <secret>`, to the hub's origin only. The hub has no sign-in and no quotas today; `scserve` is ready for it to gate publishing, and maps every answer of every call above, and of the WebSocket upgrade (any answer but `101`), the same way:

- **3xx** is never followed blindly. A `Location` on another origin (an auth page), or on the hub's origin outside `/api/…`, exits 3 with `scserve: the serve hub wants you to sign in: <Location>`; with `--open`, or when you answer `y` on a terminal, the page opens. A same-origin redirect to an API path is followed, at most 5 times (a sixth exits 1, `redirected more than 5 times`), keeping method and body for `307`/`308` and switching to `GET` for `303` (and for `301`/`302` after a `POST`). The bearer is only ever sent to the hub's origin.
- **401 and 403** (`UNAUTHORIZED`) exit 3 with the hub's `error` and `code`, and `scserve: sign in at <url>` from `Link: <url>; rel="login"` or the first URL in `WWW-Authenticate` (else the header itself). On a **saved** host, a refusal creates a new host and retries once; a second refusal exits 3.
- **402 and 429** exit 4 with the hub's error and `scserve: retry after <Retry-After>`.
- **404 and 410** on a saved host (`HOST_NOT_FOUND`, `HOST_GONE`) create a new host and retry once; elsewhere, or with any other code or none, they exit 1 and keep the host. `404 PREVIEW_NOT_FOUND` names a preview, not the host, and never replaces the host.
- **Other 4xx** exit 1 with the hub's JSON `error` and `code` (`scserve: publishing: the serve hub answered 400: invalid entry (INVALID_ENTRY)`).
- **5xx**, and a hub that can't be reached, are retried after 1, 2 and 5 s, then exit 1 (`the serve hub answered 503 4 times: …`).

`--list` and `--stop` forget a refused or vanished host instead of creating one; a refused host still exits 3 there. The hub may delete a host after 90 days without a call, a socket or an unexpired snapshot, so a machine that serves now and then gets a new host, and new URLs.

**Older relays.** `scserve` 1.3 and older published through SLICC 6's tray hub (`www.sliccy.ai`, `tray.json`). This `scserve` doesn't list or stop those previews and leaves `tray.json` alone. While an older relay for that hub still runs, a new public preview exits 1 with `scserve: a relay for https://www.sliccy.ai (pid N, likely an older scserve) still runs; its previews end when it stops (kill N)`; `--local` previews still go to it.

## State

| file | what |
| --- | --- |
| `<config>/host.json` (`0600`) | this machine's host on each serve hub it used (`hosts: [{hub, hostId, secret, createdAt}]`), and `host.lock` |
| `<state>/previews/<id>.json` (`0600`) | one record per preview: what `--json` prints, plus the relay's pid |
| `<state>/relay.json` (`0600`), `relay.lock`, `relay.log` | the running relay's pid, control port and token, and once a bridged preview is up its CDP port and secret |

`<config>` is `$XDG_CONFIG_HOME/slicc/serve` (default `~/.config/slicc/serve`), `%APPDATA%\slicc\serve` on Windows; `<state>` is `$XDG_STATE_HOME/slicc/serve` (default `~/.local/state/slicc/serve`), `%LOCALAPPDATA%\slicc\serve` on Windows. `SCSERVE_CONFIG_DIR` and `SCSERVE_STATE_DIR` replace them. Directories are `0700`; files are written to a temporary name and renamed.

## Opening

`--open` runs `open URL` on macOS, `xdg-open URL` (else `gio open URL`) on Linux and `explorer.exe URL` on Windows, with a fixed argv and no shell. An opener that is missing or fails prints `scserve: …` and leaves the exit status alone.

## `--upgrade`

A `scserve` from the installers downloads the latest `install.sh` (`install.ps1` on Windows) from `SLICC_INSTALL_BASE_URL` or the latest release, runs it with `--dir` set to the directory `scserve` is in, and prints `scserve: <old> → <new>` or `scserve: already up to date (<version>)`; a failed download prints `scserve: could not download <url>: HTTP <status>` and exits 1. From npm (the launcher sets `SCSERVE_LAUNCHER=npm`), it prints `npm install -g @ai-ecoverse/slicc-serve@latest`; in SLICC, `pnpm add -g @ai-ecoverse/slicc-serve@latest`. On Windows the running `scserve.exe` is renamed to `scserve.exe.<random>.old` and replaced; the next run removes the old copy.

## The installers

`get.sliccy.ai/serve` redirects to the latest release's `install.sh`, and `get.sliccy.ai/serve.ps1` runs its `install.ps1` ([sliccy-ai](https://github.com/ai-ecoverse/sliccy-ai)). `install.sh` (macOS, Linux) and `install.ps1` (Windows) download `SHA256SUMS` and the platform's binary (`scserve-<darwin|linux>-<amd64|arm64>`, `scserve-windows-<amd64|arm64>.exe`) from `SLICC_INSTALL_BASE_URL` (the directory holding the release assets; default `https://github.com/ai-ecoverse/slicc-serve/releases/latest/download`, or `…/download/v<version>` with a version), refuse a checksum mismatch before anything is installed, run the binary's `--version` (which must equal `--version` when one is given), move it into place and print `scserve <version> installed to <path>`.

| `install.sh` | `install.ps1` | |
| --- | --- | --- |
| `--version VERSION` (or `=`; a leading `v` is dropped) | `-Version VERSION` | the release (default: the latest) |
| `--dir DIR` (or `=`) | `-Dir DIR` | where `scserve` goes (default `~/.local/bin`; `%LOCALAPPDATA%\slicc-serve\bin`, added to the user's `PATH`) |
| `--help` | `-Help` | the usage, exit 0 |

`install.sh` exits 0 when it installed, 1 on a failure (`install.sh: <what>`), 2 for a usage error; it needs `HOME` only for the default `--dir`. It uses `curl` (else `wget`) and `sha256sum` (else `shasum -a 256`), and never `sudo`. `install.ps1` run as a file exits 1 on failure; through `irm … | iex` it prints the error and returns without closing the shell.

## In SLICC

`serve.wasm` is built from the same crates for `wasm32-wasip1-threads`, sharing `serve-core` (arguments, the static server, the records) with the host build, with `wasix-net`'s sockets on the kernel's loopback. The package declares `serve` and `scserve` in `slicc.commands` with `abi: wasi`, and the program names itself after the command it runs as. The package's `engines` asks for `slicc-kernel >=1.153.0` (the kernel with [`/dev/embedder`](https://github.com/ai-ecoverse/slicc-kernel#devembedder)), so an older kernel refuses to install its commands; one without the device anyway prints `serve: /dev/embedder not available (needs slicc-kernel >= 1.153.0)` and exits 1 for everything that needs the page, while `--local`, `--version`, `--help`, `--upgrade` and the usage errors work.

The options, output, `--json` and exit status are the host's, with `serve` for `scserve` in every message. The differences:

- **Who publishes:** seven's page, which keeps a publisher host of its own on the serve hub and holds its socket. `serve` never talks to the hub: it asks the page with the [embedder kinds](#the-embedder-contract), and the page mints the preview and relays the hub's `http.request` streams to the kernel port.
- **Local URLs** are the page's names for the kernel's loopback: `http://<port>.kernel.localhost/` (from `SLICC_PAGE_LOOPBACK_URL`, else `http://127.0.0.1:<port>/`).
- **`--ttl`** collects the snapshot itself, with the host's walker and limits, and hands the files to the page in the body of one [`serve.snapshot`](#servesnapshot) request; the page mints, uploads and finalizes, since the kernel doesn't reach the hub. Nothing keeps running.
- **`--open`** asks the page for a tab with `open.url` (as [slicc-open](https://github.com/ai-ecoverse/slicc-open#the-embedder-contract) does) once the URL is printed; a refusal prints `serve: <the page's message>` and leaves the exit status alone.
- **`--upgrade`** prints `pnpm add -g @ai-ecoverse/slicc-serve@latest`.

### What runs where in SLICC

```
serve DIR ──spawn──► serve (background, one per preview)
                       ├─ static server on the kernel's 127.0.0.1:<random>
                       └─ /dev/embedder: serve.publish, held open ──► seven's page ──► serve hub ◄── visitor
                                           page: http.request ──HTTP/1.1──► kernel 127.0.0.1:<port>
```

- **Detached:** `serve DIR` checks the directory and `--entry`, starts a background `serve` (WASIX `proc_spawn`, stdin on `/dev/null`, stderr appended to `<state>/serve.log`, stdout piped back) and waits. The background `serve` binds the static server, sends `serve.publish`, and writes back one line, the record or what failed, which the foreground `serve` prints as the host does before it exits. There is one background `serve` per preview and no relay. Like `nohup`, it ignores `SIGHUP` and none of its standard streams is the terminal, so closing the terminal leaves the preview up; `serve --stop`, `kill` (`SIGTERM`) or `kill -9` end it.
- **The request is the preview.** The background `serve` blocks reading the `serve.publish` reply. When that process ends for any reason (`serve --stop`, `kill`, the kernel ending, a crash), the kernel aborts the request and the page revokes the preview. When the page ends the reply (stopped in seven, by the hub, or seven lost its host), the background `serve` stops its server, removes its record and exits.
- **`--port PORT`** publishes a server on the kernel's loopback: the background `serve` holds only the request, and warns `serve: nothing answers on 127.0.0.1:PORT yet` as on a host.
- **`--foreground`** does it all in the `serve` process: it prints the URL, logs each static-server request (`serve: GET /app.js 200 1234`), and Ctrl-C (or the process's end) ends the request, which revokes the preview. When the page ends the reply, it prints `serve: stopped: <reason>` and exits 0.
- **`--local DIR`** starts a background `serve` with the static server only, recorded as `local` (listed, stopped with `--stop`); `--local --foreground DIR` serves in the foreground; `--local --port PORT` prints the URL only. None of them asks the page.
- **`--list`** joins the page's `serve.list` answer with the records, as the host joins the hub's list. A record whose process is gone is dropped (a snapshot's has no process and stays until it expires), and so is one whose token the page doesn't list (its process is stopped). When no page answers (`ENOTSUP`, or no `/dev/embedder`), the records alone are listed.
- **`--stop`** matches the records as on a host. A public preview is stopped with `serve.stop`, which ends its background `serve` through the page; a token or public URL that matches no record is sent to the page all the same. When the page refuses, the matching record's process gets `SIGTERM` anyway, and the page's message exits 1. A local preview's process gets `SIGTERM`. Either way the record is removed and it prints `stopped <token or local URL>`.
- **State** is the host's layout in the kernel's file system: `<state>/previews/<id>.json` (`0600`) with the background process's pid, and `<state>/serve.log`, where `<state>` is `$SCSERVE_STATE_DIR`, else `$XDG_STATE_HOME/slicc/serve`, else `~/.local/state/slicc/serve`. There is no `host.json` and no relay: the page holds the host.

### Errors from the page

A request the page refuses fails with the kernel's errno, and `serve` prints `serve: <the first line of the page's message>` (the errno's text when there is none) and exits 1:

| errno | what it means | what `serve` adds |
| --- | --- | --- |
| `EACCES` | the user dismissed the prompt or didn't answer it, public previews are switched off, another request is waiting; or the kernel refused the request before the page saw it (`serve.publish is not allowed for this user`): the kinds are open to the session's own user only, so `serve` under `sudo -u` someone else from another user's terminal is refused, while an agent in its own session works | `serve: if seven asked, answer in seven's tab (a click allows it), then run serve again` |
| `ENOTSUP` | no page answers for this session (`no page answers requests for this session`: a follower, a headless kernel), or a seven that doesn't answer the kind (`this embedder does not answer serve.publish`) | |
| `ENOENT` | `serve.stop`: the page holds no such preview | |
| `EBUSY`, `EIO`, any other | the page failed (`EIO` for an unreachable hub too) | |

A failure the serve hub answered comes as the reply's first line instead (`{"error", "status", …}`, below) and maps as the host maps the hub's answers: `401` and `403`, or a `signIn`, exit 3 (`serve: publishing: the serve hub refused it (401: …)`, `serve: sign in at <url>`); `402` and `429` exit 4 (`serve: publishing: the serve hub's limit is reached (429: …)`, `serve: retry after 30 s`); any other status exits 1 (`serve: publishing: the serve hub answered 400: invalid entry (INVALID_ENTRY)`). The hub's `code`, when there is one, follows its error in parentheses. `--json` prints the failure as `{"ok":false,"exit":N,"lines":[…],"signIn":URL|null}`, as on a host.

### The embedder contract

This is what seven's page ([slicc-bios](https://github.com/ai-ecoverse/slicc-bios#requests-from-programs-devembedder)) answers; `serve`'s tests run against a fake page that answers the same in a node kernel. Each request is one open of `/dev/embedder` (slicc-kernel 1.153.0 and later): a JSON header line `{"kind": …, …options}`, a body (`serve.snapshot` only), then the reply until end-of-file. Option values are JSON, so no path or URL can break the header.

| kind | options | opened | reply | errors |
| --- | --- | --- | --- | --- |
| `serve.publish` | `port`, `root`, `entry`, `bridge`, `maxTabs`, `quiet` | `O_RDWR` | one JSON line, `{"url","previewToken",…}` or `{"error",…}`; then held open until the preview ends, optionally one `{"stopped"}` line, then end-of-file | `EACCES`, `ENOTSUP`, `EIO` |
| `serve.list` | none | `O_RDWR` | one JSON line per preview, then end-of-file; nothing when there are none | `ENOTSUP`, `EIO` |
| `serve.stop` | `previewToken` | `O_WRONLY` | none; the close returns the errno | `ENOENT`, `ENOTSUP`, `EIO` |
| `serve.snapshot` | `root`, `entry`, `ttlMs`, `files`, `bytes` | `O_RDWR` | after the body: one JSON line, `{"url","previewToken","expiresAt",…}` or `{"error",…}`, then end-of-file | `EACCES`, `ENOTSUP`, `EIO` |
| `serve.logs` | `previewToken` (optional) | `O_RDWR` | one JSON line per lifecycle record, oldest first, then end-of-file | `ENOENT`, `ENOTSUP` |
| `serve.truncate` | `previewToken` (optional) | `O_RDWR` | one JSON line `{"cleared", "rearmed"}` | `ENOENT`, `ENOTSUP` |

#### `serve.publish`

```
{"kind":"serve.publish","port":32768,"root":"/home/me/site"}
{"kind":"serve.publish","port":5173,"entry":"app/index.html"}
```

| option | |
| --- | --- |
| `port` | number, 1 to 65535: the origin on the kernel's loopback, to which the page relays each visitor request |
| `root` | string: the directory's absolute path in the kernel, for the prompt and the chip only; absent with `--port`. The page never reads files: every visit goes to `port` |
| `entry` | string, absent without `--entry`: the `--entry` path as `serve` normalized it (segments joined by `/`; no empty, `.` or `..` segment; no leading `/`; no `\`, `:` or NUL). The page refuses anything else, and a `port` outside 1 to 65535, with an `EIO` error (`invalid entry`, `invalid port`) |
| `allowLive` | not sent any more; the page accepts it from older `serve` builds and ignores it |
| `bridge` | `true` with `--bridge`, else absent: see [The bridge in seven](#the-bridge-in-seven) |
| `maxTabs` | number, 1 to 100, with `bridge` only (default 20) |
| `quiet` | `true` with `--quiet`, with `bridge` only |

What the page does, in order:

1. **Who may publish:** a follower, a page that runs no kernel, or a seven with no serve hub configured throws `NotSupportedError` (`ENOTSUP`, `seven publishes previews only through the serve hub, and it has none here`). A publisher socket not connected right now throws an `EIO` error (`seven isn’t connected to the serve hub yet; try again in a moment`). On `*.sliccy.ai` the page uses the hub on its own origin; elsewhere the hub's origin comes from `localStorage['slicc-os.serve-hub']` (which replaces `slicc-os.tray-hub`). The "Public previews" switch off throws `NotAllowedError` (`EACCES`), `public previews are off in seven's settings`. The messages are bios's to choose; `serve` prints the first line as it is.
2. **The prompt:** unless the stamp says `serve` was typed in seven's terminal with a gesture still active (bios's `typed(stamp)`), the page asks: "Publish /home/me/site at a public URL?" (or "the server on port 5173"). Cancel, 60 s without an answer, or a second request of the same session while one is up throws `NotAllowedError` with what happened (`the request to publish was dismissed`, `nobody answered the request to publish within 60 s`, `another request is waiting for you`), which `serve` prints as it is.
3. **The mint:** `POST /api/serve/host/<hostId>/previews` `{entry, tag}` with the page's host secret, where `entry` is `/<entry>` with each segment percent-encoded, or `/` without `entry`, and `tag` is `/srv/serve/<id>` with a fresh random hex `<id>` of at least 16 digits from `crypto.getRandomValues` per request, never the real path and never the port (ports are reused), so the page can tell its leftovers on the hub after a reload.
4. **A failure the hub answered** (a non-2xx mint) is the reply, not an errno, so that `serve` can exit 3 or 4: one line `{"error": <the hub's error, or the status text>, "status": <its HTTP status>, "code": <its code, if any>, "retryAfter": <its Retry-After, if present>, "signIn": <a sign-in URL, if the hub named one>, "active", "limit": <the hub's counts, if it sent them (`LIVE_PREVIEW_LIMIT`)>}`, then end-of-file. A hub the page can't reach at all is an `EIO` error with the reason.
5. **Registered:** the page keeps `previewToken → {port, tag, previewToken, url, root, entry, since, uid: stamp.uid}` and answers `{"url": …, "previewToken": …}` and a newline. The `url` is the hub's (`https://<previewToken>.sliccy.now/` or with the entry); `serve` drops a trailing `index.html` when there is no `entry`.
6. **Held open:** the reply stream stays open, with nothing more in it, as long as the preview is live. The page shows the live chip ("Serving publicly … Stop").

How it ends:

- **From the command's side:** the kernel aborts the handler's `signal` (reason `closed` when the description is closed or its process ends, `interrupted` when a signal reaches the blocked read) and cancels the reply stream. On either, the page stops the preview on the hub (`DELETE /api/serve/host/<hostId>/previews/<previewToken>`) and drops it from the registry. If the signal is already aborted when the mint answers (the process went away during the prompt or the mint), the page revokes at once and replies nothing.
- **From the page's side** (the chip's Stop, `serve.stop`, `preview.revoked` from the hub, the switch turned off, the host lost): the page stops it on the hub unless the hub stopped it, drops it, writes `{"stopped": <reason>}` and a newline (`stopped in seven`, `stopped with serve --stop`, `revoked by the serve hub`, `public previews were switched off`, `seven lost its serve host` (the host was deleted, or another tab took its socket)), and closes the stream. Every page-side end writes the line; `serve` treats end-of-file without it as `stopped in seven`.
- **A reload** ends the kernel and every process with it. A live preview stays minted while nobody serves it (visitors get `502`), so on boot, and after each reconnect of its publisher socket, the page stops the host's live previews whose `tag` it holds no registration for, as the host relay does.

The page relays each `http.request` of a preview it holds to the kernel port as [the host relay does](#the-relays-answers): HTTP/1.1 with the visitor's method, path, query and every header including `Cookie`, `Host: 127.0.0.1:<port>`, bodies streamed both ways within the hub's window (`http.ack` as the origin reads), every `Set-Cookie` kept, a `Location` on the origin rewritten to its path, `http.cancel` closing the origin connection, and `502` for an origin that fails before its answer. A `http.request` for a preview the page doesn't hold is `404`.

#### `serve.list`

```
{"kind":"serve.list"}
```

The reply is one JSON object per line for each preview the page holds from `serve.publish` or `serve.snapshot` that the caller may see: those whose publishing process had the caller's uid, or all of them for root. A live preview is `{"previewToken", "url", "root", "port", "entry", "since"}`, with `root` and `entry` absent as in the request and `since` the mint's time in milliseconds since the epoch, which `serve --list` shows as `createdAt` (ISO 8601) when it has no record of its own. A snapshot's line has `"mode": "persistent"` and `"expiresAt"` (milliseconds since the epoch) and no `port`; a live one may say `"mode": "live"`. An empty reply means none.

#### `serve.stop`

```
{"kind":"serve.stop","previewToken":"0f3c….a91e…"}
```

The page revokes the preview on the hub (a snapshot too, before its TTL), drops it, and ends a live preview's `serve.publish` reply with `{"stopped":"stopped with serve --stop"}`, so the background `serve` that holds it exits. A token the page doesn't hold is stopped on the page's host all the same; one the hub has no preview for (`404 PREVIEW_NOT_FOUND`) throws `NotFoundError` (`ENOENT`), `the serve hub has no such preview`. A held preview of another uid, for a caller that isn't root, is `ENOENT` too.

#### `serve.snapshot`

```
{"kind":"serve.snapshot","root":"/home/me/site","ttlMs":604800000,"files":2,"bytes":1843}
{"path":"index.html","type":"text/html; charset=utf-8","size":1800}
<1800 bytes>
{"path":"app/main.js","type":"text/javascript; charset=utf-8","size":43}
<43 bytes>
```

`serve --ttl` walks the directory first, as on a host ([Snapshots](#snapshots---ttl)): the limits, the entry file and the names are checked before anything is sent. Then it opens the device `O_RDWR`, writes the header, writes every file as the body, and reads the reply; the kernel ends the body at the first read, so the reply comes once the page has read the whole body.

| option | |
| --- | --- |
| `root` | string: the directory's absolute path, for the prompt only |
| `entry` | string, absent without `--entry`: normalized as for `serve.publish` |
| `ttlMs` | number: the TTL in milliseconds, 60000 to 2592000000 (30 days) |
| `files`, `bytes` | numbers: how many files and bytes the body holds, for the prompt and to check the body against |

**The body** is the files in order, each a JSON line `{"path", "type", "size"}` (at most 4 KiB) followed by exactly `size` bytes. `path` is the file's path in the snapshot, segments joined by `/`, as the host uploads it: no leading `/`, no empty, `.` or `..` segment, no segment starting with `.` (but `.well-known`), no `\`, `:` or NUL. `type` is the file's type from its extension, `size` at most 25 MiB. The body ends after the last file.

What the page does, in order:

1. **Who may publish, and the prompt:** as for `serve.publish`, before it reads the body: a follower or a seven without a serve hub is `ENOTSUP`, the "Public previews" switch off is `EACCES`, and unless `serve` was typed in seven's terminal with a gesture still active, it asks: "Publish a snapshot of /home/me/site (2 files, 1.8 KiB) at a public URL for 7 days?". Cancel or no answer is `EACCES`, with its message.
2. **The mint:** `POST /api/serve/host/<hostId>/previews` `{entry, tag, ttlMs}`, with `entry` and `tag` made as for `serve.publish`.
3. **The uploads:** for each file, `PUT /api/serve/host/<hostId>/previews/<previewToken>/files/<path>` (each segment percent-encoded) with the host's secret as the bearer, `Content-Length`, `Content-Type: <type>` and the bytes, on the page's own origin (`/7/api/serve/…` on `www.sliccy.ai`, `/api/serve/…` on `seven.sliccy.ai` and branch hosts). The page may upload a few at a time, and may report progress with `request.progress` (`uploaded 12 of 40 files`), which `serve` shows on stderr.
4. **The finalize:** `POST /api/serve/host/<hostId>/previews/<previewToken>/finalize`, once the body has ended. The TTL counts from here.
5. **The reply:** one line `{"url": <the hub's url>, "previewToken", "expiresAt": <milliseconds since the epoch>, "files", "bytes"}` and a newline, then end-of-file. The page keeps the snapshot for `serve.list` and `serve.stop` (with `stamp.uid`, `root`, `entry`, `since`, `expiresAt`) until it expires or is stopped, across reloads, since a snapshot outlives the page.

When it fails, the page answers at once, without reading the rest of the body: with an error, or with the failure line as a string (never a stream). The kernel then drops whatever `serve` still writes, so `serve` never waits on a body nobody reads; it gets the errno from its next write or from its read, and the failure line from its read.

- **The body is wrong** (a line that isn't the JSON above, a path or type that breaks the rules, a `size` over 25 MiB, a body that ends inside a file, more than 1,000 files or 50 MiB, the same path twice, or totals that don't match `files` and `bytes` exactly when the body ends, so what is finalized is what the prompt showed): the page stops the snapshot on the hub (`DELETE …/previews/<previewToken>`) and throws an `EIO` error `bad snapshot body: <what>`.
- **The hub answered a failure** to the mint, an upload or the finalize: the page stops a minted snapshot, and the reply is `serve.publish`'s failure line (`{"error", "status", "code"?, "retryAfter"?, "signIn"?}`) with `"during": "mint"`, `"upload"` or `"finalize"`, and for an upload `"path"`. `serve` says `publishing the snapshot` for the mint and `uploading the snapshot` otherwise, adds ` (<path>)` to the hub's error for an upload, and maps the status to exits 1, 3 and 4 as for `serve.publish`. The hub's limits (`413` `FILE_TOO_LARGE`, `TOO_MANY_FILES`, `SNAPSHOT_TOO_LARGE`) and `400` `ENTRY_MISSING` are exit 1.
- **The hub can't be reached:** the page stops a minted snapshot if it can, and throws an `EIO` error with the reason.
- **`serve` goes away** before the reply (Ctrl-C, `kill`): the kernel aborts the request, and the page stops the snapshot on the hub unless it had already written its reply, a finalize still in flight included, since `serve` never got the URL. A snapshot whose reply the page had written stays (`serve` may have exited before reading it), and `serve --list` shows it from `serve.list`.

### The bridge in seven

`serve --bridge DIR` in seven is the same preview, with seven's page receiving the hub's `bridge.*` messages. `serve` sends `bridge`, `maxTabs` and `quiet` with `serve.publish`; the options and output are the host's, except that the targets show up on seven's own CDP endpoint: `serve: its visitor tabs are CDP targets preview:<token>:* on $SLICC_CDP_URL`. What the page does:

1. **The mint** adds `bridge: true`, `maxTabs` and `quiet`. The prompt says so: "Publish /home/me/app at a public URL, and let the agent drive the tabs of whoever opens it?" The reply's first line adds `"webhook": "serve-<16 hex>"`, the page's own name for the agent's webhook of this preview (fresh for each, matching seven's webhook names; the hub knows no webhooks). A reply without it comes from a seven that published without the bridge: `serve` ends the request, so the page revokes the preview, and exits 1 with `serve: this seven publishes without the bridge, so serve stopped the preview again; --bridge needs a newer slicc-bios`.
2. **Visitor tabs as targets.** For each `bridge.connected` of a preview it holds, the page adds a target `preview:<token>:<connId>` (`type: "page"`, the preview's URL and the connection's origin, as on a host) to the `Target` domain its CDP hook emulates for kernel programs (`SLICC_CDP_URL`), and drops it on `bridge.disconnected` or when the preview stops. In a session it answers exactly as the host's relay does ([The bridge](#the-bridge---bridge)): the same synthetic methods and navigation events, everything else as `bridge.cdp.request` over the page's publisher socket, the same errors and the same 30 s timeout; `Target.closeTarget` sends `bridge.close`. The targets pass the same guard as seven's other targets: a connection seven wouldn't let drive a tab doesn't see them, and whatever seven asks before an agent drives a tab, it asks here. `bridge.connected` with `replay: true` restores a target without recording or announcing it. A `bridge.cdp.response` for an unknown `connId` is dropped.
3. **Emits** arrive as `bridge.emit {previewToken, connId, name, detail, at}`, and the page delivers each to the agent through its `serve-…` webhook, with the headers `x-slicc-preview-conn` and `x-slicc-preview-token` and the body `{name, detail}`, only while it holds the preview. It drops emits after the preview stopped, and an emit that doesn't come from a tab connected to the preview right now (the hub's beacon emits, `connId: null`).
4. **The first visit** of a preview that isn't `quiet` is delivered on the same webhook with the header `x-slicc-preview-lifecycle: connected`, the headers above and the body `{"origin", "userAgent", "connectedAt"}`; then the page sends `preview.state.update {previewToken, announced: true}`. The page restores `quiet` and `announced` from the hub's `preview.state` when it connects.
5. **Lifecycle records:** the page keeps the last 500 records of the previews it holds from `serve.publish`, in memory, with the host's fields (`at`, `event`, `previewToken`, `connId`, `announced`, `origin`, `userAgent`, `connectedAt`, `reason`, `name`, `detail` cut to 1,000 characters). `serve.logs` answers them as JSON lines, of one preview or of all, filtered by uid as `serve.list` is (a `previewToken` the caller can't see is `ENOENT`, `seven holds no preview <token>`). `serve.truncate` clears them (the same `ENOENT`), re-arms the announcement (`preview.state.update {announced: false}`), and answers `{"cleared", "rearmed"}`. `serve --logs` and `serve --truncate` print them as on a host.
6. **`--foreground`** gets each event as a line of the held `serve.publish` reply after the first, `{"event": "connected"|"disconnected"|"emit", …}` with the record's fields, and prints it as a host `--foreground` does; a detached `serve` gets the same lines and ignores them. A `serve` built before the bridge reads only `stopped` from those lines and ignores the rest.

## Development

```sh
npm install
npm run lint
npm test
npm run build:wasm
```

- `crates/serve` is the binary (`scserve`, and `scserve.wasm` for the kernel); `crates/serve-core` has no host-only dependency and builds for `wasm32-wasip1-threads`; `crates/serve-hub` (native only) is the hub client, the host, the relay and the CLI.
- `npm run lint`: Biome, the no-comment check, `slicc-lint`, `shellcheck` and `dash -n` on `install.sh`, `cargo fmt`, and `cargo clippy` for the host and `wasm32-wasip1-threads`.
- `npm test` builds `scserve` and runs `test/integration/` with Node's test runner against `fake-hub.mjs`, a stand-in for the serve hub's publisher protocol (hosts, the publisher WebSocket, previews, snapshots, visitor relaying, the bridge's tab sockets, and injected errors per route). Tests never reach `seven.sliccy.ai`. Among them, `public.test.mjs` covers the full HTTP relay; `bridge.test.mjs`, `preview-bridge.test.mjs`, `browser.test.mjs` (a pinned headless Chrome for Testing) and `slicc-cdp.test.mjs` (pinned `playwright-cli` and `curlwright` releases) cover the bridge; `seven.test.mjs` and `seven-ttl.test.mjs` run `bin/serve.wasm` (after `npm run build:wasm`) in a node kernel from `@ai-ecoverse/slicc-kernel` behind a fake page; `install.test.mjs` runs `install.sh` and `--upgrade` against local release directories.
- `npm run test:unit` runs the unit tests in the gitignored `test/unit/` with `cargo llvm-cov`; the pre-commit hook wants 100% coverage of the changed lines in the crates it measures.

CI is `.github/workflows/ci.yml` on [slicc-shared-web's pipeline](https://github.com/ai-ecoverse/slicc-shared-web): lint, the integration tests on Linux, Windows and macOS, `cargo check` for every release target, and the reviews. On a push to `main`, semantic-release tags a release; the binaries are then built for every target (the darwin ones signed and notarized), collected with `serve.wasm` into `SHA256SUMS` (attested), attached to the release with both installers, installed once through `install.sh`, and published to npm as `@ai-ecoverse/slicc-serve`, its six platform packages and `@ai-ecoverse/slicc-serve-bridge`.

## License

Apache-2.0
