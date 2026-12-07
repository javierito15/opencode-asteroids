'use strict';

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const W = 800;
const H = 600;

// ── Input ─────────────────────────────────────────────────────────────────────
const keys = {};
const justPressed = {};

window.addEventListener('keydown', e => {
  justPressed[e.code] = !keys[e.code];
  keys[e.code] = true;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code))
    e.preventDefault();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });

function pressed(code) {
  const val = justPressed[code];
  justPressed[code] = false;
  return val;
}

// ── Utils ─────────────────────────────────────────────────────────────────────
const wrap  = (v, max) => ((v % max) + max) % max;
const dist  = (a, b)   => Math.hypot(a.x - b.x, a.y - b.y);
const torusDist = (a, b) => {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  return Math.hypot(Math.min(dx, W - dx), Math.min(dy, H - dy));
};
const rand  = (min, max) => min + Math.random() * (max - min);
const randInt = (min, max) => Math.floor(rand(min, max + 1));

// ── Enemigos (OVNI) ───────────────────────────────────────────────────────────
const UFO_SPAWN_MIN     = 10;     // espera mínima entre apariciones
const UFO_SPAWN_MAX     = 18;     // espera máxima entre apariciones
const UFO_LIFETIME      = 14;     // segundos que permanece en pantalla
const UFO_SPEED         = 90;     // px/s de desplazamiento horizontal
const UFO_RADIUS        = 18;
const UFO_SHOOT_INTERVAL = 1.4;   // segundos entre disparos
const UFO_POINTS        = 200;
const UFO_COLOR         = '#d65cff';
const ENEMY_BULLET_SPEED    = 320;
const ENEMY_BULLET_LIFETIME = 2.2;

// ── Bullet ────────────────────────────────────────────────────────────────────
class Bullet {
  constructor(x, y, angle, { color = '#fff', hostile = false } = {}) {
    this.x = x;
    this.y = y;
    this.hostile = hostile;
    const SPEED = hostile ? ENEMY_BULLET_SPEED : 520;
    this.vx = Math.cos(angle) * SPEED;
    this.vy = Math.sin(angle) * SPEED;
    this.ttl  = hostile ? ENEMY_BULLET_LIFETIME : 1.1;
    this.radius = hostile ? 3 : 2;
    this.color = color;
    this.dead = false;
  }

  update(dt) {
    this.x = wrap(this.x + this.vx * dt, W);
    this.y = wrap(this.y + this.vy * dt, H);
    this.ttl -= dt;
    if (this.ttl <= 0) this.dead = true;
  }

  draw() {
    if (this.hostile) {
      ctx.save();
      ctx.fillStyle = '#ff3b3b';
      ctx.shadowColor = '#ff3b3b';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ── Asteroid ──────────────────────────────────────────────────────────────────
const RADII  = [0, 16, 30, 50];   // por tamaño 1, 2, 3
const SPEEDS = [0, 85, 55, 32];   // velocidad base por tamaño
const POINTS = [0, 100, 50, 20];  // puntos por tamaño

// Asteroide naranja (especial) y cadena de colores
const ORANGE_SPEED_MULT = 2.2;   // velocidad del naranja
const ORANGE_LIFETIME   = 6;     // segundos hasta desaparecer
const ORANGE_SPAWN_MIN  = 8;     // espera mínima entre apariciones
const ORANGE_SPAWN_MAX  = 16;    // espera máxima entre apariciones
const COLOR_CHAIN     = { orange: 'green', green: 'red', red: 'white' };
const ASTEROID_COLORS = { white: '#fff', orange: '#ff8c1a', green: '#4dff88', red: '#ff3b3b' };

// ── Power-up ──────────────────────────────────────────────────────────────────
const POWERUP_DROP_CHANCE = 0.5;  // probabilidad al destruir un asteroide
const POWERUP_DURATION    = 5;     // segundos de efecto del impulso
const POWERUP_LIFETIME    = 12;    // segundos que el pickup flota si no se recoge
const POWERUP_RADIUS      = 14;
const SPEED_BOOST         = 2;     // multiplicador de propulsión
const POWERUP_COLOR       = '#ffe14d'; // power-up de velocidad (dorado)
const TRIPLE_COLOR        = '#4dd2ff'; // power-up de triple disparo (cian)
const SHIELD_COLOR        = '#4dd2ff'; // power-up de escudo (cian)
const TRIPLE_OFFSET       = 10;    // separación lateral de cada bala
const POWERUP_TYPES       = ['speed', 'triple', 'shield'];
const POWERUP_COLORS      = { speed: POWERUP_COLOR, triple: TRIPLE_COLOR, shield: SHIELD_COLOR };

const SHIELD_DURATION = 6;        // segundos que dura el escudo
const SHIELD_RADIUS   = 22;       // radio del anillo alrededor de la nave

class Asteroid {
  constructor(x, y, size = 3, color = 'white') {
    this.x    = x;
    this.y    = y;
    this.size = size;
    this.radius = RADII[size];
    this.dead = false;
    this.color = color;
    this.ttl = color === 'orange' ? ORANGE_LIFETIME : 0;

    const angle = rand(0, Math.PI * 2);
    let speed = SPEEDS[size] + rand(-15, 15);
    if (color === 'orange') speed *= ORANGE_SPEED_MULT;
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.rotSpeed = rand(-1.2, 1.2);
    this.rot = rand(0, Math.PI * 2);

    // Polígono irregular
    const n = randInt(8, 13);
    this.verts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = this.radius * rand(0.6, 1.0);
      this.verts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
  }

  update(dt) {
    this.x   = wrap(this.x + this.vx * dt, W);
    this.y   = wrap(this.y + this.vy * dt, H);
    this.rot += this.rotSpeed * dt;
    if (this.color === 'orange') {
      this.ttl -= dt;
      if (this.ttl <= 0) this.dead = true;
    }
  }

  split() {
    if (this.size <= 1) return [];
    const childColor = COLOR_CHAIN[this.color] || 'white';
    return [
      new Asteroid(this.x, this.y, this.size - 1, childColor),
      new Asteroid(this.x, this.y, this.size - 1, childColor),
    ];
  }

  draw() {
    // Parpadea cuando está por desaparecer
    if (this.color === 'orange' && this.ttl < 2 && Math.floor(this.ttl * 8) % 2 === 0) return;

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rot);
    ctx.strokeStyle = ASTEROID_COLORS[this.color] || '#fff';
    ctx.lineWidth   = 1.5;
    ctx.lineJoin    = 'round';
    if (this.color !== 'white') {
      ctx.shadowColor = ASTEROID_COLORS[this.color];
      ctx.shadowBlur  = 10;
    }
    ctx.beginPath();
    ctx.moveTo(this.verts[0][0], this.verts[0][1]);
    for (let i = 1; i < this.verts.length; i++)
      ctx.lineTo(this.verts[i][0], this.verts[i][1]);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
}

// ── Skins de la nave ─────────────────────────────────────────────────────────
const SKIN_KEY = 'asteroids.skin';
const SKINS = [
  {
    id: 'classic',
    name: 'CLÁSICA',
    body: '#fff',
    glow: null,
    lineWidth: 1.5,
    dash: [],
    flame: 'rgba(255, 130, 0, 0.85)',
    flameX: -8,
    path: [[20, 0], [-12, -9], [-7, 0], [-12, 9]],
  },
  {
    id: 'neon',
    name: 'NEÓN',
    body: '#7df9ff',
    glow: '#7df9ff',
    lineWidth: 1.8,
    dash: [],
    flame: 'rgba(125, 249, 255, 0.85)',
    flameX: -9,
    path: [[21, 0], [-5, -7], [-14, -12], [-9, 0], [-14, 12], [-5, 7]],
  },
  {
    id: 'hunter',
    name: 'CAZA',
    body: '#4dff88',
    glow: '#4dff88',
    lineWidth: 1.5,
    dash: [],
    flame: 'rgba(77, 255, 136, 0.85)',
    flameX: -8,
    path: [[20, 0], [2, -12], [-14, -10], [-8, 0], [-14, 10], [2, 12]],
  },
  {
    id: 'ghost',
    name: 'FANTASMA',
    body: 'rgba(199, 125, 255, 0.8)',
    glow: '#c77dff',
    lineWidth: 1.4,
    dash: [5, 5],
    flame: 'rgba(199, 125, 255, 0.7)',
    flameX: -8,
    path: [[20, 0], [-12, -9], [-7, 0], [-12, 9]],
  },
];

function loadSkin() {
  try {
    const id = localStorage.getItem(SKIN_KEY);
    const index = SKINS.findIndex(s => s.id === id);
    return index >= 0 ? index : 0;
  } catch {
    return 0;
  }
}

function saveSkin() {
  try {
    localStorage.setItem(SKIN_KEY, SKINS[skinIndex].id);
  } catch {
    // Almacenamiento no disponible (por ejemplo, en algunos navegadores con file://)
  }
}

function cycleSkin() {
  skinIndex = (skinIndex + 1) % SKINS.length;
  saveSkin();
  skinToast = 2;
}

let skinIndex = loadSkin();
let skinToast = 0;

function drawShipShape(skin, scale = 1, boosted = false) {
  const color = boosted ? POWERUP_COLOR : skin.body;
  const glow  = boosted ? POWERUP_COLOR : skin.glow;

  ctx.save();
  ctx.scale(scale, scale);
  ctx.strokeStyle = color;
  ctx.lineWidth   = skin.lineWidth / scale;
  ctx.lineJoin    = 'round';
  ctx.setLineDash(skin.dash);
  if (glow) {
    ctx.shadowColor = glow;
    ctx.shadowBlur  = 10;
  }
  ctx.beginPath();
  ctx.moveTo(skin.path[0][0], skin.path[0][1]);
  for (let i = 1; i < skin.path.length; i++)
    ctx.lineTo(skin.path[i][0], skin.path[i][1]);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

// ── OVNI (nave enemiga) ───────────────────────────────────────────────────────
class Ufo {
  constructor(fromLeft, y) {
    this.x = fromLeft ? 30 : W - 30;
    this.y = y;
    this.radius = UFO_RADIUS;
    this.vx = (fromLeft ? 1 : -1) * UFO_SPEED;
    this.vy = rand(-20, 20);
    this.ttl = UFO_LIFETIME;
    this.shootTimer = 0.8;
    this.dead = false;
  }

  update(dt) {
    this.x = wrap(this.x + this.vx * dt, W);
    this.y = wrap(this.y + this.vy * dt, H);
    this.ttl -= dt;
    this.shootTimer -= dt;
    if (this.ttl <= 0) this.dead = true;
  }

  tryShoot() {
    if (this.dead || this.shootTimer > 0) return [];
    this.shootTimer = UFO_SHOOT_INTERVAL;
    // Diferencia más corta en un campo toroidal
    let dx = ship.x - this.x;
    let dy = ship.y - this.y;
    if (dx >  W / 2) dx -= W;
    if (dx < -W / 2) dx += W;
    if (dy >  H / 2) dy -= H;
    if (dy < -H / 2) dy += H;
    const angle = Math.atan2(dy, dx) + rand(-0.15, 0.15);
    return [new Bullet(this.x, this.y, angle, { hostile: true })];
  }

  draw() {
    // Parpadea cuando está por irse
    if (this.ttl < 2 && Math.floor(this.ttl * 8) % 2 === 0) return;

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.strokeStyle = UFO_COLOR;
    ctx.lineWidth   = 1.6;
    ctx.lineJoin    = 'round';
    ctx.shadowColor = UFO_COLOR;
    ctx.shadowBlur  = 10;

    // Casco
    ctx.beginPath();
    ctx.moveTo(-18,  0);
    ctx.lineTo( -9, -7);
    ctx.lineTo(  9, -7);
    ctx.lineTo( 18,  0);
    ctx.lineTo(  9,  7);
    ctx.lineTo( -9,  7);
    ctx.closePath();
    ctx.stroke();

    // Cúpula
    ctx.beginPath();
    ctx.moveTo(-6, -7);
    ctx.quadraticCurveTo(0, -16, 6, -7);
    ctx.stroke();

    // Línea central
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.moveTo(-13, 0);
    ctx.lineTo( 13, 0);
    ctx.stroke();

    ctx.restore();
  }
}

// ── Ship ──────────────────────────────────────────────────────────────────────
class Ship {
  constructor() { this.reset(); }

  reset() {
    this.x      = W / 2;
    this.y      = H / 2;
    this.angle  = -Math.PI / 2;
    this.vx     = 0;
    this.vy     = 0;
    this.radius = 12;
    this.thrusting     = false;
    this.invincible    = 3;
    this.shootCooldown = 0;
    this.speedBoost    = 0;
    this.tripleShot    = 0;
    this.shield        = 0;
    this.dead          = false;
  }

  update(dt) {
    if (this.dead) return;
    if (this.invincible    > 0) this.invincible    -= dt;
    if (this.shootCooldown > 0) this.shootCooldown -= dt;
    if (this.speedBoost    > 0) this.speedBoost    -= dt;
    if (this.tripleShot    > 0) this.tripleShot    -= dt;
    if (this.shield        > 0) this.shield        -= dt;

    const ROT   = 3.5;   // rad/s
    const THRUST = 260;  // px/s²
    const DRAG   = 0.987;
    const boost  = this.speedBoost > 0 ? SPEED_BOOST : 1;

    if (keys['ArrowLeft'])  this.angle -= ROT * dt;
    if (keys['ArrowRight']) this.angle += ROT * dt;

    this.thrusting = !!keys['ArrowUp'];
    if (this.thrusting) {
      this.vx += Math.cos(this.angle) * THRUST * boost * dt;
      this.vy += Math.sin(this.angle) * THRUST * boost * dt;
    }

    this.vx *= DRAG;
    this.vy *= DRAG;
    this.x = wrap(this.x + this.vx * dt, W);
    this.y = wrap(this.y + this.vy * dt, H);
  }

  tryShoot() {
    if (this.shootCooldown > 0 || this.dead) return [];
    this.shootCooldown = 0.2;
    const NOSE = 21;

    // Triple disparo: 3 balas paralelas desplazadas lateralmente
    if (this.tripleShot > 0) {
      const perpX = Math.cos(this.angle + Math.PI / 2);
      const perpY = Math.sin(this.angle + Math.PI / 2);
      const noseX = this.x + Math.cos(this.angle) * NOSE;
      const noseY = this.y + Math.sin(this.angle) * NOSE;
      return [-TRIPLE_OFFSET, 0, TRIPLE_OFFSET].map(offset =>
        new Bullet(
          noseX + perpX * offset,
          noseY + perpY * offset,
          this.angle,
          { color: TRIPLE_COLOR },
        ),
      );
    }

    const ox = this.x + Math.cos(this.angle) * NOSE;
    const oy = this.y + Math.sin(this.angle) * NOSE;
    return [new Bullet(ox, oy, this.angle)];
  }

  drawShield() {
    if (this.shield <= 0) return;
    const pulse = 1 + Math.sin(this.shield * 10) * 0.04;
    const blink = this.shield < 1.5 && Math.floor(this.shield * 8) % 2 === 0;
    const alpha = blink ? 0.35 : 0.9;

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.strokeStyle = `rgba(77, 210, 255, ${alpha})`;
    ctx.fillStyle   = 'rgba(77, 210, 255, 0.08)';
    ctx.lineWidth   = 1.6;
    ctx.shadowColor = SHIELD_COLOR;
    ctx.shadowBlur  = 12;
    ctx.beginPath();
    ctx.arc(0, 0, SHIELD_RADIUS * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  draw() {
    if (this.dead) return;
    this.drawShield();
    // Parpadeo durante invencibilidad de reaparición
    if (this.invincible > 0 && Math.floor(this.invincible * 8) % 2 === 0) return;

    const skin    = SKINS[skinIndex];
    const boosted = this.speedBoost > 0;

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);

    drawShipShape(skin, 1, boosted);

    // Llama del propulsor
    if (this.thrusting && Math.random() > 0.35) {
      const len = boosted ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(skin.flameX, -4);
      ctx.lineTo(skin.flameX - rand(6, 14) * len, 0);
      ctx.lineTo(skin.flameX,  4);
      ctx.strokeStyle = boosted ? 'rgba(255, 225, 77, 0.9)' : skin.flame;
      ctx.lineWidth   = 1.5;
      ctx.lineJoin    = 'round';
      ctx.stroke();
    }

    ctx.restore();
  }
}

// ── Partículas (explosión) ────────────────────────────────────────────────────
class Particle {
  constructor(x, y) {
    this.x  = x;
    this.y  = y;
    const angle = rand(0, Math.PI * 2);
    const speed = rand(30, 130);
    this.vx   = Math.cos(angle) * speed;
    this.vy   = Math.sin(angle) * speed;
    this.life = rand(0.4, 1.1);
    this.ttl  = this.life;
    this.dead = false;
  }

  update(dt) {
    this.x  += this.vx * dt;
    this.y  += this.vy * dt;
    this.ttl -= dt;
    if (this.ttl <= 0) this.dead = true;
  }

  draw() {
    const alpha = this.ttl / this.life;
    ctx.strokeStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(this.x, this.y);
    ctx.lineTo(this.x - this.vx * 0.05, this.y - this.vy * 0.05);
    ctx.stroke();
  }
}

// ── Power-up ──────────────────────────────────────────────────────────────────
class PowerUp {
  constructor(x, y, type = 'speed') {
    this.x      = x;
    this.y      = y;
    this.type   = type;   // 'speed' | 'triple' | 'shield'
    this.radius = POWERUP_RADIUS;
    this.rot    = rand(0, Math.PI * 2);
    this.ttl    = POWERUP_LIFETIME;
    this.dead   = false;
  }

  get color() {
    return POWERUP_COLORS[this.type] || POWERUP_COLOR;
  }

  update(dt) {
    this.rot += dt * 2;
    this.ttl -= dt;
    if (this.ttl <= 0) this.dead = true;
  }

  draw() {
    // Parpadea cuando está por desaparecer
    if (this.ttl < 3 && Math.floor(this.ttl * 8) % 2 === 0) return;

    const color = this.color;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rot);
    ctx.strokeStyle = color;
    ctx.lineWidth   = 1.6;
    ctx.lineJoin    = 'round';
    ctx.shadowColor = color;
    ctx.shadowBlur  = 10;

    // Rombo exterior
    ctx.beginPath();
    ctx.moveTo( 0, -this.radius);
    ctx.lineTo( this.radius, 0);
    ctx.lineTo( 0,  this.radius);
    ctx.lineTo(-this.radius, 0);
    ctx.closePath();
    ctx.stroke();

    ctx.shadowBlur = 0;
    const s = this.radius / 14;
    if (this.type === 'triple') {
      // Tres barras paralelas: símbolo del triple disparo
      ctx.strokeStyle = color;
      ctx.lineWidth   = 2;
      ctx.lineCap     = 'round';
      for (const ox of [-5, 0, 5]) {
        ctx.beginPath();
        ctx.moveTo(ox * s, -7 * s);
        ctx.lineTo(ox * s,  7 * s);
        ctx.stroke();
      }
      ctx.lineCap = 'butt';
    } else if (this.type === 'shield') {
      // Anillo interior
      ctx.beginPath();
      ctx.arc(0, 0, 6.5 * s, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Rayo interior
      ctx.beginPath();
      ctx.moveTo( 2 * s, -9 * s);
      ctx.lineTo(-5 * s,  1 * s);
      ctx.lineTo( 0,      1 * s);
      ctx.lineTo(-2 * s,  9 * s);
      ctx.lineTo( 5 * s, -1 * s);
      ctx.lineTo( 0,     -1 * s);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    }

    ctx.restore();
  }
}

// ── Estado del juego ──────────────────────────────────────────────────────────
let ship, bullets, enemyBullets, asteroids, particles, powerUps, ufos;
let score, lives, level;
let state;      // 'playing' | 'dead' | 'gameover'
let deadTimer;
let orangeTimer;
let ufoTimer;

function spawnAsteroids(count) {
  const SAFE_DIST = 130;
  for (let i = 0; i < count; i++) {
    let x, y;
    do {
      x = rand(0, W);
      y = rand(0, H);
    } while (Math.hypot(x - W / 2, y - H / 2) < SAFE_DIST);
    asteroids.push(new Asteroid(x, y, 3));
  }
}

function spawnOrange() {
  let x, y;
  do {
    x = rand(0, W);
    y = rand(0, H);
  } while (Math.hypot(x - ship.x, y - ship.y) < 200);
  asteroids.push(new Asteroid(x, y, 3, 'orange'));
}

function spawnUfo() {
  let fromLeft, x, y, attempts = 0;
  do {
    fromLeft = Math.random() < 0.5;
    x = fromLeft ? 30 : W - 30;
    y = rand(60, H - 60);
    attempts++;
  } while (torusDist({ x, y }, ship) < 180 && attempts < 20);
  ufos.push(new Ufo(fromLeft, y));
}

function initGame() {
  ship          = new Ship();
  bullets       = [];
  enemyBullets  = [];
  asteroids     = [];
  particles     = [];
  powerUps      = [];
  ufos          = [];
  score  = 0;
  lives  = 3;
  level  = 1;
  state  = 'playing';
  orangeTimer = rand(ORANGE_SPAWN_MIN, ORANGE_SPAWN_MAX);
  ufoTimer    = rand(UFO_SPAWN_MIN, UFO_SPAWN_MAX);
  spawnAsteroids(4);
}

function nextLevel() {
  level++;
  bullets      = [];
  enemyBullets = [];
  particles    = [];
  powerUps     = [];
  ufos         = [];
  orangeTimer  = rand(ORANGE_SPAWN_MIN, ORANGE_SPAWN_MAX);
  ufoTimer     = rand(UFO_SPAWN_MIN, UFO_SPAWN_MAX);
  ship.reset();
  spawnAsteroids(3 + level);
}

function explode(x, y, count = 8) {
  for (let i = 0; i < count; i++) particles.push(new Particle(x, y));
}

function killShip() {
  explode(ship.x, ship.y, 14);
  ship.dead = true;
  lives--;
  if (lives <= 0) {
    state = 'gameover';
  } else {
    state     = 'dead';
    deadTimer = 2;
  }
}

// ── Update ────────────────────────────────────────────────────────────────────
function update(dt) {
  if (pressed('KeyS')) cycleSkin();
  if (skinToast > 0) skinToast -= dt;

  if (state === 'gameover') {
    if (pressed('Space')) initGame();
    particles.forEach(p => p.update(dt));
    particles = particles.filter(p => !p.dead);
    return;
  }

  if (state === 'dead') {
    deadTimer -= dt;
    particles.forEach(p => p.update(dt));
    particles = particles.filter(p => !p.dead);
    asteroids.forEach(a => a.update(dt));
    asteroids = asteroids.filter(a => !a.dead);
    powerUps.forEach(p => p.update(dt));
    powerUps = powerUps.filter(p => !p.dead);
    ufos.forEach(u => u.update(dt));
    ufos = ufos.filter(u => !u.dead);
    enemyBullets.forEach(b => b.update(dt));
    enemyBullets = enemyBullets.filter(b => !b.dead);
    if (deadTimer <= 0) { state = 'playing'; ship.reset(); }
    return;
  }

  // Disparar
  if (pressed('Space')) {
    bullets.push(...ship.tryShoot());
  }

  ship.update(dt);
  bullets.forEach(b => b.update(dt));
  asteroids.forEach(a => a.update(dt));
  particles.forEach(p => p.update(dt));
  powerUps.forEach(p => p.update(dt));
  ufos.forEach(u => u.update(dt));
  enemyBullets.forEach(b => b.update(dt));

  // Aparición aleatoria del asteroide naranja
  orangeTimer -= dt;
  if (orangeTimer <= 0) {
    const hasOrange = asteroids.some(a => a.color === 'orange');
    if (!hasOrange && asteroids.length > 0) {
      spawnOrange();
      orangeTimer = rand(ORANGE_SPAWN_MIN, ORANGE_SPAWN_MAX);
    } else {
      orangeTimer = 1;
    }
  }

  // Aparición del OVNI y sus disparos
  ufoTimer -= dt;
  if (ufoTimer <= 0) {
    if (ufos.length === 0 && asteroids.length > 0) {
      spawnUfo();
      ufoTimer = rand(UFO_SPAWN_MIN, UFO_SPAWN_MAX);
    } else {
      ufoTimer = 1;
    }
  }
  for (const u of ufos) enemyBullets.push(...u.tryShoot());

  bullets      = bullets.filter(b => !b.dead);
  enemyBullets = enemyBullets.filter(b => !b.dead);
  ufos         = ufos.filter(u => !u.dead);
  particles    = particles.filter(p => !p.dead);

  // Nave vs power-up
  for (const p of powerUps) {
    if (!p.dead && dist(ship, p) < ship.radius + p.radius) {
      p.dead = true;
      if (p.type === 'triple')      ship.tripleShot = POWERUP_DURATION;
      else if (p.type === 'shield') ship.shield = SHIELD_DURATION;
      else                          ship.speedBoost = POWERUP_DURATION;
      explode(p.x, p.y, 6);
    }
  }
  powerUps = powerUps.filter(p => !p.dead);

  // Bala vs asteroide
  const newAsteroids = [];
  for (const b of bullets) {
    for (const a of asteroids) {
      if (!a.dead && !b.dead && dist(b, a) < a.radius) {
        b.dead = true;
        a.dead = true;
        score += POINTS[a.size];
        explode(a.x, a.y, a.size * 5);
        if (Math.random() < POWERUP_DROP_CHANCE)
          powerUps.push(new PowerUp(a.x, a.y, POWERUP_TYPES[randInt(0, POWERUP_TYPES.length - 1)]));
        newAsteroids.push(...a.split());
      }
    }
  }
  asteroids = asteroids.filter(a => !a.dead).concat(newAsteroids);
  bullets   = bullets.filter(b => !b.dead);

  // Bala vs OVNI
  for (const b of bullets) {
    for (const u of ufos) {
      if (!u.dead && !b.dead && dist(b, u) < u.radius) {
        b.dead = true;
        u.dead = true;
        score += UFO_POINTS;
        explode(u.x, u.y, 12);
      }
    }
  }
  ufos    = ufos.filter(u => !u.dead);
  bullets = bullets.filter(b => !b.dead);

  // Bala enemiga vs escudo / nave
  for (const b of enemyBullets) {
    if (b.dead || ship.dead) continue;
    if (ship.shield > 0 && dist(ship, b) < SHIELD_RADIUS + b.radius) {
      b.dead = true;
      explode(b.x, b.y, 4);
    } else if (ship.invincible <= 0 && dist(ship, b) < ship.radius + b.radius) {
      b.dead = true;
      killShip();
      break;
    }
  }
  enemyBullets = enemyBullets.filter(b => !b.dead);

  // Nave vs OVNI
  if (!ship.dead && ship.invincible <= 0) {
    for (const u of ufos) {
      if (dist(ship, u) < ship.radius + u.radius) {
        killShip();
        break;
      }
    }
  }

  // Nave vs asteroide
  if (!ship.dead && ship.invincible <= 0) {
    for (const a of asteroids) {
      if (dist(ship, a) < ship.radius + a.radius * 0.82) {
        killShip();
        break;
      }
    }
  }

  // Nivel completado
  if (asteroids.length === 0 && !ship.dead) nextLevel();
}

// ── Draw ──────────────────────────────────────────────────────────────────────
function drawLifeIcon(x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-Math.PI / 2);
  drawShipShape(SKINS[skinIndex], 0.45);
  ctx.restore();
}

function drawHUD() {
  ctx.fillStyle = '#fff';
  ctx.font = '15px monospace';

  ctx.textAlign = 'left';
  ctx.fillText(`SCORE  ${score}`, 14, 26);

  if (ship && !ship.dead) {
    let y = 48;
    if (ship.speedBoost > 0) {
      ctx.fillStyle = POWERUP_COLOR;
      ctx.fillText(`VELOCIDAD ${ship.speedBoost.toFixed(1)}s`, 14, y);
      y += 22;
    }
    if (ship.tripleShot > 0) {
      ctx.fillStyle = TRIPLE_COLOR;
      ctx.fillText(`TRIPLE ${ship.tripleShot.toFixed(1)}s`, 14, y);
      y += 22;
    }
    if (ship.shield > 0) {
      ctx.fillStyle = SHIELD_COLOR;
      ctx.fillText(`ESCUDO ${ship.shield.toFixed(1)}s`, 14, y);
    }
    ctx.fillStyle = '#fff';
  }

  ctx.textAlign = 'center';
  ctx.fillText(`NIVEL ${level}`, W / 2, 26);

  for (let i = 0; i < lives; i++)
    drawLifeIcon(W - 16 - i * 22, 18);

  // Aviso al cambiar de skin y pista de control
  ctx.textAlign = 'left';
  if (skinToast > 0) {
    ctx.fillStyle = SKINS[skinIndex].glow || SKINS[skinIndex].body;
    ctx.fillText(`NAVE: ${SKINS[skinIndex].name}`, 14, H - 38);
  }

  ctx.font      = '12px monospace';
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillText('S: CAMBIAR NAVE', 14, H - 16);
}

function drawOverlay(title, sub, hint) {
  ctx.textAlign   = 'center';
  ctx.fillStyle   = '#fff';
  ctx.font        = 'bold 46px monospace';
  ctx.fillText(title, W / 2, H / 2 - 18);
  ctx.font        = '18px monospace';
  ctx.fillStyle   = 'rgba(255,255,255,0.65)';
  ctx.fillText(sub, W / 2, H / 2 + 22);
  if (hint) {
    ctx.font      = '15px monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillText(hint, W / 2, H / 2 + 52);
  }
}

function draw() {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);

  particles.forEach(p => p.draw());
  asteroids.forEach(a => a.draw());
  powerUps.forEach(p => p.draw());
  ufos.forEach(u => u.draw());
  bullets.forEach(b => b.draw());
  enemyBullets.forEach(b => b.draw());
  ship.draw();

  drawHUD();

  if (state === 'gameover')
    drawOverlay('GAME OVER', `PUNTAJE: ${score}   —   ESPACIO PARA REINICIAR`, 'S: CAMBIAR NAVE');
}

// ── Loop principal ────────────────────────────────────────────────────────────
let lastTime = null;

function loop(ts) {
  const dt = lastTime === null ? 0 : Math.min((ts - lastTime) / 1000, 0.05);
  lastTime = ts;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

initGame();
requestAnimationFrame(loop);
