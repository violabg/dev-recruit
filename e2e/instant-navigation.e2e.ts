/**
 * The five main pages open at once, both from a link and on a direct load:
 * `instant()` holds back everything the server computes for the request, so
 * what a test sees inside it is what a person sees before the server answers.
 * The tests open pages and nothing else: the database is the configured one.
 */
import { expect, test, type Page } from "@playwright/test";
import { instant } from "@next/playwright";

const main = (page: Page) => page.getByRole("main");
const title = (page: Page) => main(page).getByRole("heading", { level: 1 });
const visible = (page: Page, selector: string) =>
  main(page).locator(selector).filter({ visible: true });

/** The page is complete: its title is there and no placeholder is left */
async function expectComplete(page: Page, name: string | RegExp) {
  await expect(title(page)).toHaveText(name);
  await expect(visible(page, "[data-slot=skeleton]")).toHaveCount(0);
}

/**
 * The answer of the server is still held back. Every page has a part that
 * depends on the viewer, so without placeholders nothing was paused and the
 * test would prove nothing.
 */
const expectPaused = (page: Page) =>
  expect(visible(page, "[data-slot=skeleton]")).not.toHaveCount(0);

const SECTIONS = [
  {
    name: "Le mie azioni",
    path: "/dashboard",
    from: "/dashboard/positions",
    shell: (page: Page) => expect(title(page)).toHaveText("Le mie azioni"),
  },
  {
    name: "Posizioni",
    path: "/dashboard/positions",
    from: "/dashboard",
    shell: async (page: Page) => {
      await expect(title(page)).toHaveText("Posizioni");
      await expect(
        page.getByRole("columnheader", { name: "Responsabile" }),
      ).toBeVisible();
    },
  },
  {
    name: "Candidati",
    path: "/dashboard/candidates",
    from: "/dashboard",
    shell: async (page: Page) => {
      await expect(title(page)).toHaveText("Candidati");
      await expect(
        page.getByRole("link", { name: "Nuovo candidato" }),
      ).toBeVisible();
      await expect(
        page.getByRole("columnheader", { name: "Email" }),
      ).toBeVisible();
    },
  },
];

for (const { name, path, from, shell } of SECTIONS) {
  test.describe(name, () => {
    test("opens at once from the menu", async ({ page }) => {
      await page.goto(from);
      const link = page
        .getByRole("link", { name, exact: true })
        .and(page.locator(`a[href="${path}"]`))
        .first();
      await instant(page, async () => {
        await link.click();
        await page.waitForURL((url) => url.pathname === path);
        await shell(page);
      });
      await expectComplete(page, name);
    });

    test("opens at once on a direct load", async ({ page, baseURL }) => {
      await instant(
        page,
        async () => {
          await page.goto(path);
          await shell(page);
          await expectPaused(page);
        },
        { baseURL },
      );
      await expectComplete(page, name);
    });
  });
}

test.describe("Position", () => {
  /** The first position of the list */
  async function openList(page: Page) {
    await page.goto("/dashboard/positions");
    const link = visible(page, 'td a[href^="/dashboard/positions/"]').first();
    await expect(link).toBeVisible();
    return {
      link,
      name: (await link.innerText()).trim(),
      path: (await link.getAttribute("href"))!,
    };
  }

  test("opens at once, with its title, from the list", async ({ page }) => {
    const { link, name, path } = await openList(page);
    await instant(page, async () => {
      await link.click();
      await page.waitForURL((url) => url.pathname === path);
      await expect(title(page)).toHaveText(name);
    });
    await expectComplete(page, name);
  });

  test("opens at once, with its title, on a direct load", async ({
    page,
    baseURL,
  }) => {
    const { name, path } = await openList(page);
    await instant(
      page,
      async () => {
        await page.goto(path);
        await expect(title(page)).toHaveText(name);
        await expectPaused(page);
      },
      { baseURL },
    );
    await expectComplete(page, name);
  });
});

test.describe("Application", () => {
  /** The first position whose board holds an application, and that link */
  async function openBoard(page: Page) {
    await page.goto("/dashboard/positions");
    const rows = visible(page, 'td a[href^="/dashboard/positions/"]');
    await expect(rows.first()).toBeVisible();
    const positions = await rows.evaluateAll((links) =>
      links.map((link) => link.getAttribute("href")!),
    );

    for (const position of positions) {
      await page.goto(position);
      await expectComplete(page, /\S/);
      const link = visible(page, 'a[href^="/dashboard/applications/"]').first();
      if ((await link.count()) > 0) {
        const href = (await link.getAttribute("href"))!;
        return { link, path: href.split("?")[0]! };
      }
    }
    throw new Error("No open position on the first page has an application");
  }

  /**
   * Who reads an application decides what it shows, the candidate's name
   * included: only the frame of the page comes before the server's answer.
   */
  async function expectFrame(page: Page) {
    await expect(main(page).getByText("Contatti", { exact: true })).toBeVisible();
    await expect(
      main(page).getByText("Informazioni pratiche", { exact: true }),
    ).toBeVisible();
  }

  test("opens at once from the board", async ({ page }) => {
    const { link, path } = await openBoard(page);
    await instant(page, async () => {
      await link.click();
      await page.waitForURL((url) => url.pathname === path);
      await expectFrame(page);
    });
    await expectComplete(page, /\S/);
  });

  test("opens at once on a direct load", async ({ page, baseURL }) => {
    const { path } = await openBoard(page);
    await instant(
      page,
      async () => {
        await page.goto(path);
        await expectFrame(page);
        await expectPaused(page);
      },
      { baseURL },
    );
    await expectComplete(page, /\S/);
  });
});
