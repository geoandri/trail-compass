'use strict';
const $ = id => document.getElementById(id);
const map = $('map'), rad = Math.PI / 180;
let center = [37.962, 23.805], zoom = 14, points = [], history = [], future = [], drawing = true, drag, routeId;
let routed = null, routingTimer, controller;
const track = () => routed?.track || [];

function parseTrail(data) {
  const feature = data.features?.find(f => f.geometry?.type === 'LineString');
  const coords = feature?.geometry.coordinates;
  if (!Array.isArray(coords) || coords.length < 2) throw Error('Missing path');
  const track = coords.map(([lon, lat, ele]) => {
    if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lon) || Math.abs(lon) > 180) throw Error('Invalid path');
    return Number.isFinite(ele) ? [lat, lon, ele] : [lat, lon];
  });
  let gain = null;
  if (track.every(p => p.length === 3)) {
    const filtered = feature.properties?.['filtered ascend'];
    gain = filtered != null && String(filtered).trim() && Number.isFinite(+filtered) && +filtered >= 0
      ? +filtered : track.reduce((sum, p, i) => sum + (i ? Math.max(0, p[2] - track[i-1][2]) : 0), 0);
  }
  return { track, gain };
}

function cancelRouting() {
  clearTimeout(routingTimer);
  controller?.abort();
  controller = null;
}
function update() {
  cancelRouting();
  routed = null;
  $('retry').hidden = true;
  const needsRoute = points.length >= 2;
  $('routing').textContent = needsRoute ? 'Finding a trail…' : '';
  render();
  if (needsRoute) routingTimer = setTimeout(findTrail, 350);
}
async function findTrail() {
  const request = new AbortController();
  controller = request;
  const timeout = setTimeout(() => request.abort(), 30000);
  try {
    const params = new URLSearchParams({
      lonlats: points.map(([lat, lon]) => lon.toFixed(6) + ',' + lat.toFixed(6)).join('|'),
      profile: 'hiking-mountain', alternativeidx: '0', format: 'geojson'
    });
    const res = await fetch('https://brouter.de/brouter?' + params, {signal: request.signal});
    if (!res.ok) throw Error('Routing failed');
    const result = parseTrail(await res.json());
    if (controller !== request) return;
    routed = result;
    $('routing').textContent = result.gain === null ? 'Elevation data unavailable for this trail.' : '';
    render();
  } catch {
    if (controller !== request) return;
    $('routing').textContent = 'Could not route these points. Check your connection or move a point closer to a mapped trail.';
    $('retry').hidden = false;
  } finally {
    clearTimeout(timeout);
    if (controller === request) controller = null;
  }
}
$('retry').onclick = update;
const world = () => 256 * 2 ** zoom;
function project([lat, lon]) {
  const phi = Math.max(-85.0511, Math.min(85.0511, lat)) * rad;
  return [(lon + 180) / 360 * world(), (1 - Math.asinh(Math.tan(phi)) / Math.PI) / 2 * world()];
}
function unproject(x, y) {
  return [Math.atan(Math.sinh(Math.PI * (1 - 2 * Math.max(0, Math.min(world(), y)) / world()))) / rad, ((x / world() * 360 % 360 + 360) % 360) - 180];
}
function screen(p) {
  const [x,y] = project(p), [cx,cy] = project(center);
  return [map.clientWidth / 2 + x-cx - Math.round((x-cx)/world())*world(), map.clientHeight / 2 + y-cy];
}
function position(x,y) {
  const [cx,cy] = project(center);
  return unproject(cx+x-map.clientWidth/2,cy+y-map.clientHeight/2);
}
function tiles() {
  const [cx,cy] = project(center), left = cx-map.clientWidth/2, top = cy-map.clientHeight/2;
  const n = 2 ** zoom, trail = $('layer').selectedIndex === 0;
  const keep = new Set();
  for(let i=Math.floor(left/256); i<Math.ceil((left+map.clientWidth)/256); i++) {
    for(let j=Math.max(0,Math.floor(top/256)); j<Math.min(n,Math.ceil((top+map.clientHeight)/256)); j++) {
      const key = ['tile',trail,zoom,i,j].join('-');
      keep.add(key);
      let img = $(key);
      if(!img) {
        img = new Image(); img.id=key; img.alt='';
        img.onerror=()=>{if(img.isConnected) $('warning').hidden=false};
        img.src='https://'+(trail?'tile.opentopomap.org':'tile.openstreetmap.org')+'/'+zoom+'/'+((i%n+n)%n)+'/'+j+'.png';
        $('tiles').append(img);
      }
      img.style.transform='translate('+Math.round(i*256-left)+'px,'+Math.round(j*256-top)+'px)';
    }
  }
  for(const img of [...$('tiles').children]) if(!keep.has(img.id)) img.remove();
  $('credits').innerHTML='<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>'+(trail?' · SRTM · <a href="https://opentopomap.org/about">OpenTopoMap (CC BY-SA)</a>':'');
  $('coords').textContent=center.map(v=>v.toFixed(4)+'°').join('  ');
  overlay();
}
function overlay() {
  const xy=points.map(screen), path=track().map(screen).map(v=>v.join(',')).join(' ');
  $('overlay').innerHTML='<polyline points="'+path+'" fill="none" stroke="white" stroke-width="7"/><polyline points="'+path+'" fill="none" stroke="#ba4827" stroke-width="4"/>'+xy.map(([x,y],i)=>'<circle cx="'+x+'" cy="'+y+'" r="'+(i===0?7:5)+'" fill="'+(i===0?'#284e39':'#ba4827')+'" stroke="white" stroke-width="2"/>').join('');
}
function distance(a,b) {
  const h=Math.sin((a[0]-b[0])*rad/2)**2+Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin((a[1]-b[1])*rad/2)**2;
  return 12742*Math.asin(Math.sqrt(Math.min(1,h)));
}
function routeDescent(route) {
  if (route?.gain == null) return null;
  if (route.descent != null) return route.descent;
  // Ascent minus descent equals the net elevation change.
  return Math.max(0, route.gain + route.track[0][2] - route.track.at(-1)[2]);
}
function elevationLabel(value, sign) {
  if (!Number.isFinite(value)) return '—';
  const meters = Math.round(value);
  return (meters ? sign : '') + meters + ' m';
}
function render() {
  const line = track();
  $('gain').textContent = elevationLabel(routed?.gain, '+');
  $('descent').textContent = elevationLabel(routeDescent(routed), '−');
  $('reverse').disabled = line.length < 2;
  $('return').disabled = line.length < 2 || distance(line[0], line.at(-1)) < 0.00001;
  $('count').textContent=points.length;
  $('distance').innerHTML=points.length >= 2 && !line.length ? '—' : line.reduce((d,p,i)=>i?d+distance(line[i-1],p):0,0).toFixed(2)+' <em>km</em>';
  $('points').replaceChildren(...points.map(p=>{const li=document.createElement('li');li.textContent=p.map(v=>v.toFixed(5)).join(', ');return li}));
  $('undo').disabled=!history.length; $('redo').disabled=!future.length;
  $('export').disabled=line.length<2; $('save').disabled=!points.length;
  overlay();
}
function snapshot() {
  return {points: points.slice(), routed};
}
function checkpoint() {
  history.push(snapshot());
  future = [];
  $('message').textContent = '';
}
function restore(from, to) {
  to.push(snapshot());
  cancelRouting();
  ({points, routed} = from.pop());
  if (!routed) return update();
  $('routing').textContent = routed.gain == null ? 'Elevation data unavailable for this trail.' : '';
  $('retry').hidden = true;
  render();
}
function add(p){checkpoint();points.push(p);update()}
$('undo').onclick = () => restore(history, future);
$('redo').onclick = () => restore(future, history);

function transformRoute(addReturn) {
  checkpoint();
  const line = routed.track;
  const gain = routed.gain;
  const descent = routeDescent(routed);
  const reversed = line.slice().reverse();
  const waypoints = points.slice().reverse();
  if (addReturn) {
    points = points.concat(waypoints.slice(1));
    const total = gain == null ? null : gain + descent;
    routed = {track: line.concat(reversed.slice(1)), gain: total, descent: total};
  } else {
    points = waypoints;
    routed = {track: reversed, gain: descent, descent: gain};
  }
  render();
}
$('reverse').onclick = () => transformRoute(false);
$('return').onclick = () => transformRoute(true);
function mode(draw){drawing=draw;$('draw').setAttribute('aria-pressed',draw);$('pan').setAttribute('aria-pressed',!draw);map.style.cursor=draw?'crosshair':'grab'}
$('draw').onclick=()=>mode(true);$('pan').onclick=()=>mode(false);
function local(e){const r=map.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
map.onpointerdown=e=>{
  if(e.target!==map || drag || e.button!==0)return;
  const [x,y]=local(e), idx=drawing?points.findIndex(p=>{const [a,b]=screen(p);return Math.hypot(x-a,y-b)<12}):-1;
  drag={id:e.pointerId,x,y,origin:project(center),idx,moved:false};map.setPointerCapture(e.pointerId);
};
map.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  const [x,y]=local(e), dx=x-drag.x,dy=y-drag.y;
  if(!drag.moved && Math.hypot(dx,dy)<4)return;
  if(drag.idx>=0){if(!drag.moved)checkpoint();points[drag.idx]=position(x,y);update()}
  else {center=unproject(drag.origin[0]-dx,drag.origin[1]-dy);tiles()}
  drag.moved=true;
};
map.onpointerup=e=>{if(drag?.id!==e.pointerId)return;if(drawing&&!drag.moved&&drag.idx<0)add(position(...local(e)));drag=null};
map.onpointercancel=()=>{drag=null};
function scale(delta, cursor) {
  const nextZoom = Math.min(17, Math.max(2, zoom + delta));
  if (nextZoom === zoom) return;
  const anchor = cursor && position(...cursor);
  zoom = nextZoom;
  if (anchor) {
    const [x, y] = project(anchor);
    center = unproject(x + map.clientWidth / 2 - cursor[0], y + map.clientHeight / 2 - cursor[1]);
  }
  tiles();
}
$('plus').onclick=()=>scale(1);$('minus').onclick=()=>scale(-1);
map.addEventListener('wheel',e=>{e.preventDefault();scale(-Math.sign(e.deltaY), local(e))},{passive:false});
map.onkeydown=e=>{
  if(e.target!==map)return;
  const moves={ArrowLeft:[-80,0],ArrowRight:[80,0],ArrowUp:[0,-80],ArrowDown:[0,80]};
  if(moves[e.key]){const [x,y]=project(center),[dx,dy]=moves[e.key];center=unproject(x+dx,y+dy);tiles()}
  else if(e.key==='Enter'&&drawing)add(center.slice());
  else if(['+','=','-'].includes(e.key))scale(e.key==='-'?-1:1);
  else return;
  e.preventDefault();
};
$('layer').onchange=()=>{$('warning').hidden=true;tiles()};
$('locate').onclick=()=>{if(!navigator.geolocation){$('message').textContent='Location is unavailable.';return}navigator.geolocation.getCurrentPosition(p=>{center=[p.coords.latitude,p.coords.longitude];zoom=14;tiles()},()=>{$('message').textContent='Could not access your location.'})};
const title=()=>$('name').value.trim()||'Untitled trail';
const read=()=>JSON.parse(localStorage.getItem('trail-compass.routes')||'[]');
$('save').onclick=()=>{try{const routes=read();routeId??=Date.now().toString(36);localStorage.setItem('trail-compass.routes',JSON.stringify([...routes.filter(r=>r.id!==routeId),{id:routeId,name:title(),points,center,zoom,routed}]));$('message').textContent='Route saved in this browser.'}catch{$('message').textContent='Storage unavailable. Export GPX to keep your route.'}};
function load(r){
  if(points.length&&!confirm('Replace the current route in the editor?'))return;
  routeId=r?.id;points=r?.points||[];$('name').value=r?.name||'Untitled trail';history=[];future=[];
  cancelRouting();
  routed = r?.routed || null;
  if(r){center=r.center;zoom=r.zoom}tiles();
  if(routed){$('routing').textContent=routed.gain == null ? 'Elevation data unavailable for this trail.' : '';$('retry').hidden=true;render()}else update();$('message').textContent='';$('saved').close();
}
$('library').onclick=()=>{try{const routes=read();$('entries').textContent=routes.length?'':'No saved routes yet.';for(const r of routes){const b=document.createElement('button');b.textContent=r.name+' · '+r.points.length+' points';b.onclick=()=>load(r);$('entries').append(b)}$('saved').showModal()}catch{$('message').textContent='Saved routes unavailable.'}};
$('fresh').onclick=()=>load(null);$('closeDialog').onclick=()=>$('saved').close();
$('export').onclick=()=>{
  const name=title().replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const xml='<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="trail-compass" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>'+name+'</name><trkseg>\n'+track().map(([lat,lon,ele])=>'<trkpt lat="'+lat.toFixed(7)+'" lon="'+lon.toFixed(7)+'"'+(Number.isFinite(ele)?'><ele>'+ele+'</ele></trkpt>':'/>')).join('\n')+'\n</trkseg></trk></gpx>';
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([xml],{type:'application/gpx+xml'}));a.download=title()+'.gpx';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
new ResizeObserver(tiles).observe(map);tiles();update();
