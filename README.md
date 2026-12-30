# slicc-serve

![Sliccy, a felt ice-cream cone, tosses up a yellow folder for a tennis serve](https://raw.githubusercontent.com/ai-ecoverse/slicc-serve/main/docs/hero.webp)

`scserve` puts a directory, or a server that already runs on this machine, on the web at a public URL on `sliccy.now`. `scserve ./dist` prints `https://<label>.sliccy.now/` and returns; anyone with the URL sees the files, fetched from this machine on demand while it is online. `scserve --port 5173` does the same for vite, `python -m http.server` or any other local server. `scserve --ttl 7d ./dist` uploads an immutable snapshot that stays up while this machine is off.

It exists so that a person or an agent can show work in progress to anyone with a link, with nothing to deploy, configure or sign up for. The URL is the capability: whoever holds it sees the preview, and nobody else can find it. The previews go through the SLICC serve hub, which [sliccy-ai](https://github.com/ai-ecoverse/sliccy-ai#previews-on-sliccynow-the-serve-hub) runs. In SLICC the same program is `serve` and `scserve`, and seven's page publishes for it ([In SLICC](#in-slicc)).

## Install

```sh
curl -fsSL https://get.sliccy.ai/serve | sh
```

On Windows, in PowerShell:

```powershell
irm https://get.sliccy.ai/serve.ps1 | iex
```

With npm (Node 18 or later), which picks the binary for the platform from an optional dependency:

```sh
npm install -g @ai-ecoverse/slicc-serve
```

Binaries: macOS (arm64, x86-64, signed and notarized), Linux (arm64, x86-64, static musl) and Windows (arm64, x86-64). For SLICC, see [In SLICC](#in-slicc).

### The installers

`get.sliccy.ai/serve` runs the latest release's `install.sh`, and `get.sliccy.ai/serve.ps1` its `install.ps1`. Both check the binary against the release's `SHA256SUMS` before anything is installed, and never use `sudo`. Options go after `sh -s --`, for example `curl -fsSL https://get.sliccy.ai/serve | sh -s -- --dir ~/bin`:

| `install.sh` | `install.ps1` | |
| --- | --- | --- |
| `--version VERSION` | `-Version VERSION` | the release (default: the latest) |
| `--dir DIR` | `-Dir DIR` | where `scserve` goes (default `~/.local/bin`; `%LOCALAPPDATA%\slicc-serve\bin`, added to the user's `PATH`) |
| `--help` | `-Help` | the usage |

`SLICC_INSTALL_BASE_URL` points them at another directory of release assets.

### `--upgrade`

`scserve --upgrade` updates a `scserve` from the installers in place. From npm, or in SLICC, it prints the command to run instead.

## Usage

```
$ scserve ./site
https://3f0c…-a91e….sliccy.now/
scserve: /home/me/site is public at https://3f0c…-a91e….sliccy.now/ (here: http://127.0.0.1:52811/)
scserve: stop it with: scserve --stop 3f0c…-a91e…
```

stdout is the URL alone, so `url=$(scserve ./site)` works, and `--json` prints the whole record instead. A small background process, the relay, keeps the preview up after `scserve` returns.

| option | does |
| --- | --- |
| `--port PORT` | publishes the server already on `127.0.0.1:PORT` (vite, `python -m http.server`, …) instead of a directory |
| `--entry FILE` | the page the URL opens, relative to the directory (or a path on the server); default: the index |
| `--ttl DURATION` | publishes an immutable snapshot for `DURATION` (`30m`, `12h`, `7d`, `2w`; at most `30d`); needs a directory |
| `--local` | no serve hub: prints `http://127.0.0.1:PORT/` only |
| `--foreground` | stays attached and logs each request; Ctrl-C, or the end of the process, stops the preview |
| `--open` | opens the URL in the browser once it is published |
| `--json` | prints the result, or the error, as JSON |
| `--bridge`, `--max-tabs N`, `--quiet` | make the visitors' tabs CDP targets on this machine; see [The bridge](#the-bridge---bridge) |
| `--logs [TOKEN\|URL]`, `--lines N`, `--truncate [TOKEN\|URL]` | show or clear a bridged preview's visits and events |
| `--list` | lists the previews this machine published |
| `--stop TOKEN\|URL\|PORT` | stops a preview by its token, public URL, local URL or local port |
| `--version`, `--upgrade`, `-h`, `--help` | the version, an [upgrade](#--upgrade), the usage |

Options may come before or after the directory. `scserve --help` prints the full usage.

### Live previews and snapshots

A **live** preview is served from this machine: the relay passes each visitor's request to the local server and the answer back, bodies, cookies, redirects and long streams included. While this machine is offline, visitors get an error page.

A **snapshot** (`--ttl`) uploads the directory's visible files once and needs nothing running afterwards: up to 1,000 files, 25 MiB per file and 50 MiB in total, for up to 30 days, with its entry file (`index.html` unless you give `--entry`).

### Exit status

| exit | means |
| --- | --- |
| 0 | ok |
| 1 | failure: a missing directory, an unreachable hub, an error the hub answered |
| 2 | usage error (`scserve: <what is wrong>` and the usage on stderr) |
| 3 | the serve hub wants a sign-in, or refused the request |
| 4 | a quota of the serve hub is used up |

## The bridge (`--bridge`)

With `scserve --bridge ./app`, every tab a visitor opens on the public URL becomes a CDP target on this machine, which a CDP client such as [slicc-cdp](https://github.com/ai-ecoverse/slicc-cdp#use)'s `playwright-cli` can read, click, type into, screenshot and navigate, and the page's `window.slicc.emit(name, detail)` calls arrive here. It is meant for an agent that watches and helps a person using the preview.

```
$ scserve --bridge ./app
https://3f0c…-a91e….sliccy.now/
scserve: its visitor tabs are CDP targets at http://127.0.0.1:50123/9b1e…/
$ playwright-cli --cdp ws://127.0.0.1:50123/9b1e…/devtools/browser tab-list
```

- The hub injects a small bootstrap script, `bridge/` in this repository (`@ai-ecoverse/slicc-serve-bridge` on npm), into the preview's HTML pages. It is an ordinary page script: it dispatches only untrusted events, sees no console or network traffic, and fails on pages whose CSP forbids `eval`. The visitor's cookies and requests never reach this machine.
- `--max-tabs N` (1 to 100, default 20) caps the bridged tabs; `--quiet` turns off the first-visitor announcement.
- `scserve --logs` shows the relay's in-memory records of connects, disconnects and emits; `scserve --truncate` clears them.
- `--bridge` can't be combined with `--ttl` or `--local`.

**Share a bridged URL only with people who expect their tab to be driven.** The endpoint's secret path is a capability too: whoever has it can drive the bridged tabs while the relay runs.

## The serve hub

`scserve` talks to the serve hub at `https://seven.sliccy.ai`, which [sliccy-ai](https://github.com/ai-ecoverse/sliccy-ai#previews-on-sliccynow-the-serve-hub) runs and documents. The first time it publishes, `scserve` registers a publisher host for this machine and keeps its secret in `host.json`. `SLICC_SERVE_HUB` points `scserve` at another hub, for tests and staging.

The hub has no sign-in and no quotas today, but `scserve` is ready for them: a sign-in exits 3 and prints the page to visit (`--open` opens it), a quota exits 4 with when to retry, and server errors are retried a few times first. If the hub forgets this machine's host (it may after 90 days without use), `scserve` registers a new one, so later previews get new URLs.

`scserve` 1.3 and older published through SLICC 6's tray hub; this one doesn't list or stop those previews.

## State

| file | what |
| --- | --- |
| `<config>/host.json` | this machine's host and secret on each serve hub it used |
| `<state>/previews/<id>.json` | one record per preview, what `--json` prints |
| `<state>/relay.json`, `relay.lock`, `relay.log` | the running relay: its pid, control port and token, its log |

`<config>` is `~/.config/slicc/serve` and `<state>` is `~/.local/state/slicc/serve` (following `XDG_CONFIG_HOME` and `XDG_STATE_HOME`; on Windows `%APPDATA%\slicc\serve` and `%LOCALAPPDATA%\slicc\serve`). `SCSERVE_CONFIG_DIR` and `SCSERVE_STATE_DIR` replace them. Everything is readable by this user only (`0700` and `0600`).

## In SLICC

In SLICC, `pnpm add -g` puts `serve` and `scserve` in `/usr/bin`; it needs slicc-kernel 1.153.0 or later:

```sh
pnpm add -g @ai-ecoverse/slicc-serve
```

seven's pnpm installs a release only once it is 24 hours old; to take a newer one sooner:

```sh
pnpm add -g @ai-ecoverse/slicc-serve --config.minimumReleaseAgeExclude='@ai-ecoverse/slicc-serve*'
```

`serve` is `serve.wasm`, built from the same crates as `scserve`, with the same options, output and exit status. But `serve` never talks to the hub: it asks seven's page through the kernel's `/dev/embedder`, and the page mints the preview and relays the visits to `serve`'s static server on the kernel's loopback.

- **seven asks first.** Unless you typed the command in seven's terminal, the page asks before it publishes ("Publish /home/me/site at a public URL?"); dismissing it, or 60 s without an answer, refuses. The "Public previews" switch in seven's settings turns publishing off.
- **Only your own session may ask.** The kernel opens these requests to the session's own user only.
- **One background `serve` per preview.** It survives closing the terminal; `serve --stop`, `kill` or the kernel ending stops the preview.
- **Local URLs** are `http://<port>.kernel.localhost/`. **`--ttl`** hands the files to the page, which uploads the snapshot. **`--open`** asks the page for a tab, as [slicc-open](https://github.com/ai-ecoverse/slicc-open#use)'s `open` does.

When the page refuses, `serve` prints its message and exits 1; after a refused prompt, answer in seven's tab and run `serve` again. Without a seven page to ask (a follower tab, a headless kernel), only `--local`, `--version` and `--help` work.

### The embedder contract

These are the requests `serve` sends seven's page over `/dev/embedder`; [slicc-bios](https://github.com/ai-ecoverse/slicc-bios#requests-from-programs-devembedder) answers them and [slicc-kernel](https://github.com/ai-ecoverse/slicc-kernel) provides the device. Each is one JSON header line, then the page's reply.

| kind | what for |
| --- | --- |
| `serve.publish` | publish a live preview of a kernel port; the request stays open as long as the preview is live, and ending it on either side stops the preview |
| `serve.snapshot` | publish a `--ttl` snapshot, with the files in the request's body |
| `serve.list` | the page's previews, for `serve --list` |
| `serve.stop` | stop a preview, for `serve --stop` |
| `serve.logs`, `serve.truncate` | a bridged preview's records, for `serve --logs` and `--truncate` |

The exact shapes, errors and end-of-preview rules are pinned by `test/integration/seven.test.mjs` and `seven-ttl.test.mjs`, which run `serve.wasm` in a node kernel behind a fake page that answers as seven's does.

### The bridge in seven

`serve --bridge DIR` in seven makes the visitors' tabs CDP targets of seven itself (`preview:<token>:*` on `$SLICC_CDP_URL`), so an agent drives them with seven's own tools and behind the same guard as seven's other tabs. The prompt says so, the page's emits and the first visit reach the agent through a webhook of that preview, and `serve --logs` and `--truncate` work as on a host.

## What you can rely on

- **Only what you name is public.** The built-in static server answers `GET` and `HEAD` on `127.0.0.1` only, as the user who ran `scserve`, so file permissions hold. It never serves outside the directory: no `..`, no symlink out of it, and no hidden file or directory (`.env`, `.git`; `.well-known` excepted), live or in a snapshot.
- **The URL is the only key.** Each preview's host name carries 32 random hex digits, and only this machine's host secret can list its previews. `--stop`, the end of a `--foreground` run, or a snapshot's expiry takes it off the hub.
- **Credentials stay put.** The host secret is only ever sent to the serve hub's origin, never along a redirect to another one. `host.json`, the preview records and the relay's control token are readable by this user only.
- **The relay is private to you.** Its control socket needs a token from a `0600` file. The bridge's CDP endpoint listens on `127.0.0.1` behind a secret path and refuses other `Host` headers and web pages, so neither a website nor another user can drive the bridged tabs.
- **Visitor input is untrusted.** Text from a visitor's browser (emits, user agents) is escaped before it reaches your terminal.

## Where to go next

- [sliccy-ai](https://github.com/ai-ecoverse/sliccy-ai#previews-on-sliccynow-the-serve-hub): the serve hub, its API, and the bridge's hub side.
- [slicc-bios](https://github.com/ai-ecoverse/slicc-bios#requests-from-programs-devembedder): seven's page, which answers `serve`'s requests in SLICC.
- [slicc-kernel](https://github.com/ai-ecoverse/slicc-kernel): the kernel `serve.wasm` runs in, and its `/dev/embedder`.
- [slicc-cdp](https://github.com/ai-ecoverse/slicc-cdp#use): `playwright-cli` and `curlwright`, which drive bridged tabs.
- [slicc-open](https://github.com/ai-ecoverse/slicc-open#use): `open`, which `--open` uses in SLICC.

## Development

```sh
npm install
npm run lint
npm test
npm run build:wasm
```

- `crates/serve` is the binary (`scserve`, and `serve.wasm`); `crates/serve-core` has no host-only dependency and builds for `wasm32-wasip1-threads`; `crates/serve-hub` is the native hub client, relay and CLI; `bridge/` is the bridge's bootstrap.
- `npm test` builds `scserve` and runs `test/integration/` against `fake-hub.mjs`, a stand-in for the serve hub; tests never reach the real one. Those tests specify the behaviour, and a behaviour change comes with one. `seven.test.mjs` and `seven-ttl.test.mjs` need `npm run build:wasm` first.
- `npm run test:unit` runs the gitignored unit tests in `test/unit/` with coverage.

CI runs lint and the integration tests on Linux, Windows and macOS, on [slicc-shared-web's pipeline](https://github.com/ai-ecoverse/slicc-shared-web#pipeline). On a push to `main`, semantic-release tags a release, and CI builds, signs and attests the binaries and `serve.wasm`, attaches them to the GitHub release with `SHA256SUMS` and both installers, and publishes the npm packages.

## License

Apache-2.0
