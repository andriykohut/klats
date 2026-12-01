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
  questionOf,
  settledBox,
  TEST,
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

test("a double-click opens the question about a hint and changes no answer", async ({
  klats,
}) => {
  const many = hinted(
    question("q1", "Скільки біт в одному байті?", [
      ...["1", "2", "3", "4", "5", "6", "7", "*8", "9", "10"],
    ]),
    0.5,
  );
  const { code } = await klats.start([many]);
  const page = await klats.computer();
  await joinAs(page, klats, code, NAME);
  await pill(page).dblclick();
  await settledBox(ask(page));
  await expect(ask(page)).toBeVisible();

  const open = ask(page).getByRole("button", {
    name: m.hint_ask_confirm(),
    exact: true,
  });
  const box = await settledBox(open);
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.click(x, y);
  // Slower than the dialog fades, as a second click often is.
  await page.waitForTimeout(250);
  await page.mouse.click(x, y);
  await expect(page.getByText(HINT, { exact: true })).toBeVisible();
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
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

test("the live view marks the questions whose hint was opened", async ({
  klats,
}) => {
  const qs = ["q1", "q2", "q3", "q4"].map((id) =>
    hinted(question(id, `Питання ${id}`, ["*так", "ні"]), 0),
  );
  const { code } = await klats.start(qs);
  const page = await klats.computer();
  await joinAs(page, klats, code, NAME);
  for (const label of ["так", "ні", "", ""]) {
    await pill(page).click();
    await expect(pill(page)).toBeHidden();
    const i = ["так", "ні"].indexOf(label);
    if (label) await pick(page, qs[i], label);
    const next = label ? m.test_next() : m.test_skip();
    await page.getByRole("button", { name: next }).click();
  }
  await until(klats, (live) => live.rows[0].hints.length === 4);

  const teacher = await klats.teacher();
  const marked = (state?: string) =>
    teacher.locator("tbody").getByRole("img", {
      name: [state, m.live_legend_hint()].filter(Boolean).join(", "),
      exact: true,
    });
  const states = [
    m.live_legend_correct(),
    m.live_legend_wrong(),
    m.live_legend_current(),
    undefined,
  ];
  for (const state of states) {
    await expect(marked(state)).toHaveCount(1);
    await expect(marked(state).locator("svg")).toBeVisible();
  }
  const legend = teacher.locator(".j-legend");
  await expect(legend).toContainText(m.live_legend_hint());

  await teacher.getByText(m.live_hide_names(), { exact: true }).click();
  await expect(marked(m.live_legend_answered())).toHaveCount(2);
  await expect(legend).toContainText(m.live_legend_hint());
});

test("a test without hints has no mark for them", async ({ klats }) => {
  await klats.start(TEST);
  const teacher = await klats.teacher();
  const legend = teacher.locator(".j-legend");
  await expect(legend).toContainText(m.live_legend_correct());
  await expect(legend).not.toContainText(m.live_legend_hint());
});

test("a right answer whose hint cost everything counts as right", async ({
  klats,
}) => {
  const rest = Array.from({ length: 40 }, (_, i) =>
    question(`n${i}`, `Питання ${i}`, ["*так", "ні"]),
  );
  const { code, assignmentId } = await klats.start([hinted(BITS, 1), ...rest]);
  const page = await klats.computer();
  await joinAs(page, klats, code, NAME);
  await pill(page).click();
  await confirm(page);
  await pick(page, BITS, "8");
  await until(klats, (live) => live.rows[0].cells[0] === "correct");
  expect((await row(klats, assignmentId))?.earned).toBe(0);

  const results = await klats.teacher(`/assignments/${assignmentId}`);
  await expect(
    results.getByRole("img", {
      name: m.live_bar({ correct: 1, wrong: 0, left: 40 }),
    }),
  ).toBeVisible();
});

test("a hint's cost comes off the teacher's points for a written answer", async ({
  klats,
}) => {
  const open = hinted(questionOf("open", "q1", "Опишіть погоду"), 0.5);
  const { code, assignmentId } = await klats.start([open, BROWSER]);
  const page = await klats.computer();
  await joinAs(page, klats, code, NAME);
  await pill(page).click();
  await confirm(page);
  await expect(pill(page)).toBeHidden();
  await page.getByRole("textbox", { name: open.title }).fill("Дощ");
  await page.getByRole("button", { name: m.test_next() }).click();
  await pick(page, BROWSER, "Firefox");
  await page.getByRole("button", { name: m.test_finish() }).click();
  await page.getByRole("button", { name: m.review_finish() }).click();
  await until(klats, (live) => live.rows[0].status === "finished");

  const results = await klats.teacher(`/assignments/${assignmentId}`);
  await results
    .getByRole("button", { name: m.results_review({ count: 1 }) })
    .click();
  const answer = results.getByRole("dialog").getByRole("listitem").first();
  await expect(answer).toContainText(m.detail_hint());
  await expect(answer).toContainText(m.detail_hint_cost({ cost: "0,5" }));
  const points = answer.getByLabel(m.col_points());
  await points.fill("1");
  await points.press("Enter");
  await expect(answer).not.toContainText(m.status_pending());
  await expect(points).toHaveValue("1");
  await results.keyboard.press("Escape");
  const cells = results.locator("tbody .j-cell");
  await expect(cells.nth(0)).toHaveText("0,5");

  await results.reload();
  await results.getByRole("button", { name: NAME }).click();
  await expect(points).toHaveValue("1");
  await expect(answer).toContainText(m.detail_hint_cost({ cost: "0,5" }));
});

test("the results say what an opened hint cost", async ({ klats }) => {
  const { code, assignmentId } = await klats.start([hinted(BITS, 0.5)]);
  const page = await klats.computer();
  await joinAs(page, klats, code, NAME);
  await pill(page).click();
  await confirm(page);
  await pick(page, BITS, "8");
  await until(klats, (live) => live.rows[0].cells[0] === "correct");

  const results = await klats.teacher(`/assignments/${assignmentId}`);
  await results.getByRole("button", { name: NAME }).click();
  const detail = results.getByRole("dialog");
  await expect(detail).toContainText(m.detail_hint_paid({ cost: "0,5" }));
  const points = detail.getByLabel(m.col_points());
  await expect(points).toHaveValue("0,5");

  // Points set by hand stand.
  await points.fill("1");
  await points.press("Enter");
  await expect(detail).toContainText(m.legend_overridden());
  await expect(points).toHaveValue("1");
  await expect(detail).toContainText(m.detail_hint());
  await expect(detail).not.toContainText(m.detail_hint_paid({ cost: "0,5" }));
});
