# Vollständige Übernahme des Bestands

[Entscheidungen Q37, Q43–Q46](REQUIREMENTS.md) · [Datenmodell](DATA-MODEL.md) · [Abnahme A13](MVP.md)

**Alle bisherigen Nutzerinnen und Nutzer sollen ihre eigene Sammlung in der neuen App wiederfinden.** Die Datenübernahme umfasst auch unbewertete Einträge, Notizen, selbst hochgeladene Bilder, externe Bildverweise und vorhandene Profilangaben. GitHub bleibt dauerhaft verfügbar. Ein erfolgreicher Login allein beweist noch keine Zuordnung zu einem historischen Datensatz.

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
