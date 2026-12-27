---
name: release-management
description: Проверить версию, подпись, пакеты и выпуск Keshbecker через GitHub Actions.
---

# Релизы Keshbecker

1. Сверь ветку, чистоту изменений и [процесс выпуска](../../../docs/RELEASE.md).
2. Проверь Conventional Commits, последний тег, npm run check и E2E. Для диагностики используй scripts/release-plan.mjs и scripts/package-release.mjs.
3. Проверь сборку из одного коммита, подписи Android, SHA256SUMS.txt, release.json и Pages. Для iOS указывай назначение ZIP для Simulator.
4. При ошибке переиспользуй draft для того же коммита. Фиксируй только проверенные результаты.
5. Выпускай через скрипты и GitHub Actions без LLM. Ручная публикация, тегирование и изменение настроек требуют согласования.

Сверь, что только Android job в release.yml для refs/heads/main и рассчитанной версии привязана к android-release. Preview после CI в develop использует Debug APK и отдельную подпись.
