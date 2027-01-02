const {test} = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-ts.cjs');
const {marcelCourseRuns:runs} = load('lib/providers/marcel-service.ts');
const eve = '2026-12-31', jan = '2027-01-01';
const trip = (nazTr,godz,date=eve) => runs({idKu:1,nazTr,godz},date,[]);

test('Marcel uses origin time and actual direction even at a later stop',()=>{
  const points = [{nazMi:'Rzeszów',godz:'5:35:00'},{nazMi:'Domaradz',godz:'06:15'},{nazMi:'Sanok'}];
  assert.ok(runs({idKu:1,godz:'06:15',nazTr:'Sanok - Rzeszów'},eve,points));
  assert.equal(trip('Sanok → Rzeszów','05:35'),false);
  assert.ok(trip('Sanok → Rzeszów','05:10'));
  assert.equal(trip('Rzeszów - Sanok','21:15'),false);
  assert.ok(trip('Rzeszów - Sanok','21:15','2026-12-30'));
  assert.ok(trip('Rzeszów - Sanok','21:15','2027-12-31'));
});
test('Marcel holiday notices cover both directions and do not infer missing dates',()=>{
  for (const city of ['JASŁO','Krosno','Mielec','Sanok','Stalowa Wola','Tarnobrzeg']) {
    for (const route of ['Rzeszów - '+city,city+' - Rzeszów']) {
      assert.equal(trip(route,'12:00','2026-12-25'),false);
      assert.ok(trip(route,'08:00','2026-12-27'));
      for (const time of ['12:00','14:00','17:00','19:00']) assert.ok(trip(route,time,jan));
      assert.equal(trip(route,'18:00',jan),false);
    }
  }
  assert.ok(trip('Rzeszów - Jasło','05:35'));
  assert.ok(trip('Krosno - Rzeszów','05:20'));
  assert.ok(trip('Mielec - Rzeszów','08:40'));
  assert.ok(trip('Stalowa Wola - Rzeszów','12:20'));
  assert.ok(trip('Rzeszów - Tarnobrzeg','15:45'));
  assert.ok(trip('Rzeszów - Inne','09:00'));
  assert.ok(trip('Inne - Rzeszów - Sanok','19:45'));
  assert.ok(trip('Sanok - Rzeszów',undefined));
});
test('Marcel full closures and suspended through route',()=>{
  for (const city of ['Lublin','Polańczyk','Rymanów-Zdrój']) {
    assert.equal(trip('Rzeszów - '+city,undefined),false);
    assert.equal(trip(city+' - Rzeszów','12:00',jan),false);
  }
  assert.equal(trip('Lublin - Rzeszów - Rymanów Zdrój','06:45','2027-01-06'),false);
  assert.ok(trip('Lublin - Rzeszów','06:45','2027-01-06'));
  assert.ok(trip('Polańczyk - Rzeszów','13:24','2026-12-29'));
  assert.equal(trip('Polańczyk - Rzeszów','13:24','2026-12-27'),false);
});
test('Marcel only keeps the requested Warsaw day, including cache hits, and separates stop lists by date',async()=>{
  const {createMarcelTimetableApi} = load('lib/providers/marcel-timetable.ts',{
    '../timetable-cache':{readTimetableCache:async()=>null,writeTimetableCache:()=>{}},
    '../stop-timetable-store':{limitTimetableRequest:fn=>fn()}
  });
  let calls=0;
  const api=createMarcelTimetableApi(async url=>{
    calls++;
    if (url.includes('/kurs/')) return [{nazMi:'Sanok'}];
    return [{idKu:1,data:'31.12.2026',status:'wyprzedany'},{idKu:2,data:'2026-12-31T23:30:00Z'},
      {idKu:3,statusKursu:'ODWOŁANY'},{idKu:4,anulowany:true},{idKu:5,data:'20261231'}];
  },'test');
  for(const date of [eve,eve,jan]) {
    const courses=await api.fetchMarcelCoursesClient(1,date);
    assert.deepEqual(courses.map(c=>c.idKu),date===eve?[1,5]:[2]);
    await api.fetchMarcelPublicCourseStopsClient(1,date);
  }
  assert.equal(calls,4);
});
