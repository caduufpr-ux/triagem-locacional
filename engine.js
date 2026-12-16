/* Motor de cálculo da triagem locacional.
   Distâncias no elipsoide GRS80/SIRGAS 2000 via projeção transversa de Mercator local
   centrada no empreendimento; geometria plana exata nessa projeção. */
(function (root) {
  const proj4 = root.proj4 || (typeof require !== "undefined" ? require("proj4") : null);

  // ---------- leitura de coordenadas ----------
  function num(s) { return parseFloat(String(s).replace(",", ".")); }

  function utmParaGeo(zona, sul, e, n) {
    const def = `+proj=utm +zone=${zona}${sul ? " +south" : ""} +ellps=GRS80 +units=m +no_defs`;
    const [lon, lat] = proj4(def, "EPSG:4326", [e, n]);
    return [lon, lat];
  }

  function gmsParaDec(txt) {
    // ex.: 2°30'15.2"S  ou  2 30 15 S  ou  -2°30'15"
    const m = txt.match(/(-?\d+(?:[.,]\d+)?)\s*[°º:d ]\s*(\d+(?:[.,]\d+)?)?\s*['′m ]?\s*(\d+(?:[.,]\d+)?)?\s*["″s]?\s*([NSLEOW])?/i);
    if (!m) return null;
    let v = Math.abs(num(m[1])) + (m[2] ? num(m[2]) / 60 : 0) + (m[3] ? num(m[3]) / 3600 : 0);
    const h = (m[4] || "").toUpperCase();
    if (num(m[1]) < 0 || h === "S" || h === "O" || h === "W") v = -v;
    return { v, h };
  }

  /** Lê uma linha de texto e devolve [lon, lat] (graus decimais) ou lança erro em português. */
  function lerCoordenada(linha) {
    const t = linha.trim().replace(/(\d)\s*m\b/gi, "$1").replace(/[\/|]/g, " ").replace(/\s+/g, " ").trim();
    if (!t) return null;
    // UTM: "20 M 780702 E 9886571 S", "20M 780702 9886571", "23L 186060.3L 8251691.3N"
    let m = t.match(/^(\d{1,2})\s*([C-HJ-NP-X])?\s*[,;]?\s*(\d{5,7}(?:[.,]\d+)?)\s*(?:m)?\s*[EL]?\s*[,;]?\s*(\d{6,8}(?:[.,]\d+)?)\s*(?:m)?\s*([NS])?$/i);
    if (!m) m = t.match(/^(\d{1,2})\s*([C-HJ-NP-X])\s+(\d{5,7}(?:[.,]\d+)?)\s*[A-Z]?\s+(\d{6,8}(?:[.,]\d+)?)\s*([NS])?$/i);
    if (m) {
      const zona = +m[1], banda = (m[2] || "").toUpperCase(), e = num(m[3]), n = num(m[4]);
      if (zona < 18 || zona > 25) throw new Error(`Fuso UTM ${zona} fora do Brasil (18 a 25).`);
      let sul;
      if (banda) sul = banda < "N";
      else if (m[5]) sul = m[5].toUpperCase() === "S" && n > 5e6; // "S" depois do N pode ser só o sufixo de northing
      else sul = n > 5e6; // no Brasil, northing > 5.000 km indica hemisfério sul
      if (banda === "" && m[5] && m[5].toUpperCase() === "S") sul = true;
      return utmParaGeo(zona, sul, e, n);
    }
    // GMS: dois grupos com ° ou hemisfério
    if (/[°º'"′″]|\d\s*[NSLOW]\b/i.test(t)) {
      const partes = t.split(/[,;]|\s(?=-?\d+\s*[°º])/).map(s => s.trim()).filter(Boolean);
      if (partes.length === 2) {
        const a = gmsParaDec(partes[0]), b = gmsParaDec(partes[1]);
        if (a && b) return ordenar(a.v, b.v, a.h, b.h);
      }
    }
    // decimal: "lat, lon" ou "lon lat"
    const nums = t.match(/-?\d+(?:[.,]\d+)?/g);
    if (nums && nums.length === 2 && /^[\s\-\d.,;]+$/.test(t.replace(/(\d),(\d)/g, "$1.$2"))) {
      // decimais com vírgula: "-2,123; -60,456" ou "-2.123, -60.456"
      const sep = t.includes(";") ? ";" : (t.match(/\d\.\d/) ? /[,\s]+/ : /\s+/);
      const ps = t.split(sep).map(s => s.trim()).filter(Boolean);
      if (ps.length === 2) return ordenar(num(ps[0]), num(ps[1]));
    }
    throw new Error(`Não reconheci a coordenada "${linha.trim()}". Use graus decimais (-2.0546, -59.8721), GMS (2°03'16"S 59°52'19"W) ou UTM (20 M 780702 E 9886571 S).`);
  }

  function ordenar(a, b, ha, hb) {
    // decide qual é latitude: hemisférios explícitos ou faixas do Brasil (lat -34..6, lon -74..-28)
    if (ha && /[NS]/.test(ha)) return [b, a];
    if (hb && /[NS]/.test(hb)) return [a, b];
    const ehLat = v => v >= -34.5 && v <= 6;
    const ehLon = v => v >= -75 && v <= -28;
    if (ehLat(a) && ehLon(b)) return [b, a];
    if (ehLon(a) && ehLat(b)) return [a, b];
    throw new Error(`Coordenada fora do Brasil: ${a}, ${b}.`);
  }

  // ---------- geometria ----------
  /** Achata um GeoJSON geometry em {pts, linhas, polis} em lon/lat. */
  function partes(g, acc = { pts: [], linhas: [], polis: [] }) {
    if (!g) return acc;
    const c = g.coordinates;
    switch (g.type) {
      case "Point": acc.pts.push(c); break;
      case "MultiPoint": c.forEach(p => acc.pts.push(p)); break;
      case "LineString": acc.linhas.push(c); break;
      case "MultiLineString": c.forEach(l => acc.linhas.push(l)); break;
      case "Polygon": acc.polis.push(c); break;
      case "MultiPolygon": c.forEach(p => acc.polis.push(p)); break;
      case "GeometryCollection": g.geometries.forEach(x => partes(x, acc)); break;
    }
    return acc;
  }

  function bbox(p) {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    const v = q => { if (q[0] < a) a = q[0]; if (q[1] < b) b = q[1]; if (q[0] > c) c = q[0]; if (q[1] > d) d = q[1]; };
    p.pts.forEach(v); p.linhas.forEach(l => l.forEach(v)); p.polis.forEach(r => r.forEach(rr => rr.forEach(v)));
    return [a, b, c, d];
  }

  function centro(p) { const b = bbox(p); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; }

  /** Cria a projeção local (metros) centrada em [lon, lat]. */
  function projecaoLocal(lonlat) {
    const def = `+proj=tmerc +lat_0=${lonlat[1]} +lon_0=${lonlat[0]} +k=1 +x_0=0 +y_0=0 +ellps=GRS80 +units=m +no_defs`;
    const f = proj4("EPSG:4326", def);
    return { fwd: q => f.forward(q), inv: q => f.inverse(q) };
  }

  /** Projeta partes para o plano local e monta segmentos. */
  function local(p, P) {
    const pts = p.pts.map(P.fwd);
    const segs = [], polis = [], prim = pts.slice();
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const cx = q => { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; };
    pts.forEach(cx);
    const addSegs = arr => { if (arr.length) prim.push(arr[0]); arr.forEach(cx); for (let i = 1; i < arr.length; i++) segs.push([arr[i - 1], arr[i]]); };
    p.linhas.forEach(l => addSegs(l.map(P.fwd)));
    p.polis.forEach(rings => { const rr = rings.map(r => r.map(P.fwd)); rr.forEach(addSegs); polis.push(rr); });
    return { pts, segs, polis, prim, bb: [x0, y0, x1, y1] };
  }

  function dentroAnel(pt, anel) {
    let d = false; const [x, y] = pt;
    for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
      const [xi, yi] = anel[i], [xj, yj] = anel[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) d = !d;
    }
    return d;
  }
  function dentroPoli(pt, aneis) { let d = false; for (const r of aneis) if (dentroAnel(pt, r)) d = !d; return d; }

  function pontoSeg(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
    let t = L ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const q = [a[0] + t * dx, a[1] + t * dy];
    return { d: Math.hypot(p[0] - q[0], p[1] - q[1]), q };
  }
  function cruza(a, b, c, d) {
    const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
    return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
  }

  /** Menor distância (m) entre geometrias locais S e T; devolve {d, a, b} (pontos mais próximos). */
  function distancia(S, T, limite = Infinity) {
    // contenção: basta o primeiro vértice de cada parte (se uma parte cruza a borda, o teste de cruzamento abaixo dá 0)
    const naCaixa = (v, bb) => v[0] >= bb[0] && v[0] <= bb[2] && v[1] >= bb[1] && v[1] <= bb[3];
    if (T.polis.length) for (const v of S.prim) if (naCaixa(v, T.bb)) for (const pl of T.polis) if (dentroPoli(v, pl)) return { d: 0, a: v, b: v };
    if (S.polis.length) for (const v of T.prim) if (naCaixa(v, S.bb)) for (const pl of S.polis) if (dentroPoli(v, pl)) return { d: 0, a: v, b: v };
    let best = { d: limite, a: null, b: null };
    const tb = T.bb;
    const testa = (d, a, b) => { if (d < best.d) best = { d, a, b }; };
    // ponto x ponto, ponto x segmento (com poda por caixa)
    const longe = (p, bb) => bb[0] - p[0] > best.d || p[0] - bb[2] > best.d || bb[1] - p[1] > best.d || p[1] - bb[3] > best.d;
    const sb = S.bb;
    for (const p of S.pts) {
      if (longe(p, tb)) continue;
      for (const q of T.pts) testa(Math.hypot(p[0] - q[0], p[1] - q[1]), p, q);
      for (const [a, b] of T.segs) {
        if (Math.min(a[0], b[0]) - p[0] > best.d || p[0] - Math.max(a[0], b[0]) > best.d || Math.min(a[1], b[1]) - p[1] > best.d || p[1] - Math.max(a[1], b[1]) > best.d) continue;
        const r = pontoSeg(p, a, b); testa(r.d, p, r.q); }
    }
    for (const q of T.pts) {
      if (longe(q, sb)) continue;
      for (const [a, b] of S.segs) {
        if (Math.min(a[0], b[0]) - q[0] > best.d || q[0] - Math.max(a[0], b[0]) > best.d || Math.min(a[1], b[1]) - q[1] > best.d || q[1] - Math.max(a[1], b[1]) > best.d) continue;
        const r = pontoSeg(q, a, b); testa(r.d, r.q, q); }
    }
    // segmento x segmento (com poda por caixa)
    // ordena os segmentos do alvo por x mínimo para varrer só a faixa útil
    const TS = T.segs.length > 64 ? (T._ord || (T._ord = T.segs.map(([c, d]) => [c, d, Math.min(c[0], d[0]), Math.max(c[0], d[0])]).sort((u, v) => u[2] - v[2]))) : null;
    let maxW = 0; if (TS) { if (T._w === undefined) { for (const t of TS) maxW = Math.max(maxW, t[3] - t[2]); T._w = maxW; } maxW = T._w; }
    const prim = x => { let lo = 0, hi = TS.length; while (lo < hi) { const m = (lo + hi) >> 1; if (TS[m][2] < x) lo = m + 1; else hi = m; } return lo; };
    for (const [a, b] of S.segs) {
      const sx0 = Math.min(a[0], b[0]), sx1 = Math.max(a[0], b[0]), sy0 = Math.min(a[1], b[1]), sy1 = Math.max(a[1], b[1]);
      if (tb[0] - sx1 > best.d || sx0 - tb[2] > best.d || tb[1] - sy1 > best.d || sy0 - tb[3] > best.d) continue;
      const lista = TS ? (() => { const out = []; for (let i = prim(sx0 - best.d - maxW); i < TS.length && TS[i][2] <= sx1 + best.d; i++) out.push(TS[i]); return out; })() : T.segs;
      for (const [c, d] of lista) {
        if (Math.min(c[0], d[0]) - sx1 > best.d || sx0 - Math.max(c[0], d[0]) > best.d ||
            Math.min(c[1], d[1]) - sy1 > best.d || sy0 - Math.max(c[1], d[1]) > best.d) continue;
        if (cruza(a, b, c, d)) return { d: 0, a, b: a };
        let r = pontoSeg(a, c, d); testa(r.d, a, r.q);
        r = pontoSeg(b, c, d); testa(r.d, b, r.q);
        r = pontoSeg(c, a, b); testa(r.d, r.q, c);
        r = pontoSeg(d, a, b); testa(r.d, r.q, d);
      }
    }
    return best;
  }

  const RUMOS = ["N", "NE", "L", "SE", "S", "SO", "O", "NO"];
  function rumo(a, b) {
    const ang = (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI + 360) % 360;
    return RUMOS[Math.round(ang / 45) % 8];
  }

  /** Prepara o empreendimento: partes em lon/lat, centro, projeção e geometria local. */
  function prepararSitio(geojsonGeoms) {
    const p = { pts: [], linhas: [], polis: [] };
    geojsonGeoms.forEach(g => partes(g, p));
    if (!p.pts.length && !p.linhas.length && !p.polis.length) throw new Error("Nenhuma geometria encontrada.");
    const c = centro(p), P = projecaoLocal(c);
    return { p, c, P, L: local(p, P), bb: bbox(p) };
  }

  /** Índice de feições: guarda partes e caixa de cada uma. */
  function indexar(fc) {
    return fc.features.map(f => { const p = partes(f.geometry); return { f, p, bb: bbox(p) }; });
  }

  /** Feições a até raioKm do sítio, com distância (km) e rumo. */
  function buscar(sitio, indice, raioKm) {
    const lat = (sitio.bb[1] + sitio.bb[3]) / 2;
    const dLat = raioKm / 110.5 + 0.01, dLon = raioKm / (111.3 * Math.cos(lat * Math.PI / 180)) + 0.01;
    const [x0, y0, x1, y1] = sitio.bb, out = [];
    for (const it of indice) {
      const b = it.bb;
      if (b[2] < x0 - dLon || b[0] > x1 + dLon || b[3] < y0 - dLat || b[1] > y1 + dLat) continue;
      const r = distancia(sitio.L, local(it.p, sitio.P), raioKm * 1000 + 1);
      if (r.a && r.d / 1000 <= raioKm) {
        out.push({ f: it.f, km: r.d / 1000, rumo: r.d === 0 ? "—" : rumo(r.a, r.b),
                   perto: r.b ? sitio.P.inv(r.b) : null });
      }
    }
    return out.sort((a, b) => a.km - b.km);
  }

  /** O sítio está dentro do polígono (lon/lat)? "sim" | "parcial" | "não". */
  function dentroRegiao(sitio, geom) {
    const pr = partes(geom); let vs = sitio.p.pts.concat(...sitio.p.linhas, ...sitio.p.polis.map(r => r[0]));
    if (vs.length > 400) { const passo = vs.length / 400; vs = Array.from({length: 400}, (_, i) => vs[Math.floor(i * passo)]).concat(sitio.p.linhas.map(l => l[l.length - 1])); }
    const dentro = v => pr.polis.some(pl => dentroPoli(v, pl));
    const n = vs.filter(dentro).length;
    return n === vs.length ? "sim" : n ? "parcial" : "não";
  }

  const api = { lerCoordenada, partes, prepararSitio, indexar, buscar, dentroRegiao, distancia, local, projecaoLocal };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Triagem = api;
})(typeof window !== "undefined" ? window : globalThis);
