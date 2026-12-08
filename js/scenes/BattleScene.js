// ============================================
// 戰鬥場景
// ============================================
class BattleScene extends Phaser.Scene {
    constructor() {
        super({ key: 'BattleScene' });
    }

    init(data) {
        this.stageId = data.stageId || 'stage_1';
        this.stageData = LEVEL_DATA.stages.find(s => s.id === this.stageId);
        
        // 如果找不到關卡資料，回到世界地圖
        if (!this.stageData) {
            console.error(`[Battle] 找不到關卡資料：${this.stageId}`);
            this._invalidStage = true;
            return;
        }
        this._invalidStage = false;
        
        this.charManager = window.getCharManager();
        this.rewardSystem = new RewardSystem(this.charManager);
        const char = this.charManager.getCurrentCharacter();
        
        this.playerChar = char;
        
        // 初始化多角色戰鬥 HP
        this.charManager.initBattleHp();
        
        // 取得全隊（已解鎖角色）
        this.party = this.charManager.getActiveParty();
        
        // 每次進關都重置 board，防止殘留參考導致棋盤不重建
        this.board = null;
        this.enemies = [];
    }

    preload() {
        if (this._invalidStage || !this.stageData) return;

        // iOS 記憶體保護：只解碼當前關卡會用到的背景與敵人，不在啟動時載入全遊戲素材。
        const textureKeys = [];
        const worldId = this.stageData.world || 'forest';
        const bgKey = `bg_${worldId}`;
        if (!this.textures.exists(bgKey)) {
            this.load.image(bgKey, `assets/backgrounds/${worldId}_bg.webp`);
            textureKeys.push(bgKey);
        }

        const waveEnemies = (this.stageData.waveConfigs || []).flat();
        const enemyTypes = new Set([
            ...(this.stageData.enemies || []),
            ...waveEnemies
        ].map(enemy => enemy.type).filter(Boolean));

        enemyTypes.forEach(type => {
            const key = `enemy_${type}`;
            if (!this.textures.exists(key)) {
                this.load.image(key, `assets/enemies/${type}.webp`);
                textureKeys.push(key);
            }
        });
        if (!this.cache.audio.exists('bgm_battle')) {
            this.load.audio('bgm_battle', 'assets/audio/bgm_battle.mp3');
        }
        this._stageTextureKeys = textureKeys;
    }

    create() {
        // 如果 init 階段發現關卡資料無效，直接回到世界地圖
        if (this._invalidStage) {
            this.scene.start('WorldMapScene');
            return;
        }
        document.body.classList.remove('match3-defeat');

        // 離開關卡後釋放這次動態載入的 GPU 紋理，避免連玩多關後記憶體持續累積。
        this.events.once('shutdown', () => {
            // 死亡灰階屬於本戰鬥場景；不論重試、返回地圖或切換場景都必須清除。
            document.body.classList.remove('match3-defeat');
            if (this._waveAnnouncementNativeTimer !== null) {
                window.clearTimeout(this._waveAnnouncementNativeTimer);
                this._waveAnnouncementNativeTimer = null;
            }
            this._finishWaveAnnouncement = null;
            (this._stageTextureKeys || []).forEach(key => {
                if (this.textures.exists(key)) this.textures.remove(key);
            });
            this._stageTextureKeys = [];
            const battleBgm = this.sound.get('bgm_battle');
            if (battleBgm) battleBgm.stop();
            if (typeof this.sound.removeByKey === 'function') this.sound.removeByKey('bgm_battle');
            if (this.cache.audio.exists('bgm_battle')) this.cache.audio.remove('bgm_battle');
            if (this.ui) {
                this.ui.destroy();
                this.ui = null;
            }
        });

        // 初始化 SFX（讓音效系統可存取 Phaser sound）
        if (typeof SFX !== 'undefined') SFX.init(this);

        console.log(`[Battle] 開始關卡：${this.stageId}`);
        // 戰鬥背景圖
        const W = this.scale.width;
        const H = this.scale.height;

        // 依世界顯示對應背景
        const worldId = this.stageData?.world || 'forest';
        const bgKey = `bg_${worldId}`;
        const worldVisual = {
            forest: { tint: 0x143b2a, accent: 0x6fcf8d },
            ice:    { tint: 0x12314b, accent: 0x7fd8ff },
            lava:   { tint: 0x42180f, accent: 0xff8a55 },
            castle: { tint: 0x241438, accent: 0xb986ef },
            heaven: { tint: 0x3d3512, accent: 0xffdf75 }
        }[worldId] || { tint: 0x143b2a, accent: 0x6fcf8d };
        this._battleAccent = worldVisual.accent;
        if (this.textures.exists(bgKey)) {
            this.add.image(W / 2, H / 2, bgKey)
                .setDisplaySize(W, H).setDepth(-2).setAlpha(0.84);
        } else {
            this.add.rectangle(W / 2, H / 2, W, H, 0x071513).setDepth(-2);
        }

        // 讓背景保留氣氛，但不和卡片、寶石爭奪視覺焦點。
        this.add.rectangle(W / 2, H / 2, W, H, worldVisual.tint, 0.18).setDepth(-1);
        this.add.rectangle(W / 2, 90, W, 180, 0x020807, 0.28).setDepth(0);
        this._createAmbientEffects(worldId);

        // 敵我卡牌各自有一塊低對比舞台，讓背景仍可辨識、卡牌不會漂浮。
        const zones = this.add.graphics().setDepth(0);
        zones.fillStyle(worldVisual.tint, 0.30);
        zones.fillRoundedRect(54, 150, W - 108, 434, 30);
        zones.fillRoundedRect(54, 1824, W - 108, 430, 30);
        zones.lineStyle(2, worldVisual.accent, 0.24);
        zones.strokeRoundedRect(54, 150, W - 108, 434, 30);
        zones.strokeRoundedRect(54, 1824, W - 108, 430, 30);

        // 棋盤外框必須和實際 8×7 棋盤完全一致，避免手機版出現大片棕色空區。
        const boardTotalW = 8 * BATTLE_LAYOUT.boardCell;
        const boardTotalH = 7 * BATTLE_LAYOUT.boardCell;
        const boardLeftX  = Math.round((W - boardTotalW) / 2);
        const boardTopY   = BATTLE_LAYOUT.boardY;
        const pad = 14;
        const boardPanel = this.add.graphics().setDepth(1);
        boardPanel.fillStyle(0x020807, 0.42);
        boardPanel.fillRoundedRect(
            boardLeftX - pad + 8,
            boardTopY - pad + 12,
            boardTotalW + pad * 2,
            boardTotalH + pad * 2,
            22
        );
        boardPanel.fillStyle(0x11130f, 0.92);
        boardPanel.fillRoundedRect(
            boardLeftX - pad,
            boardTopY - pad,
            boardTotalW + pad * 2,
            boardTotalH + pad * 2,
            22
        );
        boardPanel.lineStyle(4, worldVisual.accent, 0.82);
        boardPanel.strokeRoundedRect(
            boardLeftX - pad,
            boardTopY - pad,
            boardTotalW + pad * 2,
            boardTotalH + pad * 2,
            22
        );

        // 切換到戰鬥 BGM
        const menuBgm = this.sound.get('bgm_menu');
        if (menuBgm && menuBgm.isPlaying) menuBgm.stop();
        if (!this.sound.get('bgm_battle') && this.cache.audio.exists('bgm_battle')) {
            this.sound.add('bgm_battle', { loop: true, volume: 0.13 });
        }
        const battleBgm = this.sound.get('bgm_battle');
        if (battleBgm) { battleBgm.volume = 0.13; if (!battleBgm.isPlaying) battleBgm.play(); }

        // 使用全域 singleton，跨關卡持續追蹤出題，不重複
        this.wordSystem = window.getWordSystem();
        // 套用主選單選的難度（1=低年級, 2=高年級, 3=挑戰級）
        this.wordSystem.setDifficulty(window.selectedDifficulty || 1);
        // 星級與勝利統計只計算本關表現；已用過的單字仍由 singleton 保留。
        this.wordSystem.resetStats();
        this.worldBattleRule = WORLD_BATTLE_RULES[this.stageData.world] || WORLD_BATTLE_RULES.forest;
        this.ui = new GameUI(this);
        
        const char = this.charManager.getCurrentCharacter();
        
        // 向下相容：this.player 仍保留（指向主角色）
        this.player = { 
            hp: char.maxHp, maxHp: char.maxHp, 
            mp: char.maxMp, maxMp: char.maxMp, 
            attack: char.attack, defense: char.defense,
            passiveSkill: char.passiveSkill
        };
        
        // 同步 party currentHp 到 this.player（若 apprentice 是主角色）
        if (char.currentHp !== undefined) {
            this.player.hp = char.currentHp;
        }
        
        this.combo = 0;
        this.answerStreak = 0;
        this.maxAnswerStreak = 0;
        this.maxChain = 1;
        this.wordCharge = 0;
        this.wordChargeThreshold = match3GetBattleTuning(window.selectedDifficulty || 1).wordCharge;
        this._wrongStreak = 0;  // 連錯計數（答對後歸零）
        this.isPlayerTurn = true;
        this.gameState = 'playing';
        this._waveTransitionPending = false;
        this._finishWaveAnnouncement = null;
        this._waveAnnouncementNativeTimer = null;
        this.totalDamageDealt = 0;
        this.stars = 0;
        this.enemies = [];
        // 支援 waveConfigs（每波不同怪物）或舊版 waves（固定怪物陣列）
        this.waveConfigs = this.stageData.waveConfigs || null;
        this.totalWaves = this.waveConfigs ? this.waveConfigs.length : this.stageData.waves;
        
        this.initBattleScene();
        this._installVisibilityGuard();
    }

    _installVisibilityGuard() {
        this._visibilityHandler = () => {
            if (document.hidden) {
                this._countdownPausedBeforeHidden = Boolean(this._countdownPaused);
                this.pauseCountdown();
                return;
            }
            const resumeAudio = this.sound?.context?.resume?.();
            if (resumeAudio?.catch) resumeAudio.catch(() => {});
            // Safari 在切換 App／分頁時可能暫停 tween 並漏掉完成回呼；
            // 回到前景時直接完成仍在畫面上的波次公告。
            if (this._finishWaveAnnouncement) this._finishWaveAnnouncement();
            const canResume = !this._countdownPausedBeforeHidden &&
                this.gameState === 'playing' && this.isPlayerTurn && !this.ui?.isShowingQuestion;
            if (canResume) this.resumeCountdown();
            this._countdownPausedBeforeHidden = true;
        };
        document.addEventListener('visibilitychange', this._visibilityHandler);
        this.events.once('shutdown', () => {
            document.removeEventListener('visibilitychange', this._visibilityHandler);
            this._visibilityHandler = null;
        });
    }

    _createAmbientEffects(worldId) {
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

    initBattleScene() {
        // 直接啟動戰鬥，不依賴 tween/delayedCall（在手機上不可靠）
        this.initBattle();
    }

    initBattle() {
        this.createPlayer();
        this.createRPGHUD();
        this.createActiveSkillControl();
        this.createWave(1);
        this.setupEventListeners();
        this.updateUI();
        this.setupCountdownTimer();
        this.maybeStartTutorial();
    }

    maybeStartTutorial() {
        if (this.stageId !== 'stage_1' || localStorage.getItem('match3TutorialV2') === 'done') return;
        this.pauseCountdown();
        if (this.board) this.board.disable();
        this.time.delayedCall(220, () => this.showTutorial(false));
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
        const nameText = this.add.text(x, lineY + 10, char.name, {
            fontSize: `${Math.max(40, Math.round(44 * scale))}px`,
            fontFamily: FONT,
            fontStyle: 'bold',
            color: '#f4f1e8',
            stroke: '#000000',
            strokeThickness: Math.max(2, Math.round(3 * scale)),
        }).setOrigin(0.5, 0).setDepth(11);
        const maxNameWidth = w - Math.round(18 * scale);
        if (nameText.width > maxNameWidth) nameText.setScale(maxNameWidth / nameText.width);

        // 底部 HP 條 — depth 12/13
        let hpBarBg = null, hpBarTrail = null, hpBarFill = null;
        const hpY = y + h / 2 - 18;
        const hpW = w - 24;
        hpBarBg = this.add.rectangle(x, hpY, hpW, 18, 0x333333).setOrigin(0.5).setDepth(12);
        hpBarTrail = this.add.rectangle(x - hpW / 2, hpY, hpW, 14, 0xffc84a)
            .setOrigin(0, 0.5).setDepth(12);
        const hpColor = isEnemy ? 0xff4444 : 0x44ff44;
        hpBarFill = this.add.rectangle(x - hpW / 2, hpY, hpW, 14, hpColor).setOrigin(0, 0.5).setDepth(13);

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
                        fontSize: `${Math.max(34, Math.round(36 * scale))}px`, fontFamily: FONT,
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
                        fontSize: `${Math.max(36, Math.round(38 * scale))}px`, fontFamily: FONT,
                        fontStyle: 'bold',
                        color: '#fff5bd', backgroundColor: '#5a221fcc',
                        padding: { x: Math.round(9 * scale), y: Math.round(6 * scale) }
                    }
                ).setOrigin(1, 0).setDepth(14);
            }
        }

        return { bg, sprite, line, nameText, hpBarBg, hpBarTrail, hpBarFill, weaknessText, roleText, x, y, w, h };
    }

    animateCardEntrance(card, index = 0) {
        if (!card) return;
        const targets = [card.bg, card.sprite, card.line, card.nameText, card.hpBarBg, card.hpBarTrail, card.hpBarFill, card.weaknessText, card.roleText].filter(Boolean);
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
            card.hpBarBg, card.hpBarTrail, card.hpBarFill, card.weaknessText, card.roleText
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

    // 砍劈動畫（右上→左下的刀痕）
    // level: 'light' | 'normal' | 'heavy' | 'fatal'
    // 特效範圍以目標螢幕座標為中心，依等級由小到大
    showSlashEffect(x, y, level = 'normal', isFatal = false) {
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
        if (card.weaknessText) card.weaknessText.setAlpha(0.2);
        if (card.roleText) card.roleText.setAlpha(0.2);
    }

    createPlayer() {
        const char = this.charManager.getCurrentCharacter();
        const party = this.party || [char];
        const GAME_WIDTH = this.scale.width;
        const PY = BATTLE_LAYOUT.playerY;
        const SIDE_PAD = 40;
        const availableW = GAME_WIDTH - SIDE_PAD * 2;
        const totalNeeded = (party.length - 1) * BATTLE_LAYOUT.cardSpacing + BATTLE_LAYOUT.cardW;
        const partyScale = Math.min(1, availableW / Math.max(BATTLE_LAYOUT.cardW, totalNeeded));
        const spacing = Math.round(BATTLE_LAYOUT.cardSpacing * partyScale);

        // 計算每個角色的 x 位置（水平置中並排）
        const totalWidth = (party.length - 1) * spacing;
        const startX = GAME_WIDTH / 2 - totalWidth / 2;

        // 儲存所有角色精靈與卡片（供 HUD 使用）
        this.playerSprites = [];
        this._charCards = {};
        if (!this._charHpBars) this._charHpBars = {};

        party.forEach((c, i) => {
            const px = startX + i * spacing;

            // 建立卡片
            const card = this.createCharCard(px, PY, c, false, partyScale);
            this.animateCardEntrance(card, i);
            this._charCards[c.id] = card;
            this.playerSprites.push({ sprite: card.sprite, char: c, x: px, y: PY });

            // 隊長卡外圍 glow；不可依陣列位置判定，避免切換隊長後仍亮第一張卡。
            if (c.id === this.charManager.currentCharacter) {
                const glowColors = ELEMENT_COLORS[c.element] || ELEMENT_COLORS['null'];
                const glow = this.add.graphics().setDepth(9);
                glow.lineStyle(5, Phaser.Display.Color.HexStringToColor(glowColors.border).color, 0.5);
                glow.strokeRoundedRect(
                    px - card.w / 2 - 7, PY - card.h / 2 - 7,
                    card.w + 14, card.h + 14, 18
                );
            }

            // HP 條引用（保持與既有 updateHpBar 相容）
            // 角色卡內不顯示 HP 條，使用頂端 HUD
            // 保留 _charHpBars 作為虛設物件，讓 updateHpBar() 不報錯
            this._charHpBars[c.id] = {
                fill: { width: 100, fillColor: 0x44ff44, get width() { return 100; }, set width(v) {} },
                maxW: 100,
                char: c
            };
        });

        // 主角色精靈（向下相容）
        this.playerSprite = this._charCards[this.playerChar?.id]?.sprite || this.playerSprites[0]?.sprite || null;

        // 玩家血條只用 HUD（左上角），不在角色旁邊重複顯示
        // 建立隱藏用的佔位物件讓 updateHpBar() 不報錯
        this.playerHpBarBg = { destroy: () => {} };
        this.playerHpBar = { width: 300, fillColor: 0x44ff44, setDepth: () => this.playerHpBar, destroy: () => {} };
        this.playerMpBarBg = { destroy: () => {} };
        this.playerMpBar = { width: 180, destroy: () => {} };
    }

    createRPGHUD() {
        const W = this.scale.width;
        // 連消狀態固定在右上資訊區，避免與怪物卡及攻擊結果重疊。
        this.comboText = this.add.text(W - 42, 188, '', {
            fontSize: '44px', fontFamily: FONT, fontStyle: 'bold', color: '#f4c65c',
            backgroundColor: '#071715', padding: { x: 18, y: 10 },
            stroke: '#000000', strokeThickness: 2
        }).setOrigin(1, 0).setVisible(false).setDepth(22);

        // 波次（HUD 中央，waveText 已在 ui.js 建立，這裡同步用 ui.waveText）
        this.waveText = this.ui.elements.waveText;
    }

    createActiveSkillControl() {
        const cx = this.scale.width / 2;
        const y = 2360;
        const w = 820;
        const h = 168;
        this._activeSkillBg = this.add.graphics().setDepth(25);
        this._activeSkillBg.fillStyle(0x143c31, 0.98);
        this._activeSkillBg.fillRoundedRect(cx - w / 2, y - h / 2, w, h, 24);
        this._activeSkillBg.lineStyle(3, 0xd8c984, 0.88);
        this._activeSkillBg.strokeRoundedRect(cx - w / 2, y - h / 2, w, h, 24);
        this._activeSkillMetaText = this.add.text(cx, y - 55, '', {
            fontSize: '30px', fontFamily: LATIN_DISPLAY_FONT, fontStyle: 'bold', color: '#a9c9b9',
            letterSpacing: 4, align: 'center'
        }).setOrigin(0.5).setDepth(26);
        this._activeSkillText = this.add.text(cx, y - 5, '', {
            fontSize: '50px', fontFamily: DISPLAY_FONT, fontStyle: 'bold', color: '#fff3b0',
            align: 'center'
        }).setOrigin(0.5).setDepth(26);
        this._activeSkillDetailText = this.add.text(cx, y + 52, '', {
            fontSize: '34px', fontFamily: FONT, color: '#d8e7df', align: 'center'
        }).setOrigin(0.5).setDepth(26);
        this._activeSkillZone = this.add.zone(cx, y, w, h)
            .setInteractive({ useHandCursor: true }).setDepth(27);
        this._activeSkillZone.on('pointerdown', () => this.useActiveSkill());
        this.refreshActiveSkillControl();
    }

    refreshActiveSkillControl() {
        if (!this._activeSkillText || !this._activeSkillBg) return;
        const skill = ACTIVE_SKILLS[this.playerChar?.id] || ACTIVE_SKILLS.flora;
        this._activeSkillMetaText?.setText(this._activeSkillUsed ? 'USED · 本波已使用' : 'ACTIVE SKILL · 每波一次');
        this._activeSkillText.setText(skill.name);
        this._activeSkillDetailText?.setText(this._activeSkillUsed ? '下一波可再次使用' : skill.detail);
        this._activeSkillText.setColor(this._activeSkillUsed ? '#82958d' : '#fff3b0');
        this._activeSkillMetaText?.setColor(this._activeSkillUsed ? '#71847b' : '#a9c9b9');
        this._activeSkillDetailText?.setColor(this._activeSkillUsed ? '#71847b' : '#d8e7df');
        this._activeSkillBg.setAlpha(this._activeSkillUsed ? 0.55 : 1);
        if (this._activeSkillZone?.input) this._activeSkillZone.input.enabled = !this._activeSkillUsed;
    }

    useActiveSkill() {
        if (this._activeSkillUsed || this.gameState !== 'playing' || !this.isPlayerTurn || this.ui?.isShowingQuestion) return;
        const skill = ACTIVE_SKILLS[this.playerChar?.id] || ACTIVE_SKILLS.flora;
        const target = this.getTargetEnemy();
        if (!target && ['ember', 'shadow'].includes(this.playerChar?.id)) return;

        this._activeSkillUsed = true;
        this.pauseCountdown();
        this.board?.disable();
        const party = this.charManager.getActiveParty().filter(char => this.charManager.isAlive(char.id));
        const healParty = ratio => party.forEach(char => {
            char.currentHp = Math.min(char.maxHp, (char.currentHp ?? char.maxHp) + Math.ceil(char.maxHp * ratio));
        });

        switch (this.playerChar?.id) {
            case 'ember':
                target._vulnerableHits = 2;
                target._vulnerableMultiplier = 1.30;
                break;
            case 'marina':
                healParty(0.10);
                this._countdown = Math.min(this._countdownMax, this._countdown + 5);
                this._updateTimerDisplay();
                break;
            case 'volt':
                this.enemies.filter(enemy => !enemy.isDead).forEach(enemy => {
                    if (!enemy._originalAttack) enemy._originalAttack = enemy.attack;
                    enemy.attack = Math.max(1, Math.round(enemy.attack * 0.75));
                });
                break;
            case 'shadow':
                target._vulnerableHits = 1;
                target._vulnerableMultiplier = 1.50;
                break;
            case 'flora':
            default:
                healParty(0.18);
                break;
        }
        this.updateHpBar();
        this.ui.showBattleMessage(`${skill.name} · ${skill.detail}`, '#ffe58a');
        if (typeof SFX !== 'undefined') SFX.skillActivate(this.playerChar?.element);
        this.refreshActiveSkillControl();
        this.time.delayedCall(850, () => {
            if (this.gameState !== 'playing') return;
            this.board?.forceUnlock();
            this.board?.enable();
            this.resumeCountdown();
        });
    }

    createWave(waveNum) {
        this.currentWave = waveNum;
        this._activeSkillUsed = false;
        this._bossWardUsed = false;
        this.refreshActiveSkillControl();
        // 支援 waveConfigs（每波不同怪物）或舊版固定 enemies
        const configs = this.waveConfigs
            ? this.waveConfigs[waveNum - 1]
            // 一般關卡的 enemies 代表依序登場的波次，不應整組重複生成 N 次。
            : [this.stageData.enemies[Math.min(waveNum - 1, this.stageData.enemies.length - 1)]];
        // 怪物水平置中，超出舞台寬度才自動縮放。
        const enemyAreaCX = this.scale.width / 2;
        const BASE_CARD_W = BATTLE_LAYOUT.cardW;
        const CHAR_SPACING = BATTLE_LAYOUT.cardSpacing;
        const SIDE_PAD = 40;       // 左右最小 padding
        const n = configs.length;
        const availW = this.scale.width - SIDE_PAD * 2;
        // 用 CHAR_SPACING，若超出才縮 spacing
        const totalNeeded = (n - 1) * CHAR_SPACING + BASE_CARD_W;
        // 敵方卡片保留在 HUD 與棋盤資訊列之間，避免底部 HP 條被資訊列覆蓋。
        const cardScale = Math.min(0.86, availW / totalNeeded);
        const spacing = Math.round(CHAR_SPACING * cardScale);
        const cardW = Math.round(BASE_CARD_W * cardScale);
        const startX = enemyAreaCX - ((n - 1) * spacing) / 2;
        // 怪物卡片儲存（供血條更新用）
        this._enemyCards = this._enemyCards || [];

        configs.forEach((config, i) => {
            const ex = startX + i * spacing;
            const EY = BATTLE_LAYOUT.enemyY;

            const enemy = EnemyFactory.createEnemy(this, ex, EY, config.type);
            const difficulty = window.selectedDifficulty || 1;
            const difficultyTuning = match3GetBattleTuning(difficulty);
            const difficultyHp = difficulty === 1 ? 0.90 : difficulty === 3 ? 1.10 : 1.0;
            const hpMultiplier = (1 + (waveNum - 1) * 0.12) * difficultyHp;
            enemy.hp = Math.floor(config.hp * hpMultiplier);
            enemy.maxHp = enemy.hp;
            // 套用關卡攻擊力（覆蓋 EnemyFactory 預設值）
            if (config.attack) {
                const attackScale = difficultyTuning.attackScale;
                enemy.attack = Math.max(1, Math.round(config.attack * attackScale));
            }
            enemy.role = window.Match3Strategy?.getRole(config.type) || null;
            // 設置怪物屬性（優先：關卡配置 > 怪物預設 > 世界屬性）
            enemy.element = config.element || enemy.element || this.stageData.enemyElement || null;

            // 隱藏 EnemyFactory 產生的原始 sprite/nameText，改用卡片
            if (enemy.sprite) enemy.sprite.setVisible(false);
            if (enemy.nameText) enemy.nameText.setVisible(false);
            if (enemy.hpBarBg) enemy.hpBarBg.setVisible(false);
            if (enemy.hpBar) enemy.hpBar.setVisible(false);

            // 建立怪物卡片（依數量縮放）
            const card = this.createCharCard(ex, EY, enemy, true, cardScale);
            this.animateCardEntrance(card, i);
            enemy._card = card;  // 反向引用，供 die() 使用
            card.hitArea = this.add.rectangle(ex, EY, card.w, card.h, 0xffffff, 0.001)
                .setDepth(15).setInteractive({ useHandCursor: true });
            card.hitArea.on('pointerdown', () => this.selectEnemy(enemy, true));
            // 初始化卡片內 HP 條
            this._updateEnemyCardHp(card, enemy.hp, enemy.maxHp);

            this._enemyCards.push(card);
            this.enemies.push(enemy);
        });
        const recommended = window.Match3Strategy?.getRecommendedTarget(this.enemies) || this.enemies.find(enemy => !enemy.isDead);
        this.selectEnemy(recommended, false, true);
        
        this.waveText.setText(`波次 ${this.currentWave} / ${this.totalWaves}`);
        
        // 更新 HUD 顯示怪物屬性
        const waveElements = [...new Set(configs.map(config =>
            config.element || EnemyFactory.CONFIGS?.[config.type]?.element || this.stageData.enemyElement
        ).filter(Boolean))];
        const stageEnemyElement = waveElements.length === 1 ? waveElements[0] : null;
        const stageWeakness = stageEnemyElement ? ELEMENT_WEAK[stageEnemyElement] : null;
        const bossName = this.stageData.bossName;
        const enemyDisplayName = bossName ? bossName : (waveElements.length > 1 ? '混合屬性敵軍' : '敵人');
        if (this.ui && this.ui.updateEnemyElement) {
            this.ui.updateEnemyElement(enemyDisplayName, stageEnemyElement, stageWeakness);
        }
        
        if (!this.board) {
            const totalW = 8 * BATTLE_LAYOUT.boardCell;
            const boardX = Math.round((this.scale.width - totalW) / 2);
            this.board = new Match3Board(this, boardX, BATTLE_LAYOUT.boardY, {
                cols: 8, rows: 7, cellSize: BATTLE_LAYOUT.boardCell,
                accent: this._battleAccent
            });
            // 存棋盤座標供遮罩使用
            this._boardRect = {
                x: boardX, y: BATTLE_LAYOUT.boardY,
                w: 8 * BATTLE_LAYOUT.boardCell, h: 7 * BATTLE_LAYOUT.boardCell
            };
        }
    }

    getTargetEnemy() {
        if (this.selectedEnemy && !this.selectedEnemy.isDead) return this.selectedEnemy;
        const next = window.Match3Strategy?.getRecommendedTarget(this.enemies) || this.enemies.find(enemy => !enemy.isDead) || null;
        if (next) this.selectEnemy(next, false, true);
        return next;
    }

    selectEnemy(enemy, announce = false, recommended = false) {
        // 玩家只能在可操作階段切換目標，避免法術飛向 A 卻在命中前改打 B。
        if (announce && this.gameState && this.gameState !== 'playing') return;
        if (!enemy || enemy.isDead || !enemy._card) return;
        this.selectedEnemy = enemy;
        const card = enemy._card;
        const markerY = card.y - card.h / 2 - 42;
        if (!this._targetGlow) this._targetGlow = this.add.graphics().setDepth(17);
        this._targetGlow.clear();
        this._targetGlow.lineStyle(8, 0xffe477, 0.96);
        this._targetGlow.strokeRoundedRect(
            card.x - card.w / 2 - 9,
            card.y - card.h / 2 - 9,
            card.w + 18,
            card.h + 18,
            24
        );
        if (!this._targetMarker) {
            this._targetMarker = this.add.text(card.x - card.w / 2 + 12, markerY, recommended ? '建議' : '鎖定', {
                fontSize: '30px', fontFamily: FONT, fontStyle: 'bold', color: '#241b08',
                backgroundColor: '#ffe477', padding: { x: 12, y: 7 }
            }).setOrigin(0, 0).setDepth(18);
        } else {
            this.tweens.killTweensOf(this._targetMarker);
            this._targetMarker.setText(recommended ? '建議' : '鎖定')
                .setPosition(card.x - card.w / 2 + 12, markerY).setVisible(true).setAlpha(1);
        }
        if (announce && this.ui) {
            const elementLabel = ELEMENTS[enemy.element]?.name ? ` · ${ELEMENTS[enemy.element].name}屬性` : '';
            const roleHint = enemy.role?.hint ? ` · ${enemy.role.hint}` : '';
            const bossTrait = enemy.role?.id === 'boss' ? window.Match3Strategy?.getBossTrait(this.stageData.world) : null;
            const traitHint = bossTrait ? ` · ${bossTrait.label}：${bossTrait.hint}` : '';
            this.ui.showBattleMessage(`鎖定 ${enemy.name}${elementLabel}${roleHint}${traitHint}`, '#ffe477');
        }
    }

    // 更新怪物卡片內的 HP 條
    _updateEnemyCardHp(card, current, max) {
        if (!card || !card.hpBarFill) return;
        const pct = max > 0 ? Math.max(0, current / max) : 0;
        const maxW = card.w - 24;
        const oldWidth = card.hpBarFill.width;
        card.hpBarFill.width = Math.floor(maxW * pct);
        const color = pct > 0.5 ? 0x44ff44 : (pct > 0.25 ? 0xffff44 : 0xff4444);
        card.hpBarFill.fillColor = color;
        if (card.hpBarTrail) {
            card.hpBarTrail.width = Math.max(card.hpBarTrail.width || oldWidth, oldWidth);
            this.tweens.killTweensOf(card.hpBarTrail);
            this.tweens.add({
                targets: card.hpBarTrail,
                width: card.hpBarFill.width,
                duration: 520, delay: 240, ease: 'Sine.easeOut'
            });
        }
    }

    setupEventListeners() {
        // 先移除舊監聽器，避免 scene restart 時事件處理器累積疊加
        this.events.off('gemsMatched');
        this.events.off('chainCombo');
        this.events.off('specialGemActivated');
        this.events.off('turnEnded');
        this.events.off('matchStarted');

        // 連鎖開始時立刻暫停計時（不等連鎖全部結束）
        this.events.on('matchStarted', () => {
            if (this.gameState === 'playing') {
                this.pauseCountdown();
            }
        });

        this.events.on('gemsMatched', (data) => {
            if (this.gameState !== 'playing' || !this.isPlayerTurn) return;
            if (this._specialTurnEndEvent) {
                this._specialTurnEndEvent.remove();
                this._specialTurnEndEvent = null;
            }

            // 成功消除：先進入結算；只有單字魔力集滿時才切入答題。
            this.resetCountdown();
            this.pauseCountdown();

            this.isPlayerTurn = false;
            this.gameState = 'resolving';
            if (this.board) this.board.disable();
            this.combo++;
            this.updateComboDisplay();
            
            // ── パズドラ式傷害計算：各顏色獨立計算後加總 ──
            
            // 連鎖倍率：1連鎖=1.0x, 2連鎖=1.2x, 3連鎖+=1.5x
            const chainCount = data.chainCount || 1;
            const chainMultiplier = chainCount >= 3 ? 1.5 : chainCount === 2 ? 1.2 : 1.0;
            
            // 連答對倍率（與敵人連擊系統對稱）：1=1.0x, 2=1.3x, 3=1.6x, 4+=2.0x
            const streakMultiplier = this.answerStreak >= 4 ? 2.0 : this.answerStreak === 3 ? 1.6 : this.answerStreak === 2 ? 1.3 : 1.0;
            
            const comboMultiplier = this.calculateComboMultiplier();
            
            const enemyElement = this.getTargetEnemy()?.element || null;
            
            // 統計每種 element 的消除數量
            const elementCounts = {};
            if (data.gems) {
                data.gems.forEach(gem => {
                    const el = gem.gemData?.element;
                    if (el && !gem.gemData?.isSpecial) {
                        elementCounts[el] = (elementCounts[el] || 0) + 1;
                    }
                });
            }
            
            // 取得隊伍狀態
            const party = this.charManager.getActiveParty();
            const aliveParty = party.filter(c => this.charManager.isAlive(c.id));
            const levelAttackBonus = Math.max(0, this.charManager.getLevel() - 1);
            
            // パズドラ式：每種顏色各自計算傷害後加總
            let totalDamage = 0;
            let dominantElement = null;
            let finalElemMult = 1.0;
            let dominantCount = 0;
            const uncoveredElements = [];
            
            for (const [element, count] of Object.entries(elementCounts)) {
                // 該顏色的消除倍率
                const countMultiplier = count >= 5 ? 1.5 : count === 4 ? 1.2 : 1.0;
                // 該顏色的 baseDamage
                const baseDamage = this.board.calculateDamage(count);
                
                // 找隊伍裡對應屬性且存活的角色
                const matchingChar = aliveParty.find(c => c.element === element);
                
                let colorDamage;
                if (matchingChar) {
                    // 有對應角色 → 完整傷害公式
                    const elemMult = getElementMultiplier(matchingChar.element, enemyElement);
                    colorDamage = Math.floor(
                        (baseDamage + matchingChar.attack + levelAttackBonus) *
                        countMultiplier * chainMultiplier * streakMultiplier * elemMult
                    );
                    // 追蹤主要傷害來源（消除最多顆的顏色）
                    if (count > dominantCount) {
                        dominantCount = count;
                        dominantElement = element;
                        finalElemMult = elemMult;
                    }
                } else {
                    // 無上陣的對應角色 → 最低傷害 5，並在本次攻擊資訊中明確提示。
                    colorDamage = 5;
                    uncoveredElements.push(element);
                }
                
                totalDamage += colorDamage;
            }
            
            // fallback：若沒有任何 element（應不會發生）
            if (totalDamage === 0) {
                const baseDamage = this.board.calculateDamage(data.count);
                const countMultiplier = data.count >= 5 ? 1.5 : data.count === 4 ? 1.2 : 1.0;
                totalDamage = Math.floor(baseDamage * countMultiplier * chainMultiplier * streakMultiplier * comboMultiplier);
            }
            
            // combo 倍率套在所有顏色加總後（只算一次，不重複疊加）
            totalDamage = Math.floor(totalDamage * comboMultiplier);
            totalDamage = Math.floor(totalDamage * (this.worldBattleRule?.damageMultiplier || 1));

            // dominantElement 為消除最多顆的顏色（決定傷害數字顏色）
            if (!dominantElement && Object.keys(elementCounts).length > 0) {
                dominantElement = Object.entries(elementCounts).sort((a, b) => b[1] - a[1])[0][0];
                finalElemMult = getElementMultiplier(dominantElement, enemyElement);
            }
            
            const damageColor = getDamageColor(finalElemMult);
            const targetEnemy = this.getTargetEnemy();
            const gemType = this.board.getDominantGemType(data.matches);
            const spellType = gemType || 'fire';

            // 不再每次移動都出題：先累積魔力，未滿時直接進行流暢的普通攻擊。
            this.wordCharge++;
            const shouldAskQuestion = this.wordCharge >= this.wordChargeThreshold;
            if (shouldAskQuestion) this.wordCharge = 0;
            this.updateWordChargeDisplay();

            if (!shouldAskQuestion) {
                const basicDamage = Math.max(5, Math.floor(totalDamage * 0.38));
                const waveAtAttack = this.currentWave;
                this.showBoardMask();
                this.ui.showAttackResult({
                    title: '普通攻擊',
                    damage: basicDamage,
                    damageLabel: '攻擊威力',
                    detail: `${this.combo >= 2 ? `連消 ×${this.combo}　` : ''}單字魔力  ${this.wordCharge} / ${this.wordChargeThreshold}${uncoveredElements.length ? `　無上陣法師：${[...new Set(uncoveredElements)].map(element => ELEMENT_LABELS[element]).join('、')}` : ''}`,
                    color: damageColor,
                    icon: '✦'
                });
                if (targetEnemy) {
                    const tx = targetEnemy._card?.x ?? targetEnemy.x;
                    const ty = targetEnemy._card?.y ?? targetEnemy.y;
                    this.ui.showSpellEffect(spellType, tx, ty, () => {
                        this.dealBasicDamageToEnemy(basicDamage, damageColor, targetEnemy);
                    });
                }
                this.time.delayedCall(1900, () => {
                    const sameWave = this.currentWave === waveAtAttack;
                    const hasLivingEnemy = this.enemies.some(enemy => !enemy.isDead);
                    if (this.gameState === 'resolving' && sameWave && hasLivingEnemy) {
                        this.events.emit('turnEnded');
                    }
                });
                return;
            }

            this.gameState = 'answering';
            const question = this.wordSystem.generateQuestion(data.count);
            if (targetEnemy) {
                this.ui.showSpellCharge(spellType, () => {
                    this.showBoardMask(); // 考題出現時遮棋盤
                    this.ui.showQuestion(question, (answer) => {
                        const result = this.wordSystem.checkAnswer(answer);

                        // 儲存答題結果，等「繼續遊戲」關閉問題後再播放動畫
                        this._pendingBattleAction = () => {
                            if (result.correct) {
                                this.answerStreak++;
                                this.maxAnswerStreak = Math.max(this.maxAnswerStreak, this.answerStreak);
                                this._wrongStreak = 0;  // 答對：重置連錯
                                // 連答對 combo：段數與提示
                                const streak = this.answerStreak;
                                const hitCount = streak >= 4 ? 3 : streak >= 2 ? 2 : 1;
                                const hitDamages = match3SplitDamageAcrossHits(totalDamage, hitCount);
                                this._pendingBattleDuration = 1900 + (hitCount - 1) * 650;

                                // 戰鬥結果面板：攻擊類型、傷害與加成分層顯示。
                                let attackTitle = '單字魔法';
                                let attackDetail = '答對英文，完整威力';
                                let msgColor = damageColor;
                                if (finalElemMult >= 1.3) {
                                    attackDetail = '屬性剋制  ×1.3';
                                    msgColor = '#44ff44';
                                } else if (finalElemMult <= 0.7) {
                                    attackDetail = '屬性不利  ×0.7';
                                }
                                if (streak >= 2) {
                                    attackTitle = `連答魔法  ×${streak}`;
                                    attackDetail += `　${hitCount} 段攻擊`;
                                    msgColor = streak >= 4 ? '#ff8800' : '#ffcc00';
                                }
                                if (this.combo >= 2) attackDetail += `　連消 ×${this.combo}`;
                                if (uncoveredElements.length) {
                                    attackDetail += `　無上陣法師：${[...new Set(uncoveredElements)].map(element => ELEMENT_LABELS[element]).join('、')}`;
                                }

                                // 多段攻擊：每段間隔 650ms
                                this.time.delayedCall(300, () => {
                                    this.ui.showAttackResult({
                                        title: attackTitle,
                                        damage: totalDamage,
                                        damageLabel: hitCount > 1 ? '總攻擊威力' : '攻擊威力',
                                        detail: attackDetail,
                                        color: msgColor,
                                        icon: streak >= 2 ? '◆' : '✦'
                                    });
                                    // 第一段：盤面能量真正飛向目標，命中後才結算傷害。
                                    const firstTarget = this.getTargetEnemy();
                                    if (firstTarget) {
                                        const tx = firstTarget._card?.x ?? firstTarget.x;
                                        const ty = firstTarget._card?.y ?? firstTarget.y;
                                        this.ui.showSpellEffect(spellType, tx, ty, () => {
                                            this.dealDamageToEnemy(hitDamages[0], damageColor, firstTarget);
                                        });
                                    }
                                    // 後續段
                                    for (let h = 1; h < hitCount; h++) {
                                        this.time.delayedCall(650 * h, () => {
                                            if (this.gameState === 'victory' || this.gameState === 'defeat') return;
                                            const stillAlive = this.getTargetEnemy();
                                            if (!stillAlive) return;
                                            this.dealDamageToEnemy(hitDamages[h], damageColor, stillAlive);
                                        });
                                    }
                                });
                            } else {
                                this.answerStreak = 0;
                                this._wrongStreak = (this._wrongStreak || 0) + 1;
                                const expectedCounter = match3GetEnemyCounterProfile({
                                    difficulty: window.selectedDifficulty || 1,
                                    wrongStreak: this._wrongStreak,
                                    reason: 'wrongAnswer',
                                    partySize: this.charManager.getActiveParty().filter(char => this.charManager.isAlive(char.id)).length || 1
                                });
                                // MISS 提示 1.4 秒後才反擊，再等最後一段攻擊與受擊回饋完成。
                                this._pendingBattleDuration = 2300 + (expectedCounter.hitCount - 1) * 700;
                                this.combo = 0;
                                this.updateComboDisplay();

                                // MISS → 等 MISS 動畫跑完（~900ms）再顯示反擊訊息
                                this.showMissEffect(targetEnemy);
                                this.time.delayedCall(1000, () => {
                                    const ws = this._wrongStreak;
                                    const msg = ws >= 2
                                        ? `😱 連錯 ${ws} 次！敵人連擊！`
                                        : '💥 敵人反擊！';
                                    const col = ws >= 2 ? '#ff2200' : '#ff4444';
                                    this.ui.showBattleMessage(msg, col);
                                    this.time.delayedCall(400, () => {
                                        this.enemyCounterAttack();
                                    });
                                });
                            }
                        };

                        return result;
                    });
                });
            }
        });

        // 連鎖即時提示（連鎖進行中，還沒出題前顯示）
        this.events.on('chainCombo', (data) => {
            if (this.gameState === 'victory' || this.gameState === 'defeat') return;
            this.maxChain = Math.max(this.maxChain, data.chainCount || 1);
            this.ui.showChainText(data.chainCount);
        });

        // 特殊寶石觸發：不出題，直接造成傷害
        this.events.on('specialGemActivated', (data) => {
            if (this.gameState === 'victory' || this.gameState === 'defeat') return;
            this.resetCountdown();
            this.pauseCountdown();
            if (this.board) this.board.disable();
            const waveAtActivation = this.currentWave;
            
            const baseDamage = this.board.calculateDamage(data.count); // 基於實際消除數量
            const totalDamage = Math.floor(baseDamage * data.damageMultiplier);
            
            const emoji = data.type === 'lightning' ? '⚡' : '●';
            this.showBoardMask();
            this.ui.showAttackResult({
                title: data.type === 'lightning' ? '雷電寶石' : '爆裂寶石',
                damage: totalDamage,
                damageLabel: '攻擊威力',
                detail: '特殊寶石直接發動',
                color: '#ffdd00',
                icon: emoji
            });
            this.dealDamageToEnemy(totalDamage);
            if (this._specialTurnEndEvent) this._specialTurnEndEvent.remove();
            this._specialTurnEndEvent = this.time.delayedCall(2700, () => {
                this._specialTurnEndEvent = null;
                const stillSameWave = this.currentWave === waveAtActivation;
                const hasLivingEnemy = this.enemies.some(enemy => !enemy.isDead);
                if (this.gameState === 'playing' && stillSameWave && hasLivingEnemy) {
                    this.events.emit('turnEnded');
                }
            });
        });

        this.events.on('turnEnded', () => {
            // 無論什麼狀態，只要不是 victory/defeat，回合就結束
            if (this.gameState !== 'victory' && this.gameState !== 'defeat') {
                this.gameState = 'playing';
                this.isPlayerTurn = true;
                // 確保 board 解鎖並重新啟用
                if (this.board) { this.board.forceUnlock(); this.board.enable(); }
                // 重設並恢復倒數計時
                this.resetCountdown();
                this.resumeCountdown();
            }
        });
    }

    // ── 關卡介紹彈窗：故事 + 怪物預覽 + 出發按鈕 ──
    // 波次大字公告（顯示期間棋盤鎖定，消失後才開放）
    showWaveAnnouncement(waveNum, onDone) {
        // 同一時間只允許一個波次公告；殘留公告先安全收尾。
        if (this._finishWaveAnnouncement) this._finishWaveAnnouncement();
        const cx = this.scale.width / 2;
        const cy = this.scale.height / 2;
        const total = this.totalWaves || 1;
        if (typeof SFX !== 'undefined' && SFX.wave) SFX.wave(Boolean(this.stageData?.isBoss));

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
    setupCountdownTimer() {
        const difficulty = window.selectedDifficulty || 1;
        const baseTime = match3GetBattleTuning(difficulty).baseTime;
        this._countdownMax = Math.max(6, baseTime + (this.worldBattleRule?.timerDelta || 0));
        this._countdown = this._countdownMax;
        this._countdownPaused = false;

        // HUD 顯示（棋盤正上方，橫跨棋盤寬度）
        const cx = this.scale.width / 2;
        const boardTotalW = this._boardRect?.w || 8 * BATTLE_LAYOUT.boardCell;
        const timerY = BATTLE_LAYOUT.timerY;

        const timerChrome = this.add.graphics().setDepth(19);
        timerChrome.fillStyle(0x05110e, 0.98);
        timerChrome.fillRoundedRect(cx - boardTotalW / 2, timerY - 52, boardTotalW, 54, 14);
        timerChrome.lineStyle(2, this._battleAccent || 0x6fcf8d, 0.56);
        timerChrome.strokeRoundedRect(cx - boardTotalW / 2, timerY - 52, boardTotalW, 54, 14);
        timerChrome.fillStyle(0x173229, 1);
        timerChrome.fillRoundedRect(cx + boardTotalW / 2 - 150, timerY - 47, 140, 44, 11);
        this._timerInfoBg = timerChrome;

        this._timerBarBg = this.add.rectangle(cx, timerY, boardTotalW, 18, 0x101a18, 0.96)
            .setOrigin(0.5).setDepth(20);
        this._timerBarFill = this.add.rectangle(cx - boardTotalW / 2, timerY, boardTotalW, 12, 0x44ccff)
            .setOrigin(0, 0.5).setDepth(20);
        this._timerText = this.add.text(cx + boardTotalW / 2 - 28, timerY - 25, `${this._countdownMax}秒`, {
            fontSize: '38px', fontFamily: FONT, fontStyle: 'bold', color: '#b8edff'
        }).setOrigin(1, 0.5).setDepth(21);
        this._targetHelpText = this.add.text(cx - boardTotalW / 2 + 22, timerY - 25, '', {
            fontSize: '38px', fontFamily: FONT, fontStyle: 'bold', color: '#e2ece7'
        }).setOrigin(0, 0.5).setDepth(21);
        this.updateWordChargeDisplay();

        // 每秒更新
        this._countdownEvent = this.time.addEvent({
            delay: 1000,
            loop: true,
            callback: () => {
                if (this._countdownPaused) return;
                if (this.gameState !== 'playing' || !this.isPlayerTurn) return;

                this._countdown--;
                this._updateTimerDisplay();

                if (this._countdown <= 0) {
                    // 時間到後立刻切入真正的敵方行動階段。不能只蓋住棋盤，
                    // 否則棋盤外的主動技能仍會把這段時間誤認成玩家回合。
                    this.pauseCountdown();
                    this.gameState = 'resolving';
                    this.isPlayerTurn = false;
                    this.board?.disable();
                    SFX.duckBgm(true);

                    this.showBoardMask(); // 時間到也遮棋盤
                    this.ui.showTurnAlert({
                        eyebrow: 'ENEMY  TURN',
                        title: '時間耗盡',
                        detail: '倒數歸零 · 敵方發動攻擊',
                        color: UI_THEME.danger
                    });

                    this.time.delayedCall(650, () => {
                        const counterDuration = this.enemyCounterAttack({ reason: 'timeout' }) || 900;

                        // 依實際連擊段數等待；最後一段受擊與陣亡判定完成後，
                        // 才由統一的 turnEnded 流程重設倒數並解鎖棋盤。
                        this.time.delayedCall(counterDuration, () => {
                            if (this.gameState === 'resolving') this.events.emit('turnEnded');
                            SFX.duckBgm(false);
                        });
                    });
                }
            }
        });
    }

    resetCountdown() {
        this._countdown = this._countdownMax;
        this._updateTimerDisplay();
    }

    updateWordChargeDisplay() {
        if (!this._targetHelpText) return;
        const charge = Math.max(0, this.wordCharge || 0);
        const max = this.wordChargeThreshold || 3;
        const ruleLabel = this.worldBattleRule?.label ? `  ·  ${this.worldBattleRule.label}` : '';
        this._targetHelpText.setText(`單字魔力  ${charge} / ${max}${ruleLabel}  ·  點選敵人切換目標`);
        this._targetHelpText.setColor(charge >= max - 1 ? '#fff09b' : '#e2ece7');
    }

    pauseCountdown() {
        this._countdownPaused = true;
    }

    resumeCountdown() {
        this._countdownPaused = false;
    }

    _updateTimerDisplay() {
        if (!this._timerBarFill) return;
        const boardTotalW = this._boardRect?.w || 8 * BATTLE_LAYOUT.boardCell;
        const pct = Math.max(0, this._countdown / this._countdownMax);
        this._timerBarFill.width = Math.floor(boardTotalW * pct);
        // 顏色：>3 藍色, 2-3 黃色, <=1 紅色
        if (this._countdown > 3) {
            this._timerBarFill.fillColor = 0x44ccff;
            if (this._timerText) this._timerText.setColor('#44ccff');
        } else if (this._countdown > 1) {
            this._timerBarFill.fillColor = 0xffcc44;
            if (this._timerText) this._timerText.setColor('#ffcc44');
        } else {
            this._timerBarFill.fillColor = 0xff4444;
            if (this._timerText) this._timerText.setColor('#ff4444');
        }
        if (this._timerText) this._timerText.setText(`${Math.max(0, this._countdown)}秒`);
    }

    calculateComboBonus() {
        // 已廢棄，改用 calculateComboMultiplier()
        return 0;
    }

    calculateComboMultiplier() {
        // combo 累積消除倍率：2=1.1x, 3=1.2x, 4=1.35x, 5+=1.5x
        if (this.combo >= 5) return 1.5;
        if (this.combo >= 4) return 1.35;
        if (this.combo >= 3) return 1.2;
        if (this.combo >= 2) return 1.1;
        return 1.0;
    }

    updateComboDisplay() {
        if (this.combo >= 2) {
            this.comboText.setText(`連消 ×${this.combo}`).setVisible(true);
        } else {
            this.comboText.setVisible(false);
        }
    }

    showMissEffect(targetEnemy) {
        // 在敵人頭上顯示 MISS 文字（上飄消散），不另外呼叫 showBattleMessage 避免重疊
        const tx = targetEnemy?.x ?? this.scale.width / 2;
        const ty = (targetEnemy?.y ?? 350) - 60;
        const missText = this.add.text(tx, ty, '💨 MISS!', {
            fontSize: '56px', fontFamily: FONT, color: '#aaaaaa',
            stroke: '#000000', strokeThickness: 3
        }).setOrigin(0.5).setDepth(150);

        this.tweens.add({
            targets: missText,
            y: ty - 120,
            alpha: 0,
            duration: 900,
            ease: 'Power2',
            onComplete: () => missText.destroy()
        });
    }

    // ── 棋盤遮罩工具 ──
    showBoardMask() {
        if (this._boardMaskDom) return; // 已有遮罩
        // 用 DOM element 蓋在 canvas 上（Phaser depth 無法蓋過 HTML overlay）
        const canvas = document.querySelector('#game-container canvas');
        if (!canvas) return;
        const canvasRect = canvas.getBoundingClientRect();
        const scaleX = canvasRect.width / this.scale.width;
        const scaleY = canvasRect.height / this.scale.height;

        const fallbackW = 8 * BATTLE_LAYOUT.boardCell;
        const r = this._boardRect || {
            x: Math.round((this.scale.width - fallbackW) / 2),
            y: BATTLE_LAYOUT.boardY,
            w: fallbackW,
            h: 7 * BATTLE_LAYOUT.boardCell
        };
        const div = document.createElement('div');
        div.id = 'board-mask';
        div.style.cssText = [
            'position:fixed',
            `left:${canvasRect.left + r.x * scaleX}px`,
            `top:${canvasRect.top + r.y * scaleY}px`,
            `width:${r.w * scaleX}px`,
            `height:${r.h * scaleY}px`,
            'background:rgba(0,0,0,0.9)',
            'z-index:90',   // 在 canvas(無z-index) 上，但在 question-overlay(100) 下
            'pointer-events:none',
            'transition:opacity 0.2s',
        ].join(';');
        document.body.appendChild(div);
        this._boardMaskDom = div;
    }

    hideBoardMask() {
        if (!this._boardMaskDom) return;
        const div = this._boardMaskDom;
        this._boardMaskDom = null;
        div.style.opacity = '0';
        setTimeout(() => { if (div.parentNode) div.parentNode.removeChild(div); }, 350);
    }

    _resolveTacticalDamage(target, damage) {
        let adjusted = Math.max(1, Math.round(damage));
        const reasons = [];
        if (target?._vulnerableHits > 0) {
            const multiplier = target._vulnerableMultiplier || 1.3;
            adjusted = Math.max(1, Math.round(adjusted * multiplier));
            target._vulnerableHits--;
            reasons.push(`破綻 ×${multiplier.toFixed(1)}`);
        }
        const result = window.Match3Strategy?.getIncomingDamage({
            target,
            damage: adjusted,
            livingEnemies: this.enemies,
            worldId: this.stageData.world,
            bossWardUsed: this._bossWardUsed
        });
        if (result) {
            adjusted = result.damage;
            reasons.push(...result.reasons);
            if (result.reasons.includes('詛咒護甲')) this._bossWardUsed = true;
        }
        if (reasons.length) this.ui.showBattleMessage(reasons.join(' · '), '#ffe58a');
        return adjusted;
    }

    dealDamageToEnemy(damage, damageColor = '#ff4444', targetOverride = null) {
        const target = targetOverride && !targetOverride.isDead ? targetOverride : this.getTargetEnemy();
        if (!target) return;
        const resolvedDamage = this._resolveTacticalDamage(target, damage);

        // 決定攻擊等級
        const isFatal = target.hp > 0 && resolvedDamage >= target.hp;
        let slashLevel = 'light';
        if (isFatal)        slashLevel = 'fatal';
        else if (resolvedDamage >= 60) slashLevel = 'heavy';
        else if (resolvedDamage >= 25) slashLevel = 'normal';
        // else 'light'

        // Step 1：先播砍劈特效
        const slashX = target._card ? target._card.x : target.x;
        const slashY = target._card ? target._card.y : target.y;
        this.showSlashEffect(slashX, slashY, slashLevel, isFatal);

        // Step 2：延遲 400ms 後才造成傷害（讓砍劈圖先顯示）
        this.time.delayedCall(400, () => {
            // takeDamage 內部會呼叫 showDamageNumber，但我們需要傳入顏色
            const originalShow = target.showDamageNumber.bind(target);
            target.showDamageNumber = (dmg) => originalShow(dmg, damageColor);
            
            const actualDamage = target.takeDamage(resolvedDamage);
            this.totalDamageDealt += actualDamage;

            // 還原原始方法
            target.showDamageNumber = originalShow;

            // 敵人卡片受擊晃動
            if (target._card) this.shakeCard(target._card);

            this.updateMpBar();

            if (target.isDead) {
                this.selectedEnemy = null;
                const nextTarget = window.Match3Strategy?.getRecommendedTarget(this.enemies) || this.enemies.find(enemy => !enemy.isDead);
                if (nextTarget) this.selectEnemy(nextTarget, false, true);
                else {
                    if (this._targetMarker) this._targetMarker.setVisible(false);
                    if (this._targetGlow) this._targetGlow.clear();
                }
                this.onEnemyDefeated();
            }
        });

        // 攻擊全流程結束後解開遮罩（砍劈400ms + 傷害動畫1800ms）
        this.time.delayedCall(1000, () => this.hideBoardMask());
    }

    dealBasicDamageToEnemy(damage, damageColor = '#ff4444', targetOverride = null) {
        const target = targetOverride && !targetOverride.isDead ? targetOverride : this.getTargetEnemy();
        if (!target) return;
        const resolvedDamage = this._resolveTacticalDamage(target, damage);
        const originalShow = target.showDamageNumber.bind(target);
        target.showDamageNumber = value => originalShow(value, damageColor);
        const actualDamage = target.takeDamage(resolvedDamage);
        this.totalDamageDealt += actualDamage;
        target.showDamageNumber = originalShow;
        if (target._card) this.shakeCard(target._card);
        if (target.isDead) {
            this.selectedEnemy = null;
            const nextTarget = window.Match3Strategy?.getRecommendedTarget(this.enemies) || this.enemies.find(enemy => !enemy.isDead);
            if (nextTarget) this.selectEnemy(nextTarget, false, true);
            else {
                if (this._targetMarker) this._targetMarker.setVisible(false);
                if (this._targetGlow) this._targetGlow.clear();
            }
            this.onEnemyDefeated();
        }
        this.time.delayedCall(900, () => this.hideBoardMask());
    }

    onEnemyDefeated() {
        const allDead = this.enemies.every(e => e.isDead);
        
        if (allDead && !this._waveTransitionPending) {
            if (this.currentWave < this.totalWaves) {
                this._waveTransitionPending = true;
                this.gameState = 'waveTransition';
                this.isPlayerTurn = false;
                this.pauseCountdown();
                if (this.board) this.board.disable();
                this.enemies = [];
                const nextWave = this.currentWave + 1;
                // 等攻擊動畫結束後再出下一波
                this.time.delayedCall(2000, () => {
                    if (!this.sys?.isActive()) return;
                    this.createWave(nextWave);
                    // 全螢幕大字提示，字消失後才解鎖棋盤
                    this.combo = 0;
                    this.updateComboDisplay();
                    this.showWaveAnnouncement(nextWave, () => {
                        this._waveTransitionPending = false;
                        this.gameState = 'playing';
                        this.isPlayerTurn = true;
                        this.resetCountdown();
                        this.resumeCountdown();
                    });
                });
            } else {
                // 等攻擊動畫（slash 800ms + 傷害數字 1400ms）播完再顯示勝利
                // dealDamageToEnemy 已在 400ms 後造成傷害，再等 1600ms 讓動畫結束
                this.time.delayedCall(1600, () => this.onVictory());
            }
        }
    }

    applyEnemyTurnTraits(livingEnemies) {
        const living = (livingEnemies || []).filter(enemy => !enemy.isDead);
        if (!living.length) return;
        const support = living.find(enemy => enemy.role?.id === 'support');
        const treant = living.find(enemy => enemy.type === 'treant_boss');
        const healer = support || treant;
        if (!healer) return;

        const ratio = support ? 0.04 : 0.05;
        let healed = false;
        living.forEach(enemy => {
            if (enemy.hp >= enemy.maxHp) return;
            enemy.hp = Math.min(enemy.maxHp, enemy.hp + Math.ceil(enemy.maxHp * ratio));
            this._updateEnemyCardHp(enemy._card, enemy.hp, enemy.maxHp);
            healed = true;
        });
        if (healed) {
            const label = support ? `${support.name} · 支援治療` : '樹人首領 · 再生樹皮';
            this.ui.showBattleMessage(label, '#a9f3bc');
        }
    }

    // 答錯時敵人反擊（支援連錯 combo：連錯 N 次 → 傷害倍增 + 多段攻擊）
    enemyCounterAttack({ reason = 'wrongAnswer' } = {}) {
        if (this.gameState === 'victory' || this.gameState === 'defeat') return 0;
        
        const livingEnemies = this.enemies.filter(e => !e.isDead);
        if (livingEnemies.length === 0) return 0;

        // 連錯倍率是「整次反擊總傷害」；多段只分割動畫，不再把完整傷害重複計算。
        // 時間耗盡只採用該難度的基礎敵方傷害；連錯加成僅屬於答錯事件。
        const ws = reason === 'timeout' ? 1 : (this._wrongStreak || 1);
        const difficulty = window.selectedDifficulty || 1;
        const party = this.charManager.getActiveParty();
        const aliveParty = party.filter(c => this.charManager.isAlive(c.id));
        const counterProfile = match3GetEnemyCounterProfile({
            difficulty,
            wrongStreak: ws,
            reason,
            partySize: aliveParty.length || 1
        });
        const hitCount = counterProfile.hitCount;
        const minimumDamage = match3GetBattleTuning(difficulty).minDamagePerHit;

        // 反擊動畫結束後解開遮罩（多段攻擊需更長時間）
        const counterDuration = 900 + (hitCount - 1) * 700;
        this.time.delayedCall(counterDuration, () => this.hideBoardMask());
        
        // 敵方陣形：最高攻擊者主攻，其他敵人依職能提供部分火力。
        // 因此擊破任一敵人都會降低反擊，強攻者的影響最明顯。
        const firstEnemy = livingEnemies.reduce((best, enemy) => enemy.attack > best.attack ? enemy : best);
        let formationAttack = window.Match3Strategy?.getFormationAttack(livingEnemies) || (firstEnemy.attack || 10);
        const enragedBoss = livingEnemies.find(enemy => enemy.type === 'volcano_dragon' && enemy.hp / enemy.maxHp <= 0.5);
        if (enragedBoss) {
            formationAttack = Math.round(formationAttack * 1.25);
            this.ui.showBattleMessage('火山龍 · 熔火狂怒', '#ffae72');
        }
        const rawDamageTotal = Math.round(
            formationAttack *
            counterProfile.totalMultiplier *
            (this.worldBattleRule?.counterMultiplier || 1)
        );
        this.ui.showTurnAlert({
            eyebrow: 'ENEMY  ACTION',
            title: reason === 'timeout' ? '時間耗盡 · 敵方攻擊' : '答題失誤 · 敵方反擊',
            detail: `陣形威力 ${rawDamageTotal} · ${livingEnemies.length} 名敵人${hitCount > 1 ? ` · ${hitCount} 段連擊` : ''}`,
            color: UI_THEME.danger
        });

        if (aliveParty.length > 0) {
            // 多段攻擊：依 hitCount 分段延遲打
            const doHit = (hitIndex) => {
                if (this.gameState === 'victory' || this.gameState === 'defeat') return;

                const currentAlive = party.filter(c => this.charManager.isAlive(c.id));
                if (currentAlive.length === 0) return;

                const target = currentAlive[Math.floor(Math.random() * currentAlive.length)];
                const damage = match3GetCounterHitDamage({
                    rawDamageTotal,
                    hitCount,
                    hitIndex,
                    defense: target.defense || 0,
                    minimumDamage
                });
                this.charManager.takeDamage(target.id, damage);

                // 同步 this.player.hp
                const mainChar = this.charManager.getCurrentCharacter();
                if (target.id === mainChar.id) {
                    this.player.hp = target.currentHp ?? Math.max(0, this.player.hp - damage);
                }

                // 砍劈動畫（連擊時強度升一級）
                const card = this._charCards && this._charCards[target.id];
                if (card) {
                    const isCharFatal = (target.currentHp ?? this.player.hp) <= 0;
                    let slashLevel = isCharFatal ? 'fatal' : damage >= 30 ? 'heavy' : damage >= 15 ? 'normal' : 'light';
                    // 連擊時動畫升一級（最高 fatal 不變）
                    if (hitCount >= 2 && slashLevel === 'light')   slashLevel = 'normal';
                    if (hitCount >= 2 && slashLevel === 'normal')  slashLevel = 'heavy';
                    this.showSlashEffect(card.x, card.y, slashLevel, isCharFatal);
                    this.shakeCard(card);
                    this.showCharDamageNumber(card.x, card.y, damage);
                }

                this.updateHpBar();

                // 角色死亡卡片變灰
                if (!this.charManager.isAlive(target.id) && this._charCards && this._charCards[target.id]) {
                    this.setCardDead(this._charCards[target.id]);
                }

                // 下一段
                if (hitIndex + 1 < hitCount) {
                    this.time.delayedCall(700, () => doHit(hitIndex + 1));
                } else {
                    this.applyEnemyTurnTraits(livingEnemies);
                    // 全部打完後檢查全員陣亡
                    const stillAlive = party.filter(c => this.charManager.isAlive(c.id));
                    if (stillAlive.length === 0) {
                        this.player.hp = 0;
                        this.time.delayedCall(400, () => this.onDefeat());
                    }
                }
            };

            doHit(0);

        } else {
            // fallback：直接扣主角 HP（套用 player DEF）
            const damage = Math.max(minimumDamage, rawDamageTotal - (this.player.defense || 0));
            this.player.hp = Math.max(0, this.player.hp - damage);
            this.updateHpBar();
            // 砍劈動畫（打在第一張角色卡上）
            const mainCard = this._charCards && Object.values(this._charCards)[0];
            if (mainCard) {
                this.showSlashEffect(mainCard.x, mainCard.y);
                this.shakeCard(mainCard);
                this.showCharDamageNumber(mainCard.x, mainCard.y, damage);
            }
            if (this.player.hp <= 0) {
                this.onDefeat();
                return;
            }
        }
        
        if (typeof SFX !== 'undefined') SFX.playerHit();
        
        // 敵人攻擊動畫
        if (firstEnemy.sprite) {
            this.tweens.add({
                targets: firstEnemy.sprite,
                y: firstEnemy.y + 30,
                duration: 200,
                yoyo: true,
                ease: 'Sine.easeInOut'
            });
        }
        return counterDuration;
    }

    updateHpBar() {
        const hpPercent = this.player.hp / this.player.maxHp;
        this.playerHpBar.width = 300 * hpPercent;
        this.playerHpBar.fillColor = hpPercent > 0.5 ? 0x44ff44 : (hpPercent > 0.25 ? 0xffff44 : 0xff4444);
        // 更新角色卡片內的 HP 條
        const party = this.charManager.getActiveParty();
        party.forEach(c => {
            const currentHp = c.currentHp ?? c.maxHp;
            const pct = Math.max(0, currentHp / c.maxHp);

            // 卡片 HP 條
            if (this._charCards && this._charCards[c.id]) {
                this._updateEnemyCardHp(this._charCards[c.id], currentHp, c.maxHp);
            }
            // 舊版獨立 HP 條（如有）
            if (this._charHpBars) {
                const bar = this._charHpBars[c.id];
                if (bar) {
                    bar.fill.width = Math.floor(bar.maxW * pct);
                    bar.fill.fillColor = pct > 0.5 ? 0x44ff44 : (pct > 0.25 ? 0xffff44 : 0xff4444);
                }
            }
        });
        // 多角色 HUD
        if (this.party && this.party.length > 1) {
            this.ui.refreshPartyHUD(this.party, this.charManager);
        }
    }

    updateMpBar() {
        const mpPercent = this.player.mp / this.player.maxMp;
        this.playerMpBar.width = 300 * mpPercent;
    }

    updateUI() {
        this.updateHpBar();
        this.updateMpBar();
        this.ui.updateWave(this.currentWave, this.totalWaves);
        // 多角色 HUD 初次渲染
        if (this.party && this.party.length > 1) {
            this.ui.refreshPartyHUD(this.party, this.charManager);
        }
    }

    calculateStars() {
        const party = this.charManager.getActiveParty();
        const totals = party.reduce((sum, char) => {
            sum.current += Math.max(0, char.currentHp ?? char.maxHp);
            sum.max += char.maxHp;
            return sum;
        }, { current: 0, max: 0 });
        const hpPercent = totals.max > 0 ? totals.current / totals.max : this.player.hp / this.player.maxHp;
        const stats = this.wordSystem?.getStats?.() || { total: 0, accuracy: 0 };

        // 尚未出題的短戰鬥，以生存狀態評分；一旦有答題，就讓英文表現
        // 成為主要條件，避免只靠高血量取得滿星。
        if (!stats.total) {
            if (hpPercent >= 0.9) return 3;
            if (hpPercent >= 0.5) return 2;
            return 1;
        }

        let stars = 1;
        if (stats.accuracy >= 70 && hpPercent >= 0.35) stars++;
        if (stats.accuracy >= 90 && hpPercent >= 0.65) stars++;
        return stars;
    }

    onVictory() {
        this.gameState = 'victory';
        this.pauseCountdown();
        if (this._countdownEvent) this._countdownEvent.remove();
        // 鎖住棋盤輸入，防止遊戲結束後還能移動寶石
        this.input.enabled = false;
        if (this.board) this.board.selectedGem = null;
        
        this.stars = this.calculateStars();
        
        const rewards = this.rewardSystem.calculateBattleReward(this.stars, this.stageId);
        this.rewardSystem.grantRewards(rewards);
        if (this.ui) this.ui.updateGoldDisplay();  // 即時更新 HUD 金幣
        
        const worldMap = new WorldMap(this);
        worldMap.completeStage(this.stageId, this.stars);
        if (window.NickBlogProgress) {
            const stageNumber = Number(String(this.stageId).replace(/\D/g, '')) || 1;
            window.NickBlogProgress.record('match3', {
                event: 'complete', level: stageNumber, stars: this.stars
            });
        }
        
        const nextStageId = this.getNextStageId();
        if (nextStageId) worldMap.unlockStage(nextStageId);
        
        const stats = this.wordSystem.getStats();
        console.log(`[Battle] 勝利！星星：${this.stars}，獎勵：`, rewards);

        this._playVictoryEnergyGather();
        this.time.delayedCall(900, () => {
            this.showVictoryWithStars(this.stars, stats, rewards, nextStageId);
        });
    }

    _playVictoryEnergyGather() {
        const targetCard = this._charCards && Object.values(this._charCards)[0];
        if (!targetCard) return;
        const count = getEffectsMode() === 'compact' ? 7 : 16;
        for (let i = 0; i < count; i++) {
            const mote = this.add.circle(
                this.scale.width / 2 + Phaser.Math.Between(-520, 520),
                (this._boardRect?.y + this._boardRect?.h / 2 || 1202) + Phaser.Math.Between(-340, 340),
                Phaser.Math.Between(4, 9), 0xffe780, 0.9
            ).setDepth(250);
            this.tweens.add({
                targets: mote, x: targetCard.x, y: targetCard.y,
                alpha: 0, scale: 0.2, duration: 520,
                delay: i * 28, ease: 'Sine.easeIn',
                onComplete: () => mote.destroy()
            });
        }
        this.cameras.main.flash(240, 255, 225, 120, false);
    }

    getNextStageId() {
        const currentIndex = LEVEL_DATA.stages.findIndex(s => s.id === this.stageId);
        if (currentIndex >= 0 && currentIndex + 1 < LEVEL_DATA.stages.length) {
            return LEVEL_DATA.stages[currentIndex + 1].id;
        }
        return null;
    }

    showVictoryWithStars(stars, stats, rewards, nextStageId) {
        // 銷毀棋盤，防止結算畫面下方還能操作寶石
        if (this.board) {
            this.board.destroy();
            this.board = null;
        }

        // 最終關卡（stage_25）通關 → 特別演出
        if (!nextStageId) {
            this.showGameClearScreen(stars, stats, rewards);
            return;
        }

        // 整個勝利畫面用純 DOM（iOS Safari 相容）
        const existing = document.getElementById('victory-overlay');
        if (existing) existing.remove();

        const starsStr = '★'.repeat(stars) + '☆'.repeat(3 - stars);
        const difficultyName = { 1: '基礎', 2: '進階', 3: '挑戰' }[window.selectedDifficulty || 1];
        const overlay = document.createElement('div');
        overlay.id = 'victory-overlay';
        overlay.className = 'match3-result-overlay';
        overlay.innerHTML = `
            <section class="match3-result-panel" aria-labelledby="match3-result-title">
                <div class="match3-result-eyebrow">MISSION COMPLETE</div>
                <h1 id="match3-result-title">關卡完成</h1>
                <div class="match3-result-stars" aria-label="獲得 ${stars} 顆星">${starsStr}</div>
                <div class="match3-result-rewards">
                    <div><span>金幣</span><strong>+${rewards.gold}</strong></div>
                    <div><span>經驗</span><strong>+${rewards.exp}</strong></div>
                </div>
                <div class="match3-result-stats">
                    <span>答題正確率 <strong>${stats.accuracy}%</strong></span>
                    <span>${difficultyName} · 最高連鎖 ${this.maxChain} · 最高連答 ${this.maxAnswerStreak}</span>
                </div>
                <div class="match3-result-actions"></div>
            </section>
        `;

        const nextBtn = document.createElement('button');
        nextBtn.textContent = '前往下一關';
        nextBtn.className = 'match3-result-button is-primary';

        const mapBtn = document.createElement('button');
        mapBtn.textContent = '返回世界進度';
        mapBtn.className = 'match3-result-button';

        const goNext = () => { overlay.remove(); this.scene.start('BattleScene', { stageId: nextStageId }); };
        const goMap  = () => { overlay.remove(); this.scene.start('WorldMapScene'); };

        nextBtn.addEventListener('touchstart', (e) => { e.preventDefault(); goNext(); }, { passive: false });
        nextBtn.addEventListener('mousedown',  goNext);
        mapBtn.addEventListener('touchstart',  (e) => { e.preventDefault(); goMap(); }, { passive: false });
        mapBtn.addEventListener('mousedown',   goMap);

        const actions = overlay.querySelector('.match3-result-actions');
        actions.appendChild(nextBtn);
        actions.appendChild(mapBtn);
        document.body.appendChild(overlay);

        this.events.once('shutdown', () => overlay.remove());
    }

    showGameClearScreen(stars, stats, rewards) {
        // 全 DOM 通關畫面（iOS Safari 相容）
        const existing = document.getElementById('game-clear-overlay');
        if (existing) existing.remove();

        const starsStr = '★'.repeat(stars) + '☆'.repeat(3 - stars);
        const difficultyName = { 1: '基礎', 2: '進階', 3: '挑戰' }[window.selectedDifficulty || 1];
        const overlay = document.createElement('div');
        overlay.id = 'game-clear-overlay';
        overlay.className = 'match3-result-overlay is-final';
        overlay.innerHTML = `
            <section class="match3-result-panel" aria-labelledby="match3-clear-title">
                <div class="match3-result-eyebrow">ADVENTURE COMPLETE</div>
                <h1 id="match3-clear-title">五界試煉完成</h1>
                <p class="match3-result-copy">你已征服所有世界，成為傳說中的單字魔法師。</p>
                <div class="match3-result-stars" aria-label="獲得 ${stars} 顆星">${starsStr}</div>
                <div class="match3-result-rewards">
                    <div><span>金幣</span><strong>+${rewards.gold}</strong></div>
                    <div><span>經驗</span><strong>+${rewards.exp}</strong></div>
                </div>
                <div class="match3-result-stats">
                    <span>最終答題正確率 <strong>${stats.accuracy}%</strong></span>
                    <span>${difficultyName} · 最高連鎖 ${this.maxChain} · 最高連答 ${this.maxAnswerStreak}</span>
                </div>
                <div class="match3-result-actions"></div>
            </section>
        `;

        const backBtn = document.createElement('button');
        backBtn.textContent = '返回世界進度';
        backBtn.className = 'match3-result-button is-primary';

        const goMap = () => { overlay.remove(); this.scene.start('WorldMapScene'); };
        backBtn.addEventListener('touchstart', (e) => { e.preventDefault(); goMap(); }, { passive: false });
        backBtn.addEventListener('mousedown', goMap);

        overlay.querySelector('.match3-result-actions').appendChild(backBtn);
        document.body.appendChild(overlay);
        this.events.once('shutdown', () => overlay.remove());
    }

    onDefeat() {
        this.gameState = 'defeat';
        this.pauseCountdown();
        if (this._countdownEvent) this._countdownEvent.remove();
        // 鎖住棋盤輸入
        this.input.enabled = false;
        if (this.board) this.board.selectedGem = null;
        // 死亡重置出題紀錄
        window.getWordSystem().resetUsedWords();
        
        const stats = this.wordSystem.getStats();
        console.log(`[Battle] 失敗...`);
        document.body.classList.add('match3-defeat');
        
        this.ui.showBattleMessage('💔 挑戰失敗', '#ff4444');
        
        this.time.delayedCall(1500, () => {
            this.ui.showGameOverScreen(() => this.scene.restart());
        });
    }

    shutdown() {
        document.body.classList.remove('match3-defeat');
        if (this.ui) {
            this.ui.destroy();
            this.ui = null;
        }
        // 清除事件監聽器，避免 scene restart 時累積
        this.events.off('gemsMatched');
        this.events.off('chainCombo');
        this.events.off('specialGemActivated');
        this.events.off('turnEnded');
        
        // 清除棋盤
        if (this.board) {
            this.board.forceUnlock();
            this.board.destroy();
            this.board = null;
        }
    }
}
