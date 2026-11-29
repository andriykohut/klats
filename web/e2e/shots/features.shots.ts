/*
 * The screens that only the site's Features page shows, captured from the
 * real app in each language. The question types are taken on a phone-sized
 * screen, so that a card of the page shows their text at a readable size, and
 * cropped to the sheet's content: the page draws the field around it, in the
 * palette that the group of types is taken in. The rest are a student's
 * 1366×768 screen and the teacher's dialogs.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { SittingInfo, TestDoc } from "@klats/shared/generated/wire.ts";
import type { PaletteId } from "@klats/shared/palettes.ts";
import { QUESTION_TYPES, type TypeGroup } from "@klats/shared/questionTypes.ts";
import type { Locator, Page } from "@playwright/test";
import {
  CLASS,
  doc,
  expect,
  m,
  pick,
  question,
  questionOf,
  settledBox,
  type TestQuestion,
  test,
  until,
} from "../fixtures";
import { type Lang, setLanguage, shotPath, teacherApi } from "./common";

/** The palette of each group of types; the Features page's frames follow it. */
const PALETTE: Record<TypeGroup, PaletteId> = {
  choice: "teal",
  input: "grape",
  arrange: "coral",
  image: "lavender",
  text: "classic",
  open: "teal",
};

const para = (...content: object[]) => ({
  type: "doc",
  content: [{ type: "paragraph", content }],
});
const text = (t: string, ...marks: string[]) => ({
  type: "text",
  text: t,
  ...(marks.length && { marks: marks.map((type) => ({ type })) }),
});
const gap = (id: string) => ({ type: "gap", attrs: { id } });
const item = (id: string, label: string, target = "") => ({
  id,
  content: doc(label),
  correct: false,
  target,
});
const place = (id: string, label: string, x = 0, y = 0) => ({
  id,
  content: doc(label),
  x,
  y,
});

/** Drops the star that marks a right option, a true statement or a target word. */
const plain = (s: string) => s.replace(/^\*/, "");

/** The words of the sample questions; a star marks what is right. */
const TEXTS = {
  uk: {
    single: ["Скільки бітів в одному байті?", "4", "*8", "16", "32"],
    multi: ["Які з цих чисел прості?", "*2", "9", "*11", "15"],
    truefalse: [
      "Чи правдиві ці твердження про воду?",
      "*Лід легший за воду",
      "Вода — проста речовина",
      "*Морська вода солона",
    ],
    grid: {
      q: "До якої частини мови належить кожне слово?",
      columns: ["Іменник", "Дієслово"],
      rows: ["весна", "читати", "місто"],
    },
    short: ["Який найбільший океан на Землі?", "Тихий"],
    number: ["Чому дорівнює сума кутів трикутника?", "180"],
    order: [
      "Розташуйте планети за віддаленістю від Сонця",
      "Меркурій",
      "Венера",
      "Земля",
      "Марс",
    ],
    match: {
      q: "Доберіть до кожної країни її столицю",
      left: ["Франція", "Польща", "Японія"],
      right: ["Париж", "Варшава", "Токіо"],
    },
    groups: {
      q: "Розподіліть тварин на ссавців і птахів",
      groups: ["Ссавці", "Птахи"],
      items: ["кит", "орел", "лисиця", "пінгвін"],
    },
    hotspot: "Позначте на схемі ядро клітини",
    label: ["Підпишіть частини рослини", "квітка", "листок", "корінь"],
    gaps: {
      q: "Допишіть речення",
      parts: ["Вода кипить за температури ", " °C, а замерзає за ", " °C."],
      choices: ["−10", "0", "10"],
    },
    bank: {
      q: "Вставте слова в речення",
      parts: ["Рослини поглинають ", " і виділяють ", "."],
      words: ["вуглекислий газ", "кисень", "азот"],
    },
    highlight: {
      q: "Знайдіть у реченні прислівники",
      words: ["Діти ", "*весело", " гралися ", "*надворі", " до вечора."],
    },
    open: [
      "Поясніть, чому змінюються пори року",
      "Вісь Землі нахилена. Коли наша півкуля повернута до Сонця, у нас літо, а коли від Сонця — зима.",
    ],
  },
  en: {
    single: ["How many bits are in one byte?", "4", "*8", "16", "32"],
    multi: ["Which of these numbers are prime?", "*2", "9", "*11", "15"],
    truefalse: [
      "Are these statements about water true?",
      "*Ice is lighter than water",
      "Water is a chemical element",
      "*Sea water is salty",
    ],
    grid: {
      q: "Which part of speech is each word?",
      columns: ["Noun", "Verb"],
      rows: ["city", "read", "winter"],
    },
    short: ["What is the largest ocean on Earth?", "Pacific"],
    number: ["What do the angles of a triangle add up to?", "180"],
    order: [
      "Put the planets in order of distance from the Sun",
      "Mercury",
      "Venus",
      "Earth",
      "Mars",
    ],
    match: {
      q: "Match each country with its capital",
      left: ["France", "Poland", "Japan"],
      right: ["Paris", "Warsaw", "Tokyo"],
    },
    groups: {
      q: "Sort the animals into mammals and birds",
      groups: ["Mammals", "Birds"],
      items: ["whale", "eagle", "fox", "penguin"],
    },
    hotspot: "Mark the nucleus of the cell",
    label: ["Label the parts of the plant", "flower", "leaf", "root"],
    gaps: {
      q: "Complete the sentence",
      parts: ["Water boils at ", " °C and freezes at ", " °C."],
      choices: ["−10", "0", "10"],
    },
    bank: {
      q: "Put the words into the sentence",
      parts: ["Plants take in ", " and give off ", "."],
      words: ["carbon dioxide", "oxygen", "nitrogen"],
    },
    highlight: {
      q: "Find the adverbs in the sentence",
      words: ["The children played ", "*happily", " and sang ", "*loudly", "."],
    },
    open: [
      "Explain why the seasons change",
      "The Earth’s axis is tilted. When our half of the Earth leans towards the Sun, it is summer, and when it leans away, winter.",
    ],
  },
};

/** A question of one type and how a student answers it, or part of it. */
interface Sample {
  question: TestQuestion;
  answer(page: Page): Promise<void>;
}

/** One sample of every question type, by its type, with the media names of the two pictures. */
function samples(
  lang: Lang,
  pictures: { cell: string; plant: string },
): Record<string, Sample> {
  const t = TEXTS[lang];
  const locale = { locale: lang };
  const picture = (src: string) => ({ src, w: 800, h: 560 });
  const row = (page: Page, name: string) =>
    page.getByRole("radiogroup", { name, exact: true });
  const type = (page: Page, q: TestQuestion, value: string) =>
    page.getByRole("textbox", { name: q.title }).fill(value);
  const put = async (page: Page, card: string, slot: string) => {
    await page
      .getByRole("grid", { name: m.cards_tray({}, locale) })
      .getByRole("row", { name: card })
      .click();
    await page
      .getByRole("button", { name: m.card_place({ slot }, locale) })
      .click();
    await expect(
      page.getByRole("grid", { name: slot }).getByRole("row", { name: card }),
    ).toBeVisible();
  };
  const pointName = (number: number) => m.point_label({ number }, locale);
  const gapName = (number: number) => m.gap_label({ number }, locale);

  const [short, shortAnswer] = t.short;
  const [number, numberAnswer] = t.number;
  const [orderText, ...planets] = t.order;
  const [labelText, ...labels] = t.label;
  const [openText, openAnswer] = t.open;
  const shortQ = questionOf("short", "short", short, {
    accepted: [shortAnswer],
  });
  const numberQ = questionOf("number", "number", number, {
    number: { mode: "exact", value: 180, tolerance: 0, min: 0, max: 0 },
  });
  const orderQ = questionOf("order", "order", orderText, {
    options: planets.map((p, i) => item(`o${i}`, p)),
  });
  const hotspotQ = questionOf("hotspot", "hotspot", t.hotspot, {
    image: picture(pictures.cell),
    areas: [{ id: "a", shape: "rect", x: 0.12, y: 0.42, w: 0.24, h: 0.34 }],
  });
  const openQ = questionOf("open", "open", openText, { rubric: openAnswer });

  const singleQ = question("single", t.single[0], t.single.slice(1));
  const multiQ = question("multi", t.multi[0], t.multi.slice(1));

  return {
    single: {
      question: singleQ,
      answer: (page) => pick(page, singleQ, "8"),
    },
    multi: {
      question: multiQ,
      answer: (page) => pick(page, multiQ, "2", "11"),
    },
    truefalse: {
      question: questionOf("truefalse", "truefalse", t.truefalse[0], {
        options: t.truefalse.slice(1).map((s, i) => ({
          id: `o${i}`,
          content: doc(plain(s)),
          correct: s.startsWith("*"),
        })),
      }),
      async answer(page) {
        for (const s of t.truefalse.slice(1)) {
          const truth = s.startsWith("*") ? m.answer_true : m.answer_false;
          await row(page, plain(s))
            .getByText(truth({}, locale), { exact: true })
            .click();
        }
      },
    },
    grid: {
      question: questionOf("grid", "grid", t.grid.q, {
        targets: t.grid.columns.map((c, i) => place(`c${i}`, c)),
        options: t.grid.rows.map((r, i) => item(`o${i}`, r, `c${i % 2}`)),
      }),
      async answer(page) {
        for (const [i, r] of t.grid.rows.entries()) {
          await row(page, r)
            .locator(".k-grid-dot")
            .nth(i % 2)
            .click();
        }
      },
    },
    short: {
      question: shortQ,
      answer: (page) => type(page, shortQ, shortAnswer),
    },
    number: {
      question: numberQ,
      answer: (page) => type(page, numberQ, numberAnswer),
    },
    order: {
      question: orderQ,
      async answer(page) {
        const rows = page
          .getByRole("grid", { name: orderText })
          .getByRole("row");
        const sequence = () =>
          rows.evaluateAll((els) =>
            els.map((e) => e.getAttribute("aria-label")),
          );
        await expect(rows).toHaveCount(planets.length);
        for (const [i, planet] of planets.entries()) {
          for (let at = (await sequence()).indexOf(planet); at > i; at--) {
            await page
              .getByRole("button", {
                name: m.order_up({ item: planet }, locale),
              })
              .click();
            await expect
              .poll(async () => (await sequence()).indexOf(planet))
              .toBe(at - 1);
          }
        }
      },
    },
    match: {
      question: questionOf("match", "match", t.match.q, {
        targets: t.match.right.map((r, i) => place(`t${i}`, r)),
        options: t.match.left.map((l, i) => item(`o${i}`, l, `t${i}`)),
      }),
      async answer(page) {
        await put(page, t.match.right[0], t.match.left[0]);
        await put(page, t.match.right[1], t.match.left[1]);
      },
    },
    groups: {
      question: questionOf("groups", "groups", t.groups.q, {
        targets: t.groups.groups.map((g, i) => place(`g${i}`, g)),
        options: t.groups.items.map((a, i) => item(`o${i}`, a, `g${i % 2}`)),
      }),
      async answer(page) {
        for (const i of [0, 1, 2]) {
          await put(page, t.groups.items[i], t.groups.groups[i % 2]);
        }
      },
    },
    hotspot: {
      question: hotspotQ,
      async answer(page) {
        const img = page.getByRole("group", { name: t.hotspot }).locator("img");
        const box = await settledBox(img);
        await img.click({
          position: { x: box.width * 0.24, y: box.height * 0.59 },
        });
      },
    },
    label: {
      question: questionOf("label", "label", labelText, {
        image: picture(pictures.plant),
        targets: [
          place("p0", "", 0.5, 0.25),
          place("p1", "", 0.32, 0.55),
          place("p2", "", 0.5, 0.86),
        ],
        options: labels.map((l, i) => item(`o${i}`, l, `p${i}`)),
      }),
      async answer(page) {
        await put(page, labels[0], pointName(1));
        await put(page, labels[1], pointName(2));
      },
    },
    gaps: {
      question: questionOf("gaps", "gaps", t.gaps.q, {
        body: para(
          text(t.gaps.parts[0]),
          gap("x1"),
          text(t.gaps.parts[1]),
          gap("x2"),
          text(t.gaps.parts[2]),
        ),
        gaps: [
          { id: "x1", accepted: ["100"] },
          {
            id: "x2",
            choices: t.gaps.choices.map((c, i) => ({
              id: `k${i}`,
              text: c,
              correct: i === 1,
            })),
          },
        ],
      }),
      async answer(page) {
        await page.getByRole("textbox", { name: gapName(1) }).fill("100");
        await page.getByRole("button", { name: gapName(2) }).click();
        await page.getByRole("option", { name: "0", exact: true }).click();
      },
    },
    bank: {
      question: questionOf("bank", "bank", t.bank.q, {
        body: para(
          text(t.bank.parts[0]),
          gap("w0"),
          text(t.bank.parts[1]),
          gap("w1"),
          text(t.bank.parts[2]),
        ),
        options: t.bank.words.map((w, i) =>
          item(`o${i}`, w, i < 2 ? `w${i}` : ""),
        ),
      }),
      answer: (page) => put(page, t.bank.words[0], gapName(1)),
    },
    highlight: {
      question: questionOf("highlight", "highlight", t.highlight.q, {
        body: para(
          ...t.highlight.words.map((w) =>
            w.startsWith("*") ? text(plain(w), "target") : text(w),
          ),
        ),
      }),
      async answer(page) {
        for (const w of t.highlight.words.filter((w) => w.startsWith("*"))) {
          await page
            .getByRole("button", { name: plain(w), exact: true })
            .click();
        }
      },
    },
    open: {
      question: openQ,
      answer: (page) => type(page, openQ, openAnswer),
    },
  };
}

/**
 * The sheet's content, from its number to its last answer, without the sheet's
 * outermost pixels, where its edges blend into the field.
 */
async function sheetClip(page: Page) {
  const main = await settledBox(page.locator(".k-sheet-main"));
  const body = await settledBox(page.locator(".k-sheet-body"));
  return {
    x: main.x + 1,
    y: main.y,
    width: main.width - 2,
    height: body.y + body.height + 20 - main.y,
  };
}

/** Captures a dialog with square corners, so the dimmed page stays out of them. */
async function dialogShot(dialog: Locator, lang: Lang, name: string) {
  await dialog.evaluate((el) => {
    el.style.borderRadius = "0";
  });
  await dialog.screenshot({ path: shotPath(lang, name) });
}

const table = (...rows: string[][]) => ({
  type: "table",
  content: rows.map((cells, i) => ({
    type: "tableRow",
    content: cells.map((c) => ({
      type: i === 0 ? "tableHeader" : "tableCell",
      content: doc(c).content,
    })),
  })),
});

const PROGRAM = `total = 0
for n in range(1, 5):
    if n % 2 == 0:
        total += n
print(total)`;

/** The words of the other screens. */
const SCREENS = {
  uk: {
    title: "Контрольна робота",
    className: "7-Б",
    graph: "Яку функцію задає таблиця?",
    code: "Що виведе програма?",
    devices: [
      "Які з цих пристроїв є пристроями введення?",
      "*Клавіатура",
      "*Мишка",
      "Монітор",
      "Принтер",
    ],
    topics: [
      { tag: "Мережі", total: 12, count: 4 },
      { tag: "Алгоритми", total: 10, count: 4 },
      { tag: "Таблиці", total: 8, count: 2 },
    ],
    request: "Тест з інформатики для 7 класу на 5 питань, тема «Мережі»",
    reply: `1. Який пристрій об’єднує комп’ютери класу в мережу?
*а) Комутатор
б) Сканер
в) Монітор

2. [Правда чи неправда] Позначте правдиві твердження про IP-адреси.
*а) Адреса IPv4 складається з 32 бітів.
б) IP-адреса містить лише літери.

3. [Коротка відповідь] Яка служба перетворює ім’я сайту на IP-адресу?
= DNS

4. [Відповідності] Доберіть до кожного протоколу його призначення.
- HTTP -> вебсторінки
- SMTP -> пошта

5. [Послідовність] Розташуйте мережі від найменшої до найбільшої.
- Мережа класу
- Мережа школи
- Інтернет`,
  },
  en: {
    title: "Class test",
    className: "7-B",
    graph: "Which function does the table show?",
    code: "What does the program print?",
    devices: [
      "Which of these are input devices?",
      "*Keyboard",
      "*Mouse",
      "Monitor",
      "Printer",
    ],
    topics: [
      { tag: "Networks", total: 12, count: 4 },
      { tag: "Algorithms", total: 10, count: 4 },
      { tag: "Spreadsheets", total: 8, count: 2 },
    ],
    request: "A computer science test for grade 7, 5 questions on networks",
    reply: `1. Which device joins the computers of a lab into a network?
*a) A switch
b) A scanner
c) A monitor

2. [True or false] Mark the true statements about IP addresses.
*a) An IPv4 address is 32 bits long.
b) An IP address is made of letters only.

3. [Short answer] Which service turns a site’s name into an IP address?
= DNS

4. [Matching] Match each protocol with its use.
- HTTP -> web pages
- SMTP -> email

5. [Ordering] Put the networks in order from smallest to largest.
- A classroom network
- A school network
- The internet`,
  },
};

const svg = (name: string) =>
  readFileSync(join(import.meta.dirname, "pictures", `${name}.svg`));

for (const lang of ["uk", "en"] as const) {
  test(`the question types in ${lang}`, async ({ klats }) => {
    const teacher = await klats.teacher("/");
    const api = teacherApi(teacher);
    await setLanguage(api, lang);
    const all = samples(lang, {
      cell: await klats.upload(svg("cell")),
      plant: await klats.upload(svg("plant")),
    });
    const cls = await api<{ id: string }>("POST", "/api/classes", {
      id: "",
      name: "7",
      students: CLASS.map((name) => ({ id: "", name })),
    });

    const id = await klats.create(
      QUESTION_TYPES.map(({ type }) => all[type].question),
    );
    const { test: made } = await api<TestDoc>("GET", `/api/tests/${id}`);

    for (const group of new Set(QUESTION_TYPES.map((q) => q.group))) {
      await api("PUT", `/api/tests/${id}`, {
        ...made,
        palette: PALETTE[group],
      });
      const { code } = await api<SittingInfo>("POST", "/api/sittings", {
        testId: id,
        classId: cls.id,
      });
      const last = QUESTION_TYPES.filter((q) => q.group === group).at(-1)?.type;
      const page = await klats.phone();
      await page.setViewportSize({ width: 440, height: 720 });
      await page.goto(`${klats.student}/?code=${code}`);
      await page.getByText(CLASS[0], { exact: true }).click();
      await page
        .getByRole("button", { name: m.pick_start({}, { locale: lang }) })
        .click();
      for (const { type, group: of } of QUESTION_TYPES) {
        const { question: q, answer } = all[type];
        await expect(page.getByText(q.title, { exact: true })).toBeVisible();
        if (of === group) {
          await answer(page);
          await page.evaluate(() => {
            (document.activeElement as HTMLElement | null)?.blur();
          });
          await page.mouse.move(0, 0);
          await page.screenshot({
            path: shotPath(lang, `type-${type}`),
            clip: await sheetClip(page),
          });
        }
        if (type === last) break;
        // Skip goes on from a half-given answer too.
        await page
          .getByRole("button", { name: m.test_skip({}, { locale: lang }) })
          .click();
      }
      await page.close();
      await api("POST", "/api/sittings/current/end");
    }
  });

  test(`the other features in ${lang}`, async ({ klats }) => {
    const t = SCREENS[lang];
    const locale = { locale: lang };
    const teacher = await klats.teacher("/");
    const api = teacherApi(teacher);
    await setLanguage(api, lang);
    const formulas = ["*y=3^x", "y=3x+1", "y=x^3", "y=\\sqrt{x+1}"];
    const graph = question("graph", t.graph, formulas);
    graph.text = {
      type: "doc",
      content: [
        ...doc(t.graph).content,
        table(["x", "0", "1", "2", "3"], ["y", "1", "3", "9", "27"]),
      ],
    };
    graph.options = graph.options.map((o, i) => ({
      ...o,
      content: para({ type: "math", attrs: { latex: plain(formulas[i]) } }),
    }));
    const code = question("code", t.code, ["4", "*6", "10", "15"]);
    code.text = {
      type: "doc",
      content: [
        ...doc(t.code).content,
        {
          type: "codeBlock",
          attrs: { language: "python" },
          content: [text(PROGRAM)],
        },
      ],
    };
    const devices = question("devices", t.devices[0], t.devices.slice(1));
    const lesson = await klats.create([graph, code, devices], {}, t.title);
    const cls = await api<{ id: string }>("POST", "/api/classes", {
      id: "",
      name: t.className,
      students: CLASS.map((name) => ({ id: "", name })),
    });
    const { code: join } = await api<SittingInfo>("POST", "/api/sittings", {
      testId: lesson,
      classId: cls.id,
    });

    const student = await klats.computer();
    await student.setViewportSize({ width: 1366, height: 768 });
    await student.goto(`${klats.student}/?code=${join}`);
    await student.getByText(CLASS[0], { exact: true }).click();
    await student
      .getByRole("button", { name: m.pick_start({}, locale) })
      .click();
    const next = () =>
      student.getByRole("button", { name: m.test_next({}, locale) }).click();
    const answer = async (heading: string, option: number) => {
      await expect(student.getByText(heading, { exact: true })).toBeVisible();
      await student.locator(".k-tile").nth(option).click();
      await student.mouse.move(0, 0);
    };
    await answer(t.graph, 0);
    await expect(student.locator(".katex").first()).toBeVisible();
    await student.screenshot({ path: shotPath(lang, "formulas") });
    await next();
    await answer(t.code, 1);
    await expect(student.locator(".hljs-keyword").first()).toBeVisible();
    await student.screenshot({ path: shotPath(lang, "code") });
    await until(klats, (live) => live.rows[0]?.cells[1] === "correct");

    await student.context().setOffline(true);
    await next();
    await answer(t.devices[0], 0);
    await answer(t.devices[0], 1);
    await expect(
      student.getByText(m.toast_offline({}, locale), { exact: true }),
    ).toBeVisible();
    await student.screenshot({ path: shotPath(lang, "offline") });

    await api("POST", "/api/sittings/current/end");

    // A test of three topics, each student's set drawn from all of them.
    const topics = t.topics.flatMap(({ tag, total }, i) =>
      Array.from({ length: total }, (_, j) => ({
        ...question(`t${i}q${j}`, `${tag} ${j + 1}`, ["*1", "2"]),
        tags: [tag],
      })),
    );
    const drawn = await klats.create(
      topics,
      { draw: t.topics.map(({ tag, count }) => ({ tag, count })) },
      t.title,
    );
    await teacher.goto(new URL(`/tests/${drawn}`, teacher.url()).href);
    await teacher
      .getByRole("button", { name: m.nav_settings({}, locale) })
      .click();
    const settings = teacher.getByRole("dialog", {
      name: m.settings_title({}, locale),
    });
    await expect(settings.locator(".s-line")).toHaveCount(t.topics.length);
    await dialogShot(settings, lang, "draw");

    const empty = await klats.create([], {}, t.title);
    await teacher.goto(new URL(`/tests/${empty}`, teacher.url()).href);
    await teacher
      .getByRole("button", { name: m.builder_ai({}, locale) })
      .click();
    await teacher
      .getByRole("textbox", { name: m.ai_request_label({}, locale) })
      .fill(t.request);
    const reply = teacher.getByRole("textbox", {
      name: m.ai_reply_label({}, locale),
    });
    await reply.fill(t.reply);
    const ai = teacher.getByRole("dialog");
    await expect(
      ai.getByRole("button", { name: m.paste_add({ count: 5 }, locale) }),
    ).toBeEnabled();
    await reply.evaluate((box) => {
      box.scrollTop = 0;
    });
    await dialogShot(ai, lang, "ai");
  });
}
