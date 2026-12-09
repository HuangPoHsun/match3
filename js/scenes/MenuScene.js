// ============================================
// 主選單場景
// ============================================
class MenuScene extends Phaser.Scene {
    constructor() {
        super({ key: 'MenuScene' });
        this.charManager = window.getCharManager();
        this.rewardSystem = new RewardSystem(this.charManager);
    }

    create() {
        console.log('[Menu] 主選單場景');
        console.log('[Menu] input.enabled:', this.input.enabled);
        console.log('[Menu] scale:', this.scale.width, 'x', this.scale.height);
        console.log('[Menu] canvas CSS size:', this.game.canvas.style.width, 'x', this.game.canvas.style.height);

        // 強制確保 input 開啟
        this.input.enabled = true;
        this.input.setDefaultCursor('pointer');
        this.sound.mute = isMatch3Muted();
        const savedDifficulty = Number(localStorage.getItem('match3Difficulty'));
        if ([1, 2, 3].includes(savedDifficulty)) window.selectedDifficulty = savedDifficulty;
        else if (window.selectedDifficulty === undefined) window.selectedDifficulty = 1;

        // 切回主選單 BGM
        const battleBgm = this.sound.get('bgm_battle');
        if (battleBgm && battleBgm.isPlaying) battleBgm.stop();
        const menuBgm = this.sound.get('bgm_menu');
        if (menuBgm) { menuBgm.volume = 0.07; if (!menuBgm.isPlaying) menuBgm.play(); }

        this.createBackground();
        this.createTitle();
        window.ThreeVFX?.setAmbient(this, 'menu');
        // this.createPlayerInfo();  // 暫時隱藏玩家資訊框，讓菜單有更多空間
        this.createMenuButtons();
        // DOM workaround 已移除（Phaser input 在 iOS 已修復，touch-action: none fix）
        // 清除任何殘留的舊 DOM overlay
        document.querySelectorAll('#menu-dom-overlay').forEach(el => el.remove());

        console.log('[Menu] 按鈕建立完成');
    }

    // 彈窗開啟時：隱藏 DOM 主選單按鈕，加 DOM 關閉 overlay
    showDOMForPanel(onClose) {
        const el = document.getElementById('menu-dom-overlay');
        if (el) el.style.display = 'none';

        const closeOverlay = document.createElement('div');
        closeOverlay.id = 'menu-panel-close-overlay';
        closeOverlay.style.cssText = `
            position: fixed; inset: 0; z-index: 600;
            pointer-events: none;
        `;
        // 關閉按鈕（底部）
        const canvas = this.game.canvas;
        const rect = canvas.getBoundingClientRect();
        const scaleY = rect.height / this.scale.height;
        const closeBtn = document.createElement('button');
        closeBtn.textContent = '✕ 關閉';
        closeBtn.style.cssText = `
            position: absolute;
            bottom: ${Math.max(Math.round(rect.height * 0.03), 18)}px;
            left: 50%; transform: translateX(-50%);
            padding: ${Math.round(24 * scaleY)}px ${Math.round(80 * scaleY)}px;
            background: #173a30; border: 2px solid #d8c984;
            border-radius: 14px; color: #f4f1e8;
            font-size: clamp(18px, 5vw, 22px);
            font-family: 'Noto Serif TC', 'PingFang TC', 'Microsoft JhengHei', serif; font-weight: 700;
            cursor: pointer; pointer-events: all;
            -webkit-tap-highlight-color: transparent;
            box-shadow: 0 10px 28px rgba(0,0,0,.42);
            z-index: 601;
        `;
        let closed = false;
        const fire = (e) => {
            if (closed) return;
            closed = true;
            if (e.cancelable) e.preventDefault();
            this.hideDOMForPanel();
            if (onClose) onClose();
        };
        closeBtn.addEventListener('touchstart', fire, { passive: false });
        closeBtn.addEventListener('click', fire);
        closeOverlay.appendChild(closeBtn);
        document.body.appendChild(closeOverlay);
    }

    // 彈窗關閉時：恢復 DOM 主選單按鈕，移除 panel close overlay
    hideDOMForPanel() {
        const closeEl = document.getElementById('menu-panel-close-overlay');
        if (closeEl) closeEl.remove();
        const el = document.getElementById('menu-dom-overlay');
        if (el) el.style.display = '';
    }

    createBackground() {
        // 圖片優先，fallback 才畫漸層
        const bgKey = this.textures.exists('menu_bg') ? 'menu_bg' : null;
        if (bgKey) {
            this.add.image(this.scale.width / 2, this.scale.height / 2, bgKey)
                .setDisplaySize(this.scale.width, this.scale.height)
                .setDepth(-1);
        } else {
            const graphics = this.add.graphics();
            graphics.fillStyle(0x1a1a2e);
            graphics.fillRect(0, 0, this.scale.width, this.scale.height);
            for (let i = 0; i < 20; i++) {
                const x = Phaser.Math.Between(0, this.scale.width);
                const y = Phaser.Math.Between(0, this.scale.height);
                this.add.text(x, y, '✨', { fontSize: '16px' }).setAlpha(0.3);
            }
        }
    }

    createTitle() {
        const cx = this.scale.width / 2;
        const W = this.scale.width;
        const H = this.scale.height;

        // 深色漸層式遮罩，讓背景保留氣氛但不干擾資訊層級。
        this.add.rectangle(cx, H / 2, W, H, 0x020b0a, 0.58).setDepth(0);
        this.add.rectangle(cx, 410, W, 820, 0x03110f, 0.38).setDepth(0);

        // 魔法學院印記：以幾何線條取代大型 Emoji。
        const crest = this.add.graphics().setDepth(1);
        crest.lineStyle(3, 0xcbbd7a, 0.82);
        crest.strokeCircle(cx, 238, 92);
        crest.lineStyle(1, 0xcbbd7a, 0.42);
        crest.strokeCircle(cx, 238, 72);
        crest.beginPath();
        crest.moveTo(cx - 48, 238); crest.lineTo(cx + 48, 238);
        crest.moveTo(cx, 190); crest.lineTo(cx, 286);
        crest.strokePath();

        this.add.text(cx, 238, 'W', {
            fontSize: TYPE_SCALE.display, fontFamily: LATIN_DISPLAY_FONT, fontStyle: 'bold', color: UI_THEME.goldBright
        }).setOrigin(0.5).setDepth(2);

        this.add.text(cx, 92, 'THE ACADEMY OF WORD MAGIC', {
            fontSize: TYPE_SCALE.label, fontFamily: LATIN_DISPLAY_FONT, color: UI_THEME.muted,
            letterSpacing: 5
        }).setOrigin(0.5).setDepth(1);

        this.add.text(cx, 410, '英文單字魔法師', {
            fontSize: TYPE_SCALE.hero, fontFamily: DISPLAY_FONT, fontStyle: 'bold', color: UI_THEME.text,
            stroke: '#07110f', strokeThickness: 3
        }).setOrigin(0.5).setDepth(1);

        this.add.text(cx, 535, 'WORD WIZARD', {
            fontSize: TYPE_SCALE.subheading, fontFamily: LATIN_DISPLAY_FONT, fontStyle: 'bold',
            color: UI_THEME.gold, letterSpacing: 9
        }).setOrigin(0.5).setDepth(1);

        const rule = this.add.graphics().setDepth(1);
        rule.lineStyle(2, 0xcbbd7a, 0.45);
        rule.beginPath(); rule.moveTo(cx - 300, 612); rule.lineTo(cx - 52, 612); rule.strokePath();
        rule.beginPath(); rule.moveTo(cx + 52, 612); rule.lineTo(cx + 300, 612); rule.strokePath();
        rule.fillStyle(0xcbbd7a, 0.75); rule.fillCircle(cx, 612, 5);

        this.add.text(cx, 665, '以詞彙為咒語，在符文戰場展開冒險', {
            fontSize: TYPE_SCALE.body, fontFamily: FONT, color: UI_THEME.textSoft, letterSpacing: 1
        }).setOrigin(0.5).setDepth(1);

        // 少量環境光點，完整特效模式才啟用，維持高級而克制的動態感。
        if (getEffectsMode() === 'full') {
            for (let i = 0; i < 9; i++) {
                const mote = this.add.circle(
                    Phaser.Math.Between(110, W - 110),
                    Phaser.Math.Between(110, 700),
                    Phaser.Math.Between(2, 5), 0xded08c, Phaser.Math.FloatBetween(0.18, 0.42)
                ).setDepth(1);
                this.tweens.add({
                    targets: mote, y: mote.y - Phaser.Math.Between(18, 42),
                    alpha: { from: mote.alpha, to: 0.08 }, duration: Phaser.Math.Between(1800, 3200),
                    delay: Phaser.Math.Between(0, 900), yoyo: true, repeat: -1, ease: 'Sine.easeInOut'
                });
            }
        }
    }

    createPlayerInfo() {
        const cx   = this.scale.width / 2;
        const W    = this.scale.width;
        const H    = this.scale.height;
        const char = this.charManager.getCurrentCharacter();
        const elemColors = ELEMENT_COLORS[char.element] || ELEMENT_COLORS['null'];
        const borderColor = Phaser.Display.Color.HexStringToColor(elemColors.border).color;

        // 資訊框（1100×220）
        const boxW = 1100, boxH = 220;
        const boxY = H * 0.38;
        this.add.rectangle(cx, boxY, boxW, boxH, 0x080818, 0.88)
            .setStrokeStyle(3, borderColor).setDepth(1);

        // 左側：角色圖片（contain in 170×200）
        const imgKey = 'char_' + char.id;
        if (this.textures.exists(imgKey)) {
            const orig  = this.textures.get(imgKey).getSourceImage();
            const origW = orig.width  || 768;
            const origH = orig.height || 1024;
            const scale = Math.min(170 / origW, 200 / origH);
            const imgX  = cx - boxW/2 + 110;
            this.add.image(imgX, boxY, imgKey)
                .setDisplaySize(Math.round(origW * scale), Math.round(origH * scale))
                .setOrigin(0.5).setDepth(2);
        }

        // 右側：角色名 + 金幣
        const textX = cx - boxW/2 + 270;
        this.add.text(textX, boxY - 48, char.name, {
            fontSize: '58px', fontFamily: FONT, color: elemColors.light || '#ffffff',
            fontStyle: 'bold'
        }).setOrigin(0, 0.5).setDepth(2);

        this.add.text(textX, boxY + 42, `💰 ${this.charManager.getGold()}`, {
            fontSize: '46px', fontFamily: FONT, color: '#ffd700'
        }).setOrigin(0, 0.5).setDepth(2);
    }

    createMenuButtons() {
        const cx = this.scale.width / 2;
        const W = this.scale.width;
        const H = this.scale.height;
        const GOLD = UI_THEME.goldHex;
        const PANEL = UI_THEME.panel;
        const TEXT = UI_THEME.text;
        const MUTED = UI_THEME.muted;

        const drawRoundedPanel = (graphics, x, y, w, h, fill, border, lineWidth = 2, alpha = 0.94, radius = 26) => {
            graphics.clear();
            graphics.fillStyle(0x000000, 0.28);
            graphics.fillRoundedRect(x - w / 2 + 7, y - h / 2 + 9, w, h, radius);
            graphics.fillStyle(fill, alpha);
            graphics.fillRoundedRect(x - w / 2, y - h / 2, w, h, radius);
            graphics.lineStyle(lineWidth, border, 0.82);
            graphics.strokeRoundedRect(x - w / 2, y - h / 2, w, h, radius);
        };

        // 主控制面板，將操作區與背景插畫清楚分層。
        const shell = this.add.graphics().setDepth(1);
        shell.fillStyle(0x03100e, 0.72);
        shell.fillRoundedRect(84, 748, W - 168, 1360, 42);
        shell.lineStyle(1, GOLD, 0.34);
        shell.strokeRoundedRect(84, 748, W - 168, 1360, 42);

        this.add.text(132, 790, 'LEARNING MODE', {
            fontSize: TYPE_SCALE.caption, fontFamily: LATIN_DISPLAY_FONT, color: UI_THEME.muted, letterSpacing: 4
        }).setDepth(3);
        this.add.text(132, 842, '選擇學習強度', {
            fontSize: TYPE_SCALE.button, fontFamily: DISPLAY_FONT, fontStyle: 'bold', color: UI_THEME.text
        }).setDepth(3);

        const difficultyCards = [
            { numeral: 'I', title: '基礎', detail: '常用單字 · 四選一', difficulty: 1, accent: 0x82b89b },
            { numeral: 'II', title: '進階', detail: '擴充題庫 · 10 秒思考', difficulty: 2, accent: 0x83aeca },
            { numeral: 'III', title: '挑戰', detail: '高階字彙 · 8 秒思考', difficulty: 3, accent: 0xc99375 }
        ];
        const diffRefs = [];
        const diffW = 380;
        const diffH = 238;
        const diffGap = 405;
        const diffY = 1040;

        const selectedSummary = this.add.text(cx, 1208, '', {
            fontSize: TYPE_SCALE.label, fontFamily: FONT, color: UI_THEME.textSoft
        }).setOrigin(0.5).setDepth(4);

        const updateDifficulty = (difficulty) => {
            diffRefs.forEach(ref => {
                const selected = ref.data.difficulty === difficulty;
                drawRoundedPanel(ref.panel, ref.x, diffY, diffW, diffH,
                    selected ? 0x132822 : PANEL,
                    selected ? ref.data.accent : 0x53645d,
                    selected ? 4 : 1,
                    selected ? 0.98 : 0.86,
                    24
                );
                ref.title.setColor(selected ? UI_THEME.text : UI_THEME.textSoft);
                ref.detail.setColor(selected ? UI_THEME.textSoft : UI_THEME.muted);
                ref.marker.setVisible(selected);
            });
            const current = difficultyCards.find(item => item.difficulty === difficulty) || difficultyCards[0];
            const tuning = match3GetBattleTuning(difficulty);
            selectedSummary.setText(`目前選擇：${current.title}模式 · 敵方傷害 ${Math.round(tuning.attackScale * 100)}%`);
        };

        difficultyCards.forEach((data, i) => {
            const x = cx + (i - 1) * diffGap;
            const panel = this.add.graphics().setDepth(2);
            const zone = this.add.zone(x, diffY, diffW, diffH)
                .setInteractive({ useHandCursor: true }).setDepth(5);
            const numeral = this.add.text(x, diffY - 63, data.numeral, {
                fontSize: '36px', fontFamily: LATIN_DISPLAY_FONT,
                color: Phaser.Display.Color.IntegerToColor(data.accent).rgba, letterSpacing: 2
            }).setOrigin(0.5).setDepth(3);
            const title = this.add.text(x, diffY - 4, data.title, {
                fontSize: TYPE_SCALE.heading, fontFamily: DISPLAY_FONT, fontStyle: 'bold', color: TEXT
            }).setOrigin(0.5).setDepth(3);
            const detail = this.add.text(x, diffY + 64, data.detail, {
                fontSize: TYPE_SCALE.label, fontFamily: FONT, color: MUTED
            }).setOrigin(0.5).setDepth(3);
            const marker = this.add.rectangle(x, diffY + diffH / 2 - 8, 92, 4, data.accent, 1)
                .setOrigin(0.5).setDepth(4);
            diffRefs.push({ data, x, panel, zone, numeral, title, detail, marker });

            zone.on('pointerdown', () => {
                window.selectedDifficulty = data.difficulty;
                localStorage.setItem('match3Difficulty', String(data.difficulty));
                updateDifficulty(data.difficulty);
            });
            zone.on('pointerover', () => {
                if (window.selectedDifficulty !== data.difficulty) {
                    drawRoundedPanel(panel, x, diffY, diffW, diffH, 0x0d201c, data.accent, 2, 0.94, 24);
                }
            });
            zone.on('pointerout', () => updateDifficulty(window.selectedDifficulty || 1));
        });
        updateDifficulty(window.selectedDifficulty || 1);

        const makeActionButton = ({ x, y, w, h, title, subtitle, action, primary = false }) => {
            const panel = this.add.graphics().setDepth(2);
            const zone = this.add.zone(x, y, w, h)
                .setInteractive({ useHandCursor: true }).setDepth(5);
            const render = (hover = false) => drawRoundedPanel(
                panel, x, y, w, h,
                primary ? (hover ? 0x29483b : 0x203b32) : (hover ? 0x142823 : 0x0a1c18),
                primary ? 0xd9ca83 : (hover ? 0x9eb9ad : 0x556b62),
                primary ? 3 : (hover ? 2 : 1), 0.98, primary ? 30 : 24
            );
            render(false);
            const titleText = this.add.text(x, y + (subtitle ? -20 : 0), title, {
                fontSize: primary ? TYPE_SCALE.title : TYPE_SCALE.subheading,
                fontFamily: primary ? DISPLAY_FONT : FONT,
                fontStyle: 'bold', color: primary ? '#f4e9b7' : TEXT,
                letterSpacing: primary ? 1 : 0
            }).setOrigin(0.5).setDepth(3);
            if (subtitle) {
                this.add.text(x, y + 41, subtitle, {
                    fontSize: TYPE_SCALE.label, fontFamily: FONT, color: MUTED
                }).setOrigin(0.5).setDepth(3);
            }
            zone.on('pointerover', () => render(true));
            zone.on('pointerout', () => render(false));
            zone.on('pointerdown', action);
            return { panel, zone, titleText };
        };

        makeActionButton({
            x: cx, y: 1360, w: 1030, h: 164,
            title: '開始冒險', subtitle: '前往世界地圖，繼續你的單字旅程',
            action: () => this.startGame(), primary: true
        });

        makeActionButton({
            x: cx - 260, y: 1570, w: 500, h: 148,
            title: '角色編成', subtitle: '查看與調整隊伍',
            action: () => this.showCharacterSelect()
        });
        makeActionButton({
            x: cx + 260, y: 1570, w: 500, h: 148,
            title: '學習成果', subtitle: '熟練度與待複習',
            action: () => this.showWordBook()
        });
        makeActionButton({
            x: cx, y: 1758, w: 1030, h: 128,
            title: '遊戲設定', subtitle: '', action: () => this.showSettings()
        });

        // 系統特色採用文字標籤，不用大量圖示搶走主操作焦點。
        const featureY = 1968;
        ['符文三消戰鬥', '英文單字練習', '角色隊伍養成'].forEach((label, i) => {
            const x = cx + (i - 1) * 350;
            this.add.text(x, featureY, label, {
                fontSize: TYPE_SCALE.label, fontFamily: FONT, color: UI_THEME.muted, letterSpacing: 1
            }).setOrigin(0.5).setDepth(3);
            if (i < 2) this.add.circle(x + 175, featureY, 3, GOLD, 0.65).setDepth(3);
        });

        const footerY = 2445;
        const footerStyle = { fontSize: TYPE_SCALE.caption, fontFamily: FONT, color: UI_THEME.muted };
        const homeTxt = this.add.text(72, footerY, '返回學習樂園', footerStyle)
            .setOrigin(0, 0.5).setDepth(2).setInteractive({ useHandCursor: true });
        homeTxt.on('pointerdown', () => { window.open('https://nickblog.space', '_self'); });
        homeTxt.on('pointerover', () => homeTxt.setColor('#e8dfb5'));
        homeTxt.on('pointerout', () => homeTxt.setColor('#7f958b'));

        this.add.text(cx, footerY, 'VERSION 0.10.6', {
            fontSize: TYPE_SCALE.micro, fontFamily: LATIN_DISPLAY_FONT, color: UI_THEME.faint, letterSpacing: 3
        }).setOrigin(0.5).setDepth(2);

        const contactTxt = this.add.text(W - 72, footerY, '意見回報', footerStyle)
            .setOrigin(1, 0.5).setDepth(2).setInteractive({ useHandCursor: true });
        contactTxt.on('pointerdown', () => { window.open('mailto:nickpower0511@gmail.com'); });
        contactTxt.on('pointerover', () => contactTxt.setColor('#e8dfb5'));
        contactTxt.on('pointerout', () => contactTxt.setColor('#7f958b'));
    }

    startGame() {
        if (window.selectedDifficulty === undefined) {
            window.selectedDifficulty = 1;  // 預設低年級
        }
        const diffNames = { 1: '基礎', 2: '進階', 3: '挑戰' };
        console.log(`[Menu] 開始遊戲：${diffNames[window.selectedDifficulty]}`);
        this.scene.start('WorldMapScene');
    }
}
