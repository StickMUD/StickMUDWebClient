import { expect, test, type Page, type Route, type WebSocketRoute } from '@playwright/test';
import { providers } from '../src/providers';
import { SITE, SITE_PAGES } from '../src/site';

// A stand-in for the game: accepts the connection and keeps what it is sent.
async function fakeGame(page: Page, folder = '/') {
    const dialed: WebSocketRoute[] = [];
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(String(error)));
    await page.routeWebSocket(/.*/, socket => { dialed.push(socket); });
    await page.goto(folder);
    return { dialed, errors };
}

const chooseGameLogin = (page: Page) => page.getByRole('button', { name: 'Character name and password' }).click();

test('the sign-in page loads without errors', async ({ page }) => {
    const { dialed, errors } = await fakeGame(page);
    await expect(page.getByRole('heading', { name: 'Age of Elements' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Discord' })).toBeVisible();
    await expect(page.getByLabel('Password', { exact: true })).toHaveCount(0);
    expect(errors).toEqual([]);
    expect(dialed).toEqual([]);
});

test('new players come before the ways to sign in', async ({ page }) => {
    await fakeGame(page);
    const newPlayer = (await page.getByRole('button', { name: 'Show me the choices' }).boundingBox())!;
    const signIn = (await page.getByRole('heading', { name: 'Sign in with' }).boundingBox())!;
    expect(newPlayer.y + newPlayer.height).toBeLessThan(signIn.y);
    // The keyboard and screen readers follow the page's own order.
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Show me the choices' })).toBeFocused();
});

test('the sign-in page links to the website', async ({ page }) => {
    await fakeGame(page);
    for (const { label, url } of SITE_PAGES) {
        await expect(page.getByRole('link', { name: label, exact: true })).toHaveAttribute('href', url);
    }
});

test('the website opens in a tab of its own and leaves the game connected', async ({ page, context }) => {
    await context.route(SITE, route => route.fulfill({ body: 'the website' }));
    const { dialed } = await fakeGame(page);
    let closed = false;
    await page.getByRole('button', { name: 'Show me the choices' }).click();
    await expect.poll(() => dialed.length).toBe(1);
    dialed[0].onClose(() => { closed = true; });
    await page.getByRole('menuitem', { name: 'Help', exact: true }).click();
    const opened = context.waitForEvent('page');
    await page.getByRole('menuitem', { name: 'Age of Elements website' }).click();
    await expect((await opened).getByText('the website')).toBeVisible();
    await expect(page.getByPlaceholder('Enter command…').first()).toBeVisible();
    expect(closed).toBe(false);
});

test('signing in connects to the game and stores no password', async ({ page }) => {
    const { dialed, errors } = await fakeGame(page);
    await chooseGameLogin(page);
    await page.getByLabel('Character name', { exact: true }).fill('tester');
    await page.getByLabel('Password', { exact: true }).fill('a-test-password');
    await page.getByRole('button', { name: 'Enter the game' }).click();
    await expect.poll(() => dialed.map(socket => socket.url())).toEqual(['wss://www.stickmud.com/ws']);
    await expect(page.getByPlaceholder('Enter command…').first()).toBeVisible();
    // The interface package draws this, so it was installed and it runs.
    await expect(page.getByText('Not signed in').first()).toBeVisible();
    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
    expect(stored).not.toContain('a-test-password');
    expect(errors).toEqual([]);
});

test('a new player reaches the game without a name', async ({ page }) => {
    const { dialed } = await fakeGame(page);
    await page.getByRole('button', { name: 'Show me the choices' }).click();
    await expect.poll(() => dialed.length).toBe(1);
});

test('after a dropped connection there is a way back to the sign-in page', async ({ page }) => {
    const { dialed } = await fakeGame(page);
    await page.getByRole('button', { name: 'Show me the choices' }).click();
    await expect.poll(() => dialed.length).toBe(1);
    await dialed[0].close();
    await page.getByRole('button', { name: 'Back to sign-in' }).click();
    await expect(page.getByRole('button', { name: 'Discord' })).toBeVisible();
});

test('the password is gone after signing in and closing the profile', async ({ page }) => {
    const { dialed } = await fakeGame(page);
    await chooseGameLogin(page);
    await page.getByLabel('Character name', { exact: true }).fill('tester');
    await page.getByLabel('Password', { exact: true }).fill('a-test-password');
    await page.getByRole('button', { name: 'Enter the game' }).click();
    await expect.poll(() => dialed.length).toBe(1);
    await expect(page.getByText('Not signed in').first()).toBeVisible();
    // Unlike the "Back to sign-in" button, this doesn't load the page again.
    const input = page.getByPlaceholder('Enter command…').first();
    await input.fill('lua closeProfile(getProfileName())');
    await input.press('Enter');
    await expect(page.getByLabel('Character name', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Password', { exact: true })).toHaveValue('');
});

// Signs in as a new player on a loaded page and waits for the interface.
async function enter(page: Page, { dialed, errors }: Awaited<ReturnType<typeof fakeGame>>) {
    await page.getByRole('button', { name: 'Show me the choices' }).click();
    await expect.poll(() => dialed.length).toBe(1);
    await expect(page.getByText('Not signed in').first()).toBeVisible();
    const name = (await page.title()).match(/Age of Elements( \d+)?/)![0];
    return { name, errors };
}

const play = async (page: Page) => enter(page, await fakeGame(page));

test('each tab plays in a profile of its own', async ({ page, context }) => {
    const first = await play(page);
    expect(first.name).toBe('Age of Elements');
    const secondTab = await context.newPage();
    const second = await play(secondTab);
    expect(second.name).toBe('Age of Elements 2');
    const thirdTab = await context.newPage();
    const third = await play(thirdTab);
    expect(third.name).toBe('Age of Elements 3');
    // The first profile is free again, so the next tab takes it.
    await page.close();
    const fourth = await play(await context.newPage());
    expect(fourth.name).toBe('Age of Elements');
    expect([...first.errors, ...second.errors, ...third.errors, ...fourth.errors]).toEqual([]);
});

// Two windows side by side: neither is ever hidden, which is when Mudlet Web would save its list at once.
for (const returning of [false, true]) {
    test(`two windows open side by side keep both profiles, for a ${returning ? 'returning' : 'new'} player`, async ({ page, context }) => {
        if (returning) {
            await play(page);
            await page.goto('about:blank');
        }
        const other = await context.newPage();
        // Both load before either signs in, so the second read its list without the first one's profile.
        const [game, otherGame] = [await fakeGame(page), await fakeGame(other)];
        await enter(page, game);
        const second = await enter(other, otherGame);
        const lua = async (tab: Page, code: string) => {
            const input = tab.getByPlaceholder('Enter command…').first();
            await input.fill(`lua ${code}`);
            await input.press('Enter');
        };
        await lua(other, 'local f = io.open(getMudletHomeDir() .. "/mine.txt", "w"); f:write("x"); f:close()');
        // Longer than the 5 seconds after which each window saves its list.
        await page.waitForTimeout(7000);
        await other.close();
        const again = await context.newPage();
        const third = await play(again);
        expect(second.name).toBe('Age of Elements 2');
        expect(third.name).toBe('Age of Elements 2');
        await lua(again, 'echo("\\nkept: " .. tostring(io.exists(getMudletHomeDir() .. "/mine.txt")) .. "\\n")');
        await expect(again.getByText('kept: true').first()).toBeVisible();
    });
}

for (const returning of [false, true]) {
    test(`two windows that sign in at the same moment both play, for a ${returning ? 'returning' : 'new'} player`, async ({ page, context }) => {
        if (returning) {
            await play(page);
            await page.goto('about:blank');
        }
        const other = await context.newPage();
        const [game, otherGame] = [await fakeGame(page), await fakeGame(other)];
        // The windows share a clock, so both click in the same millisecond.
        const at = Date.now() + 1000;
        await Promise.all([page, other].map(tab => tab.getByRole('button', { name: 'Show me the choices' })
            .evaluate((button: HTMLElement, at) => { setTimeout(() => button.click(), at - Date.now()); }, at)));
        for (const [tab, { dialed }] of [[page, game], [other, otherGame]] as const) {
            await expect(tab.getByText('Not signed in').first()).toBeVisible();
            expect(dialed.length).toBe(1);
        }
        const names = await Promise.all([page, other].map(async tab => (await tab.title()).match(/Age of Elements( \d+)?/)![0]));
        expect(names.sort()).toEqual(['Age of Elements', 'Age of Elements 2']);
        const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('mudlet_v1')!).state.connections.length);
        await expect.poll(saved).toBe(2);
    });
}

test('a second click while a profile is chosen takes no other profile, and its choice wins', async ({ page, context }) => {
    // With another tab open, choosing a profile takes long enough for a second click.
    await play(page);
    const tab = await context.newPage();
    const { dialed } = await fakeGame(tab);
    // Until Mudlet Web has loaded, clicks only wait.
    await expect(tab.locator('.app')).toBeAttached();
    await tab.getByRole('button', { name: 'Show me the choices' }).click();
    await tab.getByRole('button', { name: 'Discord' }).click();
    await expect.poll(() => dialed.length).toBe(1);
    const game = gameSpeaks(dialed[0]);
    await expect.poll(() => game.received.some(text => text.startsWith('Core.Supports'))).toBe(true);
    game.send(ASK);
    await expect.poll(() => signIns(game.received)).toMatchObject([{ provider: 'discord' }]);
    // Long enough for a third profile to open.
    await tab.waitForTimeout(1500);
    await expect(tab).toHaveTitle(/Age of Elements 2 — /);
    expect(dialed.length).toBe(1);
});

test('a second tab signs in by name, by provider and after closing its profile', async ({ page, context }) => {
    await play(page);
    const tab = await context.newPage();
    const { dialed } = await fakeGame(tab);
    await tab.getByRole('button', { name: 'Discord' }).click();
    await expect.poll(() => dialed.length).toBe(1);
    await expect(tab.getByText('Not signed in').first()).toBeVisible();
    await expect(tab).toHaveTitle(/Age of Elements 2/);
    const input = tab.getByPlaceholder('Enter command…').first();
    await input.fill('lua closeProfile(getProfileName())');
    await input.press('Enter');
    await chooseGameLogin(tab);
    await tab.getByLabel('Character name', { exact: true }).fill('tester');
    await tab.getByLabel('Password', { exact: true }).fill('a-test-password');
    await tab.getByRole('button', { name: 'Enter the game' }).click();
    await expect.poll(() => dialed.length).toBe(2);
    const game = gameSpeaks(dialed[1]);
    await expect.poll(() => game.received.some(text => text.startsWith('Core.Supports'))).toBe(true);
    game.send(ASK);
    await expect.poll(() => signIns(game.received)).toMatchObject([{ account: 'tester', password: 'a-test-password' }]);
    const profiles = await tab.evaluate(async () => (await navigator.locks.query()).held!
        .filter(lock => lock.name!.startsWith('mudlet:profile:')).length);
    expect(profiles).toBe(2);
    await expect(tab).toHaveTitle(/Age of Elements 2/);
});

test('the name and password are a step of their own, with two ways back', async ({ page }) => {
    await fakeGame(page);
    await chooseGameLogin(page);
    await expect(page.getByLabel('Character name', { exact: true })).toBeFocused();
    await expect(page.getByRole('button', { name: 'Discord' })).toHaveCount(0);
    for (const back of [
        () => page.goBack(),
        () => page.getByRole('button', { name: 'Other ways to sign in' }).click(),
    ]) {
        await page.getByLabel('Password', { exact: true }).fill('a-test-password');
        await back();
        await expect(page.getByRole('button', { name: 'Discord' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Character name and password' })).toBeFocused();
        await chooseGameLogin(page);
        await expect(page.getByLabel('Password', { exact: true })).toHaveValue('');
    }
});

test('going back cancels a sign-in that waits for the client to load', async ({ page }) => {
    let release = () => {};
    const held = new Promise<void>(resolve => { release = resolve; });
    await page.route(/\/assets\/app-.*\.js$/, async route => { await held; await route.continue(); });
    const { dialed } = await fakeGame(page);
    await chooseGameLogin(page);
    await page.getByLabel('Character name', { exact: true }).fill('tester');
    await page.getByLabel('Password', { exact: true }).fill('a-test-password');
    await page.getByRole('button', { name: 'Enter the game' }).click();
    await expect(page.getByRole('status')).toHaveText('Loading the game…');
    await page.goBack();
    await expect(page.getByRole('status')).toHaveText('');
    const loaded = page.waitForResponse(/\/assets\/app-.*\.js$/);
    release();
    await (await loaded).finished();
    // The next choice is the only one that reaches the game.
    await page.getByRole('button', { name: 'Show me the choices' }).click();
    await expect.poll(() => dialed.length).toBe(1);
    const game = gameSpeaks(dialed[0]);
    await expect.poll(() => game.received.some(text => text.startsWith('Core.Supports'))).toBe(true);
    game.send(ASK);
    await expect.poll(() => signIns(game.received)).toHaveLength(1);
    expect(signIns(game.received)[0].password).toBeUndefined();
});

// A Mac reports a Control-click as the left button, and opens the link's menu too.
for (const { platform, runs } of [{ platform: 'MacIntel', runs: false }, { platform: 'Win32', runs: true }]) {
    test(`a Control-click ${runs ? 'runs' : 'does not run'} a link on ${platform}`, async ({ page }) => {
        await page.addInitScript(value => {
            Object.defineProperty(navigator, 'platform', { get: () => value });
        }, platform);
        const { dialed } = await fakeGame(page);
        await page.getByRole('button', { name: 'Show me the choices' }).click();
        await expect.poll(() => dialed.length).toBe(1);
        let sent = '';
        dialed[0].onMessage(message => { sent += message.toString('latin1'); });
        await expect(page.getByText('Not signed in').first()).toBeVisible();
        const input = page.getByPlaceholder('Enter command…').first();
        await input.focus();
        const config = encodeURIComponent(JSON.stringify({ menu: [{ Examine: 'send:examine-it' }] }));
        const link = (action: string, label: string) => `\x1b]8;;send:${action}?config=${config}\x1b\\${label}\x1b]8;;\x1b\\\r\n`;
        dialed[0].send(Buffer.from(link('plain-click', 'UpperLink') + link('control-click', 'LowerLink')));
        await page.getByText('LowerLink').first().click({ modifiers: ['Control'] });
        // If the link took the focus, the player's next Enter would run it.
        await expect(input).toBeFocused();
        // Above the menu, where a Mac has opened it. A plain click still runs a link.
        await page.getByText('UpperLink').first().click();
        await expect.poll(() => sent).toContain('plain-click');
        expect(sent.includes('control-click')).toBe(runs);
    });
}

// An iPhone sends no contextmenu event for a long press, and neither does a touch made this way.
test('a long press opens a link\'s menu, inside the window, and does not run the link', async ({ browser }) => {
    const page = await browser.newPage({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 700 } });
    await page.addInitScript(() => {
        Object.defineProperty(navigator, 'platform', { get: () => 'iPhone' });
    });
    const { dialed } = await fakeGame(page);
    await page.getByRole('button', { name: 'Show me the choices' }).click();
    await expect.poll(() => dialed.length).toBe(1);
    let sent = '';
    dialed[0].onMessage(message => { sent += message.toString('latin1'); });
    await expect(page.getByPlaceholder('Enter command…').first()).toBeVisible();
    const config = encodeURIComponent(JSON.stringify({ menu: [{ 'Examine the lamp closely': 'send:examine-it' }] }));
    dialed[0].send(Buffer.from(`${'.'.repeat(20)}\x1b]8;;send:the-link?config=${config}\x1b\\LampLink\x1b]8;;\x1b\\\r\n`));
    const box = (await page.getByText('LampLink').first().boundingBox())!;
    expect(box.x).toBeGreaterThan(200); // On the first row, near the right edge.
    const finger = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const touch = await page.context().newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [finger] });
    const item = page.getByText('Examine the lamp closely');
    await expect(item).toBeInViewport({ ratio: 1 });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await item.tap();
    await expect.poll(() => sent).toContain('examine-it');
    expect(sent).not.toContain('the-link');
    await expect(item).toHaveCount(0);
    await page.close();
});

// Android's keyboard covers the page unless the page asks to be made shorter. No
// real keyboard opens here, so the test checks the request, then shortens the page.
test('the command line stays in view above an on-screen keyboard', async ({ browser }) => {
    const page = await browser.newPage({ hasTouch: true, isMobile: true, viewport: { width: 1280, height: 800 } });
    await fakeGame(page);
    await expect(page.locator('meta[name=viewport]')).toHaveAttribute('content', /interactive-widget=resizes-content/);
    await page.getByRole('button', { name: 'Show me the choices' }).click();
    const input = page.getByPlaceholder('Enter command…').first();
    await input.tap();
    await input.pressSequentially('say hel');
    await page.setViewportSize({ width: 1280, height: 380 });
    await expect(input).toBeInViewport({ ratio: 1 });
    await expect(input).toBeFocused();
    await expect(input).toHaveValue('say hel');
    await page.close();
});

test('a picture set with a Qt image style shows on its label', async ({ page }) => {
    await fakeGame(page);
    await page.getByRole('button', { name: 'Show me the choices' }).click();
    await expect(page.getByText('Not signed in').first()).toBeVisible();
    const picture = page.waitForResponse(response => /__vfs\/.*\/icons\/bad\.svg$/.test(response.url()));
    const input = page.getByPlaceholder('Enter command…').first();
    await input.fill('lua createLabel("shown", 10, 10, 40, 40, 1); setLabelStyleSheet("shown", '
        + '"border: none; image: url(" .. getMudletHomeDir() .. "/StickMUD/icons/bad.svg); image-position: left center;")');
    await input.press('Enter');
    expect((await picture).status()).toBe(200);
    // Mudlet Web draws it on a layer of its own.
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('.label-image')]
        .map(element => getComputedStyle(element))
        .filter(style => style.content.includes('/icons/bad.svg'))
        .map(style => style.objectPosition))).toContain('0% 50%');
});

// Signed out and playing, with Mudlet's own functions open to the command line.
async function commandLine(page: Page) {
    await fakeGame(page);
    await page.getByRole('button', { name: 'Show me the choices' }).click();
    await expect(page.getByText('Not signed in').first()).toBeVisible();
    const input = page.getByPlaceholder('Enter command…').first();
    return async (lua: string) => {
        await input.fill(`lua ${lua}`);
        await input.press('Enter');
    };
}

test('the mapper walks to a room, as it does in Mudlet on a computer', async ({ page }) => {
    await page.route(/github\.io/, route => route.abort());
    const { dialed, errors } = await fakeGame(page);
    await page.getByRole('button', { name: 'Show me the choices' }).click();
    await expect.poll(() => dialed.length).toBe(1);
    await expect(page.getByText('Not signed in').first()).toBeVisible();
    const game = gameSpeaks(dialed[0]);
    let sent = '';
    dialed[0].onMessage(message => { sent += message.toString('latin1'); });
    const input = page.getByPlaceholder('Enter command…').first();
    const enter = async (text: string) => {
        await input.fill(text);
        await input.press('Enter');
    };
    await enter('lua local area = addAreaName("Here") for id = 1, 2 do addRoom(id) setRoomArea(id, area) setRoomCoordinates(id, 0, id, 0) end '
        + 'setExit(1, 2, "north") setExit(2, 1, "south") echo("\\nmap made\\n")');
    await expect(page.getByText('map made', { exact: true }).first()).toBeVisible();
    game.print('\r\nStickMUD rebooted 2 days ago.\r\n');
    game.send('Room.Info {"num":1,"name":"A road","area":"Here","environment":"Road","details":[],"exits":{"north":2}}');
    await expect(page.getByText("We're connected to StickMUD.").first()).toBeVisible();
    await enter('goto 2');
    await expect.poll(() => sent).toMatch(/(^|\n)n(orth)?\r?\n/);
    expect(sent).not.toContain('goto');
    expect(errors).toEqual([]);
});

test("the game's map downloads by itself, once, and is there the next time", async ({ page }) => {
    const MAP = 'https://raw.githubusercontent.com/StickMUD/StickMUDOfficialmap/master/maps/map.xml';
    let downloads = 0;
    await page.route(MAP, route => {
        downloads++;
        return route.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'text/xml', body:
            '<?xml version="1.0"?><map><areas><area id="1" name="Tristeza"/></areas><rooms>'
            + '<room id="1" area="1" title="A gate"><coord x="0" y="0" z="0"/><exit direction="north" target="2"/></room>'
            + '<room id="2" area="1" title="A square"><coord x="0" y="1" z="0"/></room></rooms></map>' });
    });
    const { dialed, errors } = await fakeGame(page);
    const rooms = async (visit: number) => {
        await page.getByRole('button', { name: 'Show me the choices' }).click();
        await expect.poll(() => dialed.length).toBe(visit);
        await expect(page.getByText('Not signed in').first()).toBeVisible();
        const game = gameSpeaks(dialed[visit - 1]);
        game.send(`Client.Map {"url":"${MAP}"}`);
        game.send(`Client.Map {"url":"${MAP}"}`);
        const input = page.getByPlaceholder('Enter command…').first();
        let tries = 0;
        await expect(async () => {
            const mark = `visit ${visit}.${++tries} rooms`;
            await input.fill(`lua echo("\\n${mark} " .. table.size(getRooms()) .. "\\n")`);
            await input.press('Enter');
            await expect(page.getByText(`${mark} 2`, { exact: true }).first()).toBeVisible({ timeout: 1000 });
        }).toPass({ timeout: 15_000 });
    };
    await rooms(1);
    // The map is saved a moment after it loads.
    await page.waitForTimeout(1000);
    await page.goto('/');
    await rooms(2);
    expect(downloads).toBe(1);
    expect(errors).toEqual([]);
});

test('a room made while the map downloads is not replaced by it', async ({ page }) => {
    let arrive = () => {};
    const waiting = new Promise<void>(resolve => { arrive = resolve; });
    let asked = 0;
    await page.route('https://raw.githubusercontent.com/StickMUD/StickMUDOfficialmap/**', async route => {
        asked++;
        await waiting;
        await route.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'text/xml', body:
            '<?xml version="1.0"?><map><areas><area id="1" name="Tristeza"/></areas><rooms>'
            + '<room id="1" area="1" title="A gate"><coord x="0" y="0" z="0"/></room></rooms></map>' });
    });
    const { dialed, errors } = await fakeGame(page);
    await page.getByRole('button', { name: 'Show me the choices' }).click();
    await expect.poll(() => dialed.length).toBe(1);
    await expect(page.getByText('Not signed in').first()).toBeVisible();
    gameSpeaks(dialed[0]).send('Client.Map {"url":"https://raw.githubusercontent.com/StickMUD/StickMUDOfficialmap/master/maps/map.xml"}');
    await expect.poll(() => asked).toBe(1);
    const input = page.getByPlaceholder('Enter command…').first();
    await input.fill('lua addRoom(77) echo("\\nroom made\\n")');
    await input.press('Enter');
    await expect(page.getByText('room made', { exact: true }).first()).toBeVisible();
    arrive();
    await expect(page.getByText('map downloaded but not used').first()).toBeVisible();
    await input.fill('lua echo("\\nmine " .. tostring(roomExists(77)) .. " theirs " .. tostring(roomExists(1)) .. "\\n")');
    await input.press('Enter');
    await expect(page.getByText('mine true theirs false', { exact: true }).first()).toBeVisible();
    expect(errors).toEqual([]);
});

test('a failed request to the supporter service goes to no proxy', async ({ page }) => {
    const proxied: string[] = [];
    let direct = 0;
    await page.route('https://web-proxy.mudlet.org/**', route => { proxied.push(route.request().url()); return route.abort(); });
    await page.route('https://supporters.stickmud.com/**', route => { direct++; return route.abort(); });
    const lua = await commandLine(page);
    for (const event of ['sysGetHttpError', 'sysPutHttpError', 'sysPostHttpError']) {
        await lua(`registerAnonymousEventHandler("${event}", function(_, _, url) echo("\\nfailed " .. url .. "\\n") end)`);
    }
    const pass = '{ Authorization = "Bearer a-test-pass" }';
    await lua(`getHTTP("https://supporters.stickmud.com/look#1", ${pass})`);
    await lua(`putHTTP("{}", "https://supporters.stickmud.com/look#2", ${pass})`);
    // A POST can go to the proxy before it is ever tried directly.
    await lua(`postHTTP("{}", "https://supporters.stickmud.com/look#3", ${pass})`);
    await expect.poll(() => direct).toBeGreaterThanOrEqual(3);
    // The script hears of each failure.
    for (const number of [1, 2, 3]) {
        await expect(page.getByText(`failed https://supporters.stickmud.com/look#${number}`).first()).toBeVisible();
    }
    // Another host shows that the proxy would have been asked by now.
    await page.route('https://example.test/**', route => route.abort());
    await lua('getHTTP("https://example.test/x")');
    await expect.poll(() => proxied.join()).toContain('example.test');
    expect(proxied.filter(url => url.includes('stickmud.com'))).toEqual([]);
});

test('an answer from the supporter service keeps the fragment of its address', async ({ page }) => {
    await page.route('https://supporters.stickmud.com/**', route => route.fulfill({
        headers: { 'access-control-allow-origin': '*' },
        body: '{}',
    }));
    const lua = await commandLine(page);
    await lua('registerAnonymousEventHandler("sysGetHttpDone", function(_, url) echo("\\nanswered " .. url .. "\\n") end)');
    await lua('getHTTP("https://supporters.stickmud.com/tiers#7")');
    await expect(page.getByText('answered https://supporters.stickmud.com/tiers#7').first()).toBeVisible();
});

const BRANNOC = 'b0'.repeat(16), HILD = '41'.repeat(16), TAMSIN = '7a'.repeat(16);

// Plays as Tamsin, in a game that leaves looks to the supporter service.
async function playWithService(page: Page, answer: (route: Route, path: string) => Promise<void>, folder?: string) {
    const elsewhere: string[] = [];
    await page.route('https://web-proxy.mudlet.org/**', route => { elsewhere.push(route.request().url()); return route.abort(); });
    await page.route('https://supporters.stickmud.com/**', route => answer(route, new URL(route.request().url()).pathname));
    const { dialed, errors } = await fakeGame(page, folder);
    await page.getByRole('button', { name: 'Show me the choices' }).click();
    await expect.poll(() => dialed.length).toBe(1);
    await expect(page.getByText('Not signed in').first()).toBeVisible();
    const game = gameSpeaks(dialed[0]);
    await expect.poll(() => game.received.some(text => text.startsWith('Core.Supports'))).toBe(true);
    const input = page.getByPlaceholder('Enter command…').first();
    const lua = async (code: string) => {
        await input.fill(`lua ${code}`);
        await input.press('Enter');
    };
    // Asks again until it is so, and each time under a new number, as old answers stay on screen.
    let tries = 0;
    const holds = (condition: string) => expect(async () => {
        const mark = `check ${++tries}`;
        await lua(`echo("\\n${mark} " .. tostring(${condition}) .. "\\n")`);
        await expect(page.getByText(`${mark} true`).first()).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 15_000 });
    game.send('Char.Name {"name":"Tamsin","fullname":"Tamsin"}');
    game.send(`Char.Look.Info {"id":"${TAMSIN}","url":"https://supporters.stickmud.com"}`);
    return { game, lua, holds, errors, elsewhere };
}

const answerJson = (route: Route, body: unknown) => route.fulfill({
    headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify(body),
});

const player = (name: string, id: string) => ({ name, id, level: 50, race: 'dwarf', guild: 'fighter', gender: 'male',
    coder: 0, afk: 0, opt_in_pk: 0, exprate_hour: 0 });

test('the Players panel shows the words from the supporter service, and keeps them when it fails', async ({ page }) => {
    const asked: string[] = [];
    let works = true;
    const { game, lua, holds, errors, elsewhere } = await playWithService(page, async (route, path) => {
        if (path !== '/looks') return route.abort();
        asked.push(new URL(route.request().url()).searchParams.get('ids') ?? '');
        if (!works) return route.abort();
        return answerJson(route, { looks: { [BRANNOC]: { marks: ['heart'], flair: {}, words: 'The forge is lit' } } });
    });
    await lua('StickMUD.panels.open("players")');
    game.send(`Game.Players.List ${JSON.stringify([player('brannoc', BRANNOC)])}`);
    await expect(page.getByText('The forge is lit').first()).toBeVisible();
    expect(asked[0]).toContain(BRANNOC);
    works = false;
    // Somebody new is asked for at once.
    game.send(`Game.Players.List ${JSON.stringify([player('brannoc', BRANNOC), player('hild', HILD)])}`);
    await expect.poll(() => asked.at(-1)).toContain(HILD);
    await expect(page.getByText('Hild').first()).toBeVisible();
    // The failure has reached the interface.
    await holds('StickMUD.looks.current == nil');
    await expect(page.getByText('The forge is lit').first()).toBeVisible();
    expect(elsewhere).toEqual([]);
    expect(errors).toEqual([]);
});

test('the interface comes without its pictures and downloads each one when it first shows it, once', async ({ page }) => {
    const pictures: string[] = [];
    page.on('response', response => {
        const picture = new URL(response.url()).pathname.match(/^\/art\/(.*)$/)?.[1];
        if (picture) pictures.push(`${response.status()} ${picture}`);
    });
    // What the browser shows, not only what was downloaded.
    const shown = (picture: string) => page.waitForResponse(response =>
        response.url().includes('/__vfs/') && response.url().endsWith(`/StickMUD/art/${picture}`) && response.ok());
    const visit = async () => {
        const { game, lua, holds, errors, elsewhere } = await playWithService(page, route => answerJson(route, {
            looks: { [BRANNOC]: { marks: ['heart'], flair: { scene: 'fire', edge: 'winter', movement: 'on' }, words: '' } } }));
        const portrait = shown('races/elf-female.png');
        game.send('Char.Status {"race":"elf","gender":"female"}');
        game.send('Char.Vitals {"hp":"80","maxhp":"100","sp":"50","maxsp":"60","fp":"40","maxfp":"70"}');
        await portrait;
        return { game, lua, holds, errors, elsewhere };
    };
    const { game, lua, holds, errors, elsewhere } = await visit();
    expect(pictures).toEqual(['200 races/elf-female.png']);

    const scene = shown('scenes/fire.jpg');
    game.send(`Game.Players.List ${JSON.stringify([player('brannoc', BRANNOC)])}`);
    await lua('StickMUD.card.open("brannoc")');
    await scene;
    await holds('StickMUD.art.here[getMudletHomeDir() .. "/StickMUD/art/themes/winter-edge-top@2x.gif"]');
    expect(pictures.filter(picture => !picture.startsWith('200 '))).toEqual([]);
    expect(new Set(pictures).size).toBe(pictures.length);
    expect(pictures.length).toBeLessThan(20);

    // The profile keeps what it has.
    const before = pictures.length;
    await visit();
    expect(pictures.length).toBe(before);
    expect(elsewhere).toEqual([]);
    expect(errors).toEqual([]);
});

test('a picture that fails to download goes to no proxy and leaves the game playable', async ({ page }) => {
    await page.route('**/art/races/**', route => route.abort());
    const failed = page.waitForEvent('requestfailed', request => request.url().endsWith('/races/elf-female.png'));
    const { game, holds, errors, elsewhere } = await playWithService(page, route => answerJson(route, { looks: {} }));
    game.send('Char.Status {"race":"elf","gender":"female"}');
    game.send('Char.Vitals {"hp":"80","maxhp":"100","sp":"50","maxsp":"60","fp":"40","maxfp":"70"}');
    await failed;
    await expect(page.getByText('80 / 100').first()).toBeVisible();
    // The interface has heard of the failure, and waits before it tries again.
    await holds('StickMUD.art.retry ~= nil');
    expect(elsewhere).toEqual([]);
    expect(errors).toEqual([]);
});

test('a profile learns the address of its site at each start', async ({ page, context, baseURL }) => {
    // The same site, moved into a folder.
    await context.route('**/moved/**', async route => route.fulfill({
        response: await route.fetch({ url: route.request().url().replace('/moved/', '/') }) }));
    for (const folder of ['/', '/moved/']) {
        const { holds, errors } = await playWithService(page, route => answerJson(route, { looks: {} }), folder);
        await holds(`StickMUDSite == "${baseURL}${folder}"`);
        expect(errors).toEqual([]);
        // Mudlet Web saves the profile's packages within a second, and its list of profiles at the end of a visit.
        await page.waitForTimeout(1000);
        await page.evaluate(() => window.dispatchEvent(new Event('beforeunload')));
    }
});

test('two tabs both show the looks from the supporter service', async ({ page, context }) => {
    for (const tab of [page, await context.newPage()]) {
        const { game, lua, errors } = await playWithService(tab, (route, path) => path === '/looks'
            ? answerJson(route, { looks: { [BRANNOC]: { marks: ['heart'], flair: {}, words: 'The forge is lit' } } })
            : route.abort());
        await lua('StickMUD.panels.open("players")');
        game.send(`Game.Players.List ${JSON.stringify([player('brannoc', BRANNOC)])}`);
        await expect(tab.getByText('The forge is lit').first()).toBeVisible();
        expect(errors).toEqual([]);
    }
    await expect(page.getByText('The forge is lit').first()).toBeVisible();
});

test("a player's own look is read and saved at the supporter service, with a pass from the game", async ({ page }) => {
    const look = { tier: 'Friend', choices: { card: 'gold' }, words: '', shown: true, words_blocked: false };
    const requests: string[] = [];
    const { game, lua, holds, errors, elsewhere } = await playWithService(page, async (route, path) => {
        if (path === '/tiers') {
            return answerJson(route, { tiers: [{ name: 'Friend', description: 'A heart.' }], marks: { heart: 'Friend' },
                parts: { card: { gold: null, fire: null } }, defaults: { card: 'gold' }, links: [], lasting: 'Friend' });
        }
        if (path !== '/look') return answerJson(route, { looks: {} });
        const request = route.request();
        requests.push(`${request.method()} ${request.headers().authorization} ${request.postData() ?? ''}`.trim());
        if (request.method() === 'PUT') Object.assign(look, request.postDataJSON());
        return answerJson(route, look);
    });
    await lua('StickMUD.panels.open("flair")');
    await expect.poll(() => game.received).toContainEqual(expect.stringMatching(/^Char\.Look\.Edit/));
    game.send('Char.Look.Pass {"token":"a-test-pass","expires_in":900}');
    await expect.poll(() => requests).toEqual(['GET Bearer a-test-pass']);
    await holds('StickMUD.state.flair ~= nil');
    await lua('StickMUD.looks.save({ words = "Gone fishing" })');
    await expect(page.getByText('Saved. Others can see your old look').first()).toBeVisible();
    expect(requests.slice(1)).toEqual(['PUT Bearer a-test-pass {"words":"Gone fishing"}']);
    expect(elsewhere).toEqual([]);
    expect(errors).toEqual([]);
});

test('the Chat panel shows channel lines with a tag, and from a game that sends none', async ({ page }) => {
    const { game, lua, holds, errors } = await playWithService(page, route => answerJson(route, { looks: {} }));
    const says = (line: object) => game.send(`Comm.Channel.Text ${JSON.stringify(line)}`);
    game.send('Comm.Channel.List [{"name":"chat","caption":"Chat channel","command":"chat"}]');
    await lua('StickMUD.panels.open("chat")');
    says({ channel: 'chat', talker: 'hild', text: '{CHAT} Hild: the ferry is late' });
    await holds('#StickMUD.state.chat.all == 1 and StickMUD.state.chat.all[1].tag == nil');
    says({ channel: 'chat', talker: 'brannoc', text: 'Brannoc, on Chat: the forge is lit', reply_id: '3f9a1c', tag: ['', ', on Chat:'] });
    await holds('#StickMUD.state.chat.all == 2');
    for (const words of ['the ferry is late', 'the forge is lit']) await expect(page.getByText(words).first()).toBeVisible();
    // The channel's part of the line is where the player starts to talk. Only the tag says that it is this one.
    const input = page.getByPlaceholder('Enter command…').first();
    await input.fill('');
    await page.getByText(', on Chat:', { exact: true }).click();
    await expect(input).toHaveValue('chat ');
    expect(errors).toEqual([]);
});

test('an emoji in the Chat panel stands after the words before it', async ({ page }) => {
    const { game, lua } = await playWithService(page, route => answerJson(route, { looks: {} }));
    game.send('Comm.Channel.List [{"name":"chat","caption":"Chat channel","command":"chat"}]');
    await lua('StickMUD.panels.open("chat")');
    game.send(`Comm.Channel.Text ${JSON.stringify({ channel: 'chat', text: '{CHAT} Hild grins. \u{1F601}', tag: ['{CHAT} ', ''] })}`);
    const emoji = page.getByText('\u{1F601}', { exact: true });
    await expect(emoji).toBeVisible();
    // How far the emoji itself, not its box, begins after the end of the words.
    const gap = await emoji.evaluate(box => {
        const edges = (node: Node) => {
            const range = document.createRange();
            range.selectNodeContents(node);
            return range.getBoundingClientRect();
        };
        return edges(box).left - edges(box.previousSibling!).right;
    });
    expect(Math.abs(gap)).toBeLessThan(1);
});

test('the panel for colors and gags hides a message, and shows what the game says', async ({ page }) => {
    const { game, lua, holds, errors } = await playWithService(page, route => answerJson(route, { looks: {} }));
    const group = { id: 'combat', name: 'Combat', desc: 'every message about a fight' };
    game.send(`Char.Display.Values ${JSON.stringify({ background: 'dark', channels: {}, links: {}, styles: {},
        messages: { hitting: 'bold crimson' }, gags: { hitting: 0 } })}`);
    await lua('StickMUD.panels.open("display")');
    await expect.poll(() => game.received).toContain('Char.Display.List');
    game.send(`Char.Display.Catalog ${JSON.stringify({ colors: [{ name: 'crimson', hex: '#d70000' }], effects: [{ name: 'bold', flag: '-b' }],
        link_effects: [], groups: [
            { ...group, tab: 'messages', command: 'colors combat', items: [{ id: 'hitting', name: 'hitting', desc: 'you hit an enemy', command: 'colors message hitting' }] },
            { ...group, tab: 'gags', command: 'gag combat', items: [{ id: 'hitting', name: 'hitting', command: 'gag hitting' }] },
        ] })}`);
    await expect(page.getByText('You hit an enemy').first()).toBeVisible();
    await page.getByText('Hidden', { exact: true }).first().click();
    await expect.poll(() => game.heard()).toContain('gag hitting hide');
    game.send('Char.Display.Update {"gags":{"hitting":1}}');
    await holds('StickMUD.state.display.gags.hitting == 1');
    expect(errors).toEqual([]);
});

test('the sign-in page works before the rest of the client has loaded', async ({ page }) => {
    let release = () => {};
    const held = new Promise<void>(resolve => { release = resolve; });
    await page.route(/\/assets\/app-.*\.js$/, async route => { await held; await route.continue(); });
    const { dialed } = await fakeGame(page);
    await chooseGameLogin(page);
    await page.getByLabel('Character name', { exact: true }).fill('tester');
    await page.getByLabel('Password', { exact: true }).fill('a-test-password');
    await page.getByRole('button', { name: 'Enter the game' }).click();
    await expect(page.getByRole('status')).toHaveText('Loading the game…');
    expect(dialed).toEqual([]);
    release();
    await expect.poll(() => dialed.length).toBe(1);
});

test('a client that cannot load says so', async ({ page }) => {
    await page.route(/\/assets\/app-.*\.js$/, route => route.abort());
    await fakeGame(page);
    await expect(page.getByRole('status')).toContainText('The game did not load.');
    await chooseGameLogin(page);
    await page.getByLabel('Character name', { exact: true }).fill('tester');
    await page.getByLabel('Password', { exact: true }).fill('a-test-password');
    await page.getByRole('button', { name: 'Enter the game' }).click();
    await expect(page.getByLabel('Password', { exact: true })).toHaveValue('');
});

const IAC = 255, SB = 250, SE = 240, WILL = 251, GMCP = 201;

// Speaks enough telnet for a sign-in: turns GMCP on, sends one message and reads the replies.
function gameSpeaks(socket: WebSocketRoute) {
    const received: string[] = [];
    let stream = '';
    socket.onMessage(message => {
        stream += typeof message === 'string' ? message : message.toString('latin1');
        received.length = 0;
        for (const [, text] of stream.matchAll(/\xff\xfa\xc9(.*?)\xff\xf0/gs)) received.push(text);
    });
    socket.send(Buffer.from([IAC, WILL, GMCP]));
    return {
        received,
        // All that came from the client, commands too.
        heard: () => stream,
        print: (text: string) => socket.send(Buffer.from(text)),
        send: (text: string) => socket.send(Buffer.concat([
            Buffer.from([IAC, SB, GMCP]), Buffer.from(text), Buffer.from([IAC, SE])])),
    };
}

const ASK = 'Char.Login.Default {"type":["password-credentials","oauth"],"version":2}';

// Presses a provider's button and has the game ask how the player signs in.
async function pressProvider(page: Page, name: string) {
    const { dialed, errors } = await fakeGame(page);
    await page.getByRole('button', { name }).click();
    await expect.poll(() => dialed.length).toBe(1);
    const game = gameSpeaks(dialed[0]);
    await expect.poll(() => game.received.some(text => text.startsWith('Core.Supports'))).toBe(true);
    game.send(ASK);
    await expect.poll(() => signIns(game.received)).toHaveLength(1);
    return { game, errors };
}

const signIns = (received: string[]) => received.filter(text => text.startsWith('Char.Login.Credentials'))
    .map(text => JSON.parse(text.slice('Char.Login.Credentials'.length)));

test('a provider button asks the game for that provider and opens its page', async ({ page, context }) => {
    await context.route('https://auth.test/**', route => route.fulfill({ body: 'the provider' }));
    const { game, errors } = await pressProvider(page, 'Steam');
    expect(signIns(game.received)[0]).toMatchObject({ provider: 'steam' });
    expect(signIns(game.received)[0].password).toBeUndefined();
    // The client opens a tab only within a few seconds of a press, and a slow computer may have used them up.
    await page.getByPlaceholder('Enter command…').first().click();
    const opened = context.waitForEvent('page');
    game.send('Char.Login.URL {"url":"https://auth.test/start","provider":"steam"}');
    await expect.poll(async () => (await opened).url()).toBe('https://auth.test/start');
    expect(errors).toEqual([]);
});

test('a provider page that cannot open by itself is offered as a link', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'userActivation', { value: { isActive: false } }));
    const { game } = await pressProvider(page, 'Steam');
    game.send('Char.Login.URL {"url":"https://auth.test/start","provider":"steam"}');
    await expect(page.getByRole('link', { name: 'Open the sign-in page' })).toHaveAttribute('href', 'https://auth.test/start');
});

test('a provider the game turns down leaves the player with its menu', async ({ page }) => {
    const { game } = await pressProvider(page, 'Discord');
    game.send('Char.Login.Result {"success":"false","message":"Could not start the sign-in for that provider."}');
    game.print('Please choose another.\r\n');
    await expect(page.getByText('Could not start the sign-in for that provider.').first()).toBeVisible();
    await expect(page.getByText('Please choose another.').first()).toBeVisible();
    // The game's menu can start another provider's sign-in.
    game.send('Char.Login.URL {"url":"https://auth.test/other","provider":"twitch"}');
    await expect(page.getByText(/sign in with Twitch/).first()).toBeVisible();
    expect(signIns(game.received)).toHaveLength(1);
});

test('a provider is asked for once a connection', async ({ page }) => {
    const { game } = await pressProvider(page, 'Discord');
    game.send(ASK);
    // The second answer is the empty one, which leaves the player with the game's own menu.
    await expect.poll(() => signIns(game.received)).toHaveLength(2);
    expect(signIns(game.received).map(reply => reply.provider)).toEqual(['discord', undefined]);
});

test('each provider has a button and the id the game knows it by', async ({ page }) => {
    // What https://www.stickmud.com/auth/providers listed on 2026-12-26.
    expect(providers.map(({ id }) => id).sort())
        .toEqual(['discord', 'facebook', 'github', 'google', 'microsoft', 'steam', 'twitch']);
    await fakeGame(page);
    await expect(page.getByRole('group', { name: 'Sign in with' }).getByRole('button'))
        .toHaveText([...providers.map(({ name }) => name), 'Character name and password']);
    expect(providers.map(({ id, name }) => name.toLowerCase() === id)).not.toContain(false);
    for (const { name } of providers) {
        const logo = page.getByRole('button', { name, exact: true }).locator('svg');
        await expect(logo).toBeVisible();
        await expect(logo).toHaveAttribute('aria-hidden', 'true');
    }
});

test('changing from a provider to a password sends the password', async ({ page }) => {
    const { dialed } = await fakeGame(page);
    await page.getByRole('button', { name: 'Google' }).click();
    await expect.poll(() => dialed.length).toBe(1);
    await expect(page.getByText('Not signed in').first()).toBeVisible();
    const input = page.getByPlaceholder('Enter command…').first();
    await input.fill('lua closeProfile(getProfileName())');
    await input.press('Enter');
    await chooseGameLogin(page);
    await page.getByLabel('Character name', { exact: true }).fill('tester');
    await page.getByLabel('Password', { exact: true }).fill('a-test-password');
    await page.getByRole('button', { name: 'Enter the game' }).click();
    await expect.poll(() => dialed.length).toBe(2);
    const game = gameSpeaks(dialed[1]);
    await expect.poll(() => game.received.some(text => text.startsWith('Core.Supports'))).toBe(true);
    game.send(ASK);
    await expect.poll(() => signIns(game.received)).toHaveLength(1);
    expect(signIns(game.received)[0]).toMatchObject({ account: 'tester', password: 'a-test-password' });
    expect(signIns(game.received)[0].provider).toBeUndefined();
});

const link = (resume: string) =>
    `Char.Login.URL {"url":"https://auth.test/start","provider":"discord","nonce":"n","resume":"${resume}"}`;

// Answers the page's next connection, and has the game ask how the player signs in.
async function nextConnection(dialed: WebSocketRoute[], count: number) {
    await expect.poll(() => dialed.length).toBe(count);
    const game = gameSpeaks(dialed[count - 1]);
    await expect.poll(() => game.received.some(text => text.startsWith('Core.Supports'))).toBe(true);
    game.send(ASK);
    await expect.poll(() => signIns(game.received)).toHaveLength(1);
    return game;
}

// A sign-in at Discord whose page the player has yet to finish.
async function waitingAtProvider(page: Page) {
    // No tab opens, as when a phone's browser blocks it.
    await page.addInitScript(() => Object.defineProperty(navigator, 'userActivation', { value: { isActive: false } }));
    const { dialed, errors } = await fakeGame(page);
    await page.getByRole('button', { name: 'Discord' }).click();
    const game = await nextConnection(dialed, 1);
    game.send(link('n.first'));
    await expect(page.getByRole('link', { name: 'Open the sign-in page' })).toBeVisible();
    return { dialed, errors, game };
}

// What a browser does when the player goes to another tab or app, and back.
const show = (page: Page, state: 'hidden' | 'visible') => page.evaluate(value => {
    Object.defineProperty(document, 'visibilityState', { value, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
}, state);

// Longer than the client waits to connect again after a connection that didn't last.
const RETRY = 6000;

const kept = (page: Page) => page.evaluate(() => sessionStorage.getItem('waiting-sign-in'));

test('a sign-in goes on by itself after a phone drops the connection', async ({ page }) => {
    const { dialed, errors } = await waitingAtProvider(page);
    await show(page, 'hidden');
    await dialed[0].close();
    // A hidden page would only lose the next connection too.
    await expect(page.getByRole('button', { name: 'Back to sign-in' })).toBeAttached();
    await page.waitForTimeout(RETRY);
    expect(dialed).toHaveLength(1);
    await show(page, 'visible');
    const game = await nextConnection(dialed, 2);
    expect(signIns(game.received)[0]).toMatchObject({ account: '', provider: 'discord', resume: 'n.first' });
    const until = async () => JSON.parse(await kept(page) ?? '{}').until;
    const firstUntil = await until();
    // The player isn't done, so the game sends the link again, with a new code.
    game.send(link('n.second'));
    await expect.poll(() => kept(page)).toContain('n.second');
    expect(await until()).toBe(firstUntil);
    game.send('Char.Login.Result {"success":"true"}');
    await expect.poll(() => kept(page)).toBeNull();
    expect(errors).toEqual([]);
});

test('a connection that died without a word is replaced when the player returns', async ({ page }) => {
    const { dialed } = await waitingAtProvider(page);
    await show(page, 'hidden');
    await show(page, 'visible');
    const game = await nextConnection(dialed, 2);
    expect(signIns(game.received)[0]).toMatchObject({ provider: 'discord', resume: 'n.first' });
});

test('a connection that still answers is kept when the player returns', async ({ page }) => {
    const { dialed, game } = await waitingAtProvider(page);
    await show(page, 'hidden');
    await show(page, 'visible');
    await expect.poll(() => game.received.some(text => text.startsWith('Core.Ping'))).toBe(true);
    game.send('Core.Ping ""');
    await page.waitForTimeout(5000);
    expect(dialed).toHaveLength(1);
});

test('a sign-in goes on after the phone has unloaded the page', async ({ page }) => {
    const { dialed } = await waitingAtProvider(page);
    await page.reload();
    const game = await nextConnection(dialed, 2);
    expect(signIns(game.received)[0]).toMatchObject({ provider: 'discord', resume: 'n.first' });
});

test('a sign-in the player or the game ended does not go on', async ({ page }) => {
    const { dialed, game } = await waitingAtProvider(page);
    const input = page.getByPlaceholder('Enter command…').first();
    await page.getByLabel('Close', { exact: true }).click();
    await input.fill('back');
    await input.press('Enter');
    expect(await kept(page)).toBeNull();
    for (const ending of ['Char.Login.Result {"success":"false","message":"Too late."}', 'Core.Goodbye "Login timed out"']) {
        game.send(link('n.again'));
        await expect.poll(() => kept(page)).toContain('n.again');
        game.send(ending);
        await expect.poll(() => kept(page)).toBeNull();
    }
    await dialed[0].close();
    await page.waitForTimeout(RETRY);
    expect(dialed).toHaveLength(1);
});

test('a drop while the player looks on is followed by a new connection', async ({ page }) => {
    const { dialed } = await waitingAtProvider(page);
    await dialed[0].close();
    const game = await nextConnection(dialed, 2);
    expect(signIns(game.received)[0]).toMatchObject({ provider: 'discord', resume: 'n.first' });
    // Until the game answers, the code may still be needed: this connection can drop too.
    await dialed[1].close();
    await nextConnection(dialed, 3);
});

test('a connection the player ends stays ended', async ({ page }) => {
    const { dialed } = await waitingAtProvider(page);
    await page.getByLabel('Close', { exact: true }).click();
    await page.getByRole('button', { name: 'Disconnect' }).click();
    await expect(page.getByRole('button', { name: 'Back to sign-in' })).toBeVisible();
    await page.waitForTimeout(RETRY);
    expect(dialed).toHaveLength(1);
    expect(await kept(page)).toBeNull();
});

test('a player who only glances at the game keeps the code for later', async ({ page }) => {
    const { dialed } = await waitingAtProvider(page);
    await show(page, 'hidden');
    await show(page, 'visible');
    await show(page, 'hidden');
    await page.waitForTimeout(5000);
    expect(dialed).toHaveLength(1);
    expect(await kept(page)).toContain('n.first');
});

test('the tab opened for the provider gets no copy of the code', async ({ page, context }) => {
    await context.route('https://auth.test/**', route => route.fulfill({ body: 'the provider' }));
    const { game } = await pressProvider(page, 'Discord');
    await page.getByPlaceholder('Enter command…').first().click();
    const opened = context.waitForEvent('page');
    game.send(link('n.first'));
    const tab = await opened;
    await expect.poll(() => kept(page)).toContain('n.first');
    // From the provider's page, the player opens the client in the same tab.
    await tab.waitForURL('https://auth.test/start');
    await tab.goto(new URL('/', page.url()).href);
    expect(await kept(tab)).toBeNull();
});

test('going back to the sign-in page drops the waiting sign-in', async ({ page }) => {
    const { dialed } = await waitingAtProvider(page);
    await show(page, 'hidden');
    await dialed[0].close();
    await page.getByRole('button', { name: 'Back to sign-in' }).click();
    await expect(page.getByRole('button', { name: 'Discord' })).toBeVisible();
    expect(await kept(page)).toBeNull();
    expect(dialed).toHaveLength(1);
});

test('another way to sign in replaces the waiting sign-in', async ({ page }) => {
    const { dialed } = await fakeGame(page);
    await page.evaluate(() => sessionStorage.setItem('waiting-sign-in',
        JSON.stringify({ provider: 'discord', resume: 'n.first', until: Date.now() + 60000 })));
    await page.getByRole('button', { name: 'Steam' }).click();
    const game = await nextConnection(dialed, 1);
    expect(signIns(game.received)[0].provider).toBe('steam');
    expect(signIns(game.received)[0].resume).toBeUndefined();
});

test('a waiting sign-in that is too old is forgotten', async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('waiting-sign-in',
        JSON.stringify({ provider: 'discord', resume: 'n.old', until: Date.now() - 1 })));
    const { dialed } = await fakeGame(page);
    await expect(page.getByRole('button', { name: 'Discord' })).toBeVisible();
    await page.waitForTimeout(500);
    expect(dialed).toHaveLength(0);
    expect(await kept(page)).toBeNull();
});
