const edges = ['left', 'top', 'right', 'bottom'];
const fit = (w,h,limit) => {
  const scale = Math.min(1, limit / Math.max(w,h));
  return { width: Math.max(1,Math.round(w*scale)), height: Math.max(1,Math.round(h*scale)) };
};
export function editPlan(width,height,edit = {}) {
  if (![width,height].every(n => Number.isInteger(n) && n > 0)) throw Error('image');
  const { turns=0, left=0, top=0, right=0, bottom=0 } = edit;
  if (![turns,left,top,right,bottom].every(n => Number.isInteger(n) && n >= 0)
      || turns > 3 || left+right > 8 || top+bottom > 8) throw Error('crop');
  const [w,h] = turns % 2 ? [height,width] : [width,height];
  const x = Math.floor(w*left/10), y = Math.floor(h*top/10);
  const crop = { originX:x, originY:y, width:w-x-Math.floor(w*right/10), height:h-y-Math.floor(h*bottom/10) };
  return { turns, crop, full:fit(crop.width,crop.height,1600), thumb:fit(crop.width,crop.height,400) };
}
export function changeEdit(edit, action) {
  if (action === 'reset') return {};
  if (action === 'turn') return { turns:((edit.turns ?? 0)+1)%4,
    left:edit.bottom??0, top:edit.left??0, right:edit.top??0, bottom:edit.right??0 };
  if (!edges.includes(action)) throw Error('crop');
  const opposite = {left:'right',right:'left',top:'bottom',bottom:'top'}[action];
  if ((edit[action]??0)+(edit[opposite]??0)>=8) return edit;
  return {...edit,[action]:(edit[action]??0)+1};
}
