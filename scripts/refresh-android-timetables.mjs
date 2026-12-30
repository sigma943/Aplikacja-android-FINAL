import fs from 'node:fs/promises';
import {gzipSync,gunzipSync} from 'node:zlib';
import {readTimetable} from './gtfs-timetable.mjs';

const dataset = 'https://otwartedane.erzeszow.pl/v1/datasets/slug_full_view/?slug=rozklady-jazdy-gtfs';
async function mpkSources() {
  const response = await fetch(dataset, {signal:AbortSignal.timeout(12000)});
  if (!response.ok) throw Error('ZTM HTTP ' + response.status);
  const {resources} = await response.json();
  return [...new Set(resources.filter(item => item.extension?.toUpperCase() === 'ZIP' &&
    item.file?.startsWith('https://otwartedane.erzeszow.pl/')).map(item => item.file))].slice(0,2);
}

// Keep checked-in fixtures unchanged. Package overlapping editions separately:
// the same service_id may mean something different in the next GTFS release.
export async function refreshAndroidTimetables(dir) {
  const now = new Date();
  const today = new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Warsaw'}).format(now).replaceAll('-','');
  const index = JSON.parse(await fs.readFile(dir+'/journeys/index.json','utf8'));
  for (const provider of ['mpk','pks']) {
    const meta = index.feeds[provider];
    try {
      const sources = provider === 'mpk' ? await mpkSources() : [meta.source];
      const updates = [];
      for (const source of sources) {
        try {
          const update = await readTimetable(provider,source,now.toISOString());
          if (update.data.validUntil >= today && update.data.trips.length >= meta.trips / 2) updates.push(update);
        } catch (error) {
          console.warn(provider, 'GTFS:', error.message);
        }
      }
      if (!updates.length) throw Error('brak nowszych danych');
      const path = dir+'/journeys/'+provider+'.json.gz';
      const feed = JSON.parse(gunzipSync(await fs.readFile(path)).toString());
      feed.updates = updates.map(update=>update.data);
      if (provider === 'mpk') {
        const file = dir+'/mpk-service-calendar.json';
        const calendar = JSON.parse(await fs.readFile(file,'utf8'));
        calendar.updates = updates.map(update=>update.calendar);
        await fs.writeFile(file,JSON.stringify(calendar));
      }
      await fs.writeFile(path,gzipSync(JSON.stringify(feed)));
      meta.updates = feed.updates.map(({source,validFrom,validUntil})=>({source,validFrom,validUntil}));
      console.log(provider,'GTFS',meta.updates);
    } catch (error) {
      console.warn(provider, error.message, 'Zachowano rozkład do',meta.validUntil);
    }
  }
  await fs.writeFile(dir+'/journeys/index.json',JSON.stringify(index,null,2));
}
