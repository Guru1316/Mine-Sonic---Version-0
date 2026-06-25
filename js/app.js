/* ============================================================
   ZORYNIX — App bootstrap
   ============================================================ */
(function(){
  const S = Z.state;
  let currentRoute = 'dashboard';
  let tickHandle = null;
  let tickInterval = 3000;

  const renderers = {
    dashboard: ZPages.renderDashboard,
    twin: ZPages.renderTwin,
    workers: ZPages.renderWorkers,
    sensors: ZPages.renderSensors,
    predictions: ZPages.renderPredictions,
    analytics: ZPages.renderAnalytics,
    alerts: ZPages.renderAlerts,
    incidents: ZPages.renderIncidents,
    settings: ZPages.renderSettings,
  };
  const updaters = {
    dashboard: ZPages.updateDashboard,
    twin: ZPages.updateTwin,
    workers: ZPages.updateWorkers,
    sensors: ZPages.updateSensors,
    predictions: ZPages.updatePredictions,
    analytics: ZPages.updateAnalytics,
    alerts: ZPages.updateAlerts,
    incidents: ZPages.updateIncidents,
    settings: null,
  };

  const content = document.getElementById('content');

  function navigate(route){
    if(!renderers[route]) return;
    currentRoute = route;

    // --- REAL BUG FIX: Check without using 'window.' ---
    if (typeof ZCharts !== 'undefined') {
      ZCharts.destroyAll();
      ZCharts._dashInit = false;
      ZCharts._analyticsInit = false;
    }
    // ---------------------------------------------------

    document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active', b.dataset.route===route));
    content.innerHTML = '<div class="page active">' + renderers[route]() + '</div>';
    wirePageEvents(route);
    if(updaters[route]) updaters[route]();
    document.getElementById('sidebar').classList.remove('open');
  }

  function wirePageEvents(route){
    if(route==='workers'){
      var ws = document.getElementById('workerSearch');
      if(ws) ws.addEventListener('input', function(){ ZPages.updateWorkers(); });
      var wf = document.getElementById('workerFilter');
      if(wf) wf.addEventListener('change', function(){ ZPages.updateWorkers(); });
    }
    if(route==='alerts'){
      var af = document.getElementById('alertFilters');
      if(af) af.addEventListener('click', function(e){
        var btn = e.target.closest('.filter-chip');
        if(!btn) return;
        document.querySelectorAll('#alertFilters .filter-chip').forEach(function(c){ c.classList.remove('active'); });
        btn.classList.add('active');
        ZPages.setAlertFilter(btn.dataset.sev);
        ZPages.updateAlerts();
      });
      var ca = document.getElementById('btnClearAlerts');
      if(ca) ca.addEventListener('click', function(){
        S.alerts = [];
        ZPages.updateAlerts();
        showToast('info','Alerts cleared','All active alerts have been dismissed.');
      });
    }
    if(route==='incidents'){
      var it = document.getElementById('incidentTable');
      if(it) it.addEventListener('click', function(e){
        var th = e.target.closest('th');
        if(!th) return;
        ZPages.setIncidentSort(th.dataset.key);
        ZPages.updateIncidents();
      });
      var li = document.getElementById('btnLogIncident');
      if(li) li.addEventListener('click', function(){
        var sevByLevel = {low:'Low',medium:'Medium',high:'High',critical:'High'};
        Z.logIncident({
          date:new Date().toISOString().slice(0,10),
          type: (S.risk.level==='critical' || S.risk.level==='high') ? 'Structural Stress Event' : 'Routine Anomaly',
          severity: sevByLevel[S.risk.level],
          resolution:'Monitoring',
          sector:'Sector 7 — Bore A',
        });
        ZPages.updateIncidents();
        showToast('info','Incident logged','Current system state saved to incident history.');
      });
      var ep = document.getElementById('btnExportPdf');
      if(ep) ep.addEventListener('click', function(){ window.print(); });
    }
    if(route==='dashboard'){
      var br = document.getElementById('btnRefresh');
      if(br) br.addEventListener('click', function(){ Z.tickSystem(); updaters.dashboard(); showToast('info','Refreshed','Telemetry forcibly refreshed.'); });
      // var bs = document.getElementById('btnScreenshot');
      // if(bs) bs.addEventListener('click', function(){
      //   showToast('info','Export requested','Generating dashboard screenshot...');
      //   setTimeout(function(){ window.print(); }, 400);
      // });
    }
    if(route==='settings'){
      var sd = document.getElementById('settingDarkMode');
      if(sd) sd.addEventListener('change', function(e){ setTheme(e.target.checked ? 'dark':'light'); });
      var sti = document.getElementById('settingTickInterval');
      if(sti) sti.addEventListener('change', function(e){ tickInterval = parseInt(e.target.value,10); restartTicker(); });
      var bci = document.getElementById('btnClearIncidents');
      if(bci) bci.addEventListener('click', function(){
        S.incidents = [];
        Z.saveIncidents();
        showToast('info','Incident history cleared','All locally stored incidents removed.');
      });
    }
  }

  /* ---------------- THEME ---------------- */
  function setTheme(t){
    document.documentElement.setAttribute('data-theme', t);
    S.theme = t;
    document.getElementById('themeIcon').textContent = t==='dark' ? '☾' : '☀';
  }
  document.getElementById('themeToggle').addEventListener('click', function(){
    setTheme(S.theme==='dark' ? 'light' : 'dark');
  });

  /* ---------------- SIDEBAR NAV ---------------- */
  document.querySelectorAll('.nav-item').forEach(function(btn){
    btn.addEventListener('click', function(){ navigate(btn.dataset.route); });
  });
  document.getElementById('menuToggle').addEventListener('click', function(){
    document.getElementById('sidebar').classList.toggle('open');
  });

  /* ---------------- NOTIFICATIONS PANEL ---------------- */
  // var notifBtn = document.getElementById('notifBtn');
  // var notifPanel = document.getElementById('notifPanel');
  // notifBtn.addEventListener('click', function(e){
  //   e.stopPropagation();
  //   notifPanel.classList.toggle('hidden');
  //   renderNotifPanel();
  // });
  // document.addEventListener('click', function(e){
  //   if(!notifPanel.contains(e.target) && e.target!==notifBtn) notifPanel.classList.add('hidden');
  // });
  // document.getElementById('notifClear').addEventListener('click', function(){
  //   S.activity = [];
  //   renderNotifPanel();
  //   updateNotifCount();
  // });

  function renderNotifPanel(){
    var list = document.getElementById('notifList');
    if(!S.activity.length){
      list.innerHTML = '<div class="empty-state" style="padding:30px 14px;"><div class="empty-state__icon">🔔</div><h4>Nothing yet</h4></div>';
      return;
    }
    list.innerHTML = S.activity.slice(0,30).map(function(a){
      return '<div class="notif-item"><span class="notif-item__dot" style="background:'+dotColor(a.level)+'"></span>' +
        '<div class="notif-item__body"><span>'+a.text+'</span><span class="notif-item__time">'+Z.timeAgo(a.ts)+'</span></div></div>';
    }).join('');
  }
  function dotColor(level){
    return {ok:'var(--ok)',warn:'var(--warn)',danger:'var(--danger)',critical:'var(--critical)'}[level]||'var(--text-2)';
  }
  function updateNotifCount(){
  var badge = document.getElementById('notifCount');
  if (badge) { // <-- Add this check
    badge.textContent = Math.min(S.activity.length,99);
  }
}

  /* ---------------- TOASTS ---------------- */
  // function showToast(level, title, desc){
  //   var stack = document.getElementById('toastStack');
  //   var el = document.createElement('div');
  //   el.className = 'toast ' + (level==='critical'?'critical':level==='warning'?'warning':'');
  //   el.innerHTML = '<div><div class="toast__title">'+title+'</div><div class="toast__desc">'+desc+'</div></div>';
  //   stack.appendChild(el);
  //   setTimeout(function(){
  //     el.style.transition='opacity .3s';
  //     el.style.opacity='0';
  //     setTimeout(function(){ el.remove(); },300);
  //   }, 5200);
  // }

  /* ---------------- EMERGENCY BANNER ---------------- */
  var banner = document.getElementById('emergencyBanner');
  document.getElementById('emergencyBannerClose').addEventListener('click', function(){ banner.classList.add('hidden'); });
  function maybeShowBanner(a){
    if(a.severity!=='critical') return;
    document.getElementById('emergencyBannerText').textContent = a.type.toUpperCase() + ' — ' + a.sector;
    banner.classList.remove('hidden');
  }

  /* ---------------- GLOBAL HOOKS for data.js ---------------- */
  window.ZUI = {
    onAlert: function(a){
      // Silently update alerts without toasts or banners
      if(currentRoute==='alerts') ZPages.updateAlerts();
      else {
        var badge = document.getElementById('navAlertBadge');
        if(badge) badge.textContent = S.alerts.length;
      }
    },
    onActivity: function(){
      // Silently update the dashboard feed without the dropdown panel
      if(currentRoute==='dashboard') ZPages.renderActivityFeed();
    },
    onTick: function(){
      // THIS IS THE HEARTBEAT! It updates your charts and KPIs
      if(updaters[currentRoute]) updaters[currentRoute]();
      updateTopbar();
      updateSysHealthRing();
    }
  };

  /* ---------------- TOPBAR live values ---------------- */
  function updateTopbar(){
    var connected = S.workers.filter(function(w){ return w.connected; }).length;
    document.getElementById('activeWorkersValue').textContent = connected;
    document.getElementById('devicesOnlineValue').textContent = Object.keys(S.sensors).length + '/' + Object.keys(S.sensors).length;

    var chip = document.getElementById('tunnelStatusChip');
    var dot = chip.querySelector('.status-chip__dot');
    var valEl = document.getElementById('tunnelStatusValue');
    var label='Stable', cls='';
    if(S.risk.level==='medium'){label='Elevated';cls='warn';}
    else if(S.risk.level==='high'){label='High Risk';cls='danger';}
    else if(S.risk.level==='critical'){label='Critical';cls='danger';}
    dot.className = 'status-chip__dot ' + cls;
    valEl.textContent = label;
  }

  function updateSysHealthRing(){
    var ring = document.getElementById('sysHealthRing');
    var pct = S.sysHealth;
    ring.style.background = 'conic-gradient(var(--accent) 0% ' + pct + '%, var(--panel-border) ' + pct + '% 100%)';
    document.getElementById('sysHealthValue').textContent = pct + '%';
    var label = document.getElementById('sysHealthLabel');
    label.textContent = pct>90?'Nominal':pct>75?'Stable':pct>55?'Degraded':'Critical';
  }

  /* ---------------- CLOCK ---------------- */
  function tickClock(){
    var d = new Date();
    document.getElementById('clockTime').textContent = d.toLocaleTimeString('en-US',{hour12:false});
    document.getElementById('clockDate').textContent = d.toLocaleDateString('en-US',{weekday:'short', month:'short', day:'numeric', year:'numeric'});
  }
  tickClock();
  setInterval(tickClock, 1000);

  /* ---------------- SIMULATION TICKER ---------------- */
  function restartTicker(){
    if(tickHandle) clearInterval(tickHandle);
    tickHandle = setInterval(function(){ Z.tickSystem(); }, tickInterval);
  }
  restartTicker();

  /* seed a few initial activity/alert entries for a "live" feel */
  Z.pushActivity('ok','System initialized — all sensor nodes reporting nominal.');
  Z.pushActivity('ok','Worker biometric uplink established for 25 personnel.');
  Z.pushAlert('warning','Communication Failure','Signal briefly lost from Sector 5 node — reconnected automatically.','Sector 5 — Vent 3');

  /* initial paint */
  navigate('dashboard');
  updateTopbar();
  updateSysHealthRing();
})();
