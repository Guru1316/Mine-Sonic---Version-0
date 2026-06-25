/* ============================================================
   ZORYNIX — Chart helpers
   ============================================================ */
const ZCharts = (function(){
  const registry = {}; // id -> Chart instance
  const colors = {
    accent:'#27e0c4', warn:'#ffb020', danger:'#ff5470', critical:'#ff2d78',
    grid:'rgba(255,255,255,0.06)', text:'#7d8a9c'
  };

  function sparkline(canvasId, dataArr, color){
    const el = document.getElementById(canvasId);
    if(!el) return;
    if(registry[canvasId]){ registry[canvasId].destroy(); }
    registry[canvasId] = new Chart(el, {
      type:'line',
      data:{labels:dataArr.map((_,i)=>i), datasets:[{
        data:dataArr, borderColor:color, borderWidth:2,
        backgroundColor:hexToRgba(color,0.12), fill:true, tension:0.35,
        pointRadius:0,
      }]},
      options:{
        responsive:true, maintainAspectRatio:false,
        animation:{duration:300},
        plugins:{legend:{display:false}, tooltip:{enabled:false}},
        scales:{x:{display:false}, y:{display:false}},
        elements:{line:{borderJoinStyle:'round'}},
      }
    });
  }

  function hexToRgba(hex, a){
    const v = hex.replace('#','');
    const r = parseInt(v.substring(0,2),16), g = parseInt(v.substring(2,4),16), b = parseInt(v.substring(4,6),16);
    return `rgba(${r},${g},${b},${a})`;
  }

  function lineChart(canvasId, labels, datasets){
    const el = document.getElementById(canvasId);
    if(!el) return;
    if(registry[canvasId]){ registry[canvasId].destroy(); }
    registry[canvasId] = new Chart(el, {
      type:'line',
      data:{labels, datasets: datasets.map(d=>({
        label:d.label, data:d.data, borderColor:d.color,
        backgroundColor:hexToRgba(d.color,0.08), fill:d.fill!==false,
        tension:0.35, borderWidth:2, pointRadius:0,
      }))},
      options:{
        responsive:true, maintainAspectRatio:false,
        animation:{duration:300},
        interaction:{intersect:false, mode:'index'},
        plugins:{
          legend:{display:datasets.length>1, labels:{color:colors.text, font:{size:11}, boxWidth:10}},
          tooltip:{backgroundColor:'#10151f', borderColor:'rgba(255,255,255,0.1)', borderWidth:1, titleColor:'#e9eef5', bodyColor:'#aab4c4'}
        },
        scales:{
          x:{grid:{color:colors.grid}, ticks:{color:colors.text, font:{size:10}, maxTicksLimit:8}},
          y:{grid:{color:colors.grid}, ticks:{color:colors.text, font:{size:10}}}
        }
      }
    });
  }

  function update(canvasId, labels, dataSets){
    const ch = registry[canvasId];
    if(!ch) return;
    ch.data.labels = labels;
    dataSets.forEach((d,i)=>{ if(ch.data.datasets[i]) ch.data.datasets[i].data = d; });
    ch.update('none');
  }

  function updateSpark(canvasId, dataArr){
    const ch = registry[canvasId];
    if(!ch){ return; }
    ch.data.labels = dataArr.map((_,i)=>i);
    ch.data.datasets[0].data = dataArr;
    ch.update('none');
  }

  function destroyAll(){
    Object.keys(registry).forEach(k=>{ try{registry[k].destroy();}catch(e){} delete registry[k]; });
  }

  return {sparkline, lineChart, update, updateSpark, destroyAll, colors, hexToRgba};
})();
