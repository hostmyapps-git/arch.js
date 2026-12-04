import { chromium } from 'playwright';
import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Each run uses a fresh browser context. Report the first visible frame
// separately from load completion and the first switch to a NAF example.
const dir = resolve(process.argv[2] ?? '.');
const throttle = Number(process.argv[3] ?? 4);
const samples = Number(process.argv[4] ?? 7);
const browser = await chromium.launch();
const measurements = [];
try {
  for (let i=0;i<samples;i++) {
    const page = await browser.newPage({viewport:{width:1440,height:940}});
    try {
      const session = await page.context().newCDPSession(page);
      await session.send('Emulation.setCPUThrottlingRate',{rate:throttle});
      const scripts=new Map();
      await session.send('Network.enable');
      session.on('Network.requestWillBeSent',({request,wallTime})=>{
        if (request.url.startsWith('file:') && request.url.endsWith('.js') && !scripts.has(request.url))
          scripts.set(request.url,wallTime*1000);
      });
      await page.addInitScript(()=>{
        window.firstDiagram = new Promise((resolve,reject)=>{
          const timeout=setTimeout(()=>reject(new Error('Studio did not render a first diagram')),15000);
          const observer=new MutationObserver(()=>{
            if (!document.querySelector('#diagram svg')) return;
            observer.disconnect();
            const inserted=performance.now();
            requestAnimationFrame(()=>requestAnimationFrame(()=>{
              clearTimeout(timeout);
              const frame=performance.now();
              resolve({inserted,frame,wallTime:performance.timeOrigin+frame});
            }));
          });
          observer.observe(document,{subtree:true,childList:true});
        });
      });
      await page.goto(pathToFileURL(resolve(dir,'studio.html')).href);
      const first=await page.evaluate(()=>window.firstDiagram);
      const naf = await page.evaluate(async () => {
        const start = performance.now();
        document.querySelector('[data-example="naf41"]').click();
        return new Promise((resolve,reject)=>{
          const wait = ()=>{
            if (document.querySelector('#profile-info').textContent.includes('naf41-uaf') &&
                document.querySelector('#diagram svg') && !document.querySelector('#render-status').textContent.includes('Loading')) {
              requestAnimationFrame(()=>resolve(performance.now()-start));
              return;
            }
            if (performance.now()-start>5000) { reject(new Error('NAF preview did not render')); return; }
            requestAnimationFrame(wait);
          };
          wait();
        });
      });
      const files=[...scripts].filter(([,start])=>start<=first.wallTime).map(([url])=>url);
      const firstBytes=(await Promise.all(files.map(file=>stat(fileURLToPath(file))))).reduce((total,info)=>total+info.size,0);
      measurements.push({...first,naf,firstBytes});
    } finally { await page.context().close(); }
  }
} finally { await browser.close(); }
const median = key => measurements.map(sample=>sample[key]).sort((a,b)=>a-b)[Math.floor(samples/2)];
console.log(`${dir} · Chromium · CPU ${throttle}× slower · median of ${samples} cold contexts`);
for (const [label,key,unit] of [['First SVG inserted','inserted','ms'],['First diagram frame','frame','ms'],
  ['First switch to NAF','naf','ms'],['JavaScript requested by initial preview','firstBytes','bytes']])
  console.log(`${label}: ${median(key).toFixed(unit==='ms'?1:0)} ${unit}`);
