# Yummy Rater am Regal testen

[Produkt](../PRODUCT.md) · [Prototyp einrichten](../mobile-prototype/README.md) · [Testblatt](Scantest.pdf) · [Abnahmefälle](MVP.md)

## Testpaket 0.8.2 · Build 12

**Signiertes Testpaket verfügbar; physische Abnahme offen.** [APK und Prüfsumme](https://github.com/kai-franke/yummy-rater/tree/d869bc7b04f389318b343dd20ce1beb81595deea) und [verifizierten Quell-/Artefaktstand](PILOT.md#veröffentlichtes-testpaket-und-offene-abnahme) vergleichen. Build 12 über die bestehende Testinstallation installieren, nicht vorher deinstallieren. Spätere Staging-Korrekturen benötigen ein eigenes Paket.

Für A18 auf einem isolierten Testkonto mit synthetischen Produkten die Vorschauen im eigenen Regal bei eingeschaltetem Abruf ohne Detailansicht prüfen. In einem zweiten Test mit ausgeschaltetem Abruf darf keine neue Vorschau aus dem Netz erscheinen. Bereits heruntergeladene Bilder bleiben im Flugmodus nach Neustart sichtbar. Ein eigenes Produktfoto und eine bewusst entfernte Vorschau haben Vorrang. Den Ablauf mit frisch synchronisierten Einträgen wiederholen. Keine echten Konten löschen oder Teständerungen im migrierten Regal vornehmen.

## Vorabstand 0.8.1 · Build 11

**Historischer Quellstand:** Die signierte ARM64-Testversion wurde inzwischen auf [android-0.8.1](https://github.com/kai-franke/yummy-rater/tree/android-0.8.1) veröffentlicht. Paketkennung bleibt `app.yummyrater.prototype`. Version und Buildnummer sind für ein direktes Testupdate von 0.8.0 vorbereitet. Die unten verlinkte APK für **0.8.0** ist keine 0.8.1. Die lokalen Galerieprüfungen stehen im [Arbeitsplan](GALERIE-UND-ZUGAENGE.md); der [Pilotprüflauf](PILOT.md) ist davon getrennt.

1. In der bisherigen privaten Build-Umgebung den tatsächlich geprüften Staging-Commit auschecken, die Paketverzeichnisse aus ihren Lockdateien installieren und `npm run test:pilot -- configured` für den konfigurierten Pilot ausführen. Für einen Anbietertest nur das isolierte Testprojekt verwenden. Abweichungen notieren.
2. Wie im Abschnitt zum **ARM64-Testpaket** bauen und ausschließlich mit dem bisherigen Testschlüssel über `mobile-prototype/scripts/sign-android.sh` signieren. Keinen Ersatzschlüssel erzeugen oder veröffentlichen. Das Skript prüft Paketname, Version, ARM64, bekanntes Zertifikat, v2/v3, 16-KiB-Ausrichtung und verbotene Berechtigungen im tatsächlich gebauten Manifest: insbesondere breite Medien-/Dateirechte, Audio sowie Zugriff auf Standort-Metadaten. Eine lokale Probe mit synthetischen Manifesten ist kein Nachweis für eine gebaute APK.
3. Erst nach bestandener Prüfung die signierte Datei und Prüfsumme getrennt vom Quellcode auf dem dedizierten Android-Branch bereitstellen. Erneut herunterladen; Bytezahl, SHA-256, Zertifikat, tatsächlichen Commit und Ergebnis festhalten. Keine Secrets, Rohfotos oder Keystores hochladen.
4. Über 0.8.0 installieren (nicht deinstallieren). Bestehendes Regal, ausstehende Aufträge und Fotos kontrollieren. A14 mit Kamera, Einzelbildauswahl, EXIF-Drehung/HEIC, Abbruch, knappem Speicher und ausgeschaltetem Netz durchführen. Am zweiten Telefon Sync, Export und gezielten Widerruf prüfen; keine echten Konten löschen.

## Version 0.8.0 prüfen

[ARM64-Testpaket](https://github.com/kai-franke/yummy-rater/raw/refs/heads/android-0.8.0/Yummy-Rater-0.8.0-ARM64.apk) · [Prüfprotokoll und Freigabecheckliste](PILOT.md)

**Android-Build 10** hat die gleiche Paketkennung und das gleiche Zertifikat wie 0.6.2. Der erneute Download ergab HTTP 200 und 67.814.867 Bytes. SHA-256 `eec50200dc2932c21ef4ce8dcf6ee48f7921c0c2ff60e26d94d9e2d08aaf25a1`. Signaturen v2/v3 und 16-KiB-Ausrichtung geprüft. Den bisherigen Stand behalten und das Paket darüber installieren. Keine echten Produkt- oder Kontodaten verwenden.

1. Vor dem Update synchronisieren. Danach im Flugmodus Sammlung, Einstellungen, Bilder und Warteschlange vergleichen. Google, GitHub und E-Mail auf getrennten kontrollierten Adressen prüfen. E-Mail-Link auch bei beendeter App auf dem anfordernden Telefon öffnen. Kein localhost. Apple erst nach Einrichtung.
2. **A7.** A, B und C speichern Anzeigenamen. A erstellt eine Einladung, B nimmt den Link an. Erst dann C mit einem neuen QR einladen. Ein zweiter Link ersetzt den ersten. Ohne weitere Schritte darf niemand ein Urteil sehen. B erhält alle Bewertungen, C eine Auswahl. Notiz und Foto nur bei einem Produkt für B freigeben. Neues Produkt bewerten, Freigabevorschau und beide Empfänger prüfen.
3. **A8 und A9.** B gibt derselben Packung eigene Sterne. Nach dem Abgleich B offline beenden, neu öffnen und mit Tippfehler, Kontakt, Marke und Sternen suchen. A entfernt erst Bild und Notiz, dann die Freigabe. B nach jedem Schritt verbinden, jeweils ins Regal zurückkehren und nach erneutem Offline-Start prüfen. Eigene Sterne bleiben, fremde Inhalte verschwinden. Kontakte in beide Richtungen prüfen.
4. **A10 und A11.** Den Ablauf von 0.6.1 mit konkurrierenden Änderungen wiederholen. Auf einem Gerät offline löschen, am anderen zuerst eine neue Notiz abgleichen. Beim Wiederverbinden auf dem ersten Gerät die neue Fassung erhalten oder das Löschen bewusst bestätigen.
5. **A12.** Nur mit einem eigens eingerichteten synthetischen Wegwerfkonto arbeiten. Vorher beide Geräte abgleichen. ZIP über den Systemdialog lokal sichern und CSV, JSON, Zahl der Einträge sowie Originale vergleichen. Keine fremden Notizen oder geteilten Fotos. B offline stellen. A löscht ausschließlich das Wegwerfkonto. Bei Unterbrechung fortsetzen. Nach erfolgreicher Löschung auf einem zweiten bereits eingerichteten Gerät von A die Quittung prüfen. B verbindet sich und öffnet das Regal, die Freigaben müssen verschwinden. B behält seine eigenen Daten. Externe Testkopien anschließend sicher entfernen.

## Version 0.6.1 prüfen

Für den nativen Versuch die [Anleitung zum isolierten Supabase-Projekt](../supabase/README.md) verwenden. Zwei getrennte Installationen mit demselben Testkonto und ein unabhängiges Konto für die Zugriffskontrolle vorsehen. A1, A4, A6, A10 und A11 auf iOS und Android in beiden Sprachen durchführen. Insbesondere das Verhalten nach Entzug der Sitzung, die Rückkehr aus dem Systembrowser, die Zustellung von Einmalcodes und einen Neustart im Flugmodus prüfen.

### Prüfstand 0.6.1

- `npm run check:oauth` bestätigte im Staging-Projekt für Google und GitHub beide Weiterleitungen einschließlich der Rücksprungadresse nach simuliertem Abbruch. Die Anbieterfenster wurden dabei nicht geöffnet. Für den [Test auf dem Telefon](../supabase/README.md#google-und-github-auf-staging-testen) zwei verschiedene bestätigte E-Mail-Adressen verwenden. Bei automatisch verknüpften Identitäten bleibt das Regal gesperrt.

- 70 Tests in Node.js 24 bestanden. Die vier Anmeldewege, Tokenwechsel, Rückkehr nach einer Unterbrechung und die Abmeldung während der Erneuerung wurden mit simulierten Antworten geprüft. Beide SQL-Migrationen liefen in PostgreSQL über PGlite. Mit simulierten Google- und GitHub-Sitzungen blieben die Bewertungen derselben Packung beim Kontowechsel getrennt. Getrennte Konten, fehlende Rechte, eine widerrufene Testsitzung, die Wiederholung einer Übertragung, konkurrierende Schreibvorgänge und eine unterbrochene Bildübernahme wurden lokal geprüft.
- 16 Chromium-Tests im HTML-Export mit simulierten Konten bestanden. Die neun Migrationstests und die Umzugsprobe mit synthetischen Konten bestanden ebenfalls.
- Expo-Exporte für iOS, Android und Web erstellt. Die Zugangskonfiguration des Testprojekts, die Rücksprungadresse und der Funktionsaufruf waren nur in den nativen Bundles enthalten. Die vollständige Anmeldung und der Abgleich auf Telefonen stehen aus.

## Version 0.6.0 prüfen

Die zwei Testgeräte und die Gegenstelle laufen lokal in der gleichen Installation. Für jeden Versuch den Ausgangsstand auf beiden Testgeräten abgleichen. Nur synthetische Daten verwenden. Über das Zahnrad lassen sich Abgleich und Gerätewechsel steuern. „Abgleich fortsetzen“ wird beim nächsten Besuch im Regal mit Verbindung wirksam.

1. **Verlorene Bestätigung (A4).** Als Mia auf Testgerät 1 den Abgleich pausieren. Eine unbekannte Packung mit Foto und Notiz im Flugmodus speichern und die App neu starten. Mit Verbindung in den Einstellungen „Bestätigung ausfallen lassen“ wählen. Nach dem Neustart muss der Vorgang noch ausstehen. Auf Testgerät 2 die Packung öffnen. Auf Gerät 1 den Abgleich fortsetzen und auf beiden Geräten dieselbe Packung erneut öffnen. Jeweils genau ein Eintrag mit Foto und Notiz muss vorhanden sein.
2. **Packungen (A6).** Zwei eigene Packungen mit verschiedenen Urteilen und Notizen öffnen. Bei der ersten „Packungen verbinden“ wählen, die zweite antippen und abbrechen. Beide Einträge müssen unverändert sein. Wiederholen und die Sterne der ersten, die Notiz der zweiten und die übrigen Angaben einzeln wählen. Bestätigen und beide Codes auch nach dem Neustart scannen oder eintippen. Dasselbe Urteil muss erscheinen. Als Alex die unveränderte eigene Zuordnung prüfen.
3. **Parallele Änderungen (A10).** Auf Gerät 1 den Abgleich pausieren und die Notiz ändern. Auf Gerät 2 die Sterne ändern und zum Regal zurückkehren. Auf Gerät 1 den Abgleich fortsetzen. Beide Angaben müssen erhalten sein. Mit unterschiedlichen Sternen wiederholen. Die Auswahl abbrechen und neu starten. Erst nach „Auswahl übernehmen“ müssen beide Geräte nach dem Abgleich dieselben Sterne zeigen.
4. **Löschung (A11).** Auf Gerät 2 den Abgleich pausieren und Mias Haferdrink ändern. Auf Gerät 1 den eigenen Eintrag offline löschen und neu starten. Im Regal die Verbindung herstellen. Auf Gerät 2 fortsetzen. Die App muss auf die verworfene Änderung hinweisen. Lisas Urteil bleibt erhalten, Mias eigene Notiz verschwindet. Noch einmal starten und kontrollieren.

### Prüfstand 0.6.0

- 55 Logik- und Speichertests mit Node.js 24 bestanden. Die SQLite-Probe deckt unter anderem eine verlorene Antwort mit Neustart, eine geänderte Konfliktgrundlage und das Zurückrollen einer doppelten Codezuordnung ab. Auch die 9 Migrationstests und die Umzugsprobe mit synthetischen Konten bestanden.
- 16 Chromium-Tests im lokalen HTML-Export bestanden. Bei 360 Pixel Breite auf Deutsch wurden die Verknüpfung abgebrochen, anschließend bestätigt, beide Codes offline eingegeben und die eigenen Daten gelöscht. Bei 320 Pixel Breite auf Englisch wurden eine verlorene Bestätigung, die Entscheidung über Sterne und eine Offline-Löschung mit veralteter Bearbeitung auf zwei simulierten Geräten geprüft.
- Expo-Exporte für Android, iOS und Web erstellt. Für diese Version stehen die Installation auf echten Telefonen, der Abgleich über einen externen Dienst und die Übertragung von Fotos aus.

## Version 0.5.0 prüfen

1. **Update.** Build 6 über die bestehende Testversion 0.4.0 installieren. Bei abweichender Signatur abbrechen. Die Sammlung, Fotos, Sortierung und Abrufwahl vor und nach dem Update vergleichen. Bei einem frischen Start mit Verbindung ein [Testkonto](../mobile-prototype/README.md) einrichten.
2. **Ohne Barcode (A5).** Als Mia im Flugmodus im Regal **+** wählen. Nur Leerzeichen speichern und den Hinweis am Namen prüfen. „Brötchen“ eingeben, „Möchte ich probieren“ wählen und speichern. Die App schließen, offline neu starten und das Brötchen auf „Unbewertet“ setzen. Nach erneutem Start vier Sterne vergeben. Nach jedem Speichern sollte genau ein Brötchen mit dem gewählten Zustand und ohne Nullwertung erscheinen. Als Alex auf Englisch mit zwei Sternen wiederholen und beide Konten vergleichen.
3. **Mit Barcode (A4).** Bei eingeschaltetem Abruf im Flugmodus eine dem Gerät unbekannte Testpackung mit bekanntem Eintrag bei Open Food Facts scannen. Einen eigenen Namen, ein Foto und eine Notiz speichern, die Marke frei lassen. Die App sofort schließen, offline öffnen und die eigenen Angaben prüfen. Im Regal die Verbindung herstellen. Die Marke sollte ohne erneutes Öffnen erscheinen. Erneut scannen und prüfen, dass das ursprüngliche Produkt samt Foto und Notiz erscheint.
4. **Abruf widerrufen.** Mit einer anderen Packung wiederholen. Vor dem Wiederverbinden in den persönlichen Einstellungen „Ohne Abruf nutzen“ wählen. Es darf keine nachträgliche Anfrage für diese Packung erfolgen. Der Eintrag bleibt erhalten.

### Prüfstand 0.5.0, Build 6

- 44 Logik- und Speichertests sowie 9 Tests der Umzugsprobe bestanden. Nach einem simulierten Dienstausfall blieb der offene Abruf in SQLite über das Schließen der Datei hinweg erhalten. Nach erfolgreicher Ergänzung löste der nächste Start keinen weiteren Abruf aus.
- 14 Chromium-Tests im lokalen HTML-Export bestanden. In A5 wechselten Mia (Deutsch, 390 Pixel Breite) und Alex (Englisch, 320 Pixel) offline vom Wunsch über den unbewerteten Eintrag zu unterschiedlichen Sternen. In A4 ergänzte genau eine simulierte Antwort die Marke. Eigener Name, Notiz und Bild aus der Testkamera blieben erhalten. Nach Widerruf vor dem Wiederverbinden gab es keine Anfrage.
- Android-Testpaket `app.yummyrater.prototype` für ARM64 und x86‑64, Versionscode 6. Signatur v2/v3 und 16-KiB-Ausrichtung geprüft. Testzertifikat und Berechtigungen stimmen mit 0.4.0 überein. SHA-256 `5ba483449f7352104237f1896b9ef14df6281576a1a3fb68280a694f949c40dd`.
- Expo-Exporte für Android, iOS und Web erstellt. Die Installation über 0.4.0, Tests auf physischen Telefonen, der Live-Abruf und der Geräteabgleich stehen aus.

## Version 0.4.0 prüfen

1. **Ohne Netz beginnen.** Im Flugmodus frisch starten. Die Anmeldung muss die fehlende Verbindung auf Deutsch und Englisch erklären. Ohne eingerichtetes Konto darf kein Regal erscheinen.
2. **Mia einrichten.** Verbindung einschalten, im Demomodus Google wählen und ohne Abruf fortfahren. Bei einer Aktualisierung von 0.3.0 unter Mia die bisherige Wahl, Fotos und Einträge prüfen. Ein eigenes Produkt anlegen, App beenden und offline neu öffnen.
3. **Zu Alex wechseln.** In den persönlichen Einstellungen die Abmeldung zuerst abbrechen. Dann bestätigen und im Flugmodus neu starten. Ohne Anmeldung bleibt das Regal geschlossen. Mit Verbindung GitHub wählen. Dieser Nutzer hat beim ersten Öffnen nur den Haferdrink mit zwei Sternen. Mias Notiz, Foto und Kontakturteile dürfen weder im Regal noch bei der Suche oder nach Eingabe von `2000000000008` erscheinen.
4. **Noah und Kim einrichten.** Mit Apple ein leeres Regal öffnen. Abmelden. Bei E-Mail zunächst einen falschen Code und anschließend den Testcode `246810` eingeben. Nur mit dem richtigen Code darf sich das Konto öffnen. Unter beiden Konten getrennt einen Eintrag speichern und offline neu starten.
5. **Zurück zu Mia.** Prüfen, ob eigenes Produkt, Foto, Sprache, Sortierung und Abrufwahl unverändert sind. Für [native Anbietertests](ARCHITECTURE.md#anmeldung-ab-040) den Ablauf mit getrennten Testidentitäten und dem tatsächlich erhaltenen E-Mail-Code wiederholen.

### Prüfstand 0.4.0, Build 5

- 38 Logik- und SQLite-Tests des mobilen Prototyps sowie 9 Tests der Umzugsprobe bestanden. Die neue Anbindung wurde mit simulierten Antworten für Google, Apple, GitHub und E-Mail geprüft. Ungültige Rücksprungadressen, falsche Codes, ungeklärte Identitäten und die automatische Verknüpfung mehrerer Anbieter führen zu keinem neuen Kontozugriff.
- 11 Chromium-Tests im lokalen HTML-Export bestanden. Bei A1 erfolgte der Start ohne Verbindung auf Deutsch und Englisch. Mia und Alex erhielten getrennte Sammlungen und Abrufeinstellungen. Alex sah beim Offline-Neustart zwei Sterne für den Haferdrink. Auch Abbruch der Abmeldung, Neustart nach Abmeldung, leere Regale für Noah und Kim, falscher und richtiger E-Mail-Testcode sowie die Rückkehr zu Mia wurden geprüft.
- Expo-Exporte für Android, iOS und Web. Paket `app.yummyrater.prototype`, Versionscode 5, ARM64 und x86‑64. APK mit lokaler Testsignatur v2/v3, 16-KiB-Ausrichtung und SHA-256 `8e549f91d22458779ea362812a45eba5db021f08cef405ff1e9d8db4a62585bb`. Gegenüber der vorhandenen APK 0.1.0 sind Signaturzertifikat und Berechtigungen gleich.
- Android 11 im x86‑64-Emulator, Update über die dort vorhandene Version 0.1.0 im Flugmodus. Die Erstinstallationszeit blieb gleich. Beim ersten Start erschienen die deutsche Anmeldung und der Offline-Hinweis. Nach Einschalten von WLAN und Mobilfunk meldete Android für beide Verbindungen keinen bestätigten Internetzugang. Die Anmeldung blieb gesperrt. Die Übernahme vorhandener Einträge, der Kontowechsel und der Offline-Neustart nach Einrichtung sind in diesem Build auf Android noch zu prüfen. Der direkte Updatepfad von 0.3.0, echte Anmeldungen, Mailzustellung und physische Telefone stehen aus.

## Version 0.3.0 prüfen

1. **Update.** In 0.2.0 die Einstellung zum Produktabruf, Anzahl, Sprache, Sortierung, Sterne, Wiederkauf und eine Notiz festhalten. `Yummy-Rater-0.3.0.apk` über die bestehende Installation installieren. Bei einer abweichenden Signatur abbrechen. Die App weder deinstallieren noch ihre Daten löschen. Im Flugmodus starten und vergleichen. Bei vorhandener Wahl muss sich direkt das Regal öffnen.
2. **Foto ergänzen.** Ein Testprodukt ohne Bild öffnen. Auf die Kamera am Platzhalter tippen, auslösen und die Vorschau erneut aufnehmen. „Foto verwenden“ wählen, Notiz ergänzen und speichern. Den Prozess beenden und offline neu starten. In Regal und Produktansicht das Foto und die Bewertung prüfen.
3. **Ersetzen und Entfernen.** Auf das Foto tippen und über „Foto aufnehmen“ ein anderes Bild aufnehmen. Abbrechen, das Produkt neu öffnen und das bisherige Bild prüfen. Dann das eigene Foto entfernen und speichern. Eine vorhandene Produktvorschau muss wieder erscheinen. Sternzahl und Notiz bleiben erhalten.
4. **Ohne Kamera.** Berechtigung verweigern. Einen Code manuell öffnen, die Fotoaufnahme abbrechen und die Bewertung ohne Bild speichern. Mit aktivem Produktabruf später fehlende Angaben ergänzen lassen. Ein eigenes Foto darf dabei nicht ersetzt werden. Auf Deutsch und Englisch prüfen.

### Prüfstand 0.3.0, Build 4

- Android 11, x86‑64-Emulator, Deutsch, Flugmodus, WLAN aus. Von 0.1.0 auf 0.2.0 Build 3 aktualisiert, „Ohne Abruf nutzen“ gewählt und Build 4 direkt darüber installiert. Zeitpunkt der Erstinstallation unverändert. Ohne erneute Frage öffnete sich das Regal mit zehn Produkten, Sortierung „Zuletzt geändert“, Testsaft mit vier Sternen und „Mild“, Mangosaft mit drei Sternen und „Nicht wieder“.
- Nach vorab erteiltem Kamerazugriff ein Bild zum Testsaft aufgenommen, übernommen und gespeichert. Nach Prozessstopp und Kaltstart erschien das Bild im Regal und im Produkt mit vier Sternen und „Mild“. Die virtuelle Kamera zeigte in der Live-Vorschau Beispielpackungen und lieferte als JPEG ein schwarzes Testbild mit Zeitstempel. Bildqualität und Ausrichtung auf echten Telefonen bleiben ungeprüft.
- 29 Logik- und SQLite-Tests bestanden. Die Fälle umfassen auch Ersetzen, Zurückrollen und Aufräumen von Bilddateien, getrennte Kontaktangaben sowie verspätete Bildvorschläge.
- Zehn Chromium-Tests bestanden. Offline eine Neuaufnahme wiederholt, übernommen und nach erneutem Laden im Produkt angezeigt. Ersetzen abgebrochen, Löschen mit simuliertem Speicherfehler geprüft und erneut gespeichert. Bei verweigerter Kamera blieben Bewertung und Notiz möglich. Open Food Facts wurde simuliert.
- Expo-Exporte für Android, iOS und Web. Paket `app.yummyrater.prototype`, Versionscode 4, ARM64 und x86‑64. Gleiches Testzertifikat wie bei Build 3, Signatur v2/v3 und 16-KiB-Ausrichtung geprüft. APK mit SHA-256 `15e634627ee8b4001a1402737c9630e5004e72cf4017378845977c7437341b19`.

## Version 0.2.0 prüfen

1. **Aktualisieren.** In der signierten Testversion 0.1.0 eigene Testbewertungen, Notiz, Sprache, Sortierung und Anzahl merken. Die APK 0.2.0 direkt darüber installieren. Keine Deinstallation, keine Datenlöschung. Bei abweichender Signatur abbrechen. Im Flugmodus starten und dieselben Angaben nach erneutem Start vergleichen.
2. **Lokal beginnen.** Beim ersten Start „Ohne Abruf nutzen“ wählen. Nach einem Neustart öffnet sich direkt das Regal. Bestand in Build 2 bereits eine Wahl, wird sie übernommen und kann über das Zahnrad geändert werden. Einen gültigen Barcode außerhalb der Demo eingeben, eigenen Namen, Sterne und Notiz speichern. Die App schließen und ohne Netz wieder öffnen.
3. **Vorschläge prüfen.** Bei bestehender Verbindung über das Zahnrad im Regal „Automatisch laden“ wählen. Das gespeicherte Produkt öffnen. Die persönlichen Felder behalten ihre Werte. Einen weiteren Code scannen und vor dem Speichern die Ansicht verlassen. Die Anzahl bleibt unverändert. Bei einem Treffer Marke und Bild mit der Packung vergleichen. Falsche Angaben korrigieren, Bild bei Bedarf entfernen und speichern.
4. **Ohne Netz wiederholen.** Im Flugmodus über Kachel und Codeeingabe prüfen, ob eine gespeicherte Vorschau erscheint. Bei neuem Code sofort bewerten und speichern. Nach Rückkehr des Netzes „Erneut versuchen“ wählen oder das Produkt erneut öffnen. Die beiden Urteile beim Mangosaft bleiben getrennt. Auch auf Englisch prüfen.

### Prüfstand 0.2.0, Build 3

Android 11, x86‑64-Emulator, Deutsch, Flugmodus. Die Installation wurde von 0.1.0 über Build 2 auf Build 3 aktualisiert. Der Zeitpunkt der Erstinstallation blieb gleich. Nach „Ohne Abruf nutzen“ und einem vollständigen Prozessneustart öffnete sich direkt das Regal mit zehn Produkten, „Testsaft“ mit vier Sternen und „Mangosaft“ mit drei Sternen und „Nicht wieder“.

- Beim ersten Start ist keine Antwort vorausgewählt. Zustimmung und Ablehnung führen ins Regal. Das Zahnrad öffnet die persönlichen Einstellungen. Nach einem Neustart bleibt die Wahl erhalten. Scanner und Produktansicht enthalten keinen Schalter.
- 26 Logik- und SQLite-Tests sowie acht Chromium-Tests bestanden. Die zwei zusätzlichen Fälle prüfen den Wechsel zwischen Ablehnung, Zustimmung und erneutem Abschalten mit Neustarts sowie beide vorhandenen Einstellungswerte aus Build 2. Die Browserprüfung verwendet simulierte Produktantworten. Keine Live-Abfrage oder Prüfung auf physischen Telefonen.
- Expo-Exporte für Android, iOS und Web. Gleiche Paketkennung und gleiche Signatur wie Build 2, Versionscode 3. Signatur v2/v3 und 16-KiB-Ausrichtung geprüft. APK mit SHA-256 `3d1c89fad1c663ad0d2bdc6ceb0ad7b6b527dcbcefc61245038e5c37a9058461`.

### Prüfstand 0.2.0, Build 2

- Android 11, x86‑64-Emulator im Flugmodus. Die bisherige 0.1.0 wurde per `adb install -r` auf 0.2.0 aktualisiert. Android behielt die Installationszeit und App-UID bei. Nach dem Kaltstart enthielt das Regal weiterhin zehn Produkte. „Testsaft“ hatte vier Sterne und die Notiz „Mild“, „Mangosaft“ drei eigene Sterne und „Nein“. Sprache Deutsch und Sortierung „Zuletzt geändert“ blieben erhalten.
- Paket `app.yummyrater.prototype`, Versionscode 2, ARM64 und x86‑64. `apksigner` bestätigte v2/v3 und denselben Zertifikatsfingerabdruck wie bei 0.1.0. `zipalign` bestätigte die Ausrichtung mit 16-KiB-Seiten. Keine zusätzlichen Berechtigungen. Die APK hat SHA-256 `cf0e134b67ba6a9798e4300bee829899a5a98ca1544205f11fc944356a8a7932`.
- 26 automatisierte Logik- und SQLite-Tests. Unter anderem GTIN-Gleichheit, fehlerhafte Antworten, fremder Bildhost, Bildfehler, manuell geleerte Felder, Abrufgrenze, HTTP 429 und alte Einträge nach erneutem Öffnen.
- Expo-Export für Android, iOS und Web. Sechs Chromium-Tests mit vier bisherigen Kamerafällen und zwei kontrollierten Netzabläufen. Auf Deutsch wurde während einer verzögerten Antwort gespeichert und mit Bild offline erneut geöffnet. Auf Englisch blieb nach einem Verbindungsfehler der gespeicherte Stand bei einer späteren Ergänzung vom ungespeicherten Entwurf getrennt.
- Die Netzwerkregeln der Build-Umgebung sperrten die Live-Abfrage. Die Testantworten wurden simuliert. Ein realer Abruf samt Bild, physische Kameras, TalkBack, VoiceOver und ein iOS-Gerät sind noch zu prüfen.

## Bisheriger Versuch mit 0.1.0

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

## Was mit 0.1.0 geprüft wurde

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

In 0.1.0 waren Freigaben simuliert. Die Fotoaufnahme kam in 0.3.0 hinzu. Konten, Synchronisierung und die automatische Nachbearbeitung ungeöffneter Einträge bleiben offen. Die [Abnahme auf echten Telefonen](MVP.md) bleibt offen.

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
