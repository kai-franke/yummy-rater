# Stabile Regalbindung: lokaler Upgrade-Test

Die [fünfte Migration](../supabase/migrations/20261229155107_stable_shelf_owner.sql) ist **nicht ausgerollt**. Die ersten vier Migrationen bilden im Test eine Installation von 0.8.0 nach. Keine Daten aus einem echten Konto verwenden.

- Die Regal-UUID bleibt bestehen. Quittungen, Bilder, Freigaben, Kontakte und Löschbestätigung behalten ihre Schlüssel. Der historische lokale Name aus Anbieter und Identitäts-UUID bleibt als Gerätespeicher-Namensraum erhalten, nicht als Berechtigung.
- Das Regal gehört eindeutig zur serverseitig bestätigten Supabase-Benutzer-ID. Eine entfernte Anbieterzeile löscht das Regal nicht mehr. Die eigentliche Kontolöschung über den bestätigten Löschpfad behält ihre Kaskade.
- Vor der Umstellung [Bestände prüfen](../supabase/checks/shelf_owner_preflight.sql). Bei mehreren Regalen für denselben Benutzer den Umstieg anhalten. Die Migration prüft unter Sperre nochmals und bricht als ganze Transaktion ab, ohne zusammenzuführen. Keine Auswahl nach E-Mail.
- Alte Clients funktionieren bei unverändertem Einzelzugang weiter. Mehrere gleichzeitig verknüpfte Identitäten bleiben in diesem Schritt geschlossen. Das Entfernen oder Verbinden von Zugängen ist nicht freigegeben.
- Automatisiert: `cd mobile-prototype && npm ci && npm test`. Die PostgreSQL-Probe liest über die unveränderten Sync-, Kontakte-, Kontolösch- und Storage-Schnittstellen. Sie prüft auch einen bereits versandten Offline-Auftrag mit verlorener Antwort und einen Identitätswechsel am selben synthetischen Testkonto.
- Ausstehend: Upgrade auf einem physischen Telefon, echte OAuth-Rückkehr mit isolierten Testkonten, Sicherung und Wiederherstellung vor einer Staging-Freigabe. Diese Änderung wendet keine Migration an.
