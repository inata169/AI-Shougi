#!/usr/bin/env python3
import sys, time, threading
import cshogi as c

VALUE = [0,100,300,330,450,800,950,550,0,560,550,550,550,1050,1200]
BOOK = {}
for line in [
    '7g7f 3c3d 2g2f 8c8d 2f2e 8d8e 2e2d 2c2d 2h2d 8e8f 8g8f 8b8f',
    '2g2f 8c8d 2f2e 8d8e 6i7h 4a3b 2e2d 2c2d 2h2d 8e8f',
    '7g7f 8c8d 2g2f 8d8e 8h7g 3c3d 7g2b+ 3a2b',
    '7g7f 3c3d 6g6f 8c8d 7i7h 8d8e 8h7g',
    '7g7f 3c3d 2g2f 4c4d 2f2e 2b3c 3i4h 8b4b']:
    board = c.Board()
    for u in line.split():
        assert board.move_from_usi(u) in board.legal_moves, u
        BOOK.setdefault(board.zobrist_hash(), u)
        board.push_usi(u)

def evaluate(b):
    score = 0
    for side, hand in enumerate(b.pieces_in_hand):
        score += (1-2*side)*sum(x*y for x,y in zip(hand,[100,300,330,450,550,800,950]))
    kings = [divmod(b.king_square(i),9) for i in range(2)]
    for i,p in enumerate(b.pieces):
        if not p: continue
        side,t = divmod(p,16)
        x,y = divmod(i,9)
        k,r = kings[side]
        bonus = (y if side else 8-y)*4 if t != 8 else abs(x-4)*6
        if t in (4,7) and max(abs(k-x),abs(r-y))<=1: bonus += 35
        score += (1-2*side)*(VALUE[t]+bonus)
    return score

def result(b):
    if b.is_draw(256) in (c.REPETITION_DRAW,c.REPETITION_WIN,c.REPETITION_LOSE):
        return {c.REPETITION_WIN:1,c.REPETITION_LOSE:-1}.get(b.is_draw(256),0)
    if b.is_nyugyoku(): return 1
    if b.is_game_over(): return -1

def choose(b, depth, seconds, stop=None, book=True):
    moves=list(b.legal_moves)
    if b.is_nyugyoku(): return 'win'
    if not moves: return 'resign'
    if book and b.zobrist_hash() in BOOK: return BOOK[b.zobrist_hash()]
    deadline=time.monotonic()+seconds
    best=moves[0]
    def search(d,a,z):
        if time.monotonic()>=deadline or (stop and stop.is_set()): raise TimeoutError
        end=result(b)
        if end is not None: return end*(30000+d),None
        if not d: return evaluate(b)*(1-2*b.turn),None
        top=-40000
        for m in sorted(b.legal_moves,key=lambda m: (m==best, c.move_cap(m), c.move_is_promotion(m)),reverse=True):
            b.push(m)
            try: v=-search(d-1,-z,-a)[0]
            finally: b.pop()
            if v>top: top,pick=v,m
            a=max(a,v)
            if a>=z: break
        return top,pick
    for d in range(1,depth+1):
        try: _,pick=search(d,-40000,40000)
        except TimeoutError: break
        if pick: best=pick
    return c.move_to_usi(best)

def usi():
    b=c.Board()
    worker=None
    stop=threading.Event()
    def run(board,depth,seconds):
        print('bestmove',choose(board,depth,seconds,stop),flush=True)
    for line in sys.stdin:
        parts=line.split()
        if not parts: continue
        cmd=parts[0]
        if worker and cmd in ('stop','position','quit','go','usinewgame','gameover'):
            stop.set()
            worker.join()
            worker=None
        if cmd=='usi': print('id name Kinoniwa\nid author Kinoniwa\nusiok',flush=True)
        elif cmd=='isready': print('readyok',flush=True)
        elif cmd=='usinewgame': b.reset()
        elif cmd=='position': b.set_position(' '.join(parts[1:]))
        elif cmd=='go':
            def arg(key,default=0):
                return int(parts[parts.index(key)+1]) if key in parts else default
            color='w' if b.turn else 'b'
            budget=arg('movetime') or arg('byoyomi')+arg(color+'inc')+arg(color+'time')//40
            stop.clear()
            worker=threading.Thread(target=run,args=(b.copy(),arg('depth',8),max(.001,(budget or 1200)/1000-.05)))
            worker.start()
        elif cmd=='quit': break

if __name__=='__main__': usi()
