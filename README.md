# arch.js

Eine lesbare Architektursprache mit äquivalenter JSON-Eingabe und eigenständigem Inline-SVG-Renderer. Modelle
und Ansichten sind getrennt: ein Modell, mehrere Darstellungen, automatische
Layouts oder freie Positionen bis zum einzelnen SVG-Kantenpfad.

arch.js eignet sich für versionierte Architekturmodelle, deren Elemente in
mehreren Views wiederkehren und gegen eigene Fachregeln geprüft werden sollen.
JSON-Profile beschreiben Typen und Regeln; die Darstellung bleibt viewlokal.
Browserbundles rendern lokal, Node liefert dieselbe SVG-Ausgabe.

Die Layoutautomatik und Spezialnotationen haben einen begrenzten Umfang;
UAF-/NAF-Profile sind keine vollständige Konformitätsprüfung. Vorteile, Grenzen
und die Einordnung gegenüber **Mermaid.js, PlantUML, Graphviz und D2/D2.js**:
[COMPARISON.md](COMPARISON.md).

Dokumentation: [Sprach-/API-Spezifikation](SPEC.md), [JSON-Format](JSON.md), [Meta-View](META.md), [Hilfe und Rezepte](HELP.md),
[Diagrammrenderer](DIAGRAMS.md), [Profildefinitionen](profiles/README.md),
[Iconformate](icons/README.md), [Prüfstand](PROGRESS.md), [Roadmap](ROADMAP.md).

## Sofort ausprobieren

`index.html` im Browser öffnen. Die Startseite enthält ein Playground mit
editierbaren Beispielen, wechselbaren Ansichten, SVG-Export und einer
Kurzanleitung. Für die vollständige Oberfläche mit Profilen, Hilfereferenz,
Dashboard, Zoom und Quelltextexport `studio.html` öffnen. Beide Seiten
funktionieren mit den mitgelieferten Browserdateien auch direkt vom Dateisystem.

**Open file** lädt eine lokale `.arch`- oder Architektur-`.json`-Datei und
rendert sie im Editor. Geöffnete Dateien und Entwürfe bleiben während der
Sitzung im Modellmenü verfügbar. Das gilt auch in einer heruntergeladenen
Studio-HTML-Datei unter **Edit source**.

**Both**, **Editor** und **Preview** wählen die sichtbaren Bereiche. Im
Modus **Both** kannst du die Trennleiste ziehen oder mit den Pfeiltasten
verschieben. Auf schmalen Bildschirmen stehen die Bereiche untereinander.
Ein Doppelklick auf die Trennleiste stellt ihre Standardposition wieder her.

Alternativ lokal starten:

```sh
npm start
```

Dann `http://127.0.0.1:4173` öffnen. Die Dokumentationslinks zeigen Markdowndateien;
für die vollständige Formatierung diese Dateien in einem Markdown-Viewer öffnen.

## Im Browser einbetten

**`arch.core.min.js`** enthält DSL-/JSON-Verarbeitung, Profilregistrierung,
Validierung, Layout und SVG-Rendering. **`arch.min.js`** ergänzt
Hilfe, Dashboard, Quelltextinspektion und interaktive Draft-Details. Beide
stellen `window.arch` bereit. Pro Seite ein Bundle laden und Profil- oder
Icon-Scripts danach einbinden.

```html
<div id="diagram"></div>
<script src="arch.core.min.js"></script>
<script>
  const source = `architecture "My system" {
    model {
      person user "User"
      service api "API" { technology "REST" }
      database data "Data"
      relation calls user -> api "Calls"
      relation reads api -> data "Reads" { type access }
    }
  }`;
  arch.render('#diagram', source);
</script>
```

Eine zweite Ansicht ergänzt beispielsweise:

```arch
view detail "Detail" {
  include api, data
  place api at (0, 0)
  place data at (360, 100) size (240, 160)
  style api { template component accent "#8b5cf6" }
  route reads {
    from right
    to left
    via (280, 60), (280, 180)
    curve rounded
    label (280, 120)
  }
}
```

Dieser Block steht innerhalb von `architecture`, neben `model`.
Darstellung mit `arch.render('#diagram', source, { view: 'detail' })`.

Mit `exclude data` innerhalb der View lassen sich Elemente ausblenden.
`exclude` gewinnt immer gegenüber `include` und entfernt bei Packages auch die
Nachkommen. Beziehungen zu ausgeblendeten Elementen verschwinden ebenfalls.
Das Beispiel **Start from scratch** zeigt dies in seiner zweiten Ansicht.
Farben akzeptieren auch alle CSS3-Farbnamen, beispielsweise:

```arch
style backend { backgroundColor Gold accent SlateBlue opacity 0.45 }
```

`opacity` steuert nur die Füllung (0–1); Schrift und Rahmen bleiben deckend.

Packages dürfen weitere Packages enthalten (bis zu 32 Ebenen). Ihre IDs werden
wie andere Nodes per `style` gestaltet, einschließlich `backgroundColor`,
`opacity`, `fontSize`, `width`/`height` und `iconPosition`. Größen sind Mindestgrößen;
der Inhalt kann den Container vergrößern. Eigene Profile steuern erlaubte Kinder
über `contains`. Beispiel: [bidirectional.arch](examples/bidirectional.arch).

## Bidirektionale Beziehungen und Entwürfe

```arch
relation exchange a <-> b "Exchange" { type flow }
```

`<->` beschreibt eine Beziehung mit gemeinsamer ID, Beschriftung und Attributen.
Das Profil muss `directions [forward, both]` erlauben. Im Standardprofil gilt
dies für `flow`, `dependency`, `access` und `association`. Neue eigene
Relationstypen erlauben standardmäßig nur `forward`. Details: `@help model`,
`@help relations . TYPE` und [Profilformat](profiles/README.md).

```arch
config { profile naf41-uaf validation draft }
```

`validation draft` erlaubt das Rendern unvollständiger Modelle: fehlende
Pflichtattribute, Viewpoints, erforderliche Typen/Beziehungen und unterschrittene
Verbindungs-Mindestzahlen erscheinen unter dem Diagramm als Hinweise, auch im
SVG-Export. Unbekannte/abstrakte Typen, ungültige Werte/Referenzen, überschrittene
Höchstzahlen, Zyklen sowie Syntax-/Strukturfehler bleiben blockierend.
Standard ist `validation strict`; die API-Option `validation` überschreibt die
Konfiguration. `validate()` liefert bei einem unvollständigen Entwurf
`valid: true`, `conformant: false` und `warning`-Diagnosen.
Beispiel: [draft.arch](examples/draft.arch).

## Nodes und Kanten gestalten

Eine ganze Beziehung wird innerhalb der gewünschten View ausgeblendet mit
`style EDGE_ID { display none }`; `display standard` zeigt sie wieder.
Linie, Label/Icon und Zuordnungspfeile verschwinden. Das Modell und seine
Profilregeln bleiben vollständig; die ausgeblendete Beziehung zählt weiterhin
für Kardinalitäten. Andere Kantenoptionen stehen im `route`-Block.

Dasselbe gilt für Nodes: `style NODE_ID { display none }` entfernt die Karte
und ihre angrenzenden Kanten. Bei Packages verschwinden auch alle Nachkommen;
`include` hebt dies nicht auf. Die Einstellung gilt für alle Diagrammrenderer
und wird in JSON als `style.NODE_ID.display: "none"` beschrieben. Die gesamten
Modell-/Profilregeln bleiben erhalten; `display standard` stellt die normale
Darstellung in dieser View wieder her.

Innerhalb einer Connected-View, beispielsweise der obigen View `detail`:
Die vorhandenen `style api`- und `route reads`-Blöcke dabei durch diese ersetzen.

```arch
style api {
  icon core.cloud iconPosition right
  showStereotype false showDescription false showTechnology false
  fontSize 16 width 280 height 160
}
routes { curve straight icon core.cloud iconPosition top showLabel false }
route reads { showLabel true iconPosition left }
```

`routes` gibt die gemeinsamen Werte vor; eine konkrete `route` überschreibt
einzelne Eigenschaften unabhängig von der Reihenfolge. Nodes unterstützen
`showIcon`, `showLabel`, `showStereotype`, `showDescription`, `showTechnology`.
`showLabel` schaltet den Titeltext; Typ-/Stereotypzeile und Detailtexte haben
eigene Schalter. `width`/`height` sind Mindestgrößen, keine feste Textbegrenzung.

In Connected- und Tree-Views sind auch berechnete Stylewerte möglich:

```arch
style api { width 280 height 160 fontSize 16 }
style db {
  width api.width + 40
  height 2 * api.height
  fontSize api.style.fontSize
}
```

`api.height` bezeichnet die gemessene Kartenhöhe einschließlich Inhalt;
`api.style.height` den ausdrücklich gesetzten Mindestwert. Ebenso funktionieren
`width` und `fontSize` mit `+`, `-`, `*`, `/` und Klammern. Referenzen gelten für
sichtbare Nodes derselben View; Zirkelbezüge sind Fehler. Finale Paket-/Tree-
Gruppenmaße sind hier nicht verfügbar, explizite Paket-Styles dagegen schon.
[Beispiel](examples/style-expressions.arch), Details: `@help styles`.

An Kanten wählen `showIcon` und `showLabel` Icon und Text getrennt aus.
`label none` blendet das gesamte Relationslabel einschließlich Icon aus;
`icon none` entfernt nur das Icon. `display logo` reduziert einen Node auf
Rechteck und Icon. Diese Optionen gehören zum Connected-Renderer.
Rezepte für gemeinsame InformationElements und deren Zuordnungspfeile:
[HELP.md](HELP.md). Beispiele: [Nodes](examples/node-presentation.arch),
[Kantenlabels](examples/edge-label-visibility.arch),
[Zuordnungsrouten](examples/naf41-walker-routing.arch).


## Dieselbe Architektur als JSON

Die bestehenden APIs akzeptieren neben der DSL auch JSON-Strings und Objekte:

```js
arch.render('#diagram', {
  architecture: {
    name: 'Test',
    config: { views: 'all' },
    model: {
      elements: { api: { type: 'service', name: 'API' } }
    },
    views: { overview: { name: 'Overview' } }
  }
});
```

`name` enthält den Titel, Objektschlüssel sind IDs. `config`, `place`, `style`,
`routes`, `route` und die Diagrammeinstellungen entsprechen der DSL. Packages
können `elements` und `relations` enthalten; Beziehungen referenzieren IDs.
Listen mit `id` pro Eintrag erlauben eine ausdrückliche Definitionsreihenfolge.
JSON wird durch dieselbe Grammatik und dieselben Fachregeln geprüft.

In der Demo **JSON architecture** auswählen oder `@help json` aufrufen.
Vollständige Zuordnung, Inline-Profile, Zuordnungspfeile und API-Beispiele:
[JSON.md](JSON.md). Dateien: [Standardprofil](examples/json-architecture.json),
[NAFv4.1](examples/json-naf41.json). Markdown verwendet dafür weiterhin
`arch`-Code-Fences; gewöhnliche `json`-Fences bleiben Code.

Im View-Menü zeigt **Meta view · JSON/DSL** die jeweils andere Notation.
Syntaxfehler erscheinen mit markierter Quellzeile, JSON-Pfad und
Korrekturkandidaten; konkrete Typkandidaten berücksichtigen das Profil.
Übersetzungen lassen sich kopieren und herunterladen. API:
`arch.translate(source)` und `arch.inspectSource(source)`.
Verhalten und Grenzen: [META.md](META.md), eingebaute Hilfe: `@help meta`.

Für eine Quellenansicht **innerhalb der Architektur und im SVG-Export**:

```arch
view source "Architecture as JSON" {
  @meta json
}
```

Dieser Block steht neben `model` im Architekturblock. `@meta dsl` zeigt die DSL;
`config { views all }` kombiniert Quellen- und Diagrammviews. Die Kurzform
`@meta json` direkt in `architecture` erzeugt eine View mit ID `meta-json`.
Beispiel: [meta.arch](examples/meta.arch).

## Frameworks als Profile

Eigene fachliche Typen und Regeln werden als Profile definiert. Die 13 bisherigen
Typen sind das Standardprofil; der Renderer behält unabhängig davon seine
grafischen Templates. Es sind keine Frameworkspezifika im Kern erforderlich.

Profil per API-Parameter auswählen:

```js
const profile = await (await fetch('./profiles/enterprise.json')).json();
arch.registerProfile('enterprise-demo', profile);
arch.render('#diagram', source, { profile: 'enterprise-demo' });
const report = arch.validate(source, { profile: 'enterprise-demo' });
// report.valid, report.diagnostics: Fehler mit Element, Attribut und Quellposition
```

Externe Profile unterstützen getrennte `aliases.nodeTypes` und
`aliases.relationTypes`. Ein Alias ist derselbe semantische Typ unter anderem
Namen; `extends` bleibt echte Spezialisierung. Ursprüngliche Namen bleiben in
Diagrammen und JSON-/DSL-Übersetzungen erhalten. `mappings` dokumentiert
Framework-/Versionszuordnungen und konvertiert keine Modelle automatisch.

Mit `config { profile "naf41-uaf@4.1.0-arch.33" }` lässt sich eine geladene
Revision ausdrücklich auswählen. `arch.getProfileVersions('naf41-uaf')` zeigt
verfügbare Versionen; unqualifizierte IDs wählen die zuletzt registrierte.
Explizit versionierte Definitionen benötigen bei Änderungen eine neue Version.
Hilfe: `@help aliases naf41-uaf`, `@help mappings naf41-uaf` und
`@help types naf41-uaf Service`. Format, Grenzen und Migration:
[Aliase und Mappings](profiles/naf41/ALIASES.md).

Die [NAFv4.1-Übersicht](profiles/naf41/COVERAGE.md) zeigt Modellregeln und
Darstellungsmöglichkeiten für alle 47 Viewpoints. Die Beispiele zu
[physischen Ressourcen](examples/naf41-resource-viewpoints.arch) und
[Architecture Foundation](examples/naf41-foundation-viewpoints.arch) ergänzen
die Viewpoints nach P1.

Oder ein vereinfachtes eigenes Profil direkt im Dokument definieren:

```arch
architecture "Company portal" {
  config {
    type actor { template person }
    type product {
      template application
      attribute owner { required true }
    }
    relation uses { from actor to product style flow }
    defaultRelation uses
  }
  model {
    actor user "Customer"
    product portal "Portal" { owner "Team Commerce" }
    relation visits user -> portal "Uses"
  }
}
```

Unterstützt werden typisierte Attribute, Listen und Referenzen,
Pflichtwerte/Enums/Grenzen, Datumsvergleiche, Mehrfachvererbung,
abstrakte Typen, Relationsendpunkte, Container-Kindtypen, Kardinalitäten und
Viewpoints mit erlaubten und verpflichtenden Typen. Validierung erfolgt zur
Laufzeit auch vor dem Rendern. Fehlerhafte Modelle ersetzen die gültige Vorschau
nicht. Ohne eigenes Profil bleibt die bisherige Syntax kompatibel.

Die API-Auswahl hat Vorrang vor Dokumentregeln. Alternativ wählt
`config { profile enterprise-demo }` ein bereits registriertes Profil.
Für `file://` lädt die Beispielseite `profiles/profiles.js`, das der Build aus
den lokalen JSON-Dateien erzeugt. Die Library enthält nur das Standardprofil.

In `studio.html` zeigen **Your own framework** und **Reusable JSON profile**
beide Varianten. Der PROFILE-Selektor demonstriert den API-Parameter und dessen
Validierung. Vollständige Syntax, Schema, Prioritäten und Grenzen:
[profiles/README.md](profiles/README.md). Die Engine validiert die deklarierten
Regeln; eine vollständige Standardkonformität wird nicht beansprucht.

## UAF und NAFv4

Die Profile [uaf.json](profiles/uaf.json) und
[naf4-uaf.json](profiles/naf4-uaf.json) werden als externe Daten geladen.
Sie enthalten 211 native UAF-1.0-Typen, zwei explizite Adaptertypen,
43 binäre Beziehungsabbildungen und 20 ausgewählte strukturelle
NAF-Viewpoint-Regelsätze. Das Beispiel **NAF · UAF architecture** zeigt neun
Ansichten vom Fähigkeitsmodell bis zur Implementierung.

```html
<script src="arch.core.min.js"></script>
<script src="profiles/uaf.js"></script>
<script src="profiles/naf4-uaf.js"></script>
```

```arch
config { profile naf4-uaf }
```

Jede View dieses Profils benötigt eine Bindung wie `viewpoint C1` oder
`viewpoint L4`. Das Basisprofil `uaf` erlaubt auch freie Views.
Grundlage ist die NATO-UAF-Leitlinie von März 2019 mit UAF 1.0.
Die fünf semantischen Hintergrundfarben und die Typzuordnung sind in
[profiles/uaf/presentation.json](profiles/uaf/presentation.json) konfigurierbar.
Die View **Semantic background colors** zeigt alle Gruppen.
Versionsbindung, Ladevarianten, vollständiges Minimalbeispiel und ausdrücklich
offene Regeln: [UAF-Anleitung](profiles/uaf/README.md) und
[Abdeckungsnachweis](profiles/uaf/COVERAGE.md). Dies ist keine vollständige
NAFv4.1-/UAF-1.3-Implementierung.

Das separate Profil **`naf41-uaf`** ergänzt alle 47 aktuellen NAFv4.1-Viewpoint-IDs
mit ausführbaren Strukturregeln und englischer Profilhilfe. Es verwendet die
NATO-Ausgabe 2026.03 und berücksichtigt die ADMBw-MDG 2026.05 als Vergleichsquelle.
Das neue Beispiel **NAFv4.1 · Search & Rescue** zeigt neun verknüpfte Ansichten.
Nach dem UAF-Basisscript `profiles/naf41-uaf.js` laden und im Dokument
`config { profile naf41-uaf }` auswählen; `profiles/profiles.js` enthält es bereits.

Für L1 sind `LogicalActor` und `LogicalEquipment` als unterscheidbare Untertypen
von `OperationalPerformer` verfügbar. Das [vollständige Beispiel von S.127](examples/naf41-logical-taxonomy.arch)
steht in der Demo unter **NAFv4.1 · Logical Taxonomy**. Reine Gliederungs- und
Spezialisierungsknoten brauchen keine künstlichen Activities oder Performer.
Angezeigte Ressourcen bleiben ihrer Node-Gruppierung zugeordnet; Details und
Prüfgrenzen stehen in der [Profilanleitung](profiles/naf41/README.md#l1-logical-taxonomy-pp126127).

L2 unterstützt `Needline` als gerichtete Beziehung zwischen Nodes sowie optional
als objektifizierte Karte mit „is equal to“-Zuordnung. `ConveysLogicalResource`
verbindet diese Karte mit ihrer logischen Payload. Beispiele:
[L2 von S.129](examples/naf41-needlines.arch) und
[Objektifizierung mit optionaler Payload](examples/naf41-needlines-cutout.arch).
Bestehende Needline-Objekte mit `source`/`target` bleiben unterstützt.

Die C2-Bezeichnung `Goal` ist als Untertyp von UAF `EnterpriseGoal` verfügbar.
Beide funktionieren mit `SpecifiesGoal` und denselben C2-Regeln. Beispiel:
`Goal coverage "Increase Coverage"` und
`relation goalLink vision -> coverage "Specifies" { type SpecifiesGoal }`.
`@help types naf41-uaf Goal` und `@help connections naf41-uaf Goal` erläutern die
Abbildung. Nach einem Profilupdate auch die Profil-JSON/-Scripts neu laden.

C2 unterstützt alle drei `desires`-Ziele aus dem Cut-out auf S.90:
`DesiresCapability` (Phase → Capability), `DesiresVision` (Phase → Vision)
und `DesiresGoal` (Phase → Goal). Eine direkte Phase→Capability-Verbindung ist
nicht zwingend, wenn die Phase eine Vision oder ein Goal adressiert. Das
[C2-Beispiel](examples/naf41-enterprise-vision.arch) zeigt die Beziehungen von
S.91 als aufwärts wachsende Tree-Gruppe mit externer Capability, vollständigen
Tree und mit manueller, dem PDF ähnlicher Anordnung.
C3 erlaubt reine Generalisierungs-/Gruppierungskontexte: Nicht jede sichtbare
Capability benötigt eine eigene `CapabilityDependency`. Mindestens eine solche
Abhängigkeit bleibt im Anwendungsprofil Pflichtinhalt der View. Das entspricht
dem SAR-Kontext auf S.93, ohne Vollständigkeit aller fachlich relevanten
Abhängigkeiten automatisch behaupten zu können.
C7 behandelt `EffectivenessCriterion` und dessen Untertypen als optionale
Ergänzung ohne pauschale Pflicht zu `CharacterizesCapability`/`EvaluatesCriterion`.
Gewöhnliche AssessmentCriteria behalten die vollständige Pflichtkette.
`EvaluatesCriterion` folgt weiterhin Measure → AssessmentCriterion aus S.98.
Das [vollständige Cr-Beispiel](examples/naf41-capability-roadmap.arch) bildet
S.103 mit Increment, Horizon 2030, IOC/MOC/FOC, `aggregates` und `triggers` nach.
Es ist in der Demo als **NAFv4.1 · Capability Roadmap** verfügbar. Milestones dürfen
wie im PDF implizite Properties sein. Die neuen Phasenbeziehungen sind explizite
Anwendungsadapter; [Abbildung und Migration](profiles/naf41/CR-MAPPING.md) erklären
die Trennung von UAF/ADMBw und die korrigierte Increment-Vererbung.

S1 akzeptiert `Service` als Alias von UAF 1.0 `ServiceSpecification`,
entsprechend S.104–105. `ServiceGeneralization` führt vom spezialisierten zum
allgemeinen Service, `SatisfiesServicePolicy` vom Service zur Policy.
[Vollständiges S1-Beispiel](examples/naf41-service-taxonomy.arch), auch in der
Demo als **NAFv4.1 · Service Taxonomy**. `ServicePolicy` benötigt weiterhin
`ruleKind`; das Beispiel wählt ausdrücklich `Constraint`.

S2 unterstützt `Node` als Alias von `LogicalNode`. Seit `4.1.0-arch.34`
ist `PhysicalActiveResource` ein abstrakter Alias von `ResourcePerformer`.
Das Referenzmodell verwendet `System` mit dem geerbten Pflichtfeld
`isStandardConfiguration`. Ältere Modelle mit dem konkreten Adapter können
`naf41-uaf@4.1.0-arch.33` aus den mitgelieferten Profilskripten wählen.
Die quellgerichteten Relationen ConsumesService,
EnablesService und RealizesService sowie die Gruppierungsrelation
ServiceAggregation ergänzen das vollständige
[S2-Beispiel von S.108](examples/naf41-service-structure.arch), auch in der Demo
als **NAFv4.1 · Service Structure**. Optionale Consumer- und Provider-Rollen
können Services konsumieren oder bereitstellen und sich über
`ServiceRoleReliesOnNode` auf logische Knoten stützen. `DeliversService`
verbindet den liefernden Knoten mit dem Service.

S3 ergänzt `ServiceOperation` als Alias von ServiceMethod sowie `DataProductType`
als physischen passiven Datenprodukttyp. Das
[vollständige Beispiel von S.110](examples/naf41-service-interfaces.arch) zeigt
Operationen, einen gemeinsam verwendeten Parameter und optionale Ressourcen-
bezüge über HasServiceOperationParameter/InvolvesPhysicalResource. Vorhandene
owner-/resource-Referenzen bleiben als alternative Zuordnungen nutzbar.

Anleitung, Abbildung und offene Semantik:
[profiles/naf41/README.md](profiles/naf41/README.md). Hilfebefehl:
`@help viewpoints naf41-uaf C7`. Dies ist ein dokumentiertes Anwendungsprofil,
keine vollständige normative Konformitätsprüfung.

## Markdown und vorhandene Code-Fences

`test.md` enthält lauffähige Beispiele. `arch.renderMarkdown(markdown)` erzeugt
sicheres HTML für Überschriften, Absätze und Code-Fences einschließlich `arch`.
Der kleine Adapter ist bewusst kein vollständiger CommonMark-Parser.

Für einen vorhandenen Markdown-Renderer einfach dessen Codeblöcke rendern:

```js
arch.renderAll(); // pre > code.language-arch und [data-arch]
```

Fehler werden pro Block lesbar angezeigt. Weitere Blöcke werden weiter gerendert.
Mit `arch.min.js` und `presentation dashboard` zeigt ein so eingebetteter
Block auch **Notes**, **Download HTML** und **Download Studio**.
Bei mehreren Einbettungen kannst du jedem Block eine dauerhafte Kennung geben,
etwa `<pre data-arch-notes-key="system-review">`, oder bei `arch.render()`
bzw. `arch.renderDashboard()` die Option `notesKey` setzen. Ohne Kennung wird
die Position des Blocks im Dokument verwendet.

Relative Bildpfade beziehen sich auf die Seite, die den Block rendert. Wenn
die Markdown-Datei in einem anderen Verzeichnis liegt, setze `baseURL` beim
Rendern oder `data-arch-image-base="/docs/architecture/"` am Codeblock bzw.
einem umgebenden Element. Vorschau und Download verwenden dieselbe Basis.
Wenn der Host Bilder über `loadImage` bereitstellt, nutzen Vorschau und
Download die von dieser Funktion gelieferte Raster-Data-URL.
Schreibt der Host relative Bildpfade nach dem Rendern auf sein eigenes
Verzeichnis um, übernimmt das Dashboard diese URLs für die Downloads.
Beim Öffnen eines heruntergeladenen Dashboards oder Studios als lokale Datei
wird ein relativer Bildpfad zuerst neben dieser HTML-Datei aufgelöst. Ist dort
kein Bild verfügbar, zeigt die Vorschau die eingebettete Kopie.

## Eingebaute Hilfe

Hilfe, generierte Beschriftungen und Fehlermeldungen der Bibliothek sind auf
Englisch. Eigene Modelltexte können in jeder Sprache geschrieben werden.

Ein eigener `arch`-Block kann statt einer Architektur einen Hilfebefehl enthalten:

```arch
@help
```

Weitere Eingaben sind zum Beispiel `@help iconpacks`, `@help profiles`,
`@help types default service` oder `@help diagrams sequence`. Die Hilfe zeigt
gültige Syntax und die tatsächlich registrierten Packs/Profile als Inline-SVG.
`@help connections uaf OperationalPerformer` zeigt erlaubte eingehende und
ausgehende Relationen mit konkreten Gegenstellen und Detailbefehlen.
Der Befehl kann auch als eigene Zeile direkt innerhalb von `architecture`
stehen, zum Beispiel vor `model {}`; er zeigt dann die Hilfe statt des Diagramms.
Iconlisten unterstützen Suche und Seiten: `@help iconpacks tabler "*" 2`.
In JavaScript liefert `arch.help('iconpacks core')` denselben Inhalt als Text.
Alle Befehle und Parameter: [HELP.md](HELP.md). Die Beispieloberfläche enthält
zusätzlich die editierbare **Language reference**.

## Views zum Rendern auswählen

Ohne Auswahl wird die erste View gerendert. Im Architektur-Quelltext kannst du
alle Views oder eine geordnete Auswahl festlegen:

```arch
config { views all }
```

```arch
config { profile naf41-uaf views overview, detail }
```

Die Liste kann auch in eckigen Klammern stehen. Für genau eine View genügt
`config { views detail }`. Mehrere Views erscheinen
mit ihren Titeln untereinander innerhalb eines eigenständigen SVGs. Die Liste
bestimmt die Reihenfolge; `all` verwendet die Reihenfolge der Definitionen.
Ein konkreter API-Aufruf hat Vorrang:

```js
arch.render(container, source, { views: 'all' });
arch.render(container, source, { views: ['detail', 'overview'] });
arch.render(container, source, { view: 'detail' });
```

Priorität: `options.view` → `options.views` → `config.views` → erste View.
Im Dropdown zeigt **Configured views** die Konfiguration; einzelne Views können
weiterhin separat ausgewählt werden. SVG-Download, Markdown und `renderAll`
unterstützen die Auswahl ebenfalls. Beispiel:
[multiple-views.arch](examples/multiple-views.arch). Hilfe: `@help views`, `@help config`.

`backgroundImage "/images/site-plan.png"` in einer View setzt ein Bild hinter
das Diagramm. Elementbilder werden mit `showBackgroundImage true` in der View
oder im jeweiligen Node-Style sichtbar. Icons lassen sich separat steuern.
[Syntax und Beispiele](HELP.md#hintergrundbilder-für-views-und-elemente)

### Layout direkt im Diagramm bearbeiten

`layoutEditing true` in einer Connected-View zeigt **Original** und **Manual**
in Studio und in interaktiven Diagrammen mit `arch.min.js`, etwa Markdown-Codeblöcken,
die die Seite mit `arch.renderAll()` lädt. Wähle eine einzelne View, ziehe in
**Manual** eine Karte oder wähle eine Kante, um ihre Wegpunkte zu verschieben.
Ziehe die eckigen Griffe an Quelle und Ziel auf die gewünschte Kartenseite.
Seite und Position (0–100 %) lassen sich auch direkt eingeben. Im DSL
erscheinen sie als `from` und `to`. Ein Doppelklick auf die Kante fügt einen
Wegpunkt hinzu. Fokussierte Karten und Wegpunkte lassen sich auch mit den
Pfeiltasten verschieben.

**Snap to grid** ist standardmäßig aktiv. Karten, Wegpunkte und gezogene
Andockpunkte richten sich am Raster von 16 SVG-Einheiten aus. Schalte
**Snap to grid** für Feineinstellungen aus. Direkt eingegebene Prozentwerte
für Andockpunkte gelten exakt.

Die manuellen Anpassungen werden pro View im Browser gespeichert. Unter
**Layout DSL** kannst du eine abgeleitete View kopieren. **Add alternate view**
fügt sie im Studio zur DSL-Quelle hinzu. Karten in Tree-Gruppen und eingebetteten
Views sowie Bézier- und freie SVG-Pfade werden durch ihre Quell-View gesteuert.
[Beispiel](examples/visual-layout.arch)

## Architektur-Dashboard

**Architecture dashboard** öffnet in der Beispieloberfläche den Katalog aller
Views, Elemente und Beziehungen. Klicke auf eine Karte, Kante oder
Kantenbeschriftung, um Eigenschaften, Endpunkte und Verwendungen in anderen
Views zu sehen. **Fit** passt das Diagramm an Breite und Höhe der Fläche an
und begrenzt die Größe auf das Originalmaß. **Source** zeigt die Definition
der aktiven View mit ihren Elementen, Beziehungen und benötigten
View-Definitionen aus `extends` und `embed`. **DSL** und **JSON** bieten
Syntaxhervorhebung und **Copy source** kopiert die gewählte Fassung. Die
Ausgabe wird aus dem Modell erzeugt. Kommentare und Originalformatierung
sind daher nicht enthalten. Die Quellansicht ist auch im HTML-Export verfügbar.
Im Präsentationsmodus blättern die Pfeiltasten zwischen den Views.
**Notes** verwaltet Notizen zur Architektur und zur gerade angezeigten View.
Der Browser speichert Änderungen lokal, sofern der Speicher verfügbar ist.
Die Schaltfläche zeigt die Anzahl der Notizen. In der View-Liste öffnet
**Note** direkt die Notiz zur jeweiligen View. Der Notizdialog verlinkt auch
die übrigen vorhandenen Notizen. Beide Downloads enthalten den aktuellen Stand.

- **Download HTML** speichert den interaktiven Dashboard-Stand.
- **Download Studio** speichert eine einzelne HTML-Datei mit editierbarem
  Quelltext, Profilen, verwendeten Icons und den für das Modell eingebetteten
  Bildern. Die Datei öffnet dieselbe Dashboard-View. **Edit source** öffnet
  den Editor, der auch offline rendert und erneut exportiert.

**Export diagram** lädt die aktive Dashboard-View als SVG, draw.io (`.drawio`),
Visio (`.vsdx`) oder Excalidraw (`.excalidraw`). Im Studio stehen die Formate
neben **Export SVG** unter **Export**, zusammen mit beiden HTML-Downloads.
Bei **Configured views** exportiert Studio die ausgewählten Views in der
konfigurierten Reihenfolge. draw.io und Visio verwenden je View eine Seite,
Excalidraw ordnet sie untereinander an.

SVG erhält die Darstellung des Renderers. Die drei editierbaren Formate
übernehmen Formen, Beschriftungen und Routen als native Objekte. draw.io
erhält rechtwinklige Routen mit ihren Eckpunkten und optionaler Rundung.
Freie Kurven werden als Linienzüge übertragen. SVG-Effekte wie Filter, Masken
und komplexe Füllungen können in den editierbaren Formaten abweichen.

Die Downloads enthalten ihre Bilder. Kann Dashboard ein Bild nicht laden,
zeigt es die aufgelöste Adresse und bietet **Attach image** an. Fehlt dem
Browser beim Download der Lesezugriff, kannst du die Datei im Dialog
auswählen. Dashboard aktualisiert die Vorschau und setzt den Download fort.
Das funktioniert auch für lokale Seiten unter `file://`. Verlinkte SVG-Bilder
werden zur Einbettung als PNG gerendert. SVG und HTML behalten bereits
unterstützte Rasterformate bei. Die Exportfunktionen sind Teil von `arch.min.js`.

**Help** öffnet die integrierte Referenz mit Vor- und Zurücknavigation.
Der HTML-Export enthält die Hauptthemen und die im Modell verwendeten
Viewpoint-, Element- und Beziehungstypen.

```arch
config {
    presentation dashboard
    views overview, detail
}
```

`presentation dashboard` öffnet das Dashboard in der Studio-Vorschau und
mit `arch.min.js` auch bei `arch.render()` und `arch.renderAll()`.
Standard ist `presentation diagram`.
Die erste ausgewählte View bestimmt den Einstieg. Bei `views all` oder ohne
`views` öffnet die erste deklarierte View. Der Katalog enthält weiterhin alle
Views. Die SVG-Ausgabe verwendet die konfigurierte Auswahl und Reihenfolge.
Mit `arch.core.min.js` meldet die DOM-Ausgabe für ein Dashboard
`ARCH_STUDIO_REQUIRED`. `{ presentation: 'diagram' }` rendert das Modell als
Diagramm. Validierung und SVG-Export bleiben für dasselbe Dokument verfügbar.

```js
arch.renderDashboard(container, source, { view: 'overview' });
const html = arch.renderDashboardToHTML(source);
const editableHTML = await arch.renderStudioToHTML(source); // Browserbundle arch.min.js
const report = arch.architectureReport(source, {
  validation: 'strict', checkRendering: true
});
```

Mit `represents MODEL_ID` in einer View verknüpfst du ein Modellelement mit dem
betreffenden Diagramm. Das Dashboard zeigt diese Verknüpfung in beide Richtungen.
In JSON lautet der View-Schlüssel `"represents"`.

Der Report enthält für jede View die fachliche Auswahl, die für die Darstellung
projizierten Elemente und Beziehungen sowie Validierungsmeldungen.
`checkRendering` prüft den SVG-Export aller Views. Für die Überprüfung einer
Datei im Terminal verwenden die Befehle standardmäßig die strikte Validierung.

```sh
node scripts/architecture-report.mjs model.arch
node scripts/architecture-report.mjs model.arch --vim
node scripts/architecture-report.mjs model.arch --html > dashboard.html
```

`--draft` aktiviert die Teilvorschau mit Hinweisen zu ausgelassenen Deklarationen.
Die HTML-Ausgabe verwendet die Teilvorschau, damit verfügbare Views sichtbar bleiben.
In Vim lädt `:cexpr system('node scripts/architecture-report.mjs ' . shellescape(expand('%:p')) . ' --vim')`
die geprüften Meldungen in die Quickfix-Liste, sofern `errorformat` das Format
`%f:%l:%c: %t: %m` enthält.

Für kompakte Layouts kannst du `row a, b, c { gap 32 align center }` oder
`column [a, b, c] { gap 24 align left }` verwenden. Die erste Karte wird zum
Anker, und die folgenden Karten übernehmen den angegebenen Abstand. Mit
`routes { avoidObstacles true }` sucht arch.js freie Korridore für automatische
orthogonale oder gerundete Routen und weicht bei automatischen Labels auf freie
Positionen aus, sofern eine passende Position verfügbar ist.

## Agent Skill für Architektur aus Freitext

[`archjs-modeler`](skills/archjs-modeler/SKILL.md) führt von einer
Architekturbeschreibung zur editierbaren `.arch`-Datei. Der Agent modelliert
Elemente und Beziehungen einmal, wählt passende Views und prüft sie mit der
installierten arch.js-Version. Das Skill-Verzeichnis enthält Anleitungen für
Profilwahl und Layout sowie einen Node-Helfer für Hilfe, Validierung, SVG
und Dashboard.

Kopiere das gesamte Verzeichnis `skills/archjs-modeler` an einen vom Agenten
unterstützten Ort. Projektlokale Beispiele sind `.claude/skills/` für
Claude Code, `.opencode/skills/` für OpenCode und `.gemini/skills/` für
Gemini CLI. ChatGPT kann den Skill in Umgebungen mit Skill-Upload verwenden.
Für die technische Prüfung braucht der Helfer Zugriff auf die lokale
arch.js-Distribution. Ohne Runtime kann der Agent die DSL erstellen und
den Prüfstatus offen angeben.
[Agent Skills](https://agentskills.io/specification) ·
[Claude Code](https://code.claude.com/docs/en/skills) ·
[OpenCode](https://opencode.ai/docs/skills/) ·
[Gemini CLI](https://geminicli.com/docs/cli/skills/) ·
[ChatGPT](https://help.openai.com/en/articles/20001066-skills-in-chatgpt)

## JSON-Icons

Bootstrap, Lucide und Tabler sind vollständig heruntergeladen und integriert:

| Pack | Icons und Aliasnamen | JSON |
| --- | ---: | --- |
| Bootstrap Icons | 2.090 | [bootstrap.json](icons/bootstrap.json) |
| Lucide | 2.377 | [lucide.json](icons/lucide.json) |
| Tabler Icons | 6.788 | [tabler.json](icons/tabler.json) |

In `studio.html` zeigt die Icongalerie die drei Zeichenstile. Das Beispiel
**Three icon libraries** verwendet alle drei Packs im Architekturmodell.
Die Galerie verlinkt die direkt registrierbaren JSON-Dateien zum Download.

```html
<script src="arch.core.min.js"></script>
<script src="icons/iconpacks.js"></script>
```

```arch
service cloud "Cloud" { icon bootstrap.cloud }
application portal "Portal" { icon lucide.app-window }
person customer "Kunde" { icon tabler.user }
```

Das zusätzliche Script lädt alle Packs lokal, auch über `file://`. Die schlanke
Bibliothek enthält weiterhin nur `core`; einzelne externe Packs lassen sich
alternativ über HTTP als JSON laden und registrieren. Originale, Lizenzen,
Prüfsummen, Versionsstände und Reproduktionsbefehle: [icons/README.md](icons/README.md).

Das eingebaute `core`-Pack enthält Icons für alle Templates sowie `cloud`,
`shield` und `globe`. Ein eigenes Pack kann als Objekt registriert werden:

```js
const pack = await (await fetch('./icons/example.json')).json();
arch.registerIconPack('brand', pack);
// DSL: service edge "Edge" { icon brand.cloud }
```

Fetch benötigt einen HTTP-Server; das Pack kann alternativ direkt als JS-Objekt
übergeben werden. `registerIconPack()` akzeptiert sowohl konvertierte
arch.js-Packs als auch originale Iconify-JSONs mit `body`, einschließlich
farbiger Logos, Gradienten und Alias-Transformationen. Dein bestehender
Iconpack-Loader kann die Originaldateien direkt übergeben; eine Konvertierung
ist nicht mehr nötig. [Details und Grenzen](icons/README.md).
Format und vollständige API: [SPEC.md](SPEC.md).

## Node.js und Entwicklung

```js
import { parse, renderToString } from './src/arch.js';
const model = parse(source);
const svg = renderToString(model, { view: 'detail', theme: 'dark' });
```

Wenn eine Integration SVG und Layoutdaten gemeinsam benötigt, liefert
`renderDiagram(sourceOrModel, options)` beides als `{ graph, svg }` aus einem
Layoutdurchlauf. [Interne Architektur und Benchmarks](ARCHITECTURE.md)

Für Hilfe, Dashboard oder Architekturberichte aus Node importiere
`./src/arch.studio.js`.

Voraussetzung Node.js >=22. Browserbundles sind eigenständig. Direkte Node-
Importe verwenden die gepinnten XML-/SVG-Pakete aus `dependencies`;
Build-/Browser-Testwerkzeuge bleiben Entwicklungsabhängigkeiten.

```sh
npm ci
npx playwright install chromium
npm run check
```

Einzelne Schritte: `npm run build`, `npm test`, `npm run test:browser`.
Der Build erzeugt `arch.core.min.js`, `arch.min.js`, `demo/examples.js` sowie die drei
konvertierten Iconpack-JSONs und `icons/iconpacks.js`. Quellen liegen
unter `src/`, Beispielmodelle unter `examples/`, Profile unter `profiles/`.
Der Build erzeugt auch die UAF-/NAF-JSON-Profile mit Abdeckungsnachweis sowie
die lokalen Registrierungsscripts `profiles/profiles.js` und
`profiles/{enterprise-demo,uaf,naf4-uaf,naf41-uaf}.js`. Quell-XMI und Referenz-PDFs sind
lokal enthalten und per SHA-256 festgeschrieben; normale Builds benötigen kein Netz.
Browser-Screenshots landen unter
`test-results/`. Details, Entscheidungen und Prüfergebnisse:
[SPEC.md](SPEC.md), [PROGRESS.md](PROGRESS.md).

## Weitere Diagrammtypen

Neben dem Knoten-Kanten-Renderer sind acht weitere Darstellungen
enthalten: Tree/Taxonomie, Sequenz, Zustand, Aktivität/Swimlanes, Matrix, Capability Map/Heatmap,
Zeitachse/Gantt und Klassenansicht mit Detailbereichen und Ports.

Aktivitätsdiagramme ordnen Swimlane-Knoten nach den im Profil gekennzeichneten
Ablaufkanten an. `layout model` wählt die Deklarationsreihenfolge.
[DIAGRAMS.md](DIAGRAMS.md#aktivität--swimlanes-activity)

Eine Taxonomie wird automatisch mit zentrierten Eltern über ihren Kindern
angeordnet; Generalisierungen behalten ihre Richtung vom Kind zum Elternteil:

```arch
view c1 "C1" {
    viewpoint C1
    diagram tree {
        relations [CapabilityGeneralization]
        orientation down
    }
}
```

`place` und `route` entfallen in dieser View. `direction down|up|left|right`
(Alias `orientation`) legt die Wachstumsrichtung fest;
`parentDirection auto|source|target` bestimmt den Eltern-Endpunkt.
`levelGap`, `siblingGap`, `showLabels` und `curve` steuern die Darstellung.
Mehrere Bäume und einzelne Nodes sind möglich. Zyklen, mehrere Eltern pro Node,
parallele Hierarchiebeziehungen und bidirektionale Hierarchien werden abgewiesen.
Andere Beziehungen lassen sich über `relations` filtern oder per `display none`
ausblenden. Nodes unterstützen ihre vorhandenen Styles. In der Demo:
**Capability taxonomy**, Quelle: [taxonomy.arch](examples/taxonomy.arch).
Hilfe: `@help diagrams tree`.

Für gemischte Ansichten kann eine Connected-View einzelne Trees enthalten:

```arch
tree hierarchy {
    nodes [horizon, vision, manpower, coverage, response]
    direction up
}
place hierarchy at (300, 0)  // optional: gesamte Gruppe
place maritime at (0, 250)  // optional: externe Karte
```

Mehrere Gruppen mit eigener Richtung sind möglich. Die übrigen Nodes und
Beziehungen bleiben erhalten und frei positionierbar; ohne `place` werden sie
automatisch angeordnet. Mitglieder werden ausschließlich durch den Tree
positioniert. Gruppen sind unsichtbare Layoutbereiche, keine Modell-Packages.
Syntax und Grenzen: [DIAGRAMS.md](DIAGRAMS.md), Hilfe: `@help views`.

`place` unterstützt auch Koordinatenreferenzen mit `+`, `-`, `*` und `/`:

```arch
place maritime at (coverage.x + 20, vision.y - 40)
place maritime at (hierarchy.x - maritime.width - 80, vision.centerY - maritime.height / 2)
```

Verfügbar sind `.x`, `.y`, `.width`, `.height`, `.right`, `.bottom`, `.centerX`
und `.centerY` sichtbarer Nodes oder Tree-Gruppen derselben View. Automatische
Tree-Mitglieder sind ebenfalls referenzierbar. Die Reihenfolge der `place`-Zeilen
ist beliebig; Zirkelbezüge werden mit ihrer Koordinatenkette gemeldet.
Automatisches Layout erfolgt zuerst, Referenzpositionierung danach, Kantenrouting
zuletzt. Manuelle Ergebnisse lösen keine erneute Kollisionsvermeidung aus.
JSON erhält Ausdrücke als Strings. Details: `@help routing`.
Punktrechnung geht vor Strichrechnung; Klammern sind möglich. Division durch null
und nichtendliche Rechenergebnisse werden als Fehler gemeldet.

Auch `via` akzeptiert diese Berechnungen:

```arch
route requires {
    from left to right
    via (vision.x - 40, vision.centerY),
        (maritime.right + 40, maritime.centerY)
    curve rounded
}
```

Das funktioniert ebenfalls in `routes`-Vorgaben und bei Zuordnungslinien wie
`route information -> requires`. Die Punkte verwenden die endgültigen absoluten
Diagrammkoordinaten, auch innerhalb von Packages. JSON bewahrt die Ausdrücke
als Strings. Auch Endpunkttupel wie `from (vision.right, maritime.centerY)`
und Labelpunkte können mit den endgültigen Positionen und Größen rechnen.

In `studio.html` zeigt **Seven diagram renderers** alle sieben Ansichten.
Eine View wählt beispielsweise `diagram sequence { messages [request, response] }`.
Syntax, Konfiguration und genaue Grenzen: [DIAGRAMS.md](DIAGRAMS.md).

Properties auf normalen Karten erlauben weiterhin freie Positionierung und Routing:

```arch
propertyFields [expression, unit, value]
style timeToFind { propertyFields [expression] width 340 }
place timeToFind at (0, 0)
place elapsed at (timeToFind.x, timeToFind.bottom + 80)
```

Das sind Anweisungen innerhalb einer Connected-View für vorhandene Nodes.
Die Auswahl gilt auch für Tree-Karten und Package-Header. Jede Karte zeigt
vorhandene Werte, einschließlich 0, false und Listen. Node-Style überschreibt
View-Auswahl, diese das Diagramm; `propertyFields []` leert die Auswahl.

Class-Karten behalten ihre gegliederten Bereiche und unterstützen ebenfalls
`place`, berechnete Koordinaten und Mindestgrößen:

```arch
diagram class { propertyFields [expression, unit, value] }
place timeToFind at (0, 0)
place elapsed at (timeToFind.right + 80, timeToFind.y)
```

Class-Ports bewegen sich mit ihrem Owner; Details werden nicht einzeln platziert.
Class-Kanten bleiben automatisch. `route`/`routes`/`via`, Tree-Gruppen und grafische
Zuordnungslinien bleiben Connected vorbehalten. Vollständiges C5-Beispiel mit
beiden Varianten: [property-fields.arch](examples/property-fields.arch).
Hilfe: `@help styles`, `@help diagrams class`.
Weiterführende Funktionen stehen in [ROADMAP.md](ROADMAP.md).

## Grenzen

Das deterministische Schichtenlayout eignet sich für kleine bis mittlere
Architekturansichten. Es optimiert Kantenkreuzungen nicht global. Für präzise
Kompositionen stehen manuelle Koordinaten, Ports, Wegpunkte und SVG-Pfade bereit.
Maximal 1000 Elemente, 4000 Beziehungen und 32 Package-Ebenen pro DSL-Dokument.
Diese Parsergrenzen sind keine Leistungszusage. Keine vollständige
NAF-/UAF-/ArchiMate-/UML-Implementierung, kein nativer PNG-/PDF-Export, keine
DSL-Modulimports und kein mitgelieferter Rendering-CLI. Die Oberfläche speichert
Änderungen nur während der Sitzung; Quelltext zum Aufbewahren herunterladen.

`validate()` prüft Modell- und Viewregeln; Icons und freie SVG-Pfade können erst
beim Rendern fehlschlagen. `renderAll` isoliert Fehler pro Codeblock;
`renderToString`, `render` und `renderMarkdown` reichen Fehler an den Aufrufer
weiter. Einbettungen sollten sie abfangen. Details: [SPEC.md](SPEC.md).
Vollständige Einordnung und Alternativen: [COMPARISON.md](COMPARISON.md).

Gemeinsame Kantenabschnitte lassen sich in Connected-Views aktivieren:

```arch
routes { sharePath stereotypes }
route special { sharePath none }
```

`stereotypes` bündelt nur exakt gleiche Relationstypen mit gemeinsamem Start-
oder Zielknoten; `all` erlaubt auch verschiedene Typen mit kompatibler Darstellung.
Standard ist `none`. Die Bündelung funktioniert auch in benannten Tree-Gruppen,
behält einzelne Labels/Icons und benötigt freien Platz. Manuelle `via`/`path`
und `straight`/`bezier` bleiben unabhängig; gemeinsame Junctions sind rechtwinklig.
Siehe [C8-Beispiel](examples/shared-paths.arch) und `@help routing`.
Das Profil `naf41-uaf` akzeptiert darin `Constraint` entsprechend S.101 der
NAFv4.1 als Untertyp von `StrategicConstraint`.

Andockpositionen sind auf allen vier Knotenseiten als Dezimalwert oder Bruch
möglich und folgen dem Knoten beim Verschieben oder Ändern seiner Größe:

```arch
route hasLocation { from bottom 1/2 to left 0.25 curve rounded }
route data -> pickup { from right 1/4 to 1/2 }
```

`top`/`bottom` zählen von links nach rechts, `left`/`right` von oben nach unten,
jeweils im Bereich 0–1. Ohne Wert gilt die Mitte. Bei Zuordnungspfeilen ist `to`
weiterhin eine Position entlang der Relation. Gilt auch für `routes`-Vorgaben;
konkrete Endpunkte ersetzen Seite und Position zusammen. Details: `@help routing`,
[HELP.md](HELP.md) und [JSON.md](JSON.md).

Linienstile für Connected-Routen (auch benannte Tree-Gruppen) sind viewlokal:

```arch
routes { color "#64748b" width 2 dasharray [8, 4] }
route cr.6 { color red width 3 dasharray none }
```

Einzelrouten überschreiben Vorgaben feldweise. Linie und Pfeilspitzen werden
gemeinsam gefärbt; Label-/Iconfarben bleiben erhalten. `dasharray none` macht
die Linie durchgezogen. Zuordnungslinien unterstützen dieselben Felder.
Unterschiedliche Farben/Breiten/Muster verhindern gemeinsame `sharePath`-Abschnitte.
[Beispiel](examples/route-styles.arch), Demo **Route line styles**, `@help routing`.

S4 unterstützt seit Profilrevision 4.1.0-arch.14 sowohl das vollständige Beispiel
auf S.112 als auch die Beziehungsmuster des Cut-outs auf S.111. Teilfunktionen
werden über ausgewählte Aggregationsvorfahren einem Service zugeordnet.
Provider/Consumer sind explizite Kontextrollen. Beispiele:
[Service Functions](examples/naf41-service-functions.arch),
[S4 Cut-out](examples/naf41-service-functions-cutout.arch). Typen und Grenzen:
[Profilbeschreibung](profiles/naf41/README.md#s4-functions-aggregation-and-service-context-pp111112).

S5 unterstützt seit Profilrevision 4.1.0-arch.15 auch objektifizierte
ServiceStateTransition-Elemente mit Ereignis-Triggern und beschrifteter
Zuordnung zur Übergangskante. Beispiel: [Service States](examples/naf41-service-states.arch),
[Cut-out](examples/naf41-service-states-cutout.arch). Alte kompakte Kanten bleiben gültig.

S6 unterstützt seit Profilrevision 4.1.0-arch.16 objektifizierte
ServiceInteraction-Nachrichten auch im Sequence-Renderer, mit optionalem
Kontextbereich und Sortierung über orderAttribute. Beispiele:
[Service Sequence](examples/naf41-service-sequence.arch) und
[S6 Cut-out](examples/naf41-service-sequence-cutout.arch).

Views lassen sich wiederverwenden: `extends s3` übernimmt Auswahl und
Darstellung mit lokalen Ergänzungen/Overrides. `embed s3` bettet die View als
verschiebbare Gruppe ein; `embed s3 as interfaces {frame true}` ergänzt Alias
und sichtbaren Rahmen. Positionierung: `place interfaces at (0,0)`.
[Details und Grenzen](HELP.md#views-wiederverwenden-extends-und-embed),
[Beispiel](examples/view-reuse.arch).

Routenlabels können berechnet oder entlang der Route positioniert werden:
`label (source.centerX, source.y - 20)`, `label 0.3` oder
`label 0.5 offset 20`. Der feste Offset ist ein Abstand entlang des Pfads;
negative Werte gehen zurück zur Quelle. Details: `@help routing`,
[Beispiel](examples/label-positions.arch).

S7 unterscheidet bekannte, ausgeblendete Pflichtzuordnungen (`!`) von noch nicht
modellierten Zuordnungen (`?`). Die zweite Kategorie ist eine offene
Vollständigkeitsprüfung, kein bewiesener Kardinalitätsfehler. Connected/Tree
markieren die Karten; der Footer erklärt die Hinweise. Für einen bereinigten
Export: `config {showValidation false}` oder API `{showValidation:false}`.
Die Validierung bleibt aktiv. [Beispiel](examples/mapping-review.arch),
[Details](HELP.md#prüfmarkierungen-für-ressourcenzuordnungen).
