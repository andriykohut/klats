import type { Test } from "@klats/shared/generated/testfmt.ts";
import type { TestDoc } from "@klats/shared/generated/wire.ts";
import type { Page } from "@playwright/test";
import { doc, expect, m, question, test } from "./fixtures";

const HINT = "Степінь двійки.";
const WHY = "Байт складається з восьми бітів.";
const BITS = question("q1", "Скільки біт в одному байті?", ["4", "*8"], 2);
const FULL = {
  ...BITS,
  hint: { content: doc(HINT), cost: 1.5 },
  explanation: doc(WHY),
};

/** The test as last saved, once the page says it is. */
async function saved(page: Page): Promise<Test> {
  await expect(page.getByText(m.builder_saved())).toBeVisible();
  const id = new URL(page.url()).pathname.split("/").pop();
  const res: TestDoc = await page.evaluate(
    async (id) => (await fetch(`/api/tests/${id}`)).json(),
    id,
  );
  return res.test;
}

const main = (page: Page) => page.getByRole("main");
const add = (page: Page, name: string) =>
  main(page).getByRole("button", { name, exact: true });
const field = (page: Page, name: string) =>
  main(page).getByRole("textbox", { name, exact: true });
const cost = (page: Page) =>
  main(page).getByRole("group", { name: m.builder_hint_cost() });
const more = (page: Page) =>
  cost(page).getByRole("button", { name: m.builder_hint_cost_more() });
const less = (page: Page) =>
  cost(page).getByRole("button", { name: m.builder_hint_cost_less() });

async function openSettings(page: Page) {
  await page.getByRole("button", { name: m.nav_settings() }).click();
  const dialog = page.getByRole("dialog", { name: m.settings_title() });
  await expect(dialog).toBeVisible();
  return dialog;
}

test("a teacher adds a hint and an explanation", async ({ klats }) => {
  const id = await klats.create([BITS]);
  const page = await klats.teacher(`/tests/${id}`);
  await page.getByRole("button", { name: m.builder_preview_show() }).click();
  const preview = page.getByRole("complementary", {
    name: m.builder_preview(),
  });
  await expect(preview.getByText(m.hint_open(), { exact: true })).toBeHidden();

  await add(page, m.builder_add_hint()).click();
  await expect(field(page, m.builder_add_hint())).toBeFocused();
  await page.keyboard.type(HINT);
  await expect(preview.getByText(m.hint_open(), { exact: true })).toBeVisible();
  await expect(preview.getByText(HINT)).toBeHidden();
  await expect(cost(page)).toHaveText("0,5");
  await more(page).click();
  await expect(cost(page)).toHaveText("1");

  await add(page, m.builder_add_explanation()).click();
  await expect(field(page, m.builder_add_explanation())).toBeFocused();
  await page.keyboard.type(WHY);
  await expect
    .poll(async () => (await saved(page)).questions[0])
    .toMatchObject({
      hint: { content: doc(HINT), cost: 1 },
      explanation: doc(WHY),
    });

  await page.reload();
  await expect(field(page, m.builder_add_hint())).toHaveText(HINT);
  await expect(field(page, m.builder_add_explanation())).toHaveText(WHY);
  await expect(cost(page)).toHaveText("1");
});

test("a hint costs from nothing to the question's points", async ({
  klats,
}) => {
  const id = await klats.create([FULL]);
  const page = await klats.teacher(`/tests/${id}`);
  await expect(cost(page)).toHaveText("1,5");
  await more(page).click();
  await expect(cost(page)).toHaveText("2");
  await expect(more(page)).toBeDisabled();
  for (let i = 0; i < 4; i++) await less(page).click();
  await expect(cost(page)).toHaveText("0");
  await expect(less(page)).toBeDisabled();
  await expect
    .poll(async () => (await saved(page)).questions[0].hint?.cost)
    .toBe(0);
});

test("a deleted hint or explanation comes back on undo", async ({ klats }) => {
  const id = await klats.create([FULL]);
  const page = await klats.teacher(`/tests/${id}`);
  const undo = page.getByRole("button", { name: m.action_undo() });

  await main(page)
    .getByRole("button", { name: m.builder_hint_remove() })
    .click();
  await expect(field(page, m.builder_add_hint())).toBeHidden();
  await expect(add(page, m.builder_add_hint())).toBeFocused();
  await expect
    .poll(async () => (await saved(page)).questions[0].hint)
    .toBeUndefined();
  await undo.click();
  await expect(field(page, m.builder_add_hint())).toHaveText(HINT);
  await expect(cost(page)).toHaveText("1,5");

  await main(page)
    .getByRole("button", { name: m.builder_explanation_remove() })
    .click();
  await expect(field(page, m.builder_add_explanation())).toBeHidden();
  await undo.click();
  await expect(field(page, m.builder_add_explanation())).toHaveText(WHY);
  await expect
    .poll(async () => (await saved(page)).questions[0])
    .toMatchObject({ hint: FULL.hint, explanation: FULL.explanation });
});

test("the explanation's caption and the settings say when students see it", async ({
  klats,
}) => {
  const id = await klats.create([FULL]);
  const page = await klats.teacher(`/tests/${id}`);
  const says = (caption: string) =>
    expect(main(page).getByText(caption, { exact: true })).toBeVisible();
  await says(m.builder_explanation_hidden());

  let dialog = await openSettings(page);
  const pick = (name: string) =>
    dialog.getByText(name, { exact: true }).click();
  const when = () =>
    dialog.getByRole("radiogroup", { name: m.settings_explain() });
  await expect(when()).toBeHidden();
  await pick(m.settings_reveal_explanations());
  await expect(
    when().getByRole("radio", { name: m.settings_explain_end() }),
  ).toBeChecked();
  await page.keyboard.press("Escape");
  await says(m.builder_explanation_end());

  dialog = await openSettings(page);
  await pick(m.settings_explain_finish());
  await pick(m.settings_reveal_grade());
  await expect(when()).toBeHidden();
  await pick(m.settings_reveal_explanations());
  await expect(
    when().getByRole("radio", { name: m.settings_explain_finish() }),
  ).toBeChecked();
  await page.keyboard.press("Escape");
  await says(m.builder_explanation_finish());
  await expect
    .poll(async () => (await saved(page)).settings)
    .toMatchObject({ reveal: "explanations", explain: "finish" });

  // Right after each answer needs forward-only navigation, set with it.
  dialog = await openSettings(page);
  const nav = (name: string) =>
    dialog
      .getByRole("radiogroup", { name: m.settings_nav() })
      .getByRole("radio", { name });
  await pick(m.settings_explain_answer());
  await expect(nav(m.settings_nav_forward())).toBeChecked();
  await expect(nav(m.settings_nav_free())).toBeDisabled();
  await pick(m.settings_reveal_grade());
  await pick(m.settings_nav_free());
  await expect(nav(m.settings_nav_free())).toBeChecked();
  await pick(m.settings_reveal_explanations());
  await expect(nav(m.settings_nav_forward())).toBeChecked();
  await page.keyboard.press("Escape");
  await says(m.builder_explanation_answer());
  await expect
    .poll(async () => (await saved(page)).settings)
    .toMatchObject({
      reveal: "explanations",
      explain: "answer",
      navigation: "forward",
    });
});

test("a chatbot's hints and explanations join their questions", async ({
  klats,
}) => {
  const id = await klats.create([BITS]);
  const page = await klats.teacher(`/tests/${id}`);
  await page.getByRole("button", { name: m.builder_ai() }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("textbox", { name: m.ai_reply_label() })
    .fill(
      `1. Скільки байтів у кілобайті?\n*а) 1024\nб) 8\nПідказка: ${HINT}\nПояснення: ${WHY}\n2. Без підказки?\n*а) так`,
    );
  const [first, second] = [
    dialog.getByRole("listitem").filter({ hasText: "кілобайті" }).first(),
    dialog.getByRole("listitem").filter({ hasText: "Без підказки" }).first(),
  ];
  await expect(first).toContainText(`${m.builder_add_hint()} (0,5): ${HINT}`);
  await expect(first).toContainText(`${m.builder_add_explanation()}: ${WHY}`);
  await expect(second).not.toContainText(m.builder_add_hint());
  await dialog.getByRole("button", { name: m.paste_add({ count: 2 }) }).click();

  await expect(field(page, m.builder_add_hint())).toHaveText(HINT);
  await expect(field(page, m.builder_add_explanation())).toHaveText(WHY);
  await expect(cost(page)).toHaveText("0,5");
  await expect
    .poll(async () => (await saved(page)).questions[1])
    .toMatchObject({
      hint: { content: doc(HINT), cost: 0.5 },
      explanation: doc(WHY),
    });
  // The test had a question, so its settings are the teacher's.
  expect((await saved(page)).settings.reveal).toBe("grade");
});

test("a new test made of explained questions shows students the explanations", async ({
  klats,
}) => {
  for (const [line, reveal] of [
    [`Пояснення: ${WHY}`, "explanations"],
    [`Підказка: ${HINT}`, "grade"],
  ]) {
    const page = await klats.teacher(`/tests/${await klats.create([])}`);
    await page.getByRole("button", { name: m.builder_ai() }).click();
    const dialog = page.getByRole("dialog");
    await dialog
      .getByRole("textbox", { name: m.ai_reply_label() })
      .fill(`1. Скільки байтів у кілобайті?\n*а) 1024\nб) 8\n${line}`);
    await dialog
      .getByRole("button", { name: m.paste_add({ count: 1 }) })
      .click();
    await expect.poll(async () => (await saved(page)).questions.length).toBe(1);
    expect((await saved(page)).settings.reveal).toBe(reveal);
  }
});
