// ============================================
// 英文單字魔法師 - Three.js 3D 魔法特效圖層
// ============================================
(function (global) {
    'use strict';

    const PALETTES = Object.freeze({
        fire:  { primary: 0xff5a2a, secondary: 0xffc14d, css: '#ff7038' },
        water: { primary: 0x38a8ff, secondary: 0xa6ecff, css: '#52b8ff' },
        grass: { primary: 0x45e675, secondary: 0xc2ff9e, css: '#5be27a' },
        wood:  { primary: 0x45e675, secondary: 0xc2ff9e, css: '#5be27a' },
        dark:  { primary: 0x9b52ff, secondary: 0xe3a8ff, css: '#b175ff' },
        light: { primary: 0xffe066, secondary: 0xffffff, css: '#fff099' }
    });

    class ThreeVFXManager {
        constructor() {
            this.renderer = null;
            this.scene = null;
            this.camera = null;
            this.canvas = null;
            this.glowTexture = null;
            this._effects = [];
            this._ambient = null;
            this._rafId = null;
            this._lastTime = 0;
            this._disabled = false;
            this._resizeHandler = null;
        }

        isSupported() {
            if (this._disabled) return false;
            if (typeof THREE === 'undefined') return false;
            if (typeof MATCH3_SAFE_RENDERER !== 'undefined' && MATCH3_SAFE_RENDERER) return false;
            return true;
        }

        _ensureInit() {
            if (this.renderer) return true;
            if (!this.isSupported()) return false;

            try {
                const w = window.innerWidth || 1280;
                const h = window.innerHeight || 720;
                const renderer = new THREE.WebGLRenderer({
                    alpha: true,
                    antialias: true,
                    powerPreference: 'high-performance'
                });
                renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
                renderer.setSize(w, h);
                renderer.setClearColor(0x000000, 0);

                const canvas = renderer.domElement;
                canvas.id = 'three-vfx-canvas';
                canvas.style.cssText = [
                    'position: fixed',
                    'inset: 0',
                    'width: 100%',
                    'height: 100%',
                    'pointer-events: none',
                    'z-index: 60'
                ].join('; ');
                document.body.appendChild(canvas);

                const scene = new THREE.Scene();
                const camera = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, -1000, 1000);
                camera.position.z = 500;

                this.renderer = renderer;
                this.scene = scene;
                this.camera = camera;
                this.canvas = canvas;
                this.glowTexture = this._createGlowTexture();

                this._resizeHandler = () => this._onResize();
                window.addEventListener('resize', this._resizeHandler);
                return true;
            } catch (_err) {
                this._disabled = true;
                return false;
            }
        }

        _createGlowTexture() {
            const size = 128;
            const c = document.createElement('canvas');
            c.width = size;
            c.height = size;
            const ctx = c.getContext('2d');
            const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
            g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
            g.addColorStop(0.25, 'rgba(255, 255, 255, 0.85)');
            g.addColorStop(0.55, 'rgba(255, 255, 255, 0.28)');
            g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, size, size);
            const tex = new THREE.CanvasTexture(c);
            tex.needsUpdate = true;
            return tex;
        }

        _onResize() {
            if (!this.renderer || !this.camera) return;
            const w = window.innerWidth || 1280;
            const h = window.innerHeight || 720;
            this.renderer.setSize(w, h);
            this.camera.left = -w / 2;
            this.camera.right = w / 2;
            this.camera.top = h / 2;
            this.camera.bottom = -h / 2;
            this.camera.updateProjectionMatrix();
        }

        _phaserToWorld(phaserScene, gameX, gameY) {
            const w = window.innerWidth || 1280;
            const h = window.innerHeight || 720;
            const gameCanvas = document.querySelector('#game-container canvas');
            if (!gameCanvas || !phaserScene?.scale) {
                return { x: 0, y: 0, scale: 1 };
            }
            const rect = gameCanvas.getBoundingClientRect();
            const scale = Math.min(rect.width / phaserScene.scale.width, rect.height / phaserScene.scale.height);
            const drawW = phaserScene.scale.width * scale;
            const drawH = phaserScene.scale.height * scale;
            const offsetX = rect.left + (rect.width - drawW) / 2;
            const offsetY = rect.top + (rect.height - drawH) / 2;
            const pxX = offsetX + gameX * scale;
            const pxY = offsetY + gameY * scale;
            return {
                x: pxX - w / 2,
                y: h / 2 - pxY,
                scale: Math.max(0.25, scale)
            };
        }

        _startLoop() {
            if (this._rafId !== null) return;
            this._lastTime = performance.now();
            const tick = (now) => {
                const dt = Math.min(0.05, Math.max(0.001, (now - this._lastTime) / 1000));
                this._lastTime = now;

                for (let i = this._effects.length - 1; i >= 0; i--) {
                    const fx = this._effects[i];
                    fx.elapsed += dt;
                    const alive = fx.update(dt, fx.elapsed);
                    if (!alive) {
                        fx.dispose();
                        this._effects.splice(i, 1);
                    }
                }

                if (this._ambient) {
                    this._ambient.update(dt);
                }

                this.renderer.render(this.scene, this.camera);

                if (this._effects.length > 0 || this._ambient) {
                    this._rafId = requestAnimationFrame(tick);
                } else {
                    this._rafId = null;
                    this.renderer.clear();
                }
            };
            this._rafId = requestAnimationFrame(tick);
        }

        _makeGlowSprite(color, size) {
            const mat = new THREE.SpriteMaterial({
                map: this.glowTexture,
                color,
                transparent: true,
                opacity: 1,
                blending: THREE.AdditiveBlending,
                depthWrite: false
            });
            const sprite = new THREE.Sprite(mat);
            sprite.scale.set(size, size, 1);
            return sprite;
        }

        _disposeGroup(group) {
            this.scene.remove(group);
            group.traverse((obj) => {
                if (obj.geometry) obj.geometry.dispose();
                if (obj.material) obj.material.dispose();
            });
        }

        playSpellCharge(phaserScene, spellType, gameX, gameY, onComplete) {
            if (!this._ensureInit()) return false;
            const palette = PALETTES[spellType] || PALETTES.fire;
            const pos = this._phaserToWorld(phaserScene, gameX, gameY);
            const s = pos.scale;
            const isCompact = typeof getEffectsMode === 'function' && getEffectsMode() === 'compact';

            const group = new THREE.Group();
            group.position.set(pos.x, pos.y, 0);

            const outerRingGeo = new THREE.TorusGeometry(130 * s, 4 * s, 10, 48);
            const outerRingMat = new THREE.MeshBasicMaterial({
                color: palette.primary,
                transparent: true,
                opacity: 0.9,
                blending: THREE.AdditiveBlending,
                depthWrite: false
            });
            const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
            outerRing.rotation.x = 0.85;
            group.add(outerRing);

            const innerRingGeo = new THREE.TorusGeometry(84 * s, 3 * s, 8, 36);
            const innerRingMat = new THREE.MeshBasicMaterial({
                color: palette.secondary,
                transparent: true,
                opacity: 0.85,
                blending: THREE.AdditiveBlending,
                depthWrite: false
            });
            const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
            innerRing.rotation.x = 0.85;
            group.add(innerRing);

            const core = this._makeGlowSprite(palette.secondary, 95 * s);
            core.material.opacity = 0.2;
            group.add(core);

            const particleCount = isCompact ? 10 : 22;
            const motes = [];
            for (let i = 0; i < particleCount; i++) {
                const angle = (Math.PI * 2 * i) / particleCount;
                const radius = (150 + (i % 3) * 35) * s;
                const mote = this._makeGlowSprite(i % 2 === 0 ? palette.primary : palette.secondary, (18 + (i % 4) * 5) * s);
                mote.userData = { angle, radius, spin: 3.2 + (i % 3) * 0.8 };
                mote.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius * 0.65, (i % 5 - 2) * 12);
                group.add(mote);
                motes.push(mote);
            }

            this.scene.add(group);
            const duration = 0.36;
            let doneFired = false;

            this._effects.push({
                elapsed: 0,
                update: (dt, t) => {
                    const p = Math.min(1, t / duration);
                    const ease = 1 - Math.pow(1 - p, 2);

                    outerRing.rotation.z += dt * 4.5;
                    innerRing.rotation.z -= dt * 6.0;
                    const ringScale = 1.15 - ease * 0.85;
                    outerRing.scale.setScalar(ringScale);
                    innerRing.scale.setScalar(ringScale * 1.1);
                    outerRingMat.opacity = (1 - p) * 0.95;
                    innerRingMat.opacity = (1 - p) * 0.9;

                    core.material.opacity = Math.sin(p * Math.PI) * 0.95;
                    core.scale.setScalar((70 + ease * 110) * s);

                    for (const m of motes) {
                        const a = m.userData.angle + t * m.userData.spin;
                        const r = m.userData.radius * (1 - ease * 0.92);
                        m.position.x = Math.cos(a) * r;
                        m.position.y = Math.sin(a) * r * 0.65;
                        m.material.opacity = 1 - p * 0.85;
                    }

                    if (p >= 1) {
                        if (!doneFired) {
                            doneFired = true;
                            if (onComplete) onComplete();
                        }
                        return false;
                    }
                    return true;
                },
                dispose: () => this._disposeGroup(group)
            });

            this._startLoop();
            return true;
        }

        _buildElementProjectile(projectile, spellType, palette, s) {
            const makeMat = (color, opacity = 0.92) => new THREE.MeshBasicMaterial({
                color,
                transparent: true,
                opacity,
                blending: THREE.AdditiveBlending,
                depthWrite: false
            });
            let coreMesh = null;
            let haloRing = null;
            let extraRing = null;

            if (spellType === 'water') {
                coreMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(24 * s, 1), makeMat(palette.secondary, 0.92));
                haloRing = new THREE.Mesh(new THREE.TorusGeometry(42 * s, 3.2 * s, 8, 32), makeMat(palette.primary, 0.88));
                haloRing.rotation.x = 0.85;
                extraRing = new THREE.Mesh(new THREE.TorusGeometry(54 * s, 2.2 * s, 8, 32), makeMat(palette.secondary, 0.65));
                extraRing.rotation.x = 1.15;
            } else if (spellType === 'grass' || spellType === 'wood') {
                coreMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(25 * s, 0), makeMat(palette.secondary, 0.94));
                haloRing = new THREE.Mesh(new THREE.TorusGeometry(44 * s, 3.0 * s, 8, 28), makeMat(palette.primary, 0.88));
                haloRing.rotation.x = 0.72;
                extraRing = new THREE.Group();
                for (let i = 0; i < 3; i++) {
                    const leaf = new THREE.Mesh(new THREE.OctahedronGeometry(10 * s, 0), makeMat(palette.secondary, 0.9));
                    const a = (Math.PI * 2 * i) / 3;
                    leaf.position.set(Math.cos(a) * 44 * s, Math.sin(a) * 44 * s, 0);
                    extraRing.add(leaf);
                }
            } else if (spellType === 'dark') {
                coreMesh = new THREE.Group();
                const starA = new THREE.Mesh(new THREE.OctahedronGeometry(26 * s, 0), makeMat(palette.primary, 0.95));
                const starB = new THREE.Mesh(new THREE.OctahedronGeometry(22 * s, 0), makeMat(palette.secondary, 0.85));
                starB.rotation.set(0.7, 0.7, 0.4);
                coreMesh.add(starA);
                coreMesh.add(starB);
                haloRing = new THREE.Mesh(new THREE.TorusGeometry(46 * s, 3.4 * s, 8, 24), makeMat(palette.primary, 0.9));
                haloRing.rotation.x = 0.65;
            } else if (spellType === 'light') {
                coreMesh = new THREE.Group();
                const barV = new THREE.Mesh(new THREE.OctahedronGeometry(14 * s, 0), makeMat(0xffffff, 0.98));
                barV.scale.set(0.65, 2.4, 0.65);
                const barH = new THREE.Mesh(new THREE.OctahedronGeometry(14 * s, 0), makeMat(palette.primary, 0.95));
                barH.scale.set(2.2, 0.65, 0.65);
                coreMesh.add(barV);
                coreMesh.add(barH);
                haloRing = new THREE.Mesh(new THREE.TorusGeometry(46 * s, 3.2 * s, 8, 36), makeMat(palette.secondary, 0.9));
                haloRing.rotation.x = 0.55;
            } else {
                // fire（預設）：熾熱四面體核心＋交叉雙炎環
                coreMesh = new THREE.Mesh(new THREE.TetrahedronGeometry(28 * s, 0), makeMat(palette.secondary, 0.96));
                haloRing = new THREE.Mesh(new THREE.TorusGeometry(42 * s, 3.6 * s, 8, 32), makeMat(palette.primary, 0.92));
                haloRing.rotation.x = 0.75;
                extraRing = new THREE.Mesh(new THREE.TorusGeometry(34 * s, 2.6 * s, 8, 28), makeMat(palette.secondary, 0.8));
                extraRing.rotation.x = -0.75;
                extraRing.rotation.y = 0.5;
            }

            if (coreMesh) projectile.add(coreMesh);
            if (haloRing) projectile.add(haloRing);
            if (extraRing) projectile.add(extraRing);
            return { coreMesh, haloRing, extraRing };
        }

        playSpellCast(phaserScene, spellType, startGameX, startGameY, targetGameX, targetGameY, onImpact) {
            if (!this._ensureInit()) return false;
            const palette = PALETTES[spellType] || PALETTES.fire;
            const start = this._phaserToWorld(phaserScene, startGameX, startGameY);
            const target = this._phaserToWorld(phaserScene, targetGameX, targetGameY);
            const s = start.scale;
            const isCompact = typeof getEffectsMode === 'function' && getEffectsMode() === 'compact';

            const group = new THREE.Group();

            // 依屬性建立專屬 3D 核心＋光環＋發光光暈
            const projectile = new THREE.Group();
            projectile.position.set(start.x, start.y, 40);

            const { coreMesh, haloRing, extraRing } = this._buildElementProjectile(projectile, spellType, palette, s);

            const outerGlow = this._makeGlowSprite(palette.primary, 135 * s);
            const innerGlow = this._makeGlowSprite(palette.secondary, 75 * s);
            projectile.add(outerGlow);
            projectile.add(innerGlow);
            group.add(projectile);

            // 弧線控制點（微偏左/右增加魔法飛行張力）
            const midX = (start.x + target.x) * 0.5 + (start.x <= target.x ? -55 : 55) * s;
            const midY = (start.y + target.y) * 0.5 + 35 * s;

            const trailParticles = [];
            let trailTimer = 0;
            const flightDuration = 0.44;
            let impacted = false;

            this.scene.add(group);

            this._effects.push({
                elapsed: 0,
                update: (dt, t) => {
                    const p = Math.min(1, t / flightDuration);
                    const ease = p * p * (2.2 - 1.2 * p);
                    const inv = 1 - ease;

                    // 二次貝茲曲線位置
                    const px = inv * inv * start.x + 2 * inv * ease * midX + ease * ease * target.x;
                    const py = inv * inv * start.y + 2 * inv * ease * midY + ease * ease * target.y;
                    projectile.position.set(px, py, 40 + Math.sin(p * Math.PI) * 80);

                    if (coreMesh) {
                        coreMesh.rotation.x += dt * 9;
                        coreMesh.rotation.y += dt * 11;
                    }
                    if (haloRing) {
                        haloRing.rotation.z += dt * 8;
                        haloRing.rotation.y += dt * 4;
                    }
                    if (extraRing) {
                        extraRing.rotation.z -= dt * 7;
                        extraRing.rotation.x += dt * 3;
                    }
                    const pulse = 0.85 + Math.sin(t * 28) * 0.15 + p * 0.35;
                    projectile.scale.setScalar(pulse);

                    // 拖尾發光粒子
                    trailTimer += dt;
                    const interval = isCompact ? 0.036 : 0.018;
                    if (trailTimer >= interval && p < 0.98) {
                        trailTimer = 0;
                        const spark = this._makeGlowSprite(
                            Math.random() > 0.35 ? palette.primary : palette.secondary,
                            (28 + Math.random() * 24) * s
                        );
                        spark.position.set(
                            px + (Math.random() - 0.5) * 18 * s,
                            py + (Math.random() - 0.5) * 18 * s,
                            projectile.position.z - 10
                        );
                        spark.userData = {
                            vx: (Math.random() - 0.5) * 60 * s,
                            vy: (Math.random() - 0.5) * 60 * s,
                            life: 0,
                            maxLife: 0.28
                        };
                        group.add(spark);
                        trailParticles.push(spark);
                    }

                    for (let i = trailParticles.length - 1; i >= 0; i--) {
                        const tp = trailParticles[i];
                        tp.userData.life += dt;
                        const lp = tp.userData.life / tp.userData.maxLife;
                        tp.position.x += tp.userData.vx * dt;
                        tp.position.y += tp.userData.vy * dt;
                        tp.material.opacity = Math.max(0, 1 - lp);
                        tp.scale.multiplyScalar(0.95);
                        if (lp >= 1) {
                            group.remove(tp);
                            tp.material.dispose();
                            trailParticles.splice(i, 1);
                        }
                    }

                    if (p >= 1) {
                        if (!impacted) {
                            impacted = true;
                            this.playImpactBurst(phaserScene, spellType, targetGameX, targetGameY);
                            if (onImpact) onImpact();
                        }
                        if (trailParticles.length === 0) return false;
                        projectile.visible = false;
                    }
                    return true;
                },
                dispose: () => this._disposeGroup(group)
            });

            this._startLoop();
            return true;
        }

        playImpactBurst(phaserScene, spellType, gameX, gameY) {
            if (!this._ensureInit()) return false;
            const palette = PALETTES[spellType] || PALETTES.fire;
            const pos = this._phaserToWorld(phaserScene, gameX, gameY);
            const s = pos.scale;
            const isCompact = typeof getEffectsMode === 'function' && getEffectsMode() === 'compact';

            const group = new THREE.Group();
            group.position.set(pos.x, pos.y, 50);

            const flash = this._makeGlowSprite(palette.secondary, 190 * s);
            group.add(flash);

            const ring1 = new THREE.Mesh(
                new THREE.TorusGeometry(48 * s, 4.5 * s, 8, 40),
                new THREE.MeshBasicMaterial({
                    color: palette.primary,
                    transparent: true,
                    opacity: 0.95,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false
                })
            );
            ring1.rotation.x = 0.72;
            group.add(ring1);

            const ring2 = new THREE.Mesh(
                new THREE.TorusGeometry(34 * s, 3.5 * s, 8, 36),
                new THREE.MeshBasicMaterial({
                    color: palette.secondary,
                    transparent: true,
                    opacity: 0.9,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false
                })
            );
            ring2.rotation.x = -0.65;
            ring2.rotation.y = 0.4;
            group.add(ring2);

            const shardCount = isCompact ? 14 : 28;
            const shards = [];
            for (let i = 0; i < shardCount; i++) {
                const theta = Math.random() * Math.PI * 2;
                const speed = (180 + Math.random() * 260) * s;
                const sp = this._makeGlowSprite(i % 3 === 0 ? palette.secondary : palette.primary, (22 + Math.random() * 24) * s);
                sp.userData = {
                    vx: Math.cos(theta) * speed,
                    vy: Math.sin(theta) * speed,
                    vz: (Math.random() - 0.5) * 180
                };
                group.add(sp);
                shards.push(sp);
            }

            this.scene.add(group);
            const duration = 0.52;

            this._effects.push({
                elapsed: 0,
                update: (dt, t) => {
                    const p = Math.min(1, t / duration);
                    const easeOut = 1 - Math.pow(1 - p, 3);

                    flash.scale.setScalar((180 + easeOut * 140) * s);
                    flash.material.opacity = Math.max(0, 1 - p * 1.7);

                    ring1.scale.setScalar(0.5 + easeOut * 2.4);
                    ring1.rotation.z += dt * 4;
                    ring1.material.opacity = Math.max(0, (1 - p) * 0.95);

                    ring2.scale.setScalar(0.4 + easeOut * 2.0);
                    ring2.rotation.z -= dt * 5;
                    ring2.material.opacity = Math.max(0, (1 - p) * 0.9);

                    for (const sp of shards) {
                        sp.position.x += sp.userData.vx * dt;
                        sp.position.y += sp.userData.vy * dt;
                        sp.position.z += sp.userData.vz * dt;
                        sp.userData.vx *= 0.94;
                        sp.userData.vy *= 0.94;
                        sp.material.opacity = Math.max(0, 1 - p * 1.15);
                    }

                    return p < 1;
                },
                dispose: () => this._disposeGroup(group)
            });

            this._startLoop();
            return true;
        }

        // ① 主動技能 3D 光環與符文粒子（支援單體或全隊多目標）
        playSkillAura(phaserScene, spellType, gameTargets = []) {
            if (!gameTargets.length || !this._ensureInit()) return false;
            const palette = PALETTES[spellType] || PALETTES.light;
            const isCompact = typeof getEffectsMode === 'function' && getEffectsMode() === 'compact';

            for (const target of gameTargets) {
                const pos = this._phaserToWorld(phaserScene, target.x, target.y);
                const s = pos.scale;
                const group = new THREE.Group();
                group.position.set(pos.x, pos.y, 45);

                const ring1 = new THREE.Mesh(
                    new THREE.TorusGeometry(115 * s, 4 * s, 8, 44),
                    new THREE.MeshBasicMaterial({
                        color: palette.primary,
                        transparent: true,
                        opacity: 0.9,
                        blending: THREE.AdditiveBlending,
                        depthWrite: false
                    })
                );
                ring1.rotation.x = 1.05;
                group.add(ring1);

                const ring2 = new THREE.Mesh(
                    new THREE.TorusGeometry(78 * s, 3 * s, 8, 36),
                    new THREE.MeshBasicMaterial({
                        color: palette.secondary,
                        transparent: true,
                        opacity: 0.85,
                        blending: THREE.AdditiveBlending,
                        depthWrite: false
                    })
                );
                ring2.rotation.x = 1.05;
                group.add(ring2);

                const core = this._makeGlowSprite(palette.secondary, 160 * s);
                group.add(core);

                const moteCount = isCompact ? 8 : 16;
                const motes = [];
                for (let i = 0; i < moteCount; i++) {
                    const angle = (Math.PI * 2 * i) / moteCount;
                    const r = (55 + (i % 3) * 28) * s;
                    const sp = this._makeGlowSprite(i % 2 === 0 ? palette.secondary : palette.primary, (20 + (i % 3) * 6) * s);
                    sp.position.set(Math.cos(angle) * r, -70 * s + (i % 4) * 18 * s, (i % 3 - 1) * 18);
                    sp.userData = { vy: (150 + (i % 4) * 35) * s, angle, r };
                    group.add(sp);
                    motes.push(sp);
                }

                this.scene.add(group);
                const duration = 0.78;
                this._effects.push({
                    elapsed: 0,
                    update: (dt, t) => {
                        const p = Math.min(1, t / duration);
                        const ease = 1 - Math.pow(1 - p, 2);

                        ring1.rotation.z += dt * 3.5;
                        ring2.rotation.z -= dt * 5.0;
                        ring1.scale.setScalar(0.6 + ease * 0.65);
                        ring2.scale.setScalar(0.7 + ease * 0.55);
                        ring1.material.opacity = Math.sin(p * Math.PI) * 0.95;
                        ring2.material.opacity = Math.sin(p * Math.PI) * 0.9;
                        core.material.opacity = Math.sin(p * Math.PI) * 0.65;

                        for (const sp of motes) {
                            sp.position.y += sp.userData.vy * dt;
                            const a = sp.userData.angle + t * 2.4;
                            sp.position.x = Math.cos(a) * sp.userData.r;
                            sp.material.opacity = Math.max(0, (1 - p) * 0.95);
                        }
                        return p < 1;
                    },
                    dispose: () => this._disposeGroup(group)
                });
            }

            this._startLoop();
            return true;
        }

        // ③ 特殊寶石 3D 引爆特效（炸彈球體衝擊 / 閃電橫掃光束）
        playSpecialBlast(phaserScene, specialType, gameX, gameY, boardLeftX, boardRightX) {
            if (!this._ensureInit()) return false;
            if (specialType === 'bomb') {
                return this.playImpactBurst(phaserScene, 'fire', gameX, gameY);
            }

            // 閃電橫向電弧光束
            const palette = PALETTES.light;
            const left = this._phaserToWorld(phaserScene, boardLeftX, gameY);
            const right = this._phaserToWorld(phaserScene, boardRightX, gameY);
            const center = this._phaserToWorld(phaserScene, gameX, gameY);
            const s = center.scale;
            const width = Math.max(80, right.x - left.x);
            const isCompact = typeof getEffectsMode === 'function' && getEffectsMode() === 'compact';

            const group = new THREE.Group();
            group.position.set((left.x + right.x) * 0.5, center.y, 55);

            const beam = new THREE.Mesh(
                new THREE.PlaneGeometry(width, 28 * s),
                new THREE.MeshBasicMaterial({
                    color: palette.secondary,
                    transparent: true,
                    opacity: 0.95,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false
                })
            );
            group.add(beam);

            const aura = new THREE.Mesh(
                new THREE.PlaneGeometry(width, 74 * s),
                new THREE.MeshBasicMaterial({
                    color: palette.primary,
                    transparent: true,
                    opacity: 0.55,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false
                })
            );
            group.add(aura);

            const sparkCount = isCompact ? 10 : 20;
            const sparks = [];
            for (let i = 0; i < sparkCount; i++) {
                const sp = this._makeGlowSprite(i % 2 === 0 ? palette.secondary : palette.primary, (26 + Math.random() * 20) * s);
                sp.position.set((Math.random() - 0.5) * width, (Math.random() - 0.5) * 24 * s, 10);
                sp.userData = { vy: (Math.random() - 0.5) * 240 * s };
                group.add(sp);
                sparks.push(sp);
            }

            this.scene.add(group);
            const duration = 0.38;
            this._effects.push({
                elapsed: 0,
                update: (dt, t) => {
                    const p = Math.min(1, t / duration);
                    beam.scale.y = Math.max(0.1, 1.3 - p * 1.1);
                    aura.scale.y = 0.8 + p * 0.8;
                    beam.material.opacity = Math.max(0, 1 - p * 1.1);
                    aura.material.opacity = Math.max(0, 0.6 * (1 - p));
                    for (const sp of sparks) {
                        sp.position.y += sp.userData.vy * dt;
                        sp.material.opacity = Math.max(0, 1 - p * 1.2);
                    }
                    return p < 1;
                },
                dispose: () => this._disposeGroup(group)
            });

            this._startLoop();
            return true;
        }

        // ④ 致命一擊 / Boss 擊破 3D 碎裂光爆
        playFatalFinish(phaserScene, spellType, gameX, gameY) {
            if (!this._ensureInit()) return false;
            const palette = PALETTES[spellType] || PALETTES.light;
            const pos = this._phaserToWorld(phaserScene, gameX, gameY);
            const s = pos.scale;
            const isCompact = typeof getEffectsMode === 'function' && getEffectsMode() === 'compact';

            const group = new THREE.Group();
            group.position.set(pos.x, pos.y, 60);

            const flash = this._makeGlowSprite(0xffffff, 260 * s);
            group.add(flash);

            const shardGeo = new THREE.OctahedronGeometry(14 * s, 0);
            const shardCount = isCompact ? 10 : 18;
            const shards = [];
            for (let i = 0; i < shardCount; i++) {
                const theta = (Math.PI * 2 * i) / shardCount + Math.random() * 0.3;
                const speed = (240 + Math.random() * 280) * s;
                const mat = new THREE.MeshBasicMaterial({
                    color: i % 2 === 0 ? palette.secondary : palette.primary,
                    transparent: true,
                    opacity: 0.95,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false
                });
                const mesh = new THREE.Mesh(shardGeo, mat);
                mesh.userData = {
                    vx: Math.cos(theta) * speed,
                    vy: Math.sin(theta) * speed,
                    vz: (Math.random() - 0.5) * 200,
                    rx: (Math.random() - 0.5) * 14,
                    ry: (Math.random() - 0.5) * 14
                };
                group.add(mesh);
                shards.push(mesh);
            }

            this.scene.add(group);
            const duration = 0.65;
            this._effects.push({
                elapsed: 0,
                update: (dt, t) => {
                    const p = Math.min(1, t / duration);
                    flash.scale.setScalar((220 + p * 220) * s);
                    flash.material.opacity = Math.max(0, 1 - p * 1.8);
                    for (const m of shards) {
                        m.position.x += m.userData.vx * dt;
                        m.position.y += m.userData.vy * dt;
                        m.position.z += m.userData.vz * dt;
                        m.rotation.x += m.userData.rx * dt;
                        m.rotation.y += m.userData.ry * dt;
                        m.userData.vx *= 0.95;
                        m.userData.vy *= 0.95;
                        m.material.opacity = Math.max(0, 1 - p * 1.1);
                    }
                    return p < 1;
                },
                dispose: () => {
                    shardGeo.dispose();
                    this._disposeGroup(group);
                }
            });

            this._startLoop();
            return true;
        }

        // ⑤ 勝利結算 3D 金色星塵噴泉
        playVictoryCelebration(phaserScene, centerGameX, centerGameY) {
            if (!this._ensureInit()) return false;
            const pos = this._phaserToWorld(phaserScene, centerGameX, centerGameY);
            const s = pos.scale;
            const isCompact = typeof getEffectsMode === 'function' && getEffectsMode() === 'compact';

            const group = new THREE.Group();
            group.position.set(pos.x, pos.y, 50);

            const count = isCompact ? 20 : 42;
            const stars = [];
            for (let i = 0; i < count; i++) {
                const sp = this._makeGlowSprite(i % 3 === 0 ? 0xffffff : 0xffe47a, (22 + Math.random() * 26) * s);
                const angle = Math.random() * Math.PI * 2;
                const speed = (110 + Math.random() * 240) * s;
                sp.position.set((Math.random() - 0.5) * 180 * s, (Math.random() - 0.5) * 100 * s, 0);
                sp.userData = {
                    vx: Math.cos(angle) * speed * 0.75,
                    vy: (180 + Math.random() * 260) * s,
                    gravity: -320 * s
                };
                group.add(sp);
                stars.push(sp);
            }

            this.scene.add(group);
            const duration = 1.45;
            this._effects.push({
                elapsed: 0,
                update: (dt, t) => {
                    const p = Math.min(1, t / duration);
                    for (const sp of stars) {
                        sp.userData.vy += sp.userData.gravity * dt;
                        sp.position.x += sp.userData.vx * dt;
                        sp.position.y += sp.userData.vy * dt;
                        sp.material.opacity = Math.max(0, 1 - p * 0.95);
                    }
                    return p < 1;
                },
                dispose: () => this._disposeGroup(group)
            });

            this._startLoop();
            return true;
        }

        // 3D 紅色光刃斬擊（保留經典紅橘白高對比刀痕，以 Three.js 3D 傾斜光刃與火花呈現）
        playRedSlash(phaserScene, gameX, gameY, level = 'normal') {
            if (!this._ensureInit()) return false;
            const pos = this._phaserToWorld(phaserScene, gameX, gameY);
            const s = pos.scale;

            const cfg = {
                light:  {
                    sw: 155, thickness: 11,
                    defs: [{ angle: -0.44, dx: 0, dy: 0, delay: 0 }]
                },
                normal: {
                    sw: 215, thickness: 14,
                    defs: [
                        { angle: -0.49, dx: -6, dy: -10, delay: 0 },
                        { angle: 0.35,  dx: 6,  dy: 10,  delay: 0.065 },
                        { angle: -0.84, dx: 0,  dy: -22, delay: 0.13 }
                    ]
                },
                heavy:  {
                    sw: 280, thickness: 18,
                    defs: [
                        { angle: -0.52, dx: -10, dy: -16, delay: 0 },
                        { angle: 0.32,  dx: 10,  dy: 12,  delay: 0.055 },
                        { angle: -0.87, dx: 0,   dy: -30, delay: 0.11 },
                        { angle: 0.62,  dx: 6,   dy: 20,  delay: 0.165 },
                        { angle: -1.12, dx: -6,  dy: 6,   delay: 0.22 }
                    ]
                },
                fatal:  {
                    sw: 350, thickness: 22,
                    defs: [
                        { angle: -0.52, dx: -12, dy: -18, delay: 0 },
                        { angle: 0.32,  dx: 12,  dy: 14,  delay: 0.055 },
                        { angle: -0.87, dx: 0,   dy: -34, delay: 0.11 },
                        { angle: 0.62,  dx: 8,   dy: 22,  delay: 0.165 },
                        { angle: -1.12, dx: -8,  dy: 8,   delay: 0.22 }
                    ]
                }
            };
            const c = cfg[level] || cfg.normal;
            const isCompact = typeof getEffectsMode === 'function' && getEffectsMode() === 'compact';
            const defs = isCompact ? c.defs.slice(0, level === 'light' ? 1 : 2) : c.defs;

            const group = new THREE.Group();
            group.position.set(pos.x, pos.y, 70);

            // 建立兩端尖銳的 3D 菱形刀刃幾何體
            const makeBladeGeo = (length, width) => {
                const halfL = (length * s) * 0.5;
                const halfW = (width * s) * 0.5;
                const geo = new THREE.BufferGeometry();
                const verts = new Float32Array([
                    -halfL, 0, 0,
                     0, -halfW, 8 * s,
                     halfL, 0, 0,
                    -halfL, 0, 0,
                     halfL, 0, 0,
                     0,  halfW, 8 * s
                ]);
                geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
                return geo;
            };

            const slashes = [];
            const sparks = [];
            let maxDelay = 0;

            for (let i = 0; i < defs.length; i++) {
                const d = defs[i];
                maxDelay = Math.max(maxDelay, d.delay);
                const slashGroup = new THREE.Group();
                slashGroup.position.set(d.dx * s, -d.dy * s, i * 6);
                slashGroup.rotation.set(
                    (i % 2 === 0 ? 0.38 : -0.32),
                    (i % 2 === 0 ? -0.25 : 0.28),
                    -d.angle
                );

                const outerGeo = makeBladeGeo(c.sw * 1.15, c.thickness * 2.1);
                const outerMat = new THREE.MeshBasicMaterial({
                    color: 0xff2200,
                    transparent: true,
                    opacity: 0,
                    side: THREE.DoubleSide,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false
                });

                const midGeo = makeBladeGeo(c.sw, c.thickness * 1.15);
                const midMat = new THREE.MeshBasicMaterial({
                    color: 0xff7722,
                    transparent: true,
                    opacity: 0,
                    side: THREE.DoubleSide,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false
                });

                const coreGeo = makeBladeGeo(c.sw * 0.88, c.thickness * 0.45);
                const coreMat = new THREE.MeshBasicMaterial({
                    color: 0xffffff,
                    transparent: true,
                    opacity: 0,
                    side: THREE.DoubleSide,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false
                });

                slashGroup.add(new THREE.Mesh(outerGeo, outerMat));
                slashGroup.add(new THREE.Mesh(midGeo, midMat));
                slashGroup.add(new THREE.Mesh(coreGeo, coreMat));

                // 沿著斬擊方向噴出紅色火花
                const sparkCount = isCompact ? 2 : 5;
                for (let k = 0; k < sparkCount; k++) {
                    const sp = this._makeGlowSprite(k % 2 === 0 ? 0xff4422 : 0xffbb55, (18 + Math.random() * 14) * s);
                    const dir = k % 2 === 0 ? 1 : -1;
                    const spd = (170 + Math.random() * 160) * s * dir;
                    sp.position.set(d.dx * s, -d.dy * s, 12);
                    sp.material.opacity = 0;
                    sp.userData = {
                        delay: d.delay + 0.04,
                        vx: Math.cos(-d.angle) * spd + (Math.random() - 0.5) * 60 * s,
                        vy: Math.sin(-d.angle) * spd + (Math.random() - 0.5) * 60 * s
                    };
                    group.add(sp);
                    sparks.push(sp);
                }

                slashGroup.userData = { delay: d.delay, outerMat, midMat, coreMat };
                group.add(slashGroup);
                slashes.push(slashGroup);
            }

            this.scene.add(group);
            const singleDur = 0.38;
            const totalDur = singleDur + maxDelay + 0.08;

            this._effects.push({
                elapsed: 0,
                update: (dt, t) => {
                    for (const sg of slashes) {
                        const lt = t - sg.userData.delay;
                        if (lt < 0) continue;
                        const p = Math.min(1, lt / singleDur);
                        const grow = Math.min(1, p * 3.4);
                        const fade = p < 0.25 ? p / 0.25 : Math.max(0, 1 - (p - 0.25) / 0.75);
                        sg.scale.set(0.25 + grow * 0.9, 1.35 - p * 0.75, 1);
                        sg.userData.outerMat.opacity = fade * 0.95;
                        sg.userData.midMat.opacity = fade * 0.95;
                        sg.userData.coreMat.opacity = fade;
                    }
                    for (const sp of sparks) {
                        const lt = t - sp.userData.delay;
                        if (lt < 0) continue;
                        const p = Math.min(1, lt / 0.30);
                        sp.position.x += sp.userData.vx * dt;
                        sp.position.y += sp.userData.vy * dt;
                        sp.material.opacity = Math.max(0, 1 - p);
                    }
                    return t < totalDur;
                },
                dispose: () => this._disposeGroup(group)
            });

            this._startLoop();
            return true;
        }

        // 選取寶石時的 3D 光環脈衝
        playGemSelectPulse(phaserScene, gemType, gameX, gameY, gemSize = 158) {
            if (!this._ensureInit()) return false;
            const palette = PALETTES[gemType] || PALETTES.light;
            const pos = this._phaserToWorld(phaserScene, gameX, gameY);
            const s = pos.scale;

            const group = new THREE.Group();
            group.position.set(pos.x, pos.y, 20);

            const ring = new THREE.Mesh(
                new THREE.TorusGeometry(gemSize * 0.43 * s, 3.2 * s, 8, 32),
                new THREE.MeshBasicMaterial({
                    color: palette.secondary,
                    transparent: true,
                    opacity: 0.9,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false
                })
            );
            ring.rotation.x = 0.45;
            group.add(ring);

            this.scene.add(group);
            const duration = 0.42;
            this._effects.push({
                elapsed: 0,
                update: (dt, t) => {
                    const p = Math.min(1, t / duration);
                    ring.rotation.z += dt * 5.0;
                    ring.scale.setScalar(0.85 + p * 0.35);
                    ring.material.opacity = Math.sin(p * Math.PI) * 0.85;
                    return p < 1;
                },
                dispose: () => this._disposeGroup(group)
            });

            this._startLoop();
            return true;
        }

        // 拖曳寶石時的 3D 發光軌跡
        playDragSpark(phaserScene, gemType, gameX, gameY) {
            if (!this._ensureInit()) return false;
            const palette = PALETTES[gemType] || PALETTES.light;
            const pos = this._phaserToWorld(phaserScene, gameX, gameY);
            const s = pos.scale;

            const group = new THREE.Group();
            group.position.set(pos.x, pos.y, 25);

            const core = this._makeGlowSprite(palette.secondary, 36 * s);
            const aura = this._makeGlowSprite(palette.primary, 54 * s);
            group.add(aura);
            group.add(core);

            const vx = (Math.random() - 0.5) * 35 * s;
            const vy = (Math.random() - 0.5) * 35 * s;

            this.scene.add(group);
            const duration = 0.25;
            this._effects.push({
                elapsed: 0,
                update: (dt, t) => {
                    const p = Math.min(1, t / duration);
                    group.position.x += vx * dt;
                    group.position.y += vy * dt;
                    const scale = Math.max(0.15, 1 - p * 0.85);
                    group.scale.setScalar(scale);
                    core.material.opacity = Math.max(0, 1 - p);
                    aura.material.opacity = Math.max(0, 0.75 * (1 - p));
                    return p < 1;
                },
                dispose: () => this._disposeGroup(group)
            });

            this._startLoop();
            return true;
        }

        // 一般三消的 3D 屬性粒子爆散
        playGemBurst(phaserScene, gemType, gameX, gameY) {
            if (!this._ensureInit()) return false;
            const palette = PALETTES[gemType] || PALETTES.light;
            const pos = this._phaserToWorld(phaserScene, gameX, gameY);
            const s = pos.scale;
            const isCompact = typeof getEffectsMode === 'function' && getEffectsMode() === 'compact';

            const group = new THREE.Group();
            group.position.set(pos.x, pos.y, 30);

            const flash = this._makeGlowSprite(palette.secondary, 86 * s);
            group.add(flash);

            const count = isCompact ? 3 : 6;
            const motes = [];
            for (let i = 0; i < count; i++) {
                const theta = (Math.PI * 2 * i) / count + Math.random() * 0.45;
                const speed = (130 + Math.random() * 120) * s;
                const sp = this._makeGlowSprite(i % 2 === 0 ? palette.primary : palette.secondary, (24 + Math.random() * 14) * s);
                sp.userData = {
                    vx: Math.cos(theta) * speed,
                    vy: Math.sin(theta) * speed,
                    vz: (Math.random() - 0.5) * 90
                };
                group.add(sp);
                motes.push(sp);
            }

            this.scene.add(group);
            const duration = 0.34;
            this._effects.push({
                elapsed: 0,
                update: (dt, t) => {
                    const p = Math.min(1, t / duration);
                    flash.scale.setScalar((70 + p * 75) * s);
                    flash.material.opacity = Math.max(0, 1 - p * 1.8);
                    for (const sp of motes) {
                        sp.position.x += sp.userData.vx * dt;
                        sp.position.y += sp.userData.vy * dt;
                        sp.position.z += sp.userData.vz * dt;
                        sp.userData.vx *= 0.93;
                        sp.userData.vy *= 0.93;
                        sp.material.opacity = Math.max(0, 1 - p * 1.15);
                    }
                    return p < 1;
                },
                dispose: () => this._disposeGroup(group)
            });

            this._startLoop();
            return true;
        }

        // 生成特殊寶石（4/5 消）時的 3D 雙層法陣提示
        playSpecialSigil(phaserScene, specialType, gameX, gameY) {
            if (!this._ensureInit()) return false;
            const palette = specialType === 'bomb' ? PALETTES.fire : PALETTES.light;
            const pos = this._phaserToWorld(phaserScene, gameX, gameY);
            const s = pos.scale;

            const group = new THREE.Group();
            group.position.set(pos.x, pos.y, 40);

            const ring1 = new THREE.Mesh(
                new THREE.TorusGeometry(68 * s, 3.5 * s, 8, 36),
                new THREE.MeshBasicMaterial({
                    color: palette.primary,
                    transparent: true,
                    opacity: 0.95,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false
                })
            );
            ring1.rotation.x = 0.72;
            group.add(ring1);

            const ring2 = new THREE.Mesh(
                new THREE.TorusGeometry(45 * s, 2.8 * s, 8, 32),
                new THREE.MeshBasicMaterial({
                    color: palette.secondary,
                    transparent: true,
                    opacity: 0.9,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false
                })
            );
            ring2.rotation.x = -0.58;
            group.add(ring2);

            this.scene.add(group);
            const duration = 0.50;
            this._effects.push({
                elapsed: 0,
                update: (dt, t) => {
                    const p = Math.min(1, t / duration);
                    const ease = 1 - Math.pow(1 - p, 2);
                    ring1.rotation.z += dt * 5.2;
                    ring2.rotation.z -= dt * 6.4;
                    ring1.scale.setScalar(0.4 + ease * 1.2);
                    ring2.scale.setScalar(0.35 + ease * 1.1);
                    ring1.material.opacity = Math.max(0, 1 - p);
                    ring2.material.opacity = Math.max(0, 1 - p);
                    return p < 1;
                },
                dispose: () => this._disposeGroup(group)
            });

            this._startLoop();
            return true;
        }

        // 波次切換 / Boss 登場 3D 召喚法陣與壓迫光柱
        playWaveSummon(phaserScene, worldId, gameX, gameY, isBoss = false) {
            if (!this._ensureInit()) return false;
            const worldMap = { forest: 'grass', ice: 'water', lava: 'fire', castle: 'dark', heaven: 'light' };
            const palette = isBoss ? PALETTES.dark : (PALETTES[worldMap[worldId]] || PALETTES.light);
            const pos = this._phaserToWorld(phaserScene, gameX, gameY);
            const s = pos.scale * (isBoss ? 1.25 : 1.0);
            const isCompact = typeof getEffectsMode === 'function' && getEffectsMode() === 'compact';

            const group = new THREE.Group();
            group.position.set(pos.x, pos.y, 45);

            const ring1 = new THREE.Mesh(
                new THREE.TorusGeometry(175 * s, 4.5 * s, 8, 48),
                new THREE.MeshBasicMaterial({
                    color: isBoss ? 0xff4d6d : palette.primary,
                    transparent: true,
                    opacity: 0.9,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false
                })
            );
            ring1.rotation.x = 1.05;
            group.add(ring1);

            const ring2 = new THREE.Mesh(
                new THREE.TorusGeometry(122 * s, 3.2 * s, 8, 40),
                new THREE.MeshBasicMaterial({
                    color: isBoss ? 0xffe066 : palette.secondary,
                    transparent: true,
                    opacity: 0.85,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false
                })
            );
            ring2.rotation.x = 1.05;
            group.add(ring2);

            const pillar = new THREE.Mesh(
                new THREE.CylinderGeometry(58 * s, 96 * s, 320 * s, 24, 1, true),
                new THREE.MeshBasicMaterial({
                    color: isBoss ? 0xff6688 : palette.primary,
                    transparent: true,
                    opacity: 0.25,
                    side: THREE.DoubleSide,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false
                })
            );
            pillar.position.y = 85 * s;
            group.add(pillar);

            const moteCount = isCompact ? 10 : (isBoss ? 24 : 16);
            const motes = [];
            for (let i = 0; i < moteCount; i++) {
                const a = (Math.PI * 2 * i) / moteCount;
                const r = (75 + (i % 3) * 35) * s;
                const sp = this._makeGlowSprite(i % 2 === 0 ? palette.secondary : palette.primary, (22 + (i % 3) * 7) * s);
                sp.position.set(Math.cos(a) * r, -60 * s, (i % 4 - 1.5) * 20);
                sp.userData = { vy: (170 + (i % 4) * 45) * s, angle: a, r };
                group.add(sp);
                motes.push(sp);
            }

            this.scene.add(group);
            const duration = isBoss ? 1.1 : 0.82;
            this._effects.push({
                elapsed: 0,
                update: (dt, t) => {
                    const p = Math.min(1, t / duration);
                    const fade = Math.sin(p * Math.PI);
                    ring1.rotation.z += dt * 3.8;
                    ring2.rotation.z -= dt * 5.2;
                    ring1.scale.setScalar(0.55 + p * 0.65);
                    ring2.scale.setScalar(0.65 + p * 0.55);
                    ring1.material.opacity = fade * 0.92;
                    ring2.material.opacity = fade * 0.88;
                    pillar.scale.set(1.15 - p * 0.35, 0.7 + p * 0.5, 1.15 - p * 0.35);
                    pillar.material.opacity = fade * (isBoss ? 0.36 : 0.24);
                    for (const sp of motes) {
                        sp.position.y += sp.userData.vy * dt;
                        const a = sp.userData.angle + t * 2.5;
                        sp.position.x = Math.cos(a) * sp.userData.r;
                        sp.material.opacity = Math.max(0, (1 - p) * 0.95);
                    }
                    return p < 1;
                },
                dispose: () => this._disposeGroup(group)
            });

            this._startLoop();
            return true;
        }

        // 常駐低調 3D 魔法星塵氛圍（單一 Points Draw Call，供主選單 / 地圖 / 戰鬥背景使用）
        setAmbient(phaserScene, theme = 'menu') {
            this.clearAmbient();
            if (!this._ensureInit()) return false;

            const themeMap = {
                menu:      [0xf0dc89, 0x8bea96],
                academy:   [0xf0dc89, 0x8bea96],
                formation: [0xf0dc89, 0x72d89b],
                worldmap:  [0x9ee7ff, 0xf0dc89],
                forest:    [0x8bea96, 0xd8f5a2],
                ice:       [0xb8eaff, 0xffffff],
                lava:      [0xff8a42, 0xffd166],
                castle:    [0xb987ff, 0xe3a8ff],
                heaven:    [0xffef9a, 0xffffff]
            };
            const hexPair = themeMap[theme] || themeMap.menu;
            const cA = new THREE.Color(hexPair[0]);
            const cB = new THREE.Color(hexPair[1]);

            const isCompact = typeof getEffectsMode === 'function' && getEffectsMode() === 'compact';
            const count = isCompact ? 14 : 30;
            const w = window.innerWidth || 1280;
            const h = window.innerHeight || 720;

            const positions = new Float32Array(count * 3);
            const colors = new Float32Array(count * 3);
            const velocities = new Float32Array(count * 2);
            const phases = new Float32Array(count);

            for (let i = 0; i < count; i++) {
                positions[i * 3]     = (Math.random() - 0.5) * w * 0.9;
                positions[i * 3 + 1] = (Math.random() - 0.5) * h;
                positions[i * 3 + 2] = (Math.random() - 0.5) * 180;
                const col = i % 2 === 0 ? cA : cB;
                colors[i * 3] = col.r;
                colors[i * 3 + 1] = col.g;
                colors[i * 3 + 2] = col.b;
                velocities[i * 2]     = (Math.random() - 0.5) * 14;
                velocities[i * 2 + 1] = 16 + Math.random() * 24;
                phases[i] = Math.random() * Math.PI * 2;
            }

            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
            geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

            const mat = new THREE.PointsMaterial({
                map: this.glowTexture,
                size: isCompact ? 14 : 18,
                vertexColors: true,
                transparent: true,
                opacity: 0.42,
                blending: THREE.AdditiveBlending,
                depthWrite: false
            });

            const points = new THREE.Points(geo, mat);
            this.scene.add(points);

            // 角色編成專用：背景緩慢旋轉的 3D 魔法星盤
            let astrolabe = null;
            if (theme === 'formation') {
                astrolabe = new THREE.Group();
                const minDim = Math.min(w, h);
                const rBase = minDim * 0.34;
                const makeRing = (r, tube, color, opacity, rx, ry) => {
                    const m = new THREE.Mesh(
                        new THREE.TorusGeometry(r, tube, 10, 64),
                        new THREE.MeshBasicMaterial({
                            color,
                            transparent: true,
                            opacity,
                            blending: THREE.AdditiveBlending,
                            depthWrite: false
                        })
                    );
                    m.rotation.set(rx, ry, 0);
                    return m;
                };
                astrolabe.add(makeRing(rBase, 2.2, 0xd8c57a, 0.24, 0.95, 0.25));
                astrolabe.add(makeRing(rBase * 0.78, 1.8, 0x72d89b, 0.22, -0.75, 0.45));
                astrolabe.add(makeRing(rBase * 0.56, 1.5, 0xf0dc89, 0.18, 0.45, -0.85));
                const crystal = new THREE.Mesh(
                    new THREE.OctahedronGeometry(rBase * 0.22, 0),
                    new THREE.MeshBasicMaterial({
                        color: 0xf0dc89,
                        wireframe: true,
                        transparent: true,
                        opacity: 0.16,
                        blending: THREE.AdditiveBlending,
                        depthWrite: false
                    })
                );
                astrolabe.add(crystal);
                astrolabe.position.set(0, 0, -80);
                this.scene.add(astrolabe);
            }

            let elapsed = 0;
            this._ambient = {
                update: (dt) => {
                    elapsed += dt;
                    if (astrolabe) {
                        astrolabe.rotation.y += dt * 0.16;
                        astrolabe.rotation.x += dt * 0.07;
                        astrolabe.children.forEach((child, idx) => {
                            child.rotation.z += dt * (idx % 2 === 0 ? 0.18 : -0.14);
                        });
                    }
                    const halfW = (window.innerWidth || 1280) * 0.48;
                    const halfH = (window.innerHeight || 720) * 0.54;
                    const posAttr = geo.attributes.position;
                    for (let i = 0; i < count; i++) {
                        let x = posAttr.array[i * 3] + (velocities[i * 2] + Math.sin(elapsed * 0.9 + phases[i]) * 10) * dt;
                        let y = posAttr.array[i * 3 + 1] + velocities[i * 2 + 1] * dt;
                        if (y > halfH) {
                            y = -halfH;
                            x = (Math.random() - 0.5) * halfW * 2;
                        }
                        if (x > halfW) x = -halfW;
                        else if (x < -halfW) x = halfW;
                        posAttr.array[i * 3] = x;
                        posAttr.array[i * 3 + 1] = y;
                    }
                    posAttr.needsUpdate = true;
                },
                dispose: () => {
                    this.scene.remove(points);
                    geo.dispose();
                    mat.dispose();
                    if (astrolabe) this._disposeGroup(astrolabe);
                }
            };

            if (phaserScene?.events?.once) {
                phaserScene.events.once('shutdown', () => this.clearAmbient());
            }

            this._startLoop();
            return true;
        }

        clearAmbient() {
            if (!this._ambient) return;
            this._ambient.dispose();
            this._ambient = null;
            if (this._effects.length === 0 && this.renderer) {
                this.renderer.clear();
            }
        }
    }

    global.ThreeVFX = new ThreeVFXManager();
})(typeof window !== 'undefined' ? window : globalThis);
