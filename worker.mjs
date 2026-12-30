const encodedPdfs = new Map([
 ['/Schede_Detective_E_ed_E.pdf','/schede-detective-pdf.txt'],
 ['/Lo_storico_e_la_linea_del_tempo_classe_terza.pdf','/schede-storico-pdf.txt'],
 ['/Esempi_attivita_Natale_con_IA.pdf','/esempi-natale-pdf.txt'],
 ['/Schede_paesaggi_Alpi_Appennini_classe_quarta.pdf','/schede-geografia-pdf.txt'],
 ['/Lezione_bambini_di_Gaza_educazione_civica.pdf','/lezione-gaza-pdf.txt'],
 ['/Schede_Europa_e_continenti_classe_quinta.pdf','/schede-europa-continenti-pdf.txt'],
 ['/Come_si_studia_una_regione_classe_quinta.pdf','/scheda-regione-pdf.txt'],
 ['/Schede_Pronomi_personali_classi_quarta_quinta.pdf','/schede-pronomi-personali-pdf.txt'],
])
const pdfCache={}
async function encodedPdf(url,env,dataPath,filename,attachment=false){
 if(!pdfCache[dataPath]){
  const r=await env.ASSETS.fetch(new URL(dataPath,url))
  if(!r.ok)throw Error()
  const bin=atob((await r.text()).trim());const bytes=new Uint8Array(bin.length)
  for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i)
  pdfCache[dataPath]=bytes
 }
 return new Response(pdfCache[dataPath],{headers:{'Content-Type':'application/pdf','Content-Disposition':(attachment?'attachment':'inline')+'; filename="'+filename+'"','Cache-Control':'public, max-age=86400'}})
}
const downloadPrefix = '/scarica-pdf/'
const downloadablePdf = /^\/(?:schede\/|giochi\/atlante-schede\/)?[\w-]+\.pdf$/

async function servePdf(request, env, url){
 const attachment = url.pathname.startsWith(downloadPrefix)
 const path = attachment ? url.pathname.slice(downloadPrefix.length - 1) : url.pathname
 if(!downloadablePdf.test(path))return new Response('PDF non trovato',{status:404})
 const filename = path.split('/').pop()
 if(request.method!=='GET' && request.method!=='HEAD'){
  return new Response('Metodo non consentito',{status:405,headers:{Allow:'GET, HEAD'}})
 }
 try{
  const source = encodedPdfs.get(path)
  if(source){
   const response = await encodedPdf(url,env,source,filename,attachment)
   return request.method==='HEAD' ? new Response(null,{headers:response.headers}) : response
  }
  const assetUrl = new URL(path,url)
  const response = await env.ASSETS.fetch(new Request(assetUrl,request))
  if(!response.ok)return response
  if(!response.headers.get('Content-Type')?.startsWith('application/pdf')){
   return new Response('PDF non trovato',{status:404})
  }
  const headers = new Headers(response.headers)
  headers.set('Content-Disposition','attachment; filename="'+filename+'"')
  return new Response(response.body,{status:response.status,headers})
 }catch{
  return new Response('PDF temporaneamente non disponibile',{status:503})
 }
}
async function encodedAudio(url,env,parts){
 const key=parts.join(',')
 if(!pdfCache[key]){
  let txt=''
  for(const part of parts){const r=await env.ASSETS.fetch(new URL(part,url));if(!r.ok)throw Error();txt+=(await r.text()).trim()}
  const bin=atob(txt);const bytes=new Uint8Array(bin.length)
  for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i)
  pdfCache[key]=bytes
 }
 return new Response(pdfCache[key],{headers:{'Content-Type':'audio/mpeg','Cache-Control':'public, max-age=86400'}})
}
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
async function authorized(request,env){
 const secret=env.STATS_PASSWORD,password=request.headers.get('x-stats-password')
 if(!secret||!password)return false
 const digest=s=>crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))
 return crypto.subtle.timingSafeEqual(await digest(secret),await digest(password))
}
export default {async fetch(request,env){
 const url=new URL(request.url)
 if(url.pathname.startsWith(downloadPrefix)||encodedPdfs.has(url.pathname))return servePdf(request,env,url)
 if(url.pathname==='/podcast/natale-in-classe-con-l-ia.mp3')return encodedAudio(url,env,['/podcast-natale-audio-1.txt','/podcast-natale-audio-2.txt','/podcast-natale-audio-3.txt'])
 if(url.pathname!='/api/visite')return env.ASSETS.fetch(request)
 try{
  const db=env.DB
  const total=db.prepare('SELECT netlify_visits+cloudflare_visits AS visits FROM visit_total WHERE id=1')
  if(request.method==='POST'){
   if(request.headers.get('origin')!==url.origin)return json({error:'Origine non consentita'},403)
   const body=await request.json().catch(()=>null)
   if(body?.action!=='pageview'||typeof body.page!=='string'||!body.page.startsWith('/')||body.page.length>150||body.page.includes('..'))return json({error:'Richiesta non valida'},400)
   const path=body.page.split(/[?#]/)[0]
   const visit=body.visit===true?1:0
   const statements=[
    db.prepare(`INSERT INTO visit_counts(day,page,visits,views)
     SELECT date('now'),?,?,1 FROM visit_total WHERE id=1
     ON CONFLICT(day,page) DO UPDATE SET visits=visits+excluded.visits,views=views+1`).bind(path,visit)
   ]
   if(visit)statements.push(db.prepare('UPDATE visit_total SET cloudflare_visits=cloudflare_visits+1 WHERE id=1'))
   const [pageview]=await db.batch(statements)
   if(pageview.meta.changes!==1)throw Error('Totale visite da inizializzare')
   return json({ok:true})
  }
  if(request.method!=='GET')return json({error:'Metodo non consentito'},405)
  const priv=url.searchParams.get('private')==='1'
  if(!priv){
   const row=await total.first()
   if(!row)throw Error('Totale visite da inizializzare')
   return json({visits:row.visits})
  }
  if(!await authorized(request,env))return json({error:'Password errata o non configurata'},401)
  const [counter,counts,days,pages]=await db.batch([
   total,
   db.prepare('SELECT coalesce(sum(visits),0) AS visits,coalesce(sum(views),0) AS views FROM visit_counts'),
   db.prepare('SELECT day AS date,sum(visits) AS visits,sum(views) AS pageviews FROM visit_counts GROUP BY day ORDER BY day DESC'),
   db.prepare('SELECT page,sum(views) AS views FROM visit_counts GROUP BY page ORDER BY views DESC')
  ])
  const totalRow=counter.results[0]
  if(!totalRow)throw Error('Totale visite da inizializzare')
  const row=counts.results[0]
  return json({visits:totalRow.visits,localVisits:row.visits,pageviews:row.views,days:days.results,pages:pages.results})
 }catch{return json({error:'Statistiche temporaneamente non disponibili'},503)}
}}
