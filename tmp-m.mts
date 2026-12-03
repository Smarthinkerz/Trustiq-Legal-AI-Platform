import { PGlite } from '@electric-sql/pglite'
import { migrate } from './src/db/migrations.ts'
const l = new PGlite(); await l.waitReady
const db:any = { query: async (s:string,p:any[]=[])=> (await l.query(s,p)).rows, tx: async (fn:any)=> l.transaction(async (t)=> fn({ query: async (s:string,p:any[]=[])=> (await t.query(s,p)).rows })) }
await migrate(db)
let t=Date.now(); const blob = await l.dumpDataDir('none'); console.log('dump ms', Date.now()-t, 'bytes', blob.size)
for (let i=0;i<3;i++){ t=Date.now(); const c = new PGlite({ loadDataDir: blob }); await c.waitReady; const r = await c.query('SELECT count(*) FROM schema_migrations'); console.log('load ms', Date.now()-t, r.rows) }
