import type { BrandConfig, ToolbarItem } from '@mudlet/mudlet-web';
import interfacePin from '../interface.json';
import { interfaceUrl, siteUrl } from './interface';
import { GAME_NAME } from './profile';
import { SITE } from './site';
import { waitingSignIn } from './waiting';
import './client.css';

const REPO = 'https://github.com/StickMUD/StickMUDWebClient';

/** The buttons a player needs while playing. The menus above them hold the rest. */
const BUTTONS = ['connection', 'mute', 'map', 'settings'];

export const brand: BrandConfig = {
    appName: 'Age of Elements',
    logoUrl: './mark.svg',
    tagline: 'StickMUD, since 1991',
    aboutText:
        'The Age of Elements client for the browser. It is built on Mudlet Web, '
        + 'and carries the same interface the game gives to Mudlet on a computer.',
    repoUrl: REPO,

    mud: { mode: 'websocket', url: import.meta.env.VITE_GAME_URL, name: GAME_NAME },
    // Profiles are found by name, which `profile.ts` picks. It isn't the login's.
    profileMode: 'perLogin',

    // Our interface replaces Mudlet Web's starter interface. It shows the map,
    // but "goto" and a click on a room need the mapper.
    packages: stock => [
        ...stock.filter(p => p.name === 'run-lua-code' || p.name === 'mudlet-mapper'),
        // A package without a config.lua has no version, so asking for any one
        // installs it at each start, and it always has the page's address now.
        { name: 'StickMUD-site', filename: 'StickMUD-site.xml', url: siteUrl, version: 'now', removable: false },
        {
            name: 'StickMUD',
            filename: 'StickMUD.mpackage',
            url: interfaceUrl,
            version: interfacePin.version,
            removable: false,
        },
    ],
    profileDefaults: {
        // The game offers its interface to players who asked for it in Mudlet.
        // Taking that offer would remove the bundled copy and download it
        // again through a public proxy, so the client declines it.
        allowMudPackageInstall: false,
    },

    themes: [{
        id: 'aoe',
        label: 'Age of Elements',
        colorScheme: 'dark',
        variables: {
            '--bg': '#101216',
            '--bg-surface': '#14171c',
            '--bg-input': '#0e1014',
            '--border': '#363c46',
            '--text': '#e9e7e0',
            '--text-dim': '#a7aaa8',
            '--accent': '#dfb250',
            '--accent-dim': '#7a5810',
            '--accent-glow': 'rgba(223, 178, 80, 0.18)',
            '--accent-focus': 'rgba(223, 178, 80, 0.32)',
            '--btn-primary-text': '#16181c',
        },
    }],
    defaultTheme: 'aoe',

    waitingSignIn,

    // Our interface sends a pass to our own sites, which no proxy may see. Its
    // pictures come from the site this page is on.
    neverProxy: url => url.hostname === 'stickmud.com' || url.hostname.endsWith('.stickmud.com')
        || url.origin === window.location.origin,

    toolbar: {
        // Mudlet Web's own issue tracker isn't where our players' reports go.
        hide: ['reportBug'],
        commands: [
            {
                id: 'game-help',
                name: 'Game help',
                menuPath: 'Help',
                onClick: ctx => ctx.send('help'),
            },
            {
                id: 'website',
                name: 'Age of Elements website',
                menuPath: 'Help',
                surfaces: 'menu',
                // A tab of its own: leaving this one ends the game's connection.
                onClick: () => { window.open(SITE, '_blank', 'noopener'); },
            },
            {
                id: 'report',
                name: 'Report a problem with this client',
                menuPath: 'Help',
                surfaces: 'menu',
                onClick: () => { window.open(`${REPO}/issues`, '_blank', 'noopener'); },
            },
        ],
        buttonBar: stock => [
            ...stock.filter(item =>
                BUTTONS.includes(item.id) || item.id.startsWith('host:') || item.id.startsWith('lua:')),
            // Connect repeats the sign-in it was given, so a player who
            // mistyped a password or changed their mind needs a way back. Loading the page again is
            // that way: it forgets the sign-in.
            ...stock.filter(item => item.kind === 'split' && item.id === 'connection' && item.label === 'Connect')
                .map((): ToolbarItem => ({
                    kind: 'button',
                    id: 'sign-in',
                    label: 'Back to sign-in',
                    run: () => {
                        waitingSignIn.save(null);
                        window.location.reload();
                    },
                })),
        ],
    },
};
