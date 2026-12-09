# Keshbecker

<img src="icons/icon-192.png" width="80" height="80" alt="Логотип Keshbecker">

**Keshbecker помогает выбрать банковскую карту с лучшим кешбеком для конкретной покупки.** Добавьте карты и их категории, затем введите название магазина, категорию или MCC. Приложение сравнит заданные вами условия и покажет, какой картой выгоднее оплатить покупку.

![Платформы Web, iOS и Android](https://img.shields.io/badge/Platforms-Web%20%2F%20iOS%20%2F%20Android-252535) ![Capacitor 8](https://img.shields.io/badge/Capacitor-8-1765da) ![Supabase](https://img.shields.io/badge/Supabase-Auth%20%2B%20PostgreSQL-20875e)

[Открыть веб-версию](https://twinchik.github.io/keshbeker/)

<p>
  <img src="docs/assets/screenshots/wallet-light.png" width="166" alt="Кошелёк с тремя банковскими картами в светлой теме">
  <img src="docs/assets/screenshots/search-results.png" width="166" alt="Результат сравнения банковских карт для супермаркетов">
</p>

*Кошелёк и результат поиска. Банковские условия на скриншотах вымышлены.*

## О проекте

Keshbecker пригодится тем, кто пользуется несколькими картами и каждый месяц выбирает новые категории кешбека. Например, перед оплатой в супермаркете можно ввести «Супермаркеты» и сразу сравнить проценты по своим картам. Для магазина или доставки приложение учитывает соответствующую категорию, когда она указана в справочнике или задана пользователем.

## Скриншоты

<p>
  <img src="docs/assets/screenshots/search.png" width="166" alt="Подсказки поиска по вводу названия категории">
  <img src="docs/assets/screenshots/card-editor.png" width="166" alt="Редактор карты и категорий кешбека">
</p>

*Подсказки поиска и редактор карты.*

<p>
  <img src="docs/assets/screenshots/loyalty.png" width="166" alt="Магазины и карты лояльности">
  <img src="docs/assets/screenshots/wallet-dark.png" width="166" alt="Кошелёк в тёмной теме">
</p>

*Магазины и карты лояльности, кошелёк в тёмной теме.*

<p>
  <img src="docs/assets/screenshots/ios.png" width="166" alt="Кошелёк с демонстрационными картами на iPhone 17 Simulator">
  <img src="docs/assets/screenshots/android.png" width="166" alt="Первый запуск приложения на Android Emulator">
</p>

*iOS Simulator: кошелёк с демонстрационными данными. Android Emulator: экран первого запуска.*

## Основные возможности

- **Кошелёк.** Добавление и редактирование карт, изменение порядка, категории и ставки для текущего и следующего месяца.
- **Подбор карты.** Поиск по магазину, категории или MCC, сравнение кешбека и подбор карты для оплаты или доставки.
- **Супермаркеты.** Карты лояльности и любимые категории; импорт выбранных категорий со скриншотов Дикси (зелёные галочки), Пятёрочки и Перекрёстка (зелёные плашки процентов).
- **Импорт категорий.** Tesseract.js распознаёт русский и английский текст на скриншоте локально. Извлечённые категории и проценты можно проверить перед добавлением.
- **Гостевой режим и аккаунт.** Локальное хранение данных в гостевом режиме. После входа доступны синхронизация кошелька и магазинов через Supabase и восстановление пароля.
- **Оформление.** Светлая и тёмная темы.

Точность OCR зависит от снимка. Мобильные ссылки подтверждения регистрации и восстановления пароля требуют настройки разрешённых redirect URLs в Supabase. Статус проверок описан в [docs/STATUS.md](docs/STATUS.md).

## Платформы и технологии

| Платформа | Как работает |
| --- | --- |
| Web / PWA | Веб-версия на GitHub Pages с поддержкой установки PWA |
| iOS | Нативный контейнер Capacitor со встроенными веб-ресурсами |
| Android | Нативный контейнер Capacitor со встроенными веб-ресурсами |

Все три платформы используют один интерфейс и бизнес-логику на **HTML, CSS и JavaScript**. **Supabase Auth** управляет аккаунтами, **Supabase PostgreSQL** хранит синхронизируемые данные, **Tesseract.js** распознаёт текст. Для проверок используются **Vitest**, **Playwright** и **GitHub Actions**.

Гостевой режим доступен офлайн при наличии локальных ресурсов. У браузера и мобильного контейнера отдельные хранилища. Для входа и серверной синхронизации нужна сеть.

## Архитектура

```mermaid
flowchart TD
    Web["Единый веб-исходник: HTML, CSS, JavaScript"] --> PWA["Web / PWA"]
    Web --> Dist["Подготовка mobile/dist"]
    Dist --> Cap["Capacitor"]
    Cap --> IOS["iOS"]
    Cap --> Android["Android"]
    PWA --> Supabase["Supabase Auth + PostgreSQL"]
    IOS --> Supabase
    Android --> Supabase
```

`mobile/dist/` содержит сгенерированный пакет веб-ресурсов. Capacitor переносит его в нативные проекты `mobile/ios/` и `mobile/android/`. Установленное приложение загружает интерфейс из встроенного пакета.

```text
index.html         входная точка веб-версии
css/ · js/        интерфейс и бизнес-логика
icons/            иконки приложения
mobile/           конфигурация Capacitor и нативные проекты
scripts/          подготовка ресурсов, сборки и индекс кода
tests/            unit, integration и E2E
docs/             документация и изображения
.github/workflows/ автоматические проверки и сборки
```

## Быстрый старт

Нужны Git и Node.js **22.13 или новее**. Выполните из терминала:

```bash
git clone https://github.com/Twinchik/keshbeker.git
cd keshbeker
npm ci
npm run dev
```

Откройте [http://127.0.0.1:4173](http://127.0.0.1:4173). Для подготовки встроенных ресурсов выполните `npm run mobile:prepare`. Команды синхронизации выполняют подготовку автоматически.

### iOS

На macOS нужен **Xcode 26** с установленным iOS Simulator.

```bash
npm run mobile:sync:ios
npm run mobile:ios
```

Для запуска в Xcode выберите симулятор и нажмите **Run**. Для своего iPhone подключите устройство, выберите его в Xcode и укажите **Personal Team** в **Signing & Capabilities**. При необходимости задайте уникальный bundle identifier для локальной сборки. Команда `npm run mobile:build:ios` создаёт `mobile/artifacts/keshbeker-simulator.zip` для симулятора. [Подробная инструкция](docs/MOBILE.md)

### Android

Нужны **Android Studio**, **JDK 21**, **Android SDK 36** и **Build Tools 36.0.0**. Минимальный API приложения — 24.

```bash
npm run mobile:sync:android
npm run mobile:android
```

В Android Studio выберите эмулятор или подключённый телефон и нажмите **Run**. Для сборки и установки APK через ADB:

```bash
npm run mobile:build:android
adb install -r mobile/artifacts/keshbeker-preview.apk
```

Готовый APK можно скачать на телефон и открыть из файлового менеджера, разрешив установку для этого источника. Приложение запускается самостоятельно. Для установки обновления поверх предыдущей версии нужна та же подпись. [Подробная инструкция](docs/MOBILE.md)

## Тестирование

```bash
npx playwright install chromium
npm run test:unit
npm run test:integration
npm run test:e2e
npm run mobile:check
npm run code:index:check
```

`npm run check` объединяет проверку индекса, ESLint и Vitest. Для повторения браузерных скриншотов запустите `npm run mobile:prepare` и `node scripts/capture-readme.mjs`. Скрипт использует [демонстрационные данные](tests/fixtures/readme-demo.mjs) и подменяет Supabase.

## GitHub Actions

[![CI](https://github.com/Twinchik/keshbeker/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/Twinchik/keshbeker/actions/workflows/ci.yml)

- PR в `develop` или `main` запускает CI. После успешного CI в `develop` изменения приложения собираются в **keshbeker-android-preview**. APK доступен в **Artifacts**.
- Production workflow рассчитан на `main`. После проверок он собирает подписанные APK и AAB, ZIP для iOS Simulator и веб-пакет. Публичные сборки будут доступны в [GitHub Releases](https://github.com/Twinchik/keshbeker/releases) после настройки Pages и Android-подписи.
- iOS Simulator также можно собрать вручную. Workflow Supabase keep-alive выполняется отдельно.

[Настройка релизов и подписи](docs/RELEASE.md)

## Разработка и планы

Изменяйте интерфейс и логику в `index.html`, `css/` и `js/`. Затем выполните `npm run mobile:sync`. Каталог `mobile/dist/` создаётся автоматически.

[Архитектура](docs/ARCHITECTURE.md) · [Разработка](docs/DEVELOPMENT.md) · [Мобильные сборки](docs/MOBILE.md) · [Тестирование](docs/TESTING.md) · [Карта кода](docs/CODE_MAP.md)

Ближайшие задачи включают проверку мобильных сценариев авторизации в тестовом окружении, проверку OCR и работы с фотографиями на обеих платформах, согласование постоянной подписи и идентификаторов приложений. [Дорожная карта](docs/ROADMAP.md)

## Лицензия и авторы

Репозиторий ведётся под аккаунтом **Twinchik**. Вклад участников указан в [истории коммитов](https://github.com/Twinchik/keshbeker/commits/). Отдельная лицензия проекта в репозитории отсутствует. Лицензии распространяемых зависимостей перечислены в [документации мобильной сборки](docs/MOBILE.md#данные-доступы-и-ресурсы).
