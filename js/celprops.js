// Show colours for prop art that keeps its own material set (js/propart-*.js), so furniture is not five shades of white and grey in the drawn look.
// celProps(set, { key: hex }) when the set is made; js/world.js propColors() calls setCelProps(on) when the look is switched. Colours only: no
// texture, program or draw call is added.
const regs = []; let on = false;
const put = (r) => { for (const k in r.cel) { const m = r.set[k]; if (m) { r.own[k] ??= m.color.getHex(); m.color.set(on ? r.cel[k] : r.own[k]); } } };
export function celProps(set, cel) { const r = { set, cel, own: {} }; regs.push(r); if (on) put(r); return set; }
export function setCelProps(v) { if (v === on) return; on = v; regs.forEach(put); }
