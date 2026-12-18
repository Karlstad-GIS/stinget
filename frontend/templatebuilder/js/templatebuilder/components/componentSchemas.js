import { getBackgroundOptions, getOverlayOptions } from '../mapSettingsEditor.js';

export const COMPONENT_SCHEMAS = {
  gallery: {
    type: 'gallery',
    defaultKey: 'bilder',
    title: '🖼️ Bildgalleri',
    description: 'Visar en samling bilder i ett responsivt rutnät med lightbox.',
    fields: [
      {
        key: 'key',
        label: 'Bilder-egenskap (array):',
        type: 'string',
        placeholder: 't.ex. bilder eller primar_bild',
        description: 'Sökvägen till bild-arrayen i datat.',
        droppable: true,
        required: true
      },
      {
        key: 'srcKey',
        label: 'URL/Sökvägs-fält:',
        type: 'string',
        placeholder: 't.ex. sokvag eller url',
        default: 'sokvag',
        description: 'Egenskapen i varje bildobjekt som innehåller bildens URL eller relativa sökväg.'
      },
      {
        key: 'urlPrefix',
        label: 'URL-prefix (valfritt):',
        type: 'string',
        placeholder: 't.ex. https://media.example.com/bilder/',
        description: 'Prefix som läggs till före relativa bildsökvägar.'
      },
      {
        key: 'captionKey',
        label: 'Bildtext-fält (valfritt):',
        type: 'string',
        placeholder: 't.ex. beskrivning eller rubrik',
        description: 'Egenskap som används för texten under bilden.'
      },
      {
        key: 'columns',
        label: 'Kolumner:',
        type: 'select',
        options: [
          { value: 'auto', label: 'Auto (Fyller ut bredden)' },
          { value: '1', label: '1 (Lista)' },
          { value: '2', label: '2 kolumner' },
          { value: '3', label: '3 kolumner' },
          { value: '4', label: '4 kolumner' },
          { value: '5', label: '5 kolumner' },
          { value: '6', label: '6 kolumner' }
        ],
        default: 'auto'
      },
      {
        key: 'srcTemplate',
        label: 'URL-mall (valfritt):',
        type: 'string',
        placeholder: 't.ex. https://media.example.com/{{src}}',
        description: 'Bygger bildens URL från mallen; {{src}} är värdet ur URL-fältet. Går före URL-prefix.'
      },
      {
        key: 'captionTemplate',
        label: 'Bildtextmall (valfritt):',
        type: 'string',
        placeholder: 't.ex. {{titel}} ({{sortering}})',
        description: 'Bildtext byggd av bildobjektets egenskaper. Används när inget bildtext-fält är angivet.'
      },
      {
        key: 'title',
        label: 'Rubrik (valfritt):',
        type: 'string',
        description: 'Rubrik ovanför galleriet.'
      },
      {
        key: 'showTitle',
        label: 'Visa rubrik',
        type: 'boolean',
        default: true
      },
      {
        key: 'emptyText',
        label: 'Text när bilder saknas:',
        type: 'string',
        placeholder: 'Inga bilder att visa'
      },
      {
        key: 'hideIfEmpty',
        label: 'Dölj om inga bilder',
        type: 'boolean',
        default: false
      },
      {
        key: 'lightbox',
        label: 'Zoom / Lightbox',
        type: 'boolean',
        default: true
      },
      {
        key: 'target',
        label: 'Mållänk (target, t.ex. #fastighet):',
        type: 'string',
        placeholder: 't.ex. #fastighet',
        description: 'Länkar bilden till en sektion eller id på sidan vid klick istället för lightbox.'
      },
      {
        key: 'maxWidth',
        label: 'Maxbredd (t.ex. 400px):',
        type: 'string',
        placeholder: 't.ex. 400px',
        description: 'Begränsar galleriets bredd så att få bilder inte fyller hela sidan.'
      }
    ]
  },

  kpi: {
    type: 'kpi',
    title: '📊 Nyckeltal / KPI',
    description: 'Visar framhävda siffror och nyckeltal i färgkodade kort.',
    isCustomRenderer: true
  },

  html: {
    type: 'html',
    title: '📄 HTML / Text',
    description: 'Fri HTML eller formaterad text med variabelmallar.',
    isCustomRenderer: true
  },

  map: {
    type: 'map',
    title: '🗺️ Kartbild (OpenLayers)',
    description: 'Interaktiv eller statisk karta som visualiserar geometri med valbar WMS-bakgrund.',
    fields: [
      {
        key: 'key',
        label: 'Geometri (valfritt):',
        type: 'string',
        placeholder: 'tomt = objektets geometry, annars bbox',
        description: 'Tomt: objektets egen geometry, annars dess bbox. $geometry / $bbox väljer en av dem. En egenskap (släpp från trädet) kan innehålla GeoJSON eller en bbox-lista.',
        droppable: true
      },
      {
        key: 'title',
        label: 'Rubrik (valfritt):',
        type: 'string',
        description: 'Visas som kartans beskrivning/rubrik.'
      },
      {
        key: 'baseLayer',
        label: 'Bakgrund:',
        type: 'select',
        options: () => [{ value: '', label: 'Standard (se Kartor i Rapportinställningar)' }, ...getBackgroundOptions()],
        default: ''
      },
      {
        key: 'overlays',
        label: 'Överlägg på denna karta:',
        type: 'checklist',
        options: getOverlayOptions
      },
      {
        key: 'height',
        label: 'Karthöjd (px):',
        type: 'number',
        default: 320,
        min: 150,
        max: 800
      },
      {
        key: 'zoom',
        label: 'Standard zoom:',
        type: 'number',
        default: 15,
        min: 1,
        max: 20
      },
      {
        key: 'interactive',
        label: 'Interaktiv pan / zoom',
        type: 'boolean',
        default: true
      }
    ]
  }
};

