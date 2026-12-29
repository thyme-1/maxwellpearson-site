"""Grows the halo: one half of a branching golden tree (space colonisation), mirrored in the browser.
Run from the repo root: python3 tools/grow_halo.py   (needs numpy, scipy)"""
import numpy as np
from scipy.spatial import cKDTree
rng=np.random.default_rng(11)
STEP,KILL,REACH=.02,.03,.2
def edge(a): # how far the halo reaches at angle a (0 = straight up, pi = down): a flame, tallest at the crown
    return 2.0+.62*np.exp(-(a/.5)**2)+.07*np.cos(a*16)
pts=[]
while len(pts)<15000:
    a=rng.random()*2.35; r=.72+(edge(a)-.72)*np.sqrt(rng.random())
    # petals: leave slim dark gaps so it reads as designed, not as noise
    if abs((a/.392+.5)%1-.5)<.03+.03*(r/2.5) and r>1.5 and a>.2: continue
    pts.append((np.sin(a)*r,np.cos(a)*r))
P=np.array(pts); P=P[P[:,0]>.012]
nodes=[];par=[]
for a in np.arange(.0,2.36,.36): nodes.append((np.sin(a)*.66,np.cos(a)*.66));par.append(-1)
D=[np.array(n)/np.linalg.norm(n) for n in nodes]
alive=np.ones(len(P),bool)
for it in range(400):
    T=cKDTree(np.array(nodes)); dist,ix=T.query(P[alive]); ok=dist<REACH
    if not ok.any(): break
    acc={}
    A=P[alive]
    for p,i,o in zip(A,ix,ok):
        if o: v=p-nodes[i]; acc.setdefault(i,[]).append(v/ (np.linalg.norm(v)+1e-9))
    new=0
    for i,vs in acc.items():
        v=np.sum(vs,0); v/=np.linalg.norm(v)+1e-9
        rad=np.array(nodes[i])/np.linalg.norm(nodes[i]); tan=np.array([rad[1],-rad[0]])
        v=v+.22*D[i]+.05*rad+.34*np.sin(np.linalg.norm(nodes[i])*7+i*.02)*tan; v/=np.linalg.norm(v)
        q=np.array(nodes[i])+v*STEP
        if q[0]<.004: q[0]=.004
        if T.query(q)[0]<STEP*.6: continue
        nodes.append(tuple(q));par.append(i);D.append(v);new+=1
    alive[np.where(alive)[0]]=cKDTree(np.array(nodes)).query(P[alive])[0]>KILL
    if not new or len(nodes)>9500: break
N=np.array(nodes);par=np.array(par);n=len(N)
first=np.full(n,-1)
for i in range(n-1,-1,-1):
    if par[i]>=0: first[par[i]]=i
k=(par>=0)&(first>=0)
for _ in range(6): N[k]=.5*N[k]+.25*N[par[k]]+.25*N[first[k]]
w=np.zeros(n);kids=np.bincount(par[par>=0],minlength=n);w[kids==0]=1
for i in range(n-1,-1,-1):
    if par[i]>=0:w[par[i]]+=w[i]
rad=.0026*w**.40
ln=np.zeros(n);g=np.zeros(n)
for i in range(n):
    if par[i]>=0: ln[i]=ln[par[i]]+STEP
t=ln/ln.max()
# depth: dish shape with each branch weaving
r=np.hypot(*N.T); z=np.zeros(n); ph=rng.random(n)*6.28
for i in range(n):
    if par[i]>=0: ph[i]=ph[par[i]] if kids[par[i]]==1 else ph[par[i]]+rng.normal()*1.2
z=-.10*(r-.66)**2+.07*np.sin(r*5+ph)*np.clip(r-.66,0,1)
print(n,kids.max(),t.max(),rad.max(),(kids==0).sum())
q=lambda a,s:np.round(a*s).astype(np.int16)
np.concatenate([q(N[:,0],8000),q(N[:,1],8000),q(z,8000),par.astype(np.int16),q(rad,400000),q(t,30000)]).tofile('assets/art/halo.bin')
