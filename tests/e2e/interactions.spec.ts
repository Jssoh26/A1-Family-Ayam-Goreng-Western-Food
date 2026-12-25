import { expect, test, type Locator, type Page } from "@playwright/test";
import { testDb, uniq } from "./helpers";

/**
 * Small interactions: things that lean towards the mouse (dish cards, main buttons, the lamp over Our Journey), the outline shown while a
 * page is on its way, and the help beside the fields of the contact form.
 */
const DESKTOP = { width: 1280, height: 900 };
/** The numbers of an element's computed 3D transform; an element that lies flat gives zeros. In a 4×4 matrix, [2] and [6] say how far its right and bottom side sink. */
const sink = (el: Locator) => el.evaluate((e) => { const m = getComputedStyle(e).transform.match(/^matrix3d\((.+)\)$/)?.[1].split(",").map(Number); return { right: -(m?.[2] ?? 0), bottom: -(m?.[6] ?? 0) }; });
/** Brings an element to the middle of the screen and says where it is once it stands still: right after a page has arrived it may still be on its way in. */
async function box(el: Locator) {
  await el.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
  // Its own entrance first: while that is still waiting its turn (on a busy computer) the element stands still too, only 24px too low.
  await el.evaluate(async (e) => {
    const ends = (a: Animation) => a.effect?.getComputedTiming().endTime !== Infinity;
    for (let up: Element | null = e; up; up = up.parentElement) await Promise.all(up.getAnimations().filter(ends).map((a) => a.finished.catch(() => {})));
  });
  let last = "", now = await el.boundingBox();
  for (let i = 0; i < 40 && JSON.stringify(now) !== last; i++) {
    last = JSON.stringify(now);
    await el.page().waitForTimeout(150);
    now = await el.boundingBox();
  }
  return now!;
}

test.describe("leaning towards the mouse", () => {
  test.use({ viewport: DESKTOP });
  test.beforeEach(async ({ context }) => { await context.addInitScript(() => localStorage.setItem("a1_analytics_consent", "denied")); });

  test("a dish card turns its face towards the pointer, gently, and lies flat again when it leaves", async ({ page }) => {
    await page.goto("/menu");
    const card = page.locator("main .card-lift").first();
    const b = await box(card);
    await page.mouse.move(b.x + b.width - 20, b.y + b.height - 20, { steps: 5 });
    await expect.poll(async () => { const s = await sink(card); return s.right > 0.05 && s.bottom > 0.05; }).toBe(true);
    await page.mouse.move(b.x + 20, b.y + 20, { steps: 5 });
    await expect.poll(async () => { const s = await sink(card); return s.right < -0.05 && s.bottom < -0.05; }).toBe(true);
    const s = await sink(card);
    expect(Math.max(Math.abs(s.right), Math.abs(s.bottom)), "never more than about five degrees").toBeLessThan(Math.sin((5.5 * Math.PI) / 180));
    await page.mouse.move(b.x + 20, b.y - 60, { steps: 3 });
    await expect(card).toHaveCSS("transform", "none");
  });

  test("a pointer resting on the very edge of a card does not make it flicker", async ({ page }) => {
    await page.goto("/menu");
    const card = page.locator("main .card-lift").first();
    const cell = await box(page.locator("main .card-cell").first()); // the cell, not the card: the card moves
    for (const [x, y, where] of [[cell.x + cell.width / 2, cell.y + cell.height - 1, "bottom"], [cell.x + cell.width - 1, cell.y + cell.height / 2, "right"]] as const) {
      await page.mouse.move(x, y - 40, { steps: 2 });
      await page.mouse.move(x, y, { steps: 3 });
      await page.waitForTimeout(700); // it has settled
      const moved = await card.evaluate((e) => new Promise<number>((done) => { let n = 0; e.addEventListener("transitionrun", (t) => { if ((t as TransitionEvent).propertyName === "transform") n++; }); setTimeout(() => done(n), 700); }));
      expect(moved, `resting on the ${where} edge`).toBe(0);
    }
  });

  test("a main button leans towards the pointer, settles back, and still goes where it says", async ({ page }) => {
    await page.goto("/");
    const cta = page.locator(".hero-cta").first();
    const lean = () => cta.evaluate((e) => { const [x, y = "0"] = getComputedStyle(e).translate.replace("none", "0 0").split(" "); return { x: parseFloat(x), y: parseFloat(y) }; });
    const b = await box(cta);
    await page.mouse.move(b.x + b.width - 14, b.y + b.height - 12, { steps: 5 }); // inside the rounded corner
    await expect.poll(async () => { const l = await lean(); return l.x > 5 && l.y > 2; }).toBe(true);
    const l = await lean();
    expect(Math.max(l.x, l.y)).toBeLessThanOrEqual(10);
    await page.mouse.move(b.x + b.width + 200, b.y - 120, { steps: 3 });
    await expect.poll(async () => { const q = await lean(); return Math.abs(q.x) + Math.abs(q.y); }).toBe(0);
    await page.mouse.move(b.x + 10, b.y + b.height / 2, { steps: 4 });
    await page.mouse.down();
    await page.mouse.up();
    await expect(page).toHaveURL(/\/menu$/);
  });

  test("a warm lamp travels with the pointer over Our Journey, behind the text, also while the page scrolls", async ({ page }) => {
    await page.goto("/");
    const band = page.locator("#journey");
    await expect(band).toBeVisible();
    await band.evaluate((e) => window.scrollTo({ top: e.getBoundingClientRect().top + window.scrollY, behavior: "instant" }));
    await page.mouse.move(400, 300);
    await page.mouse.move(760, 460, { steps: 6 });
    await expect(band.locator(".lamp")).toHaveCSS("opacity", "1");
    /** How far the middle of the light is from the pointer. */
    const off = () => band.locator(".lamp-light").evaluate((e) => { const r = e.getBoundingClientRect(); return Math.round(Math.hypot(r.left + r.width / 2 - 760, r.top + r.height / 2 - 460)); });
    await expect.poll(off).toBeLessThanOrEqual(2);
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(500);
    await expect.poll(off).toBeLessThanOrEqual(2);
    expect(await page.evaluate(() => document.elementFromPoint(760, 460)?.closest(".lamp") ?? null), "it never takes the pointer").toBeNull();
    await page.mouse.move(640, 30, { steps: 3 }); // the header is not part of the band
    await expect(band.locator(".lamp")).toHaveCSS("opacity", "0");
  });

  test("with motion off nothing leans and there is no lamp", async ({ page, context }) => {
    await context.addInitScript(() => localStorage.setItem("a1_motion", "off"));
    await page.goto("/menu");
    const card = page.locator("main .card-lift").first(), b = await box(card);
    await page.mouse.move(b.x + 20, b.y + 20, { steps: 4 });
    await page.waitForTimeout(300);
    expect(await card.evaluate((e) => e.matches(":hover"))).toBe(true);
    await expect(card).toHaveCSS("transform", "none");
    await page.goto("/");
    const cta = page.locator(".hero-cta").first(), c = await box(cta);
    await page.mouse.move(c.x + 14, c.y + 14, { steps: 4 });
    await page.waitForTimeout(300);
    expect(await cta.evaluate((e) => e.matches(":hover"))).toBe(true);
    await expect(cta).toHaveCSS("translate", "none");
    await expect(page.locator(".lamp")).toHaveCSS("display", "none");
  });
});

test.describe("on a touch screen", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("there is no lamp, and nothing leans", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".lamp")).toHaveCSS("display", "none");
    const cta = page.locator(".hero-cta").first();
    await cta.dispatchEvent("pointermove", { pointerType: "touch", clientX: 40, clientY: 600 });
    await expect(cta).toHaveCSS("translate", "none");
  });
});

test.describe("while a page is on its way", () => {
  test.use({ viewport: DESKTOP });
  /** Makes every page asked for from now on take a while. */
  const slow = (page: Page, ms: number) => page.route((u) => u.searchParams.has("_rsc"), async (r) => { await new Promise((ok) => setTimeout(ok, ms)); await r.continue().catch(() => {}); });

  for (const [from, link, name, dark, title] of [
    ["/menu", "main .card-lift", "a dish, from the menu", false, "main article h1"],
    ["/", 'header nav a[href="/our-story"]', "Our Story", true, "main h1"],
    ["/contact", 'header a[href="/"]', "the home page, by the logo", true, "#hero-title"],
  ] as const) {
    test(`its outline is there at once: ${name}`, async ({ page }) => {
      await page.goto(from);
      await page.locator(link).first().waitFor();
      await page.waitForTimeout(800); // the links on screen have been fetched ahead, as for any visitor who looks before pressing
      await slow(page, 2500);
      await page.locator(link).first().click();
      const outline = page.getByRole("status", { name: "Loading" });
      await expect(outline).toBeVisible({ timeout: 1200 });
      const colour = await outline.evaluate((e) => getComputedStyle(e.firstElementChild!.firstElementChild!).backgroundColor);
      if (dark) expect(colour, "a dark page does not flash white first").toBe("rgb(29, 26, 22)");
      await expect(page.locator(title)).toBeVisible();
      await expect(outline).toHaveCount(0);
    });
  }
});

test.describe("contact form", () => {
  test.use({ viewport: DESKTOP });
  const field = (page: Page, name: string) => page.locator(`#c-${name}`);
  const consent = (page: Page) => page.locator('input[name="consent"]');
  const send = (page: Page) => page.locator('main form button[type="submit"]');
  /** Fills in everything a sendable message needs. */
  const fillIn = async (page: Page, message: string) => {
    await field(page, "name").fill("Test Visitor");
    await field(page, "email").fill("visitor@example.test");
    await field(page, "message").fill(message);
    await consent(page).check();
  };
  /** The form accepts five messages an hour from one address; the tests must not use up each other's. */
  const forgetLimits = async () => { const sql = testDb(); try { await sql`delete from app.rate_limits where key like 'enquiry:%'`; } finally { await sql.end(); } };

  test("points at what needs another look beside the field, and lets go as soon as it is right", async ({ page }) => {
    const sent: string[] = [];
    page.on("request", (r) => { if (r.method() === "POST" && new URL(r.url()).pathname === "/contact") sent.push(r.url()); });
    await page.goto("/contact");
    await field(page, "name").fill("Test Visitor");
    await field(page, "email").fill("visitor@example");
    await send(page).click();
    await expect(field(page, "email"), "the first one to look at has the focus").toBeFocused();
    for (const [name, words] of [["email", "full email address"], ["message", "at least 10 characters"]] as const) {
      await expect(field(page, name)).toHaveAttribute("aria-invalid", "true");
      await expect(field(page, name)).toHaveAccessibleDescription(new RegExp(words));
    }
    await expect(consent(page)).toHaveAccessibleDescription(/tick this box/);
    await expect(consent(page), "consent is never ticked for the visitor").not.toBeChecked();
    expect(sent, "nothing was sent").toEqual([]);

    await field(page, "email").pressSequentially(".test");
    await expect(field(page, "email")).not.toHaveAttribute("aria-invalid", "true");
    await field(page, "message").fill("Do you use egg in the batter?");
    await consent(page).check();
    await expect(page.locator('main form [aria-invalid="true"]')).toHaveCount(0);
  });

  test("does not complain while someone is typing, or about a field they only passed", async ({ page }) => {
    await page.goto("/contact");
    await field(page, "name").focus();
    for (let i = 0; i < 4; i++) await page.keyboard.press("Tab");
    await page.waitForTimeout(400);
    await field(page, "email").pressSequentially("visi");
    await page.waitForTimeout(400);
    await expect(page.locator('main form [aria-invalid="true"]')).toHaveCount(0);
    await field(page, "message").focus(); // left, with half an address in it
    await expect(field(page, "email")).toHaveAttribute("aria-invalid", "true");
  });

  test("a slow press on Send right after a wrong field is not lost", async ({ page }) => {
    await page.goto("/contact");
    await field(page, "name").fill("Test Visitor");
    await field(page, "message").fill("Hi");
    const b = await box(send(page));
    await page.mouse.move(b.x + b.width / 2, b.y + b.height - 6);
    await page.mouse.down();
    await page.waitForTimeout(600);
    await page.mouse.up();
    await expect(field(page, "email")).toBeFocused();
    await expect(field(page, "message")).toHaveAttribute("aria-invalid", "true");
  });

  test("groups a Singapore number while it is typed, and never fights a correction", async ({ page }) => {
    await page.goto("/contact");
    const phone = field(page, "phone");
    await phone.pressSequentially("+6591234567");
    await expect(phone).toHaveValue("+65 9123 4567");
    for (let i = 0; i < 5; i++) await page.keyboard.press("Backspace");
    await expect(phone).toHaveValue("+65 9123");
    await phone.fill("");
    await phone.pressSequentially("+442079460958");
    await expect(phone).toHaveValue("+442079460958");
  });

  test("a message arrives, with the moment consent was given, and the answer takes the focus", async ({ page }) => {
    await forgetLimits();
    const message = `Browser test ${uniq()}: do you use egg in the batter?`;
    await page.goto("/contact");
    await fillIn(page, message);
    await field(page, "phone").pressSequentially("91234567");
    await page.waitForTimeout(3200); // faster than that counts as a machine
    await send(page).click();
    await expect(page.getByText("We’ve received your message")).toBeVisible();
    await expect(page.locator(":focus")).toContainText("We’ve received your message");
    const sql = testDb();
    try {
      const rows = await sql`select name, email, phone, status, consent_at, ip_hash from app.customer_enquiries where message = ${message}`;
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ name: "Test Visitor", email: "visitor@example.test", phone: "9123 4567", status: "new" });
      expect(Math.abs(Date.now() - new Date(rows[0].consent_at).getTime())).toBeLessThan(60_000);
      expect(rows[0].ip_hash === null || /^[0-9a-f]{64}$/.test(rows[0].ip_hash), "the visitor's address is only kept scrambled").toBe(true);
    } finally {
      await sql`delete from app.customer_enquiries where message = ${message}`;
      await sql.end();
    }
  });

  test("the server decides, not the page: it refuses a message sent within a second or without consent", async ({ page }) => {
    await forgetLimits();
    const message = `Browser test ${uniq()}: this one must be refused.`;
    await page.goto("/contact");
    await fillIn(page, message);
    await send(page).click();
    await expect(page.getByRole("alert").filter({ hasText: "Please wait a moment" })).toBeVisible();
    await expect(field(page, "message"), "nothing the visitor wrote is lost").toHaveValue(message);
    await page.waitForTimeout(3000);
    await consent(page).evaluate((e) => { (e as HTMLInputElement).disabled = true; }); // looks ticked to the page's own check, but is not sent
    await send(page).click();
    await expect(page.getByRole("alert").filter({ hasText: "agree to the privacy notice" })).toBeVisible();
    const sql = testDb();
    try {
      expect(await sql`select 1 from app.customer_enquiries where message = ${message}`).toHaveLength(0);
    } finally {
      await sql.end();
    }
  });
});
