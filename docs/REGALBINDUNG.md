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

Ein Altbuild kann bestehende 0.8-Regale weiterhin über den ursprünglichen Einzelzugang abgleichen. Für ein erstmals mit neuer Regal-UUID angelegtes Regal passt die alte Protokoll-ID dagegen nicht mehr; der Server verweigert den alten Schreibzugriff. Vor Freischaltung im Testprojekt alle beteiligten Geräte aktualisieren. Eine leere Altansicht ist kein Lösch- oder Importauftrag.
