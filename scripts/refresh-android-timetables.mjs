import fs from 'node:fs/promises';
import loadTs from '../test/load-ts.cjs';

// Run the app's own ZIP limits, stop validation and trip parser at packaging time.
const {parsePksGtfs,PKS_GTFS_URL} = loadTs('lib/pks-gtfs.ts');
const dataset = 'https://otwartedane.erzeszow.pl/v1/datasets/slug_full_view/?slug=rozklady-jazdy-gtfs';
async function mpkSources() {
  const response = await fetch(dataset, {signal:AbortSignal.timeout(12000)});
  if (!response.ok) throw Error('ZTM HTTP ' + response.status);
  const {resources} = await response.json();
  return [...new Set(resources.filter(item => item.extension?.toUpperCase() === 'ZIP' &&
    item.file?.startsWith('https://otwartedane.erzeszow.pl/')).map(item => item.file))].slice(0,2);
}

export async function refreshAndroidTimetables(dir) {
  const today = new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Warsaw'}).format(new Date()).replaceAll('-','');
  for (const provider of ['mpk','pks']) {
    const file = dir+'/'+provider;
    const bundled = JSON.parse(await fs.readFile(file+'.json','utf8'));
    const installed = new Set();
    try {
      const sources = provider === 'mpk' ? await mpkSources() : [PKS_GTFS_URL,'https://www.mpkrzeszow.pl/gtfs-pks/latest.zip'];
      for (const source of sources) {
        try {
          const response = await fetch(source,{signal:AbortSignal.timeout(25000)});
          if (!response.ok) throw Error('GTFS HTTP '+response.status);
          const feed = parsePksGtfs(new Uint8Array(await response.arrayBuffer()),provider,source);
          if (feed.validUntil < today || feed.trips.length < bundled.trips.length*.7) continue;
          const suffix = feed.validFrom > today ? '.next.json' : '.json';
          if (installed.has(suffix)) continue;
          await fs.writeFile(file+suffix+'.tmp',JSON.stringify(feed));
          await fs.rename(file+suffix+'.tmp',file+suffix);
          installed.add(suffix);
          console.log(provider,'GTFS',feed.validFrom,feed.validUntil,feed.trips.length,source);
          if (provider === 'pks' && suffix === '.json') break;
        } catch (error) { console.warn(provider,'GTFS',error.message); }
      }
    } catch (error) { console.warn(provider,'GTFS',error.message); }
    if (!installed.has('.json')) console.warn(provider,'Zachowano rozkład do',bundled.validUntil);
  }
}
