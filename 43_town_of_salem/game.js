/* ============================================================
   TOWN OF SALEM - SADELEŞTİRİLMİŞ ANLATICI (tek cihaz)
   Kasaba · Mafya · Tarafsızlar + Vasiyetname mekaniği
   ============================================================ */
const $ = (id) => document.getElementById(id);

const ROLES = {
  zindanci: { emoji: "🔒", title: "Zindancı", team: "town",
    desc: "Her gece birini zindana atarsın; o kişi gece saldırılarından korunur ama istersen onu infaz edebilirsin." },
  doktor: { emoji: "🩺", title: "Doktor", team: "town",
    desc: "Her gece bir kişiyi (kendin dahil) öldürülmekten korursun." },
  dedektif: { emoji: "🔍", title: "Dedektif", team: "town",
    desc: "Her gece birinin hangi kampta (Kasaba/Mafya/Tarafsız) olduğunu öğrenirsin." },
  vatandas: { emoji: "🧑‍🌾", title: "Vatandaş", team: "town",
    desc: "Özel gücün yok. Tartışma ve oyunla kötüleri bul, astır." },
  baba: { emoji: "🎩", title: "Mafya Babası", team: "mafia",
    desc: "Her gece bir kişiyi öldürürsün. Mafya senin emrinde." },
  muhbir: { emoji: "🕵️", title: "Mafya Muhbiri", team: "mafia",
    desc: "Her gece seçtiğin kişinin TAM rolünü nokta atışı öğrenirsin." },
  serikatil: { emoji: "🔪", title: "Seri Katil", team: "neutral",
    desc: "Her gece birini öldürürsün. Zindana atılırsan zindancıyı öldürürsün. Amacın tek başına kalmak." },
  infazci: { emoji: "⚖️", title: "İnfazcı", team: "neutral",
    desc: "Hedefini gündüz oylamasında astırırsan anında kazanırsın. Hedefin gece ölürse Soytarı'ya dönüşürsün." },
  soytari: { emoji: "🤡", title: "Soytarı", team: "neutral",
    desc: "Amacın kendini gündüz astırmak. Asılırsan tek başına kazanırsın." },
};

const state = {
  setupNames: [],
  players: [],   // { name, role, alive, will, execTarget? }
  revealIndex: 0,
  dayNo: 0,
  // gece geçici
  jailed: null, jailExecute: false,
  mafiaTarget: null, skTarget: null, docTarget: null,
  nightQueue: [],
  picker: { selected: null },
};

function showScreen(id) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  $(id).classList.add("active");
}
function shuffle(a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function alivePlayers(){return state.players.filter(p=>p.alive);}
function aliveByRole(r){return alivePlayers().find(p=>p.role===r);}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]));}

/* ============================================================
   KURULUM
   ============================================================ */
function renderPlayerInputs(){
  const list=$("players-list");list.innerHTML="";
  state.setupNames.forEach((name,i)=>{
    const row=document.createElement("div");row.className="player-row";
    row.innerHTML=`<input type="text" value="${escapeHtml(name)}" maxlength="16" data-i="${i}" />
      <button class="btn-remove" data-rm="${i}">✕</button>`;
    list.appendChild(row);
  });
  list.querySelectorAll("input").forEach(inp=>inp.addEventListener("input",e=>{state.setupNames[+e.target.dataset.i]=e.target.value;updateSummary();}));
  list.querySelectorAll("[data-rm]").forEach(b=>b.addEventListener("click",e=>{
    if(state.setupNames.length<=5)return;
    state.setupNames.splice(+e.target.dataset.rm,1);renderPlayerInputs();updateSummary();
  }));
  updateSummary();
}

function composeRoles(total){
  const roles=["zindanci","doktor","dedektif","baba"]; // çekirdek
  const optionals=[];
  if($("r-muhbir").checked) optionals.push("muhbir");
  if($("r-serikatil").checked) optionals.push("serikatil");
  if($("r-infazci").checked) optionals.push("infazci");
  if($("r-soytari").checked) optionals.push("soytari");
  for(const o of optionals){ if(roles.length<total) roles.push(o); }
  while(roles.length<total) roles.push("vatandas");
  return roles.slice(0,total);
}

function updateSummary(){
  const total=state.setupNames.length;
  const roles=composeRoles(total);
  const counts={};roles.forEach(r=>counts[r]=(counts[r]||0)+1);
  const parts=Object.keys(counts).map(r=>`${counts[r]}× ${ROLES[r].emoji} ${ROLES[r].title}`);
  $("role-summary").innerHTML=`<b>${total}</b> oyuncu — `+parts.join(", ");
}

function startGame(){
  const names=state.setupNames.map((n,i)=>(n.trim()||`Oyuncu ${i+1}`));
  const total=names.length;
  const roles=shuffle(composeRoles(total));
  state.players=names.map((name,i)=>({name,role:roles[i],alive:true,will:"",execTarget:null}));

  // İnfazcı hedefi: rastgele bir kasabalı (infazcının kendisi hariç)
  const exec=state.players.find(p=>p.role==="infazci");
  if(exec){
    const townTargets=state.players.filter(p=>p!==exec&&ROLES[p.role].team==="town");
    if(townTargets.length){ exec.execTarget=townTargets[Math.floor(Math.random()*townTargets.length)].name; }
    else exec.role="soytari"; // kasabalı yoksa soytarıya dönüşsün
  }

  state.revealIndex=0;state.dayNo=0;
  showReveal();
}

/* ============================================================
   ROL GÖSTERME
   ============================================================ */
function showReveal(){
  const p=state.players[state.revealIndex];
  const r=ROLES[p.role];
  $("reveal-player").textContent=p.name;
  $("role-emoji").textContent=r.emoji;
  $("role-title").textContent=r.title;
  const team=$("role-team");
  team.className="role-team "+r.team;
  team.textContent=r.team==="town"?"KASABA":r.team==="mafia"?"MAFYA":"TARAFSIZ";
  $("role-desc").textContent=r.desc;

  let extra="";
  if(r.team==="mafia"){
    const mates=state.players.filter(x=>ROLES[x.role].team==="mafia"&&x!==p).map(x=>x.name);
    if(mates.length) extra="Mafya ekibin: "+mates.join(", ");
  }
  if(p.role==="infazci"&&p.execTarget) extra="🎯 Hedefin: "+p.execTarget+" (astır!)";
  $("role-extra").textContent=extra;

  $("role-card").classList.remove("show");
  $("reveal-next-btn").textContent=state.revealIndex<state.players.length-1?"Gördüm, Sıradaki":"Gördüm, Oyun Başlasın";
  showScreen("reveal-screen");
}
function revealNext(){
  state.revealIndex++;
  if(state.revealIndex>=state.players.length) startNight();
  else showReveal();
}

/* ============================================================
   SEÇİCİ
   ============================================================ */
function renderPicker(gridEl,items,confirmBtn){
  state.picker.selected=null;
  if(confirmBtn) confirmBtn.disabled=true;
  gridEl.innerHTML="";
  items.forEach(it=>{
    const cell=document.createElement("div");
    cell.className="pick-cell";
    cell.textContent=it.name||it.label;
    cell.addEventListener("click",()=>{
      gridEl.querySelectorAll(".pick-cell").forEach(c=>c.classList.remove("selected"));
      cell.classList.add("selected");
      state.picker.selected=it;
      if(confirmBtn) confirmBtn.disabled=false;
    });
    gridEl.appendChild(cell);
  });
}

let actionConfirmFn=null;
function setAction(icon,title,text,items,onDone){
  $("action-icon").textContent=icon;
  $("action-title").textContent=title;
  $("action-text").textContent=text;
  renderPicker($("pick-grid"),items,$("action-confirm-btn"));
  actionConfirmFn=onDone;
  showScreen("action-screen");
}

/* ============================================================
   GECE
   ============================================================ */
function startNight(){
  state.dayNo++;
  state.jailed=null;state.jailExecute=false;
  state.mafiaTarget=null;state.skTarget=null;state.docTarget=null;

  $("phase-icon").textContent="🌙";
  $("phase-title").textContent=`${state.dayNo}. Gece`;
  $("phase-text").innerHTML="Herkes telefona bakmasın. Uygulama sırayla rolleri uyandıracak.";
  setPhaseNext(buildNightQueue);
  showScreen("phase-screen");
}

function buildNightQueue(){
  state.nightQueue=[];
  if(aliveByRole("zindanci")) state.nightQueue.push(jailStep);
  state.nightQueue.push(mafiaStep);
  state.nightQueue.push(skStep);
  if(aliveByRole("muhbir")) state.nightQueue.push(muhbirStep);
  if(aliveByRole("dedektif")) state.nightQueue.push(dedektifStep);
  if(aliveByRole("doktor")) state.nightQueue.push(doktorStep);
  runNextNight();
}
function runNextNight(){
  if(state.nightQueue.length===0){resolveNight();return;}
  const fn=state.nightQueue.shift();
  fn();
}

function jailStep(){
  const targets=alivePlayers().filter(p=>p.role!=="zindanci");
  setAction("🔒","Zindancı","Zindana atmak istediğin kişiyi seç.",targets,(sel)=>{
    state.jailed=sel||null;
    if(!state.jailed){runNextNight();return;}
    // İnfaz kararı
    setAction("🔒","Zindancı",`${state.jailed.name} zindanda. İnfaz edilsin mi?`,
      [{name:"⚖️ İnfaz Et",exec:true},{name:"Sadece Tut",exec:false}],(c)=>{
        state.jailExecute=c?c.exec:false;runNextNight();
      });
  });
}

function mafiaStep(){
  const killer=aliveByRole("baba");
  if(!killer){runNextNight();return;}
  if(state.jailed&&state.jailed===killer){runNextNight();return;} // baba zindanda
  const targets=alivePlayers().filter(p=>ROLES[p.role].team!=="mafia");
  setAction("🎩","Mafya","Mafya bu gece kimi öldürsün?",targets,(sel)=>{
    state.mafiaTarget=sel||null;runNextNight();
  });
}

function skStep(){
  const sk=aliveByRole("serikatil");
  if(!sk){runNextNight();return;}
  if(state.jailed&&state.jailed===sk){runNextNight();return;} // zindandayken zindancıyı öldürür (resolve'da)
  const targets=alivePlayers().filter(p=>p!==sk);
  setAction("🔪","Seri Katil","Seri katil bu gece kimi öldürsün?",targets,(sel)=>{
    state.skTarget=sel||null;runNextNight();
  });
}

function muhbirStep(){
  const m=aliveByRole("muhbir");
  const targets=alivePlayers().filter(p=>p!==m);
  setAction("🕵️","Mafya Muhbiri","Tam rolünü öğrenmek istediğin kişiyi seç.",targets,(sel)=>{
    if(!sel){runNextNight();return;}
    const r=ROLES[sel.role];
    showResult(m.name,"Muhbir Raporu",r.emoji,sel.name,`Rolü: <b>${r.title}</b>`);
  });
}

function dedektifStep(){
  const d=aliveByRole("dedektif");
  const targets=alivePlayers().filter(p=>p!==d);
  setAction("🔍","Dedektif","Kampını öğrenmek istediğin kişiyi seç.",targets,(sel)=>{
    if(!sel){runNextNight();return;}
    const t=ROLES[sel.role].team;
    const label=t==="town"?"KASABA ✅":t==="mafia"?"MAFYA ⛔":"TARAFSIZ ⚠️";
    showResult(d.name,"Dedektif Raporu","🔍",sel.name,`Kampı: <b>${label}</b>`);
  });
}

function doktorStep(){
  setAction("🩺","Doktor","Bu gece kimi koruyacaksın?",alivePlayers(),(sel)=>{
    state.docTarget=sel||null;runNextNight();
  });
}

/* Gizli sonuç ekranı (basılı tut) */
function showResult(owner,heading,emoji,target,verdictHtml){
  $("result-owner").textContent=owner;
  $("result-heading").textContent=heading;
  $("result-emoji").textContent=emoji;
  $("result-target").textContent=target;
  $("result-verdict").innerHTML=verdictHtml;
  $("result-card").classList.remove("show");
  showScreen("result-screen");
}

/* ============================================================
   GECE SONUCU
   ============================================================ */
function resolveNight(){
  const deaths=new Map(); // player -> sebep
  const healed=state.docTarget;
  const jailed=state.jailed;
  const jailor=aliveByRole("zindanci");

  // Zindan infazı
  if(jailed&&state.jailExecute){
    deaths.set(jailed,"infaz edildi");
  }
  // Zindandaki seri katil zindancıyı öldürür (infaz edilmediyse)
  const sk=aliveByRole("serikatil");
  if(sk&&jailed===sk&&!state.jailExecute&&jailor){
    deaths.set(jailor,"zindanda seri katil tarafından öldürüldü");
  }

  // Mafya saldırısı
  if(state.mafiaTarget){
    const t=state.mafiaTarget;
    if(t===jailed){/* zindanda korundu */}
    else if(t===healed){/* doktor kurtardı */}
    else deaths.set(t,"mafya tarafından öldürüldü");
  }
  // Seri katil saldırısı
  if(state.skTarget){
    const t=state.skTarget;
    if(t===jailed){/* korundu */}
    else if(t===healed){/* kurtarıldı */}
    else deaths.set(t,"seri katil tarafından öldürüldü");
  }

  deaths.forEach((_,p)=>{p.alive=false;});

  // İnfazcı hedefi gece öldüyse soytarıya döner
  state.players.filter(p=>p.alive&&p.role==="infazci"&&p.execTarget).forEach(exec=>{
    const tgt=state.players.find(p=>p.name===exec.execTarget);
    if(tgt&&!tgt.alive){exec.role="soytari";exec.execTarget=null;exec._becameJester=true;}
  });

  // Sabah anonsu
  $("phase-icon").textContent="☀️";
  $("phase-title").textContent="Sabah oldu";
  let html="";
  if(deaths.size===0){
    html="<p>Sakin bir geceydi, kimse ölmedi.</p>";
  }else{
    deaths.forEach((cause,p)=>{
      const r=ROLES[p.role];
      html+=`<p><b class="dead">${escapeHtml(p.name)}</b> ${escapeHtml(cause)}. (Rolü: ${r.emoji} ${r.title})</p>`;
      if(p.will&&p.will.trim()) html+=`<div class="will">📜 ${escapeHtml(p.will.trim())}</div>`;
      else html+=`<div class="will" style="opacity:.7">📜 Vasiyet bırakmamış.</div>`;
    });
  }
  $("phase-text").innerHTML=html;

  if(checkWin())return;
  setPhaseNext(openWills);
  showScreen("phase-screen");
}

/* ============================================================
   VASİYET DEFTERİ (gündüz)
   ============================================================ */
function openWills(){
  $("will-editor").style.display="none";
  const grid=$("will-grid");
  grid.innerHTML="";
  alivePlayers().forEach(p=>{
    const cell=document.createElement("div");
    cell.className="pick-cell";
    cell.textContent=p.name+(p.will?" 📜":"");
    cell.addEventListener("click",()=>editWill(p));
    grid.appendChild(cell);
  });
  showScreen("will-screen");
}
let willTarget=null;
function editWill(p){
  willTarget=p;
  $("will-owner-label").textContent=p.name+" — vasiyetin:";
  $("will-text").value=p.will||"";
  $("will-editor").style.display="block";
  $("will-text").focus();
}
function saveWill(){
  if(willTarget) willTarget.will=$("will-text").value;
  $("will-editor").style.display="none";
  openWills();
}

/* ============================================================
   OYLAMA
   ============================================================ */
function dayVote(){
  renderPicker($("vote-grid"),alivePlayers(),$("vote-confirm-btn"));
  showScreen("vote-screen");
}

function resolveVote(sel){
  if(!sel){
    $("phase-icon").textContent="🤝";
    $("phase-title").textContent="Kimse asılmadı";
    $("phase-text").innerHTML="<p>Kasaba bugün kimseyi asmadı.</p>";
    setPhaseNext(startNight);
    showScreen("phase-screen");
    return;
  }
  const target=state.players.find(p=>p.name===sel.name);

  // İnfazcı hedefi asıldı mı?
  const exec=state.players.find(p=>p.alive&&p.role==="infazci"&&p.execTarget===target.name);
  if(exec){
    target.alive=false;
    endGame("neutral",`⚖️ ${exec.name} (İnfazcı) hedefini astırdı!`,"İnfazcı Kazandı!");
    return;
  }
  // Soytarı asıldı mı?
  if(target.role==="soytari"){
    target.alive=false;
    endGame("neutral",`🤡 ${target.name} kasabayı kandırıp kendini astırdı!`,"Soytarı Kazandı!");
    return;
  }

  target.alive=false;
  const r=ROLES[target.role];
  $("phase-icon").textContent="⚖️";
  $("phase-title").textContent=`${target.name} asıldı`;
  let html=`<p>${escapeHtml(target.name)} aslında <b>${r.emoji} ${r.title}</b>'ydi.</p>`;
  if(target.will&&target.will.trim()) html+=`<div class="will">📜 ${escapeHtml(target.will.trim())}</div>`;
  $("phase-text").innerHTML=html;

  if(checkWin())return;
  setPhaseNext(startNight);
  showScreen("phase-screen");
}

/* ============================================================
   KAZANMA
   ============================================================ */
function checkWin(){
  const alive=alivePlayers();
  const mafia=alive.filter(p=>ROLES[p.role].team==="mafia");
  const sk=alive.filter(p=>p.role==="serikatil");
  if(alive.length>0&&alive.every(p=>p.role==="serikatil")){endGame("neutral","Seri katil herkesi temizledi.","Seri Katil Kazandı!");return true;}
  if(mafia.length===0&&sk.length===0){endGame("town","Tüm tehditler ortadan kalktı.","Kasaba Kazandı!");return true;}
  if(sk.length===0&&mafia.length*2>=alive.length){endGame("mafia","Mafya kasabayı ele geçirdi.","Mafya Kazandı!");return true;}
  return false;
}

function endGame(team,text,title){
  $("winner-emoji").textContent=team==="town"?"🧑‍🌾":team==="mafia"?"🎩":"🎭";
  $("winner-name").textContent=title;
  $("winner-text").textContent=text;
  const roster=$("final-roster");roster.innerHTML="";
  state.players.forEach(p=>{
    const r=ROLES[p.role];
    const row=document.createElement("div");
    row.className="roster-row "+r.team+(p.alive?"":" dead");
    let extra="";
    if(p.will&&p.will.trim()) extra=`<div class="r-will">📜 ${escapeHtml(p.will.trim())}</div>`;
    row.innerHTML=`<div class="roster-head"><span class="r-name">${escapeHtml(p.name)} ${p.alive?"":"💀"}</span>
      <span class="r-role">${r.emoji} ${r.title}</span></div>${extra}`;
    roster.appendChild(row);
  });
  showScreen("winner-screen");
}

/* ============================================================
   BASILI TUT
   ============================================================ */
function bindHold(el){
  const show=()=>el.classList.add("show"),hide=()=>el.classList.remove("show");
  el.addEventListener("mousedown",show);el.addEventListener("mouseup",hide);el.addEventListener("mouseleave",hide);
  el.addEventListener("touchstart",e=>{e.preventDefault();show();},{passive:false});
  el.addEventListener("touchend",e=>{e.preventDefault();hide();});
}

let phaseNextFn=null;
function setPhaseNext(fn){phaseNextFn=fn;}

/* ============================================================
   OLAYLAR
   ============================================================ */
state.setupNames=["Oyuncu 1","Oyuncu 2","Oyuncu 3","Oyuncu 4","Oyuncu 5","Oyuncu 6","Oyuncu 7"];
renderPlayerInputs();
bindHold($("role-card"));
bindHold($("result-card"));

$("add-player-btn").addEventListener("click",()=>{if(state.setupNames.length>=18)return;state.setupNames.push(`Oyuncu ${state.setupNames.length+1}`);renderPlayerInputs();});
["r-muhbir","r-serikatil","r-infazci","r-soytari"].forEach(id=>$(id).addEventListener("change",updateSummary));
$("start-game-btn").addEventListener("click",startGame);
$("reveal-next-btn").addEventListener("click",revealNext);
$("phase-next-btn").addEventListener("click",()=>{if(phaseNextFn)phaseNextFn();});
$("action-confirm-btn").addEventListener("click",()=>{if(actionConfirmFn)actionConfirmFn(state.picker.selected);});
$("action-skip-btn").addEventListener("click",()=>{if(actionConfirmFn)actionConfirmFn(null);});
$("result-next-btn").addEventListener("click",runNextNight);
$("will-save-btn").addEventListener("click",saveWill);
$("will-done-btn").addEventListener("click",dayVote);
$("vote-confirm-btn").addEventListener("click",()=>resolveVote(state.picker.selected));
$("vote-skip-btn").addEventListener("click",()=>resolveVote(null));
$("play-again-btn").addEventListener("click",()=>{
  // rolleri yeniden dağıt, vasiyetleri temizle
  const names=state.players.map(p=>p.name);
  state.setupNames=names;startGame();
});
$("back-setup-btn").addEventListener("click",()=>showScreen("setup-screen"));
