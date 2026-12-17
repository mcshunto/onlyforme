/* Sveiki! — логика приложения (без сборки и зависимостей) */
(function () {
  'use strict';

  const DATA = window.APP_DATA;
  const STORAGE_KEY = 'sveiki-latvian-v1';
  const DAILY_GOAL = 100;
  const DAILY_NEW_LESSON_LIMIT = 4;
  // Обзор исследований о консолидации памяти во сне (Walker & Stickgold, Neuron).
  const SLEEP_RESEARCH_URL = 'https://pubmed.ncbi.nlm.nih.gov/15450165/';
  const CORRECT_XP = 10;
  const LESSON_XP_BONUS = 50;
  const REVIEW_XP = 5;
  // Интервалы повторения по «коробкам»: чем выше коробка, тем длиннее пауза.
  const REVIEW_BOX_INTERVALS_DAYS = [1, 3, 7, 16, 35];
  // «Не знаю» не зацикливает текущую сессию: карточка вернётся позже.
  const REVIEW_AGAIN_INTERVAL_MS = 10 * 60 * 1000;
  // Магазин бонусов за XP.
  const BONUS_SHOP = {
    freeze: { price: 500, title: 'Заморозка дня' },
    hint: { price: 200, title: 'Жетон подсказки без штрафа' },
    extra: { price: 300, title: '+1 урок к дневному лимиту' }
  };
  const LATVIAN_ALPHABET = 'aābcčdeēfgģhiījkķlļmnņoprsštuūvzž';
  // Буквы, которые А. Паэглэ выделяет как смыслоразличительные:
  // долгие гласные (ā, ē, ī, ū) и смягчённые согласные (ģ, ķ, ļ, ņ).
  const LONG_VOWELS = 'āēīūĀĒĪŪ';
  const LV_HIGHLIGHT_RE = /[āēīūĀĒĪŪģķļņĢĶĻŅ]/g;
  const COMBO_MILESTONES = [3, 5, 10];
  const WEEKLY_TEST_SIZE = 15;
  const WEEKLY_TEST_INTERVAL_DAYS = 7;
  // 15 заданий недельного теста: 4 аудирования, 3 перевода LV → RU,
  // 5 активных переводов RU → LV и 3 задания на контекст/грамматику.
  // В сумме 8 свежих и 7 ранних тем — баланс 50/50 с учётом нечётного числа.
  const WEEKLY_SKILL_PLAN = [
    { key: 'listening', recent: 2, old: 2 },
    { key: 'lv-ru', recent: 2, old: 1 },
    { key: 'ru-lv', recent: 3, old: 2 },
    { key: 'context', recent: 1, old: 2 }
  ];
  const WEEKLY_SKILL_LABELS = {
    listening: 'Аудирование',
    'lv-ru': 'Перевод LV → RU',
    'ru-lv': 'Активный перевод RU → LV',
    context: 'Контекст и грамматика'
  };
  const CUSTOM_ENTRY_PREFIX = 'custom|';
  // Реальный уровень: крупные ступени A0 → A1 → A2 по 100-балльной шкале.
  const REAL_LEVEL_STEPS = [
    { key: 'A0', min: 0 },
    { key: 'A1', min: 50 },
    { key: 'A2', min: 85 }
  ];
  const TRANSCRIPTION_SEQUENCES = [
    ['dž', 'дж'], ['dz', 'дз'], ['ie', 'ие'], ['uo', 'уо'],
    ['ai', 'ай'], ['ei', 'ей'], ['au', 'ау']
  ];
  const TRANSCRIPTION_LETTERS = {
    a: 'а', ā: 'аа', b: 'б', c: 'ц', č: 'ч', d: 'д', e: 'е', ē: 'ее',
    f: 'ф', g: 'г', ģ: 'гь', h: 'х', i: 'и', ī: 'ии', j: 'й', k: 'к',
    ķ: 'кь', l: 'л', ļ: 'ль', m: 'м', n: 'н', ņ: 'нь', o: 'о', p: 'п',
    r: 'р', s: 'с', š: 'ш', t: 'т', u: 'у', ū: 'уу', v: 'в', z: 'з', ž: 'ж'
  };
  const LATVIAN_WORD_RE = /[a-zA-ZāčēģīķļņšūžĀČĒĢĪĶĻŅŠŪŽ]+/g;
  const NAV_ITEMS = [
    { hash: '#/lessons', label: 'Уроки', icon: 'lessons' },
    { hash: '#/review', label: 'Повторение', icon: 'review' },
    { hash: '#/phrasebook', label: 'Разговорник', icon: 'phrasebook' },
    { hash: '#/dictionary', label: 'Словарь', icon: 'dictionary' },
    { hash: '#/alphabet', label: 'Алфавит', icon: 'alphabet' },
    { hash: '#/grammar', label: 'Грамматика', icon: 'grammar' }
  ];

  function uiIcon(name) {
    const paths = {
      lessons: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
      review: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>',
      phrasebook: '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z"/>',
      dictionary: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
      alphabet: '<path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/>',
      grammar: '<path d="M4 6h16"/><path d="M4 12h10"/><path d="M4 18h7"/>',
      volume: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a9 9 0 0 1 0 14"/>',
      volumeOff: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/>',
      bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',
      bellOff: '<path d="M13.7 21h-3.4"/><path d="M18 8a6 6 0 0 0-9.3-5"/><path d="M6 8c0 7-3 7-3 9h13"/><line x1="2" y1="2" x2="22" y2="22"/>',
      moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z"/>',
      sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.9 4.9 1.4 1.4"/><path d="m17.7 17.7 1.4 1.4"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m4.9 19.1 1.4-1.4"/><path d="m17.7 6.3 1.4-1.4"/>'
      ,
      bolt: '<path d="M13 2 3 14h7l-1 8 10-12h-7l1-8z"/>',
      book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
      cap: '<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5"/>',
      target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
      megaphone: '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
      snowflake: '<path d="M2 12h20"/><path d="M12 2v20"/><path d="m20 16-4-4 4-4"/><path d="m4 8 4 4-4 4"/><path d="m16 4-4 4-4-4"/><path d="m8 20 4-4 4 4"/>',
      ticket: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/>',
      plusCircle: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8"/><path d="M8 12h8"/>',
      close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
      hint: '<path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2z"/>',
      headphones: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><path d="M4 14h3v6H5a1 1 0 0 1-1-1z"/><path d="M20 14h-3v6h2a1 1 0 0 0 1-1z"/>',
      sparkles: '<path d="m12 3 1.6 4.8L18 9.5l-4.4 1.7L12 16l-1.6-4.8L6 9.5l4.4-1.7z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/><path d="m5 3 .6 1.7L7.3 5.3l-1.7.6L5 7.6l-.6-1.7L2.7 5.3l1.7-.6z"/>',
      heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.7-7.5 1.1-1.1a5.5 5.5 0 0 0 0-7.8z"/>',
      coffee: '<path d="M17 8h1a4 4 0 0 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4z"/><path d="M6 2v2"/><path d="M10 2v2"/><path d="M14 2v2"/>',
      cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.4 11.2a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 2-1.6L21 7H6"/>',
      bus: '<rect x="4" y="3" width="16" height="14" rx="2"/><path d="M4 11h16"/><circle cx="8" cy="17" r="2"/><circle cx="16" cy="17" r="2"/><path d="M8 21h8"/>',
      user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
      help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4 2c-.9.6-1.5 1.1-1.5 2"/><path d="M12 17h.01"/>',
      arrowRight: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
      eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
      shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
      check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>'
    };
    return '<svg class="ui-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (paths[name] || '') + '</svg>';
  }

  // Некоторые данные уроков хранят эмодзи. Молнию, книгу и рупор
  // показываем монохромными SVG-иконками в стиле остального интерфейса.
  const DECOR_EMOJI_ICONS = {
    '⚡': 'bolt',
    '📢': 'megaphone',
    '📖': 'book',
    '📘': 'book',
    '📚': 'book'
  };

  function decorEmojiHtml(value, fallbackIcon) {
    const raw = String(value == null ? '' : value).trim();
    const key = raw.replace(/\uFE0F/g, '');
    if (DECOR_EMOJI_ICONS[key]) return uiIcon(DECOR_EMOJI_ICONS[key]);
    if (!raw && fallbackIcon) return uiIcon(fallbackIcon);
    return esc(raw);
  }
  const LEVELS = ['A0', 'A1', 'A2'];
  const CATEGORY_RULES = [
    [/аэропорт/i, 'Аэропорт'],
    [/отель/i, 'Отель'],
    [/транспорт/i, 'Транспорт'],
    [/кафе|ресторан|еда|напит/i, 'Кафе'],
    [/покупк|магазин/i, 'Магазины'],
    [/здоров|помощ/i, 'Здоровье'],
    [/достопримечат|экскурс/i, 'Достопримечательности'],
    [/город|направлен/i, 'Город'],
    [/погода/i, 'Погода'],
    [/прошл|план|вежлив|ситуац/i, 'Ситуации'],
    [/врем/i, 'Время']
  ];
  // По умолчанию показываем все уроки, а не отдельный уровень.
  let levelFilter = 'all';

  function normalizeLevel(value) {
    const level = String(value == null ? '' : value).trim().toUpperCase();
    return LEVELS.indexOf(level) !== -1 ? level : 'A0';
  }

  function normalizeTheme(value) {
    return value === 'dark' ? 'dark' : 'light';
  }

  function updateThemeToggle(theme) {
    const btn = document.getElementById('themeToggle');
    if (!btn) return;
    const dark = normalizeTheme(theme) === 'dark';
    btn.innerHTML = uiIcon(dark ? 'sun' : 'moon');
    const label = dark ? 'Включить светлую тему' : 'Включить тёмную тему';
    btn.title = label;
    btn.setAttribute('aria-label', label);
    btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
  }

  function applyTheme(theme) {
    const next = normalizeTheme(theme);
    document.documentElement.setAttribute('data-theme', next);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', next === 'dark' ? '#13161c' : '#A6192E');
    updateThemeToggle(next);
  }

  function normalizeCategory(value) {
    return value != null && String(value).trim() ? String(value).trim() : '';
  }

  function inferCategory(unit) {
    const explicit = normalizeCategory(unit.category);
    if (explicit) return explicit;
    const title = String(unit.title || '');
    for (let i = 0; i < CATEGORY_RULES.length; i++) {
      if (CATEGORY_RULES[i][0].test(title)) return CATEGORY_RULES[i][1];
    }
    return 'База';
  }

  function pickFirstString(object, keys) {
    for (let i = 0; i < keys.length; i++) {
      const value = object[keys[i]];
      if (typeof value === 'string' && value.trim()) return value.trim();
    }
    return '';
  }

  function normalizeWordLike(raw) {
    if (raw == null) return null;
    if (typeof raw === 'string') return { lv: raw.trim(), ru: '' };
    if (typeof raw !== 'object') return null;
    const lv = pickFirstString(raw, ['lv', 'word', 'latvian', 'text']);
    const ru = pickFirstString(raw, ['ru', 'translation', 'russian', 'meaning']);
    if (!lv) return null;
    const item = { lv: lv, ru: ru };
    const transcription = pickFirstString(raw, ['transcription', 'transcriptionRu', 'ipa']);
    if (transcription) item.transcription = transcription;
    const hint = pickFirstString(raw, ['hint', 'morphology', 'note']);
    if (hint) item.hint = hint;
    return item;
  }

  function normalizeLessonGrammar(grammar) {
    if (!grammar) return [];
    if (typeof grammar === 'string') return [{ title: 'Шпаргалка', text: grammar }];
    if (Array.isArray(grammar)) return grammar;
    if (typeof grammar === 'object') {
      return [{
        title: normalizeCategory(grammar.title) || 'Шпаргалка',
        text: String(grammar.text || '')
      }];
    }
    return [];
  }

  // Приводит диалог (type: "dialogue") к предсказуемой структуре.
  function normalizeDialogue(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const stepsSource = Array.isArray(raw.steps) ? raw.steps : [];
    const steps = [];
    stepsSource.forEach(function (step) {
      if (!step || typeof step !== 'object') return;
      if (step.speaker === 'user') {
        const options = Array.isArray(step.options)
          ? step.options.map(function (opt) { return String(opt); }).filter(function (opt) { return opt.trim(); })
          : [];
        let correctIndex = Number(step.correctIndex);
        if (!(correctIndex >= 0 && correctIndex < options.length)) correctIndex = 0;
        const answer = pickFirstString(step, ['answer', 'lv', 'expected']) ||
          (options.length ? options[correctIndex] : '');
        if (!answer) return;
        steps.push({
          speaker: 'user',
          prompt: String(step.prompt || ''),
          options: options.length ? options : null,
          correctIndex: options.length ? correctIndex : -1,
          answer: answer
        });
      } else {
        const lv = pickFirstString(step, ['lv', 'text']);
        if (!lv) return;
        steps.push({
          speaker: 'npc',
          lv: lv,
          ru: pickFirstString(step, ['ru', 'translation'])
        });
      }
    });
    if (!steps.length) return null;
    return {
      type: 'dialogue',
      id: String(raw.id || ''),
      context: String(raw.context || ''),
      steps: steps
    };
  }

  /* ---------- Каталог ---------- */

  const CATALOG = [];
  const LESSONS = [];

  DATA.units.forEach(function (unit) {
    const unitCategory = inferCategory(unit);
    const unitLevel = unit.level;
    (Array.isArray(unit.lessons) ? unit.lessons : []).forEach(function (lesson) {
      lesson.unitId = unit.id;
      lesson.unitTitle = unit.title;
      lesson.index = LESSONS.length;
      lesson.title = lesson.title != null ? String(lesson.title) : 'Урок';
      lesson.subtitle = lesson.subtitle != null ? String(lesson.subtitle) : '';
      // Новый формат данных: level/category/words. Старый формат: items/phrases.
      lesson.level = normalizeLevel(lesson.level != null ? lesson.level : unitLevel);
      lesson.category = normalizeCategory(lesson.category) || unitCategory;
      const itemsSource = Array.isArray(lesson.items)
        ? lesson.items
        : (Array.isArray(lesson.words) ? lesson.words : []);
      const phrasesSource = Array.isArray(lesson.phrases)
        ? lesson.phrases
        : (Array.isArray(lesson.sentences) ? lesson.sentences : []);
      lesson.items = itemsSource.map(normalizeWordLike).filter(function (item) { return item && item.lv; });
      lesson.phrases = phrasesSource.map(normalizeWordLike).filter(function (item) { return item && item.lv; });
      lesson.grammar = normalizeLessonGrammar(lesson.grammar);
      lesson.paegleNote = lesson.paegleNote != null ? String(lesson.paegleNote).trim() : '';
      // Диалоги урока (type: "dialogue") — необязательное поле.
      const dialogueSource = Array.isArray(lesson.dialogues)
        ? lesson.dialogues
        : (Array.isArray(lesson.dialogue) ? lesson.dialogue : []);
      lesson.dialogues = dialogueSource.map(normalizeDialogue).filter(Boolean);

      const entries = [];
      lesson.items.forEach(function (item) {
        entries.push({
          id: lesson.id + '|' + item.lv,
          lv: item.lv,
          ru: item.ru,
          transcription: item.transcription || '',
          hint: item.hint || '',
          kind: 'word',
          lessonId: lesson.id,
          lessonTitle: lesson.title,
          unitTitle: unit.title,
          level: lesson.level,
          category: lesson.category
        });
      });
      lesson.phrases.forEach(function (item) {
        entries.push({
          id: lesson.id + '|' + item.lv,
          lv: item.lv,
          ru: item.ru,
          transcription: item.transcription || '',
          hint: item.hint || '',
          kind: 'phrase',
          lessonId: lesson.id,
          lessonTitle: lesson.title,
          unitTitle: unit.title,
          level: lesson.level,
          category: lesson.category
        });
      });
      lesson.entries = entries;
      Array.prototype.push.apply(CATALOG, entries);
      LESSONS.push(lesson);
    });
  });

  const LESSON_BY_ID = {};
  LESSONS.forEach(function (lesson) { LESSON_BY_ID[lesson.id] = lesson; });
  // Диалоги могут лежать отдельным списком в конце data.js и привязываться к уроку.
  if (Array.isArray(DATA.dialogues)) {
    DATA.dialogues.forEach(function (raw) {
      const dialogue = normalizeDialogue(raw);
      if (!dialogue) return;
      const target = (raw && raw.lessonId && LESSON_BY_ID[raw.lessonId]) || LESSONS[0];
      if (!target) return;
      target.dialogues = Array.isArray(target.dialogues) ? target.dialogues : [];
      if (dialogue.id && target.dialogues.some(function (d) { return d.id === dialogue.id; })) return;
      target.dialogues.push(dialogue);
    });
  }
  const ENTRY_BY_ID = {};
  CATALOG.forEach(function (entry) { ENTRY_BY_ID[entry.id] = entry; });
  const UNIT_BY_ID = {};
  DATA.units.forEach(function (unit) { UNIT_BY_ID[unit.id] = unit; });
  // Уровни, для которых в курсе есть хотя бы один урок (A0 скрывается, если уроков нет).
  const ACTIVE_LEVELS = LEVELS.filter(function (level) {
    return LESSONS.some(function (lesson) { return lesson.level === level; });
  });
  const PHRASE_ENTRIES = CATALOG.filter(function (entry) { return entry.kind === 'phrase'; });
  const PHRASEBOOK_CATEGORY_ORDER = [
    'Аэропорт', 'Транспорт', 'Отель', 'Кафе', 'Магазины', 'Достопримечательности',
    'Город', 'Здоровье', 'Ситуации', 'Погода', 'Время', 'База'
  ];
  const PHRASEBOOK_CATEGORY_ICONS = {
    'Аэропорт': '✈️',
    'Транспорт': '🚌',
    'Отель': '🏨',
    'Кафе': '☕',
    'Магазины': '🛍️',
    'Достопримечательности': '🏛️',
    'Город': '🏙️',
    'Здоровье': '🩺',
    'Ситуации': '💬',
    'Погода': '🌤️',
    'Время': '🕐',
    'База': '📚'
  };
  let phrasebookQuery = '';
  let phrasebookOnlyFavorites = false;
  let dictionaryQuery = '';
  let dictionaryOnlyFavorites = false;

  /* ---------- Утилиты ---------- */

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function highlightLvChar(ch) {
    const cls = LONG_VOWELS.indexOf(ch) !== -1 ? 'lv-long' : 'lv-soft';
    return '<span class="' + cls + '">' + ch + '</span>';
  }

  // Экранирует строку и подсвечивает долгие гласные / мягкие согласные.
  function highlightLv(value) {
    return esc(value).replace(LV_HIGHLIGHT_RE, highlightLvChar);
  }

  // Вариант для строк, которые уже содержат доверенный HTML (грамматика):
  // подсвечивает только текст, не трогая теги и атрибуты.
  function highlightLvHtml(html) {
    return String(html == null ? '' : html).replace(/(<[^>]*>)|([^<]+)/g, function (match, tag, text) {
      if (tag) return tag;
      if (!text) return match;
      return text.replace(LV_HIGHLIGHT_RE, highlightLvChar);
    });
  }

  function phoneticLegendHtml() {
    return '<p class="phonetic-legend">' +
      '<span><span class="lv-long">ā</span> долгий гласный</span>' +
      '<span><span class="lv-soft">ķ</span> мягкий согласный</span>' +
    '</p>';
  }

  /* ---------- Практическая транскрипция ---------- */

  const transcriptionCache = {};

  function transcribeLatvianWord(token) {
    const source = String(token || '');
    const lower = source.toLowerCase();
    let out = '';
    for (let i = 0; i < lower.length;) {
      let matched = false;
      for (let s = 0; s < TRANSCRIPTION_SEQUENCES.length; s++) {
        const seq = TRANSCRIPTION_SEQUENCES[s][0];
        if (lower.indexOf(seq, i) === i) {
          out += TRANSCRIPTION_SEQUENCES[s][1];
          i += seq.length;
          matched = true;
          break;
        }
      }
      if (matched) continue;
      const ch = lower.charAt(i);
      if (TRANSCRIPTION_LETTERS[ch] != null) out += TRANSCRIPTION_LETTERS[ch];
      i += 1;
    }
    if (!out) return '';
    // Латышское ударение — на первом слоге: отмечаем первый гласный.
    const firstVowel = /[аеёиоуыэюя]/.exec(out);
    if (firstVowel) {
      const idx = firstVowel.index;
      out = out.slice(0, idx + 1) + '\u0301' + out.slice(idx + 1);
    }
    const first = source.charAt(0);
    if (first && first === first.toUpperCase() && first !== first.toLowerCase()) {
      out = out.charAt(0).toUpperCase() + out.slice(1);
    }
    return out;
  }

  // Автоматическая латышско-русская практическая транскрипция.
  function toRussianTranscription(lvText) {
    const source = String(lvText == null ? '' : lvText);
    if (Object.prototype.hasOwnProperty.call(transcriptionCache, source)) {
      return transcriptionCache[source];
    }
    const result = source.replace(LATVIAN_WORD_RE, function (token) {
      return transcribeLatvianWord(token);
    });
    transcriptionCache[source] = result;
    return result;
  }

  function phoneticHintText(lvText) {
    const lower = String(lvText || '').toLowerCase();
    const unique = function (list) {
      const seen = {};
      return list.filter(function (ch) {
        if (seen[ch]) return false;
        seen[ch] = true;
        return true;
      });
    };
    const longVowels = unique(lower.match(/[āēīū]/g) || []);
    const softConsonants = unique(lower.match(/[ģķļņ]/g) || []);
    const diphthongs = ['ie', 'uo', 'ai', 'ei', 'au'].filter(function (d) {
      return lower.indexOf(d) !== -1;
    });
    const parts = ['Ударение на 1-й слог'];
    if (diphthongs.length) {
      parts.push('дифтонги ' + diphthongs.join(', ') + ' → ' + diphthongs.map(function (d) {
        if (d === 'ie') return 'ие';
        if (d === 'uo') return 'уо';
        if (d === 'ai') return 'ай';
        if (d === 'ei') return 'ей';
        return 'ау';
      }).join(', '));
    }
    if (longVowels.length) {
      parts.push('долгие ' + longVowels.join(', ') + ' → ' + longVowels.map(function (ch) {
        return TRANSCRIPTION_LETTERS[ch] || ch;
      }).join(', '));
    }
    if (softConsonants.length) {
      parts.push('мягкие ' + softConsonants.join(', ') + ' → ' + softConsonants.map(function (ch) {
        return TRANSCRIPTION_LETTERS[ch] || ch;
      }).join(', '));
    }
    if (!diphthongs.length && !longVowels.length && !softConsonants.length) {
      parts.push('краткие гласные и обычные согласные');
    }
    return parts.join(' · ');
  }

  function phoneticInfoHtml(lvText, extraClass, transcription) {
    const cls = extraClass ? ' ' + extraClass : '';
    const transcriptionText = transcription || toRussianTranscription(lvText);
    return '<div class="transcription-line' + cls + '">[' + esc(transcriptionText) + ']</div>' +
      '<div class="phonetic-hint-line' + cls + '">' + esc(phoneticHintText(lvText)) + '</div>';
  }

  // Разбивает латышскую фразу на отдельные кликабельные слова, не разрывая
  // сами слова и сохраняя подсветку долгих гласных и мягких согласных.
  function lvPhraseHtml(lvText, options) {
    const opts = options || {};
    const source = String(lvText == null ? '' : lvText);
    const wordRe = /[A-Za-zāčēģīķļņšūžĀČĒĢĪĶĻŅŠŪŽ]+/g;
    let result = '';
    let last = 0;
    let match;
    while ((match = wordRe.exec(source))) {
      if (match.index > last) result += esc(source.slice(last, match.index));
      const word = match[0];
      const classes = 'lv-word-token' + (hasSynonymsForWord(word) ? ' has-synonyms' : '');
      let attrs = ' role="button" tabindex="0" data-word-info="' + esc(word) + '"' +
        ' aria-label="Перевод и синонимы: ' + esc(word) + '"';
      if (opts.lessonId) attrs += ' data-lesson-id="' + esc(opts.lessonId) + '"';
      result += '<span class="' + classes + '"' + attrs + '>' + highlightLv(word) + '</span>';
      last = wordRe.lastIndex;
    }
    if (last < source.length) result += esc(source.slice(last));
    return result;
  }

  function shuffle(list) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function pad(n) { return String(n).padStart(2, '0'); }

  function dateStr(date) {
    const d = date || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function addDays(dateString, days) {
    const parts = dateString.split('-').map(Number);
    const d = new Date(parts[0], parts[1] - 1, parts[2] + days);
    return dateStr(d);
  }

  function dayGap(fromDate, toDate) {
    const from = String(fromDate || '').split('-').map(Number);
    const to = String(toDate || '').split('-').map(Number);
    if (from.length !== 3 || to.length !== 3) return 0;
    const a = Date.UTC(from[0], from[1] - 1, from[2]);
    const b = Date.UTC(to[0], to[1] - 1, to[2]);
    if (!isFinite(a) || !isFinite(b)) return 0;
    return Math.round((b - a) / (24 * 60 * 60 * 1000));
  }

  function pluralRu(n, forms) {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return forms[0];
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
    return forms[2];
  }

  function normalizeText(value) {
    return String(value || '')
      .toLowerCase()
      .replace(/[’‘`´]/g, "'")
      // Пунктуацию заменяем пробелом, а не удаляем: иначе «nē,paldies»
      // склеивается в одно слово и перестаёт совпадать с «nē, paldies».
      .replace(/[.,!?;:]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // В русских переводах в скобках часто дана грамматическая пометка:
  // «они (мужчины / смешанная группа)». Для проверки ввода она не важна.
  function stripParentheticalNotes(value) {
    let text = String(value == null ? '' : value);
    let previous;
    do {
      previous = text;
      text = text.replace(/[（(][^()（）]*[）)]/g, ' ');
    } while (text !== previous);
    return text;
  }

  function containsCyrillic(value) {
    return /[а-яё]/i.test(String(value == null ? '' : value));
  }

  // Разделяет перевод на основное значение и мелкую грамматическую пометку.
  function splitTranslationNote(value) {
    const original = String(value == null ? '' : value).trim();
    const notes = [];
    if (!original) return { main: '', note: '' };
    let main = original;
    let previous;
    do {
      previous = main;
      main = main.replace(/\s*[（(]([^()（）]*)[）)]\s*/g, function (match, note) {
        const clean = String(note || '').trim();
        if (clean) notes.push(clean);
        return ' ';
      });
    } while (main !== previous);
    main = main.replace(/\s+/g, ' ').replace(/\s*[,;]\s*$/, '').trim();
    return {
      main: main || original,
      note: main ? notes.join(' · ') : ''
    };
  }

  function translationInlineHtml(value) {
    const parts = splitTranslationNote(value);
    return esc(parts.main) + (parts.note
      ? ' <span class="translation-note">' + esc(parts.note) + '</span>'
      : '');
  }

  function russianTranslationVariants(value) {
    const text = stripParentheticalNotes(value);
    const full = normalizeText(text);
    if (!full) return [];
    const parts = text
      .split(/[,;/]+/)
      .map(function (part) { return normalizeText(part); })
      .filter(Boolean);
    return parts.length > 1 ? [full].concat(parts) : [full];
  }

  const DIACRITICS_MAP = {
    'ā': 'a', 'č': 'c', 'ē': 'e', 'ģ': 'g', 'ī': 'i', 'ķ': 'k',
    'ļ': 'l', 'ņ': 'n', 'š': 's', 'ū': 'u', 'ž': 'z'
  };

  function stripDiacritics(value) {
    return String(value || '').replace(/[āčēģīķļņšūž]/g, function (ch) {
      return DIACRITICS_MAP[ch] || ch;
    });
  }

  // Взаимозаменяемые слова и конструкции. Ключи уже без диакритики:
  // сравнение идёт по нормализованному тексту, поэтому можно не набирать
  // долготы и мягкие согласные.
  const OPTIONAL_PRONOUNS = ['es', 'tu', 'mes', 'jus'];
  const OPTIONAL_PARTICLE = 'ludzu';
  // Единый справочник базовых и разговорных синонимов. Он используется и
  // при проверке ответов, и в попапе слова.
  const SYNONYM_GROUPS = [
    { key: 'alittle', translation: 'немного', words: ['mazliet', 'drusku', 'nedaudz'] },
    { key: 'want', translation: 'хочу', words: ['gribu', 'vēlos', 'vēlētos', 'gribētu'] },
    { key: 'good', translation: 'хорошо / отлично', words: ['labi', 'lieliski', 'jauki'] },
    { key: 'fast', translation: 'быстро', words: ['ātri', 'fiksi'] },
    { key: 'hello', translation: 'привет', words: ['sveiki', 'labdien', 'čau'] },
    { key: 'thanks', translation: 'спасибо', words: ['paldies', 'liels paldies'] },
    { key: 'need', translation: 'нужно', words: ['vajag', 'nepieciešams'] },
    {
      key: 'taxi', translation: 'такси', words: ['taksometrs', 'taksis'],
      forms: ['taksi', 'taksometra', 'taksometram', 'taksometru', 'taksometri',
        'taksometriem', 'taksometrus', 'taksometros']
    },
    { key: 'shop', translation: 'магазин', words: ['veikals', 'bode'] },
    { key: 'money', translation: 'деньги / евро', words: ['nauda', 'eiro'] },
    { key: 'beautiful', translation: 'красивый', words: ['skaists', 'smuks'] },
    { key: 'big', translation: 'большой', words: ['liels', 'milzīgs'] },
    { key: 'small', translation: 'маленький', words: ['mazs', 'sīks'] },
    { key: 'understand', translation: 'понимаю', words: ['saprotu', 'skaidrs'] },
    { key: 'name', translation: 'меня зовут', words: ['mans vārds ir', 'mani sauc'] },
    // Вежливые и разговорные формы знакомства и типичные пары «ты / вы».
    {
      key: 'ask-name', translation: 'как тебя / вас зовут',
      words: ['kā jūs saucat', 'kā tevi sauc', 'kā jūs sauc'],
      forms: ['kā saucat', 'kā tevi sauc', 'kā sauc']
    },
    {
      key: 'how-are-you', translation: 'как дела',
      words: ['kā tev iet', 'kā jums iet', 'kā tev klājas', 'kā jums klājas'],
      forms: ['kā iet', 'kā klājas', 'kā tev iet', 'kā jums iet', 'kā tev klājas', 'kā jums klājas']
    },
    { key: 'you-dative', translation: 'тебе / вам', words: ['tev', 'jums'] },
    { key: 'your', translation: 'твой / ваш', words: ['tavs', 'jūsu'] },
    { key: 'apology', translation: 'извини / извините', words: ['piedod', 'piedodiet', 'atvainojiet'] },
    {
      key: 'can-question', translation: 'можешь / можете',
      words: ['vai tu vari', 'vai jūs varat'],
      forms: ['vai vari', 'vai varat']
    },
    {
      key: 'where-live', translation: 'где живёшь / живёте',
      words: ['kur tu dzīvo', 'kur jūs dzīvojat'],
      forms: ['kur dzīvo', 'kur dzīvojat']
    },
    {
      key: 'where-from', translation: 'откуда ты / вы',
      words: ['no kurienes tu esi', 'no kurienes jūs esat'],
      forms: ['no kurienes esi', 'no kurienes esat']
    },
    {
      key: 'speak-latvian', translation: 'говоришь / говорите по-латышски',
      words: ['vai tu runā latviski', 'vai jūs runājat latviski'],
      forms: ['vai runā latviski', 'vai runājat latviski']
    }
  ];

  // Мини-словарь частых служебных и разговорных слов. Он нужен для
  // однословных карточек, когда в data.js нет отдельного перевода слова:
  // в «Правильном переводе» показываем именно слово, а полную фразу —
  // только в нижней плашке «Контекстная фраза».
  const COMMON_WORD_GLOSSARY = {
    'protams': 'конечно, разумеется',
    'jā': 'да',
    'nē': 'нет',
    'paldies': 'спасибо',
    'lūdzu': 'пожалуйста',
    'sveiki': 'здравствуйте, привет',
    'labdien': 'добрый день, здравствуйте',
    'labrīt': 'доброе утро',
    'labvakar': 'добрый вечер',
    'čau': 'привет, пока',
    'atā': 'пока',
    'kā': 'как',
    'kas': 'что, кто',
    'kur': 'где, куда',
    'kad': 'когда',
    'kāpēc': 'почему',
    'cik': 'сколько',
    'kurš': 'который, кто',
    'kāds': 'какой, кто-то',
    'šis': 'этот',
    'tas': 'тот, это',
    'tur': 'там, туда',
    'šeit': 'здесь',
    'tagad': 'сейчас',
    'tūlīt': 'сейчас, сразу',
    'vēl': 'ещё',
    'jau': 'уже',
    'tikai': 'только',
    'ļoti': 'очень',
    'mazliet': 'немного',
    'labi': 'хорошо, ладно',
    'slikti': 'плохо',
    'var': 'можно, может',
    'vajag': 'нужно',
    'nav': 'нет, не имеется',
    'ir': 'есть, является',
    'es': 'я',
    'tu': 'ты',
    'viņš': 'он',
    'viņa': 'она',
    'mēs': 'мы',
    'jūs': 'вы',
    'viņi': 'они (мужчины / смешанная группа)',
    'viņas': 'они (женщины)',
    'mans': 'мой',
    'tavs': 'твой',
    'mūsu': 'наш',
    'jūsu': 'ваш',
    'arī': 'тоже, также',
    'bet': 'но',
    'un': 'и',
    'vai': 'ли, или',
    'jo': 'потому что, ведь',
    'tāpēc': 'поэтому',
    'tā': 'так, та',
    'šādi': 'так, таким образом',
    'tāpat': 'так же',
    'varbūt': 'может быть',
    'droši': 'смело, уверенно',
    'skaidrs': 'ясно, понятно',
    'noteikti': 'обязательно, точно',
    'tieši': 'прямо, именно',
    'tikko': 'только что',
    'bieži': 'часто',
    'reti': 'редко',
    'vienmēr': 'всегда',
    'nekad': 'никогда',
    'šodien': 'сегодня',
    'rīt': 'завтра',
    'vakar': 'вчера',
    'mājās': 'дома',
    'ārā': 'на улице, наружу',
    'atpakaļ': 'назад',
    'tuvu': 'близко',
    'tālu': 'далеко',
    'augšā': 'наверху',
    'lejā': 'внизу',
    'daudz': 'много',
    'maz': 'мало',
    'viss': 'всё',
    'nekas': 'ничего',
    'pat': 'даже',
    'joprojām': 'всё ещё',
    'gandrīz': 'почти',
    'kopā': 'вместе, всего',
    'vienkārši': 'просто',
    'diezgan': 'довольно, достаточно',
    'pārāk': 'слишком',
    'pietiekami': 'достаточно',
    'piedod': 'извини',
    'piedodiet': 'извините',
    'atvainojiet': 'извините',
    'man': 'мне, у меня',
    'tev': 'тебе, у тебя',
    'jums': 'вам, у вас',
    'mums': 'нам, у нас',
    'viņam': 'ему, у него',
    'viņai': 'ей, у неё',
    'nesaprotu': 'не понимаю',
    'saprotu': 'понимаю',
    'runāju': 'говорю',
    'gribu': 'хочу',
    'negribu': 'не хочу',
    'varu': 'могу',
    'nevaru': 'не могу',
    'zinu': 'знаю',
    'nezinu': 'не знаю',
    'domāju': 'думаю',
    'šķiet': 'кажется',
    'patīk': 'нравится',
    'vajadzētu': 'следовало бы, нужно бы',
    'vēlos': 'желаю, хочу',
    'vēlētos': 'хотел(а) бы',
    'gribētu': 'хотел(а) бы',
    'varētu': 'мог(ла) бы',
    'būtu': 'был(а) бы, было бы',
    'būs': 'будет',
    'bija': 'был(а), было'
  };
  const COMMON_WORD_GLOSSARY_BY_PLAIN = Object.create(null);
  Object.keys(COMMON_WORD_GLOSSARY).forEach(function (key) {
    COMMON_WORD_GLOSSARY_BY_PLAIN[stripDiacritics(key)] = COMMON_WORD_GLOSSARY[key];
  });

  function normalizedWords(value) {
    const normalized = stripDiacritics(normalizeText(value));
    return normalized ? normalized.split(' ').filter(Boolean) : [];
  }

  function commonWordGloss(text) {
    const words = normalizedWords(text);
    if (words.length !== 1) return '';
    const key = normalizeText(text);
    if (Object.prototype.hasOwnProperty.call(COMMON_WORD_GLOSSARY, key)) {
      return COMMON_WORD_GLOSSARY[key];
    }
    const plain = stripDiacritics(key);
    return COMMON_WORD_GLOSSARY_BY_PLAIN[plain] || '';
  }

  const SYNONYM_WORDS = Object.create(null);
  const SYNONYM_SEQUENCES = [];
  const SYNONYM_WORD_GROUPS = Object.create(null);
  SYNONYM_GROUPS.forEach(function (group) {
    const marker = '__' + group.key;
    const forms = (group.words || []).concat(group.forms || []);
    forms.forEach(function (form) {
      const tokens = normalizedWords(form);
      if (!tokens.length) return;
      if (tokens.length === 1) {
        SYNONYM_WORDS[tokens[0]] = marker;
        if (!SYNONYM_WORD_GROUPS[tokens[0]]) SYNONYM_WORD_GROUPS[tokens[0]] = [];
        if (SYNONYM_WORD_GROUPS[tokens[0]].indexOf(group) === -1) {
          SYNONYM_WORD_GROUPS[tokens[0]].push(group);
        }
      } else {
        SYNONYM_SEQUENCES.push({ canonical: marker, forms: [tokens] });
      }
    });
  });

  function findSynonymGroupsForWord(word) {
    const key = stripDiacritics(normalizeText(word));
    return key && SYNONYM_WORD_GROUPS[key] ? SYNONYM_WORD_GROUPS[key] : [];
  }

  function hasSynonymsForWord(word) {
    return findSynonymGroupsForWord(word).length > 0;
  }

  // Вежливая просьба «man, lūdzu, [X]» приводится к той же конструкции,
  // что и «es gribu / es vēlētos / es gribētu [X]».
  function mergeRequestTemplate(tokens) {
    const merged = [];
    for (let i = 0; i < tokens.length;) {
      if (tokens[i] === 'man' && tokens[i + 1] === OPTIONAL_PARTICLE) {
        merged.push('__want');
        i += 2;
      } else {
        merged.push(tokens[i]);
        i += 1;
      }
    }
    return merged;
  }

  function parseRefusal(value) {
    const tokens = normalizedWords(value);
    if (tokens.length < 2 || tokens[0] !== 'ne' || tokens[1] !== 'paldies') return null;
    if (tokens.length === 2) return { short: true, extra: '' };
    if (tokens[2] !== 'tikai' || tokens.length < 4) return null;
    return { short: false, extra: tokens.slice(3).join(' ') };
  }

  // Приводит фразу к каноническому виду: убирает необязательные
  // местоимения/«lūdzu» и заменяет синонимы общими метками.
  function canonicalWordTokens(value, keepPronouns) {
    const original = normalizedWords(value);
    if (!original.length) return [];
    const mergedRequests = mergeRequestTemplate(original);
    const withoutParticles = mergedRequests.filter(function (token) {
      return token !== OPTIONAL_PARTICLE;
    });
    if (!withoutParticles.length) return mergedRequests;
    const withoutPronouns = keepPronouns
      ? withoutParticles
      : withoutParticles.filter(function (token, index) {
          return !(OPTIONAL_PRONOUNS.indexOf(token) !== -1 && index < withoutParticles.length - 1);
        });
    const tokens = withoutPronouns.length ? withoutPronouns : withoutParticles;
    const result = [];
    for (let i = 0; i < tokens.length;) {
      let matched = false;
      for (let s = 0; s < SYNONYM_SEQUENCES.length; s++) {
        const sequence = SYNONYM_SEQUENCES[s];
        for (let f = 0; f < sequence.forms.length; f++) {
          const form = sequence.forms[f];
          let fits = i + form.length <= tokens.length;
          if (fits) {
            for (let j = 0; j < form.length; j++) {
              if (tokens[i + j] !== form[j]) { fits = false; break; }
            }
          }
          if (!fits) continue;
          result.push(sequence.canonical);
          i += form.length;
          matched = true;
          break;
        }
        if (matched) break;
      }
      if (matched) continue;
      const token = tokens[i];
      result.push(SYNONYM_WORDS[token] || token);
      i += 1;
    }
    return result;
  }

  function canonicalKey(value) {
    return canonicalWordTokens(value).join(' ');
  }

  function levenshteinDistance(a, b) {
    const left = String(a || '');
    const right = String(b || '');
    if (left === right) return 0;
    if (!left.length) return right.length;
    if (!right.length) return left.length;
    let previous = [];
    for (let j = 0; j <= right.length; j++) previous[j] = j;
    for (let i = 1; i <= left.length; i++) {
      const current = [i];
      for (let j = 1; j <= right.length; j++) {
        const cost = left.charAt(i - 1) === right.charAt(j - 1) ? 0 : 1;
        current[j] = Math.min(
          current[j - 1] + 1,
          previous[j] + 1,
          previous[j - 1] + cost
        );
      }
      previous = current;
    }
    return previous[right.length];
  }

  // Допуск опечаток зависит от длины ответа. Сами опечатки не засчитываются:
  // checkTyped помечает их close, чтобы интерфейс попросил исправить букву.
  function typoDistanceLimit(answer) {
    const text = String(answer || '').replace(/\s+/g, ' ').trim();
    if (!text) return 0;
    const words = text.split(' ').filter(Boolean);
    // Короткие слова до 5 букв — только точное совпадение (кроме диакритики).
    if (words.length <= 1) return text.length <= 5 ? 0 : 1;
    // В длинных фразах от 10 символов допускаем две близкие опечатки.
    return text.length >= 10 ? 2 : 1;
  }

  function closeTypoNoticeHtml(note) {
    return '<div class="feedback helped" role="status" style="margin-bottom:12px">' +
      '<div class="feedback-icon">!</div>' +
      '<div class="feedback-body">' +
        '<div class="feedback-title">Почти верно — поправь букву</div>' +
        '<div class="muted small">' + esc(note || 'Проверь написание и попробуй ещё раз.') + '</div>' +
      '</div>' +
    '</div>';
  }

  function checkTyped(input, answer, options) {
    const opts = options || {};
    // В русском ответе содержимое скобок — пояснение, а не часть перевода.
    const ignoreNotes = containsCyrillic(input) || containsCyrillic(answer);
    const a = normalizeText(ignoreNotes ? stripParentheticalNotes(input) : input);
    const b = normalizeText(ignoreNotes ? stripParentheticalNotes(answer) : answer);
    const miss = { correct: false, exact: false, synonym: false, variant: false, typo: false, approx: false };
    if (!a) return miss;
    if (a === b) {
      return { correct: true, exact: true, synonym: false, variant: false, typo: false, approx: false };
    }
    if (opts.allowAlternatives && containsCyrillic(answer)) {
      const variants = russianTranslationVariants(answer);
      if (variants.some(function (variant) { return variant === a; })) {
        return { correct: true, exact: false, synonym: false, variant: true, typo: false, approx: false };
      }
    }
    // Тот же ответ без диакритики — это мелкая опечатка, а не ошибка.
    if (stripDiacritics(a) === stripDiacritics(b)) {
      return { correct: true, exact: false, synonym: false, variant: false, typo: true, approx: true, diacritics: true };
    }
    // «Nē, paldies» — полноценный отказ, даже если в уроке есть уточнение
    // «Nē, paldies, tikai [X]». Обратная замена тоже допустима.
    const refusalA = parseRefusal(a);
    const refusalB = parseRefusal(b);
    if (refusalA && refusalB && (refusalA.short || refusalB.short)) {
      return { correct: true, exact: false, synonym: false, variant: true, typo: false, approx: false };
    }
    const canonicalA = canonicalKey(a);
    const canonicalB = canonicalKey(b);
    if (canonicalA && canonicalB && canonicalA === canonicalB) {
      return { correct: true, exact: false, synonym: true, variant: false, typo: false, approx: false };
    }
    const limit = typoDistanceLimit(b);
    const directDistance = levenshteinDistance(a, b);
    if (limit > 0 && directDistance >= 1 && directDistance <= limit) {
      return { correct: false, exact: false, synonym: false, variant: false, typo: true, approx: true, close: true, distance: directDistance };
    }
    // Синоним с одной-двумя опечатками: сравниваем уже канонические формы.
    const canonicalDistance = levenshteinDistance(canonicalA, canonicalB);
    if (canonicalA && canonicalB && limit > 0 && canonicalDistance >= 1 && canonicalDistance <= limit) {
      return { correct: false, exact: false, synonym: false, variant: false, typo: true, approx: true, close: true, distance: canonicalDistance };
    }
    return Object.assign({}, miss, { distance: directDistance });
  }

  function formatInterval(ms) {
    const minute = 60 * 1000;
    const hour = 60 * minute;
    const day = 24 * hour;
    if (ms < hour) return Math.max(1, Math.round(ms / minute)) + ' мин';
    if (ms < day) return Math.round(ms / hour) + ' ч';
    const days = Math.round(ms / day);
    return days + ' ' + pluralRu(days, ['день', 'дня', 'дней']);
  }

  /* ---------- Озвучка ---------- */

  let lvVoice = null;
  let voiceToastShown = false;
  let speechSeq = 0;
  let speechFallbackTimer = null;
  let fallbackAudio = null;
  let fallbackPlayback = null;
  let fallbackErrorShown = false;
  let localAudio = null;
  const localAudioMissing = Object.create(null);

  function localAudioAvailable() {
    const map = window.AUDIO_MAP;
    return !!(map && typeof map === 'object' && Object.keys(map).length);
  }

  function localAudioHash(text) {
    const map = window.AUDIO_MAP;
    if (!map || typeof map !== 'object') return null;
    const key = normalizeText(text);
    if (!key || localAudioMissing[key]) return null;
    const hash = map[key];
    if (typeof hash !== 'string' || !hash) return null;
    return { key: key, hash: hash };
  }

  // Строгий приоритет латышского голоса:
  // 1) Microsoft Everita (лучше Online/Natural);
  // 2) Microsoft Nils с Natural / Online;
  // 3) любой доступный голос с языком lv / lv-LV.
  function isLatvianVoice(voice) {
    const lang = String(voice && voice.lang || '').toLowerCase().replace('_', '-');
    return lang === 'lv' || lang.indexOf('lv-') === 0;
  }

  function pickLatvianVoice(voices) {
    const list = Array.isArray(voices) ? voices : [];
    let best = null;
    let bestScore = 0;
    list.forEach(function (voice) {
      const name = String(voice && voice.name || '').toLowerCase();
      const neural = name.indexOf('natural') !== -1 || name.indexOf('online') !== -1;
      const everita = name.indexOf('everita') !== -1;
      const nilsNeural = name.indexOf('nils') !== -1 && neural;
      let score = 0;
      if (everita) score = neural ? 5 : 4;
      else if (nilsNeural) score = 3;
      else if (isLatvianVoice(voice)) score = 1;
      if (score > bestScore) {
        bestScore = score;
        best = voice;
      }
    });
    return best;
  }

  function loadVoices() {
    if (!('speechSynthesis' in window)) return;
    try {
      lvVoice = pickLatvianVoice(speechSynthesis.getVoices());
    } catch (e) { lvVoice = null; }
    updateVoiceBanner();
  }

  // Делит текст на куски до maxLength символов, начиная с границ предложений.
  // Google Translate TTS не принимает слишком длинные фразы за один запрос.
  function splitForTts(text, maxLength) {
    const clean = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    if (!clean) return [];
    const limit = maxLength > 0 ? maxLength : 170;
    const chunks = [];

    function pushLongSentence(sentence) {
      const words = sentence.split(' ').filter(Boolean);
      let current = '';
      words.forEach(function (word) {
        let piece = word;
        while (piece.length > limit) {
          if (current) {
            chunks.push(current);
            current = '';
          }
          chunks.push(piece.slice(0, limit));
          piece = piece.slice(limit);
        }
        if (!piece) return;
        if (!current) current = piece;
        else if ((current + ' ' + piece).length <= limit) current += ' ' + piece;
        else {
          chunks.push(current);
          current = piece;
        }
      });
      if (current) chunks.push(current);
    }

    const sentences = clean.match(/[^.!?…]+[.!?…]*/g) || [clean];
    sentences.forEach(function (part) {
      const sentence = String(part || '').trim();
      if (!sentence) return;
      if (sentence.length <= limit) chunks.push(sentence);
      else pushLongSentence(sentence);
    });
    return chunks;
  }

  function stopFallbackAudio() {
    if (fallbackAudio) {
      const audio = fallbackAudio;
      fallbackAudio = null;
      fallbackPlayback = null;
      try {
        audio.onended = null;
        audio.onerror = null;
        audio.onloadedmetadata = null;
        audio.pause();
        if (audio.removeAttribute) audio.removeAttribute('src');
        if (audio.load) audio.load();
      } catch (e) { /* аудио уже остановлено */ }
    }
    fallbackPlayback = null;
  }

  function stopLocalAudio() {
    if (!localAudio) return;
    const audio = localAudio;
    localAudio = null;
    try {
      audio.onended = null;
      audio.onerror = null;
      audio.onloadedmetadata = null;
      audio.pause();
      if (audio.removeAttribute) audio.removeAttribute('src');
      if (audio.load) audio.load();
    } catch (e) { /* аудио уже остановлено */ }
  }

  function speakWithSystemVoice(value, speed, token) {
    function useFallback() {
      if (token !== speechSeq) return;
      if (!voiceToastShown) {
        voiceToastShown = true;
        toast('Латышский голос недоступен — включаю резервную озвучку через интернет');
      }
      speakFallbackAudio(value, speed);
    }

    if (!('speechSynthesis' in window)) {
      useFallback();
      return;
    }
    // Некоторые браузеры отдают список голосов позже — пробуем подобрать его ещё раз.
    if (!lvVoice) loadVoices();
    if (!lvVoice) {
      useFallback();
      return;
    }
    try {
      speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(value);
      utterance.lang = 'lv-LV';
      if (lvVoice) utterance.voice = lvVoice;
      utterance.rate = isFinite(speed) && speed > 0 ? speed : 0.9;
      let started = false;
      utterance.onstart = function () {
        started = true;
        if (token !== speechSeq || !speechFallbackTimer) return;
        window.clearTimeout(speechFallbackTimer);
        speechFallbackTimer = null;
      };
      utterance.onend = function () {
        if (token !== speechSeq) return;
        if (speechFallbackTimer) {
          window.clearTimeout(speechFallbackTimer);
          speechFallbackTimer = null;
        }
      };
      utterance.onerror = function (event) {
        if (token !== speechSeq) return;
        const errorName = event && event.error ? String(event.error) : '';
        if (errorName === 'canceled' || errorName === 'interrupted') return;
        if (speechFallbackTimer) {
          window.clearTimeout(speechFallbackTimer);
          speechFallbackTimer = null;
        }
        if (!fallbackErrorShown) {
          fallbackErrorShown = true;
          toast('Системная озвучка не сработала — включаю резервную через интернет');
        }
        if (token === speechSeq) speakFallbackAudio(value, speed);
      };
      speechSynthesis.speak(utterance);
      // Страховка для WebView, где speechSynthesis молча не начинает говорить.
      speechFallbackTimer = window.setTimeout(function () {
        speechFallbackTimer = null;
        if (token !== speechSeq || started) return;
        try { speechSynthesis.cancel(); } catch (e) { /* ignore */ }
        if (token === speechSeq) speakFallbackAudio(value, speed);
      }, 1800);
    } catch (e) {
      if (token === speechSeq) useFallback();
    }
  }

  // Сначала пытаемся проиграть локальный MP3 из audio_manifest.js.
  // Если файла нет (или он не открылся), откатываемся на системный голос
  // и прежнюю резервную озвучку.
  function playLocalAudio(value, speed, token) {
    const found = localAudioHash(value);
    if (!found) return false;
    const audio = new Audio();
    // Темп из миссий (0.75x / 0.85x / 1.05x) должен доходить до MP3,
    // а не схлопываться в 0.7x / 1.0x. Допускаем разумный диапазон.
    const rate = isFinite(speed) && speed > 0 ? Math.max(0.5, Math.min(1.5, speed)) : 1.0;
    localAudio = audio;
    let failed = false;

    function cleanup() {
      if (localAudio === audio) localAudio = null;
      audio.onended = null;
      audio.onerror = null;
      audio.onloadedmetadata = null;
    }

    function fail(err) {
      if (failed || token !== speechSeq) return;
      failed = true;
      cleanup();
      try {
        audio.pause();
        if (audio.removeAttribute) audio.removeAttribute('src');
        if (audio.load) audio.load();
      } catch (e) { /* ignore */ }
      const errorName = err && err.name ? String(err.name) : '';
      // Запрет автозапуска не означает, что файл отсутствует: не кэшируем
      // такую ошибку, чтобы следующий пользовательский клик снова попробовал MP3.
      if (errorName !== 'NotAllowedError' && errorName !== 'AbortError') {
        localAudioMissing[found.key] = true;
      }
      if (token === speechSeq) speakWithSystemVoice(value, speed, token);
    }

    function applyRate() {
      try {
        audio.playbackRate = rate;
        audio.defaultPlaybackRate = rate;
        if ('preservesPitch' in audio) audio.preservesPitch = true;
      } catch (e) { /* некоторые WebView не умеют менять скорость */ }
    }

    audio.onended = function () {
      if (token === speechSeq) cleanup();
    };
    audio.onerror = function () { fail(); };
    audio.onloadedmetadata = applyRate;
    audio.preload = 'auto';
    audio.src = 'audio/' + found.hash + '.mp3';
    applyRate();
    try {
      const promise = audio.play();
      if (promise && typeof promise.then === 'function') {
        promise.catch(function (err) {
          if (err && err.name === 'AbortError') return;
          fail(err);
        });
      }
    } catch (e) {
      fail(e);
    }
    return true;
  }

  function fallbackTtsUrl(chunk) {
    return 'https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=lv&q=' +
      encodeURIComponent(chunk);
  }

  // Резервная озвучка для iOS / Telegram WebView, где часто нет lv-голоса:
  // бесплатный поток Google Translate TTS через обычный <audio>.
  function speakFallbackAudio(text, rate) {
    const chunks = splitForTts(text, 170);
    if (!chunks.length) return;
    stopFallbackAudio();
    const token = ++speechSeq;
    const audio = new Audio();
    fallbackAudio = audio;
    const speed = Number(rate);
    const playback = {
      chunks: chunks,
      index: 0,
      token: token,
      rate: isFinite(speed) && speed > 0 ? Math.max(0.5, Math.min(1.5, speed)) : 1
    };
    fallbackPlayback = playback;

    function setRate() {
      try {
        audio.playbackRate = playback.rate;
        audio.defaultPlaybackRate = playback.rate;
        if ('preservesPitch' in audio) audio.preservesPitch = true;
      } catch (e) { /* некоторые WebView не умеют менять скорость */ }
    }

    function fail() {
      if (!fallbackPlayback || fallbackPlayback.token !== token) return;
      stopFallbackAudio();
      if (!fallbackErrorShown) {
        fallbackErrorShown = true;
        toast('Резервная озвучка не запустилась — проверь сеть или нажми кнопку озвучки ещё раз');
      }
    }

    function playNext() {
      if (!fallbackPlayback || fallbackPlayback.token !== token) return;
      if (playback.index >= playback.chunks.length) {
        stopFallbackAudio();
        return;
      }
      audio.onended = function () {
        if (!fallbackPlayback || fallbackPlayback.token !== token) return;
        playback.index += 1;
        playNext();
      };
      audio.onerror = fail;
      audio.onloadedmetadata = setRate;
      setRate();
      audio.src = fallbackTtsUrl(playback.chunks[playback.index]);
      try {
        const promise = audio.play();
        if (promise && typeof promise.then === 'function') {
          promise.catch(function (err) {
            if (!fallbackPlayback || fallbackPlayback.token !== token) return;
            if (err && err.name === 'AbortError') return;
            fail();
          });
        }
      } catch (e) {
        fail();
      }
      setRate();
    }

    playNext();
  }

  function speak(text, rate) {
    if (!text) return;
    const value = String(text);
    const speed = Number(rate);
    if (speechFallbackTimer) {
      window.clearTimeout(speechFallbackTimer);
      speechFallbackTimer = null;
    }
    stopFallbackAudio();
    stopLocalAudio();
    const token = ++speechSeq;
    if ('speechSynthesis' in window) {
      try { speechSynthesis.cancel(); } catch (e) { /* ignore */ }
    }
    if (playLocalAudio(value, speed, token)) return;
    speakWithSystemVoice(value, speed, token);
  }

  function autoSay(text) {
    if (state.settings.autoSpeak) speak(text);
  }

  /* ---------- Звуковые эффекты (Web Audio API, без файлов) ---------- */

  let audioCtx = null;

  function getAudioContext() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      try {
        audioCtx = new Ctx();
      } catch (e) {
        audioCtx = null;
        return null;
      }
    }
    if (audioCtx.state === 'suspended') {
      try {
        const resuming = audioCtx.resume();
        if (resuming && resuming.catch) resuming.catch(function () {});
      } catch (e) { /* браузер не дал запустить звук */ }
    }
    return audioCtx;
  }

  function scheduleTone(ctx, frequency, startOffset, duration, options) {
    const opts = options || {};
    const t0 = ctx.currentTime + startOffset;
    const peak = opts.gain != null ? opts.gain : 0.06;
    const attack = Math.min(0.04, duration * 0.3);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(frequency, t0);
    if (opts.glideTo) osc.frequency.exponentialRampToValueAtTime(opts.glideTo, t0 + duration);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    if (opts.lowpass) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(opts.lowpass, t0);
      gain.connect(filter);
      filter.connect(ctx.destination);
    } else {
      gain.connect(ctx.destination);
    }
    osc.start(t0);
    osc.stop(t0 + duration + 0.06);
  }

  function playSfx(name) {
    if (state.settings.soundFx === false) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    if (name === 'correct') {
      // Мягкий мажорный аккорд до-ми-соль.
      [523.25, 659.25, 783.99].forEach(function (f, i) {
        scheduleTone(ctx, f, i * 0.03, 0.32, { type: 'triangle', gain: 0.055 });
      });
    } else if (name === 'wrong') {
      // Низкий глухой тон.
      scheduleTone(ctx, 155, 0, 0.26, { type: 'sawtooth', gain: 0.05, lowpass: 340, glideTo: 110 });
      scheduleTone(ctx, 98, 0.02, 0.3, { type: 'sine', gain: 0.07 });
    } else if (name === 'fanfare') {
      // Короткие фанфары при завершении урока.
      [
        { f: 523.25, t: 0, d: 0.16 },
        { f: 659.25, t: 0.12, d: 0.16 },
        { f: 783.99, t: 0.24, d: 0.16 },
        { f: 1046.5, t: 0.38, d: 0.45 }
      ].forEach(function (n) {
        scheduleTone(ctx, n.f, n.t, n.d, { type: 'triangle', gain: 0.065 });
      });
      [523.25, 659.25, 783.99].forEach(function (f) {
        scheduleTone(ctx, f, 0.38, 0.45, { type: 'sine', gain: 0.03 });
      });
    }
  }

  function updateVoiceBanner() {
    const el = document.getElementById('voiceBanner');
    if (!el) return;
    if (!('speechSynthesis' in window)) {
      el.hidden = false;
      el.textContent = localAudioAvailable()
        ? 'Системная озвучка в этом браузере недоступна — слова, фразы и диалоги урока звучат из локальных MP3-файлов.'
        : 'Системная озвучка в этом браузере недоступна — включается резервная озвучка через интернет. Без сети слова можно проговаривать вслух.';
    } else if (!lvVoice) {
      el.hidden = false;
      el.innerHTML = localAudioAvailable()
        ? 'Латышский системный голос не найден. Основные слова, фразы и диалоги звучат из <b>локальных MP3-файлов</b>; для новых слов включается резервная озвучка через интернет.'
        : 'Латышский голос в системе не найден. Включена резервная озвучка через интернет (Google Translate TTS) — она работает при подключении к сети. Без сети латышский голос доступен в <b>Microsoft Edge</b> или после добавления языка в настройках Windows.';
    } else {
      el.hidden = true;
    }
  }

  /* ---------- Состояние ---------- */

  function defaultState() {
    return {
      xp: 0,
      streak: 0,
      lastStudyDate: null,
      userName: '',      // имя пользователя для обращения в аудио-миссиях
      daily: { date: dateStr(), xp: 0, newLessons: 0 },
      completed: {},   // lessonId -> { score, total, best, date }
      lessonHistory: [], // [{ lessonId, date }] — даты прохождения уроков
      srs: {},         // entryId -> { box, due, reps, lapses, learnedAt }
      stats: {
        answers: 0, correct: 0, sessions: 0, reviews: 0,
        typedAttempts: 0, typedNoHintCorrect: 0,
        weeklyTests: 0, weeklyCorrect: 0, weeklyTotal: 0, weeklySkipped: 0
      },
      settings: { autoSpeak: true, soundFx: true, theme: 'light', hardcore: false, aiProvider: 'groq', aiApiKey: '' },
      bonuses: { freezes: 0, hintTokens: 0, extraLessonDate: null },
      favorites: {},   // entryId -> true — избранные слова и фразы
      customEntries: {}, // слова, добавленные из фраз и не найденные в словаре
      mistakeCounts: {}, // entryId -> сколько раз слово/фраза вызывали ошибку или пропуск
      lastWeeklyTest: null,
      lastWeeklyTestResult: null,
      lastWeeklyTestPrompt: null,
      updatedAt: 0
    };
  }

  function loadState() {
    const base = defaultState();
    let raw = null;
    try {
      raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    } catch (e) { raw = null; }
    const s = Object.assign({}, base, raw && typeof raw === 'object' ? raw : {});
    s.daily = Object.assign({ date: dateStr(), xp: 0, newLessons: 0 }, s.daily || {});
    s.daily.xp = Number(s.daily.xp) || 0;
    s.daily.newLessons = Number(s.daily.newLessons) || 0;
    s.stats = Object.assign({
      answers: 0, correct: 0, sessions: 0, reviews: 0,
      typedAttempts: 0, typedNoHintCorrect: 0,
      weeklyTests: 0, weeklyCorrect: 0, weeklyTotal: 0, weeklySkipped: 0
    }, s.stats || {});
    s.settings = Object.assign({ autoSpeak: true, soundFx: true, theme: 'light', hardcore: false, aiProvider: 'groq', aiApiKey: '' }, s.settings || {});
    s.settings.theme = normalizeTheme(s.settings.theme);
    s.settings.aiProvider = normalizeAiProvider(s.settings.aiProvider);
    s.settings.aiApiKey = sanitizeAiKey(s.settings.aiApiKey);
    s.bonuses = Object.assign({ freezes: 0, hintTokens: 0, extraLessonDate: null }, s.bonuses && typeof s.bonuses === 'object' ? s.bonuses : {});
    s.bonuses.freezes = Math.max(0, Math.floor(Number(s.bonuses.freezes) || 0));
    s.bonuses.hintTokens = Math.max(0, Math.floor(Number(s.bonuses.hintTokens) || 0));
    if (typeof s.bonuses.extraLessonDate !== 'string') s.bonuses.extraLessonDate = null;
    s.completed = s.completed && typeof s.completed === 'object' ? s.completed : {};
    // Старые записи не знали о подсказках. Считаем урок освоенным без
    // подсказок, только если он был сдан без ошибок (score === total).
    Object.keys(s.completed).forEach(function (id) {
      const rec = s.completed[id];
      if (!rec || typeof rec !== 'object' || rec.noHelp != null) return;
      const total = Number(rec.total) || 0;
      const best = Math.max(Number(rec.score) || 0, Number(rec.best) || 0);
      rec.noHelp = total > 0 && best >= total;
    });
    s.lessonHistory = Array.isArray(s.lessonHistory)
      ? s.lessonHistory.filter(function (item) { return item && item.lessonId && item.date; })
      : [];
    s.srs = s.srs && typeof s.srs === 'object' ? s.srs : {};
    s.favorites = s.favorites && typeof s.favorites === 'object' && !Array.isArray(s.favorites) ? s.favorites : {};
    s.customEntries = s.customEntries && typeof s.customEntries === 'object' && !Array.isArray(s.customEntries) ? s.customEntries : {};
    s.userName = normalizeUserName(s.userName);
    s.mistakeCounts = s.mistakeCounts && typeof s.mistakeCounts === 'object' && !Array.isArray(s.mistakeCounts)
      ? s.mistakeCounts
      : {};
    if (!s.daily || s.daily.date !== dateStr()) s.daily = { date: dateStr(), xp: 0, newLessons: 0 };
    s.updatedAt = Number(s.updatedAt) || 0;
    reconcileStreakState(s);
    return s;
  }

  // Серия не сбрасывается, пока её покрывают купленные заморозки дня.
  // Сами заморозки списываются в addXp(), когда пользователь возвращается.
  function reconcileStreakState(target) {
    if (!target || !target.streak || !target.lastStudyDate) return;
    const today = dateStr();
    if (target.lastStudyDate >= today) return;
    const missedDays = Math.max(0, dayGap(target.lastStudyDate, today) - 1);
    const freezes = Math.max(0, Math.floor(Number(target.bonuses && target.bonuses.freezes) || 0));
    if (missedDays > freezes) target.streak = 0;
  }

  function saveState() {
    state.updatedAt = Date.now();
    let json = '';
    try {
      json = JSON.stringify(state);
      localStorage.setItem(STORAGE_KEY, json);
    } catch (e) { /* хранилище недоступно */ }
    if (json) cloudPushProgress(json);
  }

  /* ---------- Telegram CloudStorage и бэкап ---------- */

  const TG_KEY_PROGRESS = 'sveiki_progress';
  const TG_KEY_COUNT = 'sveiki_p_count';
  const TG_CHUNK_PREFIX = 'sveiki_p_';
  const TG_MAX_BYTES = 4000;

  function tgCloud() {
    try {
      return (window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.CloudStorage) || null;
    } catch (e) { return null; }
  }

  function utf8CharBytes(ch) {
    const cp = ch.codePointAt(0);
    if (cp < 0x80) return 1;
    if (cp < 0x800) return 2;
    if (cp < 0x10000) return 3;
    return 4;
  }

  function utf8ByteLength(str) {
    let n = 0;
    for (const ch of Array.from(str)) n += utf8CharBytes(ch);
    return n;
  }

  // При длинной строке (>4000 символов или >4000 байт) режем на чанки для лимита 4096 байт.
  function splitCloudChunks(str) {
    if (str.length <= 4000 && utf8ByteLength(str) <= TG_MAX_BYTES) return [str];
    const parts = [];
    let cur = '';
    let bytes = 0;
    for (const ch of Array.from(str)) {
      const b = utf8CharBytes(ch);
      if (bytes + b > TG_MAX_BYTES && cur) {
        parts.push(cur);
        cur = '';
        bytes = 0;
      }
      cur += ch;
      bytes += b;
    }
    if (cur) parts.push(cur);
    return parts;
  }

  function tgCloudGet(cs, key) {
    return new Promise(function (resolve) {
      try {
        cs.getItem(key, function (err, value) {
          resolve(err ? null : (value == null ? null : String(value)));
        });
      } catch (e) { resolve(null); }
    });
  }

  function tgCloudSet(cs, key, value) {
    return new Promise(function (resolve) {
      try {
        cs.setItem(key, value, function () { resolve(); });
      } catch (e) { resolve(); }
    });
  }

  let cloudPushChain = Promise.resolve();

  function cloudPushProgress(jsonStr) {
    const cs = tgCloud();
    if (!cs) return;
    cloudPushChain = cloudPushChain.then(function () {
      const parts = splitCloudChunks(jsonStr);
      let chain = Promise.resolve();
      if (parts.length <= 1) {
        chain = chain.then(function () { return tgCloudSet(cs, TG_KEY_PROGRESS, jsonStr); });
        chain = chain.then(function () { return tgCloudSet(cs, TG_KEY_COUNT, '0'); });
      } else {
        parts.forEach(function (part, i) {
          chain = chain.then(function () { return tgCloudSet(cs, TG_CHUNK_PREFIX + i, part); });
        });
        chain = chain.then(function () { return tgCloudSet(cs, TG_KEY_COUNT, String(parts.length)); });
      }
      return chain;
    }).catch(function () {});
  }

  function cloudFetchProgress() {
    const cs = tgCloud();
    if (!cs) return Promise.resolve(null);
    return tgCloudGet(cs, TG_KEY_COUNT).then(function (countRaw) {
      const count = parseInt(countRaw || '0', 10) || 0;
      if (count > 0) {
        let chain = Promise.resolve([]);
        for (let i = 0; i < count; i++) {
          (function (idx) {
            chain = chain.then(function (parts) {
              return tgCloudGet(cs, TG_CHUNK_PREFIX + idx).then(function (part) {
                if (part == null) throw new Error('missing cloud chunk');
                parts.push(part);
                return parts;
              });
            });
          })(i);
        }
        return chain.then(function (parts) { return parts.join(''); });
      }
      return tgCloudGet(cs, TG_KEY_PROGRESS);
    }).then(function (raw) {
      if (!raw) return null;
      try {
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
      } catch (e) { return null; }
    });
  }

  function progressMetrics(obj) {
    return {
      completed: obj && obj.completed && typeof obj.completed === 'object' ? Object.keys(obj.completed).length : 0,
      words: obj && obj.srs && typeof obj.srs === 'object' ? Object.keys(obj.srs).length : 0,
      updatedAt: Number(obj && obj.updatedAt) || 0
    };
  }

  function applyProgressObject(obj, message) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(obj)); } catch (e) { /* ignore */ }
    const next = loadState();
    Object.keys(state).forEach(function (k) { delete state[k]; });
    Object.assign(state, next);
    applyTheme(state.settings.theme);
    syncAiSettingsInputs();
    renderRoute();
    if (message) toast(message);
  }

  function initCloudSync() {
    if (!tgCloud()) return;
    cloudFetchProgress().then(function (cloud) {
      if (!cloud) return;
      const c = progressMetrics(cloud);
      const l = progressMetrics(state);
      const cloudNewer = c.updatedAt > l.updatedAt;
      const cloudMore = c.completed > l.completed || c.words > l.words;
      if (!cloudNewer && !cloudMore) return;
      applyProgressObject(cloud, 'Прогресс синхронизирован из Telegram');
    }).catch(function () {});
  }

  function downloadBackup() {
    saveState();
    try {
      // Личный API-ключ не попадает в скачиваемый файл: он хранится только
      // в localStorage и Telegram CloudStorage.
      const backup = JSON.parse(JSON.stringify(state));
      if (backup.settings) delete backup.settings.aiApiKey;
      const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'sveiki-backup.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      toast('Файл sveiki-backup.json сохранён');
    } catch (e) { toast('Не удалось скачать файл'); }
  }

  function importBackupFile(file) {
    const reader = new FileReader();
    reader.onload = function () {
      let parsed = null;
      try { parsed = JSON.parse(String(reader.result || '')); } catch (e) { parsed = null; }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        toast('Файл не похож на бэкап прогресса');
        return;
      }
      // Настройки ИИ не импортируем из файла: ключ должен оставаться
      // локальным или приходить через Telegram CloudStorage.
      parsed.settings = Object.assign(
        {},
        parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {},
        {
          aiProvider: normalizeAiProvider(state.settings && state.settings.aiProvider),
          aiApiKey: sanitizeAiKey(state.settings && state.settings.aiApiKey)
        }
      );
      applyProgressObject(parsed, '');
      saveState();
      toast(tgCloud() ? 'Прогресс загружен и отправлен в Telegram' : 'Прогресс загружен');
    };
    reader.onerror = function () { toast('Не удалось прочитать файл'); };
    reader.readAsText(file);
  }

  const state = loadState();
  let lessonSession = null;
  let lessonIntroState = null;
  let reviewSession = null;
  let weeklySession = null;
  let xpShopOpen = false;
  let toastTimer = null;
  registerCustomEntries();

  function addXp(amount) {
    if (!amount) return;
    const daily = ensureDaily();
    const today = daily.date;
    daily.xp += amount;
    state.xp += amount;
    if (state.lastStudyDate !== today) {
      const missedDays = state.lastStudyDate ? Math.max(0, dayGap(state.lastStudyDate, today) - 1) : 0;
      if (missedDays > 0) {
        const freezes = state.bonuses ? Number(state.bonuses.freezes) || 0 : 0;
        if (freezes >= missedDays) {
          state.bonuses.freezes = freezes - missedDays;
          state.streak = (state.streak || 0) + 1;
          toast('Заморозка дня сохранила серию — ' + state.streak + ' ' +
            pluralRu(state.streak, ['день', 'дня', 'дней']) + ' подряд');
        } else {
          state.streak = 1;
        }
      } else {
        state.streak = (state.lastStudyDate === addDays(today, -1) || state.lastStudyDate === today)
          ? (state.streak || 0) + 1
          : 1;
      }
      state.lastStudyDate = today;
    }
    saveState();
  }

  function extraLessonActiveToday() {
    return !!(state.bonuses && state.bonuses.extraLessonDate === dateStr());
  }

  function dailyLessonLimit() {
    return DAILY_NEW_LESSON_LIMIT + (extraLessonActiveToday() ? 1 : 0);
  }

  function hintTokensCount() {
    return state.bonuses ? Math.max(0, Math.floor(Number(state.bonuses.hintTokens) || 0)) : 0;
  }

  function consumeHintToken() {
    const count = hintTokensCount();
    if (count <= 0) return false;
    state.bonuses.hintTokens = count - 1;
    saveState();
    return true;
  }

  function buyBonus(kind) {
    const item = BONUS_SHOP[kind];
    if (!item) return;
    if (kind === 'extra' && extraLessonActiveToday()) {
      toast('Бонус «+1 урок» уже активен сегодня');
      return;
    }
    if (state.xp < item.price) {
      toast('Не хватает XP: нужно ещё ' + (item.price - state.xp));
      return;
    }
    state.xp -= item.price;
    if (!state.bonuses) state.bonuses = { freezes: 0, hintTokens: 0, extraLessonDate: null };
    if (kind === 'freeze') state.bonuses.freezes = (Number(state.bonuses.freezes) || 0) + 1;
    else if (kind === 'hint') state.bonuses.hintTokens = (Number(state.bonuses.hintTokens) || 0) + 1;
    else if (kind === 'extra') state.bonuses.extraLessonDate = dateStr();
    saveState();
    toast(item.title + ' — куплено');
    if (xpShopOpen) renderHome();
  }

  function hintTicketButtonHtml(id) {
    const count = hintTokensCount();
    if (!count) return '';
    return '<button type="button" class="btn btn-ghost btn-small" id="' + id +
      '" title="Жетон подсказки: ' + count + ' в запасе">Жетон подсказки (' + count + ')</button>';
  }

  function todayXp() {
    return ensureDaily().xp;
  }

  function ensureDaily() {
    const today = dateStr();
    if (!state.daily || state.daily.date !== today) {
      state.daily = { date: today, xp: 0, newLessons: 0 };
    } else {
      state.daily.xp = Number(state.daily.xp) || 0;
      state.daily.newLessons = Number(state.daily.newLessons) || 0;
    }
    return state.daily;
  }

  function todayNewLessons() {
    const today = dateStr();
    return state.daily && state.daily.date === today ? (Number(state.daily.newLessons) || 0) : 0;
  }

  function recordNewLessonToday() {
    const daily = ensureDaily();
    daily.newLessons = (Number(daily.newLessons) || 0) + 1;
    saveState();
    return daily.newLessons;
  }

  function completedCount() {
    return LESSONS.filter(function (l) { return !!state.completed[l.id]; }).length;
  }

  function isLessonUnlocked(index) {
    if (index <= 0) return true;
    const prev = LESSONS[index - 1];
    return !!(prev && state.completed[prev.id]);
  }

  function nextLesson() {
    for (let i = 0; i < LESSONS.length; i++) {
      if (!state.completed[LESSONS[i].id] && isLessonUnlocked(i)) return LESSONS[i];
    }
    return null;
  }

  function isCurrentLesson(lesson) {
    if (state.completed[lesson.id]) return false;
    if (!isLessonUnlocked(lesson.index)) return false;
    for (let i = 0; i < lesson.index; i++) {
      if (!state.completed[LESSONS[i].id]) return false;
    }
    return true;
  }

  function dueEntries() {
    const now = Date.now();
    return CATALOG.filter(function (entry) {
      const rec = state.srs[entry.id];
      return rec && rec.due <= now;
    });
  }

  function learnedEntries() {
    return CATALOG.filter(function (entry) { return !!state.srs[entry.id]; });
  }

  /* ---------- Пользовательские слова, избранное и ручной ввод ---------- */

  function customEntryId(token) {
    const key = String(token || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-zāčēģīķļņšūžа-яё0-9]/g, '');
    return CUSTOM_ENTRY_PREFIX + (key || 'word');
  }

  function registerCustomEntries() {
    const map = state.customEntries && typeof state.customEntries === 'object' ? state.customEntries : {};
    Object.keys(map).forEach(function (id) {
      const saved = map[id];
      if (!saved || !saved.lv || ENTRY_BY_ID[id]) return;
      const entry = {
        id: id,
        lv: String(saved.lv),
        ru: String(saved.ru || ''),
        transcription: String(saved.transcription || ''),
        kind: saved.kind === 'phrase' ? 'phrase' : 'word',
        lessonId: saved.lessonId || '',
        lessonTitle: saved.lessonTitle || 'Мои слова',
        unitTitle: saved.unitTitle || '',
        level: normalizeLevel(saved.level),
        category: saved.category || 'База',
        custom: true
      };
      ENTRY_BY_ID[id] = entry;
      CATALOG.push(entry);
    });
  }

  function getOrCreateCustomEntry(token, options) {
    const text = String(token || '').trim();
    if (!text) return null;
    const opts = options || {};
    const id = customEntryId(text);
    if (ENTRY_BY_ID[id]) {
      const existing = ENTRY_BY_ID[id];
      // Если слово добавили ранее без перевода, дополняем карточку, когда
      // перевод удалось найти в данных приложения.
      if (existing.custom && opts.ru && !existing.ru) {
        existing.ru = String(opts.ru);
        if (opts.transcription && !existing.transcription) existing.transcription = String(opts.transcription);
        state.customEntries[id] = Object.assign({}, state.customEntries[id], {
          ru: existing.ru,
          transcription: existing.transcription || ''
        });
        saveState();
      }
      return existing;
    }
    const parent = opts.parentEntry || null;
    const lesson = opts.lessonId && LESSON_BY_ID[opts.lessonId] ? LESSON_BY_ID[opts.lessonId] : null;
    const ru = opts.ru != null ? String(opts.ru) : (parent && parent.ru ? parent.ru : '');
    const transcription = opts.transcription != null
      ? String(opts.transcription)
      : (parent && parent.transcription ? parent.transcription : '');
    const entry = {
      id: id,
      lv: text,
      ru: ru,
      transcription: transcription,
      kind: opts.kind || (/\s/.test(text) ? 'phrase' : 'word'),
      lessonId: lesson ? lesson.id : (parent ? parent.lessonId : ''),
      lessonTitle: lesson ? lesson.title : (parent ? parent.lessonTitle : 'Мои слова'),
      unitTitle: lesson ? lesson.unitTitle : (parent ? parent.unitTitle : ''),
      level: normalizeLevel(lesson ? lesson.level : (parent ? parent.level : 'A0')),
      category: lesson ? lesson.category : (parent ? parent.category : 'База'),
      custom: true
    };
    if (!state.customEntries || typeof state.customEntries !== 'object' || Array.isArray(state.customEntries)) {
      state.customEntries = {};
    }
    state.customEntries[id] = {
      lv: entry.lv, ru: entry.ru, transcription: entry.transcription,
      kind: entry.kind, lessonId: entry.lessonId, lessonTitle: entry.lessonTitle,
      unitTitle: entry.unitTitle, level: entry.level, category: entry.category
    };
    ENTRY_BY_ID[id] = entry;
    if (CATALOG.indexOf(entry) === -1) CATALOG.push(entry);
    return entry;
  }

  function wordLookupKey(value) {
    return stripDiacritics(normalizeText(value));
  }

  function lexicalTokenKey(value) {
    const tokens = normalizedWords(value);
    if (tokens.length !== 1) return '';
    return tokens[0].replace(/[^a-z]/g, '');
  }

  function commonPrefixLength(a, b) {
    let i = 0;
    while (i < a.length && i < b.length && a.charAt(i) === b.charAt(i)) i += 1;
    return i;
  }

  function formsLookSimilar(a, b) {
    const left = lexicalTokenKey(a);
    const right = lexicalTokenKey(b);
    if (!left || !right) return false;
    if (left === right) return true;
    const common = commonPrefixLength(left, right);
    if (common < 4) return false;
    return common / Math.max(left.length, right.length) >= 0.6;
  }

  // Ищет словарную форму по первым 4–5 буквам основы: pienu → piens.
  function findStemMatch(text) {
    const input = lexicalTokenKey(text);
    if (!input || input.length < 4) return null;
    let best = null;
    const seen = Object.create(null);
    function consider(lv, ru, transcription, entry) {
      if (!ru) return;
      const candidate = lexicalTokenKey(lv);
      if (!candidate || candidate === input || seen[candidate]) return;
      if (!formsLookSimilar(input, candidate)) return;
      seen[candidate] = true;
      const common = commonPrefixLength(input, candidate);
      const score = common * 100 + (common / Math.max(input.length, candidate.length)) * 10;
      if (!best || score > best.score) {
        best = {
          lv: lv,
          ru: ru,
          transcription: transcription || '',
          entry: entry || null,
          score: score
        };
      }
    }
    CATALOG.forEach(function (entry) {
      if (entry.kind === 'word') consider(entry.lv, entry.ru, entry.transcription, entry);
    });
    const lookup = getAppDataLookup();
    Object.keys(lookup.byLv).forEach(function (key) {
      const record = lookup.byLv[key];
      consider(record.lv, record.ru, record.transcription, null);
    });
    return best;
  }

  // Подбирает фразу урока, в которой встречается слово (в том числе в
  // косвенной форме), вместе с её переводом.
  function findContextPhrase(text, lessonId) {
    const target = lexicalTokenKey(text);
    if (!target) return null;
    let best = null;
    const seenPhrases = Object.create(null);
    function consider(phrase, ru, candidateLessonId) {
      if (!phrase || !ru) return;
      const phraseKey = normalizeText(phrase);
      if (!phraseKey) return;
      const dedupeKey = phraseKey + '|' + (candidateLessonId || '');
      if (seenPhrases[dedupeKey]) return;
      seenPhrases[dedupeKey] = true;
      const tokens = normalizedWords(phrase);
      if (tokens.length < 2) return;
      let exact = false;
      let similar = false;
      for (let i = 0; i < tokens.length; i++) {
        const token = tokens[i].replace(/[^a-z]/g, '');
        if (token === target) {
          exact = true;
          break;
        }
        if (formsLookSimilar(tokens[i], target)) similar = true;
      }
      if (!exact && !similar) return;
      const sameLesson = !!lessonId && candidateLessonId === lessonId;
      const score = (exact ? 20 : 10) + (sameLesson ? 5 : 0);
      if (!best || score > best.score) {
        best = {
          lv: phrase,
          ru: ru,
          lessonId: candidateLessonId || '',
          score: score
        };
      }
    }
    CATALOG.forEach(function (entry) {
      if (entry.kind === 'phrase') consider(entry.lv, entry.ru, entry.lessonId);
    });
    LESSONS.forEach(function (lesson) {
      (lesson.dialogues || []).forEach(function (dialogue) {
        (dialogue.steps || []).forEach(function (step) {
          if (step.speaker === 'npc' && step.lv && step.ru) {
            consider(step.lv, step.ru, lesson.id);
          }
        });
      });
    });
    return best;
  }

  function resolveEntryMeaning(entry) {
    if (!entry) return { ru: '', transcription: '', context: null };
    let ru = String(entry.ru || '').trim();
    let transcription = entry.transcription || '';
    const glossary = commonWordGloss(entry.lv);
    if (glossary) {
      ru = glossary;
    } else if (!ru) {
      const stem = findStemMatch(entry.lv);
      if (stem && stem.ru) {
        ru = stem.ru;
        if (!transcription) transcription = stem.transcription || '';
      }
    }
    const context = findContextPhrase(entry.lv, entry.lessonId || '');
    return { ru: ru, transcription: transcription, context: context };
  }

  function findCatalogEntryForText(text) {
    const key = wordLookupKey(text);
    if (!key) return null;
    const isRussian = /[а-яё]/i.test(String(text || ''));
    for (let i = 0; i < CATALOG.length; i++) {
      const entry = CATALOG[i];
      if (wordLookupKey(entry.lv) === key) return entry;
      if (isRussian && wordLookupKey(entry.ru) === key) return entry;
    }
    return null;
  }

  let appDataLookup = null;

  // Ищет переводы и транскрипции во всём загруженном APP_DATA, включая
  // словари и фразы, которые не попали в каталог уроков.
  function getAppDataLookup() {
    if (appDataLookup) return appDataLookup;
    const byLv = Object.create(null);
    const byRu = Object.create(null);
    const seen = typeof WeakSet === 'function' ? new WeakSet() : null;
    const stack = [{ value: DATA, depth: 0 }];
    while (stack.length) {
      const item = stack.pop();
      const value = item.value;
      if (!value || typeof value !== 'object') continue;
      if (seen) {
        if (seen.has(value)) continue;
        seen.add(value);
      }
      if (Array.isArray(value)) {
        if (item.depth < 8) {
          for (let i = 0; i < value.length; i++) {
            stack.push({ value: value[i], depth: item.depth + 1 });
          }
        }
        continue;
      }
      const lv = pickFirstString(value, ['lv', 'word', 'latvian', 'text']);
      const ru = pickFirstString(value, ['ru', 'translation', 'russian', 'meaning']);
      if (lv && ru) {
        const record = {
          lv: lv,
          ru: ru,
          transcription: pickFirstString(value, ['transcription', 'transcriptionRu', 'ipa'])
        };
        const lvKey = wordLookupKey(lv);
        const ruKey = wordLookupKey(ru);
        if (lvKey && !byLv[lvKey]) byLv[lvKey] = record;
        if (ruKey && !byRu[ruKey]) byRu[ruKey] = record;
      }
      if (item.depth < 8) {
        Object.keys(value).forEach(function (key) {
          const child = value[key];
          if (child && typeof child === 'object') {
            stack.push({ value: child, depth: item.depth + 1 });
          }
        });
      }
    }
    appDataLookup = { byLv: byLv, byRu: byRu };
    return appDataLookup;
  }

  // Возвращает готовую карточку из каталога либо найденные в APP_DATA
  // перевод/транскрипцию. Если совпадения нет — сохраняем введённый текст.
  function resolveUnknownWord(text, lessonId) {
    const key = wordLookupKey(text);
    if (!key) return null;
    const catalogEntry = findCatalogEntryForText(text);
    if (catalogEntry) {
      let ru = catalogEntry.ru || commonWordGloss(catalogEntry.lv) || '';
      const stem = !ru ? findStemMatch(catalogEntry.lv) : null;
      if (stem && stem.ru) ru = stem.ru;
      return {
        entry: catalogEntry,
        lv: catalogEntry.lv,
        ru: ru,
        transcription: catalogEntry.transcription || toRussianTranscription(catalogEntry.lv),
        context: findContextPhrase(catalogEntry.lv, lessonId || catalogEntry.lessonId || ''),
        stem: stem ? stem.lv : null
      };
    }
    const lookup = getAppDataLookup();
    const record = lookup.byLv[key] || lookup.byRu[key] || null;
    if (record) {
      return {
        entry: null,
        lv: record.lv,
        ru: record.ru || commonWordGloss(record.lv) || '',
        transcription: record.transcription || toRussianTranscription(record.lv),
        context: findContextPhrase(record.lv, lessonId || '')
      };
    }
    const stem = findStemMatch(text);
    if (stem) {
      const original = String(text || '').trim();
      return {
        entry: null,
        lv: original,
        ru: commonWordGloss(original) || stem.ru || '',
        transcription: toRussianTranscription(original),
        context: findContextPhrase(original, lessonId || ''),
        stem: stem.lv
      };
    }
    const original = String(text || '').trim();
    return {
      entry: null,
      lv: original,
      ru: commonWordGloss(original) || '',
      transcription: toRussianTranscription(original),
      context: findContextPhrase(original, lessonId || '')
    };
  }

  function ensureReviewEntry(found, options) {
    if (!found) return null;
    const opts = options || {};
    if (found.entry) {
      const existing = found.entry;
      if (existing.custom && !existing.ru && found.ru) {
        return getOrCreateCustomEntry(existing.lv, {
          ru: found.ru,
          transcription: found.transcription || existing.transcription || '',
          lessonId: existing.lessonId || opts.lessonId || '',
          parentEntry: opts.parentEntry || null,
          kind: existing.kind
        });
      }
      return existing;
    }
    return getOrCreateCustomEntry(found.lv, {
      ru: found.ru || '',
      transcription: found.transcription || '',
      lessonId: opts.lessonId || '',
      parentEntry: opts.parentEntry || null
    });
  }

  function addWordToReview(word, lessonId) {
    const found = resolveUnknownWord(word, lessonId || '');
    if (!found) return null;
    const entry = ensureReviewEntry(found, { lessonId: lessonId || '' });
    if (!entry) return null;
    if (isEntrySavedForReview(entry.id)) {
      toast('Слово уже добавлено в повторение');
      return entry;
    }
    addEntryToReview(entry);
    toast('Добавлено в повторение и избранное');
    return entry;
  }

  function isFavoriteEntry(id) {
    return !!(id && state.favorites && state.favorites[id]);
  }

  function isEntrySavedForReview(id) {
    return !!(id && state.favorites && state.favorites[id] && state.srs && state.srs[id]);
  }

  function favoriteButtonHtml(entryId, label, extraClass) {
    const fav = isFavoriteEntry(entryId);
    const title = fav ? 'Убрать из избранного' : 'В избранное';
    return '<button class="fav-btn' + (fav ? ' active' : '') + (extraClass ? ' ' + extraClass : '') + '"' +
      ' type="button" data-favorite="' + esc(entryId) + '" data-favorite-label="' + esc(label || '') + '"' +
      ' aria-pressed="' + (fav ? 'true' : 'false') + '"' +
      ' title="' + title + '" aria-label="' + title + (label ? ': ' + esc(label) : '') + '">' +
      (fav ? '★' : '☆') + '</button>';
  }

  function addEntryToReview(entry) {
    if (!entry || !entry.id) return;
    if (!state.favorites || typeof state.favorites !== 'object' || Array.isArray(state.favorites)) state.favorites = {};
    state.favorites[entry.id] = true;
    if (!state.srs || typeof state.srs !== 'object') state.srs = {};
    const now = Date.now();
    if (state.srs[entry.id]) {
      state.srs[entry.id].due = now;
      state.srs[entry.id].box = 0;
    } else {
      state.srs[entry.id] = { box: 0, due: now, reps: 0, lapses: 0, learnedAt: now };
    }
    saveState();
  }

  function toggleFavorite(id) {
    if (!id) return;
    if (!state.favorites || typeof state.favorites !== 'object' || Array.isArray(state.favorites)) state.favorites = {};
    if (state.favorites[id]) delete state.favorites[id];
    else state.favorites[id] = true;
    saveState();
    refreshFavoriteUI(id);
    if (lessonSession && lessonSession.feedback) renderLessonSession();
    else if (weeklySession && weeklySession.feedback) renderWeeklySession();
  }

  function refreshFavoriteUI(entryId) {
    document.querySelectorAll('[data-favorite]').forEach(function (btn) {
      if (btn.getAttribute('data-favorite') !== entryId) return;
      const fav = isFavoriteEntry(entryId);
      btn.classList.toggle('active', fav);
      btn.textContent = fav ? '★' : '☆';
      btn.setAttribute('aria-pressed', fav ? 'true' : 'false');
      const label = fav ? 'Убрать из избранного' : 'В избранное';
      btn.title = label;
      const baseLabel = btn.getAttribute('data-favorite-label') || '';
      btn.setAttribute('aria-label', label + (baseLabel ? ': ' + baseLabel : ''));
    });
    if (document.getElementById('phraseList')) {
      renderPhrasebookList(phrasebookQuery);
      return;
    }
    if (document.getElementById('dictList')) {
      const input = document.getElementById('dictSearch');
      renderDictionaryList(input ? input.value : dictionaryQuery);
    }
  }

  function recordTypedAttempt(correct, usedHint) {
    if (!state.stats) state.stats = {};
    state.stats.typedAttempts = (state.stats.typedAttempts || 0) + 1;
    if (correct && !usedHint) state.stats.typedNoHintCorrect = (state.stats.typedNoHintCorrect || 0) + 1;
  }

  function entryMistakeCount(entry) {
    if (!entry || !entry.id) return 0;
    const counts = state.mistakeCounts && typeof state.mistakeCounts === 'object' ? state.mistakeCounts : {};
    const recorded = Math.max(0, Math.floor(Number(counts[entry.id]) || 0));
    const rec = state.srs && state.srs[entry.id] ? state.srs[entry.id] : null;
    const lapses = rec ? Math.max(0, Math.floor(Number(rec.lapses) || 0)) : 0;
    return Math.min(12, recorded + Math.min(6, lapses));
  }

  function entryMistakeWeight(entry) {
    return 1 + entryMistakeCount(entry) * 3;
  }

  function recordEntryMistake(entry) {
    if (!entry || !entry.id) return;
    if (!state.mistakeCounts || typeof state.mistakeCounts !== 'object' || Array.isArray(state.mistakeCounts)) {
      state.mistakeCounts = {};
    }
    const current = Math.max(0, Math.floor(Number(state.mistakeCounts[entry.id]) || 0));
    state.mistakeCounts[entry.id] = Math.min(20, current + 1);
  }

  function ratio(part, total) {
    return total > 0 ? Math.max(0, Math.min(1, part / total)) : 0;
  }

  function masteredLessonProgress(level) {
    const lessons = LESSONS.filter(function (lesson) { return lesson.level === level; });
    const done = lessons.filter(function (lesson) {
      const rec = state.completed[lesson.id];
      return !!(rec && rec.noHelp === true);
    }).length;
    return { total: lessons.length, done: done, share: ratio(done, lessons.length) };
  }

  // Результат последнего недельного теста. Если в старом сохранении нет
  // lastWeeklyTestResult, берём накопленные weeklyCorrect / weeklyTotal.
  function latestWeeklyExam() {
    const result = state.lastWeeklyTestResult;
    if (result && Number(result.total) > 0) {
      const correct = Math.max(0, Number(result.correct) || 0);
      const total = Math.max(1, Number(result.total) || 0);
      return {
        has: true,
        correct: correct,
        total: total,
        share: ratio(correct, total),
        date: result.date || state.lastWeeklyTest || null
      };
    }
    if (state.lastWeeklyTest && state.stats && Number(state.stats.weeklyTotal) > 0) {
      const correct = Math.max(0, Number(state.stats.weeklyCorrect) || 0);
      const total = Math.max(1, Number(state.stats.weeklyTotal) || 0);
      return {
        has: true,
        correct: correct,
        total: total,
        share: ratio(correct, total),
        date: state.lastWeeklyTest
      };
    }
    return { has: false, correct: 0, total: 0, share: 0, date: null };
  }

  // Честный уровень: учитываются только два независимых фактора —
  // результат недельного экзамена и уроки, освоенные без подсказок.
  // XP, количество слов и «набитая» точность на уровень не влияют.
  function computeRealLevel() {
    const a0 = masteredLessonProgress('A0');
    const a1 = masteredLessonProgress('A1');
    const a2 = masteredLessonProgress('A2');
    const components = [];
    const totalLessonWeight = (a0.total ? 25 : 0) + (a1.total ? 30 : 0) + (a2.total ? 20 : 0);
    let lessonWeighted = 0;
    if (a0.total) {
      lessonWeighted += 25 * a0.share;
      components.push({ key: 'A0', label: 'Уроки A0 без подсказок', value: a0.share, detail: a0.done + '/' + a0.total });
    }
    if (a1.total) {
      lessonWeighted += 30 * a1.share;
      components.push({ key: 'A1', label: 'Уроки A1 без подсказок', value: a1.share, detail: a1.done + '/' + a1.total });
    }
    if (a2.total) {
      lessonWeighted += 20 * a2.share;
      components.push({ key: 'A2', label: 'Уроки A2 без подсказок', value: a2.share, detail: a2.done + '/' + a2.total });
    }
    let lessonShare = totalLessonWeight ? lessonWeighted / totalLessonWeight : 0;
    if (!totalLessonWeight) {
      const allDone = LESSONS.filter(function (lesson) {
        const rec = state.completed[lesson.id];
        return !!(rec && rec.noHelp === true);
      }).length;
      lessonShare = ratio(allDone, LESSONS.length);
      components.push({ key: 'lessons', label: 'Уроки без подсказок', value: lessonShare, detail: allDone + '/' + LESSONS.length });
    }
    const exam = latestWeeklyExam();
    components.push({
      key: 'exam',
      label: 'Недельный тест',
      value: exam.share,
      detail: exam.has ? exam.correct + '/' + exam.total + ' · ' + Math.round(exam.share * 100) + '%' : 'ещё не пройден'
    });
    // Уровень подтверждается только когда высоки оба показателя:
    // слабый экзамен не даст подняться даже за все уроки, а мало уроков
    // не даст подняться даже за идеальный экзамен.
    const score = Math.min(lessonShare, exam.share) * 100;
    let current = REAL_LEVEL_STEPS[0];
    let next = null;
    for (let i = 0; i < REAL_LEVEL_STEPS.length; i++) {
      if (score >= REAL_LEVEL_STEPS[i].min) {
        current = REAL_LEVEL_STEPS[i];
        next = REAL_LEVEL_STEPS[i + 1] || null;
      }
    }
    let progress = 1;
    if (next) {
      const span = next.min - current.min;
      progress = span > 0 ? Math.max(0, Math.min(1, (score - current.min) / span)) : 1;
    }
    return {
      score: score,
      level: current.key,
      next: next ? next.key : null,
      progress: progress,
      components: components,
      a0: a0,
      a1: a1,
      a2: a2,
      lessonPct: Math.round(lessonShare * 100),
      examPct: Math.round(exam.share * 100),
      exam: exam
    };
  }

  function formatDateRu(value) {
    const parts = String(value || '').split('-');
    if (parts.length !== 3) return String(value || '');
    return parts[2] + '.' + parts[1] + '.' + parts[0];
  }

  function isWeeklyTestDue() {
    if (!state.lastWeeklyTest) return true;
    return addDays(state.lastWeeklyTest, WEEKLY_TEST_INTERVAL_DAYS) <= dateStr();
  }

  function weeklyTestAvailable() {
    return completedCount() > 0 && CATALOG.length > 0;
  }

  function recentLessonIds(days) {
    const cutoff = addDays(dateStr(), -(days || WEEKLY_TEST_INTERVAL_DAYS));
    const ids = {};
    (state.lessonHistory || []).forEach(function (item) {
      if (item && item.lessonId && item.date && item.date >= cutoff) ids[item.lessonId] = true;
    });
    Object.keys(state.completed || {}).forEach(function (id) {
      const rec = state.completed[id];
      if (rec && rec.date && rec.date >= cutoff) ids[id] = true;
    });
    return Object.keys(ids).filter(function (id) { return !!LESSON_BY_ID[id]; });
  }

  function entriesFromLessonIds(lessonIds) {
    const words = [];
    const phrases = [];
    const seen = {};
    (lessonIds || []).forEach(function (id) {
      const lesson = LESSON_BY_ID[id];
      if (!lesson) return;
      (lesson.entries || []).forEach(function (entry) {
        if (seen[entry.id]) return;
        seen[entry.id] = true;
        if (entry.kind === 'phrase') phrases.push(entry);
        else words.push(entry);
      });
    });
    return shuffle(words).concat(shuffle(phrases));
  }

  function unknownWordFormHtml(lessonId, parentId) {
    return '<form class="unknown-word-form" data-unknown-word-form' +
        ' data-lesson-id="' + esc(lessonId || '') + '"' +
        ' data-parent-id="' + esc(parentId || '') + '" autocomplete="off">' +
      '<label class="unknown-word-label" for="unknownWordInput">Не знали слово? Добавьте его в повторение</label>' +
      '<div class="unknown-word-row">' +
        '<input class="unknown-word-input" id="unknownWordInput" type="text"' +
          ' placeholder="Впишите незнакомое слово или фразу" spellcheck="false"' +
          ' autocapitalize="off" autocomplete="off" aria-label="Незнакомое слово или фраза">' +
        '<button class="btn btn-secondary btn-small" type="submit">В повторение</button>' +
      '</div>' +
      '<div class="unknown-word-status" role="status" hidden></div>' +
    '</form>';
  }

  function addUnknownWordFromForm(form) {
    if (!form) return;
    const input = form.querySelector('.unknown-word-input');
    const status = form.querySelector('.unknown-word-status');
    const text = String(input && input.value || '').trim();
    if (!text) {
      toast('Впишите слово или фразу');
      if (input) input.focus();
      return;
    }
    const lessonId = form.getAttribute('data-lesson-id') || '';
    const parentId = form.getAttribute('data-parent-id') || '';
    const parent = parentId && ENTRY_BY_ID[parentId] ? ENTRY_BY_ID[parentId] : null;
    const found = resolveUnknownWord(text, lessonId);
    if (!found) return;
    const entry = ensureReviewEntry(found, { lessonId: lessonId, parentEntry: parent });
    if (!entry) return;
    const transcription = entry.transcription || found.transcription || toRussianTranscription(entry.lv);
    const description = entry.lv + (entry.ru ? ' — ' + entry.ru : '') +
      (transcription ? ' [' + transcription + ']' : '') +
      (!entry.ru && found.context && found.context.ru
        ? ' · контекст: ' + found.context.lv + ' — ' + found.context.ru
        : '');
    if (isEntrySavedForReview(entry.id)) {
      if (status) {
        status.hidden = false;
        status.textContent = '✓ Уже в избранном и в повторении: ' + description;
      }
      toast('Слово уже добавлено в повторение');
    } else {
      addEntryToReview(entry);
      if (status) {
        status.hidden = false;
        status.textContent = '✓ Добавлено в избранное и повторение: ' + description;
      }
      toast('Добавлено в повторение и избранное');
    }
    if (input) {
      input.value = '';
      input.focus();
    }
  }

  function wordOfDay() {
    const now = new Date();
    const start = new Date(now.getFullYear(), 0, 0);
    const day = Math.floor((now - start) / 86400000);
    return CATALOG[Math.abs(day) % CATALOG.length];
  }

  function toast(message) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 3400);
  }

  function hideWordInfo() {
    const el = document.getElementById('wordInfoPopover');
    if (el) el.classList.remove('show');
  }

  function showWordInfo(lvText, ru, lessonId) {
    let el = document.getElementById('wordInfoPopover');
    if (!el) {
      el = document.createElement('div');
      el.id = 'wordInfoPopover';
      el.className = 'word-info-popover';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-label', 'Перевод, произношение и синонимы');
      document.body.appendChild(el);
    }
    const word = String(lvText || '').trim();
    const found = resolveUnknownWord(word, lessonId || '');
    const context = found && found.context ? found.context : null;
    let translation = String(ru || (found && found.ru) || '').trim();
    let translationFromContext = false;
    const singleWord = normalizedWords(word).length === 1;
    if (!translation && context && context.ru && !singleWord) {
      translation = context.ru;
      translationFromContext = true;
    }
    const groups = findSynonymGroupsForWord(word);
    const existingEntry = (found && found.entry) ||
      ENTRY_BY_ID[customEntryId(found && found.lv ? found.lv : word)] ||
      null;
    const alreadySaved = !!(existingEntry && isEntrySavedForReview(existingEntry.id));

    const synonymsHtml = groups.length
      ? '<div class="word-info-synonyms">' +
          '<div class="word-info-section-title">Синонимы и вариации</div>' +
          groups.map(function (group) {
            return '<div class="synonym-group">' +
              '<div class="synonym-group-meaning">' + esc(group.translation || '') + '</div>' +
              '<div class="synonym-list">' +
                (group.words || []).map(function (synonym) {
                  return '<button class="synonym-chip" type="button" data-speak="' + esc(synonym) + '"' +
                    ' title="Прослушать: ' + esc(synonym) + '">' +
                    highlightLv(synonym) + ' <span aria-hidden="true">🔊</span>' +
                  '</button>';
                }).join('') +
              '</div>' +
            '</div>';
          }).join('') +
        '</div>'
      : '';

    const contextHtml = context
      ? '<div class="word-info-context">' +
          '<div class="word-info-section-title">Контекстная фраза</div>' +
          '<div class="word-info-context-lv">' +
            lvPhraseHtml(context.lv, { lessonId: context.lessonId || lessonId || '' }) +
          '</div>' +
          (context.ru && !translationFromContext
            ? '<div class="word-info-context-ru">' + esc(context.ru) + '</div>'
            : '') +
        '</div>'
      : '';

    el.innerHTML = '<button class="word-info-close" type="button" data-close-word-info aria-label="Закрыть" title="Закрыть">✕</button>' +
      '<div class="card-kicker">Слово и перевод</div>' +
      '<div class="word-info-lv">' + highlightLv(word) + '</div>' +
      (translation
        ? '<div class="word-info-ru">' + esc(translation) +
            (translationFromContext ? ' <span class="word-info-context-note">по контексту</span>' : '') +
          '</div>'
        : '') +
      '<div class="word-info-transcription">[' + esc(toRussianTranscription(word)) + ']</div>' +
      '<div class="word-info-hint">' + esc(phoneticHintText(word)) + '</div>' +
      synonymsHtml +
      contextHtml +
      '<div class="word-info-actions">' +
        '<button class="btn btn-secondary btn-small" type="button" data-speak="' + esc(word) + '">🔊 Прослушать</button>' +
        '<button class="btn btn-primary btn-small" type="button" data-add-review' +
          (alreadySaved ? ' disabled' : '') + '>' +
          (alreadySaved ? '✓ В повторении' : '+ В повторение') +
        '</button>' +
      '</div>';
    const addBtn = el.querySelector('[data-add-review]');
    if (addBtn && !alreadySaved) {
      addBtn.addEventListener('click', function () {
        const entry = addWordToReview(word, lessonId || '');
        if (!entry) return;
        addBtn.textContent = '✓ В повторении';
        addBtn.disabled = true;
      });
    }
    el.classList.add('show');
  }

  function celebrate() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const layer = document.createElement('div');
    layer.className = 'confetti-layer';
    layer.setAttribute('aria-hidden', 'true');
    const colors = ['#A6192E', '#F2A33A', '#2E8B57', '#2F6FED', '#E85D75', '#F7C948'];
    for (let i = 0; i < 44; i++) {
      const piece = document.createElement('span');
      piece.className = 'confetti-piece';
      piece.style.left = (Math.random() * 100) + 'vw';
      piece.style.background = colors[i % colors.length];
      piece.style.animationDelay = (Math.random() * 0.35) + 's';
      piece.style.animationDuration = (1.8 + Math.random() * 1.4) + 's';
      piece.style.setProperty('--drift', (Math.random() * 140 - 70) + 'px');
      piece.style.width = (6 + Math.random() * 6) + 'px';
      piece.style.height = (10 + Math.random() * 8) + 'px';
      layer.appendChild(piece);
    }
    document.body.appendChild(layer);
    setTimeout(function () { layer.remove(); }, 3800);
  }

  /* ---------- Навигация ---------- */

  function renderNav() {
    const nav = document.getElementById('mainNav');
    if (!nav) return;
    const hash = location.hash || '#/home';
    const due = dueEntries().length;
    nav.innerHTML = NAV_ITEMS.map(function (item) {
      const active = hash === item.hash || (item.hash === '#/lessons' && hash.indexOf('#/lesson/') === 0);
      const badge = item.hash === '#/review' && due > 0 ? '<span class="nav-badge">' + due + '</span>' : '';
      return '<a class="nav-link' + (active ? ' active' : '') + '" href="' + item.hash + '">' +
        uiIcon(item.icon) + '<span class="nav-label">' + esc(item.label) + '</span>' + badge +
      '</a>';
    }).join('');
    nav.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', function () {
        if (link.getAttribute('href') === location.hash) renderRoute();
      });
    });
    const btn = document.getElementById('audioToggle');
    if (btn) {
      const on = !!state.settings.autoSpeak;
      btn.innerHTML = uiIcon(on ? 'volume' : 'volumeOff');
      btn.title = on ? 'Автоозвучка включена' : 'Автоозвучка выключена';
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    const sfxBtn = document.getElementById('sfxToggle');
    if (sfxBtn) {
      const on = state.settings.soundFx !== false;
      sfxBtn.innerHTML = uiIcon(on ? 'bell' : 'bellOff');
      sfxBtn.title = on ? 'Звуковые эффекты включены' : 'Звуковые эффекты выключены';
      sfxBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    updateThemeToggle(state.settings.theme);
    renderLevelStats();
  }

  function renderLevelStats() {
    const el = document.getElementById('levelStats');
    if (!el) return;
    el.innerHTML = ACTIVE_LEVELS.map(function (level) {
      const levelLessons = LESSONS.filter(function (lesson) { return lesson.level === level; });
      const done = levelLessons.filter(function (lesson) { return !!state.completed[lesson.id]; }).length;
      return '<span class="level-stat level-stat-' + level.toLowerCase() + '" title="' + level + ': ' + done + ' из ' + levelLessons.length + ' уроков">' +
        '<b>' + level + ':</b> ' + done + '/' + levelLessons.length +
      '</span>';
    }).join(' ');
  }

  function renderRoute() {
    const hash = location.hash || '#/home';
    const app = document.getElementById('app');
    if (!app) return;
    lessonSession = null;
    reviewSession = null;
    missionSession = null;
    aiChatSession = null;
    if (hash !== '#/weekly-test') weeklySession = null;
    xpShopOpen = false;
    signsSession = null;
    blitzSession = null;
    clearBlitzTimers();
    hideWordInfo();
    renderNav();
    window.scrollTo(0, 0);

    if (hash === '#/home' || hash === '#' || hash === '') {
      renderHome();
    } else if (hash === '#/lessons') {
      app.innerHTML = viewLessons();
    } else if (hash.indexOf('#/lesson/') === 0) {
      renderLessonRoute(decodeURIComponent(hash.slice('#/lesson/'.length)));
    } else if (hash === '#/weekly-test') {
      if (weeklySession) renderWeeklySession();
      else startWeeklyTest();
    } else if (hash === '#/review') {
      renderReviewHome();
    } else if (hash === '#/alphabet') {
      app.innerHTML = viewAlphabet();
      updateVoiceBanner();
    } else if (hash === '#/grammar') {
      app.innerHTML = viewGrammar();
    } else if (hash === '#/phrasebook') {
      app.innerHTML = viewPhrasebook();
      afterPhrasebook();
    } else if (hash === '#/dictionary') {
      app.innerHTML = viewDictionary();
      afterDictionary();
    } else if (hash === '#/signs') {
      startSigns();
    } else if (hash === '#/blitz') {
      startBlitz();
    } else if (hash === '#/missions') {
      missionLevelChoice = null;
      renderMissionsHome();
    } else if (hash === '#/ai-chat') {
      renderAiChatHome();
    } else {
      location.hash = '#/home';
    }
  }

  /* ---------- Главная ---------- */

  function renderHome() {
    const app = document.getElementById('app');
    app.innerHTML = viewHome();
    const reset = document.getElementById('resetBtn');
    if (reset) {
      reset.addEventListener('click', function () {
        if (!window.confirm('Сбросить весь прогресс: XP, уроки, повторения и статистику? Избранные слова и фразы, тема, режим хардкора и настройки ИИ сохранятся.')) return;
        const keptFavorites = state.favorites && typeof state.favorites === 'object' && !Array.isArray(state.favorites)
          ? state.favorites
          : {};
        const keptCustomEntries = state.customEntries && typeof state.customEntries === 'object' && !Array.isArray(state.customEntries)
          ? state.customEntries
          : {};
        const keptTheme = normalizeTheme(state.settings && state.settings.theme);
        const keptHardcore = !!(state.settings && state.settings.hardcore);
        const keptAiProvider = normalizeAiProvider(state.settings && state.settings.aiProvider);
        const keptAiKey = sanitizeAiKey(state.settings && state.settings.aiApiKey);
        try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ }
        const base = defaultState();
        Object.keys(state).forEach(function (k) { delete state[k]; });
        Object.assign(state, base);
        state.favorites = keptFavorites;
        state.customEntries = keptCustomEntries;
        state.settings.theme = keptTheme;
        state.settings.hardcore = keptHardcore;
        state.settings.aiProvider = keptAiProvider;
        state.settings.aiApiKey = keptAiKey;
        saveState();
        applyTheme(keptTheme);
        renderRoute();
        toast('Прогресс сброшен. Начинаем сначала!');
      });
    }
    const weeklyBtn = document.getElementById('weeklyTestBtn');
    if (weeklyBtn) {
      weeklyBtn.addEventListener('click', function () {
        if (!weeklyTestAvailable()) {
          toast('Сначала пройди хотя бы один урок');
          return;
        }
        location.hash = '#/weekly-test';
      });
    }
    const shopBtn = document.getElementById('xpShopBtn');
    if (shopBtn) {
      shopBtn.addEventListener('click', function () {
        xpShopOpen = true;
        renderHome();
      });
    }
    const shopClose = document.getElementById('xpShopClose');
    if (shopClose) {
      shopClose.addEventListener('click', function () {
        xpShopOpen = false;
        renderHome();
      });
    }
    const shopModal = document.getElementById('xpShopModal');
    if (shopModal) {
      shopModal.addEventListener('click', function (ev) {
        if (ev.target === shopModal) {
          xpShopOpen = false;
          renderHome();
        }
      });
    }
    document.querySelectorAll('[data-buy-bonus]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        buyBonus(btn.getAttribute('data-buy-bonus'));
      });
    });
    maybeAutoStartWeeklyTest();
  }

  function maybeAutoStartWeeklyTest() {
    if (!weeklyTestAvailable() || !isWeeklyTestDue()) return;
    const today = dateStr();
    const cycleStart = state.lastWeeklyTest
      ? addDays(state.lastWeeklyTest, WEEKLY_TEST_INTERVAL_DAYS)
      : (state.lastWeeklyTestPrompt || today);
    if (state.lastWeeklyTestPrompt && state.lastWeeklyTestPrompt >= cycleStart) return;
    state.lastWeeklyTestPrompt = today;
    saveState();
    location.hash = '#/weekly-test';
  }

  function realLevelCardHtml() {
    const info = computeRealLevel();
    const pctNumber = Math.round(info.progress * 100);
    const pctText = info.progress > 0 && pctNumber === 0 ? '<1' : String(pctNumber);
    const pctBar = Math.max(pctNumber, info.progress > 0 ? 1 : 0);
    const statsHtml = info.components.map(function (component) {
      return '<span class="real-level-chip"><b>' + esc(component.label) + ':</b> ' + esc(component.detail) + '</span>';
    }).join('');
    return '<section class="card real-level-card">' +
      '<div class="real-level-head">' +
        '<div><div class="card-kicker">Твой прогресс</div><h2>Твой реальный уровень</h2></div>' +
        '<div class="real-level-value">' + esc(info.level) + '</div>' +
      '</div>' +
      '<div class="real-level-track">' +
        '<div class="bar bar-lg"><span class="bar-fill" style="width:' + pctBar + '%"></span></div>' +
        '<div class="real-level-track-labels">' +
          '<span>' + esc(info.level) + '</span>' +
          '<span class="real-level-track-next">' + (info.next ? 'до ' + esc(info.next) + ' · ' + pctText + '%' : 'максимальная ступень') + '</span>' +
        '</div>' +
      '</div>' +
      '<p class="real-level-note">Уровень подтверждают только два фактора: результат недельного теста (' + info.examPct + '%) и уроки, пройденные без подсказок (' + info.lessonPct + '%). XP на уровень не влияет — его можно тратить на бонусы.</p>' +
      '<div class="real-level-stats">' + statsHtml + '</div>' +
    '</section>';
  }

  function missionLaunchCardHtml() {
    const level = computeRealLevel().level;
    const meta = MISSION_LEVEL_META[level] || MISSION_LEVEL_META.A0;
    return '<section class="mission-launch" aria-label="Аудио-миссии: живые диалоги">' +
      '<div class="mission-launch-copy">' +
        '<div class="mission-launch-kicker">' +
          '<span class="mission-launch-kicker-icon">' + uiIcon('headphones') + '</span>' +
          'Аудио-тренажёр · 6 миссий' +
        '</div>' +
        '<h2>Аудио-миссии: живые диалоги</h2>' +
        '<p>Слушай собеседника, отвечай по-латышски на клавиатуре и открывай текст только после ответа. Бабушка, кафе, магазин, транспорт, знакомство и аптека.</p>' +
        '<div class="mission-launch-level">' +
          '<span class="mission-launch-level-dot" aria-hidden="true"></span>' +
          '<span>Адаптировано под твой уровень: <b>' + esc(level) + '</b></span>' +
          '<span class="mission-launch-level-meta">' + esc(meta.short) + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="mission-launch-side">' +
        '<span class="mission-launch-icon" aria-hidden="true">' + uiIcon('headphones') + '</span>' +
        '<a class="btn btn-light btn-small mission-launch-btn" href="#/missions">Открыть миссии ' + uiIcon('arrowRight') + '</a>' +
      '</div>' +
    '</section>';
  }

  function aiChatLaunchCardHtml() {
    const level = computeRealLevel().level;
    const provider = aiProviderConfig(state.settings && state.settings.aiProvider);
    const hasKey = !!sanitizeAiKey(state.settings && state.settings.aiApiKey);
    return '<section class="mission-launch ai-launch" aria-label="ИИ-Собеседник: свободный диалог">' +
      '<div class="mission-launch-copy">' +
        '<div class="mission-launch-kicker">' +
          '<span class="mission-launch-kicker-icon">' + uiIcon('sparkles') + '</span>' +
          'ИИ-тренажёр · бесплатный API' +
        '</div>' +
        '<h2>ИИ-Собеседник: свободный диалог</h2>' +
        '<p>Выбери тему и говори по-латышски с ИИ. Он подстроится под твой уровень, озвучит реплики, а в конце разберёт ошибки и соберёт слова для повторения.</p>' +
        '<div class="mission-launch-level">' +
          '<span class="mission-launch-level-dot" aria-hidden="true"></span>' +
          '<span>Твой уровень: <b>' + esc(level) + '</b></span>' +
          '<span class="mission-launch-level-meta">' + esc(provider.title) + ' · ' + esc(provider.model) + ' · ' + (hasKey ? 'ключ сохранён' : 'нужен API-ключ') + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="mission-launch-side">' +
        '<span class="mission-launch-icon" aria-hidden="true">' + uiIcon('sparkles') + '</span>' +
        '<a class="btn btn-light btn-small mission-launch-btn" href="#/ai-chat">Открыть чат ' + uiIcon('arrowRight') + '</a>' +
      '</div>' +
    '</section>';
  }

  function weeklyTestCardHtml() {
    const due = isWeeklyTestDue();
    const available = weeklyTestAvailable();
    const last = state.lastWeeklyTest;
    const lastResult = state.lastWeeklyTestResult && state.lastWeeklyTestResult.date === last
      ? ' (' + state.lastWeeklyTestResult.correct + '/' + state.lastWeeklyTestResult.total + ')'
      : '';
    let status;
    if (!available) status = 'Пройди хотя бы один урок, чтобы открыть недельный тест.';
    else if (!last) status = 'Ты ещё не проходил недельный тест. Он займёт 15 заданий.';
    else if (due) status = 'Последний тест: ' + formatDateRu(last) + lastResult + '. Пора пройти новый.';
    else status = 'Последний тест: ' + formatDateRu(last) + lastResult + '. Следующий — с ' + formatDateRu(addDays(last, WEEKLY_TEST_INTERVAL_DAYS)) + '.';
    const badge = !available ? '' : (due ? '<span class="weekly-due">Пора пройти</span>' : '<span class="weekly-ok">✓ На этой неделе</span>');
    return '<section class="card weekly-card">' +
      '<div class="weekly-copy">' +
        '<div class="card-kicker">Weekly Checkup</div>' +
        '<h2>Недельный тест</h2>' +
        '<p class="weekly-desc">15 заданий по 4 навыкам: 4 аудирования, 3 перевода LV → RU, 5 активных переводов RU → LV (ручной ввод) и 3 задания на контекст/грамматику. 50% — темы последних 7 дней, 50% — ранние темы с учётом прошлых ошибок. Результат подтверждает твой реальный уровень.</p>' +
        '<p class="muted small">' + esc(status) + '</p>' +
      '</div>' +
      '<div class="weekly-actions">' + badge +
        '<button class="btn btn-primary" id="weeklyTestBtn" type="button"' + (available ? '' : ' disabled') + '>Недельный тест</button>' +
      '</div>' +
    '</section>';
  }

  function bonusShopItemHtml(kind) {
    const def = BONUS_SHOP[kind];
    if (!def) return '';
    const price = def.price;
    const extraActive = kind === 'extra' && extraLessonActiveToday();
    const canBuy = state.xp >= price && !extraActive;
    let icon = 'ticket';
    let desc = '';
    let owned = '';
    if (kind === 'freeze') {
      icon = 'snowflake';
      desc = 'Если пропустишь день, заморозка автоматически сохранит серию. Одна заморозка закрывает один пропущенный день.';
      owned = 'В запасе: ' + (Number(state.bonuses.freezes) || 0);
    } else if (kind === 'hint') {
      icon = 'ticket';
      desc = 'Один раз подсмотреть ответ в уроке или диалоге: карточка не вернётся в конец очереди. Урок при этом не засчитается как пройденный без подсказок.';
      owned = 'В запасе: ' + (Number(state.bonuses.hintTokens) || 0);
    } else {
      icon = 'plusCircle';
      desc = 'Увеличивает дневной предел новых уроков с ' + DAILY_NEW_LESSON_LIMIT +
        ' до ' + (DAILY_NEW_LESSON_LIMIT + 1) + ' на сегодня.';
      owned = extraActive
        ? 'Активно сегодня: лимит ' + dailyLessonLimit() + ' уроков'
        : 'Сегодня лимит: ' + dailyLessonLimit() + ' уроков';
    }
    let label = 'Купить · ' + price + ' XP';
    let titleAttr = '';
    if (extraActive) {
      label = 'Уже активно';
      titleAttr = 'Лимит уже увеличен до ' + dailyLessonLimit() + ' уроков на сегодня';
    } else if (state.xp < price) {
      label = 'Нужно ' + price + ' XP';
      titleAttr = 'Не хватает ' + (price - state.xp) + ' XP';
    }
    return '<li class="xp-shop-item">' +
      '<span class="xp-shop-icon" aria-hidden="true">' + uiIcon(icon) + '</span>' +
      '<div class="xp-shop-item-body">' +
        '<b>' + esc(def.title) + '</b>' +
        '<p>' + esc(desc) + '</p>' +
        '<span class="xp-shop-owned">' + esc(owned) + '</span>' +
      '</div>' +
      '<button class="btn btn-primary btn-small xp-shop-buy" type="button" data-buy-bonus="' + kind + '"' +
        (canBuy ? '' : ' disabled') +
        (titleAttr ? ' title="' + esc(titleAttr) + '"' : '') + '>' +
        esc(label) +
      '</button>' +
    '</li>';
  }

  function xpShopModalHtml() {
    return '<div class="modal-backdrop" id="xpShopModal"' + (xpShopOpen ? '' : ' hidden') +
      ' role="dialog" aria-modal="true" aria-labelledby="xpShopTitle">' +
      '<div class="xp-shop" role="document">' +
        '<div class="xp-shop-head">' +
          '<div><div class="card-kicker">Магазин</div><h2 id="xpShopTitle">Бонусы за XP</h2></div>' +
          '<button class="icon-btn" id="xpShopClose" type="button" aria-label="Закрыть магазин бонусов" title="Закрыть">' +
            uiIcon('close') +
          '</button>' +
        '</div>' +
        '<p class="xp-shop-balance">Доступно: <b>' + state.xp + ' XP</b></p>' +
        '<ul class="xp-shop-list">' +
          ['freeze', 'hint', 'extra'].map(bonusShopItemHtml).join('') +
        '</ul>' +
        '<p class="xp-shop-note">XP — валюта бонусов. На реальный уровень влияют только недельный тест и уроки, пройденные без подсказок.</p>' +
      '</div>' +
    '</div>';
  }

  function dailyLoadCardHtml() {
    const count = todayNewLessons();
    const limit = dailyLessonLimit();
    const reached = count >= limit;
    const pct = Math.min(100, Math.round((count / limit) * 100));
    const next = nextLesson();
    const continueHref = next ? '#/lesson/' + next.id : '#/lessons';
    const recommendation = reached
      ? '<div class="daily-load-recommendation">' +
          '<p><b>Дневная норма выполнена — сделайте паузу.</b> После ' + limit + ' новых уроков мозгу нужно время, ' +
            'чтобы закрепить материал. Во сне память консолидируется, поэтому сейчас полезнее повторить слова ' +
            'или разобрать фразы. Продолжить уроки можно в любой момент — это твой выбор.</p>' +
          '<div class="daily-load-actions">' +
            '<a class="btn btn-primary btn-small" href="#/review">Перейти к повторению</a>' +
            '<a class="btn btn-secondary btn-small" href="#/phrasebook">Открыть разговорник</a>' +
            '<a class="link daily-load-continue" href="' + continueHref + '">' +
              (next ? 'Всё равно продолжить' : 'К урокам') + ' →' +
            '</a>' +
          '</div>' +
          '<p class="daily-load-source">Исследования: ' +
            '<a class="link" href="' + SLEEP_RESEARCH_URL + '" target="_blank" rel="noopener noreferrer">' +
              'консолидация памяти во сне (PubMed)' +
            '</a>' +
          '</p>' +
        '</div>'
      : '<p class="real-level-note">Научный ориентир — до ' + limit + ' новых уроков в день. Остальное время лучше ' +
          'закреплять повторением и фразами, чтобы память успевала консолидировать материал.</p>';
    return '<section class="card daily-load-card' + (reached ? ' is-limit' : '') + '" aria-label="Дневная норма новых уроков">' +
      '<div class="daily-load-head">' +
        '<div>' +
          '<div class="card-kicker">Дневная норма</div>' +
          '<h2>Новых уроков сегодня: ' + count + ' / ' + limit + '</h2>' +
        '</div>' +
        '<span class="daily-load-badge' + (reached ? ' reached' : '') + '">' +
          (reached ? 'Норма выполнена' : 'В процессе') +
        '</span>' +
      '</div>' +
      '<div class="bar bar-lg daily-load-bar"><span class="bar-fill" style="width:' + pct + '%"></span></div>' +
      recommendation +
    '</section>';
  }

  function viewHome() {
    const today = todayXp();
    const ringC = 2 * Math.PI * 42;
    const ringOffset = ringC * (1 - Math.min(1, today / DAILY_GOAL));
    const due = dueEntries().length;
    const learned = learnedEntries().length;
    const completed = completedCount();
    const accuracy = state.stats.answers ? Math.round((state.stats.correct / state.stats.answers) * 100) : 0;
    const next = nextLesson();
    const word = wordOfDay();
    const hasStarted = completed > 0 || learned > 0;

    const plan = next
      ? '<div class="plan-lesson">' +
          '<span class="plan-emoji">' + decorEmojiHtml(next.emoji, 'book') + '</span>' +
          '<div class="plan-text">' +
            '<b>' + esc(next.title) + '</b>' +
            '<div class="plan-sub">' + esc(next.unitTitle) + ' · урок ' + (next.index + 1) + ' из ' + LESSONS.length + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="plan-actions">' +
          '<a class="btn btn-primary" href="#/lesson/' + next.id + '">' + (hasStarted ? 'Продолжить' : 'Начать') + ' урок →</a>' +
          (due ? '<a class="btn btn-secondary" href="#/review">Повторить ' + due + ' ' + pluralRu(due, ['карточку', 'карточки', 'карточек']) + '</a>' : '') +
        '</div>'
      : '<p class="muted">Ты прошёл все ' + LESSONS.length + ' уроков. Теперь закрепляй слова в повторении — это займёт пару минут в день.</p>' +
        '<div class="plan-actions" style="margin-top:14px">' +
          (due ? '<a class="btn btn-primary" href="#/review">Повторить ' + due + ' ' + pluralRu(due, ['карточку', 'карточки', 'карточек']) + '</a>' : '<a class="btn btn-primary" href="#/lessons">Повторить уроки</a>') +
          '<a class="btn btn-secondary" href="#/dictionary">Открыть словарь</a>' +
        '</div>';

    return '' +
      '<section class="hero">' +
        '<div class="hero-head">' +
          '<div class="hero-copy">' +
            '<p class="hero-kicker">' + (state.lastStudyDate ? 'Твой ежедневный шаг' : 'Начни с первых слов') + '</p>' +
            '<h1>Sveiki! <span class="hero-wave">👋</span></h1>' +
            '<p class="hero-sub">Латышский с нуля — по-русски. Короткие уроки, живые фразы и повторение, которое помогает запомнить.</p>' +
          '</div>' +
          '<div class="hero-goal">' +
            '<div class="ring-wrap">' +
              '<svg class="ring" viewBox="0 0 100 100" width="76" height="76" aria-hidden="true">' +
                '<circle class="ring-track" cx="50" cy="50" r="42"></circle>' +
                '<circle class="ring-fill" cx="50" cy="50" r="42" stroke-dasharray="' + ringC.toFixed(1) + '" stroke-dashoffset="' + ringOffset.toFixed(1) + '"></circle>' +
              '</svg>' +
              '<div class="ring-center"><b>' + today + '</b><span>XP</span></div>' +
            '</div>' +
            '<div class="hero-goal-side">' +
              '<span class="ring-label">Цель на сегодня</span>' +
              '<span class="hero-goal-detail">' + (today >= DAILY_GOAL ? 'Готово!' : 'из ' + DAILY_GOAL + ' XP') + '</span>' +
              '<span class="streak-chip">🔥 ' + (state.streak || 0) + ' ' + pluralRu(state.streak || 0, ['день', 'дня', 'дней']) + '</span>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="hero-actions">' +
          '<a class="btn btn-light" href="' + (next ? '#/lesson/' + next.id : (due ? '#/review' : '#/lessons')) + '">' +
            (next ? (hasStarted ? 'Продолжить курс' : 'Начать курс') : (due ? 'Повторить слова' : 'К урокам')) + ' →' +
          '</a>' +
          (next && due ? '<a class="btn btn-ghost-light" href="#/review">Повторить (' + due + ')</a>' : '') +
        '</div>' +
      '</section>' +
      missionLaunchCardHtml() +
      aiChatLaunchCardHtml() +
      dailyLoadCardHtml() +
      '<section class="stat-grid">' +
        '<div class="stat-card stat-card-xp">' +
          '<span class="stat-icon">' + uiIcon('bolt') + '</span>' +
          '<b>' + state.xp + '</b>' +
          '<span>всего XP</span>' +
          '<button class="xp-bonus-link" id="xpShopBtn" type="button">' + uiIcon('ticket') + ' Бонусы за XP</button>' +
        '</div>' +
        '<div class="stat-card"><span class="stat-icon">' + uiIcon('book') + '</span><b>' + learned + '</b><span>слов и фраз в изучении</span></div>' +
        '<div class="stat-card"><span class="stat-icon">' + uiIcon('cap') + '</span><b>' + completed + ' / ' + LESSONS.length + '</b><span>уроков пройдено</span></div>' +
        '<div class="stat-card"><span class="stat-icon">' + uiIcon('target') + '</span><b>' + accuracy + '%</b><span>точность ответов</span></div>' +
      '</section>' +
      realLevelCardHtml() +
      weeklyTestCardHtml() +
      traineeCardsHtml() +
      '<div class="home-grid">' +
        '<section class="card plan-card">' +
          '<div class="card-kicker">Следующий шаг</div>' +
          plan +
        '</section>' +
        '<section class="card word-card">' +
          '<div class="card-kicker">Слово дня</div>' +
          '<div class="word-lv">' +
            '<span class="lv-text">' + lvPhraseHtml(word.lv, { lessonId: word.lessonId || '' }) + '</span>' +
            '<button class="speak-btn" type="button" data-speak="' + esc(word.lv) + '" aria-label="Прослушать">🔊</button>' +
            favoriteButtonHtml(word.id, word.lv) +
          '</div>' +
          phoneticInfoHtml(word.lv, 'lg', word.transcription) +
          '<div class="word-ru">' + esc(word.ru) + '</div>' +
          '<div class="word-meta">' + (word.kind === 'phrase' ? 'фраза' : 'слово') + ' · ' + esc(word.lessonTitle) + '</div>' +
          phoneticLegendHtml() +
        '</section>' +
      '</div>' +
      '<section class="lesson-catalog-section">' +
        '<div class="section-head"><h2>Уроки</h2><a class="link" href="#/lessons">Все уроки →</a></div>' +
        lessonCatalogHtml() +
      '</section>' +
      '<div class="home-footer">' +
        '<p class="tip">💡 Занимайся по 10–15 минут в день. Проговаривай слова вслух и включай озвучку — в Microsoft Edge работает системный латышский голос, а без него автоматически включается резервная озвучка через интернет.</p>' +
        '<button class="btn btn-ghost btn-small" id="resetBtn" type="button">Сбросить прогресс</button>' +
      '</div>' +
      xpShopModalHtml();
  }

  /* ---------- Список уроков ---------- */

  function viewLessons() {
    const completed = completedCount();
    return '<section class="page-head">' +
      '<div><h1>Уроки</h1><p class="page-sub">Короткие шаги от первых слов до уровня A2. Уроки открываются по порядку.</p></div>' +
      '<div class="page-progress"><b>' + completed + '/' + LESSONS.length + '</b><span>уроков пройдено</span></div>' +
    '</section>' +
    lessonCatalogHtml();
  }

  function levelBadgeHtml(level) {
    const lv = normalizeLevel(level);
    return '<span class="level-pill level-pill-' + lv.toLowerCase() + '">' + lv + '</span>';
  }

  function levelFilterHtml() {
    return '<div class="level-filter" role="group" aria-label="Фильтр уроков по уровню">' +
      ['all'].concat(ACTIVE_LEVELS).map(function (level) {
        const active = levelFilter === level;
        const label = level === 'all' ? 'Все' : level;
        return '<button class="level-filter-btn' + (active ? ' active' : '') + '" type="button" data-level-filter="' + level + '" aria-pressed="' + (active ? 'true' : 'false') + '">' + label + '</button>';
      }).join('') +
    '</div>';
  }

  function lessonCatalogHtml() {
    return levelFilterHtml() + '<div id="lessonCatalog">' + lessonCatalogBodyHtml() + '</div>';
  }

  function lessonCatalogBodyHtml() {
    const levels = levelFilter === 'all' ? ACTIVE_LEVELS : [levelFilter];
    let html = '';
    let shownAny = false;
    levels.forEach(function (level) {
      const levelLessons = LESSONS.filter(function (lesson) { return lesson.level === level; });
      if (!levelLessons.length) return;
      shownAny = true;
      const doneCount = levelLessons.filter(function (lesson) { return !!state.completed[lesson.id]; }).length;
      html += '<section class="level-block" data-level="' + level + '">' +
        '<div class="level-divider">' +
          levelBadgeHtml(level) +
          '<span class="level-divider-title">Уровень ' + level + '</span>' +
          '<span class="level-divider-count">' + doneCount + '/' + levelLessons.length + ' ' + pluralRu(levelLessons.length, ['урок пройден', 'урока пройдено', 'уроков пройдено']) + '</span>' +
        '</div>';
      DATA.units.forEach(function (unit) {
        const unitLessons = (Array.isArray(unit.lessons) ? unit.lessons : []).filter(function (lesson) { return lesson.level === level; });
        if (!unitLessons.length) return;
        html += '<section class="unit-block">' +
          '<div class="unit-head">' +
            '<span class="unit-emoji">' + decorEmojiHtml(unit.emoji, 'book') + '</span>' +
            '<div><h2>' + esc(unit.title || '') + '</h2>' + (unit.subtitle ? '<p>' + esc(unit.subtitle) + '</p>' : '') + '</div>' +
          '</div>' +
          '<div class="lesson-list">' + unitLessons.map(lessonRowHtml).join('') + '</div>' +
        '</section>';
      });
      html += '</section>';
    });
    if (!shownAny) {
      html = '<div class="card empty-card"><p>' +
        (levelFilter === 'all' ? 'В курсе пока нет уроков.' : 'На уровне ' + esc(levelFilter) + ' пока нет уроков.') +
      '</p></div>';
    }
    return html;
  }

  function setLevelFilter(level) {
    const next = level === 'all' || ACTIVE_LEVELS.indexOf(level) !== -1 ? level : 'all';
    levelFilter = next;
    document.querySelectorAll('[data-level-filter]').forEach(function (btn) {
      const active = btn.getAttribute('data-level-filter') === next;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    const container = document.getElementById('lessonCatalog');
    if (container) container.innerHTML = lessonCatalogBodyHtml();
  }

  function lessonRowHtml(lesson) {
    const unlocked = isLessonUnlocked(lesson.index);
    const done = state.completed[lesson.id];
    const isCurrent = isCurrentLesson(lesson);
    const words = lesson.items ? lesson.items.length : 0;
    const phrases = lesson.phrases ? lesson.phrases.length : 0;
    const level = lesson.level || 'A0';
    const category = lesson.category || 'База';
    const meta = words + ' ' + pluralRu(words, ['слово', 'слова', 'слов']) +
      (phrases ? ' · ' + phrases + ' ' + pluralRu(phrases, ['фраза', 'фразы', 'фраз']) : '') +
      (lesson.entries ? ' · ' + lesson.entries.length + ' ' + pluralRu(lesson.entries.length, ['карточка', 'карточки', 'карточек']) : '');

    let best = 0;
    let total = 0;
    let pct = 0;
    if (done) {
      total = Number(done.total) || 0;
      best = done.best != null ? (Number(done.best) || 0) : (Number(done.score) || 0);
      pct = total > 0 ? Math.round((best / total) * 100) : 0;
    }

    const status = done
      ? '<span class="badge badge-done" title="Лучший результат: ' + best + ' из ' + total + ' (' + pct + '%)">✓ Пройден · ' + pct + '%</span>'
      : unlocked
        ? '<span class="badge badge-start">Не пройден</span>'
        : '<span class="badge badge-lock" title="Сначала пройди предыдущий урок">🔒 Не пройден</span>';

    const inner = '<span class="lesson-emoji">' + decorEmojiHtml(lesson.emoji, 'book') + '</span>' +
      '<span class="lesson-body">' +
        '<span class="lesson-tags">' + levelBadgeHtml(level) + '<span class="category-chip">' + esc(category) + '</span></span>' +
        '<span class="lesson-title">' + esc(lesson.title || 'Урок') + '</span>' +
        (lesson.subtitle ? '<span class="lesson-sub">' + esc(lesson.subtitle) + '</span>' : '') +
        '<span class="lesson-meta">' + meta + '</span>' +
        (done ? '<span class="lesson-progress"><span class="bar"><span class="bar-fill" style="width:' + pct + '%"></span></span></span>' : '') +
      '</span>' +
      '<span class="lesson-status">' + status + '</span>';

    if (!unlocked) {
      return '<div class="lesson-row locked" aria-disabled="true" title="Сначала пройди предыдущий урок">' + inner + '</div>';
    }
    return '<a class="lesson-row' + (done ? ' done' : '') + (isCurrent ? ' current' : '') + '" href="#/lesson/' + lesson.id + '">' + inner + '</a>';
  }

  /* ---------- Урок: интро и сессия ---------- */

  function renderLessonRoute(id) {
    const lesson = LESSON_BY_ID[id];
    const app = document.getElementById('app');
    if (!lesson) { location.hash = '#/lessons'; return; }
    if (!isLessonUnlocked(lesson.index)) {
      app.innerHTML = '<div class="crumb"><a href="#/lessons">← Уроки</a></div>' +
        '<section class="card empty-card">' +
          '<div style="font-size:40px;margin-bottom:8px">🔒</div>' +
          '<h2>Урок пока закрыт</h2>' +
          '<p class="muted" style="margin-top:8px">Сначала пройди предыдущие уроки — так слова будут ложиться по порядку.</p>' +
          '<p style="margin-top:16px"><a class="btn btn-primary" href="#/lessons">К списку уроков</a></p>' +
        '</section>';
      return;
    }
    // В хардкоре вводный экран пропускается: практика начинается сразу.
    if (state.settings.hardcore) {
      toast('Хардкор включён: практика без вводного экрана');
      startLesson(lesson);
      return;
    }
    lessonIntroState = {
      lessonId: lesson.id,
      slide: 0,
      micro: buildLessonIntroMicroCheck(lesson)
    };
    renderLessonIntro(lesson, { scrollTop: true });
  }

  function lessonLoreParts(lesson) {
    const parts = [];
    function add(value) {
      const text = String(value || '').trim();
      if (text && parts.indexOf(text) === -1) parts.push(text);
    }
    add(lesson.subtitle);
    const unit = lesson.unitId && UNIT_BY_ID[lesson.unitId] ? UNIT_BY_ID[lesson.unitId] : null;
    if (unit) add(unit.subtitle);
    (lesson.dialogues || []).forEach(function (dialogue) {
      add(dialogue.context);
    });
    if (!parts.length) {
      add('Короткий урок по теме «' + (lesson.title || 'латышский язык') + '». ' +
        'Сначала познакомься со словами и главной формулой, а затем переходи к практике.');
    }
    return parts;
  }

  function lessonRoadmapHtml() {
    return '<div class="intro-roadmap" aria-label="Этапы урока">' +
      '<div class="intro-step"><b>1</b><span>Знакомство<small>выбор и аудирование</small></span></div>' +
      '<span class="intro-roadmap-arrow" aria-hidden="true">→</span>' +
      '<div class="intro-step"><b>2</b><span>Сборка<small>фразы и мягкие подсказки</small></span></div>' +
      '<span class="intro-roadmap-arrow" aria-hidden="true">→</span>' +
      '<div class="intro-step"><b>3</b><span>Закрепление<small>ручной ввод и диалог</small></span></div>' +
    '</div>';
  }

  function viewLessonIntro(lesson) {
    const done = state.completed[lesson.id];

    function rowsHtml(list) {
      return list.map(function (entry) {
        const entryId = lesson.id + '|' + entry.lv;
        return '<div class="vocab-row">' +
          '<div class="vocab-main">' +
            '<div class="vocab-lv">' + lvPhraseHtml(entry.lv, { lessonId: lesson.id }) + '</div>' +
            phoneticInfoHtml(entry.lv, '', entry.transcription) +
            '<div class="vocab-ru">' + esc(entry.ru) + '</div>' +
          '</div>' +
          '<div class="vocab-actions">' +
            favoriteButtonHtml(entryId, entry.lv) +
            '<button class="speak-btn" type="button" data-speak="' + esc(entry.lv) + '" aria-label="Прослушать: ' + esc(entry.lv) + '">🔊</button>' +
          '</div>' +
        '</div>';
      }).join('');
    }

    let extraGrammar = Array.isArray(lesson.grammar) ? lesson.grammar.slice() : [];
    let formula = null;
    if (lesson.paegleNote) {
      formula = { title: 'Главная формула урока · правило Паэглэ', text: lesson.paegleNote };
    } else if (extraGrammar.length) {
      formula = { title: 'Главная формула урока', text: extraGrammar[0].text || '' };
      extraGrammar = extraGrammar.slice(1);
    }
    const formulaHtml = formula
      ? '<div class="paegle-note intro-formula">' +
          '<div class="paegle-note-title"><span aria-hidden="true">📜</span> ' + esc(formula.title) + '</div>' +
          '<p>' + highlightLvHtml(formula.text) + '</p>' +
        '</div>'
      : '';
    const grammarHtml = extraGrammar.length
      ? '<section class="card grammar-note">' +
          '<h2>Шпаргалка</h2>' +
          extraGrammar.map(function (g) {
            return '<details open><summary>' + esc(g.title) + '</summary><p>' + highlightLvHtml(g.text) + '</p></details>';
          }).join('') +
        '</section>'
      : '';
    const hasVocab = lesson.items.length || lesson.phrases.length;
    const vocabHtml = hasVocab
      ? '<h2>Слова и фразы урока</h2>' +
        (lesson.items.length ? '<div class="vocab-list">' + rowsHtml(lesson.items) + '</div>' : '') +
        (lesson.phrases.length
          ? '<h2 class="mt">Фразы</h2><div class="vocab-list">' + rowsHtml(lesson.phrases) + '</div>'
          : '') +
        phoneticLegendHtml()
      : '';
    const loreHtml = lessonLoreParts(lesson).map(function (part) {
      return '<p>' + esc(part) + '</p>';
    }).join('');

    return '' +
      '<div class="crumb"><a href="#/lessons">← Уроки</a><span>·</span><span>' + esc(lesson.unitTitle) + '</span></div>' +
      '<section class="lesson-hero">' +
        '<div class="lesson-hero-emoji">' + decorEmojiHtml(lesson.emoji, 'book') + '</div>' +
        '<div>' +
          '<p class="card-kicker">Урок ' + (lesson.index + 1) + ' из ' + LESSONS.length + '</p>' +
          '<h1>' + esc(lesson.title) + '</h1>' +
          (done ? '<p class="done-note">✓ Уже пройден: ' + (done.best || 0) + '/' + (done.total || 0) + '</p>' : '') +
        '</div>' +
      '</section>' +
      '<section class="card vocab-card lesson-intro-card">' +
        '<div class="card-kicker">Лор и словарь урока</div>' +
        '<div class="lesson-lore">' + loreHtml + '</div>' +
        formulaHtml +
        lessonRoadmapHtml() +
        vocabHtml +
      '</section>' +
      grammarHtml +
      '<section class="card hardcore-card">' +
        '<label class="hardcore-toggle">' +
          '<input type="checkbox" id="hardcoreToggle"' + (state.settings.hardcore ? ' checked' : '') + '>' +
          '<span class="hardcore-switch" aria-hidden="true"></span>' +
          '<span class="hardcore-label">' +
            '<b>🔥 Хардкор (только ввод)</b>' +
            '<small>Без вводного экрана: все задания с первого шага — ручной ввод с 33-буквенной клавиатуры. Настройка сохраняется.</small>' +
          '</span>' +
        '</label>' +
      '</section>' +
      '<div id="voiceBanner" class="voice-banner" hidden style="margin-top:16px"></div>' +
      '<div class="intro-actions">' +
        '<button class="btn btn-primary btn-big" id="startLessonBtn" type="button">Начать практику →</button>' +
        '<span class="muted small">' + lesson.entries.length + ' ' + pluralRu(lesson.entries.length, ['карточка', 'карточки', 'карточек']) + ' · около 5 минут</span>' +
      '</div>';
  }

  /* ---------- Урок: пошаговый школьный мини-урок ---------- */

  function lessonIntroUnit(lesson) {
    return lesson && lesson.unitId && UNIT_BY_ID[lesson.unitId] ? UNIT_BY_ID[lesson.unitId] : null;
  }

  function lessonIntroGoal(lesson) {
    const subtitle = String(lesson.subtitle || '').trim();
    if (subtitle) return subtitle;
    const unit = lessonIntroUnit(lesson);
    const unitSubtitle = unit && String(unit.subtitle || '').trim();
    if (unitSubtitle) return unitSubtitle;
    return 'Разобраться с темой «' + String(lesson.title || 'урок') + '» и применить её в речи.';
  }

  function lessonIntroScenario(lesson) {
    const goal = lessonIntroGoal(lesson);
    const parts = [];
    function add(value) {
      const text = String(value || '').trim();
      if (!text || text === goal || parts.indexOf(text) !== -1) return;
      parts.push(text);
    }
    const unit = lessonIntroUnit(lesson);
    if (unit) add(unit.subtitle);
    (lesson.dialogues || []).forEach(function (dialogue) { add(dialogue.context); });
    if (!parts.length) {
      lessonLoreParts(lesson).forEach(add);
    }
    return parts.slice(0, 4);
  }

  function buildLessonIntroMicroCheck(lesson) {
    const entries = (lesson.entries || []).filter(function (entry) { return entry && entry.lv && entry.ru; });
    let candidate = entries.filter(function (entry) { return entry.kind === 'phrase'; })[0] || entries[0];
    if (!candidate) {
      candidate = CATALOG.filter(function (entry) { return entry && entry.lv && entry.ru; })[0];
    }
    if (!candidate) return null;
    const answer = splitTranslationNote(candidate.ru).main;
    if (!answer) return null;
    const seen = Object.create(null);
    seen[normalizeText(answer)] = true;
    const options = [answer];
    const distractors = shuffle(CATALOG);
    for (let i = 0; i < distractors.length && options.length < 4; i++) {
      const entry = distractors[i];
      if (!entry || !entry.ru) continue;
      const value = splitTranslationNote(entry.ru).main;
      const key = normalizeText(value);
      if (!key || seen[key]) continue;
      seen[key] = true;
      options.push(value);
    }
    return {
      prompt: candidate.lv,
      kind: candidate.kind,
      answer: answer,
      options: shuffle(options),
      picked: null,
      attempts: 0,
      solved: false
    };
  }

  function lessonIntroChatRowHtml(lesson, lv, ru, isUser) {
    if (!lv) return '';
    return '<div class="slide-chat-row ' + (isUser ? 'user' : 'npc') + '">' +
      '<div class="slide-chat-avatar" aria-hidden="true">' + (isUser ? '🙋' : '🧑‍🏫') + '</div>' +
      '<div class="slide-chat-bubble">' +
        '<div class="slide-chat-role">' + (isUser ? 'Ты' : 'Собеседник') + '</div>' +
        '<div class="slide-chat-lv">' + lvPhraseHtml(lv, { lessonId: lesson.id }) +
          '<button class="speak-btn" type="button" data-speak="' + esc(lv) + '" aria-label="Прослушать реплику: ' + esc(lv) + '">🔊</button>' +
        '</div>' +
        (ru ? '<div class="slide-chat-ru">' + esc(ru) + '</div>' : '') +
      '</div>' +
    '</div>';
  }

  function lessonIntroDialogueHtml(lesson) {
    const blocks = [];
    (lesson.dialogues || []).forEach(function (dialogue) {
      const rows = (dialogue.steps || []).map(function (step) {
        if (step.speaker === 'user') {
          return lessonIntroChatRowHtml(lesson, step.answer, step.prompt || '', true);
        }
        return lessonIntroChatRowHtml(lesson, step.lv, step.ru, false);
      }).join('');
      if (!rows) return;
      blocks.push('<div class="slide-dialogue">' +
        (dialogue.context ? '<div class="slide-dialogue-context">' + esc(dialogue.context) + '</div>' : '') +
        '<div class="slide-chat">' + rows + '</div>' +
      '</div>');
    });
    if (blocks.length) return blocks.join('');
    // Если отдельного диалога в уроке нет, показываем живые фразы урока.
    const phrasesHtml = (lesson.phrases || []).map(function (phrase) {
      return lessonIntroChatRowHtml(lesson, phrase.lv, phrase.ru, false);
    }).join('');
    if (!phrasesHtml) {
      return '<p class="muted">В этом уроке пока нет диалога — потренируем фразы в практике.</p>';
    }
    return '<div class="slide-dialogue">' +
      '<div class="slide-dialogue-context">Живые фразы урока</div>' +
      '<div class="slide-chat">' + phrasesHtml + '</div>' +
    '</div>';
  }

  function lessonIntroRulesHtml(lesson) {
    const blocks = [];
    const seen = Object.create(null);
    function addRule(title, text, paegle) {
      const value = String(text || '').trim();
      const key = normalizeText(value);
      if (!value || (key && seen[key])) return;
      if (key) seen[key] = true;
      blocks.push('<div class="' + (paegle ? 'paegle-note intro-formula' : 'slide-rule') + '">' +
        '<div class="' + (paegle ? 'paegle-note-title' : 'slide-rule-title') + '">' +
          (paegle ? '<span aria-hidden="true">📜</span> ' : '') + esc(title) +
        '</div>' +
        '<p>' + highlightLvHtml(value) + '</p>' +
      '</div>');
    }
    if (lesson.paegleNote) addRule('Правило Паэглэ · главная формула урока', lesson.paegleNote, true);
    (lesson.grammar || []).forEach(function (rule) {
      addRule(rule && rule.title ? rule.title : 'Правило урока', rule && rule.text ? rule.text : '', false);
    });
    if (!blocks.length) {
      blocks.push('<div class="slide-rule"><div class="slide-rule-title">Правило урока</div>' +
        '<p>Обрати внимание на порядок слов и окончания в примерах урока — они помогут собрать собственные фразы.</p></div>');
    }
    return blocks.join('');
  }

  function lessonIntroMicroHtml(lesson) {
    const s = lessonIntroState;
    const micro = s && s.micro;
    if (!micro) return '';
    const optionsHtml = micro.options.map(function (option, index) {
      let cls = 'micro-option';
      if (micro.solved && option === micro.answer) cls += ' correct';
      else if (micro.picked === index && option !== micro.answer) cls += ' wrong';
      return '<button class="' + cls + '" type="button" data-micro-opt="' + index + '"' +
        (micro.solved ? ' disabled' : '') + '>' + esc(option) + '</button>';
    }).join('');
    let feedback = '<div class="micro-feedback">Обязательный вопрос: выбери верный перевод, и откроется следующий шаг.</div>';
    if (micro.solved) {
      feedback = '<div class="micro-feedback good" role="status">✓ Верно! Теперь можно переходить к словарю.</div>';
    } else if (micro.picked != null) {
      feedback = '<div class="micro-feedback bad" role="status">Пока неверно. Перечитай правило и попробуй ещё раз.</div>';
    }
    return '<section class="micro-check">' +
      '<div class="micro-check-head">' +
        '<span class="micro-check-badge">Микро-проверка</span>' +
        '<span class="micro-check-mandatory">обязательно</span>' +
      '</div>' +
      '<div class="micro-question">' +
        '<span class="micro-question-label">Примени правило: ' + (micro.kind === 'phrase' ? 'как переводится фраза?' : 'как переводится слово?') + '</span>' +
        '<div class="micro-question-lv">' + lvPhraseHtml(micro.prompt, { lessonId: lesson.id }) +
          '<button class="speak-btn" type="button" data-speak="' + esc(micro.prompt) + '" aria-label="Прослушать вопрос">🔊</button>' +
        '</div>' +
      '</div>' +
      '<div class="micro-options">' + optionsHtml + '</div>' +
      feedback +
    '</section>';
  }

  function lessonIntroVocabHtml(lesson) {
    const list = lesson.items.length ? lesson.items : lesson.phrases;
    if (!list.length) return '<p class="muted">В уроке пока нет слов для словаря.</p>';
    return list.map(function (item) {
      const meaning = resolveEntryMeaning({
        lv: item.lv,
        ru: item.ru,
        transcription: item.transcription,
        lessonId: lesson.id
      });
      const translation = meaning.ru || item.ru || '';
      const context = meaning.context &&
        normalizeText(meaning.context.lv) !== normalizeText(item.lv) ? meaning.context : null;
      // Если словарная единица сама является выражением из нескольких слов,
      // показываем её как готовую фразу урока, даже когда отдельного контекста нет.
      const selfPhrase = context || phraseWordTokens(item.lv).length < 2
        ? null
        : { lv: item.lv, ru: translation, lessonId: lesson.id };
      const example = context || selfPhrase;
      const exampleHtml = example
        ? '<div class="slide-vocab-example">' +
            '<div class="slide-vocab-example-label">' + (context ? 'В связке' : 'Фраза урока') + '</div>' +
            '<div class="slide-vocab-example-lv">' + lvPhraseHtml(example.lv, { lessonId: example.lessonId || lesson.id }) +
              '<button class="speak-btn" type="button" data-speak="' + esc(example.lv) + '" aria-label="Прослушать пример">🔊</button>' +
            '</div>' +
            (example.ru ? '<div class="slide-vocab-example-ru">' + translationInlineHtml(example.ru) + '</div>' : '') +
          '</div>'
        : '';
      return '<div class="slide-vocab-row">' +
        '<div class="slide-vocab-head">' +
          '<div class="slide-vocab-lv">' + lvPhraseHtml(item.lv, { lessonId: lesson.id }) +
            '<button class="speak-btn" type="button" data-speak="' + esc(item.lv) + '" aria-label="Прослушать слово: ' + esc(item.lv) + '">🔊</button>' +
          '</div>' +
        '</div>' +
        phoneticInfoHtml(item.lv, '', item.transcription) +
        '<div class="slide-vocab-ru">' + (translation ? translationInlineHtml(translation) : '—') + '</div>' +
        exampleHtml +
      '</div>';
    }).join('');
  }

  function viewLessonIntroSlides(lesson) {
    const s = lessonIntroState || { slide: 0, micro: null };
    const slide = Math.max(0, Math.min(2, Number(s.slide) || 0));
    const done = state.completed[lesson.id];
    const goal = lessonIntroGoal(lesson);
    const scenario = lessonIntroScenario(lesson);
    const unitLabel = lesson.unitTitle ? '<span>·</span><span>' + esc(lesson.unitTitle) + '</span>' : '';
    const steps = ['Ситуация и диалог', 'Правило у доски', 'Словарь в связках'];
    const stepsHtml = steps.map(function (title, index) {
      return '<span class="lesson-slide-step' + (index === slide ? ' active' : '') + '"' +
        (index === slide ? ' aria-current="step"' : '') + '>' +
        '<b>' + (index + 1) + '</b>' + esc(title) + '</span>';
    }).join('');
    let slideHtml = '';
    if (slide === 0) {
      slideHtml = '<div class="slide-section-kicker">Шаг 1 · Ситуация и живой диалог</div>' +
        '<h2>Цель и сюжет</h2>' +
        '<div class="slide-goal">' +
          '<span class="slide-goal-label">🎯 Цель урока</span>' +
          '<p>' + esc(goal) + '</p>' +
        '</div>' +
        (scenario.length
          ? '<div class="lesson-lore">' + scenario.map(function (part) { return '<p>' + esc(part) + '</p>'; }).join('') + '</div>'
          : '') +
        '<h3 class="slide-section-title">Живой диалог</h3>' +
        '<p class="slide-section-note">Послушай каждую реплику и сопоставь её с переводом. Диалог показан целиком.</p>' +
        lessonIntroDialogueHtml(lesson);
    } else if (slide === 1) {
      slideHtml = '<div class="slide-section-kicker">Шаг 2 · Объяснение грамматики у доски</div>' +
        '<h2>Правило урока</h2>' +
        '<div class="lesson-board">' +
          '<div class="lesson-board-label">У доски</div>' +
          lessonIntroRulesHtml(lesson) +
        '</div>' +
        lessonIntroMicroHtml(lesson);
    } else {
      slideHtml = '<div class="slide-section-kicker">Шаг 3 · Словарь в связках</div>' +
        '<h2>Слова урока</h2>' +
        '<p class="slide-section-note">Русская практическая транскрипция, озвучка и пример употребления в фразе.</p>' +
        '<div class="slide-vocab-list">' + lessonIntroVocabHtml(lesson) + '</div>' +
        phoneticLegendHtml();
    }
    const nextDisabled = slide === 1 && s.micro && !s.micro.solved;
    const actionsHtml = '<div class="lesson-slide-actions">' +
      '<button class="btn btn-secondary" id="introBackBtn" type="button"' + (slide === 0 ? ' disabled' : '') + '>← Назад</button>' +
      (slide < 2
        ? '<button class="btn btn-primary" id="introNextBtn" type="button"' + (nextDisabled ? ' disabled' : '') + '>Дальше →</button>'
        : '<button class="btn btn-primary btn-big" id="startLessonBtn" type="button">Начать практику →</button>') +
    '</div>' +
    (nextDisabled ? '<div class="lesson-slide-lock">Сначала ответь на микро-вопрос — он обязательный.</div>' : '');
    return '<div class="crumb"><a href="#/lessons">← Уроки</a>' + unitLabel + '</div>' +
      '<section class="lesson-hero">' +
        '<div class="lesson-hero-emoji">' + decorEmojiHtml(lesson.emoji, 'book') + '</div>' +
        '<div>' +
          '<p class="card-kicker">Урок ' + (lesson.index + 1) + ' из ' + LESSONS.length + ' · школьный мини-урок</p>' +
          '<h1>' + esc(lesson.title) + '</h1>' +
          (done ? '<p class="done-note">✓ Уже пройден: ' + (done.best || 0) + '/' + (done.total || 0) + ' · можно повторить теорию или пропустить её</p>' : '') +
        '</div>' +
      '</section>' +
      '<section class="card lesson-slide-card">' +
        '<div class="lesson-slide-top">' +
          '<div class="lesson-slides-steps" aria-label="Шаги мини-урока">' + stepsHtml + '</div>' +
          '<a class="lesson-slide-skip" id="skipTheoryBtn" href="#/lesson/' + encodeURIComponent(lesson.id) + '">Пропустить теорию →</a>' +
        '</div>' +
        '<div class="lesson-slide-count">Шаг ' + (slide + 1) + ' из 3</div>' +
        '<div class="lesson-slide-content">' + slideHtml + '</div>' +
        actionsHtml +
      '</section>' +
      '<section class="card hardcore-card">' +
        '<label class="hardcore-toggle">' +
          '<input type="checkbox" id="hardcoreToggle"' + (state.settings.hardcore ? ' checked' : '') + '>' +
          '<span class="hardcore-switch" aria-hidden="true"></span>' +
          '<span class="hardcore-label">' +
            '<b>🔥 Хардкор (только ввод)</b>' +
            '<small>Без вводного экрана: все задания с первого шага — ручной ввод с 33-буквенной клавиатуры. Настройка сохраняется.</small>' +
          '</span>' +
        '</label>' +
      '</section>' +
      '<div id="voiceBanner" class="voice-banner" hidden style="margin-top:16px"></div>';
  }

  function bindLessonIntro(lesson) {
    const app = document.getElementById('app');
    if (!app) return;
    const intro = lessonIntroState;
    const back = document.getElementById('introBackBtn');
    if (back) {
      back.addEventListener('click', function () {
        if (!intro || intro.slide <= 0) return;
        intro.slide -= 1;
        renderLessonIntro(lesson, { scrollTop: true });
      });
    }
    const next = document.getElementById('introNextBtn');
    if (next) {
      next.addEventListener('click', function () {
        if (!intro) return;
        if (intro.slide === 1 && intro.micro && !intro.micro.solved) {
          toast('Сначала ответь на обязательный микро-вопрос');
          return;
        }
        if (intro.slide < 2) {
          intro.slide += 1;
          renderLessonIntro(lesson, { scrollTop: true });
        }
      });
    }
    const start = document.getElementById('startLessonBtn');
    if (start) start.addEventListener('click', function () { startLesson(lesson); });
    const skip = document.getElementById('skipTheoryBtn');
    if (skip) {
      skip.addEventListener('click', function (event) {
        if (event) event.preventDefault();
        toast(doneLesson(lesson) ? 'Повторное прохождение: сразу к практике' : 'Пропускаем теорию — к практике');
        startLesson(lesson);
      });
    }
    app.querySelectorAll('[data-micro-opt]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const current = lessonIntroState;
        const micro = current && current.micro;
        if (!micro || micro.solved) return;
        const index = Number(btn.getAttribute('data-micro-opt'));
        if (!(index >= 0 && index < micro.options.length)) return;
        micro.picked = index;
        if (micro.options[index] === micro.answer) {
          micro.solved = true;
          playSfx('correct');
          toast('Верно! Можно переходить к словарю');
        } else {
          micro.attempts = (micro.attempts || 0) + 1;
          playSfx('wrong');
        }
        renderLessonIntro(lesson);
      });
    });
    const hardcoreToggle = document.getElementById('hardcoreToggle');
    if (hardcoreToggle) {
      hardcoreToggle.addEventListener('change', function () {
        state.settings.hardcore = !!hardcoreToggle.checked;
        saveState();
        if (state.settings.hardcore) {
          toast('Хардкор включён: начинаем практику без вводного экрана');
          startLesson(lesson);
        } else {
          toast('Хардкор выключен: в начале урока снова будет мини-урок и варианты ответа');
        }
      });
    }
  }

  function doneLesson(lesson) {
    return !!(lesson && state.completed && state.completed[lesson.id]);
  }

  function renderLessonIntro(lesson, options) {
    const app = document.getElementById('app');
    if (!app || !lesson) return;
    const opts = options || {};
    const previousScroll = window.scrollY || window.pageYOffset || 0;
    app.innerHTML = viewLessonIntroSlides(lesson);
    updateVoiceBanner();
    bindLessonIntro(lesson);
    if (opts.scrollTop) window.scrollTo(0, 0);
    else window.scrollTo(0, previousScroll);
  }

  const LESSON_STAGE_META = {
    1: { title: 'Знакомство', description: 'Выбор перевода, пары и простое аудирование' },
    2: { title: 'Сборка и подстановка', description: 'Фразы из слов, мягкие подсказки и выбор вариантов' },
    3: { title: 'Закрепление', description: 'Ручной ввод с 33-буквенной клавиатуры и диалог' }
  };
  const LESSON_TARGET_LENGTH = 17;

  function makeMC(entry, direction, pool) {
    const key = direction === 'lv-ru' ? 'ru' : 'lv';
    const seen = {};
    const options = [entry[key]];
    seen[entry[key]] = true;
    const candidates = shuffle(pool.filter(function (e) { return e.id !== entry.id && !seen[e[key]]; }));
    for (let i = 0; i < candidates.length && options.length < 4; i++) {
      const value = candidates[i][key];
      if (seen[value]) continue;
      seen[value] = true;
      options.push(value);
    }
    if (options.length < 4) {
      const extra = shuffle(CATALOG);
      for (let i = 0; i < extra.length && options.length < 4; i++) {
        const value = extra[i][key];
        if (seen[value]) continue;
        seen[value] = true;
        options.push(value);
      }
    }
    return { type: 'mc', direction: direction, entry: entry, options: shuffle(options), answer: entry[key] };
  }

  // Аудирование: латышский текст скрыт, нужно выбрать русский перевод на слух.
  function makeListening(entry, pool) {
    const ex = makeMC(entry, 'lv-ru', pool);
    ex.type = 'listening';
    return ex;
  }

  function makeTypingExercise(entry, options) {
    const opts = options || {};
    return {
      type: 'type',
      entry: entry,
      prompt: entry.ru,
      answer: entry.lv,
      listen: !!opts.listen,
      strict: !!opts.strict,
      weekly: !!opts.weekly,
      stage: opts.stage || 0
    };
  }

  // Превращает задание с вариантами в ручной ввод латышского ответа.
  // Сборка пар раскладывается на отдельные задания перевода.
  function convertExerciseToTyping(ex) {
    if (!ex) return [];
    if (ex.type === 'type') return [ex];
    if (ex.type === 'listening') return [makeTypingExercise(ex.entry, { listen: true, stage: ex.stage })];
    if (ex.type === 'mc' || ex.type === 'hint' || ex.type === 'gap' || ex.type === 'build') {
      return [makeTypingExercise(ex.entry, { stage: ex.stage })];
    }
    if (ex.type === 'match') {
      return shuffle(ex.pairs || []).map(function (entry) {
        return makeTypingExercise(entry, { stage: ex.stage });
      });
    }
    return [ex];
  }

  function convertLessonQueueToTyping(exercises) {
    const result = [];
    (exercises || []).forEach(function (ex) {
      Array.prototype.push.apply(result, convertExerciseToTyping(ex));
    });
    return result;
  }

  function letterButtonsHtml(targetId, disabled) {
    const targetAttr = targetId ? ' data-target="' + targetId + '"' : '';
    const disabledAttr = disabled ? ' disabled' : '';
    const letters = Array.from(LATVIAN_ALPHABET).map(function (ch) {
      return '<button class="letter-btn" type="button" data-letter="' + ch + '"' + targetAttr + disabledAttr +
        ' aria-label="Вставить букву ' + ch + '">' + ch + '</button>';
    }).join('');
    return letters +
      '<button class="letter-btn letter-btn-space" type="button" data-letter=" "' + targetAttr + disabledAttr +
        ' aria-label="Вставить пробел">Пробел</button>' +
      '<button class="letter-btn letter-btn-back" type="button" data-action="backspace"' + targetAttr + disabledAttr +
        ' aria-label="Удалить символ перед курсором" title="Удалить символ перед курсором">⌫</button>';
  }

  // Ключ дедупликации задания: тип + нормализованный вопрос + ответ.
  // Возврат ошибок в конец очереди идёт мимо этой проверки.
  function exerciseDedupeKey(ex) {
    if (!ex) return '';
    const type = String(ex.type || '');
    let question = '';
    let answer = '';
    if (type === 'mc' && ex.entry) {
      question = ex.direction === 'ru-lv' ? ex.entry.ru : ex.entry.lv;
      answer = ex.answer;
    } else if (type === 'listening' && ex.entry) {
      question = ex.entry.lv;
      answer = ex.answer;
    } else if (type === 'type') {
      question = ex.prompt != null ? ex.prompt : (ex.entry ? ex.entry.ru : '');
      answer = ex.answer != null ? ex.answer : (ex.entry ? ex.entry.lv : '');
    } else if (type === 'hint') {
      question = ex.entry ? ex.entry.ru : '';
      answer = ex.answer;
    } else if (type === 'build') {
      question = ex.prompt != null ? ex.prompt : (ex.entry ? ex.entry.ru : '');
      answer = ex.answer;
    } else if (type === 'gap') {
      question = (ex.tokens || []).map(function (word, index) {
        return index === ex.missingIndex ? '___' : word;
      }).join(' ') + '|' + (ex.prompt || '');
      answer = ex.answer;
    } else if (type === 'match') {
      question = (ex.pairs || []).map(function (pair) {
        return String(pair.lv || '') + '=' + String(pair.ru || '');
      }).sort().join('|');
    } else if (type === 'dialogue') {
      question = ex.context || '';
      answer = (ex.steps || []).map(function (step) {
        return [step.speaker || '', step.prompt || '', step.answer || step.lv || '', step.ru || ''].join(':');
      }).join('|');
    } else {
      question = ex.prompt != null ? ex.prompt : (ex.question || '');
      answer = ex.answer != null ? ex.answer : '';
    }
    return type + '|' + normalizeText(question) + '|' + normalizeText(answer);
  }

  function dedupeLessonExercises(exercises) {
    const seen = Object.create(null);
    return (exercises || []).filter(function (ex) {
      const key = exerciseDedupeKey(ex);
      if (seen[key]) return false;
      seen[key] = true;
      return true;
    });
  }

  function phraseWordTokens(text) {
    return String(text || '')
      .replace(/[.,!?;:]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')
      .filter(Boolean);
  }

  // Для сборки и подстановки используем не только фразы урока, но и реплики
  // пользователя из диалогов: они служат мягкой подготовкой к финальному диалогу.
  function collectScaffoldPhrases(lesson) {
    const list = [];
    const seen = Object.create(null);
    function addPhrase(phrase) {
      if (!phrase || !phrase.lv) return;
      const key = normalizeText(phrase.lv);
      if (!key || seen[key]) return;
      seen[key] = true;
      list.push(phrase);
    }
    (lesson.phrases || []).forEach(addPhrase);
    (lesson.dialogues || []).forEach(function (dialogue) {
      (dialogue.steps || []).forEach(function (step) {
        if (!step || step.speaker !== 'user' || !step.answer) return;
        addPhrase({
          id: (lesson.id || 'dialogue') + '|dialogue|' + (dialogue.id || '') + '|' + step.answer,
          lv: String(step.answer).trim(),
          ru: step.prompt ? String(step.prompt) : '',
          kind: 'phrase',
          lessonId: lesson.id,
          lessonTitle: lesson.title,
          unitTitle: lesson.unitTitle,
          level: lesson.level,
          category: lesson.category
        });
      });
    });
    return list;
  }

  function collectWordDistractors(lesson, scaffoldPhrases) {
    const seen = Object.create(null);
    const words = [];
    function addWord(word) {
      const text = String(word || '').trim();
      const key = normalizeText(text);
      if (!text || !key || seen[key]) return;
      seen[key] = true;
      words.push(text);
    }
    (lesson.entries || []).forEach(function (entry) {
      if (entry.kind === 'word') addWord(entry.lv);
      phraseWordTokens(entry.lv).forEach(addWord);
    });
    (scaffoldPhrases || []).forEach(function (entry) {
      phraseWordTokens(entry.lv).forEach(addWord);
    });
    CATALOG.forEach(function (entry) {
      if (entry.kind === 'word') addWord(entry.lv);
    });
    return words;
  }

  function pickGapIndexes(tokens) {
    const preferred = [];
    tokens.forEach(function (token, index) {
      if (token.length >= 3) preferred.push(index);
    });
    const indexes = preferred.length
      ? preferred
      : tokens.map(function (_, index) { return index; });
    return shuffle(indexes).slice(0, Math.min(3, indexes.length));
  }

  const LATVIAN_PREPOSITIONS = ['aiz', 'ap', 'ar', 'bez', 'caur', 'gar', 'no', 'pa', 'par', 'pie', 'pēc', 'pirms', 'pret', 'starp', 'uz', 'virs', 'zem'];
  const LATVIAN_CONJUNCTIONS = ['un', 'vai', 'bet', 'ka', 'jo', 'ja', 'lai', 'kaut', 'tomēr'];
  const LATVIAN_PRONOUNS = ['es', 'tu', 'viņš', 'viņa', 'mēs', 'jūs', 'viņi', 'viņas', 'mans', 'tavs', 'mūsu', 'jūsu', 'šis', 'tas'];

  // Контекстная фраза урока с пропуском вместо искомого слова.
  function contextPhraseWithBlank(phrase, targetWord) {
    const target = normalizeText(targetWord);
    if (!target) return '';
    const parts = String(phrase || '').split(/(\s+)/);
    for (let i = 0; i < parts.length; i++) {
      if (!parts[i].trim()) continue;
      const match = parts[i].match(/^([^A-Za-zāčēģīķļņšūž]*)([A-Za-zāčēģīķļņšūž]+)([^A-Za-zāčēģīķļņšūž]*)$/);
      if (match && normalizeText(match[2]) === target) {
        parts[i] = match[1] + '___' + match[3];
        return parts.join('');
      }
    }
    return '';
  }

  function findHintContext(entry, scaffoldPhrases) {
    if (!entry || phraseWordTokens(entry.lv).length !== 1) return '';
    const list = Array.isArray(scaffoldPhrases) ? scaffoldPhrases : [];
    for (let i = 0; i < list.length; i++) {
      const phrase = list[i] && list[i].lv ? String(list[i].lv).trim() : '';
      if (!phrase) continue;
      if (normalizeText(phrase) === normalizeText(entry.lv)) continue;
      const blanked = contextPhraseWithBlank(phrase, entry.lv);
      if (blanked) return blanked;
    }
    return '';
  }

  function latvianGrammarHint(entry) {
    const lv = String(entry && entry.lv || '').trim();
    const tokens = phraseWordTokens(lv);
    const letters = Array.from(lv.replace(/[^A-Za-zāčēģīķļņšūž]/g, ''));
    const totalLetters = letters.length;
    if (!tokens.length || !totalLetters) return '';
    const lastTwo = letters.slice(-2).join('');
    if (tokens.length > 1) {
      const firstWord = Array.from(tokens[0].replace(/[^A-Za-zāčēģīķļņšūž]/g, ''));
      const lastWord = Array.from(tokens[tokens.length - 1].replace(/[^A-Za-zāčēģīķļņšūž]/g, ''));
      return 'Фраза из ' + tokens.length + ' слов. ' +
        'Первое слово начинается с «' + (firstWord[0] || '').toUpperCase() + '» (' + firstWord.length + ' ' +
        pluralRu(firstWord.length, ['буква', 'буквы', 'букв']) + '), последнее оканчивается на «-' +
        lastWord.slice(-2).join('') + '». Всего букв: ' + totalLetters + '.';
    }
    const plain = stripDiacritics(normalizeText(lv));
    let part = 'слово';
    let gender = '';
    if (/(ties|t)$/.test(plain)) part = 'глагол';
    else if (LATVIAN_PREPOSITIONS.indexOf(plain) !== -1) part = 'предлог';
    else if (LATVIAN_CONJUNCTIONS.indexOf(plain) !== -1) part = 'союз';
    else if (LATVIAN_PRONOUNS.indexOf(plain) !== -1) part = 'местоимение';
    else if (/(a|ā|e|ē)$/.test(plain)) { part = 'существительное'; gender = 'женский род'; }
    else if (/(s|š)$/.test(plain)) { part = 'существительное'; gender = 'мужской род'; }
    else if (/(i|u|o)$/.test(plain)) part = 'наречие или неизменяемое слово';
    const customHint = String(entry && entry.hint || '').replace(/[.\s]+$/, '').trim();
    let hint = customHint
      ? customHint + '. '
      : 'Похоже на ' + part + (gender ? ' (' + gender + ')' : '') + '. ';
    hint += 'Начинается с «' + (letters[0] || '').toUpperCase() + '», букв: ' + totalLetters + '.';
    // Для слов из 2–3 букв окончание совпадает почти со всем словом,
    // поэтому его не показываем, чтобы не превращать подсказку в спойлер.
    if (totalLetters >= 4) hint += ' Окончание: «-' + lastTwo + '».';
    return hint;
  }

  function hintExerciseSoftHint(entry, scaffoldPhrases) {
    const context = findHintContext(entry, scaffoldPhrases);
    if (context) return 'Контекстная фраза: «' + context + '»';
    return latvianGrammarHint(entry);
  }

  function makeHintExercise(entry, pool, scaffoldPhrases) {
    const ex = makeMC(entry, 'ru-lv', pool);
    ex.type = 'hint';
    ex.stage = 2;
    ex.prompt = entry.ru;
    ex.softHint = hintExerciseSoftHint(entry, scaffoldPhrases);
    return ex;
  }

  function makeBuildExercise(entry) {
    const words = phraseWordTokens(entry.lv);
    if (words.length < 2) return null;
    return {
      type: 'build',
      stage: 2,
      entry: entry,
      prompt: entry.ru || '',
      answer: entry.lv,
      words: words,
      softHint: 'В эталоне ' + words.length + ' ' +
        pluralRu(words.length, ['слово', 'слова', 'слов']) + '.'
    };
  }

  function makeGapExercise(entry, missingIndex, distractorWords) {
    const tokens = phraseWordTokens(entry.lv);
    if (tokens.length < 2 || missingIndex < 0 || missingIndex >= tokens.length) return null;
    const answer = tokens[missingIndex];
    const used = Object.create(null);
    used[normalizeText(answer)] = true;
    const options = [answer];
    const candidates = shuffle(distractorWords || []);
    for (let i = 0; i < candidates.length && options.length < 4; i++) {
      const word = candidates[i];
      const key = normalizeText(word);
      if (!key || used[key]) continue;
      used[key] = true;
      options.push(word);
    }
    if (options.length < 2) return null;
    return {
      type: 'gap',
      stage: 2,
      entry: entry,
      prompt: entry.ru || '',
      answer: answer,
      tokens: tokens,
      missingIndex: missingIndex,
      options: shuffle(options),
      softHint: entry.ru || ''
    };
  }

  function lessonStageCounts(total) {
    const first = Math.round(total * 0.35);
    const second = Math.round(total * 0.35);
    return { 1: first, 2: second, 3: Math.max(0, total - first - second) };
  }

  function chooseLessonStagePlan(pools) {
    for (let total = LESSON_TARGET_LENGTH; total >= 3; total--) {
      const counts = lessonStageCounts(total);
      if (counts[1] <= pools[1].length &&
          counts[2] <= pools[2].length &&
          counts[3] <= pools[3].length) {
        return { total: total, counts: counts };
      }
    }
    const fallback = {
      1: Math.min(1, pools[1].length),
      2: Math.min(1, pools[2].length),
      3: Math.min(1, pools[3].length)
    };
    return { total: fallback[1] + fallback[2] + fallback[3], counts: fallback };
  }

  // Внутри этапа сохраняем разнообразие типов, но не смешиваем этапы между собой.
  function pickMixedStageExercises(pool, count, priorityTypes) {
    const unique = dedupeLessonExercises(pool || []);
    if (count <= 0) return [];
    const groups = Object.create(null);
    unique.forEach(function (ex) {
      const key = String(ex.type || 'exercise');
      if (!groups[key]) groups[key] = [];
      groups[key].push(ex);
    });
    Object.keys(groups).forEach(function (key) {
      groups[key] = shuffle(groups[key]);
    });
    const typeOrder = [];
    (priorityTypes || []).forEach(function (key) {
      if (groups[key] && typeOrder.indexOf(key) === -1) typeOrder.push(key);
    });
    Object.keys(groups).forEach(function (key) {
      if (typeOrder.indexOf(key) === -1) typeOrder.push(key);
    });
    const picked = [];
    while (picked.length < count) {
      let added = false;
      for (let i = 0; i < typeOrder.length && picked.length < count; i++) {
        const group = groups[typeOrder[i]];
        if (group.length) {
          picked.push(group.shift());
          added = true;
        }
      }
      if (!added) break;
    }
    return shuffle(picked);
  }

  function buildLessonExercises(lesson) {
    const words = lesson.entries.filter(function (e) { return e.kind === 'word'; });
    const phrases = lesson.entries.filter(function (e) { return e.kind === 'phrase'; });
    const scaffoldPhrases = collectScaffoldPhrases(lesson);
    const distractorWords = collectWordDistractors(lesson, scaffoldPhrases);
    const stagePools = { 1: [], 2: [], 3: [] };

    // Этап 1. Только узнавание: перевод с выбором, пары и простое аудирование.
    lesson.entries.forEach(function (entry) {
      const mc = makeMC(entry, 'lv-ru', lesson.entries);
      mc.stage = 1;
      stagePools[1].push(mc);
      const listening = makeListening(entry, lesson.entries);
      listening.stage = 1;
      stagePools[1].push(listening);
    });
    if (words.length >= 2) {
      stagePools[1].push({
        type: 'match',
        stage: 1,
        pairs: shuffle(words).slice(0, Math.min(4, words.length))
      });
    }

    // Этап 2. Сборка фразы и подстановка: выбор варианта с мягкой
    // русской подсказкой, сборка фразы из слов и заполнение пропуска.
    words.concat(phrases).forEach(function (entry) {
      stagePools[2].push(makeHintExercise(entry, lesson.entries, scaffoldPhrases));
    });
    scaffoldPhrases.forEach(function (entry) {
      const build = makeBuildExercise(entry);
      if (build) stagePools[2].push(build);
      pickGapIndexes(phraseWordTokens(entry.lv)).forEach(function (index) {
        const gap = makeGapExercise(entry, index, distractorWords);
        if (gap) stagePools[2].push(gap);
      });
    });

    // Этап 3. Строгое закрепление: ручной ввод с клавиатуры.
    words.concat(phrases).forEach(function (entry) {
      stagePools[3].push(makeTypingExercise(entry, { stage: 3 }));
    });

    const dialogues = (lesson.dialogues || []).map(function (dialogue) {
      return {
        type: 'dialogue',
        stage: 3,
        dialogue: dialogue,
        context: dialogue.context,
        steps: dialogue.steps
      };
    });

    [1, 2, 3].forEach(function (stage) {
      stagePools[stage] = dedupeLessonExercises(stagePools[stage]);
    });
    const plan = chooseLessonStagePlan(stagePools);
    let queue = [];
    queue = queue.concat(pickMixedStageExercises(stagePools[1], plan.counts[1], ['mc', 'listening', 'match']));
    queue = queue.concat(pickMixedStageExercises(stagePools[2], plan.counts[2], ['build', 'gap', 'hint']));
    queue = queue.concat(pickMixedStageExercises(stagePools[3], plan.counts[3], ['type']));

    // В хардкоре ручной ввод начинается с самого первого задания,
    // но порядок этапов сохраняется.
    if (state && state.settings && state.settings.hardcore) {
      queue = convertLessonQueueToTyping(queue);
    }
    queue = queue.concat(dialogues);
    return dedupeLessonExercises(queue);
  }

  function startLesson(lesson) {
    lessonSession = {
      lessonId: lesson.id,
      exercises: buildLessonExercises(lesson),
      index: 0,
      correct: 0,
      wrong: 0,
      xp: 0,
      earned: 0,
      phase: 'exercise',
      feedback: null,
      typed: '',
      match: null,
      build: null,
      dialogue: null,
      autoSayText: null,
      requeued: 0,
      helpUsed: false,
      closeHint: '',
      saved: false,
      combo: 0,
      comboFlash: 0,
      progressShown: 0,
      fanfarePlayed: false
    };
    prepareQuestion();
    renderLessonSession();
    window.scrollTo(0, 0);
  }

  function prepareQuestion() {
    const s = lessonSession;
    if (!s) return;
    s.feedback = null;
    s.typed = '';
    s.closeHint = '';
    s.match = null;
    s.build = null;
    s.dialogue = null;
    s.autoSayText = null;
    s.comboFlash = 0;
    const ex = s.exercises[s.index];
    if (!ex) return;
    if (ex.type === 'match') {
      s.match = {
        left: ex.pairs.map(function (entry) { return { entry: entry }; }),
        right: shuffle(ex.pairs),
        matched: {},
        selectedLeft: null,
        selectedRight: null,
        mistakes: 0,
        flash: ''
      };
    }
    if (ex.type === 'build') {
      s.build = {
        chosen: [],
        bank: shuffle((ex.words || []).slice())
      };
    }
    if (ex.type === 'listening' || (ex.type === 'type' && ex.listen)) {
      s.autoSayText = ex.entry ? ex.entry.lv : '';
    }
    if (ex.type === 'dialogue') {
      s.dialogue = createDialogueState();
      advanceDialogue();
      if (s.dialogue.autoSay) {
        s.autoSayText = s.dialogue.autoSay;
        s.dialogue.autoSay = null;
      }
    }
  }

  function renderLessonSession() {
    const s = lessonSession;
    if (!s) return;
    renderNav();
    const app = document.getElementById('app');
    if (!app) return;

    if (s.phase === 'done') {
      app.innerHTML = viewLessonDone(s);
      bindLessonDone(s);
      return;
    }

    const ex = s.exercises[s.index];
    const total = s.exercises.length;
    const pct = Math.round((s.index / total) * 100);
    const shownPct = typeof s.progressShown === 'number' ? s.progressShown : 0;
    const comboBadge = s.comboFlash
      ? '<div class="combo-badge" role="status">🔥 Серия x' + s.comboFlash + '!</div>'
      : '';
    const stageMeta = ex && ex.stage ? LESSON_STAGE_META[ex.stage] : null;
    const stageBanner = stageMeta
      ? '<div class="stage-banner stage-banner-' + ex.stage + '">' +
          '<span class="stage-badge">Этап ' + ex.stage + ' из 3</span>' +
          '<span class="stage-copy"><b>' + esc(stageMeta.title) + '</b>' +
            '<small>' + esc(stageMeta.description) + '</small></span>' +
        '</div>'
      : '';
    const hardcoreQuick = state.settings.hardcore
      ? '<button class="icon-btn" id="hardcoreQuickBtn" type="button" title="Выключить хардкор" aria-label="Выключить хардкор">🔥</button>'
      : '';
    app.innerHTML = '' +
      '<div class="exercise-top">' +
        '<button class="icon-btn" id="exitLesson" type="button" title="Выйти из урока" aria-label="Выйти из урока">✕</button>' +
        '<div class="exercise-progress"><div class="bar bar-lg"><span class="bar-fill" id="lessonProgressFill" style="width:' + shownPct + '%"></span></div></div>' +
        '<span class="exercise-count">' + (s.index + 1) + ' / ' + total + '</span>' +
        hardcoreQuick +
      '</div>' +
      '<div class="exercise-wrap">' + stageBanner + comboBadge + renderExercise(ex) + '</div>';

    const progressFill = document.getElementById('lessonProgressFill');
    if (progressFill) {
      // Стартуем со старой ширины и на следующем кадре плавно едем к новой.
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { progressFill.style.width = pct + '%'; });
      });
    }
    s.progressShown = pct;

    bindExercise(ex);
    const chatThread = document.querySelector('.chat-thread');
    if (chatThread) chatThread.scrollTop = chatThread.scrollHeight;
    if (s.autoSayText) {
      const autoText = s.autoSayText;
      s.autoSayText = null;
      window.setTimeout(function () {
        if (lessonSession === s && !s.feedback) speak(autoText);
      }, 200);
    }
    const exit = document.getElementById('exitLesson');
    if (exit) {
      exit.addEventListener('click', function () {
        if (s.index > 0) {
          if (!window.confirm('Выйти из урока? Прогресс урока не сохранится.')) return;
        }
        location.hash = '#/lessons';
      });
    }
    const hardcoreExit = document.getElementById('hardcoreQuickBtn');
    if (hardcoreExit) {
      hardcoreExit.addEventListener('click', function () {
        if (!window.confirm('Выключить хардкор и вернуться к вводному экрану? Прогресс текущего урока не сохранится.')) return;
        state.settings.hardcore = false;
        saveState();
        toast('Хардкор выключен');
        renderRoute();
      });
    }
  }

  function renderExercise(ex) {
    const s = lessonSession;
    const fb = s.feedback;

    if (ex.type === 'mc') {
      const dir = ex.direction;
      const prompt = dir === 'lv-ru' ? ex.entry.lv : ex.entry.ru;
      const instruction = dir === 'lv-ru' ? 'Выбери перевод' : 'Как сказать по-латышски?';
      const optionsHtml = ex.options.map(function (opt, i) {
        let cls = 'option-btn';
        if (fb) {
          if (opt === ex.answer) cls += ' correct';
          else if (i === fb.pickedIndex) cls += ' wrong';
        }
        return '<button class="' + cls + '" type="button" data-opt-index="' + i + '"' + (fb ? ' disabled' : '') + '>' + highlightLv(opt) + '</button>';
      }).join('');
      return '<div class="exercise-card card">' +
          '<p class="exercise-instruction">' + instruction + '</p>' +
          '<div class="exercise-prompt">' +
            (dir === 'lv-ru'
              ? '<div class="prompt-lv"><span class="lv-text">' + (fb ? lvPhraseHtml(prompt, { lessonId: s.lessonId || '' }) : highlightLv(prompt)) + '</span> <button class="speak-btn" type="button" data-speak="' + esc(prompt) + '" aria-label="Прослушать">🔊</button></div>'
              : '<div class="prompt-ru">' + esc(prompt) + '</div>') +
          '</div>' +
          '<div class="options">' + optionsHtml + '</div>' +
        '</div>' +
        (fb ? renderFeedback(fb) : '');
    }

    if (ex.type === 'listening') {
      const optionsHtml = ex.options.map(function (opt, i) {
        let cls = 'option-btn';
        if (fb) {
          if (opt === ex.answer) cls += ' correct';
          else if (i === fb.pickedIndex) cls += ' wrong';
        }
        return '<button class="' + cls + '" type="button" data-opt-index="' + i + '"' + (fb ? ' disabled' : '') + '>' + esc(opt) + '</button>';
      }).join('');
      return '<div class="exercise-card card">' +
          '<p class="exercise-instruction">🎧 Аудирование</p>' +
          '<div class="exercise-prompt">' +
            '<div class="listen-prompt">' +
              '<div class="listen-icon" aria-hidden="true">🎧</div>' +
              '<p class="listen-hint">Послушай фразу и выбери её перевод. Текст откроется после проверки.</p>' +
              '<div class="listen-buttons">' +
                '<button class="btn btn-secondary listen-btn" type="button" data-speak="' + esc(ex.entry.lv) + '" data-rate="1" aria-label="Прослушать в обычном темпе 1.0x">🔊 1.0x</button>' +
                '<button class="btn btn-secondary listen-btn" type="button" data-speak="' + esc(ex.entry.lv) + '" data-rate="0.7" aria-label="Прослушать медленно 0.7x">🐢 0.7x</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="options">' + optionsHtml + '</div>' +
        '</div>' +
        (fb ? renderFeedback(fb) : '');
    }

    if (ex.type === 'hint') {
      const optionsHtml = ex.options.map(function (opt, i) {
        let cls = 'option-btn';
        if (fb) {
          if (opt === ex.answer) cls += ' correct';
          else if (i === fb.pickedIndex) cls += ' wrong';
        }
        return '<button class="' + cls + '" type="button" data-opt-index="' + i + '"' +
          (fb ? ' disabled' : '') + '>' + highlightLv(opt) + '</button>';
      }).join('');
      return '<div class="exercise-card card">' +
          '<p class="exercise-instruction">Выбери вариант</p>' +
          '<div class="exercise-prompt"><div class="prompt-ru">' + esc(ex.entry.ru) + '</div></div>' +
          '<div class="soft-hint"><b>Мягкая подсказка:</b> ' + esc(ex.softHint || '') + '</div>' +
          '<div class="options">' + optionsHtml + '</div>' +
        '</div>' +
        (fb ? renderFeedback(fb) : '');
    }

    if (ex.type === 'gap') {
      const phraseHtml = (ex.tokens || []).map(function (word, i) {
        if (i === ex.missingIndex) return '<span class="gap-blank">___</span>';
        return '<span class="gap-word">' + lvPhraseHtml(word, { lessonId: s.lessonId || '' }) + '</span>';
      }).join(' ');
      const optionsHtml = ex.options.map(function (opt, i) {
        let cls = 'option-btn';
        if (fb) {
          if (opt === ex.answer) cls += ' correct';
          else if (i === fb.pickedIndex) cls += ' wrong';
        }
        return '<button class="' + cls + '" type="button" data-opt-index="' + i + '"' +
          (fb ? ' disabled' : '') + '>' + highlightLv(opt) + '</button>';
      }).join('');
      const hintText = ex.entry && ex.entry.ru ? ex.entry.ru : ex.softHint;
      return '<div class="exercise-card card">' +
          '<p class="exercise-instruction">Подстановка слова</p>' +
          '<div class="exercise-prompt"><div class="gap-phrase" lang="lv">' + phraseHtml + '</div></div>' +
          (hintText
            ? '<div class="soft-hint"><b>Перевод-подсказка:</b> ' + esc(hintText) + '</div>'
            : '') +
          '<div class="options">' + optionsHtml + '</div>' +
        '</div>' +
        (fb ? renderFeedback(fb) : '');
    }

    if (ex.type === 'dialogue') {
      return renderDialogueExercise(ex);
    }

    if (ex.type === 'type') {
      const listen = !!ex.listen;
      const listenPromptHtml = listen
        ? '<div class="exercise-prompt">' +
            '<div class="listen-prompt">' +
              '<div class="listen-icon" aria-hidden="true">🎧</div>' +
              '<p class="listen-hint">Послушай фразу и напиши её по-латышски. Смысл подсказан по-русски, текст откроется после проверки.</p>' +
              '<div class="listen-buttons">' +
                '<button class="btn btn-secondary listen-btn" type="button" data-speak="' + esc(ex.entry.lv) + '" data-rate="1" aria-label="Прослушать в обычном темпе 1.0x">🔊 1.0x</button>' +
                '<button class="btn btn-secondary listen-btn" type="button" data-speak="' + esc(ex.entry.lv) + '" data-rate="0.7" aria-label="Прослушать медленно 0.7x">🐢 0.7x</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="exercise-prompt"><div class="prompt-ru">' + esc(ex.prompt) + '</div></div>'
        : '<div class="exercise-prompt"><div class="prompt-ru">' + esc(ex.prompt) + '</div></div>';
      return '<div class="exercise-card card">' +
          '<p class="exercise-instruction">' + (listen ? '🎧 Аудирование · напиши по-латышски' : 'Переведи на латышский') + '</p>' +
          listenPromptHtml +
          (!fb && s.closeHint ? closeTypoNoticeHtml(s.closeHint) : '') +
          '<form id="typeForm" class="type-form" autocomplete="off">' +
            '<input id="typeInput" class="type-input" type="text" placeholder="Напиши по-латышски…" spellcheck="false" autocapitalize="off" autocomplete="off" ' + (fb ? 'disabled' : '') + ' value="' + esc(s.typed || '') + '">' +
            '<div class="letters" aria-label="Латышская клавиатура">' + letterButtonsHtml('typeInput', !!fb) + '</div>' +
            (fb ? '' :
              '<div class="type-actions">' +
                '<button type="submit" class="btn btn-primary" id="checkBtn">Проверить</button>' +
                '<button type="button" class="btn btn-ghost" id="showAnswerBtn">Не знаю</button>' +
                hintTicketButtonHtml('useHintTicketBtn') +
              '</div>') +
          '</form>' +
        '</div>' +
        (fb ? renderFeedback(fb) : '');
    }

    if (ex.type === 'build') {
      const b = s.build || { chosen: [], bank: shuffle((ex.words || []).slice()) };
      const chosenHtml = b.chosen.length
        ? b.chosen.map(function (word, i) {
            return '<button class="build-word chosen" type="button" data-build-remove="' + i + '"' +
              (fb ? ' disabled' : '') + ' aria-label="Убрать слово ' + esc(word) + '">' +
              highlightLv(word) + '</button>';
          }).join('')
        : '<span class="build-placeholder">Нажимай на слова ниже в нужном порядке…</span>';
      const bankHtml = b.bank.map(function (word, i) {
        return '<button class="build-word" type="button" data-build-add="' + i + '"' +
          (fb ? ' disabled' : '') + ' aria-label="Добавить слово ' + esc(word) + '">' +
          highlightLv(word) + '</button>';
      }).join('');
      return '<div class="exercise-card card">' +
          '<p class="exercise-instruction">Собери фразу из слов</p>' +
          '<div class="exercise-prompt"><div class="prompt-ru">' + esc(ex.prompt || ex.entry.ru) + '</div></div>' +
          '<div class="soft-hint"><b>Мягкая подсказка:</b> ' + esc(ex.softHint || '') + '</div>' +
          '<div class="build-chosen" aria-label="Собранная фраза">' + chosenHtml + '</div>' +
          '<div class="build-bank" aria-label="Слова для сборки">' + bankHtml + '</div>' +
          (fb ? '' :
            '<div class="type-actions build-actions">' +
              '<button type="button" class="btn btn-primary" id="buildCheckBtn">Проверить</button>' +
              '<button type="button" class="btn btn-ghost btn-small" id="buildClearBtn">Сбросить</button>' +
            '</div>') +
        '</div>' +
        (fb ? renderFeedback(fb) : '');
    }

    if (ex.type === 'match') {
      const m = s.match;
      const matched = m.matched;
      const leftHtml = m.left.map(function (item) {
        const id = item.entry.id;
        const cls = 'match-btn' + (matched[id] ? ' matched' : '') + (m.selectedLeft === id ? ' selected' : '');
        return '<button class="' + cls + '" type="button" data-side="left" data-pair-id="' + esc(id) + '"' + (matched[id] ? ' disabled' : '') + '>' + esc(item.entry.ru) + '</button>';
      }).join('');
      const rightHtml = m.right.map(function (entry) {
        const id = entry.id;
        const cls = 'match-btn' + (matched[id] ? ' matched' : '') + (m.selectedRight === id ? ' selected' : '');
        return '<button class="' + cls + '" type="button" data-side="right" data-pair-id="' + esc(id) + '"' + (matched[id] ? ' disabled' : '') + '>' + highlightLv(entry.lv) + '</button>';
      }).join('');
      return '<div class="exercise-card card">' +
          '<p class="exercise-instruction">Соедини пары</p>' +
          '<div class="exercise-prompt"><div class="prompt-ru" style="font-size:20px">Найди перевод для каждого слова</div></div>' +
          '<div class="match-grid">' +
            '<div class="match-col">' + leftHtml + '</div>' +
            '<div class="match-col">' + rightHtml + '</div>' +
          '</div>' +
          (m.flash ? '<p class="match-error" role="alert">' + esc(m.flash) + '</p>' : '') +
        '</div>' +
        (fb ? renderFeedback(fb) : '');
    }

    return '';
  }

  function createDialogueState() {
    return {
      stepIndex: 0,
      history: [],
      mistakes: 0,
      stepMistakes: 0,
      flash: '',
      closeFlash: '',
      typed: '',
      hint: false,
      hintUsed: false,
      helpUsed: false,
      showAnswer: false,
      synonymUsed: false,
      variantUsed: false,
      typoUsed: false,
      references: [],
      autoSay: null,
      done: false
    };
  }

  // Добавляет в историю чата все реплики NPC до следующего шага пользователя.
  function advanceDialogue() {
    const s = lessonSession;
    const d = s && s.dialogue;
    const ex = s && s.exercises[s.index];
    if (!d || !ex || ex.type !== 'dialogue') return;
    while (d.stepIndex < ex.steps.length) {
      const step = ex.steps[d.stepIndex];
      if (step.speaker !== 'user') {
        d.history.push({ speaker: 'npc', lv: step.lv, ru: step.ru });
        d.autoSay = step.lv;
        d.stepIndex += 1;
        continue;
      }
      break;
    }
    if (d.stepIndex >= ex.steps.length) d.done = true;
  }

  function hintWordNumbers(numbers) {
    if (!numbers.length) return '';
    if (numbers.length === 1) return String(numbers[0]);
    if (numbers.length === 2) return numbers[0] + ' и ' + numbers[1];
    return numbers.slice(0, -1).join(', ') + ' и ' + numbers[numbers.length - 1];
  }

  // Контекстная подсказка: разбирает уже введённую попытку и называет тип
  // ошибки, не раскрывая весь ответ.
  function diagnoseTypedAnswer(input, answer) {
    const attemptText = normalizeText(input);
    const answerText = normalizeText(answer);
    if (!answerText) return '';
    const answerWords = answerText.split(' ').filter(Boolean);
    const attemptWords = attemptText.split(' ').filter(Boolean);
    // Для диагностики местоимения считаем обычными словами: иначе
    // «kā tu iet» выглядело бы как пропуск слова, хотя ошибка в слове №2.
    const answerCanonical = canonicalWordTokens(answerText, true);
    const attemptCanonical = canonicalWordTokens(attemptText, true);

    // Ошибка только в надстрочных знаках.
    if (attemptText && stripDiacritics(attemptText) === stripDiacritics(answerText) &&
        attemptText !== answerText) {
      let indices = [];
      if (attemptWords.length === answerWords.length) {
        for (let i = 0; i < answerWords.length; i++) {
          if (attemptWords[i] !== answerWords[i] &&
              stripDiacritics(attemptWords[i]) === stripDiacritics(answerWords[i])) {
            indices.push(i + 1);
          }
        }
      }
      return indices.length
        ? 'Диакритика: в слове №' + hintWordNumbers(indices) +
          ' проверь долгие гласные и мягкие согласные.'
        : 'Диакритика: проверь долгие гласные и мягкие согласные.';
    }

    // Те же слова, но в другом порядке.
    if (attemptCanonical.length && answerCanonical.length &&
        attemptCanonical.slice().sort().join(' ') === answerCanonical.slice().sort().join(' ') &&
        attemptCanonical.join(' ') !== answerCanonical.join(' ')) {
      return 'Порядок слов: все слова на месте, но стоят в другом порядке.';
    }

    // Пропущенное или лишнее слово.
    if (attemptCanonical.length && answerCanonical.length &&
        attemptCanonical.length < answerCanonical.length) {
      return 'Пропущено слово: в эталоне ' + answerCanonical.length + ' ' +
        pluralRu(answerCanonical.length, ['слово', 'слова', 'слов']) +
        ', у тебя ' + attemptCanonical.length + '. Проверь, все ли слова на месте.';
    }
    if (attemptCanonical.length > answerCanonical.length && answerCanonical.length) {
      return 'Лишнее слово: в ответе ' + answerCanonical.length + ' ' +
        pluralRu(answerCanonical.length, ['слово', 'слова', 'слов']) +
        ', у тебя ' + attemptCanonical.length + '.';
    }

    // Ошибка в конкретном слове (по порядковому номеру).
    if (attemptCanonical.length && attemptCanonical.length === answerCanonical.length) {
      const wrong = [];
      for (let i = 0; i < answerCanonical.length; i++) {
        if (attemptCanonical[i] !== answerCanonical[i]) wrong.push(i + 1);
      }
      if (wrong.length === 1) {
        return 'Ошибка в слове №' + wrong[0] + ': проверь его написание.';
      }
      if (wrong.length > 1) {
        return 'Проверь слова №' + hintWordNumbers(wrong) + ': в них есть расхождения.';
      }
    }

    // Если попытки ещё не было или разбор не помог — только первый шаг.
    const words = answerText.split(' ').filter(Boolean);
    const first = Array.from(String(answer || '').trim())[0] || '';
    let hint = 'Начни с буквы «' + first + '».';
    if (words.length > 1) {
      hint += ' Слов в ответе: ' + words.length + '.';
    } else {
      hint += ' Букв в слове: ' + Array.from(answerText.replace(/\s+/g, '')).length + '.';
    }
    return hint;
  }

  function dialogueHintText(answer, attempt) {
    const analysis = attempt ? diagnoseTypedAnswer(attempt, answer) : '';
    if (analysis) return analysis;
    return diagnoseTypedAnswer('', answer);
  }

  function renderDialogueExercise(ex) {
    const s = lessonSession;
    const d = s.dialogue;
    const fb = s.feedback;
    if (!d) return '';
    const historyHtml = d.history.map(function (msg) {
      if (msg.speaker === 'npc') {
        return '<div class="chat-row npc">' +
            '<div class="chat-avatar" aria-hidden="true">🧑</div>' +
            '<div class="chat-bubble">' +
              '<div class="chat-lv">' + lvPhraseHtml(msg.lv, { lessonId: s.lessonId || '' }) + '</div>' +
              (msg.ru ? '<div class="chat-ru">' + esc(msg.ru) + '</div>' : '') +
              '<button class="speak-btn chat-speak" type="button" data-speak="' + esc(msg.lv) + '" aria-label="Прослушать реплику">🔊</button>' +
            '</div>' +
          '</div>';
      }
      return '<div class="chat-row user">' +
          '<div class="chat-avatar" aria-hidden="true">🙋</div>' +
          '<div class="chat-bubble"><div class="chat-lv">' + lvPhraseHtml(msg.lv, { lessonId: s.lessonId || '' }) + '</div></div>' +
        '</div>';
    }).join('');

    let taskHtml = '';
    if (!d.done && !fb) {
      const step = ex.steps[d.stepIndex];
      if (step && step.speaker === 'user') {
        const noHelp = !!ex.noHelp;
        const hintHtml = d.hint && !noHelp
          ? '<p class="dialogue-hint" role="status">💡 ' + esc(dialogueHintText(step.answer, d.typed)) + '</p>'
          : '';
        const answerHtml = d.showAnswer && !noHelp
          ? '<p class="dialogue-answer" role="status">Правильный ответ: <b>' +
            lvPhraseHtml(step.answer, { lessonId: s.lessonId || '' }) + '</b></p>'
          : '';
        const hintButton = noHelp
          ? ''
          : '<button type="button" class="btn btn-ghost btn-small" id="dialogueHintBtn" aria-expanded="' +
              (d.hint ? 'true' : 'false') + '">💡 Подсказка</button>';
        const showAnswerButton = !noHelp && !d.showAnswer && (d.mistakes >= 1 || d.stepMistakes >= 1)
          ? '<button type="button" class="btn btn-ghost btn-small" id="dialogueShowAnswerBtn">Показать ответ</button>'
          : '';
        const remindButton = noHelp
          ? '<button type="button" class="btn btn-ghost btn-small" id="dialogueRemindBtn">Напомнить ответ</button>'
          : '';
        const ticketButton = noHelp ? '' : hintTicketButtonHtml('dialogueHintTicketBtn');
        const retryNote = noHelp
          ? '<p class="dialogue-nohelp">Это задание вернулось для закрепления без подсказок. ' +
            'Если забыл фразу, нажми «Напомнить ответ».</p>'
          : '';
        taskHtml = '<div class="dialogue-task">' +
            '<p class="dialogue-prompt">' + esc(step.prompt || 'Напиши ответ по-латышски') + '</p>' +
            retryNote +
            hintHtml +
            answerHtml +
            '<form id="dialogueForm" class="type-form" autocomplete="off">' +
              '<input id="dialogueInput" class="type-input" type="text" placeholder="Напиши по-латышски…" spellcheck="false" autocapitalize="off" autocomplete="off" value="' + esc(d.typed || '') + '">' +
              '<div class="letters" aria-label="Латышская клавиатура">' + letterButtonsHtml('dialogueInput', false) + '</div>' +
              '<div class="type-actions">' +
                '<button type="submit" class="btn btn-primary" id="dialogueCheckBtn">Ответить</button>' +
                hintButton +
                showAnswerButton +
                ticketButton +
                remindButton +
              '</div>' +
            '</form>' +
          '</div>';
      }
    }

    return '<div class="exercise-card card">' +
        '<p class="exercise-instruction">Диалог · живой разговор</p>' +
        (ex.context ? '<div class="dialogue-context">' + esc(ex.context) + '</div>' : '') +
        '<div class="chat-thread">' + historyHtml + '</div>' +
        (d.closeFlash ? closeTypoNoticeHtml(d.closeFlash) : '') +
        (d.flash ? '<p class="match-error" role="alert">' + esc(d.flash) + '</p>' : '') +
        taskHtml +
      '</div>' +
      (fb ? renderFeedback(fb) : '');
  }

  function finishDialogueStep(answerText, softHint) {
    const s = lessonSession;
    const d = s && s.dialogue;
    const ex = s && s.exercises[s.index];
    if (!d || !ex || ex.type !== 'dialogue' || d.done || s.feedback) return;
    const step = ex.steps[d.stepIndex];
    if (!step || step.speaker !== 'user') return;
    if (softHint && softHint.synonym) d.synonymUsed = true;
    if (softHint && softHint.variant) d.variantUsed = true;
    if (softHint && softHint.typo) d.typoUsed = true;
    d.references.push(step.answer);
    d.history.push({ speaker: 'user', lv: answerText });
    d.stepIndex += 1;
    d.flash = '';
    d.closeFlash = '';
    d.typed = '';
    d.hint = false;
    d.showAnswer = false;
    d.stepMistakes = 0;
    advanceDialogue();
    if (d.done) {
      const helped = !!d.helpUsed;
      const passed = helped || d.mistakes === 0;
      s.feedback = {
        isCorrect: passed,
        helped: helped,
        approx: !helped && !d.synonymUsed && d.typoUsed,
        synonym: !helped && d.synonymUsed,
        variant: !helped && d.variantUsed,
        typo: !helped && d.typoUsed,
        pickedIndex: null,
        expected: softHint && softHint.expected ? softHint.expected : answerText,
        references: d.references.slice()
      };
      s.autoSayText = null;
      recordAnswer(s.feedback.isCorrect, ex);
    } else if (d.autoSay) {
      s.autoSayText = d.autoSay;
      d.autoSay = null;
    }
    if (!d.done && softHint) {
      if (softHint.variant) toast('Засчитано! Отличный вариант');
      else if (softHint.synonym) toast('Засчитано! Отличный синоним');
      else if (softHint.typo) toast('Почти верно — проверь опечатку');
    }
    renderLessonSession();
  }

  function submitDialogueInput(rawValue) {
    const s = lessonSession;
    const d = s && s.dialogue;
    const ex = s && s.exercises[s.index];
    if (!d || !ex || ex.type !== 'dialogue' || d.done || s.feedback) return;
    const step = ex.steps[d.stepIndex];
    if (!step || step.speaker !== 'user') return;
    const result = checkTyped(rawValue, step.answer);
    if (result.close) {
      d.typed = rawValue;
      d.closeFlash = 'Проверь написание и попробуй ещё раз.';
      renderLessonSession();
      return;
    }
    d.closeFlash = '';
    recordTypedAttempt(result.correct, !!d.helpUsed);
    saveState();
    if (!result.correct) {
      d.mistakes += 1;
      d.stepMistakes += 1;
      d.typed = rawValue;
      d.flash = 'Пока не то. Проверь написание и попробуй снова.';
      renderLessonSession();
      return;
    }
    finishDialogueStep(rawValue, {
      synonym: result.synonym,
      variant: result.variant,
      typo: result.typo,
      approx: result.approx,
      expected: step.answer
    });
  }

  // Аварийный выход из режима «без подсказок»: показываем эталон и
  // отправляем карточку в конец очереди, чтобы не было тупика.
  function remindDialogueAnswer() {
    const s = lessonSession;
    const d = s && s.dialogue;
    const ex = s && s.exercises[s.index];
    if (!s || !d || !ex || ex.type !== 'dialogue' || s.feedback || !ex.noHelp) return;
    const step = ex.steps[d.stepIndex];
    if (!step || step.speaker !== 'user') return;
    s.helpUsed = true;
    s.feedback = {
      isCorrect: true,
      helped: true,
      reminded: true,
      synonym: false,
      variant: false,
      typo: false,
      approx: false,
      pickedIndex: null,
      expected: step.answer
    };
    autoSay(step.answer);
    renderLessonSession();
  }

  function renderFeedback(fb) {
    const s = lessonSession;
    const ex = s.exercises[s.index];
    const isLast = s.index === s.exercises.length - 1;
    const willFinish = isLast && fb.isCorrect && !fb.helped && !fb.reminded;
    const entry = ex.entry || null;
    let title;
    if (fb.reminded) title = 'Напоминание ответа';
    else if (fb.helped) title = 'Пройдено с помощью';
    else if (fb.ticketUsed) title = 'Ответ подсмотрен по жетону';
    else if (fb.isCorrect) {
      if (fb.variant) title = 'Засчитано! Отличный вариант';
      else if (fb.synonym) title = 'Засчитано! Отличный синоним';
      else if (fb.approx || fb.typo) title = 'Почти верно — проверь опечатку';
      else title = 'Правильно!';
    }
    else if (ex.type === 'dialogue') title = 'Диалог пройден, но были ошибки';
    else title = 'Правильный ответ:';

    let answerHtml = '';
    if (entry) {
      answerHtml = '<div class="feedback-answer">' +
        lvPhraseHtml(entry.lv, { lessonId: entry.lessonId || s.lessonId || '' }) +
        '<span class="feedback-ru">' + translationInlineHtml(entry.ru) + '</span>' +
      '</div>' +
      phoneticInfoHtml(entry.lv, 'feedback', entry.transcription);
      if (fb.variant || fb.synonym) {
        answerHtml += '<div class="feedback-hint">' +
          (fb.variant ? 'Твой вариант — отличный вариант. ' : 'Твой вариант — отличный синоним. ') +
          'Эталон урока: <b>' + lvPhraseHtml(entry.lv, { lessonId: entry.lessonId || s.lessonId || '' }) + '</b>.</div>';
      }
    } else if (ex.type === 'dialogue') {
      if (fb.reminded) {
        answerHtml = '<div class="feedback-answer">Эталонный ответ: <b>' +
          lvPhraseHtml(fb.expected || '', { lessonId: s.lessonId || '' }) + '</b></div>';
      } else {
        answerHtml = '<div class="feedback-answer">' +
          (fb.helped
            ? 'Диалог пройден с помощью. Задание вернётся в конец очереди.'
            : (fb.isCorrect ? 'Все реплики введены верно!' : 'Ошибочные реплики нужно повторить.')) +
        '</div>';
      }
      if ((fb.variant || fb.synonym || fb.approx || fb.typo) &&
          Array.isArray(fb.references) && fb.references.length) {
        answerHtml += '<div class="feedback-hint">Эталонные реплики из урока: <b>' +
          fb.references.map(function (text) {
            return lvPhraseHtml(text, { lessonId: s.lessonId || '' });
          }).join(' · ') +
          '</b>.</div>';
      }
    } else if (ex.type === 'match') {
      answerHtml = '<div class="feedback-answer">' + (fb.isCorrect ? 'Все пары соединены верно!' : 'Пары соединены с ошибками.') + '</div>';
    }
    let masteryNote = '';
    if (fb.reminded) {
      masteryNote = '<div class="muted small" style="margin-top:6px">Карточка вернётся в конец очереди — попробуй ещё раз, когда вспомнишь фразу.</div>';
    } else if (fb.helped) {
      masteryNote = '<div class="muted small" style="margin-top:6px">Задание вернётся в конец очереди — закрепи его без подсказок.</div>';
    } else if (fb.ticketUsed) {
      masteryNote = '<div class="muted small" style="margin-top:6px">Жетон снял штраф: задание не вернётся в конец очереди. Урок не будет засчитан как пройденный без подсказок.</div>';
    } else if (!fb.isCorrect) {
      masteryNote = '<div class="muted small" style="margin-top:6px">Задание вернётся в конец очереди — реши его ещё раз, чтобы завершить урок.</div>';
    }
    const unknownWords = unknownWordFormHtml(s.lessonId, entry ? entry.id : '');
    const leftActions = (entry
      ? '<button class="speak-btn" type="button" data-speak="' + esc(entry.lv) + '" aria-label="Прослушать ответ">🔊</button>' +
        favoriteButtonHtml(entry.id, entry.lv)
      : '<span></span>');

    return '<div class="feedback ' + ((fb.helped || fb.reminded || fb.ticketUsed) ? 'helped' : (fb.isCorrect ? 'good' : 'bad')) + '">' +
      '<div class="feedback-icon">' + (fb.ticketUsed ? uiIcon('ticket') : (fb.reminded ? '💡' : (fb.helped ? '🤝' : (fb.isCorrect ? '✓' : '✕')))) + '</div>' +
      '<div class="feedback-body">' +
        '<div class="feedback-title">' + title + '</div>' +
        answerHtml +
        masteryNote +
        unknownWords +
        '<div class="feedback-actions">' +
          '<div class="feedback-left">' + leftActions + '</div>' +
          '<button class="btn btn-primary" id="continueBtn" type="button">' +
            (fb.reminded ? 'В конец очереди →' : (willFinish ? 'Завершить' : 'Дальше →')) +
          '</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function bindExercise(ex) {
    const s = lessonSession;
    if (!s) return;

    if (s.feedback) {
      const cont = document.getElementById('continueBtn');
      if (cont) cont.addEventListener('click', continueLesson);
    }

    if ((ex.type === 'mc' || ex.type === 'listening' || ex.type === 'hint' || ex.type === 'gap') && !s.feedback) {
      document.querySelectorAll('.option-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (s.feedback) return;
          const idx = Number(btn.dataset.optIndex);
          const correct = ex.options[idx] === ex.answer;
          s.feedback = { isCorrect: correct, approx: false, pickedIndex: idx };
          recordAnswer(correct, ex);
          autoSay(ex.entry.lv);
          renderLessonSession();
        });
      });
      return;
    }

    if (ex.type === 'build' && !s.feedback) {
      if (!s.build) s.build = { chosen: [], bank: shuffle((ex.words || []).slice()) };
      document.querySelectorAll('[data-build-add]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (s.feedback || !s.build) return;
          const idx = Number(btn.getAttribute('data-build-add'));
          if (!(idx >= 0 && idx < s.build.bank.length)) return;
          s.build.chosen.push(s.build.bank.splice(idx, 1)[0]);
          renderLessonSession();
        });
      });
      document.querySelectorAll('[data-build-remove]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (s.feedback || !s.build) return;
          const idx = Number(btn.getAttribute('data-build-remove'));
          if (!(idx >= 0 && idx < s.build.chosen.length)) return;
          s.build.bank.push(s.build.chosen.splice(idx, 1)[0]);
          renderLessonSession();
        });
      });
      const clear = document.getElementById('buildClearBtn');
      if (clear) {
        clear.addEventListener('click', function () {
          if (s.feedback) return;
          s.build = { chosen: [], bank: shuffle((ex.words || []).slice()) };
          renderLessonSession();
        });
      }
      const check = document.getElementById('buildCheckBtn');
      if (check) {
        check.addEventListener('click', function () {
          if (s.feedback || !s.build) return;
          const answer = s.build.chosen.join(' ');
          if (!answer.trim()) {
            toast('Собери фразу из слов');
            return;
          }
          const result = checkTyped(answer, ex.answer);
          s.feedback = {
            isCorrect: result.correct,
            approx: result.approx,
            synonym: result.synonym,
            variant: result.variant,
            typo: result.typo,
            pickedIndex: null,
            expected: ex.answer
          };
          recordAnswer(result.correct, ex);
          autoSay(ex.entry.lv);
          renderLessonSession();
        });
      }
      return;
    }

    if (ex.type === 'type' && !s.feedback) {
      const input = document.getElementById('typeInput');
      const form = document.getElementById('typeForm');
      if (input) input.focus();
      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          const typed = input ? input.value : '';
          if (!typed.trim()) { toast('Сначала введи перевод'); return; }
          s.typed = typed;
          const result = checkTyped(typed, ex.answer);
          if (result.close) {
            s.closeHint = 'Проверь написание и попробуй ещё раз.';
            renderLessonSession();
            return;
          }
          s.closeHint = '';
          s.feedback = {
            isCorrect: result.correct,
            approx: result.approx,
            synonym: result.synonym,
            variant: result.variant,
            typo: result.typo,
            pickedIndex: null,
            expected: ex.answer
          };
          recordTypedAttempt(result.correct, false);
          recordAnswer(result.correct, ex);
          autoSay(ex.entry.lv);
          renderLessonSession();
        });
      }
      document.querySelectorAll('.letter-btn').forEach(function (btn) {
        btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
        btn.addEventListener('click', function () { activateLetterButton(btn, 'typeInput'); });
      });
      const show = document.getElementById('showAnswerBtn');
      if (show) {
        show.addEventListener('click', function () {
          s.helpUsed = true;
          s.typed = input ? input.value : '';
          s.closeHint = '';
          s.feedback = { isCorrect: false, approx: false, pickedIndex: null };
          recordTypedAttempt(false, false);
          recordAnswer(false, ex);
          autoSay(ex.entry.lv);
          renderLessonSession();
        });
      }
      const hintTicket = document.getElementById('useHintTicketBtn');
      if (hintTicket) {
        hintTicket.addEventListener('click', function () {
          if (!consumeHintToken()) {
            toast('Жетонов подсказки нет');
            return;
          }
          s.helpUsed = true;
          s.typed = input ? input.value : '';
          s.closeHint = '';
          s.feedback = {
            isCorrect: true,
            helped: false,
            ticketUsed: true,
            approx: false,
            synonym: false,
            variant: false,
            typo: false,
            pickedIndex: null,
            expected: ex.answer
          };
          recordAnswer(true, ex);
          autoSay(ex.entry.lv);
          renderLessonSession();
        });
      }
      return;
    }

    if (ex.type === 'dialogue' && !s.feedback) {
      const form = document.getElementById('dialogueForm');
      const input = document.getElementById('dialogueInput');
      if (input) input.focus();
      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          const value = input ? input.value : '';
          if (!value.trim()) { toast('Сначала введи ответ'); return; }
          submitDialogueInput(value);
        });
      }
      document.querySelectorAll('.letter-btn').forEach(function (btn) {
        btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
        btn.addEventListener('click', function () { activateLetterButton(btn, 'dialogueInput'); });
      });
      const hintBtn = document.getElementById('dialogueHintBtn');
      if (hintBtn) {
        hintBtn.addEventListener('click', function () {
          const d = s.dialogue;
          if (!d) return;
          d.typed = input ? input.value : d.typed;
          d.hint = !d.hint;
          if (d.hint) {
            s.helpUsed = true;
            d.hintUsed = true;
            d.helpUsed = true;
          }
          renderLessonSession();
        });
      }
      const showAnswerBtn = document.getElementById('dialogueShowAnswerBtn');
      if (showAnswerBtn) {
        showAnswerBtn.addEventListener('click', function () {
          const d = s.dialogue;
          const step = ex.steps[d ? d.stepIndex : -1];
          if (!d || !step || step.speaker !== 'user') return;
          d.typed = step.answer;
          d.showAnswer = true;
          s.helpUsed = true;
          d.hintUsed = true;
          d.helpUsed = true;
          autoSay(step.answer);
          renderLessonSession();
        });
      }
      const dialogueTicket = document.getElementById('dialogueHintTicketBtn');
      if (dialogueTicket) {
        dialogueTicket.addEventListener('click', function () {
          const d = s.dialogue;
          if (!d) return;
          if (!consumeHintToken()) {
            toast('Жетонов подсказки нет');
            return;
          }
          s.helpUsed = true;
          d.typed = input ? input.value : d.typed;
          d.showAnswer = true;
          renderLessonSession();
        });
      }
      const remindBtn = document.getElementById('dialogueRemindBtn');
      if (remindBtn) remindBtn.addEventListener('click', remindDialogueAnswer);
      return;
    }

    if (ex.type === 'match' && !s.feedback) {
      document.querySelectorAll('.match-btn').forEach(function (btn) {
        btn.addEventListener('click', function () { onMatchClick(btn.dataset.side, btn.dataset.pairId); });
      });
    }
  }

  function insertLetter(ch, targetId) {
    const input = document.getElementById(targetId || 'typeInput');
    if (!input || input.disabled) return;
    const start = input.selectionStart != null ? input.selectionStart : input.value.length;
    const end = input.selectionEnd != null ? input.selectionEnd : input.value.length;
    input.value = input.value.slice(0, start) + ch + input.value.slice(end);
    const pos = start + ch.length;
    input.focus();
    try { input.setSelectionRange(pos, pos); } catch (e) { /* ignore */ }
  }

  function deleteBeforeCursor(targetId) {
    const input = document.getElementById(targetId || 'typeInput');
    if (!input || input.disabled) return;
    const start = input.selectionStart != null ? input.selectionStart : input.value.length;
    const end = input.selectionEnd != null ? input.selectionEnd : start;
    let pos = start;
    if (start !== end) {
      input.value = input.value.slice(0, start) + input.value.slice(end);
    } else if (start > 0) {
      const value = input.value;
      const previous = value.charAt(start - 1);
      const beforePrevious = start > 1 ? value.charAt(start - 2) : '';
      // Не разрываем суррогатную пару, если в поле попал эмодзи.
      const step = /[\uDC00-\uDFFF]/.test(previous) && /[\uD800-\uDBFF]/.test(beforePrevious) ? 2 : 1;
      pos = start - step;
      input.value = value.slice(0, pos) + value.slice(end);
    }
    input.focus();
    try { input.setSelectionRange(pos, pos); } catch (e) { /* ignore */ }
  }

  function activateLetterButton(btn, fallbackTargetId) {
    const targetId = btn.dataset.target || fallbackTargetId;
    if (btn.dataset.action === 'backspace') deleteBeforeCursor(targetId);
    else insertLetter(btn.dataset.letter, targetId);
  }

  function onMatchClick(side, id) {
    const s = lessonSession;
    const m = s && s.match;
    if (!m || m.matched[id] || s.feedback) return;
    m.flash = '';
    if (side === 'left') m.selectedLeft = m.selectedLeft === id ? null : id;
    else m.selectedRight = m.selectedRight === id ? null : id;

    if (m.selectedLeft && m.selectedRight) {
      if (m.selectedLeft === m.selectedRight) {
        m.matched[m.selectedLeft] = true;
        m.selectedLeft = null;
        m.selectedRight = null;
        if (Object.keys(m.matched).length === m.left.length) {
          const ex = s.exercises[s.index];
          const clean = m.mistakes === 0;
          s.feedback = { isCorrect: clean, approx: false, pickedIndex: null };
          recordAnswer(clean, ex);
        }
      } else {
        m.mistakes += 1;
        m.selectedLeft = null;
        m.selectedRight = null;
        m.flash = 'Не совпало. Попробуй другую пару.';
      }
    }
    renderLessonSession();
  }

  function isComboMilestone(n) {
    return COMBO_MILESTONES.indexOf(n) !== -1 || (n > 10 && n % 5 === 0);
  }

  function recordAnswer(correct, ex) {
    const s = lessonSession;
    if (!s) return;
    state.stats.answers += 1;
    if (correct) {
      state.stats.correct += 1;
      s.correct += 1;
      s.xp += CORRECT_XP;
      s.combo = (s.combo || 0) + 1;
      if (isComboMilestone(s.combo)) s.comboFlash = s.combo;
      playSfx('correct');
    } else {
      s.wrong += 1;
      s.combo = 0;
      if (ex && ex.entry) recordEntryMistake(ex.entry);
      playSfx('wrong');
    }
    saveState();
  }

  function continueLesson() {
    const s = lessonSession;
    if (!s) return;
    if (s.feedback && (!s.feedback.isCorrect || s.feedback.helped)) {
      // Mastery Loop: ошибочное или пройденное с подсказкой задание
      // возвращается в конец очереди урока.
      if (s.feedback.helped) s.exercises[s.index].noHelp = true;
      s.exercises.push(s.exercises[s.index]);
      s.requeued = (s.requeued || 0) + 1;
    }
    if (s.index >= s.exercises.length - 1) {
      finishLesson();
      return;
    }
    s.index += 1;
    prepareQuestion();
    renderLessonSession();
    window.scrollTo(0, 0);
  }

  function finishLesson() {
    const s = lessonSession;
    if (!s) return;
    const lesson = LESSON_BY_ID[s.lessonId];
    if (!s.saved) {
      const total = s.exercises.length;
      const prev = state.completed[lesson.id];
      const isNewLesson = !prev;
      const today = dateStr();
      state.completed[lesson.id] = {
        score: s.correct,
        total: total,
        best: Math.max(prev ? (prev.best || 0) : 0, s.correct),
        date: today,
        // Урок засчитывается как освоенный без подсказок только если
        // в этом прохождении не использовались «Не знаю», подсказки и
        // жетоны. Однажды полученная отметка не сгорает при перепрохождении.
        noHelp: !!(prev && prev.noHelp) || !s.helpUsed
      };
      if (!Array.isArray(state.lessonHistory)) state.lessonHistory = [];
      state.lessonHistory.push({ lessonId: lesson.id, date: today });
      if (state.lessonHistory.length > 500) state.lessonHistory = state.lessonHistory.slice(-500);
      lesson.entries.forEach(function (entry) {
        if (!state.srs[entry.id]) {
          state.srs[entry.id] = { box: 0, due: Date.now(), reps: 0, lapses: 0, learnedAt: Date.now() };
        }
      });
      if (isNewLesson) {
        recordNewLessonToday();
      }
      state.stats.sessions += 1;
      s.earned = s.xp + LESSON_XP_BONUS;
      addXp(s.earned);
      saveState();
      s.saved = true;
    }
    s.phase = 'done';
    renderLessonSession();
    window.scrollTo(0, 0);
    celebrate();
    if (!s.fanfarePlayed) {
      s.fanfarePlayed = true;
      playSfx('fanfare');
    }
  }

  function viewLessonDone(s) {
    const lesson = LESSON_BY_ID[s.lessonId];
    const total = s.exercises.length;
    const pct = total ? Math.round((s.correct / total) * 100) : 0;
    const next = LESSONS[lesson.index + 1] || null;
    const nextUnlocked = next && isLessonUnlocked(next.index);
    return '<div class="done-wrap">' +
      '<section class="card done-card">' +
        '<div class="done-emoji">🎉</div>' +
        '<h1>Lieliski! Отлично!</h1>' +
        '<p class="page-sub">Урок «' + esc(lesson.title) + '» пройден.</p>' +
        '<div class="done-stats">' +
          '<div><b>' + s.correct + '/' + total + '</b><span>верных ответов</span></div>' +
          '<div><b>' + pct + '%</b><span>результат</span></div>' +
          '<div><b>+' + s.earned + '</b><span>XP</span></div>' +
        '</div>' +
        '<p class="done-note">Все слова урока добавлены в повторение. Загляни в раздел «Повторение», когда будет удобно.</p>' +
        '<div class="done-actions">' +
          (nextUnlocked ? '<a class="btn btn-primary" href="#/lesson/' + next.id + '">Следующий урок →</a>' : '') +
          '<a class="btn btn-secondary" href="#/review">Повторить слова</a>' +
          '<a class="btn btn-ghost" href="#/lessons">К урокам</a>' +
        '</div>' +
        '<button class="btn btn-ghost btn-small" id="retryLessonBtn" type="button">Пройти урок ещё раз</button>' +
      '</section>' +
    '</div>';
  }

  function bindLessonDone(s) {
    const lesson = LESSON_BY_ID[s.lessonId];
    const retry = document.getElementById('retryLessonBtn');
    if (retry) retry.addEventListener('click', function () { startLesson(lesson); });
  }

  /* ---------- Недельный тест (Weekly Checkup) ---------- */

  function weeklyContextCandidate(entry) {
    return !!(entry && entry.lv && phraseWordTokens(entry.lv).length >= 2);
  }

  function weeklyPoolForLessons(lessonIds, predicate) {
    const seen = Object.create(null);
    const pool = [];
    (lessonIds || []).forEach(function (id) {
      const lesson = LESSON_BY_ID[id];
      if (!lesson) return;
      (lesson.entries || []).forEach(function (entry) {
        if (!entry || !entry.id || seen[entry.id] || !entry.lv || !entry.ru) return;
        if (predicate && !predicate(entry)) return;
        seen[entry.id] = true;
        pool.push(entry);
      });
    });
    return pool;
  }

  function pickWeeklyEntry(pool, used, predicate) {
    const candidates = [];
    let totalWeight = 0;
    (pool || []).forEach(function (entry) {
      if (!entry || !entry.id || used[entry.id] || !entry.lv || !entry.ru) return;
      if (predicate && !predicate(entry)) return;
      const weight = entryMistakeWeight(entry);
      candidates.push({ entry: entry, weight: weight });
      totalWeight += weight;
    });
    if (!candidates.length || totalWeight <= 0) return null;
    let mark = Math.random() * totalWeight;
    for (let i = 0; i < candidates.length; i++) {
      mark -= candidates[i].weight;
      if (mark <= 0) return candidates[i].entry;
    }
    return candidates[candidates.length - 1].entry;
  }

  function selectWeeklyExercises() {
    const recentIds = recentLessonIds(WEEKLY_TEST_INTERVAL_DAYS);
    const completedIds = Object.keys(state.completed || {}).filter(function (id) { return !!LESSON_BY_ID[id]; });
    const recentSet = Object.create(null);
    recentIds.forEach(function (id) { recentSet[id] = true; });
    const oldIds = completedIds.filter(function (id) { return !recentSet[id]; });
    const recentPool = weeklyPoolForLessons(recentIds);
    const oldPool = weeklyPoolForLessons(oldIds);
    const completedPool = weeklyPoolForLessons(completedIds);
    const allPool = CATALOG.filter(function (entry) { return !!(entry && entry.lv && entry.ru); });
    const used = Object.create(null);
    const picked = [];

    WEEKLY_SKILL_PLAN.forEach(function (plan) {
      [
        { cohort: 'recent', pool: recentPool, count: plan.recent },
        { cohort: 'old', pool: oldPool, count: plan.old }
      ].forEach(function (slot) {
        for (let i = 0; i < slot.count; i++) {
          const predicate = plan.key === 'context' ? weeklyContextCandidate : null;
          let entry = pickWeeklyEntry(slot.pool, used, predicate);
          if (!entry) entry = pickWeeklyEntry(completedPool, used, predicate);
          if (!entry) entry = pickWeeklyEntry(allPool, used, predicate);
          // Если в данных почему-то не нашлось фразы из двух и более слов,
          // не оставляем тест короче 15 заданий: добираем любой материал.
          if (!entry && predicate) entry = pickWeeklyEntry(allPool, used, null);
          if (!entry) continue;
          used[entry.id] = true;
          picked.push({ entry: entry, skill: plan.key });
        }
      });
    });

    // Страховка на случай очень маленькой учебной базы.
    if (picked.length < WEEKLY_TEST_SIZE) {
      allPool.forEach(function (entry) {
        if (picked.length >= WEEKLY_TEST_SIZE || used[entry.id]) return;
        used[entry.id] = true;
        picked.push({ entry: entry, skill: 'lv-ru' });
      });
    }

    const distractorWords = collectWordDistractors({ entries: allPool }, []);
    const exercises = picked.map(function (pick) {
      const entry = pick.entry;
      let exercise = null;
      if (pick.skill === 'listening') {
        exercise = makeListening(entry, allPool);
      } else if (pick.skill === 'lv-ru') {
        exercise = makeMC(entry, 'lv-ru', allPool);
      } else if (pick.skill === 'ru-lv') {
        exercise = makeTypingExercise(entry, { weekly: true, strict: true });
      } else if (pick.skill === 'context') {
        const tokens = phraseWordTokens(entry.lv);
        const missingIndex = pickGapIndexes(tokens)[0];
        exercise = makeGapExercise(entry, missingIndex, distractorWords);
        if (!exercise) exercise = makeMC(entry, 'lv-ru', allPool);
      }
      if (!exercise) return null;
      exercise.weekly = true;
      exercise.skill = pick.skill;
      if (pick.skill === 'ru-lv') exercise.listen = false;
      return exercise;
    }).filter(Boolean);
    return shuffle(exercises);
  }

  function startWeeklyTest() {
    const exercises = selectWeeklyExercises();
    if (!exercises.length) {
      toast('Сначала пройди хотя бы один урок');
      location.hash = '#/home';
      return;
    }
    weeklySession = {
      exercises: exercises,
      index: 0,
      correct: 0,
      wrong: 0,
      skipped: 0,
      review: [],
      feedback: null,
      typed: '',
      closeHint: '',
      phase: 'exercise',
      progressShown: 0,
      saved: false,
      startedAt: Date.now(),
      fanfarePlayed: false
    };
    renderWeeklySession();
    window.scrollTo(0, 0);
  }

  function renderWeeklySession() {
    const s = weeklySession;
    if (!s) return;
    renderNav();
    const app = document.getElementById('app');
    if (!app) return;
    if (s.phase === 'done') {
      app.innerHTML = viewWeeklyDone(s);
      return;
    }
    const ex = s.exercises[s.index];
    const total = s.exercises.length;
    const pct = Math.round((s.index / total) * 100);
    const shownPct = typeof s.progressShown === 'number' ? s.progressShown : 0;
    app.innerHTML = '' +
      '<div class="exercise-top">' +
        '<button class="icon-btn" id="exitWeekly" type="button" title="Выйти из теста" aria-label="Выйти из теста">✕</button>' +
        '<div class="exercise-progress"><div class="bar bar-lg"><span class="bar-fill" id="weeklyProgressFill" style="width:' + shownPct + '%"></span></div></div>' +
        '<span class="exercise-count">' + (s.index + 1) + ' / ' + total + '</span>' +
      '</div>' +
      '<div class="exercise-wrap">' + renderWeeklyExercise(ex) + '</div>';
    const progressFill = document.getElementById('weeklyProgressFill');
    if (progressFill) {
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { progressFill.style.width = pct + '%'; });
      });
    }
    s.progressShown = pct;
    bindWeeklyExercise(ex);
    if (!s.feedback && ex.skill === 'listening') {
      const entry = ex.entry;
      window.setTimeout(function () {
        if (weeklySession === s && !s.feedback) speak(entry.lv);
      }, 200);
    }
    const exit = document.getElementById('exitWeekly');
    if (exit) {
      exit.addEventListener('click', function () {
        if (s.index > 0 || s.feedback) {
          if (!window.confirm('Выйти из недельного теста? Результат не сохранится.')) return;
        }
        weeklySession = null;
        location.hash = '#/home';
      });
    }
  }

  function weeklyOptionsHtml(ex, fb) {
    return ex.options.map(function (opt, i) {
      let cls = 'option-btn';
      if (fb) {
        if (opt === ex.answer) cls += ' correct';
        else if (i === fb.pickedIndex) cls += ' wrong';
      }
      return '<button class="' + cls + '" type="button" data-opt-index="' + i + '"' +
        (fb ? ' disabled' : '') + '>' + highlightLv(opt) + '</button>';
    }).join('');
  }

  function weeklySkipButtonHtml() {
    return '<div class="weekly-actions-row">' +
      '<button class="btn btn-ghost" type="button" id="weeklyDontKnowBtn">Не знаю</button>' +
    '</div>';
  }

  function renderWeeklyExercise(ex) {
    const s = weeklySession;
    const fb = s.feedback;
    const entry = ex.entry || {};
    const skill = ex.skill || (ex.type === 'type' ? 'ru-lv' : 'lv-ru');
    const skillLabel = WEEKLY_SKILL_LABELS[skill] || 'Недельный тест';
    let instruction;
    if (skill === 'listening') instruction = '🎧 ' + skillLabel + ' · выбери перевод';
    else if (skill === 'lv-ru') instruction = skillLabel + ' · выбери перевод';
    else if (skill === 'ru-lv') instruction = skillLabel + ' · ручной ввод';
    else instruction = skillLabel + (ex.type === 'gap' ? ' · вставь пропущенное слово' : ' · выбери перевод');
    let body = '';

    if (ex.type === 'type') {
      const prompt = ex.prompt != null ? ex.prompt : (entry.ru || '');
      body = '<div class="exercise-prompt"><div class="prompt-ru">' + esc(prompt) + '</div></div>' +
        (!fb && s.closeHint ? closeTypoNoticeHtml(s.closeHint) : '') +
        '<form id="weeklyForm" class="type-form" autocomplete="off">' +
          '<input id="weeklyInput" class="type-input" type="text" placeholder="Напиши по-латышски…" spellcheck="false" autocapitalize="off" autocomplete="off" ' + (fb ? 'disabled' : '') + ' value="' + esc(s.typed || '') + '">' +
          '<div class="letters" aria-label="Латышская клавиатура">' + letterButtonsHtml('weeklyInput', !!fb) + '</div>' +
          (fb ? '' :
            '<div class="type-actions">' +
              '<button type="submit" class="btn btn-primary" id="weeklyCheckBtn">Проверить</button>' +
              '<button type="button" class="btn btn-ghost" id="weeklyDontKnowBtn">Не знаю</button>' +
            '</div>') +
        '</form>';
    } else if (skill === 'listening') {
      body = '<div class="exercise-prompt">' +
          '<div class="listen-prompt">' +
            '<div class="listen-icon" aria-hidden="true">🎧</div>' +
            '<p class="listen-hint">Послушай фразу и выбери её перевод. Текст откроется после проверки.</p>' +
            '<div class="listen-buttons">' +
              '<button class="btn btn-secondary listen-btn" type="button" data-speak="' + esc(entry.lv) + '" data-rate="1" aria-label="Прослушать в обычном темпе 1.0x">🔊 1.0x</button>' +
              '<button class="btn btn-secondary listen-btn" type="button" data-speak="' + esc(entry.lv) + '" data-rate="0.7" aria-label="Прослушать медленно 0.7x">🐢 0.7x</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="options">' + weeklyOptionsHtml(ex, fb) + '</div>' +
        (!fb ? weeklySkipButtonHtml() : '');
    } else if (ex.type === 'gap') {
      const phraseHtml = (ex.tokens || []).map(function (word, i) {
        if (i === ex.missingIndex) return '<span class="gap-blank">___</span>';
        return '<span class="gap-word">' + lvPhraseHtml(word, { lessonId: entry.lessonId || '' }) + '</span>';
      }).join(' ');
      body = '<div class="exercise-prompt"><div class="gap-phrase" lang="lv">' + phraseHtml + '</div></div>' +
        '<div class="options">' + weeklyOptionsHtml(ex, fb) + '</div>' +
        (!fb ? weeklySkipButtonHtml() : '');
    } else {
      body = '<div class="exercise-prompt">' +
          '<div class="prompt-lv"><span class="lv-text">' + (fb ? lvPhraseHtml(entry.lv || '', { lessonId: entry.lessonId || '' }) : highlightLv(entry.lv || '')) + '</span> ' +
          '<button class="speak-btn" type="button" data-speak="' + esc(entry.lv) + '" aria-label="Прослушать">🔊</button></div>' +
        '</div>' +
        '<div class="options">' + weeklyOptionsHtml(ex, fb) + '</div>' +
        (!fb ? weeklySkipButtonHtml() : '');
    }

    return '<div class="exercise-card card">' +
      '<p class="exercise-instruction">' + esc(instruction) + '</p>' +
      body +
    '</div>' +
    (fb ? renderWeeklyFeedback(fb) : '');
  }

  function renderWeeklyFeedback(fb) {
    const s = weeklySession;
    const ex = s.exercises[s.index];
    const entry = ex.entry;
    const isLast = s.index === s.exercises.length - 1;
    const title = fb.isCorrect
      ? (fb.variant ? 'Засчитано! Отличный вариант' :
        (fb.synonym ? 'Засчитано! Отличный синоним' : (fb.approx || fb.typo ? 'Почти верно — проверь опечатку' : 'Правильно!')))
      : 'Правильный ответ:';
    let answerHtml = '<div class="feedback-answer">' +
      lvPhraseHtml(entry.lv, { lessonId: entry.lessonId || s.lessonId || '' }) +
      '<span class="feedback-ru">' + translationInlineHtml(entry.ru) + '</span>' +
    '</div>' + phoneticInfoHtml(entry.lv, 'feedback', entry.transcription);
    if (fb.variant || fb.synonym) {
      answerHtml += '<div class="feedback-hint">' +
        (fb.variant ? 'Твой вариант — отличный вариант. ' : 'Твой вариант — отличный синоним. ') +
        'Эталон урока: <b>' + lvPhraseHtml(entry.lv, { lessonId: entry.lessonId || s.lessonId || '' }) + '</b>.</div>';
    }
    const unknownWords = unknownWordFormHtml(entry.lessonId, entry.id);
    return '<div class="feedback ' + (fb.isCorrect ? 'good' : 'bad') + '">' +
      '<div class="feedback-icon">' + (fb.isCorrect ? '✓' : '✕') + '</div>' +
      '<div class="feedback-body">' +
        '<div class="feedback-title">' + title + '</div>' +
        answerHtml +
        unknownWords +
        '<div class="feedback-actions">' +
          '<div class="feedback-left">' +
            '<button class="speak-btn" type="button" data-speak="' + esc(entry.lv) + '" aria-label="Прослушать ответ">🔊</button>' +
            favoriteButtonHtml(entry.id, entry.lv) +
          '</div>' +
          '<button class="btn btn-primary" id="weeklyContinueBtn" type="button">' + (isLast ? 'Завершить' : 'Дальше →') + '</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function finishWeeklyAnswer(ex, result) {
    const s = weeklySession;
    if (!s || s.feedback) return;
    if (!Array.isArray(s.review)) s.review = [];
    const correct = !!result.correct;
    s.typed = result.typed != null ? String(result.typed) : '';
    s.feedback = {
      isCorrect: correct,
      approx: !!result.approx,
      synonym: !!result.synonym,
      variant: !!result.variant,
      typo: !!result.typo,
      pickedIndex: result.pickedIndex != null ? result.pickedIndex : null,
      expected: ex.answer
    };
    if (correct) {
      s.correct += 1;
    } else {
      s.wrong += 1;
      recordEntryMistake(ex.entry);
      s.review.push({ entry: ex.entry, status: 'wrong', given: result.given != null ? String(result.given) : s.typed });
    }
    state.stats.answers += 1;
    if (correct) state.stats.correct += 1;
    if (ex.type === 'type') recordTypedAttempt(correct, false);
    state.stats.weeklyTotal = (state.stats.weeklyTotal || 0) + 1;
    if (correct) state.stats.weeklyCorrect = (state.stats.weeklyCorrect || 0) + 1;
    saveState();
    playSfx(correct ? 'correct' : 'wrong');
    renderWeeklySession();
  }

  function skipWeeklyQuestion() {
    const s = weeklySession;
    if (!s || s.feedback) return;
    const ex = s.exercises[s.index];
    if (!ex) return;
    if (!Array.isArray(s.review)) s.review = [];
    s.skipped += 1;
    s.review.push({ entry: ex.entry, status: 'skipped', given: '' });
    recordEntryMistake(ex.entry);
    // Пропуск фиксируется отдельно и не считается ни верным, ни ошибочным.
    state.stats.weeklyTotal = (state.stats.weeklyTotal || 0) + 1;
    state.stats.weeklySkipped = (state.stats.weeklySkipped || 0) + 1;
    saveState();
    if (s.index >= s.exercises.length - 1) {
      finishWeeklyTest();
      return;
    }
    // Никакого показа правильного ответа: сразу переходим к следующему вопросу.
    s.index += 1;
    s.feedback = null;
    s.typed = '';
    s.closeHint = '';
    renderWeeklySession();
    window.scrollTo(0, 0);
  }

  function bindWeeklyExercise(ex) {
    const s = weeklySession;
    if (!s) return;
    if (s.feedback) {
      const cont = document.getElementById('weeklyContinueBtn');
      if (cont) cont.addEventListener('click', continueWeeklyTest);
      return;
    }
    const skip = document.getElementById('weeklyDontKnowBtn');
    if (skip) skip.addEventListener('click', skipWeeklyQuestion);

    document.querySelectorAll('.option-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (!weeklySession || weeklySession.feedback) return;
        const idx = Number(btn.getAttribute('data-opt-index'));
        if (!(idx >= 0 && idx < ex.options.length)) return;
        const picked = ex.options[idx];
        finishWeeklyAnswer(ex, {
          correct: picked === ex.answer,
          pickedIndex: idx,
          typed: '',
          given: picked
        });
      });
    });

    const input = document.getElementById('weeklyInput');
    const form = document.getElementById('weeklyForm');
    if (input) input.focus();
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        const typed = input ? input.value : '';
        if (!typed.trim()) { toast('Сначала введи ответ'); return; }
        const result = checkTyped(typed, ex.answer);
        if (result.close) {
          s.typed = typed;
          s.closeHint = 'Проверь написание и попробуй ещё раз.';
          renderWeeklySession();
          return;
        }
        s.closeHint = '';
        finishWeeklyAnswer(ex, {
          correct: result.correct,
          approx: result.approx,
          synonym: result.synonym,
          variant: result.variant,
          typo: result.typo,
          pickedIndex: null,
          typed: typed,
          given: typed
        });
      });
    }
    document.querySelectorAll('.letter-btn').forEach(function (btn) {
      btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
      btn.addEventListener('click', function () { activateLetterButton(btn, 'weeklyInput'); });
    });
  }

  function continueWeeklyTest() {
    const s = weeklySession;
    if (!s || !s.feedback) return;
    if (s.index >= s.exercises.length - 1) {
      finishWeeklyTest();
      return;
    }
    s.index += 1;
    s.feedback = null;
    s.typed = '';
    s.closeHint = '';
    renderWeeklySession();
    window.scrollTo(0, 0);
  }

  function finishWeeklyTest() {
    const s = weeklySession;
    if (!s) return;
    if (!s.saved) {
      const today = dateStr();
      state.lastWeeklyTest = today;
      state.lastWeeklyTestResult = {
        date: today,
        correct: s.correct,
        wrong: s.wrong || 0,
        skipped: s.skipped || 0,
        total: s.exercises.length,
        pct: s.exercises.length ? Math.round((s.correct / s.exercises.length) * 100) : 0
      };
      // Уровень пересчитываем уже с учётом только что сданного экзамена.
      state.lastWeeklyTestResult.level = computeRealLevel().level;
      state.stats.weeklyTests = (state.stats.weeklyTests || 0) + 1;
      saveState();
      s.saved = true;
    }
    s.phase = 'done';
    renderWeeklySession();
    window.scrollTo(0, 0);
    celebrate();
    if (!s.fanfarePlayed) {
      s.fanfarePlayed = true;
      playSfx('fanfare');
    }
  }

  function viewWeeklyDone(s) {
    const total = s.exercises.length;
    const pct = total ? Math.round((s.correct / total) * 100) : 0;
    const info = computeRealLevel();
    const progressPct = Math.round(info.progress * 100);
    const nextText = info.next ? 'до ' + esc(info.next) + ' · ' + progressPct + '%' : 'максимальная ступень';
    const wrong = Number(s.wrong) || 0;
    const skipped = Number(s.skipped) || 0;
    const review = Array.isArray(s.review) ? s.review : [];
    const reviewHtml = review.length
      ? '<details class="weekly-review">' +
          '<summary>Разбор ошибок и пропусков (' + review.length + ')</summary>' +
          '<ul class="weekly-review-list">' +
            review.map(function (item) {
              const entry = item.entry || {};
              const skippedItem = item.status === 'skipped';
              return '<li>' +
                '<span class="weekly-review-status ' + (skippedItem ? 'skipped' : 'wrong') + '">' +
                  (skippedItem ? 'Пропущено' : 'Ошибка') + '</span>' +
                '<span class="weekly-review-lv">' + highlightLv(entry.lv || '') + '</span>' +
                '<span class="weekly-review-ru">' + translationInlineHtml(entry.ru || '') + '</span>' +
                (item.given ? '<span class="weekly-review-given">Твой ответ: ' + esc(item.given) + '</span>' : '') +
              '</li>';
            }).join('') +
          '</ul>' +
        '</details>'
      : '';
    return '<div class="done-wrap">' +
      '<section class="card done-card">' +
        '<div class="done-emoji">📋</div>' +
        '<h1>Недельный тест завершён</h1>' +
        '<p class="page-sub">15 заданий: 4 аудирования, 3 перевода LV → RU, 5 активных переводов RU → LV и 3 задания на контекст/грамматику.</p>' +
        '<div class="done-stats weekly-done-stats">' +
          '<div><b>' + s.correct + '</b><span>Верно</span></div>' +
          '<div><b>' + wrong + '</b><span>Ошибки</span></div>' +
          '<div><b>' + skipped + '</b><span>Пропущено</span></div>' +
          '<div><b>' + pct + '%</b><span>Результат</span></div>' +
          '<div><b>' + esc(info.level) + '</b><span>Реальный уровень</span></div>' +
        '</div>' +
        '<div class="real-level-track">' +
          '<div class="bar bar-lg"><span class="bar-fill" style="width:' + progressPct + '%"></span></div>' +
          '<div class="real-level-track-labels"><span>' + esc(info.level) + '</span><span>' + nextText + '</span></div>' +
        '</div>' +
        '<p class="done-note">' + (info.next
          ? 'Путь до следующей ступени ' + esc(info.next) + ' пройден на ' + progressPct + '%.'
          : 'Ты на максимальной ступени!') + ' Реальный уровень пересчитан после теста.</p>' +
        reviewHtml +
        '<div class="done-actions">' +
          '<a class="btn btn-primary" id="weeklyDoneHome" href="#/home">На главную</a>' +
          '<a class="btn btn-secondary" href="#/lessons">К урокам</a>' +
        '</div>' +
      '</section>' +
    '</div>';
  }

  /* ---------- Повторение ---------- */

  function renderReviewHome() {
    const app = document.getElementById('app');
    app.innerHTML = viewReviewHome();
    const start = document.getElementById('startReviewBtn');
    if (start) start.addEventListener('click', function () { startReview(dueEntries()); });
    const all = document.getElementById('practiceAllBtn');
    if (all) all.addEventListener('click', function () { startReview(learnedEntries()); });
  }

  function viewReviewHome() {
    const due = dueEntries();
    const learned = learnedEntries();
    const nDue = due.length;
    const nLearned = learned.length;
    const firstLesson = nextLesson() || LESSONS[0];

    return '<section class="page-head">' +
      '<div><h1>Повторение</h1><p class="page-sub">Карточки со словами и фразами из пройденных уроков. Сначала вспомни значение, затем проверь себя.</p></div>' +
    '</section>' +
    '<section class="card review-card">' +
      '<div class="review-illustration">🔁</div>' +
      '<h2>' + (nDue
        ? nDue + ' ' + pluralRu(nDue, ['карточка ждёт', 'карточки ждут', 'карточек ждут']) + ' повторения'
        : 'На сегодня всё повторено!') + '</h2>' +
      '<p class="muted">' + (nLearned
        ? 'В изучении: ' + nLearned + ' ' + pluralRu(nLearned, ['слово и фраза', 'слова и фразы', 'слов и фраз']) + '.'
        : 'Сначала пройди первый урок — слова появятся здесь.') + '</p>' +
      '<div class="review-actions">' +
        (nDue ? '<button class="btn btn-primary btn-big" id="startReviewBtn" type="button">Начать повторение (' + nDue + ')</button>' : '') +
        (nLearned ? '<button class="btn ' + (nDue ? 'btn-secondary' : 'btn-primary') + ' btn-big" id="practiceAllBtn" type="button">Повторить всё (' + nLearned + ')</button>' : '') +
        (!nLearned ? '<a class="btn btn-primary" href="#/lesson/' + firstLesson.id + '">К первому уроку →</a>' : '') +
      '</div>' +
    '</section>' +
    '<section class="card how-card">' +
      '<h2>Как это работает</h2>' +
      '<ul class="how-list">' +
        '<li>Карточка показывает слово или фразу на латышском или русском — направление перевода зависит от самой карточки.</li>' +
        '<li>«Знаю» открывает поле ручного ввода. Верный перевод засчитывает карточку и увеличивает интервал следующего повторения.</li>' +
        '<li>«Не знаю» сразу показывает правильный перевод, русскую транскрипцию и контекстную фразу. Карточка вернётся в следующую сессию, а не в конец текущей.</li>' +
        '<li>После верного ответа направление перевода меняется: тренируются и узнавание, и активное владение словом.</li>' +
        '<li>Если ответ нужно ввести по-латышски, под полем появляется наша 33-буквенная клавиатура.</li>' +
        '<li>Озвучку можно включить кнопкой 🔊 — она помогает запомнить произношение.</li>' +
      '</ul>' +
    '</section>';
  }

  // Карточка сама задаёт направление перевода. Если направление ещё не
  // сохранено, делим карточки детерминированно, чтобы с первых сессий
  // встречались оба типа: латышский → русский и русский → латышский.
  function defaultReviewDirection(entry) {
    const meaning = resolveEntryMeaning(entry);
    if (!meaning.ru) return 'lv-ru';
    const id = String(entry && entry.id || '');
    let sum = 0;
    for (let i = 0; i < id.length; i++) sum += id.charCodeAt(i);
    return sum % 2 === 0 ? 'lv-ru' : 'ru-lv';
  }

  function reviewDirectionFor(entry) {
    const rec = entry ? state.srs[entry.id] : null;
    if (rec && (rec.reviewDir === 'ru-lv' || rec.reviewDir === 'lv-ru')) return rec.reviewDir;
    return defaultReviewDirection(entry);
  }

  function startReview(entries) {
    if (!entries || !entries.length) return;
    reviewSession = {
      queue: shuffle(entries),
      current: null,
      direction: 'lv-ru',
      mode: 'choice', // choice → input (Знаю) или answer (Не знаю / ошибка)
      typed: '',
      closeHint: '',
      result: null,
      reviewed: 0,
      correct: 0,
      xp: 0,
      done: false,
      progressShown: 0
    };
    nextReviewCard();
    renderReviewSession();
    window.scrollTo(0, 0);
  }

  function nextReviewCard() {
    const s = reviewSession;
    if (!s) return;
    if (!s.queue.length) {
      s.current = null;
      s.done = true;
      s.mode = 'choice';
      s.typed = '';
      s.result = null;
      return;
    }
    s.current = s.queue.shift();
    s.direction = reviewDirectionFor(s.current);
    s.mode = 'choice';
    s.typed = '';
    s.closeHint = '';
    s.result = null;
  }

  function reviewCardData(entry, direction) {
    const meaning = resolveEntryMeaning(entry);
    const context = meaning.context;
    const singleWord = normalizedWords(entry.lv).length === 1;
    // Для одиночного слова не подменяем перевод целой контекстной фразой:
    // она показывается только в нижней плашке «Контекстная фраза».
    const translation = meaning.ru || (!singleWord && context && context.ru) || '';
    const translationFromContext = !meaning.ru && !singleWord && !!(context && context.ru);
    const promptIsLv = direction !== 'ru-lv';
    return {
      meaning: meaning,
      context: context,
      translation: translation,
      translationFromContext: translationFromContext,
      promptIsLv: promptIsLv,
      expected: promptIsLv ? translation : entry.lv
    };
  }

  function openReviewInput() {
    const s = reviewSession;
    if (!s || !s.current) return;
    s.mode = 'input';
    s.typed = '';
    s.closeHint = '';
    renderReviewSession();
  }

  function ensureReviewRecord(entry) {
    const now = Date.now();
    let rec = state.srs[entry.id];
    if (!rec) {
      rec = { box: 0, due: now, reps: 0, lapses: 0, learnedAt: now };
      state.srs[entry.id] = rec;
    }
    return rec;
  }

  // Планирует следующее повторение. Важно: текущая очередь не меняется,
  // поэтому «Не знаю» и неверный ответ не зацикливают сессию.
  function applyReviewOutcome(entry, outcome, direction) {
    const rec = ensureReviewRecord(entry);
    const now = Date.now();
    let box = Math.max(0, Math.floor(Number(rec.box) || 0));
    if (outcome === 'know') {
      box = Math.min(5, box + 1);
      const days = REVIEW_BOX_INTERVALS_DAYS[Math.max(0, box - 1)] || REVIEW_BOX_INTERVALS_DAYS[0];
      rec.box = box;
      rec.due = now + days * 24 * 60 * 60 * 1000;
      // После верного ответа меняем направление перевода.
      // Обратное направление доступно только при прямом русском переводе.
      const meaning = resolveEntryMeaning(entry);
      rec.reviewDir = meaning.ru
        ? (direction === 'lv-ru' ? 'ru-lv' : 'lv-ru')
        : 'lv-ru';
    } else {
      box = Math.max(0, box - 1);
      rec.box = box;
      rec.lapses = (Number(rec.lapses) || 0) + 1;
      rec.due = now + REVIEW_AGAIN_INTERVAL_MS;
    }
    rec.reps = (Number(rec.reps) || 0) + 1;
    return rec;
  }

  function submitReviewKnow(typed) {
    const s = reviewSession;
    if (!s || !s.current || s.mode !== 'input') return;
    const entry = s.current;
    const data = reviewCardData(entry, s.direction);
    if (!typed || !String(typed).trim()) {
      toast('Сначала введи перевод');
      return;
    }
    if (!data.expected) {
      // У карточки нет перевода для проверки — показываем ответ без штрафа.
      markReviewUnknown();
      return;
    }
    s.typed = String(typed);
    const result = checkTyped(typed, data.expected, {
      allowAlternatives: data.promptIsLv && normalizedWords(entry.lv).length === 1
    });
    if (result.close) {
      s.closeHint = 'Проверь написание и попробуй ещё раз.';
      renderReviewSession();
      return;
    }
    s.closeHint = '';
    state.stats.answers += 1;
    state.stats.reviews += 1;
    s.reviewed += 1;
    recordTypedAttempt(result.correct, false);
    if (result.correct) {
      s.correct += 1;
      state.stats.correct += 1;
      s.xp += REVIEW_XP;
      const rec = applyReviewOutcome(entry, 'know', s.direction);
      addXp(REVIEW_XP);
      saveState();
      nextReviewCard();
      renderReviewSession();
      if (s.done) {
        celebrate();
        playSfx('fanfare');
      } else {
        playSfx('correct');
      }
      toast('Верно! Следующее повторение — ' + formatInterval(rec.due - Date.now()));
      return;
    }
    applyReviewOutcome(entry, 'fail', s.direction);
    recordEntryMistake(entry);
    s.mode = 'answer';
    s.result = { status: 'wrong', isCorrect: false, typed: s.typed, expected: data.expected };
    saveState();
    playSfx('wrong');
    renderReviewSession();
  }

  function markReviewUnknown() {
    const s = reviewSession;
    if (!s || !s.current || s.mode === 'answer') return;
    const entry = s.current;
    const data = reviewCardData(entry, s.direction);
    state.stats.answers += 1;
    state.stats.reviews += 1;
    s.reviewed += 1;
    applyReviewOutcome(entry, 'fail', s.direction);
    recordEntryMistake(entry);
    s.mode = 'answer';
    s.result = { status: 'unknown', isCorrect: false, typed: s.typed || '', expected: data.expected };
    saveState();
    playSfx('wrong');
    autoSay(entry.lv);
    renderReviewSession();
  }

  function continueReviewSession() {
    const s = reviewSession;
    if (!s || s.mode !== 'answer') return;
    nextReviewCard();
    saveState();
    renderReviewSession();
    if (s.done) {
      celebrate();
      playSfx('fanfare');
    }
  }

  function renderReviewSession() {
    const s = reviewSession;
    if (!s) return;
    renderNav();
    const app = document.getElementById('app');
    if (!app) return;

    if (s.done) {
      app.innerHTML = viewReviewDone(s);
      const exit = document.getElementById('reviewDoneHome');
      if (exit) exit.addEventListener('click', function () { location.hash = '#/home'; });
      return;
    }

    const entry = s.current;
    if (!entry) {
      s.done = true;
      renderReviewSession();
      return;
    }
    const data = reviewCardData(entry, s.direction);
    const remaining = s.queue.length + 1;
    const pct = Math.round((s.reviewed / Math.max(1, s.reviewed + remaining)) * 100);
    const shownPct = typeof s.progressShown === 'number' ? s.progressShown : 0;
    const context = data.context;
    const translation = data.translation;
    const contextHtml = context && normalizeText(context.lv) !== normalizeText(entry.lv)
      ? '<div class="review-context">' +
          '<div class="review-context-title">Контекстная фраза</div>' +
          '<div class="review-context-lv">' +
            lvPhraseHtml(context.lv, { lessonId: context.lessonId || entry.lessonId || '' }) +
          '</div>' +
          (context.ru && !data.translationFromContext
            ? '<div class="review-context-ru">' + esc(context.ru) + '</div>'
            : '') +
        '</div>'
      : '';
    const promptHtml = data.promptIsLv
      ? '<div class="flash-prompt-row">' +
          '<div class="flash-prompt-lv">' + (s.mode === 'answer' ? lvPhraseHtml(entry.lv, { lessonId: entry.lessonId || '' }) : highlightLv(entry.lv)) + '</div>' +
          '<button class="speak-btn" type="button" data-speak="' + esc(entry.lv) + '" aria-label="Прослушать">🔊</button>' +
        '</div>'
      : '<div class="flash-prompt-ru">' + (translation ? translationInlineHtml(translation) : '—') + '</div>';
    let hint = '';
    if (s.mode === 'choice') hint = 'Вспомни перевод' + (entry.kind === 'phrase' ? ' фразы' : ' слова');
    else if (s.mode === 'input') hint = 'Ручной ввод · ' + (data.promptIsLv ? 'по-русски' : 'по-латышски');
    let answerBlock = '';
    if (s.mode === 'answer') {
      answerBlock = '<div class="flash-divider"></div>';
      if (data.promptIsLv) {
        answerBlock += '<div class="flash-answer-label">Правильный перевод</div>' +
          '<div class="flash-ru">' + (translation ? translationInlineHtml(translation) : '—') + '</div>';
      } else {
        answerBlock += '<div class="flash-answer-label">Правильный ответ</div>' +
          '<div class="flash-ru flash-answer-lv">' + lvPhraseHtml(entry.lv, { lessonId: entry.lessonId || '' }) + '</div>' +
          (translation ? '<div class="review-answer-ru">' + translationInlineHtml(translation) + '</div>' : '');
      }
      answerBlock += '<div class="review-answer-label">Русская транскрипция</div>' +
        '<div class="review-phonetic">' + phoneticInfoHtml(entry.lv, 'lg', data.meaning.transcription) + '</div>' +
        contextHtml;
    }
    let controls = '';
    if (s.mode === 'choice') {
      controls = '<div class="review-choice-row">' +
        '<button class="btn btn-primary btn-big" id="reviewKnowBtn" type="button">Знаю</button>' +
        '<button class="btn btn-secondary btn-big" id="reviewDontKnowBtn" type="button">Не знаю</button>' +
      '</div>';
    } else if (s.mode === 'input') {
      controls = (s.closeHint ? closeTypoNoticeHtml(s.closeHint) : '') +
        '<form id="reviewForm" class="type-form review-form" autocomplete="off">' +
        '<input id="reviewInput" class="type-input" type="text" placeholder="' +
          (data.promptIsLv ? 'Напиши перевод по-русски…' : 'Напиши по-латышски…') +
          '" spellcheck="false" autocapitalize="off" autocomplete="off" value="' + esc(s.typed || '') + '">' +
        (data.promptIsLv ? '' : '<div class="letters" aria-label="Латышская клавиатура">' +
          letterButtonsHtml('reviewInput', false) + '</div>') +
        '<div class="type-actions review-form-actions">' +
          '<button type="submit" class="btn btn-primary">Проверить</button>' +
          '<button type="button" class="btn btn-ghost" id="reviewDontKnowBtn">Не знаю</button>' +
        '</div>' +
      '</form>';
    } else {
      controls = '<div class="review-answer-actions">' +
        '<button class="btn btn-primary btn-big" id="reviewNextBtn" type="button">' +
          (s.queue.length ? 'Дальше →' : 'Завершить') +
        '</button>' +
      '</div>';
    }
    app.innerHTML = '' +
      '<div class="exercise-top">' +
        '<button class="icon-btn" id="exitReview" type="button" title="Закончить повторение" aria-label="Закончить повторение">✕</button>' +
        '<div class="exercise-progress"><div class="bar bar-lg"><span class="bar-fill" id="reviewProgressFill" style="width:' + shownPct + '%"></span></div></div>' +
        '<span class="exercise-count">' + remaining + '</span>' +
      '</div>' +
      '<div class="review-session-wrap">' +
        '<div class="flashcard">' +
          '<div class="flash-side">' +
            '<div class="flash-top">' +
              '<div class="card-kicker">' + (entry.kind === 'phrase' ? 'Фраза' : 'Слово') + ' · ' +
                (data.promptIsLv ? 'латышский → русский' : 'русский → латышский') + '</div>' +
              favoriteButtonHtml(entry.id, entry.lv) +
            '</div>' +
            promptHtml +
            answerBlock +
            (hint ? '<p class="flash-hint">' + esc(hint) + '</p>' : '') +
          '</div>' +
        '</div>' +
        controls +
        '<div class="kbd-hint">' +
          (s.mode === 'answer' ? 'Enter — дальше' : (s.mode === 'input' ? 'Enter — проверить ответ' : 'Выбери «Знаю» или «Не знаю»')) +
        '</div>' +
      '</div>';

    const progressFill = document.getElementById('reviewProgressFill');
    if (progressFill) {
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { progressFill.style.width = pct + '%'; });
      });
    }
    s.progressShown = pct;

    const know = document.getElementById('reviewKnowBtn');
    if (know) know.addEventListener('click', openReviewInput);
    document.querySelectorAll('#reviewDontKnowBtn').forEach(function (btn) {
      btn.addEventListener('click', markReviewUnknown);
    });
    const form = document.getElementById('reviewForm');
    const input = document.getElementById('reviewInput');
    if (form) {
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        submitReviewKnow(input ? input.value : '');
      });
    }
    if (input) {
      input.focus();
      document.querySelectorAll('.letter-btn').forEach(function (btn) {
        btn.addEventListener('mousedown', function (ev) { ev.preventDefault(); });
        btn.addEventListener('click', function () { activateLetterButton(btn, 'reviewInput'); });
      });
    }
    const next = document.getElementById('reviewNextBtn');
    if (next) next.addEventListener('click', continueReviewSession);
    const exit = document.getElementById('exitReview');
    if (exit) {
      exit.addEventListener('click', function () {
        reviewSession = null;
        renderRoute();
      });
    }
  }

  function viewReviewDone(s) {
    return '<div class="done-wrap">' +
      '<section class="card done-card">' +
        '<div class="done-emoji">🧠</div>' +
        '<h1>Повторение завершено!</h1>' +
        '<p class="page-sub">Ты просмотрел ' + s.reviewed + ' ' + pluralRu(s.reviewed, ['карточку', 'карточки', 'карточек']) + '.</p>' +
        '<div class="done-stats">' +
          '<div><b>' + s.reviewed + '</b><span>карточек</span></div>' +
          '<div><b>' + s.correct + '</b><span>уверенных ответов</span></div>' +
          '<div><b>+' + s.xp + '</b><span>XP</span></div>' +
        '</div>' +
        '<div class="done-actions">' +
          '<a class="btn btn-primary" id="reviewDoneHome" href="#/home">На главную</a>' +
          '<a class="btn btn-secondary" href="#/lessons">К урокам</a>' +
        '</div>' +
      '</section>' +
    '</div>';
  }

  /* ---------- Алфавит ---------- */

  function viewAlphabet() {
    return '<section class="page-head">' +
        '<div><h1>Алфавит</h1><p class="page-sub">33 буквы латышского языка. Нажми на кнопку 🔊, чтобы услышать пример произношения.</p></div>' +
      '</section>' +
      '<div id="voiceBanner" class="voice-banner" hidden></div>' +
      '<section class="card tips-card">' +
        '<h2>Три вещи, которые важно знать</h2>' +
        '<ul class="how-list">' +
          '<li><b>Ударение</b> почти всегда на первом слоге: <i>māja</i>, <i>paldies</i>, <i>skolotāja</i>.</li>' +
          '<li><b>Долгие гласные</b> ā, ē, ī, ū произносятся дольше кратких — чёрточка над буквой имеет значение.</li>' +
          '<li><b>Мягкие согласные</b> ķ, ļ, ņ, ģ — это отдельные буквы: ļ ≈ ль, ņ ≈ нь, ķ ≈ мягкое к, ģ ≈ мягкое г.</li>' +
        '</ul>' +
      '</section>' +
      '<section class="alphabet-grid">' +
        DATA.alphabet.map(function (a, i) {
          return '<article class="letter-card" style="--delay:' + (i * 12) + 'ms">' +
            '<div class="letter-top">' +
              '<span class="letter-char">' + highlightLv(a.letter) + '</span>' +
              '<span class="letter-sound">' + esc(a.sound) + '</span>' +
            '</div>' +
            '<div class="letter-example">' +
              '<span class="letter-word">' + lvPhraseHtml(a.example) + '</span>' +
              '<button class="speak-btn" type="button" data-speak="' + esc(a.example) + '" aria-label="Прослушать: ' + esc(a.example) + '">🔊</button>' +
            '</div>' +
            '<div class="letter-ru">' + esc(a.exampleRu) + '</div>' +
          '</article>';
        }).join('') +
      '</section>' +
      '<section class="card note-card"><p>💡 Хочешь услышать настоящую латышскую речь? В Microsoft Edge и большинстве браузеров работает системный латышский голос. Если его нет (например, на iPhone или в Telegram), приложение автоматически включает резервную озвучку через интернет — проверь, что сеть доступна.</p></section>';
  }

  /* ---------- Грамматика ---------- */

  function renderGrammarBlock(block) {
    if (block.type === 'p') return '<p>' + highlightLvHtml(block.text) + '</p>';
    if (block.type === 'note') return '<div class="note-box">' + highlightLvHtml(block.text) + '</div>';
    if (block.type === 'h') return '<h3>' + highlightLvHtml(block.text) + '</h3>';
    if (block.type === 'list') {
      return '<ul class="how-list">' + block.items.map(function (item) { return '<li>' + highlightLvHtml(item) + '</li>'; }).join('') + '</ul>';
    }
    if (block.type === 'table') {
      return '<div class="table-wrap"><table><thead><tr>' +
        block.head.map(function (h) { return '<th>' + highlightLvHtml(h) + '</th>'; }).join('') +
        '</tr></thead><tbody>' +
        block.rows.map(function (row) {
          return '<tr>' + row.map(function (cell) { return '<td>' + highlightLvHtml(cell) + '</td>'; }).join('') + '</tr>';
        }).join('') +
        '</tbody></table></div>';
    }
    return '';
  }

  function viewGrammar() {
    return '<section class="page-head">' +
        '<div><h1>Грамматика</h1><p class="page-sub">Короткий справочник по-русски: местоимения, глаголы, падежи и вопросительные слова.</p></div>' +
      '</section>' +
      '<div class="grammar-legend">' + phoneticLegendHtml() + '</div>' +
      '<div class="grammar-list">' +
        DATA.grammar.map(function (section) {
          return '<section class="card grammar-section">' +
            '<div class="grammar-title"><span class="grammar-icon">' + (section.icon || '📐') + '</span><h2>' + esc(section.title) + '</h2></div>' +
            section.blocks.map(renderGrammarBlock).join('') +
          '</section>';
        }).join('') +
      '</div>';
  }

  /* ---------- Словарь ---------- */

  function viewDictionary() {
    return '<section class="page-head">' +
        '<div><h1>Словарь</h1><p class="page-sub">Все слова и фразы курса. Ищи по-русски или по-латышски — диакритику можно не набирать.</p></div>' +
      '</section>' +
      '<div class="dict-toolbar">' +
        '<div class="search-wrap">' +
          '<span class="search-icon" aria-hidden="true">🔍</span>' +
          '<input id="dictSearch" type="search" placeholder="Например: спасибо или paldies…" autocomplete="off" aria-label="Поиск по словарю">' +
        '</div>' +
        '<button class="fav-filter-btn" id="dictFavOnlyBtn" type="button" aria-pressed="false">★ Избранное <span class="fav-count" id="dictFavCount">0</span></button>' +
        '<span class="dict-count" id="dictCount"></span>' +
      '</div>' +
      '<div id="dictList" class="dict-list"></div>';
  }

  function renderDictionaryList(query) {
    dictionaryQuery = String(query == null ? '' : query);
    const q = stripDiacritics(normalizeText(dictionaryQuery));
    const favorites = state.favorites || {};
    const favTotal = CATALOG.filter(function (entry) { return !!favorites[entry.id]; }).length;
    const items = CATALOG.filter(function (entry) {
      if (dictionaryOnlyFavorites && !favorites[entry.id]) return false;
      if (!q) return true;
      return stripDiacritics(normalizeText(entry.lv)).indexOf(q) !== -1 ||
             stripDiacritics(normalizeText(entry.ru)).indexOf(q) !== -1;
    });
    const count = document.getElementById('dictCount');
    if (count) {
      count.textContent = items.length + ' из ' +
        (dictionaryOnlyFavorites ? favTotal + ' избранных' : CATALOG.length);
    }
    const favBtn = document.getElementById('dictFavOnlyBtn');
    if (favBtn) {
      favBtn.classList.toggle('active', dictionaryOnlyFavorites);
      favBtn.setAttribute('aria-pressed', dictionaryOnlyFavorites ? 'true' : 'false');
      const badge = document.getElementById('dictFavCount');
      if (badge) badge.textContent = String(favTotal);
    }
    const list = document.getElementById('dictList');
    if (!list) return;
    if (!items.length) {
      let message = 'Ничего не найдено. Попробуй другое слово или фразу.';
      if (!CATALOG.length) {
        message = 'В словаре пока нет слов.';
      } else if (dictionaryOnlyFavorites && !favTotal) {
        message = 'В избранном пока нет слов и фраз. Нажми на ☆ у нужного слова — оно сохранится в этом браузере.';
      } else if (dictionaryOnlyFavorites) {
        message = 'Среди избранного ничего не найдено. Попробуй другое слово или выключи фильтр.';
      }
      list.innerHTML = '<div class="card empty-card"><p>' + message + '</p></div>';
      return;
    }
    const groups = [];
    const map = {};
    items.forEach(function (entry) {
      const groupKey = entry.lessonId || 'custom';
      if (!map[groupKey]) {
        const lesson = entry.lessonId ? LESSON_BY_ID[entry.lessonId] : null;
        const group = { title: lesson ? lesson.unitTitle + ' · ' + lesson.title : (entry.lessonTitle || 'Слова из фраз'), entries: [] };
        map[groupKey] = group;
        groups.push(group);
      }
      map[groupKey].entries.push(entry);
    });
    list.innerHTML = groups.map(function (group) {
      return '<section class="dict-group">' +
        '<h3>' + esc(group.title) + '</h3>' +
        '<div class="dict-rows">' +
          group.entries.map(function (entry) {
            return '<div class="dict-row">' +
              '<span class="dict-kind">' + (entry.kind === 'phrase' ? 'фраза' : 'слово') + '</span>' +
              '<div class="dict-word">' +
                '<div class="dict-lv">' + lvPhraseHtml(entry.lv, { lessonId: entry.lessonId || '' }) + '</div>' +
                phoneticInfoHtml(entry.lv, 'compact', entry.transcription) +
              '</div>' +
              '<span class="dict-ru">' + esc(entry.ru) + '</span>' +
              '<div class="dict-actions">' +
                favoriteButtonHtml(entry.id, entry.lv) +
                '<button class="speak-btn" type="button" data-speak="' + esc(entry.lv) + '" aria-label="Прослушать: ' + esc(entry.lv) + '">🔊</button>' +
              '</div>' +
            '</div>';
          }).join('') +
        '</div>' +
      '</section>';
    }).join('');
  }

  function afterDictionary() {
    const input = document.getElementById('dictSearch');
    renderDictionaryList(dictionaryQuery);
    if (input) {
      input.value = dictionaryQuery;
      input.addEventListener('input', function () {
        dictionaryQuery = input.value;
        renderDictionaryList(dictionaryQuery);
      });
    }
    const favBtn = document.getElementById('dictFavOnlyBtn');
    if (favBtn) {
      favBtn.addEventListener('click', function () {
        dictionaryOnlyFavorites = !dictionaryOnlyFavorites;
        renderDictionaryList(dictionaryQuery);
      });
    }
  }

  /* ---------- Разговорник ---------- */

  function phrasebookCategoryRank(category) {
    const index = PHRASEBOOK_CATEGORY_ORDER.indexOf(category);
    return index === -1 ? PHRASEBOOK_CATEGORY_ORDER.length : index;
  }

  function viewPhrasebook() {
    const total = PHRASE_ENTRIES.length;
    return '<section class="page-head">' +
        '<div><h1>Разговорник</h1><p class="page-sub">Готовые фразы для поездки, сгруппированные по темам. Ищи по-русски или по-латышски, слушай произношение и сохраняй нужное в избранное.</p></div>' +
        '<div class="page-progress"><b>' + total + '</b><span>фраз в разговорнике</span></div>' +
      '</section>' +
      '<div class="dict-toolbar phrase-toolbar">' +
        '<div class="search-wrap">' +
          '<span class="search-icon" aria-hidden="true">🔍</span>' +
          '<input id="phraseSearch" type="search" placeholder="Например: как дела или kā tev iet…" autocomplete="off" aria-label="Поиск по разговорнику">' +
        '</div>' +
        '<button class="fav-filter-btn" id="favOnlyBtn" type="button" aria-pressed="false">★ Только избранное <span class="fav-count" id="favCount">0</span></button>' +
        '<span class="dict-count" id="phraseCount"></span>' +
      '</div>' +
      '<div id="phraseList" class="dict-list"></div>';
  }

  function phraseRowHtml(entry) {
    return '<div class="phrase-row">' +
      favoriteButtonHtml(entry.id, entry.lv) +
      '<div class="phrase-main">' +
        '<div class="phrase-lv">' + lvPhraseHtml(entry.lv, { lessonId: entry.lessonId || '' }) + '</div>' +
        phoneticInfoHtml(entry.lv, '', entry.transcription) +
        '<div class="phrase-ru">' + esc(entry.ru) + '</div>' +
        '<div class="phrase-meta">' + levelBadgeHtml(entry.level) + '<span>' + esc(entry.lessonTitle) + '</span></div>' +
      '</div>' +
      '<button class="speak-btn" type="button" data-speak="' + esc(entry.lv) + '" aria-label="Прослушать: ' + esc(entry.lv) + '">🔊</button>' +
    '</div>';
  }

  function renderPhrasebookList(query) {
    const q = stripDiacritics(normalizeText(query));
    const favorites = state.favorites || {};
    const favTotal = PHRASE_ENTRIES.filter(function (entry) { return !!favorites[entry.id]; }).length;
    const items = PHRASE_ENTRIES.filter(function (entry) {
      if (phrasebookOnlyFavorites && !favorites[entry.id]) return false;
      if (!q) return true;
      return stripDiacritics(normalizeText(entry.lv)).indexOf(q) !== -1 ||
             stripDiacritics(normalizeText(entry.ru)).indexOf(q) !== -1;
    });

    const count = document.getElementById('phraseCount');
    if (count) {
      count.textContent = items.length + ' из ' +
        (phrasebookOnlyFavorites ? favTotal + ' избранных' : PHRASE_ENTRIES.length + ' фраз');
    }
    const favBtn = document.getElementById('favOnlyBtn');
    if (favBtn) {
      favBtn.classList.toggle('active', phrasebookOnlyFavorites);
      favBtn.setAttribute('aria-pressed', phrasebookOnlyFavorites ? 'true' : 'false');
      const badge = document.getElementById('favCount');
      if (badge) badge.textContent = String(favTotal);
    }

    const list = document.getElementById('phraseList');
    if (!list) return;
    if (!items.length) {
      let message = 'Пока нечего показать.';
      if (!PHRASE_ENTRIES.length) {
        message = 'В уроках пока нет фраз для разговорника.';
      } else if (phrasebookOnlyFavorites && !favTotal) {
        message = 'В избранном пока нет фраз. Нажми на ☆ у нужной фразы — она сохранится в этом браузере.';
      } else if (phrasebookOnlyFavorites) {
        message = 'Среди избранных фраз ничего не найдено. Попробуй другое слово или выключи фильтр.';
      } else if (q) {
        message = 'Ничего не найдено. Попробуй другое слово или фразу.';
      }
      list.innerHTML = '<div class="card empty-card"><p>' + message + '</p></div>';
      return;
    }

    const map = {};
    const categories = [];
    items.forEach(function (entry) {
      const category = entry.category || 'База';
      if (!map[category]) {
        map[category] = [];
        categories.push(category);
      }
      map[category].push(entry);
    });
    categories.sort(function (a, b) {
      const rank = phrasebookCategoryRank(a) - phrasebookCategoryRank(b);
      return rank !== 0 ? rank : a.localeCompare(b, 'ru');
    });

    list.innerHTML = categories.map(function (category) {
      const icon = PHRASEBOOK_CATEGORY_ICONS[category] || '💬';
      return '<section class="dict-group phrase-group" data-category="' + esc(category) + '">' +
        '<h3><span class="phrase-group-icon" aria-hidden="true">' + icon + '</span>' + esc(category) +
          '<span class="phrase-group-count">' + map[category].length + '</span></h3>' +
        '<div class="dict-rows">' + map[category].map(phraseRowHtml).join('') + '</div>' +
      '</section>';
    }).join('');
  }

  function afterPhrasebook() {
    const input = document.getElementById('phraseSearch');
    if (input) {
      input.value = phrasebookQuery;
      input.addEventListener('input', function () {
        phrasebookQuery = input.value;
        renderPhrasebookList(phrasebookQuery);
      });
    }
    const favBtn = document.getElementById('favOnlyBtn');
    if (favBtn) {
      favBtn.addEventListener('click', function () {
        phrasebookOnlyFavorites = !phrasebookOnlyFavorites;
        renderPhrasebookList(phrasebookQuery);
      });
    }
    renderPhrasebookList(phrasebookQuery);
  }

  /* ---------- Глобальные обработчики ---------- */

  function onDocumentClick(ev) {
    const popover = document.getElementById('wordInfoPopover');
    const wordInfoBtn = ev.target.closest ? ev.target.closest('[data-word-info]') : null;
    const insidePopover = ev.target.closest ? ev.target.closest('#wordInfoPopover') : null;
    if (popover && popover.classList.contains('show') && !insidePopover && !wordInfoBtn) {
      hideWordInfo();
    }
    const closeWordInfo = ev.target.closest ? ev.target.closest('[data-close-word-info]') : null;
    if (closeWordInfo) {
      hideWordInfo();
      return;
    }
    const filterBtn = ev.target.closest ? ev.target.closest('[data-level-filter]') : null;
    if (filterBtn) {
      setLevelFilter(filterBtn.getAttribute('data-level-filter'));
      return;
    }
    if (wordInfoBtn) {
      showWordInfo(
        wordInfoBtn.getAttribute('data-word-info') || '',
        wordInfoBtn.getAttribute('data-word-ru') || '',
        wordInfoBtn.getAttribute('data-lesson-id') || ''
      );
      return;
    }
    const favoriteBtn = ev.target.closest ? ev.target.closest('[data-favorite]') : null;
    if (favoriteBtn) {
      toggleFavorite(favoriteBtn.getAttribute('data-favorite'));
      return;
    }
    const target = ev.target.closest ? ev.target.closest('[data-speak]') : null;
    if (target) {
      const rateAttr = target.getAttribute('data-rate');
      speak(target.getAttribute('data-speak'), rateAttr != null ? Number(rateAttr) : undefined);
    }
  }

  function onDocumentSubmit(ev) {
    const form = ev.target && ev.target.closest ? ev.target.closest('[data-unknown-word-form]') : null;
    if (!form) return;
    ev.preventDefault();
    addUnknownWordFromForm(form);
  }

  function onDocumentKeydown(ev) {
    const tag = ev.target && ev.target.tagName ? ev.target.tagName : '';
    const isTypingField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    if (ev.key === 'Escape' && xpShopOpen) {
      xpShopOpen = false;
      renderHome();
      return;
    }
    const infoPopover = document.getElementById('wordInfoPopover');
    if (ev.key === 'Escape' && infoPopover && infoPopover.classList.contains('show')) {
      hideWordInfo();
      return;
    }
    const tokenTarget = ev.target && ev.target.closest ? ev.target.closest('.lv-word-token') : null;
    if (tokenTarget && (ev.key === 'Enter' || ev.key === ' ')) {
      ev.preventDefault();
      showWordInfo(
        tokenTarget.getAttribute('data-word-info') || '',
        '',
        tokenTarget.getAttribute('data-lesson-id') || ''
      );
      return;
    }

    if (lessonSession && lessonSession.phase === 'exercise' && lessonSession.feedback) {
      if (ev.key === 'Enter' && !isTypingField) {
        const activeTag = document.activeElement && document.activeElement.tagName ? document.activeElement.tagName : '';
        if (activeTag === 'BUTTON') return;
        ev.preventDefault();
        continueLesson();
      }
      return;
    }

    if (weeklySession && weeklySession.phase === 'exercise' && weeklySession.feedback) {
      if (ev.key === 'Enter' && !isTypingField) {
        const weeklyActiveTag = document.activeElement && document.activeElement.tagName ? document.activeElement.tagName : '';
        if (weeklyActiveTag === 'BUTTON') return;
        ev.preventDefault();
        continueWeeklyTest();
      }
      return;
    }

    if (reviewSession && !reviewSession.done && !isTypingField) {
      if (ev.key === 'Enter' && reviewSession.mode === 'answer') {
        ev.preventDefault();
        continueReviewSession();
      }
      return;
    }
  }

  /* ---------- Тренажёры: вывески и блиц ---------- */

  let signsSession = null;
  let blitzSession = null;
  let blitzTimer = null;
  let blitzNextTimer = null;

  function clearBlitzTimers() {
    if (blitzTimer) { clearInterval(blitzTimer); blitzTimer = null; }
    if (blitzNextTimer) { clearTimeout(blitzNextTimer); blitzNextTimer = null; }
  }

  function traineeCardsHtml() {
    return '<section class="trainee-grid">' +
      '<a class="card trainee-card" href="#/signs">' +
        '<span class="trainee-emoji">🪧</span>' +
        '<div><b>Вывески и меню</b><p>20 реальных латвийских надписей</p></div>' +
      '</a>' +
      '<a class="card trainee-card" href="#/blitz">' +
        '<span class="trainee-emoji">' + uiIcon('bolt') + '</span>' +
        '<div><b>Блиц на кассе</b><p>15 быстрых вопросов · таймер 8 секунд</p></div>' +
      '</a>' +
    '</section>';
  }

  const SIGNS = [
    { lv: 'Ieeja', ru: 'Вход', note: 'ieeja — «вход»; от глагола ieiet — «входить».' },
    { lv: 'Izeja', ru: 'Выход', note: 'izeja — «выход»; от глагола iziet — «выходить».' },
    { lv: 'Slēgts', ru: 'Закрыто', note: 'slēgts — «закрыто»; slēgt — «закрывать».' },
    { lv: 'Atvērts', ru: 'Открыто', note: 'atvērts — «открыто»; atvērt — «открывать».' },
    { lv: 'Kase nestrādā', ru: 'Касса не работает', note: 'kase — «касса», nestrādā — «не работает».' },
    { lv: 'Pietura pēc pieprasījuma', ru: 'Остановка по требованию', note: 'pietura — «остановка», pēc pieprasījuma — «по требованию».' },
    { lv: 'Uz vietas / Līdzi', ru: 'Здесь / С собой', note: 'uz vietas — «на месте», līdzi — «с собой».' },
    { lv: 'Bez laktozes', ru: 'Без лактозы', note: 'bez — «без» + родительный падеж: laktozes — «лактозы».' },
    { lv: 'Atlaide 30%', ru: 'Скидка 30%', note: 'atlaide — «скидка»; 30% — тридцать процентов.' },
    { lv: 'Ar karti / Skaidrā naudā', ru: 'Картой / Наличными', note: 'ar karti — «картой», skaidrā naudā — «наличными».' },
    { lv: 'Izlidošana', ru: 'Вылет', note: 'izlidošana — «вылет»; lidot — «лететь».' },
    { lv: 'Ielidošana', ru: 'Прилёт', note: 'ielidošana — «прилёт»; ielidot — «прилетать».' },
    { lv: 'Aizņemts', ru: 'Занято', note: 'aizņemts — «занято»: так пишут о занятом месте или кабинке.' },
    { lv: 'Brīvs', ru: 'Свободно', note: 'brīvs — «свободный, свободно»: о свободном месте или человеке.' },
    { lv: 'Maisiņš 0,20 €', ru: 'Пакет 0,20 €', note: 'maisiņš — «пакетик»; 0,20 € — цена.' },
    { lv: 'Iepirkumu grozs', ru: 'Корзина для покупок', note: 'iepirkumu — «покупок», grozs — «корзина».' },
    { lv: 'Apmaksā tikai ar karti', ru: 'Оплата только картой', note: 'apmaksā — «оплата, оплачивается», tikai — «только», ar karti — «картой».' },
    { lv: 'Dienas piedāvājums', ru: 'Блюдо дня', note: 'dienas — «дня», piedāvājums — «предложение».' },
    { lv: 'Avārijas izeja', ru: 'Запасный выход', note: 'avārijas — «аварийный», izeja — «выход».' },
    { lv: 'Gaidīšanas zāle', ru: 'Зал ожидания', note: 'gaidīšana — «ожидание», zāle — «зал».' }
  ];

  function signSvgHtml(text) {
    const len = Math.max(1, String(text).length);
    const size = Math.max(20, Math.min(52, Math.floor(470 / (len * 0.58))));
    return '<svg class="sign-svg" viewBox="0 0 520 180" role="img" aria-label="' + esc(text) + '">' +
      '<rect x="5" y="5" width="510" height="170" rx="18" fill="#1F6B4A" stroke="#0E3B28" stroke-width="10"/>' +
      '<rect x="22" y="22" width="476" height="136" rx="9" fill="none" stroke="#EAF6EF" stroke-width="3" opacity="0.9"/>' +
      '<circle cx="38" cy="38" r="5" fill="#CFE8DA"/><circle cx="482" cy="38" r="5" fill="#CFE8DA"/>' +
      '<circle cx="38" cy="142" r="5" fill="#CFE8DA"/><circle cx="482" cy="142" r="5" fill="#CFE8DA"/>' +
      '<text x="260" y="108" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-weight="800" font-size="' + size + '" fill="#FFFFFF">' + esc(text) + '</text>' +
    '</svg>';
  }

  function startSigns() {
    signsSession = {
      order: shuffle(SIGNS.map(function (_, i) { return i; })),
      pos: 0,
      score: 0,
      wrong: 0,
      skipped: 0,
      answered: false,
      options: []
    };
    renderSignsQuestion();
  }

  function renderSignsQuestion() {
    const app = document.getElementById('app');
    if (!app || !signsSession) return;
    if (signsSession.pos >= SIGNS.length) { renderSignsResult(); return; }
    const item = SIGNS[signsSession.order[signsSession.pos]];
    if (!signsSession.options.length) {
      const others = shuffle(SIGNS.filter(function (s) { return s.ru !== item.ru; }).map(function (s) { return s.ru; })).slice(0, 3);
      signsSession.options = shuffle([item.ru].concat(others));
    }
    signsSession.answered = false;
    const total = signsSession.order.length;
    const optsHtml = signsSession.options.map(function (opt, i) {
      return '<button class="sign-option" type="button" data-sign-opt="' + i + '">' + esc(opt) + '</button>';
    }).join('');

    app.innerHTML =
      '<section class="page-head">' +
        '<div><h1>🪧 Вывески и меню</h1><p class="page-sub">20 реальных латвийских надписей. Послушай, посмотри на табличку и выбери перевод.</p></div>' +
        '<div class="page-progress"><b>' + (signsSession.pos + 1) + '/' + total + '</b><span>знак</span></div>' +
      '</section>' +
      '<section class="card sign-card">' +
        '<div class="trainee-meta"><span>Верно: <b id="signScore">' + signsSession.score + '</b></span>' +
          '<span>Пропущено: <b id="signSkipped">' + signsSession.skipped + '</b></span>' +
          '<button class="speak-btn" type="button" data-sign-speak aria-label="Прослушать">🔊</button></div>' +
        '<div class="sign-stage">' + signSvgHtml(item.lv) + '</div>' +
        '<div class="sign-options">' + optsHtml + '</div>' +
        '<div class="sign-actions"><button class="btn btn-ghost btn-small" type="button" id="signDontKnowBtn">Не знаю</button></div>' +
        '<div class="sign-feedback" id="signFeedback"></div>' +
        '<div class="sign-next-wrap" id="signNextWrap"></div>' +
      '</section>' +
      '<p class="muted small"><a class="link" href="#/home">← На главную</a></p>';

    app.querySelectorAll('[data-sign-opt]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        answerSigns(Number(btn.getAttribute('data-sign-opt')));
      });
    });
    const speakBtn = app.querySelector('[data-sign-speak]');
    if (speakBtn) speakBtn.addEventListener('click', function () { speak(item.lv, 0.9); });
    const dontKnow = document.getElementById('signDontKnowBtn');
    if (dontKnow) dontKnow.addEventListener('click', skipSigns);
    if (state.settings.autoSpeak) speak(item.lv, 0.9);
  }

  function answerSigns(index) {
    finishSignsAnswer(index, false);
  }

  function skipSigns() {
    finishSignsAnswer(-1, true);
  }

  function finishSignsAnswer(index, skipped) {
    if (!signsSession || signsSession.answered) return;
    const item = SIGNS[signsSession.order[signsSession.pos]];
    signsSession.answered = true;
    const correct = !skipped && signsSession.options[index] === item.ru;
    if (correct) signsSession.score++;
    else if (skipped) signsSession.skipped++;
    else signsSession.wrong++;
    const btns = document.querySelectorAll('.sign-option');
    signsSession.options.forEach(function (opt, i) {
      const b = btns[i];
      if (!b) return;
      b.disabled = true;
      if (opt === item.ru) b.classList.add('correct');
      else if (!skipped && i === index) b.classList.add('wrong');
    });
    const dontKnow = document.getElementById('signDontKnowBtn');
    if (dontKnow) dontKnow.disabled = true;
    const scoreEl = document.getElementById('signScore');
    if (scoreEl) scoreEl.textContent = String(signsSession.score);
    const skippedEl = document.getElementById('signSkipped');
    if (skippedEl) skippedEl.textContent = String(signsSession.skipped);
    const fb = document.getElementById('signFeedback');
    if (fb) {
      const title = correct
        ? '✅ Верно!'
        : skipped
          ? '⏭ Пропущено. Правильный перевод: <b>' + esc(item.ru) + '</b>'
          : '❌ Правильный перевод: <b>' + esc(item.ru) + '</b>';
      const note = item.note ? '<div class="sign-explain">' + esc(item.note) + '</div>' : '';
      fb.innerHTML = title + note;
    }
    const wrap = document.getElementById('signNextWrap');
    if (wrap) {
      wrap.innerHTML = '<button class="btn btn-primary" type="button" id="signNextBtn">Дальше →</button>';
      const nextBtn = document.getElementById('signNextBtn');
      if (nextBtn) nextBtn.addEventListener('click', signsNext);
    }
  }

  function signsNext() {
    if (!signsSession) return;
    signsSession.pos++;
    signsSession.options = [];
    renderSignsQuestion();
  }

  function renderSignsResult() {
    const app = document.getElementById('app');
    if (!app || !signsSession) return;
    const total = SIGNS.length;
    const score = signsSession.score;
    const wrong = Number(signsSession.wrong) || 0;
    const skipped = Number(signsSession.skipped) || 0;
    app.innerHTML =
      '<section class="card trainee-result">' +
        '<div class="card-kicker">Вывески и меню</div>' +
        '<h1>' + score + '/' + total + '</h1>' +
        '<p class="sign-result-breakdown">Верно: <b>' + score + '</b> · Ошибки: <b>' + wrong + '</b> · Пропущено: <b>' + skipped + '</b></p>' +
        '<p>' + (score === total ? 'Идеально! Ты читаешь латвийские вывески как местный.' :
          score >= total * 0.7 ? 'Отличный результат! Ещё немного практики — и будет идеально.' :
          'Хорошее начало. Повтори знаки, которые вызвали трудности.') + '</p>' +
        '<div class="trainee-result-actions">' +
          '<button class="btn btn-primary" type="button" id="signsRestart">Пройти ещё раз</button>' +
          '<a class="btn btn-secondary" href="#/home">На главную</a>' +
        '</div>' +
      '</section>';
    const restart = document.getElementById('signsRestart');
    if (restart) restart.addEventListener('click', startSigns);
  }

  const BLITZ_QUESTIONS = [
    { lv: 'Maisiņu vajag?', ru: 'Да, нужен', wrong: ['Нет, не нужен', 'Картой'] },
    { lv: 'Ar karti vai skaidrā?', ru: 'Картой', wrong: ['Наличными', 'С собой'] },
    { lv: 'Uz vietas vai līdzi?', ru: 'С собой', wrong: ['Здесь, на месте', 'Сейчас'] },
    { lv: 'Klienta karte ir?', ru: 'Да, вот она', wrong: ['Нет, спасибо', 'Счёт, пожалуйста'] },
    { lv: 'Čeku vajag?', ru: 'Да, нужен', wrong: ['Нет, спасибо', 'Картой'] },
    { lv: 'Ko jūs vēlaties?', ru: 'Кофе, пожалуйста', wrong: ['Просто смотрю', 'Где туалет?'] },
    { lv: 'Vēl kaut kas?', ru: 'Нет, спасибо', wrong: ['Да, ещё кофе', 'Картой'] },
    { lv: 'Cik cilvēki?', ru: 'Двое', wrong: ['У окна', 'Через час'] },
    { lv: 'Vai jums ir rezervācija?', ru: 'Да, на фамилию Иванов', wrong: ['Счёт, пожалуйста', 'Двое'] },
    { lv: 'Kādu izmēru?', ru: 'Большой', wrong: ['Без сахара', 'Картой'] },
    { lv: 'Ar ledu?', ru: 'Без льда', wrong: ['С собой', 'Горячий'] },
    { lv: 'Kafiju vai tēju?', ru: 'Чай', wrong: ['С молоком', 'С собой'] },
    { lv: 'Cukuru?', ru: 'Без сахара', wrong: ['Сейчас', 'Картой'] },
    { lv: 'Vai maksāsiet ar skaidru naudu?', ru: 'Да, наличными', wrong: ['Нет, картой', 'Пакет не нужен'] },
    { lv: 'Paldies, nākamais!', ru: 'Спасибо, я следующий', wrong: ['Мне нужен пакет', 'Где касса?'] }
  ];

  function startBlitz() {
    blitzSession = {
      order: shuffle(BLITZ_QUESTIONS.map(function (_, i) { return i; })),
      pos: 0,
      score: 0,
      answered: false,
      options: [],
      deadline: 0
    };
    renderBlitzQuestion();
  }

  function renderBlitzQuestion() {
    const app = document.getElementById('app');
    if (!app || !blitzSession) return;
    clearBlitzTimers();
    if (blitzSession.pos >= BLITZ_QUESTIONS.length) { renderBlitzResult(); return; }
    const q = BLITZ_QUESTIONS[blitzSession.order[blitzSession.pos]];
    if (!blitzSession.options.length) {
      blitzSession.options = shuffle([{ text: q.ru, correct: true }].concat(q.wrong.map(function (w) {
        return { text: w, correct: false };
      })));
    }
    blitzSession.answered = false;
    const total = BLITZ_QUESTIONS.length;
    const optsHtml = blitzSession.options.map(function (o, i) {
      return '<button class="blitz-option" type="button" data-blitz-opt="' + i + '">' + esc(o.text) + '</button>';
    }).join('');

    app.innerHTML =
      '<section class="page-head">' +
        '<div><h1>' + uiIcon('bolt') + ' Блиц на кассе</h1><p class="page-sub">15 быстрых вопросов кассира и официанта. Слушай, отвечай за 8 секунд.</p></div>' +
        '<div class="page-progress"><b>' + (blitzSession.pos + 1) + '/' + total + '</b><span>вопрос</span></div>' +
      '</section>' +
      '<section class="card blitz-card">' +
        '<div class="trainee-meta"><span>Верно: <b id="blitzScore">' + blitzSession.score + '</b></span><span id="blitzTimerText">8.0 с</span></div>' +
        '<div class="blitz-bar"><span id="blitzBarFill"></span></div>' +
        '<div class="blitz-question" id="blitzQuestion">' + esc(q.lv) + '</div>' +
        '<button class="speak-btn blitz-speak" type="button" data-blitz-speak aria-label="Повторить озвучку">🔊 Повторить</button>' +
        '<div class="blitz-options" id="blitzOptions">' + optsHtml + '</div>' +
        '<div class="blitz-feedback" id="blitzFeedback"></div>' +
      '</section>' +
      '<p class="muted small"><a class="link" href="#/home">← На главную</a></p>';

    app.querySelectorAll('[data-blitz-opt]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        answerBlitz(Number(btn.getAttribute('data-blitz-opt')));
      });
    });
    const speakBtn = app.querySelector('[data-blitz-speak]');
    if (speakBtn) speakBtn.addEventListener('click', function () { speak(q.lv, 1.1); });

    blitzSession.deadline = Date.now() + 8000;
    updateBlitzTimer();
    blitzTimer = setInterval(updateBlitzTimer, 100);
    speak(q.lv, 1.1);
  }

  function updateBlitzTimer() {
    if (!blitzSession || blitzSession.answered) return;
    const left = Math.max(0, blitzSession.deadline - Date.now());
    const textEl = document.getElementById('blitzTimerText');
    if (textEl) textEl.textContent = (left / 1000).toFixed(1) + ' с';
    const fill = document.getElementById('blitzBarFill');
    if (fill) fill.style.width = (left / 8000 * 100).toFixed(1) + '%';
    if (left <= 0) answerBlitzTimeout();
  }

  function markBlitzButtons(chosenIndex) {
    const btns = document.querySelectorAll('.blitz-option');
    blitzSession.options.forEach(function (o, i) {
      const b = btns[i];
      if (!b) return;
      b.disabled = true;
      if (o.correct) b.classList.add('correct');
      else if (i === chosenIndex) b.classList.add('wrong');
    });
  }

  function answerBlitz(index) {
    if (!blitzSession || blitzSession.answered) return;
    blitzSession.answered = true;
    clearBlitzTimers();
    const q = BLITZ_QUESTIONS[blitzSession.order[blitzSession.pos]];
    const chosen = blitzSession.options[index];
    if (chosen && chosen.correct) blitzSession.score++;
    markBlitzButtons(index);
    const scoreEl = document.getElementById('blitzScore');
    if (scoreEl) scoreEl.textContent = String(blitzSession.score);
    const fb = document.getElementById('blitzFeedback');
    if (fb) fb.innerHTML = chosen && chosen.correct
      ? '✅ Верно!'
      : '❌ Правильно: <b>' + esc(q.ru) + '</b>';
    blitzNextTimer = setTimeout(blitzNext, chosen && chosen.correct ? 650 : 1200);
  }

  function answerBlitzTimeout() {
    if (!blitzSession || blitzSession.answered) return;
    blitzSession.answered = true;
    clearBlitzTimers();
    const q = BLITZ_QUESTIONS[blitzSession.order[blitzSession.pos]];
    markBlitzButtons(-1);
    const textEl = document.getElementById('blitzTimerText');
    if (textEl) textEl.textContent = '0.0 с';
    const fill = document.getElementById('blitzBarFill');
    if (fill) fill.style.width = '0%';
    const fb = document.getElementById('blitzFeedback');
    if (fb) fb.innerHTML = '⏰ Время вышло! Правильно: <b>' + esc(q.ru) + '</b>';
    blitzNextTimer = setTimeout(blitzNext, 1200);
  }

  function blitzNext() {
    if (!blitzSession) return;
    blitzSession.pos++;
    blitzSession.options = [];
    renderBlitzQuestion();
  }

  function renderBlitzResult() {
    const app = document.getElementById('app');
    if (!app || !blitzSession) return;
    clearBlitzTimers();
    const total = BLITZ_QUESTIONS.length;
    const score = blitzSession.score;
    app.innerHTML =
      '<section class="card trainee-result">' +
        '<div class="card-kicker">Блиц на кассе</div>' +
        '<h1>' + score + '/' + total + '</h1>' +
        '<p>' + (score === total ? 'Идеально! Ты готов к латвийской кассе.' :
          score >= total * 0.7 ? 'Отличный темп! Ещё пара тренировок — и будет идеально.' :
          'Хорошее начало. Повтори вопросы и попробуй снова.') + '</p>' +
        '<div class="trainee-result-actions">' +
          '<button class="btn btn-primary" type="button" id="blitzRestart">Пройти ещё раз</button>' +
          '<a class="btn btn-secondary" href="#/home">На главную</a>' +
        '</div>' +
      '</section>';
    const restart = document.getElementById('blitzRestart');
    if (restart) restart.addEventListener('click', startBlitz);
  }

  /* ---------- Аудио-миссии: адаптивные диалоги ---------- */

  const MISSION_LEVEL_META = {
    A0: {
      level: 'A0',
      label: 'Базовый',
      rate: 0.85,
      rateLabel: '0.85x',
      short: '0.85x · короткие реплики · подробная подсказка',
      desc: 'Короткие прямые реплики, темп озвучки 0.85x и подробная русская задача к каждому ответу.'
    },
    A1: {
      level: 'A1',
      label: 'Уверенный',
      rate: 1.0,
      rateLabel: '1.0x',
      short: '1.0x · 2–3 варианта реплик · уточняющие вопросы',
      desc: 'Случайный выбор из 2–3 вариаций реплик с уточняющими вопросами, темп 1.0x и стандартная подсказка.'
    },
    A2: {
      level: 'A2',
      label: 'Продвинутый',
      rate: 1.05,
      rateLabel: '1.05x',
      short: '1.05x · разговорные повороты · задание на латышском',
      desc: 'Разговорные формулировки и неожиданные бытовые уточнения, темп 1.05x. Задание — на латышском, русский перевод спрятан под кнопкой страховки.'
    }
  };

  // Каждая строка собеседника: lv — что звучит, ru — перевод, ans — принятые ответы.
  // A0: одна короткая реплика. A1/A2: 2–3 варианта, один из них выбирается случайно.
  const LIFE_MISSIONS = [
    {
      id: 'grandma',
      title: 'Разговор с бабушкой',
      desc: 'Приветствие, здоровье, погода, дела и планы',
      icon: 'heart',
      npc: 'Vecmāmiņa',
      npcRole: 'бабушка',
      place: 'У бабушки дома',
      steps: [
        {
          task: 'Поздоровайся с бабушкой и спроси, как у неё дела.',
          full: 'Поздоровайся с бабушкой, затем спроси, как у неё дела. Не забудь вежливое обращение.',
          hint: 'Поздоровайся: «Labdien, vecmāmiņ!» — и спроси, как дела: «Kā tev klājas?»',
          lv: 'Saki sveiki vecmāmiņai un pajautā, kā viņai klājas.',
          ruA2: 'Поздоровайся с бабушкой и спроси, как у неё дела.',
          lines: {
            A0: [
              { lv: 'Labdien, {userName}! Kā tev iet?', ru: 'Здравствуй, {userName}! Как ты?', ans: ['Labdien, vecmāmiņ! Kā tev klājas?', 'Sveika, vecmāmiņ! Kā tev iet?', 'Labdien! Man iet labi. Kā tev klājas?'] }
            ],
            A1: [
              { lv: 'Labdien, {userName}! Sen tevi neredzēju. Kā tev klājas?', ru: 'Здравствуй, {userName}! Давно тебя не видела. Как у тебя дела?', ans: ['Labdien, vecmāmiņ! Kā tev klājas?', 'Sveika, vecmāmiņ! Man iet labi. Kā tev iet?'] },
              { lv: 'Sveiks, dēliņ! Vai tu jau atnāci? Kā tev iet?', ru: 'Привет, внучок! Ты уже пришёл? Как ты?', ans: ['Labdien, vecmāmiņ! Jā, es jau atnācu. Kā tev klājas?', 'Sveika! Jā, es jau atnācu. Kā tev iet?'] }
            ],
            A2: [
              { lv: 'Labdien, {userName}! Vai tu atnāci tikai uz kafiju, vai paliksi ilgāk?', ru: 'Здравствуй, {userName}! Ты пришёл только на кофе или останешься подольше?', ans: ['Labdien, vecmāmiņ! Es palikšu ilgāk. Kā tev klājas?', 'Sveika! Palikšu ilgāk. Kā tev iet?'] },
              { lv: 'Sveiks! Vai tu gribi kafiju vai tēju? Un kā tev pašam iet?', ru: 'Привет! Ты хочешь кофе или чай? И как у тебя самого дела?', ans: ['Sveika, vecmāmiņ! Labprāt kafiju. Man iet labi. Kā tev klājas?', 'Labdien! Kafiju, lūdzu. Kā tev iet?'] }
            ]
          }
        },
        {
          task: 'Скажи, что у тебя всё хорошо, и спроси, как здоровье у бабушки.',
          full: 'Скажи, что у тебя всё хорошо, а затем спроси, как здоровье у бабушки.',
          hint: 'Скажи: «Man viss labi» — у меня всё хорошо. Потом спроси: «Kā tev veselība?» — как твоё здоровье?',
          lv: 'Pasaki, kā jūties, un pajautā vecmāmiņai par veselību; ja viņai vajag palīdzību, piedāvā to.',
          ruA2: 'Скажи, как ты себя чувствуешь, и спроси бабушку о здоровье; если ей нужна помощь, предложи её.',
          lines: {
            A0: [
              { lv: 'Kā tev veselība? Man viss kārtībā.', ru: 'Как твоё здоровье? У меня всё в порядке.', ans: ['Man viss labi. Kā tev veselība?', 'Man viss kārtībā. Kā tu jūties?'] }
            ],
            A1: [
              { lv: 'Kā tu jūties? Es par tevi domāju.', ru: 'Как ты себя чувствуешь? Я о тебе думала.', ans: ['Man viss labi. Kā tev veselība?', 'Man viss kārtībā. Kā tu jūties?'] },
              { lv: 'Vai tu esi vesels? Man šodien kājas mazliet sāp.', ru: 'Ты здоров? У меня сегодня ноги немного болят.', ans: ['Man viss labi. Kā tev veselība?', 'Esmu vesels. Kas tev sāp?'] }
            ],
            A2: [
              { lv: 'Vai tu esi vesels? Man šodien galva sāp, un tabletes beigušās.', ru: 'Ты здоров? У меня сегодня болит голова, и таблетки закончились.', ans: ['Man viss labi. Vai man atnest tabletes?', 'Esmu vesels. Kā tev veselība? Es varu nopirkt zāles.'] },
              { lv: 'Kā tu jūties? Es gribēju iet uz aptieku, bet nevaru.', ru: 'Как ты себя чувствуешь? Я хотела пойти в аптеку, но не могу.', ans: ['Man viss labi. Es varu aiziet uz aptieku.', 'Man viss kārtībā. Ko tev vajag no aptiekas?'] }
            ]
          }
        },
        {
          task: 'Поговори о погоде: скажи, что сегодня хорошая погода.',
          full: 'Скажи, что сегодня хорошая погода. Если хочешь, добавь, какая погода тебе нравится.',
          hint: 'Скажи: «Šodien ir labs laiks» — сегодня хорошая погода. Если хочешь, добавь: «Man patīk silts laiks».',
          lv: 'Parunā par laiku: pasaki, kāds laiks ir šodien, un atbildi uz jautājumu.',
          ruA2: 'Поговори о погоде: скажи, какая сегодня погода, и ответь на вопрос.',
          lines: {
            A0: [
              { lv: 'Šodien ir silts. Kāds laiks tev patīk?', ru: 'Сегодня тепло. Какая погода тебе нравится?', ans: ['Šodien ir labs laiks. Man patīk silts laiks.', 'Šodien ir silts un saulains. Man patīk labs laiks.'] }
            ],
            A1: [
              { lv: 'Šodien ir silts, vai ne? Kāds laiks tev patīk?', ru: 'Сегодня тепло, правда? Какая погода тебе нравится?', ans: ['Jā, šodien ir labs laiks. Man patīk silts laiks.', 'Šodien ir silts un saulains. Man patīk labs laiks.'] },
              { lv: 'Šodien ir silts, bet rīt būs lietus. Vai tev patīk lietains laiks?', ru: 'Сегодня тепло, но завтра будет дождь. Тебе нравится дождливая погода?', ans: ['Nē, man patīk silts laiks. Šodien ir labs laiks.', 'Šodien ir labs laiks. Lietus man nepatīk.'] }
            ],
            A2: [
              { lv: 'Šodien ir plus divdesmit, bet rīt sola sniegu. Vai tu tici laika prognozei?', ru: 'Сегодня плюс двадцать, но завтра обещают снег. Ты веришь прогнозу?', ans: ['Šodien ir labs laiks. Prognozei īsti neticu.', 'Šodien ir silts, bet rīt sniegs? Neticu.'] },
              { lv: 'Ārā ir silts, bet es dzirdēju, ka vakarā būs negaiss. Vai tu baidies no pērkona?', ru: 'На улице тепло, но я слышала, что вечером будет гроза. Ты боишься грома?', ans: ['Šodien ir labs laiks. Pērkona gan bail.', 'Nedaudz. Bet šodien ir silts un jauki.'] }
            ]
          }
        },
        {
          task: 'Расскажи, что ты работаешь, и спроси, что бабушка делает сегодня.',
          full: 'Скажи, что ты работаешь, а потом спроси, чем бабушка занимается сегодня.',
          hint: 'Скажи: «Es strādāju» — я работаю. Потом спроси: «Ko tu šodien dari?» — что ты делаешь сегодня.',
          lv: 'Pajautā, ko vecmāmiņa dara šodien, un atbildi uz viņas lūgumu vai problēmu.',
          ruA2: 'Спроси, что бабушка делает сегодня, и отреагируй на её просьбу или проблему.',
          lines: {
            A0: [
              { lv: 'Es šodien esmu mājās. Un ko tu dari?', ru: 'Я сегодня дома. А что делаешь ты?', ans: ['Es strādāju. Ko tu šodien dari?', 'Es strādāju. Un ko tu dari?'] }
            ],
            A1: [
              { lv: 'Es šodien lasu grāmatu. Un ko tu dari?', ru: 'Я сегодня читаю книгу. А ты что делаешь?', ans: ['Es strādāju. Ko tu vēl dari?', 'Es strādāju. Vai tu lasi interesantu grāmatu?'] },
              { lv: 'Man šodien daudz darba: jācep pīrāgi. Un ko tu dari?', ru: 'У меня сегодня много работы: надо печь пироги. А ты чем занимаешься?', ans: ['Es strādāju. Ko tu cepsi?', 'Es strādāju. Vai tu cepi pīrāgus?'] }
            ],
            A2: [
              { lv: 'Es šodien cepu ābolu pīrāgu, bet āboli beidzās. Vai tu varētu atnest?', ru: 'Я сегодня пеку яблочный пирог, но яблоки закончились. Ты не мог бы принести?', ans: ['Jā, es atnesīšu ābolus. Un ko tu vēl dari?', 'Labprāt atnesīšu. Vai tev vajag daudz?'] },
              { lv: 'Es gribēju cept pīrāgus, bet krāsns salūza. Tagad domāju, ko darīt.', ru: 'Я хотела испечь пироги, но духовка сломалась. Теперь думаю, что делать.', ans: ['Žēl! Varbūt es varu palīdzēt? Ko tu darīsi?', 'Es varu aiznest krāsni remontēt. Ko tu darīsi?'] }
            ]
          }
        },
        {
          task: 'Спроси, какие у бабушки планы на выходные.',
          full: 'Ответь, что придёшь, и спроси, какие у бабушки планы на выходные.',
          hint: 'Спроси: «Kādi ir tavi plāni?» — какие у тебя планы? Или подробнее: «Kādi ir tavi plāni nedēļas nogalē?»',
          lv: 'Pajautā, kādi ir vecmāmiņas plāni svētdienai, un atbildi uz viņas jautājumu.',
          ruA2: 'Спроси, какие у бабушки планы на воскресенье, и ответь на её вопрос.',
          lines: {
            A0: [
              { lv: 'Vai tu atnāksi svētdien?', ru: 'Ты придёшь в воскресенье?', ans: ['Jā, atnākšu. Kādi ir tavi plāni?', 'Jā. Kādi ir tavi plāni svētdienā?'] }
            ],
            A1: [
              { lv: 'Svētdien mēs visi ēdīsim pusdienas. Vai tu pievienosies?', ru: 'В воскресенье мы все будем обедать. Ты присоединишься?', ans: ['Jā, ar prieku! Kādi ir tavi plāni?', 'Labprāt! Vai svētdien būs visas ģimenes pusdienas?'] },
              { lv: 'Vai tev svētdien ir laiks? Man ir ideja.', ru: 'У тебя есть время в воскресенье? У меня есть идея.', ans: ['Jā, man ir laiks. Kādi ir tavi plāni?', 'Jā. Kas tev ir padomā?'] }
            ],
            A2: [
              { lv: 'Svētdien gribēju cept kūku, bet cukurs beidzās. Varbūt tu atnesīsi?', ru: 'В воскресенье хотела испечь торт, но сахар закончился. Может, ты принесёшь?', ans: ['Jā, atnesīšu cukuru. Kādi ir tavi plāni?', 'Labprāt. Vai svētdien būs kūka?'] },
              { lv: 'Vai svētdien atnāksi? Tikai brīdinu: man būs arī kaimiņiene, kura runā tikai latviski.', ru: 'Ты придёшь в воскресенье? Только предупреждаю: у меня будет и соседка, которая говорит только по-латышски.', ans: ['Jā, atnākšu. Būs jārunā latviski!', 'Labi, atnākšu. Kādi ir tavi plāni?'] }
            ]
          }
        }
      ]
    },
    {
      id: 'cafe',
      title: 'Кафе и заказ',
      desc: 'Напиток, еда, уточнения и оплата',
      icon: 'coffee',
      npc: 'Viesmīlis',
      npcRole: 'официант',
      place: 'Кафе в центре города',
      steps: [
        {
          task: 'Закажи кофе с молоком.',
          full: 'Закажи кофе с молоком. Начни с вежливого приветствия.',
          hint: 'Скажи: «Kafiju ar pienu, lūdzu» — кофе с молоком, пожалуйста.',
          lv: 'Pasūti kafiju ar pienu; ja kafijas nav, izvēlies piedāvāto alternatīvu.',
          ruA2: 'Закажи кофе с молоком; если кофе нет, выбери предложенную альтернативу.',
          lines: {
            A0: [
              { lv: 'Labdien, {userName}! Ko jūs vēlaties?', ru: 'Здравствуйте, {userName}! Что желаете?', ans: ['Kafiju ar pienu, lūdzu.', 'Labdien! Kafiju ar pienu, lūdzu.'] }
            ],
            A1: [
              { lv: 'Labdien, {userName}! Ko šodien varu piedāvāt?', ru: 'Здравствуйте, {userName}! Что я могу предложить сегодня?', ans: ['Kafiju ar pienu, lūdzu.', 'Labdien! Kafiju ar pienu, lūdzu.'] },
              { lv: 'Sveiki! Vai jau esat izlēmuši, ko dzersiet?', ru: 'Здравствуйте! Вы уже решили, что будете пить?', ans: ['Jā, kafiju ar pienu, lūdzu.', 'Kafiju ar pienu, lūdzu.'] }
            ],
            A2: [
              { lv: 'Labdien, {userName}! Jaunā kafijas mašīna šodien nestrādā, tāpēc kafijas nav. Varbūt tēja?', ru: 'Здравствуйте, {userName}! Новая кофемашина сегодня не работает, поэтому кофе нет. Может, чай?', ans: ['Žēl. Tad tēju ar pienu, lūdzu.', 'Ja kafijas nav, tad tēju, lūdzu.'] },
              { lv: 'Labdien! Kafija šodien ir tikai melna — piens beidzās. Ko darīsim?', ru: 'Здравствуйте! Кофе сегодня только чёрный — молоко закончилось. Что будем делать?', ans: ['Tad melnu kafiju, lūdzu.', 'Labi, melna kafija der.'] }
            ]
          }
        },
        {
          task: 'Закажи круассан.',
          full: 'Закажи круассан. Ответь на вопрос официанта.',
          hint: 'Скажи: «Krustniņu, lūdzu» — круассан, пожалуйста.',
          lv: 'Pasūti krustniņu; ja tā nav, piekrīti piedāvātajai alternatīvai.',
          ruA2: 'Закажи круассан; если его нет, согласись на предложенную альтернативу.',
          lines: {
            A0: [
              { lv: 'Ko jūs ēdīsit?', ru: 'Что будете есть?', ans: ['Krustniņu, lūdzu.', 'Es gribu krustniņu, lūdzu.'] }
            ],
            A1: [
              { lv: 'Varbūt piesakiet arī kaut ko saldu?', ru: 'Может, закажете ещё что-нибудь сладкое?', ans: ['Jā, krustniņu, lūdzu.', 'Krustniņu, lūdzu.'] },
              { lv: 'Ko jums atnest pie kafijas?', ru: 'Что принести к кофе?', ans: ['Krustniņu, lūdzu.', 'Es gribētu krustniņu.'] }
            ],
            A2: [
              { lv: 'Diemžēl krustniņu šodien vairs nav. Vai der kanēļa bulciņa?', ru: 'К сожалению, круассанов сегодня больше нет. Подойдёт булочка с корицей?', ans: ['Jā, kanēļa bulciņa der, lūdzu.', 'Labi, tad kanēļa bulciņu, lūdzu.'] },
              { lv: 'Krustniņus šodien izpirkām. Vai varu piedāvāt siera kūku?', ru: 'Круассаны сегодня раскупили. Могу предложить чизкейк?', ans: ['Jā, siera kūka der, lūdzu.', 'Labi, tad siera kūku, lūdzu.'] }
            ]
          }
        },
        {
          task: 'Уточни, что кофе с молоком и без сахара.',
          full: 'Уточни, что для кофе нужно молоко, а сахар не нужен.',
          hint: 'Скажи: «Ar pienu, bez cukura, lūdzu» — с молоком, без сахара, пожалуйста.',
          lv: 'Precizē, ka kafija ir ar pienu un bez cukura; ja kaut kā nav, piekrīti, ko piedāvā.',
          ruA2: 'Уточни, что кофе с молоком и без сахара; если чего-то нет, согласись на предложенное.',
          lines: {
            A0: [
              { lv: 'Ar pienu vai bez?', ru: 'С молоком или без?', ans: ['Ar pienu, bez cukura, lūdzu.', 'Ar pienu, lūdzu. Bez cukura.'] }
            ],
            A1: [
              { lv: 'Pienu vai krējumu?', ru: 'Молоко или сливки?', ans: ['Ar pienu, bez cukura, lūdzu.', 'Ar pienu, lūdzu.'] },
              { lv: 'Vai jums likt cukuru?', ru: 'Вам положить сахар?', ans: ['Nē, paldies, bez cukura.', 'Bez cukura, lūdzu.'] }
            ],
            A2: [
              { lv: 'Piens, diemžēl, beidzās, bet krējums ir. Der?', ru: 'Молоко, к сожалению, закончилось, но сливки есть. Подойдёт?', ans: ['Jā, krējums der. Un bez cukura, lūdzu.', 'Labi, ar krējumu, bez cukura, lūdzu.'] },
              { lv: 'Cukura nav, jo noliktavā bija kļūda. Vai pieņemat kafiju bez cukura?', ru: 'Сахара нет, в кладовой была ошибка. Примете кофе без сахара?', ans: ['Jā, bez cukura, lūdzu. Un ar pienu.', 'Protams, bez cukura der.'] }
            ]
          }
        },
        {
          task: 'Попроси счёт и спроси, можно ли платить картой.',
          full: 'Откажись от добавки и попроси счёт.',
          hint: 'Скажи: «Rēķinu, lūdzu» — счёт, пожалуйста. Потом спроси: «Vai var maksāt ar karti?» — можно ли платить картой.',
          lv: 'Lūdz rēķinu un atbildi, kā apmaksāsi, ja terminālis nestrādā.',
          ruA2: 'Попроси счёт и ответь, как будешь платить, если терминал не работает.',
          lines: {
            A0: [
              { lv: 'Vai vēlaties vēl kaut ko?', ru: 'Хотите ещё что-нибудь?', ans: ['Nē, paldies. Rēķinu, lūdzu.', 'Paldies, rēķinu, lūdzu.'] }
            ],
            A1: [
              { lv: 'Vai jums jau visu atnest?', ru: 'Вам уже всё принести?', ans: ['Jā, paldies. Rēķinu, lūdzu. Vai var maksāt ar karti?', 'Rēķinu, lūdzu. Vai var maksāt ar karti?'] },
              { lv: 'Kā jums garšoja?', ru: 'Как вам понравилось?', ans: ['Ļoti garšīgi, paldies. Rēķinu, lūdzu. Vai var maksāt ar karti?', 'Bija garšīgi. Rēķinu, lūdzu. Vai var maksāt ar karti?'] }
            ],
            A2: [
              { lv: 'Rēķins, lūdzu? Protams. Bet brīdināma: karšu terminālis šodien nestrādā. Vai varat maksāt skaidrā naudā?', ru: 'Счёт, пожалуйста? Конечно. Но предупреждаю: карточный терминал сегодня не работает. Можете заплатить наличными?', ans: ['Jā, varu maksāt skaidrā naudā. Cik kopā?', 'Labi, maksāšu skaidrā naudā. Rēķinu, lūdzu.'] },
              { lv: 'Rēķins ir 8,40 eiro. Tiesa, karšu terminālis kārtējo reizi nedarbojas. Skaidra nauda?', ru: 'Счёт 8,40 евро. Правда, карточный терминал в очередной раз не работает. Наличные?', ans: ['Jā, lūdzu, 8,40 eiro skaidrā naudā.', 'Labi, maksāšu skaidrā naudā.'] }
            ]
          }
        },
        {
          task: 'Поблагодари и скажи, что всё было вкусно.',
          full: 'Поблагодари официанта и скажи, что всё было вкусно. Не забудь попрощаться.',
          hint: 'Скажи: «Paldies! Viss bija ļoti garšīgi» — спасибо, всё было очень вкусно.',
          lv: 'Pateicies par ēdienu un atbildi uz viesmīļa piezīmi.',
          ruA2: 'Поблагодари за еду и отреагируй на замечание официанта.',
          lines: {
            A0: [
              { lv: 'Lūdzu, jūsu rēķins.', ru: 'Пожалуйста, ваш счёт.', ans: ['Paldies! Viss bija garšīgi. Uz redzēšanos!', 'Paldies, uz redzēšanos!'] }
            ],
            A1: [
              { lv: 'Šeit jūsu rēķins. Vai viss bija apmierinoši?', ru: 'Вот ваш счёт. Всё было хорошо?', ans: ['Jā, viss bija ļoti garšīgi. Paldies!', 'Jā, paldies, viss bija lieliski.'] },
              { lv: 'Paldies par vizīti! Gaidīsim jūs atkal.', ru: 'Спасибо за визит! Будем ждать вас снова.', ans: ['Paldies! Uz redzēšanos!', 'Liels paldies! Viss bija garšīgi.'] }
            ],
            A2: [
              { lv: 'Atvainojiet, es aizmirsu pievienot kafiju rēķinam. Vai tas ir kārtībā?', ru: 'Извините, я забыл добавить кофе в счёт. Всё в порядке?', ans: ['Jā, protams. Lūdzu, pievienojiet. Paldies!', 'Jā, tas ir kārtībā. Paldies par godīgumu!'] },
              { lv: 'Atvainojiet, jūs aizmirsāt cepuri! Un vai viss bija garšīgi?', ru: 'Извините, вы забыли шапку! И всё было вкусно?', ans: ['Ai, paldies! Jā, viss bija ļoti garšīgi. Uz redzēšanos!', 'Paldies, ka pateicāt! Viss bija lieliski.'] }
            ]
          }
        }
      ]
    },
    {
      id: 'shop',
      title: 'Магазин и покупки',
      desc: 'Наличие, цена, размер, пакет и оплата',
      icon: 'cart',
      npc: 'Pārdevēja',
      npcRole: 'продавщица',
      place: 'Магазин одежды',
      steps: [
        {
          task: 'Спроси, есть ли синяя рубашка.',
          full: 'Спроси у продавца, есть ли синяя рубашка. Начни с приветствия.',
          hint: 'Спроси: «Vai jums ir zils krekls?» — есть ли у вас синяя рубашка.',
          lv: 'Pajautā, vai ir zils krekls; ja tā nav, palūdz parādīt citu.',
          ruA2: 'Спроси, есть ли синяя рубашка; если её нет, попроси показать другую.',
          lines: {
            A0: [
              { lv: 'Labdien, {userName}! Ko jūs meklējat?', ru: 'Здравствуйте, {userName}! Что вы ищете?', ans: ['Vai jums ir zils krekls?', 'Labdien! Vai jums ir zils krekls?'] }
            ],
            A1: [
              { lv: 'Labdien, {userName}! Vai varu palīdzēt? Ko meklējat?', ru: 'Здравствуйте, {userName}! Могу помочь? Что вы ищете?', ans: ['Vai jums ir zils krekls?', 'Es meklēju zilu kreklu. Vai jums tāds ir?'] },
              { lv: 'Sveiki! Šodien ir atlaides. Ko jūs skatāties?', ru: 'Здравствуйте! Сегодня скидки. На что вы смотрите?', ans: ['Vai jums ir zils krekls?', 'Es meklēju zilu kreklu. Vai jums tāds ir?'] }
            ],
            A2: [
              { lv: 'Labdien, {userName}! Zilie krekli beigušies, bet ir zaļi un balti. Ko darīsim?', ru: 'Здравствуйте, {userName}! Синие рубашки закончились, но есть зелёные и белые. Что будем делать?', ans: ['Vai zaļais ir tādā pašā izmērā?', 'Tad parādiet, lūdzu, balto kreklu.'] },
              { lv: 'Diemžēl zilo kreklu vairs nav. Vai jums der balts vai zaļš?', ru: 'К сожалению, синих рубашек больше нет. Вам подойдёт белая или зелёная?', ans: ['Balts der. Vai tam ir mans izmērs?', 'Parādiet, lūdzu, balto.'] }
            ]
          }
        },
        {
          task: 'Спроси, сколько стоит рубашка.',
          full: 'Спроси, сколько стоит рубашка.',
          hint: 'Спроси: «Cik maksā krekls?» — сколько стоит рубашка.',
          lv: 'Pajautā cenu un interesējies, cik maksā ar atlaidi.',
          ruA2: 'Спроси цену и уточни, сколько стоит со скидкой.',
          lines: {
            A0: [
              { lv: 'Šis ir skaists krekls.', ru: 'Это красивая рубашка.', ans: ['Cik maksā krekls?', 'Cik tas maksā?'] }
            ],
            A1: [
              { lv: 'Šis krekls ir no kokvilnas. Kā jums patīk?', ru: 'Эта рубашка из хлопка. Как вам нравится?', ans: ['Ļoti labi. Cik maksā krekls?', 'Smuks. Cik tas maksā?'] },
              { lv: 'Tas ir viens no mūsu populārākajiem modeļiem.', ru: 'Это одна из наших самых популярных моделей.', ans: ['Cik maksā krekls?', 'Cik tas maksā?'] }
            ],
            A2: [
              { lv: 'Šis krekls maksā 24 eiro, bet šodien ir 20% atlaide. Vai jūs to ņemat?', ru: 'Эта рубашка стоит 24 евро, но сегодня скидка 20%. Берёте?', ans: ['Cik tad maksā ar atlaidi?', 'Jā, cena ar atlaidi ir laba. Cik tas būs?'] },
              { lv: 'Cena ir 24 eiro, bet atlaide attiecas tikai uz zaļajiem krekliem. Vai jums tas der?', ru: 'Цена 24 евро, но скидка распространяется только на зелёные рубашки. Вам подходит?', ans: ['Cik maksā zaļais ar atlaidi?', 'Labi, cik tad maksā zaļais?'] }
            ]
          }
        },
        {
          task: 'Спроси, есть ли размер M.',
          full: 'Спроси, есть ли нужный размер. Назови размер, который тебе нужен.',
          hint: 'Спроси: «Vai jums ir M izmērs?» — есть ли у вас размер M.',
          lv: 'Palūdz M izmēru; ja tā nav, noskaidro, vai der cits.',
          ruA2: 'Попроси размер M; если его нет, уточни, подойдёт ли другой.',
          lines: {
            A0: [
              { lv: 'Kāds jums ir izmērs?', ru: 'Какой у вас размер?', ans: ['Vai jums ir M izmērs?', 'M izmērs, lūdzu.'] }
            ],
            A1: [
              { lv: 'Kādu izmēru jums vajag?', ru: 'Какой размер вам нужен?', ans: ['Vai jums ir M izmērs?', 'M izmēru, lūdzu. Vai tas ir pieejams?'] },
              { lv: 'Šis modelis ir mazs. Kāds izmērs jūs parasti valkājat?', ru: 'Эта модель маломерит. Какой размер вы обычно носите?', ans: ['Parasti M. Vai jums ir M izmērs?', 'M izmēru, lūdzu.'] }
            ],
            A2: [
              { lv: 'M izmērs ir pēdējais, bet tas ir izstādītais eksemplārs. Vai jūs to joprojām ņemat?', ru: 'Размер M последний, но это выставочный экземпляр. Вы всё равно возьмёте?', ans: ['Vai jums ir cits M izmērs?', 'Vai ir vēl viens M izmērs?'] },
              { lv: 'M izmēra vairs nav, bet L izmērs ir. Vai L der?', ru: 'Размера M больше нет, но есть L. L подойдёт?', ans: ['Labi, parādiet L, lūdzu.', 'Vai varat izmērīt? Varbūt L der.'] }
            ]
          }
        },
        {
          task: 'Попроси пакет.',
          full: 'Попроси пакет. Ответь на вопрос продавца.',
          hint: 'Скажи: «Maisiņu, lūdzu» — пакет, пожалуйста.',
          lv: 'Palūdz maisiņu; ja to nav vai tas ir dārāks, piekrīti piedāvātajai alternatīvai.',
          ruA2: 'Попроси пакет; если его нет или он дороже, согласись на предложенную альтернативу.',
          lines: {
            A0: [
              { lv: 'Vai jums vajag maisiņu?', ru: 'Вам нужен пакет?', ans: ['Jā, maisiņu, lūdzu.', 'Jā, lūdzu, maisiņu.'] }
            ],
            A1: [
              { lv: 'Vai jums vajag maisiņu? Tas maksā 20 centus.', ru: 'Вам нужен пакет? Он стоит 20 центов.', ans: ['Jā, maisiņu, lūdzu.', 'Jā, lūdzu. Vai tas maksā 20 centus?'] },
              { lv: 'Vai likt visu vienā maisiņā?', ru: 'Сложить всё в один пакет?', ans: ['Jā, lūdzu, vienā maisiņā.', 'Jā, maisiņu, lūdzu.'] }
            ],
            A2: [
              { lv: 'Diemžēl papīra maisiņi beigušies. Ir tikai auduma soma par 2 eiro. Vai der?', ru: 'К сожалению, бумажные пакеты закончились. Есть только тканевая сумка за 2 евро. Подойдёт?', ans: ['Jā, auduma soma der, lūdzu.', 'Labi, tad auduma somu, lūdzu.'] },
              { lv: 'Maisiņi ir, bet tikai lielie — 35 centi. Vai varat paņemt tādu?', ru: 'Пакеты есть, но только большие — 35 центов. Возьмёте такой?', ans: ['Jā, lielais der, lūdzu.', 'Labi, ņemšu lielo maisiņu.'] }
            ]
          }
        },
        {
          task: 'Спроси, можно ли заплатить картой.',
          full: 'Спроси, можно ли заплатить картой. Не забудь уточнить способ оплаты.',
          hint: 'Спроси: «Vai var maksāt ar karti?» — можно ли заплатить картой.',
          lv: 'Noskaidro, kā var samaksāt, un atbildi uz pārdevējas jautājumu.',
          ruA2: 'Уточни, как можно заплатить, и ответь на вопрос продавца.',
          lines: {
            A0: [
              { lv: 'Kopā ir 24 eiro. Kā jūs maksāsiet?', ru: 'Всего 24 евро. Как будете платить?', ans: ['Vai var maksāt ar karti?', 'Ar karti, lūdzu.'] }
            ],
            A1: [
              { lv: 'Kopā 24 eiro. Vai maksāsiet ar karti vai skaidrā naudā?', ru: 'Всего 24 евро. Будете платить картой или наличными?', ans: ['Ar karti, lūdzu.', 'Vai var maksāt ar karti?'] },
              { lv: 'Jūsu krekli kopā 24 eiro. Kā jums ērtāk maksāt?', ru: 'Ваши рубашки — всего 24 евро. Как вам удобнее заплатить?', ans: ['Ar karti, lūdzu.', 'Vai var maksāt ar karti?'] }
            ],
            A2: [
              { lv: 'Kopā 24 eiro. Atvainojiet, karšu lasītājs nestrādā. Vai varat samaksāt skaidrā naudā?', ru: 'Всего 24 евро. Извините, считыватель карт не работает. Можете заплатить наличными?', ans: ['Jā, varu samaksāt skaidrā naudā.', 'Labi, maksāšu skaidrā naudā. Vai var saņemt čeku?'] },
              { lv: 'Kopā 24 eiro. Vai jums ir 20 un 4 eiro bez atlikuma?', ru: 'Всего 24 евро. У вас есть 20 и 4 евро без сдачи?', ans: ['Jā, lūdzu, 20 un 4 eiro.', 'Nē, man ir tikai 50 eiro. Vai var ar karti?'] }
            ]
          }
        }
      ]
    },
    {
      id: 'transport',
      title: 'Улица и транспорт',
      desc: 'Маршрут, остановка и покупка билета',
      icon: 'bus',
      npc: 'Autobusa vadītājs',
      npcRole: 'водитель автобуса',
      place: 'Автобусная остановка',
      steps: [
        {
          task: 'Спроси, идёт ли этот автобус в центр.',
          full: 'Спроси водителя, идёт ли этот автобус в центр. Начни с приветствия.',
          hint: 'Спроси: «Vai šis autobuss brauc uz centru?» — идёт ли этот автобус в центр.',
          lv: 'Pajautā, vai autobuss brauc uz centru, un atbildi, ja maršruts ir mainījies.',
          ruA2: 'Спроси, идёт ли автобус в центр, и ответь, если маршрут изменился.',
          lines: {
            A0: [
              { lv: 'Labdien, {userName}! Kāds ir jūsu jautājums?', ru: 'Здравствуйте, {userName}! Какой у вас вопрос?', ans: ['Vai šis autobuss brauc uz centru?', 'Labdien! Vai šis autobuss iet uz centru?'] }
            ],
            A1: [
              { lv: 'Labdien, {userName}! Vai meklējat pareizo autobusu?', ru: 'Здравствуйте, {userName}! Ищете нужный автобус?', ans: ['Jā, vai šis autobuss brauc uz centru?', 'Jā. Vai šis autobuss iet uz centru?'] },
              { lv: 'Sveiki! Uz kurieni jūs braucat?', ru: 'Здравствуйте! Куда вы едете?', ans: ['Uz centru. Vai šis autobuss tur brauc?', 'Es braucu uz centru. Vai šis ir pareizais autobuss?'] }
            ],
            A2: [
              { lv: 'Šis autobuss brauc uz centru, bet šodien neapstājas pie Dzelzceļa stacijas. Vai jums tas der?', ru: 'Этот автобус идёт в центр, но сегодня не останавливается у Железнодорожного вокзала. Вам подойдёт?', ans: ['Man der, man vajag tikai centru.', 'Jā, man jābrauc tikai uz centru.'] },
              { lv: 'Uz centru jā, bet biļetes šodien var pirkt tikai pie vadītāja. Vai tas der?', ru: 'В центр — да, но билеты сегодня можно купить только у водителя. Вам подойдёт?', ans: ['Jā, tas der. Vai šis autobuss brauc uz centru?', 'Labi, es nopirkšu biļeti pie vadītāja.'] }
            ]
          }
        },
        {
          task: 'Спроси, на какой остановке выйти.',
          full: 'Спроси, на какой остановке тебе выйти.',
          hint: 'Спроси: «Kur man jāiziet?» — где мне выйти.',
          lv: 'Noskaidro, kur jāiziet, un atbildi uz vadītāja jautājumu.',
          ruA2: 'Узнай, где выходить, и ответь на вопрос водителя.',
          lines: {
            A0: [
              { lv: 'Jūs braucat uz centru?', ru: 'Вы едете в центр?', ans: ['Jā. Kur man jāiziet?', 'Jā, lūdzu. Kur ir mana pietura?'] }
            ],
            A1: [
              { lv: 'Uz centru ir vēl trīs pieturas. Vai jums vajag kādu noteiktu pieturu?', ru: 'До центра ещё три остановки. Вам нужна какая-то определённая остановка?', ans: ['Kur man jāiziet, lai nokļūtu centrā?', 'Kā sauc pieturu centrā?'] },
              { lv: 'Centrā būs pietura «Brīvības bulvāris». Vai tā jums der?', ru: 'В центре будет остановка «Бульвар Свободы». Вам подойдёт?', ans: ['Jā, es tur iziešu. Vai tā ir centra pietura?', 'Jā, paldies. Cik ilgi vēl jābrauc?'] }
            ],
            A2: [
              { lv: 'Pietura «Brīvības bulvāris» šodien ir slēgta remonta dēļ. Jums jāiziet «Esplanādē». Vai zināt, kur tā ir?', ru: 'Остановка «Бульвар Свободы» сегодня закрыта из-за ремонта. Вам нужно выйти на «Эспланаде». Вы знаете, где это?', ans: ['Nē, nezinu. Vai varat pateikt, kur tā ir?', 'Nē. Lūdzu, pateiciet, kad jāiziet!'] },
              { lv: 'Mēs braucam garām centram — šodien ir satiksmes sastrēgums. Jums būs jāiziet agrāk. Vai labi?', ru: 'Мы проезжаем мимо центра — сегодня пробка. Вам придётся выйти раньше. Хорошо?', ans: ['Labi, kur tad man jāiziet?', 'Vai varat pateikt, kur ir tuvākā pietura?'] }
            ]
          }
        },
        {
          task: 'Попроси один билет.',
          full: 'Скажи водителю, что тебе нужен один билет.',
          hint: 'Скажи: «Vienu biļeti, lūdzu» — один билет, пожалуйста.',
          lv: 'Nopērc vienu biļeti un atbildi uz vadītāja jautājumu par naudu vai karti.',
          ruA2: 'Купи один билет и ответь на вопрос водителя о деньгах или карте.',
          lines: {
            A0: [
              { lv: 'Vai jums ir biļete?', ru: 'У вас есть билет?', ans: ['Nē. Vienu biļeti, lūdzu.', 'Vienu biļeti, lūdzu.'] }
            ],
            A1: [
              { lv: 'Vai jums ir biļete? Ja nav, var nopirkt pie manis.', ru: 'У вас есть билет? Если нет, можно купить у меня.', ans: ['Man nav. Vienu biļeti, lūdzu.', 'Nē, lūdzu, vienu biļeti.'] },
              { lv: 'Kur jūs iegādāsieties biļeti?', ru: 'Где вы купите билет?', ans: ['Pie jums, lūdzu. Vienu biļeti.', 'Vienu biļeti, lūdzu.'] }
            ],
            A2: [
              { lv: 'Vienas biļetes cena ir 1,50 eiro, bet man nav sīknaudas. Vai jums ir 1,50 bez atlikuma?', ru: 'Цена одного билета — 1,50 евро, но у меня нет мелочи. У вас есть 1,50 без сдачи?', ans: ['Jā, lūdzu, 1,50 eiro.', 'Nē, man ir tikai 5 eiro. Vai varat samainīt?'] },
              { lv: 'Biļetes pie manis ir tikai ar karti. Vai jums ir karte?', ru: 'Билеты у меня только по карте. У вас есть карта?', ans: ['Jā, man ir karte. Vienu biļeti, lūdzu.', 'Jā, lūdzu. Vai var maksāt ar karti?'] }
            ]
          }
        },
        {
          task: 'Поблагодари водителя и попрощайся.',
          full: 'Поблагодари водителя и попрощайся.',
          hint: 'Скажи: «Paldies! Uz redzēšanos!» — спасибо! До свидания!',
          lv: 'Pateicies vadītājam un atvadies.',
          ruA2: 'Поблагодари водителя и попрощайся.',
          lines: {
            A0: [
              { lv: 'Lūdzu, jūsu biļete.', ru: 'Пожалуйста, ваш билет.', ans: ['Paldies! Uz redzēšanos!', 'Liels paldies!'] }
            ],
            A1: [
              { lv: 'Vai jums vēl kaut ko vajag?', ru: 'Вам нужно ещё что-нибудь?', ans: ['Nē, paldies. Uz redzēšanos!', 'Nē, tas viss. Paldies!'] },
              { lv: 'Lūdzu, jūsu biļete. Labu ceļu!', ru: 'Пожалуйста, ваш билет. Счастливого пути!', ans: ['Paldies! Uz redzēšanos!', 'Paldies, arī jums!'] }
            ],
            A2: [
              { lv: 'Jūsu biļete. Tikai neaizmirstiet to piezīmēt — kontrolieri šodien ir īpaši aktīvi.', ru: 'Ваш билет. Только не забудьте его прокомпостировать — контролёры сегодня особенно активны.', ans: ['Paldies! Kur ir kompostieris?', 'Labi, paldies! Uz redzēšanos!'] },
              { lv: 'Jūsu biļete. Un atvainojiet, ka autobuss kavējas — šodien ir sastrēgumi.', ru: 'Ваш билет. И извините, что автобус задерживается — сегодня пробки.', ans: ['Nekas, paldies! Uz redzēšanos!', 'Saprotu. Paldies par biļeti!'] }
            ]
          }
        }
      ]
    },
    {
      id: 'intro',
      title: 'Знакомство и о себе',
      desc: 'Имя, откуда ты, работа и изучение языка',
      icon: 'user',
      npc: 'Anna',
      npcRole: 'новая знакомая',
      place: 'Встреча в городе',
      steps: [
        {
          task: 'Скажи, как тебя зовут.',
          full: 'Скажи, как тебя зовут. Назови только имя — без лишних фраз.',
          hint: 'Скажи: «Mani sauc ...» — меня зовут ... . Например: «Mani sauc Jānis» или «Mani sauc Anna».',
          lv: 'Pasaki, kā tevi sauc.',
          ruA2: 'Скажи, как тебя зовут.',
          lines: {
            A0: [
              { lv: 'Sveiki! Kā tevi sauc?', ru: 'Привет! Как тебя зовут?', ans: [], name: true }
            ],
            A1: [
              { lv: 'Sveiki! Es esmu Anna. Un kā tevi sauc?', ru: 'Привет! Я Анна. А тебя как зовут?', ans: [], name: true },
              { lv: 'Labdien! Mūs vēl nepazīstam. Kāds ir tavs vārds?', ru: 'Здравствуйте! Мы ещё не знакомы. Как твоё имя?', ans: [], name: true }
            ],
            A2: [
              { lv: 'Sveiki! Atvainojiet, vai mēs esam pazīstami? Es esmu Anna. Kā tevi sauc?', ru: 'Здравствуйте! Извините, мы знакомы? Я Анна. Как тебя зовут?', ans: [], name: true },
              { lv: 'Čau! Es esmu Anna. Tikai nesaki, ka mūs jau kāds iepazīstināja — es neatceros. Kā tevi sauc?', ru: 'Привет! Я Анна. Только не говори, что нас уже кто-то знакомил — я не помню. Как тебя зовут?', ans: [], name: true }
            ]
          }
        },
        {
          task: 'Скажи, что ты из России.',
          full: 'Ответь на вопрос, откуда ты, и скажи, что приехал(а) из России.',
          hint: 'Скажи: «Es esmu no Krievijas» — я из России.',
          lv: 'Pastāsti, no kurienes tu esi.',
          ruA2: 'Расскажи, откуда ты.',
          lines: {
            A0: [
              { lv: 'No kurienes tu esi, {userName}?', ru: 'Откуда ты, {userName}?', ans: ['Es esmu no Krievijas.', 'Es esmu no Krievijas. Un tu?'] }
            ],
            A1: [
              { lv: 'Un no kurienes tu esi, {userName}? Esmu dzirdējusi, ka tev ir akcents.', ru: 'А откуда ты, {userName}? Я слышала, у тебя есть акцент.', ans: ['Es esmu no Krievijas.', 'Es esmu no Krievijas. Un no kurienes tu esi?'] },
              { lv: 'Tu runā latviski? No kurienes tu atbrauci?', ru: 'Ты говоришь по-латышски? Откуда ты приехал?', ans: ['Es esmu no Krievijas. Un tu?', 'Es atbraucu no Krievijas.'] }
            ],
            A2: [
              { lv: 'No kurienes tu esi, {userName}? Tikai godīgi — es domāju, ka tu esi no Latvijas!', ru: 'Откуда ты, {userName}? Только честно — я думала, ты из Латвии!', ans: ['Es esmu no Krievijas, bet dzīvoju šeit.', 'Paldies! Es esmu no Krievijas.'] },
              { lv: 'Tu tik labi runā latviski! Vai tu esi no Latvijas?', ru: 'Ты так хорошо говоришь по-латышски! Ты из Латвии?', ans: ['Nē, es esmu no Krievijas.', 'Paldies! Nē, es atbraucu no Krievijas.'] }
            ]
          }
        },
        {
          task: 'Скажи, что ты программист.',
          full: 'Скажи, что ты работаешь программистом.',
          hint: 'Скажи: «Es esmu programmētājs» — я программист. Можно и так: «Es strādāju par programmētāju».',
          lv: 'Pastāsti par savu darbu un atbildi uz Annas jautājumu.',
          ruA2: 'Расскажи о своей работе и ответь на вопрос Анны.',
          lines: {
            A0: [
              { lv: 'Ko tu strādā?', ru: 'Кем ты работаешь?', ans: ['Es esmu programmētājs.', 'Es strādāju par programmētāju.'] }
            ],
            A1: [
              { lv: 'Ko tu strādā? Vai tev patīk tavs darbs?', ru: 'Кем ты работаешь? Тебе нравится твоя работа?', ans: ['Es esmu programmētājs. Jā, man patīk.', 'Es strādāju par programmētāju. Darbs man patīk.'] },
              { lv: 'Ar ko tu nodarbojies?', ru: 'Чем ты занимаешься?', ans: ['Es esmu programmētājs.', 'Es strādāju par programmētāju.'] }
            ],
            A2: [
              { lv: 'Ko tu strādā? Es ceru, ne skolotājs — man skolā bija grūti.', ru: 'Кем ты работаешь? Надеюсь, не учитель — мне в школе было трудно.', ans: ['Nē, es esmu programmētājs.', 'Es strādāju par programmētāju, nevis skolotāju.'] },
              { lv: 'Ar ko tu nodarbojies? Vai tava profesija ir interesanta?', ru: 'Чем ты занимаешься? Твоя профессия интересная?', ans: ['Es esmu programmētājs. Jā, tā ir interesanta.', 'Es strādāju par programmētāju. Mana profesija ir interesanta.'] }
            ]
          }
        },
        {
          task: 'Скажи, что учишь латышский язык.',
          full: 'Скажи, что учишь латышский язык. Это короткий ответ о себе.',
          hint: 'Скажи: «Es mācos latviešu valodu» — я учу латышский язык.',
          lv: 'Pastāsti, kā un cik ilgi tu mācies latviešu valodu.',
          ruA2: 'Расскажи, как и как долго ты учишь латышский язык.',
          lines: {
            A0: [
              { lv: 'Vai tu runā latviski?', ru: 'Ты говоришь по-латышски?', ans: ['Es mācos latviešu valodu.', 'Mazliet. Es mācos latviešu valodu.'] }
            ],
            A1: [
              { lv: 'Tu jau runā latviski! Vai tu to mācies?', ru: 'Ты уже говоришь по-латышски! Ты его учишь?', ans: ['Jā, es mācos latviešu valodu.', 'Jā, es mācos latviešu valodu katru dienu.'] },
              { lv: 'Kāpēc tu mācies latviski?', ru: 'Почему ты учишь латышский?', ans: ['Es mācos latviešu valodu, jo dzīvoju Latvijā.', 'Tāpēc, ka man patīk Latvija. Es mācos latviešu valodu.'] }
            ],
            A2: [
              { lv: 'Tu runā tik labi! Cik ilgi jau mācies latviešu valodu?', ru: 'Ты так хорошо говоришь! Как долго уже учишь латышский?', ans: ['Es mācos latviešu valodu jau gadu.', 'Es mācos latviešu valodu jau vairākus mēnešus.'] },
              { lv: 'Vai tu mācies latviski vai varbūt tikai runā ar draugiem? Un cik ilgi tu to dari?', ru: 'Ты учишь латышский или, может быть, просто говоришь с друзьями? И как долго ты это делаешь?', ans: ['Es mācos latviešu valodu un arī runāju ar draugiem. Jau gadu.', 'Es mācos latviešu valodu jau vairākus mēnešus.'] }
            ]
          }
        },
        {
          task: 'Скажи, что рад знакомству, и попрощайся.',
          full: 'Скажи, что рад знакомству, и попрощайся.',
          hint: 'Скажи: «Prieks iepazīties! Uz redzēšanos!» — приятно познакомиться! До свидания!',
          lv: 'Pateicies par sarunu un atvadies.',
          ruA2: 'Поблагодари за разговор и попрощайся.',
          lines: {
            A0: [
              { lv: 'Prieks iepazīties, {userName}!', ru: 'Приятно познакомиться, {userName}!', ans: ['Prieks iepazīties! Uz redzēšanos!', 'Savstarpēji! Uz redzēšanos!'] }
            ],
            A1: [
              { lv: 'Bija jauki ar tevi parunāt, {userName}!', ru: 'Было приятно с тобой поговорить, {userName}!', ans: ['Man arī! Prieks iepazīties! Uz redzēšanos!', 'Savstarpēji! Uz redzēšanos!'] },
              { lv: 'Ceru, mēs vēl tiksimies!', ru: 'Надеюсь, мы ещё увидимся!', ans: ['Ceru gan! Uz redzēšanos!', 'Protams! Prieks iepazīties!'] }
            ],
            A2: [
              { lv: 'Bija jauki! Tikai neaizmirsti — nākamreiz runāsim tikai latviski!', ru: 'Было здорово! Только не забудь — в следующий раз будем говорить только по-латышски!', ans: ['Noteikti! Uz redzēšanos!', 'Labi, es centīšos! Prieks iepazīties!'] },
              { lv: 'Paldies par sarunu, {userName}! Varbūt vēl satiksimies.', ru: 'Спасибо за разговор, {userName}! Может, ещё встретимся.', ans: ['Ceru, ka satiksimies! Uz redzēšanos!', 'Protams! Prieks iepazīties!'] }
            ]
          }
        }
      ]
    },
    {
      id: 'daily',
      title: 'Повседневные ситуации и помощь',
      desc: 'Время, просьба повторить и аптека',
      icon: 'help',
      npc: 'Farmaceite',
      npcRole: 'фармацевт',
      place: 'Аптека',
      steps: [
        {
          task: 'Спроси, который час.',
          full: 'Спроси у фармацевта, который час. Начни с приветствия.',
          hint: 'Спроси: «Cik ir pulkstenis?» — который час.',
          lv: 'Noskaidro, cik ir pulkstenis, pat ja pulkstenis atpaliek.',
          ruA2: 'Узнай, который час, даже если часы отстают.',
          lines: {
            A0: [
              { lv: 'Labdien, {userName}! Vai varu palīdzēt?', ru: 'Здравствуйте, {userName}! Могу помочь?', ans: ['Labdien! Cik ir pulkstenis?', 'Sakiet, lūdzu, cik ir pulkstenis?'] }
            ],
            A1: [
              { lv: 'Labdien, {userName}! Ko jums vajag?', ru: 'Здравствуйте, {userName}! Что вам нужно?', ans: ['Cik ir pulkstenis?', 'Vispirms sakiet, lūdzu, cik ir pulkstenis?'] },
              { lv: 'Sveiki! Vai jūs kaut ko meklējat?', ru: 'Здравствуйте! Вы что-то ищете?', ans: ['Cik ir pulkstenis, lūdzu?', 'Vispirms — cik ir pulkstenis?'] }
            ],
            A2: [
              { lv: 'Labdien, {userName}! Ak, man telefons ir beidzies. Jūs gribējāt jautāt laiku?', ru: 'Здравствуйте, {userName}! Ах, у меня телефон разрядился. Вы хотели спросить время?', ans: ['Jā, cik ir pulkstenis?', 'Jā, lūdzu, cik ir pulkstenis?'] },
              { lv: 'Labdien! Pulkstenis pie sienas ir aizmugurē, bet tas atpaliek par piecām minūtēm. Vai jūs steidzaties?', ru: 'Здравствуйте! Часы на стене сзади, но они отстают на пять минут. Вы спешите?', ans: ['Cik ir pulkstenis? Man ir svarīgi zināt.', 'Jā, cik ir īstais laiks?'] }
            ]
          }
        },
        {
          task: 'Попроси повторить, потому что ты не расслышал(а).',
          full: 'Попроси повторить: ты не расслышал(а), что тебе сказали. Будь вежлив(а).',
          hint: 'Скажи: «Atvainojiet, vai varat atkārtot?» — извините, можете повторить?',
          lv: 'Palūdz, lai farmaceite atkārto teikto.',
          ruA2: 'Попроси фармацевта повторить сказанное.',
          lines: {
            A0: [
              { lv: 'Jūs gribējāt ko jautāt?', ru: 'Вы хотели что-то спросить?', ans: ['Atvainojiet, vai varat atkārtot?', 'Lūdzu, atkārtojiet vēlreiz.'] }
            ],
            A1: [
              { lv: 'Es teicu, ka aptieka atrodas aiz stūra. Vai jūs to dzirdējāt?', ru: 'Я сказала, что аптека за углом. Вы это услышали?', ans: ['Atvainojiet, vai varat atkārtot?', 'Nē, lūdzu, atkārtojiet!'] },
              { lv: 'Vai jūs runājat par laiku? Es teicu, ka ir pusdienlaiks.', ru: 'Вы говорите о времени? Я сказала, что полдень.', ans: ['Atvainojiet, vai varat atkārtot?', 'Piedodiet, es nedzirdēju. Atkārtojiet, lūdzu.'] }
            ],
            A2: [
              { lv: 'Es teicu: «Zāles ir otrajā plauktā, aiz sīrupiem.» Vai jūs klausījāties?', ru: 'Я сказала: «Лекарство на второй полке, за сиропами». Вы слушали?', ans: ['Atvainojiet, es nesapratu. Vai varat atkārtot lēnāk?', 'Piedodiet, vai varat atkārtot, lūdzu?'] },
              { lv: 'Es to pateicu tikai vienreiz. Vai jums vajag, lai es atkārtoju?', ru: 'Я сказала это только один раз. Вам нужно, чтобы я повторила?', ans: ['Jā, lūdzu, atkārtojiet!', 'Jā, atvainojiet, es nedzirdēju.'] }
            ]
          }
        },
        {
          task: 'Скажи, что у тебя простуда, и попроси лекарство.',
          full: 'Скажи, что у тебя простуда, и попроси подходящее лекарство.',
          hint: 'Скажи: «Man ir saaukstēšanās. Vai ir kādas zāles?» — у меня простуда. Есть ли какое-нибудь лекарство?',
          lv: 'Pastāsti, kas tev kait, un palūdz piemērotas zāles.',
          ruA2: 'Расскажи, что тебя беспокоит, и попроси подходящее лекарство.',
          lines: {
            A0: [
              { lv: 'Kas jums kait?', ru: 'Что вас беспокоит?', ans: ['Man ir saaukstēšanās. Vai ir kādas zāles?', 'Man ir saaukstēšanās. Lūdzu, dodiet zāles.'] }
            ],
            A1: [
              { lv: 'Kādi simptomi jums ir?', ru: 'Какие у вас симптомы?', ans: ['Man ir iesnas un klepus. Vai ir kādas zāles?', 'Man ir saaukstēšanās. Vai varat ieteikt zāles?'] },
              { lv: 'Vai jums ir temperatūra?', ru: 'У вас есть температура?', ans: ['Nē, tikai iesnas. Vai ir kādas zāles?', 'Man ir saaukstēšanās. Lūdzu, iesakiet kaut ko.'] }
            ],
            A2: [
              { lv: 'Zāles pret saaukstēšanos ir, bet tās izraisa miegainību. Vai varat lietot tādas?', ru: 'Лекарство от простуды есть, но оно вызывает сонливость. Можете принимать такое?', ans: ['Jā, varu. Man galvenais, lai paliek labāk.', 'Labāk tad kaut ko citu, ja iespējams.'] },
              { lv: 'Zāles pret saaukstēšanos beigušās, ir tikai pret klepu. Vai tas der?', ru: 'Лекарство от простуды закончилось, есть только от кашля. Подойдёт?', ans: ['Man ir iesnas, nevis klepus. Vai ir kaut kas cits?', 'Der arī pret klepu, lūdzu.'] }
            ]
          }
        },
        {
          task: 'Спроси, как принимать лекарство.',
          full: 'Спроси, как принимать лекарство.',
          hint: 'Спроси: «Kā lietot zāles?» — как принимать лекарство?',
          lv: 'Noskaidro, kā lietot zāles.',
          ruA2: 'Уточни, как принимать лекарство.',
          lines: {
            A0: [
              { lv: 'Lietojiet šīs zāles divas reizes dienā.', ru: 'Принимайте это лекарство два раза в день.', ans: ['Kā lietot zāles?', 'Paldies. Kā tās lietot?'] }
            ],
            A1: [
              { lv: 'Šīs zāles lietojiet divas reizes dienā pēc ēšanas. Vai sapratāt?', ru: 'Принимайте это лекарство два раза в день после еды. Поняли?', ans: ['Jā, paldies. Kā lietot zāles?', 'Jā. Vai tās lietot pēc ēšanas?'] },
              { lv: 'Vai jums jau ir bijušas šādas zāles?', ru: 'У вас уже были такие лекарства?', ans: ['Nē. Kā tās lietot?', 'Nē, pirmo reizi. Lūdzu, pasakiet, kā lietot.'] }
            ],
            A2: [
              { lv: 'Lietojiet vienu tableti no rīta, bet, ja galva sāp, varat ņemt vēl vienu. Vai tas ir skaidrs?', ru: 'Принимайте одну таблетку утром, но если болит голова, можете взять ещё одну. Это понятно?', ans: ['Jā, skaidrs. Vai var lietot kopā ar ēdienu?', 'Jā, paldies. Cik tablešu dienā?'] },
              { lv: 'Šīs zāles jālieto pēc ēšanas, nevis tukšā dūšā. Vai jums viss skaidrs?', ru: 'Это лекарство нужно принимать после еды, а не натощак. Вам всё ясно?', ans: ['Jā. Vai var lietot kopā ar kafiju?', 'Jā, paldies. Cik reizes dienā?'] }
            ]
          }
        },
        {
          task: 'Поблагодари фармацевта и попрощайся.',
          full: 'Поблагодари фармацевта и попрощайся.',
          hint: 'Скажи: «Paldies! Uz redzēšanos!» — спасибо! До свидания!',
          lv: 'Pateicies farmaceitei un atvadies.',
          ruA2: 'Поблагодари фармацевта и попрощайся.',
          lines: {
            A0: [
              { lv: 'Lūdzu, jūsu zāles.', ru: 'Пожалуйста, ваши лекарства.', ans: ['Paldies! Uz redzēšanos!', 'Liels paldies! Uz redzēšanos!'] }
            ],
            A1: [
              { lv: 'Vai jums vēl kaut ko vajag?', ru: 'Вам нужно ещё что-нибудь?', ans: ['Nē, paldies. Uz redzēšanos!', 'Nē, tas viss. Paldies!'] },
              { lv: 'Lūdzu, jūsu zāles. Vai jums ir karte?', ru: 'Пожалуйста, ваши лекарства. У вас есть карта?', ans: ['Jā, lūdzu. Paldies! Uz redzēšanos!', 'Jā, man ir karte. Paldies!'] }
            ],
            A2: [
              { lv: 'Lūdzu, jūsu zāles. Tikai atcerieties: ja pēc trim dienām nepaliek labāk, noteikti atnāciet vēlreiz.', ru: 'Пожалуйста, ваши лекарства. Только помните: если через три дня не станет лучше, обязательно приходите снова.', ans: ['Labi, paldies! Uz redzēšanos!', 'Paldies, es atcerēšos. Uz redzēšanos!'] },
              { lv: 'Lūdzu! Un atvainojiet par rindu — šodien daudz slimnieku.', ru: 'Пожалуйста! И извините за очередь — сегодня много больных.', ans: ['Nekas, paldies! Uz redzēšanos!', 'Nebija tik traki. Paldies par palīdzību!'] }
            ]
          }
        }
      ]
    }
  ];

  let missionSession = null;
  let missionLevelChoice = null;

  function missionLevelMeta(level) {
    return MISSION_LEVEL_META[normalizeLevel(level)] || MISSION_LEVEL_META.A0;
  }

  function missionById(id) {
    const key = String(id || '');
    for (let i = 0; i < LIFE_MISSIONS.length; i++) {
      if (LIFE_MISSIONS[i].id === key) return LIFE_MISSIONS[i];
    }
    return null;
  }

  function normalizeUserName(value) {
    const cleaned = String(value == null ? '' : value)
      .replace(/\s+/g, ' ')
      .replace(/^[\s"'«»„“”]+|[\s"'«»„“”]+$/g, '')
      .replace(/[.,!?;:]+$/g, '')
      .trim();
    if (!cleaned) return '';
    const plain = stripDiacritics(cleaned.toLowerCase());
    if (!/^[a-z][a-z' -]{1,39}$/.test(plain)) return '';
    if (cleaned.split(' ').length > 3) return '';
    return cleaned.slice(0, 40);
  }

  function missionExtractUserName(raw) {
    const cleaned = String(raw == null ? '' : raw)
      .replace(/\s+/g, ' ')
      .replace(/[.!?;:]+$/g, '')
      .trim();
    const match = cleaned.match(/^(?:mani sauc|mans vārds ir|mans vards ir|es esmu)\s+(.+)$/i);
    if (!match) return '';
    return normalizeUserName(match[1]);
  }

  // Подставляет сохранённое имя в реплики собеседника. Если имя не задано,
  // аккуратно убирает обращение вместе с запятой, не ломая пунктуацию.
  function missionPersonalize(text) {
    const raw = String(text == null ? '' : text);
    if (raw.indexOf('{userName}') === -1) return raw;
    const name = normalizeUserName(state.userName);
    if (!name) {
      return raw
        .replace(/\s*,\s*\{userName\}/g, '')
        .replace(/\{userName\}\s*,\s*/g, '')
        .replace(/\s*\{userName\}/g, '')
        .replace(/\s+([,.!?;:])/g, '$1')
        .replace(/\s{2,}/g, ' ')
        .trim();
    }
    return raw.replace(/\{userName\}/g, name);
  }

  function missionResolvedLevel() {
    const auto = computeRealLevel().level;
    const manual = LEVELS.indexOf(missionLevelChoice) !== -1 ? missionLevelChoice : null;
    return { auto: auto, manual: manual, level: manual || auto };
  }

  function missionPickLine(step, level) {
    const list = step && step.lines && Array.isArray(step.lines[level]) && step.lines[level].length
      ? step.lines[level]
      : (step && step.lines && step.lines.A0) || [];
    if (!list.length) return null;
    return list[Math.floor(Math.random() * list.length)];
  }

  function missionCurrentLine() {
    if (!missionSession) return null;
    return missionSession.lines[missionSession.stepIndex] || null;
  }

  function missionCheckAnswer(raw, line) {
    const miss = { correct: false, exact: false, synonym: false, variant: false, typo: false, approx: false };
    if (!line) return Object.assign({}, miss, { expected: '' });
    if (line.name) {
      const extracted = missionExtractUserName(raw);
      const ok = !!extracted;
      return Object.assign({}, miss, {
        correct: ok,
        variant: ok,
        expected: 'Mani sauc ...',
        userName: extracted
      });
    }
    const answers = Array.isArray(line.ans) ? line.ans : [];
    let first = null;
    let close = null;
    for (let i = 0; i < answers.length; i++) {
      const result = checkTyped(raw, answers[i]);
      if (result.correct) return Object.assign({}, result, { expected: answers[i] });
      if (result.close && !close) close = result;
      if (!first) first = result;
    }
    return Object.assign({}, close || first || miss, { expected: answers[0] || '' });
  }

  function missionSpeakCurrent(rateOverride) {
    if (!missionSession) return;
    const line = missionCurrentLine();
    if (!line) return;
    const rate = rateOverride != null ? rateOverride : missionLevelMeta(missionSession.level).rate;
    speak(missionPersonalize(line.lv), rate);
  }

  function startMission(missionId) {
    const mission = missionById(missionId);
    if (!mission) {
      toast('Миссия не найдена');
      return;
    }
    const resolved = missionResolvedLevel();
    const lines = mission.steps.map(function (step) { return missionPickLine(step, resolved.level); });
    if (lines.some(function (line) { return !line; })) {
      toast('Не удалось собрать миссию — попробуй ещё раз');
      return;
    }
    missionSession = {
      missionId: mission.id,
      level: resolved.level,
      autoLevel: resolved.auto,
      lines: lines,
      stepIndex: 0,
      stage: 'listen',
      typed: '',
      helpShown: false,
      helpUsedCurrent: false,
      helpCount: 0,
      mistakes: 0,
      wrongFlash: '',
      closeFlash: '',
      history: []
    };
    renderMissionSession();
    missionSpeakCurrent();
  }

  function viewMissionsHub() {
    const info = computeRealLevel();
    const resolved = missionResolvedLevel();
    const meta = missionLevelMeta(resolved.level);
    const manual = !!resolved.manual;
    const switches = [
      { key: 'auto', title: 'Авто · ' + info.level, small: 'по реальному уровню', active: !manual }
    ].concat(LEVELS.map(function (level) {
      const item = missionLevelMeta(level);
      return { key: level, title: level, small: item.label + ' · ' + item.rateLabel, active: manual && resolved.level === level };
    })).map(function (item) {
      return '<button class="mission-level-btn' + (item.active ? ' active' : '') + '" type="button" data-mission-level="' + item.key + '" aria-pressed="' + (item.active ? 'true' : 'false') + '">' +
        '<b>' + esc(item.title) + '</b><small>' + esc(item.small) + '</small>' +
      '</button>';
    }).join('');

    const cards = LIFE_MISSIONS.map(function (mission, index) {
      const steps = mission.steps.length;
      return '<button class="mission-card" type="button" data-start-mission="' + esc(mission.id) + '">' +
        '<span class="mission-card-icon" aria-hidden="true">' + uiIcon(mission.icon) + '</span>' +
        '<span class="mission-card-body">' +
          '<span class="mission-card-kicker">Миссия ' + pad(index + 1) + ' · ' + steps + ' ' + pluralRu(steps, ['шаг', 'шага', 'шагов']) + '</span>' +
          '<span class="mission-card-title">' + esc(mission.title) + '</span>' +
          '<span class="mission-card-desc">' + esc(mission.desc) + '</span>' +
          '<span class="mission-card-meta">' +
            '<span class="level-pill level-pill-' + resolved.level.toLowerCase() + '">' + esc(resolved.level) + '</span>' +
            '<span>темп ' + esc(meta.rateLabel) + '</span>' +
            '<span>' + esc(mission.place) + '</span>' +
          '</span>' +
        '</span>' +
        '<span class="mission-card-go" aria-hidden="true">' + uiIcon('arrowRight') + '</span>' +
      '</button>';
    }).join('');

    const totalSteps = LIFE_MISSIONS.reduce(function (sum, mission) { return sum + mission.steps.length; }, 0);
    return '<section class="mission-run mission-hub">' +
      '<section class="mission-hub-hero">' +
        '<div class="mission-hub-copy">' +
          '<div class="card-kicker">Адаптивные аудио-миссии</div>' +
          '<h1>Аудио-миссии</h1>' +
          '<p class="page-sub">Шесть жизненных сценариев: слушай собеседника, отвечай по-латышски и открывай текст только после ответа. Реплики и задания подстраиваются под твой уровень.</p>' +
          '<div class="mission-hub-level-line">' +
            '<span class="mission-level-dot" aria-hidden="true"></span>' +
            '<span>' + (manual ? 'Сложность выбрана вручную: ' : 'Адаптировано под твой уровень: ') + '<b>' + esc(resolved.level) + '</b></span>' +
            '<span class="mission-hub-level-meta">' + esc(meta.label) + ' · ' + esc(meta.rateLabel) + '</span>' +
          '</div>' +
        '</div>' +
        '<span class="mission-hub-icon" aria-hidden="true">' + uiIcon('headphones') + '</span>' +
      '</section>' +
      '<section class="card mission-level-card">' +
        '<div class="mission-level-head">' +
          '<div><div class="card-kicker">Сложность</div><h2>Подстройка под тебя</h2></div>' +
          '<span class="mission-level-mode">' + (manual ? 'Ручной выбор' : 'Авто') + '</span>' +
        '</div>' +
        '<div class="mission-level-switch" role="group" aria-label="Сложность миссий">' + switches + '</div>' +
        '<p class="mission-level-desc">' + esc(meta.desc) + '</p>' +
        '<p class="mission-level-note">Твой реальный уровень: <b>' + esc(info.level) + '</b>. Ручной выбор действует только в этом тренажёре и не меняет прогресс.</p>' +
      '</section>' +
      '<section class="card mission-level-card">' +
        '<div class="mission-level-head">' +
          '<div><div class="card-kicker">Профиль</div><h2>Твоё имя на латышском</h2></div>' +
          '<span class="mission-level-mode">' + (state.userName ? esc(state.userName) : 'не задано') + '</span>' +
        '</div>' +
        '<form class="type-form" id="missionNameForm" autocomplete="off">' +
          '<input class="type-input" id="missionUserName" type="text" lang="lv" maxlength="40" placeholder="например: Vlads" spellcheck="false" autocapitalize="off" autocomplete="off" value="' + esc(state.userName || '') + '" aria-label="Твоё имя на латышском">' +
          '<div class="type-actions">' +
            '<button class="btn btn-secondary btn-small" type="submit">Сохранить имя</button>' +
          '</div>' +
        '</form>' +
        '<p class="mission-level-note">Имя подставляется в реплики собеседника. Если поле пустое, обращения просто не будет.</p>' +
      '</section>' +
      '<div class="section-head mission-section-head">' +
        '<h2>Выбери миссию</h2>' +
        '<span class="muted small">' + LIFE_MISSIONS.length + ' сценариев · ' + totalSteps + ' ' + pluralRu(totalSteps, ['шаг', 'шага', 'шагов']) + '</span>' +
      '</div>' +
      '<div class="mission-grid">' + cards + '</div>' +
      '<p class="mission-hub-foot">Собеседник говорит автоматически. Повтори реплику или включи 0.75x, если нужно. «Подсказка» открывает готовую конструкцию, «Показать текст» — всю реплику; и то и другое засчитывается как подсказка.</p>' +
    '</section>';
  }

  function bindMissionHubEvents() {
    const nameForm = document.getElementById('missionNameForm');
    if (nameForm) {
      nameForm.addEventListener('submit', function (ev) {
        ev.preventDefault();
        const field = document.getElementById('missionUserName');
        const raw = field ? field.value : '';
        const cleaned = normalizeUserName(raw);
        if (raw.trim() && !cleaned) {
          toast('Имя должно состоять из букв: можно использовать пробел или дефис');
          if (field) field.focus();
          return;
        }
        const changed = (state.userName || '') !== cleaned;
        state.userName = cleaned;
        if (changed) saveState();
        toast(cleaned ? 'Имя сохранено: ' + cleaned : 'Имя очищено');
        renderMissionsHome();
      });
      const nameField = document.getElementById('missionUserName');
      if (nameField) {
        nameField.addEventListener('change', function () {
          if (nameField.value.trim() && !normalizeUserName(nameField.value)) return;
          const cleaned = normalizeUserName(nameField.value);
          if ((state.userName || '') !== cleaned) {
            state.userName = cleaned;
            saveState();
          }
        });
      }
    }
    document.querySelectorAll('[data-mission-level]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const value = btn.getAttribute('data-mission-level') || 'auto';
        missionLevelChoice = value === 'auto' ? null : normalizeLevel(value);
        renderMissionsHome();
      });
    });
    document.querySelectorAll('[data-start-mission]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        startMission(btn.getAttribute('data-start-mission') || '');
      });
    });
  }

  function renderMissionsHome() {
    const app = document.getElementById('app');
    if (!app) return;
    hideWordInfo();
    missionSession = null;
    app.innerHTML = viewMissionsHub();
    bindMissionHubEvents();
  }

  function missionHistoryHtml(session, mission, meta) {
    return session.history.map(function (item) {
      const helped = item.helped ? '<span class="mission-helped-chip">с подсказкой</span>' : '';
      const npcLv = missionPersonalize(item.lv);
      const npcRu = missionPersonalize(item.ru);
      return '<div class="mission-msg npc">' +
          '<span class="mission-avatar" aria-hidden="true">' + uiIcon(mission.icon) + '</span>' +
          '<div class="mission-bubble">' +
            '<div class="mission-bubble-role">' + esc(mission.npc) + helped + '</div>' +
            '<div class="mission-bubble-lv">' + lvPhraseHtml(npcLv) + '</div>' +
            '<div class="mission-bubble-ru">' + esc(npcRu) + '</div>' +
            '<button class="speak-btn mission-bubble-speak" type="button" data-speak="' + esc(npcLv) + '" data-rate="' + meta.rate + '" aria-label="Прослушать реплику">' + uiIcon('volume') + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="mission-msg user">' +
          '<span class="mission-avatar mission-avatar-user" aria-hidden="true">' + uiIcon('user') + '</span>' +
          '<div class="mission-bubble">' +
            '<div class="mission-bubble-role">Ты</div>' +
            '<div class="mission-bubble-lv">' + lvPhraseHtml(item.answer) + '</div>' +
          '</div>' +
        '</div>';
    }).join('');
  }

  function missionAudioHtml(session, mission, line) {
    const wave = '<span class="mission-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>';
    const npcLv = missionPersonalize(line.lv);
    const npcRu = missionPersonalize(line.ru);
    const revealed = session.helpShown
      ? '<div class="mission-audio-text">' +
          '<div class="mission-bubble-lv">' + lvPhraseHtml(npcLv) + '</div>' +
          '<div class="mission-bubble-ru">' + esc(npcRu) + '</div>' +
        '</div>'
      : '';
    return '<div class="mission-msg npc">' +
      '<span class="mission-avatar" aria-hidden="true">' + uiIcon(mission.icon) + '</span>' +
      '<div class="mission-audio">' +
        '<div class="mission-audio-top">' + wave +
          '<div class="mission-audio-copy">' +
            '<b>' + (session.helpShown ? 'Текст реплики открыт' : 'Реплика собеседника') + '</b>' +
            '<span>' + (session.helpShown ? 'Подсказка засчитана. Ответ всё ещё за тобой.' : 'Текст скрыт — сначала послушай') + '</span>' +
          '</div>' +
        '</div>' +
        revealed +
        '<div class="mission-audio-controls">' +
          '<button class="btn btn-secondary btn-small mission-audio-btn" id="missionRepeatBtn" type="button">' + uiIcon('volume') + 'Повторить</button>' +
          '<button class="btn btn-ghost btn-small mission-audio-btn" id="missionSlowBtn" type="button">Медленнее 0.75x</button>' +
          '<button class="btn btn-ghost btn-small mission-audio-btn" id="missionShowTextBtn" type="button" aria-expanded="' + (session.helpShown ? 'true' : 'false') + '">' + uiIcon('eye') + (session.helpShown ? 'Скрыть текст' : 'Показать текст') + '</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function missionTaskHtml(session, step) {
    const level = session.level;
    let taskBlock;
    if (level === 'A0') {
      taskBlock = '<div class="mission-task-label">Подробная задача · A0</div>' +
        '<p class="mission-task-text mission-task-text-a0">' + esc(step.full) + '</p>';
    } else if (level === 'A1') {
      taskBlock = '<div class="mission-task-label">Задание · A1</div>' +
        '<p class="mission-task-text">' + esc(step.task) + '</p>';
    } else {
      taskBlock = '<div class="mission-task-label">Uzdevums · A2</div>' +
        '<p class="mission-task-text mission-task-text-lv">' + esc(step.lv) + '</p>' +
        '<details class="mission-safety">' +
          '<summary>' + uiIcon('shield') + '<span>Перевод задания · страховка</span></summary>' +
          '<p>' + esc(step.ruA2) + '</p>' +
        '</details>';
    }
    const hintBlock = step.hint
      ? '<details class="mission-safety mission-hint-details" id="missionHintDetails">' +
          '<summary>' + uiIcon('hint') + '<span>Подсказка</span></summary>' +
          '<p>' + esc(step.hint) + '</p>' +
        '</details>'
      : '';
    const error = session.wrongFlash
      ? '<p class="mission-error" id="missionError" role="alert">' + esc(session.wrongFlash) + '</p>'
      : '';
    const closeNotice = session.closeFlash ? closeTypoNoticeHtml(session.closeFlash) : '';
    const placeholder = level === 'A2' ? 'Raksti atbildi latviski…' : 'Напиши ответ по-латышски…';
    return '<section class="card mission-task-card">' +
      '<div class="mission-task-head">' +
        '<div class="card-kicker">Твой ход</div>' +
        '<span class="level-pill level-pill-' + level.toLowerCase() + '">' + level + '</span>' +
      '</div>' +
      taskBlock +
      hintBlock +
      closeNotice +
      error +
      '<form class="mission-answer-form" id="missionForm" autocomplete="off">' +
        '<label class="mission-input-label" for="missionInput">Твой ответ</label>' +
        '<input class="type-input mission-input" id="missionInput" type="text" lang="lv" placeholder="' + placeholder + '" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" enterkeyhint="send" value="' + esc(session.typed) + '">' +
        '<div class="mission-keyboard-head">' +
          '<span>Латышская клавиатура · 33 буквы</span>' +
          '<span>Диакритика и синонимы проверяются автоматически</span>' +
        '</div>' +
        '<div class="letters" aria-label="Латышская клавиатура из 33 букв">' + letterButtonsHtml('missionInput', false) + '</div>' +
        '<div class="type-actions mission-form-actions">' +
          '<button class="btn btn-primary" id="missionCheckBtn" type="submit">Проверить ответ</button>' +
          '<button class="btn btn-ghost btn-small" id="missionClearBtn" type="button">Очистить</button>' +
        '</div>' +
      '</form>' +
    '</section>';
  }

  function viewMissionSession(mission, session) {
    const meta = missionLevelMeta(session.level);
    const line = session.lines[session.stepIndex] || null;
    const total = mission.steps.length;
    const doneCount = session.stage === 'done' ? session.stepIndex + 1 : session.stepIndex;
    const pct = Math.max(0, Math.min(100, Math.round((doneCount / total) * 100)));
    const currentHtml = session.stage === 'listen' && line
      ? missionAudioHtml(session, mission, line)
      : '';
    let afterHtml = '';
    if (session.stage === 'listen' && line) {
      afterHtml = missionTaskHtml(session, mission.steps[session.stepIndex]);
    } else if (session.stage === 'done') {
      const isLast = session.stepIndex >= total - 1;
      afterHtml = '<section class="card mission-task-card mission-reveal-card">' +
        '<div class="mission-success-line">' +
          '<span class="mission-success-icon" aria-hidden="true">' + uiIcon('check') + '</span>' +
          '<div><b>Реплика расшифрована</b><span>Нажимай на латышские слова в реплике — покажем перевод и произношение.</span></div>' +
        '</div>' +
        '<button class="btn btn-primary btn-big mission-next-btn" id="missionNextBtn" type="button">' +
          (isLast ? 'Завершить миссию' : 'Следующая реплика') + ' ' + uiIcon('arrowRight') +
        '</button>' +
      '</section>';
    }
    return '<section class="mission-run">' +
      '<div class="mission-run-top">' +
        '<button class="mission-back" id="missionBackBtn" type="button">← Все миссии</button>' +
        '<span class="mission-level-chip"><span class="mission-level-dot" aria-hidden="true"></span>' + esc(session.level) + ' · ' + esc(meta.label) + ' · ' + esc(meta.rateLabel) + '</span>' +
      '</div>' +
      '<div class="mission-run-head">' +
        '<span class="mission-run-icon" aria-hidden="true">' + uiIcon(mission.icon) + '</span>' +
        '<div>' +
          '<div class="card-kicker">' + esc(mission.place) + '</div>' +
          '<h1>' + esc(mission.title) + '</h1>' +
          '<p class="page-sub">' + esc(mission.desc) + '</p>' +
        '</div>' +
      '</div>' +
      '<div class="mission-run-progress">' +
        '<div class="bar"><span class="bar-fill" style="width:' + pct + '%"></span></div>' +
        '<span>Шаг ' + (session.stepIndex + 1) + ' из ' + total + '</span>' +
      '</div>' +
      '<div class="mission-run-meta">' +
        '<span class="mission-mini-chip" id="missionHelpCount">' + uiIcon('hint') + 'Подсказки: ' + session.helpCount + '</span>' +
        '<span class="mission-mini-chip">' + uiIcon('target') + 'Ошибки: ' + session.mistakes + '</span>' +
      '</div>' +
      '<section class="card mission-thread-card">' +
        '<div class="mission-thread">' + missionHistoryHtml(session, mission, meta) + currentHtml + '</div>' +
      '</section>' +
      afterHtml +
    '</section>';
  }

  function viewMissionComplete(mission, session) {
    const meta = missionLevelMeta(session.level);
    const total = session.history.length;
    const helped = session.history.filter(function (item) { return !!item.helped; }).length;
    const clean = Math.max(0, total - helped);
    return '<section class="mission-run">' +
      '<section class="card mission-complete">' +
        '<span class="mission-complete-icon" aria-hidden="true">' + uiIcon('check') + '</span>' +
        '<div class="card-kicker">' + esc(mission.title) + '</div>' +
        '<h1>Миссия пройдена!</h1>' +
        '<p class="page-sub">Ты провёл(а) диалог с ' + esc(mission.npc) + ' целиком: слушал(а), отвечал(а) и разбирал(а) реплики.</p>' +
        '<div class="mission-complete-level"><span class="level-pill level-pill-' + session.level.toLowerCase() + '">' + esc(session.level) + '</span> ' + esc(meta.label) + ' · темп ' + esc(meta.rateLabel) + '</div>' +
        '<div class="done-stats mission-complete-stats">' +
          '<div><b>' + total + '</b><span>реплик</span></div>' +
          '<div><b>' + clean + '</b><span>без подсказок</span></div>' +
          '<div><b>' + session.mistakes + '</b><span>' + pluralRu(session.mistakes, ['ошибка', 'ошибки', 'ошибок']) + '</span></div>' +
        '</div>' +
        '<div class="trainee-result-actions">' +
          '<button class="btn btn-primary" id="missionRetryBtn" type="button">Пройти ещё раз</button>' +
          '<button class="btn btn-secondary" id="missionAnotherBtn" type="button">Другая миссия</button>' +
          '<a class="btn btn-ghost" href="#/home">На главную</a>' +
        '</div>' +
      '</section>' +
    '</section>';
  }

  function renderMissionSession() {
    const app = document.getElementById('app');
    if (!app) return;
    const session = missionSession;
    if (!session) {
      renderMissionsHome();
      return;
    }
    const mission = missionById(session.missionId);
    if (!mission) {
      renderMissionsHome();
      return;
    }
    hideWordInfo();
    app.innerHTML = session.stage === 'complete' ? viewMissionComplete(mission, session) : viewMissionSession(mission, session);
    bindMissionSessionEvents();
  }

  function syncMissionTyped() {
    if (!missionSession) return;
    const input = document.getElementById('missionInput');
    if (input) missionSession.typed = input.value;
  }

  function clearMissionFlash() {
    if (!missionSession || !missionSession.wrongFlash) return;
    missionSession.wrongFlash = '';
    const error = document.getElementById('missionError');
    if (error) error.remove();
  }

  function submitMissionAnswer() {
    const session = missionSession;
    if (!session || session.stage !== 'listen') return;
    const input = document.getElementById('missionInput');
    const raw = input ? input.value : (session.typed || '');
    const line = session.lines[session.stepIndex];
    if (!line) return;
    if (!String(raw).trim()) {
      session.typed = raw;
      session.wrongFlash = 'Напиши ответ по-латышски — хотя бы одно слово.';
      renderMissionSession();
      return;
    }
    const result = missionCheckAnswer(raw, line);
    if (result.close) {
      session.typed = raw;
      session.closeFlash = 'Проверь написание и попробуй ещё раз.';
      session.wrongFlash = '';
      renderMissionSession();
      return;
    }
    session.closeFlash = '';
    if (!result.correct) {
      session.mistakes += 1;
      session.typed = raw;
      session.wrongFlash = 'Пока не то. Послушай ещё раз или открой текст — подсказка засчитается.';
      playSfx('wrong');
      renderMissionSession();
      return;
    }
    if (line.name && result.userName) {
      const savedName = normalizeUserName(result.userName);
      if (savedName && state.userName !== savedName) {
        state.userName = savedName;
        saveState();
        toast('Имя сохранено: ' + savedName);
      }
    }
    session.history.push({
      lv: line.lv,
      ru: line.ru,
      answer: String(raw).trim(),
      helped: !!session.helpUsedCurrent
    });
    session.stage = 'done';
    session.typed = '';
    session.helpShown = false;
    session.wrongFlash = '';
    playSfx('correct');
    renderMissionSession();
  }

  function advanceMission() {
    const session = missionSession;
    if (!session || session.stage !== 'done') return;
    const mission = missionById(session.missionId);
    if (!mission) return;
    if (session.stepIndex >= mission.steps.length - 1) {
      session.stage = 'complete';
      playSfx('fanfare');
      celebrate();
      renderMissionSession();
      window.scrollTo(0, 0);
      return;
    }
    session.stepIndex += 1;
    session.stage = 'listen';
    session.typed = '';
    session.helpShown = false;
    session.helpUsedCurrent = false;
    session.wrongFlash = '';
    renderMissionSession();
    window.scrollTo(0, 0);
    missionSpeakCurrent();
  }

  function bindMissionSessionEvents() {
    const session = missionSession;
    if (!session) return;

    const backBtn = document.getElementById('missionBackBtn');
    if (backBtn) {
      backBtn.addEventListener('click', function () {
        renderMissionsHome();
        window.scrollTo(0, 0);
      });
    }

    const repeatBtn = document.getElementById('missionRepeatBtn');
    if (repeatBtn) repeatBtn.addEventListener('click', function () { missionSpeakCurrent(); });
    const slowBtn = document.getElementById('missionSlowBtn');
    if (slowBtn) slowBtn.addEventListener('click', function () { missionSpeakCurrent(0.75); });

    const showTextBtn = document.getElementById('missionShowTextBtn');
    if (showTextBtn) {
      showTextBtn.addEventListener('click', function () {
        syncMissionTyped();
        if (!session.helpShown) {
          session.helpShown = true;
          if (!session.helpUsedCurrent) {
            session.helpUsedCurrent = true;
            session.helpCount += 1;
          }
        } else {
          session.helpShown = false;
        }
        renderMissionSession();
      });
    }
    const hintDetails = document.getElementById('missionHintDetails');
    if (hintDetails) {
      hintDetails.addEventListener('toggle', function () {
        if (!hintDetails.open || session.helpUsedCurrent) return;
        session.helpUsedCurrent = true;
        session.helpCount += 1;
        const countEl = document.getElementById('missionHelpCount');
        if (countEl) countEl.innerHTML = uiIcon('hint') + 'Подсказки: ' + session.helpCount;
      });
    }

    const form = document.getElementById('missionForm');
    if (form) {
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        submitMissionAnswer();
      });
    }
    const input = document.getElementById('missionInput');
    if (input) {
      input.addEventListener('input', function () {
        session.typed = input.value;
        clearMissionFlash();
      });
    }
    document.querySelectorAll('#missionForm .letter-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        activateLetterButton(btn, 'missionInput');
        syncMissionTyped();
        clearMissionFlash();
      });
    });
    const clearBtn = document.getElementById('missionClearBtn');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        const field = document.getElementById('missionInput');
        if (!field) return;
        field.value = '';
        session.typed = '';
        clearMissionFlash();
        field.focus();
      });
    }

    const nextBtn = document.getElementById('missionNextBtn');
    if (nextBtn) nextBtn.addEventListener('click', advanceMission);

    const retryBtn = document.getElementById('missionRetryBtn');
    if (retryBtn) {
      retryBtn.addEventListener('click', function () {
        startMission(session.missionId);
        window.scrollTo(0, 0);
      });
    }
    const anotherBtn = document.getElementById('missionAnotherBtn');
    if (anotherBtn) {
      anotherBtn.addEventListener('click', function () {
        renderMissionsHome();
        window.scrollTo(0, 0);
      });
    }
  }

  /* ---------- ИИ-Собеседник: свободный диалог ---------- */

  const AI_PROVIDERS = {
    groq: {
      id: 'groq',
      title: 'Groq Free API',
      model: 'llama-3.3-70b-versatile',
      endpoint: 'https://api.groq.com/openai/v1/chat/completions',
      site: 'https://groq.com'
    },
    github: {
      id: 'github',
      title: 'GitHub Models',
      model: 'gpt-4o-mini',
      endpoint: 'https://models.github.ai/inference/chat/completions',
      fallbackEndpoint: 'https://models.inference.ai.azure.com/chat/completions',
      site: 'https://azure.com'
    }
  };

  const AI_TOPICS = [
    { id: 'free', title: 'Свободный разговор', desc: 'О чём угодно: день, планы, увлечения, город', icon: 'phrasebook', role: 'Собеседник', scenario: 'Свободный разговор на любые бытовые темы. Поддерживай беседу, задавай вопросы о дне, планах, интересах и городе.' },
    { id: 'grandma', title: 'Разговор с бабушкой', desc: 'Приветствие, здоровье, погода, дела и планы', icon: 'heart', role: 'Бабушка', scenario: 'Ты — латышская бабушка ученика. Веди тёплый семейный разговор: здоровье, погода, дела, планы и небольшие бытовые просьбы.' },
    { id: 'cafe', title: 'В рижском кафе', desc: 'Заказ, уточнения, оплата', icon: 'coffee', role: 'Официант', scenario: 'Ты — официант в рижском кафе. Помоги ученику сделать заказ, уточнить детали и оплатить.' },
    { id: 'shop', title: 'Магазин и покупки', desc: 'Наличие, цена, размер, пакет и оплата', icon: 'cart', role: 'Продавец', scenario: 'Ты — продавец в магазине. Помоги ученику с наличием товара, ценой, размером, пакетом и оплатой.' },
    { id: 'station', title: 'На улице и вокзале', desc: 'Маршрут, остановка и покупка билета', icon: 'bus', role: 'Прохожий', scenario: 'Ты — прохожий или работник вокзала. Помоги ученику с маршрутом, остановкой и покупкой билета.' }
  ];

  const AI_LEVEL_LABELS = { A0: 'Базовый', A1: 'Уверенный', A2: 'Продвинутый' };
  const AI_SPEECH_RATES = { A0: 0.85, A1: 1.0, A2: 1.05 };
  const AI_LEVEL_GUIDE = {
    A0: 'Уровень A0: говори очень коротко и просто, 1–2 коротких предложения, самые частые слова и простые формы. Задавай один простой вопрос.',
    A1: 'Уровень A1: говори простыми связными предложениями, 1–3 предложения, обычная бытовая лексика, короткие уточнения. Задавай один вопрос.',
    A2: 'Уровень A2: говори естественно и разговорно, 1–3 предложения, допустимы небольшие бытовые детали и разговорные обороты, но без канцеляризмов. Задавай один вопрос.'
  };

  let aiChatSession = null;
  let aiTopicChoice = 'free';
  let aiHomeError = '';

  function normalizeAiProvider(value) {
    return String(value == null ? '' : value).trim().toLowerCase() === 'github' ? 'github' : 'groq';
  }

  function sanitizeAiKey(value) {
    return String(value == null ? '' : value).replace(/\s+/g, '').slice(0, 500);
  }

  function aiProviderConfig(value) {
    return AI_PROVIDERS[normalizeAiProvider(value)] || AI_PROVIDERS.groq;
  }

  function aiTopicById(id) {
    const key = String(id || '');
    for (let i = 0; i < AI_TOPICS.length; i++) {
      if (AI_TOPICS[i].id === key) return AI_TOPICS[i];
    }
    return null;
  }

  function aiProviderOptionsHtml(selected) {
    const current = normalizeAiProvider(selected);
    return ['groq', 'github'].map(function (id) {
      const provider = AI_PROVIDERS[id];
      return '<option value="' + id + '"' + (id === current ? ' selected' : '') + '>' + esc(provider.title) + ' · ' + esc(provider.model) + '</option>';
    }).join('');
  }

  function aiLevelSpeechRate(level) {
    return AI_SPEECH_RATES[normalizeLevel(level)] || 1.0;
  }

  function aiProviderLinkHtml(provider) {
    return '<a class="link" id="aiProviderLink" href="' + esc(provider.site) + '" target="_blank" rel="noopener noreferrer">' + esc(provider.title) + ' →</a>';
  }

  function updateAiKeyBadge() {
    const badge = document.getElementById('aiStartKeyBadge');
    if (!badge) return;
    const hasKey = !!sanitizeAiKey(state.settings && state.settings.aiApiKey);
    badge.className = 'ai-key-badge' + (hasKey ? ' is-set' : '');
    badge.textContent = hasKey ? 'ключ сохранён' : 'ключ не задан';
  }

  function updateAiProviderLink() {
    const link = document.getElementById('aiProviderLink');
    if (!link) return;
    const provider = aiProviderConfig(state.settings && state.settings.aiProvider);
    link.href = provider.site;
    link.textContent = provider.title + ' →';
  }

  function syncAiSettingsInputs() {
    const provider = normalizeAiProvider(state.settings && state.settings.aiProvider);
    const key = sanitizeAiKey(state.settings && state.settings.aiApiKey);
    ['aiProviderSelect', 'aiStartProvider'].forEach(function (id) {
      const el = document.getElementById(id);
      if (el) el.value = provider;
    });
    ['aiApiKeyInput', 'aiStartKey'].forEach(function (id) {
      const el = document.getElementById(id);
      if (el && el.value !== key) el.value = key;
    });
    updateAiKeyBadge();
    updateAiProviderLink();
  }

  function saveAiSettings(providerValue, keyValue, showToast) {
    const provider = normalizeAiProvider(providerValue);
    const key = sanitizeAiKey(keyValue);
    const changed = state.settings.aiProvider !== provider || state.settings.aiApiKey !== key;
    state.settings.aiProvider = provider;
    state.settings.aiApiKey = key;
    if (changed || showToast) saveState();
    syncAiSettingsInputs();
    if (showToast) toast(key ? 'Настройки ИИ сохранены. Ключ — в этом браузере и Telegram CloudStorage' : 'Настройки ИИ сохранены. Ключ не задан');
  }

  function saveAiSettingsFromPanel(showToast) {
    const providerEl = document.getElementById('aiProviderSelect');
    const keyEl = document.getElementById('aiApiKeyInput');
    if (!providerEl && !keyEl) return;
    saveAiSettings(
      providerEl ? providerEl.value : state.settings.aiProvider,
      keyEl ? keyEl.value : state.settings.aiApiKey,
      showToast
    );
  }

  function saveAiSettingsFromStart(showToast) {
    const providerEl = document.getElementById('aiStartProvider');
    const keyEl = document.getElementById('aiStartKey');
    if (!providerEl && !keyEl) return;
    saveAiSettings(
      providerEl ? providerEl.value : state.settings.aiProvider,
      keyEl ? keyEl.value : state.settings.aiApiKey,
      showToast
    );
  }

  function bindAiSettingsControls() {
    const provider = document.getElementById('aiProviderSelect');
    const keyInput = document.getElementById('aiApiKeyInput');
    const save = document.getElementById('aiSettingsSave');
    if (provider) provider.addEventListener('change', function () { saveAiSettingsFromPanel(false); });
    if (keyInput) keyInput.addEventListener('change', function () { saveAiSettingsFromPanel(false); });
    if (save) save.addEventListener('click', function () { saveAiSettingsFromPanel(true); });
    syncAiSettingsInputs();
  }

  function aiChatSystemPrompt(topic, level, userName) {
    const lv = normalizeLevel(level);
    const guide = AI_LEVEL_GUIDE[lv] || AI_LEVEL_GUIDE.A0;
    const nameLine = userName
      ? 'Имя ученика: ' + userName + '. Иногда обращайся к нему по имени, если это звучит естественно.'
      : 'Имя ученика не указано. Обращайся нейтрально.';
    return 'Ты — дружелюбный носитель латышского языка и ведёшь живой разговор с учеником. ' +
      'Тема: «' + topic.title + '». ' + topic.scenario + '\n' +
      'Уровень ученика: ' + lv + '. ' + guide + '\n' + nameLine + '\n' +
      'Правила: отвечай естественно на латышском, коротко — 1–3 предложения, без сложных канцеляризмов; ' +
      'подстраивай лексику и грамматику под уровень; в конце уместно задай один вопрос, чтобы разговор продолжался. ' +
      'Не переключайся на русский, если ученик сам не попросил. Если ученик пишет по-русски, всё равно ответь по-латышски и мягко помоги сказать это по-латышски. ' +
      'Не устраивай подробных исправлений в середине диалога — разбор будет в конце.\n' +
      'Формат ответа: строго один JSON-объект без markdown и без ```: {"lv":"твоя реплика на латышском","ru":"точный перевод на русский"}.';
  }

  function aiAnalysisSystemPrompt(session) {
    const name = session.userName ? ' Имя ученика: ' + session.userName + '.' : '';
    return 'Ты — опытный преподаватель латышского языка. Разбери диалог ученика уровня ' + session.level + '.' + name +
      ' Пиши по-русски. Оценивай только реплики ученика. Верни строго один JSON-объект без markdown и без ``` со структурой: ' +
      '{"summary":"1–2 предложения общего вывода",' +
      '"errors":[{"wrong":"реплика ученика с ошибкой","right":"исправленный вариант","explanation":"почему и что за ошибка"}],' +
      '"natural":[{"original":"фраза ученика","better":"как сказал бы носитель"}],' +
      '"words":[{"lv":"слово или фраза на латышском","ru":"перевод на русский"}]}. ' +
      'В errors перечисли ВСЕ ошибки ученика: падежи, окончания, долготу гласных ā, ē, ī, ū, порядок слов и выбор слова; ' +
      'в natural дай 2–4 более естественных варианта для фраз ученика; ' +
      'в words дай 3–5 новых или проблемных слов/фраз именно из диалога. ' +
      'Если ошибок нет, верни пустой массив errors. Не выдумывай ошибки и слова, которых не было.';
  }

  function aiTranscriptText(session) {
    return session.messages.map(function (msg) {
      return (msg.role === 'assistant' ? 'Собеседник' : 'Ученик') + ': ' +
        (msg.role === 'assistant' ? msg.lv : msg.text);
    }).join('\n');
  }

  function aiChatMessagesForApi(session) {
    const topic = aiTopicById(session.topicId) || AI_TOPICS[0];
    const messages = [{ role: 'system', content: aiChatSystemPrompt(topic, session.level, session.userName) }];
    session.messages.forEach(function (msg) {
      if (msg.role === 'assistant') messages.push({ role: 'assistant', content: msg.lv });
      else if (msg.role === 'user') messages.push({ role: 'user', content: msg.text });
    });
    if (!session.messages.length) {
      messages.push({ role: 'user', content: 'Начни разговор первым. Поздоровайся и задай один простой вопрос по теме.' });
    }
    return messages;
  }

  function aiErrorMessage(err) {
    if (!err) return 'Не удалось получить ответ ИИ. Попробуй ещё раз.';
    if (err.code === 'missing-key') return 'Не задан API-ключ. Открой настройки ИИ и вставь личный ключ.';
    if (err.code === 'timeout') return 'ИИ не ответил вовремя. Проверь интернет и попробуй ещё раз.';
    if (err.status === 401 || err.status === 403) return 'Ключ не подошёл или у него нет доступа к выбранной модели. Проверь ключ и провайдера.';
    if (err.status === 429) return 'Провайдер ограничил частоту запросов. Подожди минуту и попробуй снова.';
    if (err.status === 404) return 'Модель или адрес провайдера недоступны. Попробуй другого провайдера.';
    return 'Не удалось связаться с ИИ. Проверь интернет, ключ и выбранного провайдера.';
  }

  function aiShouldFallback(err) {
    if (!err) return false;
    if (err.code === 'timeout' || err.code === 'missing-key') return false;
    return err.status === 404 || err.status === 405 || !err.status;
  }

  function aiFetchCompletion(endpoint, key, payload) {
    if (typeof fetch !== 'function') {
      const err = new Error('fetch unavailable');
      err.code = 'no-fetch';
      return Promise.reject(err);
    }
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = window.setTimeout(function () {
      if (controller) controller.abort();
    }, 40000);
    return fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + key
      },
      body: JSON.stringify(payload),
      signal: controller ? controller.signal : undefined
    }).then(function (response) {
      return response.text().then(function (text) {
        let data = null;
        try { data = JSON.parse(text); } catch (e) { data = null; }
        if (!response.ok) {
          const serverMessage = data && ((data.error && data.error.message) || data.message || '');
          const err = new Error(serverMessage || ('HTTP ' + response.status));
          err.status = response.status;
          err.serverMessage = serverMessage;
          throw err;
        }
        if (!data) {
          const err = new Error('Некорректный ответ API');
          err.code = 'bad-response';
          throw err;
        }
        const choice = data.choices && data.choices[0];
        let content = '';
        if (choice && choice.message) {
          if (typeof choice.message.content === 'string') content = choice.message.content;
          else if (Array.isArray(choice.message.content)) {
            content = choice.message.content.map(function (part) {
              if (typeof part === 'string') return part;
              return part && typeof part.text === 'string' ? part.text : '';
            }).join('');
          }
        }
        if (!content) {
          const err = new Error('Пустой ответ модели');
          err.code = 'empty';
          throw err;
        }
        return content;
      });
    }).then(function (result) {
      window.clearTimeout(timer);
      return result;
    }, function (err) {
      window.clearTimeout(timer);
      if (err && err.name === 'AbortError') {
        const timeoutError = new Error('timeout');
        timeoutError.code = 'timeout';
        throw timeoutError;
      }
      throw err;
    });
  }

  function aiCompletion(messages, options) {
    const provider = aiProviderConfig(state.settings && state.settings.aiProvider);
    const key = sanitizeAiKey(state.settings && state.settings.aiApiKey);
    if (!key) {
      const err = new Error('missing key');
      err.code = 'missing-key';
      return Promise.reject(err);
    }
    const opts = options || {};
    const payload = {
      model: provider.model,
      messages: messages,
      temperature: opts.temperature != null ? opts.temperature : 0.7,
      max_tokens: opts.maxTokens || 500
    };
    const endpoints = [provider.endpoint].concat(provider.fallbackEndpoint ? [provider.fallbackEndpoint] : []);
    function attempt(index) {
      return aiFetchCompletion(endpoints[index], key, payload).catch(function (err) {
        if (index + 1 < endpoints.length && aiShouldFallback(err)) return attempt(index + 1);
        throw err;
      });
    }
    return attempt(0);
  }

  function parseAiJson(text) {
    let raw = String(text == null ? '' : text).trim();
    if (!raw) return null;
    const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) raw = fenced[1].trim();
    try { return JSON.parse(raw); } catch (e) { /* ищем JSON внутри текста */ }
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try { return JSON.parse(raw.slice(start, end + 1)); } catch (e) { return null; }
    }
    return null;
  }

  function firstAiString(obj, keys) {
    for (let i = 0; i < keys.length; i++) {
      const value = obj && obj[keys[i]];
      if (value != null && String(value).trim()) return String(value).trim();
    }
    return '';
  }

  function parseAiChatReply(raw) {
    const text = String(raw == null ? '' : raw).trim();
    const obj = parseAiJson(text);
    if (obj && typeof obj === 'object') {
      const lv = firstAiString(obj, ['lv', 'latvian', 'reply', 'text', 'answer']);
      const ru = firstAiString(obj, ['ru', 'russian', 'translation', 'translate']);
      if (lv) return { lv: lv, ru: ru };
    }
    const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    const lvMatch = cleaned.match(/(?:^|\n)\s*(?:LV|LATVIAN|Латышский)\s*:\s*([\s\S]*?)(?=\n\s*(?:RU|RUSSIAN|Русский)\s*:|$)/i);
    const ruMatch = cleaned.match(/(?:^|\n)\s*(?:RU|RUSSIAN|Русский)\s*:\s*([\s\S]*)$/i);
    if (lvMatch) return { lv: lvMatch[1].trim(), ru: ruMatch ? ruMatch[1].trim() : '' };
    return { lv: cleaned, ru: '' };
  }

  function normalizeAiErrorItem(item) {
    if (typeof item === 'string') {
      const text = item.trim();
      return text ? { wrong: '', right: '', explanation: text } : null;
    }
    if (!item || typeof item !== 'object') return null;
    const wrong = firstAiString(item, ['wrong', 'mistake', 'user', 'original', 'incorrect', 'error', 'phrase']);
    const right = firstAiString(item, ['right', 'correct', 'correction', 'corrected', 'better', 'fix']);
    const explanation = firstAiString(item, ['explanation', 'why', 'comment', 'note', 'reason', 'explain', 'rule']);
    if (!wrong && !right && !explanation) return null;
    return { wrong: wrong, right: right, explanation: explanation };
  }

  function normalizeAiNaturalItem(item) {
    if (typeof item === 'string') {
      const text = item.trim();
      return text ? { original: '', better: text } : null;
    }
    if (!item || typeof item !== 'object') return null;
    const original = firstAiString(item, ['original', 'source', 'phrase', 'user', 'from']);
    const better = firstAiString(item, ['better', 'natural', 'improved', 'improvement', 'native', 'correct', 'to']);
    if (!original && !better) return null;
    return { original: original, better: better };
  }

  function normalizeAiWordItem(item) {
    if (typeof item === 'string') {
      const text = item.trim();
      if (!text) return null;
      const parts = text.split(/\s+[—–-]\s+/);
      return { lv: parts[0].trim(), ru: parts.slice(1).join(' — ').trim(), added: false };
    }
    if (!item || typeof item !== 'object') return null;
    const lv = firstAiString(item, ['lv', 'latvian', 'word', 'phrase', 'term', 'text']);
    const ru = firstAiString(item, ['ru', 'russian', 'translation', 'meaning', 'gloss']);
    if (!lv) return null;
    return { lv: lv, ru: ru, added: false };
  }

  function parseAiAnalysis(raw) {
    const text = String(raw == null ? '' : raw).trim();
    const obj = parseAiJson(text);
    if (!obj || typeof obj !== 'object') {
      return text ? { summary: text, errors: [], natural: [], words: [], raw: true } : null;
    }
    const summary = firstAiString(obj, ['summary', 'overview', 'comment', 'conclusion']);
    const errorsSource = Array.isArray(obj.errors) ? obj.errors : (Array.isArray(obj.mistakes) ? obj.mistakes : []);
    const naturalSource = Array.isArray(obj.natural) ? obj.natural
      : (Array.isArray(obj.naturalVersions) ? obj.naturalVersions : (Array.isArray(obj.improvements) ? obj.improvements : []));
    const wordsSource = Array.isArray(obj.words) ? obj.words : (Array.isArray(obj.vocabulary) ? obj.vocabulary : []);
    const errors = errorsSource.map(normalizeAiErrorItem).filter(Boolean);
    const natural = naturalSource.map(normalizeAiNaturalItem).filter(Boolean);
    const words = wordsSource.map(normalizeAiWordItem).filter(Boolean).slice(0, 5);
    if (!summary && !errors.length && !natural.length && !words.length) {
      return text ? { summary: text, errors: [], natural: [], words: [], raw: true } : null;
    }
    return {
      summary: summary,
      errors: errors,
      natural: natural,
      words: words,
      raw: false
    };
  }

  function aiHasUserMessages(session) {
    return !!(session && session.messages && session.messages.some(function (msg) { return msg.role === 'user'; }));
  }

  function syncAiTyped() {
    if (!aiChatSession) return;
    const input = document.getElementById('aiInput');
    if (input) aiChatSession.typed = input.value;
  }

  function scrollAiChatToBottom() {
    window.requestAnimationFrame(function () {
      const height = Math.max(
        document.body ? document.body.scrollHeight : 0,
        document.documentElement ? document.documentElement.scrollHeight : 0
      );
      window.scrollTo(0, height);
    });
  }

  function aiSpeakMessage(text, level) {
    if (text) speak(text, aiLevelSpeechRate(level));
  }

  function viewAiChatHome() {
    const level = computeRealLevel().level;
    const name = normalizeUserName(state.userName);
    const provider = aiProviderConfig(state.settings && state.settings.aiProvider);
    const key = sanitizeAiKey(state.settings && state.settings.aiApiKey);
    const selectedTopic = aiTopicById(aiTopicChoice) || AI_TOPICS[0];
    const topicCards = AI_TOPICS.map(function (topic) {
      const active = topic.id === selectedTopic.id;
      return '<button class="mission-card ai-topic-card' + (active ? ' active' : '') + '" type="button" data-ai-topic="' + esc(topic.id) + '" aria-pressed="' + (active ? 'true' : 'false') + '">' +
        '<span class="mission-card-icon" aria-hidden="true">' + uiIcon(topic.icon) + '</span>' +
        '<span class="mission-card-body">' +
          '<span class="mission-card-kicker">Тема</span>' +
          '<span class="mission-card-title">' + esc(topic.title) + '</span>' +
          '<span class="mission-card-desc">' + esc(topic.desc) + '</span>' +
        '</span>' +
        '<span class="mission-card-go" aria-hidden="true">' + (active ? uiIcon('check') : uiIcon('arrowRight')) + '</span>' +
      '</button>';
    }).join('');
    return '<section class="mission-run ai-home">' +
      '<section class="mission-hub-hero ai-hero">' +
        '<div class="mission-hub-copy">' +
          '<div class="card-kicker">ИИ-тренажёр · бесплатный API</div>' +
          '<h1>ИИ-Собеседник</h1>' +
          '<p class="page-sub">Свободный диалог на латышском на выбранную тему. ИИ подстраивается под твой уровень, озвучивает реплики, а в конце подробно разбирает ошибки.</p>' +
          '<div class="mission-hub-level-line">' +
            '<span class="mission-level-dot" aria-hidden="true"></span>' +
            '<span>Уровень: <b>' + esc(level) + '</b></span>' +
            '<span class="mission-hub-level-meta">' + (name ? 'Имя: ' + esc(name) : 'Имя не задано') + '</span>' +
            '<span class="mission-hub-level-meta">' + esc(provider.title) + ' · ' + esc(provider.model) + '</span>' +
          '</div>' +
        '</div>' +
        '<span class="mission-hub-icon" aria-hidden="true">' + uiIcon('sparkles') + '</span>' +
      '</section>' +
      '<section class="card mission-level-card ai-setup-card">' +
        '<div class="mission-level-head">' +
          '<div><div class="card-kicker">Бесплатный API</div><h2>Подключение ИИ</h2></div>' +
          '<span class="ai-key-badge' + (key ? ' is-set' : '') + '" id="aiStartKeyBadge">' + (key ? 'ключ сохранён' : 'ключ не задан') + '</span>' +
        '</div>' +
        '<div class="ai-setup-grid">' +
          '<label class="ai-field" for="aiStartProvider"><span>Провайдер</span><select id="aiStartProvider" class="ai-select">' + aiProviderOptionsHtml(state.settings && state.settings.aiProvider) + '</select></label>' +
          '<label class="ai-field" for="aiStartKey"><span>Личный API-ключ</span><input id="aiStartKey" class="type-input ai-key-input" type="password" placeholder="Вставь ключ Groq или GitHub" spellcheck="false" autocomplete="off" autocapitalize="off" value="' + esc(key) + '"></label>' +
        '</div>' +
        '<div class="type-actions ai-setup-actions">' +
          '<button class="btn btn-secondary btn-small" id="aiStartSaveKey" type="button">Сохранить ключ</button>' +
          aiProviderLinkHtml(provider) +
        '</div>' +
        '<p class="ai-setup-note">Ключ хранится только в этом браузере (localStorage) и Telegram CloudStorage. Он не попадает в код и репозиторий. Реплики отправляются выбранному провайдеру.</p>' +
      '</section>' +
      '<div class="section-head mission-section-head"><h2>Выбери тему</h2><span class="muted small">ИИ начнёт разговор первым</span></div>' +
      '<div class="mission-grid ai-topic-grid">' + topicCards + '</div>' +
      (aiHomeError ? '<p class="ai-chat-error" role="alert">' + esc(aiHomeError) + '</p>' : '') +
      '<div class="ai-start-row">' +
        '<button class="btn btn-primary btn-big" id="aiStartChatBtn" type="button">Начать диалог ' + uiIcon('arrowRight') + '</button>' +
        '<span class="muted small">Уровень ' + esc(level) + (name ? ' · ' + esc(name) : '') + '</span>' +
      '</div>' +
    '</section>';
  }

  function renderAiChatHome() {
    const app = document.getElementById('app');
    if (!app) return;
    hideWordInfo();
    aiChatSession = null;
    app.innerHTML = viewAiChatHome();
    bindAiChatHomeEvents();
    syncAiSettingsInputs();
  }

  function bindAiChatHomeEvents() {
    const provider = document.getElementById('aiStartProvider');
    const keyInput = document.getElementById('aiStartKey');
    const saveBtn = document.getElementById('aiStartSaveKey');
    const startBtn = document.getElementById('aiStartChatBtn');
    if (provider) {
      provider.addEventListener('change', function () {
        saveAiSettingsFromStart(false);
        aiHomeError = '';
        renderAiChatHome();
      });
    }
    if (keyInput) {
      keyInput.addEventListener('change', function () {
        saveAiSettingsFromStart(false);
      });
    }
    if (saveBtn) {
      saveBtn.addEventListener('click', function () {
        saveAiSettingsFromStart(true);
        if (sanitizeAiKey(state.settings.aiApiKey)) aiHomeError = '';
        renderAiChatHome();
      });
    }
    document.querySelectorAll('[data-ai-topic]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        saveAiSettingsFromStart(false);
        aiTopicChoice = btn.getAttribute('data-ai-topic') || 'free';
        aiHomeError = '';
        renderAiChatHome();
      });
    });
    if (startBtn) {
      startBtn.addEventListener('click', function () {
        saveAiSettingsFromStart(false);
        if (!sanitizeAiKey(state.settings.aiApiKey)) {
          aiHomeError = 'Сначала вставь личный API-ключ Groq или GitHub — без него ИИ не ответит.';
          renderAiChatHome();
          const field = document.getElementById('aiStartKey');
          if (field) field.focus();
          return;
        }
        aiHomeError = '';
        startAiChat(aiTopicChoice);
      });
    }
  }

  function startAiChat(topicId) {
    const topic = aiTopicById(topicId) || AI_TOPICS[0];
    if (!sanitizeAiKey(state.settings && state.settings.aiApiKey)) {
      aiHomeError = 'Сначала вставь личный API-ключ Groq или GitHub — без него ИИ не ответит.';
      renderAiChatHome();
      return;
    }
    aiTopicChoice = topic.id;
    aiChatSession = {
      topicId: topic.id,
      level: computeRealLevel().level,
      userName: normalizeUserName(state.userName),
      messages: [],
      busy: false,
      error: '',
      typed: '',
      finishing: false,
      finished: false,
      analysis: null,
      analysisError: '',
      startedAt: Date.now()
    };
    renderAiChatSession();
    window.scrollTo(0, 0);
    requestAiReply();
  }

  function aiMessageHtml(msg, session, topic) {
    if (msg.role === 'user') {
      return '<div class="ai-msg user">' +
        '<span class="ai-avatar ai-avatar-user" aria-hidden="true">' + uiIcon('user') + '</span>' +
        '<div class="ai-bubble ai-bubble-user">' +
          '<div class="ai-bubble-role">Ты</div>' +
          '<div class="ai-bubble-lv">' + esc(msg.text) + '</div>' +
        '</div>' +
      '</div>';
    }
    const ru = String(msg.ru || '').trim();
    return '<div class="ai-msg ai">' +
      '<span class="ai-avatar ai-avatar-bot" aria-hidden="true">' + uiIcon('sparkles') + '</span>' +
      '<div class="ai-bubble">' +
        '<div class="ai-bubble-role">' + esc(topic.role || 'Собеседник') + '</div>' +
        '<div class="ai-bubble-lv" lang="lv">' + lvPhraseHtml(msg.lv) + '</div>' +
        (ru
          ? '<details class="ai-translation"><summary>' + uiIcon('eye') + 'Перевод</summary><p>' + esc(ru) + '</p></details>'
          : '') +
        '<button class="btn btn-ghost btn-small ai-repeat-btn" type="button" data-speak="' + esc(msg.lv) + '" data-rate="' + aiLevelSpeechRate(session.level) + '">' + uiIcon('volume') + 'Повторить</button>' +
      '</div>' +
    '</div>';
  }

  function aiTypingHtml() {
    return '<div class="ai-msg ai">' +
      '<span class="ai-avatar ai-avatar-bot" aria-hidden="true">' + uiIcon('sparkles') + '</span>' +
      '<div class="ai-bubble ai-typing" role="status">' +
        '<span class="ai-typing-dots" aria-hidden="true"><i></i><i></i><i></i></span>' +
        '<span>Собеседник печатает…</span>' +
      '</div>' +
    '</div>';
  }

  function aiAnalysisSectionsHtml(analysis) {
    const errors = analysis.errors || [];
    const natural = analysis.natural || [];
    const words = analysis.words || [];
    let html = '<div class="ai-analysis-section">' +
      '<h3>Ошибки и исправления</h3>' +
      (errors.length
        ? '<div class="ai-analysis-list">' + errors.map(function (item) {
            return '<div class="ai-error-item">' +
              (item.wrong ? '<div class="ai-error-wrong"><span>Ты:</span> ' + esc(item.wrong) + '</div>' : '') +
              (item.right ? '<div class="ai-error-right"><span>Правильно:</span> ' + esc(item.right) + '</div>' : '') +
              (item.explanation ? '<div class="ai-error-explain">' + esc(item.explanation) + '</div>' : '') +
            '</div>';
          }).join('') + '</div>'
        : '<p class="ai-analysis-empty">Ошибок не найдено — отличная работа!</p>') +
    '</div>';
    html += '<div class="ai-analysis-section">' +
      '<h3>Как сказал бы носитель</h3>' +
      (natural.length
        ? '<div class="ai-analysis-list">' + natural.map(function (item) {
            return '<div class="ai-natural-item">' +
              (item.original ? '<div class="ai-natural-original">' + esc(item.original) + '</div>' : '') +
              (item.better ? '<div class="ai-natural-better">' + esc(item.better) + '</div>' : '') +
            '</div>';
          }).join('') + '</div>'
        : '<p class="ai-analysis-empty">Фразы уже звучат естественно.</p>') +
    '</div>';
    html += '<div class="ai-analysis-section">' +
      '<h3>Слова для повторения</h3>' +
      (words.length
        ? '<div class="ai-word-list">' + words.map(function (word, index) {
            return '<div class="ai-word-row">' +
              '<div class="ai-word-main"><b>' + esc(word.lv) + '</b>' + (word.ru ? '<span>' + esc(word.ru) + '</span>' : '') + '</div>' +
              '<button class="btn btn-secondary btn-small ai-word-add" type="button" data-ai-word-index="' + index + '"' + (word.added ? ' disabled' : '') + '>' +
                (word.added ? '✓ В повторении' : 'Добавить в повторение') +
              '</button>' +
            '</div>';
          }).join('') + '</div>'
        : '<p class="ai-analysis-empty">Новых слов для повторения не найдено.</p>') +
      (words.length ? '<div class="ai-analysis-foot"><a class="link" href="#/review">Открыть повторение →</a></div>' : '') +
    '</div>';
    return html;
  }

  function aiAnalysisHtml(session) {
    if (session.finishing) {
      return '<section class="card ai-analysis ai-analysis-loading">' +
        '<div class="card-kicker">Разбор диалога</div>' +
        '<div class="ai-analysis-head">' +
          '<span class="ai-analysis-spinner" aria-hidden="true"></span>' +
          '<div><h2>Разбираю ошибки…</h2><p class="muted small">ИИ читает переписку и готовит исправления, естественные варианты и слова для повторения.</p></div>' +
        '</div>' +
      '</section>';
    }
    if (session.analysisError) {
      return '<section class="card ai-analysis ai-analysis-error">' +
        '<div class="card-kicker">Разбор диалога</div>' +
        '<h2>Не получилось</h2>' +
        '<p class="ai-chat-error" role="alert">' + esc(session.analysisError) + '</p>' +
        '<button class="btn btn-secondary" id="aiRetryAnalysisBtn" type="button">Попробовать снова</button>' +
      '</section>';
    }
    if (!session.analysis) return '';
    const analysis = session.analysis;
    if (analysis.raw) {
      return '<section class="card ai-analysis">' +
        '<div class="card-kicker">Разбор диалога</div>' +
        '<h2>Комментарий преподавателя</h2>' +
        '<div class="ai-analysis-raw">' + esc(analysis.summary).replace(/\n/g, '<br>') + '</div>' +
      '</section>';
    }
    return '<section class="card ai-analysis">' +
      '<div class="card-kicker">Разбор диалога</div>' +
      '<h2>Что получилось и что улучшить</h2>' +
      (analysis.summary ? '<p class="ai-analysis-summary">' + esc(analysis.summary) + '</p>' : '') +
      aiAnalysisSectionsHtml(analysis) +
    '</section>';
  }

  function aiComposerHtml(session) {
    const busy = !!session.busy;
    const hasUser = aiHasUserMessages(session);
    return '<section class="card ai-composer">' +
      '<form id="aiChatForm" class="mission-answer-form" autocomplete="off">' +
        '<label class="mission-input-label" for="aiInput">Твоя реплика по-латышски</label>' +
        '<input class="type-input mission-input" id="aiInput" type="text" lang="lv" maxlength="600" placeholder="Напиши по-латышски…" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" enterkeyhint="send" value="' + esc(session.typed || '') + '"' + (busy ? ' disabled' : '') + '>' +
        '<div class="mission-keyboard-head"><span>Латышская клавиатура · 33 буквы</span><span>Enter — отправить</span></div>' +
        '<div class="letters" aria-label="Латышская клавиатура из 33 букв">' + letterButtonsHtml('aiInput', busy) + '</div>' +
        '<div class="type-actions mission-form-actions">' +
          '<button class="btn btn-primary" id="aiSendBtn" type="submit"' + (busy ? ' disabled' : '') + '>' + (busy ? 'Ждём ответ…' : 'Отправить') + '</button>' +
        '</div>' +
      '</form>' +
      '<div class="ai-composer-finish">' +
        '<button class="btn btn-ghost btn-small" type="button" data-ai-finish="1"' + (hasUser && !busy ? '' : ' disabled') + '>Завершить и разобрать все ошибки</button>' +
      '</div>' +
    '</section>';
  }

  function viewAiChatSession(session) {
    const topic = aiTopicById(session.topicId) || AI_TOPICS[0];
    const provider = aiProviderConfig(state.settings && state.settings.aiProvider);
    const hasUser = aiHasUserMessages(session);
    const canFinish = hasUser && !session.busy && !session.finishing && !session.finished;
    const messagesHtml = session.messages.map(function (msg) { return aiMessageHtml(msg, session, topic); }).join('');
    const typingHtml = session.busy ? aiTypingHtml() : '';
    const errorHtml = session.error
      ? '<div class="ai-chat-error" role="alert"><span>' + esc(session.error) + '</span>' +
        (!session.busy ? '<button class="btn btn-ghost btn-small" id="aiRetryBtn" type="button">Повторить</button>' : '') +
      '</div>'
      : '';
    const finishControl = session.finished
      ? '<span class="ai-finished-badge">' + uiIcon('check') + 'Разбор готов</span>'
      : '<button class="btn btn-secondary btn-small ai-finish-btn" type="button" data-ai-finish="1"' + (canFinish ? '' : ' disabled') + '>' +
          (session.finishing ? 'Разбираю ошибки…' : 'Завершить и разобрать все ошибки') +
        '</button>';
    return '<section class="mission-run ai-chat-session">' +
      '<div class="mission-run-top ai-chat-top">' +
        '<button class="mission-back" id="aiBackBtn" type="button">← К темам</button>' +
        '<div class="ai-chat-top-actions">' +
          '<span class="mission-level-chip"><span class="mission-level-dot" aria-hidden="true"></span>' + esc(session.level) + ' · ' + esc(AI_LEVEL_LABELS[normalizeLevel(session.level)] || '') + '</span>' +
          finishControl +
        '</div>' +
      '</div>' +
      '<div class="mission-run-head ai-chat-head">' +
        '<span class="mission-run-icon" aria-hidden="true">' + uiIcon(topic.icon) + '</span>' +
        '<div>' +
          '<div class="card-kicker">ИИ-Собеседник · ' + esc(provider.title) + ' · ' + esc(provider.model) + '</div>' +
          '<h1>' + esc(topic.title) + '</h1>' +
          '<p class="page-sub">' + esc(topic.desc) + ' · ' + esc(topic.role) + (session.userName ? ' · обращение: ' + esc(session.userName) : '') + '</p>' +
        '</div>' +
      '</div>' +
      '<section class="card ai-thread-card">' +
        '<div class="ai-thread">' +
          messagesHtml +
          typingHtml +
          (!session.messages.length && !session.busy ? '<p class="ai-empty">Собеседник ещё не начал диалог.</p>' : '') +
        '</div>' +
        errorHtml +
      '</section>' +
      aiAnalysisHtml(session) +
      (!session.finished && !session.finishing ? aiComposerHtml(session) : '') +
      (session.finished
        ? '<div class="ai-done-actions">' +
            '<button class="btn btn-primary" id="aiRestartBtn" type="button">Новый диалог</button>' +
            '<button class="btn btn-secondary" id="aiBackHomeBtn" type="button">К темам</button>' +
            '<a class="btn btn-ghost" href="#/review">Повторение →</a>' +
          '</div>'
        : '') +
    '</section>';
  }

  function renderAiChatSession() {
    const app = document.getElementById('app');
    if (!app) return;
    const session = aiChatSession;
    if (!session) {
      renderAiChatHome();
      return;
    }
    hideWordInfo();
    app.innerHTML = viewAiChatSession(session);
    bindAiChatSessionEvents();
  }

  function requestAiReply() {
    const session = aiChatSession;
    if (!session || session.busy || session.finishing || session.finished) return;
    if (!sanitizeAiKey(state.settings && state.settings.aiApiKey)) {
      session.error = aiErrorMessage({ code: 'missing-key' });
      renderAiChatSession();
      return;
    }
    session.busy = true;
    session.error = '';
    renderAiChatSession();
    scrollAiChatToBottom();
    aiCompletion(aiChatMessagesForApi(session), { maxTokens: 500, temperature: 0.75 }).then(function (content) {
      if (aiChatSession !== session) return;
      const reply = parseAiChatReply(content);
      if (!reply || !reply.lv) throw new Error('empty-reply');
      session.messages.push({ role: 'assistant', lv: reply.lv, ru: reply.ru || '' });
      session.busy = false;
      renderAiChatSession();
      scrollAiChatToBottom();
      aiSpeakMessage(reply.lv, session.level);
    }).catch(function (err) {
      if (aiChatSession !== session) return;
      session.busy = false;
      session.error = aiErrorMessage(err);
      renderAiChatSession();
      scrollAiChatToBottom();
    });
  }

  function retryAiReply() {
    const session = aiChatSession;
    if (!session || session.busy) return;
    requestAiReply();
  }

  function sendAiChatMessage(raw) {
    const session = aiChatSession;
    if (!session || session.busy || session.finishing || session.finished) return;
    const text = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim().slice(0, 600);
    if (!text) {
      toast('Напиши реплику по-латышски');
      return;
    }
    session.messages.push({ role: 'user', text: text });
    session.typed = '';
    session.error = '';
    session.analysisError = '';
    renderAiChatSession();
    requestAiReply();
    scrollAiChatToBottom();
  }

  function finishAiChat() {
    const session = aiChatSession;
    if (!session || session.finishing || session.finished) return;
    if (session.busy) {
      toast('Дождись ответа собеседника');
      return;
    }
    if (!aiHasUserMessages(session)) {
      session.analysisError = 'Сначала напиши хотя бы одну реплику — ИИ разберёт именно твои ответы.';
      renderAiChatSession();
      return;
    }
    if (!sanitizeAiKey(state.settings && state.settings.aiApiKey)) {
      session.analysisError = aiErrorMessage({ code: 'missing-key' });
      renderAiChatSession();
      return;
    }
    syncAiTyped();
    session.finishing = true;
    session.analysisError = '';
    session.error = '';
    renderAiChatSession();
    scrollAiChatToBottom();
    const messages = [
      { role: 'system', content: aiAnalysisSystemPrompt(session) },
      { role: 'user', content: 'Ниже весь диалог для разбора. Проверяй только реплики ученика.\n\n' + aiTranscriptText(session) + '\n\nВерни только JSON.' }
    ];
    aiCompletion(messages, { maxTokens: 1600, temperature: 0.2 }).then(function (content) {
      if (aiChatSession !== session) return;
      const analysis = parseAiAnalysis(content);
      if (!analysis) {
        session.finishing = false;
        session.analysisError = 'ИИ вернул разбор в неожиданном формате. Попробуй ещё раз.';
        renderAiChatSession();
        return;
      }
      session.analysis = analysis;
      session.finishing = false;
      session.finished = true;
      renderAiChatSession();
      scrollAiChatToBottom();
      playSfx('fanfare');
    }).catch(function (err) {
      if (aiChatSession !== session) return;
      session.finishing = false;
      session.analysisError = aiErrorMessage(err);
      renderAiChatSession();
      scrollAiChatToBottom();
    });
  }

  function addAiWordToReview(lv, ru) {
    const text = String(lv == null ? '' : lv).trim();
    if (!text) return false;
    const cleanRu = String(ru == null ? '' : ru).trim();
    const found = resolveUnknownWord(text, '');
    if (found && found.entry && !found.entry.custom) {
      if (isEntrySavedForReview(found.entry.id)) {
        toast('Слово уже добавлено в повторение');
        return true;
      }
      addEntryToReview(found.entry);
      toast('Добавлено в повторение и избранное');
      return true;
    }
    const entry = getOrCreateCustomEntry(text, {
      ru: cleanRu || (found && found.ru) || '',
      transcription: found && found.transcription ? found.transcription : '',
      lessonId: '',
      parentEntry: null,
      kind: /\s/.test(text) ? 'phrase' : 'word'
    });
    if (!entry) return false;
    if (isEntrySavedForReview(entry.id)) {
      toast('Слово уже добавлено в повторение');
      return true;
    }
    addEntryToReview(entry);
    toast('Добавлено в повторение и избранное');
    return true;
  }

  function bindAiChatSessionEvents() {
    const session = aiChatSession;
    if (!session) return;
    const backBtn = document.getElementById('aiBackBtn');
    if (backBtn) {
      backBtn.addEventListener('click', function () {
        renderAiChatHome();
        window.scrollTo(0, 0);
      });
    }
    document.querySelectorAll('[data-ai-finish]').forEach(function (btn) {
      btn.addEventListener('click', finishAiChat);
    });
    const form = document.getElementById('aiChatForm');
    const input = document.getElementById('aiInput');
    if (form) {
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        if (!aiChatSession || aiChatSession.busy) return;
        sendAiChatMessage(input ? input.value : '');
      });
    }
    if (input) {
      input.addEventListener('input', function () {
        syncAiTyped();
      });
    }
    document.querySelectorAll('#aiChatForm .letter-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        activateLetterButton(btn, 'aiInput');
        syncAiTyped();
      });
    });
    const retryBtn = document.getElementById('aiRetryBtn');
    if (retryBtn) retryBtn.addEventListener('click', retryAiReply);
    const retryAnalysis = document.getElementById('aiRetryAnalysisBtn');
    if (retryAnalysis) retryAnalysis.addEventListener('click', finishAiChat);
    const restartBtn = document.getElementById('aiRestartBtn');
    if (restartBtn) {
      restartBtn.addEventListener('click', function () {
        startAiChat(session.topicId);
        window.scrollTo(0, 0);
      });
    }
    const backHomeBtn = document.getElementById('aiBackHomeBtn');
    if (backHomeBtn) {
      backHomeBtn.addEventListener('click', function () {
        renderAiChatHome();
        window.scrollTo(0, 0);
      });
    }
    document.querySelectorAll('[data-ai-word-index]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const current = aiChatSession;
        if (!current || !current.analysis || !Array.isArray(current.analysis.words)) return;
        const index = Number(btn.getAttribute('data-ai-word-index'));
        const word = current.analysis.words[index];
        if (!word || word.added) return;
        if (addAiWordToReview(word.lv, word.ru)) {
          word.added = true;
          btn.textContent = '✓ В повторении';
          btn.disabled = true;
        }
      });
    });
  }

  function boot() {
    if (!location.hash || location.hash === '#') {
      try { history.replaceState(null, '', '#/home'); } catch (e) { location.hash = '#/home'; }
    }
    applyTheme(state.settings.theme);
    window.addEventListener('hashchange', renderRoute);
    document.addEventListener('click', onDocumentClick);
    document.addEventListener('submit', onDocumentSubmit);
    document.addEventListener('keydown', onDocumentKeydown);

    const audioBtn = document.getElementById('audioToggle');
    if (audioBtn) {
      audioBtn.addEventListener('click', function () {
        state.settings.autoSpeak = !state.settings.autoSpeak;
        saveState();
        renderNav();
        toast(state.settings.autoSpeak ? 'Автоозвучка включена' : 'Автоозвучка выключена');
      });
    }
    const sfxBtn = document.getElementById('sfxToggle');
    if (sfxBtn) {
      sfxBtn.addEventListener('click', function () {
        state.settings.soundFx = state.settings.soundFx === false;
        saveState();
        renderNav();
        if (state.settings.soundFx) playSfx('correct');
        toast(state.settings.soundFx ? 'Звуковые эффекты включены' : 'Звуковые эффекты выключены');
      });
    }
    const themeBtn = document.getElementById('themeToggle');
    if (themeBtn) {
      themeBtn.addEventListener('click', function () {
        state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
        saveState();
        applyTheme(state.settings.theme);
        toast(state.settings.theme === 'dark' ? 'Включена тёмная тема' : 'Включена светлая тема');
      });
    }
    const backupSaveBtn = document.getElementById('backupSave');
    if (backupSaveBtn) backupSaveBtn.addEventListener('click', downloadBackup);
    const backupLoadBtn = document.getElementById('backupLoad');
    const backupFileInput = document.getElementById('backupFile');
    if (backupLoadBtn && backupFileInput) {
      backupLoadBtn.addEventListener('click', function () { backupFileInput.click(); });
      backupFileInput.addEventListener('change', function () {
        if (backupFileInput.files && backupFileInput.files[0]) {
          importBackupFile(backupFileInput.files[0]);
          backupFileInput.value = '';
        }
      });
    }

    if ('speechSynthesis' in window) {
      loadVoices();
      try {
        speechSynthesis.addEventListener('voiceschanged', loadVoices);
      } catch (e) { /* некоторые браузеры не поддерживают событие */ }
    }

    bindAiSettingsControls();
    renderRoute();
    setTimeout(initCloudSync, 300);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
