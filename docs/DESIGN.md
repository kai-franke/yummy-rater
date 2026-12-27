# Am Regal mit einer Hand

[Produkt](../PRODUCT.md) · [Bedienprototyp starten](../mobile-prototype/README.md) · [Abnahme auf Geräten](MVP.md)

**Design B · Regal ist die gewählte Startansicht.** Große Verpackungsbilder helfen beim Wiedererkennen, auch wenn der Produktname entfallen ist. Unter dem Bild stehen Marke, Name, Sterne und Wiederkaufantwort. Die Einzelansicht nach dem Scan stellt das eigene Urteil vor die Kontakturteile.

## Erste Nutzung und Einstellungen

Vor dem ersten Zugriff erscheint die Anmeldung. Bei späteren Starts öffnet sich die eingerichtete Sammlung auch offline. In den persönlichen Einstellungen kann man sich nach einem Hinweis zum lokalen Speicher abmelden und das Konto wechseln. Beim ersten Öffnen pro Konto erklärt die App, welche Daten Open Food Facts bei einer Abfrage erhält. „Automatisch laden“ und „Ohne Abruf nutzen“ sind gleichwertige Optionen ohne Vorauswahl. Beide führen direkt ins Regal. Das Zahnrad oben im Regal öffnet die persönlichen Einstellungen und zeigt die aktuelle Wahl mit einem Häkchen. Der Scanner und die Produktansicht enthalten keine Einstellung zum Datenabruf.

## Aufbau des Regals

- Auf dem Telefon stehen zwei Kacheln nebeneinander. Ab 600 logischen Einheiten verfügbarer Inhaltsbreite sind es drei, ab 860 vier. Das Verpackungsbild ist quadratisch. Die gesamte Kachel öffnet das Produkt.
- Oberhalb des Regals stehen Suche, Filter, Trefferanzahl und Sortierung. Die Sortierung bleibt nach einem Neustart erhalten. Ein Suchergebnis bleibt auch dann eine Kachel, wenn es der einzige Treffer ist.
- Am unteren Rand bleibt „Scannen“ erreichbar. Der Bereich ist vom scrollbaren Regal getrennt, sodass auch die letzte Kachel vollständig sichtbar werden kann.
- Die früheren Entwürfe A (Liste) und C (Fokus) sind im [Webprototyp](../mobile-prototype/README.md) über Vergleichslinks erreichbar. Im regulären Ablauf gibt es keinen Variantenwechsel.

## Was zuerst sichtbar ist

**Sammlung.** Eigene Kacheln zeigen das eigene Urteil oder den Zustand „Möchte ich probieren“ bzw. „Unbewertet“. Nur geteilte Produkte stehen unter „Mit mir geteilt“ mit dem Namen der bewertenden Person. Ein Produkt mit eigener und fremder Bewertung erscheint einmal im eigenen Regal. Die Detailansicht zeigt die freigegebenen Urteile getrennt.

**Scan.** Die Kamera öffnet sich erst nach Antippen. „Code eingeben“ bleibt immer erreichbar. Bei verweigertem Zugriff direkt die Eingabe anbieten. Nach einem Treffer die Kamera anhalten und dieselbe Produktansicht wie beim Antippen der Kachel öffnen. Mit „Scannen“ zum nächsten Produkt wechseln.

Auf dem Telefon genügt „Scannen“. Im Browser gibt es zusätzlich „Kamera starten“. Wer den Code eintippt oder die App verlässt, pausiert die Erkennung. Nach einer Ablehnung erst auf Wunsch erneut nachfragen. Wenn das System keine neue Anfrage erlaubt, die Geräteeinstellungen anbieten. Für den Vergleich gibt es ein [Testblatt mit drei Barcodes](Scantest.pdf).

**Produktansicht.** Das Paketbild hilft, die Variante zu prüfen. Name und Marke stehen beim Bild. Unmittelbar darunter steht „Deine Bewertung“. Große Sterne und die ausgeschriebene Wiederkaufantwort stehen zusammen. Darunter folgen die namentlich getrennten Kontakturteile. Ein Kontakturteil füllt niemals die eigenen Sterne aus.

| Situation | Deutsch | English |
| --- | --- | --- |
| Eigene Bewertung fehlt | Unbewertet | Unrated |
| Für später vorgemerkt | Möchte ich probieren | Want to try |
| Nur fremdes Urteil vorhanden | Nicht in deiner Sammlung | Not in your collection |
| Keine Treffer ohne Netz | Auf diesem Gerät nicht gefunden | Not found on this device |
| Lokal gesichert | Auf diesem Gerät gespeichert | Saved on this device |
| Offener Konflikt | Welche Angabe möchtest du behalten? | Which value do you want to keep? |
| Freigabe erteilen | Auch meine Notiz teilen | Share my note too |

**Produktfoto.** In der Detailansicht kennzeichnet eine kleine grüne Kamera die antippbare Bildfläche. Ohne Bild öffnet sich die Kamera direkt. Ein vorhandenes Bild lässt sich zuerst groß ansehen. „Foto verwenden“ legt die Auswahl in den Entwurf, ein Hinweis erinnert ans Speichern. „Abbrechen“ kehrt zur Bewertung zurück. Das Regal zeigt das gespeicherte eigene Foto vor der Produktvorschau.

**Schnellbewertung.** Nach dem Scan stehen fünf einzeln wählbare Sterne, „Wieder kaufen?“ mit Ja, Vielleicht und Nein sowie „Speichern“ bereit. Notiz, Foto und Produktkorrekturen öffnen sich bei Bedarf. Das Speichern ohne Wiederkaufantwort bleibt möglich. Kein Dialog unterbricht die drei Berührungen.

**Kontakte.** Pro Person zwei getrennte Abschnitte „Ich teile“ und „Mit mir geteilt“. Vor Freigabe eine Vorschau der tatsächlich sichtbaren Angaben zeigen. Beim Widerruf auf die Verzögerung bis zum nächsten Geräteabgleich hinweisen.

## Gestaltungswerte zur Erprobung

| Rolle | Vorschlag |
| --- | --- |
| Grundfläche und Text | Warmes Papier `#FFFCF5`, dunkle Schrift `#1C2823`, Nebenangaben `#57635C` |
| Hauptaktion | Sonnengelb `#F1CB42` mit dunkler Schrift für „Scannen“ und „Speichern“. Gelbe Sterne mit Kontur `#966000`. |
| Fokus und Entscheidung | `#17654B` als Fokusfarbe. Wiederkauf mit Häkchen, Strich oder Kreuz, Farbe und Text kennzeichnen. |
| Schrift und Maße | Lokal eingebettete Manrope, Grundtext 16, Trefferflächen mindestens 48 × 48 in logischen Einheiten. Die ganze Zeile oder Kachel öffnet das Produkt. |
| Bedienung | Texte ergänzen Farbe und Symbole. VoiceOver und TalkBack melden z. B. „Vier von fünf Sternen, ausgewählt“. Bedienreihenfolge und reduzierte Bewegung beachten. |

## Vorhandenes Material

Die [weiße Wortmarke](../public/yummy_rater_logo.svg) passt auf dunklen Grund, die [graue Variante](../public/yummy_rater_logo_dark.svg) auf eine helle Fläche. Das [Ersatzbild](../public/no_product_image.jpg) dient fehlenden Fotos. Den [Sternenhintergrund](../public/yummy-rater_card_background_star.jpg) sparsam in der leeren Sammlung erproben. [PSD-Quelle](../public/no_product_image.psd) und [Web-Favicon](../public/favicon.ico) archivieren. Der Prototyp verwendet einen [gelben Stern im Scanrahmen](../mobile-prototype/assets/icon.svg) als [App-Symbol](../mobile-prototype/assets/icon.png).

## Prüfen

Auf dem Telefon zuerst den Haferdrink anhand der Verpackung finden und das eigene Urteil nennen. Dann den nur von Lisa bewerteten Mangosaft und einen unbekannten Code scannen. Zeit bis zur Antwort, Verwechslungen und überflüssige Eingaben festhalten. Ein fehlender eigener Eintrag lässt offen, ob die Person das Produkt schon probiert hat.

Im Webexport blieben bei 320, 375, 430, 768 und 1440 Pixeln alle drei Ansichten bis zum letzten Produkt erreichbar. Hallmark meldete bei der Größenregel 39b zwei dokumentierte Ausnahmen. Produktzeilen und Kacheln sind absichtlich größer als ein einzelner Knopf, damit auch das Bild und das Urteil als Trefferfläche dienen.

Sammlung, Produkt und Kontakte jeweils beim Laden, leer, befüllt und im Fehlerfall prüfen. Bei einem Ladefehler bleiben vorhandene Daten lesbar. Ein fehlgeschlagener Speicherversuch erhält die Eingaben. Löschungen bestätigen lassen. Kleine Geräte, große Systemschrift, Bildschirmleser, entzogenes Kamerarecht und beide Sprachen im Flugmodus einbeziehen.
