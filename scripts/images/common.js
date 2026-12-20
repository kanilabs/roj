// Helpers shared by the templates. window.DATA comes from build/marketing/data.js.
const D = window.DATA;
const q = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);

function terminal(id, fade) {
  const s = D.sessions[id];
  return `<div class="win${fade ? ' fade' : ''}"><div class="title"><i></i><i></i><i></i><span>${s.title}</span></div><pre>${s.html}</pre></div>`;
}

function brand(size) {
  const alt = D.alt ? ` <span class="alt">· ${D.alt}</span>` : '';
  return `<div class="brand"><img src="${D.logo}" alt="" style="width:${size}px;height:${size}px"><h1 style="font-size:${size * 0.8}px">${D.title}${alt}</h1></div>`;
}

const chips = () => `<div class="chips">${D.chips.map((c) => `<span class="chip"><i></i>${c}</span>`).join('')}</div>`;
const install = () => `<span class="install"><b>$</b>${D.install}</span>`;
