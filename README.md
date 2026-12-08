# Доп по индексам — бэкенд (NestJS)

Ветка содержит только серверную часть допа по индексам: каталог с точным фильтром по `cardinality`, постраничная выдача, сессионная лента в Redis и отдача описаний для поиска по фотографии. Интерфейс React — в отдельном репозитории `database-query-optimizer-frontend`, нативный клиент — в ветке `extras/tauri-clip`.

## Состав

| Каталог | Назначение |
|---|---|
| `database_query_optimizer/` | NestJS: REST API, TypeORM, PostgreSQL, Redis, MinIO. |
| `scripts/` | Демонстрационные данные и проверка ленты. |
| `docker-compose.yml` | PostgreSQL, Redis, MinIO для локального стенда. |

## Что относится к допу

- `GET /api/indexes` — точное сравнение `cardinality = :minCardinality`, `limit` и `offset`, `total` для пагинации.
- `GET /api/indexes/feed` — лента из набора до 100 неповторяющихся id в Redis, независимая для гостя и пользователя с сессией.
- `GET /api/indexes/clip-candidates` — страницы `id` и английских описаний (50–100 символов) для клиента, который считает эмбеддинги на устройстве.
- Составной B-tree-индекс `(status, cardinality, id)` и проверка его влияния в `scripts/`.

## Запуск

```sh
docker compose up -d
cd database_query_optimizer
npm ci
cp .env.example .env
npm run start:dev
```

API: `http://localhost:3108/api`, Swagger: `http://localhost:3108/api/docs`.
