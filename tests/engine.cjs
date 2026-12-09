'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{webcrypto}=require('node:crypto');
const E=require('../engine.js');let passed=0;
async function test(name,fn){let timeout;try{await Promise.race([Promise.resolve().then(fn),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Timed out: '+name)),20000);})]);passed++;console.log('PASS',name);}finally{clearTimeout(timeout);}}
(async()=>{
await test('Map is connected, and all actions respect boundaries and obstacles',()=>{
 const seen=new Set([0]),queue=[0];while(queue.length){const p=queue.shift();for(let a=0;a<4;a++){const n=E.destination(p,a);if(!seen.has(n)){seen.add(n);queue.push(n);}}}assert.equal(seen.size,E.FREE.length);
 for(const p of E.FREE)for(let a=0;a<5;a++){const n=E.destination(p,a);assert.ok(E.FREE.includes(n));assert.ok(E.distance(p,n)<=1);}assert.equal(E.destination(0,0),0);assert.equal(E.destination(0,2),0);assert.equal(E.destination(12,1),12);
});
await test('Starting configurations always contain distinct valid positions',()=>{const rng=new E.RNG(42);for(let i=0;i<10000;i++){const s=E.round(rng);assert.notEqual(s.c,s.r);assert.ok(E.FREE.includes(s.c)&&E.FREE.includes(s.r));assert.equal(s.turn,0);}});
await test('Reward events distinguish valid movement, walls, and voluntary stay',()=>{
 const rng=new E.RNG(1),s={c:0,r:9,turn:0,done:false,caught:false};
 const close=E.transition(s,3,E.DEFAULTS,rng);assert.equal(close.reward,1);assert.deepEqual(close.events.map(e=>e.type),['move','closer']);
 const invalid=E.transition(s,0,E.DEFAULTS,rng);assert.equal(invalid.reward,-5);assert.deepEqual(invalid.events.map(e=>e.type),['invalid']);
 assert.equal(E.transition(s,4,E.DEFAULTS,rng).reward,-1);
 assert.equal(E.transition({...s,c:1},2,E.DEFAULTS,rng).reward,-3);
});
await test('Runner moves every third turn without adding distance rewards',()=>{const s={c:0,r:55,turn:2,done:false,caught:false};const t=E.transition(s,4,E.DEFAULTS,new E.RNG(17));assert.deepEqual(t.events.map(e=>e.type),['stay']);assert.equal(t.reward,-1);assert.equal(E.transition({...s,turn:0},4,E.DEFAULTS,new E.RNG(17)).state.r,55);});
await test('Capture before and after runner movement, final-turn capture, and timeouts',()=>{
 const s={c:0,r:1,turn:59,done:false,caught:false},rng=new E.RNG(8);const caught=E.transition(s,3,E.DEFAULTS,rng);assert.equal(caught.state.caught,true);assert.equal(caught.reward,101);assert.equal(caught.events.filter(e=>e.type==='catch').length,1);assert.ok(!caught.events.some(e=>e.type==='timeout'));assert.throws(()=>E.transition(caught.state,4,E.DEFAULTS,rng));
 const timeout=E.transition({...s,r:99},4,E.DEFAULTS,rng);assert.equal(timeout.state.turn,60);assert.equal(timeout.state.done,true);assert.equal(timeout.reward,-11);
 let found=false;for(let seed=0;seed<100;seed++){const t=E.transition({c:0,r:1,turn:2,done:false,caught:false},4,E.DEFAULTS,new E.RNG(seed));if(t.state.caught){found=true;assert.equal(t.reward,99);break;}}assert.ok(found);
});
await test('State includes remaining turns and thereby runner movement phase',()=>{assert.notEqual(E.key({c:0,r:1,turn:0}),E.key({c:0,r:1,turn:1}));});
await test('Untrained actions break ties randomly, without a pursuit policy',()=>{const m=E.createModel(),rng=new E.RNG(3),s={c:0,r:1,turn:0};assert.equal(Object.keys(m.q).length,0);const actions=new Set(Array.from({length:100},()=>E.action(m,s,rng)));assert.equal(actions.size,5);assert.equal(Object.keys(m.q).length,0);});
await test('Training learns nonzero values; terminal update does not bootstrap',()=>{const m=E.createModel(42),withTerminalValues=E.createModel(42);for(const c of E.FREE)for(const r of E.FREE)withTerminalValues.q[`${c},${r},0`]=[1e6,1e6,1e6,1e6,1e6];E.train(m,E.DEFAULTS,1);E.train(withTerminalValues,E.DEFAULTS,1);assert.equal(m.rounds,1);assert.ok(Object.values(m.q).some(v=>v.some(x=>x!==0)));for(const [k,v] of Object.entries(m.q)){assert.equal(v.filter(x=>x!==0).length,1);assert.deepEqual(v,withTerminalValues.q[k]);}assert.ok(Object.keys(m.q).some(k=>k.endsWith(',1')));});
await test('Additional training and save/resume reproduce an uninterrupted run',()=>{const a=E.createModel(10),b=E.createModel(10);E.train(a,E.DEFAULTS,300);E.train(b,E.DEFAULTS,100);const resumed=JSON.parse(JSON.stringify(b));E.train(resumed,E.DEFAULTS,200);assert.deepEqual(resumed,a);});
await test('Evaluation and watching never mutate the model or its counters',()=>{const m=E.createModel();E.train(m,E.DEFAULTS,100);const before=JSON.stringify(m),first=E.evaluate(m,E.DEFAULTS);assert.deepEqual(E.evaluate(m,E.DEFAULTS),first);let s=E.round(new E.RNG(10)),rng=new E.RNG(11);while(!s.done)s=E.transition(s,E.action(m,s,rng),E.DEFAULTS,rng).state;assert.equal(JSON.stringify(m),before);assert.equal(first.catches+first.timeouts,100);assert.equal(first.catchRate,first.catches);assert.ok(first.avgTurns===null||first.avgTurns>=1);});
await test('Zero catches produce N/A average, and catch rate is independent of rewards',()=>{const m=E.createModel(),a=E.evaluate(m,E.DEFAULTS),b=E.evaluate(m,{...E.DEFAULTS,catch:-100,stay:100});assert.equal(a.catchRate,b.catchRate);assert.notEqual(a.avgReward,b.avgReward);
 // Deliberately evasive test fixture; no such policy is used in the application.
 for(let i=0;i<100;i++){let s=E.round(new E.RNG(910000+i*97));const runner=new E.RNG(410000+i*131);while(!s.done){const scores=E.ACTIONS.map((_,a)=>E.distance(E.destination(s.c,a),s.r));const action=scores.indexOf(Math.max(...scores));m.q[E.key(s)]=scores.map((_,a)=>a===action?1:0);s=E.transition(s,action,E.DEFAULTS,runner).state;}}
 const result=E.evaluate(m,E.DEFAULTS);assert.equal(result.catches,0);assert.equal(result.avgTurns,null);assert.equal(result.timeouts,100);
});
const trials=[];
await test('Multiple independent training seeds show measured learning',()=>{for(const seed of [123,456,789]){const m=E.createModel(seed),baseline=E.evaluate(m,E.DEFAULTS).catchRate;E.train(m,E.DEFAULTS,1000);const at1000=E.evaluate(m,E.DEFAULTS).catchRate;E.train(m,E.DEFAULTS,4000);const at5000=E.evaluate(m,E.DEFAULTS).catchRate;E.train(m,E.DEFAULTS,5000);const at10000=E.evaluate(m,E.DEFAULTS).catchRate;trials.push({seed,baseline,at1000,at5000,at10000});assert.ok(at5000>baseline+20);assert.ok(at10000>baseline+40);}console.table(trials);});
await test('Counterproductive reward functions produce different measured behavior',()=>{const good=E.createModel(),odd=E.createModel(),bad={...E.DEFAULTS,catch:0,closer:0,farther:0,stay:20};E.train(good,E.DEFAULTS,5000);E.train(odd,bad,5000);const a=E.evaluate(good,E.DEFAULTS),b=E.evaluate(odd,bad);assert.notEqual(a.catchRate,b.catchRate);assert.ok(b.stay>a.stay);console.log('Default catch rate:',a.catchRate,'stay-reward catch rate:',b.catchRate,'stationary actions:',a.stay,'vs',b.stay);});
await test('Shipped worker trains, reports progress, restores checkpoints and reports errors',()=>{
 const messages=[];
 const context={Tagball:E,Roomba:require('../roomba'),importScripts(){},self:{postMessage(data){messages.push(data);}}};
 vm.createContext(context);vm.runInContext(fs.readFileSync(require.resolve('../worker.js'),'utf8'),context);
 const send=data=>{messages.length=0;context.self.onmessage({data});assert.ok(messages.length,'Worker must respond');return messages.at(-1);};
 const trained=send({kind:'tag',rewards:E.DEFAULTS});assert.equal(trained.ok,true);assert.equal(trained.model.rounds,5000);assert.equal(messages.filter(m=>m.progress).length,20);assert.equal(messages.at(-2).progress,5000);
 const first=send({kind:'stage',rewards:E.DEFAULTS,rounds:100});assert.equal(first.ok,true);assert.equal(first.result.rounds,100);
 const next=send({kind:'stage',rewards:E.DEFAULTS,model:first.model,rounds:200});assert.equal(next.model.rounds,200);
 const restored=send({kind:'stage',rewards:E.DEFAULTS,rounds:200});assert.deepEqual(restored.model,next.model);
 const invalid=send({kind:'stage',rewards:E.DEFAULTS,model:next.model,rounds:100});assert.equal(invalid.ok,false);assert.match(invalid.error,/checkpoint/);
 const room=send({kind:'room',rewards:require('../roomba').defaults});assert.equal(room.ok,true);assert.equal(room.result.trace.length,25);
});

console.log(passed+' engine checks passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});

// Incremental practice: exact same state, fixed rewards, continuous Q-learning.
{
 const assert=require('node:assert/strict'),E=require('../engine.js');
 const start=E.round(new E.RNG(29)),m=E.createModel(123),w={...E.DEFAULTS},history=[];
 for(let i=0;i<3;i++){E.train(m,w,100,start);history.push([...E.values(m,start)]);}
 assert.equal(m.rounds,300);assert.notDeepEqual(history[0],history[2]);assert.deepEqual(w,E.DEFAULTS);
 const restored=E.createModel(123);E.train(restored,w,300,start);assert.deepEqual(restored,m);
 console.log('PASS cumulative 100-round training and deterministic restoration');
}
