/* ============================================================
   ZORYNIX — Page templates & render logic
   ============================================================ */
const ZPages = (function(){
  const S = Z.state;

  function statusClass(s){ return {ok:'status-ok',warn:'status-warn',danger:'status-danger',critical:'status-critical'}[s]||''; }
  function badgeClass(s){ return {ok:'badge-ok',warn:'badge-warn',danger:'badge-danger',critical:'badge-critical'}[s]||'badge-ok'; }
  function sevColor(sev){ return {warning:Z.state.theme,low:'#3ddc84'}[sev] || {warning:'#ffb020',high:'#ff5470',critical:'#ff2d78'}[sev] || '#7d8a9c'; }

  /* ============== DASHBOARD ============== */
  function dashboardKPIs(){
    const s = S.sensors;
    const activeWorkers = S.workers.filter(w=>w.connected).length;
    const tunnelHealth = Z.clamp(Math.round(100 - S.risk.probability*0.6 - (s.water.status!=='ok'?5:0)), 10, 100);
    return [
      {label:'Active Workers', icon:'◉', value:activeWorkers, suffix:'/ '+S.workers.length, trend: activeWorkers<S.workers.length?'down':'flat', pct:Math.round(activeWorkers/S.workers.length*100), barColor:'var(--accent)'},
      {label:'Tunnel Health', icon:'⬡', value:tunnelHealth, suffix:'%', trend: tunnelHealth<70?'up':'flat', pct:tunnelHealth, barColor: tunnelHealth>70?'var(--ok)':tunnelHealth>45?'var(--warn)':'var(--danger)'},
      {label:'Collapse Risk', icon:'⚠', value:S.risk.probability, suffix:'%', trend: S.risk.probability>50?'up':'down', pct:S.risk.probability, barColor: S.risk.probability>70?'var(--critical)':S.risk.probability>40?'var(--warn)':'var(--ok)'},
      {label:'Gas Level', icon:'☢', value:s.gas.value.toFixed(0), suffix:'ppm', trend:s.gas.trend, pct:Z.clamp(s.gas.value/s.gas.crit*100,0,100), barColor: s.gas.status==='ok'?'var(--ok)':s.gas.status==='warn'?'var(--warn)':'var(--danger)'},
      {label:'Water Intrusion', icon:'💧', value:Z.clamp(Math.round(s.water.value/s.water.crit*100),0,100), suffix:'%', trend:s.water.trend, pct:Z.clamp(s.water.value/s.water.crit*100,0,100), barColor: s.water.status==='ok'?'var(--ok)':'var(--warn)'},
      {label:'Structural Stress', icon:'🪨', value:Z.clamp(Math.round(s.stress.value/s.stress.crit*100),0,100), suffix:'%', trend:s.stress.trend, pct:Z.clamp(s.stress.value/s.stress.crit*100,0,100), barColor: s.stress.status==='ok'?'var(--ok)':s.stress.status==='warn'?'var(--warn)':'var(--danger)'},
      {label:'Active Alerts', icon:'⚑', value:S.alerts.filter(a=>Date.now()-a.ts<3600000).length, suffix:'', trend:'flat', pct:Math.min(S.alerts.length*5,100), barColor:'var(--danger)'},
      {label:'Sensor Nodes Online', icon:'≈', value:Object.keys(s).length, suffix:'/ '+Object.keys(s).length, trend:'flat', pct:100, barColor:'var(--accent)'},
    ];
  }

  function kpiCardHTML(k){
    const trendIcon = k.trend==='up'?'▲':k.trend==='down'?'▼':'—';
    const trendClass = k.trend==='up'?'trend-up':k.trend==='down'?'trend-down':'trend-flat';
    return `<div class="panel kpi-card">
      <div class="kpi-card__top">
        <span class="kpi-card__label">${k.label}</span>
        <span class="kpi-card__icon">${k.icon}</span>
      </div>
      <div class="kpi-card__value">${k.value}<small>${k.suffix}</small></div>
      <span class="kpi-card__trend ${trendClass}">${trendIcon} live</span>
      <div class="kpi-card__bar"><div class="kpi-card__bar-fill" style="width:${k.pct}%;background:${k.barColor}"></div></div>
    </div>`;
  }

  function renderDashboard(){
    const kpis = dashboardKPIs();
    return `
    <div class="page-head">
      <div><h1>Operations Dashboard</h1><p>Live telemetry across Karst Ridge Tunnel — Sector 7</p></div>
      <div class="page-head__actions">
        <button class="btn btn-primary" id="btnRefresh">⟳ Force Refresh</button>
      </div>
    </div>
    <div class="kpi-grid" id="kpiGrid">${kpis.map(kpiCardHTML).join('')}</div>

    <div class="grid-2col">
      <div class="panel">
        <div class="panel-head"><h3>Tunnel Health &amp; Risk Trend</h3><small>Last 30 readings</small></div>
        <div class="panel-body"><div style="height:260px;"><canvas id="chartDashboardTrend"></canvas></div></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h3>Live Activity Feed</h3><small id="activityCount">0 events</small></div>
        <div class="panel-body"><div class="activity-feed" id="activityFeed"></div></div>
      </div>
    </div>

    <div class="grid-3col">
      <div class="panel">
        <div class="panel-head"><h3>Risk Snapshot</h3></div>
        <div class="panel-body" id="dashRiskSnapshot"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h3>Worker Safety Summary</h3></div>
        <div class="panel-body" id="dashWorkerSummary"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h3>Recent Alerts</h3></div>
        <div class="panel-body" id="dashRecentAlerts"></div>
      </div>
    </div>`;
  }

  function updateDashboard(){
    const grid = document.getElementById('kpiGrid');
    if(!grid) return;
    grid.innerHTML = dashboardKPIs().map(kpiCardHTML).join('');

    // trend chart
    const labels = S.sensors.stress.history.map((_,i)=>i);
    if(!ZCharts.update){}
    const tunnelSeries = S.sensors.stress.history.map((v,i)=> Z.clamp(100 - (v/S.sensors.stress.crit*100),0,100));
    const riskSeries = S.sensors.vib.history.map((v,i)=> Z.clamp((v/S.sensors.vib.crit*100),0,100));
    if(!ZCharts._dashInit){
      ZCharts.lineChart('chartDashboardTrend', labels, [
        {label:'Tunnel Health %', data:tunnelSeries, color:ZCharts.colors.accent},
        {label:'Risk Index %', data:riskSeries, color:ZCharts.colors.danger},
      ]);
      ZCharts._dashInit = true;
    } else {
      ZCharts.update('chartDashboardTrend', labels, [tunnelSeries, riskSeries]);
    }

    renderActivityFeed();

    const rs = document.getElementById('dashRiskSnapshot');
    if(rs){
      rs.innerHTML = `
        <div style="display:flex;align-items:center;gap:14px;">
          <div style="font-family:var(--font-mono);font-size:34px;font-weight:700;" class="${statusClass(S.risk.level==='critical'?'critical':S.risk.level==='high'?'danger':S.risk.level==='medium'?'warn':'ok')}">${S.risk.probability}%</div>
          <div style="font-size:12px;color:var(--text-1);">
            <div>Confidence: <strong style="color:var(--text-0)">${S.risk.confidence}%</strong></div>
            <div>ETA window: <strong style="color:var(--text-0)">${S.risk.etaHours}h</strong></div>
            <div>Level: <strong style="text-transform:capitalize;color:var(--text-0)">${S.risk.level}</strong></div>
          </div>
        </div>`;
    }
    const ws = document.getElementById('dashWorkerSummary');
    if(ws){
      const emer = S.workers.filter(w=>w.safety==='emergency').length;
      const caution = S.workers.filter(w=>w.safety==='caution').length;
      const safe = S.workers.length-emer-caution;
      ws.innerHTML = `
        <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:10px;">
          <span class="status-ok">● Safe</span><strong>${safe}</strong>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:10px;">
          <span class="status-warn">● Caution</span><strong>${caution}</strong>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:12.5px;">
          <span class="status-critical">● Emergency</span><strong>${emer}</strong>
        </div>`;
    }
    const ra = document.getElementById('dashRecentAlerts');
    if(ra){
      if(!S.alerts.length){
        ra.innerHTML = `<div class="empty-state" style="padding:20px 0;"><div class="empty-state__icon">✓</div><h4>All Clear</h4><p style="margin:0;font-size:12px;">No alerts in the system right now.</p></div>`;
      } else {
        ra.innerHTML = S.alerts.slice(0,4).map(a=>`
          <div style="display:flex;justify-content:space-between;font-size:12px;padding:7px 0;border-bottom:1px solid var(--panel-border);">
            <span>${a.type}</span><span style="color:var(--text-2);font-family:var(--font-mono);font-size:10.5px;">${Z.timeAgo(a.ts)}</span>
          </div>`).join('');
      }
    }
  }

  function renderActivityFeed(){
    const el = document.getElementById('activityFeed');
    const cnt = document.getElementById('activityCount');
    if(cnt) cnt.textContent = S.activity.length+' events';
    if(!el) return;
    if(!S.activity.length){
      el.innerHTML = `<div class="empty-state" style="padding:30px 0;"><div class="empty-state__icon">📡</div><h4>Listening...</h4></div>`;
      return;
    }
    el.innerHTML = S.activity.slice(0,18).map(a=>`
      <div class="activity-item">
        <span class="activity-item__dot" style="background:${dotColor(a.level)}"></span>
        <span class="activity-item__text">${a.text}</span>
        <span class="activity-item__time">${Z.timeAgo(a.ts)}</span>
      </div>`).join('');
  }
  function dotColor(level){
    return {ok:'var(--ok)',warn:'var(--warn)',danger:'var(--danger)',critical:'var(--critical)'}[level]||'var(--text-2)';
  }

  /* ============== SENSORS ============== */
  function renderSensors(){
    return `
    <div class="page-head">
      <div><h1>Sensor Network</h1><p>8 sensor classes streaming across 6 tunnel sectors</p></div>
    </div>
    <div class="sensor-grid" id="sensorGrid"></div>`;
  }
  function updateSensors(){
    const grid = document.getElementById('sensorGrid');
    if(!grid) return;
    const first = !grid.dataset.init;
    if(first){
      grid.dataset.init = '1';
      grid.innerHTML = Object.values(S.sensors).map(s=>`
        <div class="panel sensor-card">
          <div class="sensor-card__head">
            <div><div class="sensor-card__name">${s.name}</div><div class="sensor-card__loc">${s.loc}</div></div>
            <span class="sensor-card__badge ${badgeClass(s.status)}" id="badge-${s.id}">${s.status}</span>
          </div>
          <div class="sensor-card__value" id="val-${s.id}">${s.value}<small>${s.unit}</small></div>
          <div class="sensor-card__chart"><canvas id="spark-${s.id}"></canvas></div>
        </div>`).join('');
      Object.values(S.sensors).forEach(s=>{
        ZCharts.sparkline('spark-'+s.id, s.history, sparkColor(s.status));
      });
    } else {
      Object.values(S.sensors).forEach(s=>{
        const v = document.getElementById('val-'+s.id);
        if(v) v.innerHTML = `${s.value}<small>${s.unit}</small>`;
        const b = document.getElementById('badge-'+s.id);
        if(b){ b.textContent = s.status; b.className = 'sensor-card__badge '+badgeClass(s.status); }
        ZCharts.updateSpark('spark-'+s.id, s.history);
      });
    }
  }
  function sparkColor(status){
    return {ok:'#27e0c4',warn:'#ffb020',danger:'#ff5470',critical:'#ff2d78'}[status]||'#27e0c4';
  }

  /* ============== AI PREDICTIONS ============== */
  function renderPredictions(){
    return `
    <div class="page-head">
      <div><h1>AI Collapse Prediction</h1><p>Neural risk model — continuously re-scored from live sensor fusion</p></div>
    </div>
    <div class="panel ai-risk-hero">
      <div class="risk-dial" id="riskDial"></div>
      <div style="flex:1;">
        <div class="ai-meta">
          <div class="panel ai-meta__item"><span>Confidence Score</span><strong id="predConfidence">--%</strong></div>
          <div class="panel ai-meta__item"><span>Estimated Risk Window</span><strong id="predEta">-- h</strong></div>
          <div class="panel ai-meta__item"><span>Risk Classification</span><strong id="predLevel" style="text-transform:capitalize;">--</strong></div>
        </div>
        <div style="font-size:12.5px;color:var(--text-1);line-height:1.6;">
          The model fuses vibration, rock stress, water intrusion, moisture, gas, and pressure readings every cycle to
          produce a calibrated collapse probability and a confidence-weighted time-to-failure estimate.
        </div>
      </div>
    </div>

    <div class="grid-2col" style="margin-top:18px;">
      <div class="panel">
        <div class="panel-head"><h3>AI Reasoning Stream</h3><small>Auto-generated insights</small></div>
        <div class="panel-body"><div class="ai-insight-list" id="aiInsightList"></div></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h3>Input Feature Weights</h3><small>Relative contribution to risk score</small></div>
        <div class="panel-body" id="featureWeights"></div>
      </div>
    </div>`;
  }

  function riskDialSVG(pct, level){
    const color = level==='critical'?'#ff2d78':level==='high'?'#ff5470':level==='medium'?'#ffb020':'#27e0c4';
    const r=90, c=2*Math.PI*r, off = c*(1-pct/100);
    return `<svg width="220" height="220" viewBox="0 0 220 220">
      <circle cx="110" cy="110" r="${r}" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="14"/>
      <circle cx="110" cy="110" r="${r}" fill="none" stroke="${color}" stroke-width="14" stroke-linecap="round"
        stroke-dasharray="${c}" stroke-dashoffset="${off}" style="filter:drop-shadow(0 0 10px ${color}66);transition:stroke-dashoffset .6s ease;"/>
    </svg>
    <div class="risk-dial__center">
      <span class="risk-dial__value" style="color:${color}">${pct}%</span>
      <span class="risk-dial__label">Collapse Risk</span>
    </div>`;
  }

  function updatePredictions(){
    const dial = document.getElementById('riskDial');
    if(!dial) return;
    dial.innerHTML = riskDialSVG(S.risk.probability, S.risk.level);
    document.getElementById('predConfidence').textContent = S.risk.confidence+'%';
    document.getElementById('predEta').textContent = S.risk.etaHours+' Hours';
    const lvl = document.getElementById('predLevel');
    lvl.textContent = S.risk.level;
    lvl.style.color = {low:'var(--ok)',medium:'var(--warn)',high:'var(--danger)',critical:'var(--critical)'}[S.risk.level];

    const list = document.getElementById('aiInsightList');
    if(list && (Z.state.tick % 4 === 0 || !list.dataset.init)){
      list.dataset.init='1';
      const insights = Z.generateInsights(3);
      list.innerHTML = insights.map(i=>`
        <div class="ai-insight"><span class="ai-insight__icon">${i.icon}</span>
        <div class="ai-insight__text">${i.text}</div>
        <span class="ai-insight__time">${Z.nowStr()}</span></div>`).join('');
    }

    const fw = document.getElementById('featureWeights');
    if(fw){
      const feats = [
        {n:'Rock Stress', w:26, v:S.sensors.stress.value, status:S.sensors.stress.status},
        {n:'Vibration', w:22, v:S.sensors.vib.value, status:S.sensors.vib.status},
        {n:'Water Level', w:18, v:S.sensors.water.value, status:S.sensors.water.status},
        {n:'Gas Concentration', w:14, v:S.sensors.gas.value, status:S.sensors.gas.status},
        {n:'Moisture', w:12, v:S.sensors.moist.value, status:S.sensors.moist.status},
        {n:'Pressure', w:8, v:S.sensors.pres.value, status:S.sensors.pres.status},
      ];
      fw.innerHTML = feats.map(f=>`
        <div style="margin-bottom:12px;">
          <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:5px;">
            <span>${f.n}</span><span style="color:var(--text-2);">${f.w}% weight</span>
          </div>
          <div class="kpi-card__bar"><div class="kpi-card__bar-fill" style="width:${f.w*3}%;background:${sparkColor(f.status)}"></div></div>
        </div>`).join('');
    }
  }

  /* ============== DIGITAL TWIN ============== */
  function renderTwin(){
    return `
    <div class="page-head">
      <div><h1>Digital Twin</h1><p>Live structural mirror of Karst Ridge Tunnel</p></div>
    </div>
    <div class="twin-layout">
      <div class="panel twin-viz">
        <div id="twinSvgWrap"></div>
        <div class="twin-legend">
          <span><span class="legend-dot" style="background:#27e0c4"></span>Safe</span>
          <span><span class="legend-dot" style="background:#ffb020"></span>Warning</span>
          <span><span class="legend-dot" style="background:#ff5470"></span>High Risk</span>
          <span><span class="legend-dot" style="background:#ff2d78"></span>Critical</span>
          <span><span class="legend-dot" style="background:#3aa0ff"></span>Water Intrusion</span>
        </div>
      </div>
      <div class="twin-side">
        <div class="panel"><div class="panel-head"><h3>Zone Status</h3></div><div class="panel-body" id="twinZoneList"></div></div>
        <div class="panel"><div class="panel-head"><h3>Worker Positions</h3></div><div class="panel-body" id="twinWorkerCount" style="font-size:12.5px;color:var(--text-1);"></div></div>
      </div>
    </div>`;
  }

  const twinZones = [
    {id:'z1', name:'Entry Portal', x:40, key:'pres'},
    {id:'z2', name:'Sump Chamber', x:160, key:'water'},
    {id:'z3', name:'Drift B', x:280, key:'temp'},
    {id:'z4', name:'Shaft C', x:400, key:'gas'},
    {id:'z5', name:'Crosscut', x:520, key:'moist'},
    {id:'z6', name:'Bore A (Active Face)', x:640, key:'stress'},
  ];
  function zoneColor(status){
    return {ok:'#27e0c4',warn:'#ffb020',danger:'#ff5470',critical:'#ff2d78'}[status]||'#27e0c4';
  }

  function buildTwinSVG(){
    const workerCounts = {};
    Z.sectors.forEach(s=>workerCounts[s]=0);
    S.workers.forEach(w=>{ workerCounts[w.sector]=(workerCounts[w.sector]||0)+1; });

    const segs = twinZones.map((z,idx)=>{
      const sensor = S.sensors[z.key];
      const color = zoneColor(sensor.status);
      const nextX = idx<twinZones.length-1 ? twinZones[idx+1].x : z.x+120;
      const w = nextX - z.x;
      return `<g>
        <rect x="${z.x}" y="170" width="${w-6}" height="90" rx="14" fill="${color}" opacity="0.14" stroke="${color}" stroke-width="2">
          ${sensor.status!=='ok'?`<animate attributeName="opacity" values="0.1;0.3;0.1" dur="2s" repeatCount="indefinite"/>`:''}
        </rect>
        <text x="${z.x+(w-6)/2}" y="155" text-anchor="middle" fill="#aab4c4" font-size="11" font-family="JetBrains Mono">${z.name}</text>
        <text x="${z.x+(w-6)/2}" y="222" text-anchor="middle" fill="${color}" font-size="20" font-weight="700" font-family="JetBrains Mono">${sensor.value.toFixed(0)}</text>
        <text x="${z.x+(w-6)/2}" y="240" text-anchor="middle" fill="#7d8a9c" font-size="10">${sensor.unit} · ${sensor.status}</text>
      </g>`;
    }).join('');

    const workerDots = twinZones.map((z,idx)=>{
      const cnt = workerCounts[Z.sectors[idx]]||0;
      let dots='';
      for(let i=0;i<Math.min(cnt,6);i++){
        dots += `<circle cx="${z.x+18+i*14}" cy="280" r="4" fill="#27e0c4"><animate attributeName="cy" values="280;276;280" dur="1.6s" repeatCount="indefinite" begin="${i*0.2}s"/></circle>`;
      }
      return dots;
    }).join('');

    const waterRise = S.sensors.water.status!=='ok';

    return `<svg viewBox="0 0 760 320" xmlns="http://www.w3.org/2000/svg">
      <line x1="20" y1="215" x2="740" y2="215" stroke="rgba(255,255,255,0.12)" stroke-width="1" stroke-dasharray="4 4"/>
      ${segs}
      ${workerDots}
      ${waterRise?`<rect x="150" y="240" width="120" height="30" fill="#3aa0ff" opacity="0.25"><animate attributeName="height" values="20;32;20" dur="2.4s" repeatCount="indefinite"/></rect>`:''}
    </svg>`;
  }

  function updateTwin(){
    const wrap = document.getElementById('twinSvgWrap');
    if(!wrap) return;
    wrap.innerHTML = buildTwinSVG();

    const zl = document.getElementById('twinZoneList');
    if(zl){
      zl.innerHTML = twinZones.map(z=>{
        const sensor = S.sensors[z.key];
        return `<div class="twin-zone-item">
          <span><span class="twin-zone-item__dot" style="background:${zoneColor(sensor.status)};display:inline-block;"></span>${z.name}</span>
          <span style="color:${zoneColor(sensor.status)};font-family:var(--font-mono);text-transform:capitalize;">${sensor.status}</span>
        </div>`;
      }).join('');
    }
    const wc = document.getElementById('twinWorkerCount');
    if(wc){
      const connected = S.workers.filter(w=>w.connected).length;
      wc.innerHTML = `${connected} of ${S.workers.length} workers tracked live across 6 monitored sectors. Positions refresh with each telemetry cycle.`;
    }
  }

  /* ============== WORKERS ============== */
  function renderWorkers(){
    return `
    <div class="page-head">
      <div><h1>Worker Safety Monitoring</h1><p>25 active personnel — biometric &amp; location tracking</p></div>
    </div>
    <div class="workers-toolbar">
      <input class="search-input" id="workerSearch" placeholder="Search by worker ID, name, or sector...">
      <select class="select-input" id="workerFilter">
        <option value="all">All Status</option>
        <option value="safe">Safe</option>
        <option value="caution">Caution</option>
        <option value="emergency">Emergency</option>
      </select>
    </div>
    <div class="workers-grid" id="workersGrid"></div>`;
  }

  function workerCardHTML(w){
    const statusColor = {safe:'var(--ok)',caution:'var(--warn)',emergency:'var(--critical)'}[w.safety];
    const label = Z.workerStatusLabel(w);
    return `<div class="panel worker-card">
      <div class="worker-card__head">
        <div><div class="worker-card__id">${w.id}</div><div class="worker-card__loc">${w.name} · ${w.role}</div></div>
        <span class="sensor-card__badge" style="background:${statusColor}22;color:${statusColor};">${label}</span>
      </div>
      <div class="worker-card__loc">📍 ${w.sector}</div>
      <div class="worker-vitals">
        <div><span style="color:var(--text-2);">Heart Rate</span><strong style="color:${w.heartRate>115?'var(--danger)':'var(--text-0)'}">${w.heartRate} bpm</strong></div>
        <div><span style="color:var(--text-2);">SpO₂</span><strong style="color:${w.spo2<94?'var(--danger)':'var(--text-0)'}">${w.spo2}%</strong></div>
        <div><span style="color:var(--text-2);">Body Temp</span><strong>${w.bodyTemp}°C</strong></div>
        <div><span style="color:var(--text-2);">Connection</span><strong style="color:${w.connected?'var(--ok)':'var(--danger)'}">${w.connected?'Online':'Lost'}</strong></div>
      </div>
      <div class="worker-card__footer">
        <span class="battery-pill">🔋 <span class="battery-bar"><span class="battery-bar__fill" style="width:${w.battery}%;background:${w.battery<20?'var(--danger)':'var(--ok)'}"></span></span> ${Math.round(w.battery)}%</span>
        <span>Updated ${Z.timeAgo(w.lastUpdate)}</span>
      </div>
    </div>`;
  }

  function updateWorkers(){
    const grid = document.getElementById('workersGrid');
    if(!grid) return;
    const search = (document.getElementById('workerSearch')?.value||'').toLowerCase();
    const filter = document.getElementById('workerFilter')?.value || 'all';
    let list = S.workers;
    if(search) list = list.filter(w=> w.id.toLowerCase().includes(search) || w.name.toLowerCase().includes(search) || w.sector.toLowerCase().includes(search));
    if(filter!=='all') list = list.filter(w=>w.safety===filter);
    if(!list.length){
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><div class="empty-state__icon">🔍</div><h4>No workers match</h4><p style="margin:0;font-size:12px;">Try a different search or filter.</p></div>`;
      return;
    }
    grid.innerHTML = list.map(workerCardHTML).join('');
  }

  /* ============== ALERTS ============== */
  function renderAlerts(){
    return `
    <div class="page-head">
      <div><h1>Emergency Alert Center</h1><p>Auto-generated from live sensor and worker telemetry</p></div>
      <div class="page-head__actions"><button class="btn" id="btnClearAlerts">Clear Resolved</button></div>
    </div>
    <div class="alerts-toolbar" id="alertFilters">
      <button class="filter-chip active" data-sev="all">All</button>
      <button class="filter-chip" data-sev="critical">Critical</button>
      <button class="filter-chip" data-sev="high">High</button>
      <button class="filter-chip" data-sev="warning">Warning</button>
    </div>
    <div class="alert-list" id="alertList"></div>`;
  }

  function alertRowHTML(a){
    const sevMap = {warning:{cls:'sev-warning',tag:'badge-warn',icon:'⚠'},high:{cls:'sev-high',tag:'badge-danger',icon:'⚠'},critical:{cls:'sev-critical',tag:'badge-critical',icon:'🚨'}};
    const m = sevMap[a.severity]||sevMap.warning;
    return `<div class="alert-row ${m.cls}">
      <span class="alert-row__icon">${m.icon}</span>
      <div class="alert-row__body">
        <div class="alert-row__title">${a.type}</div>
        <div class="alert-row__desc">${a.desc}</div>
        <div class="alert-row__meta"><span>${a.sector}</span><span>${new Date(a.ts).toLocaleTimeString('en-US',{hour12:false})}</span></div>
      </div>
      <span class="sev-tag ${m.tag}">${a.severity}</span>
    </div>`;
  }

  let currentAlertFilter = 'all';
  function updateAlerts(){
    const list = document.getElementById('alertList');
    if(!list) return;
    document.getElementById('navAlertBadge').textContent = S.alerts.length;
    let items = S.alerts;
    if(currentAlertFilter!=='all') items = items.filter(a=>a.severity===currentAlertFilter);
    if(!items.length){
      list.innerHTML = `<div class="empty-state"><div class="empty-state__icon">✓</div><h4>No alerts to show</h4><p style="margin:0;font-size:12px;">The system is quiet. New alerts will appear here automatically.</p></div>`;
      return;
    }
    list.innerHTML = items.slice(0,60).map(alertRowHTML).join('');
  }

  /* ============== INCIDENTS ============== */
  let incidentSort = {key:'date', dir:'desc'};
  function renderIncidents(){
    return `
    <div class="page-head">
      <div><h1>Incident History</h1><p>Archived events — stored locally on this device</p></div>
    </div>
    <div class="panel">
      <div class="panel-body table-wrap">
        <table class="data-table" id="incidentTable">
          <thead><tr>
            <th data-key="date">Date ▾</th><th data-key="type">Incident Type</th><th data-key="severity">Severity</th><th data-key="sector">Sector</th><th data-key="resolution">Resolution</th>
          </tr></thead>
          <tbody id="incidentBody"></tbody>
        </table>
      </div>
    </div>`;
  }
  function updateIncidents(){
    const body = document.getElementById('incidentBody');
    if(!body) return;
    const sevColor = {Low:'var(--ok)',Medium:'var(--warn)',High:'var(--danger)'};
    let rows = [...S.incidents];
    rows.sort((a,b)=>{
      const av=a[incidentSort.key], bv=b[incidentSort.key];
      return (av>bv?1:av<bv?-1:0) * (incidentSort.dir==='asc'?1:-1);
    });
    if(!rows.length){
      body.innerHTML = `<tr><td colspan="5"><div class="empty-state"><div class="empty-state__icon">📁</div><h4>No incidents logged</h4></div></td></tr>`;
      return;
    }
    body.innerHTML = rows.map(r=>`<tr>
      <td style="font-family:var(--font-mono);">${r.date}</td>
      <td>${r.type}</td>
      <td style="color:${sevColor[r.severity]||'var(--text-1)'};font-weight:600;">${r.severity}</td>
      <td>${r.sector}</td>
      <td style="color:var(--text-1);">${r.resolution}</td>
    </tr>`).join('');
  }

  /* ============== ANALYTICS ============== */
  function renderAnalytics(){
    return `
    <div class="page-head">
      <div><h1>Analytics</h1><p>Trend lines across all critical safety dimensions</p></div>
    </div>
    <div class="charts-grid">
      <div class="panel chart-card"><div class="panel-head"><h3>Tunnel Health Trend</h3></div><div class="panel-body"><canvas id="chartTunnelHealth"></canvas></div></div>
      <div class="panel chart-card"><div class="panel-head"><h3>Risk Prediction Trend</h3></div><div class="panel-body"><canvas id="chartRiskTrend"></canvas></div></div>
      <div class="panel chart-card"><div class="panel-head"><h3>Gas Concentration Trend</h3></div><div class="panel-body"><canvas id="chartGasTrend"></canvas></div></div>
      <div class="panel chart-card"><div class="panel-head"><h3>Worker Health Trend (Avg HR)</h3></div><div class="panel-body"><canvas id="chartWorkerHealth"></canvas></div></div>
      <div class="panel chart-card"><div class="panel-head"><h3>Water Intrusion Trend</h3></div><div class="panel-body"><canvas id="chartWaterTrend"></canvas></div></div>
      <div class="panel chart-card"><div class="panel-head"><h3>Structural Stress Trend</h3></div><div class="panel-body"><canvas id="chartStressTrend"></canvas></div></div>
    </div>`;
  }
  const avgHrHistory = [];
  function updateAnalytics(){
    const labels = S.sensors.stress.history.map((_,i)=>i);
    const tunnelHealth = S.sensors.stress.history.map(v=>Z.clamp(100-(v/S.sensors.stress.crit*100),0,100));
    const riskTrend = S.sensors.vib.history.map(v=>Z.clamp(v/S.sensors.vib.crit*100,0,100));
    const gasTrend = S.sensors.gas.history;
    const waterTrend = S.sensors.water.history;
    const stressTrend = S.sensors.stress.history;
    avgHrHistory.push(Math.round(S.workers.reduce((a,w)=>a+w.heartRate,0)/S.workers.length));
    if(avgHrHistory.length>30) avgHrHistory.shift();

    if(!document.getElementById('chartTunnelHealth')) return;
    if(!ZCharts._analyticsInit){
      ZCharts.lineChart('chartTunnelHealth', labels, [{label:'Health %', data:tunnelHealth, color:ZCharts.colors.accent}]);
      ZCharts.lineChart('chartRiskTrend', labels, [{label:'Risk %', data:riskTrend, color:ZCharts.colors.danger}]);
      ZCharts.lineChart('chartGasTrend', labels, [{label:'ppm', data:gasTrend, color:ZCharts.colors.warn}]);
      ZCharts.lineChart('chartWorkerHealth', avgHrHistory.map((_,i)=>i), [{label:'Avg BPM', data:avgHrHistory, color:'#3aa0ff'}]);
      ZCharts.lineChart('chartWaterTrend', labels, [{label:'cm', data:waterTrend, color:'#3aa0ff'}]);
      ZCharts.lineChart('chartStressTrend', labels, [{label:'MPa', data:stressTrend, color:ZCharts.colors.critical}]);
      ZCharts._analyticsInit = true;
    } else {
      ZCharts.update('chartTunnelHealth', labels, [tunnelHealth]);
      ZCharts.update('chartRiskTrend', labels, [riskTrend]);
      ZCharts.update('chartGasTrend', labels, [gasTrend]);
      ZCharts.update('chartWorkerHealth', avgHrHistory.map((_,i)=>i), [avgHrHistory]);
      ZCharts.update('chartWaterTrend', labels, [waterTrend]);
      ZCharts.update('chartStressTrend', labels, [stressTrend]);
    }
  }

  /* ============== SETTINGS ============== */
  function renderSettings(){
    return `
    <div class="page-head"><div><h1>Settings</h1><p>Platform preferences — stored for this session</p></div></div>
    <div class="settings-grid">
      <div class="panel">
        <div class="panel-head"><h3>Display</h3></div>
        <div class="panel-body">
          <div class="settings-row"><div><span>Dark Mode</span><small>Toggle between dark and light interface</small></div>
            <label class="switch"><input type="checkbox" id="settingDarkMode" checked><span class="switch-track"></span></label></div>
          <div class="settings-row"><div><span>Reduce Motion</span><small>Disable non-essential animations</small></div>
            <label class="switch"><input type="checkbox" id="settingReduceMotion"><span class="switch-track"></span></label></div>
          <div class="settings-row"><div><span>Compact Mode</span><small>Tighter spacing on dashboard cards</small></div>
            <label class="switch"><input type="checkbox" id="settingCompact"><span class="switch-track"></span></label></div>
        </div>
      </div>
      <div class="panel">
        <div class="panel-head"><h3>Alerts</h3></div>
        <div class="panel-body">
          <div class="settings-row"><div><span>Critical Alert Banner</span><small>Show fullscreen banner for critical events</small></div>
            <label class="switch"><input type="checkbox" id="settingBanner" checked><span class="switch-track"></span></label></div>
          <div class="settings-row"><div><span>Toast Notifications</span><small>Show floating alerts as they occur</small></div>
            <label class="switch"><input type="checkbox" id="settingToasts" checked><span class="switch-track"></span></label></div>
          <div class="settings-row"><div><span>Sound Alerts</span><small>Audible chime on critical events</small></div>
            <label class="switch"><input type="checkbox" id="settingSound"><span class="switch-track"></span></label></div>
        </div>
      </div>
      <div class="panel">
        <div class="panel-head"><h3>Simulation</h3></div>
        <div class="panel-body">
          <div class="settings-row"><div><span>Tick Interval</span><small>How often telemetry refreshes</small></div>
            <select class="select-input" id="settingTickInterval">
              <option value="2000">2 seconds</option>
              <option value="3000" selected>3 seconds</option>
              <option value="5000">5 seconds</option>
            </select></div>
        </div>
      </div>
      <div class="panel">
        <div class="panel-head"><h3>Data</h3></div>
        <div class="panel-body">
          <div class="settings-row"><div><span>Clear Incident History</span><small>Remove all locally stored incidents</small></div>
            <button class="btn" id="btnClearIncidents">Clear</button></div>
        </div>
      </div>
    </div>`;
  }

  return {
    renderDashboard, updateDashboard, renderActivityFeed,
    renderSensors, updateSensors,
    renderPredictions, updatePredictions,
    renderTwin, updateTwin,
    renderWorkers, updateWorkers,
    renderAlerts, updateAlerts, setAlertFilter:(v)=>{currentAlertFilter=v;},
    renderIncidents, updateIncidents, setIncidentSort:(k)=>{ incidentSort.dir = incidentSort.key===k ? (incidentSort.dir==='asc'?'desc':'asc') : 'desc'; incidentSort.key=k; },
    renderAnalytics, updateAnalytics,
    renderSettings,
  };
})();
