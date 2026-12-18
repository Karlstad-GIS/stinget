const isArray = (d) => d.type === 'array';
const usesInspector = (d) => isArray(d) && ['auto', 'inspector', undefined, ''].includes(d.arrayLayout);
const inBento = (_d, ctx) => ctx?.sectionLayout === 'bento';
const inSplit = (_d, ctx) => ctx?.sectionLayout === 'split';
const usesGrid = (d, ctx) => d.tableLayout === 'grid' || d.layout === 'grid' || ctx?.sectionLayout === 'grid';

export const SECTION_SETTINGS = [
  { prop: 'associatedSchemaKey', type: 'service', label: 'Tjänst (datakälla): ', tip: 'API-tjänst som sektionen hämtar data ifrån. Välj "(Ingen / Global översikt)" för dashboards som blandar data.' },
  { prop: 'isOpen', type: 'check', default: true, label: 'Utfälld', tip: 'Om sektionen ska vara utfälld som standard i rapporten.' },
  { prop: 'showTitle', type: 'check', default: true, label: 'Visa rubrik', tip: 'Om sektionens rubrik ska visas i rapporten.' },
  { prop: 'layout', type: 'select', rerenderOnChange: true, label: 'Sektionslayout: ', tip: 'Hur sektionens grupper placeras (staplat, rutnät med spaltbredd, tvåspalt eller kompakt kortrutnät).', schema: { path: 'definitions.SectionNode.properties.layout.enum', category: 'sectionLayout', default: 'default' } },
  { prop: 'name', type: 'text', advanced: true, label: 'Sektionsnamn (ID): ', tip: 'Unikt ID som används för navigering och länkar.', placeholder: 'unikt_id' },
  { prop: 'expandable', type: 'check', default: false, advanced: true, label: 'Hopfällbar', tip: 'Tillåter användaren att fälla ihop och expandera sektionen med en pil.' },
  { prop: 'frameless', type: 'check', default: false, advanced: true, label: 'Utan ram', tip: 'Tar bort kortram, marginaler och bakgrund. Bra för dashboards och KPI-översikter.' },
  { prop: 'arrayTitle', type: 'text', advanced: true, label: 'Listrubrik: ', tip: 'Valfri extra rubrik som visas ovanför listelementen.' },
  { prop: 'arrayLayout', type: 'select', advanced: true, label: 'Listvisning: ', tip: 'Hur elementen i en lista visas (automatisk, kort i följd, sidolista med detaljvy, utfällbara rader eller sidopanel).', schema: { path: 'definitions.SectionNode.properties.arrayLayout.enum', category: 'arrayLayout', default: 'auto' } },
  { prop: 'inspectorThreshold', type: 'number', default: 4, advanced: true, label: 'Tröskelvärde (meny): ', tip: 'Minsta antal element (standard 4) för att aktivera inspektörsmenyn vid auto eller inspector.' },
  { prop: 'titleField', type: 'text', advanced: true, label: 'Titel-attribut: ', tip: 'Egenskap i elementen som används som rubrik i inspektörslistan (t.ex. beteckning).', placeholder: 't.ex. namn eller beteckning' }
];

export const GROUP_SETTINGS = [
  { prop: 'isOpen', type: 'check', default: true, label: 'Utfälld', tip: 'Om gruppen ska vara utfälld som standard i rapporten.' },
  { prop: 'showTitle', type: 'check', default: true, label: 'Visa rubrik', tip: 'Visar gruppens rubrik ovanför fälten.' },
  { prop: 'type', type: 'arrayKey', label: 'Lista (array)', tip: 'Gruppen upprepas för varje objekt i en lista. Släpp en egenskap i nyckelfältet.' },
  { prop: 'arrayLayout', type: 'select', visibleIf: isArray, label: 'Listvisning: ', tip: 'Hur elementen i listan visas (automatisk, tabell, kort i följd, sidolista med detaljvy, utfällbara rader eller sidopanel).', schema: { path: 'definitions.GroupNode.properties.arrayLayout.enum', category: 'arrayLayout', default: 'auto' } },
  { prop: 'tableLayout', type: 'select', visibleIf: (d) => !(isArray(d) && d.arrayLayout === 'table'), label: 'Tabellayout: ', tip: 'Fältens orientering: row (radvis), column (kolumnvis), grid (rutnät) eller inline.', schema: { path: 'definitions.GroupNode.properties.tableLayout.enum', category: 'tableLayout', default: 'row' } },
  { prop: 'expandable', type: 'check', default: false, advanced: true, label: 'Hopfällbar', tip: 'Tillåter användaren att fälla ihop och expandera gruppen.' },
  { prop: 'frameless', type: 'check', default: false, advanced: true, label: 'Utan ram', tip: 'Tar bort kortram och marginaler för denna grupp.' },
  { prop: 'arrayTitle', type: 'text', advanced: true, visibleIf: isArray, label: 'Listrubrik: ', tip: 'Valfri extra rubrik för listan.' },
  { prop: 'showArrayTitle', type: 'check', default: true, advanced: true, visibleIf: isArray, label: 'Visa listrubrik', tip: 'Visar rubriken på varje listobjekt.' },
  { prop: 'hideIfEmpty', type: 'check', default: false, advanced: true, visibleIf: isArray, label: 'Dölj om tom', tip: 'Döljer hela gruppen när listan saknar poster.' },
  { prop: 'titleField', type: 'text', advanced: true, visibleIf: isArray, label: 'Titel-attribut: ', tip: 'Fält i objekten som visas som rubrik, t.ex. i inspektörslistan.', placeholder: 't.ex. namn eller beteckning' },
  { prop: 'inspectorThreshold', type: 'number', default: 4, advanced: true, visibleIf: usesInspector, label: 'Tröskelvärde (meny): ', tip: 'Minsta antal element (standard 4) för att aktivera inspektörsmenyn.' },
  { prop: 'span', type: 'select', advanced: true, visibleIf: inBento, label: 'Spaltbredd: ', tip: 'Gruppens bredd i sektioner med rutnät (12 kolumner).', options: [['', 'Automatisk'], ['4', '1/3'], ['6', '1/2'], ['8', '2/3'], ['12', 'Full bredd']] },
  { prop: 'columns', type: 'select', advanced: true, visibleIf: usesGrid, label: 'Kolumner (kortrutnät): ', tip: 'Antal kolumner när tabellayouten är kortrutnät.', options: [['', '2'], ['3', '3'], ['4', '4']] },
  { prop: 'pane', type: 'select', advanced: true, visibleIf: inSplit, label: 'Placering (tvåspalt): ', tip: 'Var gruppen hamnar i sektioner med tvåspalt.', options: [['', 'Huvudyta'], ['sidebar', 'Sidopanel']] }
];
