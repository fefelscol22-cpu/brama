# Brama Alarm

Простое Android-приложение будильник на Kotlin (Android 6.0+).

## Что умеет

- Установка времени через `TimePicker` (24-часовой формат)
- Один будильник, включается тумблером
- Использует `AlarmManager.setAlarmClock` — срабатывает даже в Doze
- При срабатывании:
  - Включается экран (full-screen intent поверх локскрина)
  - Играет системный рингтон будильника на максимальной громкости
  - Вибрация
  - Кнопка «Выключить» останавливает звук
- Запрашивает разрешения:
  - `POST_NOTIFICATIONS` (Android 13+)
  - `SCHEDULE_EXACT_ALARM` (Android 12+)
- Восстанавливает будильник после перезагрузки (`BOOT_COMPLETED`)
- Автоматически перепланируется на следующий день

## Требования

- Android Studio (Iguana или новее)
- JDK 17
- Android SDK 34

## Сборка

```bash
./gradlew :app:assembleDebug
```

APK будет в `app/build/outputs/apk/debug/app-debug.apk`.

## Установка на устройство

```bash
adb install app/build/outputs/apk/debug/app-debug.apk
```

## Структура

```
app/src/main/
├── AndroidManifest.xml
├── java/com/brama/alarm/
│   ├── MainActivity.kt        — UI: TimePicker + Switch
│   ├── AlarmScheduler.kt      — обёртка AlarmManager + SharedPreferences
│   ├── AlarmReceiver.kt       — приёмник срабатывания
│   ├── AlarmRingActivity.kt   — экран при звонке
│   ├── AlarmSoundService.kt   — foreground-сервис со звуком/вибрацией
│   └── BootReceiver.kt        — пересоздание будильника после ребута
└── res/
    ├── layout/                — activity_main.xml, activity_ring.xml
    ├── values/                — strings, themes, colors
    ├── drawable/              — иконка переднего плана
    └── mipmap-*/              — launcher icons
```

## Минимальные SDK

- `minSdk = 23` (Android 6.0)
- `targetSdk = 34` (Android 14)
