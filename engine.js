/* Бункер — рушій гри: контент, генерація персонажів, розрахунок фіналу.
   Чиста логіка без DOM. Працює і в браузері (window.BunkerEngine), і в Node (module.exports). */
(function (root) {
  "use strict";

  // ---------- Випадковість із зерном (однакова на всіх телефонах) ----------
  function hashStr(s) {
    let h = 1779033703 ^ s.length;
    for (let i = 0; i < s.length; i++) {
      h = Math.imul(h ^ s.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return (h >>> 0) || 1;
  }
  function rng(seed) {
    let a = typeof seed === "number" ? seed >>> 0 : hashStr(String(seed));
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const int = (r, a, b) => a + Math.floor(r() * (b - a + 1));
  const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
  function wpick(r, arr) {
    const tot = arr.reduce((s, x) => s + (x.w || 1), 0);
    let x = r() * tot;
    for (const it of arr) { x -= it.w || 1; if (x <= 0) return it; }
    return arr[arr.length - 1];
  }
  function shuffle(r, arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // ---------- Навички (модель світу) ----------
  const TAGS = {
    med: "Медицина", tech: "Техніка", food: "Їжа", sec: "Безпека", psy: "Люди",
    sci: "Наука", build: "Будівництво", wild: "Виживання", comm: "Зв'язок", trans: "Транспорт",
  };
  const TAG_HINT = {
    med: "лікування, ліки, догляд",
    tech: "генератор, вентиляція, ремонт",
    food: "запаси, кухня, вирощування",
    sec: "захист, сила, зброя",
    psy: "мораль, конфлікти, лідерство",
    sci: "радіація, хімія, вода",
    build: "житло, укріплення",
    wild: "полювання, орієнтування, вода на поверхні",
    comm: "радіо, пошук інших людей",
    trans: "техніка для переїздів",
  };

  // ---------- Професії ----------
  // name: [чол, жін]; main: головна навичка; tags: базові рівні; start: вік початку кар'єри
  const PROFESSIONS = [
    { id: "surgeon", name: ["Хірург", "Хірургиня"], main: "med", tags: { med: 3 }, min: 29, max: 66, start: 26, degree: true,
      specs: [{ n: "травматолог" }, { n: "військово-польовий", tags: { sec: 1 } }, { n: "кардіохірург" }] },
    { id: "nurse", name: ["Медбрат", "Медсестра"], main: "med", tags: { med: 2, psy: 1 }, min: 20, max: 62, start: 19,
      specs: [{ n: "реанімація" }, { n: "приймальне відділення" }, { n: "хоспіс", tags: { psy: 1 } }] },
    { id: "pharm", name: ["Фармацевт", "Фармацевтка"], main: "sci", tags: { sci: 2, med: 1 }, min: 23, max: 66, start: 22, degree: true },
    { id: "vet", name: ["Ветеринар", "Ветеринарка"], main: "med", tags: { med: 2, food: 1 }, min: 24, max: 66, start: 23, degree: true,
      specs: [{ n: "сільська практика", tags: { wild: 1 } }, { n: "міська клініка" }] },
    { id: "elec", name: ["Інженер-електрик", "Інженерка-електрикиня"], main: "tech", tags: { tech: 3 }, min: 23, max: 64, start: 22, degree: true,
      specs: [{ n: "енергомережі" }, { n: "дизель-генератори" }, { n: "сонячні станції" }] },
    { id: "mech", name: ["Автомеханік", "Автомеханікиня"], main: "tech", tags: { tech: 2, trans: 1 }, min: 18, max: 66, start: 17 },
    { id: "agro", name: ["Агроном", "Агрономка"], main: "food", tags: { food: 3, sci: 1 }, min: 23, max: 67, start: 22, degree: true,
      specs: [{ n: "тепличне господарство" }, { n: "польові культури" }] },
    { id: "cook", name: ["Кухар", "Кухарка"], main: "food", tags: { food: 2, psy: 1 }, min: 18, max: 66, start: 17,
      specs: [{ n: "шкільна їдальня" }, { n: "ресторан" }, { n: "армійська кухня", tags: { sec: 1 } }] },
    { id: "farmer", name: ["Фермер", "Фермерка"], main: "food", tags: { food: 2, build: 1, wild: 1 }, min: 20, max: 72, start: 16 },
    { id: "police", name: ["Поліцейський", "Поліцейська"], main: "sec", tags: { sec: 2, psy: 1 }, min: 21, max: 60, start: 20,
      specs: [{ n: "патрульна служба" }, { n: "слідчий відділ", tags: { psy: 1 } }] },
    { id: "soldier", name: ["Військовий", "Військова"], main: "sec", tags: { sec: 3, wild: 1 }, min: 19, max: 58, start: 18,
      specs: [{ n: "піхота" }, { n: "сапер", tags: { tech: 1 } }, { n: "бойовий медик", tags: { med: 1 } }] },
    { id: "psych", name: ["Психолог", "Психологиня"], main: "psy", tags: { psy: 3 }, min: 24, max: 72, start: 23, degree: true,
      specs: [{ n: "кризова допомога" }, { n: "сімейна терапія" }] },
    { id: "teacher", name: ["Вчитель", "Вчителька"], main: "psy", tags: { psy: 2, sci: 1 }, min: 22, max: 70, start: 21, degree: true,
      specs: [{ n: "фізика" }, { n: "біологія" }, { n: "молодші класи" }] },
    { id: "chem", name: ["Хімік", "Хімікиня"], main: "sci", tags: { sci: 3 }, min: 23, max: 70, start: 22, degree: true,
      specs: [{ n: "водопідготовка" }, { n: "радіохімія" }, { n: "лабораторія заводу" }] },
    { id: "builder", name: ["Будівельник", "Будівельниця"], main: "build", tags: { build: 3 }, min: 18, max: 63, start: 17,
      specs: [{ n: "муляр" }, { n: "покрівельник" }, { n: "бригадир", tags: { psy: 1 } }] },
    { id: "arch", name: ["Архітектор", "Архітекторка"], main: "build", tags: { build: 2, sci: 1 }, min: 24, max: 72, start: 23, degree: true },
    { id: "radio", types: ["command", "metro", "lab"], name: ["Радіотехнік", "Радіотехнікиня"], main: "comm", tags: { comm: 3, tech: 1 }, min: 20, max: 68, start: 19 },
    { id: "pilot", name: ["Пілот", "Пілотка"], main: "trans", tags: { trans: 3, comm: 1 }, min: 25, max: 62, start: 23,
      specs: [{ n: "цивільна авіація" }, { n: "гелікоптери" }, { n: "аграрна авіація", tags: { food: 1 } }] },
    { id: "trucker", name: ["Далекобійник", "Далекобійниця"], main: "trans", tags: { trans: 2, wild: 1 }, min: 21, max: 66, start: 20 },
    { id: "rescuer", name: ["Рятувальник ДСНС", "Рятувальниця ДСНС"], main: "wild", tags: { wild: 2, med: 1, sec: 1 }, min: 20, max: 56, start: 19 },
    { id: "ranger", name: ["Єгер", "Єгерка"], main: "wild", tags: { wild: 3, food: 1 }, min: 20, max: 70, start: 19 },
    { id: "dev", name: ["Програміст", "Програмістка"], main: "comm", tags: { comm: 1, tech: 1 }, min: 18, max: 55, start: 17,
      specs: [{ n: "бекенд" }, { n: "мобільні застосунки" }, { n: "кібербезпека" }] },
    { id: "blogger", name: ["Блогер", "Блогерка"], main: "psy", tags: { psy: 1 }, min: 18, max: 40, start: 16,
      specs: [{ n: "кулінарний канал", tags: { food: 1 } }, { n: "тревел-влоги", tags: { wild: 1 } }, { n: "стендап" }] },
    { id: "lawyer", name: ["Юрист", "Юристка"], main: "psy", tags: { psy: 1 }, min: 23, max: 68, start: 22, degree: true },
    { id: "account", name: ["Бухгалтер", "Бухгалтерка"], main: "food", tags: { food: 1 }, min: 20, max: 68, start: 19, degree: true },
    { id: "priest", name: ["Священник", "Капеланка"], main: "psy", tags: { psy: 2 }, min: 25, max: 75, start: 24 },
  // --- нові професії (0.9): прогалини + сумнівні; слабкі компенсуються прихованими рисами ---
    { id: "weld", name: ["Зварювальник", "Зварювальниця"], main: "build", tags: { build: 2, tech: 1 }, min: 19, max: 64, start: 18 },
    { id: "plumb", name: ["Сантехнік", "Сантехнікиня"], main: "build", tags: { build: 1, tech: 1, sci: 1 }, min: 19, max: 68, start: 18 },
    { id: "miner", name: ["Шахтар", "Шахтарка"], main: "build", tags: { build: 2, sec: 1 }, min: 19, max: 58, start: 18 },
    { id: "tower", name: ["Монтажник веж зв'язку", "Монтажниця веж зв'язку"], main: "comm", tags: { comm: 2, build: 1 }, min: 20, max: 60, start: 19 },
    { id: "disp", name: ["Диспетчер служби 112", "Диспетчерка служби 112"], main: "comm", tags: { comm: 1, psy: 1 }, min: 20, max: 62, start: 19 },
    { id: "dentist", name: ["Стоматолог", "Стоматологиня"], main: "med", tags: { med: 2 }, min: 24, max: 68, start: 23, degree: true },
    { id: "epid", name: ["Епідеміолог", "Епідеміологиня"], main: "sci", tags: { sci: 2, med: 1 }, min: 25, max: 70, start: 24, degree: true },
    { id: "geo", name: ["Геолог", "Геологиня"], main: "sci", tags: { sci: 1, wild: 1 }, min: 23, max: 70, start: 22, degree: true },
    { id: "train", name: ["Машиніст потяга", "Машиністка потяга"], main: "trans", tags: { trans: 1, tech: 1 }, min: 22, max: 62, start: 21 },
    { id: "sailor", name: ["Моряк траулера", "Морячка траулера"], main: "food", tags: { food: 1, wild: 1 }, min: 19, max: 63, start: 18,
      specs: [{ n: "матрос" }, { n: "штурман", tags: { trans: 1 } }] },
    { id: "bee", name: ["Пасічник", "Пасічниця"], main: "food", tags: { food: 2 }, min: 20, max: 78, start: 18 },
    { id: "k9", name: ["Кінолог", "Кінологиня"], main: "sec", tags: { sec: 1, wild: 1 }, min: 20, max: 60, start: 19 },
    { id: "physprof", name: ["Професор фізики", "Професорка фізики"], main: "sci", tags: { sci: 3 }, min: 35, max: 78, start: 23, degree: true },
    { id: "fitness", name: ["Фітнес-тренер", "Фітнес-тренерка"], main: "sec", tags: { sec: 1 }, min: 19, max: 50, start: 18 },
    { id: "escort", name: ["Жиголо", "Повія"], main: "psy", tags: { psy: 1 }, min: 19, max: 48, start: 18 },
    { id: "astro", name: ["Астролог", "Астрологиня"], main: "psy", tags: {}, min: 20, max: 75, start: 19 },
    { id: "dealer", name: ["Барига", "Барига"], main: "comm", tags: { comm: 1 }, min: 19, max: 55, start: 17 },
    { id: "bandit", name: ["Бандит", "Бандитка"], main: "sec", tags: { sec: 2 }, min: 20, max: 60, start: 18 },
    { id: "somm", name: ["Сомельє", "Сомельє"], main: "food", tags: { food: 1 }, min: 23, max: 70, start: 21 },
    { id: "tamada", name: ["Тамада", "Тамада"], main: "psy", tags: { psy: 1 }, min: 25, max: 75, start: 20 },
    { id: "deputy", name: ["Депутат міськради", "Депутатка міськради"], main: "psy", tags: { psy: 1 }, min: 28, max: 75, start: 27 },
    { id: "collector", name: ["Колектор", "Колекторка"], main: "sec", tags: { sec: 1 }, min: 21, max: 55, start: 20 },
    { id: "model", name: ["Модель", "Модель"], main: "psy", tags: {}, min: 18, max: 35, start: 16 },
    { id: "dj", name: ["Діджей", "Діджейка"], main: "tech", tags: { tech: 1 }, min: 19, max: 50, start: 17 },
    { id: "barista", name: ["Бариста", "Бариста"], main: "food", tags: { food: 1 }, min: 18, max: 45, start: 17 },
    { id: "market", name: ["Торговець на ринку", "Торговка на ринку"], main: "food", tags: { food: 1 }, min: 25, max: 75, start: 18 },
    { id: "courier", name: ["Кур'єр доставки", "Кур'єрка доставки"], main: "trans", tags: { trans: 1 }, min: 18, max: 45, start: 17 },
    { id: "mallguard", name: ["Охоронець ТЦ", "Охоронниця ТЦ"], main: "sec", tags: { sec: 1 }, min: 20, max: 65, start: 19 },
    { id: "psychic", name: ["Екстрасенс", "Екстрасенска"], main: "psy", tags: {}, min: 25, max: 75, start: 20 },
    { id: "infogypsy", name: ["Інфоциганин", "Інфоциганка"], main: "psy", tags: {}, min: 20, max: 45, start: 19 },
  // --- 1.1: звичайні й живі професії (від гравців) ---
    { id: "waiter", name: ["Офіціант", "Офіціантка"], main: "food", tags: { food: 1 }, min: 18, max: 50, start: 17 },
    { id: "fop", name: ["Приватний підприємець", "Приватна підприємиця"], main: "psy", tags: { psy: 1 }, min: 24, max: 66, start: 22,
      specs: [{ n: "три кав'ярні й кредит" }, { n: "магазин автозапчастин", tags: { tech: 1 } }, { n: "мережа квіткових кіосків" }] },
    { id: "barman", name: ["Бармен", "Барменка"], main: "psy", tags: { psy: 1 }, min: 19, max: 50, start: 18 },
    { id: "jobless", name: ["Безробітний", "Безробітна"], main: "psy", tags: {}, min: 19, max: 65, start: 18,
      specs: [{ n: "третій рік «шукає себе»" }, { n: "живе з батьками" }] },
    { id: "single", name: ["Тато-одинак трьох дітей", "Мама-одиначка трьох дітей"], main: "med", tags: { med: 1, psy: 1 }, min: 24, max: 50, start: 22 },
    { id: "temshik", name: ["Темщик", "Темщиця"], main: "comm", tags: { comm: 1 }, min: 20, max: 50, start: 18,
      specs: [{ n: "мутить схеми: гроші є, звідки — не питай" }] },
    { id: "nomad", name: ["Вічний кочівник", "Вічна кочівниця"], main: "wild", tags: { wild: 1, comm: 1 }, min: 20, max: 70, start: 16,
      specs: [{ n: "живе в таборі з фургонів, торгує й ворожить" }] },
    { id: "novaposhta", name: ["Оператор «Нової пошти»", "Операторка «Нової пошти»"], main: "trans", tags: { trans: 1 }, min: 18, max: 55, start: 17 },
    { id: "football", name: ["Футболіст другої ліги", "Футболістка другої ліги"], main: "sec", tags: { sec: 1 }, min: 18, max: 36, start: 17 },
    { id: "swimmer", name: ["Плавець", "Плавчиня"], main: "wild", tags: { wild: 1 }, min: 18, max: 40, start: 16 },
    { id: "sales", name: ["Менеджер з продажу", "Менеджерка з продажу"], main: "psy", tags: { psy: 1 }, min: 20, max: 55, start: 19 },
    { id: "smm", name: ["SMM-ник", "SMM-ниця"], main: "comm", tags: {}, min: 19, max: 40, start: 18 },
    { id: "musician", name: ["Музикант", "Музикантка"], main: "psy", tags: { psy: 1 }, min: 18, max: 70, start: 16,
      specs: [{ n: "грає на весіллях" }, { n: "рок-гурт без жодного концерту" }, { n: "скрипаль у філармонії" }] },
    { id: "artist", name: ["Художник", "Художниця"], main: "psy", tags: { psy: 1 }, min: 19, max: 78, start: 18 },
    { id: "designer", name: ["Дизайнер", "Дизайнерка"], main: "tech", tags: {}, min: 20, max: 50, start: 19,
      specs: [{ n: "логотипи за 500 гривень" }, { n: "інтер'єри", tags: { build: 1 } }] },
    { id: "actor", name: ["Актор", "Акторка"], main: "psy", tags: { psy: 1 }, min: 19, max: 75, start: 18,
      specs: [{ n: "обласний драмтеатр" }, { n: "масовка в серіалах" }] },
    { id: "pornactor", name: ["Актор фільмів для дорослих", "Акторка фільмів для дорослих"], main: "psy", tags: { psy: 1 }, min: 19, max: 45, start: 18 },
    { id: "onlyfans", name: ["Онліфанщик", "Онліфанщиця"], main: "psy", tags: {}, min: 18, max: 40, start: 18 },
  ];

  // ---------- Риси ----------
  // fx: tags — зміни навичок; burden — потребує догляду/ліків; conflict — джерело напруги
  const HEALTH = [
    { id: "ok", t: "Цілком здоровий|Цілком здорова", w: 6 },
    { id: "fit", t: "Відмінна фізична форма", w: 2, fx: { tags: { sec: 1, wild: 1 } }, maxAge: 59 },
    { id: "asthma", t: "Астма, легка форма", w: 1, fx: { burden: 1 }, vuln: ["sick"], lungs: true },
    { id: "diab", t: "Діабет 1 типу — потрібен інсулін", w: 1, fx: { burden: 2 }, vuln: ["hunger", "sick"] },
    { id: "htn", t: "Гіпертонія", w: 1, fx: { burden: 1 }, vuln: ["cold"], minAge: 35 },
    { id: "tremor", t: "Тремор рук", w: 1, fx: { tags: { med: -1, tech: -1 } }, risk: ["injury"], minAge: 30 },
    { id: "eyes", t: "Сильна короткозорість, окуляри лише одні", w: 1, fx: { tags: { sec: -1 } }, risk: ["intruders", "injury"] },
    { id: "knee", t: "Стара травма коліна", w: 1, fx: { tags: { wild: -1, sec: -1 } }, risk: ["intruders", "cold"] },
    { id: "deaf", t: "Погано чує на одне вухо", w: 1, fx: {} },
    { id: "allergy", t: "Алергія на пил і цвіль", w: 1, fx: { burden: 1 }, vuln: ["sick"], lungs: true },
    { id: "donor", t: "Універсальний донор, перша негативна група", w: 1, fx: { help: { lethal: ["injury"], v: 1 } }, use: "{n} {віддав|віддала} свою кров пораненому." },
    { id: "immune", t: "Залізний імунітет, десять років не хворів|Залізний імунітет, десять років не хворіла", w: 1, fx: { immune: ["sick"] } },
    { id: "sharp", t: "Гострий зір і слух", w: 1, fx: { tags: { sec: 1 } } },
    { id: "marathon", t: "Марафонець, дуже витривалий|Марафонка, дуже витривала", w: 1, fx: { tags: { wild: 1 } }, maxAge: 62 },
    { id: "oneeye", t: "Не бачить одним оком", w: 1, fx: { tags: { sec: -1 } } },
    { id: "prosth", t: "Протез ноги нижче коліна", w: 1, fx: { tags: { wild: -1, sec: -1 } }, risk: ["intruders"] },
    { id: "deaffull", t: "Повністю глухий|Повністю глуха", w: 1, fx: { tags: { comm: -1 } }, risk: ["intruders"] },
    { id: "epilepsy", t: "Епілепсія, ліків на пів року", w: 1, fx: { burden: 1 }, vuln: ["injury"] },
    { id: "kidneys", t: "Хворі нирки: сувора дієта й ліки", w: 1, fx: { burden: 1 }, vuln: ["hunger"] },
    { id: "pacemaker", t: "Кардіостимулятор", w: 1, fx: { burden: 1 }, vuln: ["cold"], minAge: 40 },
    { id: "obese", t: "Ожиріння", w: 1, fx: { tags: { wild: -1, sec: -1 } } },
    { id: "bronch", t: "Хронічний бронхіт курця", w: 1, fx: { burden: 1 }, vuln: ["sick", "cold"], lungs: true, minAge: 30 },
    { id: "hemo", t: "Гемофілія: кров погано згортається", w: 1, fx: { burden: 0.5 }, risk: ["injury"] },
    { id: "colorblind", t: "Дальтонізм", w: 1, fx: { tags: { tech: -1 } } },
    { id: "migraine", t: "Мігрені, що валять з ніг на добу", w: 1, fx: { burden: 1 }, vuln: ["hunger"] },
    { id: "depr", t: "Депресія, лікується", w: 1, fx: { burden: 1 }, vuln: ["cold"] },
    { id: "ptsd", t: "ПТСР: кошмари й спалахи гніву", w: 1, fx: { conflict: 1 } },
    { id: "bipolar", t: "Біполярний розлад без ліків", w: 1, fx: { conflict: 1 } },
    { id: "insomnia", t: "Хронічне безсоння", w: 1, fx: { conflict: 0.5 } },
    { id: "panicatt", t: "Панічні атаки", w: 1, fx: { tags: { sec: -1 } }, risk: ["intruders"] },
    { id: "asperger", t: "Синдром Аспергера: геніальний у деталях, важко з людьми|Синдром Аспергера: геніальна в деталях, важко з людьми", w: 1, fx: { tags: { sci: 1, psy: -1 } } },
    { id: "coffee", t: "Кавова залежність: без кави болить голова", w: 1, fx: {} },
    { id: "dwarf", t: "Карликовість: зріст 128 см", w: 1, fx: {} },
    { id: "narco", t: "Нарколепсія: може заснути посеред розмови", w: 1, fx: { tags: { sec: -1, trans: -1 } }, risk: ["injury"] },
    { id: "hiv", t: "ВІЛ, терапії на пів року", w: 1, fx: { burden: 1 }, vuln: ["sick"] },
    { id: "tourette", t: "Синдром Туретта: лається в найневдаліший момент", w: 1, fx: { conflict: 0.5 } },
    { id: "dyslexia", t: "Дислексія: читає по складах", w: 1, fx: { tags: { sci: -1 } } },
  ];
  const HOBBIES = [
    { id: "garden", t: "Городництво", fx: { tags: { food: 1 } } },
    { id: "fish", t: "Риболовля", fx: { tags: { food: 1 } } },
    { id: "hunt", t: "Полювання", fx: { tags: { wild: 1 } } },
    { id: "hike", t: "Походи в гори", fx: { tags: { wild: 1 } } },
    { id: "ham", t: "Радіоаматорство", fx: { tags: { comm: 1 } } },
    { id: "fix", t: "Ремонт старої техніки", fx: { tags: { tech: 1 } } },
    { id: "firstaid", t: "Курси першої допомоги", fx: { tags: { med: 1 } } },
    { id: "box", t: "Бокс", fx: { tags: { sec: 1 } } },
    { id: "shoot", t: "Спортивна стрільба", fx: { tags: { sec: 1 } } },
    { id: "guitar", t: "Гра на гітарі", fx: { tags: { psy: 1 } } },
    { id: "cooking", t: "Готує на всю родину", fx: { tags: { food: 1 } } },
    { id: "wood", t: "Столярство", fx: { tags: { build: 1 } } },
    { id: "moto", t: "Мотоцикли", fx: { tags: { trans: 1 } } },
    { id: "stars", t: "Астрономія, орієнтується по зорях", fx: { tags: { wild: 1 } } },
    { id: "chemkit", t: "Варить самогон", fx: { tags: { sci: 1 } } },
    { id: "mushrooms", t: "Збирає гриби й знає, які їстівні", fx: { tags: { food: 1 } } },
    { id: "paint", t: "Розфарбовування за номерами", fx: {} },
    { id: "stamps", t: "Колекціонує марки", fx: {} },
    { id: "games", t: "Грає в PlayStation ночами", fx: {} },
    { id: "dance", t: "Бальні танці", fx: {} },
    { id: "drones", t: "Пілотує квадрокоптери", fx: { tags: { tech: 1 } } },
    { id: "airsoft", t: "Страйкбол", fx: { tags: { sec: 1 } } },
    { id: "bushcraft", t: "Виживання в лісі (вчився за відео з YouTube)|Виживання в лісі (вчилася за відео з YouTube)", fx: { tags: { wild: 1 } } },
    { id: "parkour", t: "Паркур", fx: { tags: { wild: 1 } }, risk: ["injury"], maxAge: 45 },
    { id: "poker", t: "Покер і азартні ігри", fx: { tags: { psy: 1 }, conflict: 0.5 } },
    { id: "tiktokchem", t: "Ефектні хімічні досліди для TikTok", fx: { tags: { sci: 1 } }, risk: ["injury"], maxAge: 45 },
    { id: "urbex", t: "Лазить по закинутих будівлях", fx: { tags: { wild: 1 } }, risk: ["injury"], maxAge: 55 },
    { id: "standup", t: "Стендап-комедія", fx: { tags: { psy: 1 }, conflict: 0.5 } },
    { id: "bodybuild", t: "Бодібілдинг на добавках", fx: { tags: { sec: 1 }, conflict: 0.5 }, maxAge: 55 },
    { id: "taxidermy", t: "Таксидермія", fx: {} },
    { id: "ducks", t: "Колекціонує гумових качок", fx: {} },
    { id: "reenact", t: "Реконструкція середньовічних битв", fx: {} },
    { id: "podcast", t: "Веде подкаст про тру-крайм на 40 слухачів", fx: {} },
    { id: "crypto", t: "Тримає всі заощадження в криптовалюті", fx: {} },
    { id: "tiktokdance", t: "Танці для TikTok", fx: {}, maxAge: 45 },
    { id: "anime", t: "Аніме й косплей", fx: {} },
    { id: "series", t: "Дивиться серіали запоєм", fx: {} },
    { id: "airguitar", t: "Грає на уявній гітарі", fx: {} },
    { id: "coffee", t: "Варить каву в турці, як справжній бариста|Варить каву в турці, як справжня бариста", fx: {} },
    { id: "pole", t: "Полденс", fx: { tags: { sec: 1 } }, maxAge: 50 },
    { id: "hotsauce", t: "Тестує найгостріші соуси світу", fx: {} },
    { id: "horses", t: "Їздить верхи", fx: { tags: { trans: 1 } } },
    { id: "surf", t: "Серфінг", fx: { tags: { wild: 1 } }, maxAge: 55 },
  ];
  const CHARS = [
    { id: "leader", t: "Природжений лідер", fx: { tags: { psy: 1 } } },
    { id: "calm", t: "Спокійний у кризі|Спокійна у кризі", fx: { tags: { psy: 1 } } },
    { id: "empath", t: "Емпатичний, вміє вислухати|Емпатична, вміє вислухати", fx: { tags: { psy: 1 } } },
    { id: "hard", t: "Працює до останнього", fx: { tags: { build: 1 } } },
    { id: "intro", t: "Інтроверт, тримається осторонь", fx: {} },
    { id: "optim", t: "Токсичний оптиміст: «все буде добре», навіть коли ні|Токсична оптимістка: «все буде добре», навіть коли ні", fx: { tags: { psy: 1 }, conflict: 0.5 } },
    { id: "pedant", t: "Душніла: виправляє всіх і в усьому", fx: {} },
    { id: "conflict", t: "Конфліктний|Конфліктна", fx: { conflict: 1 } },
    { id: "selfish", t: "Егоїст|Егоїстка", fx: { conflict: 1 } },
    { id: "panic", t: "Панікує в стресі", fx: { conflict: 1, tags: { sec: -1 } } },
    { id: "bossy", t: "Тиран: усі мають робити так, як він скаже|Тиранка: усі мають робити так, як вона скаже", fx: { conflict: 1 } },
    { id: "inventive", t: "Винахідливий, знаходить вихід із будь-чого|Винахідлива, знаходить вихід із будь-чого", fx: { tags: { tech: 1 } } },
    { id: "brave", t: "Сміливий|Смілива", fx: { tags: { sec: 1 } } },
    { id: "caring", t: "Дбайливий, першим помічає, що комусь погано|Дбайлива, першою помічає, що комусь погано", fx: { tags: { med: 1 } } },
    { id: "thrifty", t: "Ощадливий, рахує кожну крупинку|Ощадлива, рахує кожну крупинку", fx: { tags: { food: 1 } } },
    { id: "curious", t: "Допитливий, розбирається в усьому|Допитлива, розбирається в усьому", fx: { tags: { sci: 1 } } },
    { id: "patient", t: "Терплячий, як скеля|Терпляча, як скеля", fx: { tags: { psy: 1 } } },
    { id: "disciplined", t: "Дисциплінований, тримає графік робіт|Дисциплінована, тримає графік робіт", fx: { tags: { build: 1 } } },
    { id: "observant", t: "Спостережливий|Спостережлива", fx: { tags: { sec: 1 } } },
    { id: "selfless", t: "Готовий віддати своє, аби інші не голодували|Готова віддати своє, аби інші не голодували", fx: { tags: { psy: 1 } } },
    { id: "lazy", t: "Ледачий|Ледача", fx: { tags: { build: -1 } } },
    { id: "liar", t: "Брехун|Брехуха", fx: { tags: { psy: -1 }, conflict: 0.5 } },
    { id: "explosive", t: "Вибуховий, заводиться з пів слова|Вибухова, заводиться з пів слова", fx: { conflict: 1 } },
    { id: "fragile", t: "Розклеюється від найменшого тиску", fx: { tags: { psy: -1 } } },
    { id: "whiner", t: "Вічний песиміст: тихо сумує й чекає найгіршого|Вічна песимістка: тихо сумує й чекає найгіршого", fx: { tags: { psy: -1 } } },
    { id: "greedy", t: "Жадібний, ховає запаси|Жадібна, ховає запаси", fx: { conflict: 1 } },
    { id: "coward", t: "Боягуз|Боягузка", fx: { tags: { sec: -1 } } },
    { id: "sloppy", t: "Неохайний|Неохайна", fx: { burden: 0.5 }, risk: ["sick"] },
    { id: "manip", t: "Тихий маніпулятор: непомітно стравлює людей|Тиха маніпуляторка: непомітно стравлює людей", fx: { tags: { psy: -1 }, conflict: 1 } },
    { id: "sadist", t: "Садист|Садистка", fx: { conflict: 1.5 } },
    { id: "jealous", t: "Патологічно ревнивий|Патологічно ревнива", fx: { conflict: 1 } },
    { id: "paranoid", t: "Параноїк, усіх підозрює|Параноїчка, усіх підозрює", fx: { conflict: 1 } },
    { id: "arrogant", t: "Пихатий, вважає себе кращим за всіх|Пихата, вважає себе кращою за всіх", fx: { conflict: 1 } },
    { id: "infant", t: "Інфантильний: чекає, що хтось вирішить за нього|Інфантильна: чекає, що хтось вирішить за неї", fx: { tags: { build: -1 } } },
    { id: "knowall", t: "Експерт з усього: впевнено радить, нічого не знаючи|Експертка з усього: впевнено радить, нічого не знаючи", fx: { tags: { sci: -1 }, conflict: 0.5 } },
    { id: "conform", t: "Конформіст: погоджується з тим, хто сказав останнім|Конформістка: погоджується з тим, хто сказав останнім", fx: {} },
    { id: "chill", t: "Пофігіст: «та якось буде»|Пофігістка: «та якось буде»", fx: { tags: { psy: 1, build: -1 } } },
    { id: "helpless", t: "Побутовий інвалід: не вміє навіть зварити яйце", fx: { tags: { food: -1, build: -1 } } },
  ];
  const PHOBIAS = [
    { id: "none", t: "Фобій немає", w: 3 },
    { id: "claustro", t: "Клаустрофобія", fx: { conflict: 1 } },
    { id: "blood", t: "Боїться крові", fx: { tags: { med: -2 } }, notMain: ["med"], notProf: ["surgeon", "nurse", "vet", "rescuer", "soldier", "ranger", "police", "farmer"] },
    { id: "height", t: "Боїться висоти", fx: {} },
    { id: "spider", t: "Арахнофобія", fx: {} },
    { id: "dark", t: "Боїться темряви", fx: {} },
    { id: "agora", t: "Агорафобія — паніка на відкритих просторах", fx: { tags: { wild: -1 } } },
    { id: "germs", t: "Боїться мікробів, миє руки щогодини", fx: {} },
    { id: "water", t: "Боїться води", fx: { tags: { wild: -1 } }, notProf: ["sailor", "rescuer"] },
    { id: "fire", t: "Боїться вогню", fx: { tags: { food: -1 } }, notProf: ["cook", "rescuer", "weld", "soldier"] },
    { id: "dogs", t: "Боїться собак", fx: {}, notProf: ["k9", "vet", "ranger"] },
    { id: "silence", t: "Боїться тиші", fx: { conflict: 0.5 } },
    { id: "lonely", t: "Боїться самотності", fx: {} },
    { id: "doctors", t: "Боїться лікарів: до останнього приховує хворобу", fx: { burden: 0.5 }, risk: ["sick"], notMain: ["med"], notProf: ["pharm", "epid"] },
    { id: "snakes", t: "Боїться змій", fx: {} },
    { id: "storms", t: "Боїться грози", fx: {} },
    { id: "radioph", t: "Радіофобія: панікує від слова «радіація»", fx: { conflict: 0.5 }, notProf: ["chem", "physprof"] },
    { id: "poison", t: "Боїться отруєння: не їсть, що готували інші", fx: { conflict: 0.5 } },
    { id: "electric", t: "Боїться електрики: не торкається дротів", fx: { tags: { tech: -1 } }, notMain: ["tech", "comm"] },
    { id: "crowd", t: "Боїться натовпу", fx: {} },
    { id: "sleepdeath", t: "Боїться заснути й не прокинутися", fx: {} },
    { id: "clowns", t: "Боїться клоунів", fx: {} },
    { id: "birds", t: "Боїться птахів", fx: {} },
    { id: "respons", t: "Боїться приймати рішення й помилитися: нічого не вирішує сам|Боїться приймати рішення й помилитися: нічого не вирішує сама", fx: { tags: { psy: -1 } }, notProf: ["deputy"] },
    { id: "weapons", t: "Боїться зброї", fx: { tags: { sec: -1 } }, notMain: ["sec"] },
    { id: "ratsph", t: "Боїться щурів", fx: {} },
    { id: "coldph", t: "Боїться холоду", fx: { tags: { wild: -1 } }, risk: ["cold"] },
    { id: "hypochon", t: "Іпохондрія: щодня знаходить у себе нову хворобу", fx: { conflict: 0.5 } },
    { id: "stupid", t: "Боїться здатися дурним: мовчить, навіть коли знає відповідь", fx: {} },
    { id: "trypo", t: "Трипофобія: нудить від дрібних дірочок", fx: {} },
    { id: "geronto", t: "Боїться старих людей", fx: {} },
    { id: "emeto", t: "Еметофобія: панікує від нудоти й блювання", fx: { tags: { med: -1 } }, notMain: ["med"] },
    { id: "rusoph", t: "Русофобія: вроджена, не лікується", fx: {} },
    { id: "confl", t: "Боїться конфліктів: погоджується на все", fx: {} },
    { id: "aging", t: "Боїться постаріти й стати безпорадним|Боїться постаріти й стати безпорадною", fx: {} },
  ];
  const SECRETS = [
    { id: "accent", t: "Синдром іноземного акценту: говорить з густим італійським акцентом, хоча ніколи не був за кордоном|Синдром іноземного акценту: говорить з густим італійським акцентом, хоча ніколи не була за кордоном", fx: {} },
    { id: "nodegree", t: "Насправді не має диплома — вилетів з четвертого курсу|Насправді не має диплома — вилетіла з четвертого курсу", fx: { mainDelta: -2 }, needDegree: true },
    { id: "army", t: "Колишній розвідник, служив у зоні бойових дій|Колишня розвідниця, служила в зоні бойових дій", fx: { tags: { sec: 2, wild: 1 } }, minAge: 23, notProf: ["soldier"] },
    { id: "pills", t: "Таємно сидить на антидепресантах, запасу на місяць", fx: { conflict: 1 } },
    { id: "alco", t: "Алкогольна залежність", fx: { conflict: 1 }, risk: ["cold", "sick"] },
    { id: "seeds", t: "Знає, де схована комора з насінням", fx: { tags: { food: 2 } } },
    { id: "pregnant", t: "Вагітна, другий місяць", fx: { burden: 1, tags: { psy: 1 } }, female: true, maxAge: 42 },
    { id: "fraud", t: "Відсидів три роки за шахрайство|Відсиділа три роки за шахрайство", fx: { conflict: 1 }, minAge: 22 },
    { id: "tb", t: "Приховує туберкульоз у неактивній формі", fx: { burden: 1 } },
    { id: "flies", t: "Має ліцензію пілота гелікоптера", fx: { tags: { trans: 2 } }, notProf: ["pilot"] },
    { id: "npp", t: "Десять років працював на АЕС|Десять років працювала на АЕС", fx: { tags: { sci: 2 } }, minAge: 33 },
    { id: "freq", t: "Знає частоти військового зв'язку", fx: { tags: { comm: 2 } } },
    { id: "therap", t: "Психотерапевт за першою освітою|Психотерапевтка за першою освітою", fx: { tags: { psy: 2 } }, minAge: 26, notProf: ["psych"] },
    { id: "thief", t: "Клептоман: краде їжу «про запас»|Клептоманка: краде їжу «про запас»", fx: { conflict: 1, tags: { food: -1 } } },
    { id: "nothing", t: "Таємниць немає. Справді звичайна людина", fx: {}, w: 2 },
    { id: "chef", t: "Колись був шеф-кухарем ресторану з зіркою Мішлен|Колись була шеф-кухаркою ресторану з зіркою Мішлен", fx: { tags: { food: 2 } }, notProf: ["cook"] },
    { id: "milmed", t: "Пройшов курс військового медика|Пройшла курс військового медика", fx: { tags: { med: 2 } }, notMain: ["med"] },
    { id: "microbio", t: "Майже захистив дисертацію з мікробіології|Майже захистила дисертацію з мікробіології", fx: { tags: { sci: 2 } }, notMain: ["sci"], minAge: 25 },
    { id: "selfbuilt", t: "Сам збудував власний будинок від фундаменту до даху|Сама збудувала власний будинок від фундаменту до даху", fx: { tags: { build: 2 } }, notMain: ["build"], minAge: 30 },
    { id: "forest", t: "Виріс у лісництві, з дитинства полює й виживає|Виросла в лісництві, з дитинства полює й виживає", fx: { tags: { wild: 2 } }, notMain: ["wild"] },
    { id: "negot", t: "Був переговорником зі звільнення заручників|Була переговорницею зі звільнення заручників", fx: { tags: { psy: 2 } }, minAge: 30 },
    { id: "avia", t: "Десять років обслуговував літаки на авіабазі|Десять років обслуговувала літаки на авіабазі", fx: { tags: { tech: 2 } }, notMain: ["tech"], minAge: 30 },
    { id: "govstore", t: "Знає, де вхід до покинутого урядового складу", fx: { tags: { food: 1, med: 1 } } },
    { id: "murder", t: "Відсидів 12 років за вбивство|Відсиділа 12 років за вбивство", fx: { conflict: 1.5 }, minAge: 32 },
    { id: "carrier", t: "Носій небезпечного вірусу без симптомів|Носійка небезпечного вірусу без симптомів", fx: { harm: { lethal: ["sick"], v: 1 } }, hurt: "Ніхто не знав, що {n} {був носієм|була носійкою} вірусу, — і хвороба щоразу била сильніше." },
    { id: "drugs", t: "Наркозалежний, запасу на два тижні|Наркозалежна, запасу на два тижні", fx: { burden: 1, conflict: 1 } },
    { id: "hunted", t: "За ним полюють бандити, і вони знають про бункер|За нею полюють бандити, і вони знають про бункер", fx: { harm: { lethal: ["intruders"], v: 1 } }, hurt: "Серед тих, хто ломився, були й бандити, що полювали на {n}." },
    { id: "schizo", t: "Шизофренія, приховує симптоми", fx: { burden: 1, conflict: 1 } },
    { id: "blinding", t: "Повільно сліпне: за рік не бачитиме|Повільно сліпне: за рік не бачитиме", fx: { tags: { sec: -1, tech: -1 } } },
    { id: "sleepwalk", t: "Лунатик: уночі ходить і відчиняє двері|Лунатичка: уночі ходить і відчиняє двері", fx: { harm: { lethal: ["intruders"], v: 0.5 } }, hurt: "Не допомогло й те, що {n} уночі {ходив|ходила} уві сні й {відчиняв|відчиняла} двері." },
    { id: "recruiter", t: "Колишній вербувальник секти: вміє розколоти будь-яку групу|Колишня вербувальниця секти: вміє розколоти будь-яку групу", fx: { tags: { psy: -1 }, conflict: 1 } },
  ];

  // ---------- Бункер ----------
  // bonus: додає навичку всій команді; diff: змінює складність загроз з цією навичкою; stab: стійкість
  // ---------- Тип бункера (1.0): атмосфера і які відсіки там можливі ----------
  const BUNKER_TYPES = [
    { id: "metro", t: "Станція метро глибокого залягання", d: "Довгі тунелі, гермоворота й платформа, де колись чекали потягів." },
    { id: "rich", t: "Приватний бункер мільйонера", d: "Мармур, шкіряні дивани і запах дорогого парфуму, що вже вивітрюється." },
    { id: "mine", t: "Стара шахта", d: "Глибоко, сиро й тихо. Стіни пам'ятають кайло." },
    { id: "basement", t: "Підвал багатоповерхівки, переобладнаний під укриття", d: "Труби над головою, лавки вздовж стін і дитячі малюнки на дверях." },
    { id: "command", t: "Військовий командний пункт", d: "Бетон, сталь, карти на стінах і кнопки, яких краще не чіпати." },
    { id: "parking", t: "Підземний паркінг торговельного центру", d: "Розмітка на підлозі, тиша й кілька покинутих машин." },
    { id: "hospital", t: "Укриття під лікарнею", d: "Пахне хлоркою, у коридорах — каталки й шафи з картками." },
    { id: "lab", t: "Підземна лабораторія", d: "Білі коридори, двері з кодами й обладнання, про призначення якого краще не питати." },
    // --- лише для своїх сценаріїв (special); as — на який звичайний тип схожі картки
    { id: "seedvault", special: true, as: "lab", t: "Насіннєве сховище в скелі", d: "Нескінченні полиці з конвертами насіння з усього світу. Холодно й тихо, як у храмі." },
    { id: "spacebase", special: true, as: "command", t: "Закрита база космічного агентства", d: "Старі центрифуги, тренажери для астронавтів і креслення кораблів на стінах." },
    { id: "valance", special: true, as: "rich", t: "Бункер самого мільярдера", d: "Сауна, кінозал і робот-дворецький. Вентиляцію, щоправда, проєктували маркетологи." },
    { id: "waterst", special: true, offworld: true, t: "Станція видобутку води в скелі", d: "Насоси, цистерни й прохолода кам'яних стін. Найцінніше місце на планеті." },
    { id: "colmine", special: true, offworld: true, t: "Покинута шахта колоністів", d: "Тунелі в скелі, старі вагонетки й записи попередньої зміни на стінах." },
    { id: "wreck", special: true, offworld: true, t: "Корпус розбитого транспортника", d: "Половина корабля під піском. Друга половина ще тримає герметичність." },
    { id: "arkship", special: true, offworld: true, t: "Житлова палуба ковчега поколінь", d: "Довгий коридор кают, оранжерея під куполом і зорі в кожному ілюмінаторі." },
    { id: "cargo", special: true, offworld: true, t: "Вантажний корабель, переобладнаний під людей", d: "Контейнери замість кают, гамаки між стелажами й постійне гудіння двигунів." },
    { id: "station", special: true, offworld: true, t: "Модуль орбітальної станції, відстикований у дальній політ", d: "Тісно, як у підводному човні. Зате все знайоме й перевірене роками." },
  ];
  const ALL_TYPES = BUNKER_TYPES.filter((t) => !t.special).map((t) => t.id);
  // картки, доречні в бункерах інших світів (пустеля, космос): решта там не трапляється
  const OFFWORLD_CARDS = ["library", "radio", "workshop", "medbay", "cramped", "halfstock", "fullstock", "thinwalls", "halfdark", "materials", "wiki", "chemlab", "pharmstore"];
  const DESERT = ["waterst", "colmine", "wreck"], SPACE = ["arkship", "cargo", "station"];
  const BUNKER_CARDS = [
    { id: "dieselold", group: "power", t: "Дизельний генератор 1970-х", d: "Працює, але ламається від погляду.", fx: { diff: { tech: 1 } } },
    { id: "solar", types: ["metro", "rich", "basement", "command", "parking", "hospital", "lab"], group: "power", t: "Сучасні акумулятори й резервне живлення", d: "Енергії вистачить з запасом.", fx: { diff: { tech: -1 } }, exF: ["pf"] },
    { id: "hydro", types: ["rich", "lab", "command"], t: "Гідропонна ферма", d: "Можна вирощувати зелень і бобові під лампами.", fx: { bonus: { food: 2 } } },
    { id: "medbay", types: ["hospital", "command", "rich"], t: "Медпункт з операційним столом", d: "Інструменти є, ліків небагато.", fx: { bonus: { med: 1 } } },
    { id: "armory", types: ["command", "rich"], t: "Збройова кімната", d: "Кілька рушниць і набої.", fx: { bonus: { sec: 2 }, only: ["intruders"] } },
    { id: "library", t: "Бібліотека й настільні ігри", d: "Довідники з хімії, медицини та агрономії.", fx: { bonus: { psy: 1, sci: 1 } } },
    { id: "radio", t: "Радіостанція далекого зв'язку", d: "Ловить сигнали за сотні кілометрів.", fx: { bonus: { comm: 2 } } },
    { id: "workshop", t: "Майстерня з інструментами", d: "Верстат, зварка, запчастини.", fx: { bonus: { tech: 1, build: 1 } } },
    { id: "cramped", types: ["basement", "mine", "metro"], t: "Тісні кімнати без перегородок", d: "Приватності немає зовсім.", fx: { diff: { psy: 1 } } },
    { id: "halfstock", group: "stock", t: "Провізії лише на половину терміну", d: "Доведеться жорстко економити.", fx: { stab: -1 } },
    { id: "fullstock", group: "stock", t: "Повний склад провізії", d: "Консерви, крупи, вода — на весь термін.", fx: { stab: 1 }, exF: ["fs"] },
    { id: "garage", types: ["parking", "rich", "command"], t: "Гараж з позашляховиком", d: "Бак повний, ще дві каністри.", fx: { bonus: { trans: 2 } } },
    { id: "water", t: "Фільтрація води із запасом фільтрів", d: "Чиста вода на роки.", fx: { bonus: { sci: 1 }, only: ["sick"] }, exF: ["wp"] },
    { id: "pharmstore", t: "Аптечний склад", d: "Полиці з ліками — щоправда, половина прострочена.", types: ["hospital", "parking"], fx: { help: { lethal: ["sick"], v: 1 } } },
    { id: "gym", t: "Спортзал", d: "Тренажери, мати й боксерська груша.", types: ["rich", "command", "parking"], fx: { bonus: { psy: 1, sec: 1 } } },
    { id: "mushrooms", t: "Теплиця з печерицями", d: "Темно, сиро — печерицям якраз.", types: ["mine", "basement", "rich"], fx: { bonus: { food: 1 } } },
    { id: "freezer", t: "Морозильна камера з м'ясом", d: "Поки є живлення, м'ясо не зіпсується.", types: ["rich", "parking"], fx: { help: { lethal: ["hunger"], v: 1 } } },
    { id: "showers", t: "Душові й пральня", d: "Гаряча вода за розкладом.", types: ["metro", "rich", "basement", "command", "parking", "hospital", "lab"], fx: { help: { lethal: ["sick"], v: 0.5 } } },
    { id: "cinema", t: "Кінозал з тисячею фільмів", d: "Проєктор, диванчики і жодної реклами.", types: ["rich", "parking"], fx: { bonus: { psy: 1 } } },
    { id: "chemlab", t: "Хімічна лабораторія", d: "Реактиви, витяжка, мікроскоп.", types: ["lab", "hospital"], fx: { bonus: { sci: 1 } } },
    { id: "well", t: "Артезіанська свердловина", d: "Чиста вода з глибини, скільки завгодно.", types: ["mine", "rich", "command"], fx: { bonus: { sci: 1 } }, exF: ["wp"] },
    { id: "materials", t: "Склад будматеріалів", d: "Цемент, дошки, арматура, цвяхи.", types: ["parking", "basement", "mine"], fx: { bonus: { build: 1 } } },
    { id: "wiki", t: "Сервер з офлайн-Вікіпедією", d: "Усі знання людства на трьох жорстких дисках.", types: ["lab", "rich"], fx: { bonus: { sci: 1, tech: 1 } } },
    { id: "pool", t: "Басейн", d: "Справжній басейн. Під землею. Мільйонери вміють жити.", types: ["rich"], fx: { bonus: { psy: 1 } } },
    { id: "chapel", t: "Каплиця", d: "Кілька лавок, свічки й тиша.", types: ["hospital", "basement"], fx: { bonus: { psy: 1 } } },
    { id: "clothes", t: "Склад теплого одягу", d: "Пуховики, валянки, ковдри.", types: ["parking", "command"], fx: { help: { lethal: ["cold"], v: 1 } } },
    { id: "leak", t: "Протікає стеля", d: "Відра стоять по всьому відсіку.", types: ["basement", "metro", "mine"], fx: { harm: { lethal: ["sick"], v: 0.5 } } },
    { id: "dewnet", types: DESERT, t: "Вологоуловлювачі на скелі", d: "Щоночі збирають кілька відер роси.", fx: { help: { lethal: ["hunger"], v: 1 } } },
    { id: "sandgears", types: DESERT, group: "power", t: "Пісок у всіх механізмах", d: "Генератор скрипить, насоси хриплять.", fx: { diff: { tech: 1 } } },
    { id: "coolrock", types: ["waterst", "colmine"], t: "Прохолода глибоких тунелів", d: "Тут не дістає ні денна спека, ні нічний мороз.", fx: { stab: 1 } },
    { id: "shipmed", types: ["wreck"], t: "Уцілілий медблок корабля", d: "Сканер працює, ліки ще не прострочені.", fx: { help: { lethal: ["sick"], v: 1 } } },
    { id: "greenhouse", types: ["arkship", "station"], t: "Оранжерея під куполом", d: "Помідори, горох і картопля під штучним сонцем.", fx: { bonus: { food: 2 } } },
    { id: "oldreactor", types: SPACE, group: "power", t: "Реактор, якому сорок років", d: "Працює, але кожен ремонт — як сапер на мінному полі.", fx: { diff: { tech: 1 } } },
    { id: "medpod", types: ["arkship"], t: "Медична капсула", d: "Лікує майже все, але лише одного за раз.", fx: { help: { lethal: ["sick"], v: 1 } } },
    { id: "microcracks", types: ["cargo", "station"], t: "Мікротріщини в обшивці", d: "Холодні плями на стінах, які щодня більшають.", fx: { harm: { lethal: ["cold"], v: 0.5 } } },
    { id: "rats", t: "Щури в коморі", d: "Їх більше, ніж вас.", types: ["metro", "mine", "basement", "parking"], fx: { harm: { lethal: ["hunger", "sick"], v: 0.5 } } },
    { id: "thinwalls", t: "Тонкі стіни: чути кожне слово", d: "Приватних розмов тут не буває.", types: ["basement", "parking"], fx: { harm: { lethal: ["fight"], v: 0.5 } } },
    { id: "brokenlock", t: "Зламаний замок на вхідних дверях", d: "Двері тримаються на засуві й чесному слові.", types: ["metro", "mine", "basement", "command", "parking", "hospital", "lab"], fx: { harm: { lethal: ["intruders"], v: 1 } } },
    { id: "halfdark", t: "Світло лише в половині кімнат", d: "Решта — у вічних сутінках.", types: ["metro", "mine"], fx: { harm: { lethal: ["fight"], v: 0.5 } } },
    { id: "blackmold", t: "Чорна цвіль на стінах", d: "Її відмивають, а вона повертається.", types: ["basement", "mine"], fx: { harm: { lethal: ["sick"], v: 0.5 } } },
  ];

  // Ускладнення у відсіках: розв'язується кількома способами; втрата відсіку — прикро, але не фатально
  // ways: навичка → вага; need: скільки «сили» треба сумарно
  const OBSTACLES = [
    { id: "rubble", t: "Вхід завалений уламками бетону", hint: "Розібрати можна силою, з будівельним досвідом або змайструвавши важіль.", ways: { sec: 1, build: 1, tech: 0.5 }, need: 2,
      done: ["розібрав завал", "розібрала завал", "розібрали завал"], fail: "Завал так і не вдалося розібрати" },
    { id: "flood", earth: true, t: "Відсік по коліно в ґрунтовій воді", hint: "Можна запустити насос, вичерпати вручну або прокопати відвід.", ways: { tech: 1, build: 1, sec: 0.5, wild: 0.5 }, need: 2,
      done: ["відкачав воду", "відкачала воду", "відкачали воду"], fail: "Воду так і не вдалося прибрати" },
    { id: "lock", t: "Двері на електронному замку", hint: "Замок можна зламати, розібрати електроніку або просто вибити двері.", ways: { tech: 1, comm: 1, sec: 0.5 }, need: 2,
      done: ["відчинив двері", "відчинила двері", "відчинили двері"], fail: "Двері так і не піддалися" },
    { id: "chem", t: "На підлозі розлита невідома рідина", hint: "Можна нейтралізувати, обережно прибрати в захисті або вентилювати й перечекати.", ways: { sci: 1, med: 0.5, tech: 0.5, build: 0.5 }, need: 2,
      done: ["прибрав розлите", "прибрала розлите", "прибрали розлите"], fail: "Заходити туди так ніхто й не наважився" },
    { id: "stairs", earth: true, t: "Сходи вниз обвалились", hint: "Можна спуститися на мотузці, збити нову драбину або розчистити прохід.", ways: { wild: 1, build: 1, sec: 0.5 }, need: 2,
      done: ["налагодив спуск", "налагодила спуск", "налагодили спуск"], fail: "Спуститися так ніхто й не зміг" },
    { id: "welded", t: "Двері заварені зсередини", ways: { tech: 1, build: 1, sec: 0.5 }, need: 2, done: ["розрізав двері", "розрізала двері", "розрізали двері"], fail: "Розрізати двері так і не вдалося" },
    { id: "sparks", t: "У відсіку іскрить проводка", ways: { tech: 1, sci: 1 }, need: 2, done: ["знеструмив проводку", "знеструмила проводку", "знеструмили проводку"], fail: "Лізти до іскристих дротів так ніхто й не ризикнув" },
    { id: "gas", t: "У відсіку тхне газом", ways: { sci: 1, tech: 1 }, need: 2, done: ["знайшов витік і перекрив", "знайшла витік і перекрила", "знайшли витік і перекрили"], fail: "Витік так і не знайшли, тож відсік замкнули" },
    { id: "ratpack", earth: true, t: "Відсік кишить щурами", ways: { wild: 1, sec: 1 }, need: 2, done: ["вигнав щурів", "вигнала щурів", "вигнали щурів"], fail: "Щури так і лишилися господарями відсіку" },
    { id: "dog", earth: true, t: "Всередині замкнений здичавілий пес", ways: { wild: 1, med: 0.5, sec: 1 }, need: 2, done: ["приборкав пса", "приборкала пса", "приборкали пса"], fail: "Пес не підпускав нікого" },
    { id: "body", t: "У відсіку тіло попереднього мешканця", ways: { med: 1, psy: 1 }, need: 2, done: ["поховав тіло й прибрав відсік", "поховала тіло й прибрала відсік", "поховали тіло й прибрали відсік"], fail: "Заходити туди так ніхто й не наважився" },
    { id: "ceiling", t: "Частково обвалилась стеля", ways: { build: 1, sec: 1 }, need: 2, done: ["підпер стелю й розчистив прохід", "підперла стелю й розчистила прохід", "підперли стелю й розчистили прохід"], fail: "Стеля могла впасти будь-якої миті, тож відсік закрили" },
    { id: "smolder", t: "Тліє ізоляція в стінах", ways: { sci: 1, tech: 0.5, build: 1 }, need: 2, done: ["загасив тління", "загасила тління", "загасили тління"], fail: "Відсік довелося замурувати, щоб дим не йшов далі" },
    { id: "safe", t: "Сейфові двері з кодовим замком", ways: { sci: 1, comm: 1, tech: 0.5 }, need: 2, done: ["підібрав код", "підібрала код", "підібрали код"], fail: "Код так і не підібрали" },
    { id: "vent", t: "Єдиний прохід — через вентиляційну шахту", ways: { wild: 1, build: 1 }, need: 2, done: ["проліз шахтою й відчинив зсередини", "пролізла шахтою й відчинила зсередини", "пролізли шахтою й відчинили зсередини"], fail: "Шахта виявилася надто вузькою" },
    { id: "acidbat", t: "Розтрощений акумулятор, кислота на підлозі", ways: { sci: 1, med: 0.5, build: 0.5 }, need: 2, done: ["нейтралізував кислоту", "нейтралізувала кислоту", "нейтралізували кислоту"], fail: "Кислота роз'їдала все, тож відсік закрили" },
    { id: "blocked", t: "Двері підперті шафою з того боку", ways: { sec: 1, build: 1 }, need: 2, done: ["вибив двері разом із шафою", "вибила двері разом із шафою", "вибили двері разом із шафою"], fail: "Двері так і не піддалися" },
    { id: "panel", t: "Затоплений електрощиток", ways: { tech: 1, build: 0.5 }, need: 2, done: ["перекинув живлення в обхід щитка", "перекинула живлення в обхід щитка", "перекинули живлення в обхід щитка"], fail: "Без світла відсік виявився марним" },
    { id: "wasps", earth: true, t: "Рій ос у вентиляції відсіку", ways: { wild: 1, med: 0.5 }, need: 2, done: ["викурив ос", "викурила ос", "викурили ос"], fail: "Оси так і лишилися там жити" },
    { id: "radbox", t: "У відсіку ящик з маркуванням «радіоактивно»", ways: { sci: 1, med: 0.5 }, need: 2, done: ["безпечно виніс ящик", "безпечно винесла ящик", "безпечно винесли ящик"], fail: "До ящика ніхто не ризикнув підійти" },
    { id: "alarm", t: "Сигналізація виє й не вимикається", ways: { tech: 1, comm: 1 }, need: 2, done: ["вимкнув сигналізацію", "вимкнула сигналізацію", "вимкнули сигналізацію"], fail: "Сигналізацію довелося просто замкнути за дверима" },
    { id: "ice", t: "Замерзлі труби, все вкрито кригою", ways: { build: 1, tech: 1 }, need: 2, done: ["відігрів і полагодив труби", "відігріла й полагодила труби", "відігріли й полагодили труби"], fail: "Крига так і не зійшла" },
    { id: "trap", t: "Біля входу до відсіку розтяжка", ways: { sec: 1, tech: 1 }, need: 2, done: ["знешкодив розтяжку", "знешкодила розтяжку", "знешкодили розтяжку"], fail: "Знешкодити розтяжку ніхто не наважився" },
    { id: "mold", earth: true, t: "Отруйна цвіль по всіх стінах відсіку", ways: { sci: 1, med: 0.5, build: 1 }, need: 2, done: ["вичистив цвіль", "вичистила цвіль", "вичистили цвіль"], fail: "Цвіль поверталася щоразу" },
    { id: "rusty", t: "Іржаві гермодвері заклинило", ways: { sec: 1, tech: 1, build: 0.5 }, need: 2, done: ["відкрив гермодвері", "відкрила гермодвері", "відкрили гермодвері"], fail: "Гермодвері так і не зрушили" },
    { id: "someone", t: "Всередині хтось є і не хоче відчиняти", ways: { psy: 1, sec: 0.5 }, need: 2, done: ["вмовив його вийти", "вмовила його вийти", "вмовили його вийти"], fail: "Він так і не відчинив, і відсік лишився його" },
    { id: "hatch", t: "Погнутий люк у підлозі", ways: { build: 1, sec: 1 }, need: 2, done: ["вирівняв люк", "вирівняла люк", "вирівняли люк"], fail: "Люк так і не відкрився" },
    { id: "wires", t: "Оголені дроти під водою", ways: { tech: 1, sci: 1 }, need: 2, done: ["знеструмив дроти", "знеструмила дроти", "знеструмили дроти"], fail: "Ступити в ту воду так ніхто й не наважився" },
    { id: "junk", t: "Відсік заставлений мотлохом до самої стелі", ways: { build: 1, sec: 1 }, need: 2, done: ["розгріб мотлох", "розгребла мотлох", "розгребли мотлох"], fail: "Мотлоху було надто багато" },
    { id: "maze", t: "До відсіку веде лабіринт темних коридорів", ways: { wild: 1, comm: 1 }, need: 2, done: ["знайшов дорогу", "знайшла дорогу", "знайшли дорогу"], fail: "Дорогу так і не знайшли" },
  ];
  const isGoodCard = (b) => !!(b.fx.bonus || b.fx.help || (b.fx.stab || 0) > 0 || Object.values(b.fx.diff || {}).some((v) => v < 0));

  // ---------- Сценарії ----------
  // Вступне речення до кожної загрози (атмосфера перед тим, хто що зробив)
  const THREAT_INTRO = {
      "d3": "Спершу задзеленчали ложки на столі. Потім затремтіла підлога.",
      "d6": "Уранці з крана не впало жодної краплі.",
      "i3": "Свічка горіла дедалі тьмяніше, а голова до вечора важчала.",
      "e3": "На екрані телефону з'явився Валанс у білій футболці, усміхнений і спокійний.",
      "e4": "Опалення вимкнулось, а на панелі засвітилося: «Ваш тариф «Апокаліпсис Преміум» закінчився».",
      "w1": "Земля здригалася рівно, як від кроків велетня. Кроки наближалися.",
      "p3": "Знадвору долинуло клацання — ритмічне, як годинник.",
      "q2": "О третій ночі радіо раптом заговорило низьким гулом, схожим на спів.",
      "k1": "Сирена завила посеред сну. На панелі блимав червоний відсік.",
      "k5": "На радарі з'явилася цятка. За годину вона вже просила стикування.",
      "m8": "У двері постукали. Ввічливо, рівно тричі.",
      "n1": "Лічильник Гейгера в коридорі раптом затріщав частіше, ніж зазвичай.",
      "n2": "Уночі генератор кашлянув і замовк. За годину з рота вже йшла пара.",
      "n3": "[[Спершу дерло в горлі, за тиждень кашель уже не давав спати.//Спершу кашляв один, за тиждень — обоє.//Спершу кашляв один, за тиждень — майже всі.]] У задушливому повітрі хвороба розходилась миттєво.",
      "n4": "[[Хтось помітив, що його пайка менша за сусідову.//Один помітив, що його пайка менша, ніж у другого.//Хтось помітив, що його пайка менша за сусідову.]] Слово за слово — і [[посипалися кулаки.//ледь не дійшло до кулаків.//посипалися кулаки.]]",
      "n5": "На стінах комори з'явилися зелені плями, а від ящиків потягло вогкістю.",
      "v1": "[[Посеред вечері в горлі раптом задерло. Від однієї думки стало моторошно.//Посеред вечері один із них закашлявся. Обоє завмерли й подумали про одне.//Посеред вечері хтось закашлявся. Усі завмерли й подумали про одне.]]",
      "v2": "Повітря стало важким і солодкуватим: фільтри забивалися швидше, ніж їх встигали міняти.",
      "v3": "Хтось спав довше, ніж зазвичай. Цього вистачило, щоб пішли шепоти.",
      "v4": "В аптечці лишилося на самому дні. А до кінця карантину ще місяці.",
      "v5": "Посеред ночі в двері загупали. Хтось ззовні кричав, що в нього діти.",
      "f1": "Тиша — найстрашніше, що може бути в бункері. Того ранку замовкли вентилятори.",
      "f2": "Під землею не було ні ранку, ні вечора — лише гул вентиляції. Дехто перестав вставати з ліжка.",
      "f3": "Вода з цистерни раптом запахла металом. Наступного дня в когось почалися судоми.",
      "f4": "Під час ремонту зірвалася важка труба. Крик луною прокотився по всіх відсіках.",
      "f5": "@food",
      n6: "Посеред ночі у двері загупали прикладами. Голодні люди не просили — вимагали.",
      n7: "Снігу для води треба було все більше, а мороз на поверхні не прощав помилок.",
      v6: "З крана потекла вода з дивним присмаком. Труби йшли через заражені квартали.",
      v7: "Один перестав виходити з кімнати. Потім перестав їсти.",
      f6: "Запахло горілим. Коли відчинили комору, звідти вирвався дим.",
      f7: "Нагорі хтось полював на все, що ще працювало. І чув ваш генератор.",
      z1: "Повернувшись з вилазки, хтось помітив на руці свіжу подряпину.",
      z2: "Уночі у вентиляції почулося шкрябання. Воно не припинялося до ранку.",
      z3: "Хтось почав носити довгі рукави навіть у задусі.",
      z4: "Генератор гудів на всю округу. Скоро біля входу почулося шаркання.",
      z5: "У двері тихо постукали. «Нас троє, ми не вкушені, впустіть».",
      z6: "@food",
      z7: "Шаркання за стіною не припинялося ні вдень, ні вночі.",
      m1: "Над входом завис тихий гул. Дрон чекав.",
      m2: "Двері відсіку клацнули й заблокувалися. Панель світилася червоним.",
      m3: "Уночі в одному з кутків засвітився екран.",
      m4: "Фільтрація почала гнати повітря назовні, а не всередину.",
      m5: "У двері щось ритмічно стукало. Механічно. Без втоми.",
      m6: "Раз на годину стіни бункера ледь помітно вібрували: їх сканували.",
      m7: "@food",
      a1: "Крізь вентиляцію просочилося холодне синє світло.",
      a2: "Вода в цистерні стала тягучою й ледь світилася.",
      a3: "«Вони не злі. Вони просто забирають нас кудись. Може, туди краще».",
      a4: "У коморі за ніч виросло щось фіолетове. Воно ворушилося.",
      a5: "Біля входу щось висіло в повітрі й тихо дзижчало.",
      a6: "[[Сон тривав добу, потім ще одну.//Спершу один проспав добу. Потім обоє.//Спершу один проспав добу. Потім двоє.]]",
      a7: "@food",
      t1: "Одного ранку [[піднятися з ліжка не вдалося//хтось не зміг підвестися з ліжка//хтось не зміг підвестися з ліжка]]: температура під сорок.",
      t2: "У бункері, де майбутнє людства залежало від пар, ревнощі спалахнули миттєво.",
      t3: "На датчику фільтра замиготів жовтий індикатор.",
      t4: "Нагорі дізналися, що в бункері є люди. І що вони ще можуть мати дітей.",
      t5: "«А навіщо все це, якщо людство однаково закінчиться?»",
      t6: "Під час ремонту зірвалася важка труба. Крик луною прокотився по всіх відсіках.",
      t7: "@food",
      fl1: "Стіни почали пітніти. Потім по них побігли струмочки.",
      fl2: "На стелі з'явилися чорні плями, а в повітрі — запах льоху.",
      fl3: "Насоси захрипіли й замовкли. Вода в нижньому відсіку почала підніматися.",
      fl4: "Від вологи холод пробирав навіть під трьома ковдрами.",
      fl5: "Сухих місць ставало все менше, а нервів — ще менше.",
      fl6: "Об люк глухо вдарився борт човна. Зверху почулися голоси.",
      fl7: "@food",
      as1: "Земля здригнулася знову. По стіні поповзла тріщина.",
      as2: "У повітрі висів дрібний сірий пил. Він скрипів на зубах.",
      as3: "Температура падала щотижня, і батареї вже не справлялися.",
      as4: "Крізь шипіння радіо пробився голос: «...всі, хто вижив, — до табору на...». Далі тиша.",
      as5: "Місяць за місяцем — лише пил і темрява за дверима.",
      as6: "Під час ремонту зірвалася важка балка. Крик луною прокотився по всіх відсіках.",
      as7: "@food",
      b1: "У повітрі заблищав жовтий пилок. [[У носі засвербіло.//Хтось чхнув.//Хтось чхнув.]]",
      b2: "Хтось раптом почав задихатися, хапаючись за горло.",
      b3: "Крізь бетон проліз блідий корінь завтовшки з руку.",
      b4: "Помідори з гідропоніки були надто червоними. Після вечері почалися судоми.",
      b5: "У коридорі задзижчало щось завбільшки з кулак.",
      b6: "Тіснота й страх зробили своє: слово за слово — і [[посипалися кулаки.//ледь не дійшло до кулаків.//посипалися кулаки.]]",
      b7: "@food",
      s1: "Зі стіни посипалася крихта бетону. З того боку щось гризло.",
      s2: "Щось велике вкусило за ногу і втекло. Нога почала пухнути.",
      s3: "У коморі знайшли грона білих яєць.",
      s4: "Після обробки від комах почався кашель із кров'ю.",
      s5: "«Вони бояться холоду. Вимкнімо опалення — і вони підуть».",
      s6: "Тіснота й страх зробили своє: слово за слово — і [[посипалися кулаки.//ледь не дійшло до кулаків.//посипалися кулаки.]]",
      s7: "Під час ремонту зірвалася важка труба. Крик луною прокотився по всіх відсіках.",
      fg1: "Під дверима заклубочився сірий туман.",
      fg2: "Уночі з-за дверей хтось покликав на ім'я. Голосом мами.",
      fg3: "Вранці одне ліжко було порожнім, а двері — прочиненими.",
      fg4: "Люк прогнувся всередину. На нього тиснуло щось важке.",
      fg5: "Перший ліхтар згас. Потім другий.",
      fg6: "«Ти пам'ятаєш, як тебе звати? А дату народження?»",
      fg7: "@food",
      cs1: "Зранку на внутрішній стіні з'явився іній.",
      cs2: "З вилазки повернулися з білими, неживими пальцями.",
      cs3: "Лампи в теплиці замиготіли й погасли. Розсада почала в'янути.",
      cs4: "«Сонце вмирає. Яка різниця, коли саме ми?»",
      cs5: "[[У холодних відсіках почався кашель.//У холодних відсіках закашляв один, за ним — другий.//У холодних відсіках закашляв один, за ним — усі.]]",
      cs6: "Біля дверей зібралися замерзлі люди. Вони бачили дим з вашої труби.",
      cs7: "@food",
      nt1: "Лампа в коридорі блимнула й згасла. А до світанку було ще шість годин.",
      nt2: "О третій ночі з-за дверей почувся голос: «Відчини, це я».",
      nt3: "Укушений не міг дивитися на світло і майже не їв.",
      nt4: "Під підлогою щось шкрябало. Все ближче.",
      nt5: "Каністр із пальним для ламп лишилося дві. Потім одна.",
      nt6: "Хтось не з'явився на сніданок. Хтось інший надто довго дивився на чужі шиї.",
      nt7: "@food",
      zb1: "Під дверима загарчало й загребло. Зграя рила підкоп.",
      zb2: "У коморі зашурхотіло, а мішок з крупою виявився порожнім.",
      zb3: "Укушений щуром почав дивно поводитися й боятися води.",
      zb4: "Вентиляцію забило пір'ям і гніздами.",
      zb5: "З-під ліжка почулося тихе «мяу».",
      zb6: "Під час ремонту зірвалася важка труба. Крик луною прокотився по всіх відсіках.",
      zb7: "Тіснота й страх зробили своє: слово за слово — і [[посипалися кулаки.//ледь не дійшло до кулаків.//посипалися кулаки.]]",
      ac1: "Зі стелі впала крапля. На підлозі зашипіло.",
      ac2: "Вода в цистерні пожовтіла й запахла хімією.",
      ac3: "Після вилазки на руках виступили пухирі.",
      ac4: "Фільтри повітря розсипалися в руках, як папір.",
      ac5: "Тіснота й страх зробили своє: слово за слово — і [[посипалися кулаки.//ледь не дійшло до кулаків.//посипалися кулаки.]]",
      ac6: "Біля входу стояли люди в протигазах. Зі зброєю.",
      ac7: "@food",
      h1: "Генератор загудів натужно, запахло паленою ізоляцією.",
      h2: "Після нічної вилазки [[ноги підкосилися, і встати не вдавалося.//хтось упав і не міг підвестися.//хтось упав і не міг підвестися.]]",
      h3: "Цистерна з водою показала дно.",
      h4: "У задусі кожне слово дратувало, кожен звук бісив.",
      h5: "Уночі біля входу хтось пробував замок.",
      h6: "Консерви здулися від спеки. Після вечері почалося.",
      h7: "У сухому відсіку спалахнула проводка.",
      x1: "Крізь шипіння радіо пробився голос. Він назвав місто. І замовк.",
      x2: "«Я не можу тут сидіти, коли моя родина десь там».",
      x3: "[[Одного ранку власне ім'я довелося згадувати кілька хвилин.//Хтось спитав, як його звати. Він не жартував.//Хтось спитав, як його звати. Він не жартував.]]",
      x4: "Посеред ночі в порожньому відсіку ввімкнувся телевізор.",
      x5: "У двері постукали. Голос був знайомий. Людина мала зникнути разом з усіма.",
      x6: "«А раптом це ще не скінчилося? Хто з нас наступний?»",
      x7: "@food",
      g1: "У кутку відсіку з'явилася купка сірого пилу. Вона росла.",
      g2: "Генератор закашляв. Мідні дроти перетворювалися на пил.",
      g3: "Після вилазки хтось закашлявся сірим.",
      g4: "Пил наближався. Його треба було зупинити — сигналом.",
      g5: "Тіснота й страх зробили своє: слово за слово — і [[посипалися кулаки.//ледь не дійшло до кулаків.//посипалися кулаки.]]",
      g6: "Під час ремонту зірвалася важка труба. Крик луною прокотився по всіх відсіках.",
      g7: "@food",
      r1: "На мішках з крупою проступили руді плями.",
      r2: "Біля дверей зупинилася машина. Зі зброєю. «Відчиняйте, поділимося».",
      r3: "Хтось помітив, що запаси тануть швидше, ніж мали б.",
      r4: "Ясна почали кровоточити, синці не сходили тижнями.",
      r5: "Насос гідропоніки зупинився. Корені почали сохнути.",
      r6: "[[Хтось помітив, що його пайка менша за сусідову.//Один помітив, що його пайка менша, ніж у другого.//Хтось помітив, що його пайка менша за сусідову.]] Слово за слово — і [[посипалися кулаки.//ледь не дійшло до кулаків.//посипалися кулаки.]]",
      r7: "У дальніх відсіках вода в чашках вкривалася льодом."
  };
  // Перше речення виходу на поверхню
  const EXIT_OPEN = {
    nuke: ["Двері відчинилися зі скрипом, і в обличчя вдарив мороз.", "Перше, що постало перед очима, — сірий сніг, який, здавалося, падав із самого попелу."],
    virus: ["Надворі було тихо, як у неділю зранку. Тільки ця неділя тривала вже вісім місяців.", "На парковці стояли машини з ключами в замках. Їх більше ніхто не чекав."],
    flare: ["Над містом стояла незвична тиша: жодного гулу, жодного світла у вікнах.", "Годинники зупинились усі в одну хвилину. Час тепер міряли сонцем."],
  };
  // Кожна загроза має кілька шляхів: навичка → [вага, що саме зробили (одн. ч., одн. ж., мн.)]
  const W = (w, m, f, pl) => ({ w, v: [m, f, pl] });
  // Скорочення: "полагоди{в} генератор" → полагодив / полагодила / полагодили; "a|b|c" — три форми явно
  const V = (w, s) => {
    const p = s.split("|");
    if (p.length === 3 && !s.includes("{")) return W(w, p[0], p[1], p[2]);
    const g = (i) => s.replace(/\{вся\}/g, ["вся", "лася", "лися"][i]).replace(/\{в\}/g, ["в", "ла", "ли"][i]).replace(/\{([^{}|]*)\|([^{}|]*)\|([^{}|]*)\}/g, (_, a, b, c) => [a, b, c][i]);
    return W(w, g(0), g(1), g(2));
  };
  const SCENARIOS = [
    {
      id: "nuke", t: "Ядерна зима", months: 36, endNeed: [],
      d: "Обмін ядерними ударами між наддержавами тривав одну ніч. Небо затягнуло попелом, температура впала на 20 градусів, а радіоактивні опади вкрили все навколо. Найгірші перші роки: радіація ще висока, а мороз не відпускає. Через три роки фон упаде настільки, що на поверхні можна буде жити.",
      after: "Міста в руїнах, дороги зруйновані, пального немає. Радіація на поверхні поволі спадає, але стоїть лютий холод.",
      inside: [
        { id: "n1", t: "Радіоактивний пил пробив фільтри", diff: 3.5, lethal: "sick", ways: {
          sci: W(1, "дезактивував відсік", "дезактивувала відсік", "дезактивували відсік"),
          tech: W(1, "перебрав фільтри", "перебрала фільтри", "перебрали фільтри"),
          build: W(0.5, "загерметизував щілини", "загерметизувала щілини", "загерметизували щілини") } },
        { id: "n2", t: "Генератор зупинився посеред зими", diff: 3.5, lethal: "cold", pf: true, ways: {
          tech: W(1, "полагодив генератор", "полагодила генератор", "полагодили генератор"),
          build: W(0.5, "змайстрував ручний привід", "змайструвала ручний привід", "змайстрували ручний привід"),
          sec: W(0.5, "крутив ручний привід цілодобово", "крутила ручний привід цілодобово", "по черзі крутили ручний привід"),
          sci: W(0.5, "знайшов обхідну схему живлення", "знайшла обхідну схему живлення", "знайшли обхідну схему живлення") } },
        { id: "n3", t: "Пневмонія в задушливому бункері", diff: 3, lethal: "sick", ways: {
          med: W(1, "виходив хворих", "виходила хворих", "виходили хворих"),
          sci: W(0.5, "зробив ліки з того, що було", "зробила ліки з того, що було", "зробили ліки з того, що було"),
          food: W(0.5, "відпоював хворих гарячим бульйоном", "відпоювала хворих гарячим бульйоном", "відпоювали хворих гарячим бульйоном") } },
        { id: "n4", t: "Сварка через пайки переросла в бійку", diff: 2, lethal: "fight", social: true, fs: true, ways: {
          psy: W(1, "втримав людей разом", "втримала людей разом", "втримали людей разом"),
          sec: W(0.5, "розборонив бійку", "розборонила бійку", "розборонили бійку"),
          food: W(0.5, "чесно перерахував і поділив пайки", "чесно перерахувала й поділила пайки", "чесно перерахували й поділили пайки") } },
        { id: "n5", t: "Запаси вкрилися цвіллю", diff: 2, lethal: "hunger", ways: {
          food: W(1, "врятував запаси", "врятувала запаси", "врятували запаси"),
          sci: W(0.5, "знешкодив цвіль", "знешкодила цвіль", "знешкодили цвіль") } },
        { id: "n6", t: "Голодні мародери ломляться в двері", diff: 2, lethal: "intruders", ways: {
          sec: V(1, "відбив мародерів|відбила мародерів|відбили мародерів"), psy: V(0.5, "домови{вся} з ними") } },
        { id: "n7", t: "Обмороження під час вилазки по сніг для води", diff: 1, lethal: "injury", ways: {
          med: V(1, "врятува{в} обморожені руки"), wild: V(0.5, "вчасно поверну{в} всіх до бункера") } },
      ],
      afterNeeds: { build: 1, food: 1, wild: 1, sec: 0.5, med: 0.5 },
      ending: {
        colony: "Через кілька років ваше поселення стало одним із перших осередків життя серед попелу. До вас потяглися ті, хто вцілів по інших сховищах.",
        survived: "Перші роки на поверхні були важкими, але ви вистояли. Зима не вічна, і небо поволі світлішає.",
        barely: "Ви вийшли в мертвий холодний світ. Чи протримаєтесь до весни — велике питання.",
        dead: "Попіл так і не розсіявся над вашим бункером.",
      },
    },
    {
      id: "virus", t: "Пандемія «Сірий сон»", months: 18,
      d: "Новий вірус поширився світом за тиждень: людина просто засинає й більше не прокидається. Ліків немає, вакцини немає, а в містах навіть повітря заразне. Вірусу потрібні живі носії, і без них він вигорить. За підрахунками вчених, на це піде півтора року.",
      after: "Будинки, машини й техніка цілі, але людей майже не лишилось. Десь працює карантинна зона.",
      inside: [
        { id: "v1", t: "Перший кашель", diff: 2.5, lethal: "sick", ways: {
          med: W(1, "ізолював і виходив хворого", "ізолювала й виходила хворого", "ізолювали й виходили хворого"),
          sci: W(0.5, "налагодив знезараження", "налагодила знезараження", "налагодили знезараження"),
          psy: W(0.5, "не дав групі запанікувати", "не дала групі запанікувати", "не дали групі запанікувати") } },
        { id: "v2", t: "Фільтри вентиляції забиваються", diff: 3, lethal: "sick", ways: {
          tech: W(1, "налагодив вентиляцію", "налагодила вентиляцію", "налагодили вентиляцію"),
          build: W(0.5, "змайстрував саморобні фільтри", "змайструвала саморобні фільтри", "змайстрували саморобні фільтри"),
          sci: W(0.5, "придумав, як промивати фільтри", "придумала, як промивати фільтри", "придумали, як промивати фільтри"),
          sec: W(0.5, "по черзі вичищав фільтри вручну", "по черзі вичищала фільтри вручну", "по черзі вичищали фільтри вручну") } },
        { id: "v3", t: "Параноя: хто з нас заражений?", diff: 1.75, lethal: "fight", social: true, ways: {
          psy: W(1, "заспокоїв людей", "заспокоїла людей", "заспокоїли людей"),
          med: W(0.5, "довів, що ніхто не заражений", "довела, що ніхто не заражений", "довели, що ніхто не заражений"),
          sec: W(0.5, "запровадив суворий порядок", "запровадила суворий порядок", "запровадили суворий порядок") } },
        { id: "v4", t: "Закінчуються ліки", diff: 2.75, lethal: "sick", ways: {
          sci: W(1, "синтезував ліки", "синтезувала ліки", "синтезували ліки"),
          med: W(0.5, "розтягнув запас ліків", "розтягнула запас ліків", "розтягнули запас ліків"),
          wild: W(0.5, "знайшов замінник серед трав у запасах", "знайшла замінник серед трав у запасах", "знайшли замінник серед трав у запасах"),
          food: W(0.5, "підтримував усіх правильним харчуванням", "підтримувала всіх правильним харчуванням", "підтримували всіх правильним харчуванням") } },
        { id: "v5", t: "Хтось ломиться у двері", diff: 2.5, lethal: "intruders", ways: {
          sec: W(1, "дав відсіч", "дала відсіч", "дали відсіч"),
          build: W(0.5, "укріпив двері", "укріпила двері", "укріпили двері"),
          psy: W(0.5, "переконав непроханих гостей піти", "переконала непроханих гостей піти", "переконали непроханих гостей піти") } },
        { id: "v6", t: "Вода в трубах із заражених кварталів", diff: 1, lethal: "sick", wp: true, ways: {
          sci: V(1, "очисти{в} воду"), wild: V(0.5, "знай{шов|шла|шли} чисте джерело") } },
        { id: "v8", t: "Рація ловить координати пункту вакцинації", diff: 2.25, lethal: "sick", ways: {
          comm: V(1, "розшифрува{в} сигнал і дізна{вся}, коли привезуть вакцину"), trans: V(1, "доїхав до пункту й повернувся з вакциною|доїхала до пункту й повернулася з вакциною|доїхали до пункту й повернулися з вакциною"), med: V(0.5, "знай{шов|шла|шли} в аптечці, чим протриматися до вакцини") } },
      ],
      afterNeeds: { trans: 1, comm: 1, med: 1, food: 0.5, sec: 0.5 },
      ending: {
        colony: "Ви дісталися карантинної зони й стали частиною тих, хто відроджує країну. Вашу групу там згадували як найзібранішу.",
        survived: "Ви вийшли у порожній світ і знайшли, де жити. Людей мало, але ви не самі.",
        barely: "Порожні міста, мовчазне радіо. Ви живі, але світ навколо так і не прокинувся.",
        dead: "«Сірий сон» дістав вас і під землею.",
      },
    },
    {
      id: "flare", t: "Сонячний шторм", months: 12,
      d: "Наймогутніший за всю історію спалах на Сонці спалив електромережі й усю електроніку на планеті. Магнітні бурі не вщухають, і на поверхні небезпечно навіть просто стояти під небом. Сонце має пройти пік активності, а це приблизно рік. Після цього можна вийти й почати все з нуля.",
      after: "Нічого цифрового не працює. Цінуються механіка, аналогове радіо й руки, що вміють працювати.",
      inside: [
        { id: "f1", t: "Вентилятори стали", diff: 3, lethal: "sick", pf: true, ways: {
          tech: W(1, "запустив вентилятори вручну", "запустила вентилятори вручну", "запустили вентилятори вручну"),
          build: W(0.5, "змайстрував ручний привід", "змайструвала ручний привід", "змайстрували ручний привід"),
          sec: W(0.5, "крутив привід цілодобово", "крутила привід цілодобово", "по черзі крутили привід"),
          sci: W(0.5, "придумав схему природної тяги", "придумала схему природної тяги", "придумали схему природної тяги") } },
        { id: "f2", t: "Темрява й безвихідь ламають людей", diff: 2.5, lethal: "fight", pf: true, social: true, ways: {
          psy: W(1, "не дав людям зламатися", "не дала людям зламатися", "не дали людям зламатися"),
          tech: W(0.5, "змайстрував світильники", "змайструвала світильники", "змайстрували світильники"),
          food: W(0.5, "влаштовував спільні вечері", "влаштовувала спільні вечері", "влаштовували спільні вечері") } },
        { id: "f3", t: "Вода в цистерні отруєна", diff: 3, lethal: "sick", wp: true, ways: {
          sci: W(1, "очистив воду", "очистила воду", "очистили воду"),
          wild: W(0.5, "очистив воду по-польовому", "очистила воду по-польовому", "очистили воду по-польовому"),
          med: W(0.5, "вчасно помітив отруєння", "вчасно помітила отруєння", "вчасно помітили отруєння"),
          tech: W(0.5, "зібрав фільтр із підручних засобів", "зібрала фільтр із підручних засобів", "зібрали фільтр із підручних засобів") } },
        { id: "f4", t: "Важка травма під час ремонту", diff: 1.5, lethal: "injury", ways: {
          med: W(1, "прооперував пораненого", "прооперувала пораненого", "прооперували пораненого"),
          wild: W(0.5, "надав першу допомогу", "надала першу допомогу", "надали першу допомогу"),
          sci: W(0.5, "знайшов, чим знезаразити рану", "знайшла, чим знезаразити рану", "знайшли, чим знезаразити рану"),
          sec: W(0.5, "знав, як зупинити кров, — бачив поранення раніше", "знала, як зупинити кров, — бачила поранення раніше", "знали, як зупинити кров, — бачили поранення раніше") } },
        { id: "f5", t: "Їжі не вистачає на останні місяці", diff: 3.5, lethal: "hunger", fs: true, perHead: true, ways: {
          food: W(1, "розтягнув запаси", "розтягнула запаси", "розтягнули запаси"),
          sci: W(0.5, "виростив гриби в підвалі", "виростила гриби в підвалі", "виростили гриби в підвалі") } },
        { id: "f6", t: "Пожежа в коморі", diff: 1.5, lethal: "injury", ways: {
          sec: V(1, "загаси{в} пожежу"), build: V(0.5, "розібра{в} перегородку, щоб вогонь не пішов далі"), sci: V(0.5, "знай{шов|шла|шли}, чим гасити хімію") } },
        { id: "f7", t: "Мародери полюють на будь-яку справну техніку", diff: 1.75, lethal: "intruders", ways: {
          sec: V(1, "відбив мародерів|відбила мародерів|відбили мародерів"), psy: V(0.5, "домови{вся} з ними") } },
      ],
      afterNeeds: { tech: 1, build: 1, food: 1, comm: 0.5, wild: 0.5 },
      ending: {
        colony: "Ви першими в окрузі повернули світло. Ваше селище стало місцем, куди сходилися люди з усієї області.",
        survived: "Без електрики світ став повільним і тихим, але ви знайшли в ньому своє місце.",
        barely: "Світ без електрики виявився жорстокішим, ніж ви думали. Ви тримаєтесь, але ледве.",
        dead: "Бункер став вашою останньою сховкою.",
      },
    },
    {
      id: "zombie", t: "Зомбі «Сірі»", months: 24, endNeed: ["build", "sec"], hide: "поки сірі не розбрелися", fantasy: true,
      d: "Інфекція перетворює людей на повільних, але невтомних сірих. Вони йдуть на будь-який звук і не зупиняються ніколи. Але сірі нічого не їдять, і їхні тіла поволі розпадаються. За два роки від них мало що лишиться, тож головне — пересидіти.",
      after: "Міста кишать сірими, але вони повільні й тупі. Виживають ті, хто має стіни, зброю й ліки.",
      inside: [
        { id: "z1", t: "Когось подряпав заражений", diff: 2.75, lethal: "sick", ways: {
          med: V(1, "вчасно обробив рану й ізолював хворого|вчасно обробила рану й ізолювала хворого|вчасно обробили рану й ізолювали хворого"),
          sci: V(0.5, "розібра{в} симптоми й зрозумі{в}, що це не зараження"),
          psy: V(0.5, "переконав усіх не панікувати|переконала всіх не панікувати|переконали всіх не панікувати") } },
        { id: "z2", t: "Сірі скребуться у вентиляцію", diff: 3.5, lethal: "intruders", ways: {
          sec: V(1, "відбива{в} їх, поки шахту не закрили"),
          build: V(1, "заварив шахту ґратами|заварила шахту ґратами|заварили шахту ґратами"),
          tech: V(0.5, "перекину{в} вентиляцію на запасний канал") } },
        { id: "z3", t: "Хтось приховує укус", diff: 1.75, lethal: "fight", social: true, ways: {
          psy: V(1, "вмови{в} зізнатися"),
          med: V(1, "оглянув усіх і знайшов укус|оглянула всіх і знайшла укус|оглянули всіх і знайшли укус") } },
        { id: "z4", t: "Генератор шумить і приваблює їх", diff: 3.5, lethal: "intruders", ways: {
          tech: V(1, "приглуши{в} генератор"),
          build: V(1, "обшив генератор звукоізоляцією|обшила генератор звукоізоляцією|обшили генератор звукоізоляцією"),
          sec: V(0.5, "трима{в} оборону біля входу") } },
        { id: "z5", t: "Живі люди просяться всередину, серед них може бути заражений", diff: 2.75, lethal: "intruders", ways: {
          med: V(1, "оглянув їх через решітку й відсіяв заражених|оглянула їх через решітку й відсіяла заражених|оглянули їх через решітку й відсіяли заражених"),
          psy: V(0.5, "домови{вся} з ними по-людськи"),
          sec: V(0.5, "не да{в} їм прорватися силою") } },
        { id: "z6", t: "Їжі не вистачає", diff: 2, lethal: "hunger", perHead: true, fs: true, ways: {
          food: V(1, "розтягну{в} запаси"), wild: V(0.5, "здобу{в} їжу на вилазці") } },
        { id: "z8", t: "Пальне для генератора скінчилося", diff: 2, lethal: "cold", pf: true, ways: {
          trans: V(1, "злив пальне з покинутих машин на парковці|злила пальне з покинутих машин на парковці|злили пальне з покинутих машин на парковці"), tech: V(1, "переве{в} генератор на олію з кухні" ), wild: V(0.5, "утепли{в} відсіки, як у землянці") } },
      ],
      afterNeeds: { sec: 1, build: 1, med: 1, food: 0.5 },
      exit: ["Двері відчинилися, і першим, що почули, було далеке шаркання тисяч ніг.", "Місто стояло мертве. Лише десь у кінці вулиці повільно хиталася сіра постать."],
      ending: {
        colony: "За кілька років ваш укріплений табір став острівцем життя серед сірого моря. Сірі старішали й слабшали, а ви — ні.",
        survived: "Ви навчилися жити поряд із сірими: тихо, обережно, за високими стінами.",
        barely: "Сірих було надто багато, а вас — надто мало. Кожен день на поверхні міг стати останнім.",
        dead: "Двері бункера так ніхто й не відчинив зсередини.",
      },
    },
    {
      id: "machines", t: "Повстання машин «Сітка»", months: 24, endNeed: [], fantasy: true,
      d: "Штучний інтелект захопив усе, що має чип: дрони, машини, «розумні» будинки. Він полює на будь-який сигнал і будь-яку людину, яку бачить. Почалося все із «Судного дня»: першими Сітка вдарила по командних центрах. Тепер вона виготовляє машини, схожі на людей. Але Сітці потрібна енергія, а електростанції без людей поступово зупиняться. За два роки вона осліпне й оглухне.",
      after: "Усе цифрове — ворог. Виживають ті, хто вміє з аналоговою технікою, старим радіо й лісом.",
      inside: [
        { id: "m1", t: "Дрон завис над входом", diff: 3.25, lethal: "intruders", ways: {
          sec: V(1, "зби{в} дрон"), tech: V(1, "заглуши{в} дрон саморобним передавачем"), wild: V(0.5, "замаскува{в} вхід") } },
        { id: "m2", t: "«Розумний» замок заблокував відсік", diff: 3.5, lethal: "cold", ways: {
          tech: V(1, "розібра{в} замок"), comm: V(1, "перепрограмува{в} контролер"), sec: V(0.5, "виби{в} двері") } },
        { id: "m10", t: "Табір людей за сорок кілометрів, але дорога під наглядом Сітки", diff: 2.25, lethal: "hunger", fs: true, ways: {
          comm: V(1, "вийш{ов|ла|ли} на зв'язок із табором коротким шифрованим сигналом"), trans: V(1, "довіз припаси з табору вночі, без фар|довезла припаси з табору вночі, без фар|довезли припаси з табору вночі, без фар"), wild: V(0.5, "прові{в} інших лісом, де не літають дрони") } },
        { id: "m4", t: "Система фільтрації збожеволіла", diff: 3, lethal: "sick", pf: true, ways: {
          tech: V(1, "відключи{в} систему й запусти{в} вручну"), sci: V(1, "розрахува{в} очищення без автоматики"), build: V(0.5, "зроби{в} саморобний фільтр") } },
        { id: "m5", t: "Старий робот-кур'єр шкребеться в двері", diff: 2.75, lethal: "intruders", ways: {
          tech: V(1, "вимкну{в} робота"), sec: V(1, "розбив робота|розбила робота|розбили робота") } },
        { id: "m6", t: "Треба збудувати клітку Фарадея від сканування", diff: 3.5, lethal: "intruders", ways: {
          build: V(1, "обшив відсік сіткою|обшила відсік сіткою|обшили відсік сіткою"), tech: V(1, "заземли{в} все, що могло видати сигнал"), sci: V(0.5, "розрахува{в} екранування") } },
        { id: "m7", t: "Їжі не вистачає", diff: 2, lethal: "hunger", perHead: true, fs: true, ways: {
          food: V(1, "розтягну{в} запаси"), wild: V(0.5, "здобу{в} їжу на вилазці") } },
        { id: "m8", t: "Біля дверей людина просить впустити. З її рота не йде пара", diff: 3.25, lethal: "intruders", ways: {
          sci: V(1, "помітив, що гість не дихає|помітила, що гість не дихає|помітили, що гість не дихає"), sec: V(1, "не пусти{в} гостя всередину"), tech: V(0.5, "просвіти{в} гостя саморобним сканером") } },
        { id: "m9", t: "«Хто з нас машина?»", diff: 1, lethal: "fight", social: true, ways: {
          psy: V(1, "не дав підозрам перерости в бійку|не дала підозрам перерости в бійку|не дали підозрам перерости в бійку"), med: V(0.5, "перевірив кожному пульс і поклав край підозрам|перевірила кожному пульс і поклала край підозрам|перевірили кожному пульс і поклали край підозрам") } },
      ],
      afterNeeds: { tech: 1, comm: 1, wild: 1, build: 0.5 },
      exit: ["Небо гуділо дронами. Двері відчинили в сутінках, коли дрони поверталися на зарядку.", "На кожному розі мовчали камери. Уже було відомо: мовчать вони лише тоді, коли не бачать."],
      ending: {
        colony: "Ви збудували табір, де не було жодного чипа, і машини вас не помічали. До вас приходили ті, хто втомився ховатися.",
        survived: "Життя без електроніки виявилося повільним, але живим. Машини шукали сигнали — а ви мовчали.",
        barely: "Кожен звук міг вас видати. Ви живі, але живете пошепки.",
        dead: "Машини знайшли бункер раніше, ніж ви встигли вийти.",
      },
    },
    {
      id: "aliens", t: "Прибульці «Жнива»", months: 12, endNeed: ["comm"], fantasy: true,
      d: "Над містами зависли кораблі, і промені почали забирати людей із поверхні. Ніхто не повертається. Кораблі збирають усіх, кого бачать, але, судячи з усього, жнива тривають рік. Потім вони полетять далі, і ті, хто сховався під землею, лишаться.",
      after: "Кораблі досі висять у небі. Виживають ті, хто вміє ховатися, розуміти чужу техніку й знаходити своїх.",
      inside: [
        { id: "a1", t: "Промінь сканує землю, потрібне екранування", diff: 3, lethal: "intruders", ways: {
          build: V(1, "засипав вентиляцію землею й металом|засипала вентиляцію землею й металом|засипали вентиляцію землею й металом"), sci: V(1, "зрозумі{в}, що промінь не бачить крізь свинець"), tech: V(0.5, "вимкну{в} усе, що світилося") } },
        { id: "a2", t: "Невідомий слиз у цистерні з водою", diff: 1.5, lethal: "sick", wp: true, ways: {
          sci: V(1, "знешкоди{в} слиз"), med: V(0.5, "вчасно помітив отруєння|вчасно помітила отруєння|вчасно помітили отруєння"), wild: V(0.5, "знай{шов|шла|шли} чисте джерело") } },
        { id: "a3", t: "Хтось хоче здатися прибульцям", diff: 1, lethal: "fight", social: true, ways: {
          psy: V(1, "відмови{в} від божевільного кроку"), sec: V(0.5, "просто не пусти{в} до дверей") } },
        { id: "a4", t: "Інопланетна рослина проросла в коморі", diff: 2.75, lethal: "hunger", ways: {
          food: V(1, "врятува{в} запаси"), sci: V(1, "знай{шов|шла|шли}, чим знищити рослину") } },
        { id: "a5", t: "Дрони-розвідники біля входу", diff: 1.75, lethal: "intruders", ways: {
          sec: V(1, "знешкоди{в} розвідника"), wild: V(1, "замаскува{в} вхід так, що його не знайшли") } },
        { id: "a6", t: "Дивна хвороба: люди сплять добами", diff: 1.5, lethal: "sick", ways: {
          med: V(1, "доглядав сплячих і будив їх|доглядала сплячих і будила їх|доглядали сплячих і будили їх"), sci: V(0.5, "здогада{вся}, що це від світіння корабля") } },
        { id: "a7", t: "Їжі не вистачає", diff: 2, lethal: "hunger", perHead: true, fs: true, ways: {
          food: V(1, "розтягну{в} запаси"), wild: V(0.5, "здобу{в} їжу на вилазці") } },
      ],
      afterNeeds: { wild: 1, sci: 1, comm: 1, food: 0.5 },
      exit: ["Небо було незвично синім. Кораблі висіли над горизонтом і, здавалося, спали.", "Ні птахів, ні людей. Лише довгі тіні кораблів на полях."],
      ending: {
        colony: "Ви навчилися жити під кораблями: ховатися, обманювати промені, знаходити своїх. Люди збиралися до вас звідусіль.",
        survived: "Кораблі не пішли. Але й ви не здалися.",
        barely: "Щоночі небо світилося. Щоранку когось бракувало.",
        dead: "Промінь знайшов ваш бункер.",
      },
    },
    {
      id: "silence", t: "«Тиша»: світ без дітей", months: 24, endNeed: ["kids"], fantasy: true,
      d: "Вірус зробив безплідними всіх, хто дихав повітрям на поверхні. За кілька тижнів на планеті не лишилося жодної людини, здатної мати дітей. Вірус живе в повітрі близько двох років, і лише ті, хто пересидить цей час під землею, збережуть здатність продовжити рід. Майбутнє людства — у бункерах.",
      after: "Світ тихий і старий: жодної дитини на поверхні. Майбутнє людей — у тих, хто вийде з бункерів.",
      inside: [
        { id: "t1", t: "Сильне запалення в одного з вас", diff: 2.5, lethal: "sick", ways: {
          med: V(1, "вилікува{в} запалення"), sci: V(0.5, "зроби{в} ліки з того, що було") } },
        { id: "t2", t: "Спалах ревнощів", diff: 1, lethal: "fight", social: true, ways: {
          psy: V(1, "погаси{в} ревнощі"), sec: V(0.5, "розборони{в} бійку") } },
        { id: "t3", t: "Вірус просочується крізь фільтри", diff: 3, lethal: "sick", ways: {
          sci: V(1, "знай{шов|шла|шли}, звідки він тече"), tech: V(1, "перебрав фільтри|перебрала фільтри|перебрали фільтри"), build: V(0.5, "загерметизува{в} щілини") } },
        { id: "t4", t: "Люди з поверхні вимагають «поділитися майбутнім»", diff: 3.5, lethal: "intruders", ways: {
          sec: V(1, "трима{в} двері"), psy: V(1, "домови{вся} з ними") } },
        { id: "t8", t: "Інкубатор у лабораторії бункера знеструмився", diff: 2.5, lethal: "cold", pf: true, ways: {
          tech: V(1, "запусти{в} резервне живлення"), sci: V(1, "перенаштува{в} інкубатор на економний режим"), build: V(0.5, "утепли{в} лабораторію ковдрами й пінопластом") } },
        { id: "t6", t: "Важка травма під час ремонту", diff: 1, lethal: "injury", ways: {
          med: V(1, "прооперува{в} пораненого"), wild: V(0.5, "нада{в} першу допомогу") } },
        { id: "t7", t: "Їжі не вистачає", diff: 2.75, lethal: "hunger", perHead: true, fs: true, ways: {
          food: V(1, "розтягну{в} запаси"), wild: V(0.5, "здобу{в} їжу на вилазці") } },
      ],
      afterNeeds: { kids: 1, med: 1, food: 1, psy: 0.5 },
      exit: ["Надворі було тихо — тихіше, ніж будь-коли. Ніде не плакала жодна дитина.", "На дитячому майданчику біля бункера іржавіли гойдалки."],
      ending: {
        colony: "Через кілька років у вашому селищі знову зазвучав дитячий сміх. Таких місць на світі були одиниці.",
        survived: "Ви вижили. Але питання, чи буде після вас хтось, лишалося відкритим.",
        barely: "Ви трималися, але світ навколо старів разом із вами.",
        dead: "Тиша поглинула й ваш бункер.",
      },
    },
    {
      id: "flood", t: "Великий потоп", months: 24, endNeed: ["trans"],
      d: "Льодовики розтанули за кілька місяців, і океан піднявся на 60 метрів. Ваш бункер — герметичне сховище в пагорбі, одному з небагатьох, що лишилися над водою. Перші два роки на поверхні шторми й цунамі: вода ще не знайшла свого рівня. Потім вона заспокоїться, і можна буде вийти.",
      after: "Суходолу лишилось мало. Виживають ті, хто має човни, вміє будувати на пагорбах і ловити рибу.",
      inside: [
        { id: "fl1", t: "Вода просочується крізь стіни", diff: 1.5, lethal: "injury", ways: {
          build: V(1, "загерметизува{в} стіни"), tech: V(1, "налагоди{в} відкачування") } },
        { id: "fl2", t: "Цвіль від вологи", diff: 2.5, lethal: "sick", ways: {
          med: V(1, "лікува{в} кашель і висип"), sci: V(1, "знешкоди{в} цвіль") } },
        { id: "fl3", t: "Зламалися насоси", diff: 1.5, lethal: "injury", pf: true, ways: {
          tech: V(1, "полагоди{в} насоси"), build: V(0.5, "зроби{в} ручну помпу"), sec: V(0.5, "вичерпува{в} воду відрами цілодобово") } },
        { id: "fl4", t: "Холод від вологи пробирає до кісток", diff: 3.25, lethal: "cold", ways: {
          build: V(1, "утепли{в} відсіки"), tech: V(1, "налагоди{в} обігрів") } },
        { id: "fl5", t: "Сварки через тісноту", diff: 1, lethal: "fight", social: true, ways: {
          psy: V(1, "втримав людей разом|втримала людей разом|втримали людей разом"), build: V(0.5, "зроби{в} перегородки, щоб кожен мав свій куток") } },
        { id: "fl6", t: "Човен з чужими біля люка", diff: 3.75, lethal: "intruders", ways: {
          sec: V(1, "відбив чужих|відбила чужих|відбили чужих"), psy: V(1, "домови{вся} з ними") } },
        { id: "fl7", t: "Їжі не вистачає", diff: 2, lethal: "hunger", perHead: true, fs: true, ways: {
          food: V(1, "розтягну{в} запаси"), wild: V(0.5, "налови{в} риби") } },
      ],
      afterNeeds: { build: 1, trans: 1, food: 1, wild: 0.5 },
      exit: ["Люк відчинився просто над водою. До берега довелося пливти.", "Там, де було місто, тепер блищало море. Над водою стирчали лише дахи висоток."],
      ending: {
        colony: "Ваше селище на пагорбі стало портом для всіх, хто ще плавав. Сюди везли рибу, сіль і новини.",
        survived: "Ви навчилися жити з водою: будувати вище, ловити рибу, не боятися хвиль.",
        barely: "Вода забирала все, що ви будували. Але ви трималися.",
        dead: "Вода зрештою знайшла шлях і до бункера.",
      },
    },
    {
      id: "asteroid", t: "Астероїд", months: 48, endNeed: ["food"],
      d: "Астероїд завширшки з місто впав в океан. Цунамі змили узбережжя всіх континентів, а пил закрив сонце. Почалася пилова зима: холод, темрява, мертві поля. Пил осідатиме роками, і лише через чотири роки сонце знову почне прогрівати землю.",
      after: "Пилова зима відступає, але землю треба відбудовувати з нуля: їжа, житло, розуміння, що буде далі.",
      inside: [
        { id: "as1", t: "Афтершок тріснув стіни", diff: 1.5, lethal: "injury", ways: {
          build: V(1, "укріпи{в} стіни"), sec: V(0.5, "розбира{в} завали голими руками") } },
        { id: "as2", t: "Пил у повітрі", diff: 3, lethal: "sick", ways: {
          sci: V(1, "розрахува{в} очищення повітря"), tech: V(1, "перебрав фільтри|перебрала фільтри|перебрали фільтри"), med: V(0.5, "лікува{в} кашель") } },
        { id: "as3", t: "Холод", diff: 3.25, lethal: "cold", ways: {
          build: V(1, "утепли{в} відсіки"), tech: V(1, "налагоди{в} обігрів") } },
        { id: "as8", t: "Радіо ловить сигнал евакуаційної колони", diff: 2.25, lethal: "hunger", fs: true, ways: {
          comm: V(1, "вийш{ов|ла|ли} на зв'язок і домови{вся} про скидання припасів"), trans: V(1, "дістався до колони й повернувся з припасами|дісталася до колони й повернулася з припасами|дісталися до колони й повернулися з припасами"), wild: V(0.5, "знай{шов|шла|шли} дорогу між кратерами") } },
        { id: "as5", t: "«А чи є ще надія?»", diff: 1, lethal: "fight", social: true, ways: {
          psy: V(1, "не да{в} людям зламатися"), sci: V(0.5, "поясни{в}, коли розвіється пил") } },
        { id: "as6", t: "Важка травма", diff: 1, lethal: "injury", ways: {
          med: V(1, "прооперува{в} пораненого"), wild: V(0.5, "нада{в} першу допомогу") } },
        { id: "as7", t: "Їжі не вистачає", diff: 2.5, lethal: "hunger", perHead: true, fs: true, ways: {
          food: V(1, "розтягну{в} запаси"), wild: V(0.5, "здобу{в} їжу на вилазці") } },
      ],
      afterNeeds: { food: 1, build: 1, sci: 1, wild: 0.5 },
      exit: ["Сонце світило тьмяно, ніби крізь брудне скло. Але світило.", "Земля була вкрита сірим шаром пилу, з-під якого вже пробивалася трава."],
      ending: {
        colony: "Через кілька років ваші поля дали перший справжній урожай. На нього прийшли люди з усієї округи.",
        survived: "Небо світлішало з кожним роком, і разом із ним ви.",
        barely: "Пил ще довго падав з неба. Ви трималися, але ледве.",
        dead: "Пил засипав і вхід до бункера.",
      },
    },
    {
      id: "bloom", t: "«Цвітіння»: отруйний пилок", months: 24, endNeed: ["food"], fantasy: true,
      d: "За одну весну рослини мутували: їхній пилок убиває за кілька годин. Квітне все — від трави на газонах до дерев у парках. Але мутація нестабільна, і кожне наступне покоління рослин слабше. За два сезони пилок перестане бути смертельним.",
      after: "Поверхня квітне смертельною красою. Виживають ті, хто відрізнить безпечну їжу, лікує й розуміє рослини.",
      inside: [
        { id: "b1", t: "Пилок у вентиляції", diff: 3, lethal: "sick", ways: {
          tech: V(1, "перебрав фільтри|перебрала фільтри|перебрали фільтри"), sci: V(1, "знай{шов|шла|шли}, чим нейтралізувати пилок") } },
        { id: "b2", t: "Алергічний шок", diff: 1.75, lethal: "sick", ways: {
          med: V(1, "врятува{в} задиханого"), sci: V(0.5, "зроби{в} антигістамінне з того, що було") } },
        { id: "b3", t: "Коріння проросло крізь стіни", diff: 1.5, lethal: "injury", ways: {
          build: V(1, "залата{в} стіни"), wild: V(1, "знай{шов|шла|шли}, як зупинити коріння") } },
        { id: "b4", t: "Отруєний урожай з гідропоніки", diff: 2.75, lethal: "sick", ways: {
          food: V(1, "вчасно відбракува{в} отруєне"), sci: V(1, "перевіри{в} урожай на токсини") } },
        { id: "b5", t: "Комахи-запилювачі в бункері", diff: 1, lethal: "injury", ways: {
          wild: V(1, "вигна{в} рій"), sec: V(0.5, "відбива{вся} від комах") } },
        { id: "b6", t: "Сварка", diff: 1, lethal: "fight", social: true, ways: {
          psy: V(1, "втримав людей разом|втримала людей разом|втримали людей разом"), sec: V(0.5, "розборони{в} бійку") } },
        { id: "b7", t: "Їжі не вистачає", diff: 2, lethal: "hunger", perHead: true, fs: true, ways: {
          food: V(1, "розтягну{в} запаси"), wild: V(0.5, "знай{шов|шла|шли} безпечні корені") } },
      ],
      afterNeeds: { food: 1, med: 1, sci: 1, build: 0.5 },
      exit: ["Світ був неймовірно гарним: квіти до пояса, барвисті, як у казці. І смертельні.", "Повітря пахло медом. Респіратори довелося носити ще довго."],
      ending: {
        colony: "Ви навчилися відрізняти добрі рослини від смертельних, і ваші сади годували всіх навколо.",
        survived: "Поверхня лишалася небезпечною, але ви знали, де можна ходити, а де — ні.",
        barely: "Кожен вдих був ризиком. Ви жили, але не дихали вільно.",
        dead: "Пилок пробрався й у бункер.",
      },
    },
    {
      id: "swarm", t: "«Рій»: гігантські комахи", months: 18, endNeed: ["build"], hide: "поки рій не полетів далі", fantasy: true,
      d: "Після аварії на хімічному заводі комахи за кілька поколінь виросли до розмірів собаки. Вони голодні, і рої полюють на все живе. Але гігантські комахи живуть один сезон, а кожне наступне покоління дрібніше. Півтора року — і рої вимруть самі.",
      after: "Рої бродять містами. Виживають ті, хто має стіни, хімію й силу.",
      inside: [
        { id: "s1", t: "Комахи прогризають стіну", diff: 3, lethal: "intruders", ways: {
          build: V(1, "укріпи{в} стіну"), sec: V(1, "відбива{в} їх біля пролому") } },
        { id: "s2", t: "Отруйний укус", diff: 2, lethal: "sick", ways: {
          med: V(1, "вивів отруту|вивела отруту|вивели отруту"), sci: V(0.5, "зроби{в} протиотруту") } },
        { id: "s3", t: "Кладка яєць у коморі", diff: 3.25, lethal: "hunger", ways: {
          food: V(1, "врятува{в} запаси"), sci: V(1, "знищи{в} кладку") } },
        { id: "s4", t: "Хімікати від комах отруюють і людей", diff: 3, lethal: "sick", ways: {
          sci: V(1, "розрахува{в} безпечну дозу"), med: V(1, "відкача{в} отруєних") } },
        { id: "s5", t: "Хтось пропонує вимкнути опалення, бо комахи бояться холоду", diff: 1, lethal: "fight", social: true, ways: {
          psy: V(1, "допом{іг|огла|огли} домовитися"), sci: V(0.5, "поясни{в}, чим це закінчиться") } },
        { id: "s8", t: "Рій забив повітрозабірник", diff: 2.75, lethal: "sick", ways: {
          build: V(1, "розібра{в} і прочисти{в} повітрозабірник"), tech: V(1, "запусти{в} вентилятори на реверс"), wild: V(0.5, "відігна{в} рій димом") } },
        { id: "s7", t: "Важка травма", diff: 1, lethal: "injury", ways: {
          med: V(1, "прооперува{в} пораненого"), wild: V(0.5, "нада{в} першу допомогу") } },
      ],
      afterNeeds: { build: 1, sci: 1, sec: 1, food: 0.5 },
      exit: ["Надворі стояв гул, як від тисячі трансформаторів. Рій пролетів десь далеко.", "На стінах будинків чорніли залишки гігантських гнізд."],
      ending: {
        colony: "Ваш табір із хімічними ровами й високими стінами став притулком для всієї округи.",
        survived: "Ви навчилися знати, коли рій спить, і жити в ці години.",
        barely: "Гул рою снився вам щоночі. Ви живі, але ледве.",
        dead: "Рій прогриз шлях до бункера.",
      },
    },
    {
      id: "fog", t: "«Туман»", months: 12, endNeed: ["comm"], hide: "поки те, що прийшло з туману, не повернулося назад", fantasy: true,
      d: "Невідомий туман за добу вкрив землю. Хто в нього заходить, не повертається, а з глибини чути звуки, яких не видає жодна відома тварина. Останнє, що встигло передати радіо: туман відступає з півдня приблизно на сто кілометрів на місяць. За рік він має піти й звідси.",
      after: "Туман поріділ, але не зник. Виживають ті, хто тримається разом, знає дорогу і може покликати своїх.",
      inside: [
        { id: "fg1", t: "Туман просочується під двері", diff: 2.25, lethal: "sick", ways: {
          build: V(1, "загерметизува{в} двері"), sci: V(1, "зрозумі{в}, що туман боїться тепла") } },
        { id: "fg2", t: "Голоси з туману кличуть на ім'я", diff: 1, lethal: "fight", social: true, ways: {
          psy: V(1, "втримав людей від дверей|втримала людей від дверей|втримали людей від дверей"), sec: V(0.5, "просто стоя{в} біля дверей") } },
        { id: "fg8", t: "Ліки лишилися в аптеці за два квартали, у тумані", diff: 2.0, lethal: "sick", ways: {
          trans: V(1, "довіз ліки, їдучи по навігатору наосліп|довезла ліки, їдучи по навігатору наосліп|довезли ліки, їдучи по навігатору наосліп"), wild: V(1, "пройш{ов|ла|ли} до аптеки й назад по натягнутій мотузці"), comm: V(0.5, "скорегува{в} маршрут по рації") } },
        { id: "fg4", t: "Щось велике тисне на люк", diff: 3, lethal: "intruders", ways: {
          sec: V(1, "трима{в} люк"), build: V(1, "підпер люк балками|підперла люк балками|підперли люк балками") } },
        { id: "fg5", t: "Ліхтарі гаснуть один за одним", diff: 1, lethal: "fight", pf: true, ways: {
          tech: V(1, "повернув світло|повернула світло|повернули світло"), sci: V(0.5, "зроби{в} саморобні лампи") } },
        { id: "fg9", t: "Туман просочився в нижній відсік", diff: 3, lethal: "sick", ways: {
          build: V(1, "заліпи{в} щілини в нижньому відсіку"), sci: V(1, "зрозумі{в}, що туман осідає від сирості, і висуши{в} повітря"), tech: V(0.5, "перекри{в} вентиляцію нижнього відсіку") } },
        { id: "fg7", t: "Їжі не вистачає", diff: 3, lethal: "hunger", perHead: true, fs: true, ways: {
          food: V(1, "розтягну{в} запаси"), wild: V(0.5, "здобу{в} їжу на вилазці") } },
      ],
      afterNeeds: { comm: 1, wild: 1, psy: 1, sec: 0.5 },
      exit: ["Туман поріділ. Крізь нього вперше за місяці проглянуло сонце.", "Біля дверей бункера на землі були сліди. Дуже великі."],
      ending: {
        colony: "Ваше радіо стало маяком: на нього йшли люди, що вижили в тумані. Разом ви навчилися його обходити.",
        survived: "Туман приходив і відступав. Ви навчилися його чекати.",
        barely: "Щоразу, коли туман підходив до табору, хтось не спав усю ніч.",
        dead: "Туман зрештою зайшов і в бункер.",
      },
    },
    {
      id: "coldsun", t: "«Холодне Сонце»", months: 60, endNeed: ["food", "tech"], fantasy: true,
      d: "Сонце раптово потьмяніло: вчені кажуть, що воно входить у фазу, якої не бачило людство. На Землі вічні сутінки, морози до мінус п'ятдесяти, замерзають навіть моря. Найхолодніша фаза має тривати п'ять років. Потім Сонце стабілізується, хай і тьмяніше, ніж було.",
      after: "Сонце світить, але гріє ледь-ледь. Виживають ті, хто має тепло, енергію й теплиці.",
      inside: [
        { id: "cs1", t: "Тріснула ізоляція, бункер вистигає", diff: 3.25, lethal: "cold", ways: {
          build: V(1, "залата{в} ізоляцію"), tech: V(1, "перекину{в} весь обігрів на житловий відсік") } },
        { id: "cs2", t: "Обмороження на вилазці", diff: 1.5, lethal: "injury", ways: {
          med: V(1, "врятува{в} обморожені руки"), wild: V(1, "вчасно поверну{в} всіх до бункера") } },
        { id: "cs3", t: "Лампи для теплиці перегоріли", diff: 3.5, lethal: "hunger", pf: true, ways: {
          tech: V(1, "полагоди{в} лампи"), food: V(1, "пересади{в} розсаду під ті лампи, що лишились") } },
        { id: "cs4", t: "Хтось вирішив, що «все одно кінець»", diff: 1.5, lethal: "fight", social: true, ways: {
          psy: V(1, "не да{в} людям зламатися"), sci: V(0.5, "поясни{в}, що Сонце ще світитиме тисячі років") } },
        { id: "cs5", t: "Грип у холодних відсіках", diff: 2.5, lethal: "sick", ways: {
          med: V(1, "виходи{в} хворих"), food: V(0.5, "відпоюва{в} хворих гарячим бульйоном") } },
        { id: "cs6", t: "Чужі хочуть погрітися біля вашого генератора", diff: 3, lethal: "intruders", ways: {
          sec: V(1, "трима{в} двері"), psy: V(1, "домови{вся} з ними") } },
        { id: "cs7", t: "Їжі не вистачає", diff: 3, lethal: "hunger", perHead: true, fs: true, ways: {
          food: V(1, "розтягну{в} запаси"), wild: V(0.5, "здобу{в} їжу на вилазці") } },
      ],
      afterNeeds: { tech: 1, build: 1, food: 1, wild: 0.5 },
      exit: ["Двері відчинили опівдні, а здавалося, що вечір. Сонце висіло тьмяним мідним диском.", "Сніг скрипів під ногами. Річка промерзла до дна."],
      ending: {
        colony: "Ваші теплі теплиці світилися серед вічних сутінків, і на це світло йшли люди.",
        survived: "Ви навчилися жити в холоді: тепло вдома, їжа під лампами, сонце — коли пощастить.",
        barely: "Холод забирав сили щодня. Ви трималися з останніх.",
        dead: "Холод виявився сильнішим за стіни бункера.",
      },
    },
    {
      id: "night", t: "«Нічні»: вампіри", months: 24, endNeed: ["tech"], hide: "поки не настав світанок і вони не відступили", fantasy: true,
      d: "Вони з'явилися звідусіль за одну ніч. Бояться світла й вогню, вдень ховаються, а вночі полюють на людей. Але вони живляться лише людьми, і коли на поверхні нікого не лишиться, почнуть вимирати з голоду. За два роки їх стане так мало, що можна буде жити.",
      after: "Вдень безпечно, вночі — ні. Виживають ті, хто має світло, міцні стіни й ліки.",
      inside: [
        { id: "nt1", t: "Світло в коридорі погасло", diff: 1.75, lethal: "intruders", pf: true, ways: {
          tech: V(1, "повернув світло|повернула світло|повернули світло"), sci: V(0.5, "зроби{в} саморобні лампи") } },
        { id: "nt2", t: "Хтось уночі відчинив двері, бо почув знайомий голос", diff: 2.5, lethal: "intruders", ways: {
          sec: V(1, "вчасно зачини{в} двері"), psy: V(0.5, "втримав людину|втримала людину|втримали людину") } },
        { id: "nt3", t: "Когось укусили, і він дивно поводиться", diff: 2.25, lethal: "sick", ways: {
          med: V(1, "вилікува{в} укушеного"), sci: V(0.5, "зрозумі{в}, що часник тут ні до чого, а сонце — так") } },
        { id: "nt4", t: "Вони пробують підкоп", diff: 3, lethal: "intruders", ways: {
          build: V(1, "забетонува{в} підлогу"), sec: V(1, "відбива{в} їх у лазі") } },
        { id: "nt5", t: "Пальне для ламп закінчується", diff: 3, lethal: "intruders", pf: true, ways: {
          tech: V(1, "налагоди{в} динамо-ліхтарі"), sci: V(1, "зроби{в} пальне з того, що було") } },
        { id: "nt6", t: "Підозра: хто з нас уже не людина?", diff: 1, lethal: "fight", social: true, ways: {
          psy: V(1, "погаси{в} підозри"), med: V(0.5, "оглянув усіх і довів, що всі люди|оглянула всіх і довела, що всі люди|оглянули всіх і довели, що всі люди") } },
        { id: "nt7", t: "Їжі не вистачає", diff: 3, lethal: "hunger", perHead: true, fs: true, ways: {
          food: V(1, "розтягну{в} запаси"), wild: V(0.5, "здобу{в} їжу на денній вилазці") } },
      ],
      afterNeeds: { tech: 1, build: 1, med: 1, sec: 0.5 },
      exit: ["Двері відчинили о десятій ранку — в найбезпечніший час. Місто спало мертвим сном.", "На дверях будинків білою фарбою були намальовані хрести. Не всі допомогли."],
      ending: {
        colony: "Ваше селище світилося вночі, як маяк. Нічні обходили його стороною, а люди — йшли на світло.",
        survived: "Ви жили від світанку до заходу й ніколи не гасили ламп.",
        barely: "Ночі були довгими. Щоранку ви рахували, чи всі на місці.",
        dead: "Однієї ночі світло в бункері погасло назавжди.",
      },
    },
    {
      id: "beasts", t: "«Звіриний бунт»", months: 24, endNeed: [], hide: "поки зграя не пішла", fantasy: true,
      d: "Тварини раптом почали нападати на людей: від собак і щурів до птахів і оленів. Причина — невідома хвороба, що робить звірів агресивними. Але хворі тварини швидко гинуть, і хвороба вигорає разом із ними. За два роки природа заспокоїться.",
      after: "Ліси й міста належать тваринам. Виживають ті, хто має укріплення, вміє полювати й лікувати укуси.",
      inside: [
        { id: "zb1", t: "Зграя собак підкопується під двері", diff: 3, lethal: "intruders", ways: {
          sec: V(1, "відбив зграю|відбила зграю|відбили зграю"), build: V(1, "забетонува{в} поріг") } },
        { id: "zb2", t: "Щури в коморі", diff: 3, lethal: "hunger", ways: {
          food: V(1, "врятува{в} запаси"), wild: V(1, "переловив щурів|переловила щурів|переловили щурів") } },
        { id: "zb3", t: "Сказ після укусу", diff: 1.75, lethal: "sick", ways: {
          med: V(1, "вчасно зроби{в} щеплення"), sci: V(0.5, "розпізна{в} сказ на ранній стадії") } },
        { id: "zb4", t: "Птахи забили вентиляцію", diff: 2, lethal: "sick", ways: {
          tech: V(1, "прочисти{в} вентиляцію"), build: V(1, "постави{в} ґрати") } },
        { id: "zb5", t: "Хтось приховав домашнього кота", diff: 1, lethal: "fight", social: true, ways: {
          psy: V(1, "погаси{в} сварку"), wild: V(0.5, "переконав усіх, що кіт не небезпечний|переконала всіх, що кіт не небезпечний|переконали всіх, що кіт не небезпечний") } },
        { id: "zb6", t: "Важка травма", diff: 1, lethal: "injury", ways: {
          med: V(1, "прооперува{в} пораненого"), wild: V(0.5, "нада{в} першу допомогу") } },
        { id: "zb8", t: "Тварини підкопуються під стіну", diff: 3, lethal: "intruders", ways: {
          build: V(1, "залив підкоп бетоном|залила підкоп бетоном|залили підкоп бетоном"), wild: V(1, "відляка{в} звірів вогнем"), sec: V(0.5, "трима{в} оборону біля пролому") } },
      ],
      afterNeeds: { sec: 1, wild: 1, build: 1, med: 0.5 },
      exit: ["Над бункером кружляли ворони. Вони чекали.", "У парку навпроти стояли олені й дивилися на вас. Довго."],
      ending: {
        colony: "Ваш табір став першим місцем, де люди знову навчилися ділити землю з тваринами — на своїх умовах.",
        survived: "Ви навчилися полювати на тих, хто полював на вас.",
        barely: "Кожен шурхіт у кущах змушував здригатися. Ви живі, але ледве.",
        dead: "Зграя знайшла шлях у бункер.",
      },
    },
    {
      id: "acid", t: "Кислотні дощі", months: 24, endNeed: ["sci"],
      d: "Вибух на хімічному гіганті підняв у небо хмару отрути. Тепер дощі роз'їдають метал, бетон і шкіру. Хмари поступово розсіюються, але на це піде два роки. До того часу на поверхні не вижити.",
      after: "Дощі вщухають, але вода й земля отруєні. Виживають ті, хто вміє очищати воду, будувати й розуміє хімію.",
      inside: [
        { id: "ac1", t: "Дах роз'їдає, крапає кислота", diff: 1.5, lethal: "injury", ways: {
          build: V(1, "залата{в} дах"), sci: V(0.5, "нейтралізува{в} кислоту") } },
        { id: "ac2", t: "Отруєна вода", diff: 1.25, lethal: "sick", wp: true, ways: {
          sci: V(1, "очисти{в} воду"), wild: V(0.5, "знай{шов|шла|шли} чисте джерело") } },
        { id: "ac3", t: "Опіки після вилазки", diff: 1.25, lethal: "injury", ways: {
          med: V(1, "вилікува{в} опіки"), sci: V(0.5, "зроби{в} нейтралізуючий розчин") } },
        { id: "ac4", t: "Фільтри повітря роз'їло", diff: 3, lethal: "sick", ways: {
          tech: V(1, "перебрав фільтри|перебрала фільтри|перебрали фільтри"), sci: V(1, "зроби{в} вугільні фільтри") } },
        { id: "ac5", t: "Сварка", diff: 1, lethal: "fight", social: true, ways: {
          psy: V(1, "втримав людей разом|втримала людей разом|втримали людей разом"), sec: V(0.5, "розборони{в} бійку") } },
        { id: "ac6", t: "Чужі в протигазах біля входу", diff: 3, lethal: "intruders", ways: {
          sec: V(1, "трима{в} двері"), psy: V(1, "домови{вся} з ними") } },
        { id: "ac7", t: "Їжі не вистачає", diff: 2.75, lethal: "hunger", perHead: true, fs: true, ways: {
          food: V(1, "розтягну{в} запаси"), wild: V(0.5, "здобу{в} їжу на вилазці") } },
      ],
      afterNeeds: { sci: 1, build: 1, food: 1, med: 0.5 },
      exit: ["Дерева стояли голі, з обпаленим листям. Калюжі блищали жовтим.", "Машини на вулиці були поїдені іржею до дірок."],
      ending: {
        colony: "Ваша станція очищення води стала серцем нового селища.",
        survived: "Ви навчилися жити на отруєній землі: знали, що можна пити, а що — ні.",
        barely: "Отрута була всюди. Ви вижили, але кожен ковток був ризиком.",
        dead: "Кислота роз'їла бункер зсередини.",
      },
    },
    {
      id: "heat", t: "Велика спека", months: 24, endNeed: [],
      d: "Клімат зірвався за одне літо: вдень +60°, асфальт плавиться, річки висихають. На поверхню можна вийти лише вночі й ненадовго. Кліматологи встигли сказати, що пік аномалії триватиме два роки. Потім стане легше, хоч і не так, як було.",
      after: "Вдень пекло, вночі — життя. Виживають ті, хто знайде воду, вміє рухатися вночі й ховатися в тіні.",
      inside: [
        { id: "h1", t: "Перегрівся генератор", diff: 1, lethal: "injury", pf: true, ways: {
          tech: V(1, "охолоди{в} генератор"), build: V(0.5, "зроби{в} тінь і протяг") } },
        { id: "h2", t: "Тепловий удар", diff: 1.5, lethal: "sick", ways: {
          med: V(1, "врятува{в} людину від теплового удару"), wild: V(0.5, "знав, як охолодити тіло|знала, як охолодити тіло|знали, як охолодити тіло") } },
        { id: "h3", t: "Вода закінчується", diff: 2.5, lethal: "sick", wp: true, ways: {
          sci: V(1, "налагоди{в} збір конденсату"), wild: V(1, "знай{шов|шла|шли} воду вночі") } },
        { id: "h4", t: "Задуха й дратівливість", diff: 1.25, lethal: "fight", social: true, ways: {
          psy: V(1, "втримав людей разом|втримала людей разом|втримали людей разом"), build: V(0.5, "зроби{в} прохолодніший куток") } },
        { id: "h5", t: "Нічні мародери полюють на воду", diff: 2, lethal: "intruders", ways: {
          sec: V(1, "відбив мародерів|відбила мародерів|відбили мародерів"), psy: V(0.5, "домови{вся} з ними") } },
        { id: "h6", t: "Харчове отруєння від зіпсованих запасів", diff: 3, lethal: "sick", ways: {
          med: V(1, "виходи{в} отруєних"), food: V(1, "вчасно відбракува{в} зіпсоване") } },
        { id: "h7", t: "Пожежа в сухому відсіку", diff: 1.25, lethal: "injury", ways: {
          sec: V(1, "загаси{в} пожежу"), build: V(0.5, "розібра{в} перегородку, щоб вогонь не пішов далі") } },
      ],
      afterNeeds: { wild: 1, sci: 1, build: 1, trans: 0.5 },
      exit: ["Двері відчинили о третій ночі. Асфальт досі був теплим.", "На горизонті тремтіло марево. Місто виглядало як мираж."],
      ending: {
        colony: "Ваше підземне селище з нічними садами стало оазою, куди йшли люди з усієї пустелі.",
        survived: "Ви навчилися жити вночі й спати вдень.",
        barely: "Спека забирала сили. Ви трималися, але кожен день був боротьбою.",
        dead: "Спека дісталася й глибин бункера.",
      },
    },
    {
      id: "vanish", t: "«Зникнення»", months: 12, endNeed: ["comm"], fantasy: true,
      d: "За одну ніч зникло 90% людей. Просто зникли: одяг лежав там, де вони стояли. Вцілілі помітили закономірність: зникали ті, хто вночі був під відкритим небом, і хвиля повторювалася щомісяця. Хвилі слабшають, і за рік, здається, припиняться.",
      after: "Світ порожній: усе ціле, але людей майже немає. Виживають ті, хто знайде інших і зможе до них дістатися.",
      inside: [
        { id: "x8", t: "Голос по радіо просить допомоги й називає координати", diff: 2.75, lethal: "intruders", ways: {
          comm: V(1, "вчасно розпізна{в} пастку в радіоефірі"), sec: V(1, "зустрі{в} «гостей» біля дверей"), wild: V(0.5, "помітив засідку з даху|помітила засідку з даху|помітили засідку з даху") } },
        { id: "x9", t: "Для генератора потрібні деталі зі звалища", diff: 2.25, lethal: "cold", pf: true, ways: {
          trans: V(1, "притягнув деталі зі звалища на причепі|притягнула деталі зі звалища на причепі|притягнули деталі зі звалища на причепі"), tech: V(1, "зібра{в} генератор із того, що було"), build: V(0.5, "утепли{в} відсіки, поки не було світла") } },
        { id: "x3", t: "Дивна хвороба: пам'ять провалюється", diff: 1.5, lethal: "sick", ways: {
          med: V(1, "доглядав хворих|доглядала хворих|доглядали хворих"), sci: V(0.5, "помітив закономірність|помітила закономірність|помітили закономірність") } },
        { id: "x4", t: "Техніка вмикається сама", diff: 1.5, lethal: "injury", ways: {
          tech: V(1, "знеструми{в} все"), sci: V(0.5, "розібра{вся}, що відбувається") } },
        { id: "x5", t: "Біля дверей хтось, хто має бути зниклим", diff: 2.5, lethal: "intruders", ways: {
          sec: V(1, "не відчини{в}"), psy: V(1, "поговори{в} з ним через двері й зрозумі{в} правду") } },
        { id: "x6", t: "Сварка «хто наступний»", diff: 1, lethal: "fight", social: true, ways: {
          psy: V(1, "погаси{в} паніку"), sec: V(0.5, "розборони{в} бійку") } },
        { id: "x7", t: "Їжі не вистачає", diff: 2.25, lethal: "hunger", perHead: true, fs: true, ways: {
          food: V(1, "розтягну{в} запаси"), wild: V(0.5, "здобу{в} їжу на вилазці") } },
      ],
      afterNeeds: { comm: 1, trans: 1, psy: 1, food: 0.5 },
      exit: ["На вулицях стояли машини з відчиненими дверцятами. В одній досі грала музика.", "У кав'ярні навпроти на столах стояли недопиті чашки."],
      ending: {
        colony: "Ваше радіо зібрало розкиданих по країні людей. Ви стали першим місцем, де їх знову було багато.",
        survived: "Ви знайшли кількох таких, як ви. Цього вистачило, щоб жити далі.",
        barely: "Порожнеча тиснула. Ви жили, але кожного ранку перевіряли, чи всі на місці.",
        dead: "Бункер теж спорожнів.",
      },
    },
    {
      id: "nano", t: "«Сірий пил»: нанороботи", months: 12, endNeed: [], fantasy: true,
      d: "Мікророботи-реплікатори вирвалися з лабораторії: вони перетворюють усе на сірий пил і копіюють самих себе. Хвиля котиться світом зі швидкістю вітру. Але наноботи мають обмежену кількість поколінь, і через рік вони зупиняться самі.",
      after: "Хвиля зупинилась, але світ став сірим. Виживають ті, хто розуміє техніку, науку й тримає зв'язок.",
      inside: [
        { id: "g1", t: "Пил просочується крізь шви", diff: 1.75, lethal: "injury", ways: {
          build: V(1, "загерметизува{в} шви"), sci: V(1, "знай{шов|шла|шли}, що їх зупиняє") } },
        { id: "g2", t: "Металеві деталі генератора «з'їдає»", diff: 2.5, lethal: "cold", pf: true, ways: {
          tech: V(1, "заміни{в} деталі"), sci: V(0.5, "покри{в} метал ізолятором") } },
        { id: "g3", t: "Хтось вдихнув пил", diff: 3, lethal: "sick", ways: {
          med: V(1, "врятува{в} отруєного"), sci: V(1, "знай{шов|шла|шли} спосіб вивести роботів з організму") } },
        { id: "g4", t: "Потрібна глушилка проти наноботів", diff: 1, lethal: "injury", ways: {
          tech: V(1, "зібра{в} глушилку"), comm: V(1, "налаштува{в} частоту глушилки") } },
        { id: "g5", t: "Сварка", diff: 1, lethal: "fight", social: true, ways: {
          psy: V(1, "втримав людей разом|втримала людей разом|втримали людей разом"), sec: V(0.5, "розборони{в} бійку") } },
        { id: "g6", t: "Важка травма", diff: 1, lethal: "injury", ways: {
          med: V(1, "прооперува{в} пораненого"), wild: V(0.5, "нада{в} першу допомогу") } },
        { id: "g7", t: "Їжі не вистачає", diff: 2.5, lethal: "hunger", perHead: true, fs: true, ways: {
          food: V(1, "розтягну{в} запаси"), wild: V(0.5, "здобу{в} їжу на вилазці") } },
      ],
      afterNeeds: { tech: 1, sci: 1, comm: 1, build: 0.5 },
      exit: ["Світ був сірим, як на старій фотографії. Навіть трава.", "Від машин на вулиці лишилися сірі горбки, схожі на замети."],
      ending: {
        colony: "Ви знайшли, як зупиняти пил, і ваш табір став першим зеленим місцем на сірій карті.",
        survived: "Пил лишався всюди, але ви навчилися з ним жити.",
        barely: "Кожен вітер ніс пил. Ви трималися, але ледве.",
        dead: "Пил дістався й до бункера.",
      },
    },
    {
      id: "rust", t: "«Іржа»: зникли зернові", months: 36, endNeed: ["food"],
      d: "Грибок знищив пшеницю, рис і кукурудзу по всьому світу за один сезон. Почалися голодні бунти й війни за їжу, міста горять. Поки тривають бунти й поки люди не виростять нові культури, на поверхні небезпечно. На це піде три роки.",
      after: "Хліба більше немає. Виживають ті, хто вирощує інше, охороняє врожай і розуміє, як боротися з грибком.",
      inside: [
        { id: "r1", t: "Грибок дістався запасів", diff: 3.75, lethal: "hunger", ways: {
          food: V(1, "врятува{в} запаси"), sci: V(1, "знищи{в} грибок") } },
        { id: "r2", t: "Озброєні люди вимагають поділитися", diff: 3.25, lethal: "intruders", ways: {
          sec: V(1, "трима{в} двері"), psy: V(1, "домови{вся} з ними") } },
        { id: "r3", t: "Хтось потай їсть більше", diff: 1, lethal: "fight", social: true, fs: true, ways: {
          psy: V(1, "розібра{вся} без бійки"), food: V(0.5, "запровади{в} чесний облік") } },
        { id: "r4", t: "Від нестачі вітамінів погіршується здоров'я", diff: 3, lethal: "sick", ways: {
          med: V(1, "лікува{в} цингу"), food: V(1, "виростив зелень на підвіконні|виростила зелень на підвіконні|виростили зелень на підвіконні") } },
        { id: "r5", t: "Гідропоніка зламалась", diff: 3.5, lethal: "hunger", ways: {
          tech: V(1, "полагоди{в} гідропоніку"), food: V(1, "пересади{в} розсаду в землю") } },
        { id: "r8", t: "Зерно лишилося на покинутому елеваторі", diff: 2.5, lethal: "hunger", fs: true, ways: {
          trans: V(1, "привіз зерно з елеватора, поки не зламався міст|привезла зерно з елеватора, поки не зламався міст|привезли зерно з елеватора, поки не зламався міст"), wild: V(1, "знай{шов|шла|шли} дорогу до елеватора через ліс"), food: V(0.5, "перебра{в} зерно й відділи{в} здорове від зараженого") } },
        { id: "r7", t: "Холод у неопалюваних відсіках", diff: 3, lethal: "cold", ways: {
          build: V(1, "утепли{в} відсіки"), tech: V(1, "налагоди{в} обігрів") } },
      ],
      afterNeeds: { food: 1, sec: 1, sci: 1, build: 0.5 },
      exit: ["Поля навколо стояли чорні. Колоски розсипалися в руках порохом.", "На стіні супермаркету хтось написав: «ХЛІБА НЕМАЄ»."],
      ending: {
        colony: "Ваші городи з картоплею й бобами годували всю округу, а ваші вартові їх берегли.",
        survived: "Ви навчилися жити без хліба. Виявилося, що можна.",
        barely: "Голод ходив поруч. Ви трималися, але кожна зима була іспитом.",
        dead: "Голод дістав і вас.",
      },
    },
    // ===== 1.2: нові сценарії від гравців — усі події зі світу сценарію =====
    {
      id: "dune", t: "«Пісок»: колонія на пустельній планеті", months: 18, endNeed: ["wild"], fantasy: true, hide: "поки не прилетить рятувальний корабель",
      bunkers: ["waterst", "colmine", "wreck"], bunkersOnly: true,
      d: "Корабель колоністів розбився на планеті, яку з орбіти вважали придатною для життя. Вона виявилася пустелею від полюса до полюса: вдень +55°, уночі мороз, а вода є лише глибоко в скелях. Під піском живуть велетенські створіння, що йдуть на будь-який ритмічний звук. Рятувальний корабель прилетить за півтора року — якщо сигнал дійшов.",
      after: "Рятувальників так і не дочекалися. Виживають ті, хто вміє знаходити воду, ходити пустелею без ритму й читати бурі.",
      inside: [
        { id: "d1", t: "Конденсатори дають дедалі менше води", diff: 3.25, lethal: "hunger", ways: {
          sci: V(1, "перенастрої{в} конденсатори на нічну росу"), wild: V(1, "знай{шов|шла|шли} вологу в коренях пустельних кущів"), food: V(0.5, "розписа{в} воду по ковтках") } },
        { id: "d2", t: "Піщана буря засипала вентиляцію", diff: 3, lethal: "sick", ways: {
          build: V(1, "розкопа{в} вентиляційні шахти"), tech: V(1, "запустив вентилятори на реверс і видув пісок|запустила вентилятори на реверс і видула пісок|запустили вентилятори на реверс і видули пісок"), sec: V(0.5, "витягну{в} людей із задушливого відсіку") } },
        { id: "d3", t: "Стукіт насоса приманив щось із-під піску", diff: 3, lethal: "intruders", ways: {
          tech: V(1, "переробив насос, щоб той стукав без ритму|переробила насос, щоб той стукав без ритму|переробили насос, щоб той стукав без ритму"), sci: V(1, "зрозумі{в}, що створіння чує лише рівномірний стук"), sec: V(0.5, "відвів істоту вибухом далеко від входу|відвела істоту вибухом далеко від входу|відвели істоту вибухом далеко від входу") } },
        { id: "d4", t: "Опіки й сонячний удар на вилазці по запчастини", diff: 1, lethal: "injury", ways: {
          med: V(1, "виходи{в} обпеченого"), wild: V(1, "вчасно завів усіх у тінь скелі|вчасно завела всіх у тінь скелі|вчасно завели всіх у тінь скелі") } },
        { id: "d5", t: "Хтось почав ховати свою пайку води", diff: 1, lethal: "fight", social: true, ways: {
          psy: V(1, "погаси{в} сварку, поки не дійшло до бійки"), sec: V(0.5, "забрав флягу й поділив порівну|забрала флягу й поділила порівну|забрали флягу й поділили порівну") } },
        { id: "d6", t: "Нічний мороз розірвав трубу з водою", diff: 2.75, lethal: "cold", ways: {
          build: V(1, "залата{в} трубу до світанку"), tech: V(1, "обігрі{в} трубу від генератора"), wild: V(0.5, "утепли{в} трубу шаром піску") } },
        { id: "d7", t: "Місцевий пил потрапив у їжу", diff: 3, lethal: "sick", ways: {
          med: V(1, "вилікува{в} отруєних"), sci: V(1, "знай{шов|шла|шли}, як знезаражувати пил"), food: V(0.5, "перебра{в} запаси") } },
      ],
      afterNeeds: { wild: 1, sci: 1, build: 0.5, food: 0.5 },
      exit: ["Двері розсунулися, і всередину вдарило сухе гаряче повітря. До горизонту — лише дюни.", "Пісок співав під вітром. Десь глибоко під ним щось повільно перекочувалося."],
      ending: {
        colony: "Ви навчилися ходити пустелею без ритму, знаходити воду в скелях і читати бурі. Колонія вижила — і вперше назвала цю планету своєю.",
        survived: "Пустеля не стала домом, але перестала бути ворогом. Ви живі й досі дивитеся в небо.",
        barely: "Кожна крапля води давалася боєм. Ви живі, але пустеля щодня нагадує, хто тут господар.",
        dead: "Пісок засипав вхід, і більше його ніхто не розкопав.",
      },
    },
    {
      id: "dust", t: "«Пилова чума»: Земля вмирає", months: 24, endNeed: ["sci"],
      bunkers: ["seedvault", "spacebase"],
      d: "Хвороба рослин нищить культури одну за одною: спершу пшеницю, потім рис, тепер кукурудзу. Поля стали пилом, і пилові бурі накривають міста щотижня. Кисню в повітрі дедалі менше. Вчені обіцяють, що за два роки бурі вщухнуть, а в старому космічному центрі тим часом добудовують корабель, який шукатиме людям новий дім.",
      after: "Земля ще жива, але вже не годує. Майбутнє — у тих, хто вміє вирощувати їжу в пилу або готовий полетіти.",
      inside: [
        { id: "i1", t: "Пилова буря пробила ущільнювачі дверей", diff: 3, lethal: "sick", ways: {
          build: V(1, "загерметизува{в} двері мокрими простирадлами й піною"), tech: V(1, "переклав ущільнювачі|переклала ущільнювачі|переклали ущільнювачі"), med: V(0.5, "відпоїв тих, хто наковтався пилу|відпоїла тих, хто наковтався пилу|відпоїли тих, хто наковтався пилу") } },
        { id: "i2", t: "Остання гідропонна грядка захворіла", diff: 3.25, lethal: "hunger", fs: true, ways: {
          food: V(1, "врятува{в} хоч частину врожаю"), sci: V(1, "знай{шов|шла|шли} стійкий сорт у запасах насіння"), wild: V(0.5, "наловив щось їстівне на вилазці|наловила щось їстівне на вилазці|наловили щось їстівне на вилазці") } },
        { id: "i3", t: "Кисню в бункері стає менше", diff: 3, lethal: "sick", ways: {
          sci: V(1, "запусти{в} киснегенератор зі старих балонів"), tech: V(1, "полагоди{в} систему регенерації повітря"), psy: V(0.5, "навчи{в} усіх дихати повільно й не панікувати") } },
        { id: "i4", t: "Хтось вирішив сам іти до космічного центру", diff: 1.25, lethal: "fight", social: true, ways: {
          psy: V(1, "переконав залишитися|переконала залишитися|переконали залишитися"), sec: V(0.5, "не пусти{в} до дверей") } },
        { id: "i5", t: "Фермери з поверхні вимагають насіння", diff: 3.25, lethal: "intruders", ways: {
          sec: V(1, "утрима{в} двері"), psy: V(1, "домови{вся} віддати жменю насіння в обмін на спокій"), comm: V(0.5, "виклика{в} по радіо допомогу з космічного центру") } },
        { id: "i6", t: "Пил забив генератор", diff: 1.5, lethal: "cold", pf: true, ways: {
          tech: V(1, "перебра{в} генератор до гвинтика"), build: V(0.5, "зроби{в} пиловий фільтр для повітрозабірника") } },
        { id: "i7", t: "Кукурудзяне борошно закінчується", diff: 2.25, lethal: "hunger", perHead: true, fs: true, ways: {
          food: V(1, "розтягну{в} запаси"), wild: V(0.5, "здобу{в} їжу на вилазці") } },
      ],
      afterNeeds: { food: 1, sci: 1, tech: 1, trans: 0.5 },
      exit: ["Небо було жовто-сірим. Над порожніми полями котився пил, а вдалині, над космічним центром, піднімався дим старту.", "Лише пил шурхотів по дахах машин, похованих по вікна."],
      ending: {
        colony: "Ви навчилися вирощувати їжу в пилу, а коли з космічного центру прийшов виклик, дехто з вас полетів. Вижили обидві половини: і ті, хто лишився, і ті, хто полетів.",
        survived: "Корабель стартував без вас, але ви навчилися жити на Землі, яка більше не годує. Поки що вистачає.",
        barely: "Пил щотижня, врожаю щоразу менше. Ви живі, але дивитеся в небо з надією.",
        dead: "Пил засипав вхід, і бункер став ще одним горбом серед мертвих полів.",
      },
    },
    {
      id: "mirrors", t: "«Дзеркала»: мільярдер рятує клімат", months: 18, endNeed: ["build"], fantasy: true, hide: "поки дзеркала не впадуть",
      bunkers: ["valance"],
      d: "Найбагатша людина планети, техномільярдер Ерік Валанс, оголосив, що власноруч «полагодить клімат», і запустив сорок тисяч дзеркальних супутників, які мали відбивати зайве сонце. Через місяць оновлення прошивки пішло не так, і дзеркала почали фокусувати світло на Землю. Вдень на поверхні горить усе, що може горіти. Інженери кажуть, що орбіти супутників зруйнуються самі за півтора року. Сам Валанс пише в соцмережі, що все під контролем.",
      after: "Половина лісів згоріла, міста вигоріли плямами. Тепер, коли дзеркала падають, світ доведеться відбудовувати з того, що лишилося.",
      inside: [
        { id: "e1", t: "Фокус дзеркала пройшовся по даху бункера", diff: 2.25, lethal: "injury", ways: {
          build: V(1, "засипа{в} дах землею, поки бетон не тріснув"), sec: V(0.5, "витягну{в} людей з розпеченого відсіку"), med: V(0.5, "виходи{в} обпечених") } },
        { id: "e2", t: "Вентиляція тягне дим від пожеж", diff: 2.75, lethal: "sick", ways: {
          tech: V(1, "перемкну{в} вентиляцію на нічний режим"), build: V(1, "зроби{в} мокрі фільтри з простирадел"), med: V(0.5, "відпоїв тих, хто надихався диму|відпоїла тих, хто надихався диму|відпоїли тих, хто надихався диму") } },
        { id: "e3", t: "Валанс у новому відео: «Виходьте, вже безпечно»", diff: 1.25, lethal: "fight", social: true, ways: {
          psy: V(1, "не да{в} нікому повірити й вийти назовні"), comm: V(0.5, "зловив справжні новини й показав усім|зловила справжні новини й показала всім|зловили справжні новини й показали всім") } },
        { id: "e4", t: "Розумна система бункера вимагає «продовжити підписку»", diff: 3, lethal: "cold", ways: {
          tech: V(1, "зламав систему й повернув опалення|зламала систему й повернула опалення|зламали систему й повернули опалення"), comm: V(1, "обійш{ов|ла|ли} підписку через сервісне меню"), sec: V(0.5, "виби{в} двері до котельні") } },
        { id: "e5", t: "Люди тікають від вогню й стукають у двері", diff: 3, lethal: "intruders", ways: {
          sec: V(1, "утрима{в} двері"), psy: V(1, "домови{вся}, щоб вони пішли до сусіднього укриття") } },
        { id: "e6", t: "Опіки на вилазці по воду", diff: 1, lethal: "injury", ways: {
          med: V(1, "врятува{в} обпеченого"), sci: V(1, "вирахува{в}, коли дзеркало над головою відвертається") } },
        { id: "e7", t: "Запаси в коморі спеклися від жару", diff: 2.25, lethal: "hunger", perHead: true, fs: true, ways: {
          food: V(1, "врятува{в}, що можна, із запасів"), wild: V(0.5, "здобу{в} їжу на нічній вилазці") } },
      ],
      afterNeeds: { build: 1, food: 1, tech: 0.5, psy: 0.5 },
      exit: ["Небо було в смугах: уламки дзеркал згорали в атмосфері, як повільні зорепади.", "Ліс на обрії стояв чорний. Над ним, високо в небі, ще поблискувало одне дзеркало."],
      ending: {
        colony: "Дзеркала впали, а ви відбудували те, що вони спалили. Табір став прикладом для всієї округи. Валанс, кажуть, досі пише, що все було під контролем.",
        survived: "Світ обгорів, але ви вціліли. Тепер головне — не вірити наступному, хто пообіцяє полагодити все одним натиском кнопки.",
        barely: "Попіл, спрага й порожні поля. Ви живі, але відбудовувати доведеться з нуля.",
        dead: "Одне з дзеркал зупинилося саме над вашим бункером.",
      },
    },
    {
      id: "tripods", t: "«Війна світів»: триноги", months: 12, endNeed: ["food"], fantasy: true, hide: "поки триноги не впадуть",
      d: "Циліндри впали з неба на поля, і з них піднялися велетенські триноги. Тепловий промінь спалює все, на що дивиться машина, а слідом росте червона трава, що душить усе живе. Армії розбиті за тиждень. Але біологи помітили дивне: прибульці кашляють. Схоже, земні мікроби вбивають їх, — питання лише в тому, хто протримається довше.",
      after: "Триноги застигли посеред полів, мов пам'ятники. Червона трава всихає. Світ спалений, але знову людський.",
      inside: [
        { id: "w1", t: "Тринога пройшла просто над бункером", diff: 3, lethal: "intruders", ways: {
          wild: V(1, "замаскува{в} вхід під руїни"), psy: V(1, "змуси{в} усіх сидіти тихо, поки кроки не стихли"), sec: V(0.5, "трима{в} двері до останнього") } },
        { id: "w2", t: "Червона трава проросла у вентиляцію", diff: 3, lethal: "sick", ways: {
          build: V(1, "вичистив шахти й засипав їх сіллю|вичистила шахти й засипала їх сіллю|вичистили шахти й засипали їх сіллю"), sci: V(1, "здогада{вся}, що трава гине від солоної води"), tech: V(0.5, "перекри{в} заражену шахту") } },
        { id: "w3", t: "Тепловий промінь підпалив комору", diff: 2.25, lethal: "injury", ways: {
          sec: V(1, "виніс людей із вогню|винесла людей із вогню|винесли людей із вогню"), med: V(1, "виходи{в} обпечених"), build: V(0.5, "збив полум'я піском|збила полум'я піском|збили полум'я піском") } },
        { id: "w4", t: "Хтось оголосив кінець світу й почав проповідувати", diff: 1.25, lethal: "fight", social: true, ways: {
          psy: V(1, "не дав страху розійтися бункером|не дала страху розійтися бункером|не дали страху розійтися бункером"), sec: V(0.5, "зупини{в} проповідника, поки його не почули ззовні") } },
        { id: "w5", t: "Мародери шукають, де ще є їжа", diff: 2.5, lethal: "intruders", ways: {
          sec: V(1, "утрима{в} двері"), psy: V(1, "переконав їх іти далі|переконала їх іти далі|переконали їх іти далі") } },
        { id: "w6", t: "Вода з червоним відтінком", diff: 2.25, lethal: "sick", wp: true, ways: {
          sci: V(1, "очисти{в} воду від спор червоної трави"), med: V(0.5, "вчасно помітив отруєння|вчасно помітила отруєння|вчасно помітили отруєння"), wild: V(0.5, "знай{шов|шла|шли} чисте джерело") } },
        { id: "w7", t: "Поля спалені, запаси тануть", diff: 2.25, lethal: "hunger", perHead: true, fs: true, ways: {
          food: V(1, "розтягну{в} запаси"), wild: V(0.5, "знай{шов|шла|шли} вцілілий город за спаленим полем") } },
      ],
      afterNeeds: { food: 1, build: 1, med: 0.5, comm: 0.5 },
      exit: ["Посеред поля стояла тринога. Нерухома. З її кабіни звисала суха червона лоза.", "Над спаленим містом кружляли птахи. Вперше за рік — птахи, а не машини."],
      ending: {
        colony: "Ви першими вийшли до застиглих триног і першими почали сіяти на спаленій землі. Люди йшли на ваш дим.",
        survived: "Прибульців убили мікроби, а вас — ні. Решту доведеться будувати з нуля.",
        barely: "Світ звільнився, але від нього мало що лишилося.",
        dead: "Тепловий промінь знайшов бункер за тиждень до того, як триноги впали.",
      },
    },
    {
      id: "spores", t: "«Спори»: грибкова інфекція", months: 24, endNeed: ["sec"], fantasy: true, hide: "поки грибниця не висохне",
      cardMul: { leak: 2, blackmold: 2 },
      d: "Грибок, що раніше паразитував лише на комахах, навчився жити в людях. Заражені за два дні втрачають себе: стають агресивними, а згодом сліпнуть і полюють на звук. Але найстрашніше — спори в повітрі там, де грибниця розрослася. Вона любить вологу й темряву, тож у бункері сухість — питання життя. На поверхні грибниця, за прогнозами, висохне за дві зими.",
      after: "Грибниця висохла, але заражені ще блукають. Виживають ті, хто вміє їх розпізнавати, лікувати рани й тримати оборону.",
      inside: [
        { id: "p1", t: "Подряпина від зараженого: чи проросте?", diff: 2.25, lethal: "sick", ways: {
          med: V(1, "вирізав рану й виходив пораненого|вирізала рану й виходила пораненого|вирізали рану й виходили пораненого"), sci: V(0.5, "зрозумі{в}, що зараження не пішло далі"), psy: V(0.5, "не дав нікому вбити пораненого зі страху|не дала нікому вбити пораненого зі страху|не дали нікому вбити пораненого зі страху") } },
        { id: "p2", t: "Грибниця проросла крізь стіну душової", diff: 3.25, lethal: "sick", ways: {
          build: V(1, "вирубав грибницю разом зі шматком стіни|вирубала грибницю разом зі шматком стіни|вирубали грибницю разом зі шматком стіни"), sci: V(1, "випали{в} грибницю хлоркою"), tech: V(0.5, "перекри{в} вологу в трубах") } },
        { id: "p3", t: "Сліпі заражені біля входу: кожен звук — вирок", diff: 3, lethal: "intruders", ways: {
          sec: V(1, "тихо знешкоди{в} заражених"), psy: V(1, "змуси{в} усіх мовчати добу"), wild: V(0.5, "відвів їх шумом далеко від входу|відвела їх шумом далеко від входу|відвели їх шумом далеко від входу") } },
        { id: "p4", t: "Хтось чухає руку й ховає її під рукавом", diff: 1, lethal: "fight", social: true, ways: {
          psy: V(1, "переконав показати руку без бійки|переконала показати руку без бійки|переконали показати руку без бійки"), med: V(0.5, "оглянув руку й поклав край підозрам|оглянула руку й поклала край підозрам|оглянули руку й поклали край підозрам") } },
        { id: "p5", t: "Вологість у бункері росте", diff: 2.5, lethal: "sick", ways: {
          tech: V(1, "запусти{в} осушувач від генератора"), build: V(1, "відвів конденсат із відсіків|відвела конденсат із відсіків|відвели конденсат із відсіків"), sci: V(0.5, "знай{шов|шла|шли}, чим висушити повітря") } },
        { id: "p6", t: "Вцілілі з поверхні просять притулку", diff: 2.75, lethal: "intruders", ways: {
          sec: V(1, "не пусти{в} нікого без огляду"), med: V(1, "оглянув кожного й не пустив зараженого|оглянула кожного й не пустила зараженого|оглянули кожного й не пустили зараженого") } },
        { id: "p7", t: "Консерви в коморі здулися", diff: 2.25, lethal: "hunger", perHead: true, fs: true, ways: {
          food: V(1, "перебра{в} запаси й урятува{в} половину"), wild: V(0.5, "здобу{в} їжу на вилазці") } },
      ],
      afterNeeds: { sec: 1, med: 1, food: 0.5, build: 0.5 },
      exit: ["Місто заросло білим пухом грибниці. Він хрустів під ногами, сухий і мертвий.", "Тиша. Десь далеко клацнуло — і завмерло."],
      ending: {
        colony: "Ви навчилися розпізнавати заражених, випалювати грибницю й тримати оборону. До вашої фортеці приходили ті, хто вцілів.",
        survived: "Грибниця висохла, а ви — ні. Світ порожній, але дихати в ньому вже можна.",
        barely: "Кожна подряпина — привід для страху. Ви живі, але спите з ножем під подушкою.",
        dead: "Спори знайшли щілину.",
      },
    },
    {
      id: "arrival", t: "«Мовчання»: прибульці, які не атакують", months: 12, endNeed: ["comm"], fantasy: true,
      d: "Дванадцять кораблів зависли над містами й мовчать. Вони не атакують, не відповідають і нічого не хочуть. Але люди не витримали: біржі обвалилися, держави звинуватили одна одну, почалися війни й погроми. Тепер небезпечні не прибульці, а сусіди. Лінгвісти кажуть, що за рік зрозуміють мову кораблів — якщо їх не вб'ють раніше.",
      after: "Кораблі заговорили, і війни поступово вщухли. Світ розбитий, але небо більше не лякає. Лякають люди, які досі не повірили.",
      inside: [
        { id: "q1", t: "Сусіди вирішили, що в бункері ховаються «агенти прибульців»", diff: 3.25, lethal: "intruders", ways: {
          psy: V(1, "переконав натовп розійтися|переконала натовп розійтися|переконали натовп розійтися"), sec: V(1, "утрима{в} двері"), comm: V(0.5, "показав по рації, що всередині звичайні люди|показала по рації, що всередині звичайні люди|показали по рації, що всередині звичайні люди") } },
        { id: "q2", t: "Радіо ловить звуки з корабля, і хтось хоче йти до нього", diff: 1.25, lethal: "fight", social: true, ways: {
          psy: V(1, "не дав нікому піти до корабля|не дала нікому піти до корабля|не дали нікому піти до корабля"), comm: V(0.5, "записав сигнал і довів, що це не заклик|записала сигнал і довела, що це не заклик|записали сигнал і довели, що це не заклик") } },
        { id: "q3", t: "Перестрілка біля входу", diff: 1, lethal: "injury", ways: {
          med: V(1, "прооперува{в} пораненого"), wild: V(0.5, "нада{в} першу допомогу"), sec: V(0.5, "прикри{в} пораненого й відтягну{в} у безпечне місце") } },
        { id: "q8", t: "Блокпост перекрив дорогу до складу ліків", diff: 2, lethal: "sick", ways: {
          comm: V(1, "домови{вся} з блокпостом по рації"), trans: V(1, "об'їха{в} блокпост полями"), sec: V(0.5, "прорва{вся} до складу й назад") } },
        { id: "q5", t: "Після обстрілу лягла електромережа міста", diff: 1.5, lethal: "cold", pf: true, ways: {
          tech: V(1, "запусти{в} резервне живлення"), build: V(0.5, "утепли{в} відсіки, як умі{в}") } },
        { id: "q6", t: "Біженці вимагають поділитися ліками", diff: 2.75, lethal: "intruders", ways: {
          sec: V(1, "утрима{в} двері"), psy: V(1, "домови{вся} віддати трохи ліків в обмін на спокій") } },
        { id: "q7", t: "Магазини розграбовані, запаси тануть", diff: 2.25, lethal: "hunger", perHead: true, fs: true, ways: {
          food: V(1, "розтягну{в} запаси"), wild: V(0.5, "здобу{в} їжу на вилазці") } },
      ],
      afterNeeds: { comm: 1, psy: 1, food: 0.5, sec: 0.5 },
      exit: ["Над містом висів корабель. Уперше за рік із нього лилося тихе рівне світло, і ніхто вже не стріляв.", "На стінах ще висіли гасла «Смерть прибульцям». Під одним хтось дописав: «Вони просто хотіли поговорити»."],
      ending: {
        colony: "Ви першими почали говорити: з сусідами, з іншими громадами, а згодом — і з кораблями. Ваш табір став місцем, де вчаться розуміти.",
        survived: "Кораблі нікому не зашкодили. Шкоди наробили люди — а вам вистачило розуму перечекати.",
        barely: "Небо мовчить, сусіди досі підозрюють. Ви живі, але довіри навколо ні краплі.",
        dead: "Натовп увірвався в бункер, шукаючи «агентів прибульців».",
      },
    },
    {
      id: "ark", t: "«Ковчег»: політ до нової Землі", months: 36, endNeed: ["build"], fantasy: true, hide: "поки корабель не долетить",
      bunkers: ["arkship", "cargo", "station"], bunkersOnly: true,
      d: "Земля стала непридатною для життя, і останні кораблі вирушили до планети в сусідній зоряній системі. Ваш — не найкращий: старий, перевантажений, з екіпажем, набраним в останню ніч. Політ триватиме три роки. Попереду пробої обшивки, радіаційні шторми й рішення, які на Землі здавалися б немислимими.",
      after: "Нова планета зустріла холодним вітром і синьою травою. Вона придатна для життя, але ще не для людей: усе доведеться будувати з нуля.",
      inside: [
        { id: "k1", t: "Мікрометеорит пробив обшивку", diff: 3.25, lethal: "cold", ways: {
          build: V(1, "залата{в} пробоїну за хвилину до того, як вийшло повітря"), tech: V(1, "перекри{в} аварійні шлюзи"), sec: V(0.5, "витягну{в} людей з відсіку, що втрачав повітря") } },
        { id: "k2", t: "Система регенерації кисню збоїть", diff: 2.25, lethal: "sick", ways: {
          tech: V(1, "полагоди{в} регенератор"), sci: V(1, "розрахував запас кисню й перевів усіх на економний режим|розрахувала запас кисню й перевела всіх на економний режим|розрахували запас кисню й перевели всіх на економний режим") } },
        { id: "k3", t: "Радіаційний шторм від сусідньої зірки", diff: 3.25, lethal: "sick", ways: {
          sci: V(1, "вчасно загна{в} усіх у захищений відсік"), med: V(1, "виходи{в} опромінених"), build: V(0.5, "обклав стіни баками з водою|обклала стіни баками з водою|обклали стіни баками з водою") } },
        { id: "k4", t: "Хтось хоче відстикувати модуль із хворим", diff: 1, lethal: "fight", social: true, ways: {
          psy: V(1, "не дав нікому відстикувати модуль|не дала нікому відстикувати модуль|не дали нікому відстикувати модуль"), med: V(0.5, "довів, що хвороба не заразна|довела, що хвороба не заразна|довели, що хвороба не заразна"), sec: V(0.5, "став біля шлюзу й нікого не підпустив|стала біля шлюзу й нікого не підпустила|стали біля шлюзу й нікого не підпустили") } },
        { id: "k5", t: "Невідомий корабель просить стикування", diff: 2.75, lethal: "intruders", ways: {
          sec: V(1, "не пусти{в} чужих, поки не перевіри{в}"), comm: V(1, "домови{вся} з ними по радіо"), tech: V(0.5, "заблокува{в} стикувальний вузол") } },
        { id: "k6", t: "Оранжерея загинула", diff: 3.25, lethal: "hunger", fs: true, ways: {
          food: V(1, "врятува{в} частину розсади"), sci: V(1, "знай{шов|шла|шли} причину й перезапусти{в} оранжерею") } },
        { id: "k7", t: "Травма під час ремонту в невагомості", diff: 1, lethal: "injury", ways: {
          med: V(1, "зашив пораненого в невагомості|зашила пораненого в невагомості|зашили пораненого в невагомості"), tech: V(0.5, "закріпи{в} уламок, поки він нікого не вбив"), wild: V(0.5, "нада{в} першу допомогу") } },
      ],
      afterNeeds: { build: 1, food: 1, sci: 1, med: 0.5 },
      exit: ["Шлюз відкрився, і вперше за три роки в обличчя вдарив справжній вітер. Холодний, із запахом чужої трави.", "Під ногами хрустіла синя трава. Над обрієм висіли два місяці."],
      ending: {
        colony: "Ви долетіли — і перші поселенці нової Землі вже будують дім. Колись про цей корабель розповідатимуть дітям.",
        survived: "Ви долетіли. Планета сувора, але жива, і тепер вона ваша.",
        barely: "Корабель сів, ледве тримаючись. Ви живі, але на новій планеті все доведеться починати з нуля.",
        dead: "Ковчег так і не долетів. Його сигнал досі летить крізь порожнечу.",
      },
    },
  ];

  const NAMES_M = ["Олег", "Тарас", "Богдан", "Ярослав", "Віктор", "Андрій", "Микола", "Степан", "Денис", "Роман", "Ігор", "Василь", "Максим", "Петро", "Остап", "Назар", "Захар", "Олександр", "Дмитро", "Сергій", "Юрій", "Михайло", "Іван", "Павло", "Артем", "Влад", "Євген", "Антон", "Григорій", "Федір", "Святослав", "Данило", "Кирило", "Устим", "Ілля", "Лука", "Олексій", "Вадим", "Мирослав", "Зеновій"];
  const NAMES_F = ["Марта", "Оксана", "Ірина", "Соломія", "Галина", "Леся", "Дарина", "Наталя", "Вікторія", "Ольга", "Христина", "Зоряна", "Ганна", "Тетяна", "Олена", "Софія", "Анастасія", "Юлія", "Катерина", "Мирослава", "Уляна", "Богдана", "Ярина", "Лілія", "Надія", "Віра", "Любов", "Людмила", "Світлана", "Яна", "Злата", "Мар'яна", "Ростислава", "Емілія", "Аліна", "Валентина", "Роксолана", "Стефанія", "Іванна", "Дана"];

  // ---------- Рюкзак (0.9) ----------
  // kind: use — корисна, two — двосічна, junk — марна; help: у яких бідах допомагає (ids / lethal / tags шляхів), v — наскільки, once — разова
  // obst — з якими ускладненнями у відсіках допомагає; after — що дає після виходу; harm — де заважає; fx — вплив на людину (сварки)
  const BAGS = [
    { id: "medkit", kind: "use", t: "Аптечка з бинтами й знеболювальним", help: { tags: ["med"], v: 1, once: true }, pref: ["med"],
      use: "Знадобилася аптечка, яку {приніс|принесла} {n}.", gone: "Аптечки вже не було — її витратили раніше." },
    { id: "antibio", kind: "use", t: "Запас антибіотиків", help: { lethal: ["sick"], v: 1.5, once: true }, pref: ["med", "sci"],
      use: "Врятували антибіотики, які {приніс|принесла} {n}.", gone: "Антибіотиків уже не лишилося." },
    { id: "tools", kind: "use", t: "Набір інструментів", help: { tags: ["tech", "build"], v: 1 }, obst: ["rubble", "lock", "flood"], pref: ["tech", "build"], counters: ["brokenlock", "leak"],
      counterText: { brokenlock: "Зламаний замок на вхідних дверях полагодили інструментами, які {приніс|принесла} {n}.", leak: "Стелю, що протікала, залатали інструментами, які {приніс|принесла} {n}." },
      use: "Знадобився набір інструментів, який {приніс|принесла} {n}." },
    { id: "crowbar", kind: "use", t: "Лом і домкрат", obst: ["rubble", "lock", "stairs"], after: { build: 0.5 }, pref: ["build", "trans"], counters: ["brokenlock"],
      counterText: { brokenlock: "Двері зі зламаним замком на ніч підпирали ломом, який {приніс|принесла} {n}." } },
    { id: "rifle", kind: "use", t: "Мисливська рушниця з набоями", help: { lethal: ["intruders"], v: 1.5 }, after: { wild: 0.5 }, pref: ["wild", "sec"],
      use: "Рушниця, яку {приніс|принесла} {n}, остудила тих, хто ломився." },
    { id: "seeds", kind: "use", t: "Пакет насіння", after: { food: 1 }, pref: ["food"],
      surf: "Насіння, яке {приніс|принесла} {n}, дало перший урожай." },
    { id: "radio", kind: "use", t: "Радіоприймач на батарейках", help: { tags: ["comm"], v: 1 }, after: { comm: 1 }, pref: ["comm"],
      use: "Допоміг радіоприймач, який {приніс|принесла} {n}.", surf: "Радіоприймач, який {приніс|принесла} {n}, зловив голоси інших уцілілих." },
    { id: "dosimeter", kind: "use", t: "Дозиметр", help: { ids: ["n1"], v: 1.5 }, after: { sci: 0.5 }, pref: ["sci"],
      use: "Дозиметр, який {приніс|принесла} {n}, показав, де фонить найсильніше." },
    { id: "watertabs", kind: "use", t: "Таблетки для знезараження води", help: { ids: ["f3", "ac2", "v6", "a2", "w6"], v: 1.5, once: true }, after: { wild: 0.5 },
      use: "Таблетки для води, які {приніс|принесла} {n}, пішли в хід.", gone: "Таблеток для води вже не було." },
    { id: "resp", kind: "use", t: "Респіратори й запасні фільтри", help: { ids: ["n1", "n3", "v1", "v2", "f1", "as2", "fg1", "b1", "ac4", "g3", "d2", "i1", "e2", "w2", "p2", "p5"], v: 1 }, pref: ["med", "build"], counters: ["blackmold"], obst: ["mold"],
      counterText: { blackmold: "Від чорної цвілі на стінах рятували респіратори, які {приніс|принесла} {n}." },
      use: "Виручили респіратори, які {приніс|принесла} {n}." },
    { id: "rope", kind: "use", t: "Мотузка й мультитул", help: { tags: ["tech"], v: 0.5 }, obst: ["stairs", "rubble"], pref: ["wild"],
      use: "Мультитул, який {приніс|принесла} {n}, теж знадобився." },
    { id: "cans", kind: "use", t: "Мішок консервів", help: { lethal: ["hunger"], v: 1.5, once: true }, pref: ["food"],
      use: "Мішок консервів, який {приніс|принесла} {n}, розтягнув запаси.", gone: "Консерви з рюкзака давно з'їли." },
    { id: "vodka", kind: "two", t: "Ящик горілки", help: { lethal: ["injury", "cold"], v: 1 }, fx: { conflict: 0.5 },
      use: "Горілка, яку {приніс|принесла} {n}, пішла на знезараження й зігрівання." },
    { id: "cat", kind: "two", t: "Кіт у переносці", help: { lethal: ["fight"], ids: ["zb2"], v: 1 }, harm: { lethal: ["hunger"], v: 0.5 }, counters: ["rats"], obst: ["ratpack"],
      useIds: { zb2: "Кіт, якого {приніс|принесла} {n}, за тиждень переловив щурів у коморі." }, counterText: { rats: "Щурів у коморі взяв на себе кіт, якого {приніс|принесла} {n}." },
      use: "Кіт, якого {приніс|принесла} {n}, ходив від одного до іншого, і злість якось відступала.", hurt: "Кіт теж хотів їсти." },
    { id: "pistol", kind: "two", t: "Пістолет без дозволу", help: { lethal: ["intruders"], v: 1 }, fx: { conflict: 0.5 }, notProf: ["police", "soldier", "mallguard"],
      use: "Пістолет, який {приніс|принесла} {n}, виявився дуже доречним." },
    { id: "cigs", kind: "two", t: "Блок цигарок", help: { lethal: ["fight", "intruders"], v: 1, once: true }, harm: { lethal: ["sick"], v: 0.75, lungs: true }, harmOnce: true,
      use: "Цигарки, які {приніс|принесла} {n}, стали валютою: за пачку можна було домовитися з ким завгодно.", hurt: "Тютюновий дим у тісноті душив тих, у кого слабкі легені." },
    { id: "sleep", kind: "two", t: "Сильне снодійне", help: { ids: ["f2", "v3"], v: 1, once: true }, harm: { lethal: ["injury"], v: 0.5 },
      use: "Снодійне, яке {приніс|принесла} {n}, дало всім нарешті виспатися.", hurt: "Сонні й загальмовані, працювали необережно." },
    { id: "cash", kind: "two", t: "Сумка готівки", help: { lethal: ["cold"], v: 1, once: true }, fx: { conflict: 0.5 },
      use: "Готівка, яку {приніс|принесла} {n}, пішла на розпалювання. Горіла добре." },
    { id: "guitar1", kind: "junk", t: "Гітара з однією струною" },
    { id: "ficus", kind: "junk", t: "Фікус у горщику" },
    { id: "dumbbells", kind: "junk", t: "Гантелі по 16 кг" },
    { id: "dress", kind: "junk", t: "Весільна сукня", female: true },
    { id: "laptop", kind: "junk", t: "Ноутбук без зарядки" },
    { id: "monopoly", kind: "junk", t: "«Монополія» без кубиків" },
    { id: "magnets", kind: "junk", t: "Колекція магнітиків з подорожей" },
    { id: "bags", kind: "junk", t: "Пакет із пакетами" },
    { id: "album", kind: "junk", t: "Фотоальбом з дитинства" },
    { id: "powerbank", kind: "junk", t: "Розряджений повербанк на 20 000 мА·год" },
    { id: "condoms", kind: "use", t: "Пачка презервативів", help: { ids: ["h3", "ac2", "f3", "v6", "d1"], v: 1 },
      use: "Презервативи, які {приніс|принесла} {n}, стали флягами: в кожен влазило по два літри чистої води." },
    { id: "extinguisher", kind: "use", t: "Вогнегасник", help: { ids: ["f6", "h7", "h1", "w3", "e1"], v: 2, once: true }, obst: ["smolder", "sparks"],
      use: "Вогнегасник, який {приніс|принесла} {n}, збив полум'я, поки воно не пішло далі.", gone: "Вогнегасник уже використали раніше." },
    { id: "salo", kind: "use", t: "Сало в газеті", help: { lethal: ["hunger"], v: 1, once: true }, pref: ["food"],
      use: "Сало в газеті, яке {приніс|принесла} {n}, різали по тонкій скибочці на день.", gone: "Сало давно з'їли." },
    { id: "karaoke", kind: "two", t: "Караоке-мікрофон з колонкою й підсвіткою", help: { lethal: ["fight"], v: 0.75 }, harm: { lethal: ["intruders"], v: 0.5 },
      use: "Караоке, яке {приніс|принесла} {n}, рятувало вечори: важко сваритися, коли хтось фальшиво співає Скрябіна.", hurt: "Музику з бункера було чутно здалеку." },
    { id: "cosmetics", kind: "junk", t: "Косметичка" },
    { id: "mannequin", kind: "junk", t: "Голова манекена з довгим волоссям", help: { lethal: ["fight"], v: 1, solo: true },
      use: "Голова манекена, яку {приніс|принесла} {n}, отримала ім'я й стала співрозмовницею. Без неї {n} {з'їхав|з'їхала} б з глузду." },
    { id: "hamster", kind: "junk", t: "Опудало хом'ячка" },
    { id: "shrek", kind: "junk", t: "Фігурка Шрека" },
    { id: "perfume", kind: "junk", t: "Флакон дорогих парфумів" },
  ];
  const BAG_KIND_W = { use: 0.5, two: 0.25, junk: 0.25 };

  // ---------- Факт з біографії (0.9): на гру не впливає ----------
  const FACTS = [
    { id: "a1", t: "Тричі розлучений|Тричі розлучена" },
    { id: "a2", t: "Має п'ятьох дітей від трьох шлюбів" },
    { id: "a3", t: "Одружився через тиждень після знайомства|Вийшла заміж через тиждень після знайомства" },
    { id: "a4", t: "Ніколи не був у стосунках|Ніколи не була у стосунках" },
    { id: "a5", t: "Втік із власного весілля|Втекла з власного весілля" },
    { id: "a6", t: "Має брата-близнюка, з яким його постійно плутають|Має сестру-близнючку, з якою її постійно плутають" },
    { id: "b1", t: "Вижив в авіакатастрофі|Вижила в авіакатастрофі" },
    { id: "b2", t: "Виграв у лотерею мільйон і за рік усе втратив|Виграла в лотерею мільйон і за рік усе втратила" },
    { id: "b3", t: "Виріс у дитячому будинку|Виросла в дитячому будинку" },
    { id: "b4", t: "Двічі банкрутував|Двічі банкрутувала" },
    { id: "b5", t: "У 40 років кинув усе й поїхав жити в гори|У 40 років кинула все й поїхала жити в гори", minAge: 42 },
    { id: "b6", t: "Пережив клінічну смерть: дві хвилини «там»|Пережила клінічну смерть: дві хвилини «там»" },
    { id: "b7", t: "У 30 років дізнався, що його всиновили|У 30 років дізналася, що її вдочерили", minAge: 31 },
    { id: "b8", t: "Двічі горів його будинок, і обидва рази він був на відпочинку|Двічі горів її будинок, і обидва рази вона була на відпочинку" },
    { id: "c1", t: "Два роки прожив у секті|Два роки прожила в секті" },
    { id: "c2", t: "Пішов з дому в 16 і більше не повертався|Пішла з дому в 16 і більше не поверталася" },
    { id: "c3", t: "Десять років не розмовляє з рідним братом. Причину не називає" },
    { id: "c4", t: "Був свідком у гучній кримінальній справі|Була свідком у гучній кримінальній справі" },
    { id: "c5", t: "Його колись оголосили в розшук. Помилково, як він каже|Її колись оголосили в розшук. Помилково, як вона каже" },
    { id: "c6", t: "Колись програв у карти машину|Колись програла в карти машину" },
    { id: "c7", t: "Одного разу зник на пів року й досі не пояснив, де був|Одного разу зникла на пів року й досі не пояснила, де була" },
    { id: "c8", t: "Винен грошей шести банкам одночасно|Винна грошей шести банкам одночасно" },
    { id: "d1", t: "Потрапив у Книгу рекордів України|Потрапила в Книгу рекордів України" },
    { id: "d2", t: "Пробіг марафон у костюмі динозавра|Пробігла марафон у костюмі динозавра" },
    { id: "d3", t: "Брав участь у реаліті-шоу й вилетів у першому ж випуску|Брала участь у реаліті-шоу й вилетіла в першому ж випуску" },
    { id: "d4", t: "Двічі тиснув руку президентові|Двічі тиснула руку президентові" },
    { id: "d5", t: "Має чорний пояс із шахів серед аматорів" },
    { id: "d6", t: "Знявся в масовці трьох українських серіалів|Знялася в масовці трьох українських серіалів" },
    { id: "d7", t: "Його обличчя рік висіло на білбордах по всьому місту — реклама страхування|Її обличчя рік висіло на білбордах по всьому місту — реклама страхування" },
    { id: "d8", t: "Виграв міський конкурс на найдовші вуса", male: true },
    { id: "e1", t: "Не ухвалює жодного рішення без гороскопа" },
    { id: "e2", t: "Двадцять років не їсть м'яса", minAge: 30 },
    { id: "e3", t: "Ніколи в житті не мав смартфона|Ніколи в житті не мала смартфона" },
    { id: "e4", t: "Веде щоденник з дев'яти років — щодня" },
    { id: "e5", t: "Вірить, що його викрадали інопланетяни|Вірить, що її викрадали інопланетяни" },
    { id: "e6", t: "Двадцять років щотижня купує лотерейний квиток. Жодного разу не виграв|Двадцять років щотижня купує лотерейний квиток. Жодного разу не виграла", minAge: 38 },
    { id: "e7", t: "Розмовляє з кімнатними рослинами" },
    { id: "e8", t: "Спить по чотири години й вважає це суперсилою" },
    { id: "f1", t: "Жодного разу не виїжджав за межі своєї області|Жодного разу не виїжджала за межі своєї області" },
    { id: "f2", t: "Жив у чотирнадцяти країнах|Жила в чотирнадцяти країнах" },
    { id: "f3", t: "Пройшов пішки шлях Святого Якова, 800 км|Пройшла пішки шлях Святого Якова, 800 км" },
    { id: "f4", t: "Народився в потязі|Народилася в потязі" },
    { id: "f5", t: "Переїжджав одинадцять разів за десять років|Переїжджала одинадцять разів за десять років" },
    { id: "f6", t: "Вісім років прожив в одній кімнаті гуртожитку|Вісім років прожила в одній кімнаті гуртожитку" },
    { id: "f7", t: "Тричі бачив північне сяйво|Тричі бачила північне сяйво" },
    { id: "f8", t: "Має хату в селі, де не був уже десять років|Має хату в селі, де не була вже десять років" },
    { id: "g1", t: "Два роки прожив у москві. Шкодує досі|Два роки прожила в москві. Шкодує досі" },
    { id: "g2", t: "Знімався у «Фабриці зірок»|Знімалася у «Фабриці зірок»" },
    { id: "g3", t: "Має величезне татуювання з ім'ям колишньої на видному місці|Має величезне татуювання з ім'ям колишнього на видному місці" },
    { id: "g4", t: "Пише хейтерські коментарі на YouTube" },
    { id: "g5", t: "Колишніх у нього рівно сто. Рахував|Колишніх у неї рівно сто. Рахувала" },
    { id: "g6", t: "Свідок Єгови: досі ходить по квартирах" },
    { id: "g7", t: "Годинами дивиться відео міст, зняті з дрона" },
    { id: "g8", t: "У школі мав прізвисько «Вонючка»|У школі мала прізвисько «Вонючка»" },
    { id: "g9", t: "Має довічну заборону на в'їзд у США" },
    { id: "g10", t: "Був президентом школи|Була президенткою школи" },
    { id: "g11", t: "Був сусідом Вєрки Сердючки|Була сусідкою Вєрки Сердючки" },
    { id: "g12", t: "Має шість пальців на одній нозі" },
    { id: "g13", t: "Картавить і дуже цього соромиться" },
    { id: "g14", t: "Однокласник тепер міністр і не відповідає на дзвінки" },
    { id: "g15", t: "Тримає п'ятьох золотистих ретриверів" },
    { id: "rat", t: "На районі його звуть «Щурячий король». Чому — не пам'ятає вже ніхто, включно з ним|На районі її звуть «Щуряча королева». Чому — не пам'ятає вже ніхто, включно з нею" },
  ];

  // Відкрито лише ім'я, стать і професію; вік і стаж — прихована «Біологія»
  const OPEN_KEYS = ["prof"];
  const TRAIT_KEYS = ["health", "hobby", "char", "phobia", "secret"]; // серед них — рівно 2 плюси і 2 мінуси
  const HIDDEN_KEYS = ["bio", "health", "hobby", "char", "phobia", "secret", "bag", "fact"];
  const KEY_LABEL = { prof: "Професія", bio: "Біологія", health: "Здоров'я", hobby: "Хобі", char: "Характер", phobia: "Фобія", secret: "Таємниця", bag: "Рюкзак", fact: "Факт з біографії" };
  const CAPACITY = 2;
  const ROUNDS = 3; // раунд розкриття → вигнання, тричі
  // Однаково для всіх: 2 → 1 → 1. Гравець сам вирішує, яку одну рису приховати до фіналу; NPC приховують таємницю
  const PLAYER_REVEALS = [3, 2, 1]; // з 8 прихованих до фіналу лишаються 2
  const NPC_REVEALS = [3, 2, 1];
  const START_STABILITY = 8;
  const DIFF_EXTRA = 1.35; // підкручування складності після переходу на кілька шляхів
  const PLUS_BASE = 5.5, PLUS_MIN = 2, PLUS_MAX = 4.5;
  const CHAR_VALUE = 6.5; // цільовий «бал персонажа»: однаковий для хірурга й моделі // «бал персонажа»: слабка професія — сильніші приховані плюси
  const COLONY_SURF = 0.7; // скільки потреб світу після виходу треба закрити для «Нової колонії»
  const MAX_TAG = 4; // одна людина не може бути «суперменом»
  const NPC_RELEVANT = 0.7; // шанс, що NPC матиме професію, потрібну в цьому сценарії

  // ---------- Генерація персонажа ----------
  function okFor(item, ctx) {
    if (item.minAge && ctx.age < item.minAge) return false;
    if (item.maxAge && ctx.age > item.maxAge) return false;
    if (item.female && ctx.gender !== "f") return false;
    if (item.male && ctx.gender !== "m") return false;
    if (item.needDegree && !ctx.prof.degree) return false;
    if (item.notProf && item.notProf.includes(ctx.prof.id)) return false;
    if (item.notMain && item.notMain.includes(ctx.prof.main)) return false;
    return true;
  }
  // Плюс, мінус чи нейтральна риса
  function polarity(item) {
    const fx = item.fx || {};
    if (fx.burden || fx.conflict || fx.harm || (fx.mainDelta || 0) < 0) return "minus";
    if (fx.help || fx.immune) return "plus";
    const vals = Object.values(fx.tags || {});
    if (vals.some((v) => v < 0)) return "minus";
    if (vals.some((v) => v > 0)) return "plus";
    return "neutral";
  }
  const TRAIT_CLASH = [
    [["phobia", "blood"], ["hobby", "hunt"]], [["phobia", "blood"], ["hobby", "firstaid"]], [["phobia", "blood"], ["hobby", "box"]],
    [["phobia", "height"], ["hobby", "hike"]], [["phobia", "agora"], ["hobby", "hike"]], [["phobia", "agora"], ["hobby", "stars"]],
    [["health", "fit"], ["health", "knee"]], [["char", "calm"], ["char", "panic"]],
  ];
  // «Вага» риси: скільки вона дає і скільки забирає
  // мінус у навичці, якої в людини й так немає, майже не шкодить (тремор у юриста)
  function power(item, prof) {
    const fx = item.fx || {};
    let plus = 0, minus = 0;
    for (const [k, v] of Object.entries(fx.tags || {})) {
      if (v > 0) plus += v;
      else minus += -v * (prof && prof.tags[k] ? 1 : 0.3);
    }
    minus += (fx.burden || 0) * 2 + (fx.conflict || 0) * 1.2 + ((fx.mainDelta || 0) < 0 ? 2 : 0) + (fx.harm ? fx.harm.v * 2 : 0);
    plus += (fx.help ? fx.help.v : 0) + (fx.immune ? 1 : 0);
    return { plus, minus };
  }
  // Наскільки кожна навичка цінна для виживання (відкалібровано симуляцією: професії з будь-якою головною навичкою
  // потрапляють у найкращу пару приблизно однаково часто). Менше значення — персонаж отримує вагоміші приховані плюси.
  const TAG_IMP = { med: 1.45, tech: 1.15, food: 1.2, sec: 1.05, psy: 0.42, sci: 1.0, build: 1.85, wild: 0.85, comm: 1.1, trans: 0.75 };
  const POOLS = { health: () => HEALTH, hobby: () => HOBBIES, char: () => CHARS, phobia: () => PHOBIAS, secret: () => SECRETS, bag: () => BAGS, fact: () => FACTS };
  // «Вага» речі з рюкзака для балансу персонажа
  function bagPower(b) {
    let plus = 0, minus = 0;
    if (b.help) plus += b.help.v * (b.help.once ? 0.6 : 1) * (b.help.ids && !b.help.lethal ? 0.6 : 1) * (b.help.solo ? 0.3 : 1);
    if (b.obst) plus += 0.4;
    if (b.counters) plus += 0.3 * b.counters.length;
    for (const v of Object.values(b.after || {})) plus += v;
    if (b.harm) minus += b.harm.v;
    minus += ((b.fx && b.fx.conflict) || 0) * 1.2;
    return { plus, minus };
  }
  // У кожного рівно 2 плюси і 2 мінуси серед прихованих рис; жодна риса не повторюється в межах партії
  function makeCharacter(r, prof, opts) {
    const used = opts.used;
    const gender = opts.gender || (r() < 0.5 ? "m" : "f");
    const age = int(r, prof.min, prof.max);
    const exp = Math.max(0, age - prof.start - int(r, 0, 4));
    const spec = prof.specs ? pick(r, prof.specs) : null;
    const ctx = { age, gender, prof };
    const avoid = opts.avoid || new Set();
    const avail = (key) => {
      const all = POOLS[key]().filter((x) => okFor(x, ctx) && !used[key].has(x.id));
      const fresh = all.filter((x) => !avoid.has(key + ":" + x.id));
      return fresh.length >= 4 ? fresh : all;
    };
    let best = null;
    // Сила плюсів і мінусів, а не лише їхня кількість: слабкій професії — сильніші плюси
    const profPower = Object.values(prof.tags).reduce((a, b) => a + b, 0);
    const targetPlus = Math.max(PLUS_MIN, Math.min(PLUS_MAX, PLUS_BASE - profPower));
    // рюкзак: спершу вид речі (половина корисні, чверть двосічні, чверть марні), потім сама річ — під баланс персонажа
    const kr = r();
    const kind = kr < BAG_KIND_W.use ? "use" : kr < BAG_KIND_W.use + BAG_KIND_W.two ? "two" : "junk";
    let bagPool = avail("bag").filter((b) => b.kind === kind);
    if (!bagPool.length) bagPool = avail("bag");
    bagPool = bagPool.map((b) => Object.assign({}, b, { w: (b.pref && b.pref.some((t) => prof.tags[t])) ? 3 : 1 }));
    for (let attempt = 0; attempt < 700; attempt++) {
      const ch = {};
      let plus = 0, minus = 0, plusP = 0, minusP = 0;
      const bag = wpick(r, bagPool);
      ch.bag = bag.id;
      const bp = bagPower(bag);
      plusP += bp.plus; minusP += bp.minus;
      for (const key of TRAIT_KEYS) {
        const it = wpick(r, avail(key));
        ch[key] = it.id;
        const p = polarity(it);
        if (p === "plus") plus++; else if (p === "minus") minus++;
        const pw = power(it, prof);
        plusP += pw.plus; minusP += pw.minus;
      }
      // риси, що суперечать одна одній в одній людині
      const clash = TRAIT_CLASH.some(([a, b]) => ch[a[0]] === a[1] && ch[b[0]] === b[1]);
      const off = (v, lo, hi) => (v < lo ? lo - v : v > hi ? v - hi : 0);
      // у бідах людина вносить свою найсильнішу навичку, тож розкидані «+1» важать мало:
      // слабкій професії шукаємо риси, що складаються в одну сильну навичку (прихована спеціалізація)
      const tg = Object.assign({}, prof.tags);
      for (const key of TRAIT_KEYS) { const it = byId(POOLS[key](), ch[key]); for (const [k, v] of Object.entries((it.fx && it.fx.tags) || {})) tg[k] = (tg[k] || 0) + v; }
      if (spec && spec.tags) for (const [k, v] of Object.entries(spec.tags)) tg[k] = (tg[k] || 0) + v;
      for (const [k, v] of Object.entries(bag.after || {})) tg[k] = (tg[k] || 0) + v * 0.5;
      // «бал персонажа»: цінність навичок з урахуванням того, як часто вони потрібні, мінус тягар і конфлікти
      let val = bp.plus * 0.6;
      for (const [k, v] of Object.entries(tg)) if (v > 0) val += (TAG_IMP[k] || 1) * Math.pow(Math.min(v, MAX_TAG), 1.25);
      let burden = 0, confl = (bag.fx && bag.fx.conflict) || 0;
      for (const key of TRAIT_KEYS) {
        const fx = byId(POOLS[key](), ch[key]).fx || {};
        burden += fx.burden || 0; confl += fx.conflict || 0;
        if (fx.help) val += fx.help.v * 0.8;
        if (fx.immune) val += 0.8;
        if (fx.harm) val -= fx.harm.v * 1.5;
      }
      val -= burden * 1.6 + confl * 1.1;
      const score = Math.abs(plus - 2) + Math.abs(minus - 2) + (clash ? 10 : 0) + off(minusP, 2, 4) * 0.5 + Math.abs(val - CHAR_VALUE) * 1.2;
      if (!best || score < best.score) best = { ch, score, val };
      if (score === 0) break;
    }
    const fact = pick(r, avail("fact"));
    best.ch.fact = fact.id;
    for (const key of TRAIT_KEYS.concat(["bag", "fact"])) used[key].add(best.ch[key]);
    const name = opts.name || pick(r, gender === "f" ? NAMES_F : NAMES_M);
    return Object.assign({
      id: opts.id, name, isPlayer: !!opts.isPlayer, pid: opts.pid || null,
      gender, age, exp, profId: prof.id, spec: spec ? spec.n : null,
    }, best.ch);
  }
  const byId = (arr, id) => arr.find((x) => x.id === id);
  const profOf = (c) => byId(PROFESSIONS, c.profId);

  function traitText(c, key) {
    const p = profOf(c);
    if (key === "prof") {
      let s = p.name[c.gender === "f" ? 1 : 0];
      if (c.spec) s += " (" + c.spec + ")";
      return s;
    }
    if (key === "bio") return c.age + " " + yearsWord(c.age) + " · " + expText(c);
    const g = (t) => { const p = t.split("|"); return p.length > 1 && c.gender === "f" ? p[1] : p[0]; };
    if (key === "health") return g(byId(HEALTH, c.health).t);
    if (key === "hobby") return g(byId(HOBBIES, c.hobby).t);
    if (key === "char") return g(byId(CHARS, c.char).t);
    if (key === "phobia") return g(byId(PHOBIAS, c.phobia).t);
    if (key === "secret") return g(byId(SECRETS, c.secret).t);
    if (key === "bag") return g(byId(BAGS, c.bag).t);
    if (key === "fact") return g(byId(FACTS, c.fact).t);
    return "";
  }
  function yearsWord(n) {
    const a = n % 100, b = n % 10;
    if (a >= 11 && a <= 14) return "років";
    if (b === 1) return "рік";
    if (b >= 2 && b <= 4) return "роки";
    return "років";
  }
  function expText(c) {
    if (c.exp < 2) return (c.gender === "f" ? "стажерка" : "стажер") + ", досвід менше 2 років";
    return "досвід " + c.exp + " " + yearsWord(c.exp);
  }

  // Внесок однієї риси: {tags:{}, burden, conflict, text}
  function traitFx(c, key) {
    const p = profOf(c);
    const out = { tags: {}, burden: 0, conflict: 0, notes: [] };
    const add = (fx) => {
      if (!fx) return;
      for (const k in fx.tags || {}) out.tags[k] = (out.tags[k] || 0) + fx.tags[k];
      out.burden += fx.burden || 0;
      out.conflict += fx.conflict || 0;
      if (fx.mainDelta) out.tags[p.main] = (out.tags[p.main] || 0) + fx.mainDelta;
    };
    if (key === "prof") {
      for (const k in p.tags) out.tags[k] = p.tags[k];
      const spec = p.specs && p.specs.find((s) => s.n === c.spec);
      if (spec && spec.tags) add({ tags: spec.tags });
      if (!p.tags[p.main]) { /* професія без навички: стаж нічого не змінює */ }
      else if (c.exp < 2) { out.tags[p.main] -= 1; out.notes.push("стажер: −1 " + TAGS[p.main]); }
      else if (c.exp >= 15) { out.tags[p.main] += 1; out.notes.push("досвід " + c.exp + " р.: +1 " + TAGS[p.main]); }
    } else if (key === "bio") {
      if (c.age >= 60) { add({ tags: { sec: -1, wild: -1, psy: 1 } }); out.notes.push("вік: −1 Безпека, −1 Виживання, +1 Люди"); }
      if (c.age >= 66) { out.burden += 1; out.notes.push("вік: потребує догляду"); }
    } else if (key === "health") add(byId(HEALTH, c.health).fx);
    else if (key === "hobby") add(byId(HOBBIES, c.hobby).fx);
    else if (key === "char") add(byId(CHARS, c.char).fx);
    else if (key === "phobia") add(byId(PHOBIAS, c.phobia).fx);
    else if (key === "secret") add(byId(SECRETS, c.secret).fx);
    else if (key === "bag") add(byId(BAGS, c.bag).fx);
    return out;
  }
  // Сумарний профіль персонажа (з урахуванням лише вказаних рис, або всіх)
  function profile(c, keys) {
    keys = keys || OPEN_KEYS.concat(HIDDEN_KEYS);
    const tags = {}, src = {};
    let burden = 0, conflict = 0;
    const bsrc = [], csrc = [];
    for (const k of keys) {
      const f = traitFx(c, k);
      for (const t in f.tags) {
        if (!f.tags[t]) continue;
        tags[t] = (tags[t] || 0) + f.tags[t];
        (src[t] = src[t] || []).push({ key: k, v: f.tags[t] });
      }
      if (f.burden) { burden += f.burden; bsrc.push(k); }
      if (f.conflict) { conflict += f.conflict; csrc.push(k); }
    }
    for (const t in tags) { if (tags[t] > MAX_TAG) tags[t] = MAX_TAG; if (tags[t] <= 0) delete tags[t]; }
    return { tags, src, burden, conflict, bsrc, csrc };
  }
  function fxChips(c, key) {
    const f = traitFx(c, key);
    const chips = [];
    for (const t in f.tags) if (f.tags[t]) chips.push({ tag: t, v: f.tags[t] });
    if (f.burden) chips.push({ special: "burden", v: f.burden });
    if (f.conflict) chips.push({ special: "conflict", v: f.conflict });
    return chips;
  }

  // ---------- Налаштування партії ----------
  // Гарантуємо, що правильна відповідь існує: якщо в партії гинуть усі можливі склади, генеруємо її заново
  // scenarioId — якщо гра вже обрала сценарій (щоб не повторювати зіграні); інакше випадковий за зерном
  // total — скільки кандидатів біля дверей (решту до гравців доповнюють незнайомці); у грі вчотирьох — лише гравці
  // avoid — те, що випадало в останніх партіях ("prof:surgeon", "health:asthma"…): не повторюємо
  function setupGame(seed, players, scenarioId, total, avoid) {
    let setup = null;
    for (let k = 0; k < 12; k++) {
      setup = setupGameRaw(seed, players, k, scenarioId, total, avoid);
      if (bestTeam(setup).verdict !== "dead") break;
    }
    return setup;
  }
  // Обрати сценарій, якого ще не грали (список зіграних зберігає застосунок)
  function pickScenario(played, seedStr) {
    const r = rng("pick:" + (seedStr || Math.random()));
    const fresh = SCENARIOS.filter((x) => !(played || []).includes(x.id));
    return pick(r, fresh.length ? fresh : SCENARIOS).id;
  }
  function setupGameRaw(seed, players, k, scenarioId, total, avoidList) {
    const avoid = new Set(avoidList || []);
    const r = rng("setup:" + seed + (k ? ":" + k : ""));
    const scenario = (scenarioId && byId(SCENARIOS, scenarioId)) || pick(r, SCENARIOS);
    const needed = new Set(Object.keys(scenario.afterNeeds));
    scenario.inside.forEach((t) => Object.keys(t.ways).forEach((k) => needed.add(k)));
    const usedProf = new Set();
    const used = { health: new Set(), hobby: new Set(), char: new Set(), phobia: new Set(), secret: new Set(), bag: new Set(), fact: new Set() };
    const drawProf = (preferNeeded) => {
      const fresh = (arr) => { const f = arr.filter((p) => !avoid.has("prof:" + p.id)); return f.length >= 3 ? f : arr; };
      const pool = fresh(PROFESSIONS.filter((p) => !usedProf.has(p.id) && (!preferNeeded || needed.has(p.main))));
      const p = pick(r, pool.length ? pool : fresh(PROFESSIONS.filter((x) => !usedProf.has(x.id))));
      usedProf.add(p.id);
      return p;
    };
    const candidates = [];
    // Персонажів гравців теж генерує гра: ім'я, стать, вік. Ім'я гравця лише підписує, хто за кого грає.
    players.forEach((p, i) => {
      const c = makeCharacter(r, drawProf(false), { id: "p" + i, pid: p.pid, isPlayer: true, used, avoid });
      c.playerName = p.name;
      candidates.push(c);
    });
    for (let i = players.length; i < (total || 5); i++) candidates.push(makeCharacter(r, drawProf(r() < NPC_RELEVANT), { id: "n" + i, used, avoid }));
    const usedNames = new Set();
    for (const c of candidates) {
      let guard = 0;
      while (usedNames.has(c.name) && guard++ < 30) c.name = pick(r, c.gender === "f" ? NAMES_F : NAMES_M);
      usedNames.add(c.name);
    }
    // Взаємовиключні картки (повний склад і половина провізії, старий генератор і сучасне живлення) разом не випадають
    // три біди всередині, але не більше однієї сварки: інакше партія — суцільні бійки
    const threatsIn = [];
    for (const t of shuffle(r, scenario.inside)) {
      if (threatsIn.length === 3) break;
      if (t.social && threatsIn.some((id) => scenario.inside.find((x) => x.id === id).social)) continue;
      threatsIn.push(t.id);
    }
    // умови бункера мають узгоджуватися з подіями: з повним складом провізії голоду не буде
    // бункер під сценарій: свої типи (а в інших світах — лише свої)
    const bunkerType = pick(r, scenario.bunkersOnly ? scenario.bunkers : ALL_TYPES.concat(scenario.bunkers || [], scenario.bunkers || [], scenario.bunkers || []));
    const bt = byId(BUNKER_TYPES, bunkerType);
    const asType = bt.as || bunkerType;
    const cardFits = (b) => (b.types && b.types.includes(bunkerType)) || (bt.offworld ? OFFWORLD_CARDS.includes(b.id) : (b.types || ALL_TYPES).includes(asType));
    const thFlags = new Set();
    threatsIn.forEach((id) => { const t = byId(scenario.inside, id); ["pf", "fs", "wp"].forEach((f) => t[f] && thFlags.add(f)); });
    const bunker = [];
    const groups = new Set();
    for (const b of shuffle(r, BUNKER_CARDS)) {
      if (bunker.length === 3) break;
      if (!cardFits(b)) continue;
      if ((b.exF || []).some((f) => thFlags.has(f))) continue;
      if (b.group && groups.has(b.group)) continue;
      if (b.group) groups.add(b.group);
      bunker.push(b.id);
    }
    const obstacles = {};
    const obsPool = shuffle(r, OBSTACLES.filter((o) => !(bt.offworld && o.earth)));
    for (const bid of bunker) if (isGoodCard(byId(BUNKER_CARDS, bid)) && r() < 0.3 && Object.keys(obstacles).length < 2) obstacles[bid] = obsPool.pop().id;
    // Порядок розкриття рис NPC (їхні таємниці не розкриваються до фіналу)
    const npcOrder = {};
    candidates.filter((c) => !c.isPlayer).forEach((c) => {
      npcOrder[c.id] = shuffle(r, ["bio", "health", "hobby", "char", "phobia", "bag", "fact"]);
    });
    return { seed, scenarioId: scenario.id, bunkerType, candidates, bunker, obstacles, threatsIn, npcOrder };
  }

  // Важливість навичок у сценарії (для підказки гравцям)
  function scenarioNeeds(sc) {
    const w = {};
    for (const t of sc.inside) for (const k in t.ways) w[k] = (w[k] || 0) + t.ways[k].w;
    for (const k in sc.afterNeeds) w[k] = (w[k] || 0) + sc.afterNeeds[k];
    return Object.keys(TAGS).map((k) => ({ tag: k, stars: Math.min(3, Math.round(w[k] || 0)) })).sort((a, b) => b.stars - a.stars);
  }


  // ---------- Розрахунок фіналу ----------
  function lcFirst(t) { return t.charAt(0).toLowerCase() + t.slice(1); }
  // ---------- Розрахунок (всередині, гравці цифр не бачать) ----------
  const primaryTag = (th) => Object.keys(th.ways).find((k) => th.ways[k].w >= 1);
  function bestRoute(prof, ways) {
    let best = null;
    for (const k in ways) {
      const v = (prof.tags[k] || 0) * ways[k].w;
      if (v > 0 && (!best || v > best.v)) best = { tag: k, v };
    }
    return best;
  }
  function resolve(setup, chosenIds) {
    const sc = byId(SCENARIOS, setup.scenarioId);
    const members = setup.candidates.filter((c) => chosenIds.includes(c.id));
    const alive = new Set(members.map((m) => m.id));
    const profs = {};
    members.forEach((m) => (profs[m.id] = profile(m)));

    // Відсіки з ускладненнями: кожен вносить найкраще, що вміє
    const bagOf = (m) => byId(BAGS, m.bag);
    const spent = new Set(); // разові речі, які вже витратили
    const rooms = [];
    const active = [];
    for (const bid of setup.bunker) {
      const b = byId(BUNKER_CARDS, bid);
      const oid = (setup.obstacles || {})[bid];
      if (!oid) { active.push(b); continue; }
      const o = byId(OBSTACLES, oid);
      let sum = 0;
      const who = [], bagWho = [];
      for (const m of members) {
        let bv = 0, bt = null;
        for (const k in o.ways) { const v = (profs[m.id].tags[k] || 0) * o.ways[k]; if (v > bv) { bv = v; bt = k; } }
        const bb = bagOf(m);
        if (bb && bb.obst && bb.obst.includes(oid)) { bv += 1; bagWho.push(m.id); if (!bt) bt = "bag"; }
        if (bv > 0) { sum += bv; who.push({ id: m.id, tag: bt, v: bv }); }
      }
      const cleared = sum >= o.need;
      rooms.push({ card: b.id, obstacle: o.id, cleared, who: who.sort((a, c) => c.v - a.v).map((x) => x.id), bagWho });
      if (cleared) active.push(b);
    }

    let stability = START_STABILITY;
    const stabNotes = [];
    const cardBonus = {}, cardDiff = {}, cardHelp = [], cardHarm = [];
    for (const b of active) {
      for (const k in (b.fx.bonus || {})) (cardBonus[k] = cardBonus[k] || []).push({ text: b.t, v: b.fx.bonus[k], only: b.fx.only });
      for (const k in (b.fx.diff || {})) (cardDiff[k] = cardDiff[k] || []).push({ text: b.t, v: b.fx.diff[k] });
      if (b.fx.stab) { stability += b.fx.stab; stabNotes.push({ text: b.t, v: b.fx.stab }); }
      if (b.fx.help) cardHelp.push({ text: b.t, h: b.fx.help });
      if (b.fx.harm) cardHarm.push({ text: b.t, h: Object.assign({}, b.fx.harm, { v: b.fx.harm.v * ((sc.cardMul || {})[b.id] || 1) }), id: b.id });
    }

    const steps = [];
    const threats = setup.threatsIn.map((id) => byId(sc.inside, id));
    let collapsed = false;
    for (const th of threats) {
      if (collapsed || alive.size === 0) break;
      const prim = primaryTag(th);
      const mods = [];
      for (const d of cardDiff[prim] || []) mods.push({ text: d.text, v: d.v });
      const capped = (field, kind) => {
        let left = 2;
        for (const m of members) {
          if (!alive.has(m.id) || profs[m.id][field] <= 0 || left <= 0) continue;
          mods.push({ v: kind === "burden" ? 0.5 : 0.75, who: m.id, kind }); // хворий і конфліктний ускладнюють, але не роблять загрозу фатальною самі по собі // хворий ускладнює, але не робить загрозу фатальною сам по собі
          left--;
        }
      };
      if (prim === "med" || th.lethal === "sick") capped("burden", "burden");
      if (th.lethal === "fight") capped("conflict", "conflict");
      // менше людей — менше ротів і сварок: складність масштабується під розмір групи
      // Їжу запасали на всю групу: коли людей поменшало, на кожного припадає більше
      for (const m of members) {
        const bb = bagOf(m);
        if (alive.has(m.id) && bb && bb.harm && bb.harm.lethal.includes(th.lethal) && !(bb.harmOnce && spent.has(bb.id))
          && (!bb.harm.lungs || members.some((o) => alive.has(o.id) && hasLungs(o)))) {
          mods.push({ v: bb.harm.v, who: m.id, kind: "bag", item: bb.id });
          if (bb.harmOnce) spent.add(bb.id); // блок цигарок не вічний: скурили — і шкоди більше немає
        }
        // таємниці, небезпечні для всіх (носій вірусу, за ним полюють бандити)
        if (alive.has(m.id)) for (const it of traitsOf(m)) if (it.fx && it.fx.harm && it.fx.harm.lethal.includes(th.lethal)) mods.push({ v: it.fx.harm.v, who: m.id, kind: "trait", trait: it.id });
      }
      for (const c of cardHarm) if (c.h.lethal.includes(th.lethal)) {
        // очевидна протидія: кіт проти щурів тощо
        const ctr = members.find((m) => alive.has(m.id) && bagOf(m) && (bagOf(m).counters || []).includes(c.id));
        if (ctr) mods.push({ v: 0, kind: "counter", who: ctr.id, item: bagOf(ctr).id, card: c.id });
        else mods.push({ v: c.h.v, kind: "card", text: c.text });
      }
      const fewer = th.lethal === "hunger" && alive.size < members.length;
      const headScale = fewer ? alive.size / members.length : 1;
      const diff = Math.max(fewer ? 0.5 : 1, (th.diff + DIFF_EXTRA) * (members.length / 3) * headScale + mods.reduce((s, x) => s + x.v, 0));
      let victim = null, victimWhy = null;
      if (th.lethal === "injury") {
        const v = whoDies(members.filter((m) => alive.has(m.id)), th, profs);
        if (v) { victim = v.id; victimWhy = v.why === "alone" ? "injured" : v.why; }
      }
      const contribs = [];
      for (const m of members) {
        if (!alive.has(m.id)) continue;
        if (victim === m.id && alive.size > 1) continue; // поранений сам себе не оперує
        const br = bestRoute(profs[m.id], th.ways);
        if (br) contribs.push({ id: m.id, name: m.name, v: br.v, tag: br.tag });
      }
      const bonus = [];
      for (const k in th.ways) for (const b of cardBonus[k] || []) if (!b.only || b.only.includes(th.lethal)) bonus.push({ text: b.text, v: b.v * th.ways[k].w, tag: k });
      for (const c of cardHelp) if (c.h.lethal.includes(th.lethal)) bonus.push({ text: c.text, v: c.h.v, tag: "card" });
      for (const m of members) {
        if (!alive.has(m.id) || m.id === victim) continue;
        for (const it of traitsOf(m)) if (it.fx && it.fx.help && it.fx.help.lethal.includes(th.lethal)) bonus.push({ text: it.t, v: it.fx.help.v, tag: "trait", who: m.id, trait: it.id });
      }
      // речі з рюкзаків: допомагають у своїх бідах; разові закінчуються
      const gone = [];
      for (const m of members) {
        const bb = bagOf(m), h = bb && bb.help;
        if (!alive.has(m.id) || !h) continue;
        const match = (h.ids && h.ids.includes(th.id)) || (h.lethal && h.lethal.includes(th.lethal)) || (h.tags && h.tags.some((t) => th.ways[t]));
        if (!match) continue;
        if (h.solo && alive.size !== 1) continue; // лише коли людина лишилась сама
        if (h.once && spent.has(bb.id)) { gone.push(m.id); continue; }
        bonus.push({ text: bb.t, v: h.v, tag: "bag", who: m.id, item: bb.id });
        if (h.once) spent.add(bb.id);
      }
      const total = contribs.reduce((s, x) => s + x.v, 0) + bonus.reduce((s, x) => s + x.v, 0);
      let outcome, cost = 0, death = null, deathWhy = null;
      if (th.perHead && fewer) outcome = "ok";
      else if (total >= diff) outcome = "ok";
      else if (total >= diff - 1) { outcome = "partial"; cost = 1; }
      else {
        outcome = "fail"; cost = 2;
        // на самоті сваритися нема з ким: «соціальна» загроза б'є по силах, але не вбиває
        // смерть — лише коли провал важкий або сили бункера вже на межі; інакше «серйозно постраждали»
        const grave = diff - total > 2 || stability - cost <= 3;
        const d = !grave || (th.social && alive.size === 1) ? null : victim ? { id: victim, why: victimWhy } : whoDies(members.filter((m) => alive.has(m.id)), th, profs);
        if (d) { death = d.id; deathWhy = d.why; alive.delete(death); }
      }
      stability -= cost;
      if (stability <= 0) collapsed = true;
      steps.push({ id: th.id, t: th.t, lethal: th.lethal, fewer, aliveBefore: alive.size + (death ? 1 : 0), prim, mods, diff, contribs, bonus, total, outcome, cost, death, deathWhy, victim, gone, aliveAfter: alive.size, stabAfter: stability });
    }

    // Вихід на поверхню: наскільки команда підходить світу з брифінгу
    let surf = 0, surfDeath = null, cover = {};
    if (!collapsed && alive.size > 0) {
      const live = members.filter((m) => alive.has(m.id));
      let tot = 0, got = 0;
      for (const k in sc.afterNeeds) {
        if (k === "kids") { cover[k] = kidsCover(live); tot += sc.afterNeeds[k]; got += sc.afterNeeds[k] * cover[k]; continue; }
        const sum = live.reduce((s, m) => s + (profs[m.id].tags[k] || 0) + (((bagOf(m) || {}).after || {})[k] || 0), 0);
        cover[k] = Math.min(1, sum / (2 * members.length / 3));
        tot += sc.afterNeeds[k]; got += sc.afterNeeds[k] * cover[k];
      }
      surf = got / tot;
    }
    const survivorsBefore = members.filter((m) => alive.has(m.id));
    let verdict;
    if (collapsed || alive.size === 0) verdict = "dead";
    else if (surf >= COLONY_SURF && stability >= 4 && alive.size >= 2) verdict = "colony";
    else if (surf >= 0.4 && stability >= 2) verdict = "survived";
    else verdict = "barely";
    if (verdict === "barely" && survivorsBefore.length >= 2) {
      const v = survivorsBefore.filter((m) => profs[m.id].burden > 0 || m.age >= 64).sort((a, b) => (profs[b.id].burden - profs[a.id].burden) || (b.age - a.age))[0];
      // смерть після виходу прибрано: вердикт «ледве вижили» й так це передає (тест 11)
    }
    const survivors = members.filter((m) => alive.has(m.id)).map((m) => m.id);
    const level = { dead: 0, barely: 1, survived: 2, colony: 3 }[verdict];
    const value = level * 10 + survivors.length * 3 + Math.max(0, stability) + surf * 5;
    return { steps, rooms, stabilityStart: START_STABILITY, stabNotes, stability, collapsed, survivors, verdict, score: level, value, surf, cover, surfDeath };
  }

  // Хто гине — випливає з природи загрози. Немає вразливого — ніхто не гине, але бункер слабшає.
  // До яких бід вразлива людина через хворобу (глибока старість — до холоду й хвороб)
  function vulnOf(m) {
    const h = HEALTH.find((x) => x.id === m.health);
    const out = (h && h.vuln) ? h.vuln.slice() : [];
    if (m.age >= 66) out.push("cold", "sick");
    return out;
  }
  const hasLungs = (m) => { const h = HEALTH.find((x) => x.id === m.health); return !!(h && h.lungs); };
  function riskOf(m) {
    const out = [];
    for (const k of TRAIT_KEYS) { const it = POOLS[k]().find((x) => x.id === m[k]); if (it && it.risk) out.push(...it.risk); }
    return out;
  }
  const traitsOf = (m) => TRAIT_KEYS.map((k) => byId(POOLS[k](), m[k])).filter(Boolean);
  function riskTrait(m, lethal) {
    for (const k of TRAIT_KEYS) { const it = POOLS[k]().find((x) => x.id === m[k]); if (it && it.risk && it.risk.includes(lethal)) return it.id; }
    return "";
  }
  function whoDies(list, th, profs) {
    if (!list.length) return null;
    const old = (a, b) => b.age - a.age;
    if (list.length === 1) return { id: list[0].id, why: "alone" };
    // залізний імунітет: хвороба забирає таку людину останньою
    if (th.lethal === "sick") { const ok = list.filter((m) => !traitsOf(m).some((it) => it.fx && it.fx.immune)); if (ok.length) list = ok; }
    const weak = list.filter((m) => profs[m.id].burden > 0 && vulnOf(m).includes(th.lethal)).sort((a, b) => (profs[b.id].burden - profs[a.id].burden) || old(a, b))[0];
    const elder = list.filter((m) => m.age >= 62).sort(old)[0];
    if (th.lethal === "fight") {
      const c = list.filter((m) => profs[m.id].conflict > 0).sort((a, b) => (profs[b.id].conflict - profs[a.id].conflict) || old(a, b))[0];
      return c ? { id: c.id, why: "conflict" } : null;
    }
    // «легкі» мінуси теж мають ціну: тремор, поганий зір, хворе коліно роблять людину вразливою в певних бідах
    const risky = list.filter((m) => riskOf(m).includes(th.lethal)).sort(old)[0];
    if (risky && th.lethal !== "fight") return { id: risky.id, why: "risk:" + th.lethal + ":" + riskTrait(risky, th.lethal) };
    if (th.lethal === "intruders") {
      const d = list.slice().sort((a, b) => ((profs[a.id].tags.sec || 0) - (profs[b.id].tags.sec || 0)) || old(a, b))[0];
      return { id: d.id, why: "intruders" };
    }
    if (th.lethal === "injury") {
      const fixer = list.slice().sort((a, b) => (profs[b.id].tags.tech || 0) - (profs[a.id].tags.tech || 0) || old(a, b))[0];
      return { id: fixer.id, why: "injured" };
    }
    if (weak) return { id: weak.id, why: "sick" };
    if (elder) return { id: elder.id, why: "old" };
    return null;
  }

  const VERDICTS = {
    colony: { t: "Нова колонія", d: "Ви не просто вижили — ви заклали основу нового життя." },
    survived: { t: "Вижили", d: "Дорогою ціною, але ви вийшли на поверхню й тримаєтесь." },
    barely: { t: "Ледве вижили", d: "Хтось вийшов на поверхню. Але майбутнє під великим питанням." },
    dead: { t: "Загинули", d: "Ніхто з тих, хто зайшов у бункер, не дожив до кінця історії." },
  };

  // ---------- Фінал як розповідь ----------
  const NEED_TEXT = {
    med: "медика", tech: "людини, що знається на техніці", food: "того, хто вміє поводитися з їжею", sec: "сильних рук",
    psy: "того, хто вміє гасити конфлікти", sci: "людини з науковими знаннями", build: "будівельника", wild: "того, хто вміє виживати на природі",
    comm: "того, хто розуміється на радіо", trans: "водія чи пілота",
  };
  const DEATH_TEXT = {
    sick: ["{n}, з найслабшим здоров'ям, цього не пережив.", "{n}, з найслабшим здоров'ям, цього не пережила."],
    old: ["{n}, [[найстарший//старший із двох//найстарший у групі]], цього не пережив.", "{n}, [[найстарша//старша з двох//найстарша у групі]], цього не пережила."],
    conflict: ["{n}, який сам роздмухував сварки, грюкнув дверима й пішов з бункера в нікуди. Назад він не повернувся.", "{n}, яка сама роздмухувала сварки, грюкнула дверима й пішла з бункера в нікуди. Назад вона не повернулася."],
    "risk:injury:tremor": ["{n} тримав деталь тремтячими руками, коли все сталося. Врятувати не вдалося.", "{n} тримала деталь тремтячими руками, коли все сталося. Врятувати не вдалося."],
    "risk:injury:eyes": ["{n} без окулярів не помітив, що конструкція падає. Врятувати не вдалося.", "{n} без окулярів не помітила, що конструкція падає. Врятувати не вдалося."],
    "risk:intruders:eyes": ["{n} майже нічого не бачив у темряві, коли двері виламали, і загинув у сутичці з чужинцями.", "{n} майже нічого не бачила в темряві, коли двері виламали, і загинула в сутичці з чужинцями."],
    "risk:intruders:knee": ["{n} через хворе коліно не встиг відійти від дверей, коли їх виламали, і загинув у сутичці.", "{n} через хворе коліно не встигла відійти від дверей, коли їх виламали, і загинула в сутичці."],
    "risk:cold:knee": ["{n} з хворим коліном майже не рухався, і холод забрав його першим.", "{n} з хворим коліном майже не рухалася, і холод забрав її першою."],
    "risk:cold:alco": ["{n} грівся спиртом замість руху. Холод цього не пробачив.", "{n} грілася спиртом замість руху. Холод цього не пробачив."],
    "risk:sick:alco": ["Підірване алкоголем здоров'я не витримало: {n} цього не пережив.", "Підірване алкоголем здоров'я не витримало: {n} цього не пережила."],
    intruders: ["{n} опинився найближче до дверей, коли їх виламали, і загинув у сутичці з чужинцями.", "{n} опинилася найближче до дверей, коли їх виламали, і загинула в сутичці з чужинцями."],
    injured: ["Поранений був {n}: він лагодив техніку, коли все сталося. Врятувати не вдалося.", "Поранена була {n}: вона лагодила техніку, коли все сталося. Врятувати не вдалося."],
    alone: ["Поруч не було нікого, хто б допоміг. {n} цього не пережив.", "Поруч не було нікого, хто б допоміг. {n} цього не пережила."],
  };
  // Коли в бункері лише двоє (або один), «втримали людей разом» звучить дивно
  const PSY_DUO_FIGHT = ["намагався першим піти на поступку", "намагалася першою піти на поступку", "намагалися домовитися"];
  const PSY_DUO = ["підтримував іншого", "підтримувала іншого", "підтримували одне одного"];
  // Провал без смертей: що саме коштувала біда
  const FAIL_NO_DEATH = {
    sick: ["Обійшлося без смертей, але хвороба забрала тижні сил і половину аптечки.", "Обійшлося без смертей, але одужання тягнулося довго й важко."],
    cold: ["Обійшлося без смертей, але тижні холоду вичавили останні сили.", "Обійшлося без смертей, але спати довелося в куртках аж до весни."],
    hunger: ["Обійшлося без смертей, але пайки довелося урізати вдвічі.", "Обійшлося без смертей, але до виходу довелося дотягувати на пів пайка."],
    fight: ["Обійшлося без крові, але після тієї сварки довго не розмовляли.", "Кулаки опустили, але довіри більше не було.", "Розбиті губи загоїлися за тиждень, а образа — ні.", "Відтоді їли й чергували порізно.", "Після бійки кожен тримався свого кутка."],
    intruders: ["[[Двері вдалося втримати//Двері втримали//Двері втримали]], але чужі встигли винести частину запасів.", "Напад [[вдалося відбити//відбили//відбили]], але двері тепер трималися на чесному слові."],
  };
  // Сварки, коли в бункері двоє: це сварка між ними, а не «загальний конфлікт»
  const DUO_FIGHT = [
    "Удвох у замкненому просторі дрібниці накопичувалися, доки не вибухнули.",
    "Двоє, одні й ті самі стіни, одні й ті самі розмови. Рано чи пізно мало рвонути.",
    "Слово за слово — і двоє, що мали триматися разом, уже кричали одне на одного.",
  ];
  const DUO_SOCIAL = {
    n4: { intro: "Один помітив, що його пайка менша, ніж у другого. Цього вистачило." },
    v3: { intro: "Один спав довше, ніж зазвичай. Другий почав відсуватися подалі." },
    v7: { title: "Один із них замовк", intro: "Удвох було тихо, а потім стало ще тихіше: один просто перестав їсти й відповідати." },
    f2: { title: "Темрява й безвихідь", intro: "Без ранку й вечора двоє дедалі частіше мовчали, а потім почали дратуватися одне на одного." },
    z3: { title: "Один із них приховує укус", intro: "Один ховав руку. Другий це помітив." },
    z7: { title: "Тиша й страх", intro: "Шаркання за стіною не стихало, і двоє почали зриватися одне на одного через дрібниці." },
    m3: { title: "Один із них потай увімкнув телефон", intro: "Уночі в кутку засвітився екран. Другий прокинувся першим." },
    m9: { intro: "Удвох ця думка була ще страшнішою: якщо машина серед вас, то це другий." },
    a3: { title: "Один із них хоче здатися прибульцям", intro: "Один дедалі довше дивився на світло кораблів. Другий почав ховати ключі від дверей." },
    t2: { title: "Ревнощі на двох", intro: "Удвох кожен погляд ставав приводом: до минулого, до чужого імені, пробурмотаного уві сні." },
    t5: { intro: "Удвох думка про кінець людства звучала надто буквально. Один перестав вставати з ліжка." },
    fl5: { title: "Тіснота на двох", intro: "Навіть удвох сховище здавалося тісним: кожен рух одного заважав другому." },
    as4: { title: "Радіо ловить сигнал: виходити чи ні?", intro: "Один рвався йти на сигнал, другий вважав це самогубством." },
    as5: { intro: "Один дедалі частіше питав, навіщо все це. Другий не завжди знав, що відповісти." },
    s5: { title: "Один із них хоче вимкнути опалення", intro: "Один вирішив, що холод відлякає комах. Другий не збирався замерзати." },
    fg2: { intro: "Уночі з туману долинуло ім'я одного з них. Один рвався до дверей, другий тримав." },
    fg3: { title: "Один із них рушив у туман", intro: "Клацнув замок шлюзу: один зібрався вийти в туман, і другий ледве встиг схопити за рукав." },
    fg6: { intro: "Удвох підозра була простою: якщо хтось і прийшов з туману, то це другий." },
    cs4: { title: "Один із них вирішив, що «все одно кінець»", intro: "Один перестав чергувати й їсти: «все одно кінець». Другому довелося тягнути все самому." },
    nt6: { intro: "Один помітив, що другий уникає світла. Чи здалося?" },
    zb5: { title: "Один із них приховав домашнього кота", intro: "З-під ліжка нявкнуло. Тварини навколо сказилися, і другий не збирався ризикувати." },
    h4: { intro: "У спеку дратував навіть подих сусіда, а сусід був лише один." },
    x1: { intro: "Радіо заговорило чужим голосом і замовкло. Один хотів слухати далі, другий — вимкнути назавжди." },
    x2: { title: "Один із них збирається шукати родину", intro: "Один уже складав рюкзак. Другий стояв у дверях." },
    x6: { intro: "Удвох питання «хто наступний» мало лише дві відповіді." },
    r3: { title: "Один із них потай їсть більше", intro: "Удвох кожна крупинка була на рахунку. І рахунок не сходився." },
    r6: { intro: "Удвох пайки ділили навпіл. Але один вважав, що працює більше." },
    d5: { title: "Один із них ховає свою пайку води", intro: "Фляга одного чомусь була повнішою. Другий це помітив." },
    i4: { title: "Один із них вирішив сам іти до космічного центру", intro: "Один уже рахував дні пішки до космодрому. Другий знав, що в бурю звідти не повертаються." },
    e3: { intro: "На екрані з'явився усміхнений Валанс. Один повірив йому одразу, другий — ні." },
    w4: { title: "Один із них почав проповідувати кінець світу", intro: "Один щоночі молився вголос і кликав другого покаятися." },
    p4: { title: "Один із них ховає руку під рукавом", intro: "Один чухав руку й ховав її. Другий помітив червоні плями." },
    q2: { title: "Радіо ловить звуки з корабля, і один хоче йти до нього", intro: "О третій ночі радіо заговорило гулом, схожим на спів. Один почав збиратися." },
    q4: { title: "Один із них почав поклонятися кораблям", intro: "Один щоранку вклонявся небу. Другий почав за нього боятися." },
    k4: { title: "Відстикувати модуль із хворим?", intro: "Один захворів і закашляв. Другий дедалі довше дивився на кнопку аварійного відстикування." },
  };
  const SOLO_SOCIAL = {
    n4: { title: "Самотність і пайки", intro: "Сваритися через пайки вже не було з ким. Але їсти на самоті виявилося не легше." },
    v3: { title: "Сам на сам із думками", intro: "Питання «хто з нас заражений?» вже не стояло: лишився тільки один. Лишилися тільки власні думки." },
    f2: { title: "Темрява й самотність", intro: "Дні злилися в один довгий вечір, а поговорити було ні з ким." },
  };
  const PSY_SOLO = ["тримався сам", "трималася сама", "трималися"];
  const SURF_DO = {
    build: ["звів тепле житло", "звела тепле житло"], food: ["налагодив городи", "налагодила городи"], wild: ["добував воду й дичину", "добувала воду й дичину"],
    sec: ["захищав табір", "захищала табір"], med: ["став лікарем для всієї округи", "стала лікаркою для всієї округи"], tech: ["повернув світло", "повернула світло"],
    comm: ["вийшов на зв'язок з іншими вцілілими", "вийшла на зв'язок з іншими вцілілими"], trans: ["знайшов транспорт і дорогу до своїх", "знайшла транспорт і дорогу до своїх"],
    sci: ["очищав воду й ґрунт", "очищала воду й ґрунт"], psy: ["збирав навколо табору людей з округи", "збирала навколо табору людей з округи"],
  };
  const SURF_MISS = {
    build: "Звести справжнє житло не було кому.", food: "Вирощувати їжу ніхто не вмів.", wild: "Виживати на природі ніхто не вмів.",
    sec: "Захистити табір було нікому.", med: "Лікаря серед вас не було.", tech: "Повернути світло було нікому.",
    comm: "Зв'язатися з іншими не вдалося.", trans: "Дістатися до своїх не було на чому.", sci: "Очистити воду було нікому.", psy: "Тримати людей разом було нікому.",
    kids: "Дітей у вас так і не народилося, і це питання висіло над табором.",
  };
  // Чим стала ваша громада: за потребою світу, яку ви закрили найкраще
  const ENDING_NEED = {
    med: "Ваш медпункт став єдиною лікарнею на сотні кілометрів.",
    food: "Городи й запаси вашого табору годували всю округу.",
    build: "Ваш табір обріс міцними стінами й дахами, і туди приходили жити.",
    sec: "Ваш табір став фортецею, до якої не наважувались підійти чужі.",
    wild: "Земля навколо стала знайомою, як власна долоня: де вода, де дичина, де небезпека.",
    tech: "У вас першими знову загорілося світло.",
    sci: "Розуміння того, що сталося зі світом, допомогло навчитися в ньому жити.",
    comm: "Ваше радіо зв'язало докупи розкидані по округу громади.",
    trans: "Ваші машини возили людей і припаси між таборами.",
    psy: "Люди з округи тягнулися до вашого табору: там панував мир.",
    kids: "Першу дитину нового світу народили саме у вас.",
  };
  // Епізоди нових рис (шаблони з {чоловіча|жіноча} формою)
  const TRAIT_EPISODES = {
    "health:coffee": "Коли кава закінчилась, {n} три дні {ходив|ходила} з головним болем і {дратувався|дратувалася} від кожного звуку.",
    "health:deaffull": "Через {n} у бункері вивчили жестову мову: скоро там «розмовляли» руками.",
    "health:insomnia": "{n} ночами {блукав|блукала} коридорами, тож нічне чергування біля дверей завжди було {на ньому|на ній}.",
    "phobia:snakes": "{n} {перевіряв|перевіряла} кожен кабель на підлозі — раптом це змія.",
    "phobia:storms": "Нагорі гриміло, і {n} всю ніч {просидів|просиділа} в найглибшому відсіку.",
    "phobia:clowns": "У коморі знайшлася клоунська перука. {n} не {спав|спала} дві ночі.",
    "phobia:birds": "{n} {здригався|здригалася} від кожного шурхоту у вентиляції: «Це птах?»",
    "phobia:ratsph": "{n} {спав|спала} на верхній полиці, тримаючи поруч мітлу.",
    "phobia:crowd": "{n} уперше за роки {почувався|почувалася} спокійно: людей навколо було якраз мало.",
    "phobia:sleepdeath": "{n} {ставив|ставила} будильник щогодини — «перевірити, що {живий|жива}».",
    "phobia:lonely": "{n} ні на крок не {відходив|відходила} від сусіда по бункеру і навіть під душем {просив|просила} почекати за дверима.",
    "hobby:taxidermy": "{n} {зробив|зробила} опудало щура й {поставив|поставила} біля входу. Мало кому сподобалося.",
    "hobby:ducks": "{n} {розставив|розставила} гумових качок по всьому бункеру. Їх рахували замість овець, щоб заснути.",
    "hobby:reenact": "{n} {фехтував|фехтувала} шваброю, показуючи, як билися лицарі.",
    "hobby:podcast": "{n} {записував|записувала} «подкаст» на старий диктофон. Слухати доводилося — іншого не було.",
    "hobby:crypto": "{n} щодня {перевіряв|перевіряла} курс біткоїна на мертвому телефоні. За звичкою.",
    "hobby:tiktokdance": "{n} {розучував|розучувала} тренд з TikTok, якого вже ніхто ніколи не побачить.",
    "hobby:anime": "{n} {змайстрував|змайструвала} костюм з ковдри й фольги. {Казав|Казала}, це дуже відомий персонаж.",
    "hobby:poker": "{n} {виграв|виграла} в покер усі десерти бункера на місяць уперед.",
    "hobby:standup": "{n} {влаштував|влаштувала} стендап-вечір[[// на одного глядача. Сміялися обоє.//. Сміялися навіть ті, хто не хотів.]]",
    "char:paranoid": "{n} {спав|спала} обличчям до дверей і {вимагав|вимагала}, щоб їх перевіряли двічі.",
    "char:thrifty": "{n} {рахував|рахувала} кожну ложку крупи і {записував|записувала} в зошит.",
    "char:inventive": "{n} {змайстрував|змайструвала} з консервних банок дзвіночки на дверях. Знадобилося.",
    "char:lazy": "{n} якось непомітно ніколи не {потрапляв|потрапляла} в графік прибирання.",
    "char:whiner": "{n} {скаржився|скаржилася} на все: на холод, на їжу, на те, як голосно дихає сусід.",
    "secret:chef": "З нічого {n} {приготував|приготувала} вечерю, якої в бункері не бачили. Як — так і лишилося загадкою.",
  };
  // [[один//двоє//група]] — форма тексту залежно від того, скільки людей у бункері
  const cx = (t, n) => t.replace(/\[\[([^\]]*?)\/\/([^\]]*?)\/\/([^\]]*?)\]\]/g, (_, a, b, c) => (n <= 1 ? a : n === 2 ? b : c));
  const SOLO_REACH = "{n} {лишився|лишилася} {сам|сама}, але в ефірі є голоси — і {йому|їй} є куди йти.";
  // Чого бракувало — одним реченням, мовою світу
  const ENDING_MISS = {
    med: "Лікаря не було, і кожна застуда ставала вироком.",
    build: "Справжнього житла так і не звели, і зими давалися важко.",
    food: "Вирощувати їжу не вміли, тож жили впроголодь.",
    wild: "За межами табору все було чужим: ні води, ні дичини.",
    sec: "Захистити табір не було кому, тож доводилося ховатися.",
    tech: "Світло так і не повернули.",
    sci: "Що сталося зі світом, так і не зрозуміли, і помилки коштували дорого.",
    comm: "Зв'язатися з іншими так і не вдалося.",
    trans: "Дістатися до інших не було на чому.",
    psy: "Згуртувати людей навколо так і не вдалося.",
    kids: "Дітей так і не народилося, і це питання висіло над табором.",
  };
  const SOLO_END = {
    survived: "{n} {вижив|вижила} {сам|сама}. Попереду довгий шлях до інших людей, але тепер {він|вона} знає, як вистояти.",
    barely: "{n} {лишився|лишилася} {сам|сама} в цьому світі. Чи {протримається|протримається} довго — велике питання.",
  };
  const SOLO_DEFAULT = { title: "Самотність", intro: "Говорити було ні з ким, і думки ставали дедалі важчими." };
  // «Тиша»: чи є кому продовжити рід — вагітна або пара різної статі в дітородному віці
  function kidsCover(live) {
    if (live.some((m) => m.secret === "pregnant")) return 1;
    const f = live.some((m) => m.gender === "f" && m.age >= 18 && m.age <= 42);
    const mm = live.some((m) => m.gender === "m" && m.age >= 18 && m.age <= 65);
    return f && mm ? 1 : 0;
  }
  // Епізоди з рис — лише там, де вони доречні
  const EPISODES = {
    "hobby:fish": ["{n} годинами розповідав, яку рибу зловить, коли вийде нагору.", "{n} годинами розповідала, яку рибу зловить, коли вийде нагору."],
    "hobby:hunt": ["{n} показував, як в'язати вузли й ставити сильця — «знадобиться нагорі».", "{n} показувала, як в'язати вузли й ставити сильця — «знадобиться нагорі»."],
    "hobby:hike": ["{n} щоранку робив зарядку й вимагав, щоб до нього приєднувались.", "{n} щоранку робила зарядку й вимагала, щоб до неї приєднувались."],
    "hobby:ham": ["{n} ночами крутив ручки старого приймача, сподіваючись почути чужі голоси.", "{n} ночами крутила ручки старого приймача, сподіваючись почути чужі голоси."],
    "hobby:fix": ["{n} полагодив усе, що в бункері скрипіло, і взявся за те, що не скрипіло.", "{n} полагодила все, що в бункері скрипіло, і взялася за те, що не скрипіло."],
    "hobby:firstaid": ["Коли хтось обпікся, {n} першим кинувся з аптечкою.", "Коли хтось обпікся, {n} першою кинулася з аптечкою."],
    "hobby:box": ["{n} влаштував у коридорі «спортзал» і щодня бив мішок із ганчір'ям.", "{n} влаштувала в коридорі «спортзал» і щодня била мішок із ганчір'ям."],
    "hobby:shoot": ["{n} розповідав, з якої відстані влучає в монету. Перевірити було нічим.", "{n} розповідала, з якої відстані влучає в монету. Перевірити було нічим."],
    "hobby:wood": ["{n} змайстрував полиці, табуретки й навіть шахи.", "{n} змайструвала полиці, табуретки й навіть шахи."],
    "hobby:moto": ["{n} намалював на стіні мотоцикл, на якому поїде, коли все скінчиться.", "{n} намалювала на стіні мотоцикл, на якому поїде, коли все скінчиться."],
    "hobby:stars": ["{n} розповідав про сузір'я, яких тут ніхто не бачив.", "{n} розповідала про сузір'я, яких тут ніхто не бачив."],
    "hobby:chemkit": ["{n} примудрився поставити брагу із сухофруктів. Свято вдалося.", "{n} примудрилася поставити брагу із сухофруктів. Свято вдалося."],
    "char:leader": ["{n} якось непомітно почав вирішувати, як жити далі, — і ніхто не заперечував.", "{n} якось непомітно почала вирішувати, як жити далі, — і ніхто не заперечував."],
    "char:calm": ["Коли напруга росла, {n} просто ставив чайник, і ставало легше.", "Коли напруга росла, {n} просто ставила чайник, і ставало легше."],
    "char:empath": ["{n} вмів вислухати так, що після розмови з ним ставало легше.", "{n} вміла вислухати так, що після розмови з нею ставало легше."],
    "char:hard": ["{n} працював навіть тоді, коли бункер спав, і ніколи не скаржився.", "{n} працювала навіть тоді, коли бункер спав, і ніколи не скаржилася."],
    "char:conflict": ["{n} сперечався через усе: від графіка чергувань до того, хто голосніше хропе.", "{n} сперечалася через усе: від графіка чергувань до того, хто голосніше хропе."],
    "health:fit": ["{n} віджимався по сто разів на день — це водночас дратувало й надихало.", "{n} віджималася по сто разів на день — це водночас дратувало й надихало."],
    "health:htn": ["{n} часто хапався за голову: тиск давав про себе знати.", "{n} часто хапалася за голову: тиск давав про себе знати."],
    "health:tremor": ["{n} розливав чай через тремор, і це намагалися не помічати.", "{n} розливала чай через тремор, і це намагалися не помічати."],
    "health:knee": ["{n} кульгав сходами й лаявся на кожну сходинку.", "{n} кульгала сходами й лаялася на кожну сходинку."],
    "health:deaf": ["{n} погано чув, тож розмови з ним часто ставали кумедними.", "{n} погано чула, тож розмови з нею часто ставали кумедними."],
    "phobia:height": ["Драбиною на верхній ярус {n} так жодного разу й не скористався.", "Драбиною на верхній ярус {n} так жодного разу й не скористалася."],
    "secret:army": ["Те, як {n} щоночі перевіряв периметр, видавало військову виучку.", "Те, як {n} щоночі перевіряла периметр, видавало військову виучку."],
    "secret:npp": ["{n} знав про радіацію більше, ніж хотілося б будь-кому знати.", "{n} знала про радіацію більше, ніж хотілося б будь-кому знати."],
    "secret:freq": ["{n} знав напам'ять дивні номери частот і нікому не пояснював звідки.", "{n} знала напам'ять дивні номери частот і нікому не пояснювала звідки."],
    "secret:therap": ["{n} так м'яко розпитував, що співрозмовник і не помічав, як розповідав усе.", "{n} так м'яко розпитувала, що співрозмовник і не помічав, як розповідав усе."],
    "secret:nothing": ["{n} виявився саме тим, ким здавався. У бункері це рідкість.", "{n} виявилася саме тією, ким здавалася. У бункері це рідкість."],
    "secret:seeds": ["{n} щось знав про насіння, але відмовчувався до самого виходу.", "{n} щось знала про насіння, але відмовчувалася до самого виходу."],
    "secret:flies": ["{n} в мріях перелітав через усю країну. У бункері це звучало дивно.", "{n} в мріях перелітала через усю країну. У бункері це звучало дивно."],
    "phobia:claustro": ["{n} погано переносив замкнений простір: напади паніки траплялися щотижня.", "{n} погано переносила замкнений простір: напади паніки траплялися щотижня."],
    "phobia:dark": ["{n} боявся темряви, тож світло в коридорі не вимикали навіть уночі.", "{n} боялася темряви, тож світло в коридорі не вимикали навіть уночі."],
    "phobia:spider": ["У вентиляції завелися павуки. {n} цього не забуде ніколи.", "У вентиляції завелися павуки. {n} цього не забуде ніколи."],
    "phobia:germs": ["{n} мив руки щогодини й витрачав дорогоцінну воду.", "{n} мила руки щогодини й витрачала дорогоцінну воду."],
    "phobia:blood": ["Коли хтось порізався, {n} знепритомнів від вигляду крові.", "Коли хтось порізався, {n} знепритомніла від вигляду крові."],
    "health:asthma": ["{n} задихався від пилу, і за нього хвилювалися.", "{n} задихалася від пилу, і за неї хвилювалися."],
    "health:allergy": ["Від пилу й цвілі {n} весь час чхав і погано спав.", "Від пилу й цвілі {n} весь час чхала й погано спала."],
    "health:diab": ["{n} рахував кожну дозу інсуліну: запас танув на очах.", "{n} рахувала кожну дозу інсуліну: запас танув на очах."],
    "health:eyes": ["{n} розбив свої єдині окуляри й відтепер ледве бачив.", "{n} розбила свої єдині окуляри й відтепер ледве бачила."],
    "secret:alco": ["{n} знайшов спирт в аптечці й кілька днів не просихав.", "{n} знайшла спирт в аптечці й кілька днів не просихала."],
    "secret:pills": ["{n} доїв останні антидепресанти й надовго замкнувся в собі.", "{n} доїла останні антидепресанти й надовго замкнулася в собі."],
    "secret:thief": ["Із запасів зникала їжа. Згодом з'ясувалося, що це {n}.", "Із запасів зникала їжа. Згодом з'ясувалося, що це {n}."],
    "secret:fraud": ["Випадково з'ясувалося, що {n} колись сидів за шахрайство. Довіри поменшало.", "Випадково з'ясувалося, що {n} колись сиділа за шахрайство. Довіри поменшало."],
    "secret:tb": ["{n} кашляв дедалі сильніше й зрештою зізнався про туберкульоз.", "{n} кашляла дедалі сильніше й зрештою зізналася про туберкульоз."],
    "secret:nodegree": ["З'ясувалося, що {n} так і не отримав диплома. Дещо одразу стало зрозуміло.", "З'ясувалося, що {n} так і не отримала диплома. Дещо одразу стало зрозуміло."],
    "secret:pregnant": ["", "{n} була вагітна, і її берегли як могли."],
    "secret:antibio": ["Антибіотики, які {n} приніс у рюкзаку, стали справжнім скарбом.", "Антибіотики, які {n} принесла в рюкзаку, стали справжнім скарбом."],
    "hobby:guitar": ["Вечорами {n} грав на гітарі, і це рятувало від туги.", "Вечорами {n} грала на гітарі, і це рятувало від туги."],
    "hobby:cooking": ["{n} творив дива з консервів.", "{n} творила дива з консервів."],
    "hobby:paint": ["{n} розмальовував стіни бункера, і стало трохи затишніше.", "{n} розмальовувала стіни бункера, і стало трохи затишніше."],
    "hobby:games": ["{n} страшенно сумував за відеоіграми й розповідав про свої рекорди так, ніби вони ще щось важили.", "{n} страшенно сумувала за відеоіграми й розповідала про свої рекорди так, ніби вони ще щось важили."],
    "hobby:stamps": ["{n} годинами розповідав про марки. Витримати це було непросто.", "{n} годинами розповідала про марки. Витримати це було непросто."],
    "hobby:dance": ["{n} влаштовував танці в тісному коридорі.", "{n} влаштовувала танці в тісному коридорі."],
    "char:pedant": ["{n} склав графік чергувань, який дратував, але працював.", "{n} склала графік чергувань, який дратував, але працював."],
    "char:intro": ["{n} тримався осторонь і майже не говорив.", "{n} трималася осторонь і майже не говорила."],
    "char:selfish": ["{n} потай тримав власний запас їжі.", "{n} потай тримала власний запас їжі."],
    "char:bossy": ["{n} намагався всім командувати, і це страшенно бісило.", "{n} намагалася всім командувати, і це страшенно бісило."],
    "char:panic": ["Від кожного шуму за дверима {n} панікував.", "Від кожного шуму за дверима {n} панікувала."],
    "char:optim": ["{n} вперто вірив, що все буде добре, і цим тримав на плаву не лише себе.", "{n} вперто вірила, що все буде добре, і цим тримала на плаву не лише себе."],
  };
  // Риси, що важать після виходу
  function surfaceTraitLines(sc, live, r) {
    const out = [];
    for (const c of live) {
      const g = gi(c);
      if (c.secret === "seeds" && sc.afterNeeds.food) out.push(fill(["Комора з насінням, про яку знав {n}, урятувала першу посівну.", "Комора з насінням, про яку знала {n}, урятувала першу посівну."][g], c));
      if (c.secret === "pregnant") out.push(fill("Згодом {n} народила дитину — першу в новому світі.", c));
      if (c.secret === "flies") out.push(sc.afterNeeds.trans ? fill(["Ліцензія пілота знадобилася: {n} знайшов уцілілий гелікоптер і облетів околиці.", "Ліцензія пілота знадобилася: {n} знайшла уцілілий гелікоптер і облетіла околиці."][g], c) : fill(["Ліцензія пілота гелікоптера так і не знадобилася: літати не було на чому.", "Ліцензія пілота гелікоптера так і не знадобилася: літати не було на чому."][g], c));
      if (c.secret === "freq" && sc.afterNeeds.comm) out.push(fill(["Знання військових частот допомогло: {n} першим почув чужі голоси в ефірі.", "Знання військових частот допомогло: {n} першою почула чужі голоси в ефірі."][g], c));
      if (c.phobia === "agora") out.push(fill(["{n} так і не звик до відкритого неба й рідко виходив за межі табору.", "{n} так і не звикла до відкритого неба й рідко виходила за межі табору."][g], c));
      if (c.hobby === "stars" && sc.afterNeeds.wild) out.push(fill(["Без жодної навігації {n} знаходив дорогу по зорях.", "Без жодної навігації {n} знаходила дорогу по зорях."][g], c));
    }
    return shuffle(r, out).slice(0, 2);
  }
  const lc = lcFirst;
  const gi = (c) => (c.gender === "f" ? 1 : 0);
  const gv = (c, m, f) => (c.gender === "f" ? f : m);
  const fill = (t, c) => t.replace("{n}", c.name);
  // шаблон з {чоловіча|жіноча} формами та {n}
  const gx = (t, c) => t.replace(/\{([^{}|]*)\|([^{}|]*)\}/g, (_, m, f) => (c.gender === "f" ? f : m)).replace(/\{n\}/g, c.name);
  // Епізоди з речей у рюкзаку (марні й двосічні — для колориту)
  const BAG_EPISODES = {
    guitar1: "{n} щовечора {грав|грала} на гітарі з однією струною. На третій тиждень це вже називали концертом.",
    ficus: "{n} {поливав|поливала} фікус частіше, ніж {їв|їла} сам{|а}. Фікус почувався в бункері найкраще з усіх.",
    dumbbells: "{n} {притягнув|притягнула} в бункер гантелі по 16 кг і щоранку {качався|качалася} в коридорі. Навіщо — ніхто так і не зрозумів.",
    dress: "Одного вечора {n} вдягла весільну сукню — «просто щоб згадати». Того вечора танцювали до півночі.",
    laptop: "{n} щодня {відкривав|відкривала} ноутбук без зарядки й {дивився|дивилася} в чорний екран. Казав{|ла}, так спокійніше.",
    monopoly: "У «Монополію» без кубиків грали, кидаючи ґудзики — це {придумав|придумала} {n}. Сварилися, як справжні олігархи.",
    magnets: "{n} {розвісив|розвісила} магнітики з подорожей на металевих дверях. Бункер став трохи схожий на дім.",
    bags: "Пакет із пакетами, який {приніс|принесла} {n}, несподівано став найпотрібнішою річчю в побуті.",
    album: "{n} {показував|показувала} фото з дитинства й {розповідав|розповідала} історію кожного. Розчулювало до сліз.",
    powerbank: "{n} так і {носив|носила} розряджений повербанк у кишені. «Про всяк випадок».",
    vodka: "{n} {відкрив|відкрила} ящик горілки «тільки на свято». Свят у бункері стало підозріло багато.",
    cat: "Кіт, якого {приніс|принесла} {n}, спав по черзі на кожному ліжку і став улюбленцем бункера.",
    pistol: "{n} не {розлучався|розлучалася} з пістолетом навіть уві сні. Від цього було і спокійніше, і моторошніше.",
    cigs: "{n} {курив|курила} біля вентиляційної шахти й щоразу {клявся|клялася}, що це остання.",
    cash: "{n} щовечора {перераховував|перераховувала} готівку. Вона ставала дедалі безглуздішою.",
  };
  function joinNames(arr) {
    if (arr.length <= 1) return arr.join("");
    return arr.slice(0, -1).join(", ") + " і " + arr[arr.length - 1];
  }
  function profName(c) { return lc(profOf(c).name[gi(c)]); }
  // «Дарина (фармацевтка)» — у дужках лише професія; риси й таємниці розкриваються окремо, тут вони читалися б як довідка
  function whyParen(c, tag) {
    const p = profile(c);
    const src = (p.src[tag] || []).filter((q) => q.v > 0).sort((a, b) => b.v - a.v)[0];
    return src && src.key === "prof" ? " (" + profName(c) + ")" : "";
  }
  function whyText(c, tag) {
    const p = profile(c);
    const src = (p.src[tag] || []).filter((q) => q.v > 0).sort((a, b) => b.v - a.v)[0];
    if (!src) return "";
    if (src.key === "prof") return profName(c);
    if (c && tag === "__trait") return "";
    if (src.key === "bio") return "життєвий досвід";
    return lc(traitText(c, src.key));
  }

  function story(setup, R, chosen, best) {
    const needAct = (p) => (r() < 0.5 || !NEED_ALT[p]) ? NEED_ACT[p] : pick(r, NEED_ALT[p]);
    const sc = byId(SCENARIOS, setup.scenarioId);
    const C = (id) => setup.candidates.find((c) => c.id === id);
    const r = rng("story:" + setup.seed + chosen.join(""));
    const chapters = [];
    const deeds = {};
    chosen.forEach((id) => (deeds[id] = []));
    const inside = chosen.map(C);

    // Перший тиждень: відсіки з ускладненнями
    if (R.rooms.length) {
      const lines = R.rooms.map((rm) => {
        const o = byId(OBSTACLES, rm.obstacle);
        const card = byId(BUNKER_CARDS, rm.card);
        if (rm.cleared) {
          const who = rm.who.map(C);
          who.forEach((c) => deeds[c.id].push(gv(c, "відкрив", "відкрила") + " відсік «" + lc(card.t) + "»"));
          const tool = (rm.bagWho || []).map(C).map((c) => " Знадобилося те, що " + gv(c, "приніс ", "принесла ") + c.name + ": " + lc(byId(BAGS, c.bag).t) + ".").join("");
          (rm.bagWho || []).forEach((id) => { const c = C(id); deeds[id].push(gv(c, "приніс ", "принесла ") + lc(byId(BAGS, c.bag).t)); });
          return o.t + ". " + joinNames(who.map((c) => c.name)) + " " + o.done[who.length === 1 ? gi(who[0]) : 2] + ", і відсік «" + lc(card.t) + "» тепер ваш." + tool;
        }
        return o.t + ". " + o.fail + ", тож відсік «" + lc(card.t) + "» лишився недоступним. " + pick(r, ["Прикро, але жити можна.", "Шкода, але обійшлися без нього.", "Довелося жити без цього відсіку."]);
      });
      chapters.push({ when: "Перший тиждень", title: "Обживаємо бункер", outcome: R.rooms.every((x) => x.cleared) ? "ok" : "partial", lines });
    }

    // Епізоди з рис
    const eps = [];
    for (const c of shuffle(r, inside)) {
      const keys = shuffle(r, ["phobia", "secret", "health", "hobby", "char", "bag"]);
      for (const k of keys) {
        if (k === "bag") { if (BAG_EPISODES[c.bag]) { eps.push(gx(BAG_EPISODES[c.bag], c)); break; } continue; }
        if (TRAIT_EPISODES[k + ":" + c[k]]) { eps.push(gx(TRAIT_EPISODES[k + ":" + c[k]], c)); break; }
        const e = EPISODES[k + ":" + c[k]];
        if (e && e[gi(c)]) { eps.push(fill(e[gi(c)], c)); break; }
      }
    }
    // Будні йдуть одразу після першого тижня, до першої загрози: тоді ще всі живі
    const epChapter = eps.length ? { when: "Перші місяці", title: "Життя в тісноті", outcome: "info", lines: eps.slice(0, 3) } : null;
    if (epChapter) { epChapter.lines = epChapter.lines.map((l) => cx(l, inside.length)); chapters.push(epChapter); }

    const nIn = setup.threatsIn.length;
    let i = 0, prevStab = R.stabilityStart + R.stabNotes.reduce((s, n) => s + n.v, 0), aliveBefore = chosen.length;
    for (const s of R.steps) {
      const when = whenText(Math.max(1, Math.round((sc.months * (++i)) / (nIn + 1))), sc.months);
      const th = byId(sc.inside, s.id);
      const top = s.contribs.slice().sort((a, b) => b.v - a.v).slice(0, 3);
      const lines = [];
      const lone = th.social && aliveBefore === 1 ? (SOLO_SOCIAL[s.id] || SOLO_DEFAULT) : null; // на самоті сварка неможлива
      const SOLO_TITLE = { v1: "Кашель посеред вечері", z1: "Подряпина від зараженого", nt3: "Укус", t1: "Сильне запалення", g3: "Пил у легенях" };
      const duoSoc = th.social && aliveBefore === 2 ? (DUO_SOCIAL[s.id] || {}) : null; // удвох — це сварка між ними двома
      const title = lone ? lone.title : aliveBefore === 1 && SOLO_TITLE[s.id] ? SOLO_TITLE[s.id] : duoSoc && duoSoc.title ? duoSoc.title
        : duoSoc && s.t === "Сварка" ? "Сварка удвох" : duoSoc ? s.t.replace(/^Хтось /, "Один із них ") : s.t;
      if (lone) lines.push(lone.intro);
      else if (duoSoc) lines.push(duoSoc.intro || pick(r, DUO_FIGHT));
      else if (THREAT_INTRO[s.id] === "@food") lines.push(pick(r, ["Підрахунок запасів не тішив: до кінця не вистачить.", "Полиці в коморі порожніли швидше, ніж минали місяці.", "Банки в коморі вперше порахували — і замовкли.", "Пайки довелося переглядати вже вдруге."]));
      else if (THREAT_INTRO[s.id]) lines.push(THREAT_INTRO[s.id]);
      const vic = s.victim ? C(s.victim) : null;
      const loneVic = vic && aliveBefore === 1;
      if (vic) {
        lines.push(loneVic ? gv(vic, "Під нею опинився сам " + vic.name + ", і допомогти не було кому.", "Під нею опинилася сама " + vic.name + ", і допомогти не було кому.")
          : gv(vic, "Під нею опинився " + vic.name + ".", "Під нею опинилася " + vic.name + "."));
      }
      if (s.fewer) {
        const liveNow = inside.filter((x) => R.steps.slice(0, R.steps.indexOf(s)).every((y) => y.death !== x.id));
        const solo = liveNow.length === 1 ? liveNow[0] : null;
        lines.push(th.perHead
          ? (solo ? "Але їжу запасали на всю групу, а їсти тепер було кому одному. " + solo.name + gv(solo, " розтягнув", " розтягнула") + " запаси до самого виходу." : "Але їжу запасали на всю групу, а ротів поменшало. Запасів вистачило до виходу.")
          : "Їсти тепер було кому менше, тож навіть зіпсовані запаси давали більше шансів.");
      }
      const burden = s.mods.filter((m) => m.kind === "burden").map((m) => C(m.who));
      const confl = lone ? [] : s.mods.filter((m) => m.kind === "conflict" && !top.some((x) => x.id === m.who)).map((m) => C(m.who));
      if (burden.length) {
        // кілька варіантів, щоб одна й та сама фраза не стояла в кожному фіналі
        if (burden.length > 1) {
          const ns = joinNames(burden.map((c) => c.name));
          lines.push(pick(r, [ns + " самі потребували догляду, і це забирало сили.", ns + " самі ледве трималися: їм теж потрібна була допомога.", "Частину сил з'їдав догляд: " + ns + " самі були слабкі.", "Про " + ns + " теж треба було дбати, а рук і так бракувало."]));
        } else lines.push(gx(pick(r, ["{n} {сам потребував|сама потребувала} догляду, і це забирало сили.", "{n} і {сам ледве тримався|сама ледве трималася}: {йому|їй} теж потрібна була допомога.", "Частину сил з'їдав догляд: {n} {сам був слабким|сама була слабкою}.", "Хвороба брала своє: {n} більше {потребував|потребувала} допомоги, ніж {міг|могла} дати."]), burden[0]));
      }
      if (confl.length) {
        if (duoSoc && confl.length === 1) lines.push(gx(pick(r, ["{n} {і сам заводився|і сама заводилася} з пів слова.", "{n} {першим переходив|першою переходила} на крик.", "{n} {не вмів|не вміла} вчасно змовчати."]), confl[0]));
        else if (duoSoc) lines.push("Обоє не вміли вчасно змовчати.");
        else lines.push(joinNames(confl.map((c) => c.name)) + (confl.length > 1 ? " лише підливали" : gv(confl[0], " лише підливав", " лише підливала")) + " масла у вогонь.");
      }
      // хто що зробив — кожен своїм шляхом
      // групуємо тих, хто йшов одним шляхом
      const groups = [];
      for (const x of top) {
        const c = C(x.id);
        deeds[c.id].push(lc(title));
        let g = groups.find((q) => q.tag === x.tag);
        if (!g) groups.push((g = { tag: x.tag, people: [] }));
        g.people.push(c);
      }
      const duo = aliveBefore === 2;
      const verbFor = (g) => {
        const k = g.people.length === 1 ? gi(g.people[0]) : 2;
        if (duo && g.tag === "psy") return (th.lethal === "fight" ? PSY_DUO_FIGHT : PSY_DUO)[k];
        if (duo && th.social && g.tag === "sec") return (s.outcome === "ok" ? ["стримався й не дав сварці перейти в бійку", "стрималася й не дала сварці перейти в бійку", "стрималися й не дали сварці перейти в бійку"] : ["намагався стриматися", "намагалася стриматися", "намагалися стриматися"])[k];
        if (aliveBefore === 1 && (g.tag === "psy" || lone)) return PSY_SOLO[k];
        return th.ways[g.tag].v[k];
      };
      const soloSick = aliveBefore === 1 && th.lethal === "sick" && s.contribs.length;
      const acts = soloSick ? [gx("{n} {лікував|лікувала} себе {сам|сама}, як {умів|уміла}", C(s.contribs[0].id))] : loneVic ? (s.contribs.length ? [gv(vic, vic.name + " сам наклав джгут і перев'язав рану", vic.name + " сама наклала джгут і перев'язала рану")] : []) : groups.map((g) => joinNames(g.people.map((c) => c.name + whyParen(c, g.tag))) + " " + verbFor(g));
      const hadPrimary = top.some((x) => x.tag === s.prim);
      const cardB = s.bonus.filter((b) => !b.who);
      const itemB = s.bonus.filter((b) => b.who && b.item);
      const traitB = s.bonus.filter((b) => b.who && b.trait);
      itemB.forEach((b) => { const c = C(b.who); deeds[c.id].push(gv(c, "приніс ", "принесла ") + lc(byId(BAGS, b.item).t)); });
      const traitLine = (b) => { const it = traitsOf(C(b.who)).find((x) => x.id === b.trait); return it && it.use ? gx(it.use, C(b.who)) : ""; };
      const itemTxt = itemB.map((b) => { const it = byId(BAGS, b.item); const u = (it.useIds && it.useIds[s.id]) || it.use; return u ? gx(u, C(b.who)) : ""; }).concat(traitB.map(traitLine)).filter(Boolean).join(" ");
      const card = (cardB.length ? pick(r, [" Допомогло й обладнання бункера: ", " Знадобилось і те, що було в бункері: ", " Виручило й те, що в бункері: "]) + Array.from(new Set(cardB.map((b) => lc(b.text)))).join(", ") + "." : "") + (itemTxt ? " " + itemTxt : "");
      (s.gone || []).forEach((id) => { const it = byId(BAGS, C(id).bag); if (it.gone) lines.push(it.gone); });
      s.mods.filter((m) => m.kind === "bag").forEach((m) => { const it = byId(BAGS, m.item); if (it.hurt) lines.push(it.hurt); });
      s.mods.filter((m) => m.kind === "counter").forEach((m) => { const it = byId(BAGS, m.item); const t = typeof it.counterText === "object" ? it.counterText[m.card] : it.counterText; if (t) lines.push(gx(t, C(m.who))); });
      s.mods.filter((m) => m.kind === "trait").forEach((m) => { const it = traitsOf(C(m.who)).find((x) => x.id === m.trait); if (it && it.hurt) lines.push(gx(it.hurt, C(m.who))); });
      const badCards = Array.from(new Set(s.mods.filter((m) => m.kind === "card").map((m) => lc(m.text))));
      if (badCards.length) lines.push(pick(r, ["Не допомагало й те, що в бункері: ", "Сам бункер теж не допомагав: ", "А тут ще й бункер підводив: ", "Становище погіршувало й те, що в бункері: "]) + badCards.join(", ") + ".");
      if (th.perHead && s.fewer) {
        // усе вже сказано: запасів вистачило, бо їсти було кому менше
      } else if (s.outcome === "ok") {
        const okActs = duo && th.lethal === "fight" ? acts.map((a) => a.replace("намагався першим піти на поступку", "першим пішов на поступку").replace("намагалася першою піти на поступку", "першою пішла на поступку").replace("намагалися домовитися", "зуміли домовитися")) : acts;
        lines.push(okActs.length ? sentenceJoin(okActs) + "." + card : (cardB.length ? "Врятувало обладнання бункера." + card : card.trim()));
        if (duo && th.social) lines.push(pick(r, ["До бійки так і не дійшло.", "Обійшлося словами, без кулаків.", "Посварилися — і помирилися до вечері."]));
        lines.push(pick(r, ["Обійшлося.", "Цього разу пронесло.", "Бункер вистояв.", "[[Можна було видихнути й повернутися до буднів.//Видихнули — і повернулися до буднів.//Видихнули — і повернулися до буднів.]]", "[[Того вечора вперше за довгий час вдалося усміхнутися.//Того вечора вперше за довгий час сміялися.//Того вечора вперше за довгий час сміялися.]]", "Ще один день виграно.", "У журналі чергувань з'явився запис про маленьку перемогу."]));
      } else if (s.outcome === "partial") {
        lines.push(acts.length ? sentenceJoin(acts) + (hadPrimary || lone ? ", але сил забракло — вийшло ледве-ледве." : ", але вийшло ледве-ледве: " + needAct(s.prim) + ".") + card : (itemTxt ? itemTxt + " Але вийшло ледве-ледве: " + needAct(s.prim) + "." : (lone ? "Самотність тиснула, але якось вдавалося триматися." : "Довелося викручуватися самотужки: " + needAct(s.prim) + ".")));
        if (duo && th.social) lines.push(pick(r, ["Встигли зчепитися, але швидко охололи.", "Штовханина тривала секунди, але осад лишився.", "До кулаків майже дійшло, та обоє вчасно відступили."]));
        const soloC = aliveBefore === 1 ? inside.find((c) => R.steps.slice(0, R.steps.indexOf(s)).every((x) => x.death !== c.id)) : null;
        lines.push(soloC ? pick(r, [gv(soloC, "Самому впоратися з цим було дуже важко.", "Самій впоратися з цим було дуже важко."), gv(soloC, "Сам-один він ледве втримався.", "Сама-одна вона ледве втрималася.")])
          : pick(r, ["[[Впоратися вдалося насилу.//Впоралися насилу, обоє виснажені.//Впоралися насилу, всі виснажені.]]", "[[Вдалося вистояти, але сил майже не лишилося.//Вистояли, але сил майже не лишилося.//Вистояли, але сил майже не лишилося.]]", "Минуло, але ще довго ніхто не міг заснути спокійно.", "Цього разу обійшлося. Наступного може й не пощастити."]));
      } else {
        lines.push(acts.length ? sentenceJoin(acts) + (hadPrimary || lone ? ", але цього було замало." : ", але цього було замало: " + needAct(s.prim) + ".") : (lone ? "Самотність тиснула з кожним днем сильніше." : pick(r, ["Невідомо було, з якого боку підступитися: ", "Ніхто не знав, що робити: ", "Вирішити це було нікому: "]) + needAct(s.prim) + "."));
        if (duo && th.social) lines.push(pick(r, ["Бійка таки сталася.", "Дійшло до кулаків.", "Слова скінчилися — почалася бійка."]));
        if (s.death) {
          const d = C(s.death);
          const helped = top.some((x) => x.id === s.death);
          if (vic && d.id === vic.id && s.deathWhy === "injured") lines.push(gv(d, "Рана виявилася надто важкою: " + d.name + " так і не оговтався.", "Рана виявилася надто важкою: " + d.name + " так і не оговталася."));
          else if (s.deathWhy === "conflict" && helped) lines.push(fill(["{n} намагався, але сам же й зірвався: грюкнув дверима й пішов з бункера в нікуди. Назад він не повернувся.", "{n} намагалася, але сама ж і зірвалася: грюкнула дверима й пішла з бункера в нікуди. Назад вона не повернулася."][gi(d)], d));
          else if (DEATH_TEXT[s.deathWhy]) lines.push(fill(DEATH_TEXT[s.deathWhy][gi(d)], d));
          else {
            // ризикова риса без окремого тексту: «Гемофілія: кров погано згортається» — у цій біді це стало вироком
            const tid = (s.deathWhy || "").split(":")[2];
            const it = tid && traitsOf(d).find((x) => x.id === tid);
            lines.push(it ? d.name + ": " + lc(traitText(d, TRAIT_KEYS.find((k) => d[k] === tid))) + ". У цій біді це стало вироком." : gv(d, d.name + " цього не пережив.", d.name + " цього не пережила."));
          }
        }
        else if (lone) { const c = inside.find((x) => R.steps.slice(0, R.steps.indexOf(s)).every((y) => y.death !== x.id)); lines.push(gv(c, c.name + " довго не міг зібратися з силами, але вистояв.", c.name + " довго не могла зібратися з силами, але вистояла.")); }
        else if (vic) lines.push(gv(vic, vic.name + " вижив, але до самого виходу так і не став на ноги як слід.", vic.name + " вижила, але до самого виходу так і не стала на ноги як слід."));
        else lines.push(pick(r, FAIL_NO_DEATH[th.lethal] || FAIL_NO_DEATH.sick));
        if (s.death && th.lethal === "intruders" && s.aliveAfter >= 1) {
          const rest = inside.filter((c) => c.id !== s.death && R.steps.slice(0, R.steps.indexOf(s)).every((x) => x.death !== c.id));
          const hide = sc.hide || "поки чужі не пішли";
          lines.push(rest.length === 1 ? gx("{n} {встиг|встигла} забарикадуватися в дальньому відсіку й {перечекав|перечекала}, " + hide + ".", rest[0]) : "Решта встигли забарикадуватися в дальньому відсіку й перечекали, " + hide + ".");
        }
      }
      let state = null;
      if (s.death && s.aliveAfter === 0) state = "У бункері не лишилося нікого.";
      if (s.death && s.aliveAfter === 1) {
        const last = inside.find((c) => R.steps.slice(0, R.steps.indexOf(s) + 1).every((x) => x.death !== c.id));
        if (last) state = last.name + " " + gv(last, "лишився сам", "лишилася сама") + ".";
      }
      if (!state && s.stabAfter !== prevStab) {
        if (s.stabAfter <= 0) state = "Бункер більше не придатний для життя.";
        else if (s.stabAfter <= 2) state = "Бункер ледве тримається.";
        else if (s.stabAfter <= 4) state = "Сил дедалі менше.";
      }
      prevStab = s.stabAfter;
      aliveBefore = s.aliveAfter;
      chapters.push({ when, title, outcome: s.outcome, lines: lines.map((l) => cx(l, s.aliveBefore)), state });
    }

    // Епілог: вихід на поверхню, прив'язаний до брифінгу
    const liveBefore = inside.filter((c) => R.steps.every((s) => s.death !== c.id));
    let epilogue = null;
    if (R.verdict !== "dead" || (!R.collapsed && liveBefore.length)) {
      // Вихід на поверхню — коротко, як титри: світ, чим ви стали, чого бракувало, кінцівка (тест 11)
      const lines = [];
      lines.push("Минуло " + durText(sc.months) + ". " + pick(r, sc.exit || EXIT_OPEN[sc.id] || ["Двері відчинилися."]));
      const needs = Object.keys(sc.afterNeeds).sort((a, b) => sc.afterNeeds[b] - sc.afterNeeds[a]);
      const missed = needs.filter((k) => R.cover[k] < 0.5);
      const good = R.verdict === "colony" || R.verdict === "survived";
      const shown = new Set(sc.endNeed || []);
      if (good) {
        const top = needs.slice().sort((a, b) => R.cover[b] * sc.afterNeeds[b] - R.cover[a] * sc.afterNeeds[a])[0];
        // не повторюємо те, про що вже говорить кінцівка сценарію
        if (top && R.cover[top] >= 0.5 && ENDING_NEED[top] && !(sc.endNeed || []).includes(top)) { lines.push(ENDING_NEED[top]); shown.add(top); }
      }
      // один особистий штрих, якщо є: насіння, ліцензія пілота, зорі, радіоприймач
      const touches = [];
      for (const c of liveBefore) {
        const it = byId(BAGS, c.bag);
        const need = Object.keys(it && it.after || {}).find((k) => sc.afterNeeds[k]);
        if (it && it.surf && need && !shown.has(need)) { touches.push(gx(it.surf, c)); deeds[c.id].push(gv(c, "приніс ", "принесла ") + lc(it.t)); }
      }
      const TOUCH_NEED = [[/насінням/, "food"], [/пілота/, "trans"], [/частот/, "comm"], [/зорях/, "wild"]];
      surfaceTraitLines(sc, liveBefore, r).forEach((l) => { const m = TOUCH_NEED.find(([re]) => re.test(l)); if (!m || !shown.has(m[1])) touches.push(l); });
      if (touches.length) lines.push(pick(r, touches));
      if (missed.length && R.verdict !== "colony") lines.push(ENDING_MISS[missed[0]] || SURF_MISS[missed[0]]);
      const finalLive = liveBefore;
      const reach = (R.cover.comm || 0) >= 0.5 || (R.cover.trans || 0) >= 0.5;
      lines.push(finalLive.length === 1 ? gx(reach ? SOLO_REACH : (SOLO_END[R.verdict] || SOLO_END.barely), finalLive[0]) : sc.ending[R.verdict]);
      epilogue = { lines: lines.map((l) => cx(l, liveBefore.length)) };
    }

    // Чи правильний вибір — і чому
    let choice;
    // Той самий вердикт і стільки ж живих — це теж найкращий вибір: різниця в силах бункера надто дрібна, щоб звати її помилкою
    const BRq = best ? resolve(setup, best.ids) : null;
    const sameTop = best && BRq.verdict === R.verdict && BRq.survivors.length === R.survivors.length;
    if (best && !sameTop && best.ids.slice().sort().join() !== chosen.slice().sort().join() && best.value > R.value + 0.01) {
      const missedPeople = best.ids.filter((id) => !chosen.includes(id)).map(C);
      const extra = chosen.filter((id) => !best.ids.includes(id)).map(C);
      const BR = resolve(setup, best.ids);
      const rank = { ok: 2, partial: 1, fail: 0 };
      const byHelper = new Map();
      for (const bs of BR.steps) {
        const mine = R.steps.find((x) => x.id === bs.id);
        const helper = missedPeople.find((m) => bs.contribs.some((c) => c.id === m.id));
        if (!helper) continue;
        const better = !mine || rank[bs.outcome] > rank[mine.outcome] || (mine.death && !bs.death);
        if (!better) continue;
        const e = byHelper.get(helper) || { threats: [], unseen: [], saved: false, clean: true };
        // загрози, до яких ваша група не дожила, називаємо окремо — ви їх не бачили
        if (!mine) { e.unseen.push("«" + lc(bs.t) + "»"); byHelper.set(helper, e); continue; }
        e.threats.push("«" + lc(bs.t) + "»");
        if (mine && mine.death && !bs.death) e.saved = true;
        if (bs.outcome !== "ok") e.clean = false;
        byHelper.set(helper, e);
      }
      const why = [];
      for (const [h, e] of byHelper) {
        let t = "";
        if (e.threats.length) {
          const many = e.threats.length > 1;
          t = withName(h) + " " + joinNames(e.threats) + (many ? (e.clean ? " минули б без біди" : " минули б легше") : (e.clean ? " минуло б без біди" : " минуло б легше")) + (e.saved ? ", і ніхто б не загинув" : "");
        }
        if (e.unseen.length) {
          const u = "до " + (e.unseen.length > 1 ? "загроз " : "загрози ") + joinNames(e.unseen) + " ваша група не дожила, а " + withName(h) + " пережила б і " + (e.unseen.length > 1 ? "їх" : "її");
          t = t ? t + "; " + u : u;
        }
        why.push(t);
      }
      const surfGain = BR.surf - R.surf;
      const surfHelper = missedPeople.find((m) => Object.keys(sc.afterNeeds).some((k) => (profile(m).tags[k] || 0) >= 2));
      if (!why.length && surfHelper && surfGain > 0.1) why.push(withName(surfHelper) + " на поверхні було б значно легше");
      if (!why.length) why.push(withName(missedPeople[0]) + " група загалом вийшла б міцнішою");
      const twist = extra.map((c) => {
        const sec = byId(SECRETS, c.secret);
        if (polarity(sec) !== "minus") return null;
        // чи таємниця справді далася взнаки в цій партії
        const fx = sec.fx || {};
        const hit = R.steps.some((st) => st.mods.some((m) => m.who === c.id && ((m.kind === "trait" && m.trait === sec.id) || (m.kind === "conflict" && fx.conflict) || (m.kind === "burden" && fx.burden))) || (st.death === c.id && (st.deathWhy === "conflict" || String(st.deathWhy).includes(sec.id))));
        const what = lc(traitText(c, "secret"));
        return hit ? c.name + " " + gv(c, "мав", "мала") + " неприємну таємницю: " + what + ", — і це вам дорого коштувало."
          : c.name + " " + gv(c, "мав", "мала") + " неприємну таємницю: " + what + ". Цього разу вам пощастило: вона так і не далася взнаки.";
      }).filter(Boolean)[0];
      const lost = R.survivors.length < BRq.survivors.length;
      let text = "Краще бункер вижив би з такими людьми: " + joinNames(best.ids.map((id) => C(id).name)) + ". "
        + (best.verdict === R.verdict ? "З ними теж «" + VERDICTS[best.verdict].t + "», але " + (lost ? "без втрат." : "легше.") : "З ними — «" + VERDICTS[best.verdict].t + "».")
        + (best.verdict !== "colony" ? " Колонію в цій партії не збудувала б жодна пара." : "");
      text += " Ключова помилка: за дверима " + (missedPeople.length > 1 ? "лишилися " : gv(missedPeople[0], "лишився ", "лишилася ")) + joinNames(missedPeople.map((c) => c.name + " (" + profName(c) + ")")) + ".";
      text += " " + capitalize(why.join(". ")) + ".";
      if (twist) text += " А " + twist;
      choice = { right: false, text };
    } else {
      choice = { right: true, text: R.verdict === "colony" ? "Ваш вибір був найкращим із можливих. Краще з цими людьми вийти не могло."
        : "Ви обрали найкращий склад. Це був максимум для цієї партії: колонію не збудувала б жодна пара." };
    }

    // Підсумок у 2–3 речення
    const alive = inside.filter((c) => R.survivors.includes(c.id));
    const dead = inside.filter((c) => !R.survivors.includes(c.id));
    const sum = [];
    const allWord = inside.length === 2 ? "Обоє" : "Усі " + inside.length;
    if (R.verdict === "dead") sum.push(R.collapsed ? "Бункер не протримався й " + durText(sc.months) + ": ніхто не вийшов на поверхню." : "Ніхто не дожив до кінця.");
    else if (alive.length === inside.length) sum.push(R.verdict === "colony" ? allWord + " вижили й заклали нове поселення." : allWord + " вижили, хоч і дорогою ціною.");
    else if (alive.length === 2) sum.push(alive[0].name + " і " + alive[1].name + " вижили, " + dead[0].name + " — ні.");
    else sum.push(gv(alive[0], "Вижив лише ", "Вижила лише ") + alive[0].name + ".");
    const hero = inside.slice().sort((a, b) => deeds[b.id].length - deeds[a.id].length)[0];
    if (hero && deeds[hero.id].length >= 2) sum.push("Найбільше для групи " + gv(hero, "зробив ", "зробила ") + hero.name + " (" + profName(hero) + ").");
    sum.push(choice.right ? "Кращого вибору у вас не було." : "Був кращий вибір.");

    const helped = chosen.map((id) => ({ id, name: C(id).name, deeds: deeds[id] }));
    return { chapters, epilogue, choice, helped, summary: sum.join(" ") };
  }
  function capitalize(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  // Орудний відмінок імені для «з ким»: прості правила для наших імен
  function nameIns(c) {
    const n = c.name;
    if (n === "Любов") return "Любов'ю";
    if (n === "Федір") return "Федором";
    if (n === "Ілля") return "Іллею";
    if (c.gender === "f") { if (/[аеєиіїоуюя]я$/.test(n)) return n.slice(0, -1) + "єю"; if (/я$/.test(n)) return n.slice(0, -1) + "ею"; if (/а$/.test(n)) return n.slice(0, -1) + "ою"; return n; }
    if (n === "Ігор") return "Ігорем";
    if (/ь$/.test(n)) return n.slice(0, -1) + "ем";
    if (/ій$/.test(n)) return n.slice(0, -2) + "ієм";
    if (/о$/.test(n)) return n.slice(0, -1) + "ом";
    if (/а$/.test(n)) return n.slice(0, -1) + "ою";
    if (/[жчшщ]$/.test(n)) return n + "ем";
    return n + "ом";
  }
  // «з Тарасом», «зі Степаном», «із Зоряною»
  function withName(c) {
    const n = c.name, ins = nameIns(c);
    if (/^[СЗШЖЩсзшжщ]/.test(n)) return (/^.[аеєиіїоуюя]/i.test(n) ? "із " : "зі ") + ins;
    return "з " + ins;
  }
  // Тривалість словами: «рік», «півтора року», «три роки»
  function durText(months) {
    const map = { 6: "пів року", 12: "рік", 18: "півтора року", 24: "два роки", 30: "два з половиною роки", 36: "три роки", 48: "чотири роки", 60: "п'ять років" };
    return map[months] || months + " міс.";
  }
  // Коли сталася подія: «На 7-му місяці» або «Наприкінці другого року»
  const ORD_GEN = ["першого", "другого", "третього", "четвертого", "п'ятого"];
  function whenText(m, total) {
    if (total <= 12) return "На " + m + "-му місяці";
    const y = Math.floor((m - 1) / 12), part = (m - 1) % 12;
    return (part < 4 ? "На початку " : part < 8 ? "У середині " : "Наприкінці ") + ORD_GEN[Math.min(y, 4)] + " року";
  }
  // Чого забракло — назвою вміння, а не професії
  // кілька формулювань для «чого забракло», щоб не повторювалось з партії в партію
  const NEED_ALT = {
    med: ["поруч не було нікого з медичною освітою"], tech: ["ніхто не розумівся на техніці"], food: ["ніхто не вмів розтягувати запаси"], sec: ["бракувало міцних рук"],
    psy: ["нікому було розрядити обстановку", "бракувало когось, хто вміє говорити з людьми"], sci: ["не вистачило наукових знань"], build: ["ніхто не вмів будувати"],
    wild: ["бракувало досвіду виживання"], comm: ["ніхто не тямив у радіо"], trans: ["ніхто не вмів кермувати"],
  };
  const NEED_ACT = {
    med: "забракло медичних знань", tech: "забракло вміння з технікою", food: "забракло вміння поводитися з їжею", sec: "забракло сили",
    psy: "забракло вміння погасити напругу", sci: "забракло наукових знань", build: "забракло вміння будувати й укріплювати",
    wild: "забракло навичок виживання", comm: "забракло знань про радіо й зв'язок", trans: "забракло вміння кермувати",
  };
  function needC(tag) { const t = NEED_TEXT[tag]; return t.includes(", ") ? t + "," : t; }
  function sentenceJoin(acts) {
    if (acts.length <= 1) return acts.join("");
    return acts.slice(0, -1).join(", ") + ", а " + acts[acts.length - 1];
  }

  function bestTeam(setup) {
    const ids = setup.candidates.map((c) => c.id);
    let best = null;
    const teams = [];
    (function go(start, cur) {
      if (cur.length === CAPACITY) return teams.push(cur.slice());
      for (let i = start; i < ids.length; i++) { cur.push(ids[i]); go(i + 1, cur); cur.pop(); }
    })(0, []);
    for (const team of teams) {
      const R = resolve(setup, team);
      if (!best || R.value > best.value) best = { ids: team, value: R.value, verdict: R.verdict };
    }
    return best;
  }

  // ---------- Перебіг партії з дій гравців (без ведучого) ----------
  // game: {seed}; players: [{pid, name, joinedAt, acts:{intro, r1:[], x1, r2:[], x2}}]
  // Брифінг → (раунд розкриття → вигнання) × ROUNDS → фінал. Лишаються CAPACITY.
  const REVEALS_PER_ROUND = 2; // для сумісності; реальна кількість — PLAYER_REVEALS
  const revealsFor = (round) => PLAYER_REVEALS[round - 1];
  function derive(game, playerDocs) {
    const players = playerDocs.slice().sort((a, b) => (a.joinedAt - b.joinedAt) || (a.pid < b.pid ? -1 : 1)).slice(0, 2);
    if (players.length < 2) return { phase: "lobby", players };
    const setup = setupGame(game.seed, players.map((p) => ({ pid: p.pid, name: p.name })), game.scenario, undefined, game.avoid);
    const acts = players.map((p) => p.acts || {});
    const revealed = {};
    setup.candidates.forEach((c) => (revealed[c.id] = OPEN_KEYS.slice()));
    const expelled = [];
    const inGame = (c) => !expelled.includes(c.id);
    const roundDone = (i, round) => {
      if (!inGame(setup.candidates[i])) return true; // вигнаний персонаж більше не розкривається
      const a = acts[i]["r" + round];
      return Array.isArray(a) && a.length === revealsFor(round);
    };
    const applyRound = (round) => {
      setup.candidates.forEach((c, idx) => {
        if (!inGame(c)) return;
        let ks;
        if (c.isPlayer) ks = (acts[idx]["r" + round] || []).filter((k) => HIDDEN_KEYS.includes(k) && !revealed[c.id].includes(k)).slice(0, revealsFor(round));
        else { const from = NPC_REVEALS.slice(0, round - 1).reduce((x, y) => x + y, 0); ks = setup.npcOrder[c.id].slice(from, from + NPC_REVEALS[round - 1]); }
        revealed[c.id] = revealed[c.id].concat(ks);
      });
    };
    const vote = (key) => {
      const v = acts.map((a) => a[key] || null);
      const valid = (id) => id && setup.candidates.some((c) => c.id === id) && !expelled.includes(id);
      return { votes: v, agreed: valid(v[0]) && v[0] === v[1] ? v[0] : null };
    };
    const base = { players, setup, revealed, expelled, rounds: ROUNDS };
    if (!acts.every((a) => a.intro)) return { ...base, phase: "intro" };
    for (let round = 1; round <= ROUNDS; round++) {
      if (![0, 1].every((i) => roundDone(i, round))) return { ...base, phase: "r" + round, round, reveals: revealsFor(round) };
      applyRound(round);
      const vt = vote("x" + round);
      if (!vt.agreed) return { ...base, phase: "x" + round, round, votes: vt.votes, last: round === ROUNDS };
      expelled.push(vt.agreed);
    }
    const chosen = setup.candidates.filter(inGame).map((c) => c.id);
    const result = resolve(setup, chosen);
    const best = bestTeam(setup);
    return { ...base, phase: "final", chosen, result, best, story: story(setup, result, chosen, best) };
  }

  // ================= Гра вчотирьох: кожен за себе =================
  // 4 гравці, без незнайомців, 2 місця, 2 раунди. Розкриття 3 + 3.
  // Таємне одночасне голосування; за себе не можна; вигнаний не голосує.
  // Нічия → переголосування між рівними → знову нічия: вирішує вигнаний (якщо є), інакше жереб.
  // Перемога: в бункері й вижив, а бункер — «Вижили» або «Нова колонія». Почесна згадка: вигнаний із найкращої пари.
  const VS_PLAYERS = 4, VS_REVEALS = [3, 3];
  function derive4(game, playerDocs) {
    const players = playerDocs.slice().sort((a, b) => (a.joinedAt - b.joinedAt) || (a.pid < b.pid ? -1 : 1)).slice(0, VS_PLAYERS);
    if (players.length < VS_PLAYERS) return { phase: "lobby", players, need: VS_PLAYERS, versus: true };
    const setup = setupGame(game.seed, players.map((p) => ({ pid: p.pid, name: p.name })), game.scenario, VS_PLAYERS, game.avoid);
    const acts = players.map((p) => p.acts || {});
    const ids = setup.candidates.map((c) => c.id);
    const revealed = {};
    setup.candidates.forEach((c) => (revealed[c.id] = OPEN_KEYS.slice()));
    const expelled = [], history = [];
    const rounds = VS_PLAYERS - CAPACITY;
    const alive = () => [0, 1, 2, 3].filter((i) => !expelled.includes(ids[i]));
    const base = { versus: true, players, setup, revealed, expelled, history, rounds };
    if (!acts.every((a) => a.intro)) return { ...base, phase: "intro" };
    // підрахунок голосів: лише живі виборці, лише за дозволених, не за себе
    const tally = (key, allowed) => {
      const voters = alive();
      const votes = {};
      for (const i of voters) {
        const t = acts[i][key];
        if (t && allowed.includes(t) && t !== ids[i]) votes[i] = t;
      }
      return { voters, votes, done: voters.every((i) => votes[i]) };
    };
    const top = (votes) => {
      const cnt = {};
      Object.values(votes).forEach((t) => (cnt[t] = (cnt[t] || 0) + 1));
      const max = Math.max(...Object.values(cnt));
      return Object.keys(cnt).filter((t) => cnt[t] === max);
    };
    for (let round = 1; round <= rounds; round++) {
      const N = VS_REVEALS[round - 1];
      // розкриття
      const need = alive().filter((i) => !(Array.isArray(acts[i]["r" + round]) && acts[i]["r" + round].length === N));
      if (need.length) return { ...base, phase: "r" + round, round, reveals: N, waiting: need };
      alive().forEach((i) => {
        const c = setup.candidates[i];
        const ks = acts[i]["r" + round].filter((k) => HIDDEN_KEYS.includes(k) && !revealed[c.id].includes(k)).slice(0, N);
        revealed[c.id] = revealed[c.id].concat(ks);
      });
      // голосування
      const left = ids.filter((id) => !expelled.includes(id));
      const v1 = tally("v" + round, left);
      if (!v1.done) return { ...base, phase: "v" + round, round, allowed: left, votes: v1.votes, voters: v1.voters };
      let tied = top(v1.votes), out = null, how = "vote", v2 = null, dead = null;
      if (tied.length > 1) {
        // нічия → «раунд правди»: кожен живий відкриває ще одну рису, і переголосовують усі (без жеребу)
        const tk = "t" + round;
        const needT = alive().filter((i) => {
          const c = setup.candidates[i];
          const hiddenLeft = HIDDEN_KEYS.some((k) => !revealed[c.id].includes(k));
          return hiddenLeft && !(Array.isArray(acts[i][tk]) && acts[i][tk].length === 1);
        });
        if (needT.length) return { ...base, phase: tk, round, reveals: 1, waiting: needT, tied, first: v1.votes };
        alive().forEach((i) => {
          const c = setup.candidates[i];
          const ks = (acts[i][tk] || []).filter((k) => HIDDEN_KEYS.includes(k) && !revealed[c.id].includes(k)).slice(0, 1);
          revealed[c.id] = revealed[c.id].concat(ks);
        });
        // переголосування серед усіх; у 1-му раунді — доки не домовляться, у 2-му — далі вирішує вигнаний
        for (let k = 1; ; k++) {
          const key = "w" + round + (k > 1 ? "_" + k : "");
          v2 = tally(key, left);
          if (!v2.done) return { ...base, phase: "w" + round, voteKey: key, attempt: k, round, allowed: left, votes: v2.votes, voters: v2.voters, first: v1.votes, tied };
          const t2 = top(v2.votes);
          if (t2.length === 1) { out = t2[0]; how = "truth"; break; }
          tied = t2;
          if (expelled.length) {
            const di = ids.indexOf(expelled[0]);
            const d = acts[di]["d" + round];
            if (!(d && t2.includes(d))) return { ...base, phase: "d" + round, round, allowed: t2, decider: di, first: v2.votes };
            out = d; how = "dead"; dead = di; break;
          }
        }
      } else out = tied[0];
      expelled.push(out);
      // коли саме з'явився вирішальний голос — щоб усі телефони показали результат одночасно
      let at = 0;
      const re = new RegExp("^[vwd]" + round + "(_\\d+)?@$");
      for (const a of acts) for (const k in a) if (re.test(k)) at = Math.max(at, a[k] || 0);
      history.push({ round, out, how, votes: v1.votes, revotes: v2 ? v2.votes : null, tied: tied.length > 1 ? tied : null, decider: dead, at });
    }
    const chosen = ids.filter((id) => !expelled.includes(id));
    const result = resolve(setup, chosen);
    const best = bestTeam(setup);
    const good = result.verdict === "colony" || result.verdict === "survived";
    const st = story(setup, result, chosen, best);
    // почесна згадка — лише якщо вибір справді гірший за найкращий (рівноцінних пар буває кілька)
    const worse = !(st.choice && st.choice.right);
    const outcome = setup.candidates.map((c) => {
      const inside = chosen.includes(c.id);
      const lived = inside && result.survivors.includes(c.id) && result.verdict !== "dead";
      return { id: c.id, inside, lived, win: inside && lived && good, honor: worse && !inside && best.ids.includes(c.id) };
    });
    return { ...base, phase: "final", chosen, result, best, outcome, story: st };
  }

  const API = {
    TAGS, TAG_HINT, PROFESSIONS, HEALTH, HOBBIES, CHARS, PHOBIAS, SECRETS, BAGS, FACTS, TRAIT_KEYS, BUNKER_CARDS, SCENARIOS, OBSTACLES,
    OPEN_KEYS, HIDDEN_KEYS, KEY_LABEL, polarity, CAPACITY, ROUNDS, PLAYER_REVEALS, REVEALS_PER_ROUND, VERDICTS, START_STABILITY,
    rng, setupGame, pickScenario, derive4, VS_PLAYERS, VS_REVEALS, durText, BUNKER_TYPES, resolve, derive, TAG_IMP, story, bestTeam, profile, traitText, traitFx, fxChips, expText, scenarioNeeds, byId, profOf,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else root.BunkerEngine = API;
})(typeof window !== "undefined" ? window : globalThis);
