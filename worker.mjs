const pdfCache={}
async function encodedPdf(url,env,dataPath,filename){
 if(!pdfCache[dataPath]){
  const r=await env.ASSETS.fetch(new URL(dataPath,url))
  if(!r.ok)throw Error()
  const bin=atob((await r.text()).trim());const bytes=new Uint8Array(bin.length)
  for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i)
  pdfCache[dataPath]=bytes
 }
 return new Response(pdfCache[dataPath],{headers:{'Content-Type':'application/pdf','Content-Disposition':'inline; filename="'+filename+'"','Cache-Control':'public, max-age=86400'}})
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
// Contatore storico autorevole: le visite pubbliche (lettura e registrazione)
// sono inoltrate qui, cosi' homepage e monitoraggio mostrano lo stesso totale.
// Il dettaglio per pagina/giorno resta sul database locale, registrato in
// parallelo senza doppi conteggi; anche il totale privato e' quello storico.
const UPSTREAM='https://maestragabry.netlify.app/api/visite'
async function proxy(method,body){
 const r=await fetch(UPSTREAM,{method,headers:{'content-type':'application/json','origin':'https://maestragabry.netlify.app'},body:body?JSON.stringify(body):undefined,cache:'no-store'})
 const d=await r.json().catch(()=>null)
 if(!d)throw Error()
 return {data:d,status:r.status}
}
async function authorized(request,env){
 const secret=env.STATS_PASSWORD,password=request.headers.get('x-stats-password')
 if(!secret||!password)return false
 const digest=s=>crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))
 return crypto.subtle.timingSafeEqual(await digest(secret),await digest(password))
}
export default {async fetch(request,env){
 const url=new URL(request.url)
 if(url.pathname==='/Schede_Detective_E_ed_E.pdf')return encodedPdf(url,env,'/schede-detective-pdf.txt','Schede_Detective_E_ed_E.pdf')
 if(url.pathname==='/Lo_storico_e_la_linea_del_tempo_classe_terza.pdf')return encodedPdf(url,env,'/schede-storico-pdf.txt','Lo_storico_e_la_linea_del_tempo_classe_terza.pdf')
  if(url.pathname==='/Esempi_attivita_Natale_con_IA.pdf')return encodedPdf(url,env,'/esempi-natale-pdf.txt','Esempi_attivita_Natale_con_IA.pdf')
 if(url.pathname==='/Schede_paesaggi_Alpi_Appennini_classe_quarta.pdf')return encodedPdf(url,env,'/schede-geografia-pdf.txt','Schede_paesaggi_Alpi_Appennini_classe_quarta.pdf')
 if(url.pathname==='/Lezione_bambini_di_Gaza_educazione_civica.pdf')return encodedPdf(url,env,'/lezione-gaza-pdf.txt','Lezione_bambini_di_Gaza_educazione_civica.pdf')
 if(url.pathname==='/podcast/natale-in-classe-con-l-ia.mp3')return encodedAudio(url,env,['/podcast-natale-audio-1.txt','/podcast-natale-audio-2.txt','/podcast-natale-audio-3.txt'])
 if(url.pathname==='/Schede_Europa_e_continenti_classe_quinta.pdf')return encodedPdf(url,env,'/schede-europa-continenti-pdf.txt','Schede_Europa_e_continenti_classe_quinta.pdf')
 if(url.pathname==='/Come_si_studia_una_regione_classe_quinta.pdf')return encodedPdf(url,env,'/scheda-regione-pdf.txt','Come_si_studia_una_regione_classe_quinta.pdf')
 if(url.pathname==='/Schede_Pronomi_personali_classi_quarta_quinta.pdf')return encodedPdf(url,env,'/schede-pronomi-personali-pdf.txt','Schede_Pronomi_personali_classi_quarta_quinta.pdf')
 if(url.pathname!='/api/visite')return env.ASSETS.fetch(request)
 try{
 const db=env.DB
 if(request.method==='POST'){
  if(request.headers.get('origin')!==url.origin)return json({error:'Origine non consentita'},403)
  const b=await request.json().catch(()=>null)
  if(b?.action!=='pageview'||typeof b.page!=='string'||!b.page.startsWith('/')||b.page.length>150||b.page.includes('..'))return json({error:'Richiesta non valida'},400)
  const path=b.page.split(/[?#]/)[0]
  // Prima il contatore storico: se l'upstream fallisce rispondiamo 503 e lo
  // script riprova, senza aver scritto nulla in locale (niente doppi conteggi).
  const up=await proxy('POST',{action:'pageview',page:path,visit:b.visit===true})
  if(up.status>=200&&up.status<300){
   // Dettaglio locale in parallelo, una sola volta. Se questa scrittura
   // fallisse non rispondiamo errore: il totale storico e' gia' registrato e
   // un retry lo conterebbe due volte; si perde solo il dettaglio di questa
   // visualizzazione.
   try{await db.prepare("INSERT INTO visit_counts(day,page,visits,views) VALUES(date('now'),?,?,1) ON CONFLICT(day,page) DO UPDATE SET visits=visits+excluded.visits,views=views+1").bind(path,b.visit===true?1:0).run()}catch{}
  }
  return json(up.data,up.status)
 }
 if(request.method!=='GET')return json({error:'Metodo non consentito'},405)
 const priv=url.searchParams.get('private')==='1'
 if(!priv){const up=await proxy('GET');return json(up.data,up.status)}
 if(!await authorized(request,env))return json({error:'Password errata o non configurata'},401)
 // Totale privato = totale storico, identico a homepage e monitoraggio.
 // Se l'upstream non risponde, 503 come per il resto: nessun totale vecchio.
 const up=await proxy('GET')
 if(up.status<200||up.status>=300||!Number.isSafeInteger(up.data.visits)||up.data.visits<0)throw Error()
 const total=db.prepare('SELECT coalesce(sum(visits),0) AS visits,coalesce(sum(views),0) AS views FROM visit_counts')
 const [counts,days,pages]=await db.batch([total,
 db.prepare('SELECT day AS date,sum(visits) AS visits,sum(views) AS pageviews FROM visit_counts GROUP BY day ORDER BY day DESC'),
 db.prepare('SELECT page,sum(views) AS views FROM visit_counts GROUP BY page ORDER BY views DESC')])
 const row=counts.results[0]
 return json({visits:up.data.visits,localVisits:row.visits,pageviews:row.views,days:days.results,pages:pages.results})
 }catch{return json({error:'Statistiche temporaneamente non disponibili'},503)}
}}
