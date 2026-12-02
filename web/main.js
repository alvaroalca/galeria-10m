// Por +esm de jsDelivr: los addons importan la misma URL de three y no hace falta importmap
// (la CSP del portfolio bloquea scripts en línea, y un importmap lo es).
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/+esm';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js/+esm';
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/controls/OrbitControls.js/+esm';
import { RoomEnvironment } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/environments/RoomEnvironment.js/+esm';

// ---------- Ajustes de tiro ----------

const BLANCO = new THREE.Vector3(0, 1.40, -10.6);  // centro del blanco (mundo, three)
const OJO = new THREE.Vector3(0, 1.42, 0.2);       // ojo del tirador, de pie tras la mesa
const DIST_ALZA = 0.75;                            // del ojo al alza, brazo estirado
const FOV_PUNTERIA = 4;                            // grados en vertical: lo que abarca la vista con miras
const INERCIA = 6;                                 // 1/s: lo rápido que el brazo sigue al ratón
const TEMBLOR = THREE.MathUtils.degToRad(0.06);    // amplitud del pulso (~10 mm a 10 m)
// el temblor crece poco a poco desde el principio y se dispara a partir de CANSANCIO_DESDE:
// ×2,5 a los 3 s y ×7 a los 4 s (petición de Álvaro: a los 3 s ya cuesta mucho)
const CANSANCIO_DESDE = 2;                         // s
const CANSANCIO_LINEAL = 0.15;                     // por segundo, desde el inicio
const CANSANCIO_FUERTE = 1.35;                     // por segundo al cuadrado, desde CANSANCIO_DESDE
const RETARDO_SALIDA = 0.006;                      // s del gatillo a la salida del balín
const DISPERSION_MM = 0.8;                         // agrupación propia de pistola y balín
const SEGUIMIENTO = 1.2;                           // s que se mantiene la puntería tras el disparo
const DISPAROS_SERIE = 10;
// reglaje: se apunta bajo el negro, a la zona del 6, y el balín sube al centro
const DESFASE_MM = 34;                             // centro del anillo 6 respecto al centro del blanco

// ---------- Render y luces ----------

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.85;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);

const escena = new THREE.Scene();
escena.background = new THREE.Color('#1b1c1c');
// entorno para los reflejos: sin él, el aluminio y el acero se ven casi negros
escena.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
escena.environmentIntensity = 0.45;
// luz de techo de la galería: poca ambiente y un foco que marca sombras en la mesa
escena.add(new THREE.HemisphereLight('#f4f2ec', '#3a3c3b', 0.8));
const foco = new THREE.DirectionalLight('#fff6ea', 2.8);
foco.position.set(0.8, 2.6, 0.6);
foco.target.position.set(0, 0.85, -0.3);
foco.castShadow = true;
foco.shadow.mapSize.set(2048, 2048);
foco.shadow.bias = -0.0004;
foco.shadow.normalBias = 0.002;
foco.shadow.radius = 3;
Object.assign(foco.shadow.camera, { left: -1, right: 1, top: 1, bottom: -1, near: 0.1, far: 5 });
escena.add(foco, foco.target);
const luzBlanco = new THREE.SpotLight('#ffffff', 30, 3, Math.PI / 8, 0.4);   // el blanco va iluminado aparte
luzBlanco.position.set(0, 2.2, -9.4);
luzBlanco.target.position.copy(BLANCO);
escena.add(luzBlanco, luzBlanco.target);

// ---------- Blanco ISSF 10 m pistola (medidas en mm) ----------

const R_BALIN = 2.25;
const radioAnillo = n => (11.5 + (10 - n) * 16) / 2;   // radio exterior del anillo n

function pintarBlanco(ctx, cx, cy, k) {                // k = píxeles por mm
  ctx.fillStyle = '#141414';
  ctx.beginPath(); ctx.arc(cx, cy, radioAnillo(7) * k, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = Math.max(1, 0.4 * k);
  for (let n = 1; n <= 10; n++) {
    ctx.strokeStyle = n >= 8 ? '#f3f3f0' : '#141414';
    ctx.beginPath(); ctx.arc(cx, cy, radioAnillo(n) * k, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.strokeStyle = '#f3f3f0';
  ctx.beginPath(); ctx.arc(cx, cy, 2.5 * k, 0, Math.PI * 2); ctx.stroke();   // diez interior
  ctx.font = `500 ${4.6 * k}px ui-monospace, monospace`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let n = 1; n <= 8; n++) {
    const r = (radioAnillo(n) + radioAnillo(n + 1)) / 2 * k;
    ctx.fillStyle = n >= 7 ? '#f3f3f0' : '#141414';
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) ctx.fillText(String(n), cx + dx * r, cy + dy * r);
  }
}

// Valor decimal: 11 - d/8, truncado a décimas, tope 10,9; fuera del 1 vale 0.
function puntuar(d) {
  if (d - R_BALIN > radioAnillo(1)) return 0;
  return Math.min(10.9, Math.floor((11 - d / 8) * 10 + 1e-9) / 10);
}

const coma = v => v.toFixed(1).replace('.', ',');

function lienzo(ancho, alto) {
  const c = document.createElement('canvas');
  c.width = ancho; c.height = alto;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;                                   // convención UV de glTF
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return { ctx: c.getContext('2d'), tex, ancho, alto };
}

// cartulina de la galería: 170 mm, guarda los agujeros de la serie
const carton = lienzo(1024, 1024);
function pintarCarton() {
  const { ctx, ancho: S, tex } = carton, k = S / 170;
  ctx.fillStyle = '#f3f3f0'; ctx.fillRect(0, 0, S, S);
  pintarBlanco(ctx, S / 2, S / 2, k);
  for (const t of serie.tiros) {
    ctx.fillStyle = '#5a5a58';
    ctx.beginPath(); ctx.arc(S / 2 + t.x * k, S / 2 - t.y * k, R_BALIN * k, 0, Math.PI * 2); ctx.fill();
  }
  tex.needsUpdate = true;
}

// monitor de la mesa: blanco con impactos a la izquierda, serie a la derecha
const monitor = lienzo(1040, 680);
function pintarMonitor() {
  const { ctx, ancho: W, alto: H, tex } = monitor;
  ctx.fillStyle = '#0e1a14'; ctx.fillRect(0, 0, W, H);
  const lado = H - 60, x0 = 30, y0 = 30;
  // zoom como en las galerías electrónicas: cerca si todo cae dentro del 5
  const lejos = serie.tiros.some(t => Math.hypot(t.x, t.y) > 40);
  const vista = lejos ? 170 : 100, k = lado / vista;
  ctx.save();
  ctx.beginPath(); ctx.rect(x0, y0, lado, lado); ctx.clip();
  ctx.fillStyle = '#f3f3f0'; ctx.fillRect(x0, y0, lado, lado);
  const cx = x0 + lado / 2, cy = y0 + lado / 2;
  pintarBlanco(ctx, cx, cy, k);
  serie.tiros.forEach((t, i) => {
    const ultimo = i === serie.tiros.length - 1;
    ctx.fillStyle = ultimo ? '#d23c3c' : '#6f9a80';
    ctx.strokeStyle = '#0e1a14'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx + t.x * k, cy - t.y * k, R_BALIN * k, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  });
  ctx.restore();

  const xd = x0 + lado + 40;
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#d8e6dc';
  ctx.font = '600 38px system-ui, sans-serif';
  ctx.fillText(`Serie ${serie.numero}`, xd, 80);
  const ultimo = serie.tiros.at(-1);
  ctx.font = '700 96px system-ui, sans-serif';
  ctx.fillStyle = ultimo ? '#f3f3f0' : '#4d5d53';
  ctx.fillText(ultimo ? coma(ultimo.valor) : '-', xd, 190);
  ctx.font = '400 28px ui-monospace, monospace';
  serie.tiros.forEach((t, i) => {
    const col = i < 5 ? 0 : 1, fila = i % 5;
    ctx.fillStyle = i === serie.tiros.length - 1 ? '#f3f3f0' : '#9fb3a6';
    ctx.fillText(`${String(i + 1).padStart(2)}  ${coma(t.valor).padStart(4)}`, xd + col * 170, 260 + fila * 44);
  });
  const total = serie.tiros.reduce((s, t) => s + t.valor, 0);
  const entero = serie.tiros.reduce((s, t) => s + Math.floor(t.valor), 0);
  ctx.fillStyle = '#d8e6dc';
  ctx.font = '600 34px system-ui, sans-serif';
  ctx.fillText(`Total ${entero}`, xd, 540);
  ctx.font = '400 28px system-ui, sans-serif';
  ctx.fillStyle = '#9fb3a6';
  ctx.fillText(`Decimal ${coma(total)}`, xd, 585);
  tex.needsUpdate = true;
}

const serie = { numero: 1, tiros: [] };

// ---------- Cámaras ----------

const camPunteria = new THREE.PerspectiveCamera(FOV_PUNTERIA, innerWidth / innerHeight, 0.01, 50);
camPunteria.position.copy(OJO);
camPunteria.lookAt(BLANCO);

const camLibre = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.01, 50);
const orbita = new OrbitControls(camLibre, renderer.domElement);
orbita.enabled = false;
const modoLibre = new URLSearchParams(location.search).has('libre');   // depuración: ?libre

let camMesa, camCarga, camara;

// cámara de mesa y de carga: una sola que viaja entre las poses que vienen de Blender
const camVista = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.01, 50);
const viaje = { t: 1, desde: null, hasta: null };
function poseDe(cam) {
  cam.updateMatrixWorld();
  return { pos: cam.getWorldPosition(new THREE.Vector3()), quat: cam.getWorldQuaternion(new THREE.Quaternion()), fov: cam.fov };
}
function irA(cam, sinViaje = false) {
  viaje.desde = poseDe(camVista);
  viaje.hasta = poseDe(cam);
  viaje.t = sinViaje ? 1 : 0;
  if (sinViaje) moverVista(1);
  camara = camVista;
}
function moverVista(dt) {
  if (viaje.t >= 1 && viaje.hasta && dt !== 1) return;
  viaje.t = Math.min(1, viaje.t + dt / 0.7);
  const s = viaje.t * viaje.t * (3 - 2 * viaje.t);
  const { desde, hasta } = viaje;
  camVista.position.lerpVectors(desde.pos, hasta.pos, s);
  camVista.quaternion.slerpQuaternions(desde.quat, hasta.quat, s);
  camVista.fov = THREE.MathUtils.lerp(desde.fov, hasta.fov, s);
  camVista.updateProjectionMatrix();
}

// el brazo pivota en el ojo: las miras quedan alineadas y el conjunto se mueve sobre el blanco
const brazo = new THREE.Object3D();
brazo.position.copy(OJO);
brazo.rotation.order = 'YXZ';
escena.add(brazo);
const dirBase = BLANCO.clone().sub(OJO);
const PITCH0 = Math.atan2(dirBase.y, Math.hypot(dirBase.x, dirBase.z));

// ---------- Estado ----------

const est = {
  fase: 'mesa',           // mesa | carga | apuntar | seguimiento
  palancaAbierta: false,
  cargada: false,
  balinEnMano: null,      // balín suelto que se está arrastrando
  balinCargado: null,     // balín ya en la recámara (hijo de la pistola)
  arrastrePalanca: null,
};
let pistola, palanca, asaPalanca, cerrojo, recamara, plantillaBalin, lata;
let palancaCerrada, palancaAbiertaQ;
const ANGULO_PALANCA = 1.6;    // rad: la punta sube y acaba algo inclinada hacia el tirador
const CARRERA_CERROJO = 0.016; // m que retrocede el cerrojo con la palanca abierta
const mecanismo = { t: 0, objetivo: 0, cerrojoZ0: 0 };   // 0 cerrada, 1 abierta
const enMesa = {};        // dónde estaba la pistola sobre el soporte

const pista = document.getElementById('pista');
function actualizarPista() {
  const textos = {
    mesa: 'Clic en la pistola para cargarla',
    carga: (!est.cargada && !est.palancaAbierta ? 'Arrastra la palanca hacia ti para abrir'
      : !est.cargada ? (est.balinEnMano ? 'Suéltalo en el canal de la recámara' : 'Arrastra un balín de la lata al canal de la recámara')
      : est.palancaAbierta ? 'Clic en la pistola para cerrar la palanca'
      : 'Clic en la pistola para levantarla y apuntar') + ' · Esc para volver',
    apuntar: 'Clic para disparar · Esc para bajar la pistola',
    seguimiento: 'Seguimiento…',
  };
  pista.textContent = textos[est.fase];
  pista.hidden = modoLibre;
}

// ---------- Carga de la escena ----------

new GLTFLoader().load('galeria.glb', gltf => {
  escena.add(gltf.scene);
  gltf.scene.traverse(o => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
  });
  const nodo = n => gltf.scene.getObjectByName(n);
  camMesa = nodo('cam_mesa');
  camCarga = nodo('cam_carga');
  pistola = nodo('pistola');
  palanca = nodo('palanca');
  cerrojo = nodo('cerrojo');
  mecanismo.cerrojoZ0 = cerrojo.position.z;
  recamara = nodo('recamara');
  plantillaBalin = nodo('balin');
  plantillaBalin.visible = false;
  lata = [nodo('caja_balines'), nodo('balines')];

  nodo('pantalla').material = new THREE.MeshBasicMaterial({ map: monitor.tex, toneMapped: false });
  nodo('blanco').material = new THREE.MeshStandardMaterial({ map: carton.tex, roughness: 0.9 });
  pintarCarton();
  pintarMonitor();

  palancaCerrada = palanca.quaternion.clone();
  palancaAbiertaQ = palancaCerrada.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), ANGULO_PALANCA));
  Object.assign(enMesa, { padre: pistola.parent, pos: pistola.position.clone(), quat: pistola.quaternion.clone() });

  // asa invisible y más gruesa que la palanca, para poder cogerla con el ratón (capa 1: no choca ni se pisa)
  palanca.geometry.computeBoundingBox();
  const bb = palanca.geometry.boundingBox;
  const tam = bb.getSize(new THREE.Vector3()).addScalar(0.02);
  asaPalanca = new THREE.Mesh(new THREE.BoxGeometry(tam.x, tam.y, tam.z), new THREE.MeshBasicMaterial({ visible: false }));
  bb.getCenter(asaPalanca.position);
  asaPalanca.layers.set(1);
  palanca.add(asaPalanca);
  prepararFisica(gltf.scene);

  if (modoLibre) {
    camMesa.getWorldPosition(camLibre.position);
    orbita.target.set(0, 0.86, -0.3);
    orbita.enabled = true;
    orbita.update();
    camara = camLibre;
  } else {
    irA(camMesa, true);
  }
  ajustar();
  document.getElementById('carga').remove();
  actualizarPista();
  renderer.setAnimationLoop(bucle);
});

// ---------- Ratón en la mesa y en la carga ----------

const raton = new THREE.Vector2();
const rayo = new THREE.Raycaster();

function lanzarRayo(e) {
  raton.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  rayo.setFromCamera(raton, camara);
}

// qué hay bajo el ratón: palanca (por su asa), un balín suelto, la pistola o la lata
function tocado(e) {
  lanzarRayo(e);
  rayo.layers.set(1);
  const asa = rayo.intersectObject(asaPalanca, false)[0];
  rayo.layers.set(0);
  if (asa) return { que: 'palanca' };
  const golpe = rayo.intersectObjects([pistola, ...lata, ...balines.map(b => b.obj)], true)[0];
  if (!golpe) return null;
  for (let o = golpe.object; o; o = o.parent) {
    const suelto = balines.find(b => b.obj === o);
    if (suelto) return { que: 'balin', balin: suelto };
    if (o === pistola) return { que: 'pistola' };
    if (lata.includes(o)) return { que: 'lata' };
  }
  return null;
}

function irCarga() {
  est.fase = 'carga';
  irA(camCarga);
  actualizarPista();
}

function irMesa() {
  est.fase = 'mesa';
  irA(camMesa);
  actualizarPista();
}

function cogerDeLaLata() {
  const obj = plantillaBalin.clone();
  obj.visible = true;
  lata[0].getWorldPosition(obj.position).y += 0.03;
  escena.add(obj);
  const b = { obj, modo: 'mano', v: new THREE.Vector3(), w: new THREE.Vector3() };
  balines.push(b);
  if (balines.length > 30) quitar(balines.find(x => x.modo === 'libre'));
  return b;
}

renderer.domElement.addEventListener('pointerdown', e => {
  if (e.button !== 0 || modoLibre) return;
  if (est.fase === 'apuntar') return disparar();
  const t = tocado(e);
  if (est.fase === 'mesa') {
    if (t?.que === 'pistola') irCarga();
    return;
  }
  if (est.fase !== 'carga' || viaje.t < 1 || !t) return;
  if (t.que === 'palanca') {
    est.arrastrePalanca = { y: e.clientY, t0: mecanismo.objetivo, movido: false };
  } else if (t.que === 'balin' || t.que === 'lata') {
    const b = t.que === 'balin' ? t.balin : cogerDeLaLata();
    b.modo = 'mano';
    est.balinEnMano = b;
    moverEnMano(e);
  } else if (t.que === 'pistola') {
    // abierta, la palanca queda casi vertical y desde arriba apenas se ve: un clic en la pistola la cierra
    if (est.palancaAbierta) {
      est.palancaAbierta = false;
      mecanismo.objetivo = 0;
    } else if (est.cargada) {
      levantar();
    }
  }
  actualizarPista();
});

renderer.domElement.addEventListener('pointermove', e => {
  if (est.fase === 'apuntar' || est.fase === 'seguimiento') {
    // puntería con movimiento relativo (captura de puntero): la pistola no salta al levantarla
    const lim = innerHeight / 2;
    apunte.x = THREE.MathUtils.clamp(apunte.x + e.movementX, -lim * 2, lim * 2);
    apunte.y = THREE.MathUtils.clamp(apunte.y + e.movementY, -lim, lim);
    return;
  }
  if (modoLibre) return;
  const a = est.arrastrePalanca;
  if (a) {
    // tirar hacia abajo en pantalla = traer la punta de la palanca hacia el tirador
    const d = (e.clientY - a.y) / 110;
    if (Math.abs(e.clientY - a.y) > 4) a.movido = true;
    mecanismo.objetivo = THREE.MathUtils.clamp(a.t0 + d, 0, 1);
    return;
  }
  if (est.balinEnMano) return moverEnMano(e);
  const t = tocado(e);
  renderer.domElement.style.cursor = !t ? '' : (est.fase === 'carga' && t.que !== 'pistola') ? 'grab' : 'pointer';
});

addEventListener('pointerup', () => {
  const a = est.arrastrePalanca;
  if (a) {
    est.arrastrePalanca = null;
    // un clic sin arrastrar también la abre o la cierra
    const abrir = a.movido ? mecanismo.objetivo > 0.5 : !est.palancaAbierta;
    est.palancaAbierta = abrir;
    mecanismo.objetivo = abrir ? 1 : 0;
  }
  const b = est.balinEnMano;
  if (b) {
    est.balinEnMano = null;
    b.v.clampLength(0, 0.5);
    b.modo = enVentana(b) ? 'ventana' : 'libre';
  }
  actualizarPista();
});

// ---------- Física del balín ----------
// El balín es una esfera de 4,5 mm. Las piezas son cajas orientadas (la caja de cada malla en su
// marco propio), así que la palanca y el cerrojo chocan también mientras se mueven.

const R_ESFERA = 0.00225, GRAVEDAD = 9.81, REBOTE = 0.3, ROCE = 0.25;
const balines = [];          // sueltos: { obj, modo: 'mano' | 'libre' | 'ventana', v, w }
const colisionadores = [];   // { obj, caja (Box3 en el marco de la malla), inv }
let superficies = [];        // mallas sobre las que se apoya el balín al arrastrarlo
// la cacha es una silueta cóncava: su caja taparía la ventana. Lo de dentro de la lata, tampoco.
const SIN_CHOQUE = new Set(['cacha', 'apoyapulgar', 'guardamonte', 'cana', 'boca', 'balin', 'balines',
  'caja_balines', 'lata_pared', 'blanco', 'pantalla']);

function prepararFisica(raiz) {
  raiz.traverse(o => {
    if (!o.isMesh || o === plantillaBalin) return;
    superficies.push(o);
    if (SIN_CHOQUE.has(o.name)) return;
    o.geometry.computeBoundingBox();
    colisionadores.push({ obj: o, caja: o.geometry.boundingBox.clone(), inv: new THREE.Matrix4() });
  });
}

const _l = new THREE.Vector3(), _q = new THREE.Vector3(), _n = new THREE.Vector3(), _t = new THREE.Vector3();

function resolverChoques(b) {
  for (const c of colisionadores) {
    _l.copy(b.obj.position).applyMatrix4(c.inv);
    const k = c.caja;
    _q.copy(_l).clamp(k.min, k.max);
    _n.subVectors(_l, _q);
    const d = _n.length();
    if (d > R_ESFERA) continue;
    let pen;
    if (d > 1e-7) {
      _n.divideScalar(d);
      pen = R_ESFERA - d;
    } else {
      // el centro ha entrado en la caja: sale por la cara más cercana
      const caras = [_l.x - k.min.x, k.max.x - _l.x, _l.y - k.min.y, k.max.y - _l.y, _l.z - k.min.z, k.max.z - _l.z];
      const i = caras.indexOf(Math.min(...caras));
      _n.set(0, 0, 0).setComponent(i >> 1, i % 2 ? 1 : -1);
      pen = caras[i] + R_ESFERA;
    }
    _n.transformDirection(c.obj.matrixWorld);
    b.obj.position.addScaledVector(_n, pen);
    const vn = b.v.dot(_n);
    if (vn < 0) {
      const rebote = -vn < 0.05 ? 0 : REBOTE;          // lo que casi no rebota se queda apoyado
      b.v.addScaledVector(_n, -(1 + rebote) * vn);
      _t.copy(b.v).addScaledVector(_n, -b.v.dot(_n));
      b.v.addScaledVector(_t, -ROCE);
      if (-vn > 0.08) b.w.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(-vn * 300);
    }
  }
}

// el balín en la mano va pegado a la superficie que hay bajo el ratón
function moverEnMano(e) {
  const b = est.balinEnMano;
  lanzarRayo(e);
  const golpe = rayo.intersectObjects(superficies, false).find(g => g.object.visible);
  if (!golpe) return;
  const n = golpe.face.normal.clone().transformDirection(golpe.object.matrixWorld);
  const antes = b.obj.position.clone();
  b.obj.position.copy(golpe.point).addScaledVector(n, R_ESFERA + 0.0003);
  escena.updateMatrixWorld();
  for (const c of colisionadores) c.inv.copy(c.obj.matrixWorld).invert();
  b.v.set(0, 0, 0);
  resolverChoques(b);
  b.v.subVectors(b.obj.position, antes).divideScalar(1 / 60);
}

// canal de la recámara, en el marco de la pistola (three: -z hacia la boca)
function enVentana(b) {
  if (est.cargada || mecanismo.t < 0.7) return false;
  const p = pistola.worldToLocal(b.obj.getWorldPosition(new THREE.Vector3()));
  return Math.abs(p.x) < 0.0045 && p.y > -0.004 && p.y < 0.006 && p.z > 0.0005 && p.z < 0.0155;
}

function enLata(b) {
  const c = lata[0].getWorldPosition(new THREE.Vector3());
  return Math.hypot(b.obj.position.x - c.x, b.obj.position.z - c.z) < 0.03 && b.obj.position.y < c.y + 0.025;
}

function quitar(b) {
  if (!b) return;
  b.obj.removeFromParent();
  balines.splice(balines.indexOf(b), 1);
}

const _eje = new THREE.Vector3(), _giro = new THREE.Quaternion(), _recto = new THREE.Quaternion();

function moverBalines(dt) {
  if (!balines.length) return;
  escena.updateMatrixWorld();
  for (const c of colisionadores) c.inv.copy(c.obj.matrixWorld).invert();
  const pasos = 4, h = dt / pasos;
  for (const b of [...balines]) {
    if (b.modo === 'mano') continue;
    if (b.modo === 'ventana') {
      // se coloca en el canal, alineado con el cañón
      if (b.obj.parent !== pistola) pistola.attach(b.obj);
      const f = 1 - Math.exp(-18 * dt);
      b.obj.position.lerp(recamara.position, f);
      b.obj.quaternion.slerp(_recto, f);
      if (b.obj.position.distanceTo(recamara.position) < 0.0002) {
        b.obj.position.copy(recamara.position);
        b.obj.quaternion.identity();
        balines.splice(balines.indexOf(b), 1);
        est.cargada = true;
        est.balinCargado = b.obj;
        actualizarPista();
      }
      continue;
    }
    for (let i = 0; i < pasos; i++) {
      b.v.y -= GRAVEDAD * h;
      b.obj.position.addScaledVector(b.v, h);
      resolverChoques(b);
    }
    const ang = b.w.length() * dt;
    if (ang > 1e-5) b.obj.quaternion.premultiply(_giro.setFromAxisAngle(_eje.copy(b.w).normalize(), ang));
    b.w.multiplyScalar(Math.exp(-4 * dt));
    if (enVentana(b)) b.modo = 'ventana';
    else if (enLata(b) || b.obj.position.y < 0.3) quitar(b);   // vuelve a la lata o se pierde en el suelo
  }
}

// ---------- Puntería ----------

// x, y: desplazamiento acumulado del ratón en píxeles desde el centro de la vista
const apunte = { x: 0, y: 0, pitch: 0, yaw: 0, vPitch: 0, vYaw: 0, t: 0, armado: 0 };

function levantar() {
  est.fase = 'apuntar';
  brazo.add(pistola);
  // el alza queda en el eje de la vista, a DIST_ALZA del ojo
  const alza = pistola.getObjectByName('linea_mira').position;
  pistola.position.set(-alza.x, -alza.y, -DIST_ALZA - alza.z);
  pistola.quaternion.identity();
  // la pistola entra desde arriba, como al levantar el brazo
  // el ratón arranca en la zona de puntería (bajo el negro), no en el centro
  const pxPorRad = innerHeight / THREE.MathUtils.degToRad(FOV_PUNTERIA);
  const yZona = DESFASE_MM / 1000 / OJO.distanceTo(BLANCO) * pxPorRad;
  Object.assign(apunte, { x: 0, y: yZona, pitch: PITCH0 + 0.012, yaw: 0, vPitch: 0, vYaw: 0, t: 0, armado: performance.now() + 300 });
  renderer.domElement.requestPointerLock?.();
  camara = camPunteria;
  document.body.classList.add('apuntando');
  renderer.domElement.style.cursor = '';
  ajustar();
  actualizarPista();
}

// tras disparar se vuelve a la mesa (el monitor); con Esc, a la vista de carga
function bajar(fase = 'mesa') {
  enMesa.padre.add(pistola);
  pistola.position.copy(enMesa.pos);
  pistola.quaternion.copy(enMesa.quat);
  est.fase = fase;
  irA(fase === 'mesa' ? camMesa : camCarga, true);
  if (document.pointerLockElement) document.exitPointerLock();
  document.body.classList.remove('apuntando');
  ajustar();
  actualizarPista();
}

function vaiven(t) {
  const extra = Math.max(0, t - CANSANCIO_DESDE);
  const fatiga = Math.min(10, 1 + CANSANCIO_LINEAL * t + CANSANCIO_FUERTE * extra * extra);
  const a = TEMBLOR * fatiga;
  return [
    a * (0.6 * Math.sin(1.3 * t) + 0.3 * Math.sin(2.9 * t + 1.1) + 0.15 * Math.sin(6.1 * t + 2.3)),
    a * (0.6 * Math.sin(1.1 * t + 0.7) + 0.3 * Math.sin(3.3 * t + 2.0) + 0.15 * Math.sin(5.7 * t + 0.4)),
  ];
}

function moverBrazo(dt) {
  apunte.t += dt;
  // a dónde quiere ir el brazo: el punto del ratón en la vista de puntería
  const rad = THREE.MathUtils.degToRad(FOV_PUNTERIA) / innerHeight;
  const quierePitch = PITCH0 - apunte.y * rad;
  const quiereYaw = -apunte.x * rad;
  const f = 1 - Math.exp(-INERCIA * dt);
  const [ty, tp] = vaiven(apunte.t);
  const pitch = apunte.pitch + (quierePitch - apunte.pitch) * f;
  const yaw = apunte.yaw + (quiereYaw - apunte.yaw) * f;
  apunte.vPitch = (pitch - apunte.pitch) / dt;
  apunte.vYaw = (yaw - apunte.yaw) / dt;
  apunte.pitch = pitch; apunte.yaw = yaw;
  brazo.rotation.set(pitch + tp, yaw + ty, 0);
}

// ---------- Disparo ----------

const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

function disparar() {
  if (performance.now() < apunte.armado) return;
  // el balín sale RETARDO_SALIDA después: lo que se mueva el brazo en ese tiempo cuenta
  const r = brazo.rotation;
  const pitch = r.x + apunte.vPitch * RETARDO_SALIDA;
  const yaw = r.y + apunte.vYaw * RETARDO_SALIDA;
  const dir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
  const t = (BLANCO.z - OJO.z) / dir.z;
  const p = OJO.clone().addScaledVector(dir, t);
  const x = (p.x - BLANCO.x) * 1000 + gauss() * DISPERSION_MM;
  const y = (p.y - BLANCO.y) * 1000 + DESFASE_MM + gauss() * DISPERSION_MM;
  if (serie.tiros.length === DISPAROS_SERIE) { serie.numero++; serie.tiros = []; }
  serie.tiros.push({ x, y, valor: puntuar(Math.hypot(x, y)) });
  pintarCarton();
  pintarMonitor();

  est.balinCargado.removeFromParent();
  est.balinCargado = null;
  est.cargada = false;
  est.fase = 'seguimiento';
  actualizarPista();
  setTimeout(bajar, SEGUIMIENTO * 1000);
}

addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (est.fase === 'apuntar') bajar('carga');
  else if (est.fase === 'carga' && !est.balinEnMano) irMesa();
});
// con la captura de puntero, Esc la suelta el navegador y no llega como tecla
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement && est.fase === 'apuntar') bajar('carga');
});

// ---------- Bucle ----------

const reloj = new THREE.Clock();
function bucle() {
  const dt = Math.min(reloj.getDelta(), 0.05);
  if (dt > 0 && (est.fase === 'apuntar' || est.fase === 'seguimiento')) moverBrazo(dt);
  if (palanca) moverMecanismo(dt);
  if (dt > 0) moverBalines(dt);
  if (camara === camVista && viaje.t < 1) moverVista(dt);
  if (modoLibre) orbita.update();
  renderer.render(escena, camara);
}

// la palanca gira sobre su pivote y arrastra el cerrojo; el cerrojo empuja el balín al cañón
const MEDIO_BALIN = 0.0028;
function moverMecanismo(dt) {
  const rapidez = est.arrastrePalanca ? 25 : 10;   // con la mano en la palanca la sigue más de cerca
  mecanismo.t += (mecanismo.objetivo - mecanismo.t) * (1 - Math.exp(-rapidez * dt));
  palanca.quaternion.slerpQuaternions(palancaCerrada, palancaAbiertaQ, mecanismo.t);
  const frente = mecanismo.cerrojoZ0 + CARRERA_CERROJO * mecanismo.t;   // +z es hacia atrás
  cerrojo.position.z = frente;
  const b = est.balinCargado;
  if (b && b.parent === pistola) b.position.z = Math.min(b.position.z, frente - MEDIO_BALIN);
}

function ajustar() {
  renderer.setSize(innerWidth, innerHeight);
  for (const c of [camPunteria, camLibre, camVista]) {
    if (!c) continue;
    c.aspect = innerWidth / innerHeight;
    c.updateProjectionMatrix();
  }
}
addEventListener('resize', ajustar);
