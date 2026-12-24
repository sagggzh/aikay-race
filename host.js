const socket = io();
const $ = id => document.getElementById(id);
let roomCode = "";
async function init(){
  const r = await fetch("/api/new-room"); const data = await r.json();
  roomCode = data.code; $("code").textContent = roomCode; $("qr").src = data.qr;
  $("joinLink").href = data.joinUrl; $("joinLink").textContent = data.joinUrl;
  socket.emit("host:join", roomCode);
}
socket.on("state", state => {
  $("count").textContent = state.players.length;
  $("track").innerHTML = state.players.map((p,i)=>`<div class="lane"><div class="car" style="left:${p.carPosition}%">${["🏎️","🚙","🚕","🚗","🚓","🚘"][i%6]}</div><div class="laneName">${escapeHtml(p.name)}</div><div class="laneScore">${p.score} ұпай</div></div>`).join("");
  $("start").disabled = state.started || !state.players.length;
  if(state.started) tick(state.endsAt);
});
function tick(end){
  clearInterval(window.clock);
  const update=()=>{const left=Math.max(0,end-Date.now());$("timer").textContent=`00:${String(Math.ceil(left/1000)).padStart(2,"0")}`;if(!left)clearInterval(window.clock)};
  update();window.clock=setInterval(update,100);
}
socket.on("result", rows => {
  $("timer").textContent="00:00";
  $("results").innerHTML="<h2>🏆 ЖАРЫС НӘТИЖЕСІ</h2>"+rows.map((p,i)=>`${["🥇","🥈","🥉"][i]||"🏁"} ${i+1}. ${escapeHtml(p.name)} — ${p.score} ұпай`).join("<br>");
});
$("start").onclick=()=>{socket.emit("host:start",roomCode);$("results").innerHTML="";};
$("reset").onclick=()=>{socket.emit("host:reset",roomCode);$("timer").textContent="00:30";$("results").innerHTML="";};
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
init();