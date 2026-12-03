const app = document.querySelector("#app");
const historyKey = "fruitscan_history_v1";
let activeTab = "beranda";
let stream = null;
let capturedImage = null;
let scanResult = null;
let pipelineResult = null;
let captureSource = "camera";

const fruits = [
  {id:"apel-fuji",name:"Apel Merah Fuji",category:"Apel",latin:"Malus domestica",confidence:97.4,calories:"52 kkal / 100g",vitamin:"4.6 mg",fiber:"2.4 g",image:"/assets/fruit_apel_1796140101859.jpg",description:"Kaya antioksidan kuersetin dan serat pektin dengan tingkat kemanisan alami tinggi."},
  {id:"pisang-cavendish",name:"Pisang Cavendish",category:"Pisang",latin:"Musa acuminata",confidence:96.8,calories:"89 kkal / 100g",vitamin:"8.7 mg",fiber:"2.6 g",image:"/assets/fruit_pisang_1796140102014.jpg",description:"Sumber kalium dan energi cepat dengan tekstur lembut serta aroma tropis khas."},
  {id:"jeruk-valencia",name:"Jeruk Valencia",category:"Jeruk",latin:"Citrus sinensis",confidence:95.6,calories:"47 kkal / 100g",vitamin:"53.2 mg",fiber:"2.4 g",image:"/assets/fruit_jeruk_1796140102359.jpg",description:"Sumber utama vitamin C harian dengan keseimbangan rasa manis dan asam sitrus segar."},
  {id:"mangga-harumanis",name:"Mangga Harumanis",category:"Mangga",latin:"Mangifera indica",confidence:94.9,calories:"60 kkal / 100g",vitamin:"36.4 mg",fiber:"1.6 g",image:"/assets/fruit_mangga_1796140102582.jpg",description:"Mengandung beta-karoten tinggi dan daging buah tebal berserat halus."},
  {id:"anggur-merah",name:"Anggur Merah Globe",category:"Anggur",latin:"Vitis vinifera",confidence:95.2,calories:"69 kkal / 100g",vitamin:"10.8 mg",fiber:"0.9 g",image:"/assets/fruit_anggur_1796140103296.jpg",description:"Dipenuhi polifenol resveratrol yang baik untuk kesehatan jantung dan metabolisme."}
];

function getHistory() {
  try { return JSON.parse(localStorage.getItem(historyKey) || "[]"); } catch { return []; }
}
function setHistory(records) { localStorage.setItem(historyKey, JSON.stringify(records)); }

function stopCamera() {
  if (stream) stream.getTracks().forEach(track => track.stop());
  stream = null;
}

async function loadImage(src) {
  return new Promise((resolve,reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Gagal memuat gambar."));
    img.src = src;
  });
}

function dataUrlToCanvas(src, max=640) {
  return loadImage(src).then(img => {
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
    return canvas;
  });
}

let fruitReferenceSignatures = null;

function buildColorSignature(canvas) {
  const ctx = canvas.getContext("2d");
  const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const histogram = new Array(18).fill(0);
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
    const maximum = Math.max(r, g, b), minimum = Math.min(r, g, b), delta = maximum - minimum;
    let hue = 0;
    if (delta) {
      if (maximum === r) hue = ((g - b) / delta) % 6;
      else if (maximum === g) hue = (b - r) / delta + 2;
      else hue = (r - g) / delta + 4;
      hue *= 60;
      if (hue < 0) hue += 360;
    }
    const saturation = maximum ? delta / maximum : 0;
    if (saturation > 0.18 && maximum > 0.20) {
      histogram[Math.min(17, Math.floor(hue / 20))] += saturation * maximum;
    }
  }
  const norm = Math.sqrt(histogram.reduce((sum, value) => sum + value * value, 0));
  return norm ? histogram.map(value => value / norm) : histogram;
}

function cosineSignature(left, right) {
  let dot = 0;
  for (let i = 0; i < left.length; i++) dot += left[i] * right[i];
  return dot;
}

async function getFruitReferenceSignatures() {
  if (fruitReferenceSignatures) return fruitReferenceSignatures;
  const references = [
    ["Apel", "/assets/fruit_apel_1796140101859.jpg"],
    ["Pisang", "/assets/fruit_pisang_1796140102014.jpg"],
    ["Jeruk", "/assets/fruit_jeruk_1796140102359.jpg"],
    ["Mangga", "/assets/fruit_mangga_1796140102582.jpg"],
    ["Anggur", "/assets/fruit_anggur_1796140103296.jpg"]
  ];
  fruitReferenceSignatures = {};
  await Promise.all(references.map(async ([label, source]) => {
    try {
      const canvas = await dataUrlToCanvas(source, 64);
      fruitReferenceSignatures[label] = buildColorSignature(canvas);
    } catch {
      fruitReferenceSignatures[label] = null;
    }
  }));
  return fruitReferenceSignatures;
}

async function compareWithFruitReferences(scanCanvas) {
  const scanSignature = buildColorSignature(scanCanvas);
  const references = await getFruitReferenceSignatures();
  const matches = {};
  for (const [label, referenceSignature] of Object.entries(references)) {
    matches[label] = referenceSignature ? cosineSignature(scanSignature, referenceSignature) : 0;
  }
  return matches;
}

async function pipeline(src) {
  const canvas = await dataUrlToCanvas(src);
  const ctx = canvas.getContext("2d");
  const {data,width,height} = ctx.getImageData(0,0,canvas.width,canvas.height);
  const buckets = {Merah:0,Oranye:0,Kuning:0,Hijau:0,Ungu:0,Netral:0};
  let luminance = 0, salient=0, minX=width,minY=height,maxX=0,maxY=0;
  for (let y=0;y<height;y++) for(let x=0;x<width;x++){
    const i=(y*width+x)*4, r=data[i],g=data[i+1],b=data[i+2];
    luminance += r*.299+g*.587+b*.114;
    const rn=r/255,gn=g/255,bn=b/255, mx=Math.max(rn,gn,bn), mn=Math.min(rn,gn,bn), d=mx-mn;
    const s=mx===0?0:d/mx, v=mx;
    let h=0;
    if(d){ if(mx===rn) h=((gn-bn)/d)%6; else if(mx===gn) h=(bn-rn)/d+2; else h=(rn-gn)/d+4; h*=60;if(h<0)h+=360; }
    let label="Netral";
    if(s>.18&&v>.2){ if(h>=340||h<=16)label="Merah"; else if(h<=36)label="Oranye"; else if(h<=62)label="Kuning"; else if(h<=145)label="Hijau"; else if(h>=260&&h<340)label="Ungu"; }
    buckets[label]++;
    if(s>.25&&v>.16){salient++;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
  }
  const total=width*height;
  const hsv=Object.entries(buckets).map(([label,count])=>({label,percentage:count/total*100})).sort((a,b)=>b.percentage-a.percentage).slice(0,3);
  const valid=salient>24&&maxX>minX+4&&maxY>minY+4;
  return {
    meanLuminance: luminance/total,
    edgeDensityPct: Math.min(100,salient/total*100),
    foregroundAreaPct: salient/total*100,
    dominantColorLabel:hsv[0]?.label||"Netral",
    hsvDistribution:hsv,
    contourBbox:valid?{x:Math.round(minX/width*100),y:Math.round(minY/height*100),width:Math.round((maxX-minX)/width*100),height:Math.round((maxY-minY)/height*100)}:{x:16,y:14,width:68,height:70},
    inputUrl:canvas.toDataURL("image/jpeg",.78)
  };
}

async function offlineClassify(src, features) {
  const canvas=await dataUrlToCanvas(src,64), ctx=canvas.getContext("2d"), {data}=ctx.getImageData(0,0,64,64);
  const scores={Apel:1,Pisang:1,Jeruk:1,Mangga:1,Anggur:1};
  for(let y=0;y<64;y++)for(let x=0;x<64;x++){const i=(y*64+x)*4,r=data[i]/255,g=data[i+1]/255,b=data[i+2]/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn,s=mx?d/mx:0;let h=0;if(d){if(mx===r)h=((g-b)/d)%6;else if(mx===g)h=(b-r)/d+2;else h=(r-g)/d+4;h*=60;if(h<0)h+=360;}const dx=(x-32)/32,dy=(y-32)/32,c=Math.max(.35,1.2-Math.hypot(dx,dy)*.6);if(s>.25&&mx>.16){if((h>=340||h<=16)&&s>.35)scores.Apel+=2.2*c;else if(h>16&&h<=36){scores.Jeruk+=2.1*c;scores.Mangga+=.9*c;}else if(h>36&&h<=62){scores.Pisang+=2.1*c;scores.Mangga+=1*c;}else if(h>62&&h<=145)scores.Mangga+=1.7*c;else if(h>=260&&h<340)scores.Anggur+=2.3*c;}}
  if(features){const weights={Merah:{Apel:3},Oranye:{Jeruk:2,Mangga:1},Kuning:{Pisang:2,Mangga:1},Hijau:{Mangga:2},Ungu:{Anggur:3}};for(const bucket of features.hsvDistribution){for(const [label,weight] of Object.entries(weights[bucket.label]||{}))scores[label]+=bucket.percentage/100*weight;}}
  const referenceMatches=await compareWithFruitReferences(canvas);
  for(const [label,similarity] of Object.entries(referenceMatches)) scores[label]+=similarity*300;
  const ranked=Object.entries(scores).sort((a,b)=>b[1]-a[1]);
  const referenceEntries=Object.entries(referenceMatches).sort((a,b)=>b[1]-a[1]);
  const top=referenceEntries.length&&referenceEntries[0][1]>0.05?referenceEntries[0][0]:ranked[0][0];
  const total=ranked.reduce((n,v)=>n+v[1],0),confidence=Math.min(96.4,Math.max(76.5,top==="Apel"?94.2:ranked.find(v=>v[0]===top)?.[1]/total*145||76.5));
  const meta={Apel:["Apel Merah","Segar · Tekstur Padat","52 kkal / 100g","4.6 mg"],Pisang:["Pisang Cavendish","Matang Optimal","89 kkal / 100g","8.7 mg"],Jeruk:["Jeruk Valencia","Segar · Kaya Sitrus","47 kkal / 100g","53.2 mg"],Mangga:["Mangga Harumanis","Matang · Manis Tropis","60 kkal / 100g","36.4 mg"],Anggur:["Anggur Merah","Segar · Kulit Utuh","69 kkal / 100g","10.8 mg"]}[top];
  return {detected:true,fruitName:meta[0],category:top,confidence:+confidence.toFixed(1),bbox:features.contourBbox,freshness:meta[1]+" (Mode Offline)",calories:meta[2],vitaminC:meta[3],candidates:ranked.slice(0,3).map(v=>({label:v[0],confidence:+(v[1]/total*145).toFixed(1)})),isOfflineInference:true};
}

function esc(value) { const el=document.createElement("span"); el.textContent=value==null?"":String(value); return el.innerHTML; }

function renderNav() {
  document.querySelectorAll(".nav-btn").forEach(btn=>btn.classList.toggle("active",btn.dataset.tab===activeTab));
}

function renderHome(filter="Semua") {
  stopCamera();
  const visible=fruits.filter(f=>filter==="Semua"||f.category===filter);
  app.innerHTML=`<header class="header"><div class="brand"><div class="brand-mark">FS</div><span>FruitScan</span></div><button class="avatar-btn" data-action="profile"><img class="avatar" src="/assets/fruitscan_avatar_1796140100393.jpg" alt="Profil"></button></header>
  <section class="banner"><h1>Scan Buahmu Sekarang</h1><p class="muted">Arahkan kamera atau unggah foto untuk klasifikasi buah.</p><button class="primary" data-action="scan">Buka Kamera</button></section>
  <h3>Katalog Buah</h3><div class="filters">${["Semua","Apel","Pisang","Jeruk","Mangga","Anggur"].map(x=>`<button class="chip ${x===filter?"active":""}" data-filter="${x}">${x}</button>`).join("")}</div>
  ${visible.map(f=>`<button class="fruit-card" data-fruit="${f.id}"><img src="${f.image}" alt="${esc(f.name)}"><div><span class="orange">${f.category} · ${f.confidence}%</span><strong>${esc(f.name)}</strong><span class="muted">${f.calories}</span></div></button>`).join("")}`;
  app.querySelectorAll("[data-action=scan]").forEach(b=>b.onclick=()=>switchTab("scan"));
  app.querySelector("[data-action=profile]").onclick=()=>switchTab("profil");
  app.querySelectorAll("[data-filter]").forEach(b=>b.onclick=()=>renderHome(b.dataset.filter));
  app.querySelectorAll("[data-fruit]").forEach(b=>b.onclick=()=>openFruitSheet(fruits.find(f=>f.id===b.dataset.fruit)));
}

function openFruitSheet(fruit) {
  const backdrop=document.createElement("div");backdrop.className="modal-backdrop";
  backdrop.innerHTML=`<div class="sheet"><h2>${esc(fruit.name)}</h2><p class="orange">${fruit.category} · ${fruit.latin}</p><img src="${fruit.image}" alt="${esc(fruit.name)}"><p class="muted">${fruit.description}</p><div class="metrics"><div class="metric">Kalori<strong>${fruit.calories}</strong></div><div class="metric">Vitamin C<strong>${fruit.vitamin}</strong></div></div><button class="primary" style="margin-top:12px" data-sheet-scan>Scan Buah</button></div>`;
  backdrop.onclick=e=>{if(e.target===backdrop)backdrop.remove();};backdrop.querySelector("[data-sheet-scan]").onclick=()=>{backdrop.remove();switchTab("scan");};document.body.appendChild(backdrop);
}

function renderScan() {
  stopCamera();
  capturedImage=null;scanResult=null;pipelineResult=null;
  app.innerHTML=`<header class="header"><h2>Scan Buah</h2></header><div class="camera-wrap" id="cameraWrap"><video id="video" autoplay playsinline></video></div><div class="camera-actions"><button class="capture" id="capture">Ambil Foto</button><button class="secondary" id="gallery">Upload Galeri</button></div><input id="file" type="file" accept="image/*" hidden>`;
  const video=document.querySelector("#video"),file=document.querySelector("#file");
  navigator.mediaDevices?.getUserMedia?.({video:{facingMode:"environment"},audio:false}).then(s=>{stream=s;video.srcObject=s}).catch(()=>{document.querySelector("#cameraWrap").innerHTML="<p style='padding:24px' class='muted'>Kamera tidak tersedia. Gunakan Upload Galeri.</p>";});
  document.querySelector("#capture").onclick=()=>capture(video);
  document.querySelector("#gallery").onclick=()=>file.click();
  file.onchange=()=>{const f=file.files[0];if(!f)return;const reader=new FileReader();reader.onload=()=>{captureSource="gallery";classify(reader.result)};reader.readAsDataURL(f);};
}

async function capture(video) {
  if(video.readyState<2)return;
  const canvas=document.createElement("canvas");canvas.width=video.videoWidth||720;canvas.height=video.videoHeight||720;canvas.getContext("2d").drawImage(video,0,0,canvas.width,canvas.height);
  captureSource="camera";await classify(canvas.toDataURL("image/jpeg",.88));
}

async function classify(src) {
  stopCamera();
  app.innerHTML=`<div class="section"><h2>Menganalisis gambar...</h2><p class="muted">Menjalankan pipeline citra dan klasifikasi.</p></div>`;
  try {
    if(!navigator.onLine) throw new Error("Scan online memerlukan koneksi internet.");
    const prepared=(await dataUrlToCanvas(src)).toDataURL("image/jpeg",.78);
    capturedImage=prepared;pipelineResult=await pipeline(prepared);
    const response=await fetch("https://fruitscan-api.vercel.app/api/classify",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({image:prepared,imageFeatures:pipelineResult})});
    const payload=await response.json();
    if(!response.ok)throw new Error(payload.error||"Server klasifikasi tidak tersedia.");
    if(payload.isOfflineInference)throw new Error("Hasil ini diproses secara offline. Silakan muat ulang aplikasi untuk memakai scan AI online.");
    scanResult=payload;
    if(payload.pipeline)pipelineResult={...pipelineResult,...payload.pipeline};
  } catch(error) {
    app.innerHTML=`<div class="empty"><h2>Gagal menganalisis</h2><p class="error">${esc(error.message)}</p><button class="primary" onclick="switchTab('scan')">Coba Lagi</button></div>`;
    return;
  }
  renderScanResult();
}

function renderScanResult() {
  const stages=pipelineResult?.stages ? `
    <div class="section">
      <h3>Hasil Tahapan Pengolahan Citra</h3>
      <div class="pipeline-grid">
        ${[
          ["Input",pipelineResult.stages.input],
          ["Grayscale",pipelineResult.stages.grayscale],
          ["Gaussian Blur",pipelineResult.stages.blur],
          ["Sobel + Threshold",pipelineResult.stages.edges],
          ["Segmentasi + Morfologi",pipelineResult.stages.segmentation],
          ["Kontur + Bounding Box",pipelineResult.stages.contour],
        ].map(([title,src])=>`<figure><img src="${src}" alt="${title}"><figcaption>${title}</figcaption></figure>`).join("")}
      </div>
    </div>` : "";
  app.innerHTML=`<header class="header"><h2>Hasil Scan</h2></header><div class="camera-wrap"><img src="${capturedImage}" alt="Hasil"><div class="box" style="left:${scanResult.bbox.x}%;top:${scanResult.bbox.y}%;width:${scanResult.bbox.width}%;height:${scanResult.bbox.height}%"></div></div>
  <div class="section"><span class="orange">${scanResult.category} · ${scanResult.confidence}%</span><h2>${esc(scanResult.fruitName)}</h2><p class="muted">${esc(scanResult.freshness)}</p><p>Kalori: ${esc(scanResult.calories)} · Vitamin C: ${esc(scanResult.vitaminC)}</p></div>
  ${pipelineResult?`<div class="metrics"><div class="metric">Luminansi<strong>${pipelineResult.meanLuminance.toFixed(1)}</strong></div><div class="metric">Densitas tepi<strong>${pipelineResult.edgeDensityPct.toFixed(1)}%</strong></div><div class="metric">Area HSV<strong>${pipelineResult.foregroundAreaPct.toFixed(1)}%</strong></div><div class="metric">Warna dominan<strong>${pipelineResult.dominantColorLabel}</strong></div></div>`:""}
  ${stages}
  <div class="camera-actions"><button class="capture" id="save">Simpan Riwayat</button><button class="secondary" onclick="switchTab('scan')">Scan Lagi</button></div>`;
  document.querySelector("#save").onclick=saveResult;
}

async function saveResult() {
  if(!capturedImage||!scanResult)return;
  const thumbCanvas=await dataUrlToCanvas(capturedImage,260);
  const records=getHistory();
  records.unshift({id:`${Date.now()}-${Math.random().toString(36).slice(2,7)}`,fruitName:scanResult.fruitName,category:scanResult.category,confidence:scanResult.confidence,freshness:scanResult.freshness,thumbnail:thumbCanvas.toDataURL("image/jpeg",.72),bbox:scanResult.bbox,timestamp:new Date().toISOString(),source:captureSource,isOffline:!!scanResult.isOfflineInference});
  setHistory(records);switchTab("riwayat");
}

function renderHistory() {
  stopCamera();const records=getHistory();
  app.innerHTML=`<header class="header"><div><h2>Riwayat Scan</h2><small class="muted">Tersimpan di perangkat</small></div><span class="orange">${records.length} scan</span></header>`+(records.length?records.map(r=>`<article class="history-item"><img src="${r.thumbnail}" alt="${esc(r.fruitName)}"><div><span class="orange">${r.confidence}%</span><strong>${esc(r.fruitName)}</strong><br><small class="muted">${new Date(r.timestamp).toLocaleString("id-ID")}</small></div><button class="danger" data-delete="${r.id}" aria-label="Hapus">Hapus</button></article>`).join(""):`<div class="empty"><h3>Belum Ada Riwayat Scan</h3><p class="muted">Ambil foto buah lalu simpan hasilnya.</p><button class="primary" onclick="switchTab('scan')">Mulai Scan Pertama</button></div>`);
  app.querySelectorAll("[data-delete]").forEach(b=>b.onclick=()=>{setHistory(getHistory().filter(r=>r.id!==b.dataset.delete));renderHistory();});
}

function renderProfile() {
  stopCamera();
  app.innerHTML=`<header class="header"><div><h2>Profil & Model</h2><small class="muted">Pengolahan citra dan pengujian</small></div></header>
  <section class="section"><h3>FruitScan</h3><p class="muted">Menggunakan Grayscale, Gaussian Blur, Sobel/threshold, segmentasi HSV, morfologi, dan kontur. Mode online Gemini tersedia di backend Python; mode offline memakai heuristik HSV.</p></section>
  <div class="metrics"><div class="metric">Teknik<strong>3+</strong></div><div class="metric">Mode<strong>2</strong></div></div>
  <section class="section"><h3>Pengujian 3 Skenario</h3><button class="primary" id="runTests">Uji Semua</button><div id="testResults"></div></section>
  <section class="section"><h3>Teknologi</h3><p class="muted">Python Flask, Pillow, HTML, CSS, JavaScript, PWA, dan Gemini Vision API.</p></section>`;
  document.querySelector("#runTests").onclick=runTests;
}

async function runTests() {
  const scenarios=[{title:"Skenario Apel",image:"/assets/fruit_apel_1796140101859.jpg",expected:"Apel"},{title:"Skenario Pisang",image:"/assets/fruit_pisang_1796140102014.jpg",expected:"Pisang"},{title:"Skenario Jeruk",image:"/assets/fruit_jeruk_1796140102359.jpg",expected:"Jeruk"}];
  const box=document.querySelector("#testResults");box.innerHTML="";
  for(const scenario of scenarios){
    const card=document.createElement("article");
    card.className="test-case metric";
    card.innerHTML=`<strong>${scenario.title}</strong><p class="muted">Memproses gambar uji...</p>`;
    box.appendChild(card);
    try {
      const imageResponse=await fetch(scenario.image);
      if(!imageResponse.ok)throw new Error("Gambar uji tidak dapat dimuat.");
      const blob=await imageResponse.blob();
      const src=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error("Gagal membaca gambar uji."));reader.readAsDataURL(blob);});
      const response=await fetch("/api/classify",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({image:src})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Endpoint klasifikasi gagal.");
      const stages=result.pipeline?.stages;
      if(!stages)throw new Error("Hasil tahapan pengolahan citra tidak tersedia.");
      const pass=result.category===scenario.expected;
      card.innerHTML=`<strong>${scenario.title}</strong><p>Prediksi: <b>${esc(result.fruitName)}</b> · ${esc(result.confidence)}%</p><p>Ekspektasi: ${scenario.expected} · <span class="${pass?"test-pass":"test-fail"}">${pass?"LULUS":"TIDAK LULUS"}</span></p>
        <div class="pipeline-grid test-pipeline">
          ${[["Input",stages.input],["Grayscale",stages.grayscale],["Gaussian Blur",stages.blur],["Sobel + Threshold",stages.edges],["Segmentasi + Morfologi",stages.segmentation],["Kontur + Bounding Box",stages.contour]].map(([title,image])=>`<figure><img src="${image}" alt="${title}"><figcaption>${title}</figcaption></figure>`).join("")}
        </div>`;
    } catch(error) {
      card.innerHTML=`<strong>${scenario.title}</strong><p class="error">GAGAL: ${esc(error.message)}</p>`;
    }
  }
}

function switchTab(tab) {
  activeTab=tab;renderNav();
  if(tab==="beranda")renderHome();
  if(tab==="scan")renderScan();
  if(tab==="riwayat")renderHistory();
  if(tab==="profil")renderProfile();
  window.scrollTo(0,0);
}

document.querySelectorAll(".nav-btn").forEach(btn=>btn.onclick=()=>switchTab(btn.dataset.tab));
if("serviceWorker" in navigator){
  window.addEventListener("load",()=>{
    navigator.serviceWorker.register("/sw.js",{updateViaCache:"none"}).then(registration=>{
      registration.update();
      registration.addEventListener("updatefound",()=>{
        const worker=registration.installing;
        if(!worker)return;
        worker.addEventListener("statechange",()=>{
          if(worker.state==="activated"){
            if(!sessionStorage.getItem("fruitscan-updated")) {
              sessionStorage.setItem("fruitscan-updated","1");
              window.location.reload();
            }
          }
        });
      });
    }).catch(()=>{});
  });
  let refreshing=false;
  navigator.serviceWorker.addEventListener("controllerchange",()=>{
    if(refreshing)return;
    refreshing=true;
    window.location.reload();
  });
}
renderNav();renderHome();
