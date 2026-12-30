(() => {
  'use strict';
  const el = key => document.getElementById('st-'+key);
  const welcome = el('welcome'), panel = el('panel'), skip = el('skip');
  const key = 'suntrack:guest:v1', preference = 'suntrack:welcome:v1';
  let selected = () => null, lookup = () => null, select, account = null, busy = false;
  function read() {
    try {
      const ids = JSON.parse(localStorage.getItem(key) || '[]');
      return new Set(ids.filter(id => Number.isSafeInteger(id) && id > 0));
    } catch { return new Set(); }
  }
  let ids = read();
  function dismiss() {
    try {
      if (skip.checked) localStorage.setItem(preference,'hide');
      else localStorage.removeItem(preference);
    } catch { /* The map still works in private mode. */ }
    welcome.close();
  }
  try { skip.checked = localStorage.getItem(preference) === 'hide'; } catch {}
  if (!skip.checked) welcome.showModal();
  else if (!matchMedia('(prefers-reduced-motion: reduce)').matches && performance.getEntriesByType('navigation')[0]?.type === 'navigate') {
    const badge = new Image();
    badge.id = 'st-return'; badge.alt = ''; badge.src = 'entrada.webp';
    badge.onload = () => document.body.append(badge);
    badge.onanimationend = () => badge.remove();
  }
  welcome.oncancel = dismiss;
  welcome.querySelector('.st-x').onclick = el('start').onclick = dismiss;
  panel.querySelector('.st-x').onclick = () => panel.close();
  el('help').onclick = () => { panel.close(); welcome.showModal(); };
  const message = text => { el('message').textContent = text; };
  function refresh() { el('heart').dataset.saved = String(ids.has(Number(selected()))); }
  async function toggle(id) {
    if (busy || !Number.isSafeInteger(id) || id <= 0) return;
    busy = true;
    const next = new Set(ids);
    if (next.has(id)) next.delete(id); else next.add(id);
    message('');
    try {
      if (account) await account.save(next);
      else localStorage.setItem(key,JSON.stringify([...next]));
      ids = next;
      render();
    } catch { message(account ? 'No se pudo guardar. Cierra sesión y vuelve a entrar.' : 'No se pudo guardar. Revisa el almacenamiento del navegador.'); }
    finally { busy = false; }
  }
  function render() {
    refresh();
    const current = Number(selected()), save = el('save'), list = el('list');
    const name = id => lookup(id)?.properties?.rotulo || 'Terraza '+id;
    save.hidden = !(current > 0);
    save.textContent = (ids.has(current) ? 'Quitar de favoritas · ' : 'Guardar · ') + name(current);
    save.onclick = () => toggle(current);
    list.replaceChildren();
    if (!ids.size) list.textContent = current ? 'Aún no tienes favoritas.' : 'Selecciona una terraza en el mapa y toca el corazón para guardarla.';
    for (const id of ids) {
      const row = document.createElement('div'), open = document.createElement('button'), remove = document.createElement('button');
      open.textContent = name(id);
      open.className = 'st-open';
      open.onclick = () => {
        const feature = lookup(id);
        if (!feature) return message('La terraza no está disponible. Si el mapa está cargando, vuelve a intentarlo.');
        panel.close(); select(feature);
      };
      remove.className = 'st-remove'; remove.textContent = 'Quitar';
      remove.setAttribute('aria-label','Quitar '+name(id)); remove.onclick = () => toggle(id);
      row.append(open,remove); list.append(row);
    }
  }
  el('heart').onclick = () => {
    if (!account) ids = read();
    message(''); render(); panel.showModal();
  };
  window.sunFavorites = {
    bind(get,find,show) {selected=get;lookup=find;select=show;refresh();}, refresh,
    back() {
      if (welcome.open) dismiss(); else if (panel.open) panel.close(); else return false;
      return true;
    }
  };
  const access = el('access'), pass = el('pass'), alias = el('user');
  const encode = text => new TextEncoder().encode(text);
  function closeAccess() {
    access.hidden = true; el('login').hidden = !!account;
    el('error').textContent = ''; pass.value = ''; alias.value = '';
  }
  el('login').onclick = () => {access.hidden=false;el('login').hidden=true;alias.focus();};
  el('cancel').onclick = closeAccess;
  panel.addEventListener('close',closeAccess);
  function logout() {
    if (busy) return;
    account = null; ids = read(); closeAccess(); el('out').hidden = true;
    el('scope').textContent = 'Guardadas solo en este dispositivo.';
    message('');render();
  }
  el('out').onclick = logout;
  // Keys live in this document only. Never persist the passphrase or a session token.
  async function login(create) {
    if (busy || account) return;
    const user = alias.value.trim().normalize('NFC').toLowerCase();
    const fail = text => {el('error').textContent = text;};
    if (!user || pass.value.length < 12) return fail('Escribe un alias y una frase de al menos 12 caracteres.');
    busy = true; const slot = 'suntrack:local:v1:'+user;
    const controls = panel.querySelectorAll('button,input');
    controls.forEach(b=>b.disabled=true); fail('');
    try {
      let previous = localStorage.getItem(slot);
      if (create && previous !== null) return fail('Este alias ya existe aquí. Elige otro o pulsa Entrar.');
      if (!create && !previous) return fail('No se pudo abrir el perfil en este dispositivo.');
      const record = previous ? JSON.parse(previous) : null;
      const salt = record ? Uint8Array.from(record.salt) : crypto.getRandomValues(new Uint8Array(16));
      const secret = await crypto.subtle.importKey('raw',encode(pass.value),'PBKDF2',false,['deriveKey']);
      const key = await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},secret,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
      const params = iv => ({name:'AES-GCM',iv,additionalData:encode(slot)});
      async function save(values) {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const data = await crypto.subtle.encrypt(params(iv),key,encode(JSON.stringify([...values])));
        if (previous !== localStorage.getItem(slot)) throw new Error('Changed in another tab');
        const entry = JSON.stringify({salt:[...salt],iv:[...iv],data:[...new Uint8Array(data)]});
        localStorage.setItem(slot,entry);previous = entry;
      }
      let saved = [];
      if (record) {
        const bytes = await crypto.subtle.decrypt(params(Uint8Array.from(record.iv)),key,Uint8Array.from(record.data));
        saved = JSON.parse(new TextDecoder().decode(bytes));
        if (!Array.isArray(saved) || !saved.every(n=>Number.isSafeInteger(n)&&n>0)) throw new Error('Invalid list');
      }
      if (!panel.open || access.hidden) return;
      if (create) await save(saved);
      if (!panel.open || access.hidden) return;
      account = {save};ids = new Set(saved);closeAccess();el('out').hidden=false;
      el('scope').textContent = 'Perfil local: '+user+' · Las favoritas de invitado se mantienen aparte.';
      message('');render();
    } catch { fail('Revisa la frase de acceso y el almacenamiento de este dispositivo.'); }
    finally {busy=false;controls.forEach(b=>b.disabled=false);pass.value='';}
  }
  el('enter').onclick = () => login(false);
  el('create').onclick = () => login(true);
  pass.onkeydown = e => { if (e.key === 'Enter') login(false); };
})();
