// ============================================
// 英文單字魔法師 - 遊戲啟動入口
// ============================================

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
