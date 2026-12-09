from playwright.sync_api import sync_playwright
from pathlib import Path
import subprocess,time,os,json
root=Path(__file__).resolve().parents[1]
# Use inline resources when the browser environment blocks all URL navigation.
# Real Chromium DOM and real blob worker; only storage/navigation are shimmed.
engine=(root/'engine.js').read_text(); room=(root/'roomba.js').read_text(); app=(root/'app.js').read_text(); worker=(root/'worker.js').read_text().replace("importScripts('engine.js','roomba.js');",'')
html=(root/'index.html').read_text().split('<body>')[1].split('</body>')[0]
css=(root/'styles.css').read_text()
def boot(page,previous={}):
 page.set_content('<style>'+css+'</style>'+html)
 page.evaluate("({saved, code})=>{let memory=saved; Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>memory[k]||null,setItem:(k,v)=>memory[k]=v}});window.__memory=memory;const Native=window.Worker;window.Worker=function(){return new Native(URL.createObjectURL(new Blob([code],{type:'text/javascript'})));};}", {'saved':previous,'code':engine+'\n'+room+'\n'+worker})
 for js in [engine,room,app]:page.add_script_tag(content=js)
try:
 with sync_playwright() as p:
  launch={'args':['--no-sandbox','--disable-dev-shm-usage']}
  executable=os.environ.get('CHROMIUM_PATH') or ('/usr/bin/chromium' if Path('/usr/bin/chromium').exists() else None)
  if executable:launch['executable_path']=executable
  b=p.chromium.launch(**launch)
  for trial in range(2):
   page=b.new_page(viewport={'width':1366,'height':768},accept_downloads=True); errors=[]; page.on('pageerror',lambda e:errors.append(str(e)))
   boot(page); click=lambda id:page.locator('#'+id).click(); fill=lambda id:page.locator('#'+id).fill('My prediction and explanation based on the points and measured results.')
   assert page.locator('.room-board .dirt').count()==3
   page.wait_for_timeout(1900);assert page.locator('.room-board .spill').count()==0;assert page.locator('.room-board .dirt').count()==3;click('demo-replay');page.wait_for_timeout(1900);assert page.locator('.room-board .spill').count()>=7;assert page.locator('.broken-pot').count()==1
   click('demo-start');assert page.locator('.room-board .dirt').count()==3;assert 'Battery left' in page.locator('#manual-board').inner_text();assert 'Points' not in page.locator('#manual-board').inner_text();click('next');assert 'How can an AI' in page.locator('h1').inner_text();click('back');assert page.locator('.room-board .dirt').count()==3
   from collections import deque
   def state():return page.evaluate('JSON.parse(Object.values(window.__memory)[0])')
   def route(start,target,avoid=()):
    q=deque([(start,[])]);seen={start}
    while q:
     u,seq=q.popleft()
     if u==target:return seq
     for a,(dx,dy) in enumerate([(0,-1),(0,1),(-1,0),(1,0)]):
      x,y=u%5+dx,u//5+dy;v=y*5+x
      if 0<=x<5 and 0<=y<5 and v not in seen and v not in avoid:seen.add(v);q.append((v,seq+[a]))
    raise AssertionError('no route')
   def move(a):page.locator(f'[data-manual="{a}"]').click()
   layout=state()['manual']['layout'];plant=layout['plants'][0]
   for a in route(state()['manual']['p'],plant,[layout['plants'][1]]):move(a)
   spill=state()['manual']['spill'].bit_count();assert spill in (3,5,8);assert page.locator('.room-board .spill').count()==spill;assert page.locator('.broken-pot').count()==1
   # Choose a safe cardinal neighbor (not the second plant).
   a=next(a for a,(dx,dy) in enumerate([(0,-1),(0,1),(-1,0),(1,0)]) if 0<=plant%5+dx<5 and 0<=plant//5+dy<5 and (plant//5+dy)*5+plant%5+dx!=layout['plants'][1]);move(a);assert state()['manual']['c']==1;assert page.locator('.room-board .spill').count()==spill-1;assert page.locator('.broken-pot').count()==1
   total=state()['manual']['d'].bit_count()+state()['manual']['c'];assert page.locator('.stat').filter(has_text='Dirt cleaned').first.locator('b').inner_text()==str(total)
   click('manual-reset');assert page.locator('.room-board .dirt').count()==3;assert state()['manual']['layout']!=layout
   click('next');click('next')
   for i in range(2):
    if i:page.select_option('#plant',str([10,0,10][trial]))
    click('train');page.locator('#room-step').wait_for(timeout=20000);click('room-step');click('room-step');click('room-step');click('room-restart');click('next')
   for i in range(3):
    if i==0:
     assert page.locator('.rule-card').count()==7 and page.locator('[data-tag-weight]').count()==0
    if i==1:
     assert page.locator('.rule-card').count()==7 and page.locator('[data-tag-weight]').count()==0
     page.locator('[data-rule=closer]').click();page.select_option('#w-closer','5');page.locator('[data-rule=stay]').click();assert page.locator('[data-tag-weight]').count()==1;assert state()['tag'][1]['weights']['closer']==2;page.select_option('#w-stay',str([10,5][trial]));assert state()['tag'][1]['weights']['stay'] in [10,5]
    if i==2:
     assert page.locator('[data-tag-weight]').count()==7
     page.select_option('#w-invalid','0');page.select_option('#w-move','2')
     for k,v in [('catch',[25,0,50][trial]),('closer',[10,-5,0][trial]),('farther',[5,-10,0][trial])]:page.select_option('#w-'+k,str(v))
    click('train');page.locator('#watch').wait_for(timeout=30000);assert page.locator('.q-grid').count()==1;assert 'Q-values' in page.locator('.q-explain').inner_text();click('watch-step');assert page.locator('.chosen-q').count()==0;assert 'AI chose' in page.locator('#watch-display').inner_text();assert 'Turn 1/' in page.locator('#watch-turn').inner_text();click('watch');page.wait_for_timeout(850)
    if page.locator('#watch').inner_text()=='Pause game':click('watch')
    before=page.locator('#watch-turn').inner_text();assert int(before.split()[1].split('/')[0])>=2;page.wait_for_timeout(500);assert page.locator('#watch-turn').inner_text()==before;click('watch-restart');assert 'Turn 0/' in page.locator('#watch-turn').inner_text();click('watch');page.wait_for_timeout(450);click('next');page.wait_for_timeout(450);assert page.locator('#watch-turn').count()==0
   assert 'Watch the AI learn' in page.locator('h1').inner_text()
   for n in (100,200,300):
    click('stage-train');page.wait_for_function("n=>document.getElementById('stage-count').textContent===n+' / 300 training rounds'",arg=n,timeout=20000);assert page.locator('#stage-count').inner_text()==f'{n} / 300 training rounds';assert page.locator('#stage-train').is_disabled();assert len(state()['stage']['checkpoints'])==n//100
    click('stage-step');assert 'AI chose' in page.locator('#stage-replay').inner_text();click('stage-watch');page.wait_for_timeout(350)
    if page.locator('#stage-watch').inner_text()=='Pause game':click('stage-watch')
    for _ in range(60):
     if page.locator('#stage-step').is_disabled():break
     click('stage-step')
    assert state()['stage']['watched']==n
    assert page.locator('#stage-train').is_disabled()==(n==300)
    fill('stage'+str(n))
    if n==100:
     saved=page.evaluate('window.__memory');page.close();page=b.new_page(viewport={'width':1366,'height':768},accept_downloads=True);page.on('pageerror',lambda e:errors.append(str(e)));boot(page,saved);assert page.locator('#stage-count').inner_text()=='100 / 300 training rounds'
   assert state()['stage']['checkpoints'][0]['q']!=state()['stage']['checkpoints'][2]['q'];fill('stageReflect');click('next')
   assert 'experiment 4' in page.locator('h1').inner_text();page.select_option('#w-stay','5')
   for n in (100,200,300):
    click('stage-train');page.wait_for_function("n=>document.getElementById('stage-count').textContent===n+' / 300 training rounds'",arg=n,timeout=20000)
    for _ in range(60):
     if page.locator('#stage-step').is_disabled():break
     click('stage-step')
    assert state()['stage4']['watched']==n
   click('next');fill('directAgain');click('next');assert 'Beat your bot' in page.locator('h1').inner_text();click('game-start');page.locator('[data-game="0"]').wait_for(timeout=20000);page.locator('[data-game="0"]').click();click('next');fill('gameReflect');fill('realAIRewards');fill('realGameRewards');click('next');assert 'Exit ticket' in page.locator('h1').inner_text()
   with page.expect_download() as dl:click('submit')
   assert dl.value.suggested_filename.endswith('.txt');report=Path(dl.value.path()).read_text();assert 'Q-values at 300 rounds' in report;assert 'Experiment 4 Q-values at 300 rounds' in report;assert 'Applied reflection: familiar AI' in report;assert 'Applied reflection: game or sport' in report;assert not errors,errors
   print('PASS full browser workflow',trial+1,flush=True);page.close()
  b.close()
finally: pass
