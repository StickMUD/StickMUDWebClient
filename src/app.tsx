import { useEffect, useRef } from 'react';
import { MudletWebApp, setSessionCredentials, type LandingProps } from '@mudlet/mudlet-web';
import '@mudlet/mudlet-web/styles.css';
import { setClientState, type SignIn } from './bridge';
import { brand } from './brand';
import { takeProfile } from './profile';
import { waitingSignIn } from './waiting';

/** Stands where Mudlet Web's own sign-in page would, and hands its powers to ours. */
function Bridge(props: LandingProps) {
    const { openSettings } = props;
    const page = useRef(props);
    // The player's last choice, while a profile is on its way to it.
    const choice = useRef<{ signIn?: SignIn } | null>(null);
    useEffect(() => {
        page.current = props;
        setClientState({
            enter: async signIn => {
                // Mudlet Web goes on with a waiting sign-in by itself. Any other choice replaces it.
                if (!signIn || !('goOn' in signIn)) waitingSignIn.save(null);
                const choosing = choice.current;
                choice.current = { signIn };
                if (choosing) return;
                await takeProfile(page, profile => {
                    const { signIn } = choice.current!;
                    setSessionCredentials(profile, !signIn ? null : 'provider' in signIn
                        ? { account: '', password: '', provider: signIn.provider }
                        : { account: signIn.name.trim(), password: signIn.password });
                    page.current.openProfile(profile, true);
                });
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
