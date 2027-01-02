const {test}=require('node:test');
const assert=require('node:assert/strict');
const load=require('./load-ts.cjs');
const {visibleFleet}=load('lib/vehicle-visibility.ts');
const {firstPksFleet,pksRows,pksLineName,pksTechnical}=load('lib/pks-live-feed.ts');
const now=Date.parse('2027-01-02T10:00:00Z');
const pos={lat:'50,04',long:'22,00',position_date:'2027-01-02 11:00:00'};
const bus={vehicle_id:1,position:pos,journey:{line:{line_name:'108'},service:null}};
const yard={vehicle_id:2,position:pos,line_name:'---'};

test('a stale, broken or unassigned first feed cannot hide a valid PKS line',async()=>{
  const stale={...bus,position:{...pos,position_date:'2027-01-02 10:52:00'}};
  const rows=pksRows({items:[null,stale,{position:{lat:0,long:0}},yard]},now);
  assert.deepEqual(rows,[yard]);
  const active=pksRows({vehicles:[bus]},now);
  assert.deepEqual(active,[bus]);
  assert.deepEqual(await firstPksFleet([Promise.resolve(rows),Promise.resolve(active)]),[bus]);
  assert.deepEqual(await firstPksFleet([Promise.reject(new Error('offline')),Promise.resolve(rows)]),[yard]);
  const controller=new AbortController();
  controller.abort();
  await assert.rejects(firstPksFleet([Promise.resolve(active)],controller.signal),{name:'AbortError'});
});

test('accept feed variations without mistaking a placeholder for a line',()=>{
  assert.equal(pksLineName({journey:{line:{name:'?'}},line:{line_name:109}}),'109');
  assert.equal(pksLineName({line:{}}),'');
  assert.equal(pksTechnical({journey:{route:{is_technical:'0'}}}),false);
  assert.equal(pksTechnical({journey:{route:{is_technical:'true'}}}),true);
  assert.equal(pksRows([{lat:50,lng:22,timestamp:now/1000}],now).length,1);
});

test('switch removes unassigned buses immediately even after a cached result',()=>{
  const rows=[{routeShortName:'108',status:'break'},{provider:'pkp_intercity'},
    {provider:'pks',routeShortName:'?'},{provider:'mpk_rzeszow',routeShortName:'---'},
    {routeShortName:'108',status:'inactive'},{routeShortName:'108',status:'technical'},
    {routeShortName:'109',isHistorical:true},{routeShortName:'11',status:'cached'}];
  assert.equal(visibleFleet(rows,true),rows);
  assert.deepEqual(visibleFleet(rows,false),rows.slice(0,2));
  assert.deepEqual(visibleFleet(rows.slice(2),false),[]);
  assert.equal(visibleFleet(rows,true).length,8);
});

test('PKS client keeps valid buses when service is null and tries eInfo after stale data',async()=>{
  const position={...pos,position_date:new Date().toISOString()};
  const fresh=[null,{...bus,position,next_stop_points:[null]}, {...yard,position}];
  let useBackup=false, backupCalls=0;
  const {fetchVehiclesClient}=load('lib/pks-client.ts',{
    './transport/http':{isNative:()=>true,
      requestJson:async url=>url.includes('get_vehicles')&&!useBackup?fresh:{items:[{...bus,position:{...pos,position_date:'2000-01-01 10:00:00'}}]},
      requestEinfoJson:async()=>{backupCalls++;return {items:fresh}}},
    './app-activity':{foregroundRequest:async()=>[]},
    './transport-runtime':{getTransportRuntime:()=>null},'./map/route-cache':{},'./providers/mpk-vehicles':{},
    './providers/pks-stops':{},'./transport/cache':{},'./providers/marcel-client':{},'./transport-diagnostics':{},
    './route-geometry-key':{},'./mpk-vehicle-feed':{},'./bundled-road-network':{},'./official-bus-routes':{},
    './transport/road-routing':{},'./providers/pkp-client':{},'./providers/pks-departures':{},
    './providers/mpk-departures-client':{},'./transport/legacy-shapes':{}
  });
  const all=await fetchVehiclesClient(true);
  assert.deepEqual(all.map(v=>v.status),['active','inactive']);
  assert.equal(backupCalls,0);
  useBackup=true;
  const active=await fetchVehiclesClient(false);
  assert.equal(backupCalls,1);
  assert.deepEqual(active.map(v=>v.routeShortName),['108']);
});
