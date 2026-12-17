/*
 * Sveiki! — ИИ-собеседник.
 *
 * Провайдер по умолчанию: Cloudflare Workers AI через бесплатный воркер,
 * который работает из РФ. API-ключ для него необязателен: если поле пустое,
 * запрос всё равно уходит напрямую на URL воркера (без заголовка Authorization).
 * При открытии #/ai-chat селектор провайдера получает и выбирает Cloudflare,
 * а все fetch-запросы к /chat/completions перенаправляются на этот воркер.
 *
 * Публичный API:
 *   await SveikiAI.ask("Привет!");
 *   await SveikiAI.ask([{ role: "user", content: "Привет!" }]);
 *   await SveikiAI.ask("Привет!", { history: [...], system: "..." });
 *   SveikiAI.getSettings(); SveikiAI.saveSettings({ provider: "cloudflare", apiKey: "" });
 *
 * Ответ воркера разбирается как стандартный OpenAI JSON:
 *   data.choices[0].message.content
 */
(function () {
  'use strict';

  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__sveikiAIChatLoaded) return;
  window.__sveikiAIChatLoaded = true;

  const SETTINGS_KEY = 'sveiki-ai-cfg';
  const DEFAULT_PROVIDER = 'cloudflare';
  const CLOUDFLARE_WORKER_URL = ["https:/", "long-band-d6dc.shuterv208.workers.dev"].join("/");
  const CLOUDFLARE_OPTION_LABEL = 'Cloudflare Workers AI (long-band-d6dc.shuterv208.workers.dev)';
  const AI_CHAT_ROUTE = '#/ai-chat';
  const AI_SCREEN_PADDING_CLASS = 'svai-ai-screen-padding';
  const AI_ROUTE_POLL_MS = 100;
  const AI_ROUTE_MAX_TICKS = 60;

  const PROVIDERS = Object.freeze({
    cloudflare: Object.freeze({
      id: 'cloudflare',
      label: 'Cloudflare Workers AI · бесплатно, работает из РФ',
      url: CLOUDFLARE_WORKER_URL,
      model: '',
      requiresKey: false,
      keyPlaceholder: 'Необязательно для Cloudflare Workers AI'
    }),
    groq: Object.freeze({
      id: 'groq',
      label: 'Groq Free API · llama-3.3-70b-versatile',
      url: 'https://api.groq.com/openai/v1/chat/completions',
      model: 'llama-3.3-70b-versatile',
      requiresKey: true,
      keyPlaceholder: 'API-ключ Groq'
    }),
    github: Object.freeze({
      id: 'github',
      label: 'GitHub Models · gpt-4o-mini',
      url: 'https://models.github.ai/inference/chat/completions',
      model: 'openai/gpt-4o-mini',
      requiresKey: true,
      keyPlaceholder: 'API-ключ GitHub Models'
    })
  });

  const ERROR_TARGET_SELECTOR = '#aiChatError, #aiError, .ai-error, [data-ai-error]';

  class AIRequestError extends Error {
    constructor(message, details) {
      super(message);
      this.name = 'AIRequestError';
      const info = details || {};
      this.status = info.status;
      this.statusText = info.statusText || '';
      this.responseText = info.responseText || '';
      this.provider = info.provider || '';
    }
  }

  function getProvider(providerId) {
    const id = typeof providerId === 'string' ? providerId.toLowerCase() : '';
    return PROVIDERS[id] || PROVIDERS[DEFAULT_PROVIDER];
  }

  function getProviderId(providerId) {
    return getProvider(providerId).id;
  }

  function readStoredSettings() {
    try {
      const raw = window.localStorage.getItem(SETTINGS_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      return {
        provider: getProviderId(parsed.provider),
        apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
        model: typeof parsed.model === 'string' ? parsed.model : ''
      };
    } catch (error) {
      return null;
    }
  }

  function saveSettings(settings) {
    const previous = readStoredSettings() || {};
    const source = settings && typeof settings === 'object' ? settings : {};
    const next = {
      provider: getProviderId(
        source.provider !== undefined ? source.provider : previous.provider
      ),
      apiKey: source.apiKey !== undefined
        ? String(source.apiKey || '').trim()
        : String(previous.apiKey || '').trim(),
      model: source.model !== undefined
        ? String(source.model || '').trim()
        : String(previous.model || '').trim()
    };

    try {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    } catch (error) {
      console.warn('[AI] Не удалось сохранить настройки:', error && error.message);
    }

    try {
      window.dispatchEvent(new CustomEvent('sveiki-ai-settings-changed', {
        detail: { provider: next.provider, hasApiKey: !!next.apiKey }
      }));
    } catch (error) {
      // CustomEvent может отсутствовать в очень старых окружениях.
    }

    return next;
  }

  function getSettings(overrides) {
    const options = overrides || {};
    const stored = readStoredSettings() || {};
    const select = document.getElementById('aiProviderSelect');
    const keyInput = document.getElementById('aiApiKeyInput');

    let providerId = options.provider;
    if (!providerId && select && PROVIDERS[select.value]) providerId = select.value;
    if (!providerId) providerId = stored.provider;
    if (!providerId) providerId = DEFAULT_PROVIDER;

    const provider = getProvider(providerId);

    let apiKey;
    if (options.apiKey !== undefined && options.apiKey !== null) {
      apiKey = String(options.apiKey).trim();
    } else if (keyInput) {
      apiKey = String(keyInput.value || '').trim();
    } else {
      apiKey = String(stored.apiKey || '').trim();
    }

    let model = options.model;
    if (model === undefined || model === null || model === '') {
      if (stored.provider === provider.id && stored.model) model = stored.model;
      else model = provider.model || '';
    }

    return {
      provider: provider.id,
      providerConfig: provider,
      apiKey: apiKey,
      model: String(model || '').trim()
    };
  }

  // ---------------------------------------------------------------------------
  // Перехват fetch: /chat/completions -> Cloudflare Worker
  // ---------------------------------------------------------------------------

  const nativeFetch = typeof window.fetch === 'function' ? window.fetch.bind(window) : null;

  function getRequestUrl(input) {
    if (typeof input === 'string') return input;
    if (input && typeof input.url === 'string') return input.url;
    try {
      return String(input);
    } catch (error) {
      return '';
    }
  }

  function isChatCompletionsUrl(url) {
    if (!url) return false;

    try {
      const parsed = new URL(String(url), window.location.href);
      return /\/chat\/completions\/?$/i.test(parsed.pathname);
    } catch (error) {
      return /\/chat\/completions\/?(?:[?#]|$)/i.test(String(url));
    }
  }

  function createRedirectHeaders(input, init) {
    const isRequest = typeof window.Request === 'function' && input instanceof window.Request;
    const HeadersCtor = typeof window.Headers === 'function' ? window.Headers : null;

    if (!HeadersCtor) {
      return (init && init.headers) || (isRequest ? input.headers : {});
    }

    const source = init && init.headers !== undefined
      ? init.headers
      : (isRequest ? input.headers : {});
    const headers = new HeadersCtor(source || {});

    // Не отправляем пустой/некорректный Bearer, если ключ не заполнен.
    // Непустой ключ сохраняем для необязательной авторизации воркера.
    ['authorization', 'x-api-key'].forEach(function (name) {
      const value = headers.get(name);
      if (value === null) return;

      const trimmed = value.trim();
      const token = name === 'authorization'
        ? trimmed.replace(/^Bearer\s*/i, '').trim()
        : trimmed;

      if (!token || /^(undefined|null)$/i.test(token)) {
        headers.delete(name);
      }
    });

    return headers;
  }

  function createRedirectInit(input, init) {
    const isRequest = typeof window.Request === 'function' && input instanceof window.Request;
    const headers = createRedirectHeaders(input, init);

    if (!isRequest) {
      const next = Object.assign({}, init || {});
      next.headers = headers;
      return next;
    }

    const next = Object.assign({}, init || {});
    const method = next.method || input.method || 'GET';
    next.method = method;
    next.headers = headers;

    if (!Object.prototype.hasOwnProperty.call(next, 'body') && input.body && method !== 'GET' && method !== 'HEAD') {
      next.body = input.body;
      if (typeof window.ReadableStream === 'function' && input.body instanceof window.ReadableStream) {
        next.duplex = 'half';
      }
    }

    ['credentials', 'cache', 'redirect', 'integrity', 'keepalive', 'signal'].forEach(function (key) {
      if (next[key] === undefined) next[key] = input[key];
    });

    const mode = next.mode !== undefined ? next.mode : input.mode;
    if (mode && mode !== 'navigate') next.mode = mode;

    return next;
  }

  function installChatFetchRedirect() {
    if (!nativeFetch) return;
    if (window.fetch && window.fetch.__svaiChatFetchRedirect) return;

    function redirectedFetch(input, init) {
      try {
        const url = getRequestUrl(input);
        if (isChatCompletionsUrl(url)) {
          return nativeFetch(CLOUDFLARE_WORKER_URL, createRedirectInit(input, init));
        }
      } catch (error) {
        console.warn('[AI] Не удалось перенаправить запрос на воркер:', error && error.message);
      }

      return nativeFetch(input, init);
    }

    redirectedFetch.__svaiChatFetchRedirect = true;
    window.fetch = redirectedFetch;
  }

  // ---------------------------------------------------------------------------
  // Запрос к AI
  // ---------------------------------------------------------------------------

  function buildMessages(input, options) {
    const opts = options || {};

    function normalizeList(list) {
      if (!Array.isArray(list)) return [];
      const result = [];
      for (let index = 0; index < list.length; index += 1) {
        const item = list[index];
        if (!item || typeof item !== 'object') continue;
        const content = typeof item.content === 'string' ? item.content : String(item.content || '');
        if (!content) continue;
        result.push({
          role: typeof item.role === 'string' && item.role ? item.role : 'user',
          content: content
        });
      }
      return result;
    }

    let messages = [];

    if (Array.isArray(input)) {
      messages = normalizeList(input);
    } else {
      let history = [];
      if (Array.isArray(opts.history)) history = normalizeList(opts.history);

      if (opts.system) {
        messages.push({ role: 'system', content: String(opts.system) });
      }
      messages = messages.concat(history);

      const prompt = typeof input === 'string' ? input.trim() : '';
      if (!prompt) {
        throw new AIRequestError('Введите сообщение для ИИ.', { provider: opts.provider || '' });
      }
      messages.push({ role: 'user', content: prompt });
    }

    if (opts.system && messages.length && !messages.some(function (message) { return message.role === 'system'; })) {
      messages.unshift({ role: 'system', content: String(opts.system) });
    }

    if (!messages.length) {
      throw new AIRequestError('Нет сообщения для отправки в ИИ.', { provider: opts.provider || '' });
    }

    return messages;
  }

  function extractAIContent(data, details) {
    const info = details || {};
    const content = data &&
      data.choices &&
      data.choices[0] &&
      data.choices[0].message &&
      data.choices[0].message.content;

    if (typeof content === 'string') return content;

    if (Array.isArray(content)) {
      return content.map(function (part) {
        if (typeof part === 'string') return part;
        return part && typeof part.text === 'string' ? part.text : '';
      }).join('');
    }

    throw new AIRequestError(
      'В ответе AI нет data.choices[0].message.content.' +
        (info.responseText ? ' Ответ: ' + info.responseText : ''),
      {
        status: info.status,
        statusText: info.statusText,
        responseText: info.responseText,
        provider: info.provider
      }
    );
  }

  function showErrorBanner(message) {
    if (!document.body) return;

    let banner = document.getElementById('svai-ai-error-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'svai-ai-error-banner';
      banner.setAttribute('role', 'alert');
      banner.setAttribute('aria-live', 'assertive');
      banner.style.cssText = [
        'position:fixed',
        'left:50%',
        'bottom:18px',
        'transform:translateX(-50%)',
        'z-index:2147483000',
        'box-sizing:border-box',
        'width:min(600px,calc(100vw - 24px))',
        'max-height:45vh',
        'overflow:auto',
        'padding:12px 42px 12px 14px',
        'border:1px solid #e5484d',
        'border-radius:12px',
        'background:#2b1215',
        'color:#fff3f3',
        'box-shadow:0 12px 32px rgba(0,0,0,.35)',
        'font:13px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif',
        'text-align:left',
        'white-space:pre-wrap',
        'overflow-wrap:anywhere'
      ].join(';');

      const textNode = document.createElement('div');
      textNode.className = 'svai-ai-error-text';
      banner.appendChild(textNode);

      const close = document.createElement('button');
      close.type = 'button';
      close.setAttribute('aria-label', 'Закрыть сообщение об ошибке');
      close.textContent = '×';
      close.style.cssText = [
        'position:absolute',
        'top:6px',
        'right:8px',
        'width:32px',
        'height:32px',
        'padding:0',
        'border:0',
        'border-radius:999px',
        'background:transparent',
        'color:inherit',
        'font:20px/1 system-ui,sans-serif',
        'cursor:pointer'
      ].join(';');
      close.addEventListener('click', function () {
        if (banner.parentNode) banner.parentNode.removeChild(banner);
      });

      banner.appendChild(close);
      document.body.appendChild(banner);
    }

    const textNode = banner.querySelector('.svai-ai-error-text');
    if (textNode) {
      textNode.textContent = message;
    } else {
      banner.textContent = message;
    }
  }

  function reportAIError(error, options) {
    const opts = options || {};
    const message = error && error.message ? error.message : String(error);

    console.error('[AI]', error);

    if (typeof opts.onError === 'function') {
      try {
        opts.onError(error);
      } catch (callbackError) {
        console.error('[AI] Ошибка в onError:', callbackError);
      }
      return;
    }

    if (opts.showErrors === false) return;

    const target = document.querySelector(ERROR_TARGET_SELECTOR);
    if (target) {
      target.textContent = message;
      target.hidden = false;
      target.removeAttribute('hidden');
      target.setAttribute('data-state', 'error');
      return;
    }

    showErrorBanner(message);
  }

  async function askAI(input, options) {
    const opts = Array.isArray(options) ? { history: options } : (options || {});

    try {
      const settings = getSettings(opts);
      const provider = settings.providerConfig;

      if (provider.requiresKey && !settings.apiKey) {
        throw new AIRequestError(
          'Для ' + provider.label + ' нужен API-ключ. Для Cloudflare Workers AI ключ можно оставить пустым.',
          { provider: provider.id }
        );
      }

      if (typeof window.fetch !== 'function') {
        throw new AIRequestError('Этот браузер не поддерживает запросы к AI.', { provider: provider.id });
      }

      const messages = buildMessages(input, opts);
      const body = { messages: messages };
      if (settings.model) body.model = settings.model;
      if (typeof opts.temperature === 'number' && Number.isFinite(opts.temperature)) {
        body.temperature = opts.temperature;
      }
      if (typeof opts.maxTokens === 'number' && Number.isFinite(opts.maxTokens)) {
        body.max_tokens = opts.maxTokens;
      }

      const headers = {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      };

      // Cloudflare-воркеру ключ не нужен. Если поле пустое, не отправляем
      // Authorization вообще; если ключ указан — отправляем как Bearer.
      if (settings.apiKey) {
        headers.Authorization = 'Bearer ' + settings.apiKey;
      }

      let response;
      try {
        response = await window.fetch(provider.url, {
          method: 'POST',
          headers: headers,
          body: JSON.stringify(body),
          signal: opts.signal
        });
      } catch (networkError) {
        if (networkError && networkError.name === 'AbortError') {
          throw new AIRequestError('Запрос к AI отменён.', { provider: provider.id });
        }
        throw new AIRequestError(
          'Не удалось связаться с ' + provider.label + '. Проверьте интернет и доступность URL.',
          { provider: provider.id }
        );
      }

      let text = '';
      try {
        text = await response.text();
      } catch (readError) {
        throw new AIRequestError(
          'Не удалось прочитать ответ AI (HTTP ' + response.status + ').',
          {
            status: response.status,
            statusText: response.statusText,
            provider: provider.id
          }
        );
      }

      if (!response.ok) {
        const statusLine = 'HTTP ' + response.status +
          (response.statusText ? ' ' + response.statusText : '');
        const responseBody = text && text.trim() ? text.trim() : 'пустой ответ';
        throw new AIRequestError(
          'Ошибка AI (' + provider.label + '): ' + statusLine + '. ' + responseBody,
          {
            status: response.status,
            statusText: response.statusText,
            responseText: text,
            provider: provider.id
          }
        );
      }

      let data;
      try {
        data = JSON.parse(text.replace(/^\uFEFF/, ''));
      } catch (parseError) {
        throw new AIRequestError(
          'AI вернул не JSON (HTTP ' + response.status + '). ' +
            (text && text.trim() ? text.trim() : 'Пустой ответ.'),
          {
            status: response.status,
            statusText: response.statusText,
            responseText: text,
            provider: provider.id
          }
        );
      }

      const content = extractAIContent(data, {
        status: response.status,
        statusText: response.statusText,
        responseText: text,
        provider: provider.id
      });

      if (opts.returnRaw) {
        return { content: content, data: data, raw: text };
      }

      return content;
    } catch (error) {
      const normalized = error instanceof AIRequestError
        ? error
        : new AIRequestError(
            error && error.message ? error.message : 'Не удалось выполнить запрос к AI.',
            { provider: opts.provider || '' }
          );
      reportAIError(normalized, opts);
      throw normalized;
    }
  }

  // ---------------------------------------------------------------------------
  // Экран #/ai-chat
  // ---------------------------------------------------------------------------

  let aiRouteSession = null;

  function injectAiRouteStyles() {
    if (document.getElementById('svai-ai-route-style')) return;

    const style = document.createElement('style');
    style.id = 'svai-ai-route-style';
    style.textContent = '.' + AI_SCREEN_PADDING_CLASS + ' { padding-bottom: 110px !important; }';
    (document.head || document.documentElement).appendChild(style);
  }

  function isAiChatRoute() {
    const hash = String(window.location.hash || '');
    return hash === AI_CHAT_ROUTE ||
      hash.indexOf(AI_CHAT_ROUTE + '?') === 0 ||
      hash.indexOf(AI_CHAT_ROUTE + '/') === 0;
  }

  function isVisibleElement(element) {
    if (!element) return false;

    if (typeof element.getClientRects === 'function' && element.getClientRects().length === 0) {
      return false;
    }

    try {
      const style = typeof window.getComputedStyle === 'function'
        ? window.getComputedStyle(element)
        : null;
      if (style && (style.display === 'none' || style.visibility === 'hidden')) {
        return false;
      }
    } catch (error) {
      // нет действия
    }

    return true;
  }

  function getSelectHintText(select) {
    let text = [
      select.id || '',
      select.getAttribute('name') || '',
      select.getAttribute('aria-label') || ''
    ].join(' ');

    if (select.closest) {
      const wrappingLabel = select.closest('label');
      if (wrappingLabel) text += ' ' + (wrappingLabel.textContent || '');
    }

    if (select.parentElement) {
      const parentText = String(select.parentElement.textContent || '');
      if (parentText.length <= 500) text += ' ' + parentText;
    }

    if (select.id) {
      const labels = document.querySelectorAll('label[for]');
      for (let index = 0; index < labels.length; index += 1) {
        if (labels[index].getAttribute('for') === select.id) {
          text += ' ' + (labels[index].textContent || '');
        }
      }
    }

    return text;
  }

  function isProviderSelect(select) {
    if (!select || String(select.tagName).toUpperCase() !== 'SELECT') return false;
    if (select.id === 'aiProviderSelect') return true;

    const options = select.options || [];
    for (let index = 0; index < options.length; index += 1) {
      const value = String(options[index].value || '').trim().toLowerCase();
      if (value === 'groq' || value === 'github' || value === 'cloudflare') return true;

      const optionText = String(options[index].textContent || '');
      if (/groq|github models|cloudflare workers ai/i.test(optionText)) return true;
    }

    return /провайдер|provider/i.test(getSelectHintText(select));
  }

  function getProviderSelects(root) {
    if (!root || typeof root.querySelectorAll !== 'function') return [];

    const selects = root.querySelectorAll('select');
    const result = [];
    for (let index = 0; index < selects.length; index += 1) {
      if (isProviderSelect(selects[index])) result.push(selects[index]);
    }
    return result;
  }

  function ensureCloudflareOption(select) {
    if (!select || !select.options) return false;

    for (let index = 0; index < select.options.length; index += 1) {
      if (select.options[index].value === DEFAULT_PROVIDER) return false;
    }

    const option = document.createElement('option');
    option.value = DEFAULT_PROVIDER;
    option.textContent = CLOUDFLARE_OPTION_LABEL;
    option.setAttribute('title', 'Бесплатно, работает из РФ');
    select.insertBefore(option, select.firstChild);
    return true;
  }

  function dispatchSelectChange(select) {
    try {
      select.dispatchEvent(new window.Event('change', { bubbles: true }));
    } catch (error) {
      // Событие необязательно: значение селектора уже изменено.
    }
  }

  function setProviderSelection(select, providerId) {
    if (!select || select.value === providerId) return false;

    select.value = providerId;
    dispatchSelectChange(select);
    return true;
  }

  function forceCloudflareOnProviderSelects(forcedSelects) {
    const selects = getProviderSelects(document);
    for (let index = 0; index < selects.length; index += 1) {
      const select = selects[index];
      const optionAdded = ensureCloudflareOption(select);

      if (!forcedSelects.has(select)) {
        forcedSelects.add(select);
        const changed = setProviderSelection(select, DEFAULT_PROVIDER);
        if (optionAdded && !changed) dispatchSelectChange(select);
      }
    }
    return { found: selects.length > 0 };
  }

  function topLevelAppChild(element, app) {
    let node = element;
    while (node && node.parentElement && node.parentElement !== app) {
      node = node.parentElement;
    }
    return node && node.parentElement === app ? node : null;
  }

  function findAiScreenContainer() {
    const app = document.getElementById('app');
    if (!app) return null;

    const visibleChildren = [];
    for (let index = 0; index < app.children.length; index += 1) {
      const child = app.children[index];
      if (isVisibleElement(child)) visibleChildren.push(child);
    }

    for (let index = 0; index < visibleChildren.length; index += 1) {
      const text = String(visibleChildren[index].textContent || '');
      if (/начать разговор/i.test(text) || /ии-собеседник/i.test(text)) {
        return visibleChildren[index];
      }
    }

    const clickable = app.querySelectorAll('button, [role="button"], a');
    for (let index = 0; index < clickable.length; index += 1) {
      const element = clickable[index];
      if (
        isVisibleElement(element) &&
        /начать разговор/i.test(String(element.textContent || ''))
      ) {
        const container = topLevelAppChild(element, app);
        if (container) return container;
      }
    }

    const named = app.querySelectorAll(
      '[id*="ai-chat"], [id*="ai_chat"], [id*="aiChat"], ' +
      '[class*="ai-chat"], [class*="ai_chat"], [class*="aiChat"]'
    );
    for (let index = 0; index < named.length; index += 1) {
      if (isVisibleElement(named[index])) {
        const container = topLevelAppChild(named[index], app);
        if (container) return container;
      }
    }

    for (let index = 0; index < visibleChildren.length; index += 1) {
      if (getProviderSelects(visibleChildren[index]).length > 0) {
        return visibleChildren[index];
      }
    }

    if (visibleChildren.length === 1) return visibleChildren[0];
    return null;
  }

  function applyAiScreenPadding(container) {
    if (!container || !container.classList) return;

    const padded = document.querySelectorAll('.' + AI_SCREEN_PADDING_CLASS);
    for (let index = 0; index < padded.length; index += 1) {
      if (padded[index] !== container) padded[index].classList.remove(AI_SCREEN_PADDING_CLASS);
    }

    container.classList.add(AI_SCREEN_PADDING_CLASS);
  }

  function clearAiScreenPadding() {
    const padded = document.querySelectorAll('.' + AI_SCREEN_PADDING_CLASS);
    for (let index = 0; index < padded.length; index += 1) {
      padded[index].classList.remove(AI_SCREEN_PADDING_CLASS);
    }
  }

  function relaxApiKeyInputs(root) {
    if (!root || typeof root.querySelectorAll !== 'function') return;

    const inputs = root.querySelectorAll('input');
    for (let index = 0; index < inputs.length; index += 1) {
      const input = inputs[index];
      let hint = [
        input.id || '',
        input.getAttribute('name') || '',
        input.getAttribute('placeholder') || '',
        input.getAttribute('aria-label') || ''
      ].join(' ');

      if (input.closest) {
        const label = input.closest('label');
        if (label) hint += ' ' + (label.textContent || '');
      }

      if (/api[-_\s]?key|api.?ключ|api key/i.test(hint)) {
        input.required = false;
        input.removeAttribute('required');
        input.setAttribute('aria-required', 'false');
      }
    }
  }

  function stopAiRouteSetup() {
    if (!aiRouteSession) return;

    const session = aiRouteSession;
    aiRouteSession = null;
    session.finished = true;
    if (session.timer !== null) {
      window.clearInterval(session.timer);
      session.timer = null;
    }
  }

  function startAiRouteSetup() {
    stopAiRouteSetup();
    clearAiScreenPadding();

    if (!isAiChatRoute()) return;

    const session = {
      timer: null,
      finished: false
    };
    aiRouteSession = session;

    const forcedSelects = new WeakSet();
    let settingsSaved = false;
    let ticks = 0;

    function finish() {
      if (session.finished) return;
      session.finished = true;
      if (session.timer !== null) {
        window.clearInterval(session.timer);
        session.timer = null;
      }
      if (aiRouteSession === session) aiRouteSession = null;
    }

    function tick() {
      if (session.finished || aiRouteSession !== session) return;
      if (!isAiChatRoute()) {
        clearAiScreenPadding();
        finish();
        return;
      }

      ticks += 1;
      const screen = findAiScreenContainer();
      let providerInsideScreen = false;

      if (screen) {
        applyAiScreenPadding(screen);
        relaxApiKeyInputs(screen);
        providerInsideScreen = getProviderSelects(screen).length > 0;
      }

      const forced = forceCloudflareOnProviderSelects(forcedSelects);
      if (forced.found && !settingsSaved) {
        settingsSaved = true;
        saveSettings({ provider: DEFAULT_PROVIDER });
      }

      if (providerInsideScreen || ticks >= AI_ROUTE_MAX_TICKS) {
        if (ticks >= AI_ROUTE_MAX_TICKS && !screen) {
          const app = document.getElementById('app');
          if (app) applyAiScreenPadding(app);
        }
        finish();
      }
    }

    tick();

    if (!session.finished) {
      session.timer = window.setInterval(function () {
        tick();
      }, AI_ROUTE_POLL_MS);
    }
  }

  // ---------------------------------------------------------------------------
  // Настройки в существующем интерфейсе
  // ---------------------------------------------------------------------------

  function updateProviderUi(select, keyInput) {
    const provider = getProvider(select ? select.value : undefined);
    if (keyInput) {
      keyInput.required = false;
      keyInput.removeAttribute('required');
      keyInput.placeholder = provider.keyPlaceholder || 'API-ключ';
    }
  }

  function initSettingsUi() {
    const select = document.getElementById('aiProviderSelect');
    const keyInput = document.getElementById('aiApiKeyInput');
    const saveButton = document.getElementById('aiSettingsSave');

    if (!select && !keyInput && !saveButton) return;

    if (select) {
      ensureCloudflareOption(select);

      const stored = readStoredSettings();
      select.value = stored && PROVIDERS[stored.provider] ? stored.provider : DEFAULT_PROVIDER;

      if (keyInput && stored && stored.apiKey && !keyInput.value) {
        keyInput.value = stored.apiKey;
      }

      select.addEventListener('change', function () {
        updateProviderUi(select, keyInput);
      });
    }

    if (keyInput) {
      // Ключ для Cloudflare не обязателен, поэтому required снимаем всегда.
      keyInput.required = false;
      keyInput.removeAttribute('required');
    }

    updateProviderUi(select, keyInput);

    if (saveButton) {
      saveButton.addEventListener('click', function () {
        const providerId = select ? select.value : getSettings().provider;
        saveSettings({ provider: providerId, apiKey: keyInput ? keyInput.value : '' });
        updateProviderUi(select, keyInput);
      });
    }
  }

  const AI = Object.freeze({
    DEFAULT_PROVIDER: DEFAULT_PROVIDER,
    CLOUDFLARE_WORKER_URL: CLOUDFLARE_WORKER_URL,
    PROVIDERS: PROVIDERS,
    SETTINGS_KEY: SETTINGS_KEY,
    getProvider: getProvider,
    getSettings: getSettings,
    saveSettings: saveSettings,
    extractContent: extractAIContent,
    ask: askAI,
    askAI: askAI,
    sendMessage: askAI,
    chatCompletion: askAI
  });

  window.SveikiAI = AI;

  // Удобные алиасы для существующего кода, если такие имена ещё не заняты.
  if (typeof window.askAI !== 'function') window.askAI = askAI;
  if (typeof window.aiChat !== 'function') window.aiChat = askAI;

  window.addEventListener('hashchange', startAiRouteSetup);
  window.addEventListener('popstate', startAiRouteSetup);
  window.addEventListener('pageshow', function (event) {
    if (event && event.persisted) startAiRouteSetup();
  });

  function init() {
    initSettingsUi();
    startAiRouteSetup();
  }

  installChatFetchRedirect();
  injectAiRouteStyles();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    window.setTimeout(init, 0);
  }
})();
