# Reihenfolge bis zum Pilotbetrieb

[Produkt](../PRODUCT.md) · [Umfang](MVP.md) · [Migration](MIGRATION.md)

## 0.8.3 · Android Build 13 · Review-Korrekturen

Quellstand nach dem Komplettreview vom 30.12.2026: unabhängige Änderungen bei Konflikt und übersprungenem Abgleich erhalten; die bestätigte Regalbindung für Kontaktansichten und Export verwenden (A15 bleibt gesperrt); Widerrufe auch bei offener Detailansicht beachten; Fotoempfänger vor dem Speichern ausdrücklich prüfen und ändern; fehlerhafte Medien getrennt vom Textregal wiederholen. Der automatische Bildabruf hat eine eigene kontobezogene Zustimmung, getrennte Text-/Bildfristen und begrenzte Wiederholungen mit echter JPEG-Prüfung. Keine produktive Datenmigration, keine Kontoverknüpfung. Siehe [Regalbilder](REGALBILDER.md) und [Pilotfreigabe](PILOT.md).

Build 13 ist zunächst ein Quellstand. Für ein installierbares Update muss die ARM64-APK im passenden Android-Buildumfeld mit bisherigem Testschlüssel erstellt und separat mit Prüfsumme veröffentlicht werden. Physische Abnahme auf zwei Telefonen und echte Anbietertests bleiben offen. Die letzte verifizierte signierte Datei ist [0.8.2 Build 12](https://github.com/kai-franke/yummy-rater/tree/d869bc7b04f389318b343dd20ce1beb81595deea).

## 0.8.2 · Android Build 12 · API-Bilder im Regal

Der Fehlerbericht zu 0.8.1 Build 11: Nach dem Abgleich waren eigene Fotos sichtbar, fehlende API-Bilder erschienen jedoch erst nach Aufruf einer Detailansicht. Der bisherige Regalabruf berücksichtigte nur lokal vorgemerkte Offline-Abfragen und reagierte nicht auf neu synchronisierte Zeilen. Der neue Ablauf lädt bei Zustimmung fehlende Vorschauen für eigene gespeicherte GTINs in Regalsortierung seriell nach, schreibt ausschließlich die Bildvorschau und den Quellenstatus und lässt Textfelder, persönliche Bilder und Bewertungen bestehen. Ein zuvor offline vorgemerkter Abruf ergänzt weiterhin fehlende Angaben. Keine Änderung des Serverschemas oder des migrierten Bestands.

[A18](MVP.md) prüft den verbundenen Regalstart nach einem synthetischen Abgleich, die Einwilligung und den Offline-Neustart. Die signierte [0.8.2-APK](https://github.com/kai-franke/yummy-rater/tree/d869bc7b04f389318b343dd20ce1beb81595deea) wurde mit bisherigem Testschlüssel veröffentlicht; Prüfsumme und Signatur sind unabhängig bestätigt. Physische Abnahme offen.

## Übergabe für die nächste Entwicklung

Die acht Entscheidungen aus Runde 1 sind als [Q47–Q54](REQUIREMENTS.md) bestätigt. [Galerieauswahl und mehrere Anmeldewege](GALERIE-UND-ZUGAENGE.md) beschreibt die Arbeitspakete und Abhängigkeiten. Für [A14–A17](MVP.md) stehen lokale Proben und physische Abnahme getrennt. Ausgangsbasis für die Updateprobe ist die veröffentlichte 0.8.0, Android Build 10.

1. Pakete 1–2: Galerie, Bearbeitung und private Weitergabe sind lokal implementiert. A14 ist im Chromium-Produktablauf einschließlich simuliertem Zweitgerät und ZIP geprüft. Als Nächstes auf zwei echten Telefonen testen. Die signierte ARM64-APK 0.8.1 Build 11 wurde später veröffentlicht; die physische A14-Abnahme steht aus.
2. Kontobindung und Mehrfachzugänge: Die [Regalbindungsproben](REGALBINDUNG.md) dokumentieren die lokale Updateprobe, den Nur-Lese-Status und den Hinweis zu bestätigten Anmeldewegen. Hinzufügen und Entfernen nicht aktivieren, bevor isolierte Anbietertests und Sitzungsnachweise bestanden sind.
3. A17: Vorschau, Sicherungen und bewusste Konfliktwahl wurden mit synthetischen Konten bis zu einer getrennten privaten Testkopie erprobt. Das ist keine echte Kontozusammenführung. Geräteinventar, Anbietertransfer, Rechteentscheidung und Wiederanmeldung bleiben offen.

Noch zu klären sind insbesondere der Umgang mit verlorenen Anmeldewegen und der Austausch eines bereits freigegebenen Fotos im Offlinebetrieb. Die bisherigen Pilotprüfungen bleiben offen.

## 0.8.0 · Android Build 10

**[APK und Gerätetest](GERAETETEST.md) · [Checkliste für die Pilotfreigabe](PILOT.md)**

Die Funktionen von Schritt 5 bis 7 sind in der nativen Staging-App integriert. Die technische Probe umfasst getrennte SQL-Tests, echte HTTP-Aufrufe und lokale Bedienabläufe. Die physische Abnahme bleibt offen. Der [automatisierte Prüflauf](../scripts/pilot.mjs) bündelt A1–A13. Die nachfolgenden älteren Versionsabschnitte dokumentieren den jeweiligen historischen Stand.

**Schritt 5 · Nachprüfung.** Bei einer Löschung gegen eine neuere Bearbeitung fragt die App nach. Sie lädt fehlende lokale Fotos auch bei unveränderter Revision nach und wiederholt vorübergehend fehlgeschlagene Übertragungen bis zu dreimal. Neue Aufnahmen über 10 MiB gelangen nicht in die Warteschlange. Die Bereinigung läuft seit Schritt 7 über die Storage-API. Geräteprüfung offen.

**Schritt 6 · Server.** Einmalige Einladungen und gerichtete Freigaben samt Feldentzug sind mit drei nachgestellten Identitäten lokal geprüft. Auf Staging lief die [SQL-Probe](../supabase/checks/contacts_smoke.sql) mit zwei synthetischen Konten und Rollback. Die Bildübertragung zwischen Telefonen ist offen.

**Schritt 6 · App.** Die native Ansicht [Kontakte](../mobile-prototype/Contacts.js) erreicht man über das Zahnrad. A7–A9 sind in PostgreSQL und im lokalen Such- und Cachemodell geprüft. Linköffnung, QR, Fototransport und Widerruf auf getrennten Telefonen bleiben manuell zu prüfen.

**Schritt 7 · A12.** Über Einstellungen stehen CSV, strukturierte Sicherung und eigene JPEG-Dateien als ZIP bereit. Die lokale Probe prüft Archivinhalt, abgebrochenes Aufräumen, veraltete Sitzungen und die Trennung der Konten. Die [Löschprobe](../supabase/checks/lifecycle_smoke.sql) auf Staging mit zwei synthetischen Konten und Rollback ist bestanden. Physische Speicher- und Gerätetests bleiben offen.

**Schritt 8 · Vorprüfung.** [HTTP-Test auf Staging](../supabase/README.md#http-prüfung-mit-zwei-temporären-konten-am-29122026) mit zwei kurzlebigen synthetischen Konten, echtem Storage, Edge Function, Widerruf und Löschung bestanden. [Suchmessung](../mobile-prototype/scripts/benchmark.mjs) unter Node 24 mit 450 Produkten ergab 29,54 ms für den ersten Lauf und 5,90 ms für das 95. Perzentil der 100 weiteren Suchläufe. Keine Messung der Darstellung auf Telefonen.

**A13 erweitert.** [Dateiübernahme](MIGRATION.md#dateibasierte-übernahme-und-rückkehrprobe-ab-080), Rücksicherung und kontrollierte Rückkehr nach neuen Schreibvorgängen lokal mit synthetischen Daten geprüft. Der Import ins Abgleichschema umfasst Wiederholung und geschützte Originale. Der produktive Bestand und die tatsächlichen Identitätsnachweise bleiben unberührt.

## 0.6.2 · Schritt 5 · Passwortlose E-Mail

Der native Client unterstützt [Links und Zahlencodes](../supabase/README.md#e-mail-auf-staging-testen). Die lokale Prüfung simuliert unter anderem Kaltstart, Einmalverwendung, Abbruch und Versandlimit. Auf dem Telefon den vollständigen Ablauf vom Mailversand bis zum Abgleich für ein neues und ein bestätigtes Konto prüfen.

## 0.6.1 · Schritt 5 · Anmeldung und Abgleich mit Supabase

**Lokal geprüft.** Die native App kann Sitzungen erneuern und eigene Einträge über eine PostgreSQL-Funktion abgleichen. [Die Datenbanktests](../mobile-prototype/test/postgres.test.mjs) verwenden beide SQL-Migrationen und simulieren die verwalteten Auth- und Storage-Schemas. Sie prüfen getrennte Konten, eine verlorene Antwort, konkurrierende Änderungen, Packungsverknüpfung, Offline-Löschung und eine unterbrochene Fotoübertragung.

**Staging.** Im [isolierten Testprojekt](../supabase/README.md) sind beide Migrationen angewandt. Die SQL-Probe mit synthetischen Konten lief erfolgreich und wurde zurückgerollt. Für Google und GitHub sind die Weiterleitungen und der Rückweg bei simuliertem Abbruch geprüft. Für die Zusammenführung wurde der Umstieg von der [lokalen Warteschlange](../mobile-prototype/test/outbox.test.mjs) geprüft. Die [isolierte PostgreSQL-Probe](../sync-pilot/README.md) bleibt getrennt.

**Als Nächstes** die eingerichteten Google- und GitHub-Zugänge mit verschiedenen Testadressen bis zur Rückkehr in die App prüfen. Versand des E-Mail-Codes und Apple separat klären. Auf zwei Telefonen A1, A4, A6, A10 und A11 mit echten Sitzungen und privaten Testbildern wiederholen. Vor einem Pilotbetrieb den Umgang mit großen Bildern, verwaisten Uploads und unterbrochenen Übertragungen prüfen.

## 0.6.0 · Schritt 5 · Geräte abgleichen

**A4 und A11 lokal geprüft.** Die App sichert eigene Änderungen und offene Aufträge zusammen. In der [SQLite-Probe](../mobile-prototype/test/offline.test.mjs) ging die Bestätigung verloren. Nach dem Neustart und der Wiederholung gab es weiterhin nur einen Eintrag. Ein älterer Stand konnte eine Offline-Löschung nicht rückgängig machen.

**A6 und A10 lokal geprüft.** Im [Testkontenmodus](GERAETETEST.md#version-060-prüfen) lassen sich zwei Packungen nach einer Auswahl pro Feld verbinden. Beide Codes öffnen anschließend denselben Eintrag. Parallele Änderungen von Notiz und Sternen kommen zusammen an. Bei unterschiedlichen Sternen erscheint eine Auswahl.

## 0.5.0 · Schritt 4 · Zu Hause bewerten

**A5 lokal geprüft.** Ein Brötchen lässt sich allein mit seinem Namen vormerken. Mia und Alex können es unabhängig voneinander auf „Unbewertet“ setzen und später Sterne vergeben. Nach jedem Offline-Neustart bleibt pro Konto derselbe Eintrag erhalten. Eine fehlende Bewertung erscheint ohne Nullwert.

**A4 lokal geprüft.** Bei eingeschaltetem Abruf merkt sich die App beim Offline-Speichern, welchen Barcodes Angaben fehlen. Sobald das Regal wieder online ist, ergänzt sie freie Felder. Im [Browsertest](../mobile-prototype/test/camera.mjs) lieferte eine simulierte Antwort die Marke. Eigener Name, Foto und Notiz blieben erhalten. Nach Widerruf vor dem Wiederverbinden erfolgte kein Abruf.

## 0.4.0 · Schritt 3 · Konto öffnen

**A1 lokal geprüft.** Die [Demo](../mobile-prototype/README.md) bietet Testkonten für Google, Apple, GitHub und passwortlose E-Mail. Ohne Verbindung bleibt die Erstanmeldung geschlossen. Nach erfolgreicher Einrichtung öffnet sich beim Neustart das aktive Regal auch offline. Das Zahnrad führt zum Kontowechsel mit einem Hinweis auf Änderungen, die nur auf diesem Gerät liegen.

| Stand | Ergebnis | Prüfung |
| --- | --- | --- |
| Lokal geprüft | Getrennte Datenbanken, Fotoverzeichnisse und persönliche Einstellungen. Nach Abmeldung bleibt das Regal beim Neustart gesperrt. | [SQLite und Sitzungen](../mobile-prototype/test/accounts.test.mjs), [Browserablauf A1](../mobile-prototype/test/camera.mjs) |
| Mit simulierten Antworten geprüft | Der [native Zugang](ARCHITECTURE.md#anmeldung-ab-040) unterstützt OAuth über den Systembrowser und E-Mail-Einmalcodes. Mehrdeutige oder unerwartete Identitäten öffnen kein Regal. | Vier Anmeldewege, abgelehnte Codes, falsche Rücksprungadresse und automatische Kontoverknüpfung |
| Für A1 noch offen | Mit kontrollierten Konten auf iOS und Android Anmeldung, Mailzustellung, Kontowechsel und Neustart im Flugmodus prüfen. | [Gerätetest](GERAETETEST.md#version-040-prüfen) in beiden Sprachen |

## Schritt 2 · Umzugsprobe mit Testdaten

**Die lokale Probe für A13 ist bestanden.** Der [Prüfbericht](MIGRATION.md#lokale-umzugsprobe-a13) belegt zwei Läufe mit drei erfundenen Konten und sieben Einträgen. Der zweite Lauf änderte keine Zuordnung. Nach dem Öffnen der Sicherung ergab derselbe Barcode je nach Testkonto fünf oder zwei Sterne. Das Konto ohne belegten Anbieter blieb gesperrt.

## 0.3.0 · Eigene Produktfotos

Build 4 erweitert Schritt 4 um den lokalen Teil von A4. Eine unbekannte Packung lässt sich offline fotografieren, beschriften, bewerten und im Regal wiederfinden. Die App nutzt die vorhandene Kamera und den privaten App-Speicher. Dafür fallen keine Dienstkosten an.

| Stand | Ergebnis | Prüfung |
| --- | --- | --- |
| Umgesetzt | Eigene Aufnahme ansehen, wiederholen, übernehmen, ersetzen oder entfernen. Ohne Foto bleibt die Schnellbewertung unverändert. | A3, A4 und A4a, [Gerätetest](GERAETETEST.md) |
| Umgesetzt | Eigene Fotos haben Vorrang. Abbrechen und Fehler beim Speichern schützen das bisherige Foto. Die App überträgt keine Aufnahmen an Open Food Facts. | [SQLite und Dateien](../mobile-prototype/test/offline.test.mjs), [verspätete Antworten](../mobile-prototype/test/food.test.mjs) |
| Als Nächstes | Aufnahme, Ausrichtung, kleine Speicherreserven und Leistung bei vielen Bildern auf echten Telefonen prüfen. Live-Abruf, Bildrechte und ML-Kit-Diagnosedaten klären. | Android und iPhone, Deutsch und Englisch |
| Seit 0.5.0 | Fehlende Angaben für offline gespeicherte Barcodes bei Zustimmung im Regal nachholen. | A4 lokal |

## 0.2.0 · Produktvorschläge im Regal

Der zweite Android-Prototyp zieht die Produktanreicherung aus Schritt 5 vor. Dafür genügen die kostenlose Open-Food-Facts-Schnittstelle und der vorhandene lokale Speicher. Es gibt keinen neuen Server, kein Konto und keine kostenpflichtige Build-Plattform.

| Stand | Ergebnis | Prüfung |
| --- | --- | --- |
| Umgesetzt | Build 3 fragt einmal beim ersten Start. Das Zahnrad im Regal öffnet die persönlichen Einstellungen. Bisherige Entscheidungen bleiben beim Update erhalten. | A3a, Deutsch und Englisch |
| Umgesetzt | Nach Aktivierung ergänzen Scan, Codeeingabe und erneutes Öffnen fehlende Angaben und eine kleine Frontansicht. Design B bleibt der Einstieg. | A2 und A3, [Testablauf](GERAETETEST.md) |
| Umgesetzt | Eigene Korrekturen und geleerte Felder bleiben geschützt. Gespeicherte Vorschauen und Bewertungen sind offline lesbar. | Teil von A4, [Tests](../mobile-prototype/test/food.test.mjs) |
| Umgesetzt | Gleiche Paketkennung, gleicher Testschlüssel, höherer Versionscode und bestehende SQLite-Datei für das direkte Update. | [Updateprüfung](GERAETETEST.md) |

## Zwei Risiken zuerst prüfen

**Am Regal.** In einem Expo-Entwicklungsbuild auf je einem iPhone und Android-Gerät dieselbe reale Packung in beiden Sprachen scannen, manuell eingeben und offline wiederfinden. Eine kontrollierte Testidentität und lokale Beispieldaten genügen für diesen Versuch. Produktcodes beider Geräte, Fehllesungen und Zeit bis zur sichtbaren eigenen Bewertung vergleichen.

**Beim Umzug.** Die synthetische Probe bei Änderungen wiederholen. Vor einer produktiven Umstellung die ungeklärten Fälle mit dem autorisierten Bestand abgleichen, Originalbilder prüfen und die Rückkehr nach neuen Schreibvorgängen erproben.

## Lieferbare Schritte

| Schritt | Voraussetzung | Vorführbares Ergebnis | Prüfung |
| --- | --- | --- | --- |
| 1 · Wiedererkennen | Keine | Ein eigener und ein nur geteilter Testeintrag lassen sich auf beiden Geräten im Flugmodus unterscheiden. Die Kamera kann verweigert werden. | A2, A9 teilweise |
| 2 · Umzug proben | Keine | Zweimaliger Probeimport mit Kontrollbericht, gesperrten unklaren Zuordnungen und getesteter Wiederherstellung. | [A13 lokal geprüft](MIGRATION.md#lokale-umzugsprobe-a13) |
| 3 · Konto öffnen | Erkenntnisse aus 2 | Erstanmeldung über Google, Apple, GitHub und passwortlose E-Mail. Das richtige Konto öffnet sich nach Neustart offline. | [A1 lokal geprüft, Anbietertests offen](GERAETETEST.md#version-040-prüfen) |
| 4 · Zu Hause bewerten | 1, 3 | Ein Produkt mit oder ohne Code anlegen, bewerten und erneut scannen. Foto und Notiz überstehen einen Neustart. | [A2–A5 lokal, Geräteprüfung offen](GERAETETEST.md#version-050-prüfen) |
| 5 · Geräte abgleichen | 4 | Ausstehende Vorschläge beim Abgleich nachholen, Konflikte entscheiden, Packungen zusammenführen und Einträge offline löschen. | [A4, A6, A10, A11 lokal mit PostgreSQL geprüft](GERAETETEST.md#version-061-prüfen) |
| 6 · Mit anderen teilen | 5 | Zwei Kontakte per Link und QR-Code einladen, verschieden berechtigen, finden und wieder entfernen. | [A7–A9 lokal und HTTP, Geräte offen](PILOT.md) |
| 7 · Eigene Daten kontrollieren | 6 | Export lesen und Testkonto löschen. Ein getrenntes Empfängergerät holt den Entzug nach. | [A12 lokal und HTTP, Geräte offen](PILOT.md) |
| 8 · Pilotbetrieb freigeben | 2–7 | Vollständigen Umzug samt Rückkehrprobe belegen. Auf beiden Plattformen und in beiden Sprachen alle Fälle mit dem Release-Kandidaten prüfen. | [A1–A13 vorbereitet, keine Freigabe](PILOT.md) |

Deutsch, Englisch, Barrierefreiheit und Verhalten bei fehlendem Netz gehören in jeden Schritt. Ein späterer öffentlicher Start braucht eine eigene Entscheidung.

## Offene Details mit vorgeschlagenen Vorgaben

| Thema | Vorschlag |
| --- | --- |
| Sortierung | Mit „Zuletzt von mir bearbeitet“ starten. Danach die gewählte Sortierung beibehalten. |
| Suche | Bei „Kontakt Lisa“ und „mindestens vier Sterne“ sollen beide Kriterien auf Lisas Urteil zutreffen. Ein gutes Urteil eines anderen Kontakts reicht dafür nicht. |
| Freigaben | „Alle“ umfasst aktuelle und künftige Bewertungen. Unbewertete Einträge bleiben privat. Bei einem neuen eigenen Foto oder einer geänderten Notiz die bestehende Freigabe am Eingabefeld sichtbar machen. |
| Ohne Code | Gleichnamige Produkte verschiedener Personen zunächst getrennt lassen. Zusammengehörigkeit lässt sich am Namen allein nicht sicher erkennen. |
| Anmeldung | Für passwortlose E-Mail im Prototyp Einmalcode und Rückkehr per Link auf beiden Plattformen vergleichen. |
| Technik | Vor einer dauerhaften Festlegung von Backend, Identitätsdienst und Bildspeicher die [Prüfungen im Architekturvorschlag](ARCHITECTURE.md) und die Bestandsaufnahme auswerten. |
