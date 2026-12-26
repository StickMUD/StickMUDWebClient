// Downloads the game's Mudlet interface package at the version interface.json
// pins, and checks it against the pinned hash. A browser can't download it
// from GitHub's releases itself, so the build carries a copy.
//
//   node tools/fetch-interface.mjs            fetch the pinned version
//   node tools/fetch-interface.mjs --latest   pin and fetch the newest release
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const REPO = 'StickMUD/StickMUDMudletGUI';
const PIN = new URL('../interface.json', import.meta.url);
const PACKAGE = new URL('../src/assets/StickMUD.mpackage', import.meta.url);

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

const current = await readFile(PACKAGE).catch(() => null);
if (current && sha256(current) === pin.sha256) {
    console.log(`Interface ${pin.version} is already here.`);
} else {
    const url = `https://github.com/${REPO}/releases/download/${pin.version}/StickMUD.mpackage`;
    const bytes = Buffer.from(await (await get(url)).arrayBuffer());
    const actual = sha256(bytes);
    if (actual !== pin.sha256) {
        throw new Error(`${url} has SHA-256 ${actual}, but interface.json pins ${pin.sha256}`);
    }
    await writeFile(PACKAGE, bytes);
    console.log(`Fetched interface ${pin.version}.`);
}
