const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
// Contatore storico autorevole: le visite pubbliche (lettura e registrazione)
// sono inoltrate qui, cosi' homepage e monitoraggio mostrano lo stesso totale.
// Le statistiche private restano sul database locale come prima.
const UPSTREAM='https://maestragabry.netlify.app/api/visite'
async function proxy(method,body){
 const r=await fetch(UPSTREAM,{method,headers:{'content-type':'application/json','origin':'https://maestragabry.netlify.app'},body:body?JSON.stringify(body):undefined,cache:'no-store'})
 const d=await r.json().catch(()=>null)
 if(!d)throw Error()
 return json(d,r.status)
}
async function authorized(request,env){
 const secret=env.STATS_PASSWORD,password=request.headers.get('x-stats-password')
 if(!secret||!password)return false
 const digest=s=>crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))
 return crypto.subtle.timingSafeEqual(await digest(secret),await digest(password))
}
export default {async fetch(request,env){
 const url=new URL(request.url)
 if(url.pathname!='/api/visite')return env.ASSETS.fetch(request)
 try{
 const db=env.DB
 if(request.method==='POST'){
  if(request.headers.get('origin')!==url.origin)return json({error:'Origine non consentita'},403)
  const b=await request.json().catch(()=>null)
  if(b?.action!=='pageview'||typeof b.page!=='string'||!b.page.startsWith('/')||b.page.length>150||b.page.includes('..'))return json({error:'Richiesta non valida'},400)
  const path=b.page.split(/[?#]/)[0]
  return proxy('POST',{action:'pageview',page:path,visit:b.visit===true})
 }
 if(request.method!=='GET')return json({error:'Metodo non consentito'},405)
 const priv=url.searchParams.get('private')==='1'
 if(!priv)return proxy('GET')
 if(!await authorized(request,env))return json({error:'Password errata o non configurata'},401)
 const baseline=Number(env.NETLIFY_VISITS)
 if(!Number.isSafeInteger(baseline)||baseline<0)throw Error()
 const total=db.prepare('SELECT coalesce(sum(visits),0) AS visits,coalesce(sum(views),0) AS views FROM visit_counts')
 const [counts,days,pages]=await db.batch([total,
 db.prepare('SELECT day AS date,sum(visits) AS visits,sum(views) AS pageviews FROM visit_counts GROUP BY day ORDER BY day DESC'),
 db.prepare('SELECT page,sum(views) AS views FROM visit_counts GROUP BY page ORDER BY views DESC')])
 const row=counts.results[0]
 return json({visits:baseline+row.visits,netlifyVisits:baseline,pageviews:row.views,days:days.results,pages:pages.results})
 }catch{return json({error:'Statistiche temporaneamente non disponibili'},503)}
}}
