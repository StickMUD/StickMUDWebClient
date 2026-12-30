import type { LandingProps } from '@mudlet/mudlet-web';

export const GAME_NAME = 'Age of Elements';

/** Mudlet Web holds a lock with this name and the profile's id while the profile is open. */
const LOCK = 'mudlet:profile:';

/**
 * The profile for this tab. Mudlet Web opens a profile in one tab at a time,
 * so each tab takes the first that no other tab has open: "Age of Elements",
 * then "Age of Elements 2" and so on.
 */
export async function takeProfile(page: { current: LandingProps }): Promise<string> {
    const { held = [] } = await navigator.locks?.query() ?? {};
    const open = new Set(held.map(lock => lock.name));
    const taken = page.current.connections.filter(({ id }) => open.has(LOCK + id)).map(({ name }) => name);
    let name = GAME_NAME;
    for (let n = 2; taken.includes(name); n++) name = `${GAME_NAME} ${n}`;
    const profile = page.current.ensureBrandProfile(name);
    // Mudlet Web saves the list of profiles up to 5 seconds later, or when the
    // page goes away. Until then another tab could save a list without this
    // one, and the profile would be lost. No game is on yet to hear the event.
    window.dispatchEvent(new Event('beforeunload'));
    return profile;
}
