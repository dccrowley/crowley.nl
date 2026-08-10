// Hero enhancements: CSS3D card carousel + WebGL parallax background.
// Progressive enhancement only — without module support, WebGL, or with
// reduced motion, the hero falls back to the static card grid and CSS shapes.

import * as THREE from 'three';
import { CSS3DRenderer, CSS3DObject } from 'three/addons/renderers/CSS3DRenderer.js';

const hero = document.querySelector('.hero');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (hero && !reduceMotion) {
    let heroVisible = true;
    const visibilityWatchers = [];
    if ('IntersectionObserver' in window) {
        new IntersectionObserver((entries) => {
            heroVisible = entries[0].isIntersecting;
            visibilityWatchers.forEach((fn) => fn(heroVisible));
        }, { threshold: 0 }).observe(hero);
    }

    initParallax();
    initCarousel();

    // ------------------------------------------------------------------
    // Parallax background: three soft colour fields at different depths,
    // responding to pointer and scroll. Deliberately not a grid.
    // ------------------------------------------------------------------
    function initParallax() {
        const canvas = document.getElementById('heroCanvas');
        if (!canvas || !window.WebGLRenderingContext) return;

        let renderer;
        try {
            renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
        } catch (e) {
            return; // CSS shapes remain as fallback
        }
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
        camera.position.z = 10;

        // Soft radial glow texture, tinted per layer
        const glowCanvas = document.createElement('canvas');
        glowCanvas.width = glowCanvas.height = 256;
        const ctx = glowCanvas.getContext('2d');
        const grad = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
        grad.addColorStop(0, 'rgba(255,255,255,1)');
        grad.addColorStop(0.55, 'rgba(255,255,255,0.35)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 256, 256);
        const glowTex = new THREE.CanvasTexture(glowCanvas);

        // x/y in world units, z = depth (more negative = farther = slower)
        const LAYERS = [
            { color: 0xcc5500, x: 7.5, y: 3.4, z: -6, scale: 13, opacity: 0.26 },
            { color: 0xf08866, x: -7.5, y: -3.6, z: -3, scale: 11, opacity: 0.22 },
            { color: 0xe06633, x: 2.0, y: -4.2, z: -9, scale: 9, opacity: 0.14 },
            { color: 0xffd93d, x: -3.5, y: 4.6, z: -12, scale: 10, opacity: 0.10 }
        ];
        const sprites = LAYERS.map((l) => {
            const mat = new THREE.SpriteMaterial({
                map: glowTex,
                color: l.color,
                transparent: true,
                opacity: l.opacity,
                depthWrite: false
            });
            const s = new THREE.Sprite(mat);
            s.position.set(l.x, l.y, l.z);
            s.scale.setScalar(l.scale);
            s.userData = l;
            scene.add(s);
            return s;
        });

        const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
        window.addEventListener('pointermove', (e) => {
            pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
            pointer.ty = -((e.clientY / window.innerHeight) * 2 - 1);
        }, { passive: true });

        let scrollFactor = 0;
        window.addEventListener('scroll', () => {
            scrollFactor = Math.min(1.5, window.scrollY / Math.max(1, hero.offsetHeight));
        }, { passive: true });

        function resize() {
            const w = hero.clientWidth, h = hero.clientHeight;
            renderer.setSize(w, h, false);
            camera.aspect = w / Math.max(1, h);
            camera.updateProjectionMatrix();
        }
        if ('ResizeObserver' in window) {
            new ResizeObserver(resize).observe(hero);
        } else {
            window.addEventListener('resize', resize, { passive: true });
        }
        resize();

        const clock = new THREE.Clock();
        let raf = null;
        function tick() {
            raf = null;
            const t = clock.getElapsedTime();
            pointer.x += (pointer.tx - pointer.x) * 0.04;
            pointer.y += (pointer.ty - pointer.y) * 0.04;
            sprites.forEach((s, i) => {
                const l = s.userData;
                const depth = 1 / (1 + Math.abs(l.z) / 4); // nearer moves more
                const driftX = Math.sin(t * 0.05 + i * 2.1) * 0.35;
                const driftY = Math.cos(t * 0.04 + i * 1.4) * 0.3;
                s.position.x = l.x + driftX + pointer.x * depth * 1.1;
                s.position.y = l.y + driftY + pointer.y * depth * 0.7 + scrollFactor * depth * 2.4;
            });
            renderer.render(scene, camera);
            if (heroVisible && !document.hidden) raf = requestAnimationFrame(tick);
        }
        function wake() {
            if (!raf && heroVisible && !document.hidden) raf = requestAnimationFrame(tick);
        }
        visibilityWatchers.push(wake);
        document.addEventListener('visibilitychange', wake);

        hero.classList.add('hero--webgl');
        wake();
    }

    // ------------------------------------------------------------------
    // Card carousel: three vertical cards on a circle, dragged/swiped
    // around the vertical axis. Real DOM cards via CSS3DRenderer, so the
    // typography stays crisp and the links stay links.
    // ------------------------------------------------------------------
    function initCarousel() {
        const stage = document.getElementById('heroStage');
        const cardsWrap = document.getElementById('heroCards');
        if (!stage || !cardsWrap) return;
        const cards = Array.from(cardsWrap.querySelectorAll('.hero-card'));
        if (cards.length < 2) return;

        const view = document.createElement('div');
        view.className = 'hero-stage-view';

        try {
            const renderer = new CSS3DRenderer();
            renderer.domElement.style.position = 'absolute';
            renderer.domElement.style.inset = '0';
            view.appendChild(renderer.domElement);
            stage.prepend(view);
            hero.classList.add('hero--carousel');

            const scene = new THREE.Scene();
            const camera = new THREE.PerspectiveCamera(36, 1, 1, 6000);
            const group = new THREE.Group();
            scene.add(group);

            const N = cards.length;
            const step = (Math.PI * 2) / N;
            const objects = cards.map((el, i) => {
                const obj = new CSS3DObject(el);
                obj.userData.angle = i * step;
                group.add(obj);
                return obj;
            });

            let radius = 300;
            function layout() {
                const w = view.clientWidth || 460;
                const h = view.clientHeight || 460;
                renderer.setSize(w, h);
                camera.aspect = w / h;
                const small = w < 480;
                radius = small ? 190 : 260;
                camera.position.set(0, 0, small ? 900 : 1080);
                camera.updateProjectionMatrix();
                needsRender = true;
            }

            // TILT < 1 keeps side cards angled toward the viewer instead of
            // showing their backs: 0 would be pure billboarding, 1 a rigid
            // outward-facing cylinder.
            const TILT = 0.35;
            function placeCards(r) {
                objects.forEach((o) => {
                    const phi = Math.atan2(
                        Math.sin(o.userData.angle + r),
                        Math.cos(o.userData.angle + r)
                    );
                    o.position.set(Math.sin(phi) * radius, 0, Math.cos(phi) * radius);
                    o.rotation.y = phi * TILT;
                    const facing = Math.cos(phi);
                    o.element.style.opacity = (0.3 + 0.7 * Math.max(0, facing)).toFixed(3);
                });
            }

            // Rotation state: card i is frontal when rot === -i * step (mod 2 PI).
            let rot = -0.5;      // settle-in from a slight offset
            let target = 0;
            let needsRender = true;
            let lastTime = performance.now();

            const dots = [];
            const dotsWrap = document.getElementById('stageDots');
            cards.forEach((el, i) => {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'stage-dot';
                const title = el.querySelector('.hero-card-title');
                b.setAttribute('aria-label', 'Show card ' + (i + 1) + (title ? ': ' + title.textContent : ''));
                b.addEventListener('click', () => goTo(i));
                dotsWrap.appendChild(b);
                dots.push(b);
            });

            const shortest = (a) => Math.atan2(Math.sin(a), Math.cos(a));
            const frontIndex = (r) => ((Math.round(-r / step) % N) + N) % N;

            function goTo(i) {
                target = rot + shortest(-i * step - rot);
                needsRender = true;
            }
            document.getElementById('stagePrev').addEventListener('click', () => {
                target = Math.round((target + step) / step) * step;
                needsRender = true;
            });
            document.getElementById('stageNext').addEventListener('click', () => {
                target = Math.round((target - step) / step) * step;
                needsRender = true;
            });
            stage.addEventListener('keydown', (e) => {
                if (e.key === 'ArrowLeft') { document.getElementById('stagePrev').click(); }
                if (e.key === 'ArrowRight') { document.getElementById('stageNext').click(); }
            });
            // Bring a card to the front when its link receives focus
            cards.forEach((el, i) => {
                el.addEventListener('focusin', () => goTo(i));
            });

            // Drag / swipe
            let dragging = false, moved = false, startX = 0, startRot = 0;
            let lastX = 0, lastT = 0, vel = 0;
            const DRAG_K = Math.PI / 520; // radians per pixel

            stage.addEventListener('pointerdown', (e) => {
                if (e.target.closest('.stage-btn, .stage-dot')) return;
                dragging = true;
                moved = false;
                startX = lastX = e.clientX;
                startRot = rot;
                lastT = performance.now();
                vel = 0;
            });
            stage.addEventListener('pointermove', (e) => {
                if (!dragging) return;
                const dx = e.clientX - startX;
                if (!moved && Math.abs(dx) > 6) {
                    moved = true;
                    stage.classList.add('is-dragging');
                    // Capture only once an actual drag starts, so plain
                    // clicks still reach the card links
                    try { stage.setPointerCapture(e.pointerId); } catch (err) { /* released */ }
                }
                const now = performance.now();
                const dt = Math.max(1, now - lastT);
                vel = ((e.clientX - lastX) * DRAG_K) / dt * 1000;
                lastX = e.clientX;
                lastT = now;
                rot = startRot + dx * DRAG_K;
                target = rot;
                needsRender = true;
            });
            function endDrag() {
                if (!dragging) return;
                dragging = false;
                stage.classList.remove('is-dragging');
                const flung = rot + vel * 0.12;
                target = Math.round(flung / step) * step;
                needsRender = true;
            }
            stage.addEventListener('pointerup', endDrag);
            stage.addEventListener('pointercancel', endDrag);
            // Swallow the click that follows a drag so links don't fire,
            // and turn clicks on side cards into "bring to front" instead
            // of instant navigation
            stage.addEventListener('click', (e) => {
                if (moved) {
                    e.preventDefault();
                    e.stopPropagation();
                    moved = false;
                    return;
                }
                const card = e.target.closest('.hero-card');
                if (card) {
                    const i = cards.indexOf(card);
                    if (i !== -1 && i !== frontIndex(target)) {
                        e.preventDefault();
                        e.stopPropagation();
                        goTo(i);
                    }
                }
            }, true);

            function render(now) {
                const dt = Math.min(0.05, (now - lastTime) / 1000);
                lastTime = now;
                if (!dragging) {
                    const d = target - rot;
                    if (Math.abs(d) > 0.0004) {
                        rot += d * Math.min(1, dt * 6);
                        needsRender = true;
                    } else if (rot !== target) {
                        rot = target;
                        needsRender = true;
                    }
                }
                if (needsRender) {
                    placeCards(rot);
                    const idx = frontIndex(dragging ? rot : target);
                    dots.forEach((b, i) => b.classList.toggle('active', i === idx));
                    renderer.render(scene, camera);
                    needsRender = false;
                }
                if (heroVisible && !document.hidden) {
                    raf = requestAnimationFrame(render);
                } else {
                    raf = null;
                }
            }
            let raf = null;
            function wake() {
                needsRender = true;
                if (!raf && heroVisible && !document.hidden) {
                    lastTime = performance.now();
                    raf = requestAnimationFrame(render);
                }
            }
            visibilityWatchers.push(wake);
            document.addEventListener('visibilitychange', wake);

            if ('ResizeObserver' in window) {
                new ResizeObserver(() => layout()).observe(view);
            } else {
                window.addEventListener('resize', layout, { passive: true });
            }
            layout();
            wake();
        } catch (e) {
            // Restore the static layout if anything went wrong mid-setup
            cards.forEach((el) => {
                el.removeAttribute('style');
                cardsWrap.appendChild(el);
            });
            view.remove();
            hero.classList.remove('hero--carousel');
        }
    }
}
