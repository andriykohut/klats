/*
 * Every string on the site, Ukrainian first; English has the same shape, so
 * one page renders either language. Body text on the help pages may hold
 * inline markup (code, b) and is rendered with set:html; headings, labels and
 * the front page are plain text.
 */

export type Lang = "uk" | "en";

/**
 * A screen no script can take. It shows as a dashed box with its caption
 * until a capture is saved as src/assets/shots/<lang>/<file>.png; then the
 * capture shows, with the caption as its alt text.
 */
export interface Slot {
  /** The capture's file name, without extension, as listed in SLOTS.md. */
  file: string;
  caption: string;
}

/** The app screens in src/assets/shots/<lang>/. */
export type ShotName =
  | "live"
  | "builder"
  | "student"
  | "results"
  | "formulas"
  | "code"
  | "ai"
  | "draw"
  | "board"
  | "offline";

/** The question types; each has a screen, type-<type>.png, beside the others. */
export type QuestionType =
  | "single"
  | "multi"
  | "truefalse"
  | "grid"
  | "short"
  | "number"
  | "order"
  | "match"
  | "groups"
  | "hotspot"
  | "label"
  | "gaps"
  | "bank"
  | "highlight"
  | "open";

/** A part of the Features page: a heading and the features under it. */
export interface FeatureSection {
  h: string;
  rows: {
    h: string;
    p: string;
    shot: ShotName;
    /** A help page, by its path below the language root, that says more. */
    link?: { text: string; page: string; hash: string };
  }[];
}

const uk = {
  name: "Клац",
  description:
    "Безкоштовна програма для тестів у комп’ютерному класі: без інтернету, без реєстрації й без установлення на учнівські ПК.",
  nav: {
    features: "Можливості",
    install: "Як установити",
    help: "Допомога",
    other: "EN",
  },
  footer: {
    features: "Можливості",
    install: "Як установити",
    firstLesson: "Перший урок",
    faq: "Питання й відповіді",
    github: "GitHub",
  },
  download: {
    win: ["Завантажити для Windows", "Windows 10 і 11"],
    mac: ["Завантажити для macOS", "macOS 13 або новіша"],
    linux: ["Завантажити для Linux", "AppImage"],
    links: {
      win: "Windows",
      mac: "macOS",
      linux: "Linux",
      deb: ".deb",
      offline: "Windows (без інтернету)",
    },
  },
  shots: {
    live: "Журнал тесту наживо: учні, їхні відповіді й події",
    builder: "Редактор тесту з питанням і варіантами відповідей",
    student: "Екран учня з полем для коду тесту",
    results: "Результати класу з оцінками кожного учня",
    formulas: "Питання з таблицею й формулами у відповідях на екрані учня",
    code: "Питання з кодом Python на екрані учня",
    ai: "Вікно «Скласти з ШІ» з відповіддю чат-бота й розпізнаними питаннями",
    draw: "Налаштування тесту: скільки питань з кожного тегу отримає учень",
    board: "Екран для дошки: адреса, код тесту й QR-код",
    offline: "Екран учня без зв’язку: відповіді збережено на комп’ютері",
  } satisfies Record<ShotName, string>,
  front: {
    title: "Клац — тести в комп’ютерному класі",
    h1: "Тести в комп’ютерному класі — без інтернету й реєстрації",
    lead: "Безкоштовна програма для вчителя. Учні відповідають у браузері на шкільних ПК, а ви бачите весь клас наживо й одразу отримуєте оцінки.",
    steps: [
      {
        h: "Складіть тест — або відкрийте старий",
        p: "15 типів питань, формули, малюнки й код. Файли .mtf відкриваються самі.",
        shot: "builder",
      },
      {
        h: "Учні вводять код з дошки",
        p: "Лише браузер, нічого не встановлювати. Працює навіть на старих ПК з Windows 7.",
        shot: "student",
      },
      {
        h: "Стежте за класом наживо",
        p: "Хто що відповів, хто застряг. Додайте час або пересадіть учня за інший ПК.",
        shot: "live",
      },
      {
        h: "Оцінки — одразу",
        p: "12-бальна шкала, бали за тегами, файл Excel.",
        shot: "results",
      },
    ] satisfies { h: string; p: string; shot: ShotName }[],
    more: "А ще",
    cards: [
      [
        "Без інтернету",
        "Усе працює в мережі школи. Зник Wi-Fi — відповіді не губляться.",
      ],
      ["Кожному — свої питання", "Випадковий набір за тегами."],
      ["Без реєстрації", "Дані не залишають школу."],
      ["Безкоштовно", "Відкритий код, ліцензія GPL."],
    ],
  },
  features: {
    title: "Можливості",
    lead: "Усе, що вміє Клац: від першого питання до оцінок у файлі Excel.",
    types: {
      h: "15 типів питань",
      p: "Усі, крім розгорнутої відповіді, Клац перевіряє сам. За частково правильну відповідь можна дати частину балів.",
      alt: "Екран учня з питанням такого типу",
      list: {
        single: ["Одна відповідь", "Учень обирає одну відповідь"],
        multi: ["Кілька відповідей", "Учень позначає всі правильні відповіді"],
        truefalse: [
          "Правда чи неправда",
          "Кілька тверджень, кожне — правда чи неправда",
        ],
        grid: ["Таблиця вибору", "Один вибір у кожному рядку"],
        short: ["Коротка відповідь", "Слово або фраза"],
        number: ["Число", "Точне, з похибкою або діапазон"],
        order: ["Послідовність", "Розставити в правильному порядку"],
        match: ["Відповідності", "З’єднати пари"],
        groups: ["Групування", "Розкласти за групами"],
        hotspot: ["Місце на зображенні", "Клацнути потрібне місце"],
        label: ["Підписи", "Перетягнути підписи на місця"],
        gaps: ["Пропуски в тексті", "Вписати або обрати зі списку"],
        bank: ["Слова в текст", "Перетягнути слова в пропуски"],
        highlight: ["Виділення слів", "Знайти помилки чи потрібні слова"],
        open: ["Розгорнута відповідь", "Перевіряє вчитель"],
      } satisfies Record<QuestionType, [string, string]>,
    },
    sections: [
      {
        h: "Складання тесту",
        rows: [
          {
            h: "Формули, таблиці, зображення й звук",
            p: "Усе це можна додати в питання, а формули, індекси й зображення — ще й у відповіді.",
            shot: "formulas",
          },
          {
            h: "Код із підсвічуванням",
            p: "Python, C++, Pascal, JavaScript, HTML і CSS.",
            shot: "code",
          },
          {
            h: "Питання від будь-якого чат-бота",
            p: "Опишіть тест, вставте запит у чат-бот, а його відповідь — у Клац. Одразу видно, які питання розпізнано.",
            shot: "ai",
            link: { text: "Як скласти тест з ШІ", page: "faq", hash: "ai" },
          },
          {
            h: "Кожному — свої питання",
            p: "Позначте питання тегами й вкажіть, скільки взяти з кожної теми. Кожен учень отримає свій випадковий набір.",
            shot: "draw",
          },
        ],
      },
      {
        h: "Під час уроку",
        rows: [
          {
            h: "Учні заходять за кодом",
            p: "Покажіть на дошці адресу й код або надішліть учням посилання. Підійдуть і шкільні ПК, і телефони.",
            shot: "board",
            link: {
              text: "Урок на телефонах",
              page: "first-lesson",
              hash: "phones",
            },
          },
          {
            h: "Журнал наживо",
            p: "Хто що відповів, хто без зв’язку, хто перейшов в інше вікно. Учневі можна додати 5 хвилин або пересадити його за інший ПК — відповіді збережуться.",
            shot: "live",
          },
          {
            h: "Зник Wi-Fi — тест триває",
            p: "Відповіді зберігаються на комп’ютері учня й надходять до вас, щойно повернеться зв’язок. Інтернет для тесту не потрібен: досить мережі школи.",
            shot: "offline",
          },
        ],
      },
      {
        h: "Після уроку",
        rows: [
          {
            h: "Оцінки й результати за темами",
            p: "Оцінки готові одразу, а бали за тегами показують, що варто повторити. Будь-який бал можна змінити, а весь журнал — експортувати в Excel.",
            shot: "results",
          },
        ],
      },
    ] as FeatureSection[],
    more: "А ще",
    cards: [
      ["Час на тест", "На кожного учня або спільний час завершення."],
      [
        "Проти списування",
        "Перемішуйте питання й відповіді, дозволяйте рух лише вперед.",
      ],
      [
        "Шкала на вибір",
        "12-бальна з вашими порогами, відсотки або «зараховано / не зараховано».",
      ],
      [
        "Підказки й пояснення",
        "Підказка може коштувати балів, а пояснення учні прочитають після тесту або одразу після відповіді.",
      ],
      ["Що бачать учні в кінці", "Оцінку, помилки й пояснення — або нічого."],
      ["Старі тести", "Файли .mtf відкриваються самі."],
      ["Обмін тестами", "Передайте тест колезі файлом .klats."],
      ["Резервна копія", "Тести, класи й результати в одному файлі."],
      ["Кольори", "П’ять палітр для екрана учня."],
    ],
  },
  install: {
    title: "Як установити",
    intro:
      "Клац ставлять лише на комп’ютер учителя. На учнівських ПК нічого встановлювати не треба: учні відкривають тест у браузері, а на старих ПК з Windows 7 підійде Chrome 109 або Firefox 115.",
    toDownload: "Інсталятори для всіх систем — на головній сторінці",
    windows: {
      intro: "Підійде Windows 10 або 11.",
      steps: [
        {
          text: "Завантажте <code>Klats-Setup.exe</code> і запустіть його. Якщо на вашому комп’ютері немає інтернету, завантажте на іншому <code>Klats-Setup-Offline.exe</code> і перенесіть на флешці: цьому інсталятору інтернет не потрібен.",
        },
        {
          text: "Windows може показати синє вікно «Windows захистив ваш ПК»: таке вікно з’являється для нових програм, які ще мало хто завантажував. Натисніть «Докладніше», а потім «Усе одно запустити».",
          slots: [
            {
              file: "windows-smartscreen",
              caption: "Знімок: вікно «Windows захистив ваш ПК»",
            },
            {
              file: "windows-run-anyway",
              caption:
                "Знімок: те саме вікно після «Докладніше», з кнопкою «Усе одно запустити»",
            },
          ],
        },
        {
          text: "Windows спитає, чи дозволити програмі вносити зміни на пристрої. Натисніть «Так»: інсталятор установить Клац для всіх користувачів комп’ютера й налаштує брандмауер, щоб учні могли підключитися.",
          slots: [
            {
              file: "windows-uac",
              caption:
                "Знімок: запит «Дозволити цій програмі вносити зміни на вашому пристрої?»",
            },
          ],
        },
        {
          text: "Пройдіть кроки інсталятора, і Клац з’явиться в меню «Пуск».",
        },
      ] as { text: string; slots?: Slot[] }[],
      admin: {
        h: "Якщо немає прав адміністратора",
        p: "Інсталятор просить прав адміністратора. Якщо їх у вас немає, попросіть шкільного адміністратора:",
        list: [
          "установити Клац на ваш комп’ютер — брандмауер Windows інсталятор налаштує сам;",
          "якщо в школі є інший брандмауер чи антивірус, дозволити в ньому Клацу вхідні з’єднання з локальної мережі;",
          "переконатися, що ваш комп’ютер і учнівські ПК в одній мережі й можуть з’єднуватися між собою.",
        ],
      },
    },
    mac: {
      intro:
        "Потрібна macOS 13 або новіша. Підійде Mac з процесором Apple чи Intel.",
      steps: [
        { text: "Завантажте <code>Klats.dmg</code> і відкрийте його." },
        {
          text: "Перетягніть Клац у папку «Програми».",
          slots: [
            {
              file: "mac-dmg",
              caption: "Знімок: вікно Klats.dmg з Клацом і папкою «Програми»",
            },
          ],
        },
        {
          text: "Відкрийте Клац із папки «Програми». Першого разу macOS не дасть його відкрити, бо програма не має підпису Apple. Закрийте повідомлення — лише не переносьте Клац у Смітник.",
          slots: [
            {
              file: "mac-not-opened",
              caption: "Знімок: повідомлення macOS, що Клац не відкрито",
            },
          ],
        },
        {
          text: "Відкрийте «Системні параметри» → «Приватність і безпека», прокрутіть донизу й натисніть «Усе одно відкрити» біля рядка про Клац.",
          slots: [
            {
              file: "mac-privacy",
              caption:
                "Знімок: «Приватність і безпека» з кнопкою «Усе одно відкрити»",
            },
          ],
        },
        {
          text: "Ще раз натисніть «Усе одно відкрити» й уведіть пароль від Mac. Далі Клац відкриватиметься як звичайна програма.",
        },
      ] as { text: string; slots?: Slot[] }[],
    },
    linux: {
      intro:
        "Клац працює на Ubuntu 24.04, Linux Mint 22, Debian 13, Fedora 40 і новіших версіях, на комп’ютерах з 64-бітним процесором Intel чи AMD. Виберіть один із двох файлів:",
      options: [
        "<b>Пакет .deb</b> — для Ubuntu, Linux Mint і Debian. Відкрийте <code>klats_amd64.deb</code> у програмі встановлення або виконайте в терміналі <code>sudo apt install ./klats_amd64.deb</code>. Клац з’явиться в меню програм.",
        "<b>AppImage</b> — для будь-якої з цих систем, зокрема Fedora, і працює без установлення. Дозвольте файлу <code>Klats-x86_64.AppImage</code> запускатися як програмі (у його властивостях або командою <code>chmod +x Klats-x86_64.AppImage</code>) і запустіть його.",
      ],
    },
    uninstall: {
      h: "Як видалити Клац",
      list: [
        "<b>Windows.</b> Видаліть Клац у «Параметрах» → «Програми», як будь-яку іншу програму. Наприкінці програма видалення спитає: «Також видалити мої тести й результати?» Якщо відповісти «Так», вона видалить папку даних того користувача, який видаляє Клац, — <code>%AppData%\\Klats</code>: усі тести, класи, результати й налаштування. Типово вибрано «Ні»: тоді дані лишаються, і їх знову побачить Клац, якщо встановити його ще раз. Резервні копії, збережені в інших папках, не видаляються.",
        "<b>Mac.</b> Перетягніть Клац із папки «Програми» в Смітник. Дані лишаються в папці <code>~/Library/Application Support/Klats</code>; видаліть її, якщо вони вже не потрібні.",
        "<b>Linux.</b> Пакет видаляють командою <code>sudo apt remove klats</code>, а AppImage — як звичайний файл. Дані лишаються в папці <code>~/.local/share/klats</code>.",
      ],
    },
    next: "Далі: перший урок",
  },
  firstLesson: {
    title: "Перший урок",
    intro: "Від установлення до перших оцінок — десять кроків.",
    steps: [
      {
        text: "Установіть Клац на свій комп’ютер — як саме, читайте в розділі «Як установити».",
      },
      {
        text: "Підключіть комп’ютер до тієї самої мережі, що й учнівські ПК, і відкрийте Клац.",
      },
      {
        text: "У розділі «Класи» натисніть «Новий клас» і вставте список учнів з Excel або журналу.",
      },
      {
        text: "У розділі «Мої тести» натисніть «Новий тест» і додайте питання — або натисніть «Відкрити» й виберіть готовий файл .klats чи .mtf.",
        shot: "builder",
      },
      {
        text: "Позначте правильні відповіді, за бажання додайте підказки й пояснення, а в «Налаштуваннях тесту» задайте час і шкалу оцінок.",
      },
      { text: "Натисніть «Запустити тест» і виберіть клас." },
      {
        text: "Натисніть «Показати на дошці»: там з’являться адреса для учнів і код тесту.",
      },
      {
        text: "Учні відкривають адресу в браузері, вводять код і обирають своє ім’я.",
        shot: "student",
      },
      {
        text: "Стежте за класом наживо: хто що відповів, хто без зв’язку, кому додати часу.",
        shot: "live",
      },
      {
        text: "Коли всі допишуть, натисніть «Завершити тест», а потім «Переглянути результати»: оцінки вже там, і їх можна експортувати в Excel.",
        shot: "results",
      },
    ] as { text: string; shot?: ShotName }[],
    phones: {
      h: "Урок на телефонах",
      p: "Учні можуть писати тест і на своїх телефонах. Для цього телефони мають бути в одній мережі з вашим комп’ютером.",
      list: [
        "<b>Шкільний Wi-Fi.</b> Підключіть комп’ютер і телефони до тієї самої мережі. Гостьовий Wi-Fi часто не пускає пристрої один до одного, тож краще основна мережа школи.",
        "<b>Свій роутер.</b> Якщо шкільного Wi-Fi немає, підійде звичайний домашній роутер: увімкніть його в класі й підключіть до нього комп’ютер і телефони. Інтернет для тесту не потрібен.",
        "<b>Не роздавайте Wi-Fi з ноутбука чи телефона.</b> Мобільна точка доступу Windows приймає щонайбільше 8 пристроїв, а телефон зазвичай 5–10, тож на цілий клас не вистачить.",
      ],
      scan: "Учні наводять камеру телефона на QR-код на дошці — і тест відкривається вже з кодом.",
    },
  },
  faq: {
    title: "Питання й відповіді",
    connect: {
      h: "Учні не можуть підключитися",
      p: "Найчастіше причина в одному з такого:",
      list: [
        "<b>Інша мережа.</b> Ваш комп’ютер і учнівські ПК мають бути в одній мережі. Гостьовий Wi-Fi часто не пускає пристрої один до одного, тож підключайтеся до тієї самої мережі, що й клас. Якщо комп’ютер підключений до кількох мереж, у «Налаштування → Мережа» оберіть ту, де учнівські ПК.",
        "<b>Брандмауер.</b> На Windows інсталятор сам дозволяє учнівським ПК підключатися. Якщо в школі є інший брандмауер чи антивірус, дозвольте в ньому Клац. На Mac, якщо macOS спитає про вхідні з’єднання, натисніть «Дозволити». На Linux з увімкненим брандмауером відкрийте в ньому порт Клацу.",
        "<b>Зайнятий порт.</b> Якщо порт Клацу вже зайняла інша програма, угорі вікна з’явиться попередження. Вкажіть інший номер у «Налаштування → Порт» і перезапустіть Клац.",
        "<b>Помилка в адресі.</b> Учні мають ввести адресу точно так, як на дошці, разом із числом після двокрапки, якщо воно є.",
      ],
    },
    data: {
      h: "Де зберігаються тести й результати?",
      p: "На вашому комп’ютері, у папці даних Клацу. В інтернет нічого не потрапляє.",
      list: [
        "Windows: <code>%AppData%\\Klats</code>",
        "macOS: <code>~/Library/Application Support/Klats</code>",
        "Linux: <code>~/.local/share/klats</code>, а якщо задано змінну <code>XDG_DATA_HOME</code> — <code>$XDG_DATA_HOME/klats</code>",
      ],
      backup:
        "Щоб зберегти копію всього або перенести дані на інший комп’ютер, відкрийте «Налаштування → Резервна копія».",
    },
    ai: {
      h: "Чи може тест скласти штучний інтелект?",
      p: "Так. Будь-який чат-бот зі штучним інтелектом, навіть безплатний, може написати питання так, щоб Клац їх прочитав.",
      steps: [
        "У тесті натисніть «Скласти з ШІ», опишіть, який тест потрібен (тему, клас, кількість питань, чи додати підказки й пояснення), і натисніть «Копіювати запит».",
        "Вставте запит у чат-бот і надішліть.",
        "Скопіюйте відповідь чат-бота кнопкою копіювання на блоці коду й вставте її в поле нижче.",
        "Праворуч одразу видно, які питання розпізнано, а які рядки пропущено й чому. Натисніть «Додати».",
      ],
      note: "Перед уроком перегляньте питання: чат-боти помиляються. Так можна скласти питання всіх типів, крім тих, що із зображенням.",
    },
    update: {
      h: "Як оновити Клац?",
      p: "Завантажте нову версію й установіть її так само, як першу: на Windows — поверх старої, на Mac — замінивши Клац у папці «Програми», на Linux — новим пакетом .deb або новим файлом AppImage. Тести й результати залишаться на місці.",
      link: "Завантажити нову версію",
    },
    check: {
      h: "Як Клац дізнається про нову версію?",
      paras: [
        "Раз на день Клац дізнається на GitHub, чи вийшла нова версія. Нічого про вас чи школу не надсилається, а поки триває тест, Клац нічого не перевіряє.",
        "Коли вийде нова версія, угорі вікна з’явиться «Нова версія» з посиланням на цей сайт. Сам Клац нічого не оновлює.",
        "Щоб не перевіряти оновлень, вимкніть «Перевіряти оновлення» в «Налаштування → Про програму».",
      ],
    },
  },
};

const en: typeof uk = {
  name: "Klats",
  description:
    "A free program for tests in the computer lab: no internet, no sign-up and nothing to install on the students’ PCs.",
  nav: {
    features: "Features",
    install: "How to install",
    help: "Help",
    other: "УК",
  },
  footer: {
    features: "Features",
    install: "How to install",
    firstLesson: "First lesson",
    faq: "Questions and answers",
    github: "GitHub",
  },
  download: {
    win: ["Download for Windows", "Windows 10 and 11"],
    mac: ["Download for macOS", "macOS 13 or newer"],
    linux: ["Download for Linux", "AppImage"],
    links: {
      win: "Windows",
      mac: "macOS",
      linux: "Linux",
      deb: ".deb",
      offline: "Windows (offline)",
    },
  },
  shots: {
    live: "The live journal: students, their answers and events",
    builder: "The test editor with a question and its choices",
    student: "The student screen with the test code field",
    results: "Class results with each student’s grade",
    formulas:
      "A question with a table and formula answers on the student screen",
    code: "A question with Python code on the student screen",
    ai: "The “Write with AI” window with a chatbot’s reply and the questions found in it",
    draw: "Test settings: how many questions of each tag a student gets",
    board: "The board screen: the address, the test code and a QR code",
    offline: "The student screen offline: answers are kept on the computer",
  },
  front: {
    title: "Klats — tests in the computer lab",
    h1: "Tests in the computer lab — no internet, no sign-up",
    lead: "A free program for the teacher. Students answer in a browser on the school PCs, while you watch the whole class live and get the grades straight away.",
    steps: [
      {
        h: "Build a test — or open an old one",
        p: "15 question types, formulas, pictures and code. .mtf files just open.",
        shot: "builder",
      },
      {
        h: "Students type the code from the board",
        p: "Just a browser, nothing to install. Works even on old Windows 7 PCs.",
        shot: "student",
      },
      {
        h: "Watch the class live",
        p: "Who answered what, who is stuck. Add time or move a student to another PC.",
        shot: "live",
      },
      {
        h: "Grades straight away",
        p: "The 12-point scale, scores by tag, an Excel file.",
        shot: "results",
      },
    ],
    more: "And also",
    cards: [
      [
        "No internet",
        "Everything runs on the school network. Wi-Fi drops, answers stay.",
      ],
      ["Questions of their own", "A random set by tag."],
      ["No sign-up", "Data never leaves the school."],
      ["Free", "Open source, GPL licence."],
    ],
  },
  features: {
    title: "Features",
    lead: "Everything Klats can do, from the first question to grades in an Excel file.",
    types: {
      h: "15 question types",
      p: "Klats checks them all itself, except the written answer. A partly right answer can earn partial credit.",
      alt: "The student screen with a question of this type",
      list: {
        single: ["One answer", "The student picks one answer"],
        multi: ["Several answers", "The student ticks every correct answer"],
        truefalse: ["True or false", "Several statements, each true or false"],
        grid: ["Choice grid", "One choice in each row"],
        short: ["Short answer", "A word or phrase"],
        number: ["Number", "Exact, with a tolerance or a range"],
        order: ["Ordering", "Put in the right order"],
        match: ["Matching", "Connect the pairs"],
        groups: ["Grouping", "Sort into groups"],
        hotspot: ["Spot on an image", "Click the right spot"],
        label: ["Labels", "Drag labels into place"],
        gaps: ["Gaps in text", "Type in or pick from a list"],
        bank: ["Words into text", "Drag words into the gaps"],
        highlight: ["Highlight words", "Find mistakes or the right words"],
        open: ["Written answer", "Checked by the teacher"],
      },
    },
    sections: [
      {
        h: "Building a test",
        rows: [
          {
            h: "Formulas, tables, pictures and sound",
            p: "Questions can hold all of these. Answers can hold formulas, sub- and superscripts and pictures too.",
            shot: "formulas",
          },
          {
            h: "Highlighted code",
            p: "Python, C++, Pascal, JavaScript, HTML and CSS.",
            shot: "code",
          },
          {
            h: "Questions from any chatbot",
            p: "Describe the test, paste the prompt into a chatbot and its reply into Klats. You see at once which questions were recognised.",
            shot: "ai",
            link: {
              text: "How to write a test with AI",
              page: "faq",
              hash: "ai",
            },
          },
          {
            h: "Questions of their own",
            p: "Tag the questions and say how many to take from each topic. Every student gets a random set of their own.",
            shot: "draw",
          },
        ],
      },
      {
        h: "During the lesson",
        rows: [
          {
            h: "Students join with a code",
            p: "Show the address and the code on the board, or send students a link. School PCs and phones both work.",
            shot: "board",
            link: {
              text: "A lesson on phones",
              page: "first-lesson",
              hash: "phones",
            },
          },
          {
            h: "A live journal",
            p: "Who answered what, who is offline, who switched to another window. Give a student 5 more minutes or move them to another PC, and their answers stay.",
            shot: "live",
          },
          {
            h: "Wi-Fi drops, the test goes on",
            p: "Answers are kept on the student’s computer and reach you as soon as the connection is back. The test needs no internet, only the school network.",
            shot: "offline",
          },
        ],
      },
      {
        h: "After the lesson",
        rows: [
          {
            h: "Grades and results by topic",
            p: "Grades are ready straight away, and the scores by tag show what to go over again. You can change the points of any answer and export the whole journal to Excel.",
            shot: "results",
          },
        ],
      },
    ],
    more: "And also",
    cards: [
      ["Time limits", "For each student, or one end time for all."],
      [
        "Harder to copy",
        "Shuffle the questions and answers, and let students only go forward.",
      ],
      [
        "Your grading scale",
        "The 12-point scale with your thresholds, percent, or pass/fail.",
      ],
      [
        "Hints and explanations",
        "A hint can cost points, and students read the explanations after the test or right after each answer.",
      ],
      [
        "What students see at the end",
        "The grade, the mistakes and the explanations, or nothing.",
      ],
      ["Old tests", ".mtf files just open."],
      ["Sharing tests", "Pass a test to a colleague as a .klats file."],
      ["Backup", "Tests, classes and results in one file."],
      ["Colours", "Five palettes for the student screen."],
    ],
  },
  install: {
    title: "How to install",
    intro:
      "Klats goes on the teacher’s computer only. Nothing is installed on the students’ PCs: they open the test in a browser, and old Windows 7 PCs can use Chrome 109 or Firefox 115.",
    toDownload: "Installers for every system are on the front page",
    windows: {
      intro: "Windows 10 or 11 will do.",
      steps: [
        {
          text: "Download <code>Klats-Setup.exe</code> and run it. If your computer has no internet, download the offline installer, <code>Klats-Setup-Offline.exe</code>, on another computer and bring it over on a USB stick.",
        },
        {
          text: "Windows may show a blue “Windows protected your PC” window: it appears for new programs that few people have downloaded yet. Click “More info”, then “Run anyway”.",
          slots: [
            {
              file: "windows-smartscreen",
              caption: "Screenshot: the “Windows protected your PC” window",
            },
            {
              file: "windows-run-anyway",
              caption:
                "Screenshot: the same window after “More info”, with the “Run anyway” button",
            },
          ],
        },
        {
          text: "Windows asks whether to allow the app to make changes to the device. Click “Yes”: the installer sets Klats up for every user of the computer and opens the firewall so students can connect.",
          slots: [
            {
              file: "windows-uac",
              caption:
                "Screenshot: the “Do you want to allow this app to make changes to your device?” prompt",
            },
          ],
        },
        {
          text: "Go through the installer’s steps, and Klats appears in the Start menu.",
        },
      ],
      admin: {
        h: "Without admin rights",
        p: "The installer asks for admin rights. If you don’t have them, ask the school’s IT person to:",
        list: [
          "install Klats on your computer — the installer sets up the Windows firewall itself;",
          "if the school runs another firewall or antivirus, allow Klats incoming connections from the local network in it;",
          "check that your computer and the students’ PCs are on one network and can reach each other.",
        ],
      },
    },
    mac: {
      intro:
        "You need macOS 13 or newer, on a Mac with an Apple or Intel chip.",
      steps: [
        { text: "Download <code>Klats.dmg</code> and open it." },
        {
          text: "Drag Klats into the Applications folder.",
          slots: [
            {
              file: "mac-dmg",
              caption:
                "Screenshot: the Klats.dmg window with Klats and the Applications folder",
            },
          ],
        },
        {
          text: "Open Klats from Applications. The first time, macOS won’t open it, because the app isn’t signed with Apple. Close the message — just don’t move Klats to the Trash.",
          slots: [
            {
              file: "mac-not-opened",
              caption: "Screenshot: macOS saying Klats was not opened",
            },
          ],
        },
        {
          text: "Open System Settings → Privacy & Security, scroll down and click “Open Anyway” next to the line about Klats.",
          slots: [
            {
              file: "mac-privacy",
              caption:
                "Screenshot: Privacy & Security with the “Open Anyway” button",
            },
          ],
        },
        {
          text: "Click “Open Anyway” once more and enter your Mac password. From then on Klats opens like any other app.",
        },
      ],
    },
    linux: {
      intro:
        "Klats runs on Ubuntu 24.04, Linux Mint 22, Debian 13, Fedora 40 and newer, on computers with a 64-bit Intel or AMD processor. Pick one of two files:",
      options: [
        "<b>The .deb package</b>, for Ubuntu, Linux Mint and Debian. Open <code>klats_amd64.deb</code> in the software installer, or run <code>sudo apt install ./klats_amd64.deb</code> in a terminal. Klats appears in the app menu.",
        "<b>The AppImage</b>, for any of these systems, Fedora included, and it runs without installing. Allow <code>Klats-x86_64.AppImage</code> to run as a program (in its properties, or with <code>chmod +x Klats-x86_64.AppImage</code>) and run it.",
      ],
    },
    uninstall: {
      h: "How to uninstall Klats",
      list: [
        "<b>Windows.</b> Remove Klats in Settings → Apps, like any other program. At the end the uninstaller asks “Also delete my tests and results?” Answer “Yes”, and it deletes the data folder of the user who uninstalls, <code>%AppData%\\Klats</code>: all tests, classes, results and settings. “No” is the default: the data stays, and Klats finds it again if you reinstall. Backups saved in other folders are never deleted.",
        "<b>Mac.</b> Drag Klats from Applications to the Trash. The data stays in <code>~/Library/Application Support/Klats</code>; delete that folder if you no longer need it.",
        "<b>Linux.</b> Remove the package with <code>sudo apt remove klats</code>, and the AppImage like any file. The data stays in <code>~/.local/share/klats</code>.",
      ],
    },
    next: "Next: the first lesson",
  },
  firstLesson: {
    title: "First lesson",
    intro: "From installing to the first grades in ten steps.",
    steps: [
      {
        text: "Install Klats on your computer — see “How to install” for how.",
      },
      {
        text: "Connect the computer to the same network as the students’ PCs, and open Klats.",
      },
      {
        text: "In “Classes”, click “New class” and paste the list of students from Excel or the class register.",
      },
      {
        text: "In “My tests”, click “New test” and add questions — or click “Open” and pick a ready .klats or .mtf file.",
        shot: "builder",
      },
      {
        text: "Mark the right answers, add hints and explanations if you like, and set the time and the grading scale in the test settings.",
      },
      { text: "Click “Start test” and pick the class." },
      {
        text: "Click “Show on the board”: the student address and the test code appear there.",
      },
      {
        text: "Students open the address in a browser, type the code and choose their name.",
        shot: "student",
      },
      {
        text: "Watch the class live: who answered what, who is offline, who needs more time.",
        shot: "live",
      },
      {
        text: "When everyone is done, click “End the test”, then “See the results”: the grades are there, ready to export to Excel.",
        shot: "results",
      },
    ],
    phones: {
      h: "A lesson on phones",
      p: "Students can also take a test on their own phones. The phones must be on the same network as your computer.",
      list: [
        "<b>School Wi-Fi.</b> Connect the computer and the phones to the same network. Guest Wi-Fi often keeps devices from reaching each other, so the school’s main network works better.",
        "<b>Your own router.</b> If the school has no Wi-Fi, an ordinary home router will do: switch it on in the classroom and connect the computer and the phones to it. The test needs no internet.",
        "<b>Don’t share Wi-Fi from a laptop or a phone.</b> A Windows mobile hotspot takes 8 devices at most, and a phone usually 5–10, which isn’t enough for a whole class.",
      ],
      scan: "Students point their phone camera at the QR code on the board, and the test opens with its code already filled in.",
    },
  },
  faq: {
    title: "Questions and answers",
    connect: {
      h: "Students can’t connect",
      p: "Most often it is one of these:",
      list: [
        "<b>A different network.</b> Your computer and the students’ PCs must be on one network. Guest Wi-Fi often keeps devices from reaching each other, so join the same network as the class. If the computer is on several networks, pick the students’ one in Settings → Network.",
        "<b>The firewall.</b> On Windows, the installer lets the students’ PCs connect. If the school runs another firewall or antivirus, allow Klats in it. On a Mac, if macOS asks about incoming connections, click “Allow”. On Linux with a firewall turned on, open Klats’ port in it.",
        "<b>A busy port.</b> If another program already holds Klats’ port, a warning shows at the top of the window. Enter another number in Settings → Port and restart Klats.",
        "<b>A typo in the address.</b> Students must type the address exactly as on the board, with the number after the colon, if there is one.",
      ],
    },
    data: {
      h: "Where are tests and results kept?",
      p: "On your computer, in Klats’ data folder. Nothing goes to the internet.",
      list: [
        "Windows: <code>%AppData%\\Klats</code>",
        "macOS: <code>~/Library/Application Support/Klats</code>",
        "Linux: <code>~/.local/share/klats</code>, or <code>$XDG_DATA_HOME/klats</code> when <code>XDG_DATA_HOME</code> is set",
      ],
      backup:
        "To keep a copy of everything or move the data to another computer, use Settings → Backup.",
    },
    ai: {
      h: "Can AI write a test?",
      p: "Yes. Any AI chatbot, free ones included, can write questions in a form Klats reads.",
      steps: [
        "In a test, click “Write with AI”, describe the test you need (the topic, the class, how many questions, whether to add hints and explanations), and click “Copy the prompt”.",
        "Paste the prompt into the chatbot and send it.",
        "Copy the chatbot’s reply with the copy button on its code block, and paste it into the box below.",
        "The right side shows at once which questions were recognised, and which lines were left out and why. Click “Add”.",
      ],
      note: "Check the questions before the lesson: chatbots make mistakes. Every question type works this way except those with a picture.",
    },
    update: {
      h: "How do I update Klats?",
      p: "Download the new version and install it like the first: on Windows over the old one, on a Mac by replacing Klats in Applications, on Linux with the new .deb package or the new AppImage file. Your tests and results stay where they are.",
      link: "Download the new version",
    },
    check: {
      h: "How does Klats know about a new version?",
      paras: [
        "Once a day, Klats asks GitHub whether a new version is out. Nothing about you or the school is sent, and nothing is checked while a test runs.",
        "When a new version is out, “New version” shows at the top of the window, with a link to this site. Klats never updates itself.",
        "To stop the checks, turn off “Check for updates” in Settings → About.",
      ],
    },
  },
};

export const strings: Record<Lang, typeof uk> = { uk, en };
