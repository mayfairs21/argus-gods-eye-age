/* Omniscope 7.2 — Live Radio (Cameras/Radio page)
   Embeddable streams play in-page. Broadcastify / LiveATC / OpenMHz /
   KiwiSDR / WebSDR terms prohibit embedding: those are link-out cards only.
   Source research: AUDIO-FEEDS.md (2026-12-29). */
window.OMNI_RADIO = (() => {
  const FEATURED = [
    {name:'BBC World Service', cat:'World news', place:'London, UK', lat:51.5074, lon:-0.1278, url:'https://stream.live.vc.bbcmedia.co.uk/bbc_world_service', home:'https://www.bbc.co.uk/sounds/play/live:bbc_world_service'},
    {name:'KEXP 90.3', cat:'Music / public radio', place:'Seattle, WA, US', lat:47.6062, lon:-122.3321, url:'https://kexp-mp3-128.streamguys1.com/kexp128.mp3', home:'https://www.kexp.org/'},
    {name:'WNYC FM 93.9', cat:'News / public radio', place:'New York, NY, US', lat:40.7128, lon:-74.0060, url:'https://fm939.wnyc.org/wnycfm', home:'https://www.wnyc.org/'},
    {name:'SWR3', cat:'Music / public radio', place:'Baden-Württemberg, DE', lat:48.7758, lon:9.1829, url:'https://liveradio.swr.de/sw282p3/swr3/play.mp3', home:'https://www.swr3.de/'},
    {name:'SomaFM Groove Salad', cat:'Ambient music', place:'San Francisco, CA, US', lat:37.7749, lon:-122.4194, url:'https://ice5.somafm.com/groovesalad-128-mp3', home:'https://somafm.com/groovesalad/', note:'SomaFM personal-use terms — ask before commercial use'},
    {name:'SomaFM Drone Zone', cat:'Ambient music', place:'San Francisco, CA, US', lat:37.7749, lon:-122.4194, url:'https://ice5.somafm.com/dronezone-128-mp3', home:'https://somafm.com/dronezone/', note:'SomaFM personal-use terms — ask before commercial use'},
    {name:'SomaFM Deep Space One', cat:'Space ambient', place:'San Francisco, CA, US', lat:37.7749, lon:-122.4194, url:'https://ice5.somafm.com/deepspaceone-128-mp3', home:'https://somafm.com/deepspaceone/', note:'SomaFM personal-use terms — ask before commercial use'},
    {name:'SomaFM Secret Agent', cat:'Lounge / spy music', place:'San Francisco, CA, US', lat:37.7749, lon:-122.4194, url:'https://ice5.somafm.com/secretagent-128-mp3', home:'https://somafm.com/secretagent/', note:'SomaFM personal-use terms — ask before commercial use'},
    {name:'NOAA Weather Radio KIH35', cat:'Weather radio', place:'Pittsburgh, PA, US', lat:40.4406, lon:-79.9959, url:'https://wxr.gwes-cdn.net/KIH35', home:'https://wxradio.org/', note:'Volunteer relay of 162.550 MHz · delayed · not for life-safety'},
    {name:'Classic Vinyl HD', cat:'Classic hits', place:'New York, NY, US', lat:40.75166, lon:-73.97538, url:'https://icecast.walmradio.com:8443/classic', home:'https://walmradio.com/'},
  ];
  const LINKOUT = [
    {name:'TN Highway Patrol & TDOT HELP — Nashville', cat:'Police / first responders', place:'Nashville, TN, US (covers Sumner Co.)', lat:36.1627, lon:-86.7816, url:'https://www.broadcastify.com/listen/feed/42114', src:'Broadcastify', note:'Free account required to listen'},
    {name:'Broadcastify — all police / fire / EMS feeds', cat:'Police / first responders', place:'Worldwide (~6,950 feeds)', lat:null, lon:null, url:'https://www.broadcastify.com/listen/', src:'Broadcastify', note:'Free account required · embedding prohibited by terms'},
    {name:'OpenMHz — trunked scanner systems', cat:'Police / first responders', place:'US / Canada / Australia (460+ systems)', lat:null, lon:null, url:'https://openmhz.com/systems', src:'OpenMHz', note:'Free guest listening · near-live clips'},
    {name:'OpenMHz — Tennessee systems', cat:'Police / first responders', place:'Tennessee, US', lat:35.5175, lon:-86.5804, url:'https://openmhz.com/systems#TN', src:'OpenMHz', note:'Bartlett / Memphis public safety + rail'},
    {name:'KiwiSDR — public shortwave receivers', cat:'SDR / shortwave', place:'Worldwide (~807 receivers)', lat:null, lon:null, url:'http://kiwisdr.com/public/', src:'KiwiSDR', note:'10 kHz–30 MHz · few listeners per receiver'},
    {name:'WebSDR Twente', cat:'SDR / shortwave', place:'Twente, NL', lat:52.2389, lon:6.8567, url:'http://websdr.ewi.utwente.nl:8901/', src:'WebSDR', note:'0–29 MHz · hundreds of listeners'},
  ];
  const ATC = [
    ['KBNA Nashville',36.1245,-86.6782],['KATL Atlanta',33.6407,-84.4277],
    ['KJFK New York',40.6413,-73.7781],['KLAX Los Angeles',33.9416,-118.4085],
    ['KORD Chicago',41.9742,-87.9073],['KDFW Dallas/Fort Worth',32.8998,-97.0403],
    ['KSFO San Francisco',37.6213,-122.3790],['KDEN Denver',39.8561,-104.6737],
    ['CYYZ Toronto',43.6777,-79.6248],['EHAM Amsterdam',52.3105,4.7683],
    ['RJTT Tokyo Haneda',35.5494,139.7798],['YSSY Sydney',-33.9399,151.1753],
  ].map(([n,lat,lon])=>({name:'LiveATC '+n, cat:'Air traffic control', place:n, lat, lon,
    url:'https://www.liveatc.net/search/?icao='+n.split(' ')[0], src:'LiveATC',
    note:'Free guest listening · embedding prohibited by terms'}));

  let audio = null, current = null;
  const escR = (s)=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  function ensureAudio(){
    if(audio) return audio;
    audio = new Audio(); audio.preload='none'; audio.crossOrigin='anonymous';
    audio.addEventListener('playing',()=>setStatus('▶ Playing'));
    audio.addEventListener('waiting',()=>setStatus('Buffering…'));
    audio.addEventListener('error',()=>setStatus('Stream error — try another station'));
    audio.addEventListener('pause',()=>{ if(current) setStatus('Paused'); });
    return audio;
  }
  function setStatus(s){ const el=document.querySelector('#radioStatus'); if(el) el.textContent=s; }
  function play(st){
    ensureAudio();
    if(current && current.url===st.url && !audio.paused){ audio.pause(); return; }
    current = st; audio.src = st.url;
    const now=document.querySelector('#radioNow');
    if(now) now.textContent = st.name + (st.place?' · '+st.place:'');
    setStatus('Connecting…');
    audio.play().catch(()=>setStatus('Could not start stream — station may block embedding or be offline'));
    if(st.uuid) fetch('https://de1.api.radio-browser.info/json/url/'+st.uuid).catch(()=>{});
    document.querySelectorAll('[data-radio-play]').forEach(b=>{
      b.textContent = (b.dataset.radioPlay===st.url)?'⏸ Pause':'▶ Play';});
  }
  function card(st, linkout){
    const pin = (st.lat!=null) ? `<button class="radioBtn" data-radio-pin="${st.lat},${st.lon}" data-radio-pinname="${escR(st.name)}">📍 Map</button>` : '';
    const act = linkout
      ? `<a class="radioBtn radioOpen" href="${escR(st.url)}" target="_blank" rel="noopener">Open on ${escR(st.src||'source')} ↗</a>`
      : `<button class="radioBtn radioPlay" data-radio-play="${escR(st.url)}">▶ Play</button>`;
    return `<div class="radioCard" data-radio-card data-name="${escR((st.name+' '+st.cat+' '+(st.place||'')).toLowerCase())}" data-cat="${escR(st.cat)}">
      <div class="radioCardMain"><b>${escR(st.name)}</b>
      <small>${escR(st.cat)}${st.place?' · '+escR(st.place):''}${st.lat!=null?' · '+st.lat.toFixed(3)+', '+st.lon.toFixed(3):''}</small>
      ${st.note?`<small class="radioNote">${escR(st.note)}</small>`:''}
      ${st.home?`<small><a href="${escR(st.home)}" target="_blank" rel="noopener">Station site ↗</a></small>`:''}</div>
      <div class="radioCardBtns">${act}${pin}</div></div>`;
  }
  function wireCards(root){
    root.querySelectorAll('[data-radio-play]').forEach(b=>{
      b.onclick=()=>{
        const all=[...FEATURED, ...(window._omniRadioResults||[])];
        const st=all.find(s=>s.url===b.dataset.radioPlay);
        if(st) play(st);
      };});
    root.querySelectorAll('[data-radio-pin]').forEach(b=>{
      b.onclick=()=>{ const [la,lo]=b.dataset.radioPin.split(',').map(Number);
        if(typeof closePanel==='function') closePanel();
        if(typeof fly==='function') fly(la,lo,9,b.dataset.radioPinname); };});
  }
  async function searchBrowser(){
    const q=document.querySelector('#radioQ').value.trim();
    const cc=document.querySelector('#radioCountry').value.trim().toUpperCase();
    const tag=document.querySelector('#radioTag').value;
    const out=document.querySelector('#radioResults');
    out.innerHTML='<p class="note">Searching Radio Browser (70,826 stations, 235 countries)…</p>';
    const p=new URLSearchParams({hidebroken:'true',order:'clickcount',reverse:'true',limit:'60'});
    if(q) p.set('name',q);
    if(cc) p.set('countrycode',cc);
    if(tag) p.set('tag',tag);
    try{
      const r=await fetch('https://de1.api.radio-browser.info/json/stations/search?'+p);
      const rows=await r.json();
      const list=rows.filter(s=>/^https:/.test(s.url_resolved||'')&&s.lastcheckok===1)
        .map(s=>({name:s.name.trim(),cat:(s.tags||'radio').split(',').slice(0,3).join(', '),
          place:[s.state,s.country].filter(Boolean).join(', '),
          lat:(s.geo_lat!=null?+s.geo_lat:null),lon:(s.geo_long!=null?+s.geo_long:null),
          url:s.url_resolved,home:s.homepage||'',uuid:s.stationuuid,
          note:(s.codec?s.codec+' ':'')+(s.bitrate?s.bitrate+' kbps':'')}));
      window._omniRadioResults=list;
      out.innerHTML = list.length
        ? `<h3>Radio Browser results (${list.length} playable HTTPS)</h3>`+list.map(s=>card(s,false)).join('')
        : '<p class="note">No playable HTTPS stations matched. Try a shorter name or clear the country code.</p>';
      wireCards(out);
    }catch(e){ out.innerHTML='<p class="note">Radio Browser search failed — check connection and retry.</p>'; }
  }
  function open(){
    const cats=[...new Set([...FEATURED,...LINKOUT,...ATC].map(s=>s.cat))];
    const html=`
    ${window.liveFeedTabs('radio')}
    <div class="bar">
      <div class="stat"><b>70,826</b>Radio Browser stations</div>
      <div class="stat"><b>235</b>Countries</div>
      <div class="stat"><b>~6,950</b>Broadcastify feeds ↗</div>
      <div class="stat"><b>3,300+</b>LiveATC feeds ↗</div>
      <div class="stat"><b>~129</b>NOAA weather relays</div>
    </div>
    <p class="note">▶ plays here = embeddable public streams. ↗ opens source = police/fire/EMS, ATC and SDR
    services whose terms prohibit embedding (Broadcastify needs a free account; LiveATC/OpenMHz listen free as guest).
    Scanner/ATC listening rules vary by place — not for life-safety, never while driving where prohibited.</p>
    <div id="radioPlayer">
      <button id="radioToggle" class="radioBtn radioPlay">⏯</button>
      <span id="radioNow">No station selected</span><span id="radioStatus"></span>
      <label>Volume <input id="radioVol" type="range" min="0" max="100" value="80"></label>
    </div>
    <div class="bar">
      <input id="radioQ" type="search" placeholder="Search 70,826 stations by name" aria-label="Search radio stations">
      <input id="radioCountry" type="text" maxlength="2" placeholder="Country (US, GB, DE…)" aria-label="Country code" style="max-width:150px">
      <select id="radioTag" aria-label="Category">
        <option value="">All categories</option>
        ${['news','talk','music','jazz','classical','country','rock','pop','sports','weather','scanner','aviation'].map(t=>`<option value="${t}">${t}</option>`).join('')}
      </select>
      <button id="radioSearch" class="radioBtn radioPlay">Search</button>
      <select id="radioCatFilter" aria-label="Filter featured">
        <option value="">Featured: all</option>${cats.map(c=>`<option>${escR(c)}</option>`).join('')}
      </select>
    </div>
    <div id="radioResults"></div>
    <h3>Featured — plays here</h3><div id="radioFeatured">${FEATURED.map(s=>card(s,false)).join('')}</div>
    <h3>Police / fire / EMS / SDR — opens source ↗</h3><div id="radioLinkout">${LINKOUT.map(s=>card(s,true)).join('')}</div>
    <h3>Air traffic control — opens LiveATC ↗</h3><div id="radioAtc">${ATC.map(s=>card(s,true)).join('')}</div>
    <p class="note">Sources: Radio Browser API · NOAA WXRadio relays · BBC · KEXP · WNYC · SWR · SomaFM ·
    Broadcastify · LiveATC · OpenMHz · KiwiSDR · WebSDR. Full research: AUDIO-FEEDS.md.</p>`;
    show('Live feeds', html, true);
    window.wireLiveFeedTabs();
    document.querySelector('#radioSearch').onclick=searchBrowser;
    document.querySelector('#radioQ').addEventListener('keydown',e=>{if(e.key==='Enter')searchBrowser();});
    document.querySelector('#radioToggle').onclick=()=>{ if(current) play(current); };
    document.querySelector('#radioVol').oninput=e=>{ ensureAudio().volume=e.target.value/100; };
    document.querySelector('#radioCatFilter').onchange=e=>{
      const v=e.target.value;
      document.querySelectorAll('[data-radio-card]').forEach(c=>{
        c.style.display=(!v||c.dataset.cat===v)?'':'none';});};
    wireCards(document.querySelector('#body'));
    if(current){ document.querySelector('#radioNow').textContent=current.name;
      setStatus(audio && !audio.paused ? '▶ Playing':'Paused'); }
  }
  return {open, play, FEATURED, LINKOUT, ATC};
})();
