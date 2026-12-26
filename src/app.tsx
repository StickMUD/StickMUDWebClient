import { useEffect } from 'react';
import { MudletWebApp, setSessionCredentials, type LandingProps } from '@mudlet/mudlet-web';
import '@mudlet/mudlet-web/styles.css';
import { setClientState } from './bridge';
import { brand } from './brand';

/** Stands where Mudlet Web's own sign-in page would, and hands its powers to ours. */
function Bridge({ openProfile, ensureBrandProfile, openSettings }: LandingProps) {
    useEffect(() => {
        setClientState({
            enter: character => {
                const profile = ensureBrandProfile(character?.name);
                setSessionCredentials(profile, character
                    ? { account: character.name.trim(), password: character.password }
                    : null);
                openProfile(profile, true);
            },
            openSettings,
        });
    });
    useEffect(() => () => setClientState('playing'), []);
    return null;
}

export default function App() {
    return <MudletWebApp brand={{ ...brand, Landing: Bridge }} />;
}
