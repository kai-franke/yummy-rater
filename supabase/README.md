# Schritt 5 – Supabase auf Staging

Die beiden SQL-Dateien unter [migrations](migrations/) sind auf dem isolierten Supabase-Testprojekt bereits in dieser Reihenfolge angewandt. Die erste richtet den Geräteabgleich und den privaten Foto-Speicher ein. Die zweite korrigiert die mehrdeutige Spaltenreferenz bei der Prüfung des Foto-Eigentümers. Vor weiteren Migrationen die Versionsliste abgleichen.

Die [lokale PostgreSQL-Probe](../sync-pilot/README.md) verwendet nachgestellte Identitäten. Ihr SQL gehört ausschließlich in die lokale Probe.

## Was bereits geprüft wurde

Die [SQL-Probe](checks/yummy_sync_smoke.sql) lief im Testprojekt mit synthetischen Konten und Sitzungen. Sie schreibt einen Eintrag, wiederholt denselben Auftrag und liest ihn auf einem zweiten simulierten Gerät. Sie prüft auch den verweigerten direkten Tabellenzugriff, die Kontentrennung und eine abgelaufene Sitzung. Auf dem leeren Testsystem gab es vor dem Rollback genau einen Eintrag und eine Quittung. Die Transaktion hinterließ keine Testdaten.

Die Probe benötigt Schreibrechte auf das Auth-Schema. Nur vollständig von `begin` bis `rollback` in einem isolierten Testprojekt ausführen. Echte Anmeldungen, Fotoübertragungen und der Abgleich auf zwei physischen Geräten sind noch offen.

## Weiterarbeit am nativen Client

Zuerst [AGENTS.md](../AGENTS.md) und die [Roadmap](../docs/ROADMAP.md) lesen. Die folgenden lokalen Commits auf Basis von `1961ac0` fehlen in diesem Stand von `staging`. Der ursprüngliche Arbeitsbereich war bei der Übergabe nicht erreichbar.

- `683f327` (0.6.0) enthält den simulierten Gerätewechsel, die Offline-Warteschlange je Konto, Konfliktentscheidungen je Feld und das Zusammenführen von Packungen.
- `725a038` (0.6.1) ergänzt native Supabase-Sitzungen, private Fotos und den Geräteabgleich.

Wenn der ursprüngliche Checkout wieder verfügbar ist, dort mit `git status` und `git show --stat 683f327 725a038` prüfen und den lokalen Stand vor der Zusammenführung auf einem eigenen Branch sichern. Auf GitHub ist seitdem eine eigene Warteschlange in `mobile-prototype/outbox.mjs` hinzugekommen. Änderungen an `offline.mjs` und `store.native.js` damit abgleichen. Den überholten lokalen Entwurf `20261227000100_yummy_sync.sql` auslassen. Maßgeblich sind die zwei hier gesicherten Migrationen.

### Schnittstelle für den Abgleich

- `public.yummy_sync(p_identity, p_device, p_version, p_command, p_updates)` erwartet die UUID der Auth-Identität, eine stabile Geräte-UUID, die bekannte Revision und zwei JSONB-Argumente. Die Sitzung muss gültig und die Identität eindeutig sein.
- Zum Lesen beide JSONB-Argumente auf SQL-NULL setzen. Bei neuer Revision liefert `rows` den vollständigen Bestand. Bei einer unsicheren Übertragung denselben Auftrag mit unveränderter Sequenz und leeren Updates (SQL-NULL) auf eine vorhandene Quittung prüfen. Erst nach `ack` aus der Warteschlange entfernen. Bei abweichender Revision den neuen Bestand vor dem Schreiben berücksichtigen. Ein vollständiges Beispiel steht in der SQL-Probe.
- Fotos vor dem Abgleich als JPEG bis 10 MiB in den privaten Bucket `yummy-photos` unter `<Identitäts-UUID>/pack-<UUID>.jpg` laden. In `ownPhoto` steht nur der Dateiname. Das Aufräumen verwaister Fotos ist offen.

### Anmeldung und Abnahme

Für den nativen Test `EXPO_PUBLIC_SUPABASE_PROJECT` und `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `mobile-prototype/.env.local` setzen. Beide Werte bei der Metro-Cache-Version berücksichtigen. Nur das Refresh-Token in SecureStore speichern. Die Webdemo bleibt simuliert.

Google, GitHub und Apple mit der Rückkehradresse `app.yummyrater.prototype://auth/callback` prüfen. Für die E-Mail-Anmeldung klären, ob die Vorlage einen Zahlencode oder einen Anmeldelink verschickt. Anschließend Kontowechsel, Sitzungsverlängerung, Offline-Wiederanlauf, Konflikte und private Fotos mit zwei Testkonten auf iOS und Android prüfen.
