import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const evidence = process.env.COURT_VIEW_EVIDENCE
if (!evidence || process.env.COURT_VIEW_OFFLINE !== 'YES' || !process.env.PWA_PLAYWRIGHT_MODULE) {
  throw new Error('Use approved isolated offline runner and existing Playwright')
}
await mkdir(evidence, { recursive: true })
const { chromium, webkit } = await import(process.env.PWA_PLAYWRIGHT_MODULE)
const layoutSessionId = 'session-layout'
const layoutTime = '2026-12-02T08:00:00Z'
const layoutSession = {
  id: layoutSessionId, venueId: 'venue-layout', title: 'Host Layout Fixture',
  sport: 'BADMINTON', matchFormat: 'DOUBLES', status: 'IN_PROGRESS',
  plannedStartAt: layoutTime, plannedEndAt: '2026-12-02T12:00:00Z',
  startedAt: layoutTime, completedAt: null, cancelledAt: null,
  version: 1, createdAt: layoutTime, updatedAt: layoutTime,
}
const layoutPlayers = ['Người chơi có tên dài để kiểm tra bố cục', 'Bình'].map((displayName, i) => ({
  id: 'layout-player-' + i, displayName, playerCode: 'P00000' + i,
  sportProfiles: [], phoneLast4: null, createdAt: layoutTime, updatedAt: layoutTime,
}))
const layoutParticipants = layoutPlayers.map((player, i) => ({
  id: 'layout-participant-' + i, sessionId: layoutSessionId, playerId: player.id,
  participantCode: i + 1, buddyPairId: null, status: 'WAITING',
  joinedAt: layoutTime, checkedInAt: layoutTime, waitingSince: layoutTime,
  pausedAt: null, totalPausedSeconds: 0, leftAt: null,
  version: 0, createdAt: layoutTime, updatedAt: layoutTime,
}))
const layoutFinance = {
  sessionId: layoutSessionId, maleCount: 1, maleFeePerPerson: 80000, maleRevenue: 80000,
  femaleCount: 1, femaleFeePerPerson: 60000, femaleRevenue: 60000,
  participantRevenue: 140000, courtCount: 1, courtHours: 2, courtHourlyRate: 90000,
  courtCost: 180000, shuttleItems: [], shuttleCost: 0, totalExpense: 180000, netAmount: -40000,
  participantPayments: layoutParticipants.map((p, i) => ({
    sessionParticipantId: p.id, participantCode: p.participantCode,
    displayName: layoutPlayers[i].displayName, amountOwed: i ? 60000 : 80000,
    amountPaid: 0, status: 'UNPAID',
  })),
  totalOwed: 140000, totalPaid: 0, outstandingAmount: 140000,
  inventoryTrackingSupported: true, closed: false, closedAt: null,
  createdAt: layoutTime, updatedAt: layoutTime,
}
const layoutApi = new Map([
  ['/api/sessions/' + layoutSessionId, layoutSession],
  ['/api/sessions/' + layoutSessionId + '/participants', layoutParticipants],
  ['/api/players', layoutPlayers],
  ['/api/venues', [{ id: 'venue-layout', name: 'Sân thử nghiệm', locationText: 'Test', active: true, createdAt: layoutTime, updatedAt: layoutTime }]],
  ['/api/sessions', []],
  ['/api/venues/venue-layout', { id: 'venue-layout', name: 'Sân thử nghiệm', locationText: 'Test', active: true, createdAt: layoutTime, updatedAt: layoutTime }],
  ['/api/venues/venue-layout/courts', []],
  ...['courts', 'matches', 'match-plans', 'turn-calls'].map(name => ['/api/sessions/' + layoutSessionId + '/' + name, []]),
  ['/api/sessions/' + layoutSessionId + '/finance', layoutFinance],
  ['/api/shuttle-presets', [{ id: 'preset-layout', name: 'Mẫu cầu kiểm thử', defaultTubePrice: 270000, defaultPiecesPerTube: 12, active: true, createdAt: layoutTime, updatedAt: layoutTime }]],
])


const sessionPath = '/api/sessions/' + layoutSessionId
const players = Array.from({ length: 20 }, (_, i) => ({
  ...layoutPlayers[0], id: 'cv-player-' + i, playerCode: 'P' + String(i+100).padStart(6,'0'), displayName: 'Người chơi ' + (i+1),
}))
const participants = players.map((player, i) => ({
  ...layoutParticipants[0], id: 'cv-participant-' + i, playerId: player.id, participantCode: i+1,
  status: i<16?'PLAYING':'WAITING', waitingSince: i<16?null:layoutTime,
}))
const courts = Array.from({length:4},(_,i)=>({id:'physical-'+i,venueId:'venue-layout',name:'Sân '+(i+1),sport:'BADMINTON',active:true,createdAt:layoutTime,updatedAt:layoutTime}))
const sessionCourts = courts.map((court,i)=>({id:'cv-court-'+i,sessionId:layoutSessionId,courtId:court.id,status:'PLAYING',addedAt:layoutTime,version:0,createdAt:layoutTime,updatedAt:layoutTime}))
const assignments = i => Array.from({length:4},(_,j)=>({sessionParticipantId:participants[i*4+j].id,teamSide:j<2?'A':'B',teamSlot:j%2+1}))
const matches = sessionCourts.map((court,i)=>({id:'cv-match-'+i,sessionId:layoutSessionId,sessionCourtId:court.id,status:'PLAYING',source:'MANUAL',winnerTeam:null,teamAScore:null,teamBScore:null,resultVersion:0,participants:assignments(i),createdAt:layoutTime,startedAt:layoutTime,completedAt:null,cancelledAt:null,updatedAt:layoutTime,version:0}))
const plans = [{id:'cv-plan-1',sessionId:layoutSessionId,sessionCourtId:'cv-court-2',source:'MANUAL',status:'QUEUED',queuePosition:1,startedMatchId:null,participants:assignments(4),createdAt:layoutTime,startedAt:null,cancelledAt:null,updatedAt:layoutTime,version:0}]
layoutApi.set('/api/players',players)
layoutApi.set('/api/venues/venue-layout/courts',courts)
layoutApi.set(sessionPath+'/courts',sessionCourts)
layoutApi.set(sessionPath+'/participants',participants)
layoutApi.set(sessionPath+'/matches',matches)
layoutApi.set(sessionPath+'/match-plans',plans)
const requests=[], streams=new Set(), errors=[]
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'}
const server=createServer(async(req,res)=>{
  const path=new URL(req.url??'/','http://127.0.0.1').pathname
  if(path.startsWith('/api/')){
    requests.push({method:req.method,path})
    if(req.method!=='GET'){res.writeHead(405);res.end();return}
    if(path===sessionPath+'/events'){
      res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive'})
      res.write('event: connected\ndata: {"reason":null}\n\n')
      streams.add(res);res.on('close',()=>streams.delete(res));return
    }
    if(!layoutApi.has(path)){res.writeHead(404);res.end();return}
    res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'})
    res.end(JSON.stringify(layoutApi.get(path)));return
  }
  const filename=resolve(dist,path==='/'||path===sessionPath.replace('/api','')?'index.html':'.'+path)
  if(!filename.startsWith(resolve(dist)+sep)){res.writeHead(403);res.end();return}
  try{const body=await readFile(filename);res.writeHead(200,{'Content-Type':mime[extname(filename)]??'application/octet-stream'});res.end(body)}
  catch{res.writeHead(404);res.end()}
})
const browsers=[], contexts=[]
const snapshot=()=>JSON.stringify([sessionCourts,matches,participants,plans,layoutFinance])
const initial=snapshot()
const key='sports:host:court-visibility:v1:'+layoutSessionId
let origin
const visible=page=>page.locator('.court-grid > .court-card:visible h3').allTextContents()
async function expectVisible(page,names) {
  await page.waitForFunction(expected=>JSON.stringify([...document.querySelectorAll('.court-grid > .court-card:not([hidden]) h3')].map(h=>h.textContent))===JSON.stringify(expected),names)
  assert.deepEqual(await visible(page),names)
  assert.equal(await page.locator('.court-grid > .court-card').count(),4)
}
async function layout(page){
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'horizontal overflow')
  for(const button of await page.locator('.court-visibility-toolbar button:visible, .court-visibility-hide:visible').all()){
    assert.ok((await button.boundingBox()).height>=44,'touch target')
  }
}
try{
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)})
  origin='http://127.0.0.1:'+server.address().port
  for(const [name,type,width] of [['A',webkit,320],['B',chromium,1440]]){
    const browser=await type.launch({headless:true});browsers.push(browser)
    const context=await browser.newContext({viewport:{width,height:850},serviceWorkers:'allow'});contexts.push(context)
    await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort())
    const page=await context.newPage()
    page.on('pageerror',err=>errors.push(name+': '+err.message))
    await page.goto(origin+sessionPath.replace('/api',''))
    await expectVisible(page,['Sân 1','Sân 2','Sân 3','Sân 4'])
    await layout(page)
    await page.screenshot({path:resolve(evidence,name+'-initial.png'),fullPage:true})
  }
  const [a,b]=contexts.map(c=>c.pages()[0])
  const picker=p=>p.getByRole('button',{name:'Hiển thị sân',exact:true})
  const reset=p=>p.getByRole('button',{name:'Hiện tất cả',exact:true})
  const summary=p=>p.locator('.court-visibility-summary')
  const first=a.locator('.court-card').first()
  const score=first.getByLabel('Tỷ số Đội A (không bắt buộc)')
  await score.fill('21')
  await first.locator('.host-turn-calls select').first().selectOption('cv-participant-16')
  const dialog=a.getByRole('dialog',{name:'Xác nhận đổi người'})
  await dialog.waitFor()
  assert.ok(await dialog.evaluate(d=>d.matches(':modal')))
  await first.locator('.court-visibility-hide').evaluate(button=>button.click())
  assert.equal(await first.isVisible(),true)
  await a.keyboard.press('Escape')
  await dialog.waitFor({state:'hidden'})
  await first.locator('.court-visibility-hide').click()
  assert.equal(await picker(a).evaluate(el=>document.activeElement===el),true)
  await reset(a).click()
  assert.equal(await score.inputValue(),'21')
  await picker(a).click()
  await a.getByRole('checkbox',{name:'Sân 3',exact:true}).uncheck()
  await a.getByRole('checkbox',{name:'Sân 4',exact:true}).uncheck()
  await picker(b).click()
  await b.getByRole('checkbox',{name:'Sân 1',exact:true}).uncheck()
  await b.getByRole('checkbox',{name:'Sân 2',exact:true}).uncheck()
  await expectVisible(a,['Sân 1','Sân 2'])
  await expectVisible(b,['Sân 3','Sân 4'])
  assert.match(await summary(a).innerText(),/Đang ẩn 2 sân.*2 sân đang chơi bị ẩn.*1 trận chờ bị ẩn/)
  assert.match(await summary(b).innerText(),/Đang ẩn 2 sân.*0 trận chờ bị ẩn/)
  assert.deepEqual(await a.evaluate(k=>JSON.parse(localStorage.getItem(k)).hiddenCourtIds,key),['cv-court-2','cv-court-3'])
  assert.deepEqual(await b.evaluate(k=>JSON.parse(localStorage.getItem(k)).hiddenCourtIds,key),['cv-court-0','cv-court-1'])
  await Promise.all([a.reload(),b.reload()])
  await expectVisible(a,['Sân 1','Sân 2'])
  await expectVisible(b,['Sân 3','Sân 4'])
  await layout(a);await layout(b)
  await a.screenshot({path:resolve(evidence,'A-filtered.png'),fullPage:true})
  await b.screenshot({path:resolve(evidence,'B-filtered.png'),fullPage:true})
  assert.equal(snapshot(),initial)
  await writeFile(resolve(evidence,'before-synthetic-event.json'),initial)
  // Shared server-side queue event, no client mutation.
  for(let i=0;streams.size<2&&i<100;i++)await new Promise(resolve=>setTimeout(resolve,50))
  assert.equal(streams.size,2)
  plans.push({...plans[0],id:'cv-plan-2',queuePosition:2})
  for(const stream of streams) stream.write('id: 1\nevent: session-invalidated\ndata: {"reason":"MATCH_PLAN_UPDATED"}\n\n')
  await a.waitForFunction(()=>document.querySelector('.court-visibility-summary')?.textContent.includes('2 trận chờ bị ẩn'))
  await b.waitForFunction(()=>document.querySelectorAll('.court-grid > .court-card:nth-child(3) .match-plan-card').length===2)
  await expectVisible(b,['Sân 3','Sân 4'])
  await reset(a).click()
  await expectVisible(a,['Sân 1','Sân 2','Sân 3','Sân 4'])
  await expectVisible(b,['Sân 3','Sân 4'])
  await picker(a).click()
  for(let i=1;i<=4;i++)await a.getByRole('checkbox',{name:'Sân '+i,exact:true}).uncheck()
  await expectVisible(a,[])
  await a.getByText(/Tất cả sân đang bị ẩn/).waitFor()
  await reset(a).click()
  await reset(b).click()
  await expectVisible(a,['Sân 1','Sân 2','Sân 3','Sân 4'])
  await expectVisible(b,['Sân 1','Sân 2','Sân 3','Sân 4'])
  assert.ok(requests.length>0)
  assert.deepEqual(requests.filter(req=>req.method!=='GET'),[])
  assert.deepEqual(errors,[])
  console.log('COURT_VIEW_TWO_PROFILES=PASS',JSON.stringify({requests:requests.length,writes:0,engines:['webkit:320','chromium:1440']}))
}finally{
  await writeFile(resolve(evidence,'requests.json'),JSON.stringify({requests,errors},null,2))
  for(const context of contexts)await context.close()
  for(const browser of browsers)await browser.close()
  for(const stream of streams)stream.end()
  server.closeAllConnections()
  if(server.listening)await new Promise(resolve=>server.close(resolve))
}
