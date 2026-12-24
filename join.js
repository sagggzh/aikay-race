const socket=io();const $=id=>document.getElementById(id);
const room=new URLSearchParams(location.search).get("room")||"";
$("roomCode").textContent=room||"КОД ЖОҚ";
let audioContext, analyser, stream, frame, joined=false;
$("join").onclick=()=>{
 const name=$("name").value.trim();
 if(!name){$("error").textContent="Есіміңді жаз.";return;}
 socket.emit("player:join",{code:room,name});
};
socket.on("join:error",msg=>$("error").textContent=msg);
socket.on("joined",async data=>{
 joined=true;$("joinForm").hidden=true;$("micArea").hidden=false;$("hello").textContent=`Сәттілік, ${data.name}!`;
 try{
   stream=await navigator.mediaDevices.getUserMedia({audio:true});
   audioContext=new (window.AudioContext||window.webkitAudioContext)();
   analyser=audioContext.createAnalyser();analyser.fftSize=512;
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
   const level=Math.max(0,Math.min(1,(rms-.015)*7));
   $("meterFill").style.width=(level*100)+"%";
   if(level>.07)socket.emit("player:noise",{code:room,level});
   frame=requestAnimationFrame(loop);
 };loop();
}
socket.on("state",s=>{if(s.started)$("micStatus").textContent="🔥 АЙҚАЙЛА! МАШИНАҢ ЖҮРІП КЕЛЕДІ!";else if(joined)$("micStatus").textContent="Жарыс басталғанша күте тұр...";});
window.addEventListener("pagehide",()=>{if(frame)cancelAnimationFrame(frame);if(stream)stream.getTracks().forEach(t=>t.stop());});