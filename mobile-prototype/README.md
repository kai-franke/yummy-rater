# Yummy Rater am Regal

[Produkt](../PRODUCT.md) · [Gestaltung](../docs/DESIGN.md) · [Architektur](../docs/ARCHITECTURE.md) · [Kosten](../docs/KOSTEN.md)

**Der Prototyp startet in Design B · Regal.** Er zeigt die Situation nach der Anmeldung mit neun fiktiven Packungen und simulierten Freigaben von Lisa und Ben. Bitte ausschließlich Testdaten eingeben.

## Update auf 0.3.0

Die signierte Test-APK `Yummy-Rater-0.3.0.apk` (Build 4) direkt über die installierte Testversion 0.2.0 installieren. **Die alte App installiert lassen und ihre Daten behalten.** Bei einem Signaturfehler abbrechen und die Herkunft der APK prüfen. Ein neu erzeugter Debug-Build ist in der Regel anders signiert.

**Eigenes Foto aufnehmen.** Im Produkt auf das Bild mit dem Kamerasymbol tippen. Bei einem vorhandenen Bild „Foto aufnehmen“ wählen. Auslösen, Vorschau prüfen und „Foto verwenden“ antippen. Erst **Speichern** übernimmt die Änderung ins Regal. Das gilt auch beim Ersetzen oder Entfernen. Das eigene Foto bleibt lokal. Nach dem Entfernen erscheint wieder das bisherige Produktbild oder der Platzhalter. Bei gesperrter Kamera lässt sich das Produkt weiterhin ohne Foto bewerten.

Beim ersten Start zwischen **Automatisch laden** und **Ohne Abruf nutzen** wählen. Beides funktioniert im Flugmodus. Die App merkt sich die Entscheidung und öffnet danach direkt das Regal. Das Zahnrad oben im Regal öffnet die **Persönlichen Einstellungen**. Dort lässt sich die Wahl jederzeit ändern. Eine im vorigen Build ausdrücklich gespeicherte Wahl bleibt erhalten.

Für automatische Angaben eine echte Lebensmittelpackung scannen oder ihren Code eingeben. Nur Testdaten verwenden. Die zehn Nummern der Demo bleiben lokal.

- Das Regal, die lokale Suche und eigene Bewertungen funktionieren ohne Netz. Ein neuer Scan wird erst mit „Speichern“ zum Eintrag. Ohne Barcode genügt weiterhin der Name.
- Name, Marke, Beschreibung und Bild sind Vorschläge. Texte lassen sich korrigieren oder leeren, das Bild lässt sich entfernen. Mit „Speichern“ bestätigen. Eine neue Antwort füllt nur freie, unberührte Felder. Bei schon gespeicherten Produkten sichert die App Ergänzungen automatisch, ohne offene Änderungen mitzuspeichern.
- Bei Ausfall manuell weiterarbeiten. Später den Eintrag öffnen oder „Erneut versuchen“ wählen. Vorhandene Bilder liegen lokal. Datenquelle und Lizenzen stehen in der Produktansicht und in den [technischen Hinweisen](../docs/ARCHITECTURE.md#open-food-facts-in-020).

## In einer Minute ausprobieren

Auf Android die lokal signierte Test-APK installieren oder im Browser die erzeugte Datei `Yummy-Rater.html` öffnen. Das [Testblatt](../docs/Scantest.pdf) auf einem zweiten Bildschirm anzeigen oder ausdrucken. Die Nummern sind fiktiv. Die Kamera lässt sich durch Eingabe der Nummer oder Antippen eines Beispielscans ersetzen.

1. Im Regal die Kachel **Haferdrink Barista** öffnen. Eigene Sterne und Wiederkaufantwort mit Lisas Urteil vergleichen. Über „Sammlung“ zurückkehren.
2. **Scannen** antippen, im Browser zusätzlich **Kamera starten**. Kamerazugriff erlauben und den ersten Barcode zeigen. Der Haferdrink hat fünf eigene Sterne und „Ja“. Lisa vergibt drei Sterne und antwortet „Vielleicht“.
3. Den zweiten Code scannen oder `2000000000077` eingeben. Den Mangosaft hat anfangs nur Lisa bewertet. Fünf Sterne, „Nein“, „Speichern“ antippen. Die App schließen, neu starten und das Produkt wieder öffnen. Beide Urteile bleiben getrennt. Das Löschen des eigenen Eintrags lässt Lisa sichtbar.
4. Über **Unbekannter Code** eine Packung ohne Stammdaten erfassen oder über **+** einen Namen ohne Code eintragen. Im Suchfeld findet auch „haferdrnk“ den Haferdrink. Oben rechts die Sprache wechseln.
5. Filter „Lisa“ und „mindestens 4/5“ kombinieren. Der Mangosaft passt. Beim Haferdrink zählen in diesem Fall Lisas drei Sterne.

Die Sammlung wird nur auf diesem Gerät gespeichert. Die Android-Testversion enthält Google ML Kit für die Barcode-Erkennung. Im Flugmodus hat das SDK Diagnoseereignisse für einen späteren Versand vorgemerkt. Welche Felder bei einer Verbindung übertragen werden, wurde nicht geprüft. Die [Testanleitung](../docs/GERAETETEST.md) beschreibt den Lauf ohne Netz.

Die Webversion verwendet den Browser-Speicher unter `yummy-prototype-v1`. Browser können Kamera und Speicherung lokaler Dateien einschränken. Auf `localhost` oder über HTTPS lassen sich die Kamerarechte im Browser verwalten. Bei gesperrtem Speicher zeigt die Demo einen Hinweis.

Auf dem Telefon speichert [Expo SQLite](store.native.js) Produktzeilen, Sprache und Sortierung in `yummy-prototype.sqlite`. Pro [Transaktion](offline.mjs) wird die gesamte Änderung übernommen oder zurückgerollt. Ein vorhandener Stand der früheren **Demo** unter `yummy-prototype-v1` wird einmalig aus dem nativen Schlüssel-Wert-Speicher übernommen. Die Wahl für Open Food Facts liegt getrennt von den Einträgen unter `off-enabled` im nativen SQLite-Schlüssel-Wert-Speicher bzw. unter `yummy-off-enabled` im Browser.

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
| `npm test` | 29 Tests für Sammlung, Scanner, [Produktvorschläge](test/food.test.mjs), [SQLite](test/offline.test.mjs) und Abgleichmodell. |
| `npm run test:camera` | Vier Scannerfälle, zwei Tests zur Fotoaufnahme, zwei Tests mit verspäteten Produktantworten und zwei Tests zur Speicherung der persönlichen Wahl in den [Browsertests](test/camera.mjs) mit dem letzten HTML-Export und dem gedruckten Inhalt des [Testblatts](../docs/Scantest.pdf). Vorher `npm run bundle` ausführen. |

Die Kameratests brauchen die Entwicklungsabhängigkeiten (`npm ci --include=dev`), Chromium und `pdftoppm` aus Poppler. Bei einem anderen Browserpfad als `/usr/bin/chromium` die Variable `CHROMIUM` setzen. Der Test startet einen temporären Server auf dem eigenen Rechner und ein frisches Browserprofil mit simulierter Kamera. Die Tests sperren externe Anfragen oder beantworten sie mit lokalen Testdaten. Nach dem Laden der HTML-Datei läuft die Prüfung offline. Eine physische Kamera ist dafür nicht nötig.

Für den früheren Designvergleich öffnet `?variant=A`, `?variant=B` oder `?variant=C` im Webserver die gewählte Variante mit Umschalter. Bei einer lokal geöffneten HTML-Datei stattdessen z. B. `#variant=A` anhängen und neu laden. Im regulären Start bleibt die Auswahl ausgeblendet.

## Was der Versuch belegt

- Im Webexport wurden Suche, Filter, Sprachen, Variantenwechsel, Beispielscans, Speichern bei abgeschaltetem Netz, erneutes Laden und Löschen geprüft. Die einzelne HTML-Datei lief über einen lokalen Webserver. Der Cloud-Browser sperrte den Direktaufruf über `file:`. Der eingebaute ZXing-Decoder las alle drei Barcodes aus simulierten Kamerastreams ohne Netz. Bei verweigerter Kameranutzung funktionierte die manuelle Eingabe.
- Die Modellfälle bilden ein einzelnes Produkt im Arbeitsspeicher ab. Sie zeigen, wie zwei Bearbeitungen, ein verlorenes Ergebnis, eine eingeschränkte oder widerrufene Freigabe und eine doppelte Vorgangs-ID behandelt werden sollen. Die Bedienoberfläche ist davon getrennt.
- Der [Gerätetest](../docs/GERAETETEST.md) beschreibt die APK, den aktuellen Prüfstand und die offenen Versuche mit echten Packungen auf iPhone und Android.
- Konten, echte Freigaben, Geräteabgleich, Uploads, Zusammenführen, Export und Datenumzug bleiben Arbeiten für die [nächsten Schritte](../docs/ROADMAP.md). Der Prototyp hat keinen Zugriff auf die bestehende Anwendung oder deren Daten.

Die Wortmarke und das Ersatzbild stammen aus dem bestehenden Projekt. Das [Bild mit neun fiktiven Verpackungen](assets/packshots.png) wurde für diesen Versuch generiert. Die sichtbaren Ausschnitte dienen nur der Wiedererkennung. Die Beispieldaten sind kein Produktkatalog.
