'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const E=require('../engine'),R=require('../roomba');
const source=fs.readFileSync(require.resolve('../app.js'),'utf8');
function boot(saved, failSave=false){
 const elements=new Map(),get=id=>{if(!elements.has(id))elements.set(id,{innerHTML:'',textContent:'',addEventListener(){}});return elements.get(id);};
 const context={Tagball:E,Roomba:R,document:{getElementById:get,createElement:()=>({click(){}})},localStorage:{getItem:()=>saved,setItem(){if(failSave)throw Error('Quota exceeded');}},Blob:class{constructor(parts){context.report=parts.join('');}},URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){}},setTimeout(){},clearInterval(){},clearTimeout(){},window:{scrollTo(){}},alert(){}};
 vm.createContext(context);vm.runInContext(source,context);return {context,elements,run:code=>vm.runInContext(code,context)};
}
for(const saved of ['null','{}','[]','1','"bad"','{broken',JSON.stringify({stage:{},stage4:{},answers:null}),JSON.stringify({answers:{realAIRewards:'Keep this answer'},page:99,room:null,tag:[]})]){
 const app=boot(saved);assert.match(app.elements.get('app').innerHTML,/<h1>/);assert.ok(app.run('s.page')>=0&&app.run('s.page')<13);
 if(saved.includes('Keep this answer'))assert.equal(app.run('s.answers.realAIRewards'),'Keep this answer');
}
console.log('PASS corrupt and incomplete saves recover without losing available answers');
const app=boot(null);const original=app.run('JSON.stringify(s)');const restored=boot(original);assert.equal(restored.run('JSON.stringify(s)'),original);
const legacy=JSON.parse(original);delete legacy.stage4;legacy.page=8;legacy.answers.realGameRewards='Preserved';const migrated=boot(JSON.stringify(legacy));assert.equal(migrated.run('s.page'),9);assert.equal(migrated.run('s.answers.realGameRewards'),'Preserved');
console.log('PASS current saves round-trip and legacy page migration preserves answers');
const quota=boot(null,true);quota.run('save()');assert.match(quota.elements.get('saved').textContent,/save failed/);
console.log('PASS blocked storage shows the download fallback');
for(let page=0;page<13;page++){app.run(`s.page=${page};render()`);assert.match(app.elements.get('app').innerHTML,/<h1>/);}
assert.match(app.run('sideBySide("BOARD<small>Legend</small>","STATS")'),/<div class="sim-board">BOARD<small>Legend<\/small><\/div><div class="sim-info">STATS/);
console.log('PASS all 13 pages render and board/legend share one grid column');
app.run('s.answers.realAIRewards="QA AI rewards";s.answers.realGameRewards="QA sport rewards";download()');
assert.match(app.context.report,/Applied reflection: familiar AI.*QA AI rewards/);
assert.match(app.context.report,/Applied reflection: game or sport.*QA sport rewards/);
assert.match(app.run('question("test","<img src=x onerror=alert(1)>")'),/&lt;img/);
console.log('PASS downloaded assignment includes both applied reflections and question text is escaped');
