import fs from 'node:fs/promises';
import {gzipSync,strToU8} from 'fflate';
import {readTimetable} from './gtfs-timetable.mjs';

const output='public/data/journeys';await fs.mkdir(output,{recursive:true});
const index={version:1,updatedAt:new Date().toISOString(),feeds:{}};
for(const [provider,asset] of [['pks','pks'],['mpk','mpk_rzeszow']]){
 const {source}=JSON.parse(await fs.readFile(`public/data/bus-routes/${asset}.json`,'utf8'));
 const {data}=await readTimetable(provider,source,index.updatedAt);
 const {trips,stops,patterns}=data;
 const bytes=gzipSync(strToU8(JSON.stringify(data)),{level:9});await fs.writeFile(`${output}/${provider}.json.gz`,bytes);
 index.feeds[provider]={source,validFrom:data.validFrom,validUntil:data.validUntil,trips:trips.length,stops:Object.keys(stops).length};
 console.log(provider,trips.length,'complete trips,',patterns.length,'patterns,',bytes.length,'bytes');
}
await fs.writeFile(`${output}/index.json`,JSON.stringify(index,null,2)+'\n');
