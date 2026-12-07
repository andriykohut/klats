import type { Settings } from "@klats/shared/generated/testfmt.ts";
import type { Page } from "@playwright/test";
import {
  answers,
  CLASS,
  doc,
  expect,
  joinAs,
  m,
  pick,
  question,
  questionOf,
  type TestQuestion,
  test,
} from "./fixtures";

const NAME = CLASS[1];
const WHY_BITS = "Байт складається з восьми бітів.";
const WHY_WEATHER = "Назвіть вітер і опади.";
const WHY_KB = "У кілобайті 1024 байти.";

const explained = (q: TestQuestion, why: string): TestQuestion => ({
  ...q,
  explanation: doc(why),
});

const BITS = explained(
  question("q1", "Скільки біт в одному байті?", ["4", "*8", "16"]),
  WHY_BITS,
);
const BROWSER = question("q2", "Яка з цих програм є браузером?", [
  "*Firefox",
  "Excel",
]);
const WEATHER = explained(
  questionOf("open", "q3", "Опишіть погоду"),
  WHY_WEATHER,
);
const KB = explained(
  question("q4", "Скільки байтів у кілобайті?", ["*1024", "8"]),
  WHY_KB,
);
const FEEDBACK: { settings: Partial<Settings> } = {
  settings: {
    reveal: "explanations",
    explain: "answer",
    navigation: "forward",
  },
};

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const mark = (page: Page, text: string) =>
  page.locator(".k-sheet .k-mark", { hasText: text });
const explanation = (page: Page, text: string) =>
  page.locator(".k-sheet .k-hint", { hasText: text });

test("each answer shows its mark and explanation before the next question", async ({
  klats,
}) => {
  const { code } = await klats.start([BITS, BROWSER, WEATHER, KB], FEEDBACK);
  const page = await klats.computer();
  await joinAs(page, klats, code, NAME);

  await pick(page, BITS, "4");
  await button(page, m.test_next()).click();
  await expect(mark(page, m.finish_mark_wrong())).toBeVisible();
  await expect(explanation(page, WHY_BITS)).toBeVisible();
  await expect(button(page, m.test_skip())).toBeHidden();
  // The checked answer stays as it was sent.
  await answers(page, BITS).getByText("8", { exact: true }).click();
  await expect(
    answers(page, BITS).getByRole("radio", { name: "4" }),
  ).toBeChecked();
  await button(page, m.test_next()).click();

  await pick(page, BROWSER, "Firefox");
  await button(page, m.test_next()).click();
  await expect(mark(page, m.finish_right())).toBeVisible();
  await expect(page.locator(".k-sheet .k-hint")).toHaveCount(0);
  await button(page, m.test_next()).click();

  await page.getByRole("textbox", { name: WEATHER.title }).fill("Дощ");
  await button(page, m.test_next()).click();
  await expect(mark(page, m.check_pending())).toBeVisible();
  await expect(explanation(page, WHY_WEATHER)).toBeVisible();
  await button(page, m.test_next()).click();

  // The last question says «Далі» until it is checked, then «Завершити».
  await expect(answers(page, KB)).toBeVisible();
  await expect(button(page, m.test_finish())).toBeHidden();
  await button(page, m.test_skip()).click();
  await expect(mark(page, m.check_none())).toBeVisible();
  await expect(explanation(page, WHY_KB)).toBeVisible();
  await button(page, m.test_finish()).click();

  // Back from the review, and after a reload, it is still checked.
  await button(page, m.review_back()).click();
  await expect(mark(page, m.check_none())).toBeVisible();
  await page.reload();
  await expect(explanation(page, WHY_KB)).toBeVisible();
  await expect(mark(page, m.check_none())).toBeVisible();
  await button(page, m.test_finish()).click();
  await button(page, m.review_finish()).click();

  // The finish screen lists the explanations again.
  await expect(
    page.getByRole("listitem").filter({ hasText: WHY_BITS }),
  ).toBeVisible();
});

test("without a connection the result waits for the end", async ({ klats }) => {
  const { code } = await klats.start([BITS, BROWSER], FEEDBACK);
  const page = await klats.computer();
  await joinAs(page, klats, code, NAME);

  await pick(page, BITS, "4");
  await page.context().setOffline(true);
  await button(page, m.test_next()).click();
  await expect(
    page.getByText(m.check_offline(), { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".k-sheet .k-mark")).toHaveCount(0);
  await button(page, m.test_next()).click();
  await expect(answers(page, BROWSER)).toBeVisible();

  await page.context().setOffline(false);
  await pick(page, BROWSER, "Firefox");
  await button(page, m.test_next()).click();
  await expect(mark(page, m.finish_right())).toBeVisible();
  await button(page, m.test_finish()).click();
  await button(page, m.review_finish()).click();
  await expect(
    page.getByRole("listitem").filter({ hasText: WHY_BITS }),
  ).toContainText(m.finish_mark_wrong());
});
