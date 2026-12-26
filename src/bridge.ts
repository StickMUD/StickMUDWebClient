import { useSyncExternalStore } from 'react';

/** What Mudlet Web lets the sign-in page do, once it has loaded. */
export interface Client {
    /** With no character, the game shows its own first menu. */
    enter: (character?: { name: string; password: string }) => void;
    openSettings: () => void;
}

/**
 * - `loading`: Mudlet Web is still downloading.
 * - `failed`: it didn't arrive.
 * - `playing`: it is on screen, and the sign-in page is not.
 * - a Client: it waits behind the sign-in page.
 */
export type ClientState = 'loading' | 'failed' | 'playing' | Client;

let state: ClientState = 'loading';
const listeners = new Set<() => void>();

export function setClientState(next: ClientState) {
    state = next;
    listeners.forEach(listener => listener());
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

export const useClientState = () => useSyncExternalStore(subscribe, () => state);
