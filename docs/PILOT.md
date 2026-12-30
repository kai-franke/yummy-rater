# Familienpilot: Quellstand 0.8.3 · Build 13

Review-Korrekturen als neuer Quellstand; signierte 0.8.3-APK und physische Abnahme stehen noch aus. Das ausdrücklich freigegebene isolierte Testprojekt bleibt unverändert.

**195/195 lokale Prüfungen bestanden** am zusammengeführten Review-Stand (30.12.2026; Node 24.24.0, `npm run test:pilot -- demo`): 12 Migrationstests, 10 Sync-Pilot-Proben, 150 Mobile-Tests (einschließlich neuer Konflikt-, Regalbindungs-, Freigabe-, Dateifehler-, Zustimmungs- und Browserkonfigurationsproben), 22 Kamera-/Regal-Browserfälle und 1 integrierter Kontakt-/Fotofreigabe-Browserlauf. Android-, iOS- und Web-Demo-Export und Buildprofil-Prüfung bestanden. Synthetische Daten und lokale HTTP-/Browser-Testantworten; keine realen Konten oder Daten geändert. Hosted CI-Lauf am exakten GitHub-Commit, signierter ARM64-Build und physische Abnahme sind separate Nachweise.

Sicherheitsgrenzen: Mehrfachzugangs-Gates (A15–A17) geschlossen; ein unerreichbares noch nicht hochgeladenes eigenes Foto kann einen geordneten Upload-Auftrag weiter blockieren, bis die ursprüngliche Datei oder ausdrückliche Wiederherstellung geklärt ist. Altdateien im ZIP können vorhandene Metadaten enthalten; unbearbeitete Originale bleiben unverändert.

## Veröffentlichtes Testpaket und offene Abnahme

Die [signierte 0.8.2-ARM64-APK samt Prüfsumme](https://github.com/kai-franke/yummy-rater/tree/d869bc7b04f389318b343dd20ce1beb81595deea) gehört zum [Quellcommit `6ed6e0f`](https://github.com/kai-franke/yummy-rater/commit/6ed6e0f2dc4e12a0813c1e79fbd255c9f1403707). Unabhängig geprüft: SHA-256 `1414506ce943df7b5e0265b0b4054355611c592c1ed561c0a3dd2c6dd8813114`, Signaturen v2/v3 mit dem bisherigen Testzertifikat, Manifest `app.yummyrater.prototype`, 0.8.2, Build 12, ARM64. Spätere Änderungen auf Staging sind **nicht** in dieser APK. Eine neue APK und eine [physische Abnahme](GERAETETEST.md) sind getrennte Nachweise; weder Git-Commit noch grüne CI ersetzen sie.

## Korrektur des Regalabrufs am 30.12.2026

**138 lokale Prüfungen bestanden:** 114 Mobile-Logik-/SQLite-/PGlite-Tests, 12 Migrationstests, 10 isolierte Sync-Pilot-Proben und zwei A18-Bedienfälle in Chromium mit synthetischen HTTP-Antworten und nachgestellten Verbindungsereignissen. Der tatsächlich gebündelte Webprototyp zeigte beide API-Vorschauen ohne Aufruf der Detailansicht; die Zustimmung-aus-Probe sendete keine Anfrage. Offline-Neustart, private Fotos, bestehende Texte, Sterne und Notizen wurden geprüft. Konkurrierende automatisch abgerufene Vorschaubilder erfordern keine Konfliktwahl; manuelles Entfernen gewinnt. Migration wiederholt und Rückkehrprobe bestanden. Android/iOS/Web-Export und Versionsprüfung im Demomodus. Kein Zugriff auf produktive Konten oder Daten.

Die vollständige ältere Chromium-Suite konnte auf dem erreichbaren Rechner nicht erneut mit echter Netzwerkemulation ausgeführt werden: der normale Chromium-Pfad verweist auf eine fehlende Datei, die temporäre Headless-Shell unterstützt keine Umschaltung von `navigator.onLine`. Die neuen A18-Bedienfälle verwenden deshalb ausdrücklich synthetische Verbindungsereignisse und blockieren externe HTTP-Anfragen außerhalb der Testantworten. Dieser lokale Prüflauf hat keine APK gebaut und kein Telefon geprüft. Die spätere Veröffentlichung von Build 12 ist oben separat belegt.

## Laufende Quellprüfungen auf Staging

Der [Workflow](../.github/workflows/staging-checks.yml) prüft Staging-Pushes und Pull Requests. Drei getrennte Gates: vollständiger Pilot mit Chromium und Poppler, Next.js-Lint/Produktionsbuild mit lokaler Schriftprobe sowie Deno-Typprüfung der Edge Function ohne Ausführung. Alle NPM-Projekte werden aus ihren Lockdateien installiert. Die Testjobs benötigen keine Zugangsdaten, übertragen keine Daten an Supabase, bauen oder signieren keine APK und veröffentlichen nichts. Ein Workflow im Repository ist kein grüner Lauf: Ergebnis am **genauen Commit** prüfen.

Für den Pilot im sauberen Checkout nach den drei `npm ci` im Projektstamm `npm run test:pilot -- demo` ausführen. Die CI exportiert zusätzlich mit **synthetischen** Projekt-/Schlüsselwerten in beiden konfigurierten Modi. Das prüft, welche Einstellungen in den nativen Bundles landen – nicht, ob ein reales Projekt diese akzeptiert. `EXPO_NO_DOTENV=1` trennt die CI von lokalen Umgebungsdateien.

## Historischer Quellstand 0.8.1 · Build 11

## Lokaler Gesamtprüflauf am 29.12.2026

**152 von 152 Prüfungen bestanden** am integrierten [Quellstand `cb5a668`](https://github.com/kai-franke/yummy-rater/commit/cb5a6686c553ce1c60d6ab1984655a4f3aa6fc0a) mit Node 24.24: 12 Migrationstests, 10 isolierte PGlite-Proben, 111 Mobile-Tests, 18 Chromium-Bedienfälle und ein getrennter Chromium-Kontomaskenlauf. `npm run test:pilot` exportierte außerdem Android, iOS und Web; native Bundles im **Demomodus**, nicht mit Staging-Zugang. Der kombinierte Kontomaskenlauf umfasst A7/A8/A12/A14/A15 inklusive veralteter Online-Freigaben und ausdrücklicher Änderung vor dem Speichern. Der vorherige Next.js-Buildfehler wurde behoben; Web-TypeScript und Deno Edge Function werden unabhängig geprüft.

- Galerie (Q51–Q54): Offline-Auswahl, Zuschneiden, Drehen, EXIF-Filter, private Kopie, simulierte Wiederübertragung an ein zweites Gerät, Export und Widerruf geprüft. Echte Android-/iOS-Systemdialoge, HEIC, knapper Speicher und zwei physische Geräte sind noch abzunehmen.
- Kontobindung (Q47–Q50): stabile Regalbindung, dieselbe Sammlung über mehrere nachgestellte Anmeldewege, Entzugssperre, synthetische Konflikt-/Kopierproben; siehe [REGALBINDUNG.md](REGALBINDUNG.md). Produktive Anbieterverknüpfung, Entknüpfung und Zusammenführung sind nicht freigegeben. Keine neue Migration auf einem Live-System angewendet.
- **Signierte 0.8.1-APK:** Nach dem lokalen Quellstand wurde Build 11 separat auf [android-0.8.1](https://github.com/kai-franke/yummy-rater/tree/android-0.8.1) veröffentlicht. Für Updates ausschließlich denselben privaten Testschlüssel im autorisierten Buildumfeld nutzen; keine Deinstallation bestehender Versionen.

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

Die beiden öffentlichen Expo-Variablen lokal in `mobile-prototype/.env.local` setzen. Die Datei ist ignoriert. In `mobile-prototype/` zuerst `npm run bundle` und `node --env-file-if-exists=.env.local scripts/verify-build.mjs configured` ausführen. `configured` verlangt die 20-stellige Projektkennung und einen öffentlichen `sb_publishable_`-Schlüssel; das Regalbindungs-Gate muss aus sein. `demo` verlangt **beide** Einstellungen ungesetzt. Nur für eine ausdrücklich genehmigte isolierte Regalbindungsprobe `EXPO_PUBLIC_STABLE_SHELVES=true` setzen und `configured-stable` verlangen. Ohne Angabe ist das Feature aus; eine ungültige Flag-Schreibweise, Teilkonfiguration, ein falscher Modus oder ein veraltetes natives Bundle stoppt die Prüfung. Das Datenbank-Gate ist davon unabhängig; keine CI-Freigabe für echte Anbieteroperationen. Die Einstellungen in [app.json](../mobile-prototype/app.json) müssen mit Paketversion, iOS-Buildnummer und Android-Versionscode übereinstimmen.

- Android mit SDK 36, Build Tools 36.0.0 und passendem JDK bauen. `npx expo prebuild --no-install --platform android`, anschließend im Ordner android `./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a`. Die Cloud-Probe verwendete das vorbereitete JDK 21, den lokalen React-Native-Quellbuild und die Umgebungsdatei unter `/workspace/scratch/device/`. Bei erneuter Generierung auf diesem Rechner die lokale Gradle-Substitution aus `runner.gradle` gegen die erzeugten Einstellungen prüfen. Diese Anpassungen bleiben außerhalb des Quellstands.
- Für den Signaturschritt in `mobile-prototype/` die Pfade `YUMMY_KEYSTORE` und `YUMMY_PASSWORD_FILE` sowie `YUMMY_KEY_ALIAS` privat bereitstellen. `scripts/sign-android.sh /absoluter/neuer/ausgabeordner configured` mit einem bestehenden leeren Ordner außerhalb von Git ausführen. Vor der Signatur prüft das Skript das eingebettete Bundle direkt aus der Gradle-APK gegen den verlangten Modus. Danach prüft es Zertifikat, v2/v3, Ausrichtung, Version, ARM64 und Berechtigungen. Die APK aus Gradle allein hat nicht die nötige Testsignatur. Ohne bisherigen Schlüssel kein Update verteilen. Nur APK, Prüfsumme und kurze Anleitung auf einen neuen Android-Branch legen und den Download separat prüfen.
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
