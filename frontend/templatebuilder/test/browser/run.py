"""Browsertester för byggaren och rapporten (Playwright, Chromium).

Körs med `npm run test:browser` (kräver: pip install playwright && playwright install chromium).
Servern startas av testet självt. Byggartesterna läser config/schemas/template.schema.json
(ligger utanför git) och hoppas över om den saknas.
"""
import functools
import http.server
import json
import pathlib
import sys
import threading
import traceback

from playwright.sync_api import sync_playwright

BUILDER_DIR = pathlib.Path(__file__).resolve().parents[2]
ROOT = BUILDER_DIR.parent
REPORT_DIR = ROOT / 'report'
FIXTURE = BUILDER_DIR / 'test' / 'fixtures' / 'roundtrip.json'
HAS_SCHEMA = (REPORT_DIR / 'config' / 'schemas' / 'template.schema.json').exists()


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def start_server():
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f'http://127.0.0.1:{server.server_port}'


class Session:
    """En sida med JS-felloggning. Testet misslyckas om något JS-fel har uppstått."""

    def __init__(self, browser, base, width=1500):
        self.base = base
        self.errors = []
        self.page = browser.new_page(viewport={'width': width, 'height': 1000}, accept_downloads=True)
        self.page.on('pageerror', lambda e: self.errors.append(str(e)))
        self.page.on('console', lambda m: self.errors.append(m.text)
                     if m.type == 'error' and 'Failed to load resource' not in m.text else None)

    def open_builder(self):
        self.page.goto(f'{self.base}/templatebuilder/templatebuilder.html', wait_until='networkidle')
        self.page.evaluate('() => localStorage.clear()')
        self.page.reload(wait_until='networkidle')
        return self.page

    def import_template(self, path):
        self.page.set_input_files('#import-config-file-input', str(path))
        self.page.wait_for_timeout(800)

    def exported_template(self):
        self.page.click('#tab-json-btn')
        self.page.wait_for_timeout(400)
        text = self.page.evaluate("() => document.querySelector('#json-view-wrapper textarea, #json-view-wrapper pre')?.value"
                                  " || document.querySelector('#json-view-wrapper')?.innerText")
        return next(iter(json.loads(text).values()))


def open_pane(page, name):
    """Öppnar mallpanelen på en flik (utseende, rapport, kartor, snabbfakta, export)."""
    if page.locator('.template-panel-body').is_hidden():
        page.click('#template-panel-toggle')
    page.click(f'[data-pane-tab="{name}"]')


def add_to(page, scope, text):
    """Väljer ett alternativ i menyn "+ Lägg till" för en grupp (scope = CSS-väljare, t.ex. '.config-section')."""
    page.locator(f'{scope} .add-menu .dropdown-toggle').first.click()
    page.locator(f'{scope} .add-menu .dropdown-item', has_text=text).first.click()


def open_item_menu(page, scope):
    page.locator(f'{scope} .item-menu .dropdown-toggle').first.click()


# ---------- byggaren ----------

def test_import_export_roundtrip(s):
    """Allt som rapporten läser ska överleva import → export oförändrat."""
    s.open_builder()
    s.import_template(FIXTURE)
    expected = next(iter(json.loads(FIXTURE.read_text(encoding='utf-8')).values()))
    out = s.exported_template()
    for key in ('pageLayout', 'defaultStyle', 'defaultDisposition', 'settings'):
        assert out.get(key) == expected[key], (key, out.get(key))
    assert out['sections'][0]['groups'][0] == expected['sections'][0]['groups'][0]
    assert out['sections'][0]['showTitle'] is False and out['sections'][0]['layout'] == 'split'


def test_group_settings_panel(s):
    """Listinställningar visas bara för listor, och värdena hamnar i exporten och i "Spara Modul"."""
    p = s.open_builder()
    p.click('#add-page-btn')
    p.click('text=+ Lägg till grupp')
    p.locator('.config-section .toggle-settings-btn').first.click()
    panel = p.locator('.config-section .settings-container').first
    visible = lambda: p.evaluate("() => [...document.querySelectorAll('.config-section .option-item')]"
                                 ".filter(e => e.style.display !== 'none').map(e => e.querySelector('label')?.textContent.trim())")
    assert not any('Titel-attribut' in (v or '') for v in visible())
    panel.locator('input[id$="-type"]').check()
    assert any('Titel-attribut' in (v or '') for v in visible())

    p.locator('.config-section .advanced-settings summary').first.click()
    panel.locator('select[id$="-span"]').select_option('6')
    panel.locator('select[id$="-tableLayout"]').select_option('grid')
    panel.locator('input[id$="-hideIfEmpty"]').check()
    key = panel.locator('input[id$="-type"] ~ input[type=text]')
    key.fill('byggnader')
    key.dispatch_event('change')
    open_item_menu(p, '.config-page')
    with p.expect_download() as download:
        p.click('.export-section-ref-btn')
    module = json.load(open(download.value.path(), encoding='utf-8'))
    assert 'byggnader' in json.dumps(module), module

    group = s.exported_template()['sections'][0]['groups'][0]
    assert (group['type'], group['key'], group['span'], group['tableLayout'], group['hideIfEmpty']) == ('array', 'byggnader', 6, 'grid', True)


def test_field_options_survive_clearing_title(s):
    """Att tömma etiketten får inte radera fältets övriga inställningar."""
    p = s.open_builder()
    s.import_template(FIXTURE)
    field = p.locator('.field-item', has=p.locator('.field-key', has_text='status')).first
    field.locator('input[placeholder="Titel (valfri)"]').fill('')
    field.locator('input[placeholder="Titel (valfri)"]').dispatch_event('change')
    exported = s.exported_template()['sections'][0]['groups'][0]['fields'][0]
    assert 'title' not in exported and exported['unit'] == 'm²' and exported['linkText'] == 'Visa', exported


def test_template_settings_editor(s):
    """Tomma rader i settings-redigeraren exporteras inte."""
    p = s.open_builder()
    s.import_template(FIXTURE)
    open_pane(p, 'exports')
    p.click('#setting-exports >> text=Lägg till exportknapp')
    assert s.exported_template()['settings'].get('exports') in (None, [])


def test_report_oidc_login(s):
    """Med oidc i config: plugin laddas, token skickas till tjänsterna, och adressen (?layout, #sektion) bevaras. Utan inloggning anropas authorize."""
    config_js = (REPORT_DIR / 'config' / 'report.example.js').read_text(encoding='utf-8')
    config_js = config_js.replace('oidc: {}', "oidc: { authority: 'https://login.example' }")
    assert 'authority' in config_js, 'config/report.js saknar "oidc: {}"-raden som testet ersätter'
    plugin = """window.Oidc = { createOidcAuth(cfg, cb) {
        window.__oidcCfg = cfg;
        const authed = !location.search.includes('anon');
        cb({ getUser: () => ({ authenticated: authed, access_token: 'TOK' }), authorize() { window.__authorized = true; } });
    } };"""
    p = s.page
    p.route('**/config/report.js', lambda r: r.fulfill(status=200, content_type='text/javascript', body=config_js))
    p.route('**/plugins/oidc.min.js', lambda r: r.fulfill(status=200, content_type='text/javascript', body=plugin))
    tokens = []
    p.on('request', lambda r: tokens.append(json.loads(r.post_data).get('token')) if r.url.endswith('/registrydata') and r.method == 'POST' else None)
    _report_with_sections(s, '&layout=tabs#andra')
    assert 'TOK' in tokens, tokens
    assert p.evaluate('() => window.__oidcCfg.authority') == 'https://login.example'
    assert p.evaluate('() => location.hash') == '#andra'
    p.wait_for_function("() => document.getElementById('andra').classList.contains('is-tab-active')")

    p.goto(f'{s.base}/report/index.html?fastighet=test&anon=1', wait_until='domcontentloaded')
    p.wait_for_function('() => window.__authorized === true')
    assert p.evaluate("() => sessionStorage.getItem('startup_context')") == '?fastighet=test&anon=1'


def test_no_external_requests(s):
    """Rapporten och buildern ska inte hämta något från nätet (alla bibliotek ligger i vendor/)."""
    external = []
    s.page.on('request', lambda r: external.append(r.url) if not r.url.startswith(s.base) and not r.url.startswith('data:') and not r.url.endswith('/registrydata') else None)
    _report_with_sections(s)
    s.open_builder()
    assert external == [], external


def test_ref_sections_are_loaded_and_kept(s, tmp=None):
    """$ref-sektioner läses in och kan redigeras; exporten behåller $ref; ändring märks och modulen kan sparas."""
    module = {'name': 'modul', 'title': 'Modulsektion', 'service': 'kulprog', 'groups': [{'title': 'G', 'fields': ['status', 'fastighet']}]}
    template = {'t': {'sections': [{'$ref': 'sections/test-ref.json'}, {'$ref': 'sections/saknas.json'}]}}
    p = s.page
    p.route('**/config/sections/test-ref.json', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(module)))
    p.route('**/config/sections/saknas.json', lambda r: r.fulfill(status=404, body=''))
    s.open_builder()
    path = BUILDER_DIR / 'test' / 'fixtures' / '_ref_template.json'
    path.write_text(json.dumps(template), encoding='utf-8')
    try:
        s.import_template(path)
    finally:
        path.unlink()
    p.wait_for_selector('.field-key >> text=status')
    assert p.locator('.config-page').count() == 2
    assert [e.strip() for e in p.locator('.section-ref-badge').all_inner_texts()] == ['$ref: sections/test-ref.json', '$ref: sections/saknas.json']
    assert p.locator('.config-page').first.locator('input[placeholder="Sektionsrubrik"]').input_value() == 'Modulsektion'

    out = s.exported_template()
    assert out['sections'] == [{'$ref': 'sections/test-ref.json'}, {'$ref': 'sections/saknas.json'}], out['sections']

    # Förhandsvisningen är den riktiga rapporten i en iframe och visar modulens innehåll (ref inlagd)
    p.click('#tab-split-btn')
    frame = p.frame_locator('#live-preview-frame')
    frame.locator('.section-nav button', has_text='Modulsektion').wait_for(state='attached', timeout=15000)

    p.click('#tab-workspace-btn')
    field = p.locator('.field-item', has=p.locator('.field-key', has_text='status')).first
    field.locator('input[placeholder="Titel (valfri)"]').fill('Skick')
    field.locator('input[placeholder="Titel (valfri)"]').dispatch_event('change')
    p.wait_for_selector('.section-ref-badge.is-changed')
    open_item_menu(p, '.config-page')
    with p.expect_download() as download:
        p.locator('.export-section-ref-btn').first.click()
    saved = json.load(open(download.value.path(), encoding='utf-8'))
    assert saved['title'] == 'Modulsektion' and saved['groups'][0]['fields'][0] == {'key': 'status', 'title': 'Skick'}, saved
    assert '$ref' not in saved
    s.errors[:] = [e for e in s.errors if 'saknas.json' not in e]  # väntat fel: modulfilen som inte finns


def test_report_demo_field_types(s):
    """docs/examples/fieldtypes.json visas utan backend; beräknade fält, länkmall, märken och sanering fungerar."""
    s.page.on('dialog', lambda d: s.errors.append(f'dialog från backend-HTML: {d.message}'))
    p = s.page
    p.goto(f'{s.base}/report/index.html?demo=fieldtypes', wait_until='domcontentloaded')
    p.wait_for_selector('#berakade', state='attached', timeout=15000)
    text = lambda label: p.evaluate("""(label) => { const l = [...document.querySelectorAll('.kv-label, .td-label, th')].find(e => e.textContent.trim().toLowerCase() === label.toLowerCase());
        return l ? (l.closest('.kv-item, tr')?.innerText || '') : null; }""", label)
    assert 'Storgatan 12, Exempelstad' in text('Adress'), text('Adress')
    assert '2 st' in text('Antal byggnader')
    assert '1234.6 m²' in text('Yta, avrundad')
    assert 'Uppgift saknas' in text('Med reservvärde')
    assert text('Dolt (tomt resultat)') is None, 'tomt uttryck ska döljas'
    assert p.locator('a[href="https://karta.example.se/?id=abc-123"]').count() == 1
    assert p.locator('a[href="https://www.google.com/search?q=Exempelfastigheten 1:1"], a[href^="https://www.google.com/search?q=Exempel"]').count() == 1
    assert p.locator('.status-badge.badge-green').count() == 1 and p.locator('.status-badge.badge-amber').count() == 1
    assert p.locator('.backend-html b').count() >= 1 and p.locator('script', has_text='alert').count() == 0
    p.wait_for_function("() => document.querySelector('.report-map-viewport')?._olMap?.getLayers().getArray().at(-1).getSource().getFeatures().length === 1")


def test_builder_computed_and_link_fields(s):
    """Beräknat fält (uttryck) och länkmall kan skapas och exporteras från buildern."""
    p = s.open_builder()
    p.click('#add-page-btn')
    p.click('text=+ Lägg till grupp')
    add_to(p, '.config-section', 'Beräknat fält')
    field = p.locator('.field-item').first
    field.locator('.field-expression-input').fill('{{gatunamn}} {{nummer}}')
    field.locator('.field-expression-input').dispatch_event('change')
    field.locator('input[placeholder="Titel (valfri)"]').fill('Adress')
    field.locator('input[placeholder="Titel (valfri)"]').dispatch_event('change')

    field.locator('.field-settings-btn').click()
    assert not field.locator('input[placeholder^="Länkmall"]').is_visible(), 'länkmall bara när Visa som = Länk'
    field.locator('select.field-opt-select').first.select_option('link')
    field.locator('input[placeholder^="Länkmall"]').fill('https://x.se/?q={{gatunamn}}')
    field.locator('input[placeholder^="Länkmall"]').dispatch_event('change')
    field.locator('input[placeholder="Länktext"]').fill('Sök')
    field.locator('input[placeholder="Länktext"]').dispatch_event('change')

    exported = s.exported_template()['sections'][0]['groups'][0]['fields'][0]
    assert exported == {'title': 'Adress', 'expression': '{{gatunamn}} {{nummer}}', 'renderAs': 'link', 'href': 'https://x.se/?q={{gatunamn}}', 'linkText': 'Sök'}, exported


def test_branding_settings_validated(s):
    """Ogiltig logotyp/färg markeras och sparas inte; giltiga värden exporteras."""
    p = s.open_builder()
    open_pane(p, 'look')
    p.fill('#setting-logoUrl', 'javascript:alert(1)')
    p.fill('#setting-accentColor', 'red')
    p.dispatch_event('#setting-accentColor', 'change')
    out = s.exported_template().get('settings', {})
    assert 'logoUrl' not in out and 'accentColor' not in out, out
    p.click('#tab-workspace-btn')
    p.fill('#setting-logoUrl', './logo.svg')
    p.fill('#setting-accentColor', '#0d9488')
    p.dispatch_event('#setting-accentColor', 'change')
    out = s.exported_template()['settings']
    assert (out['logoUrl'], out['accentColor']) == ('./logo.svg', '#0d9488'), out


def test_map_settings_and_block_fields(s):
    """Kartkällor/lager i Rapportinställningar styr kartblockets val; bakgrund och överlägg exporteras."""
    p = s.open_builder()
    p.click('#add-page-btn')
    p.click('text=+ Lägg till grupp')
    open_pane(p, 'maps')

    p.click('#setting-map-sources >> text=Lägg till källa')
    src = p.locator('#setting-map-sources .settings-row').first
    src.locator('[data-key=name]').fill('geoserver')
    src.locator('[data-key=url]').fill('//example.com/geoserver/ows')
    src.locator('[data-key=url]').dispatch_event('change')
    for layer_id, name, group in [('bg', 'bakgrundskarta', 'background'), ('skola', 'lager:skola', 'overlay'), ('gr', 'gransar', 'overlay')]:
        p.click('#setting-map-layers >> text=Lägg till lager')
        row = p.locator('#setting-map-layers .settings-row').last
        row.locator('[data-key=id]').fill(layer_id)
        row.locator('[data-key=name]').fill(name)
        row.locator('[data-key=source]').fill('geoserver')
        row.locator('[data-key=group]').select_option(group)
        row.locator('[data-key=source]').dispatch_event('change')
    p.select_option('#setting-map-background', 'bg')
    p.locator('#setting-map-overlays input[value=gr]').check()

    add_to(p, '.config-section', 'Karta')
    block = p.locator('.field-item-map-block').first
    options = block.locator('select').first.evaluate('sel => [...sel.options].map(e => e.value)')
    assert options == ['', 'osm', 'bg'], options
    block.locator('select').first.select_option('osm')
    block.locator('.checklist input').first.check()          # skola (gr är redan alltid på)
    block.locator('input[type=text]').nth(1).fill('Läge')
    block.locator('input[type=text]').nth(1).dispatch_event('change')

    out = s.exported_template()
    m = out['settings']['map']
    assert m['sources'] == {'geoserver': {'url': '//example.com/geoserver/ows'}}, m['sources']
    assert [(l['id'], l['group']) for l in m['layers']] == [('bg', 'background'), ('skola', 'overlay'), ('gr', 'overlay')], m['layers']
    assert (m['background'], m['overlays']) == ('bg', ['gr']), m
    field = out['sections'][0]['groups'][0]['fields'][0]
    assert (field['type'], field['baseLayer'], field['overlays'], field['title']) == ('map', 'osm', ['skola'], 'Läge'), field


# ---------- rapporten ----------

def test_report_renders_without_horizontal_scroll(s):
    """Rapporten ritas från mall + tjänstesvar och blir inte bredare än fönstret (mobilbredd)."""
    template = {'default': {'services': ['svc'], 'settings': {'startView': 'list'}, 'sections': [{
        'name': 's', 'title': 'Sektion', 'service': 'svc', 'groups': [{
            'title': 'Grupp', 'tableLayout': 'row',
            'fields': ['namn', {'key': 'lank', 'renderAs': 'link', 'linkText': 'Öppna'},
                       {'key': 'info', 'renderAs': 'html'}]}]}]}}
    data = {'namn': 'Testfastighet ' + 'x' * 80, 'lank': 'https://example.com/ett/mycket/langt/ytterst/langt/lank',
            'info': '<b>fet</b><i class="section html-ok" onclick="window.__xss=2">k</i><script>window.__xss=1</script>'}

    def service(route):
        headers = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*'}
        if route.request.method == 'OPTIONS':
            return route.fulfill(status=204, headers=headers)
        name = json.loads(route.request.post_data)['service']
        route.fulfill(status=200, content_type='application/json', headers=headers, body=json.dumps({name: data}))

    p = s.page
    p.set_viewport_size({'width': 390, 'height': 800})
    p.route('**/registrydata', service)
    p.route('**/config/templates.json', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(template)))
    p.goto(f'{s.base}/report/index.html?fastighet=test', wait_until='networkidle')
    p.wait_for_selector('.section')
    assert p.evaluate('() => document.documentElement.scrollWidth <= window.innerWidth'), 'horisontell scroll'
    assert p.locator('a', has_text='Öppna').count() == 1
    assert p.evaluate('() => window.__xss') is None, 'script från backend kördes'
    assert p.locator('.backend-html b').count() == 1
    assert p.locator('.backend-html i').get_attribute('class') == 'html-ok', 'klasser utanför html-* ska tas bort'
    assert p.locator('.backend-html i').get_attribute('onclick') is None


def test_report_branding(s):
    """Logotyp och accentfärg från mallen används; osäker logotyp ignoreras."""
    def load(settings):
        template = {'default': {'services': ['svc'], 'settings': settings, 'sections': [{'name': 's', 'title': 'S', 'service': 'svc', 'groups': [{'title': 'G', 'fields': ['namn']}]}]}}
        s.page.unroute_all()
        s.page.route('**/registrydata', lambda r: r.fulfill(status=200, content_type='application/json', headers={'access-control-allow-origin': '*', 'access-control-allow-headers': '*'}, body='{"svc": {"namn": "x"}}'))
        s.page.route('**/config/templates.json', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(template)))
        s.page.goto(f'{s.base}/report/index.html?fastighet=test', wait_until='networkidle')
        s.page.wait_for_selector('.section')
    load({'logoUrl': './logo.svg', 'accentColor': '#123456'})
    assert s.page.locator('.logo-orb img.logo-img').count() == 1
    assert s.page.evaluate("() => document.body.style.getPropertyValue('--accent-teal')") == '#123456'
    load({'logoUrl': 'javascript:alert(1)', 'accentColor': 'red'})
    assert s.page.locator('.logo-orb img').count() == 0
    assert s.page.evaluate("() => document.body.style.getPropertyValue('--accent-teal')") == ''


def test_report_map_layers(s):
    """Bakgrund: mallens standard (väljare vid flera). Överlägg: alltid-på + kartblockets egna. Osäkra källor ignoreras."""
    def load(map_cfg):
        group = {'title': 'G', 'fields': [{'type': 'map'}, {'type': 'map', 'overlays': ['skola']}]}
        template = {'default': {'services': ['svc'], 'settings': {'map': map_cfg}, 'sections': [{'name': 's', 'title': 'S', 'service': 'svc', 'groups': [group]}]}}
        s.page.unroute_all()
        s.page.route('**/registrydata', lambda r: r.fulfill(status=200, content_type='application/json', headers={'access-control-allow-origin': '*', 'access-control-allow-headers': '*'}, body='{"svc": {}}'))
        s.page.route('**/config/templates.json', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(template)))
        s.page.route('https://**', lambda r: r.abort())
        s.page.goto(f'{s.base}/report/index.html?fastighet=test', wait_until='domcontentloaded')
        s.page.wait_for_function("() => document.querySelectorAll('.report-map-viewport').length === 2 && [...document.querySelectorAll('.report-map-viewport')].every(v => v._olMap)")

    layers = [{'id': 'bg', 'name': 'bakgrundskarta', 'title': 'Bakgrund', 'source': 'g', 'group': 'background'},
              {'id': 'orto', 'name': 'orto', 'title': 'Ortofoto', 'source': 'g', 'group': 'background'},
              {'id': 'skola', 'name': 'lager:skola', 'source': 'g'},
              {'id': 'gr', 'name': 'gransar', 'source': 'g'}]
    load({'projectionCode': 'EPSG:3008', 'sources': {'g': {'url': '//example.com/ows'}}, 'layers': layers, 'background': 'orto', 'overlays': ['gr']})
    options = s.page.locator('.map-wms-select').first.evaluate("sel => [...sel.options].map(e => [e.value, e.selected])")
    assert options == [['osm', False], ['bg', False], ['orto', True]], options
    counts = s.page.evaluate("() => [...document.querySelectorAll('.report-map-viewport')].map(v => [v._olMap.getView().getProjection().getCode(), v._olMap.getLayers().getLength()])")
    # bas + alltid-på + (egna) + geometri
    assert counts == [['EPSG:3008', 3], ['EPSG:3008', 4]], counts

    load({'sources': {'g': {'url': 'http://example.com/ows'}}, 'layers': layers})
    assert s.page.locator('.map-wms-select').count() == 0, 'osäker källa: bara OpenStreetMap, ingen väljare'


def test_report_map_from_feature(s):
    """Kartan hämtar objektets geometry (syskon till properties), annars dess bbox, och visas i EPSG:3006."""
    features = [
        {'type': 'Feature', 'properties': {'namn': 'A'}, 'geometry': {'type': 'Point', 'coordinates': [415000, 6583400]}},
        {'type': 'Feature', 'properties': {'namn': 'B'}, 'geometry': None, 'bbox': [414900, 6583300, 415100, 6583500]},
        {'type': 'Feature', 'properties': {'namn': 'C'}, 'geometry': None},
    ]
    template = {'default': {'services': ['svc'], 'sections': [{'name': 's', 'title': 'S', 'service': 'svc', 'arrayLayout': 'card',
        'groups': [{'title': 'G', 'fields': ['namn', {'type': 'map', 'height': 120}]}]}]}}
    p = s.page
    p.route('**/registrydata', lambda r: r.fulfill(status=200, content_type='application/json', headers={'access-control-allow-origin': '*', 'access-control-allow-headers': '*'}, body=json.dumps({'svc': {'features': features}})))
    p.route('**/config/templates.json', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(template)))
    p.route('https://**', lambda r: r.abort())
    p.goto(f'{s.base}/report/index.html?fastighet=test', wait_until='domcontentloaded')
    p.wait_for_function("() => document.querySelectorAll('.report-map-viewport').length === 3 && [...document.querySelectorAll('.report-map-viewport')].every(v => v._olMap)")
    info = p.evaluate("""() => [...document.querySelectorAll('.report-map-viewport')].map(v => [
        v._olMap.getView().getProjection().getCode(),
        v._olMap.getLayers().item(v._olMap.getLayers().getLength() - 1).getSource().getFeatures().length])""")
    assert info == [['EPSG:3006', 1], ['EPSG:3006', 1], ['EPSG:3006', 0]], info


def _report_with_sections(s, query=''):
    """Rapport med två sektioner: en vanlig och en inspektör med tre objekt (utfälld/hopfälld blandat)."""
    features = [{'type': 'Feature', 'properties': {'namn': f'Objekt {i}'}, 'geometry': None} for i in range(1, 4)]
    template = {'default': {'services': ['a', 'b'], 'settings': {'startView': 'list'}, 'sections': [
        {'name': 'forsta', 'title': 'Första', 'service': 'a', 'groups': [{'title': 'G', 'fields': ['x']}, {'title': 'L', 'type': 'array', 'key': 'lista', 'arrayLayout': 'inspector', 'fields': ['n']}]},
        {'name': 'andra', 'title': 'Andra', 'service': 'b', 'arrayLayout': 'inspector', 'groups': [{'title': 'G', 'fields': ['namn']}]},
        {'name': 'tredje', 'title': 'Tredje', 'service': 'a', 'expandable': True, 'expanded': False, 'groups': [{'title': 'G', 'fields': ['x']}]}]}}
    def service(route):
        headers = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*'}
        if route.request.method == 'OPTIONS':
            return route.fulfill(status=204, headers=headers)
        name = json.loads(route.request.post_data)['service']
        body = {'x': 'värde', 'lista': [{'n': 'p'}, {'n': 'q'}]} if name == 'a' else {'features': features}
        route.fulfill(status=200, content_type='application/json', headers=headers, body=json.dumps({name: body}))
    p = s.page
    p.route('**/registrydata', service)
    p.route('**/config/templates.json', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(template)))
    p.goto(f'{s.base}/report/index.html?fastighet=test{query}', wait_until='networkidle')
    p.wait_for_selector('#andra', state='attached')
    return p


def test_report_deep_link(s):
    """#sektion öppnar rätt sektion (lista och flikar); länkikonen och menyn skriver adressen utan att fälla ihop."""
    p = _report_with_sections(s)
    p.goto(f'{s.base}/report/index.html?fastighet=test#tredje', wait_until='networkidle')
    p.wait_for_selector('#tredje')
    p.wait_for_function("() => document.getElementById('tredje').open && window.scrollY > 0")

    p.goto(f'{s.base}/report/index.html?fastighet=test&layout=tabs#andra', wait_until='networkidle')
    p.wait_for_selector('#andra')
    p.wait_for_function("() => document.getElementById('andra').classList.contains('is-tab-active')")
    assert not p.evaluate("() => document.getElementById('forsta').classList.contains('is-tab-active')")

    p.locator('#andra .section-link-btn').click()
    assert p.evaluate("() => location.hash") == '#andra' and p.evaluate("() => document.getElementById('andra').open")
    p.locator('.section-nav button[data-section=forsta]').click()
    assert p.evaluate("() => location.hash") == '#forsta'
    p.evaluate("() => { location.hash = '#tredje'; }")
    p.wait_for_function("() => document.getElementById('tredje').classList.contains('is-tab-active')")
    assert not p.evaluate("() => location.search.includes('token')")


def test_report_print_prepare_and_pdf(s):
    """Utskrift: allt utfällt, alla inspektörsobjekt med, ljust tema; återställs efteråt; PDF går att skapa."""
    p = _report_with_sections(s, '&layout=tabs')
    dark = p.evaluate("() => document.body.classList.contains('dark-theme')")
    p.evaluate("() => window.dispatchEvent(new Event('beforeprint'))")
    state = p.evaluate("""() => ({
        closed: document.querySelectorAll('details:not([open])').length,
        printAll: document.querySelectorAll('.inspector-print-all > .card').length,
        light: document.body.classList.contains('light-theme') && !document.body.classList.contains('dark-theme'),
        printing: document.body.classList.contains('is-printing')})""")
    assert state == {'closed': 0, 'printAll': 5, 'light': True, 'printing': True}, state

    p.emulate_media(media='print')
    visible = p.evaluate("() => ['forsta', 'andra', 'tredje'].map(id => getComputedStyle(document.getElementById(id)).display !== 'none')")
    assert visible == [True, True, True], f'alla sektioner ska synas i utskrift (flikläge): {visible}'
    assert p.evaluate("() => getComputedStyle(document.querySelector('.inspector-canvas')).display") == 'none'
    pdf = p.pdf(format='A4', print_background=True)
    assert pdf[:4] == b'%PDF' and len(pdf) > 2000, len(pdf)
    text = pdf.decode('latin-1')
    assert 'Objekt' in text or len(pdf) > 5000  # texten ligger komprimerad; storleken visar att innehåll skrevs

    p.emulate_media(media='screen')
    p.evaluate("() => window.dispatchEvent(new Event('afterprint'))")
    after = p.evaluate("() => ({printing: document.body.classList.contains('is-printing'), printAll: document.querySelectorAll('.inspector-print-all').length, dark: document.body.classList.contains('dark-theme'), tredjeOpen: document.getElementById('tredje').open})")
    assert after == {'printing': False, 'printAll': 0, 'dark': dark, 'tredjeOpen': False}, after


TESTS = [
    (test_import_export_roundtrip, True, 1500),
    (test_group_settings_panel, True, 1500),
    (test_field_options_survive_clearing_title, True, 1500),
    (test_template_settings_editor, True, 1500),
    (test_map_settings_and_block_fields, True, 1500),
    (test_report_map_layers, False, 1280),
    (test_report_map_from_feature, False, 1280),
    (test_report_deep_link, False, 1280),
    (test_report_print_prepare_and_pdf, False, 1280),
    (test_branding_settings_validated, True, 1500),
    (test_report_demo_field_types, False, 1280),
    (test_builder_computed_and_link_fields, True, 1500),
    (test_ref_sections_are_loaded_and_kept, True, 1500),
    (test_report_oidc_login, False, 1280),
    (test_no_external_requests, True, 1280),
    (test_report_branding, False, 1280),
    (test_report_renders_without_horizontal_scroll, False, 390),
]


def main():
    server, base = start_server()
    failed = 0
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        for test, needs_schema, width in TESTS:
            if needs_schema and not HAS_SCHEMA:
                print(f'SKIP {test.__name__} (config/schemas/template.schema.json saknas)')
                continue
            session = Session(browser, base, width)
            try:
                test(session)
                assert not session.errors, f'JS-fel: {session.errors}'
                print(f'ok   {test.__name__}')
            except Exception:
                failed += 1
                print(f'FAIL {test.__name__}')
                traceback.print_exc()
            finally:
                session.page.close()
        browser.close()
    server.shutdown()
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()
