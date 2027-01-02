const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {gunzipSync}=require('node:zlib');
const load=require('./load-ts.cjs');
const {serviceDay,carrierDayLabel}=load('lib/service-day.ts');
const {isJourneyRunning:runs}=load('lib/providers/pks-service.ts');
const {serviceRuns}=load('lib/journey-timetable.ts');
const {warsawTimeMs}=load('lib/transit-time.ts');
const feed=id=>JSON.parse(gunzipSync(fs.readFileSync('public/data/journeys/'+id+'.json.gz')).toString());
const calendar=require('../public/data/mpk-service-calendar.json');

test('New Year’s Eve allows normal and replacement PKS trips, but no school or l trips',()=>{
  const date='2026-12-31';
  assert.equal(serviceDay(date).label,'Sylwester');
  for(const provider of ['mpk_rzeszow','pks','marcel'])assert.match(carrierDayLabel(provider,date),/Sylwester/);
  assert.ok(runs(['D'],date)&&runs(['(D)'],date));
  for(const codes of [['S'],['+'],['l'],['D','l'],['l','(D)']])assert.equal(runs(codes,date),false);
  assert.ok(runs(['D','l'],'2026-12-30'));
  assert.ok(runs(['S'],'2027-01-04'));
  assert.equal(runs(['(D)'],'2027-01-04'),false);
  assert.ok(runs(['(D)'],'2027-01-18'));
  assert.equal(runs(['S'],'2027-01-18'),false);
  assert.ok(runs(['6ś'],'2027-01-02'));
  assert.ok(runs(['D','+'],'2027-01-03'));
});
test('fixed and movable holidays take precedence, even on Saturday',()=>{
  for(const date of ['2026-12-24','2026-12-26','2027-01-01','2027-01-06','2027-03-28','2027-03-29','2027-05-27']){
    assert.ok(serviceDay(date).holiday,date);
    assert.ok(runs(['+'],date));
    for(const code of ['6ś','D','S','(D)','E'])assert.equal(runs([code],date),false,date+code);
  }
  assert.equal(runs(['+','b'],'2027-01-01'),false);
  assert.ok(runs(['+','a'],'2027-01-01'));
  assert.equal(runs(['+','a'],'2027-03-28'),false);
  assert.equal(runs(['6ś','T'],'2027-03-27'),false);
  assert.ok(runs(['+','a'],'2026-12-26'));
});
test('planner and boards use the same holiday calendar without treating service IDs as universal',()=>{
  const pks=feed('pks'),mpk=feed('mpk');
  const {mpkServicesOnDate}=load('lib/mpk-departures.ts');
  for(const date of ['2026-12-24','2026-12-25','2026-12-26']){
    assert.equal(serviceRuns(pks,'PS',date),false);
    assert.equal(serviceRuns(pks,'SS',date),false);
    assert.ok(serviceRuns(pks,'NS',date));
    assert.deepEqual(mpkServicesOnDate(calendar,date),['4']);
    assert.equal(serviceRuns(mpk,'1',date),false);
    assert.equal(serviceRuns(mpk,'4',date),true);
  }
  assert.deepEqual(mpkServicesOnDate(calendar,'2026-12-31'),['1']);
  pks.exceptions['20261225']={PS:2,special:1};
  assert.ok(serviceRuns(pks,'special','2026-12-25'));
  assert.equal(serviceRuns(pks,'NS','2026-12-25'),false);
});
test('a calendar prefetched for tomorrow does not shadow a new MPK service at Warsaw midnight',async t=>{
  let today='2026-12-30';
  t.mock.method(global,'fetch',async()=>({ok:true,json:async()=>calendar}));
  const client=load('lib/providers/mpk-departures-client.ts',{
    '../mpk-gtfs-runtime':{},'../../public/data/mpk-stop-points.json':{stops:[]},'../transport/cache':{},
    '../transit-time':{warsawDateIso:()=>today},
    '../transport/http':{requestJson:async()=>({date_used:'20261231',service_ids:['sylwester',9]})}
  });
  assert.deepEqual(await client.mpkServiceIdsForDate('2026-12-31'),['1']);
  today='2026-12-31';
  assert.deepEqual(await client.mpkServiceIdsForDate(today),['sylwester','9']);
});
test('PKS selected date, platform and line suspension also apply to planner validation',async()=>{
  const journeys=[['D','l'],['(D)'],['S'],['+']].map((legends,i)=>({legends,stop_point_code:'1',time:'1'+i+':00'}));
  const table={items:[{line_name:'245',journeys}]};
  const api=load('lib/providers/pks-departures.ts',{'../pks-gtfs-runtime':{},'../transport/http':{requestEinfoJson:async()=>table}});
  assert.equal(api.processTimetable(table,'2027-01-01','01').length,0);
  assert.equal(api.processTimetable(table,'2027-01-06','01').length,1);
  assert.equal(api.processTimetable(table,'2026-12-31','02').length,0);
  const {checkSpecialPksJourneys}=load('lib/providers/pks-journey-check.ts',{'./pks-departures':api});
  const candidates=journeys.map(j=>({legs:[{from:{code:'01',areaId:'A'},provider:'pks',line:'245',departure:warsawTimeMs('2026-12-31',j.time)}]}));
  candidates[0].legs[0].scheduledDeparture=candidates[0].legs[0].departure;
  candidates[0].legs[0].departure+=240000;
  const result=await checkSpecialPksJourneys(candidates,new AbortController().signal);
  assert.deepEqual(result.journeys,[candidates[1]]);
  assert.equal(result.uncertain,false);
});
test('MPK switches editions without replacing the still-active December timetable',async t=>{
  const dec=feed('mpk'),jan={...dec,validFrom:'20270101',validUntil:'20271231',revision:'new'};
  t.mock.method(global,'fetch',async url=>({ok:true,arrayBuffer:async()=>Buffer.from(JSON.stringify(url.includes('.next.')?jan:dec))}));
  const runtime=load('lib/gtfs-runtime.ts',{'@capacitor/core':{},'./app-activity':{isAppVisible:()=>false}}).createGtfsRuntime({provider:'mpk'});
  assert.equal((await runtime.load('2026-12-31')).validUntil,'20261231');
  assert.equal((await runtime.load('2027-01-01')).revision,'new');
  assert.equal((await runtime.load('2026-12-31')).validUntil,'20261231');
});

test('PKS combined codes and missing departure on a dated platform board',()=>{
  const day='2026-12-31';
  for(const code of ['Dl','(D)m','S(J)(k)','6śT','Dgl'])assert.equal(runs(code,day),false,code);
  assert.ok(runs('(D)_JN',day));
  assert.equal(runs('+g','2026-12-24'),false);
  assert.equal(runs('6śh','2027-03-27'),false);
  assert.equal(runs('De','2027-07-01'),false);
  const api=load('lib/providers/pks-departures.ts',{'../pks-gtfs-runtime':{},'../transport/http':{}});
  const table={items:[{line_name:'108',journeys:['13:20','14:40'].map(time=>({time,stop_point_code:'5',legends:'D'}))}]};
  const {accepts}=api.pksDayFilter(table,day,'5','1937',new Set());
  assert.ok(accepts('108',warsawTimeMs(day,'14:30')));
  assert.ok(accepts('108',warsawTimeMs(day,'14:40')));
  assert.ok(accepts('109',warsawTimeMs(day,'14:30')));
});

test('108 keeps the PW Jawornik replacement when only the school variant is returned',()=>{
  const day='2026-12-31';
  const feed={exceptions:{20261231:{PW:1}},trips:[['5893','108','PW']]};
  const api=load('lib/providers/pks-departures.ts',{'../pks-gtfs-runtime':{peekPksGtfs:()=>feed},'../transport/http':{}});
  const table={items:[{line_name:'108',journeys:[{time:'14:30',stop_point_code:'5',legends:'S(J)(k)'},{time:'11:05',stop_point_code:'5',legends:'Dl'}]}]};
  const {accepts}=api.pksDayFilter(table,day,'5','1937',new Set());
  assert.ok(accepts('108',warsawTimeMs(day,'14:30'),'5893'));
  assert.equal(accepts('108',warsawTimeMs(day,'14:30'),'5853'),false);
  assert.equal(accepts('108',warsawTimeMs(day,'11:05'),'5893'),false);
});
