/**
 * OMNARIS Local Offline Creators:
 * Gives Local Offline AI the SAME rich output cards as Normal AI:
 *  - Runnable Code Generation (Python, JS/TS, React, SQL, HTML/CSS, C++, Java)
 *  - Interactive Live Web App Preview (`webHtml` + `webTitle`)
 *  - Downloadable Document Studio (`ReadyDocumentSpec` -> `.doc` & `.md`)
 *  - Crisp Vector Diagrams & Flowcharts (`imageSvg` + `imageTitle` -> PNG download)
 */

import type { ReadyDocumentSpec } from './olymgateAiConfig';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function slugifyFilename(text: string): string {
  const slug = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug || 'olymgate-document';
}

function extractSubject(prompt: string, stripPattern: RegExp, fallback: string): string {
  const cleaned = prompt
    .replace(stripPattern, '')
    .replace(/[.?!]+$/, '')
    .trim();
  return cleaned.length >= 2 ? cleaned : fallback;
}

// ---------------------------------------------------------------------------
// 1. Offline Live Web App Builder (`webHtml` + `webTitle`)
// ---------------------------------------------------------------------------

export function tryGenerateOfflineWebApp(
  prompt: string
): { answer: string; webHtml: string; webTitle: string; suggestions: string[] } | null {
  const lower = prompt.toLowerCase();
  const wantsWeb =
    /\b(build|create|make|design|generate|code)\b.*\b(web\s*app|website|web\s*page|landing\s*page|portfolio\s*(?:page|site|website)|calculator\s*(?:app|web)?|todo\s*(?:app|list)|to-do\s*(?:app|list)|timer\s*app|pomodoro\s*app|quiz\s*app|html\s*page)\b/.test(
      lower
    );
  if (!wantsWeb) return null;

  if (/\bcalculator\b/.test(lower)) {
    const webTitle = 'Interactive Calculator App';
    const webHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${webTitle}</title>
<style>
  *{box-sizing:border-box;font-family:system-ui,-apple-system,sans-serif}
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0f1a;color:#f8fafc;padding:12px}
  .calc{width:100%;max-width:320px;background:#141a2b;border:1px solid rgba(255,255,255,.12);border-radius:20px;padding:14px;box-shadow:0 18px 40px rgba(0,0,0,.45)}
  .screen{background:#0b0f1a;border-radius:14px;padding:12px 14px;text-align:right;margin-bottom:12px;min-height:66px;display:flex;flex-direction:column;justify-content:flex-end}
  .expr{font-size:12px;color:#94a3b8;min-height:16px;word-break:break-all}
  .val{font-size:28px;font-weight:700;letter-spacing:-0.02em;word-break:break-all}
  .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
  button{height:44px;border:0;border-radius:12px;font-size:16px;font-weight:600;cursor:pointer;background:#1f2940;color:#fff;transition:transform .08s,background .15s}
  button:hover{background:#2b3856}
  button:active{transform:scale(.96)}
  .op{background:#2a2344;color:#c4b5fd}
  .eq{background:#ff6b00;color:#fff;grid-column:span 2}
  .eq:hover{background:#ff8533}
  .clr{background:#3b1d2a;color:#fda4af}
</style>
</head>
<body>
  <div class="calc">
    <div class="screen"><div class="expr" id="expr"></div><div class="val" id="val">0</div></div>
    <div class="grid">
      <button class="clr" onclick="clr()">C</button>
      <button class="op" onclick="del()">⌫</button>
      <button class="op" onclick="add('%')">%</button>
      <button class="op" onclick="add('/')">÷</button>
      <button onclick="add('7')">7</button><button onclick="add('8')">8</button><button onclick="add('9')">9</button><button class="op" onclick="add('*')">×</button>
      <button onclick="add('4')">4</button><button onclick="add('5')">5</button><button onclick="add('6')">6</button><button class="op" onclick="add('-')">−</button>
      <button onclick="add('1')">1</button><button onclick="add('2')">2</button><button onclick="add('3')">3</button><button class="op" onclick="add('+')">+</button>
      <button onclick="add('0')">0</button><button onclick="add('.')">.</button><button class="eq" onclick="calc()">=</button>
    </div>
  </div>
  <script>
    let cur='';
    const exprEl=document.getElementById('expr'), valEl=document.getElementById('val');
    function render(){valEl.textContent=cur||'0';}
    function add(c){cur+=c;render();}
    function clr(){cur='';exprEl.textContent='';render();}
    function del(){cur=cur.slice(0,-1);render();}
    function calc(){
      try{
        if(!/^[0-9+\\-*/%.()\\s]+$/.test(cur)) return;
        const out=Function('return ('+cur.replace(/%/g,'/100')+')')();
        exprEl.textContent=cur+' =';
        cur=Number.isFinite(out)?String(Number(out.toFixed(8))):'Error';
        render();
      }catch{valEl.textContent='Error';cur='';}
    }
  </script>
</body>
</html>`;
    return {
      answer:
        '### Built Your Interactive Calculator Web App (Offline)\nI generated a self-contained HTML/CSS/JS calculator with keyboard-safe expression evaluation, clear/backspace controls, and instant live preview below.',
      webHtml,
      webTitle,
      suggestions: ['Build a Todo List web app', 'Build a Pomodoro timer app', 'Solve x^2 - 5x + 6 = 0'],
    };
  }

  if (/\b(todo|to-do|task)\b/.test(lower)) {
    const webTitle = 'Interactive Study Task & Todo App';
    const webHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${webTitle}</title>
<style>
  *{box-sizing:border-box;font-family:system-ui,-apple-system,sans-serif}
  body{margin:0;min-height:100vh;background:#0b0f1a;color:#f1f5f9;display:flex;justify-content:center;padding:28px 16px}
  .app{width:100%;max-width:480px;background:#141a2b;border:1px solid rgba(255,255,255,.12);border-radius:22px;padding:22px}
  h1{margin:0 0 4px;font-size:22px}
  p{margin:0 0 16px;font-size:13px;color:#94a3b8}
  form{display:flex;gap:8px;margin-bottom:16px}
  input{flex:1;padding:11px 14px;border-radius:12px;border:1px solid rgba(255,255,255,.15);background:#0b0f1a;color:#fff;font-size:14px}
  button.add{padding:0 18px;border:0;border-radius:12px;background:#ff6b00;color:#fff;font-weight:600;cursor:pointer}
  ul{list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:8px}
  li{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 14px;border-radius:12px;background:#1b2338}
  li.done span{text-decoration:line-through;color:#64748b}
  li label{display:flex;align-items:center;gap:10px;cursor:pointer;flex:1;font-size:14px}
  .del{background:transparent;border:0;color:#fda4af;cursor:pointer;font-size:13px}
</style>
</head>
<body>
  <div class="app">
    <h1>Daily Tasks</h1>
    <p id="stats">0 completed</p>
    <form id="f"><input id="inp" placeholder="Add a study task or goal..." required /><button class="add" type="submit">Add</button></form>
    <ul id="list"></ul>
  </div>
  <script>
    const items=[{text:'Review core concepts with active recall',done:false},{text:'Solve 5 practice problems',done:false}];
    const list=document.getElementById('list'), stats=document.getElementById('stats'), inp=document.getElementById('inp');
    function draw(){
      list.innerHTML='';
      items.forEach((it,i)=>{
        const li=document.createElement('li'); if(it.done) li.className='done';
        const lbl=document.createElement('label');
        const cb=document.createElement('input'); cb.type='checkbox'; cb.checked=it.done;
        cb.onchange=()=>{it.done=cb.checked;draw();};
        const sp=document.createElement('span'); sp.textContent=it.text;
        lbl.append(cb,sp);
        const btn=document.createElement('button'); btn.className='del'; btn.textContent='Remove';
        btn.onclick=()=>{items.splice(i,1);draw();};
        li.append(lbl,btn); list.append(li);
      });
      stats.textContent=items.filter(i=>i.done).length+' of '+items.length+' completed';
    }
    document.getElementById('f').onsubmit=(e)=>{e.preventDefault();if(!inp.value.trim())return;items.unshift({text:inp.value.trim(),done:false});inp.value='';draw();};
    draw();
  </script>
</body>
</html>`;
    return {
      answer:
        '### Built Your Interactive Todo List Web App (Offline)\nAdd tasks, mark them complete, and track live progress directly inside the interactive preview below.',
      webHtml,
      webTitle,
      suggestions: ['Build a Pomodoro timer app', 'Build a calculator web app', 'Write a 7-day study plan'],
    };
  }

  if (/\b(timer|pomodoro|stopwatch)\b/.test(lower)) {
    const webTitle = 'Pomodoro Focus Timer App';
    const webHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${webTitle}</title>
<style>
  *{box-sizing:border-box;font-family:system-ui,-apple-system,sans-serif}
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:#090d18;color:#fff;padding:16px}
  .card{width:100%;max-width:360px;text-align:center;background:#131a2c;border:1px solid rgba(255,255,255,.12);border-radius:26px;padding:28px}
  .modes{display:flex;gap:8px;justify-content:center;margin-bottom:20px}
  .modes button{padding:7px 14px;border-radius:999px;border:1px solid rgba(255,255,255,.14);background:transparent;color:#cbd5e1;cursor:pointer;font-size:12px}
  .modes button.active{background:#ff6b00;border-color:#ff6b00;color:#fff;font-weight:600}
  .clock{font-size:64px;font-weight:700;font-variant-numeric:tabular-nums;margin:10px 0 22px}
  .actions{display:flex;gap:10px;justify-content:center}
  .primary{padding:12px 26px;border:0;border-radius:14px;background:#ff6b00;color:#fff;font-weight:700;cursor:pointer;font-size:15px}
  .ghost{padding:12px 18px;border:1px solid rgba(255,255,255,.15);border-radius:14px;background:transparent;color:#fff;cursor:pointer}
</style>
</head>
<body>
  <div class="card">
    <div class="modes">
      <button class="active" onclick="setMode(25,this)">Focus 25m</button>
      <button onclick="setMode(5,this)">Break 5m</button>
      <button onclick="setMode(50,this)">Deep 50m</button>
    </div>
    <div class="clock" id="clk">25:00</div>
    <div class="actions">
      <button class="primary" id="toggle" onclick="toggle()">Start</button>
      <button class="ghost" onclick="reset()">Reset</button>
    </div>
  </div>
  <script>
    let base=25*60, sec=base, timer=null;
    const clk=document.getElementById('clk'), btn=document.getElementById('toggle');
    function draw(){clk.textContent=String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');}
    function setMode(m,el){clearInterval(timer);timer=null;btn.textContent='Start';base=m*60;sec=base;document.querySelectorAll('.modes button').forEach(b=>b.classList.remove('active'));el.classList.add('active');draw();}
    function toggle(){if(timer){clearInterval(timer);timer=null;btn.textContent='Resume';return;}btn.textContent='Pause';timer=setInterval(()=>{if(sec>0){sec--;draw();}else{clearInterval(timer);timer=null;btn.textContent='Done!';}},1000);}
    function reset(){clearInterval(timer);timer=null;sec=base;btn.textContent='Start';draw();}
    draw();
  </script>
</body>
</html>`;
    return {
      answer:
        '### Built Your Pomodoro Focus Timer App (Offline)\nSwitch between 25m Focus, 5m Break, and 50m Deep Work modes with live countdown controls below.',
      webHtml,
      webTitle,
      suggestions: ['Build a Todo List web app', 'Give me effective study tips', 'Write a study timetable'],
    };
  }

  // Generic Portfolio / Landing Page Builder
  const topic = extractSubject(
    prompt,
    /^(?:please\s+)?(?:build|create|make|design|generate|code)\s+(?:me\s+)?(?:a\s+|an\s+)?(?:modern\s+|responsive\s+)?(?:portfolio\s+(?:website|page|site)|landing\s+page|website|web\s*app|web\s*page)\s*(?:for|about|of)?\s*/i,
    'Student Innovator Portfolio'
  );
  const safeTopic = escapeXml(topic);
  const webTitle = `${topic.slice(0, 42)} — Live Preview`;
  const webHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${safeTopic}</title>
<style>
  *{box-sizing:border-box;font-family:system-ui,-apple-system,sans-serif}
  body{margin:0;background:#080c17;color:#f8fafc;line-height:1.6}
  header{max-width:960px;margin:0 auto;padding:24px 20px;display:flex;justify-content:space-between;align-items:center}
  .brand{font-weight:800;letter-spacing:-0.02em;font-size:18px;color:#fff}
  nav{display:flex;gap:18px;font-size:14px;color:#94a3b8}
  .hero{max-width:960px;margin:20px auto;padding:48px 20px;text-align:center}
  h1{font-size:clamp(28px,5vw,48px);line-height:1.1;margin:0 0 14px}
  .accent{color:#ff6b00}
  .sub{max-width:580px;margin:0 auto 28px;color:#94a3b8;font-size:16px}
  .cta{display:inline-block;padding:12px 26px;border-radius:999px;background:#ff6b00;color:#fff;font-weight:700;text-decoration:none;border:0;cursor:pointer}
  .grid{max-width:960px;margin:0 auto 48px;padding:0 20px;display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px}
  .card{background:#12182b;border:1px solid rgba(255,255,255,.1);border-radius:20px;padding:22px}
  .card h3{margin:0 0 8px;font-size:17px}
  .card p{margin:0;font-size:14px;color:#94a3b8}
</style>
</head>
<body>
  <header><div class="brand">${safeTopic}</div><nav><span>Overview</span><span>Projects</span><span>Contact</span></nav></header>
  <section class="hero">
    <h1>Welcome to <span class="accent">${safeTopic}</span></h1>
    <p class="sub">Crafted cleanly offline with responsive layout, crisp typography, and zero external dependencies.</p>
    <button class="cta" onclick="this.textContent='Started — Welcome!'">Get Started</button>
  </section>
  <section class="grid">
    <div class="card"><h3>Fast &amp; Responsive</h3><p>Adapts seamlessly from mobile phones to widescreen desktops with clean CSS Grid.</p></div>
    <div class="card"><h3>Focused Storytelling</h3><p>Clear headline, structured feature cards, and a single unmistakable call to action.</p></div>
    <div class="card"><h3>Ready to Customize</h3><p>Click View Code or Download HTML in OlymGate to edit colors, sections, and copy.</p></div>
  </section>
</body>
</html>`;

  return {
    answer: `### Built Live Web Page: ${topic}\nYour responsive HTML/CSS page is ready in the live preview below — you can inspect the code or download the `.concat('`.html` file offline.'),
    webHtml,
    webTitle,
    suggestions: ['Build a calculator web app', 'Build a Todo List web app', 'Build a Pomodoro timer app'],
  };
}

// ---------------------------------------------------------------------------
// 2. Offline Downloadable Document Generator (`ReadyDocumentSpec`)
// ---------------------------------------------------------------------------

export function tryGenerateOfflineDocument(
  prompt: string
): { answer: string; documentSpec: ReadyDocumentSpec; suggestions: string[] } | null {
  const lower = prompt.toLowerCase();
  const wantsDoc =
    /\b(write|draft|create|generate|prepare|make)\b.*\b(email|mail|letter|leave\s+application|cover\s+letter|resume|cv|essay|report|study\s+plan|timetable|schedule|speech|proposal|guide|notes\s+doc|document|checklist)\b/.test(
      lower
    );
  if (!wantsDoc) return null;

  if (/\b(email|mail|leave\s+application|letter)\b/.test(lower)) {
    const topic = extractSubject(
      prompt,
      /^(?:please\s+)?(?:write|draft|create|generate)\s+(?:me\s+)?(?:a\s+|an\s+)?(?:formal\s+|professional\s+)?(?:email|mail|letter|leave\s+application)\s*(?:to|for|about|regarding)?\s*/i,
      'Academic / Professional Request'
    );
    const body = [
      `# Formal Message — ${topic}`,
      '',
      `**Subject:** Regarding ${topic}`,
      '',
      'Dear Sir / Madam,',
      '',
      `I hope this message finds you well. I am writing to respectfully follow up regarding **${topic}**.`,
      '',
      'Please find the key details below:',
      '- **Purpose:** Clear summary of request and expected timeline.',
      '- **Preparation / Next Steps:** All required deliverables and follow-up actions are ready on my side.',
      '- **Availability:** I am happy to discuss further at your earliest convenience.',
      '',
      'Thank you very much for your time, guidance, and consideration.',
      '',
      'Warm regards,',
      '**[Your Full Name]**',
      '**[Department / Contact Details]**',
    ].join('\n');

    return {
      answer: `I drafted a clean, ready-to-send letter for **${topic}**. You can copy it directly or download it as a Word (`.concat('`.doc`) or Markdown (`.md`) file below.'),
      documentSpec: {
        title: `Email — ${topic.slice(0, 48)}`,
        category: 'Communication',
        summary: `Ready-to-send formal email/letter regarding ${topic}.`,
        markdownBody: body,
        filenameBase: slugifyFilename(`email-${topic}`),
      },
      suggestions: ['Make it shorter', 'Create a resume template', 'Write a 7-day study plan'],
    };
  }

  if (/\b(resume|cv|cover\s+letter)\b/.test(lower)) {
    const isCover = /\bcover\s+letter\b/.test(lower);
    const role = extractSubject(
      prompt,
      /^(?:please\s+)?(?:write|draft|create|generate|make)\s+(?:me\s+)?(?:a\s+|an\s+)?(?:resume|cv|cover\s+letter)\s*(?:template\s*)?(?:for|as)?\s*/i,
      'Software & AI Engineering Student'
    );
    const body = isCover
      ? [
          `# Cover Letter — ${role}`,
          '',
          'Dear Hiring Team,',
          '',
          `I am excited to apply for the **${role}** opportunity. Through hands-on engineering projects, strong analytical foundations, and rapid prototyping, I focus on building reliable software that solves real user problems.`,
          '',
          '### Why I Am a Strong Fit',
          '- **Technical Depth:** Comfortable shipping end-to-end systems, writing automated tests, and debugging complex issues methodically.',
          '- **Ownership & Speed:** Experienced taking ambiguous ideas from initial architecture to polished, user-tested releases.',
          '- **Collaboration:** Communicate clearly, document trade-offs honestly, and iterate quickly from feedback.',
          '',
          'I would welcome the chance to discuss how I can contribute to your team.',
          '',
          'Sincerely,',
          '**[Your Name]** · **[Email / Portfolio / GitHub]**',
        ].join('\n')
      : [
          `# [Your Full Name]`,
          `**${role}** · City, Country · email@example.com · github.com/username`,
          '',
          '## Education',
          '- **B.Tech / B.Sc. in Computer Science & Engineering** — *Expected 2027* · GPA: X.XX / 10',
          '- Relevant Coursework: Data Structures & Algorithms, Machine Learning, Operating Systems, Databases',
          '',
          '## Technical Skills',
          '- **Languages:** TypeScript, Python, JavaScript, SQL, C++',
          '- **Frameworks & Tools:** React, Node.js, Express, PostgreSQL, Git, Docker',
          '',
          '## Featured Projects',
          '- **Offline-First AI & Maps Platform** — Designed on-device computation, geodesic routing, and resilient state persistence with 100% automated unit-test coverage.',
          '- **Real-Time Collaborative Study Hub** — Built live WebSocket rooms, structured doubt-solving workflows, and responsive mobile UI.',
          '',
          '## Achievements & Leadership',
          '- Built and mentored peers in hackathon/open-source sprints with measurable latency and UX improvements.',
        ].join('\n');

    return {
      answer: `I created a clean, ATS-friendly **${isCover ? 'Cover Letter' : 'Resume'}** for **${role}**. Download it as `.concat('`.doc` or `.md` below.'),
      documentSpec: {
        title: `${isCover ? 'Cover Letter' : 'Resume'} — ${role.slice(0, 44)}`,
        category: 'Career',
        summary: `Structured ${isCover ? 'cover letter' : 'resume template'} tailored for ${role}.`,
        markdownBody: body,
        filenameBase: slugifyFilename(`${isCover ? 'cover-letter' : 'resume'}-${role}`),
      },
      suggestions: ['Explain STAR interview method', 'Write a formal email to a recruiter', 'Explain Big-O time complexity'],
    };
  }

  if (/\b(study\s+plan|timetable|schedule)\b/.test(lower)) {
    const subject = extractSubject(
      prompt,
      /^(?:please\s+)?(?:write|draft|create|generate|make|build)\s+(?:me\s+)?(?:a\s+|an\s+)?(?:\d+[-\s]*day\s+)?(?:study\s+plan|timetable|schedule)\s*(?:for|about|on)?\s*/i,
      'Core STEM & Exam Mastery'
    );
    const body = [
      `# 7-Day High-Retention Study Plan — ${subject}`,
      '',
      '## Daily Rhythm (3 Focused Blocks)',
      '- **Block 1 (50 min):** Learn new concepts + write a 1-page Feynman summary from memory.',
      '- **Block 2 (50 min):** Solve practice problems without peeking at solutions; log every mistake.',
      '- **Block 3 (30 min):** Active recall flashcards + review previous day’s weak spots.',
      '',
      '## 7-Day Roadmap',
      `- **Day 1 — Foundations:** Map the full syllabus of **${subject}** and master core definitions & formulas.`,
      '- **Day 2 — Core Mechanics:** Work through fundamental examples and draw one concept diagram.',
      '- **Day 3 — Applied Problems:** Solve 10–15 mixed-difficulty problems; highlight recurring traps.',
      '- **Day 4 — Spaced Review #1:** Retest Days 1–3 from memory; fix weak areas immediately.',
      '- **Day 5 — Hard Edge Cases:** Tackle multi-step synthesis questions under timed conditions.',
      '- **Day 6 — Full Timed Mock:** Simulate exam conditions, then score and review every error.',
      '- **Day 7 — Light Consolidation:** Review condensed formula/concept sheet and rest well before exam day.',
    ].join('\n');

    return {
      answer: `I built a structured **7-Day Study Plan** for **${subject}** using active recall and spaced repetition. Download it as `.concat('`.doc` or `.md` below.'),
      documentSpec: {
        title: `7-Day Study Plan — ${subject.slice(0, 42)}`,
        category: 'Study Plan',
        summary: `Actionable 7-day active-recall and spaced-repetition plan for ${subject}.`,
        markdownBody: body,
        filenameBase: slugifyFilename(`study-plan-${subject}`),
      },
      suggestions: ['Build a Pomodoro timer app', 'Make flashcards about this topic', 'Give me effective study tips'],
    };
  }

  // Generic Essay / Report / Proposal / Guide
  const topic = extractSubject(
    prompt,
    /^(?:please\s+)?(?:write|draft|create|generate|prepare|make)\s+(?:me\s+)?(?:a\s+|an\s+)?(?:short\s+|detailed\s+)?(?:essay|report|speech|proposal|guide|document|checklist)\s*(?:on|about|for)?\s*/i,
    'Modern Innovation & Learning'
  );
  const body = [
    `# ${topic}`,
    '',
    '## 1. Executive Summary & Introduction',
    `**${topic}** plays an increasingly vital role in shaping how students, engineers, and communities solve complex real-world challenges. Understanding both its core principles and practical trade-offs enables better long-term decisions.`,
    '',
    '## 2. Core Pillars & Key Drivers',
    `- **Foundational Principles:** Clear definitions, measurable goals, and first-principles analysis of ${topic}.`,
    `- **Real-World Impact:** Direct improvements in efficiency, accessibility, and decision quality when applied systematically.`,
    `- **Risks & Guardrails:** Balancing rapid adoption with accuracy, fairness, privacy, and resilience.`,
    '',
    '## 3. Actionable Recommendations',
    '1. Define clear success metrics and baseline measurements before scaling.',
    '2. Iterate in small, verifiable milestones with feedback from real users.',
    '3. Document learnings openly so teams compound knowledge over time.',
    '',
    '## 4. Conclusion',
    `When approached with discipline, curiosity, and rigorous verification, **${topic}** unlocks lasting value for both individuals and society.`,
  ].join('\n');

  return {
    answer: `I prepared a structured document on **${topic}**, ready to review or download in `.concat('`.doc` / `.md` format below.'),
    documentSpec: {
      title: topic.slice(0, 56),
      category: 'Document',
      summary: `Structured overview and actionable framework for ${topic}.`,
      markdownBody: body,
      filenameBase: slugifyFilename(topic),
    },
    suggestions: ['Summarize that in bullets', 'Make flashcards from that', `Draw a diagram of ${topic}`],
  };
}

// ---------------------------------------------------------------------------
// 3. Offline Vector Diagram / Visual Generator (`imageSvg` + `imageTitle`)
// ---------------------------------------------------------------------------

export function tryGenerateOfflineVisual(
  prompt: string
): { answer: string; imageSvg: string; imageTitle: string; suggestions: string[] } | null {
  const lower = prompt.toLowerCase();
  const wantsVisual =
    /\b(draw|generate|create|make|show)\b.*\b(diagram|flowchart|mind\s*map|visual|illustration|svg|chart|schematic|architecture\s*diagram)\b/.test(
      lower
    );
  if (!wantsVisual) return null;

  if (/\bsolar\s+system\b/.test(lower)) {
    const imageTitle = 'Solar System Orbital Diagram';
    const imageSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 420" width="800" height="420">
  <defs>
    <radialGradient id="sunG" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#fff7cc"/><stop offset="55%" stop-color="#ff9900"/><stop offset="100%" stop-color="#ff4500"/></radialGradient>
  </defs>
  <rect width="800" height="420" rx="20" fill="#070b14"/>
  <text x="28" y="38" fill="#ffffff" font-family="system-ui,sans-serif" font-size="20" font-weight="700">Solar System — Scale-Ordered Orbits</text>
  <circle cx="85" cy="220" r="46" fill="url(#sunG)"/>
  <text x="85" y="286" fill="#fde68a" font-family="system-ui,sans-serif" font-size="12" text-anchor="middle">Sun</text>
  <g fill="none" stroke="rgba(255,255,255,0.12)" stroke-dasharray="3 4">
    <circle cx="85" cy="220" r="90"/><circle cx="85" cy="220" r="145"/><circle cx="85" cy="220" r="205"/><circle cx="85" cy="220" r="265"/><circle cx="85" cy="220" r="350"/><circle cx="85" cy="220" r="450"/><circle cx="85" cy="220" r="545"/><circle cx="85" cy="220" r="630"/>
  </g>
  <circle cx="175" cy="220" r="6" fill="#94a3b8"/><text x="175" y="244" fill="#cbd5e1" font-family="system-ui,sans-serif" font-size="11" text-anchor="middle">Mercury</text>
  <circle cx="230" cy="220" r="10" fill="#eab308"/><text x="230" y="248" fill="#cbd5e1" font-family="system-ui,sans-serif" font-size="11" text-anchor="middle">Venus</text>
  <circle cx="290" cy="220" r="11" fill="#3b82f6"/><text x="290" y="249" fill="#93c5fd" font-family="system-ui,sans-serif" font-size="11" font-weight="700" text-anchor="middle">Earth</text>
  <circle cx="350" cy="220" r="8" fill="#ef4444"/><text x="350" y="246" fill="#cbd5e1" font-family="system-ui,sans-serif" font-size="11" text-anchor="middle">Mars</text>
  <circle cx="435" cy="220" r="24" fill="#d97706"/><text x="435" y="262" fill="#cbd5e1" font-family="system-ui,sans-serif" font-size="11" text-anchor="middle">Jupiter</text>
  <ellipse cx="535" cy="220" rx="32" ry="9" fill="none" stroke="#fcd34d" stroke-width="3"/><circle cx="535" cy="220" r="18" fill="#f59e0b"/><text x="535" y="256" fill="#cbd5e1" font-family="system-ui,sans-serif" font-size="11" text-anchor="middle">Saturn</text>
  <circle cx="630" cy="220" r="14" fill="#38bdf8"/><text x="630" y="252" fill="#cbd5e1" font-family="system-ui,sans-serif" font-size="11" text-anchor="middle">Uranus</text>
  <circle cx="715" cy="220" r="14" fill="#6366f1"/><text x="715" y="252" fill="#cbd5e1" font-family="system-ui,sans-serif" font-size="11" text-anchor="middle">Neptune</text>
</svg>`;
    return {
      answer: '### Generated Vector Diagram: Solar System\nHere is a clean offline vector schematic of the Sun and all 8 planets in orbital order — tap **Download PNG** to save it.',
      imageSvg,
      imageTitle,
      suggestions: ['Tell me about the Solar System', 'Explain gravity and relativity', 'Draw a diagram of photosynthesis'],
    };
  }

  const topic = extractSubject(
    prompt,
    /^(?:please\s+)?(?:draw|generate|create|make|show)\s+(?:me\s+)?(?:a\s+|an\s+)?(?:svg\s+|vector\s+)?(?:diagram|flowchart|mind\s*map|visual|illustration|chart|schematic|architecture\s*diagram)\s*(?:of|for|about)?\s*/i,
    'Core System Flow'
  );
  const safeTopic = escapeXml(topic.slice(0, 42));
  const isPhoto = /\bphotosynthesis\b/i.test(topic);
  const stages = isPhoto
    ? [
        { title: '1. Inputs', sub: 'Sunlight + 6CO₂ + 6H₂O', color: '#38bdf8' },
        { title: '2. Light Reaction', sub: 'Thylakoid → ATP + O₂', color: '#10b981' },
        { title: '3. Calvin Cycle', sub: 'Stroma → Carbon Fixation', color: '#a855f7' },
        { title: '4. Output', sub: 'Glucose (C₆H₁₂O₆) + O₂', color: '#ff6b00' },
      ]
    : [
        { title: '1. Input & Context', sub: 'Problem & constraints', color: '#38bdf8' },
        { title: '2. Core Mechanism', sub: safeTopic.slice(0, 22), color: '#a855f7' },
        { title: '3. Verification', sub: 'Measure & validate', color: '#10b981' },
        { title: '4. Output & Impact', sub: 'Actionable result', color: '#ff6b00' },
      ];

  const boxes = stages
    .map((s, idx) => {
      const x = 36 + idx * 188;
      const arrow =
        idx < stages.length - 1
          ? `<line x1="${x + 164}" y1="210" x2="${x + 186}" y2="210" stroke="#94a3b8" stroke-width="2.5"/><polygon points="${x + 188},210 ${x + 178},204 ${x + 178},216" fill="#94a3b8"/>`
          : '';
      return `<rect x="${x}" y="148" width="164" height="124" rx="16" fill="#131a2c" stroke="${s.color}" stroke-width="2"/>
  <text x="${x + 82}" y="196" fill="#ffffff" font-family="system-ui,sans-serif" font-size="14" font-weight="700" text-anchor="middle">${escapeXml(s.title)}</text>
  <text x="${x + 82}" y="224" fill="#cbd5e1" font-family="system-ui,sans-serif" font-size="11" text-anchor="middle">${escapeXml(s.sub)}</text>${arrow}`;
    })
    .join('\n  ');

  const imageSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 400" width="800" height="400">
  <rect width="800" height="400" rx="20" fill="#080c17"/>
  <text x="36" y="48" fill="#ffffff" font-family="system-ui,sans-serif" font-size="22" font-weight="700">${safeTopic}</text>
  <text x="36" y="74" fill="#94a3b8" font-family="system-ui,sans-serif" font-size="13">OMNARIS Offline Vector Flowchart</text>
  ${boxes}
</svg>`;

  return {
    answer: `### Generated Visual Flowchart: ${topic}\nHere is a crisp offline diagram of **${topic}** — you can export it directly as PNG below.`,
    imageSvg,
    imageTitle: `${topic} Diagram`,
    suggestions: [`Explain ${topic} step by step`, `Make flashcards about ${topic}`],
  };
}

// ---------------------------------------------------------------------------
// 4. Offline Code Generator (Python, JS/TS, SQL, C++, Java)
// ---------------------------------------------------------------------------

export function tryGenerateOfflineCode(
  prompt: string
): { answer: string; suggestions: string[] } | null {
  const lower = prompt.toLowerCase();
  const wantsCode =
    /\b(write|code|implement|create|generate|give\s+me|show\s+me)\b.*\b(python|javascript|typescript|js|ts|react|sql|c\+\+|cpp|java|function|algorithm|program|script|code|snippet)\b/.test(
      lower
    );
  if (!wantsCode) return null;

  const isJs = /\b(javascript|typescript|js|ts|react)\b/.test(lower);
  const isSql = /\bsql\b/.test(lower);
  const isCpp = /\b(c\+\+|cpp)\b/.test(lower);
  const isJava = /\bjava\b/.test(lower) && !isJs;

  if (/\bfibonacci\b/.test(lower)) {
    const code = isJs
      ? `\`\`\`ts\nexport function fibonacci(n: number): number[] {\n  if (n <= 0) return [];\n  if (n === 1) return [0];\n  const seq = [0, 1];\n  for (let i = 2; i < n; i++) {\n    seq.push(seq[i - 1] + seq[i - 2]);\n  }\n  return seq;\n}\nconsole.log(fibonacci(10)); // [0, 1, 1, 2, 3, 5, 8, 13, 21, 34]\n\`\`\``
      : `\`\`\`python\ndef fibonacci(n: int) -> list[int]:\n    if n <= 0:\n        return []\n    seq = [0, 1]\n    while len(seq) < n:\n        seq.append(seq[-1] + seq[-2])\n    return seq[:n]\n\nprint(fibonacci(10))  # [0, 1, 1, 2, 3, 5, 8, 13, 21, 34]\n\`\`\``;
    return {
      answer: `### Fibonacci Sequence (${isJs ? 'TypeScript / JS' : 'Python'})\n${code}\n- **Time Complexity**: \`O(n)\` · **Space Complexity**: \`O(n)\` (iterative, avoids exponential recursion).`,
      suggestions: ['Write binary search code', 'Explain Big-O time complexity', 'Write palindrome check code'],
    };
  }

  if (/\bbinary\s+search\b/.test(lower)) {
    const code = isJs
      ? `\`\`\`ts\nexport function binarySearch(arr: number[], target: number): number {\n  let low = 0, high = arr.length - 1;\n  while (low <= high) {\n    const mid = low + ((high - low) >> 1);\n    if (arr[mid] === target) return mid;\n    if (arr[mid] < target) low = mid + 1;\n    else high = mid - 1;\n  }\n  return -1;\n}\n\`\`\``
      : `\`\`\`python\ndef binary_search(arr: list[int], target: int) -> int:\n    low, high = 0, len(arr) - 1\n    while low <= high:\n        mid = low + (high - low) // 2\n        if arr[mid] == target:\n            return mid\n        if arr[mid] < target:\n            low = mid + 1\n        else:\n            high = mid - 1\n    return -1\n\`\`\``;
    return {
      answer: `### Binary Search (${isJs ? 'TypeScript / JS' : 'Python'})\n${code}\n- **Requirement**: Input array must be sorted.\n- **Complexity**: \`O(log n)\` time, \`O(1)\` space.`,
      suggestions: ['Write merge sort code', 'Explain Big-O time complexity'],
    };
  }

  if (/\bpalindrome\b/.test(lower)) {
    const code = isJs
      ? `\`\`\`ts\nexport function isPalindrome(text: string): boolean {\n  const clean = text.toLowerCase().replace(/[^a-z0-9]/g, '');\n  let l = 0, r = clean.length - 1;\n  while (l < r) {\n    if (clean[l++] !== clean[r--]) return false;\n  }\n  return true;\n}\n\`\`\``
      : `\`\`\`python\nimport re\n\ndef is_palindrome(text: str) -> bool:\n    clean = re.sub(r'[^a-z0-9]', '', text.lower())\n    return clean == clean[::-1]\n\nprint(is_palindrome("A man, a plan, a canal: Panama"))  # True\n\`\`\``;
    return {
      answer: `### Palindrome Checker (${isJs ? 'TypeScript / JS' : 'Python'})\n${code}\n- Strips punctuation & casing, then checks symmetry in \`O(n)\` time.`,
      suggestions: ['Write Fibonacci code', 'Write binary search code'],
    };
  }

  if (/\b(sort|merge\s*sort|quick\s*sort)\b/.test(lower)) {
    const code = isJs
      ? `\`\`\`ts\nexport function mergeSort(arr: number[]): number[] {\n  if (arr.length <= 1) return arr;\n  const mid = Math.floor(arr.length / 2);\n  const left = mergeSort(arr.slice(0, mid));\n  const right = mergeSort(arr.slice(mid));\n  const out: number[] = [];\n  let i = 0, j = 0;\n  while (i < left.length && j < right.length) {\n    out.push(left[i] <= right[j] ? left[i++] : right[j++]);\n  }\n  return [...out, ...left.slice(i), ...right.slice(j)];\n}\n\`\`\``
      : `\`\`\`python\ndef merge_sort(arr: list[int]) -> list[int]:\n    if len(arr) <= 1:\n        return arr\n    mid = len(arr) // 2\n    left, right = merge_sort(arr[:mid]), merge_sort(arr[mid:])\n    merged, i, j = [], 0, 0\n    while i < len(left) and j < len(right):\n        if left[i] <= right[j]:\n            merged.append(left[i]); i += 1\n        else:\n            merged.append(right[j]); j += 1\n    return merged + left[i:] + right[j:]\n\`\`\``;
    return {
      answer: `### Merge Sort (${isJs ? 'TypeScript / JS' : 'Python'})\n${code}\n- **Stable Sort** · **Worst-Case Time**: \`O(n log n)\` · **Space**: \`O(n)\`.`,
      suggestions: ['Explain Big-O time complexity', 'Write binary search code'],
    };
  }

  if (/\bdebounce\b/.test(lower)) {
    return {
      answer: [
        '### TypeScript / JavaScript Debounce Utility',
        '```ts',
        'export function debounce<T extends (...args: unknown[]) => void>(fn: T, delayMs: number) {',
        '  let timer: ReturnType<typeof setTimeout> | null = null;',
        '  return (...args: Parameters<T>) => {',
        '    if (timer) clearTimeout(timer);',
        '    timer = setTimeout(() => fn(...args), delayMs);',
        '  };',
        '}',
        '```',
        '- Ideal for search bars and resize handlers so expensive work runs only after input pauses.',
      ].join('\n'),
      suggestions: ['Fix React useEffect infinite loop', 'Explain JavaScript async/await'],
    };
  }

  if (/\bprime\b/.test(lower)) {
    return {
      answer: [
        `### Prime Number Checker (${isJs ? 'TypeScript / JS' : 'Python'})`,
        isJs
          ? '```ts\nexport function isPrime(n: number): boolean {\n  if (n < 2) return false;\n  if (n === 2) return true;\n  if (n % 2 === 0) return false;\n  for (let d = 3; d * d <= n; d += 2) {\n    if (n % d === 0) return false;\n  }\n  return true;\n}\n```'
          : '```python\ndef is_prime(n: int) -> bool:\n    if n < 2:\n        return False\n    if n == 2:\n        return True\n    if n % 2 == 0:\n        return False\n    d = 3\n    while d * d <= n:\n        if n % d == 0:\n            return False\n        d += 2\n    return True\n```',
        '- **Complexity**: `O(√n)` time, `O(1)` space.',
      ].join('\n'),
      suggestions: ['Is 997 prime?', 'Write Fibonacci code'],
    };
  }

  if (isSql) {
    return {
      answer: [
        '### SQL Query Pattern (JOIN + Aggregation)',
        '```sql',
        'SELECT c.category_name, COUNT(p.id) AS total_items, ROUND(AVG(p.price), 2) AS avg_price',
        'FROM categories c',
        'LEFT JOIN products p ON p.category_id = c.id',
        'WHERE p.active = TRUE',
        'GROUP BY c.id, c.category_name',
        'ORDER BY total_items DESC',
        'LIMIT 10;',
        '```',
        '- Always index foreign keys (`products.category_id`) and parameterize filter values.',
      ].join('\n'),
      suggestions: ['Explain SQL vs NoSQL', 'Explain Big-O time complexity'],
    };
  }

  // Clean general starter template in requested language
  const langLabel = isJs ? 'TypeScript' : isCpp ? 'C++' : isJava ? 'Java' : 'Python';
  const snippet = isJs
    ? '```ts\nexport function solveTask(items: number[]): { count: number; sum: number; avg: number } {\n  const sum = items.reduce((acc, v) => acc + v, 0);\n  return { count: items.length, sum, avg: items.length ? sum / items.length : 0 };\n}\n```'
    : isCpp
      ? '```cpp\n#include <iostream>\n#include <vector>\nint main() {\n    std::vector<int> nums = {2, 4, 6, 8};\n    int sum = 0;\n    for (int v : nums) sum += v;\n    std::cout << "Sum = " << sum << "\\n";\n    return 0;\n}\n```'
      : isJava
        ? '```java\nimport java.util.List;\npublic class Main {\n    public static void main(String[] args) {\n        List<Integer> nums = List.of(2, 4, 6, 8);\n        int sum = nums.stream().mapToInt(Integer::intValue).sum();\n        System.out.println("Sum = " + sum);\n    }\n}\n```'
        : '```python\ndef solve_task(items: list[float]) -> dict[str, float]:\n    total = sum(items)\n    avg = total / len(items) if items else 0.0\n    return {"count": len(items), "sum": total, "avg": avg}\n\nprint(solve_task([10, 20, 30]))\n```';

  return {
    answer: [
      `### ${langLabel} Clean Starter Implementation`,
      snippet,
      '',
      '- **Next step**: Tell me the exact inputs, outputs, or algorithm (e.g., *Fibonacci*, *Binary Search*, *Merge Sort*, *Palindrome*, *Prime*, *Debounce*, or *Build a web app*) and I will generate the exact code offline.',
    ].join('\n'),
    suggestions: ['Write Python Fibonacci code', 'Write JavaScript debounce function', 'Build a calculator web app'],
  };
}
