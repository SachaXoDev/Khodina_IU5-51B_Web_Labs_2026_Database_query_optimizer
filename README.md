# Database Query Optimizer — бэкенд (NestJS)

Учебный каталог конфигураций индексов PostgreSQL: карточки индексов, черновики, публикация, отметки «Нравится» и лента. Репозиторий содержит только бэкенд и гостевой клиент Tauri; интерфейс React вынесен в отдельный репозиторий.

## Состав

| Каталог | Назначение |
|---|---|
| `database_query_optimizer/` | NestJS: REST API, TypeORM, PostgreSQL, Redis, MinIO. |
| `native-tauri/` | Гостевой клиент Tauri 2: лента, нижняя навигация, локальный поиск CLIP. |
| `docker-compose.yml` | PostgreSQL, Redis, MinIO и Adminer для локального стенда. |
| `lab3_postman_collection.json` | Коллекция Postman для проверки API. |

## Стек

NestJS 12, TypeScript 5, TypeORM, PostgreSQL 16, Redis 7, MinIO, Swagger/OpenAPI 3.0. Клиент Tauri 2, React-сборка в отдельном репозитории.

## Запуск

```sh
docker compose up -d
cd database_query_optimizer
npm ci
cp .env.example .env
npm run start:dev
```

API: `http://localhost:3108/api`, Swagger: `http://localhost:3108/api/docs`.

Для Tauri:

```sh
cd native-tauri
npm ci
cp .env.example .env.local
# VITE_API_URL=http://<IP-сервера>:3108
npm run tauri -- dev
```

## Основные маршруты

| Метод | URL | Назначение |
|---|---|---|
| POST | `/api/auth/register` | Регистрация. |
| POST | `/api/auth/login` | Вход, сессия Redis. |
| POST | `/api/auth/logout` | Выход. |
| GET | `/api/auth/me` | Профиль. |
| GET | `/api/indexes` | Каталог с фильтрами и пагинацией. |
| GET | `/api/indexes/feed` | Лента. |
| GET | `/api/indexes/:id` | Карточка. |
| GET | `/api/indexes/draft` | Свой черновик. |
| POST | `/api/indexes` | Создать или обновить черновик. |
| PUT | `/api/indexes/:id/publish` | Опубликовать. |
| DELETE | `/api/indexes/:id` | Логически удалить. |
| POST | `/api/indexes/:id/like` | Поставить или снять лайк. |

## Ссылки

- Фронтенд: https://github.com/SachaXoDev/database-query-optimizer-frontend
- Демо GitHub Pages: https://sachaxodev.github.io/database-query-optimizer-frontend/
- Tauri: каталог `native-tauri/` в этом репозитории.

## Дополнительное задание «Индексы»

```sh
psql -h localhost -p 5435 -U postgres -d database_optimizer_db -f scripts/demo_optimizer_seed.sql
psql -h localhost -p 5435 -U postgres -d database_optimizer_db -f scripts/demo_optimizer_benchmark.sql
```

Скрипт создаёт 120 000 карточек, включает составной B-tree по `(status, cardinality, id)` и печатает время выборки и `COUNT` до и после. Ожидаемый порядок: единицы миллисекунд после включения индекса.
