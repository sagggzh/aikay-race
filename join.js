const socket=io();const $=id=>document.getElementById(id);
const room=new URLSearchParams(location.search).get("room")||"";
$("roomCode").textContent=room||"КОД ЖОҚ";
let audioContext, analyser, stream, frame, joined=false, playerId=null;
$("join").onclick=()=>{
 const name=$("name").value.trim();
 if(!name){$("error").textContent="Есіміңді жаз.";return;}
 socket.emit("player:join",{code:room,name});
};
socket.on("join:error",msg=>$("error").textContent=msg);
socket.on("joined",async data=>{
 joined=true;playerId=data.id;$("joinForm").hidden=true;$("micArea").hidden=false;$("hello").textContent=`Сәттілік, ${data.name}!`;
 try{
   stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
   audioContext=new (window.AudioContext||window.webkitAudioContext)();
   analyser=audioContext.createAnalyser();analyser.fftSize=1024;analyser.smoothingTimeConstant=0.25;
   audioContext.createMediaStreamSource(stream).connect(analyser);
   $("micStatus").textContent="Микрофон дайын. Жарысты күт!";
   monitor();
 }catch(e){$("micStatus").textContent="Микрофонға рұқсат берілмеді. Браузерден рұқсат беріп, бетті жаңарт.";}
});
function monitor(){
 const data=new Uint8Array(analyser.fftSize);
 const loop=()=>{
   analyser.getByteTimeDomainData(data);
   let sum=0;for(const v of data){const x=(v-128)/128;sum+=x*x;}
   const rms=Math.sqrt(sum/data.length);
   // Convert microphone RMS into a stable 0..1 loudness value.
   const level=Math.max(0,Math.min(1,rms*14));
   $("meterFill").style.width=(level*100)+"%";
   if(level>0.06)socket.emit("player:noise",{code:room,level});
   frame=requestAnimationFrame(loop);
 };loop();
}
socket.on("state",s=>{
 if(s.started)$("micStatus").textContent="🔥 АЙҚАЙЛА! ҰПАЙ ЖИНАЛЫП ЖАТЫР!";
 else if(joined)$("micStatus").textContent="Жарыс басталғанша күте тұр...";
 const me=s.players.find(p=>p.id===playerId);
 if(me)$("myScore").textContent=me.score;
});
window.addEventListener("pagehide",()=>{if(frame)cancelAnimationFrame(frame);if(stream)stream.getTracks().forEach(t=>t.stop());});