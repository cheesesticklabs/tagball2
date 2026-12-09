/* Tagball: shared, deterministic game and genuine tabular Q-learning. */
(function (root) {
  'use strict';
  const VERSION = '2.0.0', PROTOCOL = 'tagball-10x10-v1';
  const WALLS = [22,23,26,27,42,47,52,57,72,73,76,77];
  const FREE = Array.from({length:100},(_,i)=>i).filter(i=>!WALLS.includes(i));
  const ACTIONS = ['Up','Down','Left','Right','Stay'];
  const DEFAULTS = {catch:100,closer:2,farther:-2,invalid:-5,move:-1,stay:-1,timeout:-10};
  const PARAMS = {alpha:0.2,gamma:0.95,minEpsilon:0.05,maxTurns:60};
  class RNG {
    constructor(seed=12345) { this.state = seed >>> 0; }
    next() { let t=this.state=(this.state+0x6D2B79F5)>>>0; t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61); return ((t^(t>>>14))>>>0)/4294967296; }
    pick(items) { return items[Math.floor(this.next()*items.length)]; }
  }
  const distance=(a,b)=>Math.abs(a%10-b%10)+Math.abs(Math.floor(a/10)-Math.floor(b/10));
  function destination(p,a) {
    const x=p%10,y=Math.floor(p/10), dx=[0,0,-1,1,0][a],dy=[-1,1,0,0,0][a];
    if(x+dx<0||x+dx>9||y+dy<0||y+dy>9)return p;
    const n=(y+dy)*10+x+dx; return WALLS.includes(n)?p:n;
  }
  function round(rng) { let c=rng.pick(FREE),r=rng.pick(FREE); while(r===c)r=rng.pick(FREE); return {c,r,turn:0,done:false,caught:false}; }
  // Exact remaining time is observed: the finite-horizon environment is Markov.
  const key=s=>`${s.c},${s.r},${60-s.turn}`;
  function values(model,s) { return model.q[key(s)] || [0,0,0,0,0]; }
  function action(model,s,rng,epsilon=0) {
    if(epsilon>0&&rng.next()<epsilon)return Math.floor(rng.next()*5);
    const v=values(model,s),best=Math.max(...v); return rng.pick(v.map((x,i)=>x===best?i:-1).filter(i=>i>=0));
  }
  function transition(s,a,rewards,runnerRng) {
    if(s.done)throw Error('Round has ended');
    const n={...s,turn:s.turn+1},events=[],before=distance(s.c,s.r);
    const add=(type)=>events.push({type,value:rewards[type]});
    n.c=destination(s.c,a);
    if(a===4)add('stay'); else if(n.c===s.c)add('invalid'); else {
      add('move'); const change=distance(n.c,s.r)-before;
      if(change<0)add('closer'); if(change>0)add('farther');
    }
    n.caught=n.c===n.r;
    // A slow, seeded random walker moves every third turn; never learns.
    if(!n.caught&&n.turn%3===0) {
      const valid=[0,1,2,3,4].filter(a=>a===4||destination(n.r,a)!==n.r);
      n.r=destination(n.r,runnerRng.pick(valid)); n.caught=n.c===n.r;
    }
    n.done=n.caught||n.turn>=60;
    if(n.caught)add('catch'); else if(n.done)add('timeout');
    return {state:n,events,reward:events.reduce((sum,e)=>sum+e.value,0)};
  }
  function createModel(seed=123) { return {q:{},parameters:{...PARAMS,initialEpsilon:1,decayRounds:600},rounds:0,turns:0,epsilon:1,seed:seed>>>0,rngState:seed>>>0,history:[],checkpoints:[]}; }
  function statistics() { return {rounds:0,catches:0,timeouts:0,catchTurns:0,totalReward:0,invalid:0,move:0,stay:0,closer:0,farther:0}; }
  function accumulate(stats,s,total,events) {
    stats.rounds++; stats.catches+=Number(s.caught); stats.timeouts+=Number(!s.caught); if(s.caught)stats.catchTurns+=s.turn; stats.totalReward+=total;
    for(const [k,v] of Object.entries(events))if(k in stats)stats[k]+=v;
  }
  function summarize(stats) { return {...stats,catchRate:100*stats.catches/stats.rounds,avgTurns:stats.catches?stats.catchTurns/stats.catches:null,avgReward:stats.totalReward/stats.rounds}; }
  function train(model,rewards,count,startState=null) {
    const rng=new RNG(model.rngState),stats=statistics();
    for(let i=0;i<count;i++) {
      let s=startState?{...startState}:round(rng),total=0,events={};
      while(!s.done) {
        const a=action(model,s,rng,model.epsilon),t=transition(s,a,rewards,rng),k=key(s);
        const v=model.q[k]||(model.q[k]=[0,0,0,0,0]);
        const target=t.reward+(t.state.done?0:PARAMS.gamma*Math.max(...values(model,t.state)));
        v[a]+=PARAMS.alpha*(target-v[a]);
        for(const e of t.events)events[e.type]=(events[e.type]||0)+1;
        total+=t.reward; model.turns++; s=t.state;
      }
      model.rounds++; model.epsilon=Math.max(PARAMS.minEpsilon,Math.exp(-model.rounds/600));
      accumulate(stats,s,total,events);
    }
    model.rngState=rng.state; return summarize(stats);
  }
  function evaluate(model,rewards,count=100) {
    const stats=statistics();
    for(let i=0;i<count;i++) {
      const setup=new RNG(910000+i*97),runner=new RNG(410000+i*131),policy=new RNG(710000+i*173);
      let s=round(setup),total=0,events={};
      while(!s.done) {
        const t=transition(s,action(model,s,policy),rewards,runner);
        for(const e of t.events)events[e.type]=(events[e.type]||0)+1;
        total+=t.reward;s=t.state;
      }
      accumulate(stats,s,total,events);
    }
    return {...summarize(stats),protocol:PROTOCOL,trainingRounds:model.rounds};
  }
  const api={VERSION,PROTOCOL,WALLS,FREE,ACTIONS,DEFAULTS,PARAMS,RNG,distance,destination,round,key,values,action,transition,createModel,train,evaluate};
  if(typeof module!=='undefined')module.exports=api; else root.Tagball=api;
})(typeof self!=='undefined'?self:globalThis);
