# Was Version 1 können muss

[Produkt](../PRODUCT.md) · [Entscheidungen](REQUIREMENTS.md) · [Reihenfolge](ROADMAP.md)

**Im Pilotbetrieb mit Familie und Freunden muss ein eingerichtetes Telefon am Regal auch ohne Netz das eigene Urteil zeigen.** Ein neuer Eindruck bleibt auch dann erhalten, wenn die App direkt nach dem Speichern geschlossen wird.

## Umfang

Zum ersten vollständigen Release gehören die persönliche Sammlung, Kontakte, teilbare aktuelle Bewertungen, Geräteabgleich, die vier Anmeldewege, Export, Kontolöschung sowie die vollständige Übernahme der bisherigen Konten und Daten. Alle Abläufe gelten für iOS und Android auf Deutsch und Englisch.

Der erste technische Prototyp darf kleiner sein. Er beantwortet zuerst die Frage, ob Erkennen, Speichern und Wiederfinden unter realen Bedingungen funktionieren. Er ist noch keine Freigabe zur Ablösung der bisherigen App.

**Außerhalb von Version 1** liegen Kategorien, automatische Listen, Einkaufslisten, eigene oder gemeinsam gepflegte Listen, öffentliche Profile, Bewertungsverläufe, Gastbetrieb und weitere Produktdatenquellen. Die öffentliche Verteilung bleibt eine spätere Option.

## Abnahme auf echten Geräten

Die Abnahme auf physischen Geräten steht aus. Der [Gerätetest](GERAETETEST.md) hält Vorprüfungen für A1 bis A5 und A9 getrennt fest. Die Beispiele verwenden erfundene Testkonten und Testprodukte. Je Lauf Plattform, Sprache, Gerät, Netzstatus, App-Version und Ergebnis festhalten.

| Fall | Durchführung | Erwartetes Ergebnis |
| --- | --- | --- |
| A1 · Zugang | Frisch installiert ohne Netz starten. Dann mit jeder der vier Methoden anmelden, die Daten laden und im Flugmodus neu starten. | Zunächst erscheint die Anmeldung mit verständlichem Hinweis. Nach Einrichtung öffnet sich die eigene Sammlung auch offline. Ein Kontowechsel zeigt keine Daten des vorherigen Kontos. |
| A2 · Am Regal | Die Sammlung öffnen, eine bekannte Packung antippen und zurückkehren. Dann dieselbe Packung scannen. Danach die Kamera verweigern und den Code von Hand eingeben. | Die Sammlung startet in Design B mit großen Produktbildern. Ein Tippen auf „Scannen“ öffnet den Scanner. Kachel, Scan und Codeeingabe zeigen dieselbe Produktansicht samt eigenem Urteil. Es entsteht kein zusätzlicher Eintrag. |
| A3 · Drei Berührungen | Nach dem Scan fünf Sterne, „Nein“, „Speichern“ antippen. Später auf drei Sterne ändern. | Bereits nach drei Berührungen ist der erste Stand lokal gespeichert. Die Änderung ersetzt ihn. „Nein“ bleibt erhalten und ist von „keine Angabe“ unterscheidbar. |
| A3a · Produktabruf | Beim ersten Start offline ohne Abruf fortfahren, App schließen und neu starten. Einen gültigen unbekannten Code öffnen. Über das Zahnrad den Abruf erlauben, neu starten, dann wieder abschalten. | Vor Zustimmung und nach Abschalten keine automatischen Anfragen. Beide Entscheidungen überstehen den Neustart. Keine weitere Nachfrage beim Scan oder erneuten Start. Vorhandene Produktdaten bleiben erhalten. |
| A4 · Ohne Netz | Unbekannten Code scannen, Foto und Notiz hinzufügen, eigenen Namen vergeben und speichern. App sofort beenden. Nach Neustart erst offline prüfen, dann Verbindung herstellen. | Der Eintrag ist vollständig wieder da. Eine wiederholte Übertragung erzeugt keine Dublette. Bei Zustimmung darf Open Food Facts die Marke ergänzen, der eigene Name und das Foto bleiben bestehen. |
| A4a · Foto ändern | Aufnahme wiederholen und übernehmen. Beim nächsten Öffnen Ersatz abbrechen. Entfernen zunächst verwerfen, dann speichern. Kamera verweigern und eine Bewertung ändern. | Erst Speichern ändert das Bild im Regal. Bei Abbruch oder Speicherfehler bleibt das bisherige Foto erhalten. Nach Entfernen erscheint die vorhandene Vorschau oder der Platzhalter. Bewerten funktioniert ohne Kamerazugriff. |
| A5 · Ohne Code | Ein Brötchen nur mit Namen als „Möchte ich probieren“ speichern, später „Unbewertet“ wählen und anschließend bewerten. | Die drei Zustände sind erkennbar. Ohne Sterne erscheint keine Nullwertung. |
| A6 · Zwei Packungen | Zwei unterschiedlich bewertete Größen verknüpfen. Einmal abbrechen, dann Sterne der ersten und Notiz der zweiten wählen. | Abbruch erhält beide Einträge. Nach Bestätigung öffnen beide Codes die gewählte Kombination. Kein anderer Nutzer verliert eine Bewertung. |
| A7 · Einseitiges Teilen | A lädt B per Link und C per QR-Code ein. B erhält alle Bewertungen, C nur eine. Nur B darf bei einer Bewertung die Notiz lesen. A bewertet ein weiteres Produkt. | B erhält das neue Urteil, C nicht. Beide sehen nur erlaubte Felder. Weder fremde Bilder noch Notiztexte gelangen ungefragt in Suche, Vorschau oder Export. Die Gegenrichtung bleibt privat. |
| A8 · Widerruf | B lädt eine Freigabe, geht offline und scannt. A entzieht den Zugriff. B verbindet sich erneut. | Offline sieht B den zuletzt geladenen Stand. Nach erfolgreichem Abgleich verschwinden Urteil, fremde Notizen und Bildkopien auch aus Suche und Cache. Bs eigene Bewertung bleibt. |
| A9 · Im Gang ohne Packung | Offline mit Tippfehler suchen, Marke, Kontakt und Mindeststerne kombinieren. Zur letzten Kachel scrollen. Sortierung ändern und neu starten. | Eigene und ausschließlich geteilte Treffer sind im Regal getrennt. Ein übereinstimmendes Produkt erscheint nur einmal. Die letzte Kachel ist oberhalb der Scantaste vollständig erreichbar. Regal und Sortierung bleiben nach dem Neustart erhalten. |
| A10 · Zwei Geräte | Vom gleichen Stand aus auf Gerät 1 die Notiz und auf Gerät 2 die Sterne ändern. Danach auf beiden Geräten verschiedene Sterne vergeben. | Erst werden beide Änderungen übernommen. Beim zweiten Versuch entscheidet die Person über die Sterne. Beide Geräte zeigen anschließend denselben Stand. |
| A11 · Löschung | Einen Eintrag offline löschen und den Abgleich wiederholen. Danach ein älteres, bisher getrenntes Gerät verbinden. | Der Eintrag bleibt gelöscht. Ausstehende Bearbeitungen stellen ihn nicht stillschweigend wieder her. |
| A12 · Konto | Eigene Daten exportieren, CSV und strukturierte Sicherung vergleichen. Danach das Testkonto löschen. | Export enthält die eigenen Angaben. Löschung beseitigt persönliche Daten, eigene Uploads, Verbindungen und Freigaben. Empfangende Geräte bereinigen sich beim Abgleich. Unabhängige Einträge bleiben. |
| A13 · Umzug | Den [Probelauf](MIGRATION.md) mit Google, GitHub, uneindeutiger Kennung, führender Null, Nullwertung und fehlendem Bild zweimal durchführen. | Gleiche Zuordnung bei Wiederholung. Unklarheiten erscheinen im Prüfbericht. Keine fremden Daten, unbemerkten Verluste oder doppelten Einträge. |

## Neue Abnahmefälle nach 0.8.0

Die physische Abnahme bleibt offen. A14 wurde im [lokalen Galerie- und Transferablauf](GALERIE-UND-ZUGAENGE.md) mit synthetischen Testbildern ausgeführt. Stand der Anbieterprüfungen: siehe [Roadmap](ROADMAP.md). Die Ergebnisse für A1–A13 beziehen sich auf den jeweils geprüften Funktionsumfang.

| Fall | Ablauf | Erwartetes Ergebnis |
| --- | --- | --- |
| A14 · Foto wählen und bearbeiten (Q51–Q54) | Offline ein lokales Bild mit Test-GPS-Daten wählen, drehen, zuschneiden, abbrechen und dann speichern. Mit Kamera wiederholen. App neu starten, synchronisieren und exportieren. | Abbruch erhält das bisherige Bild. Genau ein eigenes Foto bleibt nach Speicherung. Original und Galerie bleiben unverändert. Lokale Kopie, Vorschau, Upload und Export sind korrekt ausgerichtet und frei von GPS und EXIF. Maße prüfen und Dateigrößen dokumentieren. 150–500 KB sind ein Zielbereich. |
| A15 · Zweiter Anmeldeweg (Q47, Q50) | E-Mail und Google sowie Google und GitHub jeweils in beiden Reihenfolgen mit sicher zugeordnetem Testkonto prüfen. Danach abmelden und ein getrenntes Konto öffnen. | Bei eindeutiger Zuordnung öffnet sich das bisherige Regal ohne Rückfrage mit Hinweis zum neuen Zugang. Eine gleiche E-Mail-Adresse allein gewährt keinen Zugriff. Das zweite Konto sieht keine fremden Daten oder Aufträge. |
| A16 · Unterschiedliche Adressen (Q48) | Aus dem angemeldeten Konto einen zweiten Anbieter mit anderer Adresse verbinden. Abbruch und fremde Bindung prüfen. Nach erfolgreicher Verknüpfung am zweiten Gerät anmelden. | Nur nach Nachweis beider Zugänge öffnet sich dasselbe Regal. Abbruch und belegte Zugänge ändern keine Sammlung. |
| A17 · Zwei bestehende Regale (Q49) | Zwei synthetische Konten mit überschneidenden Produkten, unterschiedlichen Urteilen und Freigaben sichern. Vorschau abbrechen, anschließend Konflikte entscheiden, Zusammenführung unterbrechen und wiederholen. | Abbruch erhält beide Regale. Die bestätigte Fassung enthält alle gewählten Daten ohne Dubletten oder still erweiterte Rechte. Rücksicherung nachweisen. Nachrangig für den Familienpilot. |

| A18 · API-Bilder im Regal (Q14, Q18) | Ein synthetisches eigenes Regal mit lokal vorhandenen und neu synchronisierten GTINs ohne Vorschau und ohne Offline-Vormerkung öffnen. Abruf erlauben oder verweigern, Netz trennen und erneut starten. | Ohne eine Detailansicht öffnen zu müssen erscheinen verfügbare Vorschauen bei erlaubtem Abruf nach und nach im Regal. Im Flugmodus bleiben bereits geladene Bilder. Eigene Fotos, manuelle Leerungen, Notizen und Bewertungen bleiben unverändert. Eine ältere Zustimmung zu Detailabrufen reicht für Regalbilder nicht; sie erlaubt weiterhin ausdrücklich vorgemerkte Offlineabrufe. Ohne getrennte Regalzustimmung oder für ausschließlich geteilte Einträge kein automatischer Bildabruf. Ein Widerruf stoppt neue Abfragen, ohne geladene Bilder zu löschen. Nach einem vorübergehenden Bildfehler versucht es das geöffnete Regal zeitversetzt erneut. |

## Wann wir die Umstellung anhalten

Ein stiller Datenverlust, eine falsche Kontozuordnung, eine unberechtigte Offenlegung oder ein nicht reproduzierbarer Umzug stoppt die Umstellung. Fehlende Geräteprüfungen bleiben sichtbar offen.
