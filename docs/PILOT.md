# Familienpilot: Quellstand 0.8.2 · Build 12

## Korrektur des Regalabrufs am 30.12.2026

**138 lokale Prüfungen bestanden:** 114 Mobile-Logik-/SQLite-/PGlite-Tests, 12 Migrationstests, 10 isolierte Sync-Pilot-Proben und zwei A18-Bedienfälle in Chromium mit synthetischen HTTP-Antworten und nachgestellten Verbindungsereignissen. Der tatsächlich gebündelte Webprototyp zeigte beide API-Vorschauen ohne Aufruf der Detailansicht; die Zustimmung-aus-Probe sendete keine Anfrage. Offline-Neustart, private Fotos, bestehende Texte, Sterne und Notizen wurden geprüft. Konkurrierende automatisch abgerufene Vorschaubilder erfordern keine Konfliktwahl; manuelles Entfernen gewinnt. Migration wiederholt und Rückkehrprobe bestanden. Android/iOS/Web-Export und Versionsprüfung im Demomodus. Kein Zugriff auf produktive Konten oder Daten.

Die vollständige ältere Chromium-Suite konnte auf dem erreichbaren Rechner nicht erneut mit echter Netzwerkemulation ausgeführt werden: der normale Chromium-Pfad verweist auf eine fehlende Datei, die temporäre Headless-Shell unterstützt keine Umschaltung von `navigator.onLine`. Die neuen A18-Bedienfälle verwenden deshalb ausdrücklich synthetische Verbindungsereignisse und blockieren externe HTTP-Anfragen außerhalb der Testantworten. Keine physische Geräteabnahme und keine signierte Build-12-APK; Android-SDK und bisheriger Testschlüssel sind dort nicht eingerichtet. [Build-11-APK](https://github.com/kai-franke/yummy-rater/tree/android-0.8.1) bleibt das bisherige Testpaket.

## Historischer Quellstand 0.8.1 · Build 11

## Lokaler Gesamtprüflauf am 29.12.2026

**152 von 152 Prüfungen bestanden** am integrierten [Quellstand `cb5a668`](https://github.com/kai-franke/yummy-rater/commit/cb5a6686c553ce1c60d6ab1984655a4f3aa6fc0a) mit Node 24.24: 12 Migrationstests, 10 isolierte PGlite-Proben, 111 Mobile-Tests, 18 Chromium-Bedienfälle und ein getrennter Chromium-Kontomaskenlauf. `npm run test:pilot` exportierte außerdem Android, iOS und Web; native Bundles im **Demomodus**, nicht mit Staging-Zugang. Der kombinierte Kontomaskenlauf umfasst A7/A8/A12/A14/A15 inklusive veralteter Online-Freigaben und ausdrücklicher Änderung vor dem Speichern. Der vorherige Next.js-Buildfehler wurde behoben; Web-TypeScript und Deno Edge Function werden unabhängig geprüft.

- Galerie (Q51–Q54): Offline-Auswahl, Zuschneiden, Drehen, EXIF-Filter, private Kopie, simulierte Wiederübertragung an ein zweites Gerät, Export und Widerruf geprüft. Echte Android-/iOS-Systemdialoge, HEIC, knapper Speicher und zwei physische Geräte sind noch abzunehmen.
- Kontobindung (Q47–Q50): stabile Regalbindung, dieselbe Sammlung über mehrere nachgestellte Anmeldewege, Entzugssperre, synthetische Konflikt-/Kopierproben; siehe [REGALBINDUNG.md](REGALBINDUNG.md). Produktive Anbieterverknüpfung, Entknüpfung und Zusammenführung sind nicht freigegeben. Keine neue Migration auf einem Live-System angewendet.
- **Signierte 0.8.1-APK:** Nach dem lokalen Quellstand wurde Build 11 separat auf [android-0.8.1](https://github.com/kai-franke/yummy-rater/tree/android-0.8.1) veröffentlicht. Für Build 12 weiterhin ausschließlich denselben privaten Testschlüssel im autorisierten Buildumfeld nutzen; keine Deinstallation bestehender Versionen.

Der folgende Stand 0.8.0 dokumentiert die bisherige veröffentlichte APK und deren historische Prüfungen.

---

## Familienpilot 0.8.0 · Build 10

**Status am 29.12.2026** · Installierbarer Android-Teststand. Keine Freigabe zur Übernahme des Bestands oder für App-Stores. [APK für ARM64](https://github.com/kai-franke/yummy-rater/raw/refs/heads/android-0.8.0/Yummy-Rater-0.8.0-ARM64.apk) · [Prüfsumme](https://github.com/kai-franke/yummy-rater/blob/android-0.8.0/Yummy-Rater-0.8.0-ARM64.apk.sha256) · [Gerätetest](GERAETETEST.md) · [Abnahmekriterien](MVP.md)

## Wiederholbarer Prüflauf

Mit Node 24, Chromium und Poppler im Projektstamm starten. Bei abweichendem Chromium-Pfad die Variable `CHROMIUM` setzen.

```sh
npm ci
npm ci --prefix mobile-prototype --include=dev
npm ci --prefix sync-pilot --include=dev
npm run test:pilot
```

**Letzter Gesamtlauf am 29.12.2026** · 126 von 126 Prüfungen bestanden. 86 App-Tests unter Node, 10 getrennte PostgreSQL-Proben mit PGlite, 12 Migrationstests und 18 Chromium-Fälle. Expo exportierte Android, iOS und Web. Beide nativen Bundles waren für Staging konfiguriert. Nach der Erweiterung der unabhängigen Dateirücksicherung wurden die 12 Migrationstests separat erneut ausgeführt und bestanden. Die APK enthält den App-Code aus [8a50f86](https://github.com/kai-franke/yummy-rater/commit/8a50f86). Danach folgten Werkzeuge, eine Aktualisierung im Expo-Buildwerkzeug, Prüfungen und Dokumentation.

Der [Prüflauf](../scripts/pilot.mjs) verwendet nur synthetische Daten und meldet jeden Einzelfehler. Die native Konfiguration wird beim Export berücksichtigt. Der Test sendet keine privaten Daten an einen Dienst. Die Chromium-Probe der neuen Masken erzeugt einen getrennten Wegwerf-Build unter `.expo`. Browseranmeldung, QR-Eingabe per Link, Freigaben, Dateiauswahl und Kontolöschung darin sind simuliert. Die normale HTML-Demo behält ihre festen Testidentitäten. Erweiterte Live-Prüfungen getrennt nach der [Staging-Anleitung](../supabase/README.md) durchführen.

| Abnahme | Automatisch überprüft | Zusätzlich manuell |
| --- | --- | --- |
| A1 | Simulierte Zugänge, PKCE, abgelaufene Sitzung, Wechsel, Neustart | Vier Anbieter auf Android und iPhone, Mailzustellung, Kaltstart |
| A2, A3, A3a | PDF-Testcodes als Kamerabilder, Verweigerung, Schnelleingabe, Zustimmung | Echte Packung, Beleuchtung, automatische Vorschläge und Widerruf |
| A4, A4a | SQLite, Bildwechsel, Wiederanlauf, verlorene Bestätigung, spätes Nachladen | Große Bilder, unterbrochener Upload, wenig Speicher |
| A5, A6 | Unbewertet, Wunsch, zwei Codes, Feldwahl und Abbruch | Scan beider Packungen nach Gerätesynchronisation |
| A7, A8 | QR-Rundlauf, einseitige Auswahl und Alle, Notiz- und Fotoentzug, leere Sicht, Cachebereinigung | Link zwischen Apps, Kamera-QR, zwei getrennte Empfänger offline |
| A9 | Tippfehler, Marken- und Personenfilter, Sterne, Sortierung, letzte Kachel bei 320, 390 und 768 Pixeln | Große Schrift, Bildschirmleser, Laufzeiten auf beiden Plattformen |
| A10, A11 | Zwei Replikate, Parallelzugriff, Konflikte, Löschmarkierungen und erneute Entscheidung | Zwei aktive Telefone, erneute Änderung während der Entscheidung |
| A12 | ZIP öffnen, CSV und JSON vergleichen, JPEG-Bytes, Löschquittung und negative Zugriffe | Systemdialog zum Sichern, vorher getrenntes eigenes Gerät, abgemeldete Installation |
| A13 | Zwei Importe, Dateiprüfung, Rücksicherung, PostgreSQL, Rückkehr mit neuen Änderungen | Autorisierter Abzug, Anbieternachweise, echte Bilder, Umstellungsfenster |

**A4 im Flugmodus nachprüfen.** In zwei früheren Chromium-Gesamtläufen wurde vor dem beabsichtigten Wiederverbinden ein simulierter Produktabruf registriert. Die Anfragen wurden lokal abgefangen. Einzelläufe und der protokollierte Wiederholungslauf blieben unauffällig. Der Test prüft nun den Browserstatus vor dem Erfassen und beim Start sowie die Liste der Abrufe vor und nach dem Neustart. Die Ursache ist offen. Auf dem Telefon den Neustart im Flugmodus mit Foto und Notiz prüfen und vor dem Wiederverbinden die Einwilligung einmal widerrufen. Auch nach Rückkehr ins Netz darf dann kein Abruf für diesen Eintrag erfolgen.

Auf Supabase wurden die [SQL- und HTTP-Proben](../supabase/README.md) separat geprüft. Der HTTP-Test verwendete zwei temporäre Sitzungen, den privaten Bucket und die Edge Function. Der OAuth-Abbruchtest für Google und GitHub bestätigt die Weiterleitungen. Die vollständige Google-Anmeldung wurde vom Nutzer auf dem Telefon als offenbar erfolgreich gemeldet. Keine bestätigte physische Abnahme dieses Builds.

## Android und iOS bauen

Die beiden öffentlichen Expo-Variablen lokal in `mobile-prototype/.env.local` setzen. Die Datei ist ignoriert. In `mobile-prototype/` zuerst `npm run bundle` und `node --env-file-if-exists=.env.local scripts/verify-build.mjs` ausführen. Für Staging den Modus `configured` prüfen. Die Einstellungen in [app.json](../mobile-prototype/app.json) müssen mit Paketversion, iOS-Buildnummer und Android-Versionscode übereinstimmen.

- Android mit SDK 36, Build Tools 36.0.0 und passendem JDK bauen. `npx expo prebuild --no-install --platform android`, anschließend im Ordner android `./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a`. Die Cloud-Probe verwendete das vorbereitete JDK 21, den lokalen React-Native-Quellbuild und die Umgebungsdatei unter `/workspace/scratch/device/`. Bei erneuter Generierung auf diesem Rechner die lokale Gradle-Substitution aus `runner.gradle` gegen die erzeugten Einstellungen prüfen. Diese Anpassungen bleiben außerhalb des Quellstands.
- Für den Signaturschritt in `mobile-prototype/` die Pfade `YUMMY_KEYSTORE` und `YUMMY_PASSWORD_FILE` sowie `YUMMY_KEY_ALIAS` privat bereitstellen. `scripts/sign-android.sh /absoluter/neuer/ausgabeordner` mit einem bestehenden leeren Ordner außerhalb von Git ausführen. Das Skript prüft Zertifikat, v2/v3, Ausrichtung, Version, ARM64 und Berechtigungen. Die APK aus Gradle allein hat nicht die nötige Testsignatur. Ohne bisherigen Schlüssel kein Update verteilen. Nur APK, Prüfsumme und kurze Anleitung auf einen neuen Android-Branch legen und den Download separat prüfen.
- iOS-Projekt mit `npx expo prebuild --no-install --platform ios` erzeugen. Das wurde unter Linux geprüft, einschließlich Schema, deutscher und englischer Kamerabegründung und Buildnummer. Auf einem Mac mit Xcode Pods installieren, Team und Signierung wählen, Kamera und Rückkehr in die App im Release-Build testen. Vor TestFlight Kosten und Verträge freigeben. Kein Xcode-Build unter Linux.
- Apple nutzt die vorhandene PKCE-Anmeldung im Systembrowser. Für die spätere Aktivierung App-ID und Services-ID mit „Sign in with Apple“ verknüpfen, Supabase-Host als Domain sowie die HTTPS-Adresse mit Pfad `/auth/v1/callback` bei Apple registrieren. Die App-Rückleitung bleibt `app.yummyrater.prototype://auth/callback`. Team-ID, Schlüssel-ID und Signaturschlüssel nur zur serverseitigen Konfiguration verwenden. Client Secret vor Ablauf erneuern, „E-Mail verbergen“, Abbruch, erneute Anmeldung und Anbieter-Widerruf vor iOS-Verteilung prüfen. Keine Apple-Dienste gebucht.

## Sicherheit und Datenschutz vor Freigabe

- [x] Getrennte Kontodateien, standardmäßig gesperrte private Tabellen, eindeutige aktive Identität, private Objekte, keine direkte Fremdleseberechtigung. Negative Zugriffe und entzogene Fotos geprüft. Exporte enthalten eigene Inhalte und ausgehende Berechtigungen. Empfängertexte, Auth-Tokens und Einladungsgeheimnisse sind ausgeschlossen.
- [x] Das Android-Paket enthält den öffentlichen Staging-Zugang. Automatisches Android-Backup ist deaktiviert. Kein allgemeiner Dateizugriff und kein Mikrofon. Testschlüssel außerhalb von Git. Die HTML-Demo enthält keinen Publishable Key.
- [ ] Die SQLite-Datei und das exportierte ZIP sind nicht zusätzlich verschlüsselt. Gerätesperre, iOS-Sicherungen, Verlust eines Telefons, Bildschirmfotos und private Weitergabe der ZIP besprechen. Fremde Kopien bleiben bis zum nächsten erfolgreichen Abgleich sichtbar. Bereits extern gesicherte Dateien kann die App nicht zurückrufen.
- [ ] ML-Kit-Diagnosedaten mit realem Gerät und Verbindung prüfen. Nur bei Zustimmung Produktdaten von Open Food Facts abrufen. Bildrechte, Attribution, Auftragsverarbeitung, Auskunft und Löschfristen einschließlich Sicherungen klären. Kontolöschung im Staging-Projekt löscht kein historisches Konto und keine Anbieteridentität bei Google, Apple oder GitHub.
- [ ] Freigabelinks sind übertragbar und das eigene URL-Schema ist nicht exklusiv registrierbar. Nur direkt übergeben, empfangende Person vor einer Freigabe abgleichen, bei Zweifel Einladung ersetzen oder Kontakt entfernen. Für spätere öffentliche Nutzung verifizierte HTTPS-App-Links, Missbrauchsgrenzen und zusätzliche Bestätigung für Löschungen prüfen.
- [ ] Paketprüfung erneut ausführen. Nach Aktualisierung von node-forge im Expo-Werkzeug verbleiben bei `npm audit --omit=dev` im mobilen Projekt 2 hohe und 6 mittlere Befunde einschließlich transitiver Meldungen. Betroffen sind die SVG/CSS-Abhängigkeiten und das Fingerprint-Werkzeug. Kein Import fremder SVG- oder CSS-Quellen. Der angebotene Wechsel auf Expo 52 wäre ein inkompatibler Rückschritt. Vor Freigabe kompatible Updates oder begründete Risikobewertung dokumentieren. Die historische Next.js-Referenz hat separat 6 kritische, 4 hohe und 8 mittlere Befunde. Vor produktivem Weiterbetrieb oder Rückkehr getrennt behandeln.
- [ ] Supabase-Advisor und Auth-Einstellungen einschließlich Schutz vor kompromittierten Passwörtern erneut prüfen. In der App werden OAuth und passwortlose E-Mail verwendet. Mailversand außerhalb des Projektteams, Zustellgrenzen, Absenderdomain und Spamfilter mit kontrollierten Adressen prüfen. [Kosten](KOSTEN.md) mit tatsächlichen Größen aktualisieren.
- [ ] Geschützte Sicherung von Datenbank, Medien und Herkunftsnachweisen unabhängig wiederherstellen. [Umzug und Rückkehr](MIGRATION.md) mit einem ausdrücklich freigegebenen Bestand wiederholen. Keine Datenübernahme bei fehlenden Nachweisen, offenen Klärfällen, verlorenen Dateien oder ungeklärter Rückkehr nach Schreibvorgängen.

## Freigabeprotokoll

Pro Szenario eine Zeile je Plattform und Sprache ausfüllen. Keine Adressen, Fotos, Notizen, Tokens oder Einladungslinks in ein öffentliches Ticket kopieren.

| Build / Commit | Gerät / OS | DE oder EN | Fall | Netz / Neustart | Laufzeit / Beobachtung | bestanden / offen |
| --- | --- | --- | --- | --- | --- | --- |
| 0.8.0 / 10 | Android | DE, EN getrennt | A1–A13 | online und Flugmodus | ausstehend | offen |
| 0.8.0 / 10 | iPhone | DE, EN getrennt | A1–A13 | online und Flugmodus | ausstehend | offen |

Vor der Freigabe auch VoiceOver und TalkBack, große Schrift, Fokusreihenfolge, Kameraentzug, leeres Regal, reduzierte Bewegung und langsame Verbindungen prüfen. Zeit bis zum eigenen Urteil und Speicherbedarf auf dem schwächsten Telefon messen. Bei unberechtigter Sicht, falscher Zuordnung, Verlust oder nicht reproduzierbarer Rücksicherung stoppen. Pilotstart, produktiver Umzug und Store-Veröffentlichung benötigen getrennte Entscheidungen.
