# Vollständige Übernahme des Bestands

[Entscheidungen Q37, Q43–Q46](REQUIREMENTS.md) · [Datenmodell](DATA-MODEL.md) · [Abnahme A13](MVP.md)

**Alle bisherigen Nutzerinnen und Nutzer sollen ihre eigene Sammlung in der neuen App wiederfinden.** Die Datenübernahme umfasst auch unbewertete Einträge, Notizen, selbst hochgeladene Bilder, externe Bildverweise und vorhandene Profilangaben. GitHub bleibt dauerhaft verfügbar. Ein erfolgreicher Login allein beweist noch keine Zuordnung zu einem historischen Datensatz.

## Lokale Umzugsprobe A13

Der [Probelauf](../migration/rehearse.mjs) verwendet ausschließlich den [erfundenen Quellstand A13-v1](../migration/fixture.mjs). Im Projektstamm mit Node.js 24.22 und den Abhängigkeiten aus `npm ci` ausführen.

```sh
npm run test:migration
npm run --silent migration:rehearse
```

Der zweite Befehl gibt einen JSON-Bericht aus. Unter `accounts` stehen die Zuordnungen von Quell- zu Zielkonto. Unter `entries` bezeichnet `owner` das Zielkonto und `source` die Produkt-ID innerhalb des Quellkontos. Nur die Testkennungen und Prüfergebnisse gelangen in den Bericht. Die temporären SQLite-Dateien werden nach dem Versuch entfernt.

### Ergebnis für A13-v1

| Prüfung | Beobachtung |
| --- | --- |
| Erstimport | 3 Konten, 7 Einträge, 3 gültige Bewertungen, 4 Notizen, 1 eigenes Testbild mit Vorschau und 1 externer Bildverweis mit Lizenz |
| Wiederholung nach Schließen und Öffnen | 0 neue Zeilen. Alle IDs, Inhalte, Kontozuordnungen und Bildbytes blieben gleich. |
| Zugriff und Barcode | Trotz gleicher E-Mail und gleicher Anbieterkennung erhält das Google-Testkonto fünf Sterne und ein Bild, das GitHub-Testkonto zwei Sterne ohne Bild. Die Suche verwendet die [GTIN-Prüfung des Prototyps](../mobile-prototype/catalog.mjs). |
| Wiederherstellung | Die separat geöffnete SQLite-Sicherung bestand Integritätsprüfung, Fremdschlüsselprüfung, vollständigen Inhaltsvergleich und den erneuten Zugriffstest. |

**Fünf Befunde bleiben absichtlich offen.** Sie müssen in jedem erfolgreichen Lauf mit diesen Testdaten sichtbar sein.

| Testobjekt | Befund | Umgang damit |
| --- | --- | --- |
| Konto C | `unverified-account` | Kein belegter Anbieter. Eintrag und Notiz bleiben gespeichert und gesperrt. |
| A · p2 | `possible-leading-zero` | Der numerische Wert könnte eine führende Null verloren haben. Keine automatische Ergänzung. Die Nullwertung wird zu „Unbewertet“, die Notiz bleibt. |
| A · p4 | `missing-file` | Der Nachweis für das eigene Bild liegt vor, die Datei fehlt. Referenz für die Nachprüfung erhalten. |
| B · p2 | `invalid-code` | Die Prüfziffer stimmt nicht. Kein Treffer beim Scan. |
| B · p2 | `invalid-rating` | 3,5 Sterne bleiben im Quellwert erhalten. Keine gerundete Bewertung. |

Der [Import](../migration/import.mjs) vergleicht jeden Datensatz innerhalb einer Transaktion. Fehlende oder doppelte Quell-IDs und Abweichungen beim Wiederholen brechen den Lauf ab. Zwei gleichwertige Barcodes im selben Konto bleiben bis zur Klärung beide ohne aktive Zuordnung. Bei konkurrierenden Nachweisen für denselben Zugang erhalten beide Konten keinen Zugriff. Die [Tests](../migration/import.test.mjs) prüfen auch vertauschte Inhalte, beschädigte Bilddaten sowie nachträglich hinzugefügte und gelöschte Einträge.

**Grenzen der Probe.** Die Anbieternachweise und die Zuordnung von Original und Vorschau sind simuliert. SQLite dient hier als isoliertes Testziel. Das Skript hat keinen Anschluss an MongoDB, Cloudinary oder einen Anmeldedienst. Es verarbeitet einen festen Abzug und prüft die Sicherung des importierten Stands. Die Erhebung des echten Bestands, die Sicherung der Quelle, Änderungen während des Umzugs und die Rückkehr nach neuen Schreibvorgängen stehen aus. Eine erfolgreiche Probe erteilt keine Freigabe zur Umstellung.

## Was aus dem Quellcode hervorgeht

Grundlage ist der Stand `3d37d2b`. Einblick in den produktiven Datenbestand war kein Teil der Planung.

| Beobachtung | Konsequenz für die Übernahme |
| --- | --- |
| [NextAuth](../pages/api/auth/%5B...nextauth%5D.ts) bietet Google und GitHub an. Die [Benutzerroute](../pages/api/user/index.ts) verwendet `token.sub`. Der [Anlagedienst](../services/userService.ts) setzt nur `provider_id`. | Die Anwendung speichert hier keinen Anbieternamen. E-Mail und Profil können fehlen. Die Zahl der betroffenen Konten ist unbekannt. |
| Im [Schema](../models/User.ts) gehört jedes eingebettete Produkt zu genau einem Nutzer. Zwischenstände der Git-Historie enthalten auch `provider_ids[]` und E-Mail (`d37799d`, später zurückgenommen in `f6e868a`). | Tatsächlich vorkommende Formen beim Probelauf zählen. Ob diese Zwischenstände produktiv liefen, ist offen. |
| Die [Anlageroute](../pages/api/user/products/index.ts) wandelt Barcodes in Zahlen um. Das [Formular](../components/ProductForm.tsx) startet ohne gewählte Sterne bei 0. | Führende Nullen können bereits fehlen. Null ist ein fehlendes Urteil. Ein historischer Code lässt sich nicht immer eindeutig rekonstruieren. |
| Die [Bilduploads](../pages/api/images/upload/index.ts) liefern URL und Cloudinary-Kennung. [Open Food Facts](../services/productService.ts) liefert externe Bildadressen. | Eigene Uploads und fremde Verweise benötigen unterschiedliche Übernahme- und Löschregeln. Vorhandene URLs allein beweisen kein Eigentum. |

## Konten zuerst zuordnen

1. Jedes alte Konto erhält anhand seiner bisherigen internen ID genau eine stabile Ziel-ID. Die Verknüpfung eines Anmeldewegs erfolgt getrennt vom Import der Sammlung.
2. Für den neuen Zugang je eine überprüfte Identität aus Anbieter und stabiler Anbieterkennung verwenden. Für passwortlose E-Mail den verifizierten Anmeldeweg des Identitätsdienstes nutzen.
3. Bei belastbarem Nachweis des alten Anbieters und passender verifizierter Kennung das richtige Konto freigeben. Änderungen der OAuth-Konfiguration vorab mit kontrollierten Testkonten prüfen.
4. Bei fehlendem Nachweis den Bestand geschützt halten. Über einen belegbaren Bestandszugang oder einen gesonderten Wiederherstellungsprozess die Inhaberschaft klären. Kennungslänge, Anzeigename und gleiche E-Mail reichen allein nicht. Keine automatische Zusammenlegung, keine Vorschau fremder Daten.
5. Zusätzliche Zugänge nur nach Bestätigung des bestehenden Kontos und des neuen Anmeldewegs verknüpfen. Ein bestehender GitHub-Zugang bleibt nutzbar. Neue Zugänge über Apple oder E-Mail lösen keinen automatischen Kontowechsel aus.

## Zuordnung der Daten

| Quelle | Ziel und Prüfung |
| --- | --- |
| Nutzer-ID, Name, E-Mail, Profilbild, Zeitstempel | Separates Konto mit geschützter Herkunftszuordnung. Vorhandene Angaben bewahren, optionale Lücken zulassen. Keine öffentlichen Profile oder automatisch erzeugten Kontakte. |
| Nutzer-ID und eingebettete Produkt-ID | Eindeutiger Importschlüssel pro Eintrag. Bei fehlender ID vor dem ersten Lauf eine stabile Zuordnung für den Quellstand festlegen. Produktnamen, Marken, Beschreibungen und Zeitstempel erhalten. |
| Numerische EAN | Originalwert für den Abgleich bewahren. Gültige Kandidaten samt Prüfziffer und verfügbarer Herkunft prüfen. Mehrdeutiges als Eintrag ohne bestätigten Code erhalten. Nie pauschal Nullen ergänzen oder Einträge nach Namen verschmelzen. |
| `user_rating`, `user_note` | Ganze Werte 1–5 übernehmen. Null oder fehlend bedeutet „Unbewertet“. Abweichende Werte zur Prüfung sichern, niemals still runden. Notizen auch bei fehlender Bewertung erhalten. Wiederkauf bleibt unbeantwortet. |
| `image`, `public_id` | Eigene Originale dem richtigen Konto zuordnen, geschützte Kopie und Vorschaubild prüfen. Externe Quelle und ihre Nutzungsbedingungen erhalten. Nicht erreichbare Dateien oder ungeklärte Rechte einzeln ausweisen. |
| Mehrere Größen oder widersprüchliche Einträge | Getrennt übernehmen. Erst die Nutzerin oder der Nutzer entscheidet später über die Zusammenführung und die zu übernehmenden Angaben. |
| Sechs Dateien in [public](../public/) | Als Projektmaterial gesondert erhalten. Die [Gestaltung](DESIGN.md) beschreibt, welche Dateien im App-Paket benötigt werden. |

## Vorgehen für eine spätere Umstellung

1. **Bestand erheben.** Mit autorisiertem Lesezugriff Zählwerte für Konten, Varianten, Einträge, Bewertungen, Notizen und Medien erfassen. Bildspeicher und Datenbank getrennt prüfen. Keine echten Nutzerdaten in Git, Testprotokolle oder öffentliche Fehlerberichte schreiben.
2. **Wiederherstellung testen.** Geschützten konsistenten Stand von Daten und Bildbestand sichern. In einer getrennten Umgebung wiederherstellen und die Zuordnungstabelle mit sichern.
3. **Probelauf durchführen.** Zuerst synthetische Grenzfälle, danach einen freigegebenen isolierten Bestand importieren. Den Import wiederholen. Pro Konto und Quellobjekt genau ein Ergebnis ausweisen. Änderungen nach dem ersten Abzug einschließlich Löschungen erfassen.
4. **Prüfen.** Für jedes Quellobjekt Ziel-ID und Inhaltsvergleich oder einen offenen Klärfall belegen. Summen allein erkennen vertauschte Eigentümer nicht. Testanmeldung mit beiden bisherigen Anbietern, Zugriffstrennung, Bilder, Export und erneuter Scan gehören zur Abnahme.
5. **Umschalten.** Vorschlag für den kleinen Pilotkreis ist ein angekündigtes Wartungsfenster, in dem die Web-App nur Lesezugriffe zulässt. Letzte Änderungen abgleichen, offene Zuordnungen klären, vollständigen Abgleich dokumentieren und erst dann neue Schreibzugriffe aktivieren. Quelle bis zur bestätigten Abnahme geschützt lesbar halten.
6. **Rückkehr ermöglichen.** Vor neuen Schreibzugriffen genügt die Rückkehr zur geprüften Quelle. Danach zuerst Schreibvorgänge anhalten, neue Änderungen einschließlich Löschungen und noch ausstehender Geräteabgleiche sichern und abgleichen. Der Altbestand kann neue Funktionen nicht vollständig darstellen. Bei Bedarf das Ziel reparieren und erneut prüfen. Kein blindes Zurückspielen eines alten Stands.

## Freigabeprotokoll

Quellstand, Lauf-ID, Anzahl je Objekttyp, ungeklärte Objekte, Unterschiede der Wiederholung, erfolgreiche Zugriffstests und Wiederherstellung festhalten. Die vollständige Migration ist erst belegt, wenn alle Quelldaten zugeordnet, alle Abweichungen geklärt und die Inhaberschaft verifiziert sind. Nach der Abnahme Lösch- und Aufbewahrungsregeln auch auf Altbestand, Medien, Sicherungen und Zuordnungstabellen anwenden.

## Dateibasierte Übernahme und Rückkehrprobe ab 0.8.0

Die Werkzeuge arbeiten mit einem eingefrorenen Abzug. Einen konsistenten Export von MongoDB und eine getrennte Sicherung der Medien erst nach Freigabe erstellen. Einen neuen geschützten Ordner außerhalb des Projekts verwenden. Der kontrollierte Abzug enthält `snapshot.json` und Binärdateien, keine Zugriffsschlüssel. Beispiel mit erfundenen Daten ohne Medien:

```json
{
  "snapshot": "synthetic-01",
  "users": [{"_id":"u","provider_id":"42","products":[{"_id":"p","name":"Brot","user_rating":4}]}],
  "proofs": [{"user":"u","provider":"github","subject":"42"}],
  "media": []
}
```

- `users` enthält die vollständigen Nutzerdokumente samt eingebetteten Produkten. String-IDs und MongoDB-Objekte mit `$oid` sind unterstützt. Vorher JSON-Typen und Zahlenformat prüfen. Für jeden belegten Zugang einen unabhängig verifizierten Nachweis liefern. Eine E-Mail ersetzt keinen Nachweis.
- Pro eigener Datei in `media` die Felder `user`, `product`, `public_id`, `original` und `preview` setzen. Die letzten beiden sind Objekte mit relativem `file` und separat bestätigtem `sha256` in Hex. Externe Bilder brauchen stattdessen `image`, `source` und `license`. Eine fehlende eigene Datei als Referenz ohne Bytes zur Klärung aufnehmen. Das Werkzeug ruft keine externen URLs ab.
- `npm run migration:stage -- QUELLE NEUES_ZIEL [FRÜHERE_QUELLE]` erstellt [lokal](../migration/archive.mjs) eine geschützte SQLite-Kopie mit Manifest und Medien, einen personenbezogenen Prüfbericht und eine zweite unabhängig geöffnete Wiederherstellung. Zielordner und Bericht nicht veröffentlichen. Die Konsole zeigt nur Zahlen und Status. Die optionale zweite Quelle liefert eine Änderungsliste einschließlich Entfernungen. Bei Fehler den gesamten unvollständigen Zielordner gesperrt lassen und mit neuem Ziel wiederholen.
- Für die unabhängige Rücksicherung `restore.sqlite` getrennt und verschlüsselt sichern, die Prüfsumme getrennt verwahren und vor Verwendung abgleichen. Nur eigene vertrauenswürdige Sicherungen öffnen. Mit `node migration/archive.mjs --restore PFAD_ZUR_RESTORE.SQLITE NEUER_ORDNER` das Manifest und alle Bilddateien ohne Zugriff auf die Quelle wiederherstellen. Der Befehl prüft die gespeicherten Prüfsummen, verweigert unsichere Dateinamen und vergleicht den erneuten Import mit jedem archivierten Konto und jedem Eintrag. Den neuen Ordner ebenso schützen wie die Quelle. Bei einer Fehlermeldung Teilergebnisse gesperrt lassen.
- Alle Klärfälle und Unterschiede einzeln bearbeiten. Im Wartungsfenster erneut sichern, letzte Differenzen bestätigen, dann den vollständigen finalen Stand in ein leeres Ziel pro Konto übertragen. [plan und transfer](../migration/transfer.mjs) erwarten die extern geprüfte Bindung von Alt-ID, Anbieter, Anbieterkennung, neuem Konto und dauerhaft vermerkter Geräte-UUID. Die Bindung muss von einer vertrauenswürdigen Stelle kommen. Die Bibliothek führt keine Identitätsprüfung beim Anbieter durch. Sie sperrt ungeklärte Einträge und nicht direkt verwendbare Originale. Für andere Formate oder übergroße Bilder erst eine separate JPEG-Kopie und Zuordnung genehmigen. Originale, historische Profile, Zeitstempel und externe Bildnachweise bleiben im Archiv. Keine unverifizierten URLs in der App laden. Der [PostgreSQL-Test](../mobile-prototype/test/postgres.test.mjs) prüft den vollständigen Auftrag inklusive Wiederholung, Fotovergleich und Ablehnung eines bereits belegten Ziels.
- Zur Rückkehr nach Schreibbeginn beide Systeme anhalten, Geräte vollständig erfassen, Konflikte lösen, Gerätebestätigungen mit dem letzten Stand und Löschmarkierungen abgleichen. `returnCopy` erstellt eine neue Kopie je Konto. Eine bestätigte Löschung entfernt den Eintrag aus der Kopie. Geänderte Dateien, neue IDs, führende Nullen, Kontakte, verknüpfte Packungen oder neue Zustände erfordern Nacharbeit. Zusatzdaten samt Medien separat sichern. Bei Blockern kein Rückschalten. Keine Kontakte oder Freigaben in das alte öffentliche Datenmodell übertragen. Kontolöschungen auf Archiv und Rückkehrkopie anwenden. Vor einer tatsächlichen Rückkehr Speicherung, Dateizugriff und Anmeldung mit der reparierten Kopie prüfen.

Grenzen der Probe sind die externe Bereitstellung des Bestands und der Identitätsnachweise, die Medienkonvertierung, der Vergleich mit dem tatsächlichen Altbetrieb und die produktive Umschaltung. Kein produktiver Schreibbefehl wird automatisch ausgeführt. Die bisherigen fünf offenen synthetischen Fälle bleiben absichtlich im ursprünglichen Test enthalten.
