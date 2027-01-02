// Puts the page with StickMUD's panels for BeipMU, a client for Windows, into
// public/beipmu/, at the version beipmu.json pins. The game has BeipMU open it
// from this site.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';
import { fetchPinned } from './release.mjs';

const PAGE = new URL('../public/beipmu/', import.meta.url);

const pin = JSON.parse(await readFile(new URL('../beipmu.json', import.meta.url), 'utf8'));
const asset = `stickmud-${pin.version}.zip`;
const files = Object.entries(unzipSync(await fetchPinned({
    repo: 'StickMUD/StickMUDMudForgeGUI', pin, asset, cache: new URL(`../.interface/${asset}`, import.meta.url),
})));
for (const [name] of files) {
    if (!/^[A-Za-z0-9][\w.-]*$/.test(name)) throw new Error(`${asset} has a file with the name ${name}`);
}

await rm(PAGE, { recursive: true, force: true });
await mkdir(PAGE, { recursive: true });
for (const [name, content] of files) await writeFile(new URL(name, PAGE), content);
