// Downloads the game's Mudlet interface package at the version interface.json
// pins, and checks it against the pinned hash. A browser can't download it
// from GitHub's releases itself, so the build carries a copy.
//
// Four fifths of the package are pictures, and most of them few players see. So
// they become files of the site, and the copy goes without them. The interface
// downloads each one when it first shows it. Its art/from.txt names their folder,
// and holds a hash of them all (Core_Art.lua in the interface).
//
//   node tools/fetch-interface.mjs            fetch the pinned version
//   node tools/fetch-interface.mjs --latest   pin and fetch the newest release
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { unzipSync, zipSync } from 'fflate';

const REPO = 'StickMUD/StickMUDMudletGUI';
const PIN = new URL('../interface.json', import.meta.url);
const RELEASED = new URL('../.interface/StickMUD.mpackage', import.meta.url);
const PACKAGE = new URL('../src/assets/StickMUD.mpackage', import.meta.url);
// Vite copies this folder into the build as it is. It is the same in each
// release, so that a tab that was open before a release still finds it.
const PICTURES = new URL('../public/art/', import.meta.url);

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

async function get(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status} from ${url}`);
    return response;
}

let pin = JSON.parse(await readFile(PIN, 'utf8'));

if (process.argv.includes('--latest')) {
    const release = await (await get(`https://api.github.com/repos/${REPO}/releases/latest`)).json();
    const asset = release.assets.find(a => a.name === 'StickMUD.mpackage');
    if (!asset?.digest?.startsWith('sha256:')) {
        throw new Error(`Release ${release.tag_name} has no StickMUD.mpackage with a SHA-256 digest`);
    }
    pin = { version: release.tag_name, sha256: asset.digest.slice('sha256:'.length) };
    await writeFile(PIN, JSON.stringify(pin, null, 2) + '\n');
}

let bytes = await readFile(RELEASED).catch(() => null);
if (bytes && sha256(bytes) === pin.sha256) {
    console.log(`Interface ${pin.version} is already here.`);
} else {
    const url = `https://github.com/${REPO}/releases/download/${pin.version}/StickMUD.mpackage`;
    bytes = Buffer.from(await (await get(url)).arrayBuffer());
    const actual = sha256(bytes);
    if (actual !== pin.sha256) {
        throw new Error(`${url} has SHA-256 ${actual}, but interface.json pins ${pin.sha256}`);
    }
    await mkdir(new URL('.', RELEASED), { recursive: true });
    await writeFile(RELEASED, bytes);
    console.log(`Fetched interface ${pin.version}.`);
}

const files = Object.entries(unzipSync(bytes)).filter(([name]) => !name.endsWith('/'));
const isArt = ([name]) => name.startsWith('art/');
const art = files.filter(isArt);
const hash = createHash('sha256');
for (const [name, content] of art) hash.update(`${name}\n${content.length}\n`).update(content);

await rm(PICTURES, { recursive: true, force: true });
for (const [name, content] of art) {
    const file = new URL(name.slice('art/'.length), PICTURES);
    await mkdir(new URL('.', file), { recursive: true });
    await writeFile(file, content);
}
const kept = Object.fromEntries(files.filter(file => !isArt(file)));
kept['art/from.txt'] = new TextEncoder().encode(`art/\n${hash.digest('hex').slice(0, 8)}\n`);
// A fixed date, so the same release always gives the same file.
await writeFile(PACKAGE, zipSync(kept, { level: 9, mtime: new Date(2026, 0, 1) }));
