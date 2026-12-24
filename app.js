import { criarZip } from './zip.js';

const $ = id => document.getElementById(id);
const itens = [];
const juntas = matchMedia('(pointer:coarse)').matches ? 1 : 2; // celular tem menos memória
let proximoId = 1, versao = 0, ativos = 0, ocupado = false;

/* ---------- a imagem ---------- */
function tela(l, a) { const c = document.createElement('canvas'); c.width = l; c.height = a; return c; }
function pincel(c) { const x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; return x; }

// Desfoque próprio, porque o filtro do canvas não existe em todo iPhone.
function desfocar(x, n, r) {
  const im = x.getImageData(0, 0, n, n), d = im.data, t = new Uint8ClampedArray(d.length), lado = 2 * r + 1;
  const passar = (de, para, passo, linha) => {
    for (let l = 0; l < n; l++) for (let c = 0; c < 3; c++) {
      const p = i => l * linha + Math.min(n - 1, Math.max(0, i)) * passo + c;
      let s = 0;
      for (let i = -r; i <= r; i++) s += de[p(i)];
      for (let i = 0; i < n; i++) { para[p(i)] = s / lado; para[p(i) - c + 3] = 255; s += de[p(i + r + 1)] - de[p(i - r)]; }
    }
  };
  for (let v = 0; v < 3; v++) { passar(d, t, 4, n * 4); passar(t, d, n * 4, 4); }
  x.putImageData(im, 0, 0);
}
// Reforça os detalhes antes de ampliar, para a foto pequena não ficar com cara de borrada.
function nitidez(img, w, h, forca) {
  const c = tela(w, h), x = pincel(c);
  x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h);
  const im = x.getImageData(0, 0, w, h), d = im.data, o = new Uint8ClampedArray(d), L = w * 4;
  for (let y = 1; y < h - 1; y++) for (let i = y * L + 4, f = i + L - 8; i < f; i += 4) {
    // Só no brilho, para não criar mancha colorida.
    const luz = p => o[p] * .299 + o[p + 1] * .587 + o[p + 2] * .114;
    const v = forca * (luz(i) - (luz(i - 4) + luz(i + 4) + luz(i - L) + luz(i + L)) / 4);
    d[i] += v; d[i + 1] += v; d[i + 2] += v;
  }
  x.putImageData(im, 0, 0);
  return c;
}
async function abrir(arquivo) {
  try { return await createImageBitmap(arquivo, { imageOrientation: 'from-image' }); } catch {}
  const url = URL.createObjectURL(arquivo);
  try { const i = new Image(); i.src = url; await i.decode(); return i; } finally { URL.revokeObjectURL(url); }
}
const paraJpeg = (c, q) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('sem imagem')), 'image/jpeg', q));

async function fazer(arquivo, tamanho) {
  const img = await abrir(arquivo), w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  const lado = +tamanho;
  const c = tela(lado, lado), x = pincel(c);
  x.fillStyle = '#fff'; x.fillRect(0, 0, lado, lado);
  if (w !== h) {
    const n = 256, m = tela(n, n), y = pincel(m), e = n / Math.min(w, h);
    y.fillStyle = '#fff'; y.fillRect(0, 0, n, n);
    y.drawImage(img, (n - w * e) / 2, (n - h * e) / 2, w * e, h * e);
    desfocar(y, n, 4);
    x.drawImage(m, 0, 0, lado, lado);
  }
  const e = lado / Math.max(w, h), lw = Math.round(w * e), lh = Math.round(h * e);
  const fonte = e > 1.1 ? nitidez(img, w, h, .7) : img;
  x.drawImage(fonte, Math.round((lado - lw) / 2), Math.round((lado - lh) / 2), lw, lh);
  img.close?.(); if (fonte !== img) fonte.width = 0;
  const mini = tela(480, 480);
  pincel(mini).drawImage(c, 0, 0, 480, 480);
  const pronto = { blob: await paraJpeg(c, .98), mini: await paraJpeg(mini, .85), lado };
  c.width = mini.width = 0; // devolve a memória logo
  return pronto;
}

/* ---------- a fila ---------- */
function nomeLivre(original) {
  const base = (original.replace(/\.[^.]*$/, '').replace(/[\\/:*?"<>|\x00-\x1f]/g, '-') || 'foto') + '-quadrada';
  let nome = base + '.jpg', n = 2;
  while (itens.some(i => i.nome.toLowerCase() === nome.toLowerCase())) nome = `${base}-${n++}.jpg`;
  return nome;
}
function adicionar(lista) {
  const fotos = [...lista].filter(f => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name));
  if (!fotos.length) return;
  for (const arquivo of fotos) {
    const item = { id: proximoId++, arquivo, nome: nomeLivre(arquivo.name), estado: 'fila' };
    itens.push(item); montar(item);
  }
  atualizar(); andar();
  $('resultado').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
}
function andar() {
  while (ativos < juntas) {
    const item = itens.find(i => i.estado === 'fila');
    if (!item) return;
    item.estado = 'fazendo'; ativos++;
    const v = versao;
    fazer(item.arquivo, $('tamanho').value)
      .then(r => { if (v === versao && itens.includes(item)) { Object.assign(item, r, { estado: 'pronta' }); pintar(item); } })
      .catch(() => { if (v === versao && itens.includes(item)) { item.estado = 'erro'; pintar(item); } })
      .finally(() => { ativos--; atualizar(); andar(); });
  }
}

/* ---------- a tela ---------- */
function botao(texto, rotulo, acao) {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = texto; b.setAttribute('aria-label', rotulo); b.onclick = acao;
  return b;
}
function montar(item) {
  const li = document.createElement('li'), p = document.createElement('p'), acoes = document.createElement('div');
  p.textContent = p.title = item.nome; acoes.className = 'acoes';
  item.foto = botao('', 'Ver ' + item.nome, () => {
    if (item.estado !== 'pronta') return;
    const url = URL.createObjectURL(item.blob);
    $('grande').src = url; $('grande').alt = item.nome; $('ver').showModal();
    $('ver').addEventListener('close', () => URL.revokeObjectURL(url), { once: true });
  });
  item.baixar = botao('Baixar', 'Baixar ' + item.nome, () => salvar(item.blob, item.nome));
  acoes.append(item.baixar, botao('Tirar', 'Tirar ' + item.nome, () => {
    itens.splice(itens.indexOf(item), 1); soltarMini(item); li.remove(); atualizar();
  }));
  li.append(item.foto, p, acoes); $('grade').append(li); pintar(item);
}
function soltarMini(item) { if (item.url) URL.revokeObjectURL(item.url); item.url = null; }
function pintar(item) {
  soltarMini(item);
  item.foto.className = 'img' + (item.estado === 'erro' ? ' erro' : '');
  item.baixar.disabled = item.estado !== 'pronta';
  if (item.estado === 'pronta') {
    const i = new Image(); i.alt = ''; i.src = item.url = URL.createObjectURL(item.mini);
    item.foto.replaceChildren(i);
  } else item.foto.textContent = item.estado === 'erro' ? 'Não consegui abrir esta foto. Tente em JPG ou PNG.' : 'Fazendo…';
}
const prontas = () => itens.filter(i => i.estado === 'pronta');
function atualizar() {
  const t = itens.length, ok = prontas().length, erro = itens.filter(i => i.estado === 'erro').length, fim = ok + erro === t;
  $('resultado').hidden = !t;
  $('status').textContent = !fim ? `Fazendo ${ok + erro} de ${t}` : `${ok} ${ok === 1 ? 'foto pronta' : 'fotos prontas'}` + (erro ? `, ${erro} com erro` : '');
  $('progresso').max = t || 1; $('progresso').value = ok + erro;
  for (const id of ['zip', 'soltas', 'galeria']) $(id).disabled = !fim || !ok || ocupado;
  const ios = ehIos(), toque = matchMedia('(pointer:coarse)').matches;
  $('galeria').hidden = !(toque && ok && (ios || ok <= 10) && navigator.canShare?.({ files: [new File(['a'], 'a.jpg', { type: 'image/jpeg' })] }));
}
function salvar(blob, nome) {
  const a = document.createElement('a'), url = URL.createObjectURL(blob);
  a.href = url; a.download = nome; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
async function comTrava(botaoId, texto, acao) {
  const b = $(botaoId), antes = b.textContent;
  ocupado = true; b.textContent = texto; atualizar();
  try { await acao(); } catch (e) { if (e.name !== 'AbortError') $('status').textContent = 'Não deu certo. Tente de novo.'; }
  ocupado = false; b.textContent = antes;
  for (const id of ['zip', 'soltas', 'galeria']) $(id).disabled = !prontas().length;
}
$('zip').onclick = () => comTrava('zip', 'Preparando…', async () => {
  const p = prontas();
  if (p.length === 1) return salvar(p[0].blob, p[0].nome);
  salvar(await criarZip(p), 'fotos-quadradas.zip');
});
$('soltas').onclick = () => comTrava('soltas', 'Baixando…', async () => {
  for (const i of prontas()) { salvar(i.blob, i.nome); await new Promise(r => setTimeout(r, 400)); }
});
$('galeria').onclick = () => comTrava('galeria', 'Abrindo…', () =>
  navigator.share({ files: prontas().map(i => new File([i.blob], i.nome, { type: 'image/jpeg' })) }));
$('limpar').onclick = () => { versao++; itens.forEach(soltarMini); itens.length = 0; $('grade').replaceChildren(); atualizar(); };
$('tamanho').onchange = () => { versao++; for (const i of itens) { i.estado = 'fila'; i.blob = i.mini = null; pintar(i); } atualizar(); andar(); };
$('arquivos').onchange = e => { adicionar(e.target.files); e.target.value = ''; };
$('fechar').onclick = () => $('ver').close();

let dentro = 0;
const temArquivo = e => e.dataTransfer?.types.includes('Files');
addEventListener('dragenter', e => { if (temArquivo(e)) { dentro++; document.body.classList.add('solta-ativa'); } });
addEventListener('dragleave', e => { if (temArquivo(e) && --dentro <= 0) { dentro = 0; document.body.classList.remove('solta-ativa'); } });
addEventListener('dragover', e => { if (temArquivo(e)) e.preventDefault(); });
addEventListener('drop', e => { if (!temArquivo(e)) return; e.preventDefault(); dentro = 0; document.body.classList.remove('solta-ativa'); adicionar(e.dataTransfer.files); });
addEventListener('paste', e => { if (e.clipboardData?.files.length) adicionar(e.clipboardData.files); });

/* ---------- instalar o app ---------- */
function ehIos() { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
const instalado = () => matchMedia('(display-mode:standalone)').matches || navigator.standalone === true;
const guardado = {
  ler() { try { return localStorage.getItem('instalado'); } catch {} },
  por(v) { try { v ? localStorage.setItem('instalado', '1') : localStorage.removeItem('instalado'); } catch {} },
};
const mostrarInstalar = () => { $('instalar').hidden = instalado() || !!guardado.ler(); };
// O Chrome só faz o convite quando o app não está instalado, então o botão pode voltar.
function receberConvite(e) { e.preventDefault(); window.convite = e; guardado.por(false); mostrarInstalar(); }
function jaTem() { window.convite = null; guardado.por(true); mostrarInstalar(); $('ajuda').close(); }
addEventListener('beforeinstallprompt', receberConvite);
addEventListener('appinstalled', jaTem);
if (instalado()) guardado.por(true);
if (window.convite) receberConvite(window.convite); else mostrarInstalar();
navigator.getInstalledRelatedApps?.().then(l => { if (l.length) jaTem(); }).catch(() => {});
const PASSOS = {
  ios: ['Toque no botão Compartilhar do Safari.', 'Escolha "Adicionar à Tela de Início".', 'Toque em "Adicionar".'],
  android: ['Toque nos três pontinhos do Chrome.', 'Escolha "Instalar app" ou "Adicionar à tela inicial".', 'Confirme em "Instalar".'],
  pc: ['Abra este site no Chrome ou no Edge.', 'Clique no ícone de instalar, no fim da barra de endereço.', 'Confirme em "Instalar".'],
};
$('instalar').onclick = async () => {
  const c = window.convite;
  if (c) {
    window.convite = null; c.prompt();
    if ((await c.userChoice).outcome === 'accepted') jaTem();
    return;
  }
  const tipo = ehIos() ? 'ios' : /Android/.test(navigator.userAgent) ? 'android' : 'pc';
  $('passos').replaceChildren(...PASSOS[tipo].map(t => { const li = document.createElement('li'); li.textContent = t; return li; }));
  $('ajuda').showModal();
};
$('jaInstalei').onclick = jaTem;
$('depois').onclick = () => $('ajuda').close();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
