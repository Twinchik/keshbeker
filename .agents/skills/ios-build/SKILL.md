---
name: ios-build
description: Собрать и проверить iOS Capacitor в Xcode или iOS Simulator.
---

# iOS Capacitor

Сверь Xcode и команды в docs/MOBILE.md. Выполни npm ci, npm run check и npm run mobile:build:ios. Установи App.app через simctl и проверь старт, темы и доступ к ресурсам. Для устройства открой проект через npm run mobile:ios и выбери Personal Team в Xcode. Для TestFlight согласуй идентификатор и подпись отдельно. При ошибке читай конкретную причину из mobile/artifacts/ios-build.log.

Для production проверь MARKETING_VERSION и CURRENT_PROJECT_VERSION в собранном Info.plist. ZIP содержит приложение для симулятора. Для будущего подписанного IPA используй scripts/build-ios-ipa.sh после согласования и настройки профиля. См. docs/RELEASE.md.
