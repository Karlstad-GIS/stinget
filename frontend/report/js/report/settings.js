import { normalizeMap } from './mapConfig.js';

const DEFAULTS = {
  quickFilter: true,
  startView: 'list',
  brandTitle: 'Rapport',
  brandSubtitle: '',
  logoUrl: '',
  accentColor: '',
  printTitle: 'Rapport',
  printSubtitle: '',
  entityParam: 'fastighet',
  entityLabel: 'Fastighet',
  quickFacts: [],
  exports: []
};

// Samma regler används av rapporten och byggaren, så att ett värde tolkas likadant på båda håll.
export const isSafeLogoUrl = (v) => typeof v === 'string' && /^(https:\/\/|data:image\/(png|jpeg|gif|webp);base64,|(?!\/\/)\.{0,2}\/?[\w\-./]+$)/i.test(v.trim());
export const isHexColor = (v) => typeof v === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v.trim());

export function getSettings(tpl) {
  const s = { ...DEFAULTS, ...(tpl?.settings || {}) };
  if (!isSafeLogoUrl(s.logoUrl)) s.logoUrl = '';
  if (!isHexColor(s.accentColor)) s.accentColor = '';
  s.map = normalizeMap(s.map);
  return s;
}
