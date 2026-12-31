/* Omniscope 8.6.1 — Chronos forecast panel (Pulse/Foresight data) */
window.OMNI_FORECAST = (() => {
  const escF = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  async function open() {
    let d = null;
    try { d = await (await fetch('data/forecast.json')).json(); } catch {}
    if (!d) { show('Forecast', '<p class="note">Forecast snapshot unavailable.</p>', true); return; }
    const rows = Object.entries(d.series).sort((a,b)=>b[1].last24h-a[1].last24h).map(([n,s]) => {
      const f = s.forecast;
      const spark = s.hourly_p50.map((v,i)=>`${i*3},${40-Math.min(38,v/Math.max(...s.hourly_p50,1)*38)}`).join(' ');
      return `<tr><td>${escF(n)}</td><td>${s.last24h}</td><td>${s.trend_pct}%</td>
        <td>${f['1'].p50} (${f['1'].p10}–${f['1'].p90})</td>
        <td>${f['6'].p50} (${f['6'].p10}–${f['6'].p90})</td>
        <td>${f['24'].p50} (${f['24'].p10}–${f['24'].p90})</td>
        <td>${f['72'].p50} (${f['72'].p10}–${f['72'].p90})</td>
        <td><svg width="216" height="42"><polyline points="${spark}" fill="none" stroke="#22ff88" stroke-width="1.5"/></svg></td></tr>`;
    }).join('');
    show('Forecast · Chronos', `<p class="note">Model ${escF(d.model)} · updated ${new Date(d.updated*1000).toLocaleString()}
      ${d.calibration_mae_24h ? '· 24h calibration MAE ' + d.calibration_mae_24h : ''}
      · counts forecast (median, p10–p90 band) for next 1/6/24/72h. Probabilistic, not a prediction of specific events.</p>
      <div style="overflow:auto"><table><thead><tr><th>Series</th><th>Last 24h</th><th>Trend</th><th>1h</th><th>6h</th><th>24h</th><th>72h</th><th>Hourly median 72h</th></tr></thead>
      <tbody>${rows}</tbody></table></div>`, true);
  }
  document.addEventListener('DOMContentLoaded', () => {
    const b = document.querySelector('#forecastHub');
    if (b) b.onclick = open;
  });
  return { open };
})();
