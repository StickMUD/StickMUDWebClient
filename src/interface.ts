import interfaceUrl from './assets/StickMUD.mpackage?url';

export { interfaceUrl };

/** Downloads the interface into the browser's cache while the player signs in. */
export function warmInterface() {
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
    if (connection?.saveData) return;
    fetch(interfaceUrl, { priority: 'low' }).then(response => response.arrayBuffer()).catch(() => {});
}
