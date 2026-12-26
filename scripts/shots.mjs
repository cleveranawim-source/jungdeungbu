// 디자인 점검: 360×740·390×844 낮/밤, 1280×844 낮에서 학생·교사·관리 화면을 찍어요.
// 준비: `npm run emu` 와 `VITE_USE_EMULATOR=1 npm run dev` 를 켠 상태에서
//   node scripts/shots.mjs <저장할 폴더> [앱 주소, 기본 http://localhost:5173/]
// 에뮬레이터 Firestore 를 비우고 보기 좋은 시드를 넣은 뒤 찍는다(운영 데이터와 무관).
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, Timestamp } from 'firebase/firestore';

const [outDir, base = 'http://localhost:5173/'] = process.argv.slice(2);
if (!outDir) { console.error('저장할 폴더를 적어 주세요: node scripts/shots.mjs <폴더>'); process.exit(1); }
mkdirSync(outDir, { recursive: true });

const ADMIN = 'shots-admin@example.com';
const studentToken = i => `shotStudent${String.fromCharCode(65 + i)}0000000000`;
const STUDENT = studentToken(0);
const pad = (n) => String(n).padStart(2, '0');
const id = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** 앱의 nearestSunday 와 같은 규칙: 토요일은 다음 날, 월~금은 지난 주일, 일요일은 당일. */
function nearestSunday(now) {
  const day = now.getDay();
  return addDays(now, day === 6 ? 1 : -day);
}
const sunday = nearestSunday(new Date());
const SUN = id(sunday);
const ago = (weeks) => id(addDays(sunday, -7 * weeks));
const MM = pad(sunday.getMonth() + 1);
// 학생 홈과 선생님 상세의 첫 학생은 8주, 나머지는 돌문이 달라지는 주차별 견본이다.
const students = [
  ['서가온', `${MM}-${pad(sunday.getDate())}`, 8], ['이바다', '03-05', 0],
  ['박별', '07-21', 3], ['최하람', null, 1], ['정새벽', '12-24', 14],
  ['한빛나', null, 15], ['유하늘', null, 28], ['김새솔', null, 40],
];
/** 반: [id, 이름, 주보의 짧은 이름, 지난 주 출석, 전체] — 종이 주보(2026-41호)의 숫자 */
// CSS 클래스명과 겹치지 않는 문서 ID로 전체 HTML의 부분 문자열까지 점검한다.
const CLASSES = [
  ['shot-roster-a-01', '1학년 1반', '1-1', 5, 8], ['shot-roster-b-01', '1학년 2반', '1-2', 4, 9], ['shot-roster-c-01', '1학년 3반', '1-3', 4, 7],
  ['shot-roster-d-01', '2학년 1반', '2-1', 4, 6], ['shot-roster-e-01', '2학년 2반', '2-2', 4, 6], ['shot-roster-f-01', '3학년 1반', '3-1', 6, 12],
  ['shot-roster-g-01', '3학년 2반', '3-2', 6, 7],
];

async function seedAll() {
  const env = await initializeTestEnvironment({ projectId: 'demo-jungdeungbu', firestore: { host: '127.0.0.1', port: 8080 } });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const put = (path, data) => setDoc(doc(db, path), data);
    await put(`invites/${ADMIN}`, { name: '고하람', role: 'admin', classIds: [] });
    for (const [i, [cid, name]] of CLASSES.entries()) await put(`classes/${cid}`, { name, grade: Number(name[0]), order: i + 1 });
    for (const [i, [name, birthday, streak]] of students.entries()) {
      const token = studentToken(i);
      await put(`students/${token}`, { name, classId: 'shot-roster-a-01', birthday, active: true, streak, lastPresent: streak ? SUN : null, ...(name === '한빛나' && { newcomer: true }) });
      for (let w = 0; w < streak; w++) await put(`students/${token}/attendance/${ago(w)}`, { date: ago(w), present: true, by: 'seed', at: Timestamp.now() });
    }
    // 종이 주보(2026-41호)와 같은 내용. 학생·섬기는 분 이름과 번호는 모두 지어낸 것이다(공개 저장소).
    await put(`bulletins/${SUN}`, {
      date: SUN, published: true, issue: '2026-41호', leader: '정한결 선생님',
      opening: { text: '하나님은 영이시니 예배하는 자가 영과 진리로 예배할지니라', ref: '요 4:24' },
      scripture: '누가복음 17장 11-19절', sermonTitle: '지금의 자리에서 감사', hymns: [],
      order: [
        { type: '경배와 찬양', title: '', detail: '리조이스 찬양팀' },
        { type: '신앙고백', title: '사도신경', detail: '다함께', standing: true },
        { type: '영광찬송', title: '주님 큰 영광받으소서', detail: '다함께', standing: true },
        { type: '합심기도', title: '', detail: '다함께', standing: true },
        { type: '기도', title: '', detail: '오세린 선생님', standing: true },
        { type: '봉헌', title: '주를 향한 나의 사랑을', detail: '윤가온 서이든' },
        { type: '성경봉독', title: '', detail: '다함께' },
        { type: '설교', title: '', detail: '고하람 목사님' },
        { type: '찬송', title: '주님 말씀 앞에 선', detail: '다함께', standing: true },
        { type: '축복기도', title: '', detail: '고하람 목사님', standing: true },
        { type: '소식나눔', title: '', detail: '문새봄 부장님' },
        { type: '축하나눔', title: '', detail: '학생임원' },
      ],
      nextServers: [
        { role: '인도', name: '도하은 학생' }, { role: '기도', name: '남지율 학생' },
        { role: '봉헌', name: '배서윤 임도윤' }, { role: '소식나눔', name: '학생임원' },
      ],
      attendance: {
        sunday: ago(1),
        // 공개 문서라 반 ID는 싣지 않는다(이름·인원만)
        classes: CLASSES.map(([, , short, present, total]) => ({ name: short, present, total })),
        students: { present: 33, total: 55 }, teachers: { present: 13, total: 15 },
      },
      updatedBy: 'seed', updatedAt: Timestamp.now(),
    });
    for (const week of [1, 2]) {
      await put(`bulletins/${ago(week)}`, { date: ago(week), issue: `2026-${41-week}호`, published: true, updatedBy: 'seed', updatedAt: Timestamp.now() });
    }
    await put(`bulletins/${SUN}/members/main`, {
      newFriends: ['윤새봄', '문하람', '권도이'],
      birthdays: [{ name: '서가온', date: `${MM}-${pad(sunday.getDate())}` }, { name: '정새벽', date: `${MM}-28` }],
    });
    await put('settings/info', {
      motto: {
        title: '함께 지어져 가는 우리', subtitle: '하나님이 우리를 한 집으로 지어 가세요.',
        verse: '그의 안에서 건물마다 서로 연결하여 주 안에서 성전이 되어 가고 너희도 성령 안에서 하나님이 거하실 처소가 되기 위하여 그리스도 예수 안에서 함께 지어져 가느니라',
        ref: '에베소서 2:21-22',
      },
      etiquette: [
        '예배 시작은 9:30이며, 9:15부터 찬양이 시작됩니다.',
        '휴대폰은 소리를 끄고 가방에 넣어 주세요.',
        '예배 중에는 자리를 옮기지 않아요.',
        '말씀 시간에는 성경을 펴고 함께 읽어요.',
        '나는 예배 시간보다 먼저 와서 마음을 준비했나요?',
        '찬양할 때 입술과 마음을 함께 열었나요?',
        '기도 시간에 눈을 감고 하나님께 집중했나요?',
        '말씀을 듣고 이번 주에 해 볼 한 가지를 정했나요?',
        '옆 친구에게 먼저 반갑게 인사했나요?',
        '예배가 끝난 뒤 자리를 깨끗이 정리했나요?',
      ],
      place: { name: '명지대학교교회', address: '서울 서대문구, 명지대학교 인문캠퍼스 안 교회 건물 3층', mapUrl: 'https://example.com/map' },
      churchPhone: '010-0000-0000',
    });
    await put('memberInfo/main', {
      servants: [
        { role: '교장', names: '정은호 장로님' }, { role: '담당', names: '고하람 목사님' },
        { role: '부장', names: '문새봄 부장님' }, { role: '부감', names: '서민아 집사님' },
        { role: '총무', names: '조현우 선생님' }, { role: '서기', names: '문지아 선생님' }, { role: '회계', names: '백승아 선생님' },
        { role: '교사', names: '강다은 권소율 노태윤 류하진 오세린 정한결 장시온 허예준' },
      ],
      contacts: [
        { label: '고하람 목사님', phone: '010-0000-0000' }, { label: '문새봄 부장님', phone: '010-0000-0000' },
        { label: '조현우 총무 선생님', phone: '010-0000-0000' },
      ],
    });
    await put(`sermons/${SUN}`, {
      date: SUN, title: '지금의 자리에서 감사', scripture: '누가복음 17장 11-19절',
      summary: '열 명이 나았지만 돌아와 감사한 사람은 한 명이었어요.',
      body: '열 명이 예수님께 고침을 받았어요. 그런데 돌아와 감사한 사람은 한 명뿐이었지요.\n\n이번 주, 지금 내가 서 있는 자리에서 감사할 것 세 가지를 찾아봐요. 큰일이 없어도 감사는 바로 여기서 시작돼요.',
      questions: ['요즘 당연하게 여겼던 것 중 감사할 일은 무엇인가요?', '이번 주 누구에게 고맙다고 말해 볼까요?'],
    });
    await put('announcements/a1', { title: '중등부 겨울 수련회 신청', body: '12월 7일까지 반 선생님께 신청해 주세요. 회비 3만 원', startDate: ago(1), endDate: id(addDays(sunday, 21)), pinned: true, createdAt: Timestamp.now() });
    await put('announcements/a2', { title: '성탄 찬양 연습', body: '예배 후 2층 교육관에서 30분', startDate: SUN, endDate: SUN, pinned: false, createdAt: Timestamp.now() });
    await put('classes/shot-roster-a-01/prayers/p1', { authorUid: 'u1', studentName: '박별', text: '다음 주 시험 잘 볼 수 있게 기도해 주세요.', createdAt: Timestamp.now() });
    await put('classes/shot-roster-a-01/prayers/p2', { authorUid: 'u2', studentName: '최하람', text: '할머니가 빨리 나으시도록\n함께 기도해 주세요.', createdAt: Timestamp.now() });
    await put('prayers/t1', { authorUid: 'u3', studentName: '정새벽', classId: 'shot-roster-a-01', text: '친구 관계 때문에 마음이 힘들어요.', createdAt: Timestamp.now() });
  });
  await env.cleanup();
}

const settle = async (p) => { await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300); };

async function waitForDoor(page, weeks) {
  const door = page.getByRole('region', {name:'함께 지어 가는 돌문'});
  await door.getByRole('heading', {name: weeks ? `함께 쌓은 ${weeks}주` : '언제나 네 자리', exact:true}).waitFor();
  // 각 돌의 지연 시간까지 넘겨 완성한 그림을 찍는다.
  await door.evaluate(el => el.getAnimations({subtree:true}).forEach(animation => animation.finish()));
}

async function teacherPage(browser, opts) {
  const context = await browser.newContext(opts);
  const t = await context.newPage();
  await t.clock.setFixedTime(sunday);
  await t.goto('#/t');
  await t.getByLabel('이메일').fill(ADMIN);
  await t.getByLabel('이름').fill('고하람');
  await t.getByRole('button', { name: '에뮬레이터 로그인' }).click();
  await t.getByRole('tablist', { name: '교사 메뉴' }).waitFor();
  return { context, t };
}
const teacherRoutes = [
 ['teacher-home', '#/t'],
 ['teacher-attendance', '#/t/attendance'], ['teacher-class', '#/t/class'],
 ['teacher-student-detail', `#/t/class/${STUDENT}`], ['teacher-prayer', '#/t/prayer'],
 ['teacher-bulletin', '#/t/bulletin'], ['admin-menu', '#/t/admin'],
 ['admin-bulletin-editor', '#/t/admin/bulletin'], ['admin-info', '#/t/admin/info'],
 ['admin-roster', '#/t/admin/roster'], ['admin-stats', '#/t/admin/attendance'],
 ['admin-classes-teachers', '#/t/admin/classes'], ['admin-announcements', '#/t/admin/announcements'],
 ['admin-sermon-editor', '#/t/admin/sermon'],
];
// 캡처에만 가명을 적용하고 즉시 복원해요. 시드·저장 자료와 화면 동작은 그대로예요.
const anonymousCapture = () => {
 const redact = value => value.replaceAll('이승열', '고하람').replaceAll('김형준', '문새봄').replaceAll('김하늘', '서가온').replace(/0\d{1,2}-\d{3,4}-\d{4}/g, '010-0000-0000');
 const restore = [];
 const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
 let node;
 while ((node = walker.nextNode())) {
  if (node.parentElement?.closest('script,style')) continue;
  const before = node.textContent, after = redact(before);
  if (before !== after) { const target = node; restore.push(() => { target.textContent = before; }); target.textContent = after; }
 }
 for (const input of document.querySelectorAll('input,textarea')) {
  const before = input.value, after = redact(before);
  if (before !== after) { restore.push(() => { input.value = before; }); input.value = after; }
 }
 window.__restoreCapture = () => { restore.forEach(fn => fn()); delete window.__restoreCapture; };
};
const checks = [];
await seedAll();
const browser = await chromium.launch();
try {
 for (const scheme of ['light', 'dark']) {
  for (const width of [390,360,1280]) {
   if (width === 1280 && scheme === 'dark') continue;
   // 기기 색 설정 대신 앱이 처음 읽는 선택값을 준비한다.
   const opts = {
    viewport:{width,height:width === 360 ? 740 : 844}, deviceScaleFactor:1, baseURL:base,
    storageState:{cookies:[], origins:[{origin:new URL(base).origin, localStorage:[{name:'jd-theme',value:scheme}]}]},
   };
   const shot = async (p, name) => {
    await settle(p);
    if (await p.locator('html').getAttribute('data-theme') !== scheme) throw new Error(name + ' 화면 색을 확인해 주세요.');
    if(name !== 'home-fold') await p.mouse.move(0,0);
    const check = await p.evaluate(ids => ({
     width:innerWidth, scrollWidth:document.documentElement.scrollWidth,
     h1:(document.querySelector('dialog[open]') ?? document).querySelectorAll('h1').length,
     classIdsInDom: ids.some(id => document.documentElement.outerHTML.includes(id)),
    }), CLASSES.map(([id]) => id));
    if (name === 'student-home' || name.startsWith('home-height-')) {
     check.paperVisible = await p.getByRole('link',{name:'이번 주 주보 보기'}).evaluate(link => {
      const box = link.getBoundingClientRect();
      const menu = document.querySelector('[role=tablist]').getBoundingClientRect();
      return box.left>=0 && box.right<=innerWidth && (innerWidth >= 900
       ? box.top>=menu.bottom && box.bottom<=innerHeight
       : box.top>=0 && box.bottom<=menu.top);
     });
    }
    if (name === 'story-order' || name === 'order-height-640') {
     Object.assign(check, await p.getByRole('table',{name:'예배 순서'}).evaluate(table => {
      const rows = table.tBodies[0].rows;
      const last = rows[rows.length-1].getBoundingClientRect();
      const reader = table.closest('[data-story]');
      const footer = reader.querySelector('footer').getBoundingClientRect();
      const scroller = table.closest('article').parentElement;
      const start = scroller.scrollTop;
      scroller.scrollTop += Math.max(0,last.bottom - footer.top + 2);
      const lastStopReachable = rows[rows.length-1].getBoundingClientRect().bottom <= footer.top + 1;
      scroller.scrollTop = start;
      const aligned = [...rows].every(row => {
       const [name, title, person] = row.cells;
       const box = title.getBoundingClientRect();
       return getComputedStyle(name).textAlign === 'left' && getComputedStyle(title).textAlign === 'center'
        && getComputedStyle(person).textAlign === 'right' && Math.abs(box.left+box.width/2 - innerWidth/2)<1
        && [...row.cells].every(c => c.scrollWidth <= c.clientWidth + 1);
      });
      const viewport = scroller.getBoundingClientRect();
      const unobstructed = viewport.top >= reader.querySelector('header').getBoundingClientRect().bottom
       && viewport.bottom <= footer.top;
      return {stops:rows.length, aligned, unobstructed, lastStopFits:last.bottom <= footer.top, lastStopReachable};
     }));
    }
    const file=`${name}-${width}-${scheme}.png`;
    checks.push({file,...check});
    await p.evaluate(anonymousCapture);
    try { await p.screenshot({path:`${outDir}/${file}`}); }
    finally { await p.evaluate(() => window.__restoreCapture?.()); }
   };
   const anon=await browser.newContext(opts); const a=await anon.newPage();
   await a.clock.setFixedTime(sunday);
   await a.goto('#/'); await shot(a,'landing');
   if(width===390) {
    await a.goto('#/s/abc'); await shot(a,'invalid');
   }
   await a.goto('#/t'); await shot(a,'login');
   for (const tab of ['home','bulletin','sermon','prayer','me']) {
    await a.goto(`#/s/${STUDENT}/${tab}`);
    if (tab === 'home') await a.getByRole('link',{name:'이번 주 주보 보기'}).waitFor();
    if (tab === 'me') await waitForDoor(a, 8);
    await shot(a, `student-${tab}`);
    if (tab === 'home' && width < 900) {
     for (const height of width === 360 ? [640] : [760]) {
      await a.setViewportSize({width,height});
      await shot(a,'home-height-' + height);
     }
     await a.setViewportSize(opts.viewport);
     await a.getByRole('blockquote').evaluate(el => el.scrollIntoView({block:'center'}));
     await shot(a,'student-home-verse');
     await a.evaluate(() => window.scrollTo(0,0));
     if (width === 390 && scheme === 'light') {
      const paper = await a.getByRole('link',{name:'이번 주 주보 보기'}).boundingBox();
      const x = paper.x + paper.width - 44, y = paper.y + paper.height - 52;
      await a.mouse.move(x,y);
      await a.mouse.down();
      await a.mouse.move(x-134,y-42,{steps:6});
      await shot(a,'home-fold');
      await a.mouse.move(x-20,y,{steps:5});
      await a.mouse.up();
      await settle(a);
     }
    }
    if (tab === 'bulletin') {
     const archive = a.getByRole('button',{name:'지난 주보'});
     await archive.click();
     await shot(a,'student-bulletin-archive');
     await archive.click();
    }
    if (tab === 'bulletin') {
     await a.getByRole('button',{name:/주일 주보 열기$/}).click();
     for (const key of ['cover','order','word','news','servers','attendance','people','info']) {
      await a.locator('[data-story="' + key + '"]').waitFor();
      await shot(a,'story-' + key);
      if (key === 'order' && width === 360) {
       await a.setViewportSize({width,height:640});
       await shot(a,'order-height-640');
       await a.setViewportSize(opts.viewport);
      }
      if (key === 'cover' && width === 390 && scheme === 'light') {
       const touch = await a.context().newCDPSession(a);
       await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:306,y:406}]});
       await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:110,y:406}]});
       await a.locator('[inert] [data-page="order"]').waitFor();
       await shot(a,'story-swipe');
       await touch.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
       await touch.detach();
       await a.locator('[inert] [data-page="order"]').waitFor({state:'detached'});
      }
      if (key !== 'info') await a.getByRole('button',{name:'다음 장'}).click();
     }
     await a.getByRole('button',{name:'주보 닫기'}).click();
    }
   }
   if (width < 900) {
    for (const [i, [, , weeks]] of students.entries()) {
     if (i) await a.goto(`#/s/${studentToken(i)}/me`);
     await waitForDoor(a, weeks);
     await shot(a, `student-me-${weeks}`);
     if (weeks === 14) {
      await a.getByRole('list',{name:'이 돌문의 주일'}).getByRole('button').last().click();
      await shot(a, 'student-me-14-selected');
     }
    }
   }
   await a.clock.setFixedTime(addDays(sunday,2));
   await a.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
   await a.goto(`#/s/${STUDENT}`);
   await a.getByRole('link',{name:/지난 주일 말씀/}).waitFor();
   await shot(a,'student-home-weekday');
   await a.goto(`#/s/${STUDENT}/sermon/${SUN}`); await shot(a,'student-sermon-detail');
   if(width===390) {
    await anon.setOffline(true); await shot(a,'state-offline'); await anon.setOffline(false);
    await a.goto(`#/s/${STUDENT}/sermon/2000-01-02`); await shot(a,'state-empty');
   }
   await anon.close();
   const {context:teacher,t}=await teacherPage(browser,opts);
   for(const [name,hash] of teacherRoutes) {
    await t.goto(hash);
    if (name === 'admin-bulletin-editor') await t.getByLabel('호수', {exact:true}).waitFor();
    if (name === 'teacher-student-detail') await waitForDoor(t, 8);
    await shot(t,name);
    if (name === 'teacher-attendance') {
     const roll = t.locator('button[aria-pressed]').filter({has:t.locator('span')}).last();
     const before = await roll.getAttribute('aria-pressed');
     await roll.click();
     await t.waitForFunction(() => !document.querySelector('button[aria-busy="true"]'));
     if (await roll.getAttribute('aria-pressed') === before) throw new Error('출석 누름이 반영되지 않았어요.');
     await shot(t,'teacher-attendance-changed');
     await roll.click();
     await t.waitForFunction(() => !document.querySelector('button[aria-busy="true"]'));
    }
    if (name === 'admin-bulletin-editor') {
     const issue = t.getByLabel('호수',{exact:true}), original = await issue.inputValue();
     await issue.fill(original + ' 수정');
     await t.getByRole('button',{name:'게시',exact:true}).click();
     await t.getByRole('button',{name:'지금 게시하기'}).waitFor();
     await shot(t, 'admin-confirm');
     await t.getByRole('group',{name:'게시',exact:true}).getByRole('button',{name:'취소'}).click();
     await issue.fill(original);
    }
    if (name === 'admin-bulletin-editor') {
     const toggle = t.getByRole('button',{name:/게시 전 미리보기/});
     if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
     const preview = t.locator('[data-story]:visible');
     await preview.getByRole('button',{name:'다음 장'}).click();
     await preview.evaluate(el => el.parentElement.scrollIntoView({block:'start'}));
     const next = preview.getByRole('button',{name:'다음 장'});
     const reachable = await next.evaluate(el => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
     });
     if (!reachable) throw new Error('관리 미리보기의 다음 장이 저장 줄에 가려졌어요.');
     await shot(t,'admin-story-preview');
    }

   }
   if(width===390) {
    await t.goto('#/t/admin/roster'); await settle(t);
    await t.getByRole('button',{name:/한빛나/}).click(); await shot(t,'admin-roster-expanded');
    await t.goto('#/t/admin/classes'); await settle(t);
    await t.getByRole('button',{name:/고하람 선생님.*나/}).click(); await shot(t,'admin-teacher-profile');
    await t.goto(`#/t/class/${STUDENT}`); await settle(t);
    await t.getByRole('button',{name:'링크 공유',exact:true}).click(); await shot(t,'state-toast');
   }
   await teacher.close();
   if(width===390) {
    const denied=await browser.newContext(opts); const d=await denied.newPage();
    await d.goto('#/t'); await d.getByLabel('이메일').fill('shots-uninvited@example.com'); await d.getByLabel('이름').fill('문로운');
    await d.getByRole('button',{name:'에뮬레이터 로그인'}).click();
    await d.getByText('아직 초대되지 않은 계정이에요').waitFor(); await shot(d,'uninvited'); await denied.close();
    const inApp=await browser.newContext({...opts,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 KAKAOTALK 10.4.0'});
    const k=await inApp.newPage(); await k.goto('#/t'); await shot(k,'login-in-app'); await inApp.close();
    const broken=await browser.newContext(opts); const b=await broken.newPage();
    let hold=true; const held=[];
    await b.route('**/google.firestore.v1.Firestore/Listen/**',route=>hold ? held.push(route) : route.abort());
    await b.goto(`#/s/${STUDENT}`); await shot(b,'state-loading');
    hold=false; await Promise.all(held.map(route=>route.abort()));
    await b.getByText('불러오지 못했어요').waitFor({timeout:25000}); await shot(b,'state-load-error'); await broken.close();
   }
  }
 }
} finally {
 await browser.close();
 writeFileSync(`${outDir}/layout-checks.json`,JSON.stringify(checks,null,2));
}
console.log(`찍었어요: ${outDir} (${checks.length}장)`);
const failures=checks.filter(x=>x.scrollWidth>x.width || x.h1!==1 || x.classIdsInDom || x.paperVisible===false || ('stops' in x && (x.stops!==12 || !x.aligned || !x.unobstructed || !x.lastStopReachable || (x.width >= 390 && !x.lastStopFits))));
if(failures.length) { console.error('확인할 화면:',failures); process.exitCode=1; }
