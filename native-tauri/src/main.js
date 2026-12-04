import './style.css';
import { catalog, detail, PAGE_SIZE, thumbnail } from './api.js';
import { imageSearch } from './image-search.js';

const app = document.querySelector('#app');
const formatNumber = new Intl.NumberFormat('ru-RU').format;

const MOCK_ITEMS = [
  { id: 1, indexName: 'idx_users_email', tableName: 'users', columnName: 'email', indexType: 'B-Tree', cardinality: 120000, shortDescription: 'Точный поиск пользователя по адресу электронной почты.', fullDescription: 'Составной B-tree по email сокращает время входа и проверки уникальности адреса.', likesCount: 14, imageUrl: '', mockImage: '/media/index_users_email.jpg' },
  { id: 2, indexName: 'idx_orders_created_at', tableName: 'orders', columnName: 'created_at', indexType: 'BRIN', cardinality: 2500000, shortDescription: 'Диапазонный отбор заказов по дате создания.', fullDescription: 'BRIN хранит минимальные и максимальные значения блоков и ускоряет отчёты за период.', likesCount: 9, imageUrl: '' },
  { id: 3, indexName: 'idx_products_sku', tableName: 'products', columnName: 'sku', indexType: 'Hash', cardinality: 85000, shortDescription: 'Проверка артикула товара при загрузке каталога.', fullDescription: 'Hash-индекс даёт быстрый доступ по точному значению артикула.', likesCount: 7, imageUrl: '' },
  { id: 4, indexName: 'idx_logs_timestamp', tableName: 'logs', columnName: 'timestamp', indexType: 'BRIN', cardinality: 5000000, shortDescription: 'Выборка журналов за интервал времени.', fullDescription: 'BRIN уменьшает объём чтения при больших диапазонах дат.', likesCount: 5, imageUrl: '' },
  { id: 5, indexName: 'idx_analytics_event_date', tableName: 'analytics_event', columnName: 'event_date', indexType: 'B-Tree', cardinality: 3000000, shortDescription: 'Группировка событий аналитики по дате.', fullDescription: 'B-tree поддерживает сортировку и диапазонные условия по дате события.', likesCount: 11, imageUrl: '' },
  { id: 6, indexName: 'idx_orders_customer_id', tableName: 'orders', columnName: 'customer_id', indexType: 'B-Tree', cardinality: 10000, shortDescription: 'История заказов клиента по идентификатору.', fullDescription: 'Индекс по customer_id ускоряет выборку заказов конкретного клиента.', likesCount: 3, imageUrl: '' },
];

let feedItems = [];
let feedIndex = 0;
let liked = new Set();
let feedRun;
let listRun;
let detailRun;
let offset = 0;
let applied = { search: '', indexType: '', minCardinality: '' };
let currentView = 'feed';

const feedPage = document.createElement('section');
feedPage.className = 'view feed-view';
const listPage = document.createElement('section');
listPage.className = 'view catalog-view';
listPage.innerHTML = `
  <div class="section-head"><h2>Каталог индексов</h2><p class="message" role="status"></p></div>
  <form class="surface controls filters" aria-label="Фильтры каталога">
    <label>Поиск<input name="search" type="search" maxlength="150" placeholder="Название или таблица"></label>
    <label>Тип<select name="indexType">
      <option value="">Любой</option><option>B-Tree</option><option>BRIN</option><option value="Hash">Hash</option><option>GIN</option>
    </select></label>
    <label>Число строк<input name="minCardinality" type="number" min="0" max="2147483647" step="1" placeholder="Точно"></label>
    <button type="submit" class="primary">Найти</button>
    <button type="reset">Сбросить</button>
  </form>
  <div class="catalog-grid"></div>
  <nav class="pager" aria-label="Страницы каталога" hidden>
    <button type="button">Назад</button><span></span><button type="button">Далее</button>
  </nav>`;
const detailPage = document.createElement('section');
detailPage.className = 'view detail-view';
detailPage.hidden = true;
const clipPage = document.createElement('section');
clipPage.className = 'view clip-view';
clipPage.hidden = true;
app.append(feedPage, listPage, detailPage, clipPage);

const filters = listPage.querySelector('.filters');
const listStatus = listPage.querySelector('.section-head .message');
const grid = listPage.querySelector('.catalog-grid');
const pager = listPage.querySelector('.pager');
const [previous, next] = pager.querySelectorAll('button');

filters.addEventListener('submit', (event) => {
  event.preventDefault();
  const fields = new FormData(filters);
  applied = Object.fromEntries([...fields].map(([key, value]) => [key, value.trim()]));
  loadList(0);
});
filters.addEventListener('reset', () => {
  applied = { search: '', indexType: '', minCardinality: '' };
  loadList(0);
});
previous.addEventListener('click', () => loadList(Math.max(0, offset - PAGE_SIZE)));
next.addEventListener('click', () => loadList(offset + PAGE_SIZE));

document.querySelector('#clip-open').addEventListener('click', () => { location.hash = '#/clip'; });
document.querySelectorAll('.tabbar button').forEach((button) => {
  button.addEventListener('click', () => {
    const view = button.dataset.view;
    if (view === 'catalog') location.hash = '#/catalog';
    if (view === 'feed') location.hash = '#/feed';
    if (view === 'create' || view === 'login') return;
  });
});

async function loadFeed() {
  dispose(feedRun);
  const run = feedRun = requestScope();
  feedItems = [];
  feedIndex = 0;
  renderFeed('Загрузка ленты…');
  try {
    const page = await catalog({ search: '', indexType: '', minCardinality: '', offset: 0 }, run.signal);
    if (run.signal.aborted) return;
    feedItems = page.items?.length ? page.items : MOCK_ITEMS;
  } catch {
    feedItems = MOCK_ITEMS;
  }
  renderFeed();
}

function renderFeed(message = '') {
  const item = feedItems[feedIndex];
  if (!item) {
    feedPage.replaceChildren(el('p', message || 'В ленте пока нет карточек.', 'message'));
    return;
  }
  const card = el('article', '', 'feed-card');
  const visual = el('div', '', 'feed-visual');
  if (item.imageUrl) fillPicture(visual, item);
  else if (item.mockImage) {
    const image = el('img');
    image.src = item.mockImage;
    image.alt = `Иллюстрация к индексу ${item.indexName}`;
    visual.append(image);
  }
  const overlay = el('div', '', 'feed-overlay');
  const meta = el('p', [item.tableName, item.columnName].filter(Boolean).join('.'), 'mono feed-table');
  const title = el('h2', item.indexName || 'Индекс');
  const desc = el('p', item.fullDescription || item.shortDescription || 'Описания нет.', 'feed-description');
  const expand = el('button', 'Развернуть', 'link-button');
  expand.type = 'button';
  expand.addEventListener('click', () => {
    desc.classList.toggle('expanded');
    expand.textContent = desc.classList.contains('expanded') ? 'Свернуть' : 'Развернуть';
  });
  overlay.append(el('span', item.indexType || 'Индекс', 'badge'), meta, title, desc, expand);
  const actions = el('aside', '', 'feed-actions');
  const like = el('button', `♥ ${formatNumber(item.likesCount || 0)}`, 'round-action');
  like.type = 'button';
  like.classList.toggle('liked', liked.has(item.id));
  like.addEventListener('click', () => {
    if (liked.has(item.id)) liked.delete(item.id); else liked.add(item.id);
    like.classList.toggle('liked', liked.has(item.id));
    like.textContent = `♥ ${formatNumber((item.likesCount || 0) + (liked.has(item.id) ? 1 : 0))}`;
  });
  const nextButton = el('button', '→', 'round-action');
  nextButton.type = 'button';
  nextButton.setAttribute('aria-label', 'Следующая карточка');
  nextButton.addEventListener('click', () => {
    feedIndex = (feedIndex + 1) % feedItems.length;
    renderFeed();
  });
  const cardinality = el('span', `CARDINALITY\n${formatNumber(item.cardinality || 0)}`, 'metric');
  actions.append(like, nextButton, cardinality);
  card.append(visual, overlay, actions);
  feedPage.replaceChildren(card);
}

function fillPicture(container, item) {
  (async () => {
    try {
      const blob = await thumbnail(item.imageUrl, new AbortController().signal);
      const image = el('img');
      image.alt = `Иллюстрация к индексу ${item.indexName}`;
      image.src = URL.createObjectURL(blob);
      await image.decode();
      container.append(image);
    } catch { /* обложка остаётся */ }
  })();
}

async function loadList(pageOffset) {
  dispose(listRun);
  const run = listRun = requestScope();
  grid.replaceChildren();
  pager.hidden = true;
  listStatus.classList.remove('error');
  listStatus.textContent = 'Загрузка каталога…';
  try {
    const { items, total } = await catalog({ ...applied, offset: pageOffset }, run.signal);
    if (run.signal.aborted) return;
    if (total > 0 && pageOffset >= total) {
      loadList(Math.floor((total - 1) / PAGE_SIZE) * PAGE_SIZE);
      return;
    }
    offset = pageOffset;
    if (total === 0 || items.length === 0) {
      listStatus.textContent = 'Нет индексов по заданным фильтрам.';
      return;
    }
    listStatus.textContent = `Показано ${formatNumber(offset + 1)}–${formatNumber(offset + items.length)} из ${formatNumber(total)}`;
    grid.append(...items.map((item) => card(item, run)));
    previous.disabled = offset === 0;
    next.disabled = offset + PAGE_SIZE >= total;
    pager.querySelector('span').textContent = `Стр. ${formatNumber(1 + offset / PAGE_SIZE)} из ${formatNumber(Math.ceil(total / PAGE_SIZE))}`;
    pager.hidden = false;
  } catch (error) {
    if (!run.signal.aborted) {
      listStatus.textContent = 'Сервер недоступен, показаны демонстрационные карточки.';
      grid.append(...MOCK_ITEMS.map((item) => card(item, run)));
    }
  }
}

function card(item, run) {
  const article = el('article', '', 'card');
  const link = el('a');
  link.href = `#/indexes/${item.id}`;
  const body = el('div', '', 'card-body');
  body.append(el('p', item.indexType || 'Индекс', 'eyebrow'), el('h3', item.indexName),
    el('p', [item.tableName, item.columnName].filter(Boolean).join('.'), 'mono muted'),
    el('p', item.shortDescription || 'Краткого описания нет.', 'description'));
  link.append(picture(item, run), body);
  article.append(link);
  return article;
}

async function loadDetail(id) {
  dispose(detailRun);
  const run = detailRun = requestScope();
  const back = el('a', '← В каталог', 'back');
  back.href = '#/catalog';
  const status = el('p', 'Загрузка индекса…', 'message');
  status.setAttribute('role', 'status');
  detailPage.replaceChildren(back, status);
  back.focus();
  try {
    const item = await detail(id, run.signal);
    if (run.signal.aborted) return;
    renderDetail(item);
  } catch {
    const item = feedItems.find((entry) => entry.id === id) || MOCK_ITEMS.find((entry) => entry.id === id);
    if (item) renderDetail(item); else status.textContent = 'Карточка не найдена.';
  }
}

function renderDetail(item) {
  const title = el('div', '', 'hero detail-hero');
  title.append(el('p', item.indexType || 'Опубликованный индекс', 'eyebrow'), el('h1', item.indexName));
  const article = el('article', '', 'surface detail-body');
  const text = el('div');
  text.append(el('h2', 'Об индексе'), el('p', item.fullDescription || item.shortDescription || 'Описания нет.', 'full-description'));
  const metadata = el('dl');
  const cardinality = Number.isFinite(item.cardinality) ? formatNumber(item.cardinality) : '—';
  for (const [name, value] of [
    ['Таблица', item.tableName], ['Столбец', item.columnName], ['Тип индекса', item.indexType], ['Число строк', cardinality],
    ['Автор', item.authorUsername], ['Дата публикации', formatDate(item.publishedAt)],
    ['Лайки', Number.isFinite(item.likesCount) ? formatNumber(item.likesCount) : '—'],
  ]) metadata.append(el('dt', name), el('dd', value || '—'));
  text.append(metadata);
  article.append(picture(item, { signal: new AbortController().signal, urls: new Set() }), text);
  detailPage.replaceChildren(title, article);
}

function picture(item, run) {
  const container = el('div', '', 'picture');
  const placeholder = el('span', item.imageUrl ? 'Загрузка изображения…' : 'Нет изображения');
  container.append(placeholder);
  if (!item.imageUrl) return container;
  (async () => {
    let src;
    try {
      const blob = await thumbnail(item.imageUrl, run.signal);
      if (run.signal.aborted) return;
      src = URL.createObjectURL(blob);
      run.urls.add(src);
      const image = el('img');
      image.alt = `Иллюстрация к индексу ${item.indexName}`;
      image.decoding = 'async';
      image.src = src;
      await image.decode();
      if (!run.signal.aborted) container.replaceChildren(image);
    } catch {
      if (!run.signal.aborted) placeholder.textContent = 'Изображение недоступно';
      if (src && run.urls.delete(src)) URL.revokeObjectURL(src);
    }
  })();
  return container;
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

function formatDate(value) {
  const date = Date.parse(value);
  return Number.isFinite(date) ? new Date(date).toLocaleDateString('ru-RU') : '';
}

function el(tag, text = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function showView(view) {
  currentView = view;
  feedPage.hidden = view !== 'feed';
  listPage.hidden = view !== 'catalog' && view !== 'detail';
  detailPage.hidden = view !== 'detail';
  clipPage.hidden = view !== 'clip';
  document.querySelectorAll('.tabbar button').forEach((button) => {
    const active = (view === 'feed' && button.dataset.view === 'feed') ||
      ((view === 'catalog' || view === 'detail') && button.dataset.view === 'catalog');
    button.classList.toggle('active', active);
  });
  window.scrollTo(0, 0);
}

function route() {
  const hash = location.hash || '#/feed';
  const match = /^#\/indexes\/(\d+)$/.exec(hash);
  if (hash === '#/clip') {
    showView('clip');
    if (!clipPage.hasChildNodes()) clipPage.append(imageSearch());
    return;
  }
  if (hash === '#/catalog' || hash === '#/') {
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
  if (!feedItems.length) loadFeed();
}
window.addEventListener('hashchange', route);
route();