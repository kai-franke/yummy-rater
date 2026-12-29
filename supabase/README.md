# Supabase auf Staging · 0.8.0

Die vier SQL-Dateien unter [migrations](migrations/) sind auf dem isolierten Supabase-Testprojekt bereits in dieser Reihenfolge angewandt. Die erste richtet den Geräteabgleich und den privaten Foto-Speicher ein. Die zweite korrigiert die mehrdeutige Spaltenreferenz bei der Prüfung des Foto-Eigentümers. Die dritte ergänzt Kontakte, die vierte Medienbereinigung und Kontolöschung. Vor weiteren Migrationen die Versionsliste abgleichen. [Aktueller HTTP-Test](#http-prüfung-mit-zwei-temporären-konten-am-29122026).

Die [lokale PostgreSQL-Probe](../sync-pilot/README.md) verwendet nachgestellte Identitäten. Ihr SQL gehört ausschließlich in die lokale Probe.

## Was bereits geprüft wurde

Die [SQL-Probe](checks/yummy_sync_smoke.sql) lief im Testprojekt mit synthetischen Konten und Sitzungen. Sie schreibt einen Eintrag, wiederholt denselben Auftrag und liest ihn auf einem zweiten simulierten Gerät. Sie prüft auch den verweigerten direkten Tabellenzugriff, die Kontentrennung und eine abgelaufene Sitzung. Auf dem leeren Testsystem gab es vor dem Rollback genau einen Eintrag und eine Quittung. Die Transaktion hinterließ keine Testdaten.

Die Probe benötigt Schreibrechte auf das Auth-Schema. Nur vollständig von `begin` bis `rollback` in einem isolierten Testprojekt ausführen. Anmeldungen samt Rückkehr in die App, Fotoübertragungen und der Abgleich auf zwei physischen Geräten sind für Build 10 noch offen.

Ziel ist ein kontrollierter Versuch mit zwei Telefonen für dasselbe Konto und einem zweiten, unabhängigen Testkonto. Nur erfundene Produkte, Notizen und Testbilder verwenden. Vorher [Kosten, E-Mail-Versand und Zugänge](../docs/KOSTEN.md) prüfen. Die lokale Demo und die PostgreSQL-Tests benötigen kein Supabase-Projekt.

## Weitere isolierte Testprojekte einrichten

1. Ein leeres Supabase-Free-Projekt in einer EU-Region anlegen. Projektkennung und **Publishable key** in den Projekteinstellungen ermitteln. Die Daten-API für das Schema `public` aktivieren. `yummy_private` bleibt außerhalb der exponierten Schemas.
2. Für ein neues Projekt zuerst [Geräteabgleich](migrations/20261227202134_yummy_sync.sql) und anschließend [Fotozuordnung](migrations/20261227202229_qualify_photo_owner.sql) anwenden. Danach die beiden weiteren SQL-Dateien für Kontakte und Kontolöschung in aufsteigender Reihenfolge ausführen und die Bildfunktion bereitstellen. Die Migrationen setzen die Supabase-Schemas `auth` und `storage` voraus. Keine bestehenden Tabellen oder Buckets löschen. Prüfen, dass der Bucket `yummy-photos` privat ist und keine anderen Richtlinien Fremdzugriff auf Storage erlauben.
3. Unter Authentication die App-Rücksprungadresse `app.yummyrater.prototype://auth/callback` exakt in die Redirect-Liste aufnehmen. Für OAuth die von Supabase angezeigte HTTPS-Callback-URL in der jeweiligen Anbieteranwendung registrieren. Die App-Rücksprungadresse und der HTTPS-Callback haben unterschiedliche Aufgaben.
4. Für den E-Mail-Test prüfen, ob die Vorlage einen Link oder einen Zahlencode versendet. Ab 0.6.2 kann die Standardvorlage mit Link verwendet werden. Für eine optionale Code-Vorlage `{{ .Token }}` eintragen. 6 bis 10 Ziffern konfigurieren. Der Supabase-Standardversand ist auf Projektteam-Adressen beschränkt. Keine Testperson allein für den Versand zur Projektverwaltung einladen. Für weitere Empfänger einen geprüften SMTP-Dienst einrichten.
5. Die gewünschten OAuth-Anbieter separat aktivieren. Für Google eine OAuth-Webanwendung, für GitHub eine OAuth-App und für Apple eine Services-ID mit zugehöriger App-ID und konfigurierter Webanmeldung verwenden. Anbieter-Geheimnisse ausschließlich beim Anbieter und im Supabase-Dashboard hinterlegen. Für Apple die Gültigkeit des Client Secret überwachen. Die Bereitstellung der Apple-Entwicklerzugänge kann kostenpflichtig sein.

Die App zeigt alle vier Wege. Ein noch inaktiver Anbieter kann keine Sitzung eröffnen. Für jeden Anbieter eine eigene kontrollierte Identität verwenden. Bei automatisch verknüpften Identitäten verweigern Client und Datenbank den Zugriff. Keine Konten aus der alten Web-App übernehmen.

## E-Mail auf Staging testen

Mit Version 0.6.2 oder neuer auf dem Telefon „Mit E-Mail anmelden“ wählen und eine neue E-Mail anfordern. Für die E-Mail-Anmeldung eine eigene Testadresse verwenden. Die App im Hintergrund lassen und in der neuesten Nachricht den Link einmal auf demselben Gerät öffnen. Bei einer Vorlage mit Zahlencode diesen in der App eingeben. Alte Links aus 0.6.1 führen zur früheren Standardadresse und lassen sich nicht übernehmen.

Beim Erstzugang und nach Abmeldung die Rückkehr ins eigene Regal prüfen. Auch mit geschlossener App testen. Ein abgelaufener Link oder eine mit „Zurück“ abgebrochene Anmeldung darf keinen Zugang öffnen. Keine Links, Codes oder Tokens in Fehlerberichte kopieren.

## Google und GitHub auf Staging testen

Im Verzeichnis `mobile-prototype/` mit Node.js 24.22 und der unten beschriebenen Konfiguration `npm run check:oauth` starten. Diese ausdrückliche Live-Prüfung ruft die Auth-Einstellungen ab und verwendet den PKCE-Anmeldeweg des Clients. Für beide Anbieter prüft sie Weiterleitungsziel, HTTPS-Callback und die Rückleitung zur App bei einem simulierten Abbruch. Sie öffnet kein Anbieterfenster und legt keine Nutzer an. Ein erfolgreicher Codeaustausch und das Öffnen des Regals müssen auf einem Gerät geprüft werden.

Beide Weiterleitungen wurden auf Staging geprüft. Für den Kontowechsel **unterschiedliche bestätigte E-Mail-Adressen** verwenden. Bei gleicher Adresse kann Supabase die Identitäten verknüpfen und damit beide Zugänge im Prototyp sperren.

1. Im nativen Build auf den Hinweis zum Testprojekt achten. Mit Google anmelden und im Systembrowser die Freigabe bestätigen. Nach der Rückkehr in die App „Ohne Abruf nutzen“ wählen. „Synchronisiert“ abwarten und einen erfundenen Eintrag speichern.
2. Abmelden. Die GitHub-Anmeldung einmal im Browser abbrechen. Die Sammlung muss geschlossen bleiben. Erneut anmelden und bestätigen. Das Google-Regal darf nicht erscheinen.
3. Zurück zu Google wechseln. Den eigenen Eintrag prüfen und die App im Flugmodus erneut öffnen. Keine Sitzungstokens oder vollständigen Rücksprung-URLs protokollieren.

## Native Test-App bauen

In `mobile-prototype/.env.local` die folgenden beiden Platzhalter ersetzen. Die Datei ist vom Versionsverlauf ausgenommen. Beide Werte sind im nativen Build lesbar. Keine privaten Schlüssel, Datenbankpasswörter oder `service_role`-Schlüssel eintragen.

```dotenv
EXPO_PUBLIC_SUPABASE_PROJECT=<20-stellige Projektkennung>
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<öffentlicher sb_publishable_ Schlüssel>
```

In `mobile-prototype/` mit Node.js 24 `npm ci` ausführen und die App über `npx expo run:android` oder unter macOS mit Xcode über `npx expo run:ios` bauen. Nach einer Konfigurationsänderung Metro neu starten und das Bundle neu laden. Die eigene native App registriert das Rücksprungschema. Der HTML-Export bleibt im Testkontenmodus. Ohne beide Variablen startet auch die native Demo. Bei unvollständiger Konfiguration bleibt die Anmeldung gesperrt.

## Auf zwei Telefonen prüfen

- **Anmeldung und Neustart.** Auf beiden Geräten mit derselben Methode und demselben Testkonto anmelden. Für den ersten Versuch „Ohne Abruf nutzen“ wählen. Im Regal auf „Synchronisiert“ warten. Einen Eintrag mit Testfoto auf Gerät A speichern und ins Regal zurückkehren. Auf B die App wieder in den Vordergrund holen. Produkt, Urteil, Notiz und Bild prüfen. B offline beenden und öffnen.
- **Abgleich.** B im Flugmodus lassen. Auf A die Notiz und auf B die Sterne ändern. B wieder verbinden und beide Regale erneut öffnen. Die Änderungen müssen zusammen erscheinen. Mit unterschiedlichen Sternen wiederholen, pro Feld entscheiden und erneut abgleichen. Auch das Verbinden zweier Packungen und die Offline-Löschung mit veralteter Bearbeitung aus dem [Gerätetest](../docs/GERAETETEST.md#version-060-prüfen) wiederholen.
- **Abbruch.** Während einer Bildübertragung die Verbindung trennen. Die lokale Änderung muss weiter lesbar sein. Nach der Wiederverbindung dürfen je Foto und Eintrag keine Dubletten entstehen. Bei einem Fehler im Regal „Abgleich wiederholen“ wählen.
- **Entzug und Kontowechsel.** Eine Testsitzung serverseitig widerrufen. Den nächsten Abgleich und die erneute Anmeldung prüfen. Offene Vorgänge müssen erhalten bleiben. Abmelden und mit dem zweiten Testkonto starten. Weder Einträge noch Fotos oder Aufträge des ersten Kontos dürfen erscheinen. Danach das erste Konto wieder öffnen.
- Auf iOS und Android in beiden Sprachen wiederholen. Keine Tokens, Mailadressen, Notiztexte oder Bilder in Prüfprotokolle aufnehmen.

## Betriebsgrenzen

Beim Öffnen des Regals, nach Änderungen, bei Rückkehr in den Vordergrund und nach Wiederverbindung gleicht die App das Konto ab. Bei unverändertem Stand ohne Aufträge genügt eine kurze Antwort. Bei Schreibvorgängen wird der eigene Bestand vollständig gelesen. Der Client berechnet die Feldentscheidungen und die Datenbank prüft Identität, Sitzung, Revision, Reihenfolge, Löschmarkierungen, Feldwerte, Medienzuordnung und eindeutige Barcodes. Die letzte Quittung je Gerät enthält einen Fingerabdruck des Auftrags. Die App bestätigt jeden Auftrag lokal, bevor sie den nächsten sendet.

Neue Aufnahmen bis 10 MiB werden privat übertragen. Die App kann abgebrochene Übertragungen als ganze Datei wiederholen. Fehlende Originale eines offenen Auftrags oder übergroße Fotos aus Vorgängerversionen können die Warteschlange blockieren. Bereinigung und Löschquittungen sind unten beschrieben. Die [lokalen Tests](../mobile-prototype/test/postgres.test.mjs) verwenden PGlite mit nachgestellten Auth- und Storage-Schemas.

## Schnittstelle für den Abgleich

- `public.yummy_sync(p_identity, p_device, p_version, p_command, p_updates)` erwartet die UUID der Auth-Identität, eine stabile Geräte-UUID, die bekannte Revision und zwei JSONB-Argumente. Die Sitzung muss gültig und die Identität eindeutig sein.
- Zum Lesen beide JSONB-Argumente auf SQL-NULL setzen. Bei neuer Revision liefert `rows` den vollständigen Bestand. Bei einer unsicheren Übertragung denselben Auftrag mit unveränderter Sequenz und leeren Updates (SQL-NULL) auf eine vorhandene Quittung prüfen. Erst nach `ack` aus der Warteschlange entfernen. Bei abweichender Revision den neuen Bestand vor dem Schreiben berücksichtigen. Ein vollständiges Beispiel steht in der SQL-Probe.
- Fotos vor dem Abgleich als JPEG bis 10 MiB in den privaten Bucket `yummy-photos` unter `<Identitäts-UUID>/pack-<UUID>.jpg` laden. In `ownPhoto` steht nur der Dateiname.

## Kontakte

Nach den beiden Basismigrationen die [Kontaktmigration](migrations/20261229131340_yummy_contacts.sql) einmal anwenden. Auf Staging bereits erfolgt. Die [Edge Function](functions/shared-photo/index.ts) `shared-photo` prüft das Bearer-Token über PostgREST und die aktive Sitzung über yummy_social. Der Gateway-Schalter verify_jwt ist für diese eigene Prüfung aus. Ohne explizit erlaubte Kombination aus Empfänger, Eigentümer und Dateiname wird kein Bild ausgeliefert. Der administrative Schlüssel bleibt in der Edge-Laufzeit. Es gibt keine öffentlichen Bildlinks. Die direkte Storage-Richtlinie bleibt auf den Eigentümer beschränkt.

Pro Person gilt der letzte erzeugte Einladungslink einmalig für 24 Stunden. Nur der Fingerabdruck wird gespeichert. Neue Kontakte starten ohne Freigaben. Die vollständige Sicht trägt einen Fingerabdruck für kurze unveränderte Antworten. Schreibzugriffe vergleichen Kontaktstand und Regalrevision. Löschung, Entwertung oder Zusammenführung entfernen Einzelrechte. Im Modus Alle bleibt das neue Urteil sichtbar. Die [SQL-Probe](checks/contacts_smoke.sql) endet mit Rollback.

## Medien und Kontolöschung

Die [vierte Migration](migrations/20261229140358_yummy_account_lifecycle.sql) ist auf Staging angewandt. Die [synthetische SQL-Probe](checks/lifecycle_smoke.sql) läuft in einer Transaktion mit Rollback. Bei einer Löschung entfallen Profil und Kontakte sofort. Weitere Schreibzugriffe sind gesperrt. Die App löscht die Dateien in Gruppen von bis zu 100 über die Storage-API. Erst wenn keine Objekte mehr im eigenen Ordner liegen, löscht die Datenbank das eigene Auth-Konto mit seinen abhängigen Zeilen. Unterbrochene Löschungen im Bereich „Export und Kontolöschung“ fortsetzen. Die private Datenbank speichert nach Abschluss nur eine zufällige Quittung ohne Kontokennung. Geräte, die diese vor der Löschung schon bezogen haben, prüfen sie bei abgewiesener Sitzung. Ohne positiven Nachweis erfolgt keine lokale Löschung. Alte Installationen ohne Quittung, abgemeldete Geräte und externe Exporte müssen bei Bedarf manuell bereinigt werden.

Bei einem regulären Abgleich ohne ausstehende Änderungen entfernt die App bis zu 100 unreferenzierte Objekte, deren Upload mindestens 48 Stunden zurückliegt. Die Richtlinie prüft unter der Regalsperre nochmals die Zuordnung. Ohne weiteren Abgleich bleiben verwaiste Dateien bis zur nächsten Bereinigung erhalten. Keine direkte SQL-Löschung von Storage-Metadaten. Für Kontakte ändern sich die Rechte unabhängig vom Zeitpunkt der physischen Bereinigung.

## HTTP-Prüfung mit zwei temporären Konten am 29.12.2026

Auf Staging wurden zwei synthetische, nur für diesen Versuch eingerichtete E-Mail-Identitäten verwendet. Über die Auth-API wurde je eine Sitzung aufgebaut und mit dem App-Adapter erneuert. Nach Einladung und Annahme hat A einen bewerteten Eintrag samt Test-JPEG synchronisiert. Die private Datei war bytegleich. Die Freigabe an B erlaubte das Foto und schloss die Notiz aus. Über die Edge Function konnte B das identische JPEG abrufen. Nach Widerruf war die Sicht leer und der Bildabruf ergab HTTP 403. Beide Konten wurden über den Kontodienst einschließlich Storage und Quittung entfernt. Die Prüfung beider erzeugter IDs ergab null verbliebene Konten. Ohne Anmeldung antworteten Konto-RPC und Bildabruf mit 401 bzw. 403.

Diese Probe verwendet keinen Systembrowser und keine Mailzustellung. Bei der Prüfung fiel eine unnötige Token-Erneuerung nach verweigerter Bildfreigabe auf. Der Client behandelt diesen 403 nun direkt als Widerruf. Dafür gibt es einen Adaptertest. Der Supabase Advisor meldete keine Performance-Befunde, zehn erwartete Hinweise auf private, standardmäßig gesperrte RLS-Tabellen und eine Warnung zum deaktivierten Schutz vor geleakten Passwörtern. Die App hat keinen Passwortzugang. Vor der Freigabe Auth-Einstellungen einschließlich ungenutzter Zugangswege prüfen.

Die letzte Rechteprüfung auf Staging ergab für alle zehn privaten Tabellen aktives RLS und keine direkten SELECT-Rechte für anon oder authenticated. Die öffentlichen Funktionen laufen mit Aufruferrechten. Ohne Anmeldung ist ausschließlich die Ja/Nein-Abfrage einer zufälligen Löschquittung zulässig. Der private Bucket meldete nach der Probe null gespeicherte Bildbytes. Für jede neue Migration diese Prüfungen und die Advisor-Abfragen wiederholen.
