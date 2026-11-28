---
name: mobile-migration
description: Развивать мобильный Кешбекер на Capacitor с общими веб-исходниками.
---

# Мобильный Кешбекер

Начни с docs/MOBILE.md и docs/STATUS.md. Изменяй интерфейс и правила в оригинальных index.html, css/ и js/. Для Capacitor используй адаптеры только для различий платформ. Запусти mobile:check и E2E PWA, затем mobile:sync и соответствующую нативную проверку. Сохраняй формат записей Supabase и разделяй результаты тестов браузера и WebView.
