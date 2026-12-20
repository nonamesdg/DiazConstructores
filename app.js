const $ = id => document.getElementById(id);
const BASE_DEFAULT = [-17.3935, -66.157]; // Cochabamba (cámbialo con "Guardar sede")
const map = L.map('map').setView(BASE_DEFAULT, 12);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 19, attribution: '© OpenStreetMap'}).addTo(map);

let mode = 'A', pts = {A: null, B: null}, markers = {}, layers = L.layerGroup().addTo(map);

const pin = (n, color) => L.divIcon({className: '', iconSize: [30, 30], iconAnchor: [15, 30],
  html: `<div class="pin" style="background:${color}"><span>${n}</span></div>`});

function setPoint(k, latlng) {
  pts[k] = latlng;
  if (markers[k]) markers[k].setLatLng(latlng);
  else markers[k] = L.marker(latlng, {icon: pin(k === 'A' ? 1 : 2, k === 'A' ? '#0a3d91' : '#38bdf8')}).addTo(map);
  markers[k].bindTooltip(k === 'A' ? 'Empresa (origen)' : 'Destino');
}
function setMode(m) {
  mode = m;
  $('modeA').classList.toggle('active', m === 'A');
  $('modeB').classList.toggle('active', m === 'B');
}
$('modeA').onclick = () => setMode('A');
$('modeB').onclick = () => setMode('B');
map.on('click', e => { setPoint(mode, e.latlng); if (mode === 'A') setMode('B'); });

// Sede guardada de la empresa
try {
  const s = JSON.parse(localStorage.getItem('sede') || 'null');
  if (s) { setPoint('A', L.latLng(s.lat, s.lng)); map.setView(s, 13); setMode('B'); }
} catch (e) {}
$('saveBase').onclick = () => {
  if (!pts.A) return alert('Primero marca el punto ① en el mapa.');
  try { localStorage.setItem('sede', JSON.stringify(pts.A)); alert('Sede guardada.'); } catch (e) {}
};

// Mi ubicación
$('gps').onclick = () => navigator.geolocation
  ? navigator.geolocation.getCurrentPosition(p => {
      const ll = L.latLng(p.coords.latitude, p.coords.longitude);
      setPoint('B', ll); map.setView(ll, 14);
    }, () => alert('No se pudo obtener tu ubicación.'))
  : alert('Tu navegador no admite geolocalización.');

// Buscador de direcciones (Nominatim / OpenStreetMap)
$('go').onclick = async () => {
  const q = $('q').value.trim(); if (!q) return;
  try {
    const r = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=bo&q=' + encodeURIComponent(q));
    const d = await r.json();
    if (!d.length) return alert('Sin resultados.');
    const ll = L.latLng(+d[0].lat, +d[0].lon);
    setPoint(mode, ll); map.setView(ll, 15);
    if (mode === 'A') setMode('B');
  } catch (e) { alert('Error en la búsqueda.'); }
};
$('q').addEventListener('keydown', e => e.key === 'Enter' && $('go').click());

// Consumo: el rendimiento base se ajusta según la velocidad media (supuesto del modelo)
function factorVel(v) { return v < 20 ? 1.35 : v < 35 ? 1.15 : v <= 80 ? 1 : 1.12; }
function fuel(km, hrs, eff, price) {
  const v = km / hrs, litros = km / (eff / factorVel(v));
  return {litros, costo: litros * price, v};
}
const fmtT = s => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };

$('calc').onclick = async () => {
  if (!pts.A || !pts.B) return alert('Marca ① la empresa y ② el destino en el mapa.');
  const price = +$('price').value, eff = +$('eff').value, mult = $('round').checked ? 2 : 1;
  if (!(price > 0) || !(eff > 0)) return alert('Revisa el precio y el rendimiento.');
  $('calc').textContent = 'Calculando…';
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${pts.A.lng},${pts.A.lat};${pts.B.lng},${pts.B.lat}?alternatives=true&overview=full&geometries=geojson`;
    const d = await (await fetch(url)).json();
    if (d.code !== 'Ok') throw 0;
    const rs = d.routes.map((r, i) => {
      const km = r.distance / 1000 * mult, s = r.duration * mult;
      return {i, km, s, geo: r.geometry, ...fuel(km, s / 3600, eff, price)};
    });
    const fast = rs.reduce((a, b) => b.s < a.s ? b : a);
    const eco = rs.reduce((a, b) => b.costo < a.costo ? b : a);
    show(rs, fast, eco, mult);
  } catch (e) { alert('No se pudo calcular la ruta. Revisa tu conexión o elige puntos en zonas con calles.'); }
  $('calc').textContent = 'Calcular ruta óptima';
};

function show(rs, fast, eco, mult) {
  layers.clearLayers();
  const draw = (r, style) => L.geoJSON(r.geo, {style}).addTo(layers);
  rs.forEach(r => r !== fast && r !== eco && draw(r, {color: '#94a3b8', weight: 4, opacity: .7}));
  if (eco !== fast) draw(eco, {color: '#38bdf8', weight: 6, dashArray: '8 8'});
  const fl = draw(fast, {color: '#0a3d91', weight: 6});
  map.fitBounds(fl.getBounds(), {padding: [40, 40]});

  const card = (t, r, cls) => `<div class="res ${cls}"><b>${t}</b>
    <div><span>Tiempo</span><span class="big">${fmtT(r.s)}</span></div>
    <div><span>Distancia</span><span>${r.km.toFixed(1)} km</span></div>
    <div><span>Combustible</span><span>${r.litros.toFixed(2)} L</span></div>
    <div><span>Costo</span><span class="big">${r.costo.toFixed(2)} Bs</span></div></div>`;
  let h = card('⚡ Ruta más rápida', fast, '');
  if (eco !== fast) {
    h += card('⛽ Ruta más económica', eco, 'eco');
    const ahorro = fast.costo - eco.costo;
    h += `<div class="save">Ahorro: ${ahorro.toFixed(2)} Bs y ${(fast.litros - eco.litros).toFixed(2)} L (+${fmtT(eco.s - fast.s)} de viaje)</div>`;
  } else h += `<div class="save">La ruta más rápida también es la más económica.</div>`;
  $('cards').innerHTML = h;

  const straight = map.distance(pts.A, pts.B) / 1000;
  $('alts').innerHTML = rs.length > 1 ? '<b style="font-size:.85rem">Alternativas</b>' + rs.map(r =>
    `<div class="alt"><span>Opción ${r.i + 1}${r === fast ? ' ⚡' : ''}${r === eco ? ' ⛽' : ''}</span><span>${r.km.toFixed(1)} km · ${fmtT(r.s)} · ${r.costo.toFixed(2)} Bs</span></div>`).join('') : '';
  $('note').textContent = `Distancia en línea recta: ${(straight * mult).toFixed(1)} km (referencia geométrica). El consumo es una estimación: usa el rendimiento y precio de tu bitácora real.`;
  $('out').hidden = false;
  $('out').scrollIntoView({behavior: 'smooth', block: 'nearest'});
}
