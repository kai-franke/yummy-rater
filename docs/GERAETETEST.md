# Yummy Rater am Regal testen

[Produkt](../PRODUCT.md) · [Prototyp einrichten](../mobile-prototype/README.md) · [Testblatt](Scantest.pdf) · [Abnahmefälle](MVP.md)

**Ziel für 0.1.0** ist, im Flugmodus die eigene Einschätzung zu finden und eine neue Bewertung nach einem Neustart wiederzusehen. Neun fiktive Packungen und die Freigaben von Lisa und Ben liegen als Beispiele bei. Bitte keine persönlichen Daten verwenden. Es gibt keine Anmeldung und der Test greift auf keine bestehenden Konten zu.

## Test vorbereiten

1. Das [Testblatt mit drei Barcodes](Scantest.pdf) ausdrucken oder auf einem zweiten Bildschirm öffnen. Alternativ die Nummern eingeben.
2. Auf Android die Test-APK installieren. Die Datei enthält ARM64 und x86‑64 und setzt Android 7.0 oder neuer voraus. Das Paket heißt `app.yummyrater.prototype` und hat eine eigene lokale Testsignatur. Die App startet ohne Entwicklungsserver. Falls Android die Installation aus dieser Quelle sperrt, nur für die gewählte Quelle erlauben und das Recht nach der Installation wieder entfernen.
3. Flugmodus einschalten und WLAN ausschalten. Beim ersten Start ist das Regal bereits mit Beispielen gefüllt. Das persönliche Konto der geplanten App wird hier durch eine lokale Testidentität ersetzt.

**Diagnosedaten auf Android.** Der Barcode-Leser funktioniert ohne Netz. Beim Scannen hat Google ML Kit laut Systemprotokoll Ereignisse für einen späteren Versand vorgemerkt. Der Versuch blieb im Flugmodus. Der Inhalt und ein Versand bei Internetzugang wurden nicht untersucht. Wer die Testversion ausschließlich offline ausprobieren möchte, kann sie vor dem erneuten Verbinden deinstallieren. Dabei gehen die lokalen Testbewertungen verloren. Vor einem Familienpilot die Diagnosedaten und die benötigten Netzwerkrechte prüfen.

| Testcode | Produkt | Auf frischem Stand zu erwarten |
| --- | --- | --- |
| `2000000000008` | Haferdrink Barista | Eigene fünf Sterne und „Ja“, darunter Lisa mit drei Sternen und „Vielleicht“ |
| `2000000000077` | Mangosaft | Anfangs keine eigene Bewertung. Lisa gibt fünf Sterne und antwortet „Ja“. |
| `2000000000091` | Unbekannt | Leeres Formular mit diesem Code und ohne fremde Bewertung |

## Ein Rundgang in der App

1. **A2 · Wiederfinden.** Die Haferdrink-Kachel öffnen. Über „Scannen“ die Kamera aufrufen, den Zugriff verweigern und den ersten Code in „Code eingeben“ eintragen. Mit „Öffnen“ das Urteil vergleichen. Erneut auf „Scannen“ tippen, die Kamera erlauben und den ersten Code vorzeigen. Auch wenn der Code im Bild bleibt, darf nur eine Produktansicht erscheinen.
2. **A3 · Drei Berührungen.** Den Mangosaft scannen. Den fünften Stern, „Nein“ und „Speichern“ antippen. Auf die Bestätigung „Auf diesem Gerät gespeichert“ achten. Die App vollständig beenden und ohne Netz neu öffnen. Mangosaft hat jetzt ein eigenes „Nein“ und weiterhin Lisas „Ja“. Drei Sterne wählen und speichern. „Nein“ bleibt erhalten.
3. **A4 · Unbekanntes Produkt.** Den dritten Code scannen. „Testsaft“ und eine Notiz eintragen, bewerten und speichern. Die App sofort beenden. Nach dem Neustart den Code erneut eingeben. Name, Notiz und Sterne müssen am selben Produkt stehen. Die Suche nach „Testsaft“ liefert genau eine Kachel.
4. **A9 · Ohne Packung.** Nach „haferdrnk“ suchen. Anschließend die Suche leeren und „Lisa“ mit „mindestens 4/5“ kombinieren. Der Mangosaft passt, der Haferdrink fällt wegen Lisas drei Sternen heraus. Sortierung und Sprache ändern, neu starten und beides kontrollieren.

Auch mit eigenen Testpackungen unter hellem und schwachem Licht probieren. Bei einer Abweichung Gerät, Systemversion, Sprache, Nummer, Berechtigungszustand und Ergebnis festhalten. Zeit vom Sichtbarwerden des Codes bis zum eigenen Urteil auf echten Telefonen messen.

## Was geprüft wurde

Im [Android-Testbericht mit Bildschirmfotos](Android-Test.pdf) ist der Weg vom Scan bis zum erneuten Öffnen dokumentiert. Die virtuelle Rückkamera bekam nacheinander Bilder der drei EAN-13-Codes. Ein abgeschnittener Barcode blieb erwartungsgemäß ohne Treffer. Vollständig sichtbar öffneten alle drei Codes das richtige Produkt oder die Erfassung.

Der unbekannte Code wurde als „Testsaft“ mit vier Sternen und der Notiz „Mild“ gespeichert. Nach einem zweiten vollständigen App-Neustart im Flugmodus öffnete der Kamerascan diesen Eintrag mit allen drei Angaben. Der Scan des Mangosafts ergab die geänderten drei Sterne und „Nein“. Die Zahl der Produkte stieg bei der Neuanlage von neun auf zehn und blieb nach beiden erneuten Scans bei zehn.

| Umgebung | Ergebnis | Grenze |
| --- | --- | --- |
| Testblatt | Die gerenderte PDF-Seite ergab beim Auslesen alle drei vorgesehenen Nummern. | Druckqualität, Wölbung und Glanz einer Verpackung bleiben offen. |
| Chromium mit Testkamera | Vier [automatisierte Kameratests](../mobile-prototype/test/camera.mjs) prüfen die drei Barcodes aus der PDF als Videobilder und die manuelle Eingabe nach verweigerter Kamera. Nach erneutem Laden und Scannen blieben die Mangosaft-Bewertung sowie der neu angelegte Testsaft mit Notiz erhalten. Zusätzlich wurden Suche, Filter, Deutsch und Englisch sowie das Löschen des eigenen Urteils geprüft. | Die HTML-Datei kommt von einem lokalen Server. Erst danach wird das Netz für die Seite abgeschaltet. Der Direktaufruf als Datei kann je nach Browser eingeschränkt sein. |
| Node.js 24 und SQLite | 18 automatisierte Tests einschließlich Mehrfacherkennung, Berechtigungen und drei SQLite-Fällen. Schließen und erneutes Öffnen, ein Konflikt mit vollständigem Rollback und die einmalige Übernahme der bisherigen Demo sind geprüft. | Die SQLite-Tests nutzen echte lokale Datenbankdateien und einen Adapter für Node.js. Die vier Modelltests zum Abgleich laufen im Speicher. |
| Android-APK | `apksigner` bestätigte die Signaturen v2 und v3. `zipalign` bestätigte die Ausrichtung einschließlich 16-KiB-Seiten. Hermes, SQLite und die ML-Kit-Modelle sind enthalten. Kamera, Internet, Netzstatus und Vibration stehen im Manifest. Mikrofon- und allgemeine Dateirechte fehlen. Automatische Android-Backups sind deaktiviert. | Ausschließlich eine lokal signierte Testversion. |
| Android 11, Emulator x86‑64, Deutsch | Installation der signierten APK und erster Start im Flugmodus mit ausgeschaltetem WLAN. Die Kachel und die manuelle Eingabe nach verweigerter Kamera zeigten denselben Haferdrink mit fünf Sternen, „Ja“ und der Cappuccino-Notiz. Beim Mangosaft genügten drei Berührungen. Nach Beenden des App-Prozesses und Neustart blieben neun Produkte, eigene fünf Sterne und „Nein“ sowie Lisas fünf Sterne, „Ja“ und ihre Notiz erhalten. Das Ändern auf drei Sterne ließ beide Wiederkaufantworten und Lisas Bewertung unverändert. | Die Kontaktangaben stammen aus lokalen Testdaten. Die Mangosaft-Ansicht wurde über den Beispielscan geöffnet. |
| iOS | Expo-Export und native Projektgenerierung gelangen. Die Kameraerklärung ist auf Deutsch und Englisch vorhanden, eine Mikrofonfreigabe wird nicht angefragt. | Für eine Installation auf dem iPhone fehlen in der Linux-Umgebung Xcode, Signierung und Gerät. |

Freigaben sind simuliert. Fotoaufnahme, Konten, Open Food Facts und Synchronisierung gehören zu späteren Schritten. Der vollständige Fall A4 einschließlich Foto und nachträglicher Datenanreicherung steht aus. Die [Abnahme auf echten Telefonen](MVP.md) bleibt offen.

## Lokal neu bauen

Im Verzeichnis `mobile-prototype/` mit Node.js 24, JDK 17 und Android SDK ausführen. Für die Erzeugung und das erste Herunterladen der Abhängigkeiten ist Internetzugang erforderlich.

```sh
npm ci
npm test
npm run bundle
npx expo prebuild --no-install --platform android
cd android
./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a,x86_64
```

Die Datei liegt unter `app/build/outputs/apk/release/`. Das Expo-Vorlagenprojekt verwendet standardmäßig einen Entwicklungsschlüssel. Die verteilte Testdatei wird separat mit einem lokalen Testschlüssel signiert. Ein anderer Schlüssel ermöglicht kein direktes Update. Eine Deinstallation entfernt die lokalen Testbewertungen. Schlüssel, Kennwörter, APKs und erzeugte native Projekte gehören nicht ins Repository.

Für den Cloud-Test war die Weiterleitung zum vorgefertigten React-Native-Paket gesperrt. Deshalb wurde React Native 0.86.3 aus den Quellen desselben npm-Pakets für beide Architekturen lokal kompiliert. Der Testbuild nutzt Boost 1.83 und die passende Hermes-Bibliothek. Zur Verkürzung der Bauzeit waren native Compileroptimierung und Linkzeitoptimierung für React Native ausgeschaltet. Die Laufzeit dieses Builds eignet sich nicht für belastbare Leistungsmessungen. Diese lokale Anpassung berührt die normale Expo-Konfiguration im Repository nicht.
