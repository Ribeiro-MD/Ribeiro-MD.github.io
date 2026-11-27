import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

/* Cores por tipo de ficheiro, dentro do tema rosita */
const CORES = [
  [["js", "mjs", "ts", "tsx", "jsx"], "#e8a3c0", "JavaScript/TS"],
  [["html", "htm"], "#c9779a", "HTML"],
  [["css", "scss"], "#9d7bd8", "CSS"],
  [["kt", "kts", "java"], "#f0b37e", "Kotlin/Java"],
  [["py"], "#7fb8d9", "Python"],
  [["cs", "csproj", "sln"], "#8fd1a8", "C#"],
  [["json", "yml", "yaml", "toml", "xml", "gradle", "properties"], "#a07890", "Config"],
  [["md", "txt"], "#f4e1ea", "Texto"],
  [["sh", "bash", "service", "desktop"], "#d6d27a", "Scripts"],
  [["png", "jpg", "jpeg", "webp", "svg", "ico", "gif"], "#6c4a63", "Imagens"],
];
const COR_OUTRO = ["#8a5a78", "Outros"];
const extDe = p => { const b = p.split("/").pop(); const i = b.lastIndexOf("."); return i > 0 ? b.slice(i + 1).toLowerCase() : ""; };
function tipoDe(p) {
  const e = extDe(p);
  for (const [exts, cor, nome] of CORES) if (exts.includes(e)) return { cor, nome };
  return { cor: COR_OUTRO[0], nome: COR_OUTRO[1] };
}

const $ = id => document.getElementById(id);
const reduzMov = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- cena ---------- */
const canvas = $("cena");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const cena = new THREE.Scene();
const FUNDO = new THREE.Color("#1a0016");
cena.background = FUNDO;
cena.fog = new THREE.Fog(FUNDO, 60, 220);

const camara = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
const controlos = new OrbitControls(camara, canvas);
controlos.enableDamping = true;
controlos.maxPolarAngle = Math.PI * 0.47;
controlos.autoRotate = !reduzMov;
controlos.autoRotateSpeed = 0.4;
controlos.addEventListener("start", () => (controlos.autoRotate = false));

cena.add(new THREE.HemisphereLight("#ffd6e8", "#2a0a24", 1.1));
const sol = new THREE.DirectionalLight("#fff0f5", 2.2);
sol.castShadow = true;
sol.shadow.mapSize.set(2048, 2048);
sol.shadow.bias = -0.0002;
sol.shadow.normalBias = 0.04;
cena.add(sol, sol.target);

const chao = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000),
  new THREE.MeshStandardMaterial({ color: "#200a1b", roughness: 1 }));
chao.rotation.x = -Math.PI / 2;
chao.receiveShadow = true;
cena.add(chao);

let grupo = null; // tudo o que pertence à cidade atual

/* ---------- layout: pastas viram bairros, ficheiros viram lotes ---------- */
function arvore(ficheiros, maxLinhas) {
  const raiz = { nome: "", filhos: new Map(), prof: 0 };
  ficheiros.forEach((p, i) => {
    let no = raiz;
    const partes = p.split("/");
    partes.forEach((parte, k) => {
      if (!no.filhos.has(parte)) {
        const folha = k === partes.length - 1;
        no.filhos.set(parte, folha
          ? { nome: parte, idx: i, lado: THREE.MathUtils.clamp(0.9 + 0.32 * Math.log2(1 + maxLinhas[i]), 0.9, 4.2) }
          : { nome: parte, filhos: new Map(), prof: no.prof + 1 });
      }
      no = no.filhos.get(parte);
    });
  });
  compactar(raiz);
  return raiz;
}

// "app/src/main/java/com/x" vira um só bairro, como no GitHub
function compactar(no) {
  if (!no.filhos) return;
  for (const [k, f] of [...no.filhos]) {
    let atual = f;
    while (atual.filhos && atual.filhos.size === 1) {
      const [unico] = atual.filhos.values();
      if (!unico.filhos) break;
      atual = { ...unico, nome: `${atual.nome}/${unico.nome}`, prof: atual.prof };
    }
    if (atual !== f) no.filhos.set(k, atual);
    compactar(atual);
  }
  corrigirProf(no);
}
function corrigirProf(no) {
  if (!no.filhos) return;
  for (const f of no.filhos.values()) if (f.filhos) { f.prof = no.prof + 1; corrigirProf(f); }
}

function empacotar(no) {
  if (no.idx !== undefined) { no.w = no.d = no.lado; return; }
  const filhos = [...no.filhos.values()];
  filhos.forEach(empacotar);
  // pastas primeiro, depois os ficheiros, do maior para o menor
  filhos.sort((a, b) => (b.filhos ? 1 : 0) - (a.filhos ? 1 : 0) || b.d - a.d || b.w - a.w);
  const gap = no.prof === 0 ? 3 : 0.7;   // ruas largas entre bairros de topo
  const marg = no.prof === 0 ? 0 : 0.7;
  const area = filhos.reduce((s, f) => s + (f.w + gap) * (f.d + gap), 0);
  const largura = Math.max(Math.max(...filhos.map(f => f.w)), Math.sqrt(area) * 1.1);
  let x = 0, z = 0, alturaLinha = 0, maxX = 0;
  for (const f of filhos) {
    if (x > 0 && x + f.w > largura) { x = 0; z += alturaLinha + gap; alturaLinha = 0; }
    f.x = x; f.z = z;
    x += f.w + gap;
    maxX = Math.max(maxX, x - gap);
    alturaLinha = Math.max(alturaLinha, f.d);
  }
  no.filhosLista = filhos;
  no.w = maxX + marg * 2;
  no.d = z + alturaLinha + marg * 2;
  no.marg = marg;
}

function posicionar(no, ox, oz, lotes, bairros, pais = []) {
  if (no.idx !== undefined) {
    lotes[no.idx] = { x: ox + no.w / 2, z: oz + no.d / 2, lado: no.lado };
    pais.forEach(b => b.fich.push(no.idx));
    return;
  }
  if (no.prof > 0) {
    const b = { x: ox + no.w / 2, z: oz + no.d / 2, w: no.w, d: no.d, prof: no.prof, nome: no.nome, fich: [] };
    bairros.push(b);
    pais = [...pais, b];
  }
  for (const f of no.filhosLista) posicionar(f, ox + no.marg + f.x, oz + no.marg + f.z, lotes, bairros, pais);
}

/* ---------- estado da cidade num dado commit ---------- */
let D = null;          // dados atuais
let N = 0;             // n.º de ficheiros
let aplicados = 0;     // commits já aplicados
let toques, linhas, vivo, hAtual, wAtual, flash, ultimoCommit, lotes, tipos;
let predios = null;
const tmpM = new THREE.Matrix4(), tmpC = new THREE.Color(), BRANCO = new THREE.Color("#fff3f8");

const alturaAlvo = i => vivo[i] ? 0.4 + 1.5 * Math.sqrt(toques[i]) : 0;
const larguraAlvo = i => vivo[i] ? Math.min(lotes[i].lado, 0.7 + 0.3 * Math.log2(1 + Math.max(0, linhas[i]))) : 0;

function aplicar(c) {
  for (const [fi, add, rem, apagado] of c.f) {
    toques[fi]++;
    linhas[fi] += add - rem;
    vivo[fi] = apagado ? 0 : 1;
    flash[fi] = 1;
    ultimoCommit[fi] = c;
  }
}

function irPara(k, suave = true) {
  if (k < aplicados) {
    toques.fill(0); linhas.fill(0); vivo.fill(0); ultimoCommit.fill(null);
    aplicados = 0;
  }
  while (aplicados < k) aplicar(D.commits[aplicados++]);
  if (!suave) {
    for (let i = 0; i < N; i++) { hAtual[i] = alturaAlvo(i); wAtual[i] = larguraAlvo(i); flash[i] = 0; predios.setColorAt(i, tmpC.set(tipos[i].cor)); }
    predios.instanceColor.needsUpdate = true;
  }
  atualizarUI();
}

/* ---------- construir a cena para uns dados ---------- */
function construir(dados) {
  D = dados; N = dados.ficheiros.length; aplicados = 0;
  toques = new Uint32Array(N); linhas = new Int32Array(N); vivo = new Uint8Array(N);
  hAtual = new Float32Array(N); wAtual = new Float32Array(N); flash = new Float32Array(N);
  ultimoCommit = new Array(N).fill(null);
  tipos = dados.ficheiros.map(tipoDe);

  // máximo de linhas que cada ficheiro chega a ter, para dar o tamanho do lote
  const maxLinhas = new Float32Array(N), acc = new Float32Array(N);
  for (const c of dados.commits) for (const [fi, a, r] of c.f) { acc[fi] += a - r; maxLinhas[fi] = Math.max(maxLinhas[fi], acc[fi]); }

  const raiz = arvore(dados.ficheiros, maxLinhas);
  empacotar(raiz);
  lotes = new Array(N);
  const bairros = [];
  posicionar(raiz, -raiz.w / 2, -raiz.d / 2, lotes, bairros);

  if (grupo) { grupo.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); o.userData.tex?.dispose(); }); cena.remove(grupo); }
  grupo = new THREE.Group();
  cena.add(grupo);

  // bairros (placas por pasta, cada nível um pouco mais alto e claro)
  const tonsBairro = ["#2b1025", "#341430", "#3d1838", "#461c40"];
  const geoPlaca = new THREE.BoxGeometry(1, 1, 1);
  const placas = new THREE.InstancedMesh(geoPlaca, new THREE.MeshStandardMaterial({ roughness: 0.9 }), Math.max(1, bairros.length));
  placas.count = bairros.length;
  bairros.forEach((b, i) => placas.setColorAt(i, tmpC.set(tonsBairro[Math.min(b.prof - 1, tonsBairro.length - 1)])));
  placasCidade = { placas, bairros };
  placas.receiveShadow = true;
  grupo.add(placas);

  // nome por cima de cada bairro de topo (repos no modo "Todos", pastas de raiz nos outros)
  for (const b of bairros) if (b.prof === 1 && b.w > 4) grupo.add(b.etiqueta = etiqueta(b));

  // prédios: um InstancedMesh com uma caixa por ficheiro
  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.translate(0, 0.5, 0);
  predios = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.1 }), Math.max(1, N));
  predios.count = N;
  predios.castShadow = predios.receiveShadow = true;
  predios.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < N; i++) predios.setColorAt(i, tmpC.set(tipos[i].cor));
  grupo.add(predios);
  baseY = bairros.reduce((m, b) => Math.max(m, b.prof), 0) * 0.06;

  // câmara e sol à medida da cidade
  const ext = Math.max(raiz.w, raiz.d, 12);
  camara.position.set(ext * 0.75, ext * 0.6, ext * 0.85);
  controlos.target.set(0, 0, 0);
  controlos.maxDistance = ext * 3;
  cena.fog.near = ext * 1.2; cena.fog.far = ext * 4;
  sol.position.set(ext * 0.6, ext * 1.2, ext * 0.3);
  Object.assign(sol.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: ext * 4 });
  sol.shadow.camera.updateProjectionMatrix();

  legenda();
  const linha = $("linha");
  linha.max = dados.commits.length;
  irPara(0, false);
}
let baseY = 0;
let placasCidade = null;

// um bairro só tem placa (e nome) enquanto tiver pelo menos um prédio de pé
function atualizarBairros() {
  if (!placasCidade) return;
  const { placas, bairros } = placasCidade, h = 0.06;
  bairros.forEach((b, i) => {
    const vis = b.fich.some(fi => vivo[fi]);
    tmpM.compose(new THREE.Vector3(b.x, (b.prof - 1) * h + h / 2, b.z), new THREE.Quaternion(),
      vis ? new THREE.Vector3(b.w, h, b.d) : new THREE.Vector3(1e-4, 1e-4, 1e-4));
    placas.setMatrixAt(i, tmpM);
    if (b.etiqueta) b.etiqueta.visible = vis;
  });
  placas.instanceMatrix.needsUpdate = true;
  placas.computeBoundingSphere();
}

function etiqueta(b) {
  const c = document.createElement("canvas"), ctx = c.getContext("2d");
  const txt = b.nome, fonte = "600 48px 'Open Sans', 'Noto Sans', sans-serif";
  ctx.font = fonte;
  c.width = Math.ceil(ctx.measureText(txt).width) + 40; c.height = 72;
  ctx.font = fonte;
  ctx.fillStyle = "#d9a0b4";
  ctx.textBaseline = "middle";
  ctx.fillText(txt, 20, 38);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
  const alt = THREE.MathUtils.clamp(b.w / 7, 1, 3.5), larg = alt * c.width / c.height;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(larg, alt), mat);
  m.rotation.x = -Math.PI / 2;
  // deitada no chão, colada ao lado da frente do bairro
  m.position.set(b.x - b.w / 2 + larg / 2, 0.02, b.z + b.d / 2 + alt * 0.7);
  m.userData.tex = tex;
  return m;
}

function legenda() {
  const cont = new Map();
  tipos.forEach(t => cont.set(t.nome, { cor: t.cor, n: (cont.get(t.nome)?.n || 0) + 1 }));
  $("legenda").innerHTML = [...cont].sort((a, b) => b[1].n - a[1].n)
    .map(([nome, { cor, n }]) => `<div><i style="background:${cor}"></i>${nome} <span>${n}</span></div>`).join("");
}

/* ---------- UI ---------- */
const fmtData = new Intl.DateTimeFormat("pt-PT", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const fmtN = new Intl.NumberFormat("pt-PT");
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));

function atualizarUI() {
  atualizarBairros();
  $("linha").value = aplicados;
  let nf = 0, nl = 0;
  for (let i = 0; i < N; i++) if (vivo[i]) { nf++; nl += Math.max(0, linhas[i]); }
  $("sCommits").textContent = fmtN.format(aplicados);
  $("sFich").textContent = fmtN.format(nf);
  $("sLinhas").textContent = fmtN.format(nl);
  const c = D.commits[aplicados - 1];
  $("commit").innerHTML = c
    ? `<code>${c.h}</code>${c.r ? `<span class="repo">${esc(c.r)}</span>` : ""}<span class="msg">${esc(c.m ?? "commit privado")}</span><span class="data">${fmtData.format(c.t * 1000)}</span>`
    : `<span class="msg" style="color:var(--muted)">Terreno vazio. Carrega em ▶ para ver a cidade a crescer.</span>`;
  $("play").textContent = aTocar ? "❚❚" : "▶";
  $("play").setAttribute("aria-label", aTocar ? "Pausar" : "Reproduzir");
}

let aTocar = false, acumulado = 0;
$("play").onclick = () => {
  if (!aTocar && aplicados >= D.commits.length) irPara(0, false);
  aTocar = !aTocar; acumulado = 0; atualizarUI();
};
$("fim").onclick = () => { aTocar = false; irPara(D.commits.length); };
$("linha").oninput = e => { aTocar = false; irPara(+e.target.value); };
addEventListener("keydown", e => {
  if (e.target.tagName === "SELECT" || e.target.tagName === "INPUT") return;
  if (e.code === "Space") { e.preventDefault(); $("play").click(); }
  if (e.code === "ArrowRight") { aTocar = false; irPara(Math.min(D.commits.length, aplicados + 1)); }
  if (e.code === "ArrowLeft") { aTocar = false; irPara(Math.max(0, aplicados - 1)); }
});

/* ---------- hover ---------- */
const raio = new THREE.Raycaster(), rato = new THREE.Vector2();
let ratoXY = null;
canvas.addEventListener("pointermove", e => { ratoXY = [e.clientX, e.clientY]; });
canvas.addEventListener("pointerleave", () => { ratoXY = null; $("dica").style.display = "none"; });
function hover() {
  const dica = $("dica");
  if (!ratoXY || !predios) return;
  rato.set(ratoXY[0] / innerWidth * 2 - 1, -(ratoXY[1] / innerHeight) * 2 + 1);
  raio.setFromCamera(rato, camara);
  const hit = raio.intersectObject(predios)[0];
  if (!hit || !vivo[hit.instanceId]) { dica.style.display = "none"; canvas.style.cursor = ""; return; }
  const i = hit.instanceId, u = ultimoCommit[i];
  dica.innerHTML = `<code>${esc(D.ficheiros[i])}</code><div>${toques[i]} commit${toques[i] === 1 ? "" : "s"} · ${fmtN.format(Math.max(0, linhas[i]))} linhas · ${tipos[i].nome}</div>`
    + (u ? `<div>último: ${esc(u.m ?? u.h)}</div>` : "");
  dica.style.display = "block";
  const x = Math.min(ratoXY[0] + 14, innerWidth - dica.offsetWidth - 8);
  const y = Math.min(ratoXY[1] + 14, innerHeight - dica.offsetHeight - 8);
  dica.style.left = x + "px"; dica.style.top = y + "px";
  canvas.style.cursor = "pointer";
}

/* ---------- ciclo ---------- */
const relogio = new THREE.Clock();
const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), esc3 = new THREE.Vector3();
function frame() {
  const dt = Math.min(relogio.getDelta(), 0.1);
  if (aTocar && D) {
    acumulado += dt * +$("vel").value;
    let mudou = false;
    while (acumulado >= 1 && aplicados < D.commits.length) { aplicar(D.commits[aplicados++]); acumulado -= 1; mudou = true; }
    if (aplicados >= D.commits.length) aTocar = false;
    if (mudou || !aTocar) atualizarUI();
  }
  if (predios) {
    const k = reduzMov ? 1 : 1 - Math.pow(0.002, dt); // aproximação suave
    for (let i = 0; i < N; i++) {
      hAtual[i] += (alturaAlvo(i) - hAtual[i]) * k;
      wAtual[i] += (larguraAlvo(i) - wAtual[i]) * k;
      const l = lotes[i];
      esc3.set(Math.max(wAtual[i], 1e-4), Math.max(hAtual[i], 1e-4), Math.max(wAtual[i], 1e-4));
      pos.set(l.x, baseY, l.z);
      predios.setMatrixAt(i, tmpM.compose(pos, quat, esc3));
      if (flash[i] > 0) {
        flash[i] = Math.max(0, flash[i] - dt * 1.6);
        tmpC.set(tipos[i].cor).lerp(BRANCO, flash[i] * 0.85).multiplyScalar(1 + flash[i] * 1.5);
        predios.setColorAt(i, tmpC);
        predios.instanceColor.needsUpdate = true;
      }
    }
    predios.instanceMatrix.needsUpdate = true;
    predios.computeBoundingSphere();
  }
  controlos.update();
  hover();
  renderer.render(cena, camara);
  requestAnimationFrame(frame);
}

function redimensionar() {
  renderer.setSize(innerWidth, innerHeight, false);
  camara.aspect = innerWidth / innerHeight;
  camara.updateProjectionMatrix();
}
addEventListener("resize", redimensionar);
redimensionar();

/* ---------- carregar dados ---------- */
const cache = new Map();
const carregar = id => cache.get(id) ?? (cache.set(id, fetch(`dados/${id}.json`).then(r => r.json())), cache.get(id));

async function todos(indice) {
  const lista = await Promise.all(indice.map(r => carregar(r.id)));
  const ficheiros = [], commits = [];
  lista.forEach(d => {
    const off = ficheiros.length;
    d.ficheiros.forEach(p => ficheiros.push(`${d.nome}/${p}`));
    d.commits.forEach(c => commits.push({ ...c, r: d.nome, f: c.f.map(([fi, ...resto]) => [fi + off, ...resto]) }));
  });
  commits.sort((a, b) => a.t - b.t);
  return { nome: "Todos", ficheiros, commits };
}

async function abrir(id, indice) {
  aTocar = false;
  $("aviso").style.display = "grid";
  const dados = id === "todos" ? await todos(indice) : await carregar(id);
  $("aviso").style.display = "none";
  construir(dados);
  // abre já com a cidade construída; o ▶ volta ao início e mostra-a a crescer
  irPara(dados.commits.length, false);
  history.replaceState(null, "", `?repo=${id}`);
}

(async () => {
  const indice = await fetch("dados/indice.json").then(r => r.json());
  const sel = $("repo");
  sel.innerHTML = `<option value="todos">Todos os repos (${indice.reduce((s, r) => s + r.commits, 0)} commits)</option>`
    + indice.map(r => `<option value="${r.id}">${esc(r.nome)} · ${r.commits} commits</option>`).join("");
  const pedido = new URLSearchParams(location.search).get("repo");
  sel.value = indice.some(r => r.id === pedido) ? pedido : "todos";
  sel.onchange = () => abrir(sel.value, indice);
  await abrir(sel.value, indice);
  requestAnimationFrame(frame);
})().catch(err => { $("aviso").textContent = "Não consegui carregar os dados da cidade."; console.error(err); });
