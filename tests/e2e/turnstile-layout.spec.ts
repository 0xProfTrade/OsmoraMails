import { expect, test } from "@playwright/test";

// Use a disposable dev instance built with NEXT_PUBLIC_TURNSTILE_SITE_KEY.
// Stub only the external script so this checks layout without solving a challenge.
for (const path of ["/login", "/login?add=1", "/forgot-password"]) {
	test(`Turnstile fits the form across rotation: ${path}`, async ({ page }) => {
		await page.route("https://challenges.cloudflare.com/turnstile/v0/api.js*", route => route.fulfill({
			contentType: "application/javascript",
			body: `window.turnstile = {
				render(container, options) {
					const frame = document.createElement("iframe");
					frame.id = "test-turnstile";
					frame.dataset.size = options.size;
					frame.style.width = options.size === "compact" ? "150px" : "100%";
					frame.style.height = options.size === "compact" ? "140px" : "65px";
					container.append(frame);
					return frame.id;
				},
				remove(id) { document.getElementById(id)?.remove(); }
			};`,
		}));
		await page.goto(path, { waitUntil: "domcontentloaded" });
		const input = page.locator('input[name="turnstileToken"]');
		test.skip(!await input.count(), "Turnstile is disabled in this build");
		const frame = page.locator("#test-turnstile");
		await expect(frame).toBeVisible({ timeout: 30_000 });
		for (const [width, height] of [[320, 568], [844, 390], [394, 849], [1024, 768], [280, 653]]) {
			await page.setViewportSize({ width, height });
			const form = await input.locator("xpath=ancestor::form").boundingBox();
			expect(form).toBeTruthy();
			const compact = form!.width < 300;
			await expect(frame).toHaveAttribute("data-size", compact ? "compact" : "flexible");
			const box = await frame.boundingBox();
			expect(box!.height).toBe(compact ? 140 : 65);
			expect(box!.width).toBeCloseTo(compact ? 150 : form!.width, 0);
			expect(box!.x).toBeGreaterThanOrEqual(form!.x - 1);
			expect(box!.x + box!.width).toBeLessThanOrEqual(form!.x + form!.width + 1);
		}
	});
}
