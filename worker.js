import {Position,Square,movableDirections,resolveMoveType,MoveType,judgeJishogiDeclaration,JishogiDeclarationRule} from 'tsshogi'
import lines from './book.json'

const book=new Map()
for(const line of lines){
 const prefix=[]
 for(const u of line.split(' ')){
  const key=prefix.join(' ')
  if(!book.has(key)) book.set(key,u)
  prefix.push(u)
 }
}
const types='- pawn lance knight silver bishop rook gold king promPawn promLance promKnight promSilver horse dragon'.split(' ')
const handTypes='pawn lance knight silver gold bishop rook'.split(' ')
const values=[0,100,300,330,450,800,950,550,0,560,550,550,550,1050,1200]
const value=t=>values[types.indexOf(t)] || 0
const colors=['black','white']
const sign=c=>c==='black'?1:-1

function legal(p){
 const moves=[]
 for(const from of p.board.listSquaresByColor(p.color)){
  const piece=p.board.at(from)
  for(const dir of movableDirections(piece)){
   const slide=resolveMoveType(piece,dir)===MoveType.LONG
   for(let to=from.neighbor(dir);to.valid;to=to.neighbor(dir)){
    const target=p.board.at(to)
    if(target?.color===p.color) break
    const m=p.createMove(from,to)
    if(p.isValidMove(m)) moves.push(m)
    if(p.isValidMove(m.withPromote())) moves.push(m.withPromote())
    if(target||!slide) break
   }
  }
 }
 for(const type of handTypes){
  if(!p.hand(p.color).count(type)) continue
  for(const to of Square.all){
   if(p.board.at(to)) continue
   const m=p.createMove(type,to)
   if(p.isValidMove(m)) moves.push(m)
  }
 }
 return moves
}

function evaluate(p){
 let total=0
 for(const c of colors){
  const king=p.board.findKing(c)
  for(const t of handTypes) total+=sign(c)*value(t)*p.hand(c).count(t)
  for(const sq of p.board.listSquaresByColor(c)){
   const t=p.board.at(sq).type
   let bonus=t==='king'?6*Math.abs(sq.file-5):4*(c==='black'?9-sq.rank:sq.rank-1)
   if((t==='gold'||t==='silver')&&Math.max(Math.abs(sq.file-king.file),Math.abs(sq.rank-king.rank))<=1) bonus+=35
   total+=sign(c)*(value(t)+bonus)
  }
 }
 return total
}

function choose(p,root,level){
 const deadline=performance.now()+[100,550,2000][level]
 const timeout=new Error('timeout')
 const priority=m=>value(m.capturedPieceType)+(m.promote?500:0)
 let best=root[0]
 function search(depth,alpha,beta,options){
  if(performance.now()>deadline) throw timeout
  if(!depth && !p.checked) return [sign(p.color)*evaluate(p)]
  const list=options||legal(p)
  if(!list.length) return [-30000-depth]
  if(!depth) return [sign(p.color)*evaluate(p)]
  list.sort((a,b)=>a===best?-1:b===best?1:priority(b)-priority(a))
  let score=-Infinity,pick
  for(const m of list){
   p.doMove(m,{ignoreValidation:true})
   let v
   try{v=-search(depth-1,-beta,-alpha)[0]}finally{p.undoMove(m)}
   if(v>score){score=v;pick=m}
   alpha=Math.max(alpha,v)
   if(alpha>=beta)break
  }
  return [score,pick]
 }
 for(let d=1;d<=[1,3,5][level];d++){
  try{best=search(d,-Infinity,Infinity,root)[1]}
  catch(e){if(e!==timeout)throw e;break}
 }
 return best.usi
}

self.onmessage=({data:{moves,level,ai}})=>{
 const p=new Position(),history=[]
 for(const u of moves){
  history.push({key:p.sfen,color:p.color,check:p.checked})
  if(!p.doMove(p.createMoveByUSI(u)))throw Error(u)
 }
 const list=legal(p)
 if(ai){
  const entry=book.get(moves.join(' '))
  return postMessage({move:list.some(m=>m.usi===entry)?entry:choose(p,list,level)})
 }
 let end=list.length?null:-1
 const repeats=history.filter(h=>h.key===p.sfen)
 if(repeats.length>=3){
  const cycle=history.slice(history.indexOf(repeats.at(-3)))
  const checked=colors.find(c=>cycle.every(h=>h.color!==c||h.check))
  end=checked?(checked===p.color?1:-1):0
 }else if(judgeJishogiDeclaration(JishogiDeclarationRule.GENERAL27,p,p.color)==='win')end=1
 const board=Array(81).fill(0)
 for(const s of p.board.listNonEmptySquares()){
  const a=p.board.at(s)
  board[9*(s.file-1)+s.rank-1]=types.indexOf(a.type)+(a.color==='white'?16:0)
 }
 const hands=colors.map(c=>handTypes.map(t=>p.hand(c).count(t)))
 postMessage({board,hands,score:evaluate(p),check:p.checked,end,legal:list.map(m=>m.usi)})
}
