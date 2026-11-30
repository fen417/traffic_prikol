# Развязка / Interchange
Статическая браузерная игра о строительстве дорог и управлении транспортом.

## Запуск
`python -m http.server 8000` → http://localhost:8000/
GitHub Pages: Settings → Pages → Deploy from a branch → main / root. Отдельный workflow проверяет игру.
Тесты: `node --test`.

## Управление
Клик — начало/конец дороги, колесо — масштаб, перетаскивание — камера.
Пробел — пауза, 1/2/3 — скорость, V — конвертация, X — снос, B/N — высота, Ctrl+Z/Y — отмена/повтор на паузе, Tab — тревоги.
Начните с соединения трёх поселений, затем запустите время.

## Статус
0.3.0 — визуальная переработка и развитие транспортных механик. См. [PROGRESS.md](PROGRESS.md) для полной матрицы готовности.

## Автопарк (v3)
Жилые дома имеют 8 машин на уровень, склады 5 грузовиков, промышленность 4. Поездки и возвраты используют постоянные идентификаторы и паузы между выездами. Старые динамические сохранения v1/v2 несовместимы; статические карты v1 поддерживаются. Парковочная геометрия предварительная.

## Экспериментальная модель перекрёстков
Кубические траектории поворотов, геометрические стоп-линии и резервирование коридоров с одновременными неконфликтующими манёврами. Сохранения v3 предыдущей модели сохраняют город, экономику и идентификаторы частного парка; активные дорожные поездки однократно возвращаются в очередь с исходной парковки. Новые сохранения v3 с trafficModel=2 продолжают движение. Это ещё не анимация въезда/выезда с парковки.

### Graphics remaster (Three.js)
Local Three.js r160 and Kenney CC0 GLB models, no CDN or build step. New terrain lighting, road ribbons, intersection surfaces, animated water, instancing, view culling and distant vehicle LOD. Legacy WebGL/2D fallback remains available. See CREDITS.md. A minibus model is used for buses; underground roads remain cutaway approximations. The 1,000-car hardware performance target has not been benchmarked.
