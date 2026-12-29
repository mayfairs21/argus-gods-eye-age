'use strict'
// Presentation only. Keep the provider record intact for inspection and export.
const REPORTS = (() => {
  const present = v => v != null && v !== '' && !(typeof v==='number'&&!Number.isFinite(v))
  const mapped = e => Number.isFinite(e.lat) && Number.isFinite(e.lon)
  const thermal = e => ['wildfire','thermal'].includes(e.category) && (present(e.props?.frp) || present(e.props?.frp_mw) || /firms/i.test(e.source))
  function broad(e) {
    const p=e.props||{}
    return !!(p.location_basis||p.geo_version||p.service_scope||p.cell_deg||
      ['power_outage','internet_outage','phone_disruption','fire_perimeter','frontline','weather_alert','marine_alert','gps_jamming'].includes(e.category) ||
      (p.routing_reason&&p.geo_precision!=='exact') ||
      /country|state|county|city|region|area|zone|grid|centroid|approx|nation|province|territory|district|global|unknown/i.test(p.geo_precision||''))
  }
  function areaZoom(e){
    if(e.props?.cell_deg||e.category==='fire_perimeter')return 9
    if(e.category==='power_outage'||/county|city|district/i.test(e.props?.geo_precision))return 7
    if(/weather_alert|marine_alert/.test(e.category))return 6
    return 4
  }
  function sourceURL(e) {
    const p=e.props||{}
    const usgs=/^usgs_quakes:([\w-]+)$/.exec(e.id)
    const station=/^\d+$/.test(p.site)?'https://waterdata.usgs.gov/monitoring-location/USGS-'+p.site+'/':''
    return [e.url,p.url,p.article,p.source_url,usgs&&'https://earthquake.usgs.gov/earthquakes/eventpage/'+usgs[1],
      e.category==='river_gauge'&&station,typeof p.image_url==='string'&&p.image_url.replace(/\/@@images.*/,''),
      e.category==='tn_tdot_event'&&smartWay,thermal(e)&&'https://firms.modaps.eosdis.nasa.gov/map/',
      e.category==='fire_perimeter'&&'https://www.nifc.gov/fire-information/maps',topics[e.extra]?.source]
      .find(s=>typeof s==='string'&&/^https:\/\/[^\s]+$/i.test(s))||''
  }
  function timestamp(v) {
    if(!present(v))return null
    if(typeof v==='number'||/^\d{10,13}$/.test(v))return +v>1e11?+v/1000:+v
    if(!/T.*(?:Z|[+-]\d\d:?\d\d)$/i.test(v))return null
    const t=Date.parse(v)/1000
    return Number.isFinite(t)?t:null
  }
  const timeText=v=>{
    const t=timestamp(v)
    return t!==null && Math.abs(t)<8.64e12?both(t,true):value(v)
  }
  const number=v=>typeof v==='number'?v.toLocaleString('en-US',{maximumFractionDigits:5}):value(v)
  const kmText=km=>Number(km.toFixed(2))+' km · '+Number((km*.621371).toFixed(2))+' mi'
  function anchor(e){
    let best=151,name
    for(const [city,lat,lon] of cityList){
      if(Math.abs(e.lat-lat)>1.4)continue
      const km=distance(e,{lat,lon})
      if(km<best){best=km;name=city}
    }
    if(name&&best<=150)return name+' · '+kmText(best)+' from marker'
  }
  function model(e){
    const p=e.props||{},c=e.category,t=topics[e.extra],wide=broad(e)
    const cards=[],facts=[],times=[],notes=[],texts=[]
    const pick=keys=>keys.split(' ').map(k=>p[k]).find(present)
    const put=(a,k,v)=>{if(present(v))a.push([k,value(v)])}
    function add(label,keys,unit=''){
      const v=pick(keys)
      if(present(v))put(cards.length<4?cards:facts,label,number(v)+unit)
    }
    const fact=(label,keys)=>put(facts,label,pick(keys))
    const when=(label,v)=>{if(present(v))put(times,label,timeText(v))}
    let category=ROUTE.labels[c]||tags[c]||pretty(c)
    let title=e.title||category
    const source=p.source_name||e.source||p.provider||'Source unspecified'
    const kind=e.historical?'History':e.snapshot|| (e.feed?'Feed record':e.overlay||e.monitorLayer||t?.snapshot||t?.kind==='Snapshot'||e.snapshotTime?'Saved snapshot':t?.kind==='Reference'?'Reference':t&&t.kind!=='Drive'?'On demand':'Archive')
    const dateLabel=e.snapshotTime?'Snapshot time':(e.extra==='crossings'?'Record time':p.time_basis)||(e.extra==='hickory'?'Forecast valid':e.extra==='ofac'?'AIS position':c==='earthquake'||c==='tn_earthquake'?'Origin time':e.feed&&/alert$/.test(c)?'Sent':'Source time')
    if(thermal(e)){
      category='Satellite heat detection'
      if(c==='wildfire')title='Heat signal · '+(p.sat||p.satellite||source)
      add('Radiative power','frp frp_mw',' MW')
      add('Detections','n_det')
      const conf=pick('conf confidence'),day=pick('daynight day_night')
      if(present(conf))put(cards,'Detection confidence',({n:'Nominal',l:'Low',h:'High'})[String(conf).toLowerCase()]||conf)
      if(present(day))put(cards,'Observation',({D:'Day',N:'Night'})[day]||day)
      fact('Satellite','sat satellite');fact('Instrument','instrument')
      add('Brightness','bright_ti4',' K');add('Grid spacing','cell_deg','°')
      when('Acquisition',pick('acq acq_date'))
      notes.push('The satellite detected heat. This record alone cannot establish the cause, area burned or containment.')
    }else if(/fire/.test(c)){
      add(c==='fire_perimeter'?'Mapped extent':'Reported size','acres incident_acres',' acres')
      add('Contained','containment_percent percent_contained','%')
      add('Personnel','personnel');add('Reported cause','cause')
      add('Size at discovery','discovery_acres',' acres')
      fact('Fire behavior','behavior');fact('Cause detail','cause_detail')
      fact('Incident type','incident_type');fact('Agency','agency provider');fact('Incident ID','incident')
      when('Discovered',p.discovered);when('Contained',p.contained_at);when('Controlled',p.controlled_at);when('Extinguished',p.extinguished_at)
      if(c==='fire_perimeter')notes.push('The marker represents the mapped perimeter. Its boundary may have changed since collection.')
    }else if(/earthquake/.test(c)){
      add('Magnitude','mag magnitude',pick('mag_type magnitude_type')?' '+String(pick('mag_type magnitude_type')).toUpperCase():'')
      if(present(p.depth_km)&&Number.isFinite(+p.depth_km))put(cards,'Depth',kmText(+p.depth_km))
      add('Review','review status');add('Felt reports','felt')
      fact('Network','net network');fact('Stations','stations');fact('USGS significance','sig significance')
      fact('PAGER alert','pager_alert alert');fact('Maximum intensity','max_intensity');fact('Reported intensity','reported_intensity')
      if((p.review||p.status)==='automatic')notes.push('Automatic solution. Magnitude and location may change after review.')
    }else if(ROUTE.labels[c]){
      if(p.military_geo){
        fact('Location basis','geo_basis')
        if(!mapped(e))notes.push('No supported event location. Source datelines and publisher coordinates have been withheld.')
        if(p.geo_basis?.startsWith('Event wording'))notes.push('Approximate area center inferred from event wording. Check the original source.')
      }
      add('Source mentions','mentions');add('Sources','sources');add('Event code','top_code event_code cameo_code')
      add('Records grouped','n_events')
      fact('Classification basis','routing_reason');fact('Original category','source_category')
      fact('Publisher','source_domain');fact('Source description','action');fact('Source actors','actors')
      fact('Estimated deaths','deaths_best')
      notes.push(c==='crime'?'This is a reported allegation or event. Mentions and source counts measure coverage. They cannot establish a crime count or guilt.':'Automated grouping can combine multiple accounts of one event. Check the original source for confirmation.')
      if(/gdelt/i.test(e.source)&&!p.headline&&p.event_code)notes.push('Display wording may come from the article URL. The original feed title is in Source fields.')
    }else if(/^gdacs_/.test(c)){
      add('Alert level','alertlevel');add('Reported severity','severity');add('Population estimate','population')
      fact('Country','country');fact('Episode ID','episodeid')
      when('From',p.fromdate);when('To',p.todate)
    }else if(/^forecast_|inflow_forecast/.test(c)){
      category='Water forecast'
      add('Forecast peak','max_value',p.units?' '+p.units:'');add('Initial reading','initial_value',p.units?' '+p.units:'')
      add('Forecast','reading',p.unit?' '+p.unit:'');add('Trend','forecast_trend');add('Peak category','max_status')
      fact('Gauge','gauge usgs_site_code');fact('Issued by','issuer office producer')
      fact('Action threshold','action_threshold');fact('Minor flood threshold','minor_threshold')
      when('Issued',p.issued)
      notes.push('Forecast values may change. Check the source for the latest observations.')
    }else if(/agency_release|case_update|state_board/.test(c)){
      add('Issuer','agency');add('Source status','status status_at_check');fact('Coverage','scope')
      when('Last checked',p.checked_at)
      notes.push('The status reflects the source at collection. Check the agency for subsequent updates.')
    }else if(/alert$|storm_report|^flood/.test(c)&&c!=='multi_int_alert'){
      add('Source severity','official_severity nws_severity severity_text severity alert')
      add('Urgency','urgency');add('Certainty','certainty');add('Report type','typetext message_type eventtype')
      fact('Issued by','issuer sender office authority');fact('Affected area','area areaDesc');fact('Response','response');fact('Zone codes','zone_codes')
      add('Magnitude','magnitude mag',p.unit?' '+p.unit:'')
    }else if(/outage|disruption/.test(c)){
      add('Customers out','customers_out');add('Customers tracked','customers_tracked');add('Share out','pct_out','%')
      put(cards,'Reported status',p.reported_status??e.status);add('Maximum drop','max_drop_pct','%')
      add('Signals','event_cnt');fact('Service coverage','service_scope');fact('Provider','provider operator')
      fact('Utility','utility');fact('Reported cause','cause');fact('Collection','collection');when('Since',p.since)
      if(e.monitorLayer==='internet')notes.push('A network signal does not identify which households lost service.')
    }else if(/health|outbreak|travel_notice/.test(c)){
      add('Subject','disease disease_group');add('Advisory level','level');add('Coverage','geo_precision');fact('Location method','geo_method')
      notes.push('This bulletin concerns the named area. Its location does not identify a case or exposure site.')
    }else if(/tdot|traffic|dispatch/.test(c)){
      add('Road','road route');add('Impact','impact');add('County','county');add('Type','type')
      add('Dispatch entries','dispatch_entries');fact('Service area','area')
      when('Received',p.received);when('Dispatched',p.dispatched)
      if(/dispatch/.test(c))notes.push('Dispatch information is preliminary. Multiple entries can relate to the same call.')
      fact('Incident','incident');fact('Direction','direction');fact('City','city')
    }else if(/river|gauge|sensor/.test(c)){
      add('Reading','reading value',p.unit?' '+p.unit:'');add('Water level','value_ft',' ft');add('Dose rate','nsv_h',' nSv/h')
      add('Station','station site');add('Status','status');fact('Qualifiers','qualifiers')
      if(!cards.length||c==='river_gauge'&&!present(p.reading))notes.push('Station location only. This record contains no current reading.')
    }else if(/^(weather|airport_weather|buoy_observation|airep)$/.test(c)){
      add('Temperature','temp_c air_c',' °C');add('Water','water_c',' °C');add('Wind','wind_speed_kt',' kn');add('Flight category','flight_category');add('Humidity','humidity','%');add('Wind','wind_ms',' m/s');add('Gusts','gust_ms',' m/s');add('Pressure','pressure_hpa',' hPa')
    }else if(/aircraft|vessel|train|bus/.test(c)){
      add('Call sign','callsign call_sign');add('Type','ship_type type');add('Speed','sog_kt gs_kt speed_knots',' kn');add('Altitude','alt_ft',' ft')
      add('Route','route');add('Speed','speed_mph',' mph');fact('Destination','dest destination');fact('Registration','reg');fact('Flag','flag')
    }
    if(!cards.length&&!facts.length){
      for(const [k,v] of Object.entries(p)){
        if(!present(v)||typeof v==='object'||String(v).length>50||/url|link|source_name|time_basis|geo_|description|summary|instructions|expires|updated|headline|credit/.test(k))continue
        add(pretty(k),k)
        if(cards.length===4)break
      }
    }
    if(present(e.alt)&&!/earthquake/.test(c)&&!present(p.alt_ft))put(facts,'Altitude',number(e.alt)+' m')
    if(!e.extra&&!e.monitorLayer&&Number.isFinite(e.severity))put(facts,'Omniscope priority',Number(e.severity.toFixed(2))+' / 10 · display ranking')
    if(p.geo_precision&&!/health|outbreak|travel_notice/.test(c))fact('Location precision','geo_precision')
    fact('Location basis','location_basis location geo_basis')
    if(mapped(e)){
      if(wide)notes.push('Area marker only. The pin does not identify a precise incident address.')
      else{
        put(facts,'Coordinates',coord(e.lat,e.lon))
        put(facts,'Reference city',anchor(e))
      }
    }else notes.push('No verified map point is available for this record.')
    if(e.fetched)when('Retrieved',e.fetched)
    for(const [label,key] of [['Effective','effective'],['Onset','onset'],['Updated','updated'],['Ends','ends'],['Expires','expires'],['From','from'],['To','to'],['Captured','captured_at']])when(label,p[key])
    if(timestamp(p.expires)!=null&&timestamp(p.expires)*1000<=Date.now())notes.unshift('The source expiration time has passed.')
    const seen=new Set([title])
    for(const [label,v] of [['Source headline',p.headline],['Source instructions',p.instructions||p.instruction],['Summary',e.summary],['Description',p.description],['Source summary',p.summary],['Incident narrative',p.narrative],['Remarks',p.remarks||p.remark],['Observation',p.observation],['Source note',p.note],['Message',p.message],['Station report',p.raw_text]]){
      if(!present(v)||seen.has(v))continue
      seen.add(v);put(texts,label,v)
    }
    const place=e.extra==='ais'||e.extra==='port'?(mapped(e)?coord(e.lat,e.lon):'Area only'):e.place||e.city||p.area||p.place||p.aoi||loc(e)
    const date=e.ts?dateLabel+' · '+timeText(e.ts):'No source timestamp'
    return {title,source,category,kind,place,date,cards,facts,times,notes,texts,url:sourceURL(e)}
  }
  const fields = pairs => '<dl>'+pairs.map(([label,v])=>'<div><dt>'+esc(label)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>'
  const section=(name,list)=>list.length?'<h4>'+esc(name)+'</h4>'+fields(list):''
  function html(e,back){
    const m=model(e),map=mapped(e),wide=broad(e)
    const original=[['Record ID',e.id],['Source title',e.title],...Object.entries(e.props||{}).map(([k,v])=>[pretty(k),v])].filter(([,v])=>present(v)).map(([k,v])=>[k,sourceTime(v)])
    const kind=esc(m.kind)
    const sourceNote=e.feed?(!enabled(e.feed)?'Source paused':state[e.feed]?.failed?'Latest refresh failed. Showing the last available record.':''):''
    const ctx=e.historical||e.feed||e.overlay||e.monitorLayer||e.snapshotTime||e.props?.routing_reason?'':topicAttribution(e,true)
    return '<article class="brief67">'+(back?'<div class="bar">'+btn('back','ChevronLeft','Back to results')+'</div>':'')+
      '<header><div class="label67">'+svg(eventStyle(e)?.icon||'Activity')+esc(m.category)+'<span>'+kind+'</span></div>'+
      '<h3>'+esc(m.title)+'</h3><div class="by67">'+esc(m.source)+' · '+esc(m.place)+'</div><time>'+esc(m.date)+'</time></header>'+
      (m.cards.length?'<div class="metrics67">'+m.cards.map(([k,v])=>'<div><small>'+esc(k)+'</small><b>'+esc(v)+'</b></div>').join('')+'</div>':'')+
      '<div class="bar">'+(map?btn('showMap','LocateFixed',wide?'Show area':'Show on map','primary'):'')+
      btn('bookmark',saved.has(e.id)?'BookmarkCheck':'Bookmark',saved.has(e.id)?'Saved':'Save')+
      btn('copy67','Copy','Copy report')+btn('export67','Download','Download TXT')+linkOut(m.url,'Open source')+'</div>'+
      '<div id="copyStatus67" role="status"></div>'+
      [...m.notes,sourceNote].filter(Boolean).map(s=>'<p class="caution67">'+esc(s)+'</p>').join('')+
      m.texts.map(([k,v])=>'<h4>'+esc(k)+'</h4><p>'+esc(v)+'</p>').join('')+
      section('Report details',m.facts)+section('Timeline · UTC and Gallatin',m.times)+
      (map&&!wide?'<div class="bar">'+btn('around','Radar','Nearby events')+btn('nearCam','Video','Nearby cameras')+
        linkOut('https://www.openstreetmap.org/?mlat='+e.lat+'&mlon='+e.lon+'#map=14/'+e.lat+'/'+e.lon,'Street map')+'</div>':'')+
      ctx+'<details><summary>Source fields · '+original.length+'</summary>'+fields(original)+'</details></article>'
  }
  function reportText(e){
    const m=model(e)
    const entries=list=>list.map(([k,v])=>k+' · '+v)
    return ['Omniscope 7.0  /  '+m.category+'  /  '+m.kind,m.title,m.place,m.source,m.date,m.url,'',
      ...entries(m.cards),...m.notes,...entries(m.texts),'',...entries(m.facts),...entries(m.times),'',
      'Source record · '+e.id,e.title,JSON.stringify(e.props||{},null,2)].join('\n')
  }
  function bind(e){
    const output=$('#copyStatus67')
    $('#copy67').onclick=async()=>{
      const text=reportText(e)
      try{
        await navigator.clipboard.writeText(text)
        output.textContent='Report copied.'
      }catch{
        const field=document.createElement('textarea')
        field.readOnly=true;field.value=text;field.setAttribute('aria-label','Report text')
        output.textContent='Use your device’s Copy command on the selected text.'
        output.append(field);field.focus();field.select()
      }
    }
    $('#export67').onclick=()=>{
      const a=document.createElement('a')
      const url=URL.createObjectURL(new Blob([reportText(e)],{type:'text/plain;charset=utf-8'}))
      a.href=url
      a.download='Omniscope-'+String(e.category+'-'+e.id).replace(/[^a-z0-9_-]/gi,'-').slice(0,100)+'.txt'
      a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
    }
  }
  return {html,bind,broad,areaZoom,model,reportText}
})()
