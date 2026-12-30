import type { LandingProps } from '@mudlet/mudlet-web';

export const GAME_NAME = 'Age of Elements';

/** Mudlet Web holds a lock with this name and the profile's id while the profile is open. */
const LOCK = 'mudlet:profile:';

/**
 * Whether another tab has the profile open. A page that the player has left
 * can still hold its lock, because browsers keep it for the Back button. Asking
 * for the lock makes them drop that page. A list of locks would still show it.
 */
const isOpen = (id: string) => navigator.locks
    .request(LOCK + id, { signal: AbortSignal.timeout(500) }, () => false)
    .catch(() => true);

/** Waits until this tab has the profile's lock, for 3 seconds at most. */
async function opened(id: string) {
    for (const end = Date.now() + 3000; Date.now() < end;) {
        const { held = [] } = await navigator.locks.query();
        if (held.some(({ name }) => name === LOCK + id)) return;
        await new Promise(resolve => setTimeout(resolve, 20));
    }
}

/**
 * Opens a profile for this tab. Mudlet Web opens a profile in one tab at a
 * time, so each tab takes the first that no other tab has open: "Age of
 * Elements", then "Age of Elements 2" and so on.
 */
export async function takeProfile(page: { current: LandingProps }, open: (profile: string) => void) {
    // Without locks, Mudlet Web opens a profile in any number of tabs.
    if (!navigator.locks) return open(page.current.ensureBrandProfile(GAME_NAME));
    // One tab at a time, until its profile is open, or two could take the same.
    await navigator.locks.request('take-profile', async () => {
        const profiles = page.current.connections;
        const taken = await Promise.all(profiles.map(({ id }) => isOpen(id)));
        const names = profiles.filter((_, i) => taken[i]).map(({ name }) => name);
        let name = GAME_NAME;
        for (let n = 2; names.includes(name); n++) name = `${GAME_NAME} ${n}`;
        const profile = page.current.ensureBrandProfile(name);
        // Mudlet Web saves the list of profiles up to 5 seconds later, or when the
        // page goes away. Until then another tab could save a list without this
        // one, and the profile would be lost. No game is on yet to hear the event.
        window.dispatchEvent(new Event('beforeunload'));
        open(profile);
        await opened(profile);
    });
}
