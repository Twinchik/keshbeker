# Capacitor

Приложение `dev.keshbeker.preview` использует Capacitor 8.6.3 и App Plugin 8.1.2. Для обеих платформ нужны Node.js 22 и `npm ci`. Для iOS нужен Xcode 26 и установленный Simulator. Для Android нужны JDK 21, SDK 36 и Build Tools 36.0.0; минимальный Android API — 24. Gradle 8.14.3 закреплён в wrapper.

| Команда из корня | Результат |
| --- | --- |
| `npm run mobile:prepare` | Создаёт `mobile/dist` из исходников и зависимостей lock-файла |
| `npm run mobile:check` | Генерирует пакет и проверяет ресурсы и ссылки |
| `npm run mobile:sync` | Обновляет обе платформы |
| `npm run mobile:sync:ios`, `npm run mobile:sync:android` | Обновляет выбранную платформу |
| `npm run mobile:ios`, `npm run mobile:android` | Открывает Xcode или Android Studio |
| `npm run mobile:build:ios` | Собирает и упаковывает `mobile/artifacts/keshbeker-simulator.zip` |
| `npm run mobile:build:android` | Собирает `mobile/artifacts/keshbeker-preview.apk` со встроенными ресурсами |

На macOS можно указать `DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer` для iOS. Если Android Studio уже содержит JDK 21, используй её JBR как `JAVA_HOME`. Укажи Android SDK в `ANDROID_HOME` или через `mobile/android/local.properties`.

Общий workflow Android для preview и релизов настраивает JDK 21, затем устанавливает Command-line Tools и принимает лицензии через `android-actions/setup-android`. Перед настройкой Gradle шаг **Verify Android SDK** выводит путь к `sdkmanager`, его версию и проверяет SDK 36, Build Tools 36.0.0 и совпадение `ANDROID_HOME` с `ANDROID_SDK_ROOT`.

### Установка и обновления

- **iOS Simulator.** Распакуй ZIP через `ditto -x -k mobile/artifacts/keshbeker-simulator.zip /tmp/keshbeker-sim`, затем выполни `xcrun simctl install booted /tmp/keshbeker-sim/App.app` и `xcrun simctl launch booted dev.keshbeker.preview`. Сборка использует подпись Xcode для симулятора.
- **Физический iPhone.** Выполни `npm run mobile:sync:ios` и `npm run mobile:ios`. В Xcode выбери подключённый iPhone и **Signing & Capabilities → Personal Team**, включи автоматическое управление подписью и запусти проект. Если идентификатор недоступен команде, используй уникальный идентификатор для своей локальной копии. Подпись TestFlight согласуется отдельно.
- **Android.** Выполни `adb install -r mobile/artifacts/keshbeker-preview.apk` и `adb shell am start -n dev.keshbeker.preview/.MainActivity`. Для обновления требуется та же подпись. Переход со сборки с другим сертификатом потребует управления её данными перед переустановкой.
- **CI Android.** После публикации ветки запусти **Android preview or release build** вручную для preview. Для стабильной preview-подписи настрой `ANDROID_PREVIEW_KEYSTORE_BASE64`, `ANDROID_PREVIEW_STORE_PASSWORD`, `ANDROID_PREVIEW_KEY_ALIAS` и `ANDROID_PREVIEW_KEY_PASSWORD`. При отсутствии ключа используется отладочная подпись текущего runner. Вариант `KESHBEKER_BUILD_AAB=1` формирует неподписанный AAB для будущей релизной цепочки.

### Данные, доступы и ресурсы

Для регистрации и восстановления пароля через PKCE сервер должен разрешить `keshbeker://auth` и `keshbeker://auth/recovery`. В production эти настройки не менялись. Гостевые данные Safari и Android Chrome остаются в их хранилищах. Вход и серверная синхронизация требуют сети.

Шрифты Unbounded и Onest поставляются с OFL. Supabase SDK и Capacitor поставляются с MIT, Tesseract.js, его core и исходные модели tessdata_fast — с Apache 2.0. Тексты лицензий клиентских зависимостей включены в мобильный пакет. [Лицензия моделей](https://github.com/tesseract-ocr/tessdata_fast/blob/main/LICENSE)

Подробные требования к платформам см. в [документации Capacitor](https://capacitorjs.com/docs/getting-started/environment-setup).

Production APK/AAB и Simulator ZIP используют версию из общей релизной цепочки. [Автоматизация и подпись](RELEASE.md)
