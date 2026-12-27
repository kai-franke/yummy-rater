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
| Was müssen künftige Codex-Sitzungen wissen? | [Arbeitsanleitung](AGENTS.md) |

## Planungsstand

Der Expo-Prototyp 0.5.0 bietet [vier getrennte Testkonten](mobile-prototype/README.md) und einen konfigurierbaren nativen Zugang über Supabase Auth. Beim ersten Öffnen eines Kontos entscheidet die Person über den automatischen Produktabruf. Danach startet die App im Regal. Das Zahnrad öffnet die persönlichen Einstellungen. Auf Wunsch ergänzt Open Food Facts fehlende Produktangaben und Vorschaubilder beim Öffnen eines Barcodes und nach dem Offline-Speichern bei der Rückkehr ins Netz. Ohne Barcode genügt der Name, um ein Produkt vorzumerken, unbewertet abzulegen oder direkt zu bewerten. Das eigene Foto lässt sich im Flugmodus aufnehmen, ersetzen und entfernen. Es bleibt lokal und hat Vorrang vor Bildvorschlägen. Für den Versuch gibt es einen Scanner, manuelle Codeeingabe und auf dem Telefon eine SQLite-Datenbank mit Beispieldaten. Supabase Free bleibt ein Vorschlag für den Pilotbetrieb mit der Familie. Die [lokale Umzugsprobe](docs/MIGRATION.md#lokale-umzugsprobe-a13) mit synthetischen Konten ist bestanden. Tests auf echten Telefonen, Geräteabgleich, Live-Prüfung der vier Anmeldewege, Freigaben und die Übernahme des echten Bestands stehen aus. Die bisherige Web-App bleibt unverändert.
