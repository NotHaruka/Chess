/* Pure clock state helpers. Pass timestamps in milliseconds for deterministic tests. */
(function(root) {
  "use strict";
  function create(baseMs,incrementMs) {
    const base=Math.max(0,Number(baseMs)||0),increment=Math.max(0,Number(incrementMs)||0);
    return {baseMs:base,incrementMs:increment,remaining:{w:base,b:base},active:null,lastStamp:null,whiteOpened:false,blackOpened:false,flagged:null};
  }
  function clone(clock) { return clock ? JSON.parse(JSON.stringify(clock)) : null; }
  function remaining(clock,color,now) {
    if (!clock) return 0;
    let value=clock.remaining[color];
    if (clock.active===color&&clock.lastStamp!==null) value-=Math.max(0,now-clock.lastStamp);
    return Math.max(0,value);
  }
  function flag(clock,color) {
    if (!clock||clock.flagged) return false;
    clock.remaining[color]=0;clock.flagged=color;clock.active=null;clock.lastStamp=null;
    return true;
  }
  function finishMove(clock,mover,now) {
    if (!clock||!clock.baseMs) return true;
    if (clock.active===mover&&clock.lastStamp!==null) {
      clock.remaining[mover]-=Math.max(0,now-clock.lastStamp);
      if (clock.remaining[mover]<=0) { flag(clock,mover);return false; }
      clock.remaining[mover]+=clock.incrementMs;
    }
    if (mover==="w"&&!clock.whiteOpened) {
      clock.whiteOpened=true;clock.active=null;clock.lastStamp=null;
    } else if (mover==="b"&&!clock.blackOpened) {
      clock.blackOpened=true;clock.active="w";clock.lastStamp=now;
    } else {
      clock.active=mover==="w"?"b":"w";clock.lastStamp=now;
    }
    return true;
  }
  root.ChessClock={create,clone,remaining,flag,finishMove};
})(typeof self!=="undefined"?self:(typeof window!=="undefined"?window:globalThis));
