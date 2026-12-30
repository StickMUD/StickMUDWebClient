import interfaceUrl from './assets/StickMUD.mpackage?url';

export { interfaceUrl };

// The page's own address, without what follows its folder.
const site = new URL('.', window.location.href.split(/[?#]/)[0]).href;

/**
 * A package of one line, which tells the interface where this site is. It needs
 * that to download its pictures, and a script can't ask the page for it.
 */
export const siteUrl = `data:text/xml,${encodeURIComponent(
    '<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE MudletPackage><MudletPackage version="1.001"><ScriptPackage>'
    + '<Script isActive="yes" isFolder="no"><name>Site address</name><packageName></packageName>'
    + `<script>StickMUDSite = ${JSON.stringify(site).replaceAll('&', '&amp;')}</script><eventHandlerList />`
    + '</Script></ScriptPackage></MudletPackage>',
)}`;

/** Downloads the interface into the browser's cache while the player signs in. */
export function warmInterface() {
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
    if (connection?.saveData) return;
    fetch(interfaceUrl, { priority: 'low' }).then(response => response.arrayBuffer()).catch(() => {});
}
