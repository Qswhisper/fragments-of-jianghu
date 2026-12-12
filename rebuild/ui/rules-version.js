/* Which rules a new journey starts on, and how the front end reads a journey's rules id.
   This is the one place that names the current rules (CURRENT below).
   A save keeps the rules it began with, so an r8 journey resumes on r8 and keeps
   the r8-era presentation, which every journey from r8 on shares (`modern`). */
(() => {
  'use strict';
  const PREFIX='kgame-wuxia-0.107.1-r',CURRENT=10;
  const id=n=>PREFIX+n;
  // 0 for anything that is not a wuxia rules id: the legacy 'sts2-0.107.1-a0-r1', a missing id, junk.
  const revision=v=>{if(typeof v!=='string'||!v.startsWith(PREFIX))return 0;const n=v.slice(PREFIX.length);return /^[1-9]\d*$/.test(n)?Number(n):0;};
  const atLeast=(v,n)=>revision(v)>=n;
  window.KGameRules=Object.freeze({
    current:id(CURRENT),
    id,
    revision,
    atLeast,
    // r8 is where the current presentation (seals, reading aids, currency, story art) begins.
    modern:v=>atLeast(v,8),
    // A rules id this build can still run: r1 up to the current one.
    wuxia:v=>{const n=revision(v);return n>=1&&n<=CURRENT;}
  });
})();
