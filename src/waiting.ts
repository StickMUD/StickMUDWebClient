/**
 * A provider's sign-in the player has yet to finish, and the game's code to go
 * on with it. A phone drops the game's connection while the provider's page is
 * open, and may unload this page as well, so it is kept in the tab's storage.
 *
 * The code signs in whoever holds it. It works once, for ten minutes, and is
 * forgotten here a little earlier.
 */
export interface WaitingSignIn {
    provider: string;
    resume: string;
}

const KEY = 'waiting-sign-in';
const KEEP_MS = 9 * 60 * 1000;

export const waitingSignIn = {
    load(): WaitingSignIn | null {
        const kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as WaitingSignIn & { until: number } | null;
        if (!kept) return null;
        if (kept.until <= Date.now()) {
            sessionStorage.removeItem(KEY);
            return null;
        }
        return { provider: kept.provider, resume: kept.resume };
    },
    save(signIn: WaitingSignIn | null) {
        if (signIn) sessionStorage.setItem(KEY, JSON.stringify({ ...signIn, until: Date.now() + KEEP_MS }));
        else sessionStorage.removeItem(KEY);
    },
};
