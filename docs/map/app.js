// SPDX-License-Identifier: GPL-3.0-or-later
// The Kurdish events map. Titles, dates and the Sorani, Kurmanji and English
// texts come from the extension's own events; data/events.json adds the place,
// the kind, the other translations, the pictures and the sources, and
// data/geography.json the shapes, data/cities.json the cities (see data/README.md).
import {ARTICLE_LANGUAGE, LANDS, LANGUAGES, PARTS, TEXTS, WIKIPEDIA} from './texts.js';

const KINDS = ['attack', 'politics', 'life', 'culture'];
const PART_ANCHORS = {bakur: [41.6, 38.72], bashur: [44.85, 34.95], rojava: [40.3, 36.62], rojhilat: [47.1, 35.3]};
// Direction in degrees to move a part's name when there is no room inside it.
const PART_ESCAPE = {bakur: -100, bashur: 75, rojava: 75, rojhilat: -15};
const BORDER_SOURCES = {
    speaking: 'https://github.com/kanilabs/Zimanyar/raw/main/assets/maps/kurdish-geographic-overview.jpg',
    greater: 'https://commons.wikimedia.org/wiki/File:Greater_Kurdistan.png',
    inhabited: 'https://commons.wikimedia.org/wiki/File:Kurdish_lands_92.jpg',
};
// The map is Web Mercator with 50 units to a degree of longitude.
const UNITS = 50;
const HOME = [1790, -2290, 2445, -1725];
const WORLD = [-5000, -4400, 3750, -252];
const MAX_ZOOM = 16;
const CLOSE_ZOOM = 2.6;
const $ = id => document.getElementById(id);

const mapX = lon => lon * UNITS;
const mapY = lat => -Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * 180 / Math.PI * UNITS;

function kilometres([ax, ay], [bx, by]) {
    const rad = Math.PI / 180;
    const latitude = y => (Math.atan(Math.exp(-y / UNITS * rad)) * 360 / Math.PI - 90) * rad;
    const la = latitude(ay);
    const lb = latitude(by);
    const h = Math.sin((lb - la) / 2) ** 2 + Math.cos(la) * Math.cos(lb) * Math.sin((bx - ax) / UNITS * rad / 2) ** 2;
    return Math.round(12742 * Math.asin(Math.sqrt(h)));
}

function insideShape(shapes, x, y) {
    return shapes.some(shape => {
        let inside = false;
        for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
            const [ax, ay] = shape[i];
            const [bx, by] = shape[j];
            if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax)
                inside = !inside;
        }
        return inside;
    });
}

const DIGITS = {fa: '۰۱۲۳۴۵۶۷۸۹', ckb: '٠١٢٣٤٥٦٧٨٩', ar: '٠١٢٣٤٥٦٧٨٩'};
const digits = (n, lang) => String(n).replace(/\d/g, d => DIGITS[lang]?.[d] ?? d);
const plainDigits = text => text.replace(/[٠-٩۰-۹]/g, d => d.charCodeAt(0) & 15);

function element(tag, props = {}, ...children) {
    const el = document.createElement(tag);
    const {dataset, ...rest} = props;
    Object.assign(el, rest);
    Object.assign(el.dataset, dataset);
    el.append(...children);
    return el;
}

// Data
let events = [];
let geography = null;
let cities = [];
let shownCities = [];

// What is shown
const state = {
    language: 'en', border: 'speaking', provinces: true,
    kind: 'all', part: 'all', query: '',
    selected: 'mahabad-republic', group: null, clicked: null, hover: null,
};
const view = {x: 2117, y: -2007, zoom: 0.9, width: 560, height: 760, moved: false};
const app = $('app');
const surface = $('surface');
let texts = TEXTS.en;

const isRtl = () => ['ckb', 'fa', 'ar'].includes(state.language);
const number = n => digits(n, state.language);
const count = n => texts.count(number(n), n);
const eventById = id => events.find(e => e.id === id);

function matches(e) {
    const query = plainDigits(state.query.trim().toLowerCase());
    return (state.kind === 'all' || e.kind === state.kind) &&
        (state.part === 'all' || e.part === state.part) &&
        (!query || e.searchable.includes(query));
}

// Drawing happens at most once a frame; the panels only when they changed.
let frame = 0;
let panelsChanged = true;
function draw(panels = false) {
    panelsChanged ||= panels;
    frame ||= requestAnimationFrame(() => {
        frame = 0;
        if (panelsChanged) {
            panelsChanged = false;
            drawPanels();
        }
        drawMap();
    });
}

function change(patch) {
    Object.assign(state, patch);
    draw(true);
}

// Camera
const minZoom = () => Math.max(view.width / (WORLD[2] - WORLD[0]), view.height / (WORLD[3] - WORLD[1]));
const limitZoom = zoom => Math.max(minZoom(), Math.min(MAX_ZOOM, zoom));

function limit(to) {
    const halfWidth = view.width / 2 / to.zoom;
    const halfHeight = view.height / 2 / to.zoom;
    to.x = Math.max(WORLD[0] + halfWidth, Math.min(WORLD[2] - halfWidth, to.x));
    to.y = Math.max(WORLD[1] + halfHeight, Math.min(WORLD[3] - halfHeight, to.y));
    return to;
}

function fit([left, top, right, bottom]) {
    const above = view.height > 420 ? 24 : 10;
    const below = view.height > 420 ? 96 : 112;
    const side = view.width < 560 ? 46 : 0;
    const zoom = limitZoom(Math.min((view.width - 24 - side) / (right - left), (view.height - above - below) / (bottom - top)));
    return limit({x: (left + right) / 2 + side / 2 / zoom, y: (top + bottom) / 2 - (above - below) / 2 / zoom, zoom});
}

let flight = 0;
function stopFlight() {
    view.moved = true;
    cancelAnimationFrame(flight);
    flight = 0;
}

function moveTo(to) {
    Object.assign(view, limit(to));
    draw();
}

function zoomAt(px, py, factor) {
    const zoom = limitZoom(view.zoom * factor);
    const x = (px - view.width / 2) / view.zoom + view.x;
    const y = (py - view.height / 2) / view.zoom + view.y;
    moveTo({zoom, x: x - (px - view.width / 2) / zoom, y: y - (py - view.height / 2) / zoom});
}

function flyTo(to) {
    stopFlight();
    limit(to);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        moveTo(to);
        return;
    }
    const from = {x: view.x, y: view.y, zoom: view.zoom};
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    // A long way: rise on the way, so the reader sees where the map goes.
    const rise = Math.min(2.2, Math.max(0, Math.log(Math.max(1, distance * Math.min(from.zoom, to.zoom) / Math.max(300, view.width)))));
    const duration = rise > 0.4 ? 1300 : 650;
    let start = 0;
    const step = now => {
        start ||= now;
        const t = Math.min(1, (now - start) / duration);
        if (t === 1) {
            flight = 0;
            moveTo(to);
            return;
        }
        const eased = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
        moveTo({
            x: from.x + (to.x - from.x) * eased,
            y: from.y + (to.y - from.y) * eased,
            zoom: Math.exp(Math.log(from.zoom) + Math.log(to.zoom / from.zoom) * eased - rise * Math.sin(Math.PI * eased)),
        });
        flight = requestAnimationFrame(step);
    };
    flight = requestAnimationFrame(step);
}

function select(id, {fromMap = false} = {}) {
    const e = eventById(id);
    state.hover = null;
    change(fromMap ? {selected: id, group: null, clicked: null} : {selected: id});
    // The event's panel can change the width of the map: fly once it is there.
    requestAnimationFrame(() => {
        measure();
        flyTo(e.at ? {x: e.at[0], y: e.at[1], zoom: Math.max(view.zoom, CLOSE_ZOOM)} : fit(HOME));
        const listHidden = !document.querySelector('.list-panel').offsetParent;
        if (listHidden)
            $('detail-body').querySelector('h2')?.focus({preventScroll: true});
    });
}

function closeEvent() {
    const id = state.selected;
    change({selected: null});
    requestAnimationFrame(() => $('rows').querySelector(`[data-id="${id}"]`)?.focus());
}

// Panels
function setTexts() {
    texts = TEXTS[state.language];
    const lang = state.language === 'kmr' ? 'ku' : state.language;
    app.lang = lang;
    app.dir = isRtl() ? 'rtl' : 'ltr';
    app.classList.toggle('rtl-text', isRtl());
    document.querySelectorAll('.layers, .credit, .globe-view').forEach(el => {
        el.dir = app.dir;
    });
    document.title = `Roj · ${texts.title}`;
    document.querySelectorAll('[data-text]').forEach(el => {
        el.textContent = texts[el.dataset.text];
    });
    document.querySelectorAll('[data-label]').forEach(el => {
        el.setAttribute('aria-label', texts[el.dataset.label]);
        if (el.matches('button, [role=separator]'))
            el.title = texts[el.dataset.label];
    });
    $('search').placeholder = texts.searchHint;
    const options = (id, entries) => {
        $(id).replaceChildren(...entries.map(([value, label]) => element('option', {value, textContent: label})));
        $(id).value = state[id];
    };
    options('language', LANGUAGES);
    options('part', [['all', texts.areas.all], ...Object.entries(PARTS), ['outside', texts.areas.outside], ['none', texts.areas.none]]);
    options('border', Object.entries(texts.borders));
    $('kinds').replaceChildren(...KINDS.map(kind => element('button', {
        type: 'button', dataset: {kind}, onclick: () => change({kind: state.kind === kind ? 'all' : kind, group: null, clicked: null}),
    }, element('span', {className: 'kind-dot', dataset: {kind}}), texts.kinds[kind])));
    rowButtons.clear();
}

const rowButtons = new Map();
function rowFor(e, distance) {
    let row = rowButtons.get(e.id);
    if (!row) {
        row = element('button', {
            type: 'button', className: 'row', dataset: {id: e.id},
            onclick: () => select(e.id),
            onmouseenter: () => setHover(e.id),
            onmouseleave: () => setHover(null),
        },
        element('span', {className: 'year', textContent: e.year ? number(e.year) : texts.yearly}),
        element('span', {className: 'kind-dot', dataset: {kind: e.kind}}),
        element('span', {}, element('span', {className: 'name', textContent: e.title[state.language]}), element('span', {className: 'place'})));
        rowButtons.set(e.id, row);
    }
    row.querySelector('.place').textContent = e.place[state.language] + (distance === undefined ? '' : ` · ${texts.away(number(distance))}`);
    if (e.id === state.selected)
        row.setAttribute('aria-current', 'true');
    else
        row.removeAttribute('aria-current');
    return row;
}

function setHover(id) {
    state.hover = id;
    draw();
}

let drawnLanguage = null;
let drawnEvent = null;
function drawPanels() {
    const languageChanged = drawnLanguage !== state.language;
    if (languageChanged) {
        setTexts();
        drawnLanguage = state.language;
    }
    let shown = events.filter(matches).map(e => ({e}));
    if (state.group)
        shown = shown.filter(({e}) => state.group.ids.includes(e.id));
    if (state.clicked) {
        shown = shown.filter(({e}) => e.at).map(({e}) => ({e, distance: kilometres(e.at, state.clicked)}))
            .sort((a, b) => a.distance - b.distance).slice(0, 10);
    }
    const rows = shown.map(({e, distance}) => rowFor(e, distance));
    const list = $('rows');
    // Replacing the same rows would drop the keyboard focus.
    if (rows.length !== list.children.length || rows.some((row, i) => row !== list.children[i]))
        list.replaceChildren(...rows);
    $('empty').hidden = rows.length > 0;
    $('heading').textContent = state.clicked ? texts.nearest :
        (state.group?.place ? `${state.group.place[state.language]} · ` : '') + count(rows.length);
    $('show-all').hidden = !(state.clicked || state.group || state.query || state.kind !== 'all' || state.part !== 'all');
    $('kinds').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.kind === state.kind));
    $('part').value = state.part;
    if ($('search').value !== state.query)
        $('search').value = state.query;

    const border = geography.borders[state.border];
    for (const path of $('world').querySelectorAll('[data-part]')) {
        path.setAttribute('d', border.parts[path.dataset.part]);
        path.classList.toggle('dim', state.part in PARTS && state.part !== path.dataset.part);
    }
    $('islands').setAttribute('d', border.islands);
    $('outline').setAttribute('d', border.outline);
    $('provinces').setAttribute('d', border.provinces);
    shownCities = cities.filter(({x, y}) => Object.values(border.shapes).some(shape => insideShape(shape, x, y)));
    $('cities').setAttribute('d', shownCities.map(({x, y}) => `M${x.toFixed(2)} ${y.toFixed(2)}h0`).join(''));
    $('toggle-provinces').setAttribute('aria-pressed', state.provinces);
    $('credit').textContent = texts.credits[state.border];
    $('credit-link').href = BORDER_SOURCES[state.border];
    drawGlobes(border.globe);

    const selected = eventById(state.selected);
    app.classList.toggle('has-event', !!selected);
    $('detail').hidden = !selected;
    if (selected && (languageChanged || drawnEvent !== selected)) {
        drawEvent(selected);
        $('detail-body').scrollTop = 0;
        const row = rowButtons.get(selected.id);
        if (row?.offsetParent && drawnEvent !== selected) {
            const {top, bottom} = row.getBoundingClientRect();
            const box = list.getBoundingClientRect();
            if (top < box.top || bottom > box.bottom)
                list.scrollTop += (top + bottom - box.top - box.bottom) / 2;
        }
    }
    drawnEvent = selected;
}

function dateOf(e) {
    if (e.calendar === 'kurdish')
        return texts.newroz;
    const join = state.language === 'ckb' ? 'ی ' : ' ';
    const day = `${number(e.day)}${join}${texts.months[e.month - 1]}`;
    return e.year ? `${day}${join}${number(e.year)}` : `${day}${texts.everyYear}`;
}

function siteOf(source) {
    if (source.site === 'x')
        return new URL(source.url).hostname.replace(/^www\./, '');
    return `${WIKIPEDIA[state.language]}${isRtl() ? '، ' : ', '}${ARTICLE_LANGUAGE[source.site][state.language]}`;
}

function drawEvent(e) {
    const lang = state.language;
    $('detail-kind').replaceChildren(element('span', {className: 'kind-dot', dataset: {kind: e.kind}}), texts.kinds[e.kind]);
    const where = e.place[lang] + (e.part === 'none' ? '' : `${isRtl() ? '، ' : ', '}${PARTS[e.part] ?? texts.outside}`);
    // The article in the reader's language comes first, then the English one.
    const wiki = lang === 'kmr' ? 'ku' : lang;
    const sources = [...e.sources];
    const [main] = sources.splice(Math.max(0, sources.findIndex(s => s.site === wiki)), 1);
    const outside = {target: '_blank', rel: 'noopener'};
    const card = element('a', {className: 'source-card', href: main.url, ...outside});
    if (e.image)
        card.append(element('img', {src: `images/${e.image.file}`, alt: '', className: e.image.whole ? 'whole' : ''}));
    const words = element('span', {className: 'words'},
        element('span', {className: 'site', textContent: siteOf(main)}),
        element('span', {className: 'title'}, element('bdi', {textContent: main.title})));
    if (main.site === 'en' && e.about)
        words.append(element('span', {className: 'about', textContent: e.about}));
    card.append(words);
    const body = [
        element('h2', {textContent: e.title[lang], tabIndex: -1}),
        element('p', {textContent: dateOf(e)}),
        element('p', {textContent: where}),
        element('p', {className: 'story', textContent: e.description[lang]}),
        element('h3', {textContent: texts.read}),
        card,
    ];
    if (e.image) {
        body.push(element('p', {className: 'image-credit'}, `${texts.image}: `,
            element('a', {href: e.image.page, ...outside}, ...e.image.by.split(', ').flatMap((by, i) => [i ? ', ' : '', element('bdi', {textContent: by})])),
            `${isRtl() ? '، ' : ', '}`, element('bdi', {textContent: e.image.license}), `${isRtl() ? '، ' : ', '}${texts.resized}`));
    }
    if (sources.length) {
        body.push(element('h3', {textContent: texts.more}), ...sources.map(s => element('a', {className: 'more-source', href: s.url, ...outside},
            element('span', {className: 'title'}, element('bdi', {textContent: s.title})),
            element('span', {className: 'site', textContent: siteOf(s)}))));
    }
    $('detail-body').replaceChildren(...body);
}

function drawGlobes(border) {
    const {land, grid} = geography.globe;
    const path = (cls, d, fill) => {
        const el = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        el.setAttribute('d', d);
        if (cls)
            el.setAttribute('class', cls);
        if (fill)
            el.setAttribute('fill', fill);
        return el;
    };
    const circle = 'M-200,0a200,200 0 1 0 400,0a200,200 0 1 0 -400,0';
    document.querySelectorAll('.globe').forEach(svg => {
        if (!svg.firstChild)
            svg.append(path('sea', circle), path('grid', grid), path('ground', land), document.createElementNS(svg.namespaceURI, 'g'), path('rim', circle));
        svg.querySelector('g').replaceChildren(path('', border.red, '#ed2024'), path('', border.white, '#ffffff'),
            path('', border.green, '#278e43'), path('', border.sun, '#febd11'), path('edge', border.outline));
    });
    $('globe-label').style.left = `${50 + border.centre[0] / 4.06}%`;
    $('globe-label').style.top = `${50 + (border.centre[1] - 34) / 4.06}%`;
}

// Map
const screenX = x => (x - view.x) * view.zoom + view.width / 2;
const screenY = y => (y - view.y) * view.zoom + view.height / 2;
const overlaps = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

// Events at the same place, and places too close to tell apart, share a mark.
function clusters() {
    const places = new Map();
    const add = e => {
        if (!e.at)
            return;
        const key = e.at.join();
        if (!places.has(key))
            places.set(key, {key, x: e.at[0], y: e.at[1], name: e.place, events: []});
        if (!places.get(key).events.includes(e))
            places.get(key).events.push(e);
    };
    events.filter(matches).forEach(add);
    if (state.selected)
        add(eventById(state.selected));
    const found = [];
    for (const place of [...places.values()].sort((a, b) => b.events.length - a.events.length)) {
        const x = screenX(place.x);
        const y = screenY(place.y);
        const near = found.find(c => Math.hypot(c.x - x, c.y - y) < 36);
        if (near) {
            near.places.push(place);
            near.events.push(...place.events);
        } else {
            found.push({key: place.key, x, y, places: [place], events: [...place.events]});
        }
    }
    return found;
}

function pressMark(cluster) {
    const [place] = cluster.places;
    if (cluster.events.length === 1) {
        select(cluster.events[0].id, {fromMap: true});
        return;
    }
    if (cluster.places.length === 1 || view.zoom >= MAX_ZOOM * 0.9) {
        change({group: {ids: cluster.events.map(e => e.id), place: cluster.places.length === 1 ? place.name : null}, clicked: null, selected: null});
        $('rows').scrollTop = 0;
        requestAnimationFrame(() => {
            measure();
            flyTo({x: place.x, y: place.y, zoom: Math.max(view.zoom, CLOSE_ZOOM)});
        });
        return;
    }
    const xs = cluster.places.map(p => p.x);
    const ys = cluster.places.map(p => p.y);
    const box = [Math.min(...xs) - 1, Math.min(...ys) - 1, Math.max(...xs) + 1, Math.max(...ys) + 1];
    flyTo({x: (box[0] + box[2]) / 2, y: (box[1] + box[3]) / 2, zoom: Math.max(view.zoom * 1.6, Math.min(MAX_ZOOM, fit(box).zoom * 0.7))});
}

const markButtons = new Map();
// Draws the marks and returns the rectangles they and their names cover.
function drawMarks() {
    const all = clusters();
    const taken = [];
    const names = [];
    const used = new Set();
    for (const c of all) {
        if (c.x < -40 || c.y < -40 || c.x > view.width + 40 || c.y > view.height + 40)
            continue;
        const n = c.events.length;
        const [place] = c.places;
        const single = c.places.length === 1;
        const name = place.name[state.language];
        const chosen = c.events.some(e => e.id === state.selected);
        const size = n === 1 ? 18 : Math.min(38, 22 + Math.sqrt(n) * 3.2);
        const box = [c.x + size / 2 + 2, c.y - 10, c.x + size / 2 + name.length * 8 + 10, c.y + 10];
        const free = single && !names.some(b => overlaps(b, box)) &&
            !all.some(o => o !== c && o.x > box[0] - 16 && o.x < box[2] + 16 && Math.abs(o.y - c.y) < 26);
        const named = single && (chosen || (free && (view.zoom > 1.5 || n > 3)));
        if (named)
            names.push(box);
        taken.push([c.x - size / 2 - 3, c.y - size / 2 - 3, c.x + size / 2 + 3, c.y + size / 2 + 3]);

        // The same button keeps its place in the page while the map moves.
        let button = markButtons.get(c.key);
        if (!button) {
            button = element('button', {type: 'button', onclick: () => pressMark(button.cluster)},
                element('span', {className: 'disc'}), element('span', {className: 'place'}));
            markButtons.set(c.key, button);
            $('marks').append(button);
        }
        used.add(c.key);
        button.cluster = c;
        button.className = `mark${chosen ? ' chosen' : ''}${c.events.some(e => e.id === state.hover) ? ' hover' : ''}`;
        button.style.left = `${c.x}px`;
        button.style.top = `${c.y}px`;
        const label = !single ? count(n) : n === 1 ? `${c.events[0].title[state.language]}, ${name}` : `${name}, ${count(n)}`;
        if (button.title !== label) {
            button.title = label;
            button.setAttribute('aria-label', label);
        }
        if (c.events.every(e => e.kind === c.events[0].kind))
            button.dataset.kind = c.events[0].kind;
        else
            delete button.dataset.kind;
        const [disc, placeName] = button.children;
        disc.style.width = disc.style.height = `${size}px`;
        disc.textContent = n > 1 ? number(n) : '';
        placeName.textContent = named ? name : '';
        placeName.style.left = `${22 + size / 2 + 3}px`;
    }
    for (const [key, button] of markButtons) {
        if (!used.has(key)) {
            button.remove();
            markButtons.delete(key);
        }
    }
    return [...taken, ...names];
}

function drawLabels(taken) {
    const {width, height, zoom} = view;
    const phone = innerWidth < 760;
    const globe = phone ? 72 : 104;
    // The globe, the zoom buttons and the row of controls cover the map too.
    taken.push([width - globe - 24, 0, width, globe + 20], [width - 62, height - (phone ? 215 : 205), width, height], [0, height - (phone ? 120 : 104), width, height]);
    const covered = box => taken.filter(t => overlaps(t, box)).length;
    const labels = [];
    const put = (className, text, x, y, box) => {
        taken.push(box);
        const el = element('span', {className: `map-label ${className}`, textContent: text});
        el.style.left = `${x}px`;
        el.style.top = `${y}px`;
        labels.push(el);
    };
    const border = geography.borders[state.border];

    // The names of the four parts are always shown: at their usual point, else
    // at the freest point inside the part, else just outside it.
    const fontSize = phone ? 16 : 19;
    for (const [part, name] of Object.entries(PARTS)) {
        const hw = name.length * fontSize * 0.31 + 3;
        const hh = fontSize * 0.62;
        const x0 = screenX(mapX(PART_ANCHORS[part][0]));
        const y0 = screenY(mapY(PART_ANCHORS[part][1]));
        const boxAt = (x, y) => [x - hw, y - hh, x + hw, y + hh];
        const onScreen = (x, y) => x > hw + 2 && x < width - hw - 2 && y > hh + 2 && y < height - hh - 2;
        const inPart = (x, y) => insideShape(border.shapes[part], (x - width / 2) / zoom + view.x, (y - height / 2) / zoom + view.y);
        const edge = (x, y) => [[-hw, -hh], [hw, -hh], [-hw, hh], [hw, hh]].filter(([dx, dy]) => !inPart(x + dx, y + dy)).length * 30;
        let best = null;
        const consider = (x, y, cost) => {
            if (!onScreen(x, y))
                return;
            const total = covered(boxAt(x, y)) * 400 + cost;
            if (!best || total < best.cost)
                best = {x, y, cost: total};
        };
        if (zoom >= 0.5) {
            if (inPart(x0, y0))
                consider(x0, y0, edge(x0, y0) / 3);
            if (!best || best.cost > 0) {
                const step = 2 ** Math.ceil(Math.log2(22 / zoom));
                const left = Math.ceil((view.x - width / 2 / zoom) / step) * step;
                const top = Math.ceil((view.y - height / 2 / zoom) / step) * step;
                for (let wx = left; screenX(wx) < width; wx += step) {
                    for (let wy = top; screenY(wy) < height; wy += step) {
                        const x = screenX(wx);
                        const y = screenY(wy);
                        if (onScreen(x, y) && insideShape(border.shapes[part], wx, wy)) {
                            const away = zoom < 2 ? Math.hypot(x - x0, y - y0) : Math.hypot(x - width / 2, y - height / 2) * 0.4;
                            consider(x, y, away + edge(x, y) + 1);
                        }
                    }
                }
            }
        }
        const nearScreen = x0 > -60 && x0 < width + 60 && y0 > -60 && y0 < height + 60;
        if (nearScreen && (zoom < 0.5 || !best || best.cost >= 250)) {
            const direction = part === 'rojava' && zoom < 0.5 ? 160 : PART_ESCAPE[part];
            for (let far = 16; far <= 170; far += 14) {
                for (const turn of [0, 25, -25, 50, -50]) {
                    const angle = (direction + turn) * Math.PI / 180;
                    consider(x0 + Math.cos(angle) * far * 1.25, y0 + Math.sin(angle) * far, (zoom < 0.5 ? 0 : 70) + far + Math.abs(turn) * 0.5);
                }
            }
        }
        if (best)
            put('part', name, best.x, best.y, boxAt(best.x, best.y));
    }

    if (state.provinces && zoom > 0.45) {
        for (const {name, at, room} of border.labels) {
            const text = geography.provinces[name][state.language];
            const hw = text.length * (isRtl() ? 3.2 : 3.6) + 3;
            const radius = room * zoom;
            const x = screenX(at[0]);
            if (radius * 2.1 < hw * 2 || x < -90 || x > width + 90)
                continue;
            for (const shift of [0, -0.45, 0.45, -0.75, 0.75]) {
                const y = screenY(at[1]) + shift * radius;
                const box = [x - hw, y - 8, x + hw, y + 8];
                if (!covered(box)) {
                    put('province', text, x, y, box);
                    break;
                }
            }
        }
    }
    if (zoom > 0.45) {
        for (const {at, name, near} of LANDS) {
            if (near && zoom < 2)
                continue;
            const x = screenX(mapX(at[0]));
            const y = screenY(mapY(at[1]));
            const hw = name[state.language].length * 3.8;
            const box = [x - hw, y - 9, x + hw, y + 9];
            if (!covered(box))
                put('land-name', name[state.language], x, y, box);
        }
    }
    // Every city has its dot; its name appears where nothing else is, the
    // largest cities first, and with more room between them from afar.
    if (zoom > 0.45) {
        const shown = new Set(labels.map(el => el.textContent));
        const gap = Math.max(2, 14 - zoom * 3);
        for (const {name, x: cx, y: cy} of shownCities) {
            const x = screenX(cx);
            const y = screenY(cy);
            const text = name[state.language];
            if (x < -90 || y < -9 || x > width + 90 || y > height + 9 || (zoom < 3 && shown.has(text)))
                continue;
            const w = text.length * (isRtl() ? 6 : 6.6) + 2;
            const side = [1, -1].find(way => !covered([x + (way > 0 ? 5 : -5 - w) - gap, y - 7 - gap / 2, x + (way > 0 ? 5 + w : -5) + gap, y + 7 + gap / 2]));
            if (side)
                put('city', text, x + side * (5 + w / 2), y, [x + (side > 0 ? -3 : -5 - w), y - 7, x + (side > 0 ? 5 + w : 3), y + 7]);
        }
    }
    $('labels').replaceChildren(...labels);
}

function drawMap() {
    const {x, y, zoom, width, height} = view;
    $('world').setAttribute('transform', `translate(${(width / 2 - x * zoom).toFixed(2)} ${(height / 2 - y * zoom).toFixed(2)}) scale(${zoom.toFixed(5)})`);
    $('provinces').style.display = state.provinces && zoom > 0.3 ? '' : 'none';
    $('cities').style.strokeWidth = `${Math.min(4, 1 + zoom * 2).toFixed(1)}px`;
    drawLabels(drawMarks());
    $('clicked').hidden = !state.clicked;
    if (state.clicked) {
        $('clicked').style.left = `${screenX(state.clicked[0])}px`;
        $('clicked').style.top = `${screenY(state.clicked[1])}px`;
    }
}

function measure() {
    const {clientWidth, clientHeight} = surface;
    if (!clientWidth || !clientHeight || (clientWidth === view.width && clientHeight === view.height))
        return;
    view.width = clientWidth;
    view.height = clientHeight;
    Object.assign(view, view.moved ? limit({x: view.x, y: view.y, zoom: limitZoom(view.zoom)}) : fit(HOME));
    draw();
}

// Mouse, touch and pen: one pointer pans, two pinch, a still press asks what
// happened near that point.
function listenToMap() {
    const pointers = new Map();
    let travelled = 0;
    const point = ev => {
        const box = surface.getBoundingClientRect();
        return [ev.clientX - box.left, ev.clientY - box.top];
    };
    // Only a moving pointer is taken from the mark it started on, so a still
    // press on a mark remains a click.
    const capture = () => [...pointers.keys()].forEach(id => surface.setPointerCapture(id));
    const pan = (dx, dy) => moveTo({zoom: view.zoom, x: view.x - dx / view.zoom, y: view.y - dy / view.zoom});

    surface.addEventListener('wheel', ev => {
        ev.preventDefault();
        stopFlight();
        zoomAt(...point(ev), Math.exp(-ev.deltaY * (ev.deltaMode === 1 ? 20 : 1) * (ev.ctrlKey ? 0.01 : 0.0018)));
    }, {passive: false});
    surface.addEventListener('pointerdown', ev => {
        if (ev.button > 0)
            return;
        stopFlight();
        pointers.set(ev.pointerId, point(ev));
        travelled = pointers.size === 1 ? 0 : Infinity;
        if (travelled)
            capture();
    });
    surface.addEventListener('pointermove', ev => {
        const from = pointers.get(ev.pointerId);
        if (!from)
            return;
        const to = point(ev);
        const dx = to[0] - from[0];
        const dy = to[1] - from[1];
        if (pointers.size === 1) {
            travelled += Math.hypot(dx, dy);
            if (travelled > 5) {
                capture();
                pan(dx, dy);
            }
        } else {
            const [, other] = [...pointers].find(([id]) => id !== ev.pointerId);
            const before = Math.hypot(from[0] - other[0], from[1] - other[1]) || 1;
            const after = Math.hypot(to[0] - other[0], to[1] - other[1]) || 1;
            pan(dx / 2, dy / 2);
            zoomAt((to[0] + other[0]) / 2, (to[1] + other[1]) / 2, after / before);
        }
        pointers.set(ev.pointerId, to);
    });
    surface.addEventListener('pointerup', ev => {
        if (!pointers.delete(ev.pointerId) || pointers.size || travelled > 5)
            return;
        if (ev.target.closest('.mark'))
            return;
        const [x, y] = point(ev);
        change({clicked: [(x - view.width / 2) / view.zoom + view.x, (y - view.height / 2) / view.zoom + view.y], group: null, selected: null});
        $('rows').scrollTop = 0;
    });
    surface.addEventListener('pointercancel', ev => pointers.delete(ev.pointerId));
}

function listenToControls() {
    $('language').onchange = ev => {
        try {
            localStorage.setItem('roj-map-language', ev.target.value);
        } catch { /* storage unavailable */ }
        change({language: ev.target.value});
    };
    $('search').oninput = ev => change({query: ev.target.value, group: null, clicked: null});
    $('part').onchange = ev => change({part: ev.target.value, group: null, clicked: null});
    $('border').onchange = ev => change({border: ev.target.value});
    $('toggle-provinces').onclick = () => change({provinces: !state.provinces});
    $('show-all').onclick = () => change({query: '', kind: 'all', part: 'all', group: null, clicked: null});
    $('zoom-in').onclick = () => flyTo({x: view.x, y: view.y, zoom: limitZoom(view.zoom * 1.8)});
    $('zoom-out').onclick = () => flyTo({x: view.x, y: view.y, zoom: limitZoom(view.zoom / 1.8)});
    $('home').onclick = () => flyTo(fit(HOME));

    const step = by => () => {
        const shown = events.filter(matches);
        const all = shown.length ? shown : events;
        const i = all.findIndex(e => e.id === state.selected);
        select(all[(i + by + all.length) % all.length].id, {fromMap: true});
    };
    $('previous').onclick = step(-1);
    $('next').onclick = step(1);
    $('back').onclick = $('close-detail').onclick = closeEvent;

    const showGlobe = shown => {
        $('globe-view').hidden = !shown;
        $(shown ? 'close-globe' : 'open-globe').focus();
    };
    $('open-globe').onclick = () => showGlobe(true);
    $('close-globe').onclick = () => showGlobe(false);
    $('to-map').onclick = () => {
        showGlobe(false);
        flyTo(fit(HOME));
    };
    $('globe-view').onkeydown = ev => {
        if (ev.key === 'Escape')
            showGlobe(false);
    };
}

// The edge of the event's panel, dragged like the border of a spreadsheet column.
function listenToResize() {
    const handle = $('resize');
    const panel = $('detail');
    const KEY = 'roj-map-detail-width';
    const setWidth = width => {
        if (width)
            app.style.setProperty('--detail-width', `${Math.round(width)}px`);
        else
            app.style.removeProperty('--detail-width');
    };
    const describe = () => handle.setAttribute('aria-valuenow', panel.offsetWidth);
    // Keeps what is shown: the style sheet limits the width to the window.
    const save = () => {
        setWidth(panel.offsetWidth);
        try {
            localStorage.setItem(KEY, panel.offsetWidth);
        } catch { /* storage unavailable */ }
    };
    const outwards = () => isRtl() ? 1 : -1;
    try {
        setWidth(Number(localStorage.getItem(KEY)));
    } catch { /* storage unavailable */ }

    let from = null;
    handle.onpointerdown = ev => {
        if (ev.button > 0)
            return;
        ev.preventDefault();
        handle.focus({focusVisible: false});
        handle.setPointerCapture(ev.pointerId);
        handle.classList.add('dragging');
        from = {x: ev.clientX, width: panel.offsetWidth, moved: false};
    };
    handle.onpointermove = ev => {
        if (!from || (!from.moved && Math.abs(ev.clientX - from.x) < 3))
            return;
        from.moved = true;
        setWidth(Math.max(1, from.width + (ev.clientX - from.x) * outwards()));
    };
    handle.onlostpointercapture = () => {
        if (from?.moved)
            save();
        from = null;
        handle.classList.remove('dragging');
    };
    handle.ondblclick = () => {
        setWidth(0);
        try {
            localStorage.removeItem(KEY);
        } catch { /* storage unavailable */ }
    };
    handle.onkeydown = ev => {
        const step = {ArrowLeft: -24, ArrowRight: 24}[ev.key];
        if (!step)
            return;
        ev.preventDefault();
        setWidth(panel.offsetWidth + step * outwards());
        save();
    };
    new ResizeObserver(describe).observe(panel);
}

async function load(url) {
    const response = await fetch(url);
    if (!response.ok)
        throw new Error(`${url}: ${response.status}`);
    return response.json();
}

// The description in kurdish.json ends with "Year" and "Sources" lines.
const firstLine = text => text.split('\n')[0];

function joinEvents(kurdish, map) {
    return kurdish.events.filter(e => map.events[e.id]).map(e => {
        const extra = map.events[e.id];
        const place = map.places[extra.place];
        const title = {...e.title, ...extra.title};
        return {
            ...extra, id: e.id, calendar: e.calendar, month: e.month, day: e.day, year: e.since, title,
            place: place.name, at: place.at && [mapX(place.at[1]), mapY(place.at[0])],
            description: {...Object.fromEntries(Object.entries(e.description).map(([lang, text]) => [lang, firstLine(text)])), ...extra.description},
            searchable: [...Object.values(title), ...Object.values(place.name), PARTS[extra.part], e.since].join(' ').toLowerCase(),
        };
    }).sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999) || a.month - b.month || a.day - b.day);
}

async function start() {
    try {
        const saved = localStorage.getItem('roj-map-language');
        if (saved in TEXTS)
            state.language = saved;
    } catch { /* storage unavailable */ }
    texts = TEXTS[state.language];
    try {
        const [kurdish, map, shapes, towns] = await Promise.all([
            load('../calendar/engine/data/events/kurdish.json'), load('data/events.json'), load('data/geography.json'), load('data/cities.json'),
        ]);
        events = joinEvents(kurdish, map);
        geography = shapes;
        cities = towns.map(({at, name}) => ({name, x: mapX(at[1]), y: mapY(at[0])}));
    } catch (error) {
        console.error(error);
        app.replaceChildren(element('p', {className: 'map-message', textContent: texts.failed, role: 'alert'}));
        return;
    }
    const {far, near, lakes, rivers} = geography.land;
    for (const [id, d] of Object.entries({far, near, countries: near, lakes, rivers}))
        $(id).setAttribute('d', d);
    listenToMap();
    listenToControls();
    listenToResize();
    new ResizeObserver(measure).observe(surface);
    drawPanels();
    panelsChanged = false;
    measure();
    draw();
}

start();
