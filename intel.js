'use strict'
// On-demand products run independently of polling and the archive replay clock.
let topicMode = null
const topics = {},
  topicResults = new Map()
const smartWay = 'https://smartway.tn.gov/traffic'
const archiveNote = () =>
  'Drive archive · ' +
  date(archiveTime) +
  '. Source dates vary. Records can be expired or scheduled.'
function registerTopic(
  key,
  title,
  icon,
  description,
  load,
  center = null,
  source = '',
  kind = 'Request now',
) {
  topics[key] = { key, title, icon, description, load, center, source, kind }
}
function archiveTopic(
  key,
  title,
  icon,
  categories,
  description = '',
  center = null,
  source = '',
) {
  const include = new Set(categories.split(' '))
  registerTopic(
    key,
    title,
    icon,
    description,
    () => archiveList.filter((e) => include.has(e.category)),
    center,
    source,
    'Drive',
  )
}
const tnView = [35.87, -86.2, 6.5]
archiveTopic(
  'scenes',
  'Satellite imagery',
  'Aperture',
  'imagery_scene',
  'Sentinel-2 scenes from the Drive export. Select an image to open its preview and display its footprint.',
)
archiveTopic(
  'alerts',
  'Weather notices',
  'CloudLightning',
  'weather_alert tn_nws_alert',
  'Includes the supplemental NWS point file. Check Live for current warnings.',
)
archiveTopic(
  'restrictions',
  'Flight restrictions',
  'Plane',
  'faa_tfr airspace_closure',
  'Includes distinct geographic reference points for the same restriction. Check the FAA for current restrictions.',
  null,
  'https://tfr.faa.gov/',
)
archiveTopic(
  'roads',
  'TDOT incidents & closures',
  'TrafficCone',
  'tn_tdot_event',
  'Includes operations and incident notices. Search a road or county, or filter for closure language. Verify travel conditions with SmartWay.',
  tnView,
  smartWay,
)
archiveTopic(
  'tower',
  'Cell towers',
  'RadioTower',
  'cell_tower',
  'Imported sites. These points do not indicate current service or signal strength.',
)
archiveTopic(
  'vessels',
  'Ships',
  'Ship',
  'vessel',
  'Last reported positions from the export. Search a name, MMSI or IMO.',
)
archiveTopic(
  'shadow',
  'Shadow fleet watch',
  'Eye',
  'sanctioned_vessel',
  'The original collector flagged vessel profiles. A profile flag alone establishes neither sanctions nor illicit activity.',
)
archiveTopic(
  'straits',
  'Chokepoints',
  'Waves',
  'chokepoint_status',
  'Archived maritime passage summaries.',
)
archiveTopic(
  'sea',
  'Maritime alerts & anomalies',
  'Navigation',
  'maritime_event maritime_warning maritime_anomaly',
)
const routedKeys=Object.keys(ROUTE.labels)
const routedIcons=['Crosshair','ShieldAlert','Flag','Search']
for(const [i,k] of routedKeys.entries()){
  const note=k==='international_military'?'Event locations and labeled approximate areas only. Unsupported reports stay searchable without markers.':'Automated topic classification from available text and actor evidence. Inspect the original source. Places may reflect a mention rather than the event location.'
  archiveTopic('arch-'+k,ROUTE.labels[k],routedIcons[i],k,note)
  registerTopic('snapshot-'+k,ROUTE.labels[k]+' · map sources',routedIcons[i],note,async()=>{
    await loadReports()
    if(!routedLoad)throw Error('Incomplete map sources')
    return AGE[k]
  },null,'','Snapshot')
}
archiveTopic(
  'radiation',
  'Radiation readings',
  'Gauge',
  'radiation_sensor radiation_sensor_live',
  'Check the capture time and unit in Source fields. Counts per minute and dose rates are different measures.',
)
registerTopic('news','Headlines','Newspaper','All source headlines, including reassigned topics.',()=>archiveList.filter(e=>['news','security_story'].includes(e.props?.source_category||e.category)),null,'','Drive')
archiveTopic(
  'social',
  'Online chatter',
  'AudioLines',
  'social_post wikipedia_spike',
  'Public posts and attention signals. Map locations can refer to topics discussed.',
)
archiveTopic(
  'notices',
  'FBI public notices',
  'ShieldAlert',
  'wanted_biometric',
  'Pins reference field offices or source locations. Check each original notice for current status.',
  null,
  'https://www.fbi.gov/wanted',
)
archiveTopic(
  'faces',
  'Face matches',
  'ScanLine',
  'face_match biometric_match',
  'The export contains no verified face matches. The separate FBI collection contains public notices. Omniscope does not run facial recognition.',
)
archiveTopic('dispatch', 'Emergency dispatch', 'Bell', 'emergency_dispatch')
archiveTopic('transit', 'Trains & buses', 'TrainFront', 'amtrak_train wego_bus')
archiveTopic(
  'net',
  'Internet & cables',
  'Cable',
  'internet_outage datacenter submarine_cable cable_landing bgp_anomaly bgp_routing',
)
archiveTopic(
  'water',
  'Tennessee gauges',
  'Waves',
  'tn_stream_gauge',
  '',
  tnView,
)
registerTopic(
  'every',
  'All Drive records',
  'Database',
  'Includes every original category and every report date.',
  () => archiveList,
  null,
  '',
  'Drive',
)
const newRecord = (
  extra,
  id,
  category,
  k,
  title,
  source,
  ts,
  props = {},
  lat = null,
  lon = null,
  city = '',
  url = '',
) => {
  const e = {
    extra,
    id: 'age:' + extra + ':' + id,
    category,
    k,
    title: String(title),
    source,
    ts: Number.isFinite(ts) ? ts : 0,
    props: { source_name: source, ...props },
    lat,
    lon,
    city,
    url,
    severity: 1,
    country: '',
  }
  if(category==='headline')return bindEvent(e)
  e.q = [title, city, source, category, ...Object.values(props)]
    .join(' ')
    .toLowerCase()
  return e
}
const arcRows = (d) => {
  if (!Array.isArray(d?.features)) throw Error('Unexpected data format')
  return d.features
}
function topicAttribution(e, noteOnly=false) {
  const t = topics[e.extra]
  let note = t?.snapshot || (t
    ? t.kind === 'Reference'
      ? 'Dated reference · collected 27 Dec 2026'
      : 'On demand · ' + t.title
    : archiveNote())
  if(t?.kind==='Snapshot')note='Saved map sources · '+t.title
  if(e.historical)note='Recorded observation · '+e.source+' · '+both(e.ts,true)
  if(e.props?.routing_reason)note+=' · Automatic classification · '+e.props.routing_reason+'. Verify with the source.'
  if (e.category === 'sanctioned_vessel')
    note += ' ' + topics.shadow.description
  if (e.category === 'wanted_biometric')
    note += ' ' + topics.notices.description
  const href =
    e.category === 'tn_tdot_event'
      ? smartWay
      : e.url ||
        e.props?.url ||
        e.props?.source_url ||
        e.props?.image_url?.replace(/\/@@images.*/, '') ||
        t?.source
  const scene =
    e.category === 'imagery_scene' &&
    /^https:\/\/sentinel-cogs\.s3\.us-west-2\.amazonaws\.com\//.test(
      e.props?.thumbnail,
    )
      ? '<img class="cam" alt="Sentinel-2 scene preview" referrerpolicy="no-referrer" src="' +
        esc(e.props.thumbnail) +
        '">' +
        linkOut(e.props.thumbnail, 'Open preview')
      : ''
  return (
    scene +
    '<p class="note">' +
    esc(note) +
    '</p>' +
    (noteOnly?'':linkOut(
      href,
      e.category === 'tn_tdot_event' ? 'Check SmartWay' : 'Open source',
    ))
  )
}
let referenceData
async function references() {
  return (referenceData ||= await get('assets/agency.json'))
}
registerTopic(
  'tva',
  'TVA power demand',
  'Zap',
  'Seven days of EIA hourly readings. Each timestamp ends the reporting hour. Includes forecast and net generation when available.',
  async () =>
    (await references()).tva.map(([time, mw, forecast, gen]) =>
      newRecord(
        'tva',
        time,
        'grid_demand',
        6,
        num(mw) + ' MW · Tennessee Valley Authority',
        'EIA-930',
        time,
        { demand_mw: mw, forecast_mw: forecast, net_generation_mw: gen },
        null,
        null,
        'TVA balancing area',
      ),
    ),
  null,
  'https://www.eia.gov/electricity/gridmonitor/',
  'Reference',
)
registerTopic(
  'epa',
  'Tennessee RadNet',
  'Gauge',
  'Latest approved dose equivalent rate in each downloaded EPA file. Markers represent cities and readings have different sample dates.',
  async () =>
    (await references()).rad.map(([city, time, v, a, b]) =>
      newRecord(
        'epa',
        city,
        'radiation_measurement',
        6,
        city + ' · ' + v + ' nSv/h',
        'EPA RadNet',
        time,
        {
          dose_rate_nSv_per_hour: v,
          status: 'Approved',
          position: 'City center',
        },
        a,
        b,
        city,
      ),
    ),
  tnView,
  'https://www.epa.gov/radnet/radnet-csv-file-downloads',
  'Reference',
)
registerTopic(
  'ofac',
  'OFAC vessel list',
  'ShieldAlert',
  'U.S. Treasury SDN entries by vessel. Map pins use exact IMO joins to archived AIS only. Consult the current Treasury record before relying on a listing.',
  async () => {
    const ais = new Map()
    for (const e of archiveList)
      if (
        e.category === 'vessel' &&
        e.props?.imo &&
        !ais.has(String(e.props.imo))
      )
        ais.set(String(e.props.imo), e)
    return (await references()).ofac.map(([id, name, program, flag, imo]) => {
      const p = ais.get(imo)
      return newRecord(
        'ofac',
        id,
        'ofac_vessel',
        1,
        name + (imo ? ' · IMO ' + imo : ''),
        'U.S. Treasury OFAC',
        p?.ts,
        {
          imo,
          program,
          flag,
          listing_snapshot: '2026-12-27',
          position: p ? 'Archive AIS at source time' : 'No archive position',
        },
        p?.lat,
        p?.lon,
        flag || program,
        'https://sanctionssearch.ofac.treas.gov/Details.aspx?id=' + id,
      )
    })
  },
  null,
  'https://sanctionssearch.ofac.treas.gov/',
  'Reference',
)
registerTopic(
  'gb',
  'British grid demand',
  'Zap',
  'Half-hour demand outturn for Great Britain. Includes the full returned series.',
  async () => {
    const d = await fetchJSON(
      'https://data.elexon.co.uk/bmrs/api/v1/demand/outturn?format=json',
    )
    return d.data
      .filter((x) => Number.isFinite(x.initialDemandOutturn))
      .map((x) =>
        newRecord(
          'gb',
          x.startTime,
          'grid_demand',
          6,
          num(x.initialDemandOutturn) + ' MW · Great Britain',
          'Elexon BMRS',
          Date.parse(x.startTime) / 1000,
          {
            demand_mw: x.initialDemandOutturn,
            transmission_demand_mw: x.initialTransmissionSystemDemandOutturn,
          },
          null,
          null,
          'Great Britain',
        ),
      )
      .sort((a, b) => b.ts - a.ts)

  },
  null,
  'https://bmrs.elexon.co.uk/',
)
registerTopic(
  'cells',
  'US cellular sites',
  'RadioTower',
  'Searches a 1.5° × 1° box around the US map center. The global view defaults to Gallatin. Esri / FCC license records indicate sites, not coverage or uptime.',
  async () => {
    const [a, b] =
      hasUS() && (flat || zoom > 1.3) ? [lat, lon] : [36.388, -86.447]
    const box = [b - 0.75, a - 0.5, b + 0.75, a + 0.5]
      .map((n) => n.toFixed(4))
      .join(',')
    const d = await fetchJSON(
      'https://services.arcgis.com/B7X7NCOKKXditlwZ/arcgis/rest/services/Communication_Tower_Sites_and_Radio_Licenses_(United_States)/FeatureServer/0/query?where=HAS_CELLULAR%3D%27Yes%27&outFields=SITE_ID,CITY,STATE,TOP_LICENSEE,STRUCTURE_HEIGHT_FT&geometry=' +
        box +
        '&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&f=geojson',
    )
    topics.cells.center = [a, b, 9]
    return arcRows(d).map(({ properties: p, geometry: g }) =>
      newRecord(
        'cells',
        p.SITE_ID,
        'cell_tower',
        6,
        p.TOP_LICENSEE || p.SITE_ID,
        'FCC ULS · Esri',
        0,
        p,
        g.coordinates[1],
        g.coordinates[0],
        [p.CITY, p.STATE].filter(Boolean).join(', '),
      ),
    )
  },
  null,
  'https://www.fcc.gov/wireless/universal-licensing-system',
)
registerTopic(
  'ais',
  'Baltic AIS',
  'Ship',
  'Fintraffic / Digitraffic vessel reports, CC BY 4.0. Transmissions may be delayed. Times are last reports, not interpolated positions.',
  async () => {
    const base = 'https://meri.digitraffic.fi/api/ais/v1/'
    const [pos, ships] = await Promise.all([
      fetchJSON(base + 'locations'),
      fetchJSON(base + 'vessels').catch(() => []),
    ])
    const names = new Map(ships.map((x) => [x.mmsi, x]))
    return arcRows(pos).map(({ geometry: g, properties: p }) => {
      const s = names.get(p.mmsi) || {}
      return newRecord(
        'ais',
        p.mmsi,
        'vessel',
        1,
        (s.name || 'MMSI ' + p.mmsi) +
          (p.sog < 102.3 ? ' · ' + p.sog + ' kn' : ''),
        'Fintraffic / Digitraffic',
        p.timestampExternal / 1000,
        {
          imo: s.imo,
          mmsi: p.mmsi,
          destination: s.destination,
          call_sign: s.callSign,
          course: p.cog,
          speed_knots: p.sog,
        },
        g.coordinates[1],
        g.coordinates[0],
        s.destination,
      )
    })
  },
  [60, 23.5, 6],
  'https://www.digitraffic.fi/en/marine-traffic/',
)
registerTopic(
  'port',
  'Chokepoint traffic',
  'Waves',
  'IMF PortWatch daily vessel counts. Each passage shows its latest published date. Counts are released with a lag.',
  async () => {
    const root =
      'https://services9.arcgis.com/weJ1QsnbMYJlCHdG/arcgis/rest/services/'
    const [ports, daily] = await Promise.all([
      fetchJSON(
        root +
          'PortWatch_chokepoints_database/FeatureServer/0/query?where=1%3D1&outFields=*&f=geojson',
      ),
      fetchJSON(
        root +
          'Daily_Chokepoints_Data/FeatureServer/0/query?where=1%3D1&outFields=date,portid,portname,n_total,n_tanker,n_cargo&orderByFields=date%20DESC&resultRecordCount=200&f=json',
      ),
    ])
    const portsByID = new Map(
      arcRows(ports).map((p) => [p.properties.portid, p.geometry.coordinates]),
    )
    const out = new Map()
    for (const { attributes: p } of arcRows(daily)) {
      const [x, y] = portsByID.get(p.portid) || []
      if (!out.has(p.portid))
        out.set(
          p.portid,
          newRecord(
            'port',
            p.portid,
            'chokepoint_status',
            1,
            p.portname + ' · ' + num(p.n_total) + ' ships',
            'IMF PortWatch',
            0,
            p,
            y,
            x,
            p.date,
          ),
        )
    }
    return [...out.values()]
  },
  [24, 52, 1.15],
  'https://portwatch.imf.org/',
)
registerTopic(
  'storms',
  'Local storm reports',
  'CloudLightning',
  'Recent preliminary NWS reports, including measured wind, flooding and hail. Search by town, state or forecast office.',
  async () => {
    const d = await fetchJSON(
      'https://mapservices.weather.noaa.gov/vector/rest/services/obs/nws_local_storm_reports/MapServer/0/query?where=1%3D1&outFields=*&outSR=4326&f=geojson',
    )
    return arcRows(d).map(({ properties: p, geometry: g }) =>
      newRecord(
        'storms',
        p.lsr_validtime + '-' + p.objectid,
        'storm_report',
        5,
        [p.descript, p.magnitude, p.units].filter(Boolean).join(' '),
        'NWS local storm reports',
        p.lsr_validtime / 1000,
        { remarks: p.remarks, office: p.wfo, state: p.state, magnitude:p.magnitude,unit:p.units,typetext:p.descript },
        g.coordinates[1],
        g.coordinates[0],
        p.loc_desc + ', ' + p.state,
      ),
    )
  },
  [38, -97, 4],
  'https://www.weather.gov/',
)
const metroBase =
  'https://services2.arcgis.com/HdTo6HJqh92wn4D8/arcgis/rest/services/'
for (const [key, title, path] of [
  [
    'police',
    'Nashville police calls',
    'Metro_Nashville_Police_Department_Active_Dispatch_Table_view',
  ],
  [
    'firecalls',
    'Nashville fire calls',
    'Nashville_Fire_Department_Active_Incidents_view',
  ],
]) {
  registerTopic(
    key,
    title,
    'Bell',
    'Active Metro Nashville dispatch entries. A call is preliminary. Search by call type or area. Fire units are grouped by incident. No precise coordinates supplied.',
    async () => {
      const d = await fetchJSON(
        metroBase +
          path +
          '/FeatureServer/0/query?where=1%3D1&outFields=*&outSR=4326&f=json',
      )
      const calls = new Map()
      for (const { attributes: p } of arcRows(d)) {
        const id = p.event_number || p.CallReceivedTime + '-' + p.ObjectId
        if (calls.has(id))calls.get(id).props.dispatch_entries++
        else
          calls.set(
            id,
            newRecord(
              key,
              id,
              'metro_dispatch',
              7,
              p.IncidentTypeName || p.incident_type_id || 'Dispatch',
              title,
              (p.CallReceivedTime || p.DispatchDateTime) / 1000,
              {
                dispatch_entries:1, received:p.CallReceivedTime, dispatched:p.DispatchDateTime,
                type: p.IncidentTypeCode || p.incident_type_id,
                area: p.CityName || p.PostalCode,
              },
              null,
              null,
              p.CityName || String(p.PostalCode || 'Nashville'),
            ),
          )
      }
      return [...calls.values()]
    },
    null,
    metroBase + path + '/FeatureServer/0',
  )
}
registerTopic(
  'hickory',
  'Old Hickory inflow',
  'Waves',
  'NOAA forecast for the Cumberland River above Old Hickory Dam. Each time shows forecast validity. One kcfs equals 1,000 cubic feet per second.',
  async () => {
    const d = await fetchJSON(
      'https://api.water.noaa.gov/nwps/v1/gauges/OHHT1/stageflow',
    )
    const f = d.forecast
    return f.data
      .filter((p) => Number.isFinite(p.primary) && p.primary !== -999)
      .map((p) =>
        newRecord(
          'hickory',
          p.validTime,
          'inflow_forecast',
          5,
          f.primaryName + ' · ' + p.primary + ' ' + f.primaryUnits,
          'NOAA National Water Prediction Service',
          Date.parse(p.validTime) / 1000,
          {
            reading:p.primary,unit:f.primaryUnits,
            issued: f.issuedTime,
            valid: p.validTime,
            gauge: 'OHHT1',
            office: f.wfo,
          },
          36.2641,
          -86.63912,
          'Old Hickory Dam',
        ),
      )
  },
  [36.2641, -86.63912, 12],
  'https://water.noaa.gov/gauges/OHHT1',
)
const trendRoot = 'https://mastodon.social/api/v1/trends/'
registerTopic(
  'headlines',
  'Trending headlines',
  'Newspaper',
  'Article links trending on mastodon.social. Publisher times may be missing.',
  async () =>
    (await fetchJSON(trendRoot + 'links?limit=20'))
      .filter((p) => p.title)
      .map((p) =>
        newRecord(
          'headlines',
          p.url,
          'headline',
          7,
          p.title,
          'Mastodon links',
          Date.parse(p.published_at) / 1000,
          { publisher: p.provider_name },
          null,
          null,
          p.provider_name || 'Publisher',
          p.url,
        ),
      ),
  null,
  'https://mastodon.social/explore/links',
)
registerTopic(
  'hn',
  'Technology headlines',
  'Newspaper',
  'Hacker News front page via Algolia. Timestamps refer to submissions.',
  async () =>
    (
      await fetchJSON('https://hn.algolia.com/api/v1/search?tags=front_page')
    ).hits.map((p) =>
      newRecord(
        'hn',
        p.objectID,
        'headline',
        7,
        p.title,
        'Hacker News · Algolia',
        p.created_at_i,
        { points: p.points, comments: p.num_comments },
        null,
        null,
        'Hacker News',
        p.url || 'https://news.ycombinator.com/item?id=' + p.objectID,
      ),
    ),
  null,
  'https://news.ycombinator.com/',
)
const plainPost = (v) =>
  String(v)
    .replace(/<[^>]*>/g, ' ')
    .replaceAll('&amp;', '&')
    .replaceAll('&#39;', "'")
    .replaceAll('&quot;', '"')
    .replace(/\s+/g, ' ')
    .trim()

registerTopic(
  'posts',
  'Public conversations',
  'AudioLines',
  'Public trending posts from mastodon.social, excluding sensitive and content-warning posts. Unverified excerpts. No locations inferred.',
  async () =>
    (await fetchJSON(trendRoot + 'statuses?limit=20'))
      .filter(
        (p) =>
          p.visibility === 'public' &&
          !p.sensitive &&
          !p.spoiler_text &&
          p.content,
      )
      .map((p) =>
        newRecord(
          'posts',
          p.id,
          'public_post',
          7,
          plainPost(p.content) || 'Media post',
          'Mastodon',
          Date.parse(p.created_at) / 1000,
          { language: p.language, boosts: p.reblogs_count },
          null,
          null,
          'Mastodon',
          p.url,
        ),
      ),
  null,
  'https://mastodon.social/explore',
)
registerTopic(
  'trends',
  'Trending hashtags',
  'Signal',
  'Tag counts for the most recent reporting day on mastodon.social. Activity is specific to this server.',
  async () =>
    (await fetchJSON(trendRoot + 'tags?limit=20')).map((p) =>
      newRecord(
        'trends',
        p.id,
        'hashtag',
        7,
        '#' + p.name + ' · ' + num(+p.history[0].uses) + ' uses',
        'Mastodon',
        +p.history[0].day,
        { accounts: p.history[0].accounts },
        null,
        null,
        'Mastodon',
        p.url,
      ),
    ),
  null,
  'https://mastodon.social/explore/tags',
)
const gdRoot = 'https://data.gdeltproject.org/gdeltv2/'
async function gdText(path, zip = false) {
  const r = await fetch(gdRoot + path, {
    credentials: 'omit',
    signal: AbortSignal.timeout(20000),
  })
  if (!r.ok) throw Error('HTTP ' + r.status)
  if (!zip) return r.text()
  const bytes = new Uint8Array(await r.arrayBuffer())
  const files = fflate.unzipSync(bytes, {
    filter: (f) => f.originalSize < 16000000 && /export\.CSV$/i.test(f.name),
  })
  const csv = Object.values(files)[0]
  if (!csv) throw Error('Missing event data')
  return new TextDecoder().decode(csv)
}
let latestGdelt
async function fetchReports(){
  const batch=(await gdText('lastupdate.txt')).match(/(\d{14})\.export\.CSV\.zip/)?.[1]
  if(!batch)throw Error('Missing batch')
  if(latestGdelt?.batch===batch)return latestGdelt.rows
  const time=Date.UTC(+batch.slice(0,4),batch.slice(4,6)-1,+batch.slice(6,8),+batch.slice(8,10),+batch.slice(10,12))/1000
  const rows=[]
  for(const line of (await gdText(batch+'.export.CSV.zip',true)).split('\n')){
    const p=line.split('\t')
    if(p.length<61||!['3','4'].includes(p[29]))continue
    const point=p[56]&&p[57]&&Math.abs(+p[56])<=90&&Math.abs(+p[57])<=180
    const e=newRecord('reports',p[0],'gdelt_report',7,'GDELT report · '+(p[52]||'Unknown place'),'GDELT Events 2.0',time,
      {event_day:p[1],cameo_code:p[26],root:p[28],actor:p[6],second_actor:p[16],actor_country:p[7],second_country:p[17],
       actor_types:[...p.slice(12,15),...p.slice(22,25)],article:p[60]},point?+p[56]:null,point?+p[57]:null,p[52],p[60].replace(/^http:/,'https:'))
    ROUTE.apply(e);e.extra='latest-'+e.category
    rows.push(bindEvent(e))
  }
  latestGdelt={batch,rows}
  return rows
}
for(const [i,k] of routedKeys.entries())registerTopic('latest-'+k,ROUTE.labels[k]+' · latest',routedIcons[i],
 'GDELT news batch. The topic is inferred from article links and available actors. Time is ingestion, places may be indirect. Verify at source.',
 async()=>(await fetchReports()).filter(e=>e.category===k),null,'https://www.gdeltproject.org/')
const mappedTopic = (e) => Number.isFinite(e.lat) && Number.isFinite(e.lon)
function openTopicMap(key, list, back, focus = null) {
  const t = topics[key]
  const point = focus || list.find(mappedTopic)
  if (!point) return
  for (const e of list) if (e.extra) idmap.set(e.id, e)
  const previous = topicMode?.previous ?? liveMode
  closePanel()
  changeMode(false, true)
  topicMode = { key, previous, back }
  events = list
  types = archiveTypes.map((v, i) => ({ ...v, on: i !== 2 }))
  cats = [...new Map(events.map((e) => [e.category, e.k]))].sort()
  document.body.classList.add('topicMap')
  $('#archiveMode').setAttribute('aria-pressed', false)
  const stamp =
    t.kind === 'Snapshot' ? 'Saved map sources' : t.kind === 'Drive'
      ? 'Drive · ' + date(archiveTime)
      : t.kind === 'Reference'
        ? 'Reference · 27 Dec 2026'
        : 'Fetched ' + both(topicResults.get(key)?.time || instant(), true)
  set(
    '#topicBar',
    '<div><strong>' +
      esc(t.title) +
      '</strong><small>' +
      esc(stamp) +
      ' · All dates</small></div>' +
      btn('backToTopic', 'List', 'Results') +
      btn('endTopic', 'X', 'Exit'),
  )
  $('#backToTopic').onclick = back
  $('#endTopic').onclick = () => changeMode(previous)
  refresh()
  feedMode('new')
  const target = focus
    ? [focus.lat, focus.lon, REPORTS.broad(focus)?REPORTS.areaZoom(focus):9]
    : list.length === 1
      ? [point.lat, point.lon, REPORTS.broad(point)?REPORTS.areaZoom(point):10]
      : t.center || [point.lat, point.lon, 1.08]
  fly(...target, t.title, focus)
}
const topicGroups = [
  [
    'Tennessee & nearby',
    [
      'roads',
      'tva',
      'epa',
      'cells',
      'storms',
      'hickory',
      'police',
      'firecalls',
      'water',
      'transit',
      'alerts',
      'restrictions',
    ],
  ],
  [
    'Maritime & infrastructure',
    [
      'ais',
      'port',
      'shadow',
      'ofac',
      'vessels',
      'straits',
      'sea',
      'tower',
      'net',
      'gb',
      'scenes',
    ],
  ],
  [
    'News & public reports',
    [
      ...routedKeys.map(k=>'latest-'+k),
      'headlines',
      'posts',
      'trends',
      'hn',
      ...routedKeys.map(k=>'arch-'+k),
      ...routedKeys.map(k=>'snapshot-'+k),
      'news',
      'social',
      'radiation',
      'dispatch',
      'notices',
      'faces',
    ],
  ],
]
function intelligence() {
  if (!ready) {
    notice('Loading the archive…')
    return
  }
  const categories = new Map()
  for (const e of archiveList)
    categories.set(e.category, (categories.get(e.category) || 0) + 1)
  for (const k of categories.keys())
    if (!topics['cat-' + k])
      archiveTopic(
        'cat-' + k,
        pretty(k),
        'Layers',
        k,
        k === 'sanctioned_vessel'
          ? topics.shadow.description
          : k === 'wanted_biometric'
            ? topics.notices.description
            : '',
      )
  function tile(key) {
    const t = topics[key],
      archive = t.kind === 'Drive'
    const subtitle = archive
      ? 'Drive · ' + num(t.load().length)
      : t.kind === 'Snapshot' ? 'Saved map sources' : t.kind === 'Reference'
        ? '27 Dec 2026'
        : topicResults.has(key)
          ? 'View last request'
          : 'Fetch on open'
    return (
      '<button class="topicTile" data-topic="' +
      esc(key) +
      '" data-kind="' +
      esc(t.kind) +
      '">' +
      svg(t.icon) +
      '<span><span class="topicTitle67">' +
      esc(t.title) +
      '</span><small>' +
      subtitle +
      '</small></span></button>'
    )
  }
  const inventory = Object.entries({...Object.fromEntries(routedKeys.map(k=>[k,0])),...stats.by_category})
    .map(([k, total]) => [k, total, categories.get(k) || 0])
    .sort((a, b) => b[1] - a[1])
  const summary =
    '<details class="coverage"><summary>Archive coverage · ' +
    num(stats.total) +
    ' counted at source</summary><p class="note">Database counts use original source categories. Catalog counts use 6.5 classification after export. The current snapshot counts each database ID once. Supplemental streams can add rows. The report catalog also includes records without coordinates.</p><table><thead><tr><th>Category</th><th>Database</th><th>In catalog</th></tr></thead><tbody>' +
    inventory
      .map(
        ([k, n, available]) =>
          '<tr><td>' +
          esc(pretty(k)) +
          '</td><td>' +
          num(n) +
          '</td><td>' +
          num(available) +
          '</td></tr>',
      )
      .join('') +
    '</tbody></table></details>'
  show(
    'Intelligence · Data layers',
    '<div class="bar">' +
      btn('streamsHub','Radio','Data streams') + btn('analysis860','Activity','Analysis') + btn('currentCatalog', 'List', 'Current map catalog') +
      btn(
        'driveAll',
        'Database',
        num(archiveList.length) + ' Drive records',
        'primary',
      ) +
      '</div><p class="note">Browse every report date. Teal sources request data from the provider when opened. Amber records are saved copies. Use Results to return from a layer map.</p>' +
      summary +
      '<div class="bar"><select id="originalType" aria-label="Catalog category"><option value="">All ' +
      categories.size +
      ' catalog categories</option>' +
      [...categories]
        .sort()
        .map(
          ([k, n]) =>
            '<option value="cat-' +
            esc(k) +
            '">' +
            esc(pretty(k)) +
            ' · ' +
            num(n) +
            '</option>',
        )
        .join('') +
      '</select><input type="search" id="findTopics" aria-label="Find layers" placeholder="Find layers"></div><div id="topicGroups">' +
      topicGroups
        .map(
          ([title, keys]) =>
            '<section><h3>' +
            esc(title) +
            '</h3><div class="topicGrid">' +
            keys.map(tile).join('') +
            '</div></section>',
        )
        .join('') +
      '</div>',
    true,
  )
  $('#streamsHub').onclick=()=>STREAMS.open()
  $('#analysis860').onclick=()=>MON.open()
  $('#currentCatalog').onclick = () =>
    topicMode ? topicMode.back() : catalog('intel')
  $('#driveAll').onclick = () => browse('every')
  $('#originalType').onchange = (e) => {
    if (e.target.value) browse(e.target.value)
  }
  $$('[data-topic]').forEach((b) => (b.onclick = () => topics[b.dataset.topic].open68 ? topics[b.dataset.topic].open68() : browse(b.dataset.topic)))
  $('#findTopics').oninput = (e) => {
    const q = e.target.value.trim().toLowerCase()
    for (const b of $$('[data-topic]'))
      b.hidden = !((b.closest?.('section')?.querySelector('h3,h4,h2,.eyebrow')?.textContent||'')+' '+b.textContent + ' ' + topics[b.dataset.topic].description)
        .toLowerCase()
        .includes(q)
    for (const s of $$('#topicGroups section'))
      s.hidden = !s.querySelector('button:not([hidden])')
  }
}
function gridTrend(rows) {
  const a = rows
      .slice()
      .reverse()
      .map((e) => e.props.demand_mw),
    lo = Math.min(...a),
    hi = Math.max(...a)
  const points = a
    .map((v, i) =>
      [
        (i * 700) / Math.max(a.length - 1, 1),
        68 - (60 * (v - lo)) / Math.max(hi - lo, 1),
      ].join(','),
    )
    .join(' ')
  return (
    '<div class="powerGraph"><strong>' +
    num(a.at(-1)) +
    ' MW</strong> · ' +
    esc(both(rows[0].ts, true)) +
    '<svg viewBox="0 0 700 78" role="img" aria-label="Demand, oldest to newest"><polyline points="' +
    points +
    '" fill="none" stroke="#54e7ce" stroke-width="2"/></svg>Low ' +
    num(lo) +
    ' MW · Peak ' +
    num(hi) +
    ' MW · ' +
    num(a.length) +
    ' intervals</div>'
  )
}
async function browse(key, query = '', filter = '', offset = 0, force = false) {
  const t = topics[key],
    remote = t.kind === 'Request now'
  const roads = ['roads', 'cat-tn_tdot_event'].includes(key)
  show(
    t.title,
    '<div class="bar">' +
      btn('topicList', 'ChevronLeft', 'Data layers') +
      (remote ? btn('requestTopic', 'RefreshCw', 'Refresh') : '') +
      linkOut(
        roads ? smartWay : t.source,
        roads ? 'Check TDOT SmartWay' : 'Provider',
      ) +
      '</div><p class="note">' +
      esc(
        (t.kind === 'Drive'
          ? archiveNote() + ' '
          : remote
            ? ''
            : t.kind==='Snapshot'?'Saved map sources. ': 'Reference copy · 27 Dec 2026. ') + t.description,
      ) +
      '</p><div id="topicContent" aria-live="polite">Loading records…</div>',
    true,
  )
  $('#topicList').onclick = intelligence
  const host = $('#topicContent')
  let result = topicResults.get(key),
    error = false
  if (remote) $('#requestTopic').disabled = true
  const centerKey = [lat, lon, flat || zoom > 1.3].join(',')
  if (
    !result ||
    force ||
    (remote && key === 'cells' && result.centerKey !== centerKey) ||
    (remote && !t.national && instant() - result.time > 300 && !offset) || (key==='safety' && !offset)
  ) {
    try {
      const rows = (await t.load())
        .slice()
        .sort((a, b) => (key === 'hickory' ? a.ts - b.ts : b.ts - a.ts))
      if (host !== $('#topicContent')) return
      if(t.national){
        for(const [name,old] of topicResults) if(topics[name]?.national && name!==key){
          for(const e of old.rows)if(!saved.has(e.id))idmap.delete(e.id)
          topicResults.delete(name)
        }
      }
      if (result)
        for (const e of result.rows)
          if (e.extra && !saved.has(e.id) && !t.national && !events.includes(e))
            idmap.delete(e.id)
      for (const e of rows) if (e.extra) idmap.set(e.id, e)
      result = { rows, time: instant(), centerKey }
      if (t.kind !== 'Drive') topicResults.set(key, result)
    } catch (err) {
      error = true
      if (key==='safety') {result=null;topicResults.delete(key)}
    }
  }
  if (host !== $('#topicContent')) return
  if (remote) {
    $('#requestTopic').disabled = false
    $('#requestTopic').onclick = () => browse(key, query, filter, 0, true)
  }
  if (!result) {
    host.innerHTML =
      '<div class="empty">Source unavailable. Check your connection or try the provider directly.</div>' +
      btn('trySource', 'RefreshCw', 'Retry')
    $('#trySource').onclick = () => browse(key, query, filter, 0, true)
    return
  }
  const all = result.rows
  const options = roads
    ? [
        ['closure', 'Closures / blocks / detours'],
        ['incident', 'Incidents'],
        ['works', 'Operations'],
        ['weather', 'Weather'],
      ]
    : [...new Set(all.map((e) => e.category))].sort().map((v) => [v, pretty(v)])
  host.innerHTML =
    (error
      ? '<p class="ageWarning">Refresh failed. Showing the last successful request.</p>'
      : '') +
    (t.snapshot ? '<p class="note">'+esc(t.snapshot)+'</p>' : remote
      ? '<p class="note">Fetched ' +
        esc(both(result.time, true)) +
        ' · Refresh to request again.</p>'
      : '') +
    (['tva', 'gb'].includes(key) && all.length ? gridTrend(all) : '') +
    '<div class="bar"><input id="topicQuery" type="search" aria-label="Search layer" placeholder="' +
    (t.national ? 'Search IDs, names, locations and codes' : roads ? 'Road, county, impact' : 'Search names or source fields') +
    '">' +
    (options.length > 1
      ? '<select id="topicFilter" aria-label="Filter layer"><option value="">All reports</option>' +
        options
          .map(
            ([v, l]) =>
              '<option value="' + esc(v) + '">' + esc(l) + '</option>',
          )
          .join('') +
        '</select>'
      : '') +
    '</div><div class="bar"><span class="note" id="topicCount"></span>' +
    btn('topicPlot', 'Map', 'Map results', 'primary') +
    btn('topicSave', 'Download', 'JSON') +
    '</div><div id="topicRows"></div><div class="bar" id="topicPages">' +
    btn('topicPrev', 'ChevronLeft', 'Previous') +
    btn('topicNext', 'ChevronRight', 'Next') +
    '</div>'
  const input = $('#topicQuery'),
    selector = $('#topicFilter')
  input.value = query
  if (selector) selector.value = filter
  const per = 12
  function render() {
    const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
    const filtered = all.filter((e) => {
      if (filter) {
        if (roads) {
          if (
            filter === 'closure' &&
            !/clos(ed|ure|ing)|block|shut|detour/i.test(
              e.title + ' ' + (e.props?.impact || ''),
            )
          )
            return false
          if (filter === 'incident' && !/^TDOT Incident/i.test(e.title))
            return false
          if (filter === 'weather' && !/^TDOT Weather/i.test(e.title))
            return false
          if (filter === 'works' && !/^TDOT Operation/i.test(e.title))
            return false
        } else if (e.category !== filter) return false
      }
      if (!words.length) return true
      const text = t.national ? e.q :
        e.q +
        ' ' +
        Object.values(e.props || {})
          .join(' ')
          .toLowerCase()
      return words.every((w) => text.includes(w))
    })
    const back = () => browse(key, query, filter, offset)
    const n = filtered.length,
      points = filtered.filter(mappedTopic)
    if (offset >= n) offset = 0
    const slice = filtered.slice(offset, offset + per)
    $('#topicCount').textContent =
      (n ? num(offset + 1) + '–' + num(offset + slice.length) + ' of ' : '') +
      num(n) +
      ' reports · ' +
      num(points.length) +
      ' mapped'
    $('#topicPlot').disabled = !points.length
    $('#topicPlot').onclick = () => openTopicMap(key, points, back)
    $('#topicSave').disabled = !n
    $('#topicSave').onclick = () => t.national ? exportNational(filtered,$('#topicSave')) : saveJSON(filtered)
    set(
      '#topicRows',
      slice.map(item).join('') ||
        '<div class="empty">' +
          (all.length
            ? 'No reports match these filters.'
            : key === 'faces'
              ? '0 verified matches'
              : 'No records returned for this request.') +
          '</div>',
    )
    $$('#topicRows .item').forEach(
      (b, i) =>
        (b.onclick = (ev) => {
          ev.stopPropagation()
          if (t.national && !slice[i].props) {
            fullNational(slice[i]).then(info=>{ Object.assign(slice[i],info); if(host===$('#topicContent')) b.click() }).catch(()=>notice('Record unavailable. Reload the inventory.'))
            return
          }
          detail(slice[i], back)
          if (mappedTopic(slice[i]))
            $('#showMap').onclick = () =>
              openTopicMap(key, points, back, slice[i])
        }),
    )
    $('#topicPages').hidden = n <= per
    $('#topicPrev').disabled = !offset
    $('#topicNext').disabled = offset + per >= n
    $('#topicNext').onclick = () => {
      offset += per
      render()
      $('#body').scrollTop = 0
    }
    $('#topicPrev').onclick = () => {
      offset = Math.max(0, offset - per)
      render()
      $('#body').scrollTop = 0
    }
  }
  input.oninput = () => {
    offset = 0
    query = input.value
    render()
  }
  if (selector)
    selector.onchange = () => {
      offset = 0
      filter = selector.value
      render()
    }
  render()
}
// The export contains overlapping lists plus standalone point and footprint files.
// Retain separate FAA reference locations while keeping the legacy ID for bookmarks.
function mergeArchive(input, scenes, alertPoints) {
  const existing = new Map(input.map((e) => [e.id, e]))
  for (const e of input) {
    if (e.category !== 'faa_tfr') continue
    const other = existing.get(e.id)
    if (e.lat === other.lat && e.lon === other.lon) continue
    const id = e.id + '@' + e.lat + ',' + e.lon
    existing.set(id, { ...e, id, props: { ...e.props, restriction_id: e.id } })
  }
  for (const f of [...alertPoints.features, ...scenes.features]) {
    const {
      id,
      domain,
      source,
      category,
      title,
      severity,
      ts,
      url,
      country,
      ...props
    } = f.properties
    if (existing.has(id)) {
      const current = existing.get(id)
      current.url ||= url
      continue
    }
    const geom = f.geometry
    if (!geom) continue
    let lon, lat
    if (geom.type === 'Point') [lon, lat] = geom.coordinates
    else if (geom.type === 'Polygon') {
      const ring = geom.coordinates[0].slice(0, -1)
      lon = ring.reduce((sum, p) => sum + p[0], 0) / ring.length
      lat = ring.reduce((sum, p) => sum + p[1], 0) / ring.length
    } else continue
    existing.set(id, {
      id,
      domain,
      source,
      category,
      title,
      severity,
      ts,
      url,
      country,
      props,
      geom,
      lat,
      lon,
    })
  }
  return [...existing.values()]
}
