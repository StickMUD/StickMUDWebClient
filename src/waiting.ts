/**
 * A provider's sign-in the player has yet to finish, and the game's code to go
 * on with it. A phone drops the game's connection while the provider's page is
 * open, and may unload this page as well, so it is kept in the tab's storage.
 *
 * The code is `<sign-in>.<secret>`, and signs in whoever holds it. It works
 * once. The game sends a new one each time it goes on with the sign-in, but
 * all of them end ten minutes after the first. They are forgotten here a
 * little earlier, because one that is too old starts a new sign-in.
 */
export interface WaitingSignIn {
    provider: string;
    resume: string;
}

const KEY = 'waiting-sign-in';
const KEEP_MS = 9 * 60 * 1000;

/** The newest sign-in, and when its codes are forgotten. */
let first: { id: string; until: number } | null = null;

export const waitingSignIn = {
    load(): WaitingSignIn | null {
        const kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as WaitingSignIn & { until: number } | null;
        if (!kept) return null;
        if (kept.until <= Date.now()) {
            sessionStorage.removeItem(KEY);
            return null;
        }
        first = { id: kept.resume.split('.')[0], until: kept.until };
        return { provider: kept.provider, resume: kept.resume };
    },
    save(signIn: WaitingSignIn | null) {
        if (!signIn) {
            sessionStorage.removeItem(KEY);
            return;
        }
        const id = signIn.resume.split('.')[0];
        if (first?.id !== id) first = { id, until: Date.now() + KEEP_MS };
        sessionStorage.setItem(KEY, JSON.stringify({ ...signIn, until: first.until }));
    },
};
