/* ============================================================
   ZORYNIX — Simulation / Data Engine
   ============================================================ */
const Z = (function(){

  function rand(min,max){return Math.random()*(max-min)+min;}
  function clamp(v,min,max){return Math.max(min,Math.min(max,v));}
  function pick(arr){return arr[Math.floor(Math.random()*arr.length)];}
  function nowStr(){
    const d = new Date();
    return d.toLocaleTimeString('en-US',{hour12:false});
  }
  function timeAgo(ts){
    const s = Math.floor((Date.now()-ts)/1000);
    if(s<60) return s+'s ago';
    if(s<3600) return Math.floor(s/60)+'m ago';
    return Math.floor(s/3600)+'h ago';
  }

  /* ---------------- SENSOR DEFINITIONS ---------------- */
  const sensorDefs = [
    {id:'vib',   name:'Vibration Sensor',   unit:'mm/s', loc:'Sector 7 — Bore A', base:2.4,  vol:0.6,  warn:5,  danger:8,  crit:11},
    {id:'pres',  name:'Pressure Sensor',    unit:'kPa',  loc:'Sector 4 — Shaft C', base:140,  vol:8,    warn:180,danger:220,crit:260},
    {id:'moist', name:'Moisture Sensor',    unit:'%',    loc:'Sector 7 — Bore A', base:38,   vol:5,    warn:55, danger:70, crit:85},
    {id:'water', name:'Water Level Sensor', unit:'cm',   loc:'Sector 2 — Sump 1', base:18,   vol:4,    warn:40, danger:65, crit:90},
    {id:'gas',   name:'Gas Sensor (CH4)',   unit:'ppm',  loc:'Sector 5 — Vent 3', base:120,  vol:30,   warn:300,danger:500,crit:700},
    {id:'temp',  name:'Temperature Sensor', unit:'°C',   loc:'Sector 3 — Drift B', base:27,  vol:1.5,  warn:34, danger:38, crit:42},
    {id:'hum',   name:'Humidity Sensor',    unit:'%',    loc:'Sector 3 — Drift B', base:62,  vol:4,    warn:80, danger:88, crit:95},
    {id:'stress',name:'Rock Stress Sensor', unit:'MPa',  loc:'Sector 7 — Bore A', base:24,   vol:3,    warn:38, danger:48, crit:58},
  ];

  const state = {
    sensors:{},
    workers:[],
    alerts:[],
    incidents:[],
    activity:[],
    risk:{ probability:18, confidence:84, etaHours:48, level:'low' },
    kpi:{},
    sysHealth:98,
    tick:0,
    theme:'dark',
  };

  /* init sensors with history buffers */
  sensorDefs.forEach(def=>{
    state.sensors[def.id] = {
      ...def,
      value: def.base,
      history: Array.from({length:24},()=>def.base + rand(-def.vol,def.vol)),
      status:'ok',
      trend:'flat',
    };
  });

  function statusFor(def, value){
    if(value >= def.crit) return 'critical';
    if(value >= def.danger) return 'danger';
    if(value >= def.warn) return 'warn';
    return 'ok';
  }

  /* ---------------- WORKER GENERATION ---------------- */
  const sectors = ['Sector 1 — Entry','Sector 2 — Sump 1','Sector 3 — Drift B','Sector 4 — Shaft C','Sector 5 — Vent 3','Sector 6 — Crosscut','Sector 7 — Bore A','Sector 8 — Refuge Bay'];
  const roles = ['Driller','Surveyor','Electrician','Geotech','Loader Op','Blaster','Safety Officer','Technician'];
  const firstNames = ['Liam','Noah','Mia','Ava','Ethan','Lucas','Sofia','Ivan','Priya','Zane','Omar','Lena','Kofi','Mateo','Yuki','Nadia','Diego','Anya','Felix','Grace','Theo','Maya','Bashir','Elin','Rina'];

  function genWorker(i){
    const id = 'W-'+(1000+i);
    return {
      id, name:firstNames[i%firstNames.length]+' '+id.slice(2),
      role: pick(roles),
      sector: pick(sectors),
      heartRate: Math.round(rand(68,92)),
      spo2: Math.round(rand(95,99)),
      bodyTemp: +rand(36.4,37.4).toFixed(1),
      battery: Math.round(rand(40,100)),
      connected:true,
      safety:'safe', // safe, caution, emergency
      lastUpdate: Date.now(),
    };
  }
  for(let i=0;i<25;i++) state.workers.push(genWorker(i));

  function workerStatusLabel(w){
    if(!w.connected) return 'Signal Lost';
    if(w.safety==='emergency') return 'Emergency';
    if(w.safety==='caution') return 'Caution';
    return 'Safe';
  }

  /* ---------------- ALERTS / ACTIVITY ---------------- */
  let alertSeq = 1;
  const alertTemplates = [
    {type:'High Gas Concentration', sev:'critical', desc:t=>`Methane concentration reached ${t} ppm — evacuate affected sector.`},
    {type:'Water Intrusion Detected', sev:'high', desc:t=>`Water level rising at ${t} cm and climbing.`},
    {type:'Structural Stress Critical', sev:'critical', desc:t=>`Rock stress at ${t} MPa exceeds safety threshold.`},
    {type:'Worker Health Emergency', sev:'critical', desc:()=>`Worker vitals indicate possible medical emergency.`},
    {type:'Communication Failure', sev:'warning', desc:()=>`Signal lost from field node — attempting reconnection.`},
    {type:'Tunnel Collapse Warning', sev:'critical', desc:t=>`AI model flags ${t}% collapse probability in active zone.`},
    {type:'Vibration Spike', sev:'high', desc:t=>`Vibration sensor recorded ${t} mm/s, above expected range.`},
    {type:'Temperature Anomaly', sev:'warning', desc:t=>`Ambient temperature climbed to ${t}°C.`},
  ];

  function pushAlert(sev, type, desc, sector){
    const a = {
      id:alertSeq++,
      type, severity:sev, desc,
      sector: sector || pick(sectors),
      ts: Date.now(),
    };
    state.alerts.unshift(a);
    if(state.alerts.length>80) state.alerts.pop();
    pushActivity(sev==='critical'?'critical':sev==='high'?'danger':'warn', `${type} — ${a.sector}`);
    if(window.ZUI && window.ZUI.onAlert) window.ZUI.onAlert(a);
    return a;
  }

  function pushActivity(level, text){
    state.activity.unshift({level, text, ts:Date.now()});
    if(state.activity.length>60) state.activity.pop();
    if(window.ZUI && window.ZUI.onActivity) window.ZUI.onActivity();
  }

  /* seed some incidents in localStorage */
  function loadIncidents(){
    try{
      const raw = localStorage.getItem('zorynix_incidents');
      if(raw){ state.incidents = JSON.parse(raw); return; }
    }catch(e){}
    const seedTypes = ['Water Intrusion','Gas Leak','Equipment Failure','Minor Rockfall','Power Outage','Communication Breakdown'];
    const seedSev = ['Low','Medium','High'];
    const seedRes = ['Resolved — Sector Sealed','Resolved — Equipment Replaced','Resolved — Ventilation Restored','Monitoring','Resolved — Evacuated & Cleared'];
    const list=[];
    for(let i=0;i<12;i++){
      const d = new Date(Date.now() - rand(1,40)*86400000);
      list.push({
        date:d.toISOString().slice(0,10),
        type:pick(seedTypes),
        severity:pick(seedSev),
        resolution:pick(seedRes),
        sector:pick(sectors),
      });
    }
    state.incidents = list;
    saveIncidents();
  }
  function saveIncidents(){
    try{ localStorage.setItem('zorynix_incidents', JSON.stringify(state.incidents)); }catch(e){}
  }
  function logIncident(inc){
    state.incidents.unshift(inc);
    saveIncidents();
  }
  loadIncidents();

  /* ---------------- AI INSIGHT GENERATION ---------------- */
  const insightBank = [
    {cond:s=>s.vib.status!=='ok' && s.stress.status!=='ok', text:'Rapid increase in vibration and stress detected — geological instability likely.', icon:'⚠'},
    {cond:s=>s.water.status!=='ok', text:'Water intrusion rising in lower sectors — drainage capacity nearing limit.', icon:'💧'},
    {cond:s=>s.gas.status!=='ok', text:'Elevated methane levels detected — ventilation systems compensating.', icon:'☢'},
    {cond:s=>s.stress.value>state.sensors.stress.warn, text:'Rock stress trending upward across Bore A — recommend reduced blasting cadence.', icon:'🪨'},
    {cond:s=>s.temp.status!=='ok', text:'Thermal anomaly detected near Drift B — possible equipment overheating.', icon:'🌡'},
    {cond:()=>true, text:'All structural indicators within nominal range — continuing baseline monitoring.', icon:'✓'},
    {cond:()=>true, text:'Pattern analysis shows cyclical pressure fluctuation consistent with shift-change loading.', icon:'📊'},
    {cond:s=>s.moist.status!=='ok', text:'Moisture saturation increasing along Bore A — monitor for spalling risk.', icon:'💧'},
  ];

  function computeRisk(){
    const s = state.sensors;
    const norm = (v,warn,crit)=>clamp((v-warn*0.4)/((crit)-(warn*0.4)),0,1);
    const score =
      norm(s.vib.value, s.vib.warn, s.vib.crit)*0.22 +
      norm(s.stress.value, s.stress.warn, s.stress.crit)*0.26 +
      norm(s.water.value, s.water.warn, s.water.crit)*0.18 +
      norm(s.moist.value, s.moist.warn, s.moist.crit)*0.12 +
      norm(s.gas.value, s.gas.warn, s.gas.crit)*0.14 +
      norm(s.pres.value, s.pres.warn, s.pres.crit)*0.08;

    let probability = clamp(Math.round(score*100 + rand(-3,3)), 2, 99);
    let level = 'low';
    if(probability>=75) level='critical';
    else if(probability>=50) level='high';
    else if(probability>=25) level='medium';

    const confidence = clamp(Math.round(72 + (1-Math.abs(0.5-score)*2)*22 + rand(-3,3)), 60, 99);
    let etaHours;
    if(level==='critical') etaHours = Math.round(rand(1,6));
    else if(level==='high') etaHours = Math.round(rand(4,18));
    else if(level==='medium') etaHours = Math.round(rand(12,48));
    else etaHours = Math.round(rand(48,168));

    state.risk = {probability, confidence, etaHours, level};
  }

  function generateInsights(n){
    const s = state.sensors;
    const matches = insightBank.filter(i=>i.cond(s));
    const chosen = [];
    while(chosen.length<n && matches.length){
      const idx = Math.floor(Math.random()*matches.length);
      chosen.push(matches.splice(idx,1)[0]);
    }
    return chosen.map(c=>({icon:c.icon, text:c.text, ts:Date.now()}));
  }

  /* ---------------- TICK ---------------- */
  function tickSensors(){
    Object.values(state.sensors).forEach(def=>{
      const drift = (Math.random()-0.48) * def.vol * 0.4;
      let stressBoost = 0;
      if(def.id==='stress') stressBoost = (state.sensors.vib.status!=='ok' ? def.vol*0.3:0);
      if(def.id==='water' && state.sensors.moist.status!=='ok') stressBoost = def.vol*0.2;
      let nv = def.value + drift + stressBoost;
      // gentle mean reversion
      nv += (def.base - nv)*0.02;
      nv = clamp(nv, def.base*0.3, def.crit*1.15);
      const prev = def.value;
      def.value = +nv.toFixed(2);
      def.trend = def.value>prev+0.01 ? 'up' : def.value<prev-0.01 ? 'down' : 'flat';
      def.status = statusFor(def, def.value);
      def.history.push(def.value);
      if(def.history.length>30) def.history.shift();
    });
  }

  function tickWorkers(){
    state.workers.forEach(w=>{
      w.heartRate = clamp(Math.round(w.heartRate + rand(-4,4)), 55, 150);
      w.spo2 = clamp(Math.round(w.spo2 + rand(-1,1)), 82, 100);
      w.bodyTemp = +clamp(w.bodyTemp + rand(-0.1,0.1), 35.8, 39.2).toFixed(1);
      w.battery = clamp(w.battery - rand(0,0.4), 1, 100);

      // random rare events
      const roll = Math.random();
      if(roll<0.004){ w.connected=false; }
      else if(roll<0.008 && w.connected){ w.heartRate = Math.round(rand(130,160)); }
      else if(roll<0.012 && w.connected){ w.spo2 = Math.round(rand(82,90)); }
      else if(!w.connected && Math.random()<0.3){ w.connected=true; }

      if(!w.connected) w.safety='caution';
      else if(w.heartRate>135 || w.spo2<90 || w.bodyTemp>38.5) w.safety='emergency';
      else if(w.heartRate>115 || w.spo2<94) w.safety='caution';
      else w.safety='safe';

      if(w.safety==='emergency' && Math.random()<0.15){
        pushAlert('critical','Worker Health Emergency', `${w.name} (${w.id}) vitals critical in ${w.sector}.`, w.sector);
      }
    });
  }

  function tickAlertsAuto(){
    const s = state.sensors;
    if(s.gas.status==='critical' && Math.random()<0.25) pushAlert('critical','High Gas Concentration', `Methane concentration reached ${s.gas.value} ppm — evacuate affected sector.`, s.gas.loc);
    if(s.water.status!=='ok' && Math.random()<0.18) pushAlert(s.water.status==='critical'?'critical':'high','Water Intrusion Detected', `Water level rising at ${s.water.value} cm and climbing.`, s.water.loc);
    if(s.stress.status==='critical' && Math.random()<0.3) pushAlert('critical','Structural Stress Critical', `Rock stress at ${s.stress.value} MPa exceeds safety threshold.`, s.stress.loc);
    if(s.vib.status==='danger' && Math.random()<0.15) pushAlert('high','Vibration Spike', `Vibration sensor recorded ${s.vib.value} mm/s, above expected range.`, s.vib.loc);
    if(state.risk.level==='critical' && Math.random()<0.2) pushAlert('critical','Tunnel Collapse Warning', `AI model flags ${state.risk.probability}% collapse probability in active zone.`, 'Sector 7 — Bore A');
    if(Math.random()<0.02) pushAlert('warning','Communication Failure', 'Signal lost from field node — attempting reconnection.', pick(sectors));
  }

  function tickSystem(){
    state.tick++;
    tickSensors();
    tickWorkers();
    computeRisk();
    tickAlertsAuto();

    // system health roughly inverse of risk + random devices offline
    const offline = state.workers.filter(w=>!w.connected).length;
    state.sysHealth = clamp(Math.round(100 - state.risk.probability*0.3 - offline*1.2 + rand(-1,1)), 55, 100);

    if(window.ZUI && window.ZUI.onTick) window.ZUI.onTick();
  }

  return {
    rand, clamp, pick, nowStr, timeAgo, sensorDefs, state,
    pushAlert, pushActivity, logIncident, saveIncidents,
    generateInsights, tickSystem, workerStatusLabel, sectors,
  };
})();
