import { test, expect } from "@playwright/test";
test("art reference opens all eight shot sheets without loading the world", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("request", (r) => {
    if (r.url().includes("/world/")) errors.push(r.url());
  });
  await page.goto("/dev/art-bible");
  await expect(page.locator("article")).toHaveCount(7);
  await expect(page.locator("main")).not.toContainText("FAIL");
  await expect(page.locator("details")).toHaveCount(8);
  for (const d of await page.locator("details").all()) {
    await d.locator("summary").click();
    await expect(d.locator("p")).toContainText("Accept");
  }
  expect(errors).toEqual([]);
});
