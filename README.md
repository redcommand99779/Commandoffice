# Commandoffice

Eigenes Office-Programm für Windows (Electron, React, TypeScript).

Die Programme heißen **Script** (Texte), **Matrix** (Tabellen), **Deck** (Folien) und **IDE** (Programmieren). Jedes hat ein eigenes Logo im gewählten Farbverlauf, von Haus aus Neonpink zu Hellblau (`src/renderer/src/Logo.tsx`). Das App-Symbol liegt in `resources/` und lässt sich mit `npx electron scripts/make-icons.mjs` aus `resources/icon.svg` neu erzeugen.

## Installieren

Unter [Releases](https://github.com/redcommand99779/Commandoffice/releases) die Datei `Commandoffice-Setup-….exe` herunterladen und starten. Die App ist nicht signiert: Windows warnt deshalb („Der Computer wurde durch Windows geschützt“, dann **Weitere Informationen** > **Trotzdem ausführen**). Ist **Smart App Control** eingeschaltet, blockiert Windows sie ganz.

Ein Doppelklick auf eine `.codoc`- oder `.comatrix`-Datei öffnet sie in der installierten App.

Die installierte App sucht beim Start nach neuen Versionen, lädt sie im Hintergrund und fragt, ob sie neu starten soll. Von Hand: Einstellungen > Allgemein > **Nach Updates suchen**.

**Neue Version veröffentlichen:** `version` in `package.json` erhöhen, committen und eine passende Marke hochladen. GitHub baut die Setup.exe dann selbst (`.github/workflows/release.yml`).

```powershell
git tag v0.1.1
```

```powershell
git push origin main v0.1.1
```

## Starten aus dem Quelltext

Gebraucht werden Windows und [Node.js](https://nodejs.org) (LTS-Version). Das Repo herunterladen (grüner Knopf **Code** > **Download ZIP**), entpacken und im Ordner in der PowerShell ausführen:

```powershell
npm install
npm start
```

Das erste `npm install` lädt einige hundert MB herunter. Danach reicht `npm start`.

## Einstellungen

Über die Startseite, das Zahnrad in der Titelleiste, den Reiter **Datei** oder die Befehlssuche:

- **Allgemein:** Sprache (Deutsch/Englisch), dein Name, Startverhalten, automatisches Speichern
- **Aussehen:** hell, dunkel oder wie Windows, sieben Farbschemata oder eigene Farben, Hintergrund, Größe und Schrift der Oberfläche, runde oder eckige Ecken
- **Menüband:** Beschriftungen an/aus, Reiter ausblenden
- **Schreiben:** Zoom, Lineal und Absatzmarken beim Start, Rechtschreibung, Design, Papierformat und Ränder für neue Dokumente

Die englische Sprache übersetzt die Oberfläche. Text, den das Programm ins Dokument schreibt (zum Beispiel die Überschrift des Inhaltsverzeichnisses), bleibt deutsch.

## Matrix (Tabellen)

Matrix kann:

- Tippen, Markieren, Kopieren, Ausschneiden, Einfügen (auch nur Werte), Ausfüllen mit der Ecke der Markierung, Rückgängig
- Formeln auf Deutsch, zum Beispiel `=SUMME(A1:A5)` oder `=WENN(B2>10;"viel";"wenig")`; die englischen Namen gehen auch. Rund 140 Funktionen in acht Gruppen (Mathematik, Statistik, Text, Datum, Nachschlagen mit SVERWEIS/XVERWEIS, Logisch, Information, Finanzmathematik). Bezüge auf andere Blätter: `=Tabelle2!A1`
- Schrift, Farben, Rahmen, Ausrichtung, Zeilenumbruch, Zahlenformate (Zahl, Euro, Prozent, Datum, Text)
- Zeilen und Spalten einfügen und löschen, Spaltenbreite ziehen, Sortieren, Suchen und Ersetzen, mehrere Blätter
- Diagramme (Säulen, Balken, Linie, Kreis), verschieben und in der Größe ändern
- Filtern mit Auswahl je Spalte, Fenster fixieren, Zellen verbinden
- Bedingte Formatierung (größer, kleiner, zwischen, gleich, Text, Doppelte, Datenbalken)
- Auswahllisten in Zellen, Kommentare, „Als Tabelle formatieren“
- Seitenlayout: Ränder, Papier, Ausrichtung, Größe, Druckbereich, Gitternetzlinien und Köpfe mitdrucken
- Pivot-Tabellen (Summe, Anzahl, Mittelwert, Maximum, Minimum) mit „Aktualisieren“
- Zeilen und Spalten ausblenden, Zeilenhöhe und Spaltenbreite genau einstellen oder automatisch anpassen
- Zellenformatvorlagen (Gut, Schlecht, Überschriften …), Links (Strg+Klick öffnet), Sparklines (Linie, Säule)
- Duplikate entfernen, Text in Spalten, Blatt schützen mit freigegebenen Zellen
- Benannte Bereiche (auch über das Namensfeld), Gruppieren und Einklappen von Zeilen und Spalten, Zielwertsuche
- Bilder, Formen (Rechteck, Ellipse, Linie, Pfeil, Textfeld) und Zeichnen mit Stift, Textmarker und Radierer
- Reiter Hilfe mit Tastenkürzeln und Funktionsliste
- Blattregister mit Menü: kopieren, verschieben, Farbe, ausblenden. Drucken mit Wiederholungszeile, Seitenzahlen und eigenem Zoom
- Speichern als `.comatrix`, Export als CSV, Drucken und PDF

Noch nicht dabei: `.xlsx`.

## Plan

Eine Liste aller Word-Funktionen und was noch fehlt steht in [WORD-LUECKEN.md](WORD-LUECKEN.md).

1. ✅ Grundgerüst: Fenster und Startseite
2. ✅ Schreiben: Formatierung, Schriften, Listen, Ausrichtung
3. ✅ Dateien: Neu, Öffnen, Speichern, automatisches Speichern
4. ✅ Extras: Bilder, Tabellen, Suchen & Ersetzen, Drucken, PDF
5. ✅ Seitenansicht: A4-Seiten, Kopf- und Fußzeile, Seitenzahlen
6. Script ausbauen, Schritt für Schritt:
   - ✅ 6a Seitenlayout: Ränder, Hoch-/Querformat, Papierformat
   - ✅ 6b Rechtsklick-Menü (Text, Link, Tabelle, Bild) und Rechtschreibung (Windows, deutsch)
   - ✅ 6c-1 Start-Reiter: Zwischenablage, Format übertragen, hoch-/tiefgestellt, Groß-/Kleinschreibung, Farbpaletten, Einzug, Zeilen-/Absatzabstand, Absatzmarken, Formatvorlagen (Titel, Untertitel, Zitat, Kein Leerraum)
   - ✅ 6c-2 Aufzählungs- und Nummerierungsarten (mit Ebenen), Sortieren, Absatz-Schattierung und -Rahmen, eigene Formatvorlagen. Tabellen- und Bild-Reiter folgen in 6g
   - ✅ 6d-1 Ansicht: Zoom (Regler, Strg+Mausrad, Seitenbreite, eine Seite), Dunkelmodus, Lineal, Gitternetzlinien, Navigationsbereich, Lesemodus, Fokus
   - ✅ 6d-2 **Befehlssuche** in der Titelleiste (Strg+Umschalt+P): über 100 Befehle, Verlauf, Pfeiltasten und Enter
   - ✅ 6d-3 **Lineal** mit Einzugsmarken (Erstzeile, links, rechts) und Tabstopps (links, zentriert, rechts): klicken setzt, ziehen verschiebt, nach unten wegziehen entfernt
   - ✅ 6d-4 Weblayout, Entwurf, Gliederung und Plastischer Reader
   - ✅ 6e **Design im Word-Stil** in Neonpink → Hellblau: Titelleiste mit Schnellzugriff, Menüband als abgerundete Karte, große Symbolknöpfe (Fluent-Symbole). Suchfeld in der Titelleiste und Zoomregler folgen mit 6d
   - ✅ 6f **Datei-Seite** wie in Word: Info (mit Statistik und Ordner öffnen), Neu, Öffnen mit Verlauf, Speichern, Drucken mit echter Druckvorschau, Exportieren (PDF, Text, Webseite)
   - ✅ 6g-1 Neue Reiter **Referenzen** (Inhaltsverzeichnis mit Seitenzahlen) und **Überprüfen** (Wörter zählen, Rechtschreibung an/aus, Laut vorlesen); Einfügen: Datum, Symbole, Trennlinie, leere Seite; Layout: Wasserzeichen, Seitenfarbe
   - ✅ 6g-2 **Fußnoten** (Nummer im Text, Texte gesammelt am Dokumentende, Bearbeiten per Klick, Strg+Alt+F) und **Kommentare** (Seitenleiste mit Autor, Datum, erledigt, Springen, überlappend)
   - ✅ 6g-3 **Spalten** (zwei oder drei, mit Trennlinie, mehrseitig, für Auswahl oder ganzes Dokument) und der **Bildformat-Reiter** (erscheint bei ausgewähltem Bild: Größe in cm, Position und Textumfluss, Rahmen, Rundung, Schatten, Graustufen, Alternativtext, Ersetzen)
   - ✅ 6g-4 **Tabellen-Reiter wie in Word** (erscheinen in einer Tabelle): **Tabellenentwurf** (Kopf-/Ergebniszeile, erste/letzte Spalte, gebänderte Zeilen/Spalten, sechs Stilvorlagen, Schattierung, Rahmen mit Linienart, Stärke, Farbe und Übertragen) und **Tabellenlayout** (Auswählen, Gitternetz, Eigenschaften, Radierer, Zeilen/Spalten, Verbinden, Teilen, Zellengröße in cm, AutoAnpassen, 3×3-Ausrichtung, Textrichtung, Zellenränder, Sortieren, Kopfzeile wiederholen, In Text, Formeln)
   - ✅ 6g-5 **Bildformat wie in Word**: Freistellen, Korrekturen (Schärfe, Helligkeit, Kontrast), Farbe, künstlerische Effekte, Transparenz, Komprimieren, Zurücksetzen, acht Bildvorlagen, Rahmen und Bildeffekte, Drehen/Spiegeln, Auswahlbereich, Zuschneiden mit Seitenverhältnissen
   - ✅ 6g-6 **Layout wie in Word**: Seitenränder, Ausrichtung, Format, Spalten, Umbrüche (Seite, Spalte, Zeile), Zeilennummern, Silbentrennung, Einzug links/rechts in cm und Abstand vor/nach in Punkt
   - ✅ 6g-7 **Textmarken und Querverweise** (auf Überschriften, Textmarken, Fußnoten; als Text, Seitenzahl oder Nummer; F9 aktualisiert, Strg+Klick springt)
   - ✅ 6g-8 **Formen und Textfelder** mit Reiter **Formformat** (Form ändern, Füllung, Kontur, Position, Textausrichtung, Drehen, Größe in cm oder per Ziehen)
   - ✅ 6g-9 **Fußnoten unten auf jeder Seite**, **Abschnittsumbrüche** mit eigener Kopf-/Fußzeile, „Erste Seite anders“, „Gerade Seiten anders“, **Formen frei verschieben** (vor oder hinter dem Text)
   - ✅ 6h **Alle Reiter wie in Word**: Zeichnen, Entwurf, Sendungen (Serienbrief), Entwicklertools, Hilfe und die fehlenden Knöpfe in den übrigen Reitern. Einzelheiten in [WORD-LUECKEN.md](WORD-LUECKEN.md)
7. Matrix (Tabellen): ✅ erste Fassung, Ausbau folgt
8. Deck (Folien)
9. **IDE** (Code-Editor, eigenes Programm in der Startseite):
   - 9a Grundlage: Monaco-Editor (der Editor aus VS Code, MIT-Lizenz) mit Syntaxfarben, Suchen, Minikarte, Diff-Ansicht
   - 9b Ordner öffnen, Dateibaum, Reiter für mehrere Dateien, Speichern
   - 9c Suche in allen Dateien, Einstellungen, Themes (hell/dunkel)
   - 9d Terminal im Programm (xterm.js)
   - 9e Git (Status, Änderungen ansehen, Commit)
   - 9f Erweiterungen und Sprachserver für Autovervollständigung
10. Microsoft-Formate (.docx, .xlsx, .pptx)
11. Eigene Funktionen: Befehlspalette, Skripte, Claude-Hilfe, Serienbrief aus Matrix-Tabellen

Erst wird Script (Texte) Schritt für Schritt nachgebaut, später kommen eigene Funktionen dazu.
