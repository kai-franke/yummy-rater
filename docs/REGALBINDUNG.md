# Stabile Regalbindung: lokaler Upgrade-Test

Die [fünfte Migration](../supabase/migrations/20261229155107_stable_shelf_owner.sql) ist **nicht ausgerollt**. Die ersten vier Migrationen bilden im Test eine Installation von 0.8.0 nach. Keine Daten aus einem echten Konto verwenden.

- Die Regal-UUID bleibt bestehen. Quittungen, Bilder, Freigaben, Kontakte und Löschbestätigung behalten ihre Schlüssel. Der historische lokale Name aus Anbieter und Identitäts-UUID bleibt als Gerätespeicher-Namensraum erhalten, nicht als Berechtigung.
- Das Regal gehört eindeutig zur serverseitig bestätigten Supabase-Benutzer-ID. Eine entfernte Anbieterzeile löscht das Regal nicht mehr. Die eigentliche Kontolöschung über den bestätigten Löschpfad behält ihre Kaskade.
- Vor der Umstellung [Bestände prüfen](../supabase/checks/shelf_owner_preflight.sql). Bei mehreren Regalen für denselben Benutzer den Umstieg anhalten. Die Migration prüft unter Sperre nochmals und bricht als ganze Transaktion ab, ohne zusammenzuführen. Keine Auswahl nach E-Mail.
- Alte Clients funktionieren bei unverändertem Einzelzugang weiter. Mehrere gleichzeitig verknüpfte Identitäten bleiben in diesem Schritt geschlossen. Das Entfernen oder Verbinden von Zugängen ist nicht freigegeben.
- Automatisiert: `cd mobile-prototype && npm ci && npm test`. Die PostgreSQL-Probe liest über die unveränderten Sync-, Kontakte-, Kontolösch- und Storage-Schnittstellen. Sie prüft auch einen bereits versandten Offline-Auftrag mit verlorener Antwort und einen Identitätswechsel am selben synthetischen Testkonto.
- Ausstehend: Upgrade auf einem physischen Telefon, echte OAuth-Rückkehr mit isolierten Testkonten, Sicherung und Wiederherstellung vor einer Staging-Freigabe. Diese Änderung wendet keine Migration an.

## Regalkontext für aktualisierte Clients (A15)

Der neue RPC `yummy_shelf_context()` nimmt keine Benutzer-, Anbieter- oder Regal-ID vom Client an. Er verlangt eine lebende Sitzung, eine bestätigte Benutzer-ID und eindeutige Bindung. Neue Clients erhalten beim ersten zulässigen Einzelzugang eine eigene Regal-UUID. Derselbe bestätigte Benutzer bekommt danach dasselbe Regal. Der lokale Namensraum bleibt stabil, auch für alte Bildverzeichnisse und bereits verschickte Aufträge.

Zwei Schranken bleiben standardmäßig geschlossen: der Testbuild muss ausdrücklich mit `EXPO_PUBLIC_STABLE_SHELVES=true` gebaut sein; zusätzlich ist die Mehrfachidentitäts-Freigabe in der [sechsten Migration](../supabase/migrations/20261229155350_resolve_shelf_access.sql) standardmäßig aus und nicht durch die App änderbar. Keine automatische Aufweichung bei Netzfehler oder fehlendem RPC. Diese Dateien sind nicht ausgerollt.

Bei freigegebener synthetischer Prüfung zeigt die App die bestätigten Wege in den Einstellungen und zusätzliche Zugänge beim nächsten Öffnen des Regals. Abgleich, private Bilder, Kontakte und Löschprozess verwenden die serverbestätigte Regal-UUID. Eine abweichende bereits gespeicherte Bindung öffnet keine SQLite-Sammlung.

Die automatisierte Prüfung simuliert die Rückkehr der Anbieter; die Anmeldeadapter benutzen die wirklichen PostgreSQL-Funktionen in PGlite. Geprüft werden E-Mail → Google, Google → E-Mail, Google → GitHub und GitHub → Google; beide Geräte sehen denselben gespeicherten Eintrag. Der kontrollierte echte Anbieterwechsel auf Staging, unklare Nachweise, Widerruf sowie Android/iOS-Tests bleiben Freigabevoraussetzungen. Insbesondere sind aktives Hinzufügen, Entknüpfen und Kontenzusammenführung nicht aktiviert.

**Kontakte beim Update.** Die App prüft jede Kontaktantwort, auch eine unveränderte Ansicht, gegen die bereits bestätigte Regal-UUID. Nur ungebundene Altsitzungen vergleichen mit der Anbieter-UUID aus der vollständig geprüften lokalen Kontokennung. Die Zugriffsentscheidung bleibt beim Server. Die lokale PostgreSQL-Probe prüft neue und migrierte Regale über die Anmelde-, Freigabe- und Abgleichmodule der App: Eine Bewertung wird in beiden Richtungen sichtbar und nach Entzug wieder entfernt. Quittung, lokaler Namensraum und fremde private Dateien bleiben erhalten. Nach der ersten Onlinebestätigung verwendet auch ein Export aus einer noch laufenden 0.8-Updatesitzung den bestätigten Regalschlüssel. Die Probe ersetzt weder einen Anbietertest noch die Geräteabnahme; beide Freigabeschranken bleiben unverändert.

Ein Altbuild kann bestehende 0.8-Regale weiterhin über den ursprünglichen Einzelzugang abgleichen. Für ein erstmals mit neuer Regal-UUID angelegtes Regal passt die alte Protokoll-ID dagegen nicht mehr; der Server verweigert den alten Schreibzugriff. Vor Freischaltung im Testprojekt alle beteiligten Geräte aktualisieren. Eine leere Altansicht ist kein Lösch- oder Importauftrag.

## Kontrollierter Anbietertest vor A16

**Zugang online prüfen** lässt den Server nur die bestehende Zuordnung der eigenen Sitzung bestätigen. Die Prüfung erzeugt keine Sammlung, verknüpft keine Identität, schreibt keine Freigabe und protokolliert weder Adressen noch Tokens. Ein weggenommener oder abgelaufener Zugang darf keinen Erfolg melden. Offline bleibt die Prüfung deaktiviert.

Für den echten Nachweis nur ein ausdrücklich isoliertes Testprojekt und kontrollierte Wegwerf-Anbieterzugänge verwenden. Keine persönlichen Google-/GitHub-Konten, keine produktive Datenbank. Die Anzeige verknüpfter Methoden allein belegt nicht, welcher Weg einen konkreten Login authentifiziert hat.

1. Gerät A: mit dem ersten Testzugang tatsächlich anmelden und einen erfundenen, eindeutigen Eintrag speichern. Abgleich abwarten, dann **Zugang online prüfen**.
2. Gerät B: eigene frische Anbietersitzung beginnen (nicht die Sitzung von A kopieren), denselben oder bewusst anderen bestätigten Zugang benutzen. Nur erwartetes Regal und Eintrag dürfen erscheinen. Gegenprobe mit einem getrennten Testkonto.
3. Je Richtung E-Mail → Google, Google → E-Mail, Google → GitHub und GitHub → Google wiederholen. Versionsstand, Plattform, gewählter Weg und Ergebnis von Gerät B notieren, **keine Rücksprung-URL, Adresse, Tokens, Fotos oder IDs**.
4. Unterschiedliche Adressen nie anhand der Domäne oder Anzeigenamen verbinden. Vor Freigabe von A16 in getrennten Testläufen Nachweis des aktuellen und des neuen Wegs, veralteten Rücksprung, Abbruch, bereits belegtes Ziel sowie unveränderte Warteschlange dokumentieren.
5. Entfernen erst nach erneuter erfolgreicher Anmeldung über den verbleibenden Weg und einer Prüfung von Sitzungssperre, zwei gleichzeitigen Entfernungsversuchen und automatischem Wiederverknüpfen. Die App bietet dafür in diesem Stand noch **keine** Aktion. Eine echte Person muss zur Durchführung kein Konto löschen.

Offizielle Referenz: [Supabase Identity Linking](https://supabase.com/docs/guides/auth/auth-identity-linking). Die dokumentierte Unterstützung ist kein Nachweis für das konfigurierte Testprojekt.

## A17: zwei Sicherungen vergleichen, ohne ein Regal zu ändern

Die [lokale Vorschau](../mobile-prototype/scripts/shelf-preview.mjs) hat keinen Live-Anschluss und keine Schreibfunktion. Als **synthetische Probe** in `mobile-prototype/` ausführen:

```sh
node --test --test-name-pattern 'A17:' test/postgres.test.mjs
```

Zwei getrennte Sitzungen bestätigen jeweils ihr bestehendes Regal in PGlite. Alle in der Probe bekannten Geräte müssen denselben aktuellen Stand, eine leere Warteschlange und keinen offenen Konflikt melden. Beide ZIP-Sicherungen werden mit dem vorhandenen Exporter neu hergestellt, im Speicher geöffnet und mit Daten und Fotobytes verglichen. Ein abweichender Stand zwischen den Lesevorgängen verwirft die Vorschau. Die echte, vollständige Geräteinventarisierung ist noch keine Produktfunktion.

Die Vorschau unterscheidet gemeinsame Barcodes einschließlich Aliasen von bloß gleichen Namen. Mehrdeutige Gruppen werden markiert, nicht automatisch gepaart. Unterschiedliche Fotoinhalte bleiben selbst bei gleichem Dateinamen ein Konflikt. Anzahl der Bilder, Kontakte und erteilten Freigaben werden separat ausgewiesen. Die Vorschau wendet **keine** Rechte oder Zusammenführung an. In der Probe bleiben die vorhandenen Regale und ihre bestehenden Freigaben nach einem Abbruch unverändert.

Ein zusätzlicher Anmeldeweg bleibt als Hinweis im bereits gebundenen Regalspeicher stehen, auch wenn ein Token im Hintergrund erneuert und die App vor der Anzeige beendet wird. Das Regal ist ohne Bestätigung nutzbar. Erst **Hinweis ausblenden** quittiert die sichtbaren Wege; später hinzukommende werden dadurch nicht unterdrückt.

### Private Kopierprobe nach Konfliktentscheidung

`rehearseShelfCopy` schreibt ausschließlich in eine **neue flüchtige SQLite-Datenbank**. Es gibt keinen Netzwerkadapter, keinen RPC zum Zusammenführen und keine Änderung der beiden Quellkonten. Zielseite und jede einzeln abweichende Angabe sind ausdrücklich vorzugeben. Eine mehrdeutige Barcodegruppe, fehlende Entscheidung, veränderte Sicherung oder nicht geprüfte Rechteübernahme blockiert die Kopie. Die Person muss ausdrücklich eine private Testkopie ohne Freigaben wählen; die ursprünglichen Kontakte und Rechte bleiben unverändert auf den Quellregalen. Fotos aus zwei gleichnamigen Dateien bleiben getrennt.

Die Probe bricht auch zwischen den beiden Sicherungslesevorgängen ab. Der erneute Lauf mit unveränderten Sicherungen und denselben Entscheidungen ergibt dieselben Produkte und Bildinhalte; ein frischer SQLite-Lesevorgang prüft den Zielstand. Die echten Anmeldewege werden **nicht** verschoben. Geräteinventar, providerseitiger Transfer, Entscheidung über widersprüchliche Freigaben und Wiederanmeldung an einer tatsächlich vereinigten Sammlung bleiben vor jeder produktnahen Erprobung offen.

### Q48 / Pakete 5–6: Transaktionsregeln ausschließlich im Testmodell

`node --test test/access-rehearsal.test.mjs` (in `mobile-prototype/`) führt eine generische, speicherinterne Probe aus. Sie hat **keine Verbindung zur App, zu einem RPC, zu OAuth oder zu einem Konto**. Zwei getrennte, auf denselben Vorgang beschränkte Testnachweise simulieren die erneute Bestätigung des laufenden Zugangs und einen freien neuen bzw. verbleibenden funktionierenden Zugang. Identitäten sind erfundene eindeutige Kennungen, niemals E-Mail-Gleichheit.

Abbruch, eine ersetzte Anfrage oder ein abgelaufener Vorgang lassen die Zuordnung unverändert. Zwei konkurrierende Regale bekommen nicht beide denselben freien Weg. Bereits belegte Wege werden nicht übertragen. Für eine Entfernung prüft das Modell den ausdrücklich gewählten anderen Weg nochmals; zwei konkurrierende Entfernungen lassen mindestens einen funktionierenden Zugang übrig. Nach erfolgreicher synthetischer Entfernung sind bisherige **Modellsitzungen** abgelaufen. Das ist weder ein Nachweis echten Supabase-Sitzungswiderrufs noch eine Aussage über automatisches Wiederverknüpfen, OAuth-Rücksprünge oder verteilte Transaktionsgarantien. Ohne die oben beschriebenen realen isolierten Anbieterprüfungen bleiben beide Aktionen in der App gesperrt.
