/**
 * particles.js
 * ─────────────────────────────────────────────────────────────────────
 * Lightweight floating-particle canvas for KinetixAI.
 * Renders glowing dots that drift, connect via faint lines when nearby,
 * and respond to mouse proximity with a subtle repulsion force.
 */
(function () {
  const canvas = document.getElementById('particle-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  // ── Config ──────────────────────────────────────────────────────────
  const CFG = {
    count:        72,
    maxRadius:    2.2,
    minRadius:    0.6,
    speed:        0.28,
    connectDist:  140,
    mouseRadius:  120,
    mouseStrength: 0.035,
    colors: [
      'rgba(139,92,246,',   // violet
      'rgba(59,130,246,',   // blue
      'rgba(6,182,212,',    // cyan
      'rgba(236,72,153,',   // pink
      'rgba(255,255,255,',  // white
    ],
    lineColor: 'rgba(139,92,246,',
  };

  // ── State ────────────────────────────────────────────────────────────
  let W = 0, H = 0;
  let particles = [];
  let mouse = { x: -9999, y: -9999 };
  let raf;

  // ── Particle factory ─────────────────────────────────────────────────
  function createParticle(forced = false) {
    const color = CFG.colors[Math.floor(Math.random() * CFG.colors.length)];
    return {
      x:      forced ? Math.random() * W : Math.random() * W,
      y:      forced ? Math.random() * H : Math.random() * H,
      r:      CFG.minRadius + Math.random() * (CFG.maxRadius - CFG.minRadius),
      vx:     (Math.random() - 0.5) * CFG.speed * 2,
      vy:     (Math.random() - 0.5) * CFG.speed * 2,
      alpha:  0.15 + Math.random() * 0.65,
      color,
      phase:  Math.random() * Math.PI * 2,
      phaseSpeed: 0.004 + Math.random() * 0.008,
    };
  }

  function init() {
    particles = Array.from({ length: CFG.count }, () => createParticle(true));
  }

  // ── Resize ───────────────────────────────────────────────────────────
  function resize() {
    W = canvas.width  = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }

  // ── Draw ─────────────────────────────────────────────────────────────
  function draw() {
    ctx.clearRect(0, 0, W, H);

    // Update & draw particles
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];

      // mouse repulsion
      const dx = p.x - mouse.x;
      const dy = p.y - mouse.y;
      const dist = Math.hypot(dx, dy);
      if (dist < CFG.mouseRadius) {
        const force = (CFG.mouseRadius - dist) / CFG.mouseRadius;
        p.vx += (dx / dist) * force * CFG.mouseStrength * 3;
        p.vy += (dy / dist) * force * CFG.mouseStrength * 3;
      }

      // dampen velocity
      p.vx *= 0.995;
      p.vy *= 0.995;

      // clamp speed
      const spd = Math.hypot(p.vx, p.vy);
      if (spd > CFG.speed * 3) {
        p.vx = (p.vx / spd) * CFG.speed * 3;
        p.vy = (p.vy / spd) * CFG.speed * 3;
      }

      p.x += p.vx;
      p.y += p.vy;
      p.phase += p.phaseSpeed;

      // wrap around edges
      if (p.x < -10) p.x = W + 10;
      if (p.x > W + 10) p.x = -10;
      if (p.y < -10) p.y = H + 10;
      if (p.y > H + 10) p.y = -10;

      // pulsing alpha
      const a = p.alpha * (0.7 + 0.3 * Math.sin(p.phase));

      // glow
      const grd = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4);
      grd.addColorStop(0, p.color + a + ')');
      grd.addColorStop(1, p.color + '0)');

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * 4, 0, Math.PI * 2);
      ctx.fillStyle = grd;
      ctx.fill();

      // dot
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = p.color + a + ')';
      ctx.fill();

      // connection lines
      for (let j = i + 1; j < particles.length; j++) {
        const q   = particles[j];
        const ddx = p.x - q.x;
        const ddy = p.y - q.y;
        const d   = Math.hypot(ddx, ddy);
        if (d < CFG.connectDist) {
          const lineAlpha = (1 - d / CFG.connectDist) * 0.18;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
          ctx.strokeStyle = CFG.lineColor + lineAlpha + ')';
          ctx.lineWidth = 0.6;
          ctx.stroke();
        }
      }
    }

    raf = requestAnimationFrame(draw);
  }

  // ── Mouse tracking ───────────────────────────────────────────────────
  window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  });
  window.addEventListener('mouseleave', () => {
    mouse.x = -9999;
    mouse.y = -9999;
  });

  // ── Touch support ────────────────────────────────────────────────────
  window.addEventListener('touchmove', e => {
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
  }, { passive: true });

  // ── Boot ─────────────────────────────────────────────────────────────
  window.addEventListener('resize', () => {
    resize();
    init();
  });

  resize();
  init();
  draw();
})();
