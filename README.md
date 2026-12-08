# Доп по нативному приложению — клиент Tauri 2

Ветка содержит только гостевое нативное приложение. Серверная часть (NestJS, PostgreSQL, Redis, MinIO) лежит в ветке `extras/indexes`, интерфейс React — в репозитории `database-query-optimizer-frontend`.

## Что внутри

| Путь | Назначение |
|---|---|
| `native-tauri/src/` | Интерфейс и логика клиента: лента, плитка с фильтром, «Подробнее», поиск по фото. |
| `native-tauri/src/clip-model.js` | SigLIP `Xenova/siglip-base-patch16-224`: `SiglipTextModel` + `SiglipVisionModel`, `pooler_output`, 768 измерений. |
| `native-tauri/src/clip-ranking.js` | Косинус между эмбеддингами, порог 0,10 и TopK = 1. |
| `native-tauri/src/clip.worker.js` | Инференс в Web Worker, изображение не покидает устройство. |
| `native-tauri/scripts/bundle-clip.mjs` | Кладёт веса в `public/models` для сборки без интернета. |
| `native-tauri/scripts/calibrate.mjs` | Подбор порога и TopK на размеченных фото. |
| `native-tauri/src-tauri/` | Оболочка Tauri: конфиг, capabilities с allowlist API, Rust-код. |

## Запуск

Нужен работающий API на порту 3108 (ветка `extras/indexes`).

```sh
cd native-tauri
npm ci
printf 'VITE_API_URL=http://<IP в локальной сети>:3108\n' > .env.local
VITE_BUNDLE_CLIP=1 npm run tauri -- build --bundles app
open "src-tauri/target/release/bundle/macos/Index Catalog.app"
```

Адрес API вшивается в сборку и в allowlist Tauri, поэтому при смене сети приложение пересобирается. Веса SigLIP (204 МБ) в git не хранятся: `public/models/` в `.gitignore`, файлы готовит `npm run bundle-clip`-скрипт.
