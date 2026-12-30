# Architektur für die native App

[Produkt](../PRODUCT.md) · [Kosten und vier Backends im Vergleich](KOSTEN.md) · [Datenmodell](DATA-MODEL.md) · [Umsetzung](ROADMAP.md)

**Für den Pilotbetrieb mit der Familie empfehle ich SQLite auf dem Gerät und Supabase Free in einer EU-Region.** Die App liest bei jedem Scan lokal. Staging verwendet PostgreSQL, Auth, privaten Bildspeicher und eine Edge Function für freigegebene Bilder. Der E-Mail-Versand für weitere Empfänger ist offen. So lässt sich ein Pilotbetrieb ohne laufende Plattformgebühr erproben. Bilder, Mailversand, Verfügbarkeit und Altzugänge können diese Wahl ändern.

Festgelegt sind React Native mit Expo, iOS und Android, die vier Zugänge und das Verhalten gemäß [Anforderungskatalog](REQUIREMENTS.md). Der [Bedienprototyp](../mobile-prototype/README.md) startet im Demomodus mit lokalen Beispielen und kann auf Wunsch fehlende Produktdaten abrufen. Im konfigurierten nativen Build beginnt jedes neue Konto mit einem leeren Regal. Das isolierte Supabase-Projekt für den nativen Versuch ist von den Bestandskonten getrennt.

Im [Geräteversuch](GERAETETEST.md) lesen `expo-camera` auf dem Telefon und ZXing im Browser dieselben Testcodes. Beide Wege und die manuelle Eingabe nutzen die gleiche Prüfung der GTIN. Seit 0.4.0 besitzt jedes Konto eine eigene SQLite-Datei. Eine eindeutige Spalte pro normalisierter GTIN verhindert doppelte Codes innerhalb eines Kontos. Ab 0.6.0 speichert dieselbe Transaktion die Aufträge zum Abgleich und prüft auch alle verknüpften Codes auf Eindeutigkeit.

## 0.8.0 · Abgleich und Rechte

Vor dem eigenen Abgleich prüft die App den Kontostand einschließlich einer zufälligen Löschquittung. Die Freigabesicht wird auch bei offenem Feldkonflikt erneuert. Sie liegt als eigener Abschnitt in der kontogetrennten SQLite-Datei. Der [Client](../mobile-prototype/social.mjs) baut das sichtbare Regal aus beiden Beständen auf. Gleiche GTINs führen zusammen, der Name allein erzeugt keine Verbindung. Beim Bearbeiten einer geteilten Packung entsteht ein eigener Entwurf ohne fremde Notizen oder Bilder. Die Warteschlange und der Export erhalten nur eigene Angaben. Der Suchindex ist an die aktuelle Zeilenliste gebunden. Nach Entzug werden die Sicht und die Verweise auf Fotos ersetzt. Überzählige Kopien entfernt die Dateiverwaltung nach erfolgreichem Schreiben und bei Bedarf beim nächsten Öffnen.

Die [Datenbank](../supabase/README.md) prüft Empfänger, Richtung, Bewertungszustand und Feldrechte bei jeder Abfrage. Ein unveränderter Fingerabdruck spart die erneute Übertragung. Die Bildfunktion liefert Bytes nach erneuter Rechteprüfung. Eine entfallene Freigabe benötigt keinen eigenen Schreibauftrag der empfangenden Person. Bei unterbrochener Löschung kann die betroffene Person den Vorgang fortsetzen. Die App hat keinen direkten Zugriff auf fremde Speicherordner.

[Grenzen und Stand der Abnahme](PILOT.md). Die nachfolgenden Abschnitte halten die Entwicklungsschritte und frühere Entwürfe fest.

## Mehrere Einträge in einem Abgleichauftrag (A6, A10, A11, A18)

Ein Regalabruf kann mehrere **unabhängige** Einträge in einer Transaktion ergänzen. Eine Feldwahl ersetzt nur die Änderung am verglichenen Eintrag. Alle anderen behalten ihren Ausgangsstand. Wird ein Barcode zwischenzeitlich auf einem anderen Gerät gelöscht und neu erfasst, erhält die neue Packung keine älteren Änderungen.

Der vorhandene SQL-Dienst quittiert bei einer Löschmarkierung den **gesamten Auftrag** als übersprungen; er hat keine Teiländerung angewandt. Nach dieser Quittung stellt der Client die noch gültigen Änderungen als neuen Auftrag **vor** spätere, noch unversandte Bearbeitungen. Ein echtes Verknüpfen zweier Packungen bleibt unteilbar. Bei ausbleibender Antwort wird zuerst der unveränderte gespeicherte Auftrag wiederholt, auch nach einem Upgrade. Bereits durch einen alten Client endgültig verworfene Änderungen lassen sich nicht aus einer Quittung wiederherstellen.

[SQLite- und Demoprobe](../mobile-prototype/test/offline.test.mjs) · [Zwei Geräte mit den unveränderten PostgreSQL-Funktionen in PGlite](../mobile-prototype/test/postgres.test.mjs). Synthetische Daten, keine Servermigration und keine Gerätefreigabe.

## Anmeldung ab 0.4.0

**Lokale Probe.** Der [Kontoablauf](../mobile-prototype/accounts.mjs) unterscheidet vier feste Testidentitäten. Die Anmeldung prüft den gemeldeten Netzstatus, ohne einen Server zu kontaktieren. Mia und Alex haben absichtlich dieselbe Anbieterkennung bei verschiedenen Anbietern. Die bisherigen Demodaten sind nur Mia zugeordnet. Die Lösung enthält keine automatische Zuordnung von Altbeständen.

**Nativer Anbietertest.** Für einen Test mit kontrollierten Identitäten in einem isolierten Supabase-Projekt gelten folgende Schritte. Die App erstellt oder konfiguriert keinen Dienst. Ab 0.6.1 zuerst den [Stand der Migrationen im Testprojekt](../supabase/README.md) prüfen.

1. In Supabase Auth Google, Apple und GitHub mit den jeweiligen Testanwendungen einrichten. Bei den Anbietern die von Supabase angegebene HTTPS-Rücksprungadresse registrieren. In der Redirect-Liste von Supabase genau `app.yummyrater.prototype://auth/callback` für die App freigeben.
2. Passwortlose E-Mail aktivieren. Ab 0.6.2 unterstützt die native App den Bestätigungslink der Standardvorlage und alternativ einen Zahlencode mit 6 bis 10 Ziffern (`{{ .Token }}`). Testadressen und [Versandgrenzen](KOSTEN.md) beachten. Die Anforderung erlaubt die Anlage eines neuen Testnutzers.
3. Für den Expo-Build `EXPO_PUBLIC_SUPABASE_PROJECT` auf die 20-stellige Projektkennung und `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` auf den öffentlichen Schlüssel mit Präfix `sb_publishable_` setzen. Diese Angaben stehen im Build. Keine privaten Schlüssel, Anbieterpasswörter oder Serverrechte eintragen. Sind beide Variablen nicht gesetzt, startet die Demo. Eine unvollständige Konfiguration sperrt die Anmeldung. Die HTML-Version nutzt immer Testkonten.
4. Eine eigene native App mit dem in [app.json](../mobile-prototype/app.json) registrierten Schema bauen. Auf beiden Plattformen Abbruch im Systembrowser, Rückkehr mit Code, abgelaufenen E-Mail-Code, Kontowechsel und Offline-Neustart prüfen. Testkonten mit gleicher E-Mail auf unbeabsichtigte Verknüpfungen prüfen.

Bei der E-Mail-Anforderung sendet die App die freigegebene Rücksprungadresse und eine PKCE-Challenge mit. Der zugehörige Verifier liegt projektbezogen im SecureStore. Nur das anfordernde Gerät kann den zurückgegebenen Code einlösen. Der Verifier wird bei erfolgreicher Anmeldung, Abbruch oder Anbieterwechsel entfernt. Nach einer Stunde lehnt die App ihn ab. Es gilt zusätzlich die serverseitige Gültigkeit. Ein Link öffnet die App auch bei einem Kaltstart. Die Demo bleibt beim Testcode.

Der [native Adapter](../mobile-prototype/auth.native.js) öffnet den Systembrowser für OAuth mit PKCE. Der [Zugangsdienst](../mobile-prototype/supabase.mjs) tauscht den einmaligen Code bei Supabase ein oder bestätigt den E-Mail-Code. Er fragt die Identität über `/user` erneut ab. Nur genau eine passende Identität wird akzeptiert. Mehrere automatisch verknüpfte Identitäten sperren diesen Testzugang bis zur Klärung. Projekt, Anbieter und die von Supabase vergebene Identitäts-ID bestimmen das lokale Regal. Ein neues Regal startet leer und lädt ab 0.6.1 beim ersten erfolgreichen Abgleich die eigenen Einträge des Testprojekts. Der Webbestand bleibt getrennt.

**Offline-Zugriff.** Erst nach erfolgreichem Öffnen oder Speichern des Regals merkt sich die App die Konto-ID in Expo SecureStore. Ab 0.6.1 bleibt das Zugriffstoken im Arbeitsspeicher. Expo SecureStore hält das Erneuerungstoken mit der zugehörigen Konto-ID. Die App erneuert es erst für einen Onlinezugriff und prüft die Identität erneut. Bei einer Abmeldung entfernt sie den lokalen Zugang und versucht mit dem vorhandenen Zugriffstoken, die einzelne Supabase-Sitzung zu beenden. Ohne gültiges Zugriffstoken oder Verbindung kann die Sitzung serverseitig bis zum Ablauf bestehen bleiben. Der Systembrowser kann den Anbieter weiterhin kennen. Die lokale Abmeldung entfernt den Zugang zum Regal beim Neustart. Sie löscht keine Einträge. Kontodaten und Fotos liegen im privaten App-Speicher, ohne zusätzliche Datenbankverschlüsselung. Der Gerätezugriff bleibt die Schutzgrenze. Ein serverseitiger Entzug kann offline noch nicht durchgesetzt werden.

**Kontowechsel.** Pro Konto sind SQLite-Datei, Fotoordner, Sprache, Sortierung und Abrufentscheidung getrennt. Die App beendet laufende Produktabrufe, leert deren Antwortspeicher und verwirft Suche, Filter und Entwürfe. Der Webprototyp verwendet getrennte Schlüssel und lädt andere offene Tabs beim Kontowechsel neu. Die [Tests](../mobile-prototype/test/accounts.test.mjs) simulieren die Antworten des Identitätsdienstes. Bei einer abgelaufenen oder gesperrten Sitzung bleiben lokale Änderungen erhalten. Im Regal lässt sich die erneute Anmeldung starten.

## Ein Scan im Flugmodus

1. Die Kamera oder die manuelle Eingabe liefert eine Kennung. Ein gemeinsamer Ablauf validiert sie, beendet den Scan und unterdrückt Mehrfachmeldungen desselben Vorgangs.
2. Die App fragt die lokale Datenbank des aktiven Kontos nach eigenem Produkt und erlaubten Kontakturteilen. Die Anzeige hängt weder vom Server noch von Open Food Facts ab.
3. Fehlen Angaben, öffnet sich die Erfassung. Die App kann online ergänzende Daten anfordern. Bei einem unbekannten Offline-Code speichert sie den Eintrag erst auf Wunsch.
4. Eine lokale Transaktion schreibt den gewählten Zustand und den Auftrag zur Übertragung zusammen. Die Oberfläche bestätigt „Auf diesem Gerät gespeichert“. Erst der bestätigte Abgleich macht daraus „Synchronisiert“.
5. Beim nächsten erreichbaren Abgleich überträgt die App Änderungen, holt Freigaben und Widerrufe ab und ergänzt fehlende Produktdaten. Nutzerangaben haben Vorrang.

## Bausteine und Alternativen

| Entscheidung | Vorschlag und Begründung | Was der Prototyp zeigen muss |
| --- | --- | --- |
| Oberfläche | Expo mit TypeScript und nativen Bedienelementen. Die bisherige Next.js-Oberfläche mit Material UI und DOM-Kamera gehört zur Web-App. Die neue App übernimmt Bildmaterial und Verhalten. | Kamera, manuelle Alternative, große Schrift und Navigation auf echten Geräten prüfen. |
| Kamera | `expo-camera` als erster Kandidat für Verpackungscodes und Einladungs-QR. Beide Modi getrennt halten. | Erkennungsqualität bei Spiegelung und wenig Licht, Berechtigungswechsel, führende Nullen und Unterschiede zwischen iOS und Android messen. |
| Lokaler Speicher | SQLite über `expo-sqlite` für Sammlung, Suchdaten, Aufträge und Abgleichstand. Vorschaubilder und ausstehende Originale liegen in kontogebundenen Dateien. | Neustart nach lokalem Speichern, Platzmangel und Unterbrechung einer Bildübertragung nachstellen. |
| Suche | Zuerst exakte Codezuordnung. Für Text eine lokale, fehlertolerante Suche erproben, etwa mit Fuse.js. Die Suche wertet private Notizen lokal aus. | Trefferqualität beider Sprachen, Speicher und Antwortzeit mit repräsentativem Umfang prüfen. |
| Backend | Eine schmale serverseitige Abgleichfunktion in PostgreSQL, über Supabase RPC aufgerufen. Änderungen nur über geprüfte Operationen erlauben. Die bisherige Next.js-API liefert ganze Nutzerobjekte und kennt keine Geräteversionen. | Wiederholung aus beiden mobilen Clients, Entzug, Versionskonflikt und unterbrochene Antwort mit echten Zugriffsregeln prüfen. |
| Zentrale Daten | PostgreSQL mit Eindeutigkeitsregeln und Transaktionen. Rechte pro Zeile (RLS) und eine explizite Auswahl zulässiger Felder kombinieren. Die App hat keinen direkten Lesezugriff auf private Kontaktzeilen. MongoDB bleibt Quelle für den Umzug. | Zugriff auf Rohdaten, private Felder und fremde Objekte auch bei manipulierten Anfragen ausschließen. Rückkehr zum Altbestand erproben. |
| Bilder | Privater Supabase Storage für neue Bilder, Vorschauen auf dem Gerät erzeugen. Cloudinary vor jeder Kopie auf belegte Bytes und kontrollierte Auslieferung prüfen. | Geschützte Auslieferung, ablaufende Links, Widerruf, fehlende Dateien und Löschung prüfen. Bei zu vielen Originalen die [Speicherkosten](KOSTEN.md) neu rechnen. |
| Anmeldungen | Supabase Auth als Kandidat für Google, Apple, GitHub und passwortlose E-Mail mit eigenem Versand. Anwendungskonto getrennt halten. Eine automatisch verknüpfte Identität darf kein weiteres Altkonto freischalten. | Rückkehr auf beiden Plattformen, Zustellung außerhalb des Projektteams und [Altzuordnung](MIGRATION.md) belegen. Bei ungewollter Verknüpfung Identitätsdienst neu wählen. |

## Fachliche Module

Die Oberfläche ruft jeweils ein kleines Interface auf. Die Tests stellen darüber dieselben Fragen wie die App.

| Modul | Beispiel für einen Aufruf | Verhalten hinter dem Interface |
| --- | --- | --- |
| Sammlung | „Zeige mir diese Packung“ | Codes auflösen, eigene und geteilte Daten getrennt zuordnen, fehlende Angaben erkennen. |
| Erfahrung | „Speichere mein Urteil“ | Zustand, ganze Sterne, optionaler Wiederkauf, Notiz, Foto und Zusammenführung validieren. |
| Freigaben | „Was darf dieses Konto sehen?“ | Beziehung, Richtung, Auswahl, Feldrechte und Entzug serverseitig auswerten. Nur erlaubte Inhalte ausliefern. |
| Abgleich | „Gleiche die lokalen Änderungen ab“ | Wiederholungen, Versionsprüfung, Konflikte, Löschungen und Fortschritt über Neustarts behandeln. |
| Konto | „Öffne meine Sammlung“ | Geprüfte Identitäten, Ersteinrichtung, Kontowechsel, Export und Löschung koordinieren. |

Kamera und manuelle Eingabe liefern dieselbe fachliche Kennung. Open Food Facts ist die einzige externe Produktdatenquelle. Deren Adapter trennt fehlendes Produkt, Nichterreichbarkeit und unvollständige Angaben. Abfrageraten, Quellenangabe und Bedingungen für Daten und Bilder vor dem Pilotbetrieb prüfen. Pro Abfrage genügen Produktcode und nötige Sprachangaben.

## Eigene Fotos ab 0.3.0

- [Produktansicht](../mobile-prototype/ProductPhoto.js) und Scanner teilen die Kameraberechtigung. Die Kamera öffnet nur auf Wunsch. Die Demo lädt keine eigenen Fotos hoch. In der nativen Supabase-Konfiguration werden gespeicherte Fotos ab 0.6.1 privat übertragen. Die Aufnahme bleibt vom Feld `preview` für Open Food Facts getrennt. Fehlt bei einem Produkt mit eigenem Bild Text, wird nur dieser angefragt. Ein bereits gespeichertes Produktbild bleibt als Rückfall erhalten.
- [Auf dem Telefon](../mobile-prototype/photos.native.js) zieht die JPEG-Datei aus dem Kameracache nach `product-photos` im App-Verzeichnis. Das optionale Feld `ownPhoto` enthält nur den erzeugten Dateinamen. SQLite-Datei, vorhandene Einträge und Abrufeinstellung bleiben kompatibel. Keine neuen Android-Berechtigungen.
- Die [Dateiverwaltung](../mobile-prototype/photoLibrary.mjs) prüft neue Dateien vor der SQLite-Transaktion. Abbruch verwirft den Entwurf. Die alte Datei wird erst nach erfolgreicher Änderung oder Löschung freigegeben. Ein Prozessabbruch kann überzählige Dateien hinterlassen. Beim nächsten erfolgreichen Laden entfernt die App unreferenzierte Aufnahmen. Scheitert das Lesen der Sammlung, bleibt sie geschlossen.
- [Im Web](../mobile-prototype/PhotoCamera.web.js) entsteht ein JPEG mit bis zu 960 Pixeln Kantenlänge aus einem lokalen Videobild ohne Ton. Das Bild liegt als Daten-URL im selben Browser-Speichervorgang wie die Bewertung. Das verfügbare Kontingent ist klein. Ein Schreibfehler lässt den bisherigen Speicherstand bestehen.

## Open Food Facts in 0.2.0

[food.mjs](../mobile-prototype/food.mjs) kapselt den [Produktabruf per API v2](https://openfoodfacts.github.io/documentation/docs/Product-Opener/v2/products/get-product-by-code/). Die [persönlichen Einstellungen](../mobile-prototype/Preferences.js) unterscheiden zwischen noch offener Wahl und den beiden gespeicherten Werten `yes` und `no`. Nur bei offener Wahl erscheint die Frage beim ersten Start. Die bisherige lokale Testidentität behält ihren Schlüssel aus Build 2. Seit 0.4.0 erhält jedes weitere Konto einen eigenen Schlüssel. Bei einem Speicherfehler wird die Wahl nur für die Sitzung übernommen und ein Hinweis angezeigt. Ausschalten beendet laufende Abrufe und leert den flüchtigen Antwortspeicher. Bereits gespeicherte Ergänzungen bleiben erhalten. Die ML-Kit-Diagnose des Kameralesers ist davon unabhängig.

- Erst nach Aktivierung beim Öffnen eines unvollständigen Produkts eine geprüfte GTIN abfragen. Tippen und lokale Suche lösen keine Abfrage aus. Die Demo-Codes sind ausgenommen. Keine Suche nach Namen, keine Übermittlung von Notizen, Sternen, Fotos, Kontakt- oder Kontodaten. Der Dienst sieht IP-Adresse, Barcode, angeforderte Felder einschließlich Sprachvariante und übliche HTTP-Metadaten. Die Android-App identifiziert sich per User-Agent mit Version und Projektadresse. Im Web bestimmt der Browser den User-Agent.
- Ab 0.5.0 speichert [queueLookup](../mobile-prototype/food.mjs) mit dem Eintrag das Kennzeichen `pendingLookup`, wenn bei aktivem Abruf offline gespeichert wird und Angaben fehlen. Ab 0.8.2 lädt das verbundene **eigene** Regal außerdem bei fehlender, nicht manuell entfernter Vorschau den öffentlichen Frontbild-Ausschnitt nach, auch bei importierten Einträgen ohne Vormerkung. Neue Zeilen aus dem Abgleich und bereits gespeicherte Zeilen werden in Regalsortierung berücksichtigt. Der reine Bildabruf ändert keine Textfelder oder Urteile; nur vorgemerkte Offline-Abrufe ergänzen auch fehlende Angaben. Eigene Fotos, bestehende Vorschauen, Einträge ohne gültigen Code und ausschließlich geteilte Einträge werden nicht für diesen Bildabruf angefragt. Die Zustimmung bleibt kontogebunden und gilt sofort. Treffer und bestätigte unbekannte Codes beenden die Vormerkung; Prüffristen werden mit dem Eintrag gespeichert. Bei Nichterreichbarkeit oder einem Anbieterlimit stoppt der Durchlauf bis zum nächsten Besuch, Vordergrundwechsel oder Wiederverbinden. Ausschalten löscht die Vormerkungen.
- GET über HTTPS an `world.openfoodfacts.org`, optional ein JPEG von `images.openfoodfacts.org`. Keine Cookies oder Weiterleitungen. Pro Abruf sechs Sekunden Zeit, bis zu 64 KiB JSON und 128 KiB für eine Vorschau. Die Antwort muss zum Barcode passen. Weder fremde Bildhosts noch freie URLs aus dem Datensatz gelangen in die Bildkomponente.
- Höchstens 30 Produktabrufe im rollenden Minutenfenster pro App-Prozess. Gleichzeitige identische Abfragen teilen sich einen Abruf. Bei HTTP 429 mindestens eine Minute pausieren und längeres `Retry-After` respektieren. Bis zu 24 Ergebnisse im Arbeitsspeicher, Treffer sieben Tage, unbekannte Codes einen Tag, bei Bildfehlern eine Minute. Im Regal laufen Abrufe seriell in Gruppen von höchstens drei Produkten; bei Erreichen des eigenen Minutenlimits wartet die App auf den frei werdenden Platz, statt weitere HTTP-Anfragen zu senden. Bei Anbieterausfällen und HTTP 429 keine automatische Wiederholungsschleife. Bereits abgeschlossene Gruppen werden lokal und über die bestehende Warteschlange gespeichert; verspätete Ergebnisse prüfen erneut Identität, Barcode und die noch fehlende Vorschau. Die Bildprüffrist ist von noch fehlenden Textdetails getrennt. Beim Abgleich dürfen zwei automatische Vorschauen keine Konfliktfrage auslösen; die bestätigte Vorschau bleibt bestehen, eine manuelle Leerung gewinnt.
- Die SQLite-Datei und ihre Tabellen bleiben erhalten. Optionale JSON-Felder ergänzen den Eintrag um Vorschau, Quellenstatus, frühesten Folgeabruf und manuell bearbeitete Felder. In 0.1.0 sind leere und bewusst entfernte Werte nicht unterscheidbar. Ab 0.2.0 sperrt auch bewusstes Leeren die automatische Ergänzung. Der [Entwurf](../mobile-prototype/Detail.js) und der gespeicherte Stand werden getrennt ergänzt. Ein Wechsel der Ansicht verwirft die ausstehende Änderung an der Ansicht. Die App lädt die kompakte Vorschau mit der Sammlung. Vor einem größeren Pilotbetrieb Bildspeicher und Ladezeit prüfen.
- © [Open Food Facts contributors](https://world.openfoodfacts.org/), Datenbank [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), einzelne Inhalte [DbCL](https://opendatacommons.org/licenses/dbcl/1-0/), Bilder [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Die Produktansicht verlinkt den Quelldatensatz. [Lizenzhinweise](https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/tutorials/license-be-on-the-legal-side/) und weitere Rechte an Verpackungsgrafiken vor einer öffentlichen Weitergabe prüfen.

## Drei Entwürfe für dieselbe Aufgabe

Eine Person bewertet den Haferdrink im Flugmodus. Währenddessen ändert sie zu Hause auf dem Tablet die Notiz. Lisa widerruft ihre Freigabe. Die erste Serverantwort geht verloren. Die Person soll später ihre eigenen Sterne und die neue Notiz sehen. Lisas Urteil muss verschwinden. Kein zweiter Eintrag darf entstehen.

| Entwurf | Schnittstelle aus Sicht der App | Konsequenz für diesen Fall |
| --- | --- | --- |
| A · Lokale Sammlung mit einem Abgleich | `speichern(änderung)`, später `synchronisieren()` | SQLite speichert Änderung und Auftrag gemeinsam. Der Server quittiert jeden Auftrag einmal und liefert bei geändertem Stand die vollständige zulässige Sicht. Ein erneuter Versuch ersetzt die alte Sicht samt Lisas Urteil. Die Datenmenge wächst mit den sichtbaren Einträgen. |
| B · Eigener TypeScript-Dienst mit PostgreSQL | `ausführen(befehl)`, `beobachten(sicht)`, `abgleichen(cursor)` | Ein Änderungsprotokoll liefert nur betroffene Einträge und Entzüge. Das spart Übertragung bei vielen Kontakten. Dafür müssen Reihenfolge, Löschungen, Aufbewahrung, abgelaufene Cursor und Wiederaufbau zusätzlich getestet werden. |
| C · Direkte Firestore-Anbindung | `ansicht = useProdukt(code)`, `ansicht.speichern(änderung)` | Die Oberfläche reagiert direkt auf lokale und entfernte Änderungen. Überschreiben nach Eingangsreihenfolge genügt Q40 nicht. Für den Widerruf müssen alle erlaubten Kopien und privaten Felder getrennt gepflegt werden. Wiederaufgebaute Abos können weitere Lesevorgänge verursachen. |

**Empfehlung für den Start.** Die Oberfläche beobachtet wie in C den lokalen Treffer über `useProdukt(code)`. Dahinter liegt A. Die Oberfläche kennt weder Supabase noch Netzstatus als Voraussetzung für einen Treffer. Der [Kostenvergleich](KOSTEN.md) schätzt für A im Beispiel knapp 1 GB monatlich vor Bildern und Protokollaufwand. Wenn gemessene Vollübertragungen das Budget gefährden, kann B hinter derselben Oberfläche folgen. Dafür genügt zuerst ein Änderungsprotokoll in PostgreSQL. Ein weiterer Server ist eine eigene Entscheidung.

## Lokaler Abgleich ab 0.6.0

Der [Testablauf](GERAETETEST.md#version-060-prüfen) verwendet pro Testkonto zwei getrennte Kopien der Sammlung und eine simulierte Gegenstelle. Alle drei beginnen mit dem bisherigen Regal. Sprache, Sortierung, Zustimmung zu Open Food Facts und Fotoverzeichnis bleiben pro Konto gemeinsam. Bis 0.6.0 merkte der native Anbietertest Änderungen nur lokal vor. Ab 0.6.1 erhält jedes native Regal beim ersten Öffnen im Supabase-Modus eine eigene Gerätekennung. Vorhandene Aufträge werden auf diese Kennung umgestellt.

- [Speichern](../mobile-prototype/offline.mjs) schreibt die Einträge und `sync_state` in einer SQLite-Transaktion. Im Browser bleibt es bei einem Schreibvorgang pro Konto. Der Zustand enthält die Nummer des Testgeräts, den bestätigten Stand, die Warteschlange und gegebenenfalls den offenen Vergleich. Die Dateiverwaltung behält Fotos, solange eine der Kopien, die Gegenstelle oder ein offener Vorgang darauf verweist.
- [Abgleichen](../mobile-prototype/sync.mjs) verarbeitet die Aufträge eines Geräts der Reihe nach. Ein Auftrag enthält die Vorgangs-ID, die Ausgangsversion und den vorherigen und neuen eigenen Eintrag. Empfangene Urteile und Abrufvormerkungen bleiben getrennt. Bei simulierter verlorener Antwort speichert die Gegenstelle den genauen Auftrag mit der Quittung. Die Wiederholung prüft den Inhalt und liefert den aktuellen Stand. Nach Bestätigung genügt für den geordneten Ablauf die letzte laufende Nummer pro Gerät.
- [Vergleichen](../mobile-prototype/packs.mjs) behandelt Zustand und Sterne gemeinsam. Bei einem Konflikt wartet der Auftrag samt Folgeaufträgen auf die Entscheidung. Hat sich der Stand inzwischen geändert, prüft die App erneut. Eine Verknüpfung schreibt beide Änderungen gemeinsam. Empfangene Urteile bleiben beim ursprünglichen Code. Löschmarkierungen sperren ältere Bearbeitungen auch nach einer erneuten Aufnahme.
- Die Demo läuft synchron in einer App-Instanz. Die Testgeräte teilen sich den verfügbaren Speicher. Gerade im Browser beanspruchen Fotos und Zwischenschritte mehrfach Platz. Die Simulation prüft weder konkurrierende Netzwerkzugriffe noch externe Zugriffsrechte, Medienübertragung oder Widerruf auf einem anderen Telefon.

## Supabase-Testbetrieb ab 0.6.1

Die [Einrichtung](../supabase/README.md) beschreibt die isolierte Umgebung. Der [native Abgleich](../mobile-prototype/remote.mjs) verarbeitet im Regal jeweils den ersten Auftrag. Bei einer unterbrochenen Übertragung erkennt die [Datenbankfunktion](../supabase/migrations/20261227202134_yummy_sync.sql) den erneut gesendeten Auftrag. Erst nach einem erfolgreichen lokalen Speichervorgang beginnt der nächste. Vor dem Installieren einer Antwort prüft die App, ob das Regal noch aktiv und der lokale Stand unverändert ist.

Die Funktion bestimmt die einzige zulässige Identität aus der Supabase-Sitzung. Sie prüft die übergebene Kennung, sperrt das Regal für die Dauer der Transaktion und akzeptiert Änderungen nur für den beim Vergleich gelesenen Stand. Bei einer zwischenzeitlichen Änderung wiederholt der Client den Vergleich. Die Tabellen im privaten Schema sind vor direkten Clientzugriffen geschützt. Der private Foto-Bucket erlaubt Lesen und Anlegen im Ordner der eigenen Identität. Der Test umfasst nur eigene Einträge und verwendet keine Kontaktdaten.

## Lokale Vormerkung für Schritt 5

Die frühere [SQLite-Probe](../mobile-prototype/test/outbox.test.mjs) hat nie Aufträge übertragen. Beim ersten Öffnen eines nativen Regals ohne `sync_state` übernimmt die App den aktuellen Bestand der eigenen Einträge als Ausgangsauftrag. Damit gehen auch Änderungen vor dem Update ein. Bereits lokal gelöschte Entwürfe werden nicht versendet. Im Demomodus starten beide Kopien mit dem vorhandenen Regal.

Die alten `outbox`-Datensätze bleiben lokal in der Kontodatei. Die App liest sie nicht für den Versand. Neue Aufträge und Bestätigungen laufen ausschließlich über `sync_state`. Auch eine eingehende Serverantwort erzeugt keinen zweiten lokalen Auftrag.

## Serverseitige Probe für Schritt 5

Die isolierte [PostgreSQL-Probe](../sync-pilot/README.md) prüft dauerhaft gespeicherte Quittungen, Versionskonflikte, eindeutige Codes je Konto, Löschmarkierungen und Kontentrennung. Ihre nachgestellten Auth-Tabellen und ihre RPC gehören ausschließlich in die lokale Probe. Die [Tests des nativen Abgleichs](../mobile-prototype/test/postgres.test.mjs) verwenden dagegen die beiden auf Staging angewandten Migrationen.

## Ein möglicher Abgleich für den Pilotbetrieb

Die folgende Skizze beschreibt den Vertrag zwischen Gerät und Server. Die lokale Demo bleibt getrennt. Der native Test implementiert den Teil für die eigene Sammlung.

```ts
type Auftrag = {
  id: string
  eintrag: string
  basisVersion: number
  felder: Record<string, { vorher: Wert, nachher: Wert }>
}

type Antwort = {
  stand: string
  quittungen: Array<{ id: string, ergebnis: 'angewandt' | 'konflikt' | 'abgelehnt' }>
  sicht: { art: 'unverändert' } | { art: 'vollständig', einträge: SichtbarerEintrag[] }
}

const antwort = await abgleichen(letzterBestätigterStand, offeneAufträge)
```

1. Das Gerät bündelt eigene Änderungen. Der Server ermittelt das Konto aus der verifizierten Sitzung. Er prüft jeden Auftrag auf erlaubte Felder, Eigentum, Werte, Version und bereits bestätigte Vorgangs-ID. Ein anderer Inhalt unter derselben ID wird abgewiesen.
2. Der Server verarbeitet zusammengehörige Änderungen atomar. Eine Änderung der **sichtbaren** Daten erhöht den Stand jedes betroffenen Kontos. Dazu zählen auch Freigaben, Feldrechte, Widerrufe und Löschungen. Stand und zugehörige Sicht müssen aus demselben konsistenten Datenbankzustand stammen.
3. Auch bei einer Wiederholung erhält das Gerät aktuelle Berechtigungen. Die Quittung enthält keine alten fremden Inhalte. Bei identischem Stand genügt die kurze Antwort. Andernfalls liefert der Server die vollständige zulässige Sicht samt Medienreferenzen. Fehlende Berechtigung bedeutet, dass auch das betreffende Feld im Ergebnis fehlt.
4. Das Gerät prüft Konto, Antwort und Ausgangsstand. Pro Konto läuft nur ein Abgleich gleichzeitig. In einer lokalen Transaktion ersetzt es den bestätigten Stand, übernimmt Quittungen, merkt Konflikte vor, legt noch offene eigene Änderungen darüber und erneuert den Suchindex. Das gilt auch für Änderungen während der Übertragung. Erst danach gilt der neue Stand.
5. Bei Verbindungsabbruch bleibt der bisherige Stand erhalten. Eine unvollständige Übertragung gilt nie als leere Sammlung. Ein ausdrücklich vollständig empfangener leerer Stand entfernt dagegen alle alten Freigaben. Nicht mehr erlaubte Bilder sofort sperren und aus dem Speicher entfernen.

## Regeln für den Betrieb

- **Anmeldung zuerst.** Die Ersteinrichtung braucht Netz. Nach erfolgreicher Anmeldung darf das eingerichtete Gerät offline lokal arbeiten. Abgelaufene Serverberechtigung pausiert die Übertragung bis zur erneuten Autorisierung. Ein Kontowechsel trennt Dateien, Datenbank und Aufträge. Vor Abmeldung auf noch nicht übertragene Daten hinweisen.
- **Übertragung mit Wiederholung.** Jede Änderung hat eine stabile Vorgangs-ID, eine Ausgangsversion und die geänderten Felder. Der Server prüft Identität und Rechte bei jeder Übertragung. Ein erneuter Versuch mit derselben ID liefert dasselbe Ergebnis. Die App entfernt einen Auftrag erst nach Bestätigung.
- **Konflikte.** Pro Feld vergleichen wir Ausgangswert, lokalen und bestätigten Stand. Gleiche Werte und disjunkte Änderungen lassen sich übernehmen. Bei verschiedenen Änderungen desselben Felds wählt die Person. Zusammengehörige Angaben wie Zustand und Sterne gemeinsam validieren. Die Lösung erneut gegen die aktuelle Version schreiben. Dafür genügen vorübergehende Änderungsdaten. Es gibt keinen Bewertungsverlauf.
- **Löschen und Entziehen.** Löschmarkierungen verhindern, dass ein altes Gerät Einträge neu anlegt. Bei Bearbeitung gegen Löschung keine automatische Wiederherstellung. Bei entzogenem Zugriff hat der Entzug Vorrang. Ein abgelaufener Abgleichstand erfordert einen neuen Berechtigungsabgleich, wobei eigene offene Aufträge erhalten bleiben.
- **Empfang.** Bei Start, Rückkehr in den Vordergrund, gebündelten Änderungen und wieder verfügbarer Verbindung abgleichen. Hintergrundausführung hängt vom Betriebssystem ab. Jeder Scan bleibt lokal. Nach einer längeren Pause des Gratisprojekts den letzten erfolgreichen Stand erkennbar lassen.
- **Medien.** Neue Fotos vor der lokalen Bestätigung dauerhaft im App-Bereich sichern. Uploads wiederaufnehmen und erst nach gesicherter Zuordnung das ersetzte Bild freigeben. Ein fehlgeschlagener Upload darf die bisherige Aufnahme nicht vernichten.

## Schutz und Überprüfung

Zugangsdaten gehören in den geschützten Gerätespeicher. Die App trennt private Daten pro Konto und schützt lokale Kopien und Sicherungen entsprechend ihrer Sensibilität. Servergeheimnisse bleiben auf dem Server. Die Diagnose kommt ohne Notiztexte, Einladungslinks, Anmeldedaten oder Bildinhalte aus.

Vier [ausführbare Modellfälle](../mobile-prototype/test/sync-model.test.mjs) prüfen die erneute Zustellung nach einem Widerruf, parallele Änderungen, die Rücknahme einer Notizfreigabe und doppelt vergebene Vorgangs-IDs. Dafür wird ein einzelnes Produkt im Arbeitsspeicher verwendet. Dauerhafte Speicherung, tatsächliche Rechteprüfung und Verhalten der Serverfunktionen bleiben offen.

Zuerst die [Abnahmeszenarien](MVP.md) mit kontrollierten Daten durchspielen. Integrationsprüfungen verwenden zwei Geräte desselben Kontos und ein drittes Gerät mit fremdem Konto. Dabei Übertragungen unterbrechen, Aufträge doppelt senden, Rechte während der Trennung ändern und anschließend die sichtbaren Ergebnisse vergleichen.
