# Wem welche Daten gehören

[Begriffe](../GLOSSARY.md) · [Architektur](ARCHITECTURE.md) · [Übernahme](MIGRATION.md)

Dieser Entwurf beschreibt fachliche Beziehungen. Für den Pilotbetrieb sind PostgreSQL in Supabase und eine lokale SQLite-Datenbank je Konto vorgeschlagen. Die Namen der Tabellen bleiben offen.

## Beziehungen

```mermaid
erDiagram
    KONTO ||--|{ ZUGANG : nutzt
    KONTO ||--o{ EINTRAG : besitzt
    EINTRAG ||--|| PRODUKT : beschreibt
    PRODUKT ||--o{ BARCODE : hat
    EINTRAG ||--o| BEWERTUNG : enthaelt
    EINTRAG ||--o{ FOTO : verwaltet
    KONTO ||--o{ FREIGABE : erteilt
    KONTO ||--o{ FREIGABE : empfaengt
    FREIGABE ||--o{ EINZELAUSWAHL : umfasst
    EINTRAG ||--o{ EINZELAUSWAHL : betrifft
```

Der Entwurf ordnet Produktangaben zunächst dem jeweiligen Konto zu. So kann eine Person zwei Größen zusammenfassen, während eine andere die Größen getrennt bewertet. Öffentliche Vorschläge aus Open Food Facts können über einen Code wiederverwendet werden. Private Korrekturen bleiben beim Eigentümer.

| Objekt | Regeln |
| --- | --- |
| Konto und Zugang | Ein aktives Konto besitzt mindestens einen verifizierten Zugang. Ein bestimmtes Paar aus Anbieter und Anbieterkennung gehört höchstens einem Konto. Altbestände mit ungeklärter Zuordnung bleiben bis zur Klärung geschützt. |
| Produkt und Barcode | Stabile interne Produkt-ID auch ohne Code. Originalschreibweise als Text erhalten. Für den Vergleich nur validierte, gleichwertige GTIN-Darstellungen vereinheitlichen. Pro Konto darf eine bestätigte Kennung nur zu einem aktiven Produkt führen. |
| Eintrag | Gehört genau einer Person. Verbindet Produkt, Zustand, persönliche Notiz, eigene Bilder und aktuelle Bewertung. Die Notiz kann auch ohne Sterne bestehen. |
| Bewertung | Pro Eintrag höchstens eine aktuelle Bewertung. Ganze Sterne 1–5, Wiederkauf optional mit den Werten Ja, Vielleicht oder Nein. Fehlende Antwort und Nein bleiben unterscheidbar. |
| Foto | Herkunft, Eigentümer, Original, lokale Vorschau und Übertragungsstand getrennt festhalten. Externe Produktbilder erhalten eine Quellenangabe. |
| Einladung und Kontakt | Eine Einladung per Link oder QR-Code führt nach Annahme zu einer Beziehung zwischen zwei verschiedenen Konten. Einladungen einmalig und zeitlich begrenzt auslegen. |
| Freigabe und Einzelauswahl | Eine Freigabe hat genau eine Richtung. Je Kontakt gilt „Alle“ oder „Auswahl“. Bei Auswahl entscheidet die Liste der freigegebenen Einträge. Sichtbarkeit von Notiz und eigenem Bild getrennt festhalten, standardmäßig aus. |
| Geräteabgleich | Je Konto und Gerät den bestätigten Empfangsstand, ausstehende Vorgänge, Konflikte und Löschmarkierungen trennen. Technische Zwischenstände bleiben nur so lange wie für einen sicheren Abgleich erforderlich. |

## Speicherung im Pilotbetrieb

| Wo | Welche Daten | Welche Regel schützen wir damit? |
| --- | --- | --- |
| PostgreSQL | Interne Konto-ID, geprüfte Zuordnung zur Anmeldung, gesonderter Importschlüssel für den Altbestand | Das Zusammenführen von Zugängen bei einem Anbieter darf keine Altbestände verbinden. Die E-Mail ist kein Importschlüssel. |
| PostgreSQL | Eigentümer, Eintrag, Version, bestätigte Codes, Freigaben und erlaubte Felder | Pro Konto und normiertem Code ist nur eine aktive Zuordnung möglich. Bei Abfragen anderer Personen private Notiz und Bildreferenz schon auf dem Server weglassen, außer die berechtigte Person hat sie ausdrücklich geteilt. |
| PostgreSQL | Eindeutige Quittung je Konto und Vorgangs-ID, Versionsstand je Empfängerkonto, Löschmarkierungen | Eine verlorene Antwort lässt sich sicher wiederholen. Die Transaktion erhöht bei einem Widerruf auch den Stand des betroffenen Empfängers. Vor dem Löschen alter Quittungen an lange getrennte Geräte denken. Zu alte Aufträge erfordern einen Neuabgleich. |
| SQLite | Letzte vollständig empfangene Sicht, eigene offene Änderungen, ungelöste Konflikte, Suchindex und Referenzen auf Vorschaubilder | Unbestätigte eigene Änderungen überstehen einen Neustart. Eine vollständige neue Sicht ersetzt alte Freigaben auch dann, wenn nur das Recht auf die Notiz entfällt. Alte Indexeinträge und lokale Bildkopien werden ebenfalls bereinigt. |
| Gerät und privater Bildspeicher | Getrennte Objekt-IDs für Original und Vorschau, Eigentümer, Zuordnung und Übertragungsstatus | Eine wiederholte Übertragung verwendet dieselbe Objekt-ID. Das Original bleibt bis zur bestätigten Übernahme auf dem Gerät. Eine Objekt-ID allein gewährt keinen Zugriff. |

Die [Abgleichregeln](ARCHITECTURE.md) beschreiben Wiederholung und Widerruf. Freigaben als fremde Daten getrennt von persönlichen Einträgen halten. Die Kontaktnamen, Notizen und Sterne aus der [Demo](../mobile-prototype/README.md) sind lokale Beispieldaten. Die vereinfachte Speicherung dort ist kein Schema für den Pilotbetrieb.

## Zustände eines Eintrags

| Sichtbarer Zustand | Sterne | Bedeutung |
| --- | --- | --- |
| Möchte ich probieren | Keine | Ausdrücklich vorgemerkt |
| Unbewertet | Keine | Gespeichert ohne Vormerkung oder Urteil |
| Bewertet | 1–5 | Aktuelles eigenes Urteil |

Ein Scan ohne Speichern erzeugt keinen Eintrag. Bei einem Produkt ohne Barcode genügt ein Name. Ein unbekannter Barcode genügt auch ohne Namen zur Offline-Erfassung. Beim Bewerten endet die Vormerkung. Beim Entfernen der Sterne lautet der vorgeschlagene Folgezustand „Unbewertet“. Persönliche Eingaben einschließlich bewusst geleerter Felder sind vor späterer automatischer Anreicherung geschützt.

## Zwei Packungsgrößen zusammenführen

1. Die Person wählt zwei eigene Produkte. Beide Codes, Bilder, Urteile, Notizen und betroffene Freigaben sind vorab sichtbar.
2. Sie wählt bei Abweichungen für jedes Feld den gewünschten Wert, etwa die Sterne der kleinen Packung und die Wiederkaufentscheidung und Notiz der großen. Kein Zeitstempel entscheidet an ihrer Stelle.
3. Abbruch lässt beide Stände unverändert. Bei Bestätigung werden alle Codes, das gewählte Urteil und die gewählten Inhalte in einem Schritt zugeordnet. Die früheren Referenzen führen zum verbleibenden Eintrag.
4. Der Vorschlag erweitert keine individuellen Freigaben unbemerkt. Geänderte Sichtbarkeit vorab zeigen und bestätigen lassen. Rechte für Notizen und Bilder gesondert prüfen. Andere Konten behalten ihre eigene Zuordnung.
5. Haben sich die Quelldaten inzwischen geändert, die offenen Unterschiede erneut zeigen. Einen wiederholten Auftrag genau einmal anwenden. Erst nach Bestätigung ungenutzte eigene Medien bereinigen.

## Beispiel für eine Freigabe

Anna teilt alle Bewertungen mit Ben, aber nur eine ausgewählte Bewertung mit Chris. Ausschließlich Ben darf bei diesem Produkt Annas Notiz sehen. Chris hat dasselbe Produkt selbst bewertet.

- Ein Scan bei Chris zeigt sein Urteil und Annas freigegebene Sterne getrennt. Annas Notiz und eigenes Foto fehlen auch in den gelieferten Daten.
- Ein neues Urteil Annas erscheint nach dem Abgleich bei Ben. Chris erhält es nur bei entsprechender Auswahl.
- Widerruft Anna die Freigabe, verliert Chris beim folgenden Abgleich die fremden Inhalte. Sein Eintrag, Foto und Urteil bleiben bestehen.
- Bei codegleichen Treffern zeigt die Suche ein Produkt mit getrennten Urteilen. Ähnliche Namen allein lösen weder eine Zusammenführung noch eine Freigabe aus.
