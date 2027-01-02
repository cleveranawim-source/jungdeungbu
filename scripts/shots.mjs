// 디자인 점검: 360×740·390×844 낮/밤, 1280×844 낮에서 누구나 보는 화면(다섯 탭과 안쪽 화면)과 관리자 화면을 찍어요.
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
const OLD_TEACHER = 'shots-old-teacher@example.com'; // 예전에 초대받은 반 선생님(권한 없음)
const SERMON_TITLE = '지금의 자리에서 감사';
const pad = (n) => String(n).padStart(2, '0');
const id = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** 앱의 nearestSunday 와 같은 규칙: 금·토요일은 다가오는 주일, 월~목은 지난 주일, 일요일은 당일. */
function nearestSunday(now) {
  const day = now.getDay();
  return addDays(now, day >= 5 ? 7 - day : -day);
}
const sunday = nearestSunday(new Date());
const SUN = id(sunday);
const ago = (weeks) => id(addDays(sunday, -7 * weeks));
const MM = pad(sunday.getMonth() + 1);
// 학생 상세의 첫 학생은 8주, 나머지는 연속 출석 표시가 달라지는 주차별 견본이다.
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

// 반별 명단 견본: 성과 이름을 엇갈려 지어낸 이름(실제 학생과 무관). 반마다 [출석, 전체] 숫자에 맞춘다.
const FAMILY = ['강', '고', '권', '남', '노', '도', '류', '문', '배', '서', '오', '임', '장'];
const GIVEN = ['가온', '나래', '다온', '라온', '마루', '바다', '새봄', '아름', '지율', '하람', '한결'];
const invented = (n) => FAMILY[n % FAMILY.length] + GIVEN[(n * 7) % GIVEN.length];
const HOMEROOMS = ['강다은', '권소율', '노태윤', '류하진', '오세린', '정한결', '장시온'];
let serial = 0;
const ROSTER = {
  sunday: ago(1),
  classes: CLASSES.map(([, , short, present, total], i) => ({
    name: short,
    teachers: i % 3 === 0 ? [HOMEROOMS[i], '허예준'] : [HOMEROOMS[i]],
    students: Array.from({ length: total }, (_, k) => ({ name: invented(serial++), present: k < present })),
  })),
};
const OFFERINGS = {
  tithe: ['강가온', '문새봄', '서민아'],
  thanks: ['고하람', '오세린', '정한결', '배서윤', '무명'],
  weekly: ROSTER.classes.flatMap((c) => c.students.filter((p) => p.present).map((p) => p.name)).slice(0, 24),
};

async function seedAll() {
  const env = await initializeTestEnvironment({ projectId: 'demo-jungdeungbu', firestore: { host: '127.0.0.1', port: 8080 } });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const put = (path, data) => setDoc(doc(db, path), data);
    await put(`invites/${ADMIN}`, { name: '고하람', title: '목사님', role: 'admin', classIds: [] });
    await put(`invites/${OLD_TEACHER}`, { name: '강다은', role: 'teacher', classIds: ['shot-roster-a-01'] });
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
      birthdays: [
        { name: '도하은', date: `${MM}-03` }, { name: '남지율', date: `${MM}-11` },
        { name: '서가온', date: `${MM}-${pad(sunday.getDate())}` }, { name: '정새벽', date: `${MM}-28` },
      ],
      // 반별 명단과 헌금하신 분 이름: 게시된 주보에 복사된 것(누구나 읽는다). 반 ID·학생 문서 ID는 없다.
      roster: ROSTER,
      offerings: { sunday: ago(1), ...OFFERINGS },
    });
    // 담당자가 적어 둔 원본(관리자만 읽는다). 이번 주일 것은 아직 없어 「드린 예물」이 지난주 명단으로 열린다.
    await put(`offerings/${ago(1)}`, { date: ago(1), ...OFFERINGS, updatedBy: 'seed', updatedAt: Timestamp.now() });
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
      ],
      place: { name: '견본 예배실', address: '견본시 견본로 1', mapUrl: 'https://example.com/map' },
      churchPhone: '010-0000-0000',
    });
    await put('memberInfo/main', {
      servants: [
        { role: '교장', names: '정은호 장로님' }, { role: '담당', names: '고하람 목사님' },
        { role: '부장', names: '문새봄 부장님' }, { role: '부감', names: '서민아 집사님' },
        { role: '총무', names: '조현우 선생님' }, { role: '서기', names: '문지아, 한이레 선생님', group: 'people' }, { role: '회계', names: '백승아 선생님' },
        { role: '교사', names: '강다은 권소율 노태윤 류하진 오세린 정한결 장시온 허예준' },
        // 학생임원 및 팀장(지어낸 이름): 한 사람인 줄과 둘인 줄
        { role: '회장', names: '도하은', group: 'teams' }, { role: '부회장', names: '남지율', group: 'teams' },
        { role: '총무', names: '배서윤', group: 'teams' }, { role: '회계', names: '임도윤', group: 'teams' },
        { role: '서기', names: '윤가온', group: 'teams' },
        { role: '예배팀장', names: '서이든, 강새봄', group: 'teams' }, { role: '찬양팀장', names: '노나래, 류마루', group: 'teams' },
        { role: '봉사팀장', names: '문가온, 오한결', group: 'teams' },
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
    // 리조이스: 이번 주일과 지난 두 주일의 찬양(영상 ID는 지어낸 것 — 찍는 동안 유튜브에는 나가지 않는다)
    const praise = (date, songs) => put(`rejoice/${date}`, { date, songs: songs.map(([title, videoId]) => ({ title, videoId })), updatedBy: 'seed', updatedAt: Timestamp.now() });
    await praise(SUN, [['은혜 아니면', 'shot_song_a'], ['주의 집에 거하는 자', 'shot_song_b'], ['나는 예배자입니다', 'shot_song_c'], ['주님 말씀 앞에 선', 'shot_song_d']]);
    await praise(ago(1), [['예수 우리 왕이여', 'shot_song_e'], ['주를 향한 나의 사랑을', 'shot_song_f'], ['은혜 아니면', 'shot_song_a']]);
    await praise(ago(2), [['주님 큰 영광 받으소서', 'shot_song_g'], ['내 모습 이대로', 'shot_song_h']]);
    await put('announcements/a1', { title: '중등부 겨울 수련회 신청', body: '12월 7일까지 반 선생님께 신청해 주세요. 회비 3만 원', startDate: ago(1), endDate: id(addDays(sunday, 21)), pinned: true, createdAt: Timestamp.now() });
    await put('announcements/a2', { title: '성탄 찬양 연습', body: '예배 후 2층 교육관에서 30분', startDate: SUN, endDate: SUN, pinned: false, createdAt: Timestamp.now() });
    await put('classes/shot-roster-a-01/prayers/p1', { authorUid: 'u1', studentName: '박별', text: '다음 주 시험 잘 볼 수 있게 기도해 주세요.', createdAt: Timestamp.now() });
    await put('classes/shot-roster-a-01/prayers/p2', { authorUid: 'u2', studentName: '최하람', text: '할머니가 빨리 나으시도록\n함께 기도해 주세요.', createdAt: Timestamp.now() });
    // 새 기도함: 누구나 보내고 읽는 한 사람만 읽는다(이름은 비어 있을 수 있다)
    await put('prayerInbox/i1', { name: '가온', text: '다음 주 시험을 차분하게 볼 수 있게 기도해 주세요.', createdAt: Timestamp.now() });
    await put('prayerInbox/i2', { name: '', text: '할머니가 빨리 나으시도록\n기도 부탁드려요.', createdAt: Timestamp.now() });
    await put('prayers/t1', { authorUid: 'u3', studentName: '정새벽', classId: 'shot-roster-a-01', text: '친구 관계 때문에 마음이 힘들어요.', createdAt: Timestamp.now() });
  });
  await env.cleanup();
}

// 유튜브 재생 틀 자리에는 영상처럼 보이는 어두운 칸을 그린다(바깥 요청 없이 찍는다). 올리는 화면의 영상 작은 그림도 같은 색 칸으로 대신한다.
const POSTER = `<!doctype html><meta charset="utf-8"><body style="margin:0;height:100vh;display:grid;place-items:center;background:linear-gradient(135deg,#1b2a4a,#0d1424)">
<div style="width:64px;height:44px;border-radius:12px;background:#e53935;display:grid;place-items:center"><div style="border-left:18px solid #fff;border-top:11px solid transparent;border-bottom:11px solid transparent;margin-left:4px"></div></div>`;
const THUMB = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b2a4a"/><stop offset="1" stop-color="#0d1424"/></linearGradient></defs><rect width="320" height="180" fill="url(#g)"/><rect x="128" y="68" width="64" height="44" rx="12" fill="#e53935"/><path d="M152 79l20 11-20 11z" fill="#fff"/></svg>';
async function noYouTube(context) {
  await context.route('https://www.youtube-nocookie.com/**', (route) => route.fulfill({ contentType: 'text/html', body: POSTER }));
  await context.route('https://i.ytimg.com/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: THUMB }));
}

const settle = async (p) => { await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(350); };

async function teacherPage(browser, opts) {
  const context = await browser.newContext(opts);
  await noYouTube(context);
  const t = await context.newPage();
  await t.clock.setFixedTime(sunday);
  await t.goto('#/t');
  await t.getByLabel('이메일').fill(ADMIN);
  await t.getByLabel('이름').fill('고하람');
  await t.getByRole('button', { name: '에뮬레이터 로그인' }).click();
  await t.getByRole('tablist', { name: '관리자 메뉴' }).waitFor();
  return { context, t };
}
// 누구나 보는 화면: [이름, 주소, 기다릴 것]
const openRoutes = [
  ['open-week', '#/', '[data-part="order"]'],
  ['open-news', '#/news', '[data-part="news"]'],
  ['open-class', '#/class', '[data-part="roster"]'],
  ['open-guide', '#/guide', '[data-part="contacts"]'],
  ['open-archive', '#/guide/archive', 'main a'],
  ['open-past', `#/bulletin/${ago(1)}`, '[data-bulletin]'],
  ['open-sermons', '#/sermon', 'main a'],
  ['open-sermon', `#/sermon/${SUN}`, 'main h2'],
  ['open-rejoice', '#/rejoice', '[data-part="rejoice-past"]'],
  ['open-rejoice-past', `#/rejoice/${ago(1)}`, '[data-part="rejoice"] iframe'],
];
const teacherRoutes = [
  ['admin-bulletin', '#/t'],
  ['admin-class', '#/t/class'], ['admin-student-detail', `#/t/class/${STUDENT}`],
  ['admin-menu', '#/t/admin'], ['admin-prayers', '#/t/admin/prayers'],
  ['admin-bulletin-editor', '#/t/admin/bulletin'], ['admin-info', '#/t/admin/info'],
  ['admin-roster', '#/t/admin/roster'], ['admin-stats', '#/t/admin/attendance'], ['admin-offerings', '#/t/admin/offerings'],
  ['admin-classes-teachers', '#/t/admin/classes'], ['admin-announcements', '#/t/admin/announcements'],
  ['admin-sermon-editor', '#/t/admin/sermon'], ['admin-rejoice', '#/t/admin/rejoice'],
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
    for (const width of [390, 360, 1280]) {
      if (width === 1280 && scheme === 'dark') continue;
      // 기기 색 설정 대신 앱이 처음 읽는 선택값을 준비한다.
      const opts = {
        viewport: { width, height: width === 360 ? 740 : 844 }, deviceScaleFactor: 1, baseURL: base,
        storageState: { cookies: [], origins: [{ origin: new URL(base).origin, localStorage: [{ name: 'jd-theme', value: scheme }] }] },
      };
      /** full = 화면 전체를 한 장으로(길게). 아니면 지금 보이는 곳만. */
      const shot = async (p, name, full = false) => {
        await settle(p);
        if (await p.locator('html').getAttribute('data-theme') !== scheme) throw new Error(name + ' 화면 색을 확인해 주세요.');
        await p.mouse.move(0, 0);
        const check = await p.evaluate(ids => ({
          width: innerWidth, scrollWidth: document.documentElement.scrollWidth,
          // 화면 제목은 하나(열린 창이 있으면 그 안은 h2)
          h1: document.querySelectorAll('h1').length,
          classIdsInDom: ids.some(id => document.documentElement.outerHTML.includes(id)),
        }), CLASSES.map(([id]) => id));
        if (name === 'open-week') {
          // 열자마자: 표어와 날짜, 언제·어디서, 오늘 말씀 제목이 첫 화면 안에 들어온다
          check.firstScreen = await p.evaluate(() => {
            const dock = document.querySelector('[role=tablist]').getBoundingClientRect();
            const inView = el => { const box = el?.getBoundingClientRect(); return Boolean(box) && box.width > 0 && box.top >= 0 && box.bottom <= dock.top; };
            return inView(document.querySelector('[data-mast] h1')) && inView(document.querySelector('[data-part="when"]'))
              && inView(document.querySelector('[data-part="word"] h2 + p'));
          });
          Object.assign(check, await p.getByRole('table', { name: '예배 순서' }).evaluate(table => {
            const rows = table.tBodies[0].rows;
            const frame = table.getBoundingClientRect();
            const aligned = [...rows].every(row => {
              const [name, title, person] = row.cells;
              const box = title.getBoundingClientRect();
              return getComputedStyle(name).textAlign === 'left' && getComputedStyle(title).textAlign === 'center'
                && getComputedStyle(person).textAlign === 'right' && Math.abs(box.left + box.width / 2 - (frame.left + frame.width / 2)) < 1
                && [...row.cells].every(c => c.scrollWidth <= c.clientWidth + 1);
            });
            return { stops: rows.length, aligned };
          }));
        }
        const file = `${name}-${width}-${scheme}.png`;
        checks.push({ file, ...check });
        await p.evaluate(anonymousCapture);
        try { await p.screenshot({ path: `${outDir}/${file}`, fullPage: full }); }
        finally { await p.evaluate(() => window.__restoreCapture?.()); }
      };

      // ---- 누구나 보는 화면: 로그인 없이 주소만 연다
      const anon = await browser.newContext(opts); await noYouTube(anon); const a = await anon.newPage();
      await a.clock.setFixedTime(sunday);
      await a.goto('#/t'); await shot(a, 'login');
      for (const [name, hash, ready] of openRoutes) {
        await a.goto(hash);
        await a.locator(ready).first().waitFor();
        await shot(a, name);
        // 탭 화면은 위에서 아래까지 한 장으로도 남긴다(구역 사이 간격과 순서를 한눈에 본다)
        if (['open-week', 'open-news', 'open-class', 'open-guide', 'open-rejoice'].includes(name)) {
          await shot(a, name + '-full', true);
        }
        if (name === 'open-week') {
          // 읽어 내려가면 머리가 접힌 한 줄로 바뀐다
          await a.locator('[data-part="order"]').evaluate(el => el.scrollIntoView({ block: 'start' }));
          await a.locator('[data-compact]').waitFor();
          await shot(a, 'open-week-folded');
          if (width === 360) {
            await a.setViewportSize({ width, height: 640 });
            await a.evaluate(() => window.scrollTo(0, 0));
            await shot(a, 'open-week-short');
            await a.setViewportSize(opts.viewport);
          }
        }
        if (name === 'open-class') {
          // 다른 반을 고른 모습
          const rooms = a.locator('[data-part="roster"]').getByRole('group', { name: '반' }).getByRole('button');
          if (await rooms.count() > 1) { await rooms.nth(1).click(); await shot(a, 'open-class-picked'); }
        }
      }
      // 기도 제목: 어느 화면에서나 떠 있는 단추로 연다
      await a.goto('#/');
      await a.getByRole('button', { name: '기도 제목' }).click();
      const sheet = a.getByRole('dialog');
      await sheet.getByRole('button', { name: '목사님께 보내기' }).waitFor();
      await shot(a, 'open-prayer');
      if (width !== 360) {
        await sheet.getByRole('textbox', { name: '기도 제목' }).fill('이번 주 친구와 화해할 수 있게 기도해 주세요.');
        await sheet.getByLabel('이름').fill('하람');
        await shot(a, 'open-prayer-filled');
        if (scheme === 'light') {
          await sheet.getByRole('button', { name: '목사님께 보내기' }).click();
          await sheet.getByRole('heading', { name: '함께 기도할게요' }).waitFor();
          await shot(a, 'open-prayer-sent');
        }
      }
      await sheet.getByRole('button', { name: '닫기' }).click();
      // 주중: 지난 주일의 주보가 그대로 「이번 주」
      await a.clock.setFixedTime(addDays(sunday, 2));
      await a.goto('about:blank'); await a.goto('#/');
      await a.locator('[data-part="order"]').waitFor();
      await shot(a, 'open-week-weekday');
      if (width === 390) {
        await anon.setOffline(true); await shot(a, 'state-offline'); await anon.setOffline(false);
        await a.goto('#/sermon/2000-01-02'); await shot(a, 'state-empty');
      }
      await anon.close();

      // ---- 관리자 화면
      const { context: teacher, t } = await teacherPage(browser, opts);
      for (const [name, hash] of teacherRoutes) {
        await t.goto(hash);
        if (name === 'admin-bulletin') await t.locator('[data-bulletin]').waitFor();
        if (name === 'admin-bulletin-editor') await t.getByLabel('호수', { exact: true }).waitFor();
        if (name === 'admin-student-detail') await t.getByRole('heading', { name: '서가온', exact: true }).waitFor();
        if (name === 'admin-rejoice') await t.getByLabel('1번 곡 제목').waitFor();
        if (name === 'admin-prayers') {
          // 처음 한 번: 읽는 사람을 정하는 화면 → 정한 뒤의 기도함 → 접어 둔 예전 글
          const claim = t.getByRole('button', { name: '내가 읽을게요' });
          await t.getByRole('heading', { name: /기도 제목을 읽을 한 사람|보내온 기도 제목/ }).first().waitFor();
          if (await claim.count()) {
            await shot(t, 'admin-prayers-claim');
            await claim.click();
            await t.getByRole('button', { name: /계정으로 정하기$/ }).click();
            // 알림 쪽지(3.5초)가 다음 화면들의 캡처에 남지 않게 기다린다
            await t.waitForTimeout(3800);
          }
          await t.getByRole('heading', { name: '보내온 기도 제목' }).waitFor();
        }
        await shot(t, name);
        if (name === 'admin-prayers' && width !== 360) {
          await t.getByRole('button', { name: /예전 기도 제목/ }).click();
          await t.getByRole('list', { name: '예전 기도 제목' }).waitFor();
          await t.locator('button[aria-expanded]').filter({ hasText: '예전 기도 제목' }).evaluate(el => el.scrollIntoView({ block: 'start' }));
          await shot(t, 'admin-prayers-old');
          continue;
        }
        if (name === 'admin-rejoice') await shot(t, 'admin-rejoice-full', true);
        if (name === 'admin-offerings') {
          await t.getByRole('heading', { name: /십일조/ }).waitFor();
          // 「명단에서 고르기」를 펼친 모습
          await t.getByRole('button', { name: /명단에서 고르기/ }).first().click();
          await shot(t, 'admin-offerings-pick');
          // 금액을 곁들여 적었을 때: 받지 않고 그 자리에서 알린다(입력칸이 줄어들지 않아야 한다)
          const typed = t.getByLabel('명단에 없는 이름').first();
          await t.getByRole('button', { name: /명단에서 고르기/ }).first().click();
          await typed.fill('손님 5만');
          await typed.evaluate(el => el.scrollIntoView({ block: 'center' }));
          await shot(t, 'admin-offerings-amount');
          await typed.fill('');
        }
        if (name === 'admin-class') {
          // 이름을 눌러 출석을 바꾼 모습(도장), 그리고 지난 주일로 옮긴 모습(날짜 줄이 따라 내려온다)
          const roll = t.locator('main button[aria-pressed]').last();
          const before = await roll.getAttribute('aria-pressed');
          await roll.click();
          await t.waitForFunction(() => !document.querySelector('button[aria-busy="true"]'));
          if (await roll.getAttribute('aria-pressed') === before) throw new Error('출석 누름이 반영되지 않았어요.');
          await shot(t, 'admin-class-changed');
          await roll.click();
          await t.waitForFunction(() => !document.querySelector('button[aria-busy="true"]'));
          await t.getByRole('button', { name: '지난 주일' }).click();
          await t.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
          await shot(t, 'admin-class-past');
        }
        if (name === 'admin-bulletin-editor') {
          const issue = t.getByLabel('호수', { exact: true }), original = await issue.inputValue();
          await issue.fill(original + ' 수정');
          await shot(t, 'admin-editor-dirty');
          await t.getByRole('button', { name: '게시', exact: true }).click();
          await t.getByRole('button', { name: '지금 게시하기' }).waitFor();
          await shot(t, 'admin-confirm');
          await t.getByRole('group', { name: '게시', exact: true }).getByRole('button', { name: '취소' }).click();
          await issue.fill(original);
          const toggle = t.getByRole('button', { name: /좁은 미리보기/ });
          if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
          const preview = t.locator('#editor-preview [data-bulletin]');
          await preview.waitFor();
          await preview.evaluate(el => el.scrollIntoView({ block: 'start' }));
          await shot(t, 'admin-preview');
        }
      }
      if (width === 390) {
        await t.goto('#/t/admin/roster'); await settle(t);
        await t.getByRole('button', { name: /한빛나/ }).click(); await shot(t, 'admin-roster-expanded');
        await t.goto('#/t/admin/classes'); await settle(t);
        await t.getByRole('button', { name: /고하람 목사님.*나/ }).click(); await shot(t, 'admin-teacher-profile');
      }
      await teacher.close();
      if (width === 390) {
        const denied = await browser.newContext(opts); const d = await denied.newPage();
        await d.goto('#/t'); await d.getByLabel('이메일').fill('shots-uninvited@example.com'); await d.getByLabel('이름').fill('문로운');
        await d.getByRole('button', { name: '에뮬레이터 로그인' }).click();
        await d.getByText('관리자로 초대되지 않은 계정이에요').waitFor(); await shot(d, 'uninvited'); await denied.close();
        const old = await browser.newContext(opts); const o = await old.newPage();
        await o.goto('#/t'); await o.getByLabel('이메일').fill(OLD_TEACHER); await o.getByLabel('이름').fill('강다은');
        await o.getByRole('button', { name: '에뮬레이터 로그인' }).click();
        await o.getByText('이제 로그인하지 않아도 돼요').waitFor(); await shot(o, 'view-only'); await old.close();
        const inApp = await browser.newContext({ ...opts, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 KAKAOTALK 10.4.0' });
        const k = await inApp.newPage(); await k.goto('#/t'); await shot(k, 'login-in-app'); await inApp.close();
        const broken = await browser.newContext(opts); const b = await broken.newPage();
        let hold = true; const held = [];
        await b.route('**/google.firestore.v1.Firestore/Listen/**', route => hold ? held.push(route) : route.abort());
        await b.goto('#/'); await shot(b, 'state-loading');
        hold = false; await Promise.all(held.map(route => route.abort()));
        await b.getByText('불러오지 못했어요').waitFor({ timeout: 25000 }); await shot(b, 'state-load-error'); await broken.close();
      }
    }
  }
} finally {
  await browser.close();
  writeFileSync(`${outDir}/layout-checks.json`, JSON.stringify(checks, null, 2));
}
console.log(`찍었어요: ${outDir} (${checks.length}장)`);
const failures = checks.filter(x => x.scrollWidth > x.width || x.h1 !== 1 || x.classIdsInDom || x.firstScreen === false || ('stops' in x && (x.stops !== 12 || !x.aligned)));
if (failures.length) { console.error('확인할 화면:', failures); process.exitCode = 1; }
