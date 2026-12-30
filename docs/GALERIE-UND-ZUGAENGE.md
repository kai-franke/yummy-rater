# Eigene Produktfotos und mehrere Anmeldewege

**Produktentscheidungen bestätigt · Galerie lokal geprüft · physische Abnahme offen** · [Roadmap](ROADMAP.md) · [Anforderungen](REQUIREMENTS.md) · [Abnahme](MVP.md)

## Implementierungsstand · Galerie

Der Produkteintrag bietet „Foto aufnehmen“ und „Aus Galerie wählen“. Erst die Kameraaktion öffnet die Kamera; der Systemdialog gibt genau ein Bild frei. Keine Mikrofon- oder pauschale Galerieberechtigung. Links/rechts/oben/unten lassen sich je Berührung um zehn Prozent des ausgerichteten Bildes beschneiden, eine Drehung um 90° und das Zurücksetzen sind möglich. Erst „Foto verwenden“ übergibt die Kopie an den Entwurf; „Speichern“ schreibt den Eintrag. Bestehende Bilder werden nicht neu kodiert.

Kamera und Galerie nutzen denselben Decoder und JPEG-Encoder (Qualität 0,80; längste Seite maximal 1.600/400 Pixel). Erst nach einer zusätzlichen Prüfung, Entfernung von JPEG-Metadaten und Größenlimit gelangen die beiden neuen Kopien in den privaten App-Speicher. Vorschauen sind auf dem erzeugenden Telefon lokale Begleitdateien; in der HTML-Demo liegen kleine Vorschauen im Arbeitsspeicher. Weder Galerieoriginal noch EXIF-Vorschau werden übertragen. Bei echten Konten nennt die Vorschau Empfänger ausschließlich als letzten bekannten Stand. Auch online können die tatsächlichen Empfänger beim Abgleich abweichen. Vor der Übernahme und vor dem Speichern kann die vorhandene Freigabeverwaltung geöffnet werden: online neu lesen, gegebenenfalls je Kontakt ausdrücklich ändern, zum ungespeicherten Entwurf zurückkehren oder abbrechen. Ein nach Android-Prozessverlust nicht mehr zuordenbares Auswahlergebnis wird nicht still in ein anderes Regal übernommen.

**Lokal geprüft:** A14 im gebündelten Chromium-Prototyp mit synthetischem JPEG (1.800 × 900, EXIF-Ausrichtung 6, künstlicher GPS-Eintrag): offline auswählen → 800 × 1.600, drehen → 1.600 × 800, links zuschneiden → 1.600 × 889, Vorschau 400 × 222. Vollbild 12.148 Byte, Vorschau 2.280 Byte bei diesem einfachen Motiv ohne EXIF; der Zielbereich ist keine Mindestgröße. Offline-Neustart und abgebrochener Ersatz lassen Sammlung bzw. gespeichertes Foto intakt. Bilddatei des Dateidialogs bytegleich. Prüfbefehl nach dem Webexport: `cd mobile-prototype && node --test --test-name-pattern='^A14:' test/camera.mjs`.

**Privater Fototransfer, lokale Probe:** Die gespeicherten Vollbild-Bytes aus genau diesem Chromium-Durchlauf werden beim unterbrochenen Upload erneut verwendet und unverändert auf ein zweites simuliertes Gerät sowie ins echte ZIP übernommen. Nur die Vollbildkopie gelangt in den simulierten Storage, nicht Original oder Vorschau. Die lokale Empfängersammlung liest die gezielt freigegebenen Bytes, exportiert sie nicht und entfernt sie beim Widerruf. Die bestehende PostgreSQL-Probe prüft die zugehörigen Zugriffsregeln unabhängig davon. Auf nativen Geräten wird die kleine Anzeige-Kopie nach dem Download lokal erzeugt, bevor die Übernahme als beendet gilt. Bei Kontowechsel während des Dateilesens startet kein weiterer Upload. Fehler beim Schreiben bewahren die Warteschlange bzw. lösen einen erneuten Leseversuch aus.

Die effektive Expo-Konfiguration wurde mit `expo config --type introspect` geprüft: Android Kamera vorhanden, Audio und Medien-Vollzugriffe explizit entfernt; iOS Kamera-Beschreibung vorhanden, keine allgemeine Foto- oder Mikrofonabfrage. Das ersetzt keine Manifestprüfung einer signierten APK.

**Freigabe vor einem Fotoersatz.** Das Bestätigen einer Fotofreigabe ist unabhängig vom Speichern des Entwurfs: Ein bereits abgeglichenes Foto kann für den Kontakt sofort sichtbar werden, auch wenn der Entwurf danach verworfen wird. Die Fotoansicht lässt deshalb das aktuelle Foto vor dem Erteilen gesondert bestätigen. Ein Widerruf erfordert keine Zustimmung zur Weitergabe.

**Abgleichreihenfolge und Grenze.** Ein neuer Berechtigungsstand wird vor jedem Medienabruf übernommen. Beim Öffnen eines frischen Regals folgen die bestätigten eigenen Texte und Bewertungen, bevor geteilte Bilddateien geladen werden. Pro Durchlauf wird höchstens ein geteiltes Foto geholt; nach einer langsamen Übertragung prüft die App die Freigabe nochmals. Fehlerhafte Dateien bleiben einzeln vorgemerkt. Davon zu unterscheiden ist ein bereits ausgehender eigener Speicherauftrag: Kann sein Foto nicht hochgeladen werden, können spätere eigene Textänderungen in derselben geordneten Warteschlange auf diesem Gerät warten. Es gibt keine fingierte Quittung und kein automatisches Entfernen des Fotos. Als separaten Schritt eine ausdrückliche Reparatur- oder Ersatzwahl mit erhaltener unveränderter Auftragsidentität bei unklarer Serverquittung planen; vorhandene Aufträge nicht still umschreiben.

**Altbestand beim Update und ZIP.** Neu erzeugte Kopien und neu geladene Bilder mit Metadaten durchlaufen die Bereinigung. Bereits im App-Speicher vorhandene Bilddateien werden jedoch nicht rückwirkend konvertiert; auch das ZIP kann bei solchen Altdateien weiterhin EXIF/GPS enthalten. Der Export weist darauf hin. Ein vorhandenes Archiv nicht ungeprüft weitergeben: Gewünschte Bilder für die Weitergabe in einer separaten Kopie überprüfen, bereinigen oder weglassen. Quellbilder, Serverobjekte und das eigene Originalarchiv werden dabei nicht von der App überschrieben.

**Noch physisch prüfen:** Systemdialog, Kamera, HEIC/iCloud, Android-Aktivitätsneustart, wenig Speicher, Bildschirmleser, zwei echte Telefone und bestehende Installation mit gleicher Testsignatur. Ein erfolgreicher Expo-Bundle-Export ist keine APK und kein Gerätetest.

## Problem und Ziel

Wer bereits ein Bild hat, muss das Produkt heute erneut fotografieren. Wer dieselbe bestätigte Adresse zuerst per E-Mail und dann mit Google nutzt, kann durch eine automatische Verknüpfung in Supabase den Zugang verlieren. Das gilt auch für Google und GitHub. Eine Person soll ihr Regal über mehrere bestätigte Wege erreichen können. Sie soll jederzeit erkennen, welchem Konto das Regal gehört und welches Bild mit wem geteilt wird.

## Nutzungsfälle

1. Als Nutzerin möchte ich beim Produkt zwischen Kamera und Galerie wählen, damit ich auch ohne Packung ein Foto ergänzen kann.
2. Als Nutzer möchte ich nur das gewählte Bild freigeben, damit die übrige Galerie privat bleibt.
3. Als Nutzerin möchte ich die ausgerichtete Vorschau sehen und abbrechen können, damit mein bisheriges Bild erhalten bleibt.
4. Als Nutzer möchte ich ein lokal verfügbares Bild offline speichern, damit es den Neustart übersteht und später auf meinem zweiten Gerät erscheint.
5. Als Nutzerin möchte ich bei einer nur online verfügbaren Datei den Entwurf behalten, damit ich später fortfahren kann.
6. Als Nutzer möchte ich vor dem Ersetzen sehen, welche Kontakte mein neues Foto sehen werden, damit ich die Freigabe vorher ändern kann.
7. Als Nutzerin möchte ich im Export das gespeicherte Bild ohne Standortdaten erhalten, damit meine private Originaldatei auf dem Gerät bleibt.
8. Als Nutzer möchte ich meine bestätigten Anmeldewege sehen, damit ich weiß, wie ich mein Regal wieder öffnen kann.
9. Als Nutzerin möchte ich nach Anmeldung per E-Mail dieselbe Gmail-Adresse mit Google nutzen, damit meine Bewertungen erhalten bleiben.
10. Als Nutzer möchte ich GitHub bewusst zu meinem Google-Konto hinzufügen, auch wenn beide unterschiedliche Adressen verwenden.
11. Als Nutzerin möchte ich einen Zugang entfernen, ohne meine Fotos, Kontakte oder ausstehenden Änderungen zu verlieren.
12. Als Nutzer möchte ich vor dem Entfernen einen anderen funktionierenden Zugang bestätigen, damit ich mich nicht aussperre.
13. Als Nutzerin mit zwei bestehenden Sammlungen möchte ich beide getrennt prüfen und Konflikte entscheiden, bevor ich sie zusammenführe.
14. Als Nutzer möchte ich nach einer Kontolöschung über keinen früheren Zugang mehr auf gelöschte Inhalte zugreifen können.

## Bestätigte Grundlage

[Q47–Q54](REQUIREMENTS.md) halten die acht Antworten fest. Die [Abnahmefälle A14–A17](MVP.md) ergänzen die bisherigen Prüfungen. Die technischen Ansätze und die Aufteilung in Pakete dienen als Umsetzungsvorschlag. Die erste Runde hat keine produktive Kontenzusammenführung freigegeben.

## Verhalten bei der Anmeldung

| Situation | Erwartetes Ergebnis |
| --- | --- |
| E-Mail-Link → Google mit derselben Gmail-Adresse oder umgekehrt | Bei derselben bestätigten Supabase-Benutzer-ID und eindeutiger Regalzuordnung öffnet sich dasselbe Regal. Die App weist ohne zusätzliche Rückfrage auf den neuen Zugang hin. |
| Google → GitHub mit derselben bestätigten Adresse | Dieselbe Regel. Die Adresse allein entscheidet nie über den Zugriff. |
| Unterschiedliche Adressen, getrennte Anmeldung | Getrennte Konten. Nur ein aktives Konto pro Installation. Abmelden und erneut anmelden. Wartende Änderungen bleiben beim bisherigen Konto. |
| Weiteren Weg aus dem geöffneten Konto verbinden | Aktuelles Konto erneut bestätigen, neuen Weg beim Anbieter nachweisen, Ergebnis mit der begonnenen Sitzung abgleichen. Abbruch lässt das Regal unverändert. |
| Mehrere Regale, fremde Bindung oder unklarer Nachweis | Keine automatische Auswahl, Übertragung oder Löschung. Bisherigen Zugang und Hilfe zur Klärung anbieten. |
| Offline | Bekannte Sammlung und lokale Bilder verfügbar. Änderungen an Anmeldewegen und Zusammenführung erfordern eine Verbindung. |

## Technische Entscheidungen und Grenzen

**Bildverarbeitung.** Pro Eintrag ist höchstens ein eigenes Foto erlaubt. Die App legt keine Aufnahme automatisch in der Galerie ab. Den Systemdialog für Einzelbilder über Expo ImagePicker erproben. Kein pauschaler Galerie- oder Mikrofonzugriff. Kamera und Auswahl nutzen denselben Verarbeitungsschritt. Ausrichtung anwenden, Zuschneiden und Drehen anbieten. Nach Q53 als JPEG mit 80 % Qualität auf maximal 1.600 Pixel längste Seite verkleinern, Vorschau bis 400 Pixel erzeugen und GPS und EXIF aus beiden Kopien entfernen. 150–500 KB sind ein Optimierungsziel. Die bestehende Obergrenze von 10 MiB gilt für die verarbeitete Datei. Erst die geprüfte Kopie in die Vorschau übernehmen. Das Galerieoriginal niemals verschieben, verändern oder löschen. Cloud-Dateien, HEIC, knappen Speicher und einen durch Android beendeten Auswahlvorgang berücksichtigen. Temporäre Dateien bei Abbruch und Kontowechsel aufräumen. Vorhandene Bilder unverändert lassen. Vor dem Speichern auf bestehende bildbezogene Freigaben hinweisen. Bei unbekanntem Offline-Stand auf mögliche Empfänger hinweisen. Die bisherige Freigaberegel für aktualisierte Inhalte gilt weiter.

**Kontobindung.** Heute verweist der Regalschlüssel mit kaskadierender Löschung auf eine einzelne Anbieteridentität. Vor dem ersten Entknüpfen die Abhängigkeit mit einer zusätzlichen Migration lösen. Bestehende Regal-UUIDs als stabile Schlüssel erhalten, je Regal die zugehörige Supabase-Benutzer-ID eindeutig hinterlegen. Neue Regale bekommen eine unabhängige UUID. Ausschließlich aus gültiger Sitzung und geprüfter Zuordnung auflösen. Unklare Bestandsfälle sperren und separat ausweisen. Keine Ratenzuordnung nach Adresse oder erstem Anbieter. Den alten Löschpfad erst nach vollständiger Prüfung ablösen. Kontolöschung samt privaten Dateien, Freigaben und Quittung erhalten.

**Gerätewechsel.** Serverfunktionen, Bildzugriff, Freigaben und Export auf denselben Regalschlüssel beziehen. Bei einem Update die bestätigte lokale Zuordnung mit SQLite, Fotopfaden, Einwilligung und Sitzung wiederverwendbar machen. Bereits versandte Aufträge mit ihrer ursprünglichen Quittung abschließen. Gerätekennung und Reihenfolge erhalten. Bei Unterbrechung fortsetzen. Alte Builds vor Freischaltung weiterer Zugänge auf Kompatibilität prüfen und bei Bedarf zum Update auffordern. Keine neue leere Sammlung über eine bestehende schreiben.

**Anbieterprüfung.** Auf isoliertem Staging vorab prüfen, welche Anmeldungen Supabase automatisch verbindet, wie aktuelle Sitzungen den verwendeten Weg belegen und welche Wege einzeln entfernt werden können. E-Mail-Link und OAuth getrennt prüfen. Einen Weg erst als entfernbar anbieten, wenn auch eine erneute automatische Verknüpfung sicher behandelt wird. Bei fehlender Anbieterunterstützung die Einschränkung sichtbar machen. Kein Verwaltungsschlüssel in der App.

## Vorschlag für Arbeitspakete

Die Nummern stehen für Abhängigkeiten, nicht für eine zwingende Reihenfolge. Jedes Paket umfasst deutsche und englische Bedienung, zugängliche Beschriftungen, Fehlerfälle und automatisierte Prüfungen.

| Nr. | Ergebnis und Abnahme | Blockiert durch |
| --- | --- | --- |
| 1 | **Foto aus der Galerie übernehmen.** Ein lokales Foto offline auswählen, zuschneiden, drehen, prüfen, speichern und nach Neustart öffnen. Abbruch, Fehler oder Kontowechsel lassen Original und bisheriges Foto unverändert. Metadatenprüfung für Kamera und Galerie. | Frei |
| 2 | **Foto auf dem zweiten Gerät prüfen.** Das neue Foto nach Wiederverbindung synchronisieren, exportieren, gezielt teilen und widerrufen. Nur die geprüfte Kopie erreicht Storage und ZIP. Eine unterbrochene Übertragung verliert kein Bild. | 1 |
| 3 | **Bestehendes Regal beim Update erhalten.** Ein Testkonto aus 0.8.0 mit ausstehendem Auftrag und Foto aktualisieren. Über den bisherigen Weg erneut anmelden. Regal, Quittungen, Kontakte und Offline-Stand bleiben erhalten. Die Entfernung einer synthetischen Anbieteridentität löscht kein Regal. | Frei |
| 4 | **Dasselbe Regal über einen zweiten bestätigten Weg öffnen.** E-Mail und Google sowie Google und GitHub in beiden Reihenfolgen prüfen. Verknüpfte Wege anzeigen. Getrennte Konten bleiben getrennt. Uneindeutige Zugriffe werden serverseitig abgelehnt. | 3 |
| 5 | **Weiteren Zugang bewusst hinzufügen.** Nach erneuter Bestätigung einen bisher freien Anbieter verbinden und damit auf Gerät B anmelden. Abbruch, veralteter Rücksprung und bereits belegter Zugang überschreiben keine Zuordnung. | 4 |
| 6 | **Zugang sicher entfernen.** Verbleibenden Zugang erneut testen. Letzten Zugang und konkurrierende Entfernung blockieren. Alte Sitzungen widerrufen und Wiederanmeldung prüfen. Kontolöschung separat mit Wegwerfkonten über alle Zugänge prüfen. | 4 |
| 7 | **Zwei bestehende Sammlungen vergleichen.** Beide Konten unabhängig nachweisen, alle Geräte abgleichen, Sicherungen prüfen und eine Vorschau mit Überschneidungen, Fotos, Kontakten und offenen Konflikten anzeigen. Abbruch verändert nichts. | 3 |
| 8 | **Bestätigte Zusammenführung erproben.** Zielkonto und Unterschiede pro Feld auswählen. Keine Rechte still erweitern. Unterbrechung, Wiederholung, Rückkehr und Wiederanmeldung mit den gewünschten Zugängen an synthetischen Konten belegen. Bei unklarer Anbieterübertragung gesperrt lassen. | 5, 7 |

## Teststrategie und Freigabe

- **Produktoberfläche** · Vorhandene Chromium-Abläufe für A4, A8 und A12 mit simuliertem Dateidialog ergänzen. Auf Android und iOS zusätzlich echte Systemauswahl, Kamera, Flugmodus, große Schrift sowie TalkBack und VoiceOver prüfen.
- **Anmeldung und Abgleich** · Die vorhandenen Konto- und PostgreSQL-Proben für A1, A10–A13 um Mehrfachzugänge, verlorene Bestätigungen, Kontowechsel, Fremdzugriff und Rücksicherung erweitern. Entscheidend sind sichtbare Einträge und tatsächlich abrufbare Dateien, keine internen Aufrufzahlen.
- **Staging** · Anbieterwechsel und Widerruf mit kontrollierten Adressen und zwei Geräten bestätigen. PGlite simuliert keine tatsächliche Anbieterbindung. Vor Aktivierung Löschen und Wiederherstellen ausschließlich mit synthetischen Konten proben.
- **Reihenfolge** · 1 und 3 können sofort starten. Galerie nach 2 separat testen. Mehrere Zugänge nach 4–6 freigeben, sobald die Anbieterprüfung bestanden ist. 7 und 8 sind für den ersten Familienpilot nachrangig. Bei unklarer Bindung, Datenverlust oder unberechtigter Sicht stoppen.

Nicht vorgesehen sind mehrere Bilder je Eintrag, ein öffentlicher Bildspeicher, eine automatische Vereinigung bestehender Konten oder ein produktiver Datenumzug. Die Planung ändert weder aktive Zugänge noch die Datenbank.
