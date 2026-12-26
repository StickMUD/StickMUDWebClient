import { useEffect, useState, type FormEvent } from 'react';
import { useClientState, type Client } from './bridge';
import { providers } from './providers';
import mapUrl from './assets/aelgrand.svg?url';
import './landing.css';

const SITE = 'https://www.stickmud.com/';

export function Landing() {
    const client = useClientState();
    const [name, setName] = useState('');
    const [password, setPassword] = useState('');
    // What the player asked for before Mudlet Web had loaded.
    const [asked, setAsked] = useState<((client: Client) => void) | null>(null);

    useEffect(() => {
        if (client === 'playing' || client === 'failed') {
            // This page stays loaded behind the game, and the password must not.
            setAsked(null);
            setPassword('');
        } else if (asked && client !== 'loading') {
            setAsked(null);
            asked(client);
        }
    }, [asked, client]);

    if (client === 'playing') return null;

    const ask = (action: (client: Client) => void) => setAsked(() => action);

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

                <form className="banner-form" onSubmit={signIn}>
                    <label htmlFor="character">Character name</label>
                    <input
                        id="character"
                        name="username"
                        autoComplete="username"
                        autoCapitalize="none"
                        spellCheck={false}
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
                </form>

                <div className="banner-providers" role="group" aria-labelledby="providers">
                    <h2 id="providers">Or sign in with</h2>
                    <div>
                        {providers.map(({ id, name: label }) => (
                            <button
                                key={id}
                                type="button"
                                onClick={() => ask(ready => ready.enter({ provider: id }))}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                </div>

                <section className="banner-new" aria-labelledby="new-here">
                    <h2 id="new-here">New here?</h2>
                    <p>Create a character or look around as a guest.</p>
                    <button type="button" className="button-menu" onClick={() => ask(ready => ready.enter())}>
                        Show me the choices
                    </button>
                </section>

                <footer className="banner-foot">
                    <button type="button" onClick={() => ask(ready => ready.openSettings())}>Settings</button>
                    <a href={SITE}>About the game</a>
                </footer>
            </main>
        </div>
    );
}
