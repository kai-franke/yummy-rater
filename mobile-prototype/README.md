# Yummy Rater am Regal

[Produkt](../PRODUCT.md) · [Gestaltung](../docs/DESIGN.md) · [Architektur](../docs/ARCHITECTURE.md) · [Kosten](../docs/KOSTEN.md)

## 0.8.0 · Daten kontrollieren

Alle Geräte abgleichen, Zahnrad öffnen und „Export und Kontolöschung“ wählen. Das ZIP enthält den aktuellen lokalen Stand in backup.json, die Einträge in entries.csv und eigene Aufnahmen unter photos. Empfangenes und Sitzungsschlüssel fehlen absichtlich. Textfelder mit Formelpräfix oder führender Null erhalten in der CSV ein schützendes Apostroph. Die Originalwerte stehen in JSON. Unverschlüsselte Kopien sicher verwahren. Für Löschtests ausschließlich ein synthetisches Konto verwenden. [Löschablauf und Grenzen](../supabase/README.md#medien-und-kontolöschung).

## 0.8.0 · Kontakte im nativen Test

Über das Zahnrad „Kontakte und Freigaben“ öffnen. Einen Anzeigenamen speichern, Link direkt teilen oder QR am zweiten Gerät in Kontakte scannen. Alternativ den Link einfügen. Neue Kontakte erhalten zunächst keine Bewertungen. Kontakt antippen, Auswahl oder alle künftigen Bewertungen wählen, Notiz und Foto einzeln einschalten, Vorschau prüfen und speichern. Vor Änderungen offene Vorgänge im Regal abschließen. Für einen sofortigen beidseitigen Entzug den Kontakt entfernen. Offline bleibt der letzte Stand bis zum Abgleich lesbar. Die HTML-Demo verwendet weiterhin feste Beispielurteile.

## 0.6.1 · Native Anmeldung und Supabase

Ohne Konfiguration bleibt der Prototyp in der lokalen Demo. Für den [nativen Test mit Supabase](../supabase/README.md) den Stand aller Migrationen im isolierten Projekt prüfen, die gewünschten Anbieter einrichten und den Build mit Projektkennung und öffentlichem Schlüssel erstellen. Nach Anmeldung werden eigene Einträge, Notizen und Fotos an dieses Testprojekt übertragen. Nur synthetische Daten verwenden. Der Browser bleibt immer im Demomodus.

Im Regal zeigt die App den Stand des Abgleichs. Änderungen ohne Netz bleiben in der lokalen Warteschlange. Bei abgelaufener Sitzung „Erneut anmelden“ wählen und denselben Zugang verwenden. Die [lokalen PostgreSQL-Tests](test/postgres.test.mjs) laufen ohne Projekt, Mailversand und externe Konten.

## 0.6.0 · Geräteabgleich ausprobieren

Im Testkonto über das Zahnrad **Abgleich pausieren** wählen, im Regal ein Produkt ändern und speichern. In den Einstellungen bei Verbindung **Bestätigung ausfallen lassen** wählen. Über **Zu Testgerät 2** lässt sich die Änderung schon sehen. Zurück auf Testgerät 1 **Abgleich fortsetzen** und das Regal öffnen. Der erneute Versand erzeugt keinen zweiten Eintrag.

Für einen Konflikt auf dem ersten Gerät pausieren und auf beiden Geräten unterschiedliche Sterne vergeben. Nach dem Fortsetzen im Regal **Änderungen vergleichen** wählen. Eine Änderung der Notiz und eine Änderung der Sterne übernimmt die App automatisch. [Prüfablauf für A4, A6, A10 und A11](../docs/GERAETETEST.md#version-060-prüfen).

**Packungen verbinden.** Zwei eigene Produkte mit Barcode speichern. In der Produktansicht „Packungen verbinden“ wählen und die zweite Packung antippen. Für jeden Unterschied die gewünschte Angabe wählen und bestätigen. Beide Codes führen zum selben Eintrag. Löschen entfernt den eigenen Eintrag für alle verbundenen Codes. Geteilte Urteile bleiben bei der jeweiligen Packung.

Beide Testgeräte und die Gegenstelle liegen im selben Browser oder auf demselben Telefon. Das bisherige Regal dient beim Update als gemeinsamer Ausgangsstand. In der [Simulation](../docs/ARCHITECTURE.md#lokaler-abgleich-ab-060) bleiben die Daten lokal. Ein anderes Telefon erhält keine Änderungen.

## 0.5.0 · Zu Hause bewerten

**Ohne Barcode.** Im Regal **+** wählen und einen Namen eingeben. Marke und Beschreibung lassen sich bei Bedarf einblenden. „Möchte ich probieren“, „Unbewertet“ oder einen bis fünf Sterne wählen und speichern. Sterne lösen die Vormerkung ab. Über „Unbewertet“ lassen sie sich wieder entfernen. Notiz, Foto und Wiederkaufantwort bleiben beim Wechsel erhalten.

**Mit Barcode im Flugmodus.** Wer „Detailabrufe erlauben“ gewählt hat, kann eine unbekannte Packung sofort speichern. Sobald das Regal wieder eine Verbindung hat, fragt es fehlende Angaben bei Open Food Facts ab. Das funktioniert auch nach einem Neustart. „Keine Detailabrufe“ verwirft ausstehende Anfragen. [Prüfablauf A4 und A5](../docs/GERAETETEST.md#version-050-prüfen).

## Ein eigenes Regal pro Konto

Die Demo startet mit einer **simulierten Anmeldung**. Sie verschickt keine E-Mails und braucht keine Zugangsdaten. Zum Anmelden muss das Gerät eine Verbindung melden. Die eingerichtete Sammlung öffnet sich anschließend auch im Flugmodus. Bitte ausschließlich Testdaten eingeben.

| Anmeldung | Testkonto | Was beim ersten Öffnen zu sehen ist |
| --- | --- | --- |
| Google | Mia | Das bisherige Regal mit neun Beispielprodukten oder der vorhandene Stand der früheren Demo |
| GitHub | Alex | Nur der Haferdrink mit zwei Sternen und „Nein“ |
| Apple | Noah | Ein leeres Regal |
| E-Mail | Kim | Ein leeres Regal nach Eingabe des angezeigten Testcodes `246810` |

**Update auf 0.5.0.** Die Test-APK (Build 6) direkt über der bisherigen Testversion installieren und deren Daten behalten. Bei abweichender Signatur abbrechen. Beim Wechsel von 0.3.0 beim ersten Start mit Verbindung „Mit Google anmelden“ für **Mia** wählen. Nur dieses Testkonto verwendet die bisherige lokale Datenbank, die Fotodateien und die Entscheidung zu Open Food Facts. Diese Zuordnung gilt ausschließlich für die fiktive Demo.

**Konto wechseln.** Im Regal das Zahnrad öffnen und unten „Konto wechseln oder abmelden“ wählen. Bis „Jetzt abmelden“ lässt sich der Vorgang abbrechen. Nach der Abmeldung bleibt die Sammlung lokal erhalten. Erneut anmelden, um sie wieder zu öffnen. Ein anderes Gerät kennt die Änderungen noch nicht. Die Testkonten sind frei auswählbar und bieten keinen Schutz vor anderen Personen am selben Gerät.

Der [Ablauf für A1](../docs/GERAETETEST.md#version-040-prüfen) beschreibt die Prüfung. Für echte Testanmeldungen braucht es ein [isoliertes Projekt und einen konfigurierten nativen Build](../supabase/README.md). Die HTML-Datei bleibt immer im Demomodus.

**Eigenes Foto aufnehmen.** Im Produkt auf das Bild mit dem Kamerasymbol tippen. Bei einem vorhandenen Bild „Foto aufnehmen“ wählen. Auslösen, Vorschau prüfen und „Foto verwenden“ antippen. Erst **Speichern** übernimmt die Änderung ins Regal. Das gilt auch beim Ersetzen oder Entfernen. In der Demo bleibt das eigene Foto lokal. Nach dem Entfernen erscheint wieder das bisherige Produktbild oder der Platzhalter. Bei gesperrter Kamera lässt sich das Produkt weiterhin ohne Foto bewerten.

Beim ersten Öffnen eines Kontos zwischen **Detailabrufe erlauben** und **Keine Detailabrufe** wählen. Beides funktioniert im Flugmodus. Die App merkt sich die Entscheidung und öffnet danach direkt das Regal. Das Zahnrad oben im Regal öffnet die **Persönlichen Einstellungen**. Dort lässt sich die Wahl jederzeit ändern. Eine im vorigen Build ausdrücklich gespeicherte Wahl gilt nur für die Detailansicht und offline vorgemerkte Abrufe. **Regalbilder erlauben** ist eine zweite, unabhängige Wahl pro Konto und Gerät. Sie betrifft auch importierte, nie geöffnete Produkte. Ohne ausdrückliche Zustimmung kein automatischer Bildabruf. [Grenzen und Größenprobe A18](../docs/REGALBILDER.md).

Für automatische Angaben eine echte Lebensmittelpackung scannen oder ihren Code eingeben. Nur Testdaten verwenden. Die zehn Nummern der Demo bleiben lokal.

- Das Regal, die lokale Suche und eigene Bewertungen funktionieren ohne Netz. Ein neuer Scan wird erst mit „Speichern“ zum Eintrag. Ohne Barcode genügt weiterhin der Name.
- Name, Marke, Beschreibung und Bild sind Vorschläge. Texte lassen sich korrigieren oder leeren, das Bild lässt sich entfernen. Mit „Speichern“ bestätigen. Eine neue Antwort füllt nur freie, unberührte Felder. Bei schon gespeicherten Produkten sichert die App Ergänzungen automatisch, ohne offene Änderungen mitzuspeichern.
- Bei Ausfall manuell weiterarbeiten. Später den Eintrag öffnen oder „Erneut versuchen“ wählen. Vorhandene Bilder liegen lokal. Datenquelle und Lizenzen stehen in der Produktansicht und in den [technischen Hinweisen](../docs/ARCHITECTURE.md#open-food-facts-in-020).

## In einer Minute ausprobieren

Auf Android die lokal signierte Test-APK installieren oder im Browser die erzeugte Datei `Yummy-Rater.html` öffnen. Das [Testblatt](../docs/Scantest.pdf) auf einem zweiten Bildschirm anzeigen oder ausdrucken. Die Nummern sind fiktiv. Die Kamera lässt sich durch Eingabe der Nummer oder Antippen eines Beispielscans ersetzen.

1. Mit dem Testkonto Mia anmelden. Im Regal die Kachel **Haferdrink Barista** öffnen. Eigene Sterne und Wiederkaufantwort mit Lisas Urteil vergleichen. Über „Sammlung“ zurückkehren.
2. **Scannen** antippen, im Browser zusätzlich **Kamera starten**. Kamerazugriff erlauben und den ersten Barcode zeigen. Der Haferdrink hat fünf eigene Sterne und „Ja“. Lisa vergibt drei Sterne und antwortet „Vielleicht“.
3. Den zweiten Code scannen oder `2000000000077` eingeben. Den Mangosaft hat anfangs nur Lisa bewertet. Fünf Sterne, „Nein“, „Speichern“ antippen. Die App schließen, neu starten und das Produkt wieder öffnen. Beide Urteile bleiben getrennt. Das Löschen des eigenen Eintrags lässt Lisa sichtbar.
4. Über **Unbekannter Code** eine Packung ohne Stammdaten erfassen oder über **+** einen Namen ohne Code eintragen. Im Suchfeld findet auch „haferdrnk“ den Haferdrink. Oben rechts die Sprache wechseln.
5. Filter „Lisa“ und „mindestens 4/5“ kombinieren. Der Mangosaft passt. Beim Haferdrink zählen in diesem Fall Lisas drei Sterne.

In der Demo wird die Sammlung nur auf diesem Gerät gespeichert. Die Android-Testversion enthält Google ML Kit für die Barcode-Erkennung. Im Flugmodus hat das SDK Diagnoseereignisse für einen späteren Versand vorgemerkt. Welche Felder bei einer Verbindung übertragen werden, wurde nicht geprüft. Die [Testanleitung](../docs/GERAETETEST.md) beschreibt den Lauf ohne Netz.

Die Webversion verwendet je Konto eigene Schlüssel im Browser-Speicher. Mia behält `yummy-prototype-v1`. Browser können Kamera und Speicherung lokaler Dateien einschränken. Auf `localhost` oder über HTTPS lassen sich die Kamerarechte im Browser verwalten. Bei gesperrtem Speicher bleibt die Sammlung geschlossen und die Demo zeigt einen Hinweis.

Auf dem Telefon speichert [Expo SQLite](store.native.js) Produktzeilen, Sprache und Sortierung in einer eigenen Datei pro Konto. Mia behält `yummy-prototype.sqlite`. Pro [Transaktion](offline.mjs) wird die gesamte Änderung übernommen oder zurückgerollt. Ein vorhandener Stand der früheren **Demo** unter `yummy-prototype-v1` wird einmalig aus dem nativen Schlüssel-Wert-Speicher übernommen. Die Wahl für Open Food Facts liegt getrennt von den Einträgen. Für Mia bleibt sie unter `off-enabled` im nativen SQLite-Schlüssel-Wert-Speicher bzw. unter `yummy-off-enabled` im Browser gespeichert.

## Aus dem Repository starten

Getestet mit Node.js 24 und npm. Das Verzeichnis hat eine eigene Paketdatei und eine eigene Lockdatei. Im Projektstamm ausführen.

```sh
cd mobile-prototype
npm ci
npm test
npm run web
```

| Befehl in diesem Verzeichnis | Ergebnis |
| --- | --- |
| `npm run web` | Expo-Webserver auf Port 4388. Ohne Parameter startet das Regal mit der Scantaste unten. |
| `npm start` | Expo-Entwicklungsserver auf Port 4388 für ein kompatibles Expo Go oder einen Development Build. Nur einen Server gleichzeitig starten. |
| `npm run bundle` | Expo exportiert JavaScript und Assets für iOS, Android und Web. [standalone.mjs](standalone.mjs) erzeugt anschließend `dist/Yummy-Rater.html` einschließlich Schriften und Bildern. Das Verzeichnis `dist/` ist vom Versionsverlauf ausgenommen. |
| `npm test` | Tests für [Kontozugriff](test/accounts.test.mjs), Sammlung, Scanner, [Produktvorschläge](test/food.test.mjs), [SQLite](test/offline.test.mjs) und Abgleich einschließlich PostgreSQL. |
| `npm run check:oauth` | [Google und GitHub im Staging-Projekt prüfen](../supabase/README.md#google-und-github-auf-staging-testen). Benötigt die lokale Supabase-Konfiguration und eine Verbindung zum Projekt. |
| `npm run test:camera` | Packungen verbinden, Gerätewechsel mit verlorener Antwort, Konflikt und Löschung, Bewerten ohne Code in zwei Konten, Nachladen und Widerruf nach Offline-Speicherung, Kontowechsel mit Offline-Neustart, vier Scannerfälle, zwei Tests zur Fotoaufnahme, zwei Tests mit verspäteten Produktantworten und zwei Tests zur Speicherung der persönlichen Wahl in den [Browsertests](test/camera.mjs) mit dem letzten HTML-Export und dem gedruckten Inhalt des [Testblatts](../docs/Scantest.pdf). Vorher `npm run bundle` ausführen. |

Die Kameratests brauchen die Entwicklungsabhängigkeiten (`npm ci --include=dev`), Chromium und `pdftoppm` aus Poppler. Bei einem anderen Browserpfad als `/usr/bin/chromium` die Variable `CHROMIUM` setzen. Der Test startet einen temporären Server auf dem eigenen Rechner und ein frisches Browserprofil mit simulierter Kamera. Die Tests sperren externe Anfragen oder beantworten sie mit lokalen Testdaten. Die Tests simulieren auch Verbindungsverlust und Wiederverbindung. Eine physische Kamera ist dafür nicht nötig.

Für den früheren Designvergleich öffnet `?variant=A`, `?variant=B` oder `?variant=C` im Webserver die gewählte Variante mit Umschalter. Bei einer lokal geöffneten HTML-Datei stattdessen z. B. `#variant=A` anhängen und neu laden. Im regulären Start bleibt die Auswahl ausgeblendet.

## Was der Versuch belegt

- Die [SQLite-Probe](test/outbox.test.mjs) prüft unter anderem die Übernahme des aktuellen Regalstands aus der früheren lokalen Warteschlange. Im nativen Test werden neue Änderungen samt Auftragsnummer in derselben Transaktion gespeichert. Bei einer Wiederholung bleibt die Nummer erhalten.
- Im Webexport wurden Suche, Filter, Sprachen, Variantenwechsel, Beispielscans, Speichern bei abgeschaltetem Netz, erneutes Laden und Löschen geprüft. Die einzelne HTML-Datei lief über einen lokalen Webserver. Der Cloud-Browser sperrte den Direktaufruf über `file:`. Der eingebaute ZXing-Decoder las alle drei Barcodes aus simulierten Kamerastreams ohne Netz. Bei verweigerter Kameranutzung funktionierte die manuelle Eingabe.
- Die Modellfälle bilden ein einzelnes Produkt im Arbeitsspeicher ab. Sie zeigen, wie zwei Bearbeitungen, ein verlorenes Ergebnis, eine eingeschränkte oder widerrufene Freigabe und eine doppelte Vorgangs-ID behandelt werden sollen. Der neue [Abgleich im Testkonto](sync.mjs) wird zusätzlich mit SQLite und in der Bedienoberfläche geprüft.
- Der [Gerätetest](../docs/GERAETETEST.md) beschreibt die APK, den aktuellen Prüfstand und die offenen Versuche mit echten Packungen auf iPhone und Android.
- Die [Pilot-Checkliste](../docs/PILOT.md) trennt lokale Tests, Staging-Proben und offene Prüfungen auf Telefonen. Der Prototyp hat keinen Zugriff auf die bestehende Anwendung oder deren Daten.

Die Wortmarke und das Ersatzbild stammen aus dem bestehenden Projekt. Das [Bild mit neun fiktiven Verpackungen](assets/packshots.png) wurde für diesen Versuch generiert. Die sichtbaren Ausschnitte dienen nur der Wiedererkennung. Die Beispieldaten sind kein Produktkatalog.
