
// ======= Fonte de dados =======
const TARGETS=["USD","EUR","BTC","ETH","SOL","MATIC","BNB"]; 
const FIAT_OPEN_API="https://open.er-api.com/v6/latest"; 
const BINANCE_TICKER="https://api.binance.com/api/v3/ticker/price"; 

// ======= Helpers =======
const $=q=>document.querySelector(q);
const $$=q=>Array.from(document.querySelectorAll(q));
const updatedTxt=$("#updatedTxt");
const baseSel=$("#baseCode");
const baseInp=$("#baseAmount");
const drawer=$("#drawer");

// ======= Tabs =======
const convSection=$("#convSection");
const calcSection=$("#calcSection");
$("#tabConv").addEventListener('click',()=>switchTab('conv'));
$("#tabCalc").addEventListener('click',()=>switchTab('calc'));
function switchTab(t){
  $$('#tabConv, #tabCalc').forEach(b=>b.classList.remove('active'));
  if(t==='calc'){ $("#tabCalc").classList.add('active'); convSection.classList.add('hidden'); calcSection.classList.remove('hidden'); }
  else{ $("#tabConv").classList.add('active'); calcSection.classList.add('hidden'); convSection.classList.remove('hidden'); }
}

// ======= Menu lateral =======
$("#menuBtn").addEventListener('click',()=>{
  drawer.classList.toggle('open');
  drawer.setAttribute('aria-hidden', drawer.classList.contains('open')? 'false':'true');
});

document.addEventListener('click',(e)=>{
  if(drawer.classList.contains('open')){
    const within=drawer.contains(e.target) || e.target.id==='menuBtn';
    if(!within) drawer.classList.remove('open');
  }
});

// ======= Conversor =======
function parseAmt(){
  let v=baseInp.value.trim();
  if(!v) return 0;
  v=v.replace(/\./g,'').replace(',', '.');
  return parseFloat(v)||0;
}

function fmt(v){
  if(v==null||isNaN(v)) return '—';
  const abs=Math.abs(v), max=abs>=1?2:6;
  return new Intl.NumberFormat('pt-BR',{maximumFractionDigits:max}).format(v);
}

async function fetchFiat(){
  try{
    const [u,e]=await Promise.all([
      fetch(`${FIAT_OPEN_API}/USD`).then(r=>r.json()),
      fetch(`${FIAT_OPEN_API}/EUR`).then(r=>r.json())
    ]);
    return {USD:u?.rates?.BRL,EUR:e?.rates?.BRL}; // R[x] = BRL por 1 x
  }catch{ return {}; }
}

async function binancePrice(symbol){
  const r=await fetch(`${BINANCE_TICKER}?symbol=${symbol}`);
  if(!r.ok) throw new Error('binance');
  const d=await r.json();
  return parseFloat(d.price);
}

async function fetchCryptoBRL(){
  const pairs={BTC:'BTCUSDT',ETH:'ETHUSDT',SOL:'SOLUSDT',MATIC:'MATICUSDT',BNB:'BNBUSDT'};
  const out={};
  let usdtbrl;
  try{ usdtbrl=await binancePrice('USDTBRL'); }
  catch{ const inv=await binancePrice('BRLUSDT'); usdtbrl=1/inv; }
  for(const [k,sym] of Object.entries(pairs)){
    const p=await binancePrice(sym);
    out[k]=p*usdtbrl; // R[k] = BRL por 1 k
  }
  return out;
}

async function refresh(){
  const base=baseSel.value;
  const amt=parseAmt();
  updatedTxt.textContent='Atualizando...';

  const [fiat,crypto]=await Promise.all([fetchFiat(),fetchCryptoBRL()]);
  const R={...fiat,...crypto,BRL:1}; // R[x] = BRL por 1 x

  TARGETS.forEach(code=>{
    const R_to=R[code];
    const R_from=R[base] ?? 1;
    const el=document.getElementById(`val-${code}`);
    if(!el) return;
    if(!R_to||!R_from){ el.textContent='—'; return; }
    // conversão correta: target = amt * (R_from / R_to)
    const val = amt * (R_from / R_to);
    el.textContent = fmt(val);
  });

  updatedTxt.textContent='Atualizado: '+ new Date().toLocaleString();
}

// Promover moeda a base ao tocar na lista
$('#targets').addEventListener('click', (e)=>{
  const row = e.target.closest('.row');
  if(!row) return;
  const code = row.getAttribute('data-code');
  const shown = row.querySelector('.value')?.textContent || '0';
  const v = parseFloat(shown.replace(/\./g,'').replace(',', '.')) || 0;
  baseSel.value = code;      // muda base para a moeda clicada
  baseInp.value = v ? (new Intl.NumberFormat('pt-BR',{maximumFractionDigits:6}).format(v)) : '1'; // usa o valor exibido como novo amount
  refresh();
});

// keypad do conversor
function applyKey(k){
  let v=baseInp.value;
  if(k==='C'){ baseInp.value=''; refresh(); return; }
  if(k==='B'){ baseInp.value=v.slice(0,-1); refresh(); return; }
  if(k===','){
    if(!v.includes(',') && !v.includes('.')) baseInp.value=(v||'0')+',';
    refresh(); return;
  }
  if(k==='R'){
    baseSel.value = baseSel.value==='BRL' ? 'USD' : 'BRL';
    refresh(); return;
  }
  if(k==='OP'){ switchTab('calc'); return; } // abre a calculadora completa
  // números
  baseInp.value = v + k;
  refresh();
}

$$('.keypad button').forEach(b=>b.addEventListener('click',()=>applyKey(b.dataset.k || b.textContent.trim())));

baseSel.addEventListener('change', refresh);
baseInp.addEventListener('input', refresh);

setInterval(refresh, 15000);
refresh();

// ======= Calculadora (aba 2) =======
let calcExpr='';
const calcExprEl=$('#calcExpr');
const calcResultEl=$('#calcResult');

function calcRender(){
  calcExprEl.textContent = calcExpr || '0';
  try{
    const norm = (calcExpr||'0').replace(/,/g,'.');
    // bloqueia eval: usa Function de forma controlada
    const res = Function(`"use strict";return (${norm})`)();
    const out = isFinite(res)? res : 0;
    calcResultEl.textContent = '= ' + new Intl.NumberFormat('pt-BR',{maximumFractionDigits:6}).format(out);
  }catch{ calcResultEl.textContent='= 0'; }
}

function calcKey(k){
  if(k==='C'){ calcExpr=''; return calcRender(); }
  if(k==='<-'){ calcExpr=calcExpr.slice(0,-1); return calcRender(); }
  if(k===','){ if(!/[,\.][^,\.]*$/.test(calcExpr)) calcExpr += (calcExpr? ',':'0,'); return calcRender(); }
  if(['+','-','*','/'].includes(k)){
    if(!calcExpr) calcExpr='0';
    calcExpr += k; return calcRender();
  }
  // números
  calcExpr += k; calcRender();
}

$$('.calc-grid button').forEach(b=>{
  const k=b.getAttribute('data-c');
  if(!k) return;
  b.addEventListener('click',()=>calcKey(k));
});

$('#applyAdd').addEventListener('click',()=>{
  const val = parseFloat((calcResultEl.textContent||'0').replace(/[^0-9,\.\-]/g,'').replace('.', '').replace(',', '.')) || 0;
  const current = parseAmt();
  const newV = current + val;
  baseInp.value = new Intl.NumberFormat('pt-BR',{maximumFractionDigits:6}).format(newV);
  switchTab('conv');
  refresh();
});

$('#applySet').addEventListener('click',()=>{
  const val = parseFloat((calcResultEl.textContent||'0').replace(/[^0-9,\.\-]/g,'').replace('.', '').replace(',', '.')) || 0;
  baseInp.value = new Intl.NumberFormat('pt-BR',{maximumFractionDigits:6}).format(val);
  switchTab('conv');
  refresh();
});
