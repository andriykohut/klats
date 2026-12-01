import type { Page } from "@playwright/test";
import {
  answers,
  CLASS,
  doc,
  expect,
  joinAs,
  type Klats,
  m,
  pick,
  png,
  question,
  settledBox,
  type TestQuestion,
  test,
  until,
} from "./fixtures";

const HINT = "Степінь двійки.";
const [, , NAME, OTHER] = CLASS;

/** A copy of `q` with a hint of the rich document `content` for `cost` points. */
const hinted = (
  q: TestQuestion,
  cost: number,
  content: object = doc(HINT),
): TestQuestion => ({ ...q, hint: { content, cost } });

const BITS = question("q1", "Скільки біт в одному байті?", ["4", "*8", "16"]);
const BROWSER = question("q2", "Яка з цих програм є браузером?", [
  "*Firefox",
  "Excel",
]);

const pill = (page: Page) =>
  page.getByRole("button", { name: m.hint_open(), exact: true });
const ask = (page: Page) =>
  page.getByRole("alertdialog", { name: m.hint_ask_title() });
const confirm = (page: Page) =>
  ask(page)
    .getByRole("button", { name: m.hint_ask_confirm(), exact: true })
    .click();

/** The results row of NAME. */
const row = async (klats: Klats, assignmentId: string) =>
  (await klats.results(assignmentId)).rows.find((r) => r.name === NAME);

test("a paid hint asks, opens and costs", async ({ klats }) => {
  const { code, assignmentId } = await klats.start([hinted(BITS, 0.5)]);
  const page = await klats.computer();
  const loaded = page.waitForResponse((r) => r.url().endsWith("/api/test"));
  await joinAs(page, klats, code, NAME);
  expect(await (await loaded).text()).not.toContain(HINT);

  await pill(page).click();
  await expect(ask(page)).toContainText(m.hint_ask_text());
  await ask(page)
    .getByRole("button", { name: m.action_cancel(), exact: true })
    .click();
  await expect(ask(page)).toBeHidden();
  await expect(pill(page)).toBeVisible();
  expect((await row(klats, assignmentId))?.hints).toEqual([]);

  await pill(page).click();
  await confirm(page);
  await expect(page.getByText(HINT, { exact: true })).toBeVisible();
  await expect(pill(page)).toBeHidden();
  await until(klats, (live) => live.rows[0].hints.join() === "0");

  await pick(page, BITS, "8");
  await until(klats, (live) => live.rows[0].cells[0] === "correct");
  expect(await row(klats, assignmentId)).toMatchObject({
    hints: ["q1"],
    earned: 0.5,
    correctIds: ["q1"],
  });

  await page.reload();
  await expect(page.getByText(HINT, { exact: true })).toBeVisible();
  await expect(pill(page)).toBeHidden();
});

test("a free hint opens at once", async ({ klats }) => {
  const { code, assignmentId } = await klats.start([hinted(BITS, 0), BROWSER]);
  const page = await klats.computer();
  await joinAs(page, klats, code, NAME);
  await pill(page).click();
  await expect(page.getByText(HINT, { exact: true })).toBeVisible();
  await expect(ask(page)).toBeHidden();
  await pick(page, BITS, "8");
  await expect
    .poll(async () => (await row(klats, assignmentId))?.earned)
    .toBe(1);

  await page.getByRole("button", { name: m.test_next() }).click();
  await expect(answers(page, BROWSER)).toBeVisible();
  await expect(pill(page)).toBeHidden();
});

test("a hint's formula and picture show when the test has none", async ({
  klats,
}) => {
  const src = await klats.upload(png(80, 60));
  const { code } = await klats.start([
    hinted(BITS, 0, {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "math", attrs: { latex: "2^3" } }],
        },
        { type: "image", attrs: { src, w: 80, h: 60 } },
      ],
    }),
  ]);
  const page = await klats.computer();
  await joinAs(page, klats, code, NAME);
  await pill(page).click();
  await expect(page.locator(".k-sheet .katex")).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator(".k-sheet img")
        .evaluate((i: HTMLImageElement) => i.naturalWidth),
    )
    .toBe(80);
});

test("a hint needs the connection", async ({ klats }) => {
  const { code, assignmentId } = await klats.start([hinted(BITS, 0.5)]);
  const page = await klats.computer();
  await joinAs(page, klats, code, NAME);
  await page.context().setOffline(true);
  await pill(page).click();
  await confirm(page);
  await expect(
    page.getByText(m.error_offline(), { exact: true }),
  ).toBeVisible();
  await expect(pill(page)).toBeEnabled();

  await page.context().setOffline(false);
  await pill(page).click();
  await confirm(page);
  await expect(page.getByText(HINT, { exact: true })).toBeVisible();
  await expect(page.getByText(m.error_offline(), { exact: true })).toBeHidden();
  expect((await row(klats, assignmentId))?.hints).toEqual(["q1"]);
});

test("a lost reply costs once", async ({ klats }) => {
  const { code, assignmentId } = await klats.start([hinted(BITS, 0.5)]);
  const page = await klats.computer();
  await joinAs(page, klats, code, NAME);
  await pick(page, BITS, "8");
  await page.route(
    "**/api/hint",
    async (route) => {
      await route.fetch();
      await route.abort();
    },
    { times: 1 },
  );
  await pill(page).click();
  await confirm(page);
  await expect(
    page.getByText(m.error_offline(), { exact: true }),
  ).toBeVisible();

  await page.reload();
  await expect(page.getByText(HINT, { exact: true })).toBeVisible();
  await expect
    .poll(async () => {
      const r = await row(klats, assignmentId);
      return [r?.hints, r?.earned];
    })
    .toEqual([["q1"], 0.5]);
});

test("an opened hint moves with the student", async ({ klats }) => {
  const { code } = await klats.start([hinted(BITS, 0.5)]);
  const teacher = await klats.teacher();
  const old = await klats.computer();
  await joinAs(old, klats, code, NAME);
  await pill(old).click();
  await confirm(old);
  await expect(old.getByText(HINT, { exact: true })).toBeVisible();

  await old.context().setOffline(true);
  // The server calls a computer offline after 15 s without a request, and only
  // then offers the move.
  await expect(teacher.getByText(m.ev_offline({ name: NAME }))).toBeVisible({
    timeout: 30_000,
  });
  const next = await klats.computer();
  await next.goto(`${klats.student}/?code=${code}`);
  await next.getByText(NAME, { exact: true }).click();
  await teacher
    .getByRole("button", { name: m.ev_move({ label: "1" }) })
    .click();
  await expect(next.getByText(HINT, { exact: true })).toBeVisible();
  await expect(pill(next)).toBeHidden();
});

test("keys stay behind the dialog", async ({ klats }) => {
  const { code } = await klats.start([hinted(BITS, 0.5), BROWSER]);
  const page = await klats.computer();
  await joinAs(page, klats, code, OTHER);
  await pick(page, BITS, "8");
  await pill(page).click();
  await expect(ask(page)).toBeVisible();
  await page.keyboard.press("1");
  await page.keyboard.press("Enter");
  await expect(ask(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(ask(page)).toBeHidden();
  await expect(
    answers(page, BITS).getByRole("radio", { name: "8" }),
  ).toBeChecked();
});

test("a hint on a phone", async ({ klats }) => {
  const { code } = await klats.start([hinted(BITS, 0.5)], {
    settings: { timeLimit: { mode: "student", minutes: 90 } },
  });
  const page = await klats.phone();
  await joinAs(page, klats, code, NAME);
  const [hint, chip, timer] = await Promise.all([
    settledBox(pill(page)),
    settledBox(page.getByText(m.answer_single(), { exact: true })),
    settledBox(page.getByRole("timer")),
  ]);
  const apart = (a: typeof hint, b: typeof hint) =>
    a.x + a.width <= b.x ||
    b.x + b.width <= a.x ||
    a.y + a.height <= b.y ||
    b.y + b.height <= a.y;
  expect(apart(hint, chip)).toBe(true);
  expect(apart(hint, timer)).toBe(true);
  expect(apart(chip, timer)).toBe(true);
  expect(hint.x + hint.width).toBeLessThanOrEqual(360);

  await pill(page).tap();
  await ask(page)
    .getByRole("button", { name: m.hint_ask_confirm(), exact: true })
    .tap();
  await expect(page.getByText(HINT, { exact: true })).toBeVisible();
});

test("a long answer chip and a hint keep clear of the timer", async ({
  klats,
}) => {
  const order: TestQuestion = hinted(
    {
      ...question("q1", "Розставте події", ["Перша", "Друга", "Третя"]),
      type: "order",
    },
    0.5,
  );
  const { code } = await klats.start([order], {
    settings: { timeLimit: { mode: "student", minutes: 90 } },
  });
  const page = await klats.computer();
  await joinAs(page, klats, code, NAME);
  const hint = await settledBox(pill(page));
  const timer = await settledBox(page.getByRole("timer"));
  expect(hint.x + hint.width).toBeLessThan(timer.x);
});
