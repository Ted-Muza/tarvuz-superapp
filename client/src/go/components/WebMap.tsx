import { ComponentType, memo, useEffect, useMemo, useRef } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import { WebView } from 'react-native-webview';

// react-native-webview's class typings do not line up with the React 19 types yet
const Web = WebView as unknown as ComponentType<any>;

/** Our own map of Uzbekistan (uzbekistan.pmtiles, Protomaps vector tiles) kept in Cloudflare R2 and served by the tarvuz-maps Worker. */
export const OUR_MAP_URL = 'https://tarvuz-maps.tedmuza013.workers.dev/uzbekistan.pmtiles';

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  /** 'pin' (the delivery point), 'shop' (the restaurant), 'courier' (a moving dot), 'me' */
  kind?: 'pin' | 'shop' | 'courier' | 'me';
  /** the courier's photo or an emoji inside the marker */
  label?: string;
  /** a pin that can be dragged to correct the point */
  draggable?: boolean;
}

export interface MapState {
  markers: MapMarker[];
  /** a line through these points (the courier's way) */
  route?: [number, number][];
  /** where the map opens when there are no markers */
  center?: [number, number];
  zoom?: number;
  /** zoom so that every marker is visible (re-done only when the set of markers changes) */
  fit?: boolean;
  /** change this number to bring the map to the first marker (a point chosen from a search or "my location") */
  focus?: number;
  /** navigator: keep the marker 'me' in view as it moves, and draw the route as a solid line */
  follow?: boolean;
}

/**
 * The maps of the app: one small Leaflet page (our own Uzbekistan map from Cloudflare, OpenStreetMap tiles if it cannot load) inside a WebView,
 * created once per screen and then only told what changed — a new courier position moves one marker, nothing is reloaded.
 * The page is kept on the phone (no download of a map page), only the tiles come from the network and are cached.
 */
function WebMap({
  state,
  onPick,
  style,
  interactive = true,
}: {
  state: MapState;
  /** tap on the map / end of dragging a pin */
  onPick?: (lat: number, lng: number) => void;
  style?: StyleProp<ViewStyle>;
  interactive?: boolean;
}) {
  const ref = useRef<{ injectJavaScript: (js: string) => void } | null>(null);
  const ready = useRef(false);
  const last = useRef<string>('');
  const html = useMemo(() => buildHtml(state, !!onPick, interactive), []); // eslint-disable-line react-hooks/exhaustive-deps
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  const json = JSON.stringify(state);
  useEffect(() => {
    if (!ready.current || json === last.current) return;
    last.current = json;
    ref.current?.injectJavaScript(`window.applyState && window.applyState(${json}); true;`);
  }, [json]);

  return (
    <View style={[{ overflow: 'hidden', borderRadius: 14, backgroundColor: '#e8ece7' }, style]}>
      <Web
        ref={ref}
        originWhitelist={['*']}
        source={{ html, baseUrl: 'https://app.tarvuzgo.uz' }}
        javaScriptEnabled
        domStorageEnabled
        cacheEnabled
        cacheMode="LOAD_CACHE_ELSE_NETWORK"
        nestedScrollEnabled
        androidLayerType="hardware"
        setSupportMultipleWindows={false}
        overScrollMode="never"
        style={{ flex: 1, backgroundColor: 'transparent' }}
        onMessage={(e: { nativeEvent: { data: string } }) => {
          try {
            const m = JSON.parse(e.nativeEvent.data);
            if (m.type === 'ready') {
              ready.current = true;
              last.current = json;
              ref.current?.injectJavaScript(`window.applyState && window.applyState(${JSON.stringify(state)}); true;`);
            } else if (m.type === 'pick' && Number.isFinite(m.lat) && Number.isFinite(m.lng)) onPickRef.current?.(m.lat, m.lng);
          } catch {
            /* not ours */
          }
        }}
      />
    </View>
  );
}

export default memo(WebMap);

function buildHtml(state: MapState, pickable: boolean, interactive: boolean) {
  const center = state.center ?? [41.311, 69.2797];
  return `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<style>html,body,#map{margin:0;height:100%;width:100%;background:#e8ece7}
.leaflet-control-attribution{font-size:9px}
.tz-pin{width:44px;height:44px;display:block;object-fit:contain;filter:drop-shadow(0 2px 3px rgba(0,0,0,.4))}
.tz-shop,.tz-me{width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:15px;box-shadow:0 3px 10px rgba(0,0,0,.25);border:2px solid #fff}
.tz-shop{background:#0a4f3c}.tz-me{background:#1fa94c}
.tz-courier{width:38px;height:38px;border-radius:50%;background:#e8194b;border:3px solid #fff;box-shadow:0 0 0 6px rgba(232,25,75,.22),0 4px 12px rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center;font-size:18px;overflow:hidden}
.tz-courier img{width:100%;height:100%;object-fit:cover}</style></head>
<body><div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script src="https://unpkg.com/protomaps-leaflet@5.1.0/dist/protomaps-leaflet.js"></script>
<script>
var post=function(m){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify(m));};
var map=L.map('map',{zoomControl:false,attributionControl:true,dragging:${interactive},touchZoom:${interactive},doubleClickZoom:${interactive},scrollWheelZoom:false,tap:true}).setView(${JSON.stringify(center)},${state.zoom ?? 13});
var osm=function(){L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap',updateWhenIdle:true,keepBuffer:4}).addTo(map);};
if(window.protomapsL){try{protomapsL.leafletLayer({url:'${OUR_MAP_URL}',flavor:'light',lang:'uz',maxDataZoom:14}).addTo(map);}catch(e){osm();}}else{osm();}
var PIN='<img class="tz-pin" src="https://app.tarvuzgo.uz/brand/tarvuz-icon.png" alt="">';
function icon(m){
  if(!m.kind||m.kind==='pin')return L.divIcon({className:'',html:PIN,iconSize:[44,44],iconAnchor:[22,42]});
  if(m.kind==='courier'){var inner=m.label&&/^https?:/.test(m.label)?'<img src="'+m.label+'">':(m.label||'🛵');return L.divIcon({className:'',html:'<div class="tz-courier">'+inner+'</div>',iconSize:[38,38],iconAnchor:[19,19]});}
  return L.divIcon({className:'',html:'<div class="tz-'+m.kind+'">'+(m.label||(m.kind==='shop'?'🍽':''))+'</div>',iconSize:[30,30],iconAnchor:[15,15]});
}
var markers={},line=null,fitKey='',lastFocus=null;
window.applyState=function(s){
  var seen={};
  (s.markers||[]).forEach(function(m){
    seen[m.id]=1;var k=markers[m.id];
    if(!k){k=L.marker([m.lat,m.lng],{icon:icon(m),draggable:!!m.draggable,zIndexOffset:m.kind==='courier'?1000:0}).addTo(map);k._kind=m.kind+'|'+(m.label||'');
      if(m.draggable)k.on('dragend',function(){var p=k.getLatLng();post({type:'pick',lat:p.lat,lng:p.lng});});
      markers[m.id]=k;}
    else{k.setLatLng([m.lat,m.lng]);if(k._kind!==m.kind+'|'+(m.label||'')){k.setIcon(icon(m));k._kind=m.kind+'|'+(m.label||'');}}
  });
  Object.keys(markers).forEach(function(id){if(!seen[id]){map.removeLayer(markers[id]);delete markers[id];}});
  if(line){map.removeLayer(line);line=null;}
  if(s.route&&s.route.length>1)line=L.polyline(s.route,s.follow?{color:'#0F4D2E',weight:6,opacity:.85}:{color:'#0a4f3c',weight:4,opacity:.7,dashArray:'6 8'}).addTo(map);
  var pts=(s.markers||[]).map(function(m){return [m.lat,m.lng];});
  var key=(s.markers||[]).map(function(m){return m.id;}).join(',');
  if(s.fit&&pts.length>1&&key!==fitKey){fitKey=key;map.fitBounds(pts,{padding:[40,40],maxZoom:16});}
  else if(pts.length===1&&key!==fitKey){fitKey=key;map.setView(pts[0],Math.max(map.getZoom(),16));}
  else if(!pts.length&&s.center){map.setView(s.center,s.zoom||map.getZoom());}
  if(s.follow&&markers.me){var mp=markers.me.getLatLng();if(!map.getBounds().pad(-0.25).contains(mp))map.panTo(mp);}
  if(s.focus!=null&&s.focus!==lastFocus){var first=lastFocus!==null;lastFocus=s.focus;if(first&&pts[0])map.setView(pts[0],17);}
};
window.flyTo=function(lat,lng,z){map.setView([lat,lng],z||17);};
${pickable ? "map.on('click',function(e){post({type:'pick',lat:e.latlng.lat,lng:e.latlng.lng});});" : ''}
post({type:'ready'});
</script></body></html>`;
}
