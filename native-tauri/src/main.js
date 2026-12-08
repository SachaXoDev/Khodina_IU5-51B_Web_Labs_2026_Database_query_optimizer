import './style.css';
import { catalog, detail, feed, PAGE_SIZE, thumbnail } from './api.js';
import { imageSearch } from './image-search.js';

const app = document.querySelector('#app');

/* телефон 390x844 вписывается в окно масштабом: форма остаётся вытянутой */
function fitPhone() {
  const scale = Math.min(1, (window.innerWidth - 24) / 414, (window.innerHeight - 24) / 868);
  document.documentElement.style.setProperty('--phone-scale', Math.max(0.4, scale).toFixed(3));
}
fitPhone();
window.addEventListener('resize', fitPhone);

const formatNumber = new Intl.NumberFormat('ru-RU').format;

const MOCK_ITEMS = [
  { id: 1, indexName: 'idx_users_email', tableName: 'users', columnName: 'email', indexType: 'B-Tree', cardinality: 120000, shortDescription: 'Точный поиск пользователя по адресу электронной почты.', fullDescription: 'Составной B-tree по email сокращает время входа и проверки уникальности адреса.', likesCount: 14, imageUrl: '', mockImage: '/media/index_users_email.jpg' },
  { id: 2, indexName: 'idx_orders_created_at', tableName: 'orders', columnName: 'created_at', indexType: 'BRIN', cardinality: 2500000, shortDescription: 'Диапазонный отбор заказов по дате создания.', fullDescription: 'BRIN хранит минимальные и максимальные значения блоков и ускоряет отчёты за период.', likesCount: 9, imageUrl: '' },
  { id: 3, indexName: 'idx_products_sku', tableName: 'products', columnName: 'sku', indexType: 'Hash', cardinality: 85000, shortDescription: 'Проверка артикула товара при загрузке каталога.', fullDescription: 'Hash-индекс даёт быстрый доступ по точному значению артикула.', likesCount: 7, imageUrl: '' },
  { id: 4, indexName: 'idx_logs_timestamp', tableName: 'logs', columnName: 'timestamp', indexType: 'BRIN', cardinality: 5000000, shortDescription: 'Выборка журналов за интервал времени.', fullDescription: 'BRIN уменьшает объём чтения при больших диапазонах дат.', likesCount: 5, imageUrl: '' },
  { id: 5, indexName: 'idx_analytics_event_date', tableName: 'analytics_event', columnName: 'event_date', indexType: 'B-Tree', cardinality: 3000000, shortDescription: 'Группировка событий аналитики по дате.', fullDescription: 'B-tree поддерживает сортировку и диапазонные условия по дате события.', likesCount: 11, imageUrl: '' },
  { id: 6, indexName: 'idx_orders_customer_id', tableName: 'orders', columnName: 'customer_id', indexType: 'B-Tree', cardinality: 10000, shortDescription: 'История заказов клиента по идентификатору.', fullDescription: 'Индекс по customer_id ускоряет выборку заказов конкретного клиента.', likesCount: 3, imageUrl: '' },
];

let feedCurrent = null;
let feedBatchSize = 0;
let feedBusy = false;
let feedRun;
let listRun;
let detailRun;
let offset = 0;
let applied = { minCardinality: '' };
let currentView = 'feed';

/* --- контейнеры страниц --- */
const feedPage = document.createElement('main');
feedPage.className = 'vibes-feed-container';

const listPage = document.createElement('div');
listPage.className = 'page-wrap';
listPage.innerHTML = `
  <header class="mobile-header">
    <div class="header-logo-group">
      <span class="brand-logo-text">DB OPTIMIZER</span>
      <span class="header-pipe" aria-hidden="true">|</span>
      <span class="service-name">Каталог индексов</span>
    </div>
  </header>
  <main class="page-scrollable">
    <div class="content-padding">
      <form class="filter-cardinality-box" aria-label="Поиск по cardinality">
        <div class="search-form-row">
          <div class="search-input-box">
            <input class="search-input-field" id="num-query" name="minCardinality" type="number"
                   min="0" max="10000000" step="1" placeholder="Поиск по cardinality..." />
          </div>
          <button class="btn-search-action" type="submit">Найти</button>
        </div>
        <div class="slider-row">
          <input id="slider-query" class="cardinality-range-slider" type="range"
                 min="0" max="5000000" step="50000" value="0" />
          <div class="slider-scale-labels"><span>0</span><span>1.5M</span><span>3M</span><span>5M+</span></div>
        </div>
        <button type="button" class="catalog-reset">Сбросить фильтр</button>
      </form>
      <p class="catalog-summary" role="status"></p>
      <div class="index-grid-2col"></div>
      <nav class="catalog-pagination" aria-label="Страницы каталога" hidden>
        <button type="button" data-page="first" aria-label="Первая страница" title="Первая страница">«</button>
        <button type="button" data-page="prev">Назад</button>
        <span></span>
        <button type="button" data-page="next">Далее</button>
        <button type="button" data-page="last" aria-label="Последняя страница" title="Последняя страница">»</button>
      </nav>
    </div>
  </main>`;

const detailPage = document.createElement('main');
detailPage.className = 'vibes-feed-container';
detailPage.hidden = true;

const addPage = document.createElement('main');
addPage.className = 'page-wrap';
addPage.hidden = true;
addPage.innerHTML = `
  <header class="mobile-header">
    <div class="header-logo-group">
      <span class="brand-logo-text">DB OPTIMIZER</span>
      <span class="header-pipe" aria-hidden="true">|</span>
      <span class="service-name">Добавление индекса</span>
    </div>
  </header>
  <main class="page-scrollable">
    <div class="content-padding">
      <div class="guest-note">
        <h2>Добавление недоступно в гостевом клиенте</h2>
        <p>Приложение работает без входа: оно не создаёт черновики, не публикует и не удаляет индексы.
          Форма добавления доступна автору в веб-приложении после входа.</p>
        <a class="guest-note-link" href="#/catalog">Открыть плитку</a>
      </div>
    </div>
  </main>`;

const loginPage = document.createElement('main');
loginPage.className = 'page-wrap';
loginPage.hidden = true;
loginPage.innerHTML = `
  <header class="mobile-header">
    <div class="header-logo-group">
      <span class="brand-logo-text">DB OPTIMIZER</span>
      <span class="header-pipe" aria-hidden="true">|</span>
      <span class="service-name">Вход</span>
    </div>
  </header>
  <main class="page-scrollable">
    <div class="content-padding">
      <div class="guest-note">
        <h2>Вход выполняется в веб-приложении</h2>
        <p>Гостевой клиент только читает опубликованные индексы: сессии, профиль и изменение данных
          остаются в веб-интерфейсе.</p>
        <a class="guest-note-link" href="#/catalog">Открыть плитку</a>
      </div>
    </div>
  </main>`;

app.append(feedPage, listPage, detailPage, addPage, loginPage);

// Поиск по фото (SigLIP) — верхний раздел страницы плитки.
listPage.querySelector('.content-padding').prepend(imageSearch());

const filters = listPage.querySelector('.filter-cardinality-box');
const listSummary = listPage.querySelector('.catalog-summary');
const grid = listPage.querySelector('.index-grid-2col');
const pager = listPage.querySelector('.catalog-pagination');

const numberInput = filters.querySelector('#num-query');
const slider = filters.querySelector('#slider-query');
slider.addEventListener('input', () => { numberInput.value = slider.value; });
numberInput.addEventListener('input', () => {
  const value = Number(numberInput.value);
  slider.value = String(Number.isFinite(value) ? Math.min(5000000, Math.max(0, value)) : 0);
});

filters.addEventListener('submit', (event) => {
  event.preventDefault();
  const value = String(new FormData(filters).get('minCardinality') || '').trim();
  applied = { minCardinality: value };
  loadList(0);
});
filters.querySelector('.catalog-reset').addEventListener('click', () => {
  filters.reset();
  slider.value = '0';
  applied = { minCardinality: '' };
  loadList(0);
});
pager.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-page]');
  if (!button || button.disabled) return;
  const last = Math.max(0, Math.floor((listTotal - 1) / PAGE_SIZE) * PAGE_SIZE);
  const target = {
    first: 0,
    prev: Math.max(0, offset - PAGE_SIZE),
    next: offset + PAGE_SIZE,
    last,
  }[button.dataset.page];
  if (Number.isFinite(target)) loadList(target);
});

const TAB_ROUTES = { feed: '#/feed', add: '#/add', catalog: '#/catalog', login: '#/login' };
document.querySelectorAll('.tabbar button, .mobile-tabbar button').forEach((button) => {
  button.addEventListener('click', () => {
    const target = TAB_ROUTES[button.dataset.view];
    if (target && location.hash !== target) location.hash = target;
  });
});

let listTotal = 0;

/* --- лента: /api/indexes/feed, партия в Redis (как FeedPage в React) --- */
async function loadFeed() {
  dispose(feedRun);
  const run = feedRun = requestScope();
  feedCurrent = null;
  renderFeed('Загрузка ленты…');
  try {
    const result = await feed({}, run.signal);
    if (run.signal.aborted) return;
    feedCurrent = result.current;
    feedBatchSize = result.batchSize;
  } catch {
    feedCurrent = MOCK_ITEMS[0];
    feedBatchSize = MOCK_ITEMS.length;
    renderFeed('Сервер недоступен, показана демонстрационная карточка.');
    return;
  }
  renderFeed();
}

async function nextFeed() {
  if (feedBusy) return;
  feedBusy = true;
  const controller = new AbortController();
  try {
    const result = await feed({ id: feedCurrent?.id, next: true }, controller.signal);
    feedCurrent = result.current;
    feedBatchSize = result.batchSize;
    if (!feedCurrent) {
      renderFeed('Индекс больше недоступен.', { links: true });
      return;
    }
    renderFeed();
  } catch {
    renderFeed('Не удалось получить следующую карточку.');
  } finally {
    feedBusy = false;
  }
}

function renderFeed(message = '', { links = false } = {}) {
  if (!feedCurrent) {
    feedPage.replaceChildren(emptyState(message || 'В ленте пока нет опубликованных индексов.', links));
    return;
  }
  feedPage.replaceChildren(presentation(feedCurrent, {
    onNext: nextFeed,
    detailsHref: `#/indexes/${feedCurrent.id}`,
  }));
}

/* --- каталог --- */
async function loadList(pageOffset) {
  dispose(listRun);
  const run = listRun = requestScope();
  grid.replaceChildren();
  pager.hidden = true;
  listSummary.classList.remove('error');
  listSummary.textContent = 'Загрузка каталога…';
  try {
    const { items, total } = await catalog({ ...applied, offset: pageOffset }, run.signal);
    if (run.signal.aborted) return;
    if (total > 0 && pageOffset >= total) {
      loadList(Math.floor((total - 1) / PAGE_SIZE) * PAGE_SIZE);
      return;
    }
    offset = pageOffset;
    listTotal = total;
    if (total === 0 || items.length === 0) {
      listSummary.textContent = 'Нет индексов по заданным фильтрам.';
      return;
    }
    listSummary.textContent = `Найдено: ${formatNumber(total)} · Показано ${formatNumber(offset + 1)}–${formatNumber(offset + items.length)}`;
    grid.append(...items.map((item) => tile(item, run)));
    const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
    pager.hidden = lastPage <= 1;
    pager.querySelector('[data-page="first"]').disabled = offset === 0;
    pager.querySelector('[data-page="prev"]').disabled = offset === 0;
    pager.querySelector('[data-page="next"]').disabled = offset + PAGE_SIZE >= total;
    pager.querySelector('[data-page="last"]').disabled = offset + PAGE_SIZE >= total;
    pager.querySelector('span').textContent = `Стр. ${formatNumber(1 + offset / PAGE_SIZE)} из ${formatNumber(lastPage)}`;
  } catch {
    if (run.signal.aborted) return;
    listSummary.textContent = 'Сервер недоступен, показаны демонстрационные карточки.';
    listTotal = MOCK_ITEMS.length;
    grid.append(...MOCK_ITEMS.map((item) => tile(item, run)));
    pager.hidden = true;
  }
}

function tile(item, run) {
  const wrapper = el('article', '', 'tile-card-wrapper');
  const link = el('a', '', 'tile-card');
  link.href = `#/indexes/${item.id}`;
  const image = el('div', '', 'tile-image-wrapper');
  image.append(picture(item, run, 'tile-image'));
  const info = el('div', '', 'tile-info');
  const title = el('h2', item.indexName || 'Индекс', 'tile-title');
  title.title = item.indexName || '';
  info.append(
    title,
    el('span', [item.tableName, item.columnName].filter(Boolean).join('.'), 'tile-subtitle'),
    el('span', `Cardinality: ${formatNumber(item.cardinality || 0)}`, 'tile-time'),
  );
  link.append(image, info);
  const likes = el('span', '', 'tile-likes-badge');
  likes.setAttribute('aria-label', `Отметок «Нравится»: ${item.likesCount || 0}`);
  likes.append(el('span', '♡', ''), document.createTextNode(` ${formatNumber(item.likesCount || 0)}`));
  wrapper.append(link, likes);
  return wrapper;
}

/* --- подробности --- */
async function loadDetail(id) {
  dispose(detailRun);
  const run = detailRun = requestScope();
  detailPage.replaceChildren(emptyState('Загрузка индекса…'));
  try {
    const item = await detail(id, run.signal);
    if (run.signal.aborted) return;
    renderDetail(item);
  } catch {
    const item = feedItems.find((entry) => entry.id === id) || MOCK_ITEMS.find((entry) => entry.id === id);
    if (item) renderDetail(item);
    else detailPage.replaceChildren(emptyState('Карточка не найдена.'));
  }
}

function renderDetail(item) {
  detailPage.replaceChildren(presentation(item, { backHref: '#/catalog' }));
}

/* --- общий полноэкранный экран карточки (как в React-приложении) --- */
function presentation(item, { onNext, detailsHref, backHref } = {}) {
  const page = el('main', '', 'vibes-feed-container');

  const media = el('div', '', 'vibes-media-layer');
  const cover = picture(item, { signal: new AbortController().signal, urls: new Set() }, 'vibes-cover');
  media.append(cover, el('div', '', 'vibes-gradient-overlay'));

  const top = el('div', '', 'vibes-top-bar');
  const brand = el('div', '', 'vibes-brand');
  if (backHref) {
    const back = el('a', 'В каталог');
    back.href = backHref;
    brand.append(back);
  } else {
    brand.append(el('span', '', 'live-dot'), el('span', 'DB OPTIMIZER', 'brand-logo-text'));
  }
  top.append(brand);

  const actions = el('aside', '', 'vibes-sidebar-actions');
  actions.setAttribute('aria-label', 'Действия и параметры');
  // гостевой клиент: отметка «Нравится» только отображается, как в React при user = null
  const like = el('span', '', 'vibes-action-btn');
  like.setAttribute('aria-label', `Отметок «Нравится»: ${item.likesCount || 0}`);
  const heart = el('span', '♡', 'action-icon-circle');
  heart.setAttribute('aria-hidden', 'true');
  like.append(heart, el('span', formatNumber(item.likesCount || 0), 'action-count'));
  actions.append(like);

  if (onNext) {
    const next = el('button', '', 'vibes-action-btn');
    next.type = 'button';
    const circle = el('span', '→', 'action-icon-circle next-circle');
    circle.setAttribute('aria-hidden', 'true');
    next.append(circle, el('span', 'Далее', 'action-count next-label'));
    next.addEventListener('click', () => { onNext(); });
    actions.append(next);
  }

  const metric = el('div', '', 'vibes-side-metric');
  metric.title = 'Мощность индекса (Cardinality)';
  metric.append(el('span', 'CARDINALITY', 'side-metric-label'),
                el('span', formatNumber(item.cardinality || 0), 'side-metric-val'));
  actions.append(metric);

  // второй параметр как в лабораторных: оценочное время построения индекса
  const seconds = Number.isFinite(item.estimatedCreationTimeSec)
    ? item.estimatedCreationTimeSec
    : Math.max(1, Math.ceil((item.cardinality || 0) / 1000000));
  const time = el('div', '', 'vibes-side-metric');
  time.title = 'Оценочное время создания (1 с на 1 млн строк)';
  time.append(el('span', 'ВРЕМЯ', 'side-metric-label'), el('span', `~${seconds}s`, 'side-metric-val'));
  actions.append(time);

  const bottom = el('div', '', 'vibes-bottom-overlay');
  const tags = el('div', '', 'vibes-tags-row');
  if (item.indexType) tags.append(el('span', item.indexType, 'vibes-type-pill'));
  const table = [item.tableName, item.columnName].filter(Boolean).join('.');
  if (table) tags.append(el('span', table, 'vibes-table-pill'));
  bottom.append(tags, el('h1', item.indexName || 'Индекс', 'vibes-title'));

  const description = item.fullDescription || item.shortDescription;
  if (description) {
    const wrapper = el('div', '', 'vibes-desc-wrapper');
    const text = el('p', description, 'vibes-desc-text collapsed');
    const toggle = el('button', 'Развернуть', 'desc-toggle-btn');
    toggle.type = 'button';
    toggle.setAttribute('aria-expanded', 'false');
    toggle.addEventListener('click', () => {
      const expanded = text.classList.toggle('expanded');
      text.classList.toggle('collapsed', !expanded);
      toggle.textContent = expanded ? 'Свернуть' : 'Развернуть';
      toggle.setAttribute('aria-expanded', String(expanded));
    });
    wrapper.append(text, toggle);
    bottom.append(wrapper);
  }

  if (detailsHref) {
    const link = el('a', 'Подробнее', 'preview-detail-link');
    link.href = detailsHref;
    bottom.append(link);
  }

  page.append(media, top, actions, bottom);
  return page;
}

function emptyState(text, withLinks = false) {
  const box = el('div', '', 'page-state');
  box.append(el('p', text));
  if (withLinks) {
    const feed = el('a', 'Обновить ленту');
    feed.href = '#/feed';
    const catalog = el('a', 'Открыть каталог');
    catalog.href = '#/catalog';
    box.append(feed, catalog);
  }
  return box;
}

/* --- изображения: как IndexImage в React (fallback на DefaultImage) --- */
const FALLBACK_IMAGE = '/DefaultImage.jpg';

function picture(item, run, className) {
  const image = el('img', '', className);
  image.alt = `Иллюстрация к индексу ${item.indexName}`;
  image.loading = 'lazy';
  const useFallback = () => {
    // в ленте обложку-заглушку не показываем: остаётся тёмный фон с подсветкой
    if (className.includes('vibes-cover')) { image.remove(); return; }
    image.src = FALLBACK_IMAGE;
    image.classList.add('is-fallback');
  };
  useFallback();
  image.addEventListener('error', () => {
    if (image.src.endsWith(FALLBACK_IMAGE)) return;      // уже заглушка
    useFallback();
  });
  if (!item.imageUrl) return image;
  (async () => {
    try {
      const blob = await thumbnail(item.imageUrl, run.signal);
      if (run.signal.aborted) return;
      const src = URL.createObjectURL(blob);
      run.urls.add(src);
      image.src = src;
      image.classList.remove('is-fallback');
    } catch { /* остаётся обложка или заглушка */ }
  })();
  return image;
}

function requestScope() {
  const controller = new AbortController();
  return { controller, signal: controller.signal, urls: new Set() };
}

function dispose(run) {
  if (!run) return;
  run.controller.abort();
  for (const url of run.urls) URL.revokeObjectURL(url);
  run.urls.clear();
}

function el(tag, text = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

/* --- переключение экранов --- */
function showView(view) {
  currentView = view;
  feedPage.hidden = view !== 'feed';
  listPage.hidden = view !== 'catalog';
  detailPage.hidden = view !== 'detail';
  addPage.hidden = view !== 'add';
  loginPage.hidden = view !== 'login';
  const activeTab = view === 'detail' ? 'catalog' : view;
  document.querySelectorAll('.mobile-tabbar .tab-item').forEach((button) => {
    button.classList.toggle('active', button.dataset.view === activeTab);
  });
  window.scrollTo(0, 0);
}

function route() {
  const hash = location.hash || '#/feed';
  const match = /^#\/indexes\/(\d+)$/.exec(hash);
  if (hash === '#/add') {
    showView('add');
    return;
  }
  if (hash === '#/login') {
    showView('login');
    return;
  }
  if (hash === '#/catalog' || hash === '#/' || hash === '#/tile') {
    showView('catalog');
    if (!listRun) loadList(0);
    return;
  }
  if (match) {
    showView('detail');
    loadDetail(Number(match[1]));
    return;
  }
  showView('feed');
  if (!feedCurrent) loadFeed();
}

window.addEventListener('hashchange', route);
// необязательная стартовая страница для демонстрации: VITE_START_ROUTE="#/indexes/1"
if (!location.hash && import.meta.env.VITE_START_ROUTE) location.hash = import.meta.env.VITE_START_ROUTE;
route();