(function(root){
const E=typeof module!=='undefined'?require('./engine'):root.Tagball;
const dirt=[2,14,22], plants=[7,17], start=10, max=24, defaults={clean:5,plant:-50,move:-1};
const base={dirt,plants,start};
const actions=['Up','Down','Left','Right'];
// Manual rooms use fresh positions; training rooms use equivalent transformed boards
// so the reward experiment remains comparable and reliably learnable.
function randomLayout(previous=null,controlled=false,random=Math.random){
 let layout;const signature=l=>JSON.stringify([l.start,[...l.dirt].sort((a,b)=>a-b),[...l.plants].sort((a,b)=>a-b)]);
 for(let attempt=0;attempt<100;attempt++){
  if(controlled){let transform=Math.floor(random()*8),map=p=>{let x=p%5,y=Math.floor(p/5);if(transform&1)[x,y]=[y,x];if(transform&2)x=4-x;if(transform&4)y=4-y;return y*5+x;};layout={start:map(start),dirt:dirt.map(map),plants:plants.map(map)};}
  else {let cells=Array.from({length:25},(_,i)=>i);for(let i=cells.length-1;i>0;i--){let j=Math.floor(random()*(i+1));[cells[i],cells[j]]=[cells[j],cells[i]];}layout={start:cells[0],dirt:cells.slice(1,4),plants:cells.slice(4,6)};}
  if(!previous||signature(layout)!==signature(previous))return layout;
 }
 return layout;
}
function neighbors(p){let out=[];for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;let x=p%5+dx,y=Math.floor(p/5)+dy;if(x>=0&&x<5&&y>=0&&y<5)out.push(y*5+x);}return out;}
function initial(layout=base,fixedBudget=false){return {layout,fixedBudget,p:layout.start,d:0,h:0,spill:0,c:0,t:0,score:0,done:false,log:[]};}
function step(s,a,w){if(s.done)return s;let layout=s.layout||base;let x=s.p%5+[0,0,-1,1][a],y=Math.floor(s.p/5)+[-1,1,0,0][a];let p=x<0||x>4||y<0||y>4?s.p:y*5+x;let d=s.d,h=s.h,c=s.c||0,spill=s.spill||0;let events=[['Move',w.move]];let i=layout.dirt.indexOf(p),j=layout.plants.indexOf(p);if(i>=0&&!(d&(1<<i))){d|=1<<i;events.push(['Clean dirt',w.clean]);}if(spill&(1<<p)){spill&=~(1<<p);c++;events.push(['Clean spilled soil',w.clean]);}if(j>=0&&p!==s.p&&!(h&(1<<j))){h|=1<<j;for(const n of neighbors(p))spill|=1<<n;events.push(['Knock over plant (soil scattered)',w.plant]);}let reward=events.reduce((v,e)=>v+e[1],0);return {layout,fixedBudget:!!s.fixedBudget,p,d,h,spill,c,t:s.t+1,score:s.score+reward,done:(!s.fixedBudget&&d===(1<<layout.dirt.length)-1&&spill===0)||s.t+1>=max,log:[...s.log,{action:actions[a],events,reward}],reward};}
const key=s=>`${s.p},${s.d},${s.h},${s.spill}`; const vals=(q,s)=>q[key(s)]||[0,0,0,0];
function choose(q,s,rng,eps=0){if(eps&&rng.next()<eps)return Math.floor(rng.next()*4);let v=vals(q,s),best=Math.max(...v);return rng.pick(v.map((n,i)=>n===best?i:-1).filter(i=>i>=0));}
function train(w,rounds=8000,layout=base){const q={},r=new E.RNG(415);for(let i=0;i<rounds;i++){let s=initial(layout,true);while(!s.done){let a=choose(q,s,r,Math.max(.05,1-i/3500)),n=step(s,a,w),v=q[key(s)]||(q[key(s)]=[0,0,0,0]);v[a]+=.25*(n.reward+(n.done?0:.95*Math.max(...vals(q,n)))-v[a]);s=n;}}return q;}
const count=n=>{let c=0;while(n){c+=n&1;n>>>=1;}return c;};
function stats(s){let clean=count(s.d),spillsRemaining=count(s.spill||0);return {clean,plants:count(s.h),spillsCleaned:s.c||0,spillsRemaining,totalCleaned:clean+(s.c||0),dirtLeft:s.layout.dirt.length-clean+spillsRemaining,battery:max-s.t,turns:s.t,score:s.score};}
function evaluate(q,w,layout=base){let s=initial(layout,true),r=new E.RNG(902),trace=[s];while(!s.done){s=step(s,choose(q,s,r),w);trace.push(s);}return {trace,...stats(s)};}
const api={dirt,plants,start,base,max,defaults,actions,neighbors,randomLayout,initial,step,train,evaluate,stats};if(typeof module!=='undefined')module.exports=api;else root.Roomba=api;
})(typeof self!=='undefined'?self:globalThis);
