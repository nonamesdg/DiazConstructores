(() => {
const $ = id => document.getElementById(id), N = v => +v || 0, F = (x, d = 2) => x.toFixed(d);
// [nombre, cantidad, W, h/día, días/mes, hora de inicio] — inventario de la tesis
const EQ = [
  ['Ingleteadora Makita LS1040 (1)', 1, 1650, 1.25, 26, 9],
  ['Ingleteadora Makita LS1040 (2)', 1, 1650, 1.25, 26, 9],
  ['Laptop', 1, 45, 5, 26, 9],
  ['PC de escritorio', 1, 120, 1, 26, 15],
  ['Router', 1, 8, 24, 30, 0],
  ['Iluminación', 1, 40, 5, 26, 13],
  ['Cargadores de herramientas inalámbricas', 1, 200, 2.164, 26, 13]
];
$('eqt').innerHTML = '<tr><th>Equipo</th><th>Cant.</th><th>Potencia (W)</th><th>h/día</th><th>Días/mes</th><th>Inicio (h)</th></tr>' +
  EQ.map((e, i) => `<tr><td>${e[0]}</td>` + e.slice(1).map((v, j) =>
    `<td><input type="number" step="any" min="0" data-i="${i}" data-j="${j + 1}" value="${v}"></td>`).join('') + '</tr>').join('');

const blk = h => h >= 18 && h < 23 ? 'p' : h < 7 ? 'v' : 'r'; // bloques ELFEC
const read = () => EQ.map((e, i) => [e[0], ...[1, 2, 3, 4, 5].map(j => N(document.querySelector(`[data-i="${i}"][data-j="${j}"]`).value))]);

function model(rows) {
  const kw = Array(24).fill(0), eb = {p: 0, r: 0, v: 0}; let E = 0;
  rows.forEach(([, q, w, h, d, s]) => {
    const P = q * w / 1000; let rem = Math.min(Math.max(h, 0), 24), pos = ((s % 24) + 24) % 24;
    while (rem > 1e-9) {
      const i = Math.floor(pos) % 24, take = Math.min(rem, Math.floor(pos) + 1 - pos);
      kw[i] += P * take; eb[blk(i)] += P * take * d; E += P * take * d; rem -= take; pos += take;
    }
  });
  return {kw, eb, E, peak: Math.max(...kw)};
}
const cost = m => $('cat').value === 'p' ? m.E * N($('tau').value)
  : m.eb.p * N($('tp1').value) + m.eb.r * N($('tp2').value) + m.eb.v * N($('tp3').value);

function optimize(rows) {
  const o = rows.map(r => [...r]);
  if ($('m1').checked) { o[0][3] -= .15; o[1][3] -= .15; o[3][3] -= .25; o[5][3] -= 1; }
  if ($('m2').checked) o[6][5] = 0;
  if ($('m3').checked) o[1][5] = (o[0][5] + 4) % 24;
  return o.map(r => (r[3] = Math.max(0, r[3]), r));
}

function render() {
  const g = $('cat').value === 'g';
  $('tp').hidden = g; $('tg').hidden = !g;
  const rows = read(), b = model(rows), o = model(optimize(rows)), cb = cost(b), co = cost(o);
  const hb = b.kw.indexOf(b.peak), ho = o.kw.indexOf(o.peak), fk = N($('fk').value);
  const max = Math.max(b.peak, o.peak, .1);
  const hh = h => String(h).padStart(2, '0') + ':00';
  let h = '<h2>Resultados</h2>';
  if (fk > 0 && b.E > fk * 3) h += `<div class="warn">El inventario estima <b>${F(b.E, 1)} kWh/mes</b> pero la boleta registra <b>${F(fk, 1)} kWh</b> (${F(b.E / fk, 1)} veces más). Verifica que la boleta corresponda al taller y mide los equipos antes de confiar en los ahorros.</div>`;
  h += `<div class="kpis">
   <div class="kpi">Energía actual<b>${F(b.E, 1)} kWh/mes</b></div>
   <div class="kpi ok">Energía optimizada<b>${F(o.E, 1)} kWh/mes</b></div>
   <div class="kpi">Costo actual (energía)<b>${F(cb)} Bs/mes</b></div>
   <div class="kpi ok">Costo optimizado<b>${F(co)} Bs/mes</b></div>
   <div class="kpi ok">Ahorro<b>${F(cb - co)} Bs/mes</b>${F((cb - co) * 12)} Bs/año</div>
   <div class="kpi">Mayor demanda simultánea<b>${F(b.peak)} kW</b>a las ${hh(hb)} → optimizada ${F(o.peak)} kW (${hh(ho)})</div></div>`;
  h += `<b style="font-size:.88rem">Demanda en un día de trabajo (kW por hora)</b>
   <div class="legend"><i class="b1"></i>Actual<i class="b2"></i>Optimizada · <span style="color:#b45309">horas en naranja = pico ELFEC 18–23 h</span></div>
   <div class="chart">${b.kw.map((v, i) => `<div class="col" title="${hh(i)}: ${F(v)} kW → ${F(o.kw[i])} kW"><div class="bars"><i class="b1" style="height:${v / max * 100}%"></i><i class="b2" style="height:${o.kw[i] / max * 100}%"></i></div></div>`).join('')}</div>
   <div class="lbl">${b.kw.map((_, i) => `<span class="${blk(i) === 'p' ? 'pk' : ''}">${i}</span>`).join('')}</div>
   <table style="margin-top:10px"><tr><th>Bloque ELFEC</th><th>Actual (kWh/mes)</th><th>Optimizado (kWh/mes)</th></tr>
   <tr><td>Pico 18:00–23:00</td><td>${F(b.eb.p)}</td><td>${F(o.eb.p)}</td></tr>
   <tr><td>Resto 07:00–18:00 y 23:00–24:00</td><td>${F(b.eb.r)}</td><td>${F(o.eb.r)}</td></tr>
   <tr><td>Valle 00:00–07:00</td><td>${F(b.eb.v)}</td><td>${F(o.eb.v)}</td></tr></table>
   <p class="hint">${g ? 'Con bloques horarios, mover consumo del pico al valle reduce el costo.' : 'Con precio único por kWh, mover la hora no cambia el costo en Bs; reduce la demanda simultánea y ayuda a evitar picos.'} Costo calculado solo con energía (sin cargo fijo, tasas ni potencia).</p>`;
  $('eres').innerHTML = h;
}
document.querySelectorAll('#viewEnergy input,#viewEnergy select').forEach(el => el.addEventListener('input', render));
render();

// Pestañas
document.querySelectorAll('.tab').forEach(t => t.onclick = () => {
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x === t));
  const f = t.dataset.v === 'fuel';
  $('viewFuel').hidden = !f; $('viewEnergy').hidden = f;
  if (f) setTimeout(() => map.invalidateSize(), 50);
});
})();
