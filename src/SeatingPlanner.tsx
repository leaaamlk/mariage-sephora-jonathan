import { useEffect, useRef, useState } from 'react'
import './SeatingPlanner.css'
type Guest={id:string;first_name:string;last_name:string;table_id:string|null;seat_label:string|null;party_size?:number;side?:string}
type Table={id:string;table_number:number;table_name:string|null;capacity:number;position_x?:number|null;position_y?:number|null}
type Props={initialGuestId?:string;onBack?:()=>void;tables:Table[];guests:Guest[];createTable:()=>void;updateTable:(id:string,patch:Partial<Table>)=>Promise<void>;deleteTable:(id:string)=>Promise<void>;assignGuest:(id:string,patch:Partial<Guest>)=>Promise<void>}
export default function SeatingPlanner({tables,guests,createTable,updateTable,deleteTable,assignGuest,initialGuestId,onBack}:Props){
 const floorRef=useRef<HTMLDivElement>(null)
 const drag=useRef<{id:string;startX:number;startY:number;originX:number;originY:number;moved:boolean}|null>(null)
 const [positions,setPositions]=useState<Record<string,{x:number;y:number}>>({})
 const clamp=(v:number)=>Math.max(9,Math.min(91,v))
 function position(t:Table,i:number){return positions[t.id]||{x:t.position_x??(18+(i%4)*21),y:t.position_y??(20+Math.floor(i/4)*24)}}
 function startDrag(e:React.PointerEvent<HTMLButtonElement>,t:Table,i:number){if(e.button!==0)return;const p=position(t,i);drag.current={id:t.id,startX:e.clientX,startY:e.clientY,originX:p.x,originY:p.y,moved:false};e.currentTarget.setPointerCapture(e.pointerId)}
 function moveDrag(e:React.PointerEvent<HTMLButtonElement>){const d=drag.current,rect=floorRef.current?.getBoundingClientRect();if(!d||!rect)return;const dx=(e.clientX-d.startX)/rect.width*100,dy=(e.clientY-d.startY)/rect.height*100;if(Math.abs(dx)>1||Math.abs(dy)>1)d.moved=true;if(d.moved)setPositions(old=>({...old,[d.id]:{x:clamp(d.originX+dx),y:clamp(d.originY+dy)}}))}
 async function stopDrag(e:React.PointerEvent<HTMLButtonElement>){const d=drag.current;if(!d)return;drag.current=null;try{e.currentTarget.releasePointerCapture(e.pointerId)}catch{}if(d.moved){const rect=floorRef.current?.getBoundingClientRect();const p=rect?{x:clamp(d.originX+(e.clientX-d.startX)/rect.width*100),y:clamp(d.originY+(e.clientY-d.startY)/rect.height*100)}:{x:d.originX,y:d.originY};setPositions(old=>({...old,[d.id]:p}));await updateTable(d.id,{position_x:p.x,position_y:p.y})}else setSelected(d.id)}
 const [selected,setSelected]=useState<string>('')
 const [search,setSearch]=useState('')
 const [guidedGuest,setGuidedGuest]=useState('')
 const normalize=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
 const matches=search.trim()?guests.filter(g=>normalize(g.first_name+' '+g.last_name+' '+g.last_name+' '+g.first_name).includes(normalize(search))).slice(0,12):[]
 const destinationGuest=guests.find(g=>g.id===guidedGuest)
 const destinationIndex=tables.findIndex(t=>t.id===destinationGuest?.table_id)
 const destination=destinationIndex>=0?tables[destinationIndex]:undefined
 const target=destination?position(destination,destinationIndex):undefined
 const route=target? '50,95 50,'+target.y+' '+target.x+','+target.y : ''
 function guide(g:Guest){setGuidedGuest(g.id);setSearch(g.first_name+' '+g.last_name);if(g.table_id)setSelected(g.table_id);requestAnimationFrame(()=>floorRef.current?.scrollIntoView({behavior:'smooth',block:'nearest'}))}

 useEffect(()=>{if(initialGuestId){const g=guests.find(g=>g.id===initialGuestId);if(g){setGuidedGuest(g.id);setSearch(g.first_name+' '+g.last_name);if(g.table_id)setSelected(g.table_id);requestAnimationFrame(()=>floorRef.current?.scrollIntoView({behavior:'smooth',block:'nearest'}))}}},[initialGuestId])
 const [bulkQuery,setBulkQuery]=useState('')
 const [bulkSide,setBulkSide]=useState('Tous')
 const [picked,setPicked]=useState<string[]>([])
 const [bulkBusy,setBulkBusy]=useState(false)
 const [bulkMessage,setBulkMessage]=useState('')
 const [editing,setEditing]=useState<string>('')
 const [draft,setDraft]=useState({number:'',name:'',capacity:'10'})
 const active=tables.find(t=>t.id===selected)||tables[0]
 const total=tables.reduce((n,t)=>n+t.capacity,0)
 const guestTotal=guests.reduce((n,g)=>n+Math.max(1,g.party_size||1),0)
 const suggestedTables=Math.ceil(guestTotal/10)
 const size=(g:Guest)=>Math.max(1,g.party_size||1)
 const occupied=guests.filter(g=>g.table_id&&tables.some(t=>t.id===g.table_id)).reduce((n,g)=>n+size(g),0)
 const available=guests.filter(g=>!g.table_id&&(bulkSide==='Tous'||g.side===bulkSide)&&normalize(g.first_name+' '+g.last_name+' '+g.last_name+' '+g.first_name).includes(normalize(bulkQuery))).sort((a,b)=>a.last_name.localeCompare(b.last_name,'fr')||a.first_name.localeCompare(b.first_name,'fr'))
 const chosen=guests.filter(g=>picked.includes(g.id)&&!g.table_id)
 const free=active?Math.max(0,active.capacity-guests.filter(g=>g.table_id===active.id).reduce((n,g)=>n+size(g),0)):0
 async function placeSelected(){
  if(!active||bulkBusy||!chosen.length)return
  const existing=guests.filter(g=>g.table_id===active.id)
  const used=new Set<number>()
  for(const g of existing){const start=Number(g.seat_label);if(!Number.isInteger(start)||start<1||start+size(g)-1>active.capacity){setBulkMessage('Une personne de cette table a un siège non renseigné ou invalide. Corrigez-le avant le placement groupé.');return}for(let j=0;j<size(g);j++){if(used.has(start+j)){setBulkMessage('Des sièges se chevauchent sur cette table. Corrigez-les avant de continuer.');return}used.add(start+j)}}
  const plan:{g:Guest;seat:number}[]=[]
  for(const g of [...chosen].sort((a,b)=>size(b)-size(a))){let seat=0;for(let i=1;i<=active.capacity-size(g)+1;i++){if(Array.from({length:size(g)},(_,j)=>i+j).every(n=>!used.has(n))){seat=i;break}}if(!seat){setBulkMessage('Pas assez de chaises libres côte à côte pour cette sélection.');return}for(let j=0;j<size(g);j++)used.add(seat+j);plan.push({g,seat})}
  setBulkBusy(true);setBulkMessage('');let done=0
  try{for(const item of plan){await assignGuest(item.g.id,{table_id:active.id,seat_label:String(item.seat)});done++;setPicked(old=>old.filter(id=>id!==item.g.id))}setBulkMessage(done+' fiche(s) placée(s) à la table '+active.table_number+'.')}catch{setBulkMessage('Placement interrompu après '+done+' fiche(s). Vérifiez les places enregistrées avant de réessayer.')}finally{setBulkBusy(false)}
 }
 const chairGuest=(t:Table,seat:number)=>guests.find(g=>g.table_id===t.id&&Number(g.seat_label)<=seat&&seat<Number(g.seat_label)+size(g))
 function canSeat(g:Guest,t:Table,start:number){if(start+size(g)-1>t.capacity)return false;return Array.from({length:size(g)},(_,i)=>chairGuest(t,start+i)).every(other=>!other||other.id===g.id)}
 async function seatAt(t:Table,seat:number,id:string){const current=chairGuest(t,seat);if(!id){if(current)await assignGuest(current.id,{table_id:null,seat_label:null});return}const target=guests.find(g=>g.id===id);if(!target||!canSeat(target,t,seat)){alert('Pas assez de chaises libres côte à côte pour ce groupe.');return}await assignGuest(id,{table_id:t.id,seat_label:String(seat)})}
 function startEdit(t:Table){setEditing(t.id);setDraft({number:String(t.table_number),name:t.table_name||'',capacity:String(t.capacity)})}
 async function saveEdit(){if(!editing)return;const capacity=Number(draft.capacity),number=Number(draft.number);if(!Number.isInteger(capacity)||capacity<1||capacity>30||!Number.isInteger(number)||number<1){alert('Indique un numéro et entre 1 et 30 chaises.');return}await updateTable(editing,{table_number:number,table_name:draft.name||null,capacity});setEditing('')}
 return <div className="planner">
 {onBack&&<button type="button" className="secondary" onClick={onBack}>← Retour à l’accueil des invités</button>}
 <div className="planner-stats"><span><b>{tables.length}</b> tables</span><span><b>{total}</b> chaises</span><span><b>{occupied}</b> personnes placées</span><span><b>{Math.max(0,total-occupied)}</b> places disponibles</span><span><b>{guestTotal}</b> personnes à placer</span><span><b>{suggestedTables}</b> tables de 10 conseillées</span></div>
 <p className="planner-note">Plan de réception proposé pour la salle dînatoire de La Verrière 91 : scène, piste de danse, entrée et espace de circulation sont des repères MODIFIABLES et non leur emplacement officiel. Glissez une table avec la souris ou le doigt pour la déplacer. Sa position est enregistrée automatiquement. Touchez une table pour modifier ses places.</p>
 <div className="panel" style={{padding:16,display:'grid',gap:10}}>
 <h3 style={{margin:0}}>Trouver la table d’un invité</h3>
 <label>Nom ou prénom<input type="search" value={search} placeholder="Rechercher un invité…" onChange={e=>{setSearch(e.target.value);setGuidedGuest('')}} style={{display:'block',width:'100%',boxSizing:'border-box',marginTop:6,padding:12}}/></label>
 {search.trim()&&!guidedGuest&&<div style={{display:'grid',gap:6}}>{matches.length?matches.map(g=><button type="button" className="secondary" key={g.id} onClick={()=>guide(g)} style={{textAlign:'left'}}>{g.first_name} {g.last_name} — {tables.some(t=>t.id===g.table_id)?'Table '+tables.find(t=>t.id===g.table_id)?.table_number:'Non placé'}</button>):<p>Aucun invité trouvé.</p>}</div>}
 {destinationGuest&&<div role="status" style={{padding:12,borderRadius:12,background:'#f1e7fa',color:'#55316d'}}><b>{destinationGuest.first_name} {destinationGuest.last_name}</b> — {destination?'Table '+destination.table_number+(destination.table_name?' · '+destination.table_name:'')+(destinationGuest.seat_label?' · Chaise '+destinationGuest.seat_label:''):'Aucune table attribuée'}{destination&&<p style={{margin:'6px 0'}}>Suivez la ligne violette depuis l’entrée. Trajet indicatif sur le plan, sans garantie de passage libre.</p>}<button type="button" className="secondary" onClick={()=>{setSearch('');setGuidedGuest('')}}>Effacer le trajet</button></div>}
 </div>
 <div className="hall"><div className="hall-glass">LA VERRIÈRE 91 · VUE ILLUSTRATIVE</div><div className="hall-stage">ESPACE DES MARIÉS</div><div className="hall-floor hall-floor-free" ref={floorRef}><div className="hall-zone hall-dance">PISTE DE DANSE</div><div className="hall-zone hall-entry">ENTRÉE / ACCUEIL</div><div className="hall-zone hall-dj">DJ / SON</div><div className="hall-zone hall-service">ACCÈS SERVICE</div><div className="hall-zone hall-aisle">ALLÉE CENTRALE</div>{target&&<svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" style={{position:'absolute',inset:0,width:'100%',height:'100%',zIndex:3,pointerEvents:'none'}}><defs><marker id="guest-route-arrow" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto" markerUnits="strokeWidth"><path d="M0 0 L6 3 L0 6 Z" fill="#7827a8"/></marker></defs><polyline points={route} fill="none" stroke="white" strokeWidth="7" vectorEffect="non-scaling-stroke" strokeLinejoin="round"/><polyline points={route} fill="none" stroke="#7827a8" strokeWidth="4" vectorEffect="non-scaling-stroke" strokeDasharray="9 5" strokeLinejoin="round" markerEnd="url(#guest-route-arrow)"/><circle cx="50" cy="95" r="1.3" fill="#7827a8"/></svg>}{tables.map((t,i)=>{const people=guests.filter(g=>g.table_id===t.id);const seated=people.reduce((n,g)=>n+size(g),0);return <button type="button" key={t.id} onPointerDown={e=>startDrag(e,t,i)} onPointerMove={moveDrag} onPointerUp={stopDrag} onPointerCancel={()=>{drag.current=null}} style={{left:`${position(t,i).x}%`,top:`${position(t,i).y}%`}} className={'round-table '+(active?.id===t.id?'active':'')} aria-label={`Table ${t.table_number}, ${t.capacity} chaises`}><span className="table-top" style={destination?.id===t.id?{outline:"5px solid #7827a8",boxShadow:"0 0 0 12px #b778e477,0 8px 18px #7827a866"}:undefined}><b>{t.table_number}</b><small>{seated}/{t.capacity}</small></span>{Array.from({length:Math.min(t.capacity,30)},(_,i)=>{const angle=(i/t.capacity)*Math.PI*2-Math.PI/2;return <span key={i} title={chairGuest(t,i+1)?`${chairGuest(t,i+1)?.first_name} ${chairGuest(t,i+1)?.last_name}`:'Chaise libre'} className={'chair '+(chairGuest(t,i+1)?'taken':'')} style={{left:`calc(50% + ${Math.cos(angle)*56}px)`,top:`calc(50% + ${Math.sin(angle)*56}px)`}}/>})}</button>})}{tables.length===0&&<p className="hall-empty">Créez votre première table pour voir les chaises apparaître.</p>}</div></div>
 {active&&<div className="panel planner-detail"><div className="panel-head"><div><h3>Table {active.table_number}{active.table_name?' — '+active.table_name:''}</h3><p>{active.capacity} chaises · {guests.filter(g=>g.table_id===active.id).reduce((n,g)=>n+size(g),0)} personnes placées</p></div><div className="actions"><button className="secondary" onClick={()=>startEdit(active)}>Modifier la table</button><button className="delete" onClick={async()=>{if(confirm(`Supprimer la table ${active.table_number} ? Les invités seront désaffectés.`)){await deleteTable(active.id);setSelected('')}}}>Supprimer</button></div></div>
 {editing===active.id&&<div className="planner-edit"><label>Numéro<input type="number" min="1" value={draft.number} onChange={e=>setDraft({...draft,number:e.target.value})}/></label><label>Nom<input value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label><label>Chaises<input type="number" min="1" max="30" value={draft.capacity} onChange={e=>setDraft({...draft,capacity:e.target.value})}/></label><button className="primary" onClick={saveEdit}>Enregistrer</button><button className="secondary" onClick={()=>setEditing('')}>Annuler</button></div>}
 <div className="panel" style={{padding:14,display:'grid',gap:10,margin:'12px 0'}}>
 <h3>Placement rapide — Table {active.table_number}</h3>
 <p>{free} places disponibles · {chosen.reduce((n,g)=>n+size(g),0)} personnes sélectionnées</p>
 <input type="search" placeholder="Rechercher un invité à placer…" value={bulkQuery} onChange={e=>setBulkQuery(e.target.value)}/>
 <select aria-label="Côté ou rôle" value={bulkSide} onChange={e=>setBulkSide(e.target.value)}>{['Tous',...Array.from(new Set(guests.map(g=>g.side||'À classer')))].map(side=><option key={side}>{side}</option>)}</select>
 <div style={{maxHeight:280,overflowY:'auto',display:'grid',gap:6}}>{available.map(g=><label key={g.id} style={{display:'flex',alignItems:'center',gap:10,padding:8,borderBottom:'1px solid #e8ddeb'}}><input type="checkbox" checked={picked.includes(g.id)} disabled={bulkBusy} onChange={e=>setPicked(old=>e.target.checked?[...old,g.id]:old.filter(id=>id!==g.id))}/><span>{g.first_name} {g.last_name} · {g.side} · {size(g)} pers.</span></label>)}{!available.length&&<p>Aucun invité non placé correspondant.</p>}</div>
 <button type="button" className="primary" disabled={bulkBusy||!chosen.length||chosen.reduce((n,g)=>n+size(g),0)>free} onClick={placeSelected}>{bulkBusy?'Enregistrement…':'Placer la sélection à la table '+active.table_number}</button>
 <button type="button" className="secondary" disabled={bulkBusy} onClick={()=>setPicked([])}>Vider la sélection</button>
 {bulkMessage&&<p role="status">{bulkMessage}</p>}
 </div>
 <p className="planner-note">Pour un couple ou un groupe, sélectionnez son nom à la première chaise : les places suivantes seront réservées automatiquement.</p><div className="planner-seats">{Array.from({length:active.capacity},(_,i)=>{const seat=i+1;const person=chairGuest(active,seat);const start=person&&Number(person.seat_label)===seat;return <label key={i}>Chaise {seat}{person&&!start?' · accompagnant':''}<select value={start?person.id:''} disabled={Boolean(person&&!start)} onChange={e=>seatAt(active,seat,e.target.value)}><option value="">{person&&!start?'Réservée au groupe':'Libre'}</option>{guests.filter(g=>(!g.table_id||g.id===person?.id)&&canSeat(g,active,seat)).map(g=><option key={g.id} value={g.id}>{g.first_name} {g.last_name}{size(g)>1?' ('+size(g)+' personnes)':''}</option>)}</select></label>})}</div></div>}
 </div>
}