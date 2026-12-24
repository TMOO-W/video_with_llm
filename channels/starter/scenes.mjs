// The scenes of this channel. Each one takes a context `c` and returns the HTML of the scene,
// registering what moves and when through c.show / c.count / c.sfx. The full contract is in docs/scenes.md.
//
// Rules every scene follows:
// - Times come from the script: c.start, c.step(k) (the k-th line marked ">") and c.cue('word') (when a word is said). No hard-coded seconds.
// - Colors, fonts and sizes come from tokens.css. No raw colors here or in scenes.css.
// - Text goes through c.rich() (escapes it; **word** becomes the one emphasis).
// - The same second must always draw the same picture: no random numbers, no clock, no endless loops.

// Rows may be plain strings, or {"text": "...", "cue": "word"} to appear when that word is said instead of on a ">" line.
const rowText = (r) => (typeof r === 'string' ? r : r.text);
function revealRows(c, rows, sel) {
  let k = 0;
  rows.forEach((r, i) => c.show(`${sel}:nth-child(${i + 1})`, r.cue ? c.cue(r.cue) : c.step(++k), { y: 18 }));
}

export const scenes = {
  // An opening or a chapter card.
  title(c) {
    const { kicker, title, sub } = c.p;
    if (kicker) c.show('.kicker', c.start + 0.15, { y: 10 });
    c.show('.big', c.start + 0.3);
    if (sub) c.show('.sub', c.start + 0.7, { y: 10 });
    c.sfx('open', c.start + 0.3);
    return `<div class="stage center">
  ${kicker ? `<p class="kicker">${c.rich(kicker)}</p>` : ''}
  <h1 class="big">${c.rich(title)}</h1>
  ${sub ? `<p class="sub">${c.rich(sub)}</p>` : ''}
</div>`;
  },

  // One sentence, large. For the single claim a stretch of talk is making.
  statement(c) {
    c.show('.big', c.p.cue ? c.cue(c.p.cue) : c.start + 0.3);
    return `<div class="stage center"><p class="big">${c.rich(c.p.text)}</p></div>`;
  },

  // A heading and a short list, revealed one row at a time as each is spoken.
  points(c) {
    const { heading, rows = [] } = c.p;
    if (heading) c.show('.head', c.start + 0.2, { y: 12 });
    revealRows(c, rows, 'li');
    return `<div class="stage">
  ${heading ? `<h2 class="head">${c.rich(heading)}</h2>` : ''}
  <ol>${rows.map((r) => `<li>${c.rich(rowText(r))}</li>`).join('')}</ol>
</div>`;
  },

  // One number that matters, counting up to its value.
  number(c) {
    const { value, from = 0, decimals = 0, unit, label, cue } = c.p;
    const at = cue ? c.cue(cue) : c.start + 0.5;
    c.show('.fig', at, { y: 0, scale: 0.9, dur: 0.3 });
    c.count('.num', from, value, decimals, at, 0.8);
    if (label) c.show('.label', at + 0.8, { y: 10 });
    c.sfx('hit', at + 0.8);
    return `<div class="stage center">
  <p class="fig"><span class="num">${Number(from).toFixed(decimals)}</span>${unit ? `<span class="unit">${c.rich(unit)}</span>` : ''}</p>
  ${label ? `<p class="label">${c.rich(label)}</p>` : ''}
</div>`;
  },

  // The director's own clip or picture, full frame, with an optional short text over it. The file is in the episode's media/ folder.
  footage(c) {
    const { file, from, sound, fit, text, cue, dim } = c.p;
    if (file) c.media(file, { from, sound, fit });   // without a file: a text over whatever is behind (the film's own footage)
    if (text) c.show('.telop', cue ? c.cue(cue) : c.start + 0.3, { y: 12 });
    return `<div class="shade" style="opacity: ${Number(dim ?? 0)}"></div>
${text ? `<div class="stage low"><p class="telop">${c.rich(text)}</p></div>` : ''}`;
  },

  // Nothing but the captions. For a stretch of footage, or of talk, that needs no picture of its own.
  plain() {
    return '';
  },

  // Two sides next to each other. The left appears on the first ">" line, the right on the second.
  compare(c) {
    const { heading, left, right } = c.p;
    if (heading) c.show('.head', c.start + 0.2, { y: 12 });
    c.show('.col-l', c.step(1), { x: -30, y: 0 });
    c.show('.col-r', c.step(2), { x: 30, y: 0 });
    const col = (side, d) => `<div class="col col-${side}"><h3>${c.rich(d.title)}</h3><ul>${(d.rows ?? []).map((r) => `<li>${c.rich(rowText(r))}</li>`).join('')}</ul></div>`;
    return `<div class="stage">
  ${heading ? `<h2 class="head">${c.rich(heading)}</h2>` : ''}
  <div class="cols">${col('l', left)}${col('r', right)}</div>
</div>`;
  },
};

// The frame: what is on screen in every scene.
//   under(f)        HTML drawn below the scenes (background)
//   over(f)         HTML drawn above the scenes (logo, speaker pictures, ...)
//   caption(l, f)   inner HTML of one caption
//   turn(f, e)      called when the speaker changes (e.sp, e.prev, e.at); register motion with f.tl.to / f.tl.fromTo
export const frame = {
  under: () => '<div id="bg"></div>',
  caption(l, f) {
    const speakers = f.channel.speakers;
    const who = f.speaking.length > 1 ?   // one voice in the whole film needs no name tag
      `<span class="who" style="--who: ${speakers[l.sp].color ?? 'var(--ink)'}">${f.esc(speakers[l.sp].label ?? l.sp)}</span>` : '';
    return `${who}<span class="say">${f.rich(l.text)}</span>`;
  },
};
