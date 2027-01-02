// Downloads a file of a GitHub release at a pinned version, and checks it
// against the pinned hash.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

export async function get(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status} from ${url}`);
    return response;
}

// The bytes of `asset` in the release that `pin` names, from the file `cache`
// when it is there already.
export async function fetchPinned({ repo, pin, asset, cache }) {
    const kept = await readFile(cache).catch(() => null);
    if (kept && sha256(kept) === pin.sha256) {
        console.log(`${asset} ${pin.version} is already here.`);
        return kept;
    }
    const url = `https://github.com/${repo}/releases/download/${pin.version}/${asset}`;
    const bytes = Buffer.from(await (await get(url)).arrayBuffer());
    const actual = sha256(bytes);
    if (actual !== pin.sha256) {
        throw new Error(`${url} has SHA-256 ${actual}, but the pinned one is ${pin.sha256}`);
    }
    await mkdir(new URL('.', cache), { recursive: true });
    await writeFile(cache, bytes);
    console.log(`Fetched ${asset} ${pin.version}.`);
    return bytes;
}
