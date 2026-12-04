---
target: Gruppenübersicht, Listenübersicht und Listendetails
total_score: 28
max_score: 40
na_heuristics:
p0_count: 0
p1_count: 0
target_identity: "file:C:\\code\\projects\\DevKarriere\\Mod15\\kostenteiler\\src\\pages\\GroupOverview\\GroupOverview.tsx"
target_fingerprint: "sha256:fa89a83cb21505041d746ab200ca0efee8e5744c7ea190922caf81a6890aa7e2"
target_path: "C:\\code\\projects\\DevKarriere\\Mod15\\kostenteiler\\src\\pages\\GroupOverview\\GroupOverview.tsx"
timestamp: 2026-12-03T14-40-04Z
slug: src-pages-groupoverview-groupoverview-tsx
---

Method: dual-agent (A: 1e9f3292-959e-40af-ae64-6b6a1c62d5cd · B: b07e669b-821c-4081-a855-196290378433)

# Impeccable UI-Kritik: Gruppenübersicht, Listenübersicht und Listendetails

## Design Health Score

| #          | Heuristik                       |            Wert | Wichtigster Befund                                                                                 |
| ---------- | ------------------------------- | --------------: | -------------------------------------------------------------------------------------------------- |
| 1          | Sichtbarkeit des Systemstatus   |             3/4 | Lade-, Erfolgs- und Fehlerzustände vorhanden; Speichern der Gruppenreihenfolge ist wenig sichtbar. |
| 2          | Übereinstimmung mit realer Welt |             3/4 | Verständliches Deutsch; „Kassensturz“ ist für Neulinge erklärungsbedürftig.                        |
| 3          | Kontrolle und Freiheit          |             3/4 | Zurück, Abbrechen und Suche sind verfügbar; für abgeschlossene Änderungen fehlt Undo.              |
| 4          | Konsistenz und Standards        |             3/4 | Konsistentes Designsystem; die Detailansicht ist deutlich dichter als die anderen Ansichten.       |
| 5          | Fehlervermeidung                |             3/4 | Bestätigungen schützen wichtige Statusänderungen und Löschungen.                                   |
| 6          | Wiedererkennen statt Erinnern   |             3/4 | Status und Kerndaten stehen an den Listen; Aktivität und Salden fehlen in Gruppenkarten.           |
| 7          | Flexibilität und Effizienz      |             2/4 | Suche, Sortierung und Tastaturbedienung beim Sortieren; wenige effiziente Mehrfachaktionen.        |
| 8          | Ästhetik und Minimalismus       |             3/4 | Ruhige Hierarchie; Zeilenaktionen und Detailsteuerung konkurrieren teils um Aufmerksamkeit.        |
| 9          | Fehlererkennung und -behebung   |             3/4 | Wiederholen und verständliche Alerts sind vorhanden; keine Rücknahme abgeschlossener Aktionen.     |
| 10         | Hilfe und Dokumentation         |             2/4 | Inline-Hinweise vorhanden, aber keine leicht auffindbare Erklärung zu Abrechnungstermen.           |
| **Gesamt** |                                 | **28/40 — gut** | Solide Basis; Klarheit, Auffindbarkeit und mobile Bedienbarkeit gezielt verbessern.                |

## Design-Spezifität

**Manuelle Bewertung:** Die Interaktionen sind klar auf Kostenteiler zugeschnitten: Bons klappen zu Unterpositionen auf, Restbeträge sind sichtbar und die Abrechnung schließt den Ablauf ab. Die warme Neutralpalette, Türkis-Akzente und Karten sind konsistent mit `DESIGN.md`, aber als Finanz-Dashboard eher vertraut als unverwechselbar. Die größte verpasste Chance ist, bereits in der Gruppenübersicht zu zeigen, wo gerade Ausgaben oder offene Erstattungen Aufmerksamkeit brauchen.

**Deterministischer Scan:** Der CLI-Scan auf den drei Quellansichten lieferte `[]` (0 Befunde). Der gerenderte Listendetail-Scan meldete zwei Befunde:

- `low-contrast` — Kontrast `#69837f` auf Weiß mit 4,1:1. Für normalen Text liegt das unter WCAG AA (4,5:1); bei ausreichend großem Text könnte es ein Fehlalarm sein. Der Scan verortete dies bei Zeile 0 der gerenderten Seite.
- `nested-cards` — „Card inside card“, ebenfalls Zeile 0 der gerenderten Seite. Möglicher Fehlalarm, falls die verschachtelten Flächen visuell nicht als eigenständige Karten auftreten.

Ein temporärer DOM-Injection-Test war als Prüfmechanismus möglich; das war kein Befund einer DOM-Injection-Schwachstelle in der App. Der Overlay-Detektor lief jedoch nicht: `impeccable live` brach wegen fehlendem `PRODUCT.md` mit `context_missing` ab. Es gibt daher **kein sichtbares Overlay**. Die Live-Ansichten waren über eine bestehende Sitzung erreichbar; es wurden keine Zugangsdaten eingegeben.

## Gesamteindruck

Der Weg Gruppen → Listen → Details ist nachvollziehbar und die Abrechnung komplexer Bons wird schrittweise offengelegt. Statusanzeigen und Bestätigungen vermitteln Sicherheit. Am meisten fehlt eine schnelle Orientierung, wo Handlungsbedarf besteht; bei einer Suche ohne Treffer wirkt die Liste zudem wie verschwunden.

## Was funktioniert

- Bon-Summe, Unterpositionen, Zahler und Restbetrag stehen im fachlichen Kontext statt in einer undifferenzierten Tabelle.
- Abschluss und vollständige Bezahlung werden bestätigt; die Auswirkung auf offene Erstattungen wird benannt.
- Status, Archivhinweise, Mitgliederzahl und Lade-/Fehlerzustände unterstützen das schnelle Erfassen.

## Priorisierte Probleme

1. **[P2] Suche ohne Treffer sieht wie eine leere oder verlorene Liste aus.** Die Detailansicht entscheidet den Leerzustand anhand ungefilterter Positionen, rendert aber die gefilterten Ergebnisse. Bei einer Suchanfrage ohne Treffer bleibt der Listenbereich leer, während die Summe stehen bleibt. **Fix:** Einen eigenen „Keine Treffer“-Zustand mit Aktion „Suche löschen“ zeigen. **Vorschlag:** `/impeccable clarify`.
2. **[P2] Gruppenkarten zeigen keinen Ausgaben-Handlungsbedarf.** Sie zeigen Mitgliederzahl und Rollen-/Archivstatus, aber keine Aktivität, offenen Listen oder ausstehenden Beträge. Nutzende müssen Gruppen einzeln öffnen. **Fix:** Eine kompakte, verfügbare Aktivitäts- oder Saldenübersicht ergänzen. **Vorschlag:** `/impeccable layout`.
3. **[P2] „Bezahlte anzeigen“ klingt nach zusätzlichem Filter.** Tatsächlich wechselt die Ansicht zu ausschließlich bezahlten Listen; die Überschrift ändert sich, das Label nicht. **Fix:** Den exklusiven Wechsel direkt benennen, etwa „Nur bezahlte Listen“. **Vorschlag:** `/impeccable clarify`.
4. **[P2] Mobile Aktionsflächen sind teils klein und nur per Icon beschriftet.** Scan-Beschriftung wird unterhalb des `sm`-Breakpoints verborgen; Hinzufügen und Löschen sind Icon-Aktionen und mehrere Ziele sind nur 32–36 px groß. Accessible Names helfen Screenreadern, ersetzen aber keine sichtbare Beschriftung und größere Touchflächen. **Fix:** Primäraktionen auf Mobilgeräten sichtbar beschriften und Touchflächen vergrößern. **Vorschlag:** `/impeccable adapt`.
5. **[P2] Ein Textfarbton unterschreitet möglicherweise den AA-Kontrast.** Der Browser-Scan maß 4,1:1 für `#69837f` auf Weiß. **Fix:** Farbton für normalen Text verdunkeln oder im Kontext messen und verifizieren. **Vorschlag:** `/impeccable audit`.

## Persona-Risiken

- **Erstnutzer:in:** „Bezahlte anzeigen“ erklärt nicht, dass es die aktuelle Ansicht ersetzt. „Kassensturz“ kann ohne Kontext unklar bleiben.
- **Tastatur-/Screenreader-Nutzer:in:** Die meisten Controls sind benannt und Statusmeldungen semantisch ausgezeichnet. Die Gruppenkarten reagieren auf Klick, sind als Ganzes aber nicht per Tastatur fokussierbar; Öffnen geht über den Titelbutton.
- **Mobile Nutzer:in:** Scan-/Hinzufügen-/Löschen-Aktionen sind kompakt; die Scan-Beschriftung verschwindet bei schmalen Viewports. Zum Abrechnungsbereich muss durch den Detailinhalt gescrollt werden.

## Kleinere Hinweise

- Der Detailkopf zeigt den Listennamen, aber nicht die Gruppe; ähnliche Listennamen können die Orientierung erschweren.
- Der Gruppenerstellungsbereich ist durch Beispieltext verständlich und von der scrollenden Gruppenliste getrennt.
- Die responsive Ansichtsprüfung erfolgte im Quellcode, nicht in einem Live-Mobile-Viewport.
- Das `nested-cards`-Signal sollte visuell geprüft werden, bevor daraus ein Redesign abgeleitet wird.

## Fragen zur Weiterentwicklung

- Soll die Gruppenübersicht auf einen Blick zeigen, welche Gruppe Aufmerksamkeit braucht, oder bewusst nur ein Verzeichnis sein?
- Welche Rückmeldung würde bei null Suchtreffern klar machen, dass die Ausgaben weiterhin gespeichert sind?
- Ist eindeutig, dass „Bezahlte anzeigen“ zu einer Nur-bezahlt-Ansicht wechselt?
