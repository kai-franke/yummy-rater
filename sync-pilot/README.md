# Geräteabgleich · isolierte PostgreSQL-Probe

Teil von [Schritt 5](../docs/ROADMAP.md). Die neue App und die bisherige Web-App werden noch nicht mit diesem Dienst verbunden. **Nicht auf eine produktive Datenbank anwenden.**

## Lokal ausführen

Mit Node 24, ohne Supabase-Konto, Zugangsdaten, Geld oder echte Daten:

```sh
cd sync-pilot
npm ci
npm test
```

Die Tests starten PostgreSQL über [PGlite](https://pglite.dev/) (lokaler WebAssembly-Port). Die synthetische `auth`-Struktur und `auth.uid()` stellen die Konten und JWT-Claims nach. Ein Test schließt die Datenbankdatei und öffnet sie erneut. Die SQL-Transaktionen, PostgreSQL-Rollen, Tabellenrechte, Constraints und Quittungen sind tatsächlich ausgeführt. GoTrue, PostgREST, parallel laufende Datenbankverbindungen, echte JWT-Prüfung und das konkrete Supabase-Projekt sind damit **nicht** geprüft.

## Vertrag dieser Probe

`public.yummy_sync_own_v1(operations jsonb, known_revision bigint DEFAULT NULL)` nimmt ausschließlich **eigene** Einträge an. Die Supabase-Sitzung muss genau eine unterstützte Identität besitzen; Konto und erlaubte Identität werden serverseitig bestimmt und gebunden. Es gibt keinen vom Gerät wählbaren Kontoschlüssel. Die Tabellen im nicht exponierten Schema `yummy_sync` sind nicht direkt für App-Rollen zugänglich. Die Funktion ist nur für `authenticated` ausführbar, hat einen festen leeren Suchpfad und führt kein dynamisches SQL aus.

| Vorgang | Inhalt (zusätzlich zu `id`, `entry`, `kind`, `baseVersion`) |
| --- | --- |
| `create` | `baseVersion: 0`, `after` mit allen sieben erlaubten Feldern |
| `edit` | `fields` mit geänderten Feldern, je `{before, after}`; bestätigte Version > 0 |
| `delete` | bestätigte Version > 0; keine weiteren Felder |

`id` ist eine unveränderliche Vorgangs-UUID. `entry` ist eine stabile Eintrags-UUID. `code`, `name`, `brand`, `description`, `note`, `again` und `opinion: {rating, wish}` sind erlaubt. `again` ist optional im fachlichen Sinn (`null`, `yes`, `maybe`, `no`), `opinion` erlaubt 1–5 Sterne oder keinen Wert. Bilder, Fremdnoten, Freigaben, Gerätepfade und zusätzliche Felder werden nicht übertragen. Der Code bleibt für die Anzeige im Original erhalten; eine normalisierte, geprüfte GTIN ist pro Konto eindeutig. Ein Eintrag ohne Barcode braucht einen Namen.

- Die Antwort enthält `account`, `revision`, `receipts` (je `id` und `status`) und `view`. Ohne bekannten Stand liefert `view: {kind: 'full', entries: [...]}` die aktuelle eigene Sammlung. Jeder Eintrag enthält `id`, `version`, `payload`. Bei unverändertem Stand genügt `view: {kind:'unchanged'}`; `full` mit leerer Liste ist dagegen eine bestätigte leere Sammlung.
- `applied` bedeutet angewandt oder bereits übernommen; `conflict` erfordert eine neue Entscheidung; `rejected` ist ein ungültiger Auftrag. Dieselbe UUID mit demselben Inhalt liefert die ursprüngliche Quittung. Ein anderer Inhalt unter derselben UUID wird abgewiesen. Die Quittung speichert dafür nur einen SHA-256-Fingerabdruck, keine Kopie des alten privaten Auftrags.
- Der Server entscheidet pro Konto in einer Transaktion. Disjunkte Änderungen werden kombiniert, unterschiedliche Änderungen desselben Felds nicht. Sterne und Vormerkung sind ein Feld. Bei Konflikt wird kein Teil des Auftrags angewandt. Eine Entscheidung muss als *neuer* Auftrag gegen den aktuellen Stand formuliert werden. Die Ausgabe basiert immer auf dem aktuellen Stand, auch bei erneutem Senden alter Vorgänge.
- Eine Löschung hinterlässt die ID und Version als Löschmarkierung ohne Produktinhalt. Ein alter edit/create-Auftrag kann den Eintrag nicht stillschweigend neu anlegen. Ein veralteter Löschauftrag kann keine neuere Änderung entfernen. Die Probe behält Löschmarkierungen und Quittungen bewusst dauerhaft; vor produktivem Betrieb braucht es eine Aufbewahrungs- und Neuabgleichregel.
- Die Probe begrenzt Batches auf 100 Vorgänge und 256 KiB JSON. Textlängen sind beschränkt. Ungültige Vorgangs-ID oder zukünftiger bestätigter Stand brechen den Batch ab. Ungültige einzelne Aufträge mit gültiger UUID bekommen eine dauerhafte Ablehnung. Die Ausgabe liefert nur eigene aktive Einträge, nie Rohdaten fremder Konten.

## Was als Nächstes fehlt

1. Stabile kontogebundene Eintrags-UUIDs für vorhandene lokale IDs und bestätigte Basisversionen im SQLite-Client verwalten. Die [lokale Vormerkung](../mobile-prototype/outbox.mjs) ist **noch kein Wire-Auftrag**. Einen begonnenen Upload unverändert wiederholen; neue lokale Änderungen getrennt halten.
2. Authentifizierten Transport mit erneuter Autorisierung und bestätigter Kontobindung hinzufügen; die heutige Demo enthält keine Backend-Sitzung. Im isolierten Supabase-Projekt konkrete Auth-Tabellen, Rollen, konkurrierende Verbindungen, automatische Verknüpfungen, Identitätsentzug und Zugriff über die echte API prüfen. Kein produktiver Einsatz vor diesem Test.
3. Antwort und Quittungen atomar in SQLite übernehmen. Offene Bearbeitungen erhalten, Konflikte sichtbar machen. Zusammenführen mehrerer Codes, Medien, Freigaben, Widerrufe, Altbestände, Export und Kontolöschung in der App sind weitere Arbeiten. Die Probe liefert ausschließlich eine eigene Sammlung; sie belegt weder Kontaktrechte noch die gesamte A6/A10/A11-Abnahme auf Telefonen.
