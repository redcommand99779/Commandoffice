# Word: Was Commandoffice Script kann und was fehlt

Stand 2026-12-11. Grundlage sind Bildschirmfotos aus Word (nicht im Repo).

Alle Reiter aus Word sind da: Start, Einfügen, Zeichnen, Entwurf, Layout, Referenzen, Sendungen, Überprüfen, Ansicht, Entwicklertools, Hilfe, dazu Datei (über Startseite und Strg+P), die Reiter für Tabellen, Bilder und Formen sowie rechts Kommentare, Bearbeitung und Freigeben.

> Die Reiter und Knöpfe aus der Tabelle unten kamen am 2026-12-11 dazu. Geprüft sind die wichtigsten Wege, nicht jeder Knopf.

## Neu

| Reiter | Neu |
|---|---|
| Start | Ersetzen, Markieren (alles, Absatz, Satz), Texteffekte |
| Einfügen | Deckblatt, Piktogramme, Diagramm (Säulen, Linie, Kreis), Kommentar, Kopfzeile, Fußzeile, Seitenzahl, Schnellbausteine, WordArt, Initiale, Signaturzeile, Formel |
| Zeichnen | Stifte, Textmarker, Radierer, Lasso, Lineal, Freihand in Form, Zeichenbereich, Wiedergabe, Hintergrund |
| Entwurf | Designs, Formatsätze, Farben, Schriftarten, Absatzabstand, Effekte, Als Standard, Wasserzeichen, Seitenfarbe, Seitenränder |
| Layout | Anordnen: Position, Textumbruch, Ebenen, Auswahlbereich, Ausrichten, Drehen |
| Referenzen | Text hinzufügen, Endnoten, Zitate und Quellen, Literaturverzeichnis, Beschriftungen, Abbildungs- und Tabellenverzeichnis, Index |
| Sendungen | Umschläge, Etiketten, Empfängerliste (eingeben oder CSV), Seriendruckfelder, Adressblock, Grußzeile, Vorschau, Suchen, Prüfen, Zusammenführen |
| Überprüfen | Barrierefreiheit, Sprache, Änderungen nachverfolgen, Annehmen und Ablehnen, Vergleichen, Bearbeitung einschränken, Freihand ausblenden |
| Ansicht | Weblayout, Gliederung, Entwurf, Plastischer Reader, Eigenschaften |
| Entwicklertools | Textfeld, Kontrollkästchen, Datum, Dropdown, Kombinationsfeld, Entwurfsmodus, Eigenschaften, Einschränken, Dokumentvorlagen |
| Hilfe | Hilfe mit Tastenkürzeln, Feedback (als Datei), Übungsdokument, Neuigkeiten |

## Absichtlich nicht gebaut

Diese Dinge brauchen Microsofts Dienste, das Internet oder sehr viel eigene Technik:

- **Cloud und Konto:** Freigeben an andere Personen (der Knopf bietet PDF und Drucken), Add-Ins, Claude-Knopf, Handy-App, Onlinevideos, Übersetzen
- **Makros:** Visual Basic, Makros aufzeichnen, Makrosicherheit, XML-Zuordnung. Eigene Skripte kommen später als eigene Funktion
- **Sprache und Wörterbücher:** Diktieren, Thesaurus, Grammatikprüfung, Definierte Begriffe
- **Sonstiges:** SmartArt, 3D-Modelle, Screenshot, Objekt, Signaturfelder, Rechtsgrundlagenverzeichnis, Freihand in Gleichung, Gruppieren
- **Fenster:** Neues Fenster, Alle anordnen, Teilen, Fenster wechseln, Seiten nebeneinander
- **Microsoft-Dateiformate** (.docx): kommen am Ende, siehe README

## Grenzen der neuen Funktionen

- **Nachverfolgen** merkt sich Textänderungen innerhalb eines Absatzes. Formatierung, gelöschte Absatzwechsel, ganze Tabellen und Bilder werden nicht verfolgt.
- **Vergleichen** arbeitet Absatz für Absatz und Wort für Wort, nicht innerhalb von Tabellenzellen.
- **Index, Verzeichnisse, Zitate, Endnoten** werden mit F9 neu berechnet. Endnoten stehen in einem Verzeichnis am Ende.
- **Weblayout, Entwurf, Gliederung** zeigen keine Seiten und keine Zeichnungen. Die Seitenzahl unten bleibt dabei auf dem letzten Wert.
- **Diagramme und Piktogramme** sind Bilder. Zum Ändern neu einfügen.
- **Bearbeitung einschränken** hat kein Passwort.
- **Etiketten** werden als Tabelle gesetzt, nicht auf ein bestimmtes Etikettenblatt vermessen.
- **Format und Ränder** gelten fürs ganze Dokument, nicht je Abschnitt.
- **Schmales Fenster:** Wird das Fenster kleiner als beim Start, rollt man mit dem Mausrad über dem Menüband seitlich.
- **Seitenfarbe** wird wie in Word nicht mitgedruckt.
- **Zeichnungen und Formen im Seitenrand** können beim Drucken abgeschnitten werden.
- **Gedruckter Seitenrahmen:** Kopf- und Fußzeile stehen außerhalb des Rahmens, ein Schatten wird nicht gedruckt.
- **Druckvorschau und PDF** brauchen auf diesem PC rund 3 Sekunden.
- **Zeilennummern** erscheinen nur am Bildschirm, nicht im Druck.

## Noch ohne Test

- Ausdruck auf echtem Papier (geprüft ist das PDF)
- Ausdruck mehrseitiger Dokumente mit Zeichnungen
- Plastischer Reader, Gliederung, Übungsdokument
