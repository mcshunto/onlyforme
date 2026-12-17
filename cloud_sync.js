/*
 * Sveiki! — синхронизация прогресса с Supabase.
 *
 * Конфигурация хранится в localStorage под ключом sveiki-cloud-cfg
 * и дублируется в Telegram.WebApp.CloudStorage.
 *
 * В запросах используются apikey, Content-Type и Authorization: Bearer <key>
 * (для совместимости с классическими JWT-ключами eyJ...).
 */
(function () {
  'use strict';

  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__sveikiCloudSyncLoaded) return;
  window.__sveikiCloudSyncLoaded = true;

  const DATA_KEY = 'sveiki-latvian-v1';
  const CONFIG_KEY = 'sveiki-cloud-cfg';
  const DEFAULT_REST_URL = 'https://kuroymfazpcpqxmdqpiy.supabase.co/rest/v1';
  const ROW_ID = 'main';

  const UPLOAD_DEBOUNCE_MS = 1500;
  const CONFIG_SAVE_DEBOUNCE_MS = 450;
  const REQUEST_TIMEOUT_MS = 15000;
  const RELOAD_GUARD_KEY = 'sveiki-cloud-reload-guard';
  const RELOAD_GUARD_TTL_MS = 30000;
  const TELEGRAM_CONFIG_TIMEOUT_MS = 2000;

  const MSG_NO_KEY = 'Укажите Supabase REST URL и Publishable Key, чтобы включить синхронизацию.';

  const STATUS_TITLES = {
    idle: 'Облако не настроено',
    ready: 'Облако настроено',
    syncing: 'Синхронизация с облаком…',
    ok: 'Облако синхронизировано',
    error: 'Ошибка синхронизации с облаком'
  };

  // --- Доступ к localStorage (нативный setItem сохраняем до установки перехватчика) ---
  let storageProto = null;
  try {
    if (typeof Storage !== 'undefined') storageProto = Storage.prototype;
  } catch (error) {
    storageProto = null;
  }

  const nativeGetItem = storageProto ? storageProto.getItem : null;
  const nativeSetItem = storageProto ? storageProto.setItem : null;

  let config = readConfigFromStorage();
  let currentStatus = initialStatusForConfig(config);

  let suppressUpload = false;
  let uploadTimer = null;
  let configSaveTimer = null;
  let uploadSequence = Promise.resolve();
  let manualAction = null;
  let autoPullInFlight = false;
  let autoPullFailed = false;
  let retryUploadOnReconnect = false;
  let autoPullKickedOff = false;
  let configHydrationDone = false;
  let configHydrationPromise = null;
  let telegramCloudWarningShown = false;
  let lastFocusedElement = null;
  let previousBodyOverflow = '';
  let reloadTimer = null;

  const ui = {
    trigger: null,
    overlay: null,
    dialog: null,
    urlInput: null,
    keyInput: null,
    saveBtn: null,
    loadBtn: null,
    closeBtn: null,
    status: null
  };

  class CloudSyncError extends Error {
    constructor(message, code) {
      super(message);
      this.name = 'CloudSyncError';
      this.code = code || '';
    }
  }

  function warnTelegramCloud(message, error) {
    if (telegramCloudWarningShown) return;
    telegramCloudWarningShown = true;
    console.warn('[CloudSync] ' + message + ':', error && (error.message || error));
  }

  // ---------------------------------------------------------------------------
  // localStorage
  // ---------------------------------------------------------------------------

  function getLocalValue(key) {
    try {
      const store = window.localStorage;
      if (nativeGetItem) return nativeGetItem.call(store, key);
      return store.getItem(key);
    } catch (error) {
      return null;
    }
  }

  function setLocalValue(key, value) {
    const store = window.localStorage;
    if (nativeSetItem) nativeSetItem.call(store, key, value);
    else store.setItem(key, value);
  }

  function installStorageHook() {
    if (!storageProto || !nativeSetItem) return;

    try {
      const patchedSetItem = function (key, value) {
        const result = nativeSetItem.apply(this, arguments);

        try {
          if (
            !suppressUpload &&
            this === window.localStorage &&
            String(key) === DATA_KEY
          ) {
            scheduleUpload();
          }
        } catch (error) {
          // Перехватчик не должен ломать сохранение прогресса приложением.
        }

        return result;
      };

      Object.defineProperty(storageProto, 'setItem', {
        value: patchedSetItem,
        writable: true,
        configurable: true
      });
    } catch (error) {
      console.warn('[CloudSync] Не удалось установить перехватчик localStorage.setItem:', error && error.message);
    }
  }

  // ---------------------------------------------------------------------------
  // Конфигурация
  // ---------------------------------------------------------------------------

  function normalizeRestUrl(value) {
    const text = String(value == null ? '' : value).trim();
    if (!text) return DEFAULT_REST_URL;
    return text.replace(/\/+$/, '');
  }

  function isValidHttpUrl(value) {
    try {
      const parsed = new URL(String(value));
      return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && !!parsed.hostname;
    } catch (error) {
      return false;
    }
  }

  function parseConfigValue(raw) {
    if (raw == null) return null;

    let parsed = raw;
    if (typeof raw === 'string') {
      if (!raw.trim()) return null;
      try {
        parsed = JSON.parse(raw);
      } catch (error) {
        return null;
      }
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;

    const rawUrl = parsed.url != null
      ? parsed.url
      : parsed.restUrl != null
        ? parsed.restUrl
        : parsed.rest_url != null
          ? parsed.rest_url
          : parsed.supabaseUrl != null
            ? parsed.supabaseUrl
            : parsed.supabase_url;

    const rawKey = parsed.key != null
      ? parsed.key
      : parsed.publishableKey != null
        ? parsed.publishableKey
        : parsed.publishable_key != null
          ? parsed.publishable_key
          : parsed.apiKey != null
            ? parsed.apiKey
            : parsed.api_key;

    return {
      url: normalizeRestUrl(rawUrl || DEFAULT_REST_URL),
      key: typeof rawKey === 'string' ? rawKey.trim() : ''
    };
  }

  function readConfigFromStorage() {
    const parsed = parseConfigValue(getLocalValue(CONFIG_KEY));
    return parsed || { url: DEFAULT_REST_URL, key: '' };
  }

  function initialStatusForConfig(cfg) {
    if (!cfg.key) {
      return { kind: 'idle', message: MSG_NO_KEY, title: STATUS_TITLES.idle };
    }
    if (!isValidHttpUrl(cfg.url)) {
      return {
        kind: 'error',
        message: 'Проверьте Supabase REST URL в настройках облака.',
        title: STATUS_TITLES.error
      };
    }
    return {
      kind: 'ready',
      message: 'Облако настроено. Нажмите «Загрузить из облака» или «Сохранить в облако».',
      title: STATUS_TITLES.ready
    };
  }

  function snapshotConfig() {
    return { url: config.url, key: config.key };
  }

  function validateCloudConfig(cfg) {
    if (!isValidHttpUrl(cfg.url)) {
      return {
        field: 'url',
        message: 'Укажите корректный Supabase REST URL, например https://kuroymfazpcpqxmdqpiy.supabase.co/rest/v1.'
      };
    }
    if (!cfg.key) {
      return { field: 'key', message: 'Укажите Publishable Key (sb_publishable_...).' };
    }
    return null;
  }

  function getTelegramCloudStorage() {
    try {
      const webApp = window.Telegram && window.Telegram.WebApp;
      return webApp && webApp.CloudStorage ? webApp.CloudStorage : null;
    } catch (error) {
      return null;
    }
  }

  function writeConfigToTelegram(cfg) {
    const cloudStorage = getTelegramCloudStorage();
    if (!cloudStorage || typeof cloudStorage.setItem !== 'function') return;

    try {
      const maybePromise = cloudStorage.setItem(CONFIG_KEY, JSON.stringify({ url: cfg.url, key: cfg.key }), function (error) {
        if (error) {
          warnTelegramCloud('Telegram CloudStorage.setItem', error);
        }
      });
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(function (error) {
          warnTelegramCloud('Telegram CloudStorage.setItem', error);
        });
      }
    } catch (error) {
      warnTelegramCloud('Telegram CloudStorage.setItem', error);
    }
  }

  function readConfigFromTelegram() {
    return new Promise(function (resolve) {
      const cloudStorage = getTelegramCloudStorage();
      if (!cloudStorage || typeof cloudStorage.getItem !== 'function') {
        resolve(null);
        return;
      }

      let settled = false;
      let timer = null;

      function finish(value) {
        if (settled) return;
        settled = true;
        if (timer) window.clearTimeout(timer);
        resolve(value == null ? null : String(value));
      }

      timer = window.setTimeout(function () {
        finish(null);
      }, TELEGRAM_CONFIG_TIMEOUT_MS);

      try {
        const maybePromise = cloudStorage.getItem(CONFIG_KEY, function (error, value) {
          if (error) {
            warnTelegramCloud('Telegram CloudStorage.getItem', error);
            finish(null);
            return;
          }
          finish(value);
        });

        if (maybePromise && typeof maybePromise.then === 'function') {
          maybePromise.then(function (result) {
            if (result && typeof result === 'object' && 'value' in result) finish(result.value);
            else finish(result);
          }).catch(function (error) {
            warnTelegramCloud('Telegram CloudStorage.getItem', error);
            finish(null);
          });
        }
      } catch (error) {
        warnTelegramCloud('Telegram CloudStorage.getItem', error);
        finish(null);
      }
    });
  }

  function hydrateConfigFromTelegram() {
    if (config.key) return Promise.resolve(config);
    if (configHydrationDone) return Promise.resolve(config);
    if (configHydrationPromise) return configHydrationPromise;

    configHydrationPromise = readConfigFromTelegram()
      .then(function (raw) {
        if (config.key) return config;

        const remote = parseConfigValue(raw);
        if (!remote || !remote.key) return config;

        config = remote;
        try {
          setLocalValue(CONFIG_KEY, JSON.stringify({ url: config.url, key: config.key }));
        } catch (error) {
          console.warn('[CloudSync] Не удалось сохранить восстановленные настройки:', error && error.message);
        }
        syncFormFromConfig();
        return config;
      })
      .catch(function () {
        return config;
      })
      .then(function (result) {
        configHydrationDone = true;
        configHydrationPromise = null;
        return result;
      });

    return configHydrationPromise;
  }

  // ---------------------------------------------------------------------------
  // Сравнение прогресса
  // ---------------------------------------------------------------------------

  const SKIP_METRIC_SCOPES = new Set([
    'settings', 'setting', 'config', 'configuration', 'preferences', 'preference',
    'options', 'option', 'theme', 'appearance', 'ai', 'aichat', 'chat', 'apikey',
    'apikeys', 'publishablekey', 'token', 'auth'
  ]);

  const META_KEYS = new Set([
    'id', 'ids', 'name', 'names', 'title', 'titles', 'label', 'labels', 'slug',
    'description', 'desc', 'total', 'totalcount', 'count', 'length', 'size',
    'version', 'index', 'order', 'max', 'min', 'limit', 'offset', 'key', 'type',
    'icon', 'color', 'url'
  ]);

  function normalizeKey(key) {
    return String(key == null ? '' : key)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '');
  }

  function isMetaKey(normalizedKey) {
    return META_KEYS.has(normalizedKey);
  }

  function categoryOfKey(normalizedKey) {
    if (!normalizedKey) return null;
    if (/(lesson|course|module|unit|chapter)/.test(normalizedKey)) return 'lessons';
    if (/(word|vocab|lexicon|flashcard|dictionary)/.test(normalizedKey)) return 'words';
    return null;
  }

  function isCompletionKey(normalizedKey) {
    if (!normalizedKey) return false;
    if (/^(not|no|non|incomplete|unfinished|undone|unlearned|unknown|unread)/.test(normalizedKey)) {
      return false;
    }
    return /(complete|completed|done|finish|finished|pass|passed|master|mastered|learn|learned|learnt|know|known|study|studied|unlock|unlocked|solve|solved|correct|read)/.test(normalizedKey);
  }

  function isTimestampKey(normalizedKey) {
    if (!normalizedKey) return false;
    if (normalizedKey === 'timestamp' || normalizedKey === 'lasttimestamp') return true;

    if (/(update|updated|save|saved|modify|modified|sync|synced|change|changed)(at|on|date|time|timestamp)?$/.test(normalizedKey)) {
      return true;
    }
    if (/(created|completed|started|finished)(at|on|date|time|timestamp)$/.test(normalizedKey)) {
      return true;
    }
    if (/^last.*(at|date|time)$/.test(normalizedKey)) {
      return true;
    }
    if (/^last(update|updated|save|saved|modify|modified|active|activity|seen|played|opened|sync|synced|change|changed|login|practice|practiced|study|studied|visit|visited)$/.test(normalizedKey)) {
      return true;
    }

    return false;
  }

  function normalizeEpoch(value) {
    if (!Number.isFinite(value)) return 0;

    let ms = value;
    if (ms > 1e15) ms = Math.floor(ms / 1e6);       // наносекунды
    else if (ms > 1e14) ms = Math.floor(ms / 1e3);  // микросекунды
    else if (ms < 1e11) ms = ms * 1000;             // секунды

    if (ms < 946684800000) return 0; // раньше 2000 года
    return Math.floor(ms);
  }

  function parseTimestamp(value) {
    if (typeof value === 'number') return normalizeEpoch(value);

    if (typeof value === 'string') {
      const text = value.trim();
      if (!text) return 0;
      if (/^\d{10,17}$/.test(text)) return normalizeEpoch(Number(text));

      const parsed = Date.parse(text);
      if (Number.isFinite(parsed) && parsed >= 946684800000) return parsed;
    }

    return 0;
  }

  function summarizeProgress(data) {
    const summary = {
      timestamp: 0,
      lessons: 0,
      words: 0,
      generic: 0
    };

    const seen = new WeakSet();

    function add(category, amount) {
      if (!Number.isFinite(amount) || amount <= 0) return;
      if (category === 'lessons') summary.lessons += amount;
      else if (category === 'words') summary.words += amount;
      else summary.generic += amount;
    }

    function considerTimestamp(value) {
      const timestamp = parseTimestamp(value);
      if (timestamp > summary.timestamp) summary.timestamp = timestamp;
    }

    function walk(value, key, depth, inheritedCategory, implicitComplete) {
      if (value == null || depth > 14) return;

      const normalizedKey = normalizeKey(key);
      if (normalizedKey && SKIP_METRIC_SCOPES.has(normalizedKey)) return;

      const ownCategory = categoryOfKey(normalizedKey);
      const category = ownCategory || inheritedCategory;
      const timestampKey = isTimestampKey(normalizedKey);
      const completionKey = isCompletionKey(normalizedKey);

      if (typeof value === 'string') {
        if (timestampKey) {
          considerTimestamp(value);
          return;
        }
        if (implicitComplete && value.trim() !== '') add(category, 1);
        return;
      }

      if (typeof value === 'number') {
        if (timestampKey) {
          considerTimestamp(value);
          return;
        }
        if (completionKey && value > 0) {
          add(category, value);
          return;
        }
        if (implicitComplete && value > 0) add(category, 1);
        return;
      }

      if (typeof value === 'boolean') {
        if (value && (completionKey || implicitComplete)) add(category, 1);
        return;
      }

      if (typeof value !== 'object') return;
      if (seen.has(value)) return;
      seen.add(value);

      if (Array.isArray(value)) {
        const collectionIsMeaningful = completionKey || !!ownCategory || implicitComplete;

        for (let index = 0; index < value.length; index += 1) {
          const item = value[index];
          if (item !== null && typeof item === 'object') {
            walk(item, '', depth + 1, category, false);
          } else {
            walk(item, '', depth + 1, category, collectionIsMeaningful);
          }
        }
        return;
      }

      const objectLooksLikeCollection = completionKey || !!ownCategory;
      const keys = Object.keys(value);

      for (let index = 0; index < keys.length; index += 1) {
        const childKey = keys[index];
        const childValue = value[childKey];
        const childNormalizedKey = normalizeKey(childKey);

        if (childValue !== null && typeof childValue === 'object') {
          walk(childValue, childKey, depth + 1, category, false);
        } else {
          const childImplicit = !isMetaKey(childNormalizedKey) &&
            (implicitComplete || objectLooksLikeCollection);
          walk(childValue, childKey, depth + 1, category, childImplicit);
        }
      }
    }

    walk(data, '', 0, null, false);
    return summary;
  }

  function hasAnyData(value) {
    if (Array.isArray(value)) return value.length > 0;
    return !!(value && typeof value === 'object' && Object.keys(value).length > 0);
  }

  function decideCloudPreference(localProgress, cloudData) {
    if (!localProgress || !localProgress.usable) {
      return {
        useCloud: true,
        reason: 'no-local',
        message: 'Локальный прогресс не найден. Загружаем данные из облака…'
      };
    }

    const localSummary = summarizeProgress(localProgress.data);
    const cloudSummary = summarizeProgress(cloudData);

    const localHasProgress = localSummary.lessons > 0 ||
      localSummary.words > 0 ||
      localSummary.generic > 0 ||
      localSummary.timestamp > 0;

    if (!localHasProgress && hasAnyData(cloudData)) {
      return {
        useCloud: true,
        reason: 'local-empty',
        message: 'В облаке есть сохранённый прогресс. Загружаем его…'
      };
    }

    if (cloudSummary.timestamp > localSummary.timestamp) {
      return {
        useCloud: true,
        reason: 'newer',
        message: 'В облаке более свежий прогресс. Загружаем его…'
      };
    }

    if (cloudSummary.lessons > localSummary.lessons) {
      return {
        useCloud: true,
        reason: 'more-lessons',
        message: 'В облаке больше пройденных уроков. Загружаем его…'
      };
    }

    if (cloudSummary.words > localSummary.words) {
      return {
        useCloud: true,
        reason: 'more-words',
        message: 'В облаке больше изученных слов. Загружаем его…'
      };
    }

    if (
      cloudSummary.generic > localSummary.generic &&
      cloudSummary.lessons >= localSummary.lessons &&
      cloudSummary.words >= localSummary.words
    ) {
      return {
        useCloud: true,
        reason: 'more-generic',
        message: 'В облаке больше пройденного материала. Загружаем его…'
      };
    }

    if (
      localSummary.timestamp > cloudSummary.timestamp ||
      localSummary.lessons > cloudSummary.lessons ||
      localSummary.words > cloudSummary.words ||
      localSummary.generic > cloudSummary.generic
    ) {
      return {
        useCloud: false,
        reason: 'local-newer',
        message: 'Локальный прогресс новее или больше облачного. Нажмите «Сохранить в облако», чтобы обновить облако.'
      };
    }

    return {
      useCloud: false,
      reason: 'same',
      message: 'Облако проверено. Прогресс синхронизирован.'
    };
  }

  // ---------------------------------------------------------------------------
  // Supabase REST
  // ---------------------------------------------------------------------------

  function progressEndpoint(cfg) {
    const baseUrl = normalizeRestUrl(cfg.url).replace(/\/progress$/i, '');
    return baseUrl.replace(/\/+$/, '') + '/progress';
  }

  function httpErrorMessage(status) {
    if (status === 401 || status === 403) {
      return 'Supabase отклонил ключ или доступ (HTTP ' + status + '). Проверьте Publishable Key и правила доступа к таблице progress.';
    }
    if (status === 404) {
      return 'Таблица progress не найдена (HTTP 404). Проверьте Supabase REST URL.';
    }
    if (status === 400 || status === 406 || status === 409 || status === 422) {
      return 'Supabase не принял запрос (HTTP ' + status + '). Проверьте таблицу progress: колонки id (text) и data (jsonb).';
    }
    if (status >= 500) {
      return 'Временная ошибка Supabase (HTTP ' + status + '). Попробуйте ещё раз позже.';
    }
    return 'Ошибка облака (HTTP ' + status + ').';
  }

  function describeCloudError(error) {
    if (error && error.name === 'CloudSyncError') return error.message;
    if (error && error.name === 'AbortError') {
      return 'Облако не ответило вовремя. Проверьте интернет и попробуйте ещё раз.';
    }
    return 'Не удалось выполнить запрос к облаку. Проверьте интернет, Supabase REST URL и Publishable Key.';
  }

  function isTransientCloudError(error) {
    if (!error) return false;
    if (error.code === 'network' || error.code === 'timeout') return true;
    return /^http_5\d\d$/.test(String(error.code || ''));
  }

  async function requestCloud(method, query, body, cfg) {
    if (typeof window.fetch !== 'function') {
      throw new CloudSyncError('Этот браузер не поддерживает запросы к облаку.', 'no-fetch');
    }
    if (!isValidHttpUrl(cfg.url)) {
      throw new CloudSyncError('Некорректный Supabase REST URL.', 'bad-url');
    }

    const url = progressEndpoint(cfg) + query;
    const headers = {
      'apikey': cfg.key,
      'Authorization': 'Bearer ' + cfg.key,
      'Content-Type': 'application/json'
    };

    const init = {
      method: method,
      headers: headers
    };

    if (method === 'GET') {
      init.cache = 'no-store';
    }
    if (body !== undefined) {
      init.body = body;
      headers.Prefer = 'resolution=merge-duplicates';
    }

    let controller = null;
    let timeoutId = null;

    if (typeof window.AbortController === 'function') {
      controller = new window.AbortController();
      init.signal = controller.signal;
      timeoutId = window.setTimeout(function () {
        try {
          controller.abort();
        } catch (error) {
          // нет действия
        }
      }, REQUEST_TIMEOUT_MS);
    }

    let response = null;
    let text = '';

    try {
      response = await window.fetch(url, init);
      text = await response.text();
    } catch (error) {
      if (
        (error && error.name === 'AbortError') ||
        (controller && controller.signal && controller.signal.aborted)
      ) {
        throw new CloudSyncError('Облако не ответило вовремя. Проверьте интернет и попробуйте ещё раз.', 'timeout');
      }
      throw new CloudSyncError('Не удалось подключиться к Supabase. Проверьте интернет и Supabase REST URL.', 'network');
    } finally {
      if (timeoutId) window.clearTimeout(timeoutId);
    }

    let payload = null;
    if (text && text.trim()) {
      try {
        payload = JSON.parse(text);
      } catch (error) {
        if (response.ok) {
          throw new CloudSyncError(
            'Облако вернуло неожиданный ответ. Проверьте Supabase REST URL и таблицу progress.',
            'bad-response'
          );
        }
      }
    }

    if (!response.ok) {
      console.warn('[CloudSync] HTTP ' + response.status, payload);
      throw new CloudSyncError(httpErrorMessage(response.status), 'http_' + response.status);
    }

    return payload;
  }

  function extractCloudData(payload) {
    if (payload == null) return null;

    let row = payload;
    if (Array.isArray(payload)) {
      if (!payload.length) return null;
      row = payload.find(function (item) {
        return item && item.id === ROW_ID;
      }) || payload[0];
    }

    if (!row || typeof row !== 'object') return null;

    let data = row;
    if (Object.prototype.hasOwnProperty.call(row, 'data')) data = row.data;
    else if (Object.prototype.hasOwnProperty.call(row, 'progress')) data = row.progress;

    if (typeof data === 'string') {
      try {
        data = JSON.parse(data);
      } catch (error) {
        return null;
      }
    }

    if (data === null || typeof data !== 'object') return null;
    return data;
  }

  function readLocalProgress() {
    const raw = getLocalValue(DATA_KEY);
    if (raw == null) {
      return { raw: null, data: null, usable: false };
    }

    try {
      const data = JSON.parse(raw);
      return {
        raw: raw,
        data: data,
        usable: data !== null && typeof data === 'object'
      };
    } catch (error) {
      return { raw: raw, data: null, usable: false };
    }
  }

  async function uploadProgressNow(cfg) {
    const localProgress = readLocalProgress();
    if (!localProgress.usable) {
      throw new CloudSyncError(
        'Локальный прогресс не найден или повреждён — отправка в облако отменена.',
        'local'
      );
    }

    const body = JSON.stringify({
      id: ROW_ID,
      data: localProgress.data
    });

    await requestCloud('POST', '?on_conflict=id', body, cfg);
  }

  function enqueueUpload(cfg) {
    const run = function () {
      return uploadProgressNow(cfg);
    };

    const task = uploadSequence.then(run, run);
    uploadSequence = task.catch(function () {
      return undefined;
    });
    return task;
  }

  function clearUploadTimer() {
    if (uploadTimer) {
      window.clearTimeout(uploadTimer);
      uploadTimer = null;
    }
  }

  function scheduleUpload(delay) {
    clearUploadTimer();
    const wait = typeof delay === 'number' ? delay : UPLOAD_DEBOUNCE_MS;

    uploadTimer = window.setTimeout(function () {
      uploadTimer = null;
      runAutoUpload();
    }, wait);
  }

  function runAutoUpload() {
    const cfg = snapshotConfig();

    if (!cfg.key) {
      setStatus('idle', MSG_NO_KEY, STATUS_TITLES.idle);
      return;
    }

    const invalid = validateCloudConfig(cfg);
    if (invalid) {
      setStatus('error', invalid.message, STATUS_TITLES.error);
      if (invalid.field === 'key' && ui.keyInput) ui.keyInput.focus();
      return;
    }

    setStatus('syncing', 'Синхронизация с облаком…', STATUS_TITLES.syncing);

    enqueueUpload(cfg).then(function () {
      retryUploadOnReconnect = false;
      setStatus('ok', savedMessage(), 'Облако: сохранено');
    }, function (error) {
      if (isTransientCloudError(error)) retryUploadOnReconnect = true;
      setStatus('error', describeCloudError(error), 'Облако: ошибка сохранения');
      console.warn('[CloudSync] Не удалось сохранить прогресс:', error && (error.message || error));
    });
  }

  // ---------------------------------------------------------------------------
  // Загрузка из облака и защита от циклов перезагрузки
  // ---------------------------------------------------------------------------

  function hashString(text) {
    let hash = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(16);
  }

  function progressSignature(raw) {
    return raw.length + ':' + hashString(raw);
  }

  function readReloadGuard() {
    try {
      const raw = window.sessionStorage.getItem(RELOAD_GUARD_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (
        parsed &&
        typeof parsed.sig === 'string' &&
        typeof parsed.at === 'number'
      ) {
        return parsed;
      }
    } catch (error) {
      // sessionStorage может быть недоступен в приватном режиме.
    }
    return null;
  }

  function reloadGuardBlocks(signature) {
    const guard = readReloadGuard();
    if (!guard) return false;
    if (guard.sig !== signature) return false;
    return Date.now() - guard.at < RELOAD_GUARD_TTL_MS;
  }

  function writeReloadGuard(signature) {
    try {
      window.sessionStorage.setItem(RELOAD_GUARD_KEY, JSON.stringify({
        sig: signature,
        at: Date.now()
      }));
    } catch (error) {
      // Нет sessionStorage — сравнение всё равно защищает от обычного цикла.
    }
  }

  function clearReloadGuard() {
    try {
      window.sessionStorage.removeItem(RELOAD_GUARD_KEY);
    } catch (error) {
      // нет действия
    }
  }

  function scheduleReload() {
    if (reloadTimer) return;
    reloadTimer = window.setTimeout(function () {
      reloadTimer = null;
      try {
        window.location.reload();
      } catch (error) {
        console.warn('[CloudSync] Не удалось перезагрузить страницу:', error && error.message);
      }
    }, 80);
  }

  function applyCloudProgress(cloudData, options) {
    const forceReload = !!(options && options.forceReload);
    const raw = JSON.stringify(cloudData);
    const signature = progressSignature(raw);

    if (!forceReload && reloadGuardBlocks(signature)) {
      return { reloaded: false, reason: 'guard' };
    }

    clearUploadTimer();

    suppressUpload = true;
    try {
      setLocalValue(DATA_KEY, raw);
    } catch (error) {
      throw new CloudSyncError(
        'Не удалось сохранить облачный прогресс в localStorage. Проверьте свободное место в браузере.',
        'storage'
      );
    } finally {
      suppressUpload = false;
    }

    writeReloadGuard(signature);
    scheduleReload();
    return { reloaded: true, reason: 'applied' };
  }

  async function autoPullFromCloud() {
    if (autoPullInFlight) return;
    autoPullInFlight = true;

    try {
      await hydrateConfigFromTelegram();

      const cfg = snapshotConfig();
      if (!cfg.key) {
        setStatus('idle', MSG_NO_KEY, STATUS_TITLES.idle);
        return;
      }

      const invalid = validateCloudConfig(cfg);
      if (invalid) {
        setStatus('error', invalid.message, STATUS_TITLES.error);
        return;
      }

      setStatus('syncing', 'Проверяем облако…', STATUS_TITLES.syncing);

      const payload = await requestCloud('GET', '?id=eq.main', undefined, cfg);
      autoPullFailed = false;

      const cloudData = extractCloudData(payload);
      if (!cloudData || !hasAnyData(cloudData)) {
        clearReloadGuard();
        const localProgress = readLocalProgress();

        if (localProgress.usable) {
          setStatus(
            'ready',
            'В облаке пока нет сохранённого прогресса. Нажмите «Сохранить в облако», чтобы загрузить его.',
            'Облако пусто'
          );
        } else {
          setStatus(
            'ready',
            'В облаке пока нет сохранённого прогресса. Начните заниматься — прогресс сохранится автоматически.',
            'Облако пусто'
          );
        }
        return;
      }

      const localProgress = readLocalProgress();
      const decision = decideCloudPreference(localProgress, cloudData);

      if (!decision.useCloud) {
        clearReloadGuard();
        const kind = decision.reason === 'same' ? 'ok' : 'ready';
        setStatus(
          kind,
          decision.message,
          kind === 'ok' ? 'Облако проверено' : 'Локальный прогресс актуальнее'
        );
        return;
      }

      setStatus('syncing', decision.message, STATUS_TITLES.syncing);

      const result = applyCloudProgress(cloudData, { forceReload: false });

      if (!result.reloaded) {
        if (result.reason === 'guard') {
          setStatus(
            'error',
            'Защита от повторной перезагрузки сработала: этот облачный прогресс уже загружался. Обновите страницу вручную.',
            'Облако: защита от цикла'
          );
        }
      }
    } catch (error) {
      if (isTransientCloudError(error)) autoPullFailed = true;
      setStatus('error', describeCloudError(error), 'Облако: ошибка загрузки');
      console.warn('[CloudSync] Не удалось проверить облако:', error && (error.message || error));
    } finally {
      autoPullInFlight = false;
    }
  }

  // ---------------------------------------------------------------------------
  // Интерфейс
  // ---------------------------------------------------------------------------

  function injectStyles() {
    if (document.getElementById('svcs-styles')) return;

    const style = document.createElement('style');
    style.id = 'svcs-styles';
    style.textContent = `
      .topbar-actions > .svcs-trigger {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        flex: 0 0 auto;
        box-sizing: border-box;
        height: 36px;
        margin: 0;
        padding: 0 10px;
        border: 1px solid rgba(0, 0, 0, .12);
        border-radius: 999px;
        background: rgba(0, 0, 0, .035);
        color: inherit;
        font: inherit;
        font-size: 12px;
        font-weight: 600;
        line-height: 1;
        white-space: nowrap;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
        touch-action: manipulation;
        transition: background .15s ease, border-color .15s ease;
      }
      .topbar-actions > .svcs-trigger:hover {
        background: rgba(0, 0, 0, .07);
        border-color: rgba(0, 0, 0, .2);
      }
      html[data-theme="dark"] .topbar-actions > .svcs-trigger {
        background: rgba(255, 255, 255, .06);
        border-color: rgba(255, 255, 255, .16);
      }
      html[data-theme="dark"] .topbar-actions > .svcs-trigger:hover {
        background: rgba(255, 255, 255, .11);
        border-color: rgba(255, 255, 255, .25);
      }
      .svcs-emoji {
        font-size: 14px;
        line-height: 1;
      }
      .svcs-dot {
        width: 7px;
        height: 7px;
        flex: 0 0 auto;
        border-radius: 50%;
        background: #9aa3af;
        box-shadow: 0 0 0 2px rgba(154, 163, 175, .16);
      }
      .svcs-trigger[data-state="ready"] .svcs-dot {
        background: #3b82f6;
        box-shadow: 0 0 0 2px rgba(59, 130, 246, .16);
      }
      .svcs-trigger[data-state="syncing"] .svcs-dot {
        background: #e0a100;
        box-shadow: 0 0 0 2px rgba(224, 161, 0, .2);
        animation: svcs-pulse 1.05s ease-in-out infinite;
      }
      .svcs-trigger[data-state="ok"] .svcs-dot {
        background: #22a06b;
        box-shadow: 0 0 0 2px rgba(34, 160, 107, .16);
      }
      .svcs-trigger[data-state="error"] .svcs-dot {
        background: #e5484d;
        box-shadow: 0 0 0 2px rgba(229, 72, 77, .16);
      }
      .svcs-trigger:focus-visible {
        outline: 2px solid #A6192E;
        outline-offset: 2px;
      }
      html[data-theme="dark"] .svcs-trigger:focus-visible {
        outline-color: #f07a8d;
      }
      .svcs-fallback {
        display: flex;
        justify-content: flex-end;
        align-items: center;
        padding: 8px 16px 0;
      }
      .svcs-overlay {
        position: fixed;
        inset: 0;
        z-index: 2147483000;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
        padding: max(16px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(16px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
        background: rgba(10, 14, 22, .55);
        -webkit-backdrop-filter: blur(4px);
        backdrop-filter: blur(4px);
      }
      .svcs-overlay[hidden] {
        display: none !important;
      }
      .svcs-dialog {
        width: min(440px, 100%);
        max-height: calc(100vh - 32px);
        max-height: calc(100dvh - 32px);
        overflow: auto;
        -webkit-overflow-scrolling: touch;
        box-sizing: border-box;
        padding: 22px;
        border: 1px solid rgba(255, 255, 255, .15);
        border-radius: 20px;
        background: #ffffff;
        color: #18202b;
        box-shadow: 0 24px 70px rgba(0, 0, 0, .35);
        font-family: inherit;
        text-align: left;
        animation: svcs-pop .18s ease-out;
      }
      .svcs-dialog *,
      .svcs-dialog *::before,
      .svcs-dialog *::after {
        box-sizing: border-box;
      }
      .svcs-dialog:focus {
        outline: none;
      }
      html[data-theme="dark"] .svcs-dialog {
        background: #1c222c;
        color: #eef2f8;
        border-color: rgba(255, 255, 255, .08);
      }
      .svcs-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 4px;
      }
      .svcs-title {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 0;
        padding-top: 4px;
        font-size: 18px;
        font-weight: 700;
        line-height: 1.25;
      }
      .svcs-close {
        appearance: none;
        -webkit-appearance: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex: 0 0 auto;
        width: 38px;
        height: 38px;
        margin: -4px -6px 0 0;
        padding: 0;
        border: 0;
        border-radius: 999px;
        background: transparent;
        color: inherit;
        opacity: .55;
        font: inherit;
        font-size: 25px;
        line-height: 1;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
      }
      .svcs-close:hover {
        opacity: 1;
        background: rgba(128, 128, 128, .12);
      }
      .svcs-desc {
        margin: 0 0 16px;
        color: #687385;
        font-size: 13px;
        line-height: 1.45;
      }
      html[data-theme="dark"] .svcs-desc {
        color: #a7b1c1;
      }
      .svcs-field {
        display: block;
        margin-bottom: 12px;
      }
      .svcs-field > span {
        display: block;
        margin-bottom: 6px;
        color: #5f6b7d;
        font-size: 12px;
        font-weight: 600;
        line-height: 1.3;
      }
      html[data-theme="dark"] .svcs-field > span {
        color: #b1bbca;
      }
      .svcs-input {
        display: block;
        width: 100%;
        min-height: 44px;
        margin: 0;
        padding: 10px 12px;
        border: 1px solid #d5dce6;
        border-radius: 12px;
        background: #f8fafc;
        color: #18202b;
        font: inherit;
        font-size: 16px;
        line-height: 1.3;
        outline: none;
        appearance: none;
        -webkit-appearance: none;
        transition: border-color .15s ease, box-shadow .15s ease, background .15s ease;
      }
      .svcs-input::placeholder {
        color: #98a2b3;
        opacity: .8;
      }
      .svcs-input:focus {
        border-color: #A6192E;
        background: #ffffff;
        box-shadow: 0 0 0 3px rgba(166, 25, 46, .14);
      }
      html[data-theme="dark"] .svcs-input {
        border-color: #3a4352;
        background: #232a35;
        color: #eef2f8;
      }
      html[data-theme="dark"] .svcs-input::placeholder {
        color: #7f8a9b;
      }
      html[data-theme="dark"] .svcs-input:focus {
        border-color: #e05a70;
        background: #1f2530;
        box-shadow: 0 0 0 3px rgba(224, 90, 112, .18);
      }
      .svcs-hint {
        margin: 2px 0 16px;
        color: #7a8595;
        font-size: 12px;
        line-height: 1.5;
      }
      html[data-theme="dark"] .svcs-hint {
        color: #98a3b3;
      }
      .svcs-actions {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
      }
      .svcs-btn {
        appearance: none;
        -webkit-appearance: none;
        min-height: 44px;
        margin: 0;
        padding: 10px 12px;
        border: 1px solid transparent;
        border-radius: 12px;
        font: inherit;
        font-size: 13px;
        font-weight: 600;
        line-height: 1.25;
        cursor: pointer;
        touch-action: manipulation;
        -webkit-tap-highlight-color: transparent;
        transition: background .15s ease, opacity .15s ease, transform .1s ease;
      }
      .svcs-btn:active {
        transform: translateY(1px);
      }
      .svcs-btn:disabled {
        opacity: .55;
        cursor: default;
        transform: none;
      }
      .svcs-btn-primary {
        background: #A6192E;
        color: #ffffff;
      }
      .svcs-btn-primary:hover:not(:disabled) {
        background: #8f1426;
      }
      .svcs-btn-secondary {
        border-color: #d9e0ea;
        background: #f1f4f8;
        color: #263041;
      }
      .svcs-btn-secondary:hover:not(:disabled) {
        background: #e8edf4;
      }
      html[data-theme="dark"] .svcs-btn-primary {
        background: #c5354c;
      }
      html[data-theme="dark"] .svcs-btn-primary:hover:not(:disabled) {
        background: #d64760;
      }
      html[data-theme="dark"] .svcs-btn-secondary {
        border-color: #3a4352;
        background: #27303d;
        color: #e7ecf4;
      }
      html[data-theme="dark"] .svcs-btn-secondary:hover:not(:disabled) {
        background: #313c4b;
      }
      .svcs-btn:focus-visible,
      .svcs-close:focus-visible {
        outline: 2px solid #A6192E;
        outline-offset: 2px;
      }
      html[data-theme="dark"] .svcs-btn:focus-visible,
      html[data-theme="dark"] .svcs-close:focus-visible {
        outline-color: #f07a8d;
      }
      .svcs-status {
        min-height: 18px;
        margin-top: 12px;
        overflow-wrap: anywhere;
        color: #677285;
        font-size: 12px;
        line-height: 1.45;
      }
      .svcs-status[data-state="ready"] {
        color: #1f5fa8;
      }
      .svcs-status[data-state="ok"] {
        color: #237a4e;
      }
      .svcs-status[data-state="error"] {
        color: #b42318;
      }
      .svcs-status[data-state="syncing"] {
        color: #946200;
      }
      html[data-theme="dark"] .svcs-status {
        color: #9ba6b6;
      }
      html[data-theme="dark"] .svcs-status[data-state="ready"] {
        color: #7db4ff;
      }
      html[data-theme="dark"] .svcs-status[data-state="ok"] {
        color: #6ed49f;
      }
      html[data-theme="dark"] .svcs-status[data-state="error"] {
        color: #ff8c8f;
      }
      html[data-theme="dark"] .svcs-status[data-state="syncing"] {
        color: #f0c36a;
      }
      @keyframes svcs-pop {
        from { opacity: 0; transform: translateY(8px) scale(.98); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }
      @keyframes svcs-pulse {
        50% { opacity: .35; }
      }
      @media (max-width: 420px) {
        .topbar-actions > .svcs-trigger {
          height: 34px;
          gap: 4px;
          padding: 0 8px;
          font-size: 11px;
        }
      }
      @media (max-width: 340px) {
        .topbar-actions > .svcs-trigger {
          width: 34px;
          padding: 0;
        }
        .topbar-actions > .svcs-trigger .svcs-label {
          display: none;
        }
      }
      @media (max-width: 380px) {
        .svcs-dialog {
          padding: 18px;
          border-radius: 18px;
        }
        .svcs-actions {
          grid-template-columns: 1fr;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .svcs-dialog,
        .svcs-trigger[data-state="syncing"] .svcs-dot {
          animation: none;
        }
        .svcs-trigger,
        .svcs-btn,
        .svcs-input {
          transition: none;
        }
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function applyStatusToUi() {
    if (ui.trigger) {
      ui.trigger.dataset.state = currentStatus.kind;
      ui.trigger.title = currentStatus.title || currentStatus.message || STATUS_TITLES.idle;
    }

    if (ui.status) {
      ui.status.dataset.state = currentStatus.kind;
      ui.status.textContent = currentStatus.message || '';
    }
  }

  function setStatus(kind, message, title) {
    currentStatus = {
      kind: kind || 'idle',
      message: message || '',
      title: title || STATUS_TITLES[kind] || STATUS_TITLES.idle
    };
    applyStatusToUi();
  }

  function createTrigger() {
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'cloudSyncOpen';
    button.className = 'svcs-trigger';
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-controls', 'cloudSyncModal');
    button.setAttribute('aria-label', 'Облако — синхронизация прогресса');
    button.innerHTML = '<span class="svcs-emoji" aria-hidden="true">☁️</span> ' +
      '<span class="svcs-label">Облако</span>' +
      '<span class="svcs-dot" aria-hidden="true"></span>';
    button.addEventListener('click', openModal);

    const actions = document.querySelector('.topbar-actions');
    if (actions) {
      const settingsMenu = actions.querySelector('.settings-menu');
      if (settingsMenu && settingsMenu.parentNode === actions) {
        actions.insertBefore(button, settingsMenu);
      } else {
        actions.appendChild(button);
      }
    } else {
      const header = document.querySelector('header');
      const holder = document.createElement('div');
      holder.className = 'svcs-fallback';
      holder.appendChild(button);

      if (header) {
        header.appendChild(holder);
      } else {
        const main = document.getElementById('app');
        if (document.body) {
          document.body.insertBefore(holder, main || document.body.firstElementChild);
        }
      }
    }

    ui.trigger = button;
  }

  function createModal() {
    const overlay = document.createElement('div');
    overlay.id = 'cloudSyncModal';
    overlay.className = 'svcs-overlay';
    overlay.hidden = true;
    overlay.innerHTML = [
      '<div class="svcs-dialog" role="dialog" aria-modal="true" aria-labelledby="svcsCloudTitle" aria-describedby="svcsCloudDesc" tabindex="-1">',
      '  <div class="svcs-head">',
      '    <div class="svcs-title" id="svcsCloudTitle"><span aria-hidden="true">☁️</span> Облако</div>',
      '    <button type="button" class="svcs-close" data-svcs-close aria-label="Закрыть настройки облака">&times;</button>',
      '  </div>',
      '  <p class="svcs-desc" id="svcsCloudDesc">Синхронизация прогресса между устройствами через Supabase.</p>',
      '  <label class="svcs-field" for="cloudSyncUrl">',
      '    <span>Supabase REST URL</span>',
      '    <input class="svcs-input" id="cloudSyncUrl" type="url" inputmode="url" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-describedby="svcsCloudHint">',
      '  </label>',
      '  <label class="svcs-field" for="cloudSyncKey">',
      '    <span>Publishable Key</span>',
      '    <input class="svcs-input" id="cloudSyncKey" type="password" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-describedby="svcsCloudHint">',
      '  </label>',
      '  <p class="svcs-hint" id="svcsCloudHint">Ключ формата sb_publishable_... хранится только в этом браузере и дублируется в Telegram CloudStorage. Настройки сохраняются автоматически.</p>',
      '  <div class="svcs-actions">',
      '    <button type="button" class="svcs-btn svcs-btn-primary" id="cloudSyncSave">Сохранить в облако</button>',
      '    <button type="button" class="svcs-btn svcs-btn-secondary" id="cloudSyncLoad">Загрузить из облака</button>',
      '  </div>',
      '  <div class="svcs-status" id="svcsCloudStatus" role="status" aria-live="polite"></div>',
      '</div>'
    ].join('\n');

    document.body.appendChild(overlay);

    ui.overlay = overlay;
    ui.dialog = overlay.querySelector('.svcs-dialog');
    ui.urlInput = overlay.querySelector('#cloudSyncUrl');
    ui.keyInput = overlay.querySelector('#cloudSyncKey');
    ui.saveBtn = overlay.querySelector('#cloudSyncSave');
    ui.loadBtn = overlay.querySelector('#cloudSyncLoad');
    ui.closeBtn = overlay.querySelector('[data-svcs-close]');
    ui.status = overlay.querySelector('#svcsCloudStatus');

    if (ui.urlInput) {
      ui.urlInput.placeholder = DEFAULT_REST_URL;
      ui.urlInput.value = config.url || DEFAULT_REST_URL;
      ui.urlInput.addEventListener('input', onConfigInput);
      ui.urlInput.addEventListener('change', function () {
        if (ui.urlInput && !ui.urlInput.value.trim()) {
          ui.urlInput.value = DEFAULT_REST_URL;
        }
        persistConfigNow({ announce: true });
      });
    }

    if (ui.keyInput) {
      ui.keyInput.placeholder = 'sb_publishable_...';
      ui.keyInput.value = config.key || '';
      ui.keyInput.addEventListener('input', onConfigInput);
      ui.keyInput.addEventListener('change', function () {
        if (ui.keyInput) ui.keyInput.value = ui.keyInput.value.trim();
        persistConfigNow({ announce: true });
      });
    }

    if (ui.closeBtn) ui.closeBtn.addEventListener('click', closeModal);
    if (ui.saveBtn) ui.saveBtn.addEventListener('click', function () { handleSaveClick(); });
    if (ui.loadBtn) ui.loadBtn.addEventListener('click', function () { handleLoadClick(); });

    overlay.addEventListener('click', function (event) {
      if (event.target === overlay) closeModal();
    });
  }

  function syncFormFromConfig(force) {
    if (!ui.urlInput || !ui.keyInput) return;

    if (force || document.activeElement !== ui.urlInput) {
      ui.urlInput.value = config.url || DEFAULT_REST_URL;
    }
    if (force || document.activeElement !== ui.keyInput) {
      ui.keyInput.value = config.key || '';
    }
  }

  function readFormConfig() {
    if (!ui.urlInput || !ui.keyInput) return snapshotConfig();

    return {
      url: normalizeRestUrl(ui.urlInput.value),
      key: String(ui.keyInput.value || '').trim()
    };
  }

  function onConfigInput() {
    if (configSaveTimer) window.clearTimeout(configSaveTimer);
    configSaveTimer = window.setTimeout(function () {
      configSaveTimer = null;
      persistConfigNow({ announce: true });
    }, CONFIG_SAVE_DEBOUNCE_MS);
  }

  function persistConfigNow(options) {
    if (configSaveTimer) {
      window.clearTimeout(configSaveTimer);
      configSaveTimer = null;
    }

    const announce = !!(options && options.announce);
    const next = readFormConfig();
    const changed = next.url !== config.url || next.key !== config.key;

    if (!changed) return config;

    config = next;

    let localSaved = true;
    try {
      setLocalValue(CONFIG_KEY, JSON.stringify({ url: config.url, key: config.key }));
    } catch (error) {
      localSaved = false;
      console.warn('[CloudSync] Не удалось сохранить настройки облака:', error && error.message);
    }

    writeConfigToTelegram(config);

    if (announce) {
      if (!localSaved) {
        setStatus(
          'error',
          'Не удалось сохранить настройки облака в этом браузере. Проверьте доступ к localStorage.',
          'Облако: ошибка настроек'
        );
      } else if (!config.key) {
        setStatus('idle', MSG_NO_KEY, STATUS_TITLES.idle);
      } else if (!isValidHttpUrl(config.url)) {
        setStatus('error', 'Проверьте Supabase REST URL.', 'Облако: проверьте URL');
      } else {
        setStatus(
          'ready',
          'Настройки сохранены. Нажмите «Сохранить в облако» или «Загрузить из облака».',
          STATUS_TITLES.ready
        );
      }
    }

    return config;
  }

  function savedMessage() {
    let time = '';
    try {
      time = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    } catch (error) {
      time = '';
    }
    return time ? 'Сохранено в облако в ' + time + '.' : 'Сохранено в облако.';
  }

  function showValidationError(invalid) {
    setStatus('error', invalid.message, 'Облако: проверьте настройки');
    const input = invalid.field === 'url' ? ui.urlInput : ui.keyInput;
    if (input) {
      try {
        input.focus({ preventScroll: true });
      } catch (error) {
        input.focus();
      }
    }
  }

  function setActionButtonsBusy(action) {
    if (!ui.saveBtn || !ui.loadBtn) return;

    ui.saveBtn.disabled = !!action;
    ui.loadBtn.disabled = !!action;
    ui.saveBtn.textContent = action === 'save' ? 'Сохраняем…' : 'Сохранить в облако';
    ui.loadBtn.textContent = action === 'load' ? 'Загружаем…' : 'Загрузить из облака';

    if (ui.overlay) ui.overlay.setAttribute('aria-busy', action ? 'true' : 'false');
  }

  async function handleSaveClick() {
    if (manualAction) return;

    persistConfigNow({ announce: false });
    const cfg = snapshotConfig();
    const invalid = validateCloudConfig(cfg);
    if (invalid) {
      showValidationError(invalid);
      return;
    }

    manualAction = 'save';
    setActionButtonsBusy('save');

    try {
      clearUploadTimer();
      setStatus('syncing', 'Сохраняем прогресс в облако…', STATUS_TITLES.syncing);
      await enqueueUpload(cfg);
      retryUploadOnReconnect = false;
      setStatus('ok', savedMessage(), 'Облако: сохранено');
    } catch (error) {
      if (isTransientCloudError(error)) retryUploadOnReconnect = true;
      setStatus('error', describeCloudError(error), 'Облако: ошибка сохранения');
      console.warn('[CloudSync] Не удалось сохранить прогресс:', error && (error.message || error));
    } finally {
      manualAction = null;
      setActionButtonsBusy(null);
    }
  }

  async function handleLoadClick() {
    if (manualAction) return;

    persistConfigNow({ announce: false });
    const cfg = snapshotConfig();
    const invalid = validateCloudConfig(cfg);
    if (invalid) {
      showValidationError(invalid);
      return;
    }

    manualAction = 'load';
    setActionButtonsBusy('load');

    try {
      setStatus('syncing', 'Загружаем прогресс из облака…', STATUS_TITLES.syncing);

      const payload = await requestCloud('GET', '?id=eq.main', undefined, cfg);
      const cloudData = extractCloudData(payload);

      if (!cloudData || !hasAnyData(cloudData)) {
        clearReloadGuard();
        setStatus(
          'ready',
          'В облаке пока нет сохранённого прогресса. Нажмите «Сохранить в облако», чтобы создать его.',
          'Облако пусто'
        );
        return;
      }

      setStatus('syncing', 'Прогресс получен из облака. Обновляем интерфейс…', STATUS_TITLES.syncing);

      const result = applyCloudProgress(cloudData, { forceReload: true });
      if (!result.reloaded) {
        setStatus(
          'error',
          'Защита от цикла перезагрузки не позволила применить данные. Обновите страницу вручную.',
          'Облако: ошибка обновления'
        );
      }
    } catch (error) {
      setStatus('error', describeCloudError(error), 'Облако: ошибка загрузки');
      console.warn('[CloudSync] Не удалось загрузить прогресс:', error && (error.message || error));
    } finally {
      manualAction = null;
      setActionButtonsBusy(null);
    }
  }

  function getFocusableElements() {
    if (!ui.dialog) return [];

    const nodes = ui.dialog.querySelectorAll(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
    );

    return Array.prototype.filter.call(nodes, function (node) {
      return node.getClientRects().length > 0;
    });
  }

  function handleModalKeydown(event) {
    if (!ui.overlay || ui.overlay.hidden) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeModal();
      return;
    }

    if (event.key !== 'Tab') return;

    const focusable = getFocusableElements();
    if (!focusable.length) {
      event.preventDefault();
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;

    if (!ui.dialog.contains(active) || active === ui.dialog) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
      return;
    }

    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function openModal() {
    if (!ui.overlay || !ui.overlay.hidden) return;

    syncFormFromConfig(true);
    lastFocusedElement = document.activeElement;
    previousBodyOverflow = document.body ? document.body.style.overflow : '';

    if (document.body) document.body.style.overflow = 'hidden';
    ui.overlay.hidden = false;
    document.addEventListener('keydown', handleModalKeydown, true);
    applyStatusToUi();

    const target = !config.key ? ui.keyInput : ui.urlInput;
    window.setTimeout(function () {
      if (!target) return;
      try {
        target.focus({ preventScroll: true });
      } catch (error) {
        target.focus();
      }
    }, 20);
  }

  function closeModal() {
    if (!ui.overlay || ui.overlay.hidden) return;

    persistConfigNow({ announce: true });

    ui.overlay.hidden = true;
    document.removeEventListener('keydown', handleModalKeydown, true);

    if (document.body) document.body.style.overflow = previousBodyOverflow;

    if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
      try {
        lastFocusedElement.focus();
      } catch (error) {
        // нет действия
      }
    }
  }

  function initUI() {
    if (ui.trigger) return;

    injectStyles();
    createTrigger();
    createModal();
    syncFormFromConfig(true);
    applyStatusToUi();
  }

  // ---------------------------------------------------------------------------
  // Запуск
  // ---------------------------------------------------------------------------

  function boot() {
    initUI();

    if (!autoPullKickedOff) {
      autoPullKickedOff = true;
      window.setTimeout(function () {
        autoPullFromCloud();
      }, 150);
    }
  }

  installStorageHook();
  injectStyles();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    window.setTimeout(boot, 0);
  }

  window.addEventListener('pageshow', function (event) {
    if (event && event.persisted) {
      autoPullFromCloud();
    }
  });

  window.addEventListener('online', function () {
    if (retryUploadOnReconnect) {
      window.setTimeout(function () {
        scheduleUpload();
      }, 800);
    }
    if (autoPullFailed) {
      window.setTimeout(function () {
        autoPullFromCloud();
      }, 1400);
    }
  });

  window.addEventListener('offline', function () {
    if (!config.key) return;
    setStatus(
      'error',
      'Нет подключения к интернету. Изменения сохранены локально и будут отправлены, когда связь появится.',
      'Облако: нет сети'
    );
  });
})();
