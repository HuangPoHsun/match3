// ============================================
// 英文單字魔法師 - 場景系統
// ============================================
// 字型、字級與語意色彩由 theme.js 在所有模組前建立，避免跨檔載入順序中斷。
const BATTLE_LAYOUT = Object.freeze({
    boardCell: 165,
    boardY: 625,
    cardW: 315,
    cardH: 420,
    cardSpacing: 322,
    enemyY: 370,
    playerY: 2010,
    timerY: 608
});

// 舊分頁可能快取了尚未載入 balance.js 的 index.html；主程式必須仍可獨立啟動。
// 這組 fallback 與 balance.js 相同，避免版本更新期間卡在世界地圖或 Boss 入口。
const MATCH3_FALLBACK_TUNING = Object.freeze({
    1: Object.freeze({ attackScale: 0.90, minDamagePerHit: 2, baseTime: 12, wordCharge: 3,
        partyPressurePerExtraMember: 0.03, streakMultipliers: [1.00, 1.05, 1.10, 1.20], streakHits: [1, 1, 1, 1] }),
    2: Object.freeze({ attackScale: 1.00, minDamagePerHit: 3, baseTime: 10, wordCharge: 3,
        partyPressurePerExtraMember: 0.05, streakMultipliers: [1.00, 1.15, 1.30, 1.50], streakHits: [1, 1, 2, 2] }),
    3: Object.freeze({ attackScale: 1.12, minDamagePerHit: 4, baseTime: 8, wordCharge: 2,
        partyPressurePerExtraMember: 0.06, streakMultipliers: [1.00, 1.25, 1.50, 2.00], streakHits: [1, 2, 2, 3] })
});

function match3GetBattleTuning(difficulty) {
    if (typeof window.getBattleTuning === 'function') return window.getBattleTuning(difficulty);
    return MATCH3_FALLBACK_TUNING[Number(difficulty)] || MATCH3_FALLBACK_TUNING[1];
}

function match3GetEnemyCounterProfile({ difficulty = 1, wrongStreak = 1, reason = 'wrongAnswer', partySize = 1 } = {}) {
    if (typeof window.getEnemyCounterProfile === 'function') {
        return window.getEnemyCounterProfile({ difficulty, wrongStreak, reason, partySize });
    }
    const tuning = match3GetBattleTuning(difficulty);
    const streak = reason === 'timeout' ? 1 : Math.max(1, Number(wrongStreak) || 1);
    const index = Math.min(3, streak - 1);
    const extraMembers = Math.max(0, Math.min(4, (Number(partySize) || 1) - 1));
    const partyPressure = 1 + extraMembers * tuning.partyPressurePerExtraMember;
    const streakMultiplier = reason === 'timeout' ? 1 : tuning.streakMultipliers[index];
    return {
        hitCount: reason === 'timeout' ? 1 : tuning.streakHits[index],
        streakMultiplier,
        partyPressure,
        totalMultiplier: streakMultiplier * partyPressure
    };
}

function match3GetCounterHitDamage(options = {}) {
    if (typeof window.getCounterHitDamage === 'function') return window.getCounterHitDamage(options);
    const total = Math.max(0, Math.round(Number(options.rawDamageTotal) || 0));
    const hits = Math.max(1, Math.round(Number(options.hitCount) || 1));
    const index = Math.max(0, Math.min(hits - 1, Math.round(Number(options.hitIndex) || 0)));
    const rawHit = Math.floor(total / hits) + (index < total % hits ? 1 : 0);
    return Math.max(Number(options.minimumDamage) || 1, rawHit - Math.max(0, Number(options.defense) || 0));
}

function match3SplitDamageAcrossHits(totalDamage, hitCount) {
    if (typeof window.Match3Strategy?.splitDamageAcrossHits === 'function') {
        return window.Match3Strategy.splitDamageAcrossHits(totalDamage, hitCount);
    }
    const total = Math.max(0, Math.round(Number(totalDamage) || 0));
    const hits = Math.max(1, Math.round(Number(hitCount) || 1));
    const base = Math.floor(total / hits);
    const remainder = total % hits;
    return Array.from({ length: hits }, (_, index) => base + (index < remainder ? 1 : 0));
}

// 世界規則第一版：用小幅、可預測的差異建立區域手感，避免只靠堆高 HP。
// 數值刻意保守，後續可依實際通關率獨立調整。
const WORLD_BATTLE_RULES = Object.freeze({
    forest: { label: '森林祝福', timerDelta: 1, damageMultiplier: 1.00, counterMultiplier: 1.00 },
    ice:    { label: '冰霜共鳴', timerDelta: 0, damageMultiplier: 1.05, counterMultiplier: 1.00 },
    lava:   { label: '熔岩爆發', timerDelta: -1, damageMultiplier: 1.10, counterMultiplier: 1.00 },
    castle: { label: '暗影壓力', timerDelta: -1, damageMultiplier: 1.05, counterMultiplier: 1.10 },
    heaven: { label: '神殿試煉', timerDelta: -1, damageMultiplier: 1.15, counterMultiplier: 1.10 }
});

const ACTIVE_SKILLS = Object.freeze({
    flora:  Object.freeze({ name: '森之再生', detail: '全隊恢復 18% 生命' }),
    ember:  Object.freeze({ name: '灼熱印記', detail: '目標接下來 2 次受傷 +30%' }),
    marina: Object.freeze({ name: '潮汐祝福', detail: '全隊恢復 10%，倒數 +5 秒' }),
    volt:   Object.freeze({ name: '雷霆封鎖', detail: '本波敵方攻擊力降低 25%' }),
    shadow: Object.freeze({ name: '暗影破綻', detail: '目標下一次受傷 +50%' })
});

const CHARACTER_ROLES = Object.freeze({
    flora: '治療 · 續航', ember: '輸出 · 增傷', marina: '治療 · 控時',
    volt: '防禦 · 控場', shadow: '輸出 · 爆發'
});
const ELEMENT_LABELS = Object.freeze({ wood: '木', fire: '火', water: '水', light: '光', dark: '暗' });

// 只管理本遊戲使用的儲存欄位，避免重置時誤刪 nickblog.space 其他遊戲資料。
const MATCH3_STORAGE_KEYS = window.Match3SaveManager?.storageKeys || Object.freeze([
    'characterData', 'stageProgress', 'wordLevel', 'wordMistakes', 'wordLearningProgress',
    'match3Difficulty', 'match3Effects', 'match3Muted', 'match3TutorialV2'
]);

function isMatch3Muted() {
    return localStorage.getItem('match3Muted') === 'true';
}

function setMatch3Muted(scene, muted) {
    const next = Boolean(muted);
    localStorage.setItem('match3Muted', String(next));
    if (scene?.sound) scene.sound.mute = next;
    return next;
}

function resetMatch3Storage() {
    if (window.Match3SaveManager) window.Match3SaveManager.reset();
    else MATCH3_STORAGE_KEYS.forEach(key => localStorage.removeItem(key));
}

function getEffectsMode() {
    return localStorage.getItem('match3Effects') ||
        ((window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
          navigator.connection?.saveData ||
          (navigator.deviceMemory && navigator.deviceMemory <= 4)) ? 'compact' : 'full');
}

// ============================================
// 卡牌風格 - 屬性顏色與 Emoji
// ============================================
const ELEMENT_COLORS = {
    fire:  { border: '#ff6b4a', bg: '#351713', light: '#ffb09d' },
    water: { border: '#4ba8ff', bg: '#10243a', light: '#a8d6ff' },
    wood:  { border: '#59d77a', bg: '#12331e', light: '#b0f0bf' },
    light: { border: '#f3d86a', bg: '#383115', light: '#fff0ae' },
    dark:  { border: '#ad75e8', bg: '#241536', light: '#ddbcff' },
    null:  { border: '#9aa7b8', bg: '#1c2430', light: '#d4dbe4' },
};

const ELEMENT_EMOJI = {
    fire: '🔥', water: '💧', wood: '🌿', light: '⚡', dark: '🌑', null: '⚪'
};

// ============================================
// 屬性相剋系統（神魔之塔三環 + 光暗互剋）
// ============================================
const ELEMENTS = {
    fire:  { name: '🔥火', color: 0xff4400 },
    water: { name: '💧水', color: 0x0088ff },
    wood:  { name: '🌿木', color: 0x44cc00 },
    light: { name: '💡光', color: 0xffee44 },
    dark:  { name: '🌑暗', color: 0x8833cc },
};

// 相剋表：key 剋 value（傷害 ×2）
const ELEMENT_STRONG = {
    fire:  'wood',   // 火克木
    wood:  'water',  // 木克水
    water: 'fire',   // 水克火
    light: 'dark',   // 光克暗
    dark:  'light',  // 暗克光
};

// 被剋表：key 被 value 剋（傷害 ×0.5）
const ELEMENT_WEAK = {
    wood:  'fire',
    water: 'wood',
    fire:  'water',
    dark:  'light',
    light: 'dark',
};

// 計算屬性倍率（×1.3 / ×0.7 / ×1.0）
function getElementMultiplier(attackerElement, defenderElement) {
    const advantage = { fire: 'wood', wood: 'water', water: 'fire', light: 'dark', dark: 'light' };
    if (!attackerElement || !defenderElement) return 1.0;
    if (advantage[attackerElement] === defenderElement) return 1.3;  // 克制
    if (advantage[defenderElement] === attackerElement) return 0.7;  // 被克制
    return 1.0;
}

// 根據倍率決定傷害顏色
function getDamageColor(multiplier) {
    if (multiplier >= 1.3) return UI_THEME.success;
    if (multiplier <= 0.7) return UI_THEME.muted;
    return UI_THEME.danger;
}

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
        if (menuBgm) { menuBgm.volume = 0.11; if (!menuBgm.isPlaying) menuBgm.play(); }

        this.createBackground();
        this.createTitle();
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

    showCharacterSelect() {
        const cx = this.scale.width / 2;
        const cy = this.scale.height / 2;
        const W  = this.scale.width;
        const H  = this.scale.height;
        const isCompact = this.game.canvas.getBoundingClientRect().width <= 600;
        const panelElements = [];
        const closeAll = () => {
            panelElements.forEach(el => { if (el && el.destroy) el.destroy(); });
            this.hideDOMForPanel();
        };
        this.showDOMForPanel(closeAll);

        // 全螢幕遮罩（不透明，沿用學院典藏的深綠色系）
        const overlay = this.add.rectangle(cx, cy, W, H, 0x030b09, 1)
            .setInteractive().setDepth(200);
        panelElements.push(overlay);

        panelElements.push(this.add.text(cx, H * 0.028, 'PARTY  FORMATION', {
            fontSize: TYPE_SCALE.caption, fontFamily: LATIN_DISPLAY_FONT, color: UI_THEME.muted,
            letterSpacing: 7
        }).setOrigin(0.5).setDepth(202));
        panelElements.push(this.add.text(cx, H * 0.064, '角色編成', {
            fontSize: '72px', fontFamily: DISPLAY_FONT, color: UI_THEME.goldBright,
            fontStyle: 'bold', stroke: '#000', strokeThickness: 3
        }).setOrigin(0.5).setDepth(202));

        const partyLimit = this.charManager.getPartyLimit();
        const partyCount = this.charManager.getActiveParty().length;
        panelElements.push(this.add.text(cx, H * 0.094,
            `上陣 ${partyCount} / ${partyLimit}　·　隊長決定主動技能`, {
            fontSize: '34px', fontFamily: FONT, color: '#b8cbc2',
            backgroundColor: '#0b1c17', padding: { x: 22, y: 10 }
        }).setOrigin(0.5).setDepth(202));

        // 像成熟消除 RPG 一樣，直接顯示目前能有效利用哪些寶石顏色。
        const coverage = new Set(this.charManager.getActiveParty().map(char => char.element));
        const coverageOrder = ['wood', 'fire', 'water', 'light', 'dark'];
        const coverageStartX = cx - 260;
        coverageOrder.forEach((element, index) => {
            const active = coverage.has(element);
            const colors = ELEMENT_COLORS[element] || ELEMENT_COLORS['null'];
            panelElements.push(this.add.text(coverageStartX + index * 130, H * 0.116, ELEMENT_LABELS[element], {
                fontSize: '34px', fontFamily: FONT, fontStyle: 'bold',
                color: active ? colors.light : '#52615b',
                backgroundColor: active ? '#17372e' : '#0a1512', padding: { x: 18, y: 8 }
            }).setOrigin(0.5).setDepth(202));
        });

        const reopenWithPreset = preferredIds => {
            this.charManager.applyPartyPreset(preferredIds);
            panelElements.forEach(el => { if (el?.destroy) el.destroy(); });
            this.hideDOMForPanel();
            this.showCharacterSelect();
        };
        const makePreset = (x, label, ids) => {
            const button = this.add.text(x, H * 0.139, label, {
                fontSize: '32px', fontFamily: FONT, fontStyle: 'bold', color: '#dbe7e1',
                backgroundColor: '#18352c', padding: { x: 28, y: 10 }
            }).setOrigin(0.5).setDepth(203).setInteractive({ useHandCursor: true });
            button.on('pointerdown', () => reopenWithPreset(ids));
            panelElements.push(button);
        };
        makePreset(cx - 160, '均衡編成', ['marina', 'flora', 'volt', 'ember', 'shadow']);
        makePreset(cx + 160, '強攻編成', ['ember', 'shadow', 'volt', 'flora', 'marina']);

        // 屬性順序：木→火→水→光→暗
        const ORDER = ['flora', 'ember', 'marina', 'volt', 'shadow'];
        const allChars = this.charManager.getAllCharacters();
        const charMap  = {};
        allChars.forEach(c => charMap[c.id] = c);
        const orderedChars = ORDER.map(id => charMap[id]).filter(Boolean);

        // 手機底部保留獨立的關閉鍵與安全區，五張角色卡不得延伸進去。
        const listTop = H * (isCompact ? 0.162 : 0.166);
        const listBottom = isCompact ? H - 430 : listTop + H * 0.82;
        const rowH = Math.floor((listBottom - listTop) / orderedChars.length);
        const imgX      = W * 0.20;
        const infoX     = W * 0.42;
        const ELEM_LABEL = { wood:'WOOD · 木', fire:'FIRE · 火', water:'WATER · 水', light:'LIGHT · 光', dark:'DARK · 暗' };

        orderedChars.forEach((char, i) => {
            const rowY      = listTop + rowH * i + rowH / 2;
            const isLeader = char.id === this.charManager.currentCharacter;
            const isInParty = this.charManager.isInParty(char.id);
            const elemColors = ELEMENT_COLORS[char.element] || ELEMENT_COLORS['null'];
            const borderHex  = Phaser.Display.Color.HexStringToColor(elemColors.border).color;

            // 統一用深色卡片，屬性色只負責邊框與狀態，避免五列變成高飽和彩色方塊。
            const rowBg = this.add.rectangle(cx, rowY, W - 72, rowH - 24, isInParty ? 0x173a30 : 0x10251f, 0.98)
                .setStrokeStyle(isInParty ? 4 : 2, borderHex, isInParty ? 1 : 0.58)
                .setDepth(201);
            panelElements.push(rowBg);

            // 分隔線
            const lineGr = this.add.graphics().setDepth(201);
            lineGr.lineStyle(1, 0x5c7469, 0.28);
            lineGr.lineBetween(36, rowY + rowH/2 - 10, W - 36, rowY + rowH/2 - 10);
            panelElements.push(lineGr);

            // 左側：角色圖片（contain）
            const imgKey = 'char_' + char.id;
            if (this.textures.exists(imgKey)) {
                const orig  = this.textures.get(imgKey).getSourceImage();
                const origW = orig.width  || 768;
                const origH = orig.height || 1024;
                const maxImgW = W * 0.28;
                const maxImgH = rowH - 24;
                const scale = Math.min(maxImgW / origW, maxImgH / origH);
                const img = this.add.image(imgX, rowY, imgKey)
                    .setDisplaySize(Math.round(origW * scale), Math.round(origH * scale))
                    .setOrigin(0.5).setDepth(203)
                    .setAlpha(char.unlocked ? 1.0 : 0.20);
                panelElements.push(img);
            }
            if (!char.unlocked) {
                panelElements.push(this.add.text(imgX, rowY, '🔒', { fontSize: '64px' }).setOrigin(0.5).setDepth(204));
            }

            // 右側：屬性標籤
            const elemLabel = ELEM_LABEL[char.element] || ELEM_LABEL['null'];
            panelElements.push(this.add.text(infoX, rowY - rowH*0.30, `${elemLabel}  ·  ${CHARACTER_ROLES[char.id] || '法師'}`, {
                fontSize: '40px', fontFamily: FONT, fontStyle: 'bold', color: elemColors.light || '#ffffff'
            }).setDepth(203));

            // 右側：名字
            panelElements.push(this.add.text(infoX, rowY - rowH*0.06, char.name, {
                fontSize: '50px', fontFamily: FONT, color: char.unlocked ? '#ffffff' : '#555555',
                fontStyle: 'bold'
            }).setDepth(203));

            // 右側：簡介
            const skill = ACTIVE_SKILLS[char.id] || ACTIVE_SKILLS.flora;
            panelElements.push(this.add.text(infoX, rowY + rowH*0.13, `隊長技：${skill.name}｜${skill.detail}`, {
                fontSize: '34px', fontFamily: FONT, color: '#cbd6d0',
                wordWrap: { width: W - infoX - 50 }
            }).setDepth(203));

            // 右側：隊伍狀態與操作。隊長和上陣是兩個不同概念。
            if (char.unlocked) {
                panelElements.push(this.add.text(infoX, rowY + rowH*0.36,
                    isLeader ? '隊長 · 上陣中' : (isInParty ? '上陣中' : '待命'), {
                    fontSize: '40px', fontFamily: FONT, fontStyle: 'bold',
                    color: isLeader ? '#ffd700' : (isInParty ? '#8ff0bc' : '#8ba098')
                }).setDepth(203));

                const makeAction = (x, label, color, action) => {
                    const button = this.add.text(x, rowY + rowH*0.36, label, {
                        fontSize: '34px', fontFamily: FONT, fontStyle: 'bold', color,
                        backgroundColor: '#091713', padding: { x: 18, y: 10 }
                    }).setOrigin(0.5, 0).setDepth(204).setInteractive({ useHandCursor: true });
                    button.on('pointerdown', action);
                    panelElements.push(button);
                };
                const reopen = () => {
                    panelElements.forEach(el => { if (el?.destroy) el.destroy(); });
                    this.hideDOMForPanel();
                    this.showCharacterSelect();
                };
                if (!isInParty) {
                    makeAction(W - 170, '加入隊伍', '#8ff0bc', () => {
                        const result = this.charManager.setPartyMember(char.id, true);
                        if (!result.ok && result.reason === 'full') {
                            this.showNotification(`隊伍最多 ${partyLimit} 人，請先撤下一名隊員。`);
                            return;
                        }
                        reopen();
                    });
                } else if (!isLeader) {
                    makeAction(W - 330, '設為隊長', '#ffe58a', () => {
                        this.charManager.selectCharacter(char.id);
                        reopen();
                    });
                    makeAction(W - 105, '撤下', '#f0aaa2', () => {
                        this.charManager.setPartyMember(char.id, false);
                        reopen();
                    });
                }
            } else {
                panelElements.push(this.add.text(infoX, rowY + rowH*0.36, `解鎖費用  ${char.unlockCost}`, {
                    fontSize: '40px', fontFamily: FONT, fontStyle: 'bold', color: '#ffd700'
                }).setDepth(203));
            }

            // 未解鎖角色維持整列可點；已解鎖角色改用明確的隊伍操作鍵。
            if (!char.unlocked) {
                rowBg.setInteractive({ useHandCursor: true });
                rowBg.on('pointerdown', () => {
                    const playerGold = this.charManager.getGold();
                    const cost = char.unlockCost;
                    
                    if (playerGold >= cost) {
                        // 足夠金幣，顯示確認對話
                        this.showUnlockConfirm(char, panelElements);
                    } else {
                        // 金幣不足
                        this.showNotification(`💰 金幣不足！\n需要 ${cost}，目前有 ${playerGold}`);
                    }
                });
                rowBg.on('pointerover', () => rowBg.setFillStyle(0x1b4437, 1));
                rowBg.on('pointerout',  () => rowBg.setFillStyle(0x10251f, 0.98));
            }
        });

        // 關閉按鈕
        // Phaser 關閉按鈕（桌面用）
        // Phaser 關閉按鈕（隱形，桌面 pointerdown 備用；手機由 DOM closeBtn 處理）
        const closeBtn = this.add.text(cx, H * 0.962, '✕ 關閉', {
            fontSize: '52px', fontFamily: FONT, color: '#ffffff',
            backgroundColor: '#3a3a5a', padding: { x: 80, y: 24 }
        }).setOrigin(0.5).setDepth(202).setInteractive({ useHandCursor: true }).setAlpha(0);
        panelElements.push(closeBtn);
        closeBtn.on('pointerdown', closeAll);
    }

    showUnlockConfirm(char, panelElements) {
        const cx = this.scale.width / 2;
        const cy = this.scale.height / 2;
        const W  = this.scale.width;
        const H  = this.scale.height;
        
        const modalElements = [];

        // 半透明遮罩（背景）
        const overlay = this.add.rectangle(cx, cy, W, H, 0x000000, 0.88)
            .setInteractive().setDepth(300);
        modalElements.push(overlay);

        // 對話框背景
        const dialogW = 1100, dialogH = 700;
        const dialogBg = this.add.rectangle(cx, cy, dialogW, dialogH, 0x1a1a3a, 0.95)
            .setStrokeStyle(3, 0xffd700).setDepth(301);
        modalElements.push(dialogBg);

        // 標題
        const elemColors = ELEMENT_COLORS[char.element] || ELEMENT_COLORS['null'];
        modalElements.push(this.add.text(cx, cy - 240, `✨ 解鎖 ${char.name}`, {
            fontSize: '64px', fontFamily: FONT, color: elemColors.light || '#ffd700',
            stroke: '#000', strokeThickness: 3
        }).setOrigin(0.5).setDepth(302));

        // 費用資訊
        const cost = char.unlockCost;
        const playerGold = this.charManager.getGold();
        modalElements.push(this.add.text(cx, cy - 80, `需要金幣：${cost}`, {
            fontSize: '52px', fontFamily: FONT, color: '#ffd700'
        }).setOrigin(0.5).setDepth(302));

        modalElements.push(this.add.text(cx, cy + 10, `目前擁有：${playerGold}`, {
            fontSize: '48px', fontFamily: FONT, color: '#88ff88'
        }).setOrigin(0.5).setDepth(302));

        // 確認按鈕
        const confirmBtn = this.add.text(cx - 250, cy + 200, '✅ 確認解鎖', {
            fontSize: '48px', fontFamily: FONT, color: '#ffffff',
            backgroundColor: '#2a5a2a', padding: { x: 40, y: 20 }
        }).setOrigin(0.5).setDepth(302).setInteractive({ useHandCursor: true });
        modalElements.push(confirmBtn);

        confirmBtn.on('pointerdown', () => {
            this.charManager.unlockCharacter(char.id);
            this.charManager.selectCharacter(char.id);
            modalElements.forEach(el => { if (el && el.destroy) el.destroy(); });
            panelElements.forEach(el => { if (el && el.destroy) el.destroy(); });
            this.createPlayerInfo && this.createPlayerInfo();
            this.showNotification(`✅ 已解鎖 ${char.name}！`);
            this.scene.restart();
        });
        confirmBtn.on('pointerover', () => confirmBtn.setStyle({ fill: '#ffff88' }));
        confirmBtn.on('pointerout',  () => confirmBtn.setStyle({ fill: '#ffffff' }));

        // 取消按鈕
        const cancelBtn = this.add.text(cx + 250, cy + 200, '❌ 取消', {
            fontSize: '48px', fontFamily: FONT, color: '#ffffff',
            backgroundColor: '#5a2a2a', padding: { x: 56, y: 20 }
        }).setOrigin(0.5).setDepth(302).setInteractive({ useHandCursor: true });
        modalElements.push(cancelBtn);

        cancelBtn.on('pointerdown', () => {
            modalElements.forEach(el => { if (el && el.destroy) el.destroy(); });
        });
        cancelBtn.on('pointerover', () => cancelBtn.setStyle({ fill: '#ffaa88' }));
        cancelBtn.on('pointerout',  () => cancelBtn.setStyle({ fill: '#ffffff' }));

        // 點遮罩關閉
        overlay.on('pointerdown', () => {
            modalElements.forEach(el => { if (el && el.destroy) el.destroy(); });
        });
    }

    showNotification(text) {
        const cx = this.scale.width / 2;
        const notif = this.add.text(cx, this.scale.height - 200, text, {
            fontSize: '44px', fontFamily: FONT, fontStyle: 'bold', color: '#ffe48a',
            backgroundColor: '#333333', padding: { x: 32, y: 16 }
        }).setOrigin(0.5).setDepth(200).setAlpha(0);
        
        this.tweens.add({
            targets: notif, alpha: 1, duration: 200, y: this.scale.height - 260,
            yoyo: true, hold: 1500, onComplete: () => notif.destroy()
        });
    }

    showWordBook() {
        // 若前一次成果頁因場景切換未完整關閉，先清乾淨再建立新頁面。
        if (this._wordBookCleanup) this._wordBookCleanup();
        const cx = this.scale.width / 2;
        const W  = this.scale.width;
        const H  = this.scale.height;
        const F  = FONT;
        const canvasCssWidth = this.game.canvas.getBoundingClientRect().width;
        const isCompact = canvasCssWidth <= 600;
        const PER_PAGE = isCompact ? 5 : 10;

        const wordSystem = window.getWordSystem();
        const allWords   = wordSystem.getLearnedWords();
        const summary    = wordSystem.getLearningSummary();

        const panelElements = [];
        let pageElements = [];
        let closed = false;
        const closeAll = () => {
            if (closed) return;
            closed = true;
            pageElements.forEach(el => { if (el && el.destroy) el.destroy(); });
            panelElements.forEach(el => { if (el && el.destroy) el.destroy(); });
            pageElements = [];
            panelElements.length = 0;
            this._wordBookCleanup = null;
            this.hideDOMForPanel();
        };
        this._wordBookCleanup = closeAll;
        this.events.once('shutdown', closeAll);
        this.showDOMForPanel(closeAll);
        let currentPage = 0;
        let currentFilter = 'all';
        const filterRefs = [];

        // 完全不透明，避免主選單文字穿透造成視覺重疊。
        const overlay = this.add.rectangle(cx, H / 2, W, H, 0x030b09, 1)
            .setInteractive().setDepth(200);
        panelElements.push(overlay);

        panelElements.push(this.add.text(cx, 58, 'LEARNING  ARCHIVE', {
            fontSize: TYPE_SCALE.label, fontFamily: LATIN_DISPLAY_FONT, color: UI_THEME.muted, letterSpacing: 7
        }).setOrigin(0.5).setDepth(202));
        panelElements.push(this.add.text(cx, 126, '學習成果中心', {
            fontSize: '66px', fontFamily: DISPLAY_FONT, fontStyle: 'bold', color: UI_THEME.goldBright,
            stroke: '#000', strokeThickness: 3
        }).setOrigin(0.5).setDepth(202));

        const statItems = [
            ['已學單字', `${summary.practiced}`, UI_THEME.info],
            ['熟練單字', `${summary.mastered}`, UI_THEME.success],
            ['待複習', `${summary.due}`, UI_THEME.warning],
            ['總正確率', `${summary.accuracy}%`, UI_THEME.goldBright]
        ];
        const statGap = 18;
        const statCols = isCompact ? 2 : 4;
        const statW = (W - 100 - statGap * (statCols - 1)) / statCols;
        statItems.forEach(([label, value, color], index) => {
            const col = index % statCols;
            const row = Math.floor(index / statCols);
            const x = 50 + statW / 2 + col * (statW + statGap);
            const y = (isCompact ? 232 : 248) + row * 132;
            const card = this.add.rectangle(x, y, statW, isCompact ? 112 : 142, 0x10251f, 0.98)
                .setStrokeStyle(2, 0x5c7469, 0.78).setDepth(201);
            const valueText = this.add.text(x, y - (isCompact ? 20 : 22), value, {
                fontSize: '48px', fontFamily: LATIN_DISPLAY_FONT, fontStyle: 'bold', color
            }).setOrigin(0.5).setDepth(202);
            const labelText = this.add.text(x, y + (isCompact ? 27 : 34), label, {
                fontSize: '34px', fontFamily: F, color: UI_THEME.textSoft
            }).setOrigin(0.5).setDepth(202);
            panelElements.push(card, valueText, labelText);
        });

        const filters = [
            ['all', '全部'], ['due', '待複習'], ['weak', '易錯'], ['mastered', '熟練']
        ];
        const filterCols = isCompact ? 2 : 4;
        const filterW = isCompact ? (W - 120 - 20) / 2 : 260;
        const filterGap = 20;
        const filterStart = isCompact
            ? 60 + filterW / 2
            : cx - ((filterW * filters.length + filterGap * (filters.length - 1)) / 2) + filterW / 2;
        filters.forEach(([key, label], index) => {
            const col = index % filterCols;
            const row = Math.floor(index / filterCols);
            const x = filterStart + col * (filterW + filterGap);
            const y = (isCompact ? 500 : 382) + row * 94;
            const bg = this.add.rectangle(x, y, filterW, 78, 0x10251f, 1)
                .setStrokeStyle(2, 0x5c7469, 0.9).setDepth(201).setInteractive({ useHandCursor: true });
            const text = this.add.text(x, y, label, {
                fontSize: '38px', fontFamily: DISPLAY_FONT, fontStyle: 'bold', color: UI_THEME.textSoft
            }).setOrigin(0.5).setDepth(202);
            bg.on('pointerdown', () => {
                currentFilter = key;
                currentPage = 0;
                renderPage();
            });
            filterRefs.push({ key, bg, text });
            panelElements.push(bg, text);
        });

        const listPanelTop = isCompact ? 650 : 410;
        const listPanelBottom = isCompact ? H - 540 : H - 410;
        const listPanel = this.add.rectangle(cx, (listPanelTop + listPanelBottom) / 2,
            W - 70, listPanelBottom - listPanelTop, 0x071715, 0.94)
            .setStrokeStyle(2, 0x55766a, 0.65).setDepth(201);
        panelElements.push(listPanel);

        const emptyHint = this.add.text(cx, (listPanelTop + listPanelBottom) / 2, '開始遊戲後，\n每個練習過的單字都會記錄在這裡', {
            fontSize: '44px', fontFamily: F, color: UI_THEME.muted, align: 'center', lineSpacing: 18
        }).setOrigin(0.5).setDepth(202);
        panelElements.push(emptyHint);

        const pageText = this.add.text(cx, H - 475, '', {
            fontSize: '32px', fontFamily: F, color: UI_THEME.textSoft
        }).setOrigin(0.5).setDepth(202);
        panelElements.push(pageText);

        const getFilteredWords = () => allWords.filter(word => {
            if (currentFilter === 'all') return true;
            return Boolean(word[currentFilter]);
        });

        const renderPage = () => {
            pageElements.forEach(el => { if (el && el.destroy) el.destroy(); });
            pageElements = [];
            filterRefs.forEach(ref => {
                const active = ref.key === currentFilter;
                ref.bg.setFillStyle(active ? 0x315f4c : 0x10251f, 1);
                ref.bg.setStrokeStyle(2, active ? 0xd8c57a : 0x5c7469, active ? 1 : 0.9);
                ref.text.setColor(active ? UI_THEME.goldBright : UI_THEME.textSoft);
            });

            const filteredWords = getFilteredWords();
            const totalPages = Math.max(1, Math.ceil(filteredWords.length / PER_PAGE));
            currentPage = Math.min(currentPage, totalPages - 1);
            emptyHint.setVisible(filteredWords.length === 0);
            if (filteredWords.length === 0) {
                emptyHint.setText(allWords.length === 0
                    ? '開始遊戲後，\n每個練習過的單字都會記錄在這裡'
                    : '這個分類目前沒有單字');
                pageText.setText('');
                return;
            }

            const start = currentPage * PER_PAGE;
            const slice = filteredWords.slice(start, start + PER_PAGE);
            const colW = isCompact ? W : W / 2;
            const listTop = listPanelTop + 18;
            const rowH = Math.floor((listPanelBottom - listPanelTop - 36) / 5);

            slice.forEach((w, i) => {
                const col = isCompact ? 0 : Math.floor(i / 5);
                const row = i % 5;
                const cardW = isCompact ? W - 110 : colW - 60;
                const x = isCompact ? cx : 38 + col * colW + cardW / 2;
                const y = listTop + row * rowH + rowH / 2;
                const status = w.due ? ['待複習', UI_THEME.warning]
                    : w.mastered ? ['熟練', UI_THEME.success]
                    : w.weak ? ['易錯', UI_THEME.danger]
                    : ['學習中', UI_THEME.info];
                const card = this.add.rectangle(x, y, cardW, rowH - 22, 0x10251f, 0.98)
                    .setStrokeStyle(2, Phaser.Display.Color.HexStringToColor(status[1]).color, 0.62).setDepth(202);
                const left = x - cardW / 2 + 28;
                const wordLine = this.add.text(left, y - 48, w.word, {
                    fontSize: '42px', fontFamily: LATIN_DISPLAY_FONT, fontStyle: 'bold', color: UI_THEME.text
                }).setOrigin(0, 0.5).setDepth(203);
                const meaningLine = this.add.text(left, y + 2, w.meaning, {
                    fontSize: '34px', fontFamily: F, color: UI_THEME.textSoft
                }).setOrigin(0, 0.5).setDepth(203);
                const statLine = this.add.text(left, y + 52, `正確率 ${w.accuracy}%　答題 ${w.attempts} 次`, {
                    fontSize: '30px', fontFamily: F, color: UI_THEME.muted
                }).setOrigin(0, 0.5).setDepth(203);
                const statusText = this.add.text(x + cardW / 2 - 24, y - 46, status[0], {
                    fontSize: '30px', fontFamily: F, fontStyle: 'bold', color: status[1],
                    backgroundColor: '#071715', padding: { x: 12, y: 7 }
                }).setOrigin(1, 0.5).setDepth(203);
                pageElements.push(card, wordLine, meaningLine, statLine, statusText);
            });

            pageText.setText(`${currentPage + 1} / ${totalPages}　·　${filteredWords.length} 個單字`);
        };

        const prevBtn = this.add.text(cx - 245, H - 385, '‹  上一頁', {
            fontSize: '38px', fontFamily: DISPLAY_FONT, color: UI_THEME.text,
            backgroundColor: '#173a30', padding: { x: 42, y: 20 }
        }).setOrigin(0.5).setDepth(202).setInteractive({ useHandCursor: true });
        const nextBtn = this.add.text(cx + 245, H - 385, '下一頁  ›', {
            fontSize: '38px', fontFamily: DISPLAY_FONT, color: UI_THEME.text,
            backgroundColor: '#173a30', padding: { x: 42, y: 20 }
        }).setOrigin(0.5).setDepth(202).setInteractive({ useHandCursor: true });
        panelElements.push(prevBtn, nextBtn);

        prevBtn.on('pointerdown', () => {
            if (currentPage > 0) { currentPage--; renderPage(); }
        });
        nextBtn.on('pointerdown', () => {
            const totalPages = Math.max(1, Math.ceil(getFilteredWords().length / PER_PAGE));
            if (currentPage < totalPages - 1) { currentPage++; renderPage(); }
        });

        // 關閉
        const closeBtn = this.add.text(cx, H - 60, '✕  關閉', {
            fontSize: '52px', fontFamily: F, color: '#ffffff',
            backgroundColor: '#662222', padding: { x: 60, y: 24 }
        }).setOrigin(0.5).setDepth(202).setInteractive({ useHandCursor: true }).setAlpha(0);
        panelElements.push(closeBtn);
        closeBtn.on('pointerdown', closeAll);

        renderPage();
    }

    showProgressTransferPanel() {
        const saveManager = window.Match3SaveManager;
        if (!saveManager) {
            this.showNotification('備份工具尚未載入，請重新整理後再試');
            return;
        }

        document.getElementById('match3-save-panel')?.remove();
        const overlay = document.createElement('div');
        overlay.id = 'match3-save-panel';
        overlay.style.cssText = `
            position: fixed; inset: 0; z-index: 900; display: grid; place-items: center;
            padding: max(22px, env(safe-area-inset-top)) 20px max(22px, env(safe-area-inset-bottom));
            background: rgba(1, 8, 7, .94); color: #f4f1e8;
            font-family: 'Noto Serif TC', 'PingFang TC', 'Microsoft JhengHei', serif;
        `;
        overlay.innerHTML = `
            <section role="dialog" aria-modal="true" aria-labelledby="save-panel-title" style="
                width:min(620px, 94vw); box-sizing:border-box; padding:clamp(24px,6vw,44px);
                border:2px solid rgba(216,201,132,.78); border-radius:24px;
                background:linear-gradient(155deg,#102d25,#081a16); box-shadow:0 24px 70px rgba(0,0,0,.55);">
                <div style="color:#b7c9c1;font:600 13px/1.4 Georgia,serif;letter-spacing:.22em;">PROGRESS ARCHIVE</div>
                <h2 id="save-panel-title" style="margin:10px 0 8px;color:#fff1a6;font-size:clamp(28px,8vw,42px);">進度備份</h2>
                <p style="margin:0 0 26px;color:#c7d5cf;font-size:clamp(16px,4.5vw,20px);line-height:1.7;">
                    保存關卡、角色、難度與單字學習紀錄。換裝置或清除瀏覽器資料前，請先匯出。
                </p>
                <div style="display:grid;gap:14px;">
                    <button data-action="export">匯出備份檔</button>
                    <button data-action="import">匯入備份檔</button>
                    <button data-action="recovery" style="display:${localStorage.getItem(saveManager.recoveryKey) ? 'block' : 'none'}">復原上次匯入前進度</button>
                    <button data-action="close" class="secondary">返回設定</button>
                </div>
                <input data-file type="file" accept=".json,application/json" hidden>
                <p data-status aria-live="polite" style="min-height:26px;margin:18px 0 0;color:#ffef9a;font-size:16px;"></p>
            </section>`;
        overlay.querySelectorAll('button').forEach(button => {
            button.style.cssText += `
                width:100%; min-height:58px; padding:12px 18px; border:1px solid #d8c984;
                border-radius:13px; background:#1b4b3d; color:#fff8cf; font:700 19px/1.3 inherit;
                cursor:pointer; -webkit-tap-highlight-color:transparent;`;
            if (button.classList.contains('secondary')) {
                button.style.background = '#16231f';
                button.style.color = '#d8e2dd';
                button.style.borderColor = '#60736b';
            }
        });
        const status = overlay.querySelector('[data-status]');
        const fileInput = overlay.querySelector('[data-file]');
        const close = () => overlay.remove();
        overlay.querySelector('[data-action="close"]').addEventListener('click', close);
        overlay.addEventListener('click', event => { if (event.target === overlay) close(); });
        overlay.querySelector('[data-action="export"]').addEventListener('click', () => {
            saveManager.download();
            status.textContent = '備份檔已下載，請妥善保存。';
        });
        overlay.querySelector('[data-action="import"]').addEventListener('click', () => fileInput.click());
        fileInput.addEventListener('change', async () => {
            const file = fileInput.files?.[0];
            if (!file) return;
            try {
                const text = await file.text();
                saveManager.validate(text);
                if (!confirm('匯入後將覆蓋這部裝置目前的遊戲進度，確定繼續嗎？')) return;
                saveManager.importExport(text);
                alert('進度已安全匯入，遊戲將重新載入。');
                location.reload();
            } catch (error) {
                status.textContent = error.message || '匯入失敗，請檢查備份檔。';
                fileInput.value = '';
            }
        });
        overlay.querySelector('[data-action="recovery"]').addEventListener('click', () => {
            if (!confirm('確定復原到上次匯入前的進度嗎？')) return;
            try {
                saveManager.restoreRecovery();
                alert('已復原匯入前的進度，遊戲將重新載入。');
                location.reload();
            } catch (error) {
                status.textContent = error.message || '無法復原進度。';
            }
        });
        document.body.appendChild(overlay);
    }

    showSettings() {
        const cx = this.scale.width / 2;
        const cy = this.scale.height / 2;
        const W  = this.scale.width;
        const H  = this.scale.height;

        const panelElements = [];
        const closeAll = () => {
            panelElements.forEach(el => { if (el && el.destroy) el.destroy(); });
            this.hideDOMForPanel();
        };
        this.showDOMForPanel(closeAll);

        const overlay = this.add.rectangle(cx, cy, W, H, 0x020807, 0.98)
            .setInteractive().setDepth(200);
        panelElements.push(overlay);

        const panelTop = 180;
        const panelW = W - 150;
        const panelH = H - 500;
        const panel = this.add.graphics().setDepth(201);
        panel.fillStyle(0x000000, 0.35);
        panel.fillRoundedRect(cx - panelW / 2 + 10, panelTop + 14, panelW, panelH, 42);
        panel.fillStyle(0x0c211b, 0.99);
        panel.fillRoundedRect(cx - panelW / 2, panelTop, panelW, panelH, 42);
        panel.lineStyle(3, 0xcbbd7a, 0.82);
        panel.strokeRoundedRect(cx - panelW / 2, panelTop, panelW, panelH, 42);
        panelElements.push(panel);

        panelElements.push(this.add.text(cx, panelTop + 82, 'ACADEMY  PREFERENCES', {
            fontSize: TYPE_SCALE.label, fontFamily: LATIN_DISPLAY_FONT, color: UI_THEME.muted,
            letterSpacing: 7
        }).setOrigin(0.5).setDepth(202));
        panelElements.push(this.add.text(cx, panelTop + 180, '遊戲設定', {
            fontSize: TYPE_SCALE.display, fontFamily: DISPLAY_FONT, fontStyle: 'bold',
            color: UI_THEME.text
        }).setOrigin(0.5).setDepth(202));
        panelElements.push(this.add.text(cx, panelTop + 270, '調整學習體驗與遊戲偏好', {
            fontSize: TYPE_SCALE.body, fontFamily: FONT, color: UI_THEME.textSoft
        }).setOrigin(0.5).setDepth(202));

        const sectionLabel = (y, text) => {
            const label = this.add.text(cx - 520, y, text, {
                fontSize: TYPE_SCALE.label, fontFamily: FONT, fontStyle: 'bold',
                color: UI_THEME.gold, letterSpacing: 3
            }).setOrigin(0, 0.5).setDepth(202);
            panelElements.push(label);
        };

        const makeSettingRow = (y, icon, title, subtitle, value, tone = 'normal') => {
            const rowW = panelW - 120;
            const rowH = 188;
            const graphics = this.add.graphics().setDepth(202);
            const fill = tone === 'danger' ? 0x321c1c : 0x132f27;
            const border = tone === 'danger' ? 0xa95e5e : 0x55766a;
            graphics.fillStyle(fill, 0.98);
            graphics.fillRoundedRect(cx - rowW / 2, y - rowH / 2, rowW, rowH, 24);
            graphics.lineStyle(2, border, 0.78);
            graphics.strokeRoundedRect(cx - rowW / 2, y - rowH / 2, rowW, rowH, 24);
            const iconText = this.add.text(cx - rowW / 2 + 52, y, icon, {
                fontSize: '54px', fontFamily: FONT
            }).setOrigin(0, 0.5).setDepth(203);
            const titleText = this.add.text(cx - rowW / 2 + 140, y - 28, title, {
                fontSize: TYPE_SCALE.subheading, fontFamily: DISPLAY_FONT, fontStyle: 'bold',
                color: tone === 'danger' ? '#ffaaa5' : UI_THEME.text
            }).setOrigin(0, 0.5).setDepth(203);
            const subtitleText = this.add.text(cx - rowW / 2 + 140, y + 42, subtitle, {
                fontSize: TYPE_SCALE.caption, fontFamily: FONT, color: UI_THEME.muted
            }).setOrigin(0, 0.5).setDepth(203);
            const valueText = this.add.text(cx + rowW / 2 - 42, y, value, {
                fontSize: TYPE_SCALE.body, fontFamily: FONT, fontStyle: 'bold',
                color: tone === 'danger' ? '#ff8f89' : UI_THEME.goldBright,
                backgroundColor: tone === 'danger' ? '#4a2525' : '#071b15',
                padding: { x: 20, y: 12 }
            }).setOrigin(1, 0.5).setDepth(203);
            const zone = this.add.zone(cx, y, rowW, rowH)
                .setInteractive({ useHandCursor: true }).setDepth(204);
            panelElements.push(graphics, iconText, titleText, subtitleText, valueText, zone);
            return { zone, valueText };
        };

        sectionLabel(panelTop + 390, '一般設定');
        const parentBtn = makeSettingRow(panelTop + 510, '👨‍👩‍👧', '家長專區', '查看學習進度與答題表現', '進入');

        parentBtn.zone.on('pointerdown', () => {
            panelElements.forEach(el => { if (el && el.destroy) el.destroy(); });
            this.hideDOMForPanel();
            this.showParentPanel();
        });

        const soundLabel = () => isMatch3Muted() ? '關閉' : '開啟';
        const soundBtn = makeSettingRow(panelTop + 720, '🔊', '音樂與音效', '背景音樂、按鈕與戰鬥音效', soundLabel());
        soundBtn.zone.on('pointerdown', () => {
            setMatch3Muted(this, !isMatch3Muted());
            soundBtn.valueText.setText(soundLabel());
        });

        const effectsLabel = () => getEffectsMode() === 'compact' ? '減少動畫' : '完整';
        const effectsBtn = makeSettingRow(panelTop + 930, '✨', '動畫特效', '調整戰鬥動畫的豐富程度', effectsLabel());
        effectsBtn.zone.on('pointerdown', () => {
            localStorage.setItem('match3Effects', getEffectsMode() === 'compact' ? 'full' : 'compact');
            effectsBtn.valueText.setText(effectsLabel());
        });

        sectionLabel(panelTop + 1090, '學習與資料');
        const tutorialBtn = makeSettingRow(panelTop + 1210, '❔', '新手教學', '於下一次進入第 1 關時重新播放', '重播');
        tutorialBtn.zone.on('pointerdown', () => {
            localStorage.removeItem('match3TutorialV2');
            tutorialBtn.valueText.setText('已設定');
        });

        const backupBtn = makeSettingRow(panelTop + 1420, '▣', '進度備份', '匯出或還原關卡、角色與學習紀錄', '管理');
        backupBtn.zone.on('pointerdown', () => {
            panelElements.forEach(el => { if (el && el.destroy) el.destroy(); });
            this.hideDOMForPanel();
            this.showProgressTransferPanel();
        });

        const resetBtn = makeSettingRow(panelTop + 1630, '↻', '重置遊戲進度', '清除本遊戲的關卡、角色與單字紀錄', '重置', 'danger');

        resetBtn.zone.on('pointerdown', () => {
            if (confirm('確定要重置「英文單字魔法師」的所有進度與設定嗎？其他遊戲不受影響。')) {
                resetMatch3Storage();
                this.sound.mute = false;
                this.showNotification('✅ 本遊戲進度已重置');
                this.scene.restart();
            }
        });

        panelElements.push(this.add.text(cx, panelTop + 1820, '設定會自動儲存在這部裝置上', {
            fontSize: TYPE_SCALE.caption, fontFamily: FONT, color: UI_THEME.muted
        }).setOrigin(0.5).setDepth(202));

        const closeBtn = this.add.text(cx, H * 0.92, '關閉', {
            fontSize: '56px', fontFamily: FONT, color: '#ffffff',
            backgroundColor: '#4a4a6a', padding: { x: 60, y: 28 }
        }).setOrigin(0.5).setDepth(202).setInteractive({ useHandCursor: true }).setAlpha(0);
        panelElements.push(closeBtn);

        closeBtn.on('pointerdown', closeAll);
    }

    showParentPanel() {
        const cx = this.scale.width / 2;
        const cy = this.scale.height / 2;
        const W  = this.scale.width;
        const H  = this.scale.height;

        const panelElements = [];
        const closeAll = () => {
            panelElements.forEach(el => { if (el && el.destroy) el.destroy(); });
            this.hideDOMForPanel();
        };
        this.showDOMForPanel(closeAll);

        const overlay = this.add.rectangle(cx, cy, W, H, 0x000000, 0.92)
            .setInteractive().setDepth(100);
        panelElements.push(overlay);

        panelElements.push(this.add.text(cx, H * 0.08, '👨‍👩‍👧 家長專區', {
            fontSize: '72px', fontFamily: FONT, color: '#ffd700',
            stroke: '#000', strokeThickness: 4
        }).setOrigin(0.5).setDepth(202));

        const wordSystem = window.getWordSystem();
        const summary    = wordSystem.getLearningSummary();
        const mistakes   = JSON.parse(localStorage.getItem('wordMistakes') || '[]');

        const lines = [
            `題庫單字：${summary.totalWords} 個`,
            `累計學習：${summary.practiced} 個字 · ${summary.attempts} 題`,
            `累計正確率：${summary.attempts ? summary.accuracy + '%' : '尚無紀錄'}`,
            `熟練 ${summary.mastered}　待複習 ${summary.due}　易錯 ${summary.weak}`,
        ];
        lines.forEach((line, i) => {
            panelElements.push(this.add.text(cx, H * 0.22 + i * 100, line, {
                fontSize: '48px', fontFamily: FONT, color: '#cccccc'
            }).setOrigin(0.5).setDepth(202));
        });

        if (mistakes.length > 0) {
            panelElements.push(this.add.text(cx, H * 0.60, '⚠️ 需要加強：', {
                fontSize: '48px', fontFamily: FONT, color: '#ffaaaa'
            }).setOrigin(0.5).setDepth(202));
            const mistakeText = mistakes.slice(-5).map(m => m.word || m).join('  ');
            panelElements.push(this.add.text(cx, H * 0.67, mistakeText || '無', {
                fontSize: '40px', fontFamily: FONT, color: '#ffaaaa'
            }).setOrigin(0.5).setDepth(202));
        }

        const closeBtn = this.add.text(cx, H * 0.92, '關閉', {
            fontSize: '56px', fontFamily: FONT, color: '#ffffff',
            backgroundColor: '#4a4a6a', padding: { x: 60, y: 28 }
        }).setOrigin(0.5).setDepth(202).setInteractive({ useHandCursor: true }).setAlpha(0);
        panelElements.push(closeBtn);

        closeBtn.on('pointerdown', closeAll);
    }
}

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

        // 背景圖
        if (this.textures.exists('worldmap_bg')) {
            this.add.image(W / 2, H / 2, 'worldmap_bg')
                .setDisplaySize(W, H)
                .setAlpha(0.7)
                .setDepth(-3);
        }

        // 背景底色（會隨世界切換）
        this.bgRect = this.add.rectangle(W / 2, H / 2, W, H, WORLDS[0].color)
            .setAlpha(0.82).setDepth(-2);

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

    // ── 任務卡：一般遭遇、目前任務、鎖定任務與世界終章 ──
    createStageButtons() {
        const W = this.scale.width;
        const H = this.scale.height;
        const cx = W / 2;
        const world = WORLDS[this.currentWorld];
        const stages = this.worldMap.getWorldStages(world.id);
        const nextStageId = stages.find(stage => stage.unlocked && !stage.stars)?.id || null;

        const tabH    = 420;
        const padding = 30;
        const listH   = H - tabH - padding * 2;
        const gap     = 22;
        const btnH    = Math.floor((listH - gap * (stages.length - 1)) / stages.length);
        const btnW    = W - 120;
        const startY  = tabH + padding + btnH / 2;
        const spacing = btnH + gap;
        const routeX  = cx - btnW / 2 + 14;

        const route = this.add.graphics().setDepth(3);
        route.lineStyle(4, 0xcbbd7a, 0.22);
        route.lineBetween(routeX, startY, routeX, startY + spacing * (stages.length - 1));
        this.stageButtons.push(route);

        stages.forEach((stage, index) => {
            const y = startY + index * spacing;
            const isUnlocked = stage.unlocked;
            const isBoss = stage.isBoss;
            const isNext = stage.id === nextStageId;
            const bossLabel = String(stage.bossName || 'Boss').replace(/^[^\p{L}\p{N}]+/u, '').trim();

            const isCleared = stage.stars > 0;
            const cardLeft = cx - btnW / 2;
            const cardRight = cx + btnW / 2;
            const panel = this.add.graphics().setDepth(5);
            let hovering = false;
            const renderCard = () => {
                panel.clear();
                const fillColor = isBoss
                    ? (isUnlocked ? 0x3b1f24 : 0x181719)
                    : (isNext ? 0x264d3c : (isUnlocked ? 0x112921 : 0x101815));
                const borderColor = isBoss
                    ? (isUnlocked ? 0xc66b63 : 0x5f4c50)
                    : (isNext ? 0xe4cf78 : (isCleared ? 0x6e9c7d : 0x465950));
                panel.fillStyle(0x000000, 0.32);
                panel.fillRoundedRect(cardLeft + 8, y - btnH / 2 + 10, btnW, btnH, 28);
                panel.fillStyle(hovering && isUnlocked ? fillColor + 0x080808 : fillColor, 0.985);
                panel.fillRoundedRect(cardLeft, y - btnH / 2, btnW, btnH, 28);
                panel.lineStyle(isNext ? 5 : 2, borderColor, isUnlocked ? 0.95 : 0.68);
                panel.strokeRoundedRect(cardLeft, y - btnH / 2, btnW, btnH, 28);
                panel.fillStyle(borderColor, isUnlocked ? 0.95 : 0.45);
                panel.fillRoundedRect(cardLeft, y - btnH / 2 + 26, 8, btnH - 52, 4);
            };
            renderCard();
            const zone = this.add.zone(cx, y, btnW, btnH)
                .setInteractive({ useHandCursor: isUnlocked }).setDepth(9);

            // 關卡名
            const stageNum = parseInt(stage.id.replace('stage_', ''));
            const nameText = isBoss
                ? `BOSS · ${bossLabel}`
                : stage.name;
            const nameColor = isBoss
                ? (isUnlocked ? '#ffb0aa' : '#a88990')
                : (isUnlocked ? '#ffffff' : '#a9b8b1');
            const node = this.add.graphics().setDepth(6);
            node.fillStyle(isNext ? 0xe4cf78 : (isCleared ? 0x77a98a : 0x253a32), 1);
            node.fillCircle(routeX, y, isNext ? 24 : 18);
            node.lineStyle(4, 0x07110e, 1);
            node.strokeCircle(routeX, y, isNext ? 24 : 18);

            const missionCode = isBoss ? 'FINAL  ENCOUNTER' : `MISSION  ${String(stageNum).padStart(2, '0')}`;
            const contentLeft = cardLeft + 58;
            const codeLabel = this.add.text(contentLeft, y - btnH * 0.31, missionCode, {
                fontSize: TYPE_SCALE.label, fontFamily: LATIN_DISPLAY_FONT,
                color: isBoss ? '#d98d87' : UI_THEME.muted, letterSpacing: 4
            }).setOrigin(0, 0.5).setDepth(6);
            const nameLabel = this.add.text(contentLeft, y - btnH * 0.15, nameText, {
                fontSize: TYPE_SCALE.heading, fontFamily: DISPLAY_FONT, fontStyle: 'bold',
                color: nameColor
            }).setOrigin(0, 0.5).setDepth(6);

            // 明確切開「任務名稱／編成標籤／角色縮圖」三個垂直安全區。
            const rosterY = y + btnH * 0.065;
            const descY = y + btnH * 0.31;
            const thumbH = Math.min(124, Math.round(btnH * 0.30));
            const thumbW = Math.round(thumbH * 0.72);
            const nameFontSizeSmall = 36;
            const descColor = isUnlocked ? UI_THEME.textSoft : '#83968e';
            const descLabel = this.add.text(0, 0, '', { fontSize: '1px' }).setVisible(false); // 佔位，供 stageButtons 清除用

            const enemyList = stage.isBoss
                ? (stage.waveConfigs
                    ? [{ type: null, label: `${stage.waveConfigs.length} 波終章戰` }]
                    : [{ type: null, label: 'Boss 戰' }])
                : [...new Set((stage.waveConfigs?.flat() || stage.enemies || []).map(enemy => enemy.type))]
                    .map(type => ({ type, label: (EnemyFactory.CONFIGS?.[type]?.name || type) }));

            const rosterLabel = this.add.text(contentLeft, rosterY, isBoss ? '終章情報' : '敵方編成', {
                fontSize: TYPE_SCALE.caption, fontFamily: FONT, fontStyle: 'bold', color: descColor
            }).setOrigin(0, 0.5).setDepth(6);
            // 左側是固定寬度的敵方名單欄；右側完整保留給狀態、星級與操作提示。
            const rosterRight = cardRight - 350;
            const rosterWidth = Math.max(240, rosterRight - contentLeft);
            const unitW = Math.min(214, Math.floor(rosterWidth / Math.max(1, enemyList.length)));
            enemyList.forEach(({ type, label }, enemyIndex) => {
                const unitX = contentLeft + enemyIndex * unitW;
                const imgKey = type ? 'enemy_' + type : null;
                if (imgKey && this.textures.exists(imgKey)) {
                    const thumb = this.add.image(unitX + thumbW / 2, descY, imgKey)
                        .setOrigin(0.5)
                        .setDepth(6)
                        .setAlpha(isUnlocked ? 1 : 0.5);
                    // 保持比例：以 thumbH 為基準縮放
                    const tRatio = thumb.width / thumb.height;
                    thumb.setDisplaySize(Math.round(thumbH * tRatio), thumbH);
                    this.stageButtons.push(thumb);
                }
                const hasPortrait = Boolean(imgKey && this.textures.exists(imgKey));
                const labelX = hasPortrait ? unitX + thumbW + 12 : unitX;
                const labelW = Math.max(64, unitW - (hasPortrait ? thumbW + 18 : 0));
                const nameTag = this.add.text(labelX, descY, label, {
                    fontSize: `${nameFontSizeSmall}px`, fontFamily: FONT, color: descColor,
                    wordWrap: { width: labelW, useAdvancedWrap: true }, lineSpacing: 4
                }).setOrigin(0, 0.5).setDepth(6);
                this.stageButtons.push(nameTag);
            });

            // 右側：星星或鎖
            let starLabel;
            if (isUnlocked) {
                const starStr = '★'.repeat(stage.stars) + '☆'.repeat(3 - stage.stars);
                starLabel = this.add.text(cardRight - 46, y - btnH * 0.04, starStr, {
                    fontSize: TYPE_SCALE.title, fontFamily: LATIN_DISPLAY_FONT, color: UI_THEME.goldBright
                }).setOrigin(1, 0.5).setDepth(6);
            } else {
                starLabel = this.add.text(cardRight - 46, y - btnH * 0.04, 'LOCKED', {
                    fontSize: TYPE_SCALE.caption, fontFamily: FONT, color: '#91a39b',
                    backgroundColor: '#0b1512aa', padding: { x: 18, y: 10 }
                }).setOrigin(1, 0.5).setDepth(6);
            }

            let statusLabel = null;
            if (isNext) {
                statusLabel = this.add.text(cardRight - 46, y - btnH * 0.29, 'NEXT  MISSION', {
                    fontSize: TYPE_SCALE.caption, fontFamily: FONT, fontStyle: 'bold',
                    color: '#231b08', backgroundColor: '#ffe27a', padding: { x: 18, y: 9 }
                }).setOrigin(1, 0.5).setDepth(7);
            } else if (isCleared) {
                statusLabel = this.add.text(cardRight - 46, y - btnH * 0.29, 'CLEARED', {
                    fontSize: TYPE_SCALE.caption, fontFamily: LATIN_DISPLAY_FONT, fontStyle: 'bold',
                    color: '#c5ead3', backgroundColor: '#224b38', padding: { x: 18, y: 9 }
                }).setOrigin(1, 0.5).setDepth(7);
            }

            const actionHint = this.add.text(cardRight - 46, y + btnH * 0.29,
                isUnlocked ? '點擊查看任務  ›' : '完成上一關後解鎖', {
                    fontSize: TYPE_SCALE.caption, fontFamily: FONT,
                    color: isUnlocked ? UI_THEME.textSoft : UI_THEME.muted
                }).setOrigin(1, 0.5).setDepth(6);

            if (isUnlocked) {
                zone.on('pointerdown', () => {
                    this.showStageIntro(stage);
                });
                zone.on('pointerover', () => { hovering = true; renderCard(); });
                zone.on('pointerout', () => { hovering = false; renderCard(); });
            }

            this.stageButtons.push(
                panel, zone, node, codeLabel, nameLabel, rosterLabel,
                descLabel, starLabel, statusLabel, actionHint
            );
        });
    }

    // ── 切換世界 Tab ──
    switchWorld(worldIndex) {
        if (worldIndex === this.currentWorld) return;
        if (this._loadingWorldTextures) return;

        const targetKeys = this.getWorldEnemyTextureKeys(worldIndex);
        const missingKeys = targetKeys.filter(key => !this.textures.exists(key));
        if (missingKeys.length > 0) {
            this._loadingWorldTextures = true;
            const loading = this.add.text(this.scale.width / 2, this.scale.height / 2, '正在準備怪物圖鑑…', {
                fontSize: '48px', fontFamily: FONT, color: '#f2e8bd',
                backgroundColor: '#071715', padding: { x: 60, y: 34 }
            }).setOrigin(0.5).setDepth(450);
            missingKeys.forEach(key => {
                this.load.image(key, `assets/enemies/${key.replace('enemy_', '')}.webp`);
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

        // 更新背景色
        this.bgRect.setFillStyle(WORLDS[this.currentWorld].color);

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
        zones.fillRoundedRect(54, 174, W - 108, 420, 30);
        zones.fillRoundedRect(54, 1788, W - 108, 456, 30);
        zones.lineStyle(2, worldVisual.accent, 0.24);
        zones.strokeRoundedRect(54, 174, W - 108, 420, 30);
        zones.strokeRoundedRect(54, 1788, W - 108, 456, 30);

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
        const markerY = card.y - card.h / 2 - 48;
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

// ============================================
// 遊戲配置與初始化（移到最後，等所有類別定義完成後）
// ============================================

const GAME_WIDTH = 1440;
const GAME_HEIGHT = 2560;
const MATCH3_IS_IOS = /iPad|iPhone|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const MATCH3_QUERY = new URLSearchParams(window.location.search);
// 必須在任何 Scene 啟動前還原難度。iPhone 選關會重新載入並直接進 BattleScene，
// 若只在 MenuScene 讀取，進階與挑戰都會錯誤回落為基礎。
const MATCH3_STORED_DIFFICULTY = Number(localStorage.getItem('match3Difficulty'));
if ([1, 2, 3].includes(MATCH3_STORED_DIFFICULTY)) {
    window.selectedDifficulty = MATCH3_STORED_DIFFICULTY;
} else if (![1, 2, 3].includes(Number(window.selectedDifficulty))) {
    window.selectedDifficulty = 1;
}
const MATCH3_SAFE_RENDERER = MATCH3_QUERY.get('safe') === '1' ||
    (MATCH3_IS_IOS && MATCH3_QUERY.get('renderer') !== 'webgl');

if (MATCH3_SAFE_RENDERER) {
    document.documentElement.classList.add('match3-safe-renderer');
}

// BootScene：預載音樂資源
class BootScene extends Phaser.Scene {
    constructor() { super({ key: 'BootScene' }); }

    preload() {
        const cx = this.scale.width / 2;
        const H  = this.scale.height;   // 2560
        const W  = this.scale.width;    // 1440

        // 啟動畫面與主選單共用相同的字體、顏色與學院印記。
        this.add.rectangle(cx, H / 2, W, H, 0x03100e);
        this.add.rectangle(cx, 610, W, 1220, 0x081a17, 0.72);

        this.add.text(cx, 205, 'THE ACADEMY OF WORD MAGIC', {
            fontSize: TYPE_SCALE.label, fontFamily: LATIN_DISPLAY_FONT,
            color: UI_THEME.muted, letterSpacing: 5
        }).setOrigin(0.5);

        const crest = this.add.graphics();
        crest.lineStyle(4, 0xcbbd7a, 0.88); crest.strokeCircle(cx, 430, 112);
        crest.lineStyle(1, 0xcbbd7a, 0.44); crest.strokeCircle(cx, 430, 87);
        crest.beginPath();
        crest.moveTo(cx - 60, 430); crest.lineTo(cx + 60, 430);
        crest.moveTo(cx, 370); crest.lineTo(cx, 490);
        crest.strokePath();
        this.add.text(cx, 430, 'W', {
            fontSize: TYPE_SCALE.hero, fontFamily: LATIN_DISPLAY_FONT, fontStyle: 'bold', color: UI_THEME.goldBright
        }).setOrigin(0.5);

        this.add.text(cx, 655, '英文單字魔法師', {
            fontSize: TYPE_SCALE.hero, fontFamily: DISPLAY_FONT, fontStyle: 'bold', color: UI_THEME.text
        }).setOrigin(0.5);
        this.add.text(cx, 790, 'WORD WIZARD', {
            fontSize: TYPE_SCALE.subheading, fontFamily: LATIN_DISPLAY_FONT, fontStyle: 'bold',
            color: UI_THEME.gold, letterSpacing: 9
        }).setOrigin(0.5);

        this.add.text(cx, 1040, '詞彙是咒語，知識就是力量。', {
            fontSize: TYPE_SCALE.subheading, fontFamily: DISPLAY_FONT, color: UI_THEME.textSoft
        }).setOrigin(0.5);
        this.add.text(cx, 1125, '排列符文、回答單字，展開你的學院冒險。', {
            fontSize: TYPE_SCALE.body, fontFamily: FONT, color: UI_THEME.muted
        }).setOrigin(0.5);

        // 細緻進度線取代粗亮藍色進度條。
        const barY = 1580;
        const barW = Math.min(W - 200, 900);
        const barBg = this.add.rectangle(cx, barY, barW, 12, 0x31463e).setOrigin(0.5);
        const bar   = this.add.rectangle(cx - barW/2, barY, 0, 8, 0xcbbd7a).setOrigin(0, 0.5);
        const loadingText = this.add.text(cx, barY + 70, '載入中...', {
            fontSize: TYPE_SCALE.label, fontFamily: FONT, color: UI_THEME.muted, letterSpacing: 2
        }).setOrigin(0.5);
        this._loadingText = loadingText;
        this._bar = bar;
        this._barBg = barBg;
        this._barW = barW;

        this.load.on('progress', (v) => { bar.width = barW * v; });

        this.load.audio('bgm_menu', 'assets/audio/bgm_menu.mp3');
        // iPhone 進關會重新載入頁面；在等待玩家再次觸控前先完成戰鬥音樂解碼，
        // 避免畫面已開始、音樂卻晚數秒才出現。
        const directStageId = MATCH3_QUERY.get('stage');
        if (directStageId) this.load.audio('bgm_battle', 'assets/audio/bgm_battle.mp3');
        // SFX 音效檔
        ['correct','wrong','gem_match','enemy_hit','victory','defeat','level_up'].forEach(name => {
            this.load.audio('sfx_' + name, `assets/audio/sfx/${name}.wav`);
        });
        // 主選單與世界地圖會立即使用；戰鬥背景改在進入關卡時按需載入。
        this.load.image('worldmap_bg', 'assets/backgrounds/worldmap_bg.webp');
        this.load.image('menu_bg', 'assets/backgrounds/menu_bg.webp');
        // 砍劈特效
        this.load.image('slash_effect', 'assets/slash_effect.webp');
        // 寶石圖片
        ['fire','water','grass','dark','light','lightning','bomb'].forEach(type => {
            this.load.image(type, `assets/gems/${type}.webp`);
        });
        // 角色圖片（WebP 壓縮版）
        this.load.image('char_flora',      'assets/characters/flora.webp');
        this.load.image('char_ember',      'assets/characters/ember.webp');
        this.load.image('char_marina',     'assets/characters/marina.webp');
        this.load.image('char_volt',       'assets/characters/volt.webp');
        this.load.image('char_shadow',     'assets/characters/shadow.webp');
        // 敵人圖片改由 BattleScene 依關卡載入，避免手機啟動時解碼全部 30 種敵人。
    }

    create() {
        const cx = this.scale.width / 2;
        const cy = this.scale.height / 2;
        const W = this.scale.width;

        // 載入完成：隱藏「載入中」和進度條
        if (this._loadingText) this._loadingText.destroy();
        if (this._bar) this._bar.destroy();
        if (this._barBg) this._barBg.destroy();

        // 初始化音效物件（還不播，等使用者互動），短音效也先建立播放器。
        if (this.cache.audio.exists('bgm_menu') && !this.sound.get('bgm_menu')) {
            this.sound.add('bgm_menu', { loop: true, volume: 0.11 });
        } else if (this.sound.get('bgm_menu')) {
            this.sound.get('bgm_menu').volume = 0.11;
        }
        if (typeof SFX !== 'undefined') SFX.init(this);
        this.sound.mute = isMatch3Muted();

        // iPhone 從世界地圖使用乾淨頁面進關時仍需一次真實觸控來解鎖 Web Audio。
        // 不可自動進戰鬥，否則 BGM 與第一個音效會在第一次棋盤觸控後才延遲補播。
        const directStageId = MATCH3_QUERY.get('stage');
        const hasDirectStage = Boolean(directStageId && LEVEL_DATA.stages.some(stage => stage.id === directStageId));

        // 閃爍「點擊開始」（進度條消失後，出現在同位置）
        const tapText = this.add.text(cx, this.scale.height * 0.84, hasDirectStage ? '點擊開始戰鬥' : '點擊進入學院', {
            fontSize: TYPE_SCALE.heading, fontFamily: DISPLAY_FONT, fontStyle: 'bold', color: UI_THEME.text,
            backgroundColor: '#18332b', padding: { x: 92, y: 34 }
        }).setOrigin(0.5);
        this.tweens.add({ targets: tapText, alpha: { from: 0.72, to: 1 }, duration: 1100, yoyo: true, repeat: -1 });

        // DOM overlay：全螢幕透明 div，點任何地方都能觸發
        const bootOverlay = document.createElement('div');
        bootOverlay.id = 'boot-overlay';
        bootOverlay.style.cssText = `
            position: fixed; inset: 0;
            z-index: 999;
            cursor: pointer;
            -webkit-tap-highlight-color: transparent;
        `;
        document.body.appendChild(bootOverlay);

        let started = false;
        const startGame = () => {
            if (started) return;
            started = true;
            if (typeof SFX !== 'undefined') SFX.unlock(this);
            bootOverlay.remove();
            if (hasDirectStage) {
                this.scene.start('BattleScene', { stageId: directStageId });
            } else {
                const bgm = this.sound.get('bgm_menu');
                if (bgm) { bgm.volume = 0.11; if (!bgm.isPlaying) bgm.play(); }
                this.scene.start('MenuScene');
            }
        };

        bootOverlay.addEventListener('touchstart', startGame, { passive: true });
        bootOverlay.addEventListener('mousedown', startGame);
    }
}

// 遊戲配置
const config = {
    // iPhone／iPad 的內嵌瀏覽器預設使用 Canvas，避開 WebGL 分頁程序崩潰。
    type: MATCH3_SAFE_RENDERER ? Phaser.CANVAS : Phaser.WEBGL,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    parent: 'game-container',
    backgroundColor: '#1a1a2e',
    antialias: !MATCH3_SAFE_RENDERER,
    render: {
        antialias: !MATCH3_SAFE_RENDERER,
        roundPixels: MATCH3_SAFE_RENDERER,
        powerPreference: MATCH3_SAFE_RENDERER ? 'low-power' : 'default'
    },
    // 1440×2560 設計稿，FIT 縮放到螢幕，不需要 devicePixelRatio
    scene: [BootScene, MenuScene, WorldMapScene, BattleScene],
    scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH
    },
    input: {
        activePointers: 2,        // 支援多點觸控
        smoothFactor: 0           // 不平滑，確保精確
    }
};

// 建立遊戲
const game = new Phaser.Game(config);
window.game = game;

// iOS Safari fix: Phaser 3.60 不會自動綁 touch 事件，手動轉發給 Phaser touch handler
game.events.once('ready', () => {
    const canvas = game.canvas;
    if (!canvas) return;

    canvas.style.touchAction = 'none';
    canvas.style.webkitTouchCallout = 'none';
    canvas.style.userSelect = 'none';

    const hasTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    const touch = game.input && game.input.touch;
    if (!hasTouch || !touch) return;

    canvas.addEventListener('touchstart',  (e) => { e.preventDefault(); touch.onTouchStart(e); },  { passive: false });
    canvas.addEventListener('touchmove',   (e) => { e.preventDefault(); touch.onTouchMove(e); },   { passive: false });
    canvas.addEventListener('touchend',    (e) => { e.preventDefault(); touch.onTouchEnd(e); },    { passive: false });
    canvas.addEventListener('touchcancel', (e) => { e.preventDefault(); touch.onTouchCancel(e); }, { passive: false });

    console.log('[Game] iOS touch handler fix applied');
});

console.log('[Game] 英文單字魔法師 v4 初始化完成！');
