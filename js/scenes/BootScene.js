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
            this.sound.add('bgm_menu', { loop: true, volume: 0.07 });
        } else if (this.sound.get('bgm_menu')) {
            this.sound.get('bgm_menu').volume = 0.07;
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
                if (bgm) { bgm.volume = 0.07; if (!bgm.isPlaying) bgm.play(); }
                this.scene.start('MenuScene');
            }
        };

        bootOverlay.addEventListener('touchstart', startGame, { passive: true });
        bootOverlay.addEventListener('mousedown', startGame);
    }
}
