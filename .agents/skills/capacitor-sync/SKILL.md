---
name: capacitor-sync
description: Подготовить общий веб-пакет и синхронизировать проекты Capacitor.
---

# Синхронизация

Меняй HTML, CSS и бизнес-логику в исходниках PWA. Выполни npm run mobile:check, затем npm run mobile:sync или платформенную команду mobile:sync:ios либо mobile:sync:android. Сгенерированные mobile/dist и нативный public обновляй только скриптом. Для артефактов используй mobile:build:android или mobile:build:ios. Проверь запуск и фиксируй реальные результаты в docs/STATUS.md.

Web, iOS и Android одного выпуска используют один Git commit. Проверяй сборку mobile/dist и синхронизацию платформы перед каждой нативной сборкой. Релизные шаги описаны в docs/RELEASE.md.
