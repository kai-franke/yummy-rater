# Was kostet der Einstieg?

[Produkt](../PRODUCT.md) · [Architektur](ARCHITECTURE.md) · [Prototyp](../mobile-prototype/README.md)

**Ich empfehle, lokal zu entwickeln und für die Familie zunächst ein einziges Projekt bei Supabase Free zu erproben.** Das Ziel sind **0 USD monatliche Plattformkosten** innerhalb der Freigrenzen. Kein Dienst wurde gebucht. Preise sind Richtwerte in USD vor Steuern und lokalen Abweichungen. Die tatsächliche Größe des Altbestands, bereits bezahlte Dienste und das erwartete Wachstum sind unbekannt.

## Prüfung für Build 10 am 29.12.2026

[Supabase](https://supabase.com/pricing) führt für Free 500 MB Datenbank, 1 GB Dateien, 5 GB regulären und 5 GB zwischengespeicherten Datenausgang sowie 50.000 monatlich aktive Nutzer. Momentaufnahme des isolierten Projekts nach den synthetischen Proben in eu-west-1: rund 12,24 MB PostgreSQL einschließlich Systemdaten und 0 gemeldete Bildbytes im privaten Bucket. Das sagt nichts über den produktiven Bestand aus. Die Plattform zeigt den tatsächlichen Verbrauch einschließlich ausgehender Übertragung und Edge-Aufrufe. Kein Upgrade veranlasst.

Der Testclient speichert das aufgenommene JPEG und lädt freigegebene Fotos über die Edge Function. Für 360 Bilder reichen schon durchschnittlich rund 1,94 MB, um 70 % von 1 GB zu belegen. Bei 3 MB je Bild und drei erstmaligen Empfängerabrufen kommen allein 3,24 GB übertragene Bilder zusammen, vor zusätzlichem Datenverkehr zur Funktion und Protokollaufwand. Vor dem Familienpilot die echte mittlere Größe, Mehrfachabrufe, 48-Stunden-Bereinigung, Datenbankantworten mit eingebetteten Produktvorschauen und die monatlichen Messwerte prüfen. Die unten genannte 60-kB-Vorschau ist eine Planungsannahme. Noch keine optimierten Kopien der eigenen JPEGs.

[Apple](https://developer.apple.com/programs/enroll/) nennt regulär 99 USD pro Mitgliedsjahr und [Google Play](https://support.google.com/googleplay/android-developer/answer/6112435?hl=en) 25 USD einmalige Registrierung. Die direkte APK-Verteilung beansprucht keinen Store. Für den Versand an Angehörige einen eigenen Maildienst mit seinen Kosten und Grenzen einplanen.

## In welcher Phase fällt Geld an?

| Phase | Zusätzliche Kosten | Konsequenz für Yummy Rater |
| --- | --- | --- |
| Bedienung und Technik lokal testen | 0 USD an Cloud-Diensten | Expo, lokaler Speicher, Testprodukte und Browseransicht funktionieren ohne bezahlten Server. Bestehende Geräte und Rechner vorausgesetzt. |
| Kleiner privater Backend-Test | Ziel 0 USD/Monat | Ein Free-Projekt, private Bilder, eigener SMTP-Versand, eigenes getestetes Backup. Für den Versand ggf. Kosten für Absenderdomain und Maildienst. |
| Android direkt testen | 0 USD Store-Gebühr für lokale Entwicklung | APK direkt auf eigenen Testgeräten prüfen. Vor Weitergabe außerhalb des Stores geltende lokale Android-Verifizierungsregeln prüfen. |
| iOS an den Familienkreis per TestFlight verteilen | Regulär 99 USD/Jahr für das Apple Developer Program | Die Gebühr kann bereits vor einem öffentlichen Start fällig sein. Für den ersten UI-Test reichen die Webansicht und ggf. ein kompatibles Expo Go. |
| Google Play verwenden | Regulär 25 USD einmalig | Nur bei neuem Play-Entwicklerkonto. Bei beiden Stores zusammen etwa 124 USD im ersten Jahr, danach 99 USD/Jahr zuzüglich laufender Dienste. |
| Regelmäßiger Betrieb | Bei Bedarf Supabase Pro ab 25 USD/Monat | Ein kleines Projekt ist über Compute-Guthaben abdeckbar. Weitere Projekte und Mehrverbrauch können extra kosten. Vorher kein automatisches Upgrade. |

Apple als echter Anmeldeanbieter braucht ebenfalls passende Apple-Entwicklerzugänge und Konfiguration. Deshalb ist ein echter Vier-Anbieter-Pilotbetrieb budgetär von der lokalen App-Demo zu trennen. Kostenlose EAS-Builds sind begrenzt und haben niedrigere Priorität. Lokal kompilieren, soweit passende Rechner vorhanden sind. Für lokale iOS-Builds wird macOS mit Xcode benötigt.

## Vier Wege unter denselben Bedingungen

Alle Varianten müssen A10 mit Feldkonflikten und A8 mit Widerruf bestehen. Die App sucht und scannt lokal. Die Kosten pro Scan sollen dadurch auch bei wachsender Sammlung nahe null bleiben.

| Backend | Freier Einstieg und Preisrisiko | Offline, Zugriff und Datenschutz | Entwicklung und späterer Wechsel |
| --- | --- | --- | --- |
| **Supabase Free** | 500 MB Datenbank je Projekt, 1 GB Objektspeicher, 5 GB Datenausgang und 50.000 monatlich aktive Nutzer im freien Kontingent. Pausierung bei geringer Aktivität über sieben Tage möglich. | SQLite und eigener Abgleich. Postgres-Rechte pro Zeile, getrennte Auslieferung privater Felder, private Bildablage. EU-Region und Auftragsverarbeitung vor echten Daten prüfen. | Wenige Dienste. Abgleich per Datenbankfunktion. PostgreSQL-Daten gut übertragbar, Auth und Speicher erfordern beim Wechsel eigene Schritte. |
| **Firebase / Firestore** | Spark bietet kostenlose Datenbankkontingente. Cloud Storage für Firebase und produktive Cloud Functions mit Blaze und aktivierter Abrechnung planen. Auch bei einer Rechnung von 0 USD besteht Kostenrisiko durch Aufrufe, Bilder und erneute Abos. | Nativer Cache und Live-Abos helfen bei der Anzeige. Die geforderte Konfliktentscheidung und der Widerruf aller lokalen Kopien erfordern eigene Regeln. Datenstandort je Dienst prüfen. | Schnelle Live-Ansichten, aber zusätzlicher Aufwand für private Teilansichten, Regeln und Tests. Native Firebase-Module brauchen einen Development Build. Wechsel des Dokumentmodells aufwendig. |
| **TypeScript und PostgreSQL in Eigenregie** | Beispiel Neon Free mit 100 CU-Stunden und 1 GB Postgres je Projekt, Cloudflare Workers Free mit 100.000 Anfragen/Tag und 10 ms CPU je Aufruf. Objektspeicher, Auth und Mail separat prüfen. | Volle Kontrolle über ein Änderungsprotokoll. Mehr Anbieter und eigene Verantwortung für Zugriff, Sicherungen und Löschung. | Gute Portabilität. Laufzeitgrenzen, eigener Servercode und Pflege von Schnittstellen kosten Zeit. Zweite Wahl, falls der Abgleich auf Supabase zu stark an Plattformfunktionen gebunden wäre. |
| **MongoDB Atlas Free weiterverwenden** | 0,5 GB Datenbank, nach 30 Tagen ohne Verbindung kann der Cluster pausieren. Bildhosting, Auth und Serverbetrieb zusätzlich kalkulieren. | SQLite und eigener Abgleich. Im vorhandenen Modell liegen alle Produkte im Nutzerobjekt. Für gerichtete Freigaben und konfliktfreie Einzeländerungen ist ein Umbau nötig. | Vertrautes Datenformat erleichtert den Import. Der Aufwand für neue Kontozuordnung, Offline-Logik und Rechte bleibt. Kein verlässlicher Kostenvorteil. |

## Beispielrechnung mit veränderbaren Annahmen

Angenommen, 12 Personen besitzen je 150 Einträge, 20 % davon mit eigenem Foto. Wir nehmen 2 kB je Eintrag, 450 kB je neuem Foto und 60 kB je Vorschau an. Alle Größen sind dezimal. Das sind Testannahmen, keine Messwerte des Bestands.

| Verbrauch | Rechnung | Ergebnis |
| --- | --- | --- |
| Reine Eintragsdaten | 12 × 150 × 2 kB | 3,6 MB vor Indizes, Auth, Freigaben und Abgleichdaten |
| Eigene Bilder inklusive Vorschau | 360 × 510 kB | 183,6 MB |
| Voller personenbezogener Abgleich ohne Fotos | 150 eigene und 300 geteilte Einträge × 2 kB | 900 kB je geändertem Stand |
| Monatliche Übertragung bei drei geänderten Ständen je Tag | 12 × 30 × 3 × 900 kB | 972 MB plus Protokoll und Medien |
| Erstes Laden der Vorschaubilder für drei Geräte je Foto | 360 × 3 × 60 kB | 64,8 MB |

**Der erste Engpass dürften Fotos sein.** Dieselben 360 Bilder mit je 3 MB Originalgröße belegen schon 1.080 MB ohne Vorschauen. Originale des Altbestands vollständig erhalten. Vor dem Umzug Anzahl, Bytes, Eigentum und Zugriffsschutz bei Cloudinary prüfen. Bei Platzmangel private Weiternutzung des vorhandenen Speichers gegen ein Upgrade rechnen. Neue Vorschauen auf dem Gerät erzeugen, da die Supabase-Bildtransformation im freien Tarif fehlt. Der Beispielwert für neue Bilder ist kein Auftrag, Originale zu vernichten.

## Regeln für den kostengünstigen Start

1. **Nur lokale Testdaten bis zum Nachweis des Zugriffs.** Supabase Auth kann Identitäten mit gleicher E-Mail automatisch verknüpfen. Ein importiertes Konto niemals allein aufgrund dieser Verknüpfung oder einer passenden Mailadresse zuweisen. Anbieter und belegte Altidentität separat prüfen. Können zwei getrennte alte Konten nicht sicher getrennt bleiben, Auth-Entwurf vor dem Import ändern.
2. **E-Mail vor Einladungen testen.** Der Standardversand von Supabase erreicht nur Adressen im Projektteam. Eigenen SMTP-Anbieter mit verifiziertem Absender oder Send-Email-Hook verwenden. Für den Pilotbetrieb einen vorhandenen Maildienst oder ein passendes Gratis-Kontingent prüfen. Kein administrativer Projektzugriff für App-Nutzer.
3. **Keine dauernde Abfrage.** Abgleich beim Start, bei Rückkehr, nach gebündelten Änderungen oder erneuter Verbindung. Bei unverändertem Stand nur eine kurze Antwort. Bilder getrennt und nur bei Änderung laden. Keine kostenpflichtige Synchronisationsplattform einplanen.
4. **Kosten beobachten.** Monatlich Datenbank, Bilder, Datenausgang, Mails und Build-Kontingente vergleichen. Ab 70 % eines Limits als interne Warnschwelle Ursachen prüfen. Das ist keine Abrechnungssperre. Keine automatische Tarifumstellung. Bei wiederholter Vollübertragung rechtzeitig auf Änderungen seit dem letzten Stand umstellen.
5. **Vor echten Daten** geschützte getrennte Sicherung von Datenbank und Medien inklusive Rücksicherung, Region, Löschfristen, Auftragsverarbeitung und Ausfallfolgen prüfen. Kostenlose Supabase-Projekte bieten keinen herunterladbaren verwalteten Backup-Stand. Bei verbindlicher Verfügbarkeit, dauerhaftem Mehrbedarf oder untragbarem Sicherungsaufwand neu entscheiden.
6. **Open Food Facts** nur bei Bedarf nach Kennung anfragen, mit identifizierbarem User-Agent, Quellenhinweis, Rate-Limits und Lizenzprüfung für ODbL sowie CC BY-SA für Produktbilder. Keine persönlichen Urteile, Kontakte oder Notizen übertragen.

## Quellen und Grenzen

Beim ersten Vergleich waren die direkten Tarifseiten im Cloud-Netz gesperrt. Folgende Angaben wurden mit öffentlich lesbaren Dokumentationsquellen der Anbieter abgeglichen. Die Seiten können sich ändern.

- Supabase · [Freigrenzen](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/platform/billing-on-supabase.mdx), [Pro und Compute](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/platform/your-monthly-invoice.mdx), [Pause und Sicherungen](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/deployment/going-into-prod.mdx), [SMTP](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/auth/auth-smtp.mdx), [Verknüpfung von Identitäten](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/auth/auth-identity-linking.mdx)
- [Neon](https://github.com/neondatabase/website/blob/main/content/docs/introduction/plans.md), [Workers](https://github.com/cloudflare/cloudflare-docs/blob/production/src/content/docs/workers/platform/pricing.mdx), [Atlas](https://github.com/mongodb/docs/blob/main/content/atlas/source/reference/free-shared-limitations.txt)
- Expo · [Builds und Gebühren](https://github.com/expo/expo/blob/main/docs/pages/build/setup.mdx), [Kontingente](https://github.com/expo/expo/blob/main/docs/pages/billing/plans.mdx), [interne Verteilung](https://github.com/expo/expo/blob/main/docs/pages/build/internal-distribution.mdx), [Firebase mit Expo](https://github.com/expo/expo/blob/main/docs/pages/guides/using-firebase.mdx)
- [Open Food Facts](https://github.com/openfoodfacts/openfoodfacts-server/blob/main/docs/api/index.md)

Direkte Prüfung vor Buchung empfohlen, insbesondere für die hier nicht live bestätigten [Firebase-Tarife](https://firebase.google.com/pricing) und [Storage-Voraussetzungen](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024), [Apple](https://developer.apple.com/support/compare-memberships/) und [Google Play](https://support.google.com/googleplay/android-developer/answer/6112435).
