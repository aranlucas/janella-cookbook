import { test, expect, type APIRequestContext, type Page } from "@playwright/test";
import { z } from "zod";
import { MEMBER, OTHER_MEMBER, RENAMED_MEMBER } from "./support/member";
import { shareRecipe } from "./support/share-recipe";

const sessionSchema = z.object({
  user: z.object({ id: z.string(), name: z.string(), email: z.string() }),
  session: z.object({ token: z.string() }),
});

async function readSession(request: APIRequestContext) {
  return sessionSchema.parse(await (await request.get("/api/auth/get-session")).json());
}

/** The page as HTML and as the data a link loads, which are cached separately. */
async function readPage(request: APIRequestContext, path: string) {
  const [html, data] = await Promise.all([
    request.get(path),
    request.get(path, { headers: { RSC: "1" } }),
  ]);

  expect(data.headers()["content-type"]).toContain("text/x-component");

  return `${await html.text()}\n${await data.text()}`;
}

// Recording a cook refreshes the cached pages, so the next request renders them again.
async function refreshCachedPages(page: Page, path: string, count: number) {
  await page.goto(path);
  await page.getByRole("button", { name: /I Made This/ }).click();
  await expect(page.getByRole("button", { name: `I Made This ${count}` })).toBeVisible();
}

test("cached pages hold nothing about the member who loaded them first @isolated", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const author = await browser.newContext({ storageState: MEMBER.state });
  const other = await browser.newContext({ storageState: OTHER_MEMBER.state });
  const visitor = await browser.newContext();
  const authorPage = await author.newPage();
  const path = await shareRecipe(authorPage, `Cached ${Date.now()}`);
  const authorSession = await readSession(author.request);
  const otherSession = await readSession(other.request);

  // The author may edit this recipe and has favorited it. Neither may reach the shared copy.
  await authorPage.getByRole("button", { name: "Favorite", exact: true }).click();
  await expect(authorPage.getByRole("button", { name: "Favorited", exact: true })).toBeVisible();
  await refreshCachedPages(authorPage, path, 1);
  const authorCopy = await readPage(author.request, path);
  expect(authorCopy).toContain("Toast gently.");

  for (const secret of [
    authorSession.user.email,
    authorSession.session.token,
    "Edit recipe",
    "Delete recipe",
    "Favorited",
  ]) {
    expect(authorCopy).not.toContain(secret);
  }

  // The other member shared nothing, so not even a byline may name them.
  const otherPage = await other.newPage();
  await otherPage.goto(path);
  await otherPage.getByRole("button", { name: "Favorite", exact: true }).click();
  await expect(otherPage.getByRole("button", { name: "Favorited", exact: true })).toBeVisible();
  await refreshCachedPages(otherPage, path, 2);

  // Renaming a cook in another test refreshes every recipe page, which can land between these requests
  // and drop the stored copy. Then the member loads it again. Every copy seen is checked below.
  const copies: string[] = [];
  await expect(async () => {
    copies.push(await readPage(other.request, path), await readPage(other.request, "/"));
    // A visitor is served that stored copy.
    const stored = await visitor.request.get(path);
    copies.push(await stored.text());
    expect(stored.headers()["x-nextjs-cache"]).toBe("HIT");
  }).toPass({ timeout: 20_000 });

  for (const copy of copies) {
    for (const secret of [...Object.values(otherSession.user), otherSession.session.token]) {
      expect(copy).not.toContain(secret);
    }
  }

  // Members still get their own controls.
  await authorPage.goto(path);
  await expect(authorPage.getByRole("button", { name: "Edit recipe" })).toBeVisible();
  await expect(authorPage.getByRole("button", { name: "Favorited", exact: true })).toBeVisible();

  await Promise.all([author.close(), other.close(), visitor.close()]);
});

test("new, edited and deleted recipes show at once on cached pages @isolated", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const author = await browser.newContext({ storageState: MEMBER.state });
  // Without scripts, only what the server sent is visible.
  const visitor = await browser.newContext({ javaScriptEnabled: false });
  const page = await author.newPage();
  const visitorPage = await visitor.newPage();
  // The home page streams its list in, which takes a script to reveal, so read what was sent.
  const readHome = async () => (await visitor.request.get("/")).text();
  const id = Date.now();
  const title = `Fresh ${id}`;
  const path = `/recipe/fresh-${id}`;

  // Store "not found" for this address and a home list without the recipe.
  expect((await visitorPage.goto(path))?.status()).toBe(404);
  expect(await readHome()).not.toContain(title);

  expect(await shareRecipe(page, title)).toBe(path);
  expect((await visitorPage.goto(path))?.status()).toBe(200);
  await expect(visitorPage.getByText("Toast gently.", { exact: true })).toBeVisible();
  expect(await readHome()).toContain(title);

  const editedTitle = `Edited ${id}`;
  await page.getByRole("button", { name: "Edit recipe" }).click();
  await page.getByLabel("Recipe Title").fill(editedTitle);
  await page.getByLabel("Step 1 text").fill("Toast until fragrant.");
  await page.getByRole("button", { name: "Update Recipe" }).click();
  await expect(page.getByRole("heading", { name: editedTitle, exact: true })).toBeVisible({
    timeout: 20_000,
  });
  const editedPath = new URL(page.url()).pathname;

  await visitorPage.goto(editedPath);
  await expect(visitorPage.getByText("Toast until fragrant.", { exact: true })).toBeVisible();
  expect((await visitorPage.goto(path))?.status()).toBe(404);
  const editedHome = await readHome();
  expect(editedHome).toContain(editedTitle);
  expect(editedHome).not.toContain(title);

  await page.getByRole("button", { name: "Delete recipe" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete Recipe" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: editedTitle, exact: true })).toHaveCount(0);
  expect((await visitorPage.goto(editedPath))?.status()).toBe(404);
  expect(await readHome()).not.toContain(editedTitle);

  await Promise.all([author.close(), visitor.close()]);
});

test("a cook's new name replaces the byline on cached pages @isolated", async ({ browser }) => {
  const cook = await browser.newContext({ storageState: RENAMED_MEMBER.state });
  const visitor = await browser.newContext({ javaScriptEnabled: false });
  const page = await cook.newPage();
  const visitorPage = await visitor.newPage();
  const path = await shareRecipe(page, `Byline ${Date.now()}`);

  await visitorPage.goto(path);
  await expect(visitorPage.getByRole("link", { name: RENAMED_MEMBER.name })).toBeVisible();

  await page.goto("/account");
  await page.getByLabel("Name", { exact: true }).fill("After Rename");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByText("Name saved")).toBeVisible();

  await visitorPage.goto(path);
  await expect(visitorPage.getByRole("link", { name: "After Rename" })).toBeVisible();

  await Promise.all([cook.close(), visitor.close()]);
});
