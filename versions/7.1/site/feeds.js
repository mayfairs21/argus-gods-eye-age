'use strict'
const endpoints = {
  quakes:
    'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_week.geojson',
  nws: 'https://api.weather.gov/alerts/active?status=actual',
  fire: 'https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Incident_Locations_Current/FeatureServer/0/query?where=1%3D1&outFields=*&outSR=4326&f=geojson',
  eonet: 'https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=30',
  obs1: 'https://api.weather.gov/stations/KXNX/observations?limit=30',
  airport: 'https://api.weather.gov/stations/KBNA/observations?limit=4',
  usgswater:
    'https://api.waterdata.usgs.gov/ogcapi/v0/collections/latest-continuous/items?f=json&state_code=47&parameter_code=00065&limit=1000',
  discharge:
    'https://api.waterdata.usgs.gov/ogcapi/v0/collections/latest-continuous/items?f=json&state_code=47&parameter_code=00060&limit=1000',
  temp: 'https://api.waterdata.usgs.gov/ogcapi/v0/collections/latest-continuous/items?f=json&state_code=47&parameter_code=00010&limit=1000',
  waterp:
    'https://api.waterdata.usgs.gov/ogcapi/v0/collections/latest-continuous/items?f=json&state_code=47&parameter_code=00045&limit=1000',
  sumner: 'https://api.weather.gov/alerts/active?point=36.3884,-86.4467',
  forecast: 'https://api.weather.gov/gridpoints/OHX/62,68/forecast',
  hourly: 'https://api.weather.gov/gridpoints/OHX/62,68/forecast/hourly',
  kp: 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json',
  space: 'https://services.swpc.noaa.gov/products/noaa-scales.json',
  flares:
    'https://services.swpc.noaa.gov/json/goes/primary/xray-flares-7-day.json',
  swpc: 'https://services.swpc.noaa.gov/products/alerts.json',
  sw: 'https://services.swpc.noaa.gov/json/rtsw/rtsw_wind_1m.json',
  imf: 'https://services.swpc.noaa.gov/json/rtsw/rtsw_mag_1m.json',
  xray: 'https://services.swpc.noaa.gov/json/goes/primary/xrays-6-hour.json',
  kpfc: 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json',
  proton:
    'https://services.swpc.noaa.gov/json/goes/primary/integral-protons-1-day.json',
  sun: 'https://services.swpc.noaa.gov/json/solar_regions.json',
  aurora: 'https://services.swpc.noaa.gov/json/ovation_aurora_latest.json',
  tides:
    'https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json?type=waterlevels',
  fema: 'https://www.fema.gov/api/open/v2/DisasterDeclarationsSummaries?$orderby=declarationDate%20desc&$top=100',
  food: 'https://api.fda.gov/food/enforcement.json?sort=report_date:desc&limit=100',
  drug: 'https://api.fda.gov/drug/enforcement.json?sort=report_date:desc&limit=100',
  device:
    'https://api.fda.gov/device/enforcement.json?sort=report_date:desc&limit=100',
  cpsc: 'https://www.saferproducts.gov/RestWebServices/Recall?format=json&RecallDateStart=',
  news: 'https://www.federalregister.gov/api/v1/documents.json?per_page=50&order=newest',
  debt: 'https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/debt_to_penny?sort=-record_date&page%5Bsize%5D=30',
}
// Polling periods are minutes. Dates without times remain calendar dates.
const definitions = {
  quakes: ['USGS · Earthquakes', 5, 'map'],
  nws: ['NWS · Active U.S. alerts', 3, 'map'],
  fire: ['NIFC · Wildland fire incidents', 15, 'map'],
  eonet: ['NASA EONET · Natural events', 30, 'map'],
  obs1: ['NWS · Gallatin airport', 10, 'map'],
  airport: ['NWS · Nashville International', 10, 'map'],
  usgswater: ['USGS · Tennessee gauge height', 15, 'map'],
  discharge: ['USGS · Tennessee streamflow', 15, 'map'],
  temp: ['USGS · Tennessee water temperature', 15, 'map'],
  waterp: ['USGS · Tennessee precipitation', 15, 'map'],
  sumner: ['NWS · Gallatin point alerts', 3, 'local'],
  forecast: ['NWS · Gallatin outlook', 30, 'local'],
  hourly: ['NWS · Gallatin hourly weather', 30, 'local'],
  kp: ['NOAA · Planetary Kp', 15, 'space'],
  space: ['NOAA · Storm scales', 5, 'space'],
  flares: ['GOES · X-ray flares', 10, 'space'],
  swpc: ['NOAA · Space weather alerts', 5, 'space'],
  sw: ['NOAA · Solar wind speed', 10, 'space'],
  imf: ['NOAA · Magnetic field Bz', 10, 'space'],
  xray: ['GOES · X-ray flux', 5, 'space'],
  kpfc: ['NOAA · Predicted Kp', 30, 'space'],
  proton: ['GOES · Proton flux', 10, 'space'],
  sun: ['NOAA · Solar regions', 60, 'space'],
  aurora: ['NOAA · Aurora forecast', 5, 'space'],
  tides: ['NOAA · Water level stations', 720, 'coast'],
  fema: ['FEMA · Disaster declarations', 120, 'brief'],
  food: ['FDA · Food recalls', 360, 'brief'],
  drug: ['FDA · Drug recalls', 360, 'brief'],
  device: ['FDA · Device recalls', 360, 'brief'],
  cpsc: ['CPSC · Product recalls', 360, 'brief'],
  news: ['Federal Register · Documents', 180, 'brief'],
  debt: ['Treasury · Debt to the penny', 360, 'brief'],
}
const stampUTC = (s) =>
  Date.parse(
    s && /[T ]\d\d:\d\d/.test(s) && !/(Z|[+-]\d\d:\d\d)$/.test(s)
      ? s.replace(' ', 'T') + 'Z'
      : s,
  ) / 1000
const getURL = (k) =>
  endpoints[k] +
  (k === 'cpsc'
    ? new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10)
    : '')
const temperatureF = (c) => Math.round(c * 1.8 + 32) + '°F'
const stationMeasures = {
  usgswater: 'Gauge height',
  discharge: 'Streamflow',
  temp: 'Water temperature',
  waterp: 'Precipitation reading',
}
const instant = () => Date.now() / 1000
const fluid = (x) => x != null && x !== '' && Number.isFinite(Number(x))
const validPoint = (xy) =>
  xy &&
  Number.isFinite(xy[0]) &&
  Number.isFinite(xy[1]) &&
  Math.abs(xy[0]) <= 180 &&
  Math.abs(xy[1]) <= 90
function normalize(k, d, geo, t = instant()) {
  const records = [],
    info = definitions[k],
    source = info[0]
  function push(
    id,
    category,
    title,
    ts,
    point,
    city,
    severity,
    url,
    props = {},
    geom = null,
  ) {
    if (!title || !Number.isFinite(ts) || ts <= 0 || ts > t + 60) return
    const mapped = validPoint(point)
    records.push({
      id: 'public-' + k + '-' + id,
      feed: k,
      source,
      category,
      title,
      ts,
      lat: mapped ? point[1] : null,
      lon: mapped ? point[0] : null,
      city: city || '',
      severity,
      url,
      geom,
      props: { source_name: source, ...props },
    })
  }
  if (k === 'quakes')
    for (const f of d.features) {
      const p = f.properties
      if (p.type !== 'earthquake') continue
      push(
        f.id,
        'earthquake',
        p.title,
        p.time / 1000,
        f.geometry?.coordinates,
        p.place,
        Math.min(10, Math.max(1, Math.round((p.mag || 0) * 1.45))),
        p.url,
        {
          magnitude: p.mag, magnitude_type:p.magType, source_id:f.id,
          network:p.net, felt:p.felt, significance:p.sig, pager_alert:p.alert,
          max_intensity:p.mmi, reported_intensity:p.cdi, stations:p.nst, gap_degrees:p.gap,
          tsunami_flag:p.tsunami,
          depth_km: f.geometry?.coordinates[2],
          review: p.status,
          updated: Number.isFinite(p.updated)?new Date(p.updated).toISOString():null,
        },
      )
    }
  if (k === 'eonet')
    for (const e of d.events) {
      const g = e.geometry
        .filter((x) => x.type === 'Point' && stampUTC(x.date) <= t)
        .sort((a, b) => stampUTC(b.date) - stampUTC(a.date))[0]
      if (!g) continue
      const type = e.categories[0]?.id
      const history =
        type === 'severeStorms'
          ? e.geometry
              .filter(
                (x) =>
                  x.type === 'Point' &&
                  validPoint(x.coordinates) &&
                  stampUTC(x.date) <= t,
              )
              .sort((a, b) => stampUTC(a.date) - stampUTC(b.date))
              .map((x) => x.coordinates)
          : []
      push(
        e.id,
        {
          severeStorms: 'storm_track',
          wildfires: 'fire_report',
          volcanoes: 'volcano',
          seaLakeIce: 'sea_ice',
        }[type] || 'natural_event',
        e.title,
        stampUTC(g.date),
        g.coordinates,
        '',
        type === 'severeStorms' ? 7 : 4,
        e.link,
        {
          observation:
            g.magnitudeValue != null
              ? g.magnitudeValue + ' ' + g.magnitudeUnit
              : null,
          description:e.description,first_seen:e.geometry[0]?.date,
          provider: e.sources.map((x) => x.id).join(', '),
          time_basis: 'Latest reported position',
          track_positions: history.length || null,
        },
        history.length > 1
          ? { type: 'LineString', coordinates: history }
          : null,
      )
    }
  if (k === 'nws' || k === 'sumner')
    for (const f of d.features) {
      const p = f.properties
      if (
        p.status !== 'Actual' ||
        p.messageType === 'Cancel' ||
        stampUTC(p.expires) <= t
      )
        continue
      const g = f.geometry,
        ring =
          g?.type === 'Polygon'
            ? g.coordinates[0]
            : g?.type === 'MultiPolygon'
              ? g.coordinates[0][0]
              : null
      const counties = (p.geocode?.SAME || [])
        .map((s) => geo.counties[s.slice(-5)])
        .filter(Boolean)
      const zones = (p.geocode?.UGC || [])
        .map((code) => geo.zones?.[code])
        .filter(Boolean)
      let pt = null,
        location = 'No geometry supplied'
      if (ring?.length) {
        const xy = ring.slice(0, -1)
        pt = [0, 1].map((j) => xy.reduce((n, b) => n + b[j], 0) / xy.length)
        location =
          'Approximate polygon center. Select to see the reported outline.'
      } else if (zones.length) {
        pt = zones[0]
        location =
          'NWS zone reference point for ' +
          pt[2] +
          '. Check the full area list.'
      } else if (counties.length) {
        pt = counties[0]
        location =
          'Reference point for ' + pt[2] + '. Check the full area list.'
      }
      push(
        p.id,
        zones[0]?.[3] ? 'marine_alert' : 'weather_alert',
        p.event,
        stampUTC(p.sent),
        pt,
        p.areaDesc,
        { Extreme: 10, Severe: 8, Moderate: 5, Minor: 3 }[p.severity] || 2,
        'https://api.weather.gov/alerts/' + encodeURIComponent(p.id),
        {
          area: p.areaDesc,
          location,
          zone_codes: p.geocode?.UGC?.join(', '),
          issuer: p.senderName,
          official_severity: p.severity, urgency:p.urgency, certainty:p.certainty, headline:p.headline,
          effective:p.effective,onset:p.onset,ends:p.ends,message_type:p.messageType,response:p.response,
          expires: p.expires,
          instructions: p.instruction,
          description: p.description,
        },
        g,
      )
    }
  if (k === 'fire')
    for (const f of d.features) {
      const p = f.properties
      if (!['WF', 'CX', 'RX'].includes(p.IncidentTypeCategory)) continue
      const prescribed = p.IncidentTypeCategory === 'RX'
      push(
        p.IrwinID || f.id,
        prescribed ? 'prescribed_fire' : 'fire_report',
        p.IncidentName +
          ' · ' +
          (prescribed
            ? 'Prescribed burn'
            : p.IncidentTypeCategory === 'CX'
              ? 'Fire complex'
              : 'Wildfire'),
        (p.ModifiedOnDateTime_dt || p.FireDiscoveryDateTime) / 1000,
        f.geometry?.coordinates,
        [p.POOCounty, p.POOState?.replace('US-', '')]
          .filter(Boolean)
          .join(', '),
        prescribed ? 1 : p.IncidentSize >= 1000 ? 8 : 5,
        'https://www.nifc.gov/fire-information/maps',
        {
          incident: p.UniqueFireIdentifier,
          acres: p.IncidentSize ?? p.IncidentAcres ?? p.DailyAcres, discovery_acres:p.DiscoveryAcres,
          cause:p.FireCause, cause_detail:p.FireCauseGeneral, county:p.POOCounty, state:p.POOState,
          agency:p.POOProtectingAgency, personnel:p.TotalIncidentPersonnel,
          behavior:p.FireBehaviorGeneral, narrative:p.IncidentShortDescription, incident_type:p.IncidentTypeCategory,
          contained_at:p.ContainmentDateTime, controlled_at:p.ControlDateTime, extinguished_at:p.FireOutDateTime,
          containment_percent: p.PercentContained,
          time_basis: p.ModifiedOnDateTime_dt?'Incident record update':'Discovery time',
          discovered: p.FireDiscoveryDateTime
            ? new Date(p.FireDiscoveryDateTime).toISOString()
            : null,
        },
      )
    }
  if (k in stationMeasures)
    for (const f of d.features) {
      const p = f.properties,
        id = p.monitoring_location_id,
        ts = stampUTC(p.time)
      if (!fluid(p.value) || +p.value <= -999 || ts < t - 86400) continue
      push(
        p.time_series_id,
        'river_' + k,
        stationMeasures[k] + ' · ' + p.value + ' ' + p.unit_of_measure,
        ts,
        f.geometry?.coordinates,
        geo.stations[id] || id,
        1,
        'https://waterdata.usgs.gov/monitoring-location/' +
          id.replace('USGS-', '') +
          '/',
        { station: id, reading:p.value, unit:p.unit_of_measure, status: p.approval_status, qualifiers: p.qualifier },
      )
    }
  if (k === 'obs1' || k === 'airport') {
    const f = d.features.find((x) => fluid(x.properties.temperature?.value))
    if (f) {
      const p = f.properties
      push(
        p.stationId,
        'airport_weather',
        temperatureF(p.temperature.value) +
          ' · ' +
          (p.textDescription || p.stationId),
        stampUTC(p.timestamp),
        f.geometry?.coordinates,
        p.stationName,
        1,
        'https://www.weather.gov/wrh/timeseries?site=' + p.stationId,
        {
          station: p.stationId,
          humidity_percent: fluid(p.relativeHumidity?.value)
            ? Math.round(p.relativeHumidity.value)
            : null,
          wind: fluid(p.windSpeed?.value)
            ? Math.round(p.windSpeed.value * 0.621371) + ' mph'
            : null,
          visibility: fluid(p.visibility?.value)
            ? (p.visibility.value / 1609.344).toFixed(1) + ' mi'
            : null,
        },
      )
    }
  }
  if (info[2] === 'map' || k === 'sumner') return records
  if (k === 'forecast' || k === 'hourly') return d.properties.periods
  if (k === 'tides')
    return d.stations
      .filter((s) => s.tidal && /^\d{7}$/.test(s.id))
      .sort((a, b) => a.name.localeCompare(b.name))
  if (k === 'aurora') {
    if (!Number.isFinite(stampUTC(d['Forecast Time'])))
      throw Error('Forecast time missing')
    return {
      time: stampUTC(d['Forecast Time']),
      points: d.coordinates.filter((x) => x[2] >= 4),
    }
  }
  if (k === 'space')
    return ['R', 'S', 'G'].map((n, i) => ({
      label: ['Radio blackout', 'Solar radiation', 'Geomagnetic'][i],
      v: n + d[0][n].Scale,
      desc: d[0][n].Text,
      ts: stampUTC(d[0].DateStamp + 'T' + d[0].TimeStamp),
    }))
  if (k === 'sun')
    return d.filter(
      (e) => e.observed_date === d[0]?.observed_date && e.number_spots != null,
    )
  if (k === 'swpc')
    return d.map((x) => ({
      ts: stampUTC(x.issue_datetime),
      title:
        x.message
          .split(/\r?\n/)
          .find((y) =>
            /^(CONTINUED |EXTENDED |CANCEL )?(ALERT|SUMMARY|WATCH|WARNING)/.test(
              y,
            ),
          ) || x.product_id,
    }))
  if (k === 'flares')
    return d
      .filter((x) => x.max_time)
      .map((x) => ({ ts: stampUTC(x.max_time), v: x.max_class }))
      .reverse()
  const field = {
    kp: 'Kp',
    kpfc: 'kp',
    imf: 'bz_gsm',
    sw: 'proton_speed',
    proton: 'flux',
    xray: 'flux',
  }[k]
  if (field)
    return d
      .filter(
        (x) =>
          fluid(x[field]) &&
          (k !== 'kpfc' ||
            (x.observed === 'predicted' && stampUTC(x.time_tag) > t)) &&
          (!['imf', 'sw'].includes(k) || x.active) &&
          (k !== 'proton' || x.energy === '>=10 MeV') &&
          (k !== 'xray' || x.energy === '0.1-0.8nm'),
      )
      .map((x) => ({ ts: stampUTC(x.time_tag), v: +x[field] }))
      .filter((x) => Number.isFinite(x.ts))
      .sort((a, b) => a.ts - b.ts)
  if (k === 'debt')
    return d.data.map((x) => ({
      date: x.record_date,
      v: +x.tot_pub_debt_out_amt,
    }))
  if (k === 'cpsc')
    return d.map((x) => ({
      date: x.RecallDate.slice(0, 10),
      title: x.Title,
      body: x.Description,
      url: x.URL,
    }))
  if (k === 'news')
    return d.results.map((x) => ({
      date: x.publication_date,
      title: x.title,
      body: x.type + ' · ' + x.agencies.map((a) => a.name).join(', '),
      url: x.html_url,
    }))
  if (k === 'fema')
    return d.DisasterDeclarationsSummaries.map((x) => ({
      date: x.declarationDate.slice(0, 10),
      title: x.declarationTitle + ' · ' + x.designatedArea + ', ' + x.state,
      body: x.femaDeclarationString + ' · ' + x.incidentType,
      url: 'https://www.fema.gov/disaster/' + x.disasterNumber,
      point: geo.counties[x.fipsStateCode + x.fipsCountyCode],
    }))
  if (['food', 'device', 'drug'].includes(k))
    return d.results.map((x) => ({
      date: x.report_date.replace(/^(....)(..)(..)$/, '$1-$2-$3'),
      title:
        x.recalling_firm + ' · ' + x.classification + ' · ' + x.recall_number,
      body: [
        x.status,
        x.product_description,
        x.reason_for_recall,
        x.distribution_pattern,
      ].join(' · '),
      url:
        'https://api.fda.gov/' +
        k +
        '/enforcement.json?search=recall_number:' +
        encodeURIComponent('"' + x.recall_number + '"'),
    }))
  throw Error('Unknown product')
}
