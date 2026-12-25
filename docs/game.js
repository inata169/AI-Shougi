const ranks='abcdefghi', kanji='一二三四五六七八九', names=' 歩香桂銀角飛金玉と杏圭全馬龍', drops='PLNSGBR'
const logBox=document.querySelector('#history')
let moves=[], labels=[], state, selected='',tip='', busy=true,over='',pending=''
const index=s=>(+s[0]-1)*9+ranks.indexOf(s[1])
function label(u){
 const piece=u[1]=='*'?'歩香桂銀金角飛'[drops.indexOf(u[0])]:names[state.board[index(u)]%16]
 return '０１２３４５６７８９'[u[2]]+kanji[ranks.indexOf(u[3])]+piece+(u[4]?'成':u[1]=='*'?'打':'')
}
function draw(){
 const n=moves.length,turn=n%2
 let html=''
 for(let y=0;y<9;y++)for(let x=9;x;x--){
  const s=x+ranks[y], p=state.board[index(s)],t=p%16
  const targets=selected&&state.legal.some(u=>u.startsWith(selected+s))&&(!tip||tip.startsWith(selected+s))
  const cls=[selected===s?'selected':'',targets?'target':'',moves.at(-1)?.slice(2,4)==s?'last':'',[7,4].includes(x)&&[2,5].includes(y)?'dot':''].join(' ')
  html+='<button aria-label="'+x+kanji[y]+names[t]+'" data-pos="'+s+'" class="cell '+cls+'">'+
   (!y?'<small class="file">'+x+'</small>':'')+(x===1?'<small class="rank">'+kanji[y]+'</small>':'')+
   (p?'<div class="wrap '+(p>16?'enemy':'')+'"><div class="piece '+(t>8?'red':'')+'">'+(p===24?'王':names[t])+'</div></div>':'')+'</button>'
 }
 grid.innerHTML=html
 players.innerHTML=[1,0].map(i=>{
  const hand=state.hands[i].map((v,k)=>v?'<button class="'+(selected==drops[k]+'*'?'selected':'')+'" '+(i?'disabled':'data-pos="'+drops[k]+'*"')+'>'+'歩香桂銀金角飛'[k]+(v>1?v:'')+'</button>':'').join('')
  const badge=over?(!i?over:''):turn===i?(state.check?'王手':i?'思考中':tip?label(tip):'手番'):''
  return '<article><div class="art"></div><div class="player"><small>'+(i?'△ 後手':'▲ 先手')+'</small><b>'+(i?'棋ノ庭 AI':'あなた')+'</b><span></span>'+(badge?'<em>'+badge+'</em>':'')+'</div><div class="hand"><small>持ち駒</small><div class="tray">'+(hand||'なし')+'</div></div></article>'
 }).join('')
 const v=state.score
 score.textContent=(v>0?'+':'')+v
 fill.style.width=50+48*Math.tanh(v/900)+'%'
 evalText.textContent=Math.abs(v)<100?'互角':(v>0?'先手':'後手')+'有利'
 count.textContent=n+' 手'
 logBox.innerHTML=labels.map((l,i)=>'<div>'+(i+1)+'　 '+(i%2?'△':'▲')+' '+l+'</div>').join('')||'<p>まだ指し手がありません</p>'
 logBox.scrollTop=logBox.scrollHeight
 undo.disabled=busy||!n
 save.disabled=!n
 resign.disabled=hint.disabled=busy||!!over
}
const engine=new Worker('./worker.js')
function api(ai=false){
 return new Promise((resolve,reject)=>{
  engine.onmessage=e=>resolve(e.data)
  engine.onerror=reject
  engine.postMessage({moves,ai,level:level.selectedIndex})
 })
}
function add(u){labels.push(label(u));moves.push(u)}
async function refresh(u){
 busy=true;selected=tip=over=''
 undo.disabled=resign.disabled=hint.disabled=true
 if(u)add(u)
 try{
  while(true){
   state=await api()
   if(state.end!==null){
    over=state.end===0?'千日手':(state.end===1)===(moves.length%2===0)?'あなたの勝ち':'AIの勝ち'
    break
   }
   if(!(moves.length%2))break
   draw()
   const [reply]=await Promise.all([api(true),new Promise(r=>setTimeout(r,550))])
   add(reply.move)
  }
 }catch{alert('局面の計算に失敗しました。再読み込みしてください。');return}
 busy=false;draw()
}
document.addEventListener('click',e=>{
 const s=e.target.closest('[data-pos]')?.dataset.pos
 if(!s||busy||over)return
 const options=selected?state.legal.filter(u=>u.startsWith(selected+s)):[]
 if(options.length===2){pending=selected+s;promote.showModal()}
 else if(options.length)refresh(options[0])
 else{tip='';selected=selected!==s&&state.legal.some(u=>u.startsWith(s))?s:'';draw()}
})
function finish(s){promote.close();refresh(pending+s)}
function back(){moves.splice(-2);labels.splice(-2);refresh()}
function restart(){if(!busy&&(!moves.length||over||confirm('現在の対局を終了しますか？'))){moves=[];labels=[];refresh()}}
function giveUp(){if(confirm('投了しますか？')){over='AIの勝ち';selected=tip='';draw()}}
async function suggest(){
 busy=true;draw()
 try{tip=(await api(true)).move;selected=tip.slice(0,2)}
 catch{alert('ヒントを取得できませんでした')}
 busy=false;draw()
}
function saveGame(){
 const a=document.createElement('a')
 a.href='data:text/plain;charset=utf-8,'+encodeURIComponent('position startpos moves '+moves.join(' '))
 a.download='kinoniwa.usi.txt';a.click()
}
refresh()
