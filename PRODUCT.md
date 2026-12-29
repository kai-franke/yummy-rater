# Yummy Rater 2.0

**Hatte ich das schon? Hat es mir geschmeckt? Würde ich es wieder kaufen?**

Eine Person steht vor dem Regal, scannt eine Packung und sieht ihr letztes Urteil. Ohne Empfang funktioniert das mit den bereits synchronisierten Daten. Fehlt die Packung, findet sie das Produkt über die Suche. Zu Hause genügt nach dem Scan je ein Tippen für Sterne, Wiederkauf und Speichern.

## Der entscheidende Unterschied

| Was die App weiß | Was sie sagen darf |
| --- | --- |
| Eigene Bewertung vorhanden | „Du hast 4 von 5 Sternen vergeben und würdest es nicht wieder kaufen.“ |
| Eigener Eintrag ohne Sterne | „Möchte ich probieren“ oder „Noch nicht bewertet“ |
| Nur ein Kontakt hat geteilt | „Keine eigene Bewertung.“ Darunter steht das Urteil mit dem Namen des Kontakts. |
| Kein lokaler Treffer, offline | „Auf diesem Gerät noch nicht gefunden.“ Manuelle Erfassung anbieten. |

Die Beispiele zeigen mögliche Zustände. Ein fehlender Eintrag belegt weder einen Erstkauf noch eine erste Verkostung. Die Sterne einer anderen Person ersetzen nie die eigene Einschätzung.

## Was beschlossen ist

- Native App für iOS und Android mit React Native und Expo. Deutsch und Englisch ab der ersten Version.
- Zuerst Familie und Freunde. Eine spätere öffentliche Veröffentlichung bleibt möglich. Jede Person meldet sich vor der ersten Nutzung mit einem eigenen Konto an.
- Vier dauerhafte Zugänge über Google, Apple, GitHub und passwortlose E-Mail. Nach erfolgreicher Einrichtung bleibt die Sammlung offline nutzbar.
- Die persönliche Sammlung öffnet sich als **Regal (Design B)** mit großen Produktbildern, Suche und direkt erreichbarem Scanner. Jede Person bestimmt pro Kontakt, welche Bewertungen und Zusatzinhalte sichtbar sind.
- Neuaufbau unter Erhalt der fachlichen Regeln und des Bildmaterials. Alle bestehenden Konten samt Daten und eigenen Bildern sollen mit umziehen.
- Zu Beginn möglichst kostenlose oder sehr günstige Technik einsetzen. Wiederkehrende Gebühren, Geräteverteilung und Datenübernahme getrennt bewerten.

## Wie wir den Nutzen prüfen

Im Pilotbetrieb dieselbe Packung zweimal einsetzen. Zu Hause bewerten, die App beenden und am Regal im Flugmodus erneut öffnen. Die Person muss ihr eigenes Urteil ohne weiteren Dialog nach dem Scan erkennen. Dann dieselbe Aufgabe mit einer ausschließlich von einem Kontakt bewerteten Packung wiederholen. Wer das fremde Urteil für das eigene hält, zeigt uns ein Problem im Entwurf.

## Wegweiser

| Frage | Dokument |
| --- | --- |
| Was bedeuten die Begriffe? | [Glossar](GLOSSARY.md) |
| Welche Entscheidungen gelten? | [Anforderungen Q1–Q46](docs/REQUIREMENTS.md) |
| Wann ist Version 1 bereit? | [Umfang und Abnahme](docs/MVP.md) |
| Was sieht man auf dem Telefon? | [Mobiler Designentwurf](docs/DESIGN.md) |
| Wie teste ich das Regal und den Scanner? | [Interaktiver Expo-Prototyp](mobile-prototype/README.md) |
| Wie teste ich die App ohne Netz? | [Gerätetest](docs/GERAETETEST.md) und [drei Barcodes zum Scannen](docs/Scantest.pdf) |
| Wie günstig kann der Pilotbetrieb starten? | [Vier Backends, Beispielrechnung und Store-Gebühren](docs/KOSTEN.md) |
| Wie funktioniert die App ohne Netz? | [Architekturvorschlag](docs/ARCHITECTURE.md) |
| Wem gehören welche Daten? | [Datenmodell](docs/DATA-MODEL.md) |
| Wie bleiben alle bisherigen Daten erhalten? | [Migrationsplan](docs/MIGRATION.md) |
| Was bauen und prüfen wir zuerst? | [Umsetzungsplan](docs/ROADMAP.md) |
| Was fehlt zum Pilotbetrieb? | [Release-Checkliste und Prüfprotokoll](docs/PILOT.md) |
| Was müssen künftige Codex-Sitzungen wissen? | [Arbeitsanleitung](AGENTS.md) |

## Nächste Erweiterungen

[Galerie, Bildbearbeitung und mehrere Anmeldewege](docs/GALERIE-UND-ZUGAENGE.md) sind für die weitere Entwicklung geplant. Die [Produktentscheidungen Q47–Q54](docs/REQUIREMENTS.md) sind bestätigt.

## Stand 0.8.0

Die native Testversion startet im Regal. Sie trennt persönliche Einträge und empfangene Bewertungen, synchronisiert eigene Änderungen und Fotos und bietet über das Zahnrad Kontakte, Freigaben, ZIP-Export und Kontolöschung. Der [Android-Teststand](docs/GERAETETEST.md) nutzt Supabase-Staging. Die HTML-Demo verwendet feste Testkonten. Einzelne Auth-, Storage- und Freigabeabläufe wurden mit synthetischen Konten am echten Backend geprüft. Für die [Pilotfreigabe](docs/PILOT.md) fehlen unter anderem die Tests auf beiden Plattformen, Apple, der Mailversand außerhalb des Projektteams und eine autorisierte Bestandsaufnahme. Die bisherige Web-App bleibt unverändert.
