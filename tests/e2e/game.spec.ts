import { expect, test } from "@playwright/test";

test.describe("Splatterhouse 3D — Chromium E2E", () => {
  test("carrega a tela inicial e abre o visualizador GLB sem erros", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/");
    await expect(page.getByAltText("SPLATTERHOUSE")).toBeVisible();
    await expect(page.getByText("Ele foi ao inferno por amor")).toBeVisible();

    await page.getByRole("button", { name: "View GLB 3D" }).click();
    await expect(page.getByRole("heading", { name: "Modelos 3D GLB / DRACO" })).toBeVisible();

    for (const modelLabel of ["Chefe 04", "Monstro 10"]) {
      await page.locator(".glb-viewer-model-btn", { hasText: modelLabel }).click();
      await expect(page.locator(".glb-viewer-error-banner")).toHaveCount(0);
      await expect(page.locator(".glb-viewer-stats-grid")).toBeVisible({ timeout: 30_000 });
      await expect(page.locator(".glb-viewer-anim-btn")).toHaveCount(4);
    }

    await page.locator("button.glb-viewer-close").click();
    expect(pageErrors).toEqual([]);
  });

  test("inicia as fases 01, 07 e 08 no modo Ultra renderizando o canvas 3D", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/");
    await page.locator("#graphics-quality").selectOption("ultra");

    const stages = [
      { label: "Exterior da mansão", hud: "01/11" },
      { label: "Guardião da caverna", hud: "07/11" },
      { label: "Laboratório abandonado", hud: "08/11" },
    ];

    for (const stage of stages) {
      await page.locator(".direct-stage-card", { hasText: stage.label }).click();
      await expect(page.getByRole("status")).toContainText("Carregando fase...", { timeout: 5_000 });
      await expect(page.locator(".hud")).toContainText(stage.hud, { timeout: 30_000 });
      await expect(page.locator(".game-frame canvas")).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText("ERRO AO CARREGAR A FASE")).toHaveCount(0);
      await page.getByRole("button", { name: "Menu inicial" }).click();
      await expect(page.getByAltText("SPLATTERHOUSE")).toBeVisible();
    }

    expect(pageErrors).toEqual([]);
  });
});
