# Supabase-Testprojekt für Yummy Rater 0.6.1

Ziel ist ein kontrollierter Versuch mit zwei Telefonen für dasselbe Konto und einem zweiten, unabhängigen Testkonto. Nur erfundene Produkte, Notizen und Testbilder verwenden. Vorher [Kosten, E-Mail-Versand und Zugänge](../docs/KOSTEN.md) prüfen. Die lokale Demo und die PostgreSQL-Tests benötigen kein Supabase-Projekt.

## Einrichtung im isolierten Projekt

1. Ein leeres Supabase-Free-Projekt in einer EU-Region anlegen. Projektkennung und **Publishable key** in den Projekteinstellungen ermitteln. Die Daten-API für das Schema `public` aktivieren. `yummy_private` bleibt außerhalb der exponierten Schemas.
2. Im SQL-Editor dieses Testprojekts die [Migration](migrations/20261227000100_yummy_sync.sql) einmal vollständig ausführen. Sie benötigt die Supabase-Schemas `auth` und `storage`. Bei einem Namenskonflikt bricht die Transaktion ab. Keine bestehenden Tabellen oder Buckets löschen. Prüfen, dass der Bucket `yummy-photos` privat ist und keine anderen Richtlinien Fremdzugriff auf Storage erlauben.
3. Unter Authentication die App-Rücksprungadresse `app.yummyrater.prototype://auth/callback` exakt in die Redirect-Liste aufnehmen. Für OAuth die von Supabase angezeigte HTTPS-Callback-URL in der jeweiligen Anbieteranwendung registrieren. Die App-Rücksprungadresse und der HTTPS-Callback haben unterschiedliche Aufgaben.
4. Zum Einstieg E-Mail aktivieren und im Anmeldetemplate den Zahlencode `{{ .Token }}` eintragen. 6 bis 10 Ziffern konfigurieren. Der Supabase-Standardversand ist auf Projektteam-Adressen beschränkt. Keine Testperson allein für den Versand zur Projektverwaltung einladen. Für weitere Empfänger einen geprüften SMTP-Dienst einrichten.
5. Die gewünschten OAuth-Anbieter separat aktivieren. Für Google eine OAuth-Webanwendung, für GitHub eine OAuth-App und für Apple eine Services-ID mit zugehöriger App-ID und konfigurierter Webanmeldung verwenden. Anbieter-Geheimnisse ausschließlich beim Anbieter und im Supabase-Dashboard hinterlegen. Für Apple die Gültigkeit des Client Secret überwachen. Die Bereitstellung der Apple-Entwicklerzugänge kann kostenpflichtig sein.

Für die erste Anmeldung genügt E-Mail. Die App zeigt alle vier Wege. Ein noch inaktiver Anbieter kann keine Sitzung eröffnen. Für jeden Anbieter eine eigene kontrollierte Identität verwenden. Bei automatisch verknüpften Identitäten verweigern Client und Datenbank den Zugriff. Keine Konten aus der alten Web-App übernehmen.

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

## Betriebsgrenzen des Versuchs

Die App startet den Abgleich beim Öffnen des Regals, nach Änderungen, bei Rückkehr in den Vordergrund und nach Wiederverbindung. Bei unverändertem Stand ohne Aufträge genügt eine kurze Antwort. Bei Schreibvorgängen wird der eigene Bestand vollständig gelesen. Der Client berechnet die Feldentscheidungen und die Datenbank prüft Identität, Sitzung, Revision, Reihenfolge, Löschmarkierungen, Feldwerte, Medienzuordnung und eindeutige Barcodes. Ein veralteter Schreibversuch erfordert einen neuen Vergleich. Die letzte Quittung je Gerät enthält einen Fingerabdruck des Auftrags. Die App bestätigt jeden Auftrag lokal, bevor sie den nächsten sendet.

Neue Fotos werden als private JPEG-Dateien bis 10 MiB vor dem zugehörigen Eintrag hochgeladen. Die App wiederholt abgebrochene Übertragungen als ganze Datei. Ein zu großes oder fehlendes Bild hält die Warteschlange an. Ersetzte und verwaiste Dateien bleiben im privaten Test-Bucket. Vor dem Pilotbetrieb sind Größenbehandlung, Bereinigung über die Storage-API und Löschfristen zu klären. Nach dem Test die synthetischen Objekte über die Storage-Verwaltung bereinigen. Eine Löschung von Metadaten per SQL entfernt keine Objekte aus dem Speicher.

Der Versuch umfasst eigene Einträge. Freigaben an Kontakte, der produktive Umzug und Kontolöschung folgen separat. Die [lokalen Tests](../mobile-prototype/test/postgres.test.mjs) führen die Migration in PGlite aus. Sie simulieren die verwalteten Auth- und Storage-Tabellen, die Sitzungsinformationen und den Netzwerktransport. Ein Live-Test bleibt erforderlich.
