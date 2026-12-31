/* Omniscope 7.4.5 — satellite data streams panel */
window.OMNI_SATDATA = (() => {
  const escS = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  async function open() {
    let d = null;
    try { d = await (await fetch('data/satdata.json')).json(); } catch {}
    if (!d) { show('Satellite data', '<p class="note">Satellite data snapshot unavailable.</p>', true); return; }
    const sw = d.solar_wind;
    const html = `
    <p class="note">Green satellites on the globe = we ingest a public data stream from them. Grey = track-only.
    Full catalog counts are in the satellite catalog (search / layer).</p>
    ${sw ? `<div class="bar"><div class="stat"><b>${escS(sw.speed_kms)} km/s</b>Solar wind (DSCOVR/ACE)</div>
      <div class="stat"><b>${escS(sw.bt_nt)} nT</b>IMF Bt</div>
      <div class="stat"><b>${escS(sw.bz_gsm_nt)} nT</b>Bz GSM</div>
      <div class="stat"><b>${escS(sw.time)}</b>SWPC time</div></div>` : ''}
    <h3>Weather / ocean / night imagery (NASA GIBS + SDO)</h3>
    ${d.imagery.map(i => `<figure style="margin:12px 0"><img loading="lazy" src="${escS(i.url)}" alt="${escS(i.name)}" style="width:100%;border-radius:10px">
      <figcaption class="note">${escS(i.name)} · ${escS(i.sat)}</figcaption></figure>`).join('')}
    <h3>Recent Sentinel / Landsat scenes (US, STAC catalog)</h3>
    ${d.scenes.length ? '<ul>' + d.scenes.map(s => `<li>${escS(s.collection)} · ${escS(s.id)} · ${escS(s.datetime)} · cloud ${escS(s.cloud)}%</li>`).join('') + '</ul>'
      : '<p class="note">No scenes in snapshot.</p>'}
    <h3>Coverage notes</h3><ul>${d.notes.map(n => `<li>${escS(n)}</li>`).join('')}</ul>`;
    show('Satellite data', html, true);
  }
  document.addEventListener('DOMContentLoaded', () => {
    const b = document.querySelector('#satDataHub');
    if (b) b.onclick = open;
  });
  return { open };
})();
