import type { Settings } from "@klats/shared/generated/testfmt.ts";
import type { Page } from "@playwright/test";
import {
  CLASS,
  doc,
  expect,
  joinAs,
  m,
  pick,
  png,
  question,
  questionOf,
  settledBox,
  type TestQuestion,
  test,
} from "./fixtures";

const NAME = CLASS[2];
const WHY_BITS = "Байт складається з восьми бітів.";
const WHY_BROWSER = "Браузер показує сторінки інтернету.";

/** A copy of `q` with the rich document `content` as its explanation. */
const explained = (q: TestQuestion, content: object): TestQuestion => ({
  ...q,
  explanation: content,
});

const BITS = explained(
  question("q1", "Скільки біт в одному байті?", ["4", "*8", "16"]),
  doc(WHY_BITS),
);
const BROWSER = explained(
  question("q2", "Яка з цих програм є браузером?", ["*Firefox", "Excel"]),
  doc(WHY_BROWSER),
);
const REVEAL: { settings: Partial<Settings> } = {
  settings: { reveal: "explanations" },
};

/** The explanation of question `number` on the finish screen. */
const entry = (page: Page, number: number) =>
  page
    .getByRole("listitem")
    .filter({ hasText: m.finish_question({ number }) })
    .first();
const later = (page: Page) =>
  page.locator(".k-finish-note", { hasText: m.finish_later() });

/** Answers BITS and BROWSER, both wrongly unless `right`, and finishes. */
async function writeBoth(page: Page, right = false) {
  await pick(page, BITS, right ? "8" : "4");
  await page.getByRole("button", { name: m.test_next() }).click();
  await pick(page, BROWSER, "Excel");
  await finish(page);
}

async function finish(page: Page) {
  await page.getByRole("button", { name: m.test_finish() }).click();
  await page.getByRole("button", { name: m.review_finish() }).click();
}

test("explanations wait for the end", async ({ klats }) => {
  const { code } = await klats.start([BITS, BROWSER], REVEAL);
  const page = await klats.computer();
  await joinAs(page, klats, code, NAME);
  const finished = page.waitForResponse((r) => r.url().endsWith("/api/finish"));
  await writeBoth(page, true);

  expect(await (await finished).text()).not.toContain(WHY_BITS);
  await expect(
    page.getByRole("img", { name: m.finish_grade({ grade: 6 }) }),
  ).toBeVisible();
  await expect(
    page.getByText(m.finish_wrong({ list: "2" }), { exact: true }),
  ).toBeVisible();
  await expect(later(page)).toBeVisible();
  await expect(page.getByText(WHY_BITS)).toBeHidden();

  await klats.end();
  await expect(entry(page, 1)).toContainText(WHY_BITS);
  await expect(entry(page, 2)).toContainText(WHY_BROWSER);
  await expect(later(page)).toBeHidden();
  await expect(
    page.getByText(m.finish_wrong({ list: "2" }), { exact: true }),
  ).toBeVisible();

  await page.reload();
  await expect(entry(page, 1)).toContainText(WHY_BITS);
});

test("explanations arrive with the event stream blocked", async ({ klats }) => {
  const { code } = await klats.start([BITS, BROWSER], REVEAL);
  const page = await klats.computer();
  await page.route("**/api/events*", (route) => route.abort());
  await joinAs(page, klats, code, NAME);
  await writeBoth(page);
  await expect(later(page)).toBeVisible();

  await klats.end();
  await expect(entry(page, 1)).toContainText(WHY_BITS, { timeout: 20_000 });
});

test("explanations at the student's finish", async ({ klats }) => {
  const { code } = await klats.start([BITS, BROWSER], {
    settings: { reveal: "explanations", explain: "finish" },
  });
  const page = await klats.computer();
  await joinAs(page, klats, code, NAME);
  await writeBoth(page);
  await expect(entry(page, 1)).toContainText(WHY_BITS);
  await expect(later(page)).toBeHidden();
  expect((await klats.live()).sitting.ended).toBe(false);
});

test("each explanation has its question and how it was answered", async ({
  klats,
}) => {
  const open = explained(
    questionOf("open", "q3", "Опишіть погоду"),
    doc("Назвіть вітер і опади."),
  );
  const plain = question("q4", "Скільки байтів у кілобайті?", ["*1024", "8"]);
  const { code } = await klats.start([BITS, BROWSER, open, plain], REVEAL);
  const page = await klats.computer();
  await joinAs(page, klats, code, NAME);
  await pick(page, BITS, "8");
  await page.getByRole("button", { name: m.test_next() }).click();
  await pick(page, BROWSER, "Excel");
  await page.getByRole("button", { name: m.test_next() }).click();
  await page.getByRole("textbox", { name: open.title }).fill("Дощ");
  await page.getByRole("button", { name: m.test_next() }).click();
  await pick(page, plain, "8");
  await finish(page);
  await expect(page.getByText(m.finish_pending()).last()).toBeVisible();
  await klats.end();

  const right = m.finish_right();
  const wrong = m.finish_mark_wrong();
  await expect(entry(page, 1)).toContainText(BITS.title);
  await expect(entry(page, 1).getByText(right, { exact: true })).toBeVisible();
  await expect(entry(page, 2)).toContainText(BROWSER.title);
  await expect(entry(page, 2).getByText(wrong, { exact: true })).toBeVisible();
  await expect(entry(page, 3)).toContainText(open.title);
  await expect(entry(page, 3)).not.toContainText(right);
  await expect(entry(page, 3)).not.toContainText(wrong);
  await expect(page.getByRole("listitem")).toHaveCount(3);
});

test("an explanation's formula and picture show when the test has none", async ({
  klats,
}) => {
  const src = await klats.upload(png(80, 60));
  const { code } = await klats.start(
    [
      explained(BITS, {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "math", attrs: { latex: "2^3" } }],
          },
          { type: "image", attrs: { src, w: 80, h: 60 } },
        ],
      }),
    ],
    REVEAL,
  );
  const page = await klats.computer();
  await joinAs(page, klats, code, NAME);
  await pick(page, BITS, "8");
  await finish(page);
  await expect(later(page)).toBeVisible();
  await klats.end();

  await expect(page.locator(".k-finish .katex")).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator(".k-finish img")
        .evaluate((i: HTMLImageElement) => i.naturalWidth),
    )
    .toBe(80);
});

test("other settings show no explanations", async ({ klats }) => {
  const { code } = await klats.start([BITS, BROWSER], {
    settings: { reveal: "mistakes" },
  });
  const page = await klats.computer();
  await joinAs(page, klats, code, NAME);
  await writeBoth(page);
  const mistakes = page.getByText(m.finish_wrong({ list: "1, 2" }), {
    exact: true,
  });
  await expect(mistakes).toBeVisible();
  await expect(later(page)).toBeHidden();

  await klats.end();
  await page.reload();
  await expect(mistakes).toBeVisible();
  await expect(page.getByText(WHY_BITS)).toBeHidden();
});

for (const [size, open] of [
  ["a computer", "computer"],
  ["a phone", "phone"],
] as const) {
  test(`a grade of 100% fits its ring on ${size}`, async ({ klats }) => {
    const scale = {
      kind: "percent",
      thresholds: [16, 25, 33, 41, 50, 58, 66, 75, 83, 91, 100],
      pass: 50,
    };
    const { code } = await klats.start([BITS], {
      settings: { ...REVEAL.settings, scale },
    });
    const page = await klats[open]();
    await joinAs(page, klats, code, NAME);
    await pick(page, BITS, "8");
    await finish(page);
    const fits = async () => {
      const ring = page.getByRole("img", {
        name: m.finish_grade({ grade: "100%" }),
      });
      await expect(ring.getByText("100%")).toBeVisible();
      const [outer, text] = [
        await settledBox(ring),
        await settledBox(ring.getByText("100%")),
      ];
      // The hole is 0.75 of the ring.
      expect(text.width).toBeLessThan(outer.width * 0.75);
    };
    await expect(later(page)).toBeVisible();
    await fits();
    await klats.end();
    await expect(entry(page, 1)).toBeVisible();
    await fits();
  });
}

for (const [size, open] of [
  ["a computer", "computer"],
  ["a phone", "phone"],
] as const) {
  test(`a long list scrolls on ${size}`, async ({ klats }) => {
    const many = Array.from({ length: 12 }, (_, i) =>
      explained(
        question(`q${i}`, `Скільки буде ${i} + 1?`, [`*${i + 1}`, "0,5"]),
        doc(`До ${i} додаємо одиницю, тому відповідь ${i + 1}.`),
      ),
    );
    const { code } = await klats.start(many, REVEAL);
    const page = await klats[open]();
    await joinAs(page, klats, code, NAME);
    await klats.end();

    await expect(entry(page, 1)).toBeVisible();
    const ring = page.getByRole("img", { name: m.finish_grade({ grade: 1 }) });
    await expect(ring).toBeInViewport({ ratio: 1 });
    await expect(entry(page, 12)).not.toBeInViewport();
    await entry(page, 1).hover();
    // Firefox scrolls at most a page at each turn of the wheel.
    await expect(async () => {
      await page.mouse.wheel(0, 2000);
      await expect(entry(page, 12)).toBeInViewport({ ratio: 1, timeout: 1000 });
    }).toPass({ timeout: 20_000 });
    if (open === "computer") await expect(ring).toBeInViewport({ ratio: 1 });
  });
}
