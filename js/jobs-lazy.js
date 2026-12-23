// The 701 job mechanics (js/jobs/index.js, a third of all the code the game loads) arrive after the title is up instead of before it.
// js/main.js opens Begin only once jobsReady is done, so in play they are always there. In node the import is waited for right here.
let bundle = null;
export const jobsReady = import('./jobs/index.js').catch(() => new Promise(r => setTimeout(r, 800)).then(() => import('./jobs/index.js?again'))).then((m) => { bundle = m; });
if (typeof window === 'undefined') await jobsReady;
export const moduleFor = (...a) => bundle ? bundle.moduleFor(...a) : null;
