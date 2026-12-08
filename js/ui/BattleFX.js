// ============================================
// 英文單字魔法師 - 戰鬥視覺、卡片與教學特效
// ============================================
(function () {
    class BattleFXMixin {
    _createAmbientEffects(worldId) {
        if (window.ThreeVFX?.setAmbient(this, worldId || 'forest')) {
            return;
        }
        const palettes = {
            forest: 0x8bea96, ice: 0xb8eaff, lava: 0xff8a42,
            castle: 0xb987ff, heaven: 0xffef9a
        };
        const color = palettes[worldId] || 0xa9f0d0;
        const count = getEffectsMode() === 'compact' ? 4 : 9;
        for (let i = 0; i < count; i++) {
            const mote = this.add.circle(
                Phaser.Math.Between(40, this.scale.width - 40),
                Phaser.Math.Between(190, this.scale.height - 80),
                Phaser.Math.Between(2, 6), color, 0.12
            ).setDepth(0);
            this.tweens.add({
                targets: mote,
                x: mote.x + Phaser.Math.Between(-70, 70),
                y: mote.y - Phaser.Math.Between(90, 220),
                alpha: { from: 0.08, to: 0.35 },
                duration: Phaser.Math.Between(4500, 8000),
                delay: i * 240, yoyo: true, repeat: -1,
                ease: 'Sine.easeInOut'
            });
        }
    }

    showTutorial(force = false) {
        if (document.getElementById('match3-tutorial')) return;
        this.pauseCountdown();
        if (this.board) this.board.disable();

        const slides = [
            {
                icon: '💎', title: '拖曳寶石，排成三顆',
                body: '把寶石拖向相鄰的一格。橫向或直向連成 3 顆以上就會消除；停頓時，棋盤會提示一組可行步數。'
            },
            {
                icon: '📖', title: '累積單字魔力，再施放法術',
                body: '一般消除會立刻攻擊並累積單字魔力；魔力集滿後才出英文題目。答對會施放完整法術，連續答對還能提高傷害。'
            },
            {
                icon: '🎯', title: '選目標、利用屬性弱點',
                body: '敵人超過一隻時，可以直接點卡牌鎖定目標。留意卡牌上的弱點；四連與五連還會生成特殊寶石。'
            },
            {
                icon: '◆', title: '先看職能，再決定集火順序',
                body: '強攻會提高反擊威力，護衛會替其他敵人減傷，支援會在敵方行動後治療。不同屬性的敵人也有各自弱點。'
            },
            {
                icon: '✦', title: '每波保留一次主動技能',
                body: '畫面下方是目前主法師的主動技能，每波只能使用一次。可留到危急時治療、延長倒數，或在集火 Boss 前施加破綻。'
            }
        ];
        let index = 0;
        const overlay = document.createElement('div');
        overlay.id = 'match3-tutorial';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.style.cssText = `position:fixed;inset:0;z-index:10000;background:rgba(3,10,15,.94);display:flex;align-items:center;justify-content:center;padding:24px;font-family:${FONT};color:${UI_THEME.text};`;
        overlay.innerHTML = `
            <div style="width:min(520px,92vw);background:linear-gradient(160deg,#10251f,#030b09);border:2px solid ${UI_THEME.gold};border-radius:24px;padding:28px 24px;text-align:center;box-shadow:0 24px 80px #000;">
                <div id="tutorial-progress" style="color:${UI_THEME.muted};font-size:15px;font-weight:700;letter-spacing:.12em;"></div>
                <div id="tutorial-icon" style="font-size:64px;margin:10px 0;"></div>
                <div id="tutorial-title" style="font-family:${DISPLAY_FONT};font-size:30px;font-weight:700;color:${UI_THEME.goldBright};margin-bottom:14px;"></div>
                <div id="tutorial-body" style="font-size:20px;line-height:1.7;color:${UI_THEME.textSoft};min-height:134px;"></div>
                <button id="tutorial-next" style="width:100%;min-height:54px;border:1px solid ${UI_THEME.gold};border-radius:14px;background:#24543f;color:${UI_THEME.text};font-family:${DISPLAY_FONT};font-size:22px;font-weight:700;margin-top:18px;">下一步</button>
                <button id="tutorial-skip" style="border:0;background:transparent;color:${UI_THEME.muted};font-size:16px;padding:16px 22px 4px;">略過教學</button>
            </div>`;
        document.body.appendChild(overlay);

        const render = () => {
            const slide = slides[index];
            overlay.querySelector('#tutorial-progress').textContent = `新手教學  ${index + 1} / ${slides.length}`;
            overlay.querySelector('#tutorial-icon').textContent = slide.icon;
            overlay.querySelector('#tutorial-title').textContent = slide.title;
            overlay.querySelector('#tutorial-body').textContent = slide.body;
            overlay.querySelector('#tutorial-next').textContent = index === slides.length - 1 ? '開始戰鬥！' : '下一步';
        };
        const close = () => {
            localStorage.setItem('match3TutorialV2', 'done');
            overlay.remove();
            if (this.gameState === 'playing') {
                if (this.board) { this.board.forceUnlock(); this.board.enable(); }
                this.resetCountdown();
                this.resumeCountdown();
            }
        };
        overlay.querySelector('#tutorial-next').addEventListener('click', () => {
            if (index < slides.length - 1) { index++; render(); }
            else close();
        });
        overlay.querySelector('#tutorial-skip').addEventListener('click', close);
        this.events.once('shutdown', () => overlay.remove());
        render();
    }

    // ── 建立角色/怪物卡片（卡牌風格）──
    createCharCard(x, y, char, isEnemy = false, scale = 1) {
        // 放大卡牌，和棋盤形成更均衡的「敵方—行動—我方」層次。
        const w = Math.round(BATTLE_LAYOUT.cardW * scale);
        const h = Math.round(BATTLE_LAYOUT.cardH * scale);
        const colors = ELEMENT_COLORS[char.element] || ELEMENT_COLORS['null'];

        // 背景：敵我陣營框色分明，屬性色保留在內框與資訊區。
        const bg = this.add.graphics().setDepth(5);
        const borderColor = Phaser.Display.Color.HexStringToColor(colors.border).color;
        const bgColor = Phaser.Display.Color.HexStringToColor(colors.bg).color;
        const roleColor = isEnemy ? 0xe05b5b : 0x5ad879;

        bg.fillStyle(0x000000, 0.40);
        bg.fillRoundedRect(x - w / 2 + 7, y - h / 2 + 10, w, h, 16);

        // 統一敵我卡片的底部資訊區。小尺寸敵人卡若只按比例縮放，名稱與
        // 血條會被擠到外框底端；設定最低高度後，單隻與多隻敵人都能對齊。
        const footerH = Math.max(82, Math.round(h * 0.25));
        const imgAreaH = h - footerH;
        bg.fillStyle(isEnemy ? 0x160b0c : 0x07130e, 0.96);
        bg.fillRoundedRect(x - w / 2, y - h / 2, w, imgAreaH, { tl: 14, tr: 14, bl: 0, br: 0 });

        // 資訊區屬性色底（下方 25%）
        bg.fillStyle(bgColor, 0.92);
        bg.fillRoundedRect(x - w / 2, y - h / 2 + imgAreaH, w, h - imgAreaH, { tl: 0, tr: 0, bl: 14, br: 14 });

        // 外框：紅色表示敵方、綠色表示我方；內側屬性色仍可辨識元素。
        bg.lineStyle(Math.max(4, Math.round(5 * scale)), roleColor, 0.96);
        bg.strokeRoundedRect(x - w / 2, y - h / 2, w, h, 14);
        bg.lineStyle(Math.max(2, Math.round(2 * scale)), borderColor, 0.78);
        bg.strokeRoundedRect(x - w / 2 + 6, y - h / 2 + 6, w - 12, h - 12, 10);

        // 圖片（佔卡片上方，保持 3:4 比例）— depth 10
        const imgW = w - Math.round(20 * scale);
        const imgHMax = imgAreaH - Math.round(20 * scale);  // 限制圖片不超出圖片區
        const imgH = Math.min(Math.round(imgW * 4 / 3), imgHMax);
        const imgKey = isEnemy ? 'enemy_' + (char.type || char.id) : 'char_' + (char.id || 'apprentice');
        const imgY = y - h / 2 + imgH / 2 + Math.round(10 * scale);
        let sprite;
        if (this.textures.exists(imgKey)) {
            sprite = this.add.image(x, imgY, imgKey)
                .setOrigin(0.5)
                .setDepth(10);
            // 保持寬高比，fit 在 imgW × imgH 範圍內
            const sRatio = sprite.width / sprite.height;
            const tRatio = imgW / imgH;
            if (sRatio > tRatio) {
                sprite.setDisplaySize(imgW, Math.round(imgW / sRatio));
            } else {
                sprite.setDisplaySize(Math.round(imgH * sRatio), imgH);
            }
        } else {
            sprite = this.add.text(x, imgY, char.emoji || '❓', {
                fontSize: `${Math.round(80 * scale)}px`
            }).setOrigin(0.5).setDepth(10);
        }

        // 分隔線 — depth 11
        const lineY = y - h / 2 + imgAreaH;
        const line = this.add.graphics().setDepth(11);
        line.lineStyle(1, Phaser.Display.Color.HexStringToColor(colors.border).color, 0.6);
        line.lineBetween(x - w / 2 + 8, lineY, x + w / 2 - 8, lineY);

        // 名稱列 — depth 11
        const nameText = this.add.text(x, lineY + 6, char.name, {
            fontSize: `${Math.max(30, Math.round(38 * scale))}px`,
            fontFamily: FONT,
            fontStyle: 'bold',
            color: '#f4f1e8',
            stroke: '#000000',
            strokeThickness: Math.max(2, Math.round(3 * scale)),
        }).setOrigin(0.5, 0).setDepth(11);
        const maxNameWidth = w - Math.round(18 * scale);
        if (nameText.width > maxNameWidth) nameText.setScale(maxNameWidth / nameText.width);

        // 底部 HP 條與數值 — depth 12/13/14
        let hpBarBg = null, hpBarTrail = null, hpBarFill = null;
        const hpY = y + h / 2 - 20;
        const hpW = w - 24;
        hpBarBg = this.add.rectangle(x, hpY, hpW, 24, 0x242c29).setOrigin(0.5).setDepth(12);
        hpBarTrail = this.add.rectangle(x - hpW / 2, hpY, hpW, 20, 0xffc84a)
            .setOrigin(0, 0.5).setDepth(12);
        const hpColor = isEnemy ? 0xff4444 : 0x44ff44;
        hpBarFill = this.add.rectangle(x - hpW / 2, hpY, hpW, 20, hpColor).setOrigin(0, 0.5).setDepth(13);
        const initMaxHp = Math.max(1, Math.round(Number(char.maxHp) || 100));
        const initHp = Math.max(0, Math.round(Number(isEnemy ? char.hp : (char.currentHp ?? char.maxHp)) ?? initMaxHp));
        const hpText = this.add.text(x, hpY, `${initHp} / ${initMaxHp}`, {
            fontSize: `${Math.max(18, Math.round(22 * scale))}px`,
            fontFamily: FONT,
            fontStyle: 'bold',
            color: '#ffffff',
            stroke: '#000000',
            strokeThickness: Math.max(3, Math.round(4 * scale))
        }).setOrigin(0.5).setDepth(14);

        let weaknessText = null;
        let roleText = null;
        if (isEnemy) {
            const role = char.role || window.Match3Strategy?.getRole(char.type);
            if (role) {
                roleText = this.add.text(
                    x - w / 2 + Math.round(8 * scale),
                    y - h / 2 + Math.round(8 * scale),
                    role.label,
                    {
                        fontSize: `${Math.max(22, Math.round(32 * scale))}px`, fontFamily: FONT,
                        fontStyle: 'bold', color: role.color || '#ffffff', backgroundColor: '#07110edd',
                        padding: { x: Math.round(9 * scale), y: Math.round(6 * scale) }
                    }
                ).setOrigin(0, 0).setDepth(14);
            }
            // 混合屬性關卡必須依這一張敵人卡顯示弱點，不能沿用世界屬性。
            const weakness = ELEMENT_WEAK[char.element] || null;
            if (weakness) {
                weaknessText = this.add.text(
                    x + w / 2 - Math.round(8 * scale),
                    y - h / 2 + Math.round(8 * scale),
                    `弱點 ${ELEMENT_EMOJI[weakness] || ''}`,
                    {
                        fontSize: `${Math.max(24, Math.round(34 * scale))}px`, fontFamily: FONT,
                        fontStyle: 'bold',
                        color: '#fff5bd', backgroundColor: '#5a221fcc',
                        padding: { x: Math.round(9 * scale), y: Math.round(6 * scale) }
                    }
                ).setOrigin(1, 0).setDepth(14);
            }
        }

        return { bg, sprite, line, nameText, hpBarBg, hpBarTrail, hpBarFill, hpText, weaknessText, roleText, x, y, w, h };
    }

    animateCardEntrance(card, index = 0) {
        if (!card) return;
        const targets = [card.bg, card.sprite, card.line, card.nameText, card.hpBarBg, card.hpBarTrail, card.hpBarFill, card.hpText, card.weaknessText, card.roleText].filter(Boolean);
        // 卡框、名稱與血條必須立即可見。iOS Safari 上把 Graphics、Text、Image
        // 混在同一個透明度 tween，偶爾會停留在 alpha=0。
        targets.forEach(target => target.setAlpha?.(1));
        if (!card.sprite) return;
        const spriteBaseY = card.sprite.y;
        card.sprite.y = spriteBaseY + 14;
        this.tweens.add({
            targets: card.sprite, y: spriteBaseY, duration: 320,
            delay: index * 80, ease: 'Back.easeOut',
            onComplete: () => {
                if (getEffectsMode() === 'full' && card.sprite?.active) {
                    this.tweens.add({
                        targets: card.sprite, y: card.sprite.y - 4,
                        duration: 1600 + index * 110, yoyo: true, repeat: -1,
                        ease: 'Sine.easeInOut'
                    });
                }
            }
        });
    }

    // 位置安全的卡片受擊效果：保留晃動，但每一幀都由固定基準座標計算。
    // 完成、中斷與延遲保險檢查都會復位，避免連續命中累加 Graphics.x。
    shakeCard(card) {
        if (!card) return;
        if (card._shakeTween) {
            card._shakeTween.stop();
            card._shakeTween = null;
        }

        const movable = [
            card.bg, card.sprite, card.line, card.nameText,
            card.hpBarBg, card.hpBarTrail, card.hpBarFill, card.hpText, card.weaknessText, card.roleText
        ].filter(Boolean);
        const baseline = movable.map(target => ({ target, x: target.x }));
        const shakeToken = Symbol('card-shake');
        card._shakeToken = shakeToken;
        const offsets = [0, -12, 10, -8, 6, -3, 0];

        const restorePosition = () => {
            if (card._shakeToken !== shakeToken) return;
            baseline.forEach(({ target, x }) => {
                if (target && target.active !== false) target.x = x;
            });
            card._shakeTween = null;
        };

        card._shakeTween = this.tweens.addCounter({
            from: 0,
            to: offsets.length - 1,
            duration: 400,
            ease: 'Sine.easeOut',
            onUpdate: tween => {
                const step = Phaser.Math.Clamp(Math.round(tween.getValue()), 0, offsets.length - 1);
                const dx = offsets[step];
                baseline.forEach(({ target, x }) => {
                    if (target && target.active !== false) target.x = x + dx;
                });
            },
            onComplete: restorePosition,
            onStop: restorePosition
        });

        // 即使 tween 被其他流程清除，也在動畫預定結束後再核對一次座標。
        this.time.delayedCall(460, restorePosition);

        const flash = this.add.graphics().setDepth(16);
        flash.fillStyle(0xffffff, 0.30);
        flash.fillRoundedRect(card.x - card.w / 2, card.y - card.h / 2, card.w, card.h, 14);
        flash.lineStyle(6, 0xffe58a, 0.95);
        flash.strokeRoundedRect(card.x - card.w / 2, card.y - card.h / 2, card.w, card.h, 14);

        this.tweens.add({
            targets: flash,
            alpha: 0,
            duration: 320,
            ease: 'Cubic.easeOut',
            onComplete: () => flash.destroy()
        });
    }

    // 砍劈動畫（優先使用 Three.js 3D 紅色光刃斬擊，安全降級為 CSS 紅色刀痕）
    // level: 'light' | 'normal' | 'heavy' | 'fatal'
    // 特效範圍以目標螢幕座標為中心，依等級由小到大
    showSlashEffect(x, y, level = 'normal', isFatal = false) {
        if (window.ThreeVFX?.playRedSlash(this, x, y, isFatal ? 'fatal' : level)) {
            return;
        }
        // 把 Phaser 邏輯座標轉成螢幕像素座標（考慮 FIT 縮放 + 置中 letterbox）
        const canvas = document.querySelector('#game-container canvas');
        let pxX = window.innerWidth * 0.5;
        let pxY = window.innerHeight * 0.45;
        if (canvas) {
            const rect = canvas.getBoundingClientRect();
            // Phaser FIT 模式：等比縮放，可能有上下或左右黑邊
            const scaleX = rect.width  / this.scale.width;
            const scaleY = rect.height / this.scale.height;
            const scale  = Math.min(scaleX, scaleY);  // FIT 取最小，確保不超出
            // canvas 在視窗中的實際繪圖區域偏移（置中）
            const drawW = this.scale.width  * scale;
            const drawH = this.scale.height * scale;
            const offsetX = rect.left + (rect.width  - drawW) / 2;
            const offsetY = rect.top  + (rect.height - drawH) / 2;
            pxX = offsetX + x * scale;
            pxY = offsetY + y * scale;
        }

        // ── 等級設定：斜線數量、寬度、偏移範圍、閃光半徑 ──
        const cfg = {
            // [lineClass, slashWidth, flashRadius, shakeEnabled, shockwaveCount, shardCount]
            light:  { cls: '',       sw: 120, fr: 50,  shake: false, rings: 0, shards: 0,
                      defs: [{ angle: -25, dx: 0,  dy: 0,  delay: 0 }] },
            normal: { cls: '',       sw: 180, fr: 80,  shake: false, rings: 1, shards: 0,
                      defs: [{ angle: -28, dx: -5, dy: -10, delay: 0 }, { angle: 20, dx: 5, dy: 10, delay: 70 }, { angle: -48, dx: 0, dy: -25, delay: 140 }] },
            heavy:  { cls: 'heavy',  sw: 260, fr: 120, shake: true,  rings: 2, shards: 0,
                      defs: [{ angle: -30, dx: -8, dy: -15, delay: 0 }, { angle: 18, dx: 8, dy: 12, delay: 55 }, { angle: -50, dx: 0, dy: -35, delay: 110 }, { angle: 35, dx: 5, dy: 20, delay: 165 }, { angle: -65, dx: -5, dy: 5, delay: 220 }] },
            fatal:  { cls: 'fatal',  sw: 340, fr: 160, shake: true,  rings: 3, shards: 16,
                      defs: [{ angle: -30, dx: -8, dy: -15, delay: 0 }, { angle: 18, dx: 8, dy: 12, delay: 55 }, { angle: -50, dx: 0, dy: -35, delay: 110 }, { angle: 35, dx: 5, dy: 20, delay: 165 }, { angle: -65, dx: -5, dy: 5, delay: 220 }] },
        };
        const c = cfg[level] || cfg.normal;
        const fullEffects = getEffectsMode() === 'full';
        const slashDefs = fullEffects ? c.defs : c.defs.slice(0, level === 'light' ? 1 : 2);
        const ringCount = fullEffects ? c.rings : Math.min(1, c.rings);
        const shardCount = fullEffects ? c.shards : Math.min(4, c.shards);

        // ── 斜線（以目標為中心）──
        const wrap = document.createElement('div');
        wrap.className = 'slash-container';
        slashDefs.forEach(({ angle, dx, dy, delay }) => {
            const line = document.createElement('div');
            line.className = c.cls ? `slash-line ${c.cls}` : 'slash-line';
            line.setAttribute('style', [
                `left: ${pxX + dx}px`,
                `top:  ${pxY + dy}px`,
                `--angle: ${angle}deg`,
                `--sw: ${c.sw}px`,
                `animation-delay: ${delay}ms`,
            ].join('; '));
            wrap.appendChild(line);
        });
        document.body.appendChild(wrap);

        // ── 局部圓形閃光 ──
        const flash = document.createElement('div');
        flash.className = 'local-flash';
        const flashColor = (level === 'heavy' || level === 'fatal')
            ? `rgba(255,255,255,${fullEffects ? 0.55 : 0.28})`
            : `rgba(255,80,0,${fullEffects ? 0.45 : 0.24})`;
        flash.setAttribute('style', [
            `left: ${pxX}px`, `top: ${pxY}px`,
            `width: ${c.fr * 2}px`, `height: ${c.fr * 2}px`,
            `background: radial-gradient(circle, ${flashColor} 0%, transparent 70%)`,
        ].join('; '));
        document.body.appendChild(flash);

        // ── 重擊：畫面抖動 ──
        if (c.shake && fullEffects) {
            document.body.classList.add('screen-shake');
            setTimeout(() => document.body.classList.remove('screen-shake'), 400);
        }

        // ── 波紋（以目標為中心）──
        const ringColors = ['rgba(255,100,0,0.65)', 'rgba(255,180,0,0.45)', 'rgba(255,255,200,0.3)'];
        for (let i = 0; i < ringCount; i++) {
            const ring = document.createElement('div');
            ring.className = 'shockwave';
            const sz = 60 + i * 55;
            ring.setAttribute('style', [
                `left: ${pxX}px`, `top: ${pxY}px`,
                `width: ${sz}px`, `height: ${sz}px`,
                `border: 3px solid ${ringColors[i]}`,
                `animation-delay: ${i * 75}ms`,
            ].join('; '));
            document.body.appendChild(ring);
            setTimeout(() => ring.parentNode && ring.parentNode.removeChild(ring), 650 + i * 75);
        }

        // ── 致命破碎粒子（從目標噴射）──
        if (shardCount > 0) {
            const shardColors = ['#ff4444','#ff8800','#ffdd00','#ffffff','#ff2200'];
            for (let i = 0; i < shardCount; i++) {
                const shard = document.createElement('div');
                shard.className = 'shard';
                const ang = (Math.PI * 2 / shardCount) * i + Math.random() * 0.5;
                const dist = 50 + Math.random() * 80;   // 距離縮小，集中在目標周圍
                const sx = Math.cos(ang) * dist;
                const sy = Math.sin(ang) * dist;
                const w = 5 + Math.random() * 9;
                const h = 3 + Math.random() * 5;
                shard.setAttribute('style', [
                    `left: ${pxX}px`, `top: ${pxY}px`,
                    `width: ${w}px`, `height: ${h}px`,
                    `background: ${shardColors[i % shardColors.length]}`,
                    `--sx: ${sx}px`, `--sy: ${sy}px`,
                    `--sr: ${Math.random() * 360}deg`,
                    `animation-delay: ${Math.random() * 80}ms`,
                ].join('; '));
                document.body.appendChild(shard);
                setTimeout(() => shard.parentNode && shard.parentNode.removeChild(shard), 850);
            }
        }

        // ── 清除 ──
        const totalDur = (level === 'heavy' || level === 'fatal') ? 1000 : 800;
        setTimeout(() => {
            if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
            if (flash.parentNode) flash.parentNode.removeChild(flash);
        }, totalDur);
    }

    // 角色受傷數字（停留較久，更醒目）
    showCharDamageNumber(x, y, damage) {
        const dmgText = this.add.text(x, y - 40, `-${damage}`, {
            fontSize: '64px', fontFamily: FONT, color: '#ff4444',
            stroke: '#000000', strokeThickness: 4
        }).setOrigin(0.5).setDepth(200);

        // 先放大彈出，再緩慢上飄消失
        dmgText.setScale(0.3);
        this.tweens.add({
            targets: dmgText,
            scale: 1.2,
            duration: 150,
            ease: 'Back.easeOut',
            onComplete: () => {
                this.tweens.add({
                    targets: dmgText,
                    scale: 1.0,
                    y: y - 160,
                    alpha: 0,
                    duration: 1200,
                    delay: 500,
                    ease: 'Power1',
                    onComplete: () => dmgText.destroy()
                });
            }
        });
    }

    // 讓卡片變灰（死亡角色用）
    setCardDead(card) {
        if (!card) return;
        if (card.bg) card.bg.setAlpha(0.4);
        if (card.sprite) card.sprite.setAlpha(0.35).setTint(0x888888);
        if (card.nameText) card.nameText.setAlpha(0.4);
        if (card.line) card.line.setAlpha(0.3);
        if (card.hpBarTrail) card.hpBarTrail.setAlpha(0.25);
        if (card.hpText) card.hpText.setAlpha(0.45);
        if (card.weaknessText) card.weaknessText.setAlpha(0.2);
        if (card.roleText) card.roleText.setAlpha(0.2);
    }

    showWaveAnnouncement(waveNum, onDone) {
        // 同一時間只允許一個波次公告；殘留公告先安全收尾。
        if (this._finishWaveAnnouncement) this._finishWaveAnnouncement();
        const cx = this.scale.width / 2;
        const cy = this.scale.height / 2;
        const total = this.totalWaves || 1;
        if (typeof SFX !== 'undefined' && SFX.wave) SFX.wave(Boolean(this.stageData?.isBoss));
        window.ThreeVFX?.playWaveSummon(
            this,
            this.stageData?.world || 'forest',
            cx,
            BATTLE_LAYOUT.enemyY,
            Boolean(this.stageData?.isBoss && waveNum === total)
        );

        // 鎖棋盤
        if (this.board) this.board.disable();

        // 暗化戰場並使用獨立面板，避免波次文字被寶石與角色卡片吃掉對比。
        const veil = this.add.rectangle(cx, cy, this.scale.width, this.scale.height, 0x020807, 0.68)
            .setDepth(298).setAlpha(0);
        const panel = this.add.graphics();
        panel.fillStyle(0x071715, 0.98);
        panel.fillRoundedRect(-510, -190, 1020, 380, 36);
        panel.lineStyle(5, 0xd8c984, 0.95);
        panel.strokeRoundedRect(-510, -190, 1020, 380, 36);
        panel.lineStyle(2, 0x6f947f, 0.7);
        panel.lineBetween(-390, -52, 390, -52);

        const eyebrow = this.add.text(0, -112, `WAVE  ${waveNum}  /  ${total}`, {
            fontSize: '48px', fontFamily: LATIN_DISPLAY_FONT, fontStyle: 'bold',
            color: UI_THEME.goldBright, letterSpacing: 6
        }).setOrigin(0.5);
        const title = this.add.text(0, 30, `第 ${waveNum} 波來襲`, {
            fontSize: '104px', fontFamily: DISPLAY_FONT, fontStyle: 'bold', color: '#ffffff',
            stroke: '#000000', strokeThickness: 8
        }).setOrigin(0.5);
        const hint = this.add.text(0, 132, '準備迎戰', {
            fontSize: '44px', fontFamily: FONT, fontStyle: 'bold', color: '#d8e7df', letterSpacing: 4
        }).setOrigin(0.5);
        const announcement = this.add.container(cx, cy, [panel, eyebrow, title, hint])
            .setDepth(300).setAlpha(0).setScale(0.84);

        let finished = false;
        let nativeFallback = null;
        const finish = () => {
            if (finished) return;
            finished = true;
            if (nativeFallback !== null) window.clearTimeout(nativeFallback);
            this._waveAnnouncementNativeTimer = null;
            this._finishWaveAnnouncement = null;
            this.tweens.killTweensOf(veil);
            this.tweens.killTweensOf(announcement);
            if (veil.active) veil.destroy();
            if (announcement.active) announcement.destroy(true);
            if (!this.sys?.isActive()) return;
            if (this.board) { this.board.forceUnlock(); this.board.enable(); }
            if (onDone) onDone();
        };
        this._finishWaveAnnouncement = finish;

        this.tweens.add({
            targets: [veil, announcement],
            alpha: 1,
            scale: 1,
            duration: 360,
            ease: 'Back.easeOut'
        });
        // 顯示與退場採獨立排程，不再把收尾綁死在 tween onComplete。
        this.time.delayedCall(1660, () => {
            if (finished || !announcement.active) return;
            this.tweens.add({
                targets: [veil, announcement], alpha: 0, scale: 0.96,
                duration: 460, ease: 'Sine.easeIn'
            });
        });
        this.time.delayedCall(2160, finish);
        // Phaser 場景時鐘若在 iOS 極端掉幀時停住，原生計時器仍會負責清除殘影。
        nativeFallback = window.setTimeout(finish, 3200);
        this._waveAnnouncementNativeTimer = nativeFallback;
    }

    // ── 倒數計時器：依難度給 12 / 10 / 8 秒 ──
    }

    for (const key of Object.getOwnPropertyNames(BattleFXMixin.prototype)) {
        if (key !== 'constructor') {
            BattleScene.prototype[key] = BattleFXMixin.prototype[key];
        }
    }
})();
