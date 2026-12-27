---
name: android-build
description: Собрать или проверить Android APK и AAB Кешбекера на Capacitor.
---

# Android Capacitor

Проверь Java 21 и Android SDK 36 по docs/MOBILE.md. Выполни npm ci, npm run check и npm run mobile:build:android. Проверь подпись APK и запуск на устройстве без сервера. Для будущего AAB используй KESHBEKER_BUILD_AAB=1. Постоянный preview-keystore храни в секретах GitHub. Согласуй релизную подпись и публикацию отдельно.

Для production действует .github/workflows/release.yml. Уточни среду android-release по docs/RELEASE.md, версию и номер сборки. Проверь подпись APK и AAB. Локальные проверки подписи выполняй одноразовым тестовым ключом.

Preview проверяй в android-build.yml. Для develop артефакт содержит Debug APK; задача использует отдельные preview-ключи или стандартную debug-подпись. Релизные ключи доступны только Android job из main в release.yml. Оба режима используют .github/actions/setup-android-build для SDK и диагностики sdkmanager.
