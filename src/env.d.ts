/// <reference types="vite/client" />

interface ImportMetaEnv {
    /** The game's WebSocket address. Set in .env and .env.<mode>. */
    readonly VITE_GAME_URL: string;
}
