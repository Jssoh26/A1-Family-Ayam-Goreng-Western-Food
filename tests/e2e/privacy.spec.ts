// What the Privacy Policy promises, checked in a real browser: nothing is counted without a yes, a no is as easy as a yes and can be
// given at any time, and the browser keeps only what the policy lists.
import { expect, test, type Page } from "@playwright/test";

const ANSWER = "a1_analytics_consent";
const notice = (page: Page) => page.getByRole("dialog", { name: "Analytics consent" });
const control = (page: Page) => page.getByRole("group", { name: "Analytics consent" });
const kept = (page: Page) => page.evaluate(() => ({ local: Object.keys(localStorage).sort(), tab: Object.keys(sessionStorage).sort() }));
/** Every message to our own statistics address, as it leaves the browser. */
function counted(page: Page) {
  const sent: string[] = [];
  page.on("request", (r) => { if (r.url().endsWith("/api/events")) sent.push((r.postDataJSON() as { type: string } | null)?.type ?? "?"); });
  return sent;
}
const go = async (page: Page, label: string) => { await page.locator("#site-footer").getByRole("link", { name: label, exact: true }).click(); };

test("the first question: both answers look the same, and nothing is counted before there is one", async ({ page }) => {
  const sent = counted(page);
  await page.goto("/"); // here it waits for the visitor to scroll on (layout.spec.ts), and nothing is counted meanwhile
  await page.mouse.wheel(0, 600);
  await expect(notice(page)).toBeVisible();
  const looks = await notice(page).getByRole("button").evaluateAll((all) => all.map((e) => {
    const s = getComputedStyle(e);
    return [s.color, s.backgroundColor, s.borderColor, s.borderWidth, s.fontSize, s.fontWeight, s.height, s.boxShadow].join(" | ");
  }));
  expect(looks).toHaveLength(2);
  expect(looks[0]).toBe(looks[1]);
  await page.goto("/menu");
  await page.waitForTimeout(500);
  expect(sent).toEqual([]);
  expect(await kept(page)).toEqual({ local: [], tab: [] });
});

test("a no is respected on every page", async ({ page }) => {
  const sent = counted(page);
  await page.goto("/outlets");
  await notice(page).getByRole("button", { name: "No thanks" }).click();
  await expect(notice(page)).toHaveCount(0);
  for (const label of ["Menu", "Contact us"]) { await go(page, label); await page.waitForTimeout(400); }
  await page.reload();
  await expect(notice(page)).toHaveCount(0);
  expect(sent).toEqual([]);
  expect(await kept(page)).toEqual({ local: [ANSWER], tab: [] });
});

test("a yes can be taken back in the Privacy Policy: counting stops at once and the tab forgets", async ({ page }) => {
  const sent = counted(page);
  await page.goto("/outlets");
  await notice(page).getByRole("button", { name: "Allow anonymous analytics" }).click();
  await expect.poll(() => sent.length).toBeGreaterThan(0);
  await page.evaluate(() => sessionStorage.setItem("a1_open:some-dish", "1")); // noted for real visitors only, not in automated browsers
  expect(await kept(page)).toEqual({ local: [ANSWER], tab: ["a1_open:some-dish", "a1_vid"] });

  await go(page, "Privacy Policy");
  await expect(control(page).getByRole("status")).toHaveText("You allow us to count your visits anonymously.");
  await expect(control(page).getByRole("button", { name: "Allow anonymous analytics" })).toHaveAttribute("aria-pressed", "true");
  await control(page).getByRole("button", { name: "No thanks" }).click();
  await expect(control(page).getByRole("status")).toHaveText("Your visits are not counted.");
  expect(await kept(page)).toEqual({ local: [ANSWER], tab: [] });

  const before = sent.length;
  for (const label of ["Menu", "Privacy Policy"]) { await go(page, label); await page.waitForTimeout(400); }
  expect(sent.length).toBe(before);
  await page.reload();
  await expect(control(page).getByRole("button", { name: "No thanks" })).toHaveAttribute("aria-pressed", "true");
  await expect(notice(page)).toHaveCount(0);
});

test("the control and the notice are one answer, also in another tab", async ({ page, context }) => {
  await page.goto("/privacy");
  await expect(control(page).getByRole("status")).toHaveText("You haven’t chosen yet, so nothing is counted.");
  const other = await context.newPage();
  await other.goto("/outlets");
  await expect(notice(other)).toBeVisible();
  await control(page).getByRole("button", { name: "No thanks" }).click();
  await expect(notice(page)).toHaveCount(0);
  await expect(notice(other)).toHaveCount(0);
});

test("the browser keeps only what the policy lists", async ({ page, context }) => {
  await page.goto("/zh/reviews");
  await page.getByRole("dialog").getByRole("button").first().click();
  await page.locator("#site-footer").getByRole("switch").click(); // Motion & 3D
  await page.locator("#site-footer").getByRole("link", { name: "Bahasa Melayu" }).click();
  await expect(page).toHaveURL(/\/ms\/reviews$/);
  for (const path of ["/ms/menu", "/ms/contact", "/ms/outlets"]) await page.goto(path);
  const { local, tab } = await kept(page);
  const own = (await context.cookies()).filter((c) => c.domain === "localhost").map((c) => c.name);
  expect([...local, ...tab, ...own].sort()).toEqual(["a1_analytics_consent", "a1_locale", "a1_motion", "a1_vid"]);
  await page.goto("/privacy");
  const listed = await page.locator("#cookies dl").innerText();
  for (const name of [...local, ...tab, ...own]) expect(listed).toContain(name);
});

test("with storage blocked the site still works, and counts nothing", async ({ page }) => {
  await page.addInitScript(() => {
    const no = () => { throw new DOMException("blocked", "SecurityError"); };
    Object.defineProperty(window, "localStorage", { get: no });
    Object.defineProperty(window, "sessionStorage", { get: no });
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const sent = counted(page);
  await page.goto("/outlets");
  await notice(page).getByRole("button", { name: "Allow anonymous analytics" }).click();
  await expect(notice(page)).toHaveCount(0);
  await go(page, "Privacy Policy");
  await expect(control(page).getByRole("status")).toHaveText("You haven’t chosen yet, so nothing is counted.");
  await page.locator("#site-footer").getByRole("switch").click();
  await expect(page.locator("html")).toHaveAttribute("data-motion", "off");
  expect(sent).toEqual([]);
  expect(errors).toEqual([]);
});

test.describe("policy pages", () => {
  for (const [name, size, touch] of [["laptop", { width: 1366, height: 768 }, false], ["phone", { width: 390, height: 844 }, true]] as const) {
    test.describe(name, () => {
      test.use({ viewport: size, hasTouch: touch, isMobile: touch });
      test(`${name}: reached from the footer, and every entry of "On this page" leads to its section`, async ({ page }) => {
        await page.addInitScript((k) => localStorage.setItem(k, "denied"), ANSWER);
        await page.goto("/contact");
        for (const [label, title] of [["Terms & Conditions", "Terms & Conditions"], ["Allergens, pricing & notices", "Allergens, pricing & other notices"], ["Privacy Policy", "Privacy Policy"]]) {
          await go(page, label);
          await expect(page.locator("main h1")).toHaveText(title);
        }
        const list = page.getByRole("navigation", { name: "On this page" });
        const links = await list.locator("a").evaluateAll((all) => all.filter((_, i) => i < all.length / 2).map((a) => a.getAttribute("href")!));
        expect(links.length).toBeGreaterThanOrEqual(10);
        for (const href of [links[2], links[links.length - 3], links[0]]) {
          if (touch && !(await list.locator("details").evaluate((d) => (d as HTMLDetailsElement).open))) await list.locator("summary").tap();
          const link = list.locator(`a[href="${href}"]:visible`);
          if (touch) await link.tap(); else await link.click();
          await expect(page).toHaveURL(new RegExp(`${href}$`));
          // Its heading ends up just below the header, never behind it.
          const top = () => page.locator(`${href} h2`).evaluate((e) => e.getBoundingClientRect().top - document.querySelector("header")!.getBoundingClientRect().bottom);
          await expect.poll(async () => { const y = await top(); return y >= 0 && y < 80; }, { timeout: 8000 }).toBe(true);
          if (touch) await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
        }
      });
    });
  }

  test("a shared link to a section lands on it, also from the notices page", async ({ page }) => {
    await page.addInitScript((k) => localStorage.setItem(k, "denied"), ANSWER);
    await page.goto("/privacy#choices");
    await expect(control(page)).toBeInViewport();
    await page.goto("/ms/notices");
    await page.locator("#cookies a").click();
    await expect(page).toHaveURL(/\/ms\/privacy#choices$/);
    await expect(page.getByRole("group", { name: "Persetujuan analitik" })).toBeInViewport();
  });

  test("other languages: the policy stays English and says so; the control speaks the page's language", async ({ page }) => {
    for (const [locale, note, status] of [["zh", "目前只提供英文版本", "你还没有选择"], ["ms", "hanya tersedia dalam bahasa Inggeris", "Anda belum memilih"], ["ta", "ஆங்கிலத்தில் மட்டுமே", "இன்னும் தேர்வு செய்யவில்லை"]]) {
      await page.goto(`/${locale}/privacy`);
      await expect(page.locator("main article")).toContainText(note);
      await expect(page.locator("#collect").locator("xpath=..")).toHaveAttribute("lang", "en-SG");
      const own = page.locator("#choices [role=group]");
      await expect(own).toHaveAttribute("lang", new RegExp(`^${locale}`));
      await expect(own.getByRole("status")).toContainText(status);
    }
  });
});
