# Yummy Rater

## Orientierung

- [Produkt und Dokumentenübersicht](PRODUCT.md), [Glossar](GLOSSARY.md) und [Produktentscheidungen](docs/REQUIREMENTS.md) beschreiben die geplante native App. Q45 ergänzt die Anmeldung um GitHub. Q46 legt die Auswahl beim Zusammenführen fest.
- [Roadmap](docs/ROADMAP.md) und [Abnahmeszenarien](docs/MVP.md) helfen bei der Auswahl und Prüfung eines Ausbauschritts. [Design B · Regal](docs/DESIGN.md) ist als Startansicht festgelegt. Weitere Vorschläge in Architektur, Datenmodell und Gestaltung bleiben offen.
- Der aktuelle Checkout enthält die bisherige Next.js-App. Verwende sie als Quelle für Fachverhalten, Bildmaterial und [Datenübernahme](docs/MIGRATION.md). Die neue App zielt auf React Native mit Expo, iOS und Android, Deutsch und Englisch.

Für den Quellstand 0.8.2 Build 12 zuerst die [Übergabe](docs/ROADMAP.md), den [Galerie-Arbeitsplan](docs/GALERIE-UND-ZUGAENGE.md) und die [Regalbindungs- und Zugangsproben](docs/REGALBINDUNG.md) lesen. Q47–Q54 sind bestätigt. A14 ist lokal im Bedienablauf geprüft; lokale und synthetische Ergebnisse zu A15–A17 sind keine Freigabe für echte Anbieteroperationen oder Kontenzusammenführungen. A18 ergänzt den initialen Abruf öffentlicher Bilder für eigene Einträge bei Zustimmung. Signierte APK und physische Abnahme separat nachweisen.

## Bei der Entwicklung

- Formuliere den betroffenen Nutzungsfall und prüfe beobachtbares Verhalten. Bei Änderungen am Scan auch manuelle Eingabe, fehlendes Netz und Wiederanlauf prüfen.
- Trenne eigene Daten, fremde Freigaben und Zugriffsentscheidungen. Prüfe Entzug, Kontowechsel und Sichtbarkeit optionaler Felder mit unterschiedlichen Testkonten.
- Für den Umzug synthetische Testdaten verwenden. Bestehende Konten und Originalbilder erhalten. Keine echten Kontodaten, Fotos, Zugangsdaten oder Datenbankabzüge ins Repository aufnehmen.
- Wenn sich eine vereinbarte Regel ändert, aktualisiere die zugehörigen Anforderungen und Abnahmefälle. Berichte, welche Plattformen und Szenarien tatsächlich geprüft wurden.

## Aktueller Stand der Werkzeuge

Ab 0.8.0 im Projektstamm nach Installation der drei Paketverzeichnisse `npm run test:pilot` ausführen. [Prüfprotokoll und Freigabegrenzen](docs/PILOT.md) beachten. Die vier vorhandenen Migrationen sind auf Staging angewandt. Vor jeder Ergänzung die Versionsliste prüfen. Keine echten Konten für Löschproben verwenden. Der Browser für die Kontomasken verwendet einen separaten simulierten Build. Die öffentliche Test-APK gehört nur auf einen eigenen Android-Branch.

Für die [Umzugsprobe A13](docs/MIGRATION.md#lokale-umzugsprobe-a13) im Projektstamm mit Node.js 24.22 nach `npm ci` die Befehle `npm run test:migration` und `npm run --silent migration:rehearse` ausführen. Die Probe nutzt ausschließlich synthetische Daten und eine temporäre SQLite-Datenbank.

`npm run dev`, `npm run lint` und `npm run build` im Projektverzeichnis betreffen die Web-App. Sie verwendet `MONGODB_URI` und beim Build Roboto über Next.js. In der vorbereiteten Cloud-Umgebung stehen Hinweise zum lokalen Start und zur Schriftkonfiguration im Start-Skill.
Die TypeScript-Prüfung der Web-App schließt nur die separate Deno-Laufzeit unter `supabase/functions/` aus. Die Edge Function unabhängig im Projektstamm mit `deno check --no-config supabase/functions/shared-photo/index.ts` prüfen.

Im [Testkontenmodus](mobile-prototype/README.md) öffnet „Mit Google anmelden“ die frühere Demo unter Mia. In der HTML-Datei sind alle Anmeldungen simuliert. Für den getrennten [nativen Anbietertest](supabase/README.md) nur ein isoliertes Testprojekt verwenden. Ab 0.6.1 überträgt der konfigurierte native Build eigene Einträge und Fotos dorthin. Die [lokalen PostgreSQL-Tests](mobile-prototype/test/postgres.test.mjs) führen alle Migrationen mit PGlite und simulierten Supabase-Schemas ohne Zugangsdaten aus.

Der [Bedienprototyp](mobile-prototype/README.md) ist ein getrenntes Expo-Projekt. In `mobile-prototype/` mit `npm ci` installieren. Dort prüfen `npm test` die Logik und `npm run bundle` den Export für iOS, Android und Web. Anschließend prüft `npm run test:camera` die Testbarcodes mit Chromium und Poppler im Webexport. `npm run web` startet die Webansicht und `npm start` die Expo-Entwicklung, jeweils auf Port 4388. Ein Bundle ersetzt keinen [Gerätetest](docs/GERAETETEST.md). Keine produktiven Daten in die Demo übernehmen. Vor einer Dienstwahl [Kosten und Grenzen](docs/KOSTEN.md) prüfen.

Für die [isolierte PostgreSQL-Probe](sync-pilot/README.md) mit Node 24 in `sync-pilot/` `npm ci` und `npm test` ausführen. Die Probe nutzt PGlite und nachgestellte Auth-Identitäten; keine echte Supabase-Datenbank damit verändern.
