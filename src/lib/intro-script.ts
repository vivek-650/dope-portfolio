/**
 * Runs before first paint on the home page, so the page never flashes at full
 * size before it appears inside the laptop. If the intro cannot start within
 * a few seconds, the page is shown anyway.
 */
export const INTRO_SCRIPT = `(function(){try{var d=document.documentElement;
if(location.pathname!=="/"||location.hash||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
var c=document.createElement("canvas");if(!(c.getContext("webgl2")))return;
d.dataset.intro="wait";setTimeout(function(){if(d.dataset.intro==="wait")delete d.dataset.intro},6000)}catch(e){}})()`;
