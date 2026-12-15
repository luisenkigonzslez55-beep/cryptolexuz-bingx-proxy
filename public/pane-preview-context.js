(() => {
  const root=document.documentElement,q=new URLSearchParams(location.search);
  const candidate=q.get('comparePanel');
  const active=window.parent!==window&&/^[1-4]$/.test(candidate||'');
  const globals=new Set(['cryptolexuz-appearance-v1','cryptolexuz-theme-accent-v1']);
  const key=k=>active&&!globals.has(k)?'cl-pane-v1:'+candidate+':'+k:k;
  const scoped=(base,isLocal)=>({
    getItem(k){
      const v=base.getItem(key(k));return v??(active&&isLocal?base.getItem(k):null);
    },setItem(k,v){base.setItem(key(k),v);},removeItem(k){base.removeItem(key(k));}
  });
  // This adapter is called only by known app settings; native storage stays unchanged.
  window.CLPanelPrefs={getItem:k=>scoped(localStorage,true).getItem(k),setItem:(k,v)=>scoped(localStorage,true).setItem(k,v),removeItem:k=>scoped(localStorage,true).removeItem(k)};
  window.CLPanelSession={getItem:k=>scoped(sessionStorage,false).getItem(k),setItem:(k,v)=>scoped(sessionStorage,false).setItem(k,v),removeItem:k=>scoped(sessionStorage,false).removeItem(k)};
  if(!active)return;
  const ctx=Object.freeze({id:candidate,symbol:q.get('symbol'),tf:q.get('tf'),exchange:q.get('exchange'),market:q.get('market')});
  window.CLComparisonPanel=ctx;root.dataset.clComparePanel=candidate;
})();
