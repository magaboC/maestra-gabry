const json=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store'}});
async function validSecret(a,b){
 if(!a||!b)return false;
 const enc=new TextEncoder();
 const [x,y]=await Promise.all([a,b].map(v=>crypto.subtle.digest('SHA-256',enc.encode(v))));
 const u=new Uint8Array(x),v=new Uint8Array(y);let diff=0;
 for(let i=0;i<u.length;i++)diff|=u[i]^v[i];return diff===0;
}
export default {async fetch(request,env){
 const url=new URL(request.url);
 if(url.pathname!=='/api/visite')return env.ASSETS?env.ASSETS.fetch(request):new Response('Not found',{status:404});
 try{
 const db=env.DB;
 if(request.method==='POST'){
 const origin=request.headers.get('origin');
 if(origin&&origin!==url.origin)return json({error:'Origine non consentita'},403);
 const body=await request.json().catch(()=>null);
 if(!body||body.action!=='pageview')return json({error:'Richiesta non valida'},400);
 const p=body.page;
 const page=typeof p==='string'&&p.startsWith('/')&&p.length<150&&!p.includes('..')?p.split('?')[0]:'/';
 const date=new Date().toISOString().slice(0,10);
 await db.batch([
 db.prepare('INSERT INTO daily(date,visits,pageviews) VALUES(?,?,1) ON CONFLICT(date) DO UPDATE SET visits=visits+excluded.visits,pageviews=pageviews+1').bind(date,body.visit===true?1:0),
 db.prepare('INSERT INTO pages(page,views) VALUES(?,1) ON CONFLICT(page) DO UPDATE SET views=views+1').bind(page)
 ]);
 return json({ok:true});
 }
 if(request.method==='GET'){
 const priv=url.searchParams.get('private')==='1';
 if(priv&&!await validSecret(request.headers.get('x-stats-password'),env.STATS_PASSWORD))return json({error:'Password errata o non configurata'},401);
 const queries=[db.prepare('SELECT COALESCE(SUM(visits),0)+(SELECT COALESCE(SUM(visits),0) FROM migration_baseline) AS visits, COALESCE(SUM(pageviews),0)+(SELECT COALESCE(SUM(pageviews),0) FROM migration_baseline) AS pageviews FROM daily')];
 if(priv)queries.push(db.prepare('SELECT date,visits,pageviews FROM daily ORDER BY date DESC'),db.prepare('SELECT page,views FROM pages ORDER BY views DESC'));
 const [totals,days,pages]=await db.batch(queries);const total=totals.results[0];
 return json(priv?{...total,days:days.results,pages:pages.results}:{visits:total.visits});
 }
 return json({error:'Metodo non consentito'},405);
 }catch(e){return json({error:'Statistiche temporaneamente non disponibili'},503);}
}};
