import type { FormEvent } from 'react';
import { setSessionCredentials, useBrandLogin, type LandingProps } from '@mudlet/mudlet-web';
import mapUrl from './assets/aelgrand.svg?url';
import './landing.css';

const SITE = 'https://www.stickmud.com/';

export function Landing({ openProfile, ensureBrandProfile, openSettings }: LandingProps) {
    const { account, setAccount, password, setPassword, enter } =
        useBrandLogin({ openProfile, ensureBrandProfile });

    const signIn = (event: FormEvent) => {
        event.preventDefault();
        enter(true);
    };

    // With no name to send, the game shows its own first menu: log in, create
    // a character or visit as a guest, with the other sign-in choices.
    const openMenu = () => {
        const profile = ensureBrandProfile();
        setSessionCredentials(profile, null);
        openProfile(profile, true);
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

                <form className="banner-form" onSubmit={signIn}>
                    <label htmlFor="character">Character name</label>
                    <input
                        id="character"
                        name="username"
                        autoComplete="username"
                        autoCapitalize="none"
                        spellCheck={false}
                        required
                        value={account}
                        onChange={event => setAccount(event.target.value)}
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

                <section className="banner-new" aria-labelledby="new-here">
                    <h2 id="new-here">New here?</h2>
                    <p>
                        Create a character or look around as a guest. You can also sign in
                        with Discord, GitHub, Google or Microsoft.
                    </p>
                    <button type="button" className="button-menu" onClick={openMenu}>
                        Show me the choices
                    </button>
                </section>

                <footer className="banner-foot">
                    <button type="button" onClick={openSettings}>Settings</button>
                    <a href={SITE}>About the game</a>
                </footer>
            </main>
        </div>
    );
}
