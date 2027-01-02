# Age of Elements web client

The browser client for [Age of Elements](https://www.stickmud.com/), the game also known as StickMUD. It is a branded build of [Mudlet Web](https://github.com/Mudlet/mudlet-web): Mudlet's web client with our name, sign-in page, colors and interface. The browser talks straight to the game's own WebSocket address, with no proxy in between.

The build is a folder of static files. It runs at https://play.stickmud.com/.

## Run it

You need Node 22 or later, and Chrome for the tests.

```bash
npm install
npm run dev              # local, connected to the development game
npm run build            # dist/, for the live game
npm run build:staging    # dist/, for the development game
npm test                 # tests the build in dist/, without touching a game
```

`npm test` expects the build from `npm run build`. It puts a stand-in in place of the game, so it never connects to the real one.

To use another game address, set it for one command:

```bash
VITE_GAME_URL=ws://127.0.0.1:7690/ws npm run dev
```

## What is where

| File | What it holds |
| --- | --- |
| `src/brand.ts` | The name, colors, toolbar and bundled packages |
| `src/main.tsx` | The start: the sign-in page first, Mudlet Web behind it |
| `src/Landing.tsx`, `src/landing.css` | The sign-in page |
| `src/providers.ts` | The sign-in providers that have a button |
| `src/ProviderLogo.tsx` | Their logos |
| `src/site.ts` | The website pages the client links to |
| `src/waiting.ts` | The provider sign-in that waits for the player |
| `src/app.tsx`, `src/bridge.ts` | Mudlet Web, and how the sign-in page reaches it |
| `src/profile.ts` | Which profile a tab plays in |
| `src/client.css` | Small changes to Mudlet Web's own look |
| `.env`, `.env.development`, `.env.staging` | The game addresses |
| `patches/` | Fixes to Mudlet Web that aren't in a release yet |
| `interface.json` | The version and hash of the interface package the build carries |
| `beipmu.json` | The version and hash of the page for BeipMU |
| `src/interface.ts` | How the client loads that package, and where its pictures are |

## The interface package

The panels around the text come from [StickMUDMudletGUI](https://github.com/StickMUD/StickMUDMudletGUI), the same package Mudlet uses on a computer. A browser can't download it from GitHub's releases, so the build carries a copy. The first build or `npm run dev` fetches the version in `interface.json` and checks its hash.

After a new interface release, move to it with:

```bash
npm run interface:latest
npm run build && npm test
```

Commit the changed `interface.json`. Players get the new interface the next time they open a rebuilt client. Until the client is rebuilt, they keep the version it carries.

Four fifths of the package are pictures, such as race portraits and the looks of supporters. Few players see most of them. So `tools/fetch-interface.mjs` takes them out of the copy and puts them in `public/art/`. The interface downloads each one when it first shows it, and the profile keeps it. For that it needs the address of the site, which `src/interface.ts` hands it in a package of one line, `StickMUD-site`. This works with interface 147 and later.

The client declines the game's own offer of the interface (`allowMudPackageInstall: false`). Accepting it would remove the bundled copy and download it again through a public proxy.

## The page for BeipMU

[BeipMU](https://beipdev.github.io/BeipMU/) is a client for Windows that can show a web page beside the game's text. The game has it open `/beipmu/` on this site, a page with StickMUD's panels. It shares nothing with the browser client but the site, and comes from [StickMUDMudForgeGUI](https://github.com/StickMUD/StickMUDMudForgeGUI), whose README says how to release it. The build fetches the version in `beipmu.json` and checks its hash. To move to a new one, change both there.

## Loading

The sign-in page is a small script of its own, so it shows at once. Mudlet Web is about 25 times larger and downloads behind it, followed by the interface package. A player who signs in before that has finished sees "Loading the game…". Keep imports of `@mudlet/mudlet-web` out of `main.tsx` and `Landing.tsx`, or the sign-in page waits for all of it again.

## Fixes to Mudlet Web

`npm install` applies the files in `patches/` with [patch-package](https://github.com/ds300/patch-package). One file holds three changes to Mudlet Web 1.1.0:

- `setSessionCredentials` takes a `provider`, so the sign-in page can ask the game for a provider's sign-in. The line the client prints then says "Starting" instead of "Resuming".
- A provider sign-in goes on after the connection drops, as "Signing in with a provider" describes below. The brand's `waitingSignIn` keeps what it needs.
- A script's HTTP request (`getHTTP`, `putHTTP`, `postHTTP` and so on) or `downloadFile` to one of our own sites never goes through Mudlet Web's public proxy, even when it fails. The brand's `neverProxy` names them.

Report such things to [Mudlet Web](https://github.com/Mudlet/mudlet-web/issues), and drop each change when a release has it.

## Updating Mudlet Web

Every morning, Dependabot looks for a new release of Mudlet Web and opens a pull request for it (`.github/dependabot.yml`). The Build check then installs, builds and tests the client with it. Nothing merges or goes live by itself. Before merging:

1. Read what changed. Mudlet Web writes no release notes, so compare the two versions, such as https://github.com/Mudlet/mudlet-web/compare/v1.0.1...v1.1.0.
2. If the build stopped at a patch, the release changed the code that `patches/` fixes. Drop each fix the release has. Make the others again in `node_modules/@mudlet/mudlet-web`, run `npx patch-package @mudlet/mudlet-web`, and push the new file to the pull request.
3. If the patch still applied, rename its file to the new version.
4. Compare the `overrides` in `package.json` with Mudlet Web's `yarn.lock` for the new version. They match what Mudlet Web itself is built with. Five keep npm from installing two copies of `@zenfs/core`, which leaves the page black. `dompurify` moves past a known security hole.
5. Try a build in a browser, at a phone's width too.

To look for a release at once, open the repository's Insights, then Dependency graph, then Dependabot, and choose "Check for updates".

## Publishing

Merging to `main` publishes nothing. To put `main` live, run the Release workflow:

```bash
gh workflow run release.yml -R StickMUD/StickMUDWebClient
```

It builds and tests `main`, then publishes the build as a release. The game's server installs the newest release within about five minutes. When a change here needs a change in the game, put the game's change live first.

Anyone who can publish a release can change the page where players type their passwords, so give write access with care.

## Hosting

Copy `dist/` to any folder of an HTTPS site. Every address in the build is relative, so the folder's name doesn't matter. The game's relay must accept the site's origin. The web server must compress `.js`, `.css`, `.svg` and `.wasm` files, which cuts the download to about a third.

## Signing in with a provider

A provider's button connects to the game and sends the provider's id with no password (`Char.Login.Credentials`). The game answers with the address of its own sign-in service, and the client opens it in a new tab. If the browser blocks the tab, or the answer takes more than a few seconds, the client offers a link instead. The game does all the checking, so this page never sees a provider's password or token.

A phone drops the game's connection while the provider's page is open, and may unload this page too. So the game sends a code with the address (`resume` in `Char.Login.URL`), and the client keeps it in the tab's `sessionStorage`. When the player comes back, the client connects again and sends the code, and the game goes on with the same sign-in. If the old connection looks open, the client first asks for an answer and waits four seconds for it. The code signs in whoever holds it. It works once, for ten minutes, and the client forgets it as soon as the sign-in ends, the player types something, or the player picks another way to sign in. A game that sends no code leaves the player to start again, as before.

The list in `src/providers.ts` is written by hand. When a provider is added to the game or removed from it, change the list, add its logo in `src/ProviderLogo.tsx`, and publish a new build. A button for a provider the game has switched off leads to the game's own menu.

## Several characters at once

A player can open the client in several tabs and play a character in each. Mudlet Web opens a profile in one tab at a time, so each tab takes the first profile that no other tab has open: "Age of Elements", then "Age of Elements 2" and so on. Settings, layout, chat and map belong to the profile, not to the character. A new profile starts with the defaults.

## Passwords

The sign-in page keeps the name and password in memory only. Reloading the page forgets them.

## License

GPL-2.0-or-later, the license of Mudlet Web. See `LICENSE`. The Grenze Gotisch and Vollkorn typefaces are under the SIL Open Font License; their licenses are in `src/assets/fonts/`.
