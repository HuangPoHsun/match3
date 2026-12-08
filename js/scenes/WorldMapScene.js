// ============================================
// 世界地圖場景（分頁版）
// ============================================
class WorldMapScene extends Phaser.Scene {
    constructor() {
        super({ key: 'WorldMapScene' });
        this.currentWorld = 0;  // 當前顯示的世界 index
        this.stageButtons = []; // 當前世界的關卡按鈕群組
        this.tabButtons = [];   // Tab 按鈕群組
        this.bgRect = null;     // 背景色矩形
    }

    getWorldEnemyTextureKeys(worldIndex = this.currentWorld) {
        const world = WORLDS[worldIndex] || WORLDS[0];
        const stages = LEVEL_DATA.stages.filter(stage => stage.world === world.id);
        const enemies = stages.flatMap(stage => [
            ...(stage.enemies || []),
            ...(stage.waveConfigs || []).flat()
        ]);
        return [...new Set(enemies.map(enemy => `enemy_${enemy.type}`).filter(Boolean))];
    }

    preload() {
        // 世界地圖需要怪物縮圖；每次只載入目前世界，不一次解碼全部 30 種。
        const initWorldId = WORLDS[this.currentWorld]?.id || 'forest';
        const initMapKey = `map_${initWorldId}`;
        if (!this.textures.exists(initMapKey)) {
            this.load.image(initMapKey, `assets/backgrounds/${initMapKey}.webp`);
        }
        this._worldTextureKeys = this.getWorldEnemyTextureKeys(this.currentWorld);
        this._worldTextureKeys.forEach(key => {
            if (!this.textures.exists(key)) {
                this.load.image(key, `assets/enemies/${key.replace('enemy_', '')}.webp`);
            }
        });
    }

    releaseWorldTextures(exceptKeys = []) {
        const keep = new Set(exceptKeys);
        (this._worldTextureKeys || []).forEach(key => {
            if (!keep.has(key) && this.textures.exists(key)) this.textures.remove(key);
        });
        this._worldTextureKeys = [...exceptKeys];
    }

    create() {
        console.log('[WorldMap] 世界地圖場景（分頁版）');
        // 從 iPhone 的獨立關卡載入返回地圖後清除 stage 參數，避免重新整理又跳回戰鬥。
        if (MATCH3_QUERY.has('stage')) {
            const cleanUrl = new URL(window.location.href);
            cleanUrl.searchParams.delete('stage');
            window.history.replaceState(null, '', cleanUrl.toString());
        }
        const W = this.scale.width;
        const H = this.scale.height;

        // 切回主選單 BGM
        const battleBgm = this.sound.get('bgm_battle');
        if (battleBgm && battleBgm.isPlaying) battleBgm.stop();
        const menuBgm = this.sound.get('bgm_menu');
        if (menuBgm) { menuBgm.volume = 0.11; if (!menuBgm.isPlaying) menuBgm.play(); }

        this.worldMap = new WorldMap(this);
        // 確保 stage_1 永遠解鎖（防止存檔格式問題）
        if (!this.worldMap.isUnlocked('stage_1')) {
            this.worldMap.unlockNextStage('stage_1');
        }

        // 背景圖（依世界切換 5 張專屬同風格手繪垂直地圖）
        const initialBgKey = `map_${WORLDS[this.currentWorld]?.id || 'forest'}`;
        this.bgImage = this.add.image(W / 2, (H + 412) / 2, this.textures.exists(initialBgKey) ? initialBgKey : 'worldmap_bg')
            .setDisplaySize(W, H - 412)
            .setAlpha(1)
            .setDepth(-3);

        // 保留 bgRect 供切換時參考，但預設完全隱藏，不再蓋住原本的插畫底圖
        this.bgRect = this.add.rectangle(W / 2, H / 2, W, H, WORLDS[0].color)
            .setAlpha(0).setVisible(false).setDepth(-2);
        window.ThreeVFX?.setAmbient(this, 'worldmap');

        // 建立 Tab 列
        // 順序：Tab（含返回按鈕整合在左） → 關卡
        this.createTabs();
        this.createStageButtons();
        // DOM workaround 已移除（Phaser input 在 iOS 已修復）
        // 清除任何殘留的舊 DOM overlay
        document.querySelectorAll('#worldmap-dom-overlay').forEach(el => el.remove());
    }

    removeWorldMapDOM() {
        const el = document.getElementById('worldmap-dom-overlay');
        if (el) el.remove();
    }

    createWorldMapDOM() {
        this.removeWorldMapDOM();

        const canvas = this.game.canvas;
        const rect = canvas.getBoundingClientRect();
        const scaleX = rect.width  / this.scale.width;
        const scaleY = rect.height / this.scale.height;
        const W = this.scale.width;
        const H = this.scale.height;

        const overlay = document.createElement('div');
        overlay.id = 'worldmap-dom-overlay';
        overlay.style.cssText = `
            position: fixed;
            left: ${rect.left}px; top: ${rect.top}px;
            width: ${rect.width}px; height: ${rect.height}px;
            z-index: 500; pointer-events: none;
        `;
        document.body.appendChild(overlay);
        this._wmOverlay = overlay;
        this._wmScaleX = scaleX;
        this._wmScaleY = scaleY;

        // ── 返回按鈕 ──
        const colW = W / 6;
        const tabH = 180;
        const backBtn = document.createElement('button');
        backBtn.textContent = '← 返回';
        backBtn.style.cssText = `
            position: absolute;
            left: 4px; top: 4px;
            width: ${(colW - 8) * scaleX}px;
            height: ${(tabH - 8) * scaleY}px;
            background: #222; border: 2px solid #666;
            border-radius: 6px; color: #fff;
            font-size: clamp(16px, 4.3vw, 20px);
            font-family: -apple-system, BlinkMacSystemFont, 'PingFang TC', 'Microsoft JhengHei', Arial, sans-serif; font-weight: 700;
            cursor: pointer; pointer-events: all;
            -webkit-tap-highlight-color: transparent;
        `;
        const fireBack = (e) => {
            if (e.cancelable) e.preventDefault();
            window.getWordSystem().resetUsedWords();
            this.removeWorldMapDOM();
            this.scene.start('MenuScene');
        };
        backBtn.addEventListener('touchstart', fireBack, { passive: false });
        backBtn.addEventListener('click', fireBack);
        overlay.appendChild(backBtn);

        // ── Tab 按鈕 ──
        WORLDS.forEach((world, i) => {
            const x = (colW * (i + 1)) * scaleX + 2;
            const btn = document.createElement('button');
            btn.textContent = world.name;
            btn.dataset.tabIndex = i;
            btn.style.cssText = `
                position: absolute;
                left: ${x}px; top: 4px;
                width: ${(colW - 6) * scaleX}px;
                height: ${(tabH - 8) * scaleY}px;
                background: #${world.btnColor.toString(16).padStart(6, '0')};
                border: ${i === this.currentWorld ? '3px solid #ffd700' : '2px solid #444'};
                border-radius: 6px; color: #fff;
                font-size: clamp(15px, 4vw, 19px);
                font-family: -apple-system, BlinkMacSystemFont, 'PingFang TC', 'Microsoft JhengHei', Arial, sans-serif; font-weight: 700;
                cursor: pointer; pointer-events: all;
                -webkit-tap-highlight-color: transparent;
            `;
            const fireTab = (e) => {
                if (e.cancelable) e.preventDefault();
                this.switchWorld(i);
            };
            btn.addEventListener('touchstart', fireTab, { passive: false });
            btn.addEventListener('click', fireTab);
            overlay.appendChild(btn);
        });
        this._wmTabEl = overlay; // 整個 overlay 含 tab

        // ── 關卡按鈕 ──
        this.buildStageDOMButtons();
    }

    buildStageDOMButtons() {
        if (!this._wmOverlay) return;
        // 移除舊關卡按鈕（保留 Tab 行）
        const old = this._wmOverlay.querySelectorAll('.stage-btn');
        old.forEach(el => el.remove());

        const scaleX = this._wmScaleX;
        const scaleY = this._wmScaleY;
        const W = this.scale.width;
        const H = this.scale.height;
        const colW = W / 6;
        const tabH = 180;
        const cx = W / 2;

        const world = WORLDS[this.currentWorld];
        const stages = this.worldMap.getWorldStages(world.id);
        const nextStageId = stages.find(stage => stage.unlocked && !stage.stars)?.id || null;
        const padding = 24;
        const listH = H - tabH - padding * 2;
        const btnH = Math.floor(listH / stages.length) - 12;
        const btnW = W - 60;
        const startY = tabH + padding + btnH / 2;
        const spacing = btnH + 12;

        stages.forEach((stage, index) => {
            const isUnlocked = stage.unlocked;
            const isBoss = stage.isBoss;
            const isNext = stage.id === nextStageId;
            const ly = (startY + index * spacing) * scaleY;
            const bossLabel = String(stage.bossName || 'Boss').replace(/^[^\p{L}\p{N}]+/u, '').trim();

            const btn = document.createElement('button');
            const stageNum = parseInt(stage.id.replace('stage_', ''));
            btn.textContent = isBoss
                ? `BOSS · ${bossLabel} — ${stage.waveConfigs ? stage.waveConfigs.length + '波' : ''}`
                : `${stageNum}. ${stage.name}`;
            btn.className = 'stage-btn';
            btn.style.cssText = `
                position: absolute;
                left: ${((cx - btnW / 2)) * scaleX}px;
                top: ${ly - btnH * scaleY / 2}px;
                width: ${btnW * scaleX}px;
                height: ${btnH * scaleY}px;
                background: transparent;
                border: none;
                border-radius: 10px; color: transparent;
                font-size: 0;
                cursor: ${isUnlocked ? 'pointer' : 'default'};
                pointer-events: all;
                -webkit-tap-highlight-color: transparent;
            `;
            if (isUnlocked) {
                const fire = (e) => {
                    if (e.cancelable) e.preventDefault();
                    btn.style.opacity = '0.7';
                    setTimeout(() => {
                        this.removeWorldMapDOM();
                        if (isBoss) this.startBossStage(stage.id);
                        else this.startStage(stage.id);
                    }, 100);
                };
                btn.addEventListener('touchstart', fire, { passive: false });
                btn.addEventListener('click', fire);
            }
            this._wmOverlay.appendChild(btn);
        });
    }

    // ── 魔法學院冒險檔案：世界章節、進度與五區導覽 ──
    createTabs() {
        const W = this.scale.width;
        const headerH = 420;
        const cleanNames = ['魔法森林', '冰雪山脈', '熔岩洞窟', '黑暗城堡', '天空神殿'];
        const shortNames = ['森林', '冰雪', '熔岩', '暗城', '天空'];
        const roman = ['I', 'II', 'III', 'IV', 'V'];

        const header = this.add.graphics().setDepth(10);
        header.fillStyle(0x020b09, 0.985);
        header.fillRect(0, 0, W, headerH);
        header.fillStyle(0xcbbd7a, 0.13);
        header.fillRect(0, 232, W, 2);
        header.fillStyle(0x050f0d, 1);
        header.fillRect(0, headerH - 8, W, 8);

        // 返回是一個獨立控制，不再和世界分頁爭奪同一格空間。
        const backX = 112;
        const backY = 82;
        const backW = 176;
        const backH = 82;
        const backPanel = this.add.graphics().setDepth(11);
        const drawBack = (hover = false) => {
            backPanel.clear();
            backPanel.fillStyle(hover ? 0x18312b : 0x0c1d19, 1);
            backPanel.fillRoundedRect(backX - backW / 2, backY - backH / 2, backW, backH, 20);
            backPanel.lineStyle(2, hover ? 0xcbbd7a : 0x52685f, hover ? 0.95 : 0.7);
            backPanel.strokeRoundedRect(backX - backW / 2, backY - backH / 2, backW, backH, 20);
        };
        drawBack();
        this.add.text(backX, backY, '‹  返回', {
            fontSize: TYPE_SCALE.body, fontFamily: FONT, fontStyle: 'bold', color: UI_THEME.text
        }).setOrigin(0.5).setDepth(12);
        const backZone = this.add.zone(backX, backY, backW, backH)
            .setDepth(13).setInteractive({ useHandCursor: true });
        backZone.on('pointerdown', () => {
            window.getWordSystem().resetUsedWords();  // 返回主選單重置出題紀錄
            this.releaseWorldTextures();
            this.scene.start('MenuScene');
        });
        backZone.on('pointerover', () => drawBack(true));
        backZone.on('pointerout', () => drawBack(false));

        this.worldHeaderKicker = this.add.text(W / 2, 34, 'ADVENTURE  ARCHIVE  ·  WORLD  I', {
            fontSize: TYPE_SCALE.caption, fontFamily: LATIN_DISPLAY_FONT, color: UI_THEME.muted,
            letterSpacing: 6
        }).setOrigin(0.5).setDepth(12);
        this.worldHeaderTitle = this.add.text(W / 2, 112, cleanNames[this.currentWorld], {
            fontSize: '80px', fontFamily: DISPLAY_FONT, fontStyle: 'bold', color: UI_THEME.text,
            stroke: '#020706', strokeThickness: 2, align: 'center'
        }).setOrigin(0.5).setDepth(12);
        this.worldHeaderProgress = this.add.text(W / 2, 178, '', {
            fontSize: TYPE_SCALE.label, fontFamily: FONT, color: UI_THEME.textSoft, letterSpacing: 2
        }).setOrigin(0.5).setDepth(12);
        this.worldProgressTrack = this.add.graphics().setDepth(12);
        this.worldProgressFill = this.add.graphics().setDepth(13);

        const margin = 42;
        const gap = 18;
        const tabW = (W - margin * 2 - gap * 4) / 5;
        const tabH = 108;
        const tabY = 344;

        this.tabButtons = WORLDS.map((world, i) => {
            const x = margin + tabW / 2 + i * (tabW + gap);
            const panel = this.add.graphics().setDepth(11);
            let hovering = false;
            const render = (active) => {
                panel.clear();
                const fill = active ? world.btnColor : (hovering ? 0x163027 : 0x0b1916);
                panel.fillStyle(fill, active ? 0.86 : 1);
                panel.fillRoundedRect(x - tabW / 2, tabY - tabH / 2, tabW, tabH, 18);
                panel.lineStyle(active ? 3 : 1, active ? 0xcbbd7a : 0x53685f, active ? 1 : 0.72);
                panel.strokeRoundedRect(x - tabW / 2, tabY - tabH / 2, tabW, tabH, 18);
                if (active) {
                    panel.fillStyle(0xe0cf7f, 1);
                    panel.fillRoundedRect(x - tabW / 2 + 28, tabY + tabH / 2 - 8, tabW - 56, 5, 3);
                }
            };
            render(i === this.currentWorld);

            // 章數與名稱改為同一橫列，進度獨立置底，五個世界不再各自堆三行大字。
            const chapter = this.add.text(x - tabW * 0.22, tabY - 16, roman[i], {
                fontSize: TYPE_SCALE.micro, fontFamily: LATIN_DISPLAY_FONT, color: UI_THEME.muted,
                letterSpacing: 3
            }).setOrigin(0.5).setDepth(12);
            const label = this.add.text(x + tabW * 0.10, tabY - 16, shortNames[i], {
                fontSize: TYPE_SCALE.label, fontFamily: DISPLAY_FONT, fontStyle: 'bold', color: UI_THEME.textSoft,
                align: 'center'
            }).setOrigin(0.5).setDepth(12);

            const stages = this.worldMap.getWorldStages(world.id);
            const cleared = stages.filter(s => (this.worldMap.stageStars[s.id] || 0) > 0).length;
            const progressLabel = this.add.text(x, tabY + 30, `${cleared} / ${stages.length}`, {
                fontSize: TYPE_SCALE.micro, fontFamily: FONT,
                color: i === this.currentWorld ? UI_THEME.goldBright : UI_THEME.muted
            }).setOrigin(0.5).setDepth(12);

            const zone = this.add.zone(x, tabY, tabW, tabH)
                .setDepth(13).setInteractive({ useHandCursor: true });
            zone.on('pointerdown', () => this.switchWorld(i));
            zone.on('pointerover', () => {
                hovering = true;
                render(i === this.currentWorld);
            });
            zone.on('pointerout', () => {
                hovering = false;
                render(i === this.currentWorld);
            });

            return { panel, zone, chapter, label, progressLabel, render };
        });

        this.updateTabs();
    }

    // ── 地圖節點式關卡：沿插畫小路擺放 5 個精緻徽章節點 ──
    createStageButtons() {
        const W = this.scale.width;
        const H = this.scale.height;
        const world = WORLDS[this.currentWorld];
        const stages = this.worldMap.getWorldStages(world.id);
        const nextStageId = stages.find(stage => stage.unlocked && !stage.stars)?.id || null;

        // 由下往上沿著地圖蜿蜒小路通往上方神殿
        const nodeCoords = [
            { x: Math.round(W * 0.38), y: Math.round(H * 0.84) },
            { x: Math.round(W * 0.62), y: Math.round(H * 0.70) },
            { x: Math.round(W * 0.36), y: Math.round(H * 0.56) },
            { x: Math.round(W * 0.65), y: Math.round(H * 0.42) },
            { x: Math.round(W * 0.50), y: Math.round(H * 0.27) }
        ];

        // 繪製節點之間的蜿蜒路徑線
        const route = this.add.graphics().setDepth(3);
        for (let i = 0; i < stages.length - 1; i++) {
            const a = nodeCoords[i] || nodeCoords[nodeCoords.length - 1];
            const b = nodeCoords[i + 1] || nodeCoords[nodeCoords.length - 1];
            const segUnlocked = Boolean(stages[i + 1]?.unlocked);
            const ctrlX = (a.x + b.x) / 2 + (i % 2 === 0 ? 110 : -110);
            const ctrlY = (a.y + b.y) / 2;
            const curve = new Phaser.Curves.QuadraticBezier(
                new Phaser.Math.Vector2(a.x, a.y),
                new Phaser.Math.Vector2(ctrlX, ctrlY),
                new Phaser.Math.Vector2(b.x, b.y)
            );
            route.lineStyle(14, 0x05110e, 0.55);
            curve.draw(route, 24);
            route.lineStyle(6, segUnlocked ? 0xf0dc89 : 0x6f847b, segUnlocked ? 0.88 : 0.45);
            curve.draw(route, 24);
        }
        this.stageButtons.push(route);

        stages.forEach((stage, index) => {
            const pos = nodeCoords[index] || nodeCoords[nodeCoords.length - 1];
            const nx = pos.x;
            const ny = pos.y;
            const isUnlocked = stage.unlocked;
            const isBoss = stage.isBoss;
            const isNext = stage.id === nextStageId;
            const isCleared = stage.stars > 0;
            const bossLabel = String(stage.bossName || 'Boss').replace(/^[^\p{L}\p{N}]+/u, '').trim();
            const radius = isBoss ? 102 : 82;

            const fillColor = isBoss
                ? (isUnlocked ? 0x3b171d : 0x1a1618)
                : (isNext ? 0x1d4d3a : (isUnlocked ? 0x102921 : 0x111a17));
            const borderColor = isBoss
                ? (isUnlocked ? 0xff746b : 0x6c5156)
                : (isNext ? 0xf0dc89 : (isCleared ? 0x72d89b : 0x5c7469));

            // 下一關脈動外環
            if (isNext) {
                const pulseRing = this.add.circle(nx, ny, radius + 16, 0xf0dc89, 0.16)
                    .setStrokeStyle(4, 0xf0dc89, 0.85).setDepth(4);
                this.tweens.add({
                    targets: pulseRing,
                    scale: { from: 0.96, to: 1.18 },
                    alpha: { from: 0.9, to: 0.15 },
                    duration: 1100,
                    yoyo: true,
                    repeat: -1,
                    ease: 'Sine.easeInOut'
                });
                const nextBadge = this.add.text(nx, ny - radius - 26, 'NEXT', {
                    fontSize: '26px', fontFamily: LATIN_DISPLAY_FONT, fontStyle: 'bold',
                    color: '#231b08', backgroundColor: '#ffe27a', padding: { x: 14, y: 5 }
                }).setOrigin(0.5).setDepth(8);
                this.stageButtons.push(pulseRing, nextBadge);
            }

            const medallion = this.add.graphics().setDepth(5);
            let hovering = false;
            const renderNode = () => {
                medallion.clear();
                medallion.fillStyle(0x000000, 0.45);
                medallion.fillCircle(nx + 6, ny + 10, radius);
                medallion.fillStyle(hovering && isUnlocked ? fillColor + 0x0a100d : fillColor, 0.96);
                medallion.fillCircle(nx, ny, radius);
                medallion.lineStyle(isNext ? 6 : 4, borderColor, isUnlocked ? 0.98 : 0.72);
                medallion.strokeCircle(nx, ny, radius);
                medallion.lineStyle(2, 0xffffff, isUnlocked ? 0.18 : 0.06);
                medallion.strokeCircle(nx, ny, radius - 10);
            };
            renderNode();

            const stageNum = parseInt(stage.id.replace('stage_', ''));
            const coreLabel = isUnlocked
                ? (isBoss ? '👑' : String(stageNum).padStart(2, '0'))
                : '🔒';
            const coreText = this.add.text(nx, ny, coreLabel, {
                fontSize: isBoss ? '64px' : (isUnlocked ? '54px' : '46px'),
                fontFamily: LATIN_DISPLAY_FONT,
                fontStyle: 'bold',
                color: isNext ? '#ffe88c' : (isUnlocked ? '#ffffff' : '#8da199')
            }).setOrigin(0.5).setDepth(6);

            // 節點下方名牌（深色膠囊底，確保在淺綠地圖上依然清晰）
            const titleStr = isBoss ? `BOSS · ${bossLabel}` : stage.name;
            const subStr = isUnlocked
                ? ('★'.repeat(stage.stars) + '☆'.repeat(3 - stage.stars))
                : '未解鎖';
            const pillW = Math.max(250, titleStr.length * 42 + 64);
            const pillH = 104;
            const pillY = ny + radius + 62;
            const pillBg = this.add.graphics().setDepth(5);
            pillBg.fillStyle(0x05110e, 0.90);
            pillBg.fillRoundedRect(nx - pillW / 2, pillY - pillH / 2, pillW, pillH, 22);
            pillBg.lineStyle(2, borderColor, isUnlocked ? 0.75 : 0.42);
            pillBg.strokeRoundedRect(nx - pillW / 2, pillY - pillH / 2, pillW, pillH, 22);

            const nameText = this.add.text(nx, pillY - 20, titleStr, {
                fontSize: '36px', fontFamily: DISPLAY_FONT, fontStyle: 'bold',
                color: isBoss ? (isUnlocked ? '#ffb0aa' : '#a88990') : (isUnlocked ? '#f3efe1' : '#96aba2')
            }).setOrigin(0.5).setDepth(6);
            const subText = this.add.text(nx, pillY + 24, subStr, {
                fontSize: isUnlocked ? '34px' : '28px',
                fontFamily: isUnlocked ? LATIN_DISPLAY_FONT : FONT,
                color: isUnlocked ? UI_THEME.goldBright : UI_THEME.muted
            }).setOrigin(0.5).setDepth(6);

            const hitZone = this.add.zone(nx, ny + 34, Math.max(pillW, radius * 2), radius * 2 + pillH)
                .setInteractive({ useHandCursor: isUnlocked }).setDepth(9);

            if (isUnlocked) {
                hitZone.on('pointerdown', () => this.showStageIntro(stage));
                hitZone.on('pointerover', () => { hovering = true; renderNode(); });
                hitZone.on('pointerout', () => { hovering = false; renderNode(); });
            }

            this.stageButtons.push(medallion, coreText, pillBg, nameText, subText, hitZone);
        });
    }

    // ── 切換世界 Tab ──
    switchWorld(worldIndex) {
        if (worldIndex === this.currentWorld) return;
        if (this._loadingWorldTextures) return;

        const world = WORLDS[worldIndex] || WORLDS[0];
        const worldBgKey = `map_${world.id}`;
        const targetKeys = this.getWorldEnemyTextureKeys(worldIndex);
        if (!this.textures.exists(worldBgKey)) targetKeys.push(worldBgKey);
        const missingKeys = targetKeys.filter(key => !this.textures.exists(key));
        if (missingKeys.length > 0) {
            this._loadingWorldTextures = true;
            const loading = this.add.text(this.scale.width / 2, this.scale.height / 2, '正在準備世界地圖…', {
                fontSize: '48px', fontFamily: FONT, color: '#f2e8bd',
                backgroundColor: '#071715', padding: { x: 60, y: 34 }
            }).setOrigin(0.5).setDepth(450);
            missingKeys.forEach(key => {
                if (key.startsWith('map_') || key === 'worldmap_bg' || key.endsWith('_bg')) {
                    this.load.image(key, `assets/backgrounds/${key}.webp`);
                } else {
                    this.load.image(key, `assets/enemies/${key.replace('enemy_', '')}.webp`);
                }
            });
            this.load.once('complete', () => {
                loading.destroy();
                this._loadingWorldTextures = false;
                this.switchWorld(worldIndex);
            });
            this.load.start();
            return;
        }

        // 先銷毀引用舊紋理的圖片，再釋放 GPU 紋理；反過來會讓部分瀏覽器遺失文字與卡片。
        this.stageButtons.forEach(b => { if (b && b.destroy) b.destroy(); });
        this.stageButtons = [];
        this.releaseWorldTextures(targetKeys);
        this.currentWorld = worldIndex;

        // 切換各世界專屬底圖（無額外遮罩層）
        if (this.bgImage && this.textures.exists(worldBgKey)) {
            this.bgImage.setTexture(worldBgKey);
            this.bgImage.setDisplaySize(this.scale.width, this.scale.height - 412);
        }

        // 重繪關卡按鈕（Phaser 文字裝飾用）
        this.createStageButtons();

        // 更新 Tab 高亮（Phaser）
        this.updateTabs();

        // 更新 DOM tab 高亮 + 重建關卡 DOM 按鈕
        if (this._wmOverlay) {
            this._wmOverlay.querySelectorAll('button[data-tab-index]').forEach(btn => {
                const i = parseInt(btn.dataset.tabIndex);
                btn.style.border = i === this.currentWorld ? '3px solid #ffd700' : '2px solid #444';
            });
            this.buildStageDOMButtons();
        }
    }

    // ── 更新 Tab 高亮狀態 ──
    updateTabs() {
        const cleanNames = ['魔法森林', '冰雪山脈', '熔岩洞窟', '黑暗城堡', '天空神殿'];
        this.tabButtons.forEach(({ chapter, label, progressLabel, render }, i) => {
            const world = WORLDS[i];
            const active = i === this.currentWorld;
            render(active);
            chapter.setStyle({ color: active ? UI_THEME.goldBright : UI_THEME.muted });
            label.setStyle({ color: active ? UI_THEME.goldBright : UI_THEME.textSoft });

            const stages = this.worldMap.getWorldStages(world.id);
            const cleared = stages.filter(s => (this.worldMap.stageStars[s.id] || 0) > 0).length;
            progressLabel.setStyle({ color: active ? UI_THEME.goldBright : UI_THEME.muted });
            progressLabel.setText(`${cleared} / ${stages.length}`);
        });

        const current = WORLDS[this.currentWorld];
        const stages = this.worldMap.getWorldStages(current.id);
        const cleared = stages.filter(s => (this.worldMap.stageStars[s.id] || 0) > 0).length;
        const earnedStars = stages.reduce((sum, stage) => sum + (this.worldMap.stageStars[stage.id] || 0), 0);
        const progress = stages.length ? cleared / stages.length : 0;
        this.worldHeaderTitle.setText(cleanNames[this.currentWorld]);
        this.worldHeaderKicker.setText(`ADVENTURE  ARCHIVE  ·  WORLD  ${['I','II','III','IV','V'][this.currentWorld]}`);
        const difficultyName = { 1: '基礎', 2: '進階', 3: '挑戰' }[this.worldMap.difficulty] || '基礎';
        this.worldHeaderProgress.setText(`${difficultyName}進度  ${cleared} / ${stages.length}　·　星級  ${earnedStars} / ${stages.length * 3}`);
        this.worldProgressTrack.clear();
        this.worldProgressTrack.fillStyle(0x17251f, 1);
        this.worldProgressTrack.fillRoundedRect(this.scale.width / 2 - 280, 220, 560, 10, 5);
        this.worldProgressFill.clear();
        this.worldProgressFill.fillStyle(0xd8c984, 1);
        this.worldProgressFill.fillRoundedRect(this.scale.width / 2 - 280, 220, Math.max(8, 560 * progress), 10, 5);
    }

    createBackButton() {
        // 已整合進 createTabs 左側第一格，此方法保留但空實作
    }

    // ── 關卡介紹彈窗：故事 + 怪物預覽 + 出發按鈕 ──
    showStageIntro(stage) {
        const W = this.scale.width;
        const H = this.scale.height;
        const cx = W / 2;
        const cy = H / 2;
        const panelW = 1260;
        const panelH = 1540;
        const panelY = cy;
        const panelTop = panelY - panelH / 2;
        const panelBottom = panelY + panelH / 2;
        const introElements = [];

        const overlay = this.add.rectangle(cx, cy, W, H, 0x010807, 0.88)
            .setDepth(400).setInteractive();
        introElements.push(overlay);

        const panel = this.add.graphics().setDepth(401);
        const world = WORLDS.find(w => w.id === stage.world);
        const accentColor = world ? world.btnColor : 0x6f8d80;
        panel.fillStyle(0x000000, 0.34);
        panel.fillRoundedRect(cx - panelW / 2 + 10, panelTop + 14, panelW, panelH, 34);
        panel.fillStyle(0x071715, 0.99);
        panel.fillRoundedRect(cx - panelW / 2, panelTop, panelW, panelH, 34);
        panel.fillStyle(accentColor, 0.22);
        panel.fillRoundedRect(cx - panelW / 2, panelTop, panelW, 150, { tl: 34, tr: 34, bl: 0, br: 0 });
        panel.lineStyle(3, 0xcbbd7a, 0.86);
        panel.strokeRoundedRect(cx - panelW / 2, panelTop, panelW, panelH, 34);
        introElements.push(panel);

        const stageNum = parseInt(stage.id.replace('stage_', ''));
        const titleStr = stage.isBoss ? `Boss · ${stage.name}` : `第 ${stageNum} 關 · ${stage.name}`;
        const title = this.add.text(cx, panelTop + 78, titleStr, {
            fontSize: TYPE_SCALE.title, fontFamily: DISPLAY_FONT, fontStyle: 'bold', color: UI_THEME.text
        }).setOrigin(0.5).setDepth(402);
        introElements.push(title);

        const storyText = stage.story || '前方有敵人出沒，做好準備！';
        const story = this.add.text(cx, panelTop + 205, storyText, {
            fontSize: TYPE_SCALE.subheading, fontFamily: FONT, color: UI_THEME.textSoft,
            align: 'left', wordWrap: { width: panelW - 170 }, lineSpacing: 18
        }).setOrigin(0.5, 0).setDepth(402);
        introElements.push(story);

        const dividerY = panelTop + 545;
        const divider = this.add.graphics().setDepth(402);
        divider.lineStyle(2, 0xcbbd7a, 0.35);
        divider.beginPath(); divider.moveTo(cx - 485, dividerY); divider.lineTo(cx + 485, dividerY); divider.strokePath();
        introElements.push(divider);

        const enemyY = panelTop + 815;
        const enemyLabel = this.add.text(cx, panelTop + 605, '本關敵人', {
            fontSize: TYPE_SCALE.body, fontFamily: FONT, fontStyle: 'bold', color: UI_THEME.gold, letterSpacing: 2
        }).setOrigin(0.5).setDepth(402);
        introElements.push(enemyLabel);

        const enemyTypes = stage.waveConfigs
            ? [...new Set(stage.waveConfigs.flat().map(enemy => enemy.type))]
            : (stage.enemies || []).map(enemy => enemy.type);

        const enemyElements = [...new Set(enemyTypes
            .map(type => EnemyFactory.CONFIGS?.[type]?.element || stage.enemyElement)
            .filter(Boolean))];

        // 依怪物數量動態決定縮圖大小，並保留清楚名稱空間。
        const maxThumbW = Math.min(220, Math.floor((panelW - 140) / Math.max(enemyTypes.length, 1)) - 24);
        const thumbW = maxThumbW;
        const thumbH = 250;
        const gap = 24;
        const totalThumbW = enemyTypes.length * (thumbW + gap) - gap;
        let tx = cx - totalThumbW / 2 + thumbW / 2;

        enemyTypes.forEach(type => {
            const cfg = EnemyFactory.CONFIGS?.[type];
            const imgKey = 'enemy_' + type;
            if (this.textures.exists(imgKey)) {
                const thumb = this.add.image(tx, enemyY, imgKey)
                    .setOrigin(0.5).setDepth(402);
                const scale = Math.min(thumbW / thumb.width, thumbH / thumb.height);
                thumb.setDisplaySize(Math.round(thumb.width * scale), Math.round(thumb.height * scale));
                introElements.push(thumb);
            }
            const nameTag = this.add.text(tx, enemyY + thumbH / 2 + 38, cfg?.name || type, {
                fontSize: TYPE_SCALE.subheading, fontFamily: DISPLAY_FONT, fontStyle: 'bold', color: UI_THEME.text
            }).setOrigin(0.5, 0).setDepth(402);
            introElements.push(nameTag);
            tx += thumbW + gap;
        });

        const waveInfo = stage.isBoss
            ? `Boss 戰（${stage.waveConfigs?.length || 1} 波）`
            : `${stage.waveConfigs?.length || stage.waves || 1} 波${stage.mixedElements ? ' · 混合屬性' : ''}`;
        const waveLabel = this.add.text(cx, panelTop + 1085, `戰鬥波次  ·  ${waveInfo}`, {
            fontSize: TYPE_SCALE.body, fontFamily: FONT, color: UI_THEME.textSoft, letterSpacing: 1
        }).setOrigin(0.5).setDepth(402);
        introElements.push(waveLabel);

        const recommended = [...new Set(enemyElements.map(element => ELEMENT_WEAK[element]).filter(Boolean))];
        const charManager = window.getCharManager();
        const getStrategyState = () => {
            const party = charManager.getActiveParty();
            const partyElements = new Set(party.map(char => char.element));
            const missing = recommended.filter(element => !partyElements.has(element));
            const recommendationText = recommended.length
                ? `敵方弱點　${recommended.map(element => ELEMENT_LABELS[element]).join('、')}　${missing.length ? `｜缺少 ${missing.map(element => ELEMENT_LABELS[element]).join('、')}屬法師` : '｜隊伍已覆蓋'}`
                : '敵方弱點　無明顯屬性情報';
            return { party, missing, recommendationText };
        };
        let strategyState = getStrategyState();
        const strategyLabel = this.add.text(cx, panelTop + 1160, strategyState.recommendationText, {
            fontSize: TYPE_SCALE.body, fontFamily: FONT, fontStyle: 'bold',
            color: strategyState.missing.length ? '#ffb19f' : '#9ce6b5',
            backgroundColor: '#10251f', padding: { x: 28, y: 14 }
        }).setOrigin(0.5).setDepth(402);
        const partyLabel = this.add.text(cx, panelTop + 1230,
            `目前隊伍　${strategyState.party.map(char => `${ELEMENT_LABELS[char.element]}·${char.name}`).join('　')}`, {
            fontSize: TYPE_SCALE.subheading, fontFamily: FONT, color: UI_THEME.textSoft
        }).setOrigin(0.5).setDepth(402);
        introElements.push(strategyLabel, partyLabel);

        // 底部返回操作使用獨立頁尾，不可侵入主要按鈕的觸控區。
        const backBtn = this.add.text(cx, panelBottom - 24, '返回世界地圖', {
            fontSize: TYPE_SCALE.body, fontFamily: FONT, color: UI_THEME.muted
        }).setOrigin(0.5, 1).setDepth(403).setInteractive({ useHandCursor: true });
        introElements.push(backBtn);
        backBtn.on('pointerdown', () => introElements.forEach(el => el.destroy()));

        const btnY = panelTop + 1340;
        const stageActionH = 116;
        const recommendBtn = this.add.rectangle(cx - 330, btnY, 500, stageActionH, 0x17372e)
            .setStrokeStyle(2, 0x82b99d).setInteractive({ useHandCursor: true }).setDepth(402);
        const recommendBtnText = this.add.text(cx - 330, btnY, '套用推薦隊伍', {
            fontSize: TYPE_SCALE.body, fontFamily: DISPLAY_FONT, fontStyle: 'bold', color: '#bde8ce'
        }).setOrigin(0.5).setDepth(403);
        const goBtn = this.add.rectangle(cx + 300, btnY, 560, stageActionH, 0x315f4c)
            .setStrokeStyle(3, 0xd8c984).setInteractive({ useHandCursor: true }).setDepth(402);
        const goBtnText = this.add.text(cx + 300, btnY, '開始戰鬥', {
            fontSize: TYPE_SCALE.heading, fontFamily: DISPLAY_FONT, fontStyle: 'bold', color: UI_THEME.goldBright
        }).setOrigin(0.5).setDepth(403);
        introElements.push(recommendBtn, recommendBtnText, goBtn, goBtnText);

        recommendBtn.on('pointerover', () => recommendBtn.setFillStyle(0x245343));
        recommendBtn.on('pointerout', () => recommendBtn.setFillStyle(0x17372e));
        recommendBtn.on('pointerdown', () => {
            const unlocked = charManager.getAllCharacters().filter(char => char.unlocked);
            const preferred = [
                ...unlocked.filter(char => recommended.includes(char.element)).map(char => char.id),
                'marina', 'flora', 'volt', 'ember', 'shadow'
            ];
            charManager.applyPartyPreset(preferred);
            strategyState = getStrategyState();
            strategyLabel.setText(strategyState.recommendationText)
                .setColor(strategyState.missing.length ? '#ffb19f' : '#9ce6b5');
            partyLabel.setText(`目前隊伍　${strategyState.party.map(char => `${ELEMENT_LABELS[char.element]}·${char.name}`).join('　')}`);
            recommendBtnText.setText('已套用推薦隊伍');
        });

        goBtn.on('pointerover', () => goBtn.setFillStyle(0x41745f));
        goBtn.on('pointerout', () => goBtn.setFillStyle(0x315f4c));
        goBtn.on('pointerdown', () => {
            introElements.forEach(el => el.destroy());
            if (stage.isBoss) this.startBossStage(stage.id);
            else this.startStage(stage.id);
        });
    }

    startStage(stageId) {
        console.log(`[WorldMap] 開始關卡：${stageId}`);
        // 真實 iPhone WebKit 在世界地圖已解碼多張怪物縮圖後，直接切換大型 Canvas
        // 場景可能停在上一幀。以全新頁面載入關卡，先釋放地圖紋理與記憶體。
        if (MATCH3_IS_IOS) {
            const battleUrl = new URL(window.location.href);
            battleUrl.searchParams.set('safe', '1');
            battleUrl.searchParams.set('stage', stageId);
            battleUrl.searchParams.set('v', '20260822-23');
            window.location.assign(battleUrl.toString());
            return;
        }
        // 不在仍有圖片引用時移除紋理。戰鬥場景可直接沿用同世界素材，避免 WebGL 留在半毀損上一幀。
        this.input.enabled = false;
        this.scene.start('BattleScene', { stageId: stageId });
    }

    startBossStage(stageId) {
        const cx = this.scale.width / 2;
        const warning = this.add.text(cx, this.scale.height / 2, '⚠️ Boss戰！', {
            fontSize: '96px', fontFamily: DISPLAY_FONT, color: UI_THEME.danger,
            stroke: '#000000', strokeThickness: 6
        }).setOrigin(0.5).setAlpha(0).setDepth(50);

        this.tweens.add({
            targets: warning, alpha: 1, duration: 300, yoyo: true, repeat: 2,
            onComplete: () => {
                warning.destroy();
                this.startStage(stageId);
            }
        });
    }
}
