import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { useClientState, type Client } from './bridge';
import { ProviderLogo } from './ProviderLogo';
import { providers } from './providers';
import { SITE_PAGES } from './site';
import { waitingSignIn } from './waiting';
import mapUrl from './assets/aelgrand.svg?url';
import './landing.css';

// The name and password have an address of their own, so the browser's back
// button returns to the providers instead of leaving the page.
const GAME_LOGIN = '#game-login';

function subscribeToAddress(listener: () => void) {
    window.addEventListener('hashchange', listener);
    return () => window.removeEventListener('hashchange', listener);
}

export function Landing() {
    const client = useClientState();
    const gameLogin = useSyncExternalStore(subscribeToAddress, () => window.location.hash === GAME_LOGIN);
    const [name, setName] = useState('');
    const [password, setPassword] = useState('');
    // What the player asked for before Mudlet Web had loaded, and on which step.
    // A provider's sign-in that waits goes on by itself: a phone may have
    // unloaded this page while the player was on the provider's.
    const [asked, setAsked] = useState<{ action: (client: Client) => void; gameLogin: boolean } | null>(() => {
        const waiting = waitingSignIn.load();
        return waiting && { action: ready => ready.enter({ provider: waiting.provider, goOn: true }), gameLogin };
    });

    useEffect(() => {
        if (client === 'playing' || client === 'failed') {
            // This page stays loaded behind the game, and the password must not.
            setAsked(null);
            setPassword('');
        } else if (asked && client !== 'loading') {
            setAsked(null);
            // The client can be ready in the same moment as the player goes back.
            if (asked.gameLogin === gameLogin) asked.action(client);
        }
    }, [asked, client, gameLogin]);

    // Changing steps drops what the last one asked for, and its password.
    const gameLoginButton = useRef<HTMLButtonElement>(null);
    const step = useRef(gameLogin);
    useEffect(() => {
        if (step.current === gameLogin) return;
        step.current = gameLogin;
        setAsked(null);
        if (!gameLogin) {
            setPassword('');
            gameLoginButton.current?.focus();
        }
    }, [gameLogin]);

    if (client === 'playing') return null;

    const ask = (action: (client: Client) => void) => setAsked({ action, gameLogin });

    const signIn = (event: FormEvent) => {
        event.preventDefault();
        ask(ready => ready.enter({ name, password }));
    };

    return (
        <div className="landing">
            <img className="landing-map" src={mapUrl} alt="" />
            <main className="banner">
                <header className="banner-head">
                    <img src="./mark.svg" alt="" width="56" height="56" />
                    <h1>Age of Elements</h1>
                    <p>StickMUD, since 1991</p>
                </header>

                <p className="banner-status" role="status">
                    {client === 'failed' && 'The game did not load. Check your connection, then load this page again.'}
                    {client === 'loading' && asked && 'Loading the game…'}
                </p>

                {gameLogin ? (
                    <form className="banner-form" aria-labelledby="game-login" onSubmit={signIn}>
                        <h2 id="game-login">Character name and password</h2>
                        <label htmlFor="character">Character name</label>
                        <input
                            id="character"
                            name="username"
                            autoComplete="username"
                            autoCapitalize="none"
                            spellCheck={false}
                            autoFocus
                            required
                            value={name}
                            onChange={event => setName(event.target.value)}
                        />
                        <label htmlFor="password">Password</label>
                        <input
                            id="password"
                            name="password"
                            type="password"
                            autoComplete="current-password"
                            required
                            value={password}
                            onChange={event => setPassword(event.target.value)}
                        />
                        <button type="submit" className="button-play">Enter the game</button>
                        <button type="button" className="button-back" onClick={() => { window.location.hash = ''; }}>
                            Other ways to sign in
                        </button>
                    </form>
                ) : (
                    <>
                        <div className="banner-providers" role="group" aria-labelledby="providers">
                            <h2 id="providers">Sign in with</h2>
                            <div>
                                {providers.map(({ id, name: label }) => (
                                    <button
                                        key={id}
                                        type="button"
                                        onClick={() => ask(ready => ready.enter({ provider: id }))}
                                    >
                                        <ProviderLogo id={id} />
                                        {label}
                                    </button>
                                ))}
                                <button
                                    ref={gameLoginButton}
                                    type="button"
                                    className="button-game-login"
                                    onClick={() => { window.location.hash = GAME_LOGIN; }}
                                >
                                    Character name and password
                                </button>
                            </div>
                        </div>

                        <section className="banner-new" aria-labelledby="new-here">
                            <h2 id="new-here">New here?</h2>
                            <p>Create a character or look around as a guest.</p>
                            <button type="button" className="button-menu" onClick={() => ask(ready => ready.enter())}>
                                Show me the choices
                            </button>
                        </section>
                    </>
                )}

                <footer className="banner-foot">
                    <button type="button" onClick={() => ask(ready => ready.openSettings())}>Settings</button>
                    {SITE_PAGES.map(({ label, url }) => <a key={url} href={url}>{label}</a>)}
                </footer>
            </main>
        </div>
    );
}
