// ============================================
// 英文單字魔法師 - 場景系統
// ============================================
// 字型、字級與語意色彩由 theme.js 在所有模組前建立，避免跨檔載入順序中斷。
const BATTLE_LAYOUT = Object.freeze({
    boardCell: 158,
    boardY: 684,
    cardW: 285,
    cardH: 370,
    cardSpacing: 300,
    enemyY: 385,
    playerY: 2039,
    timerY: 652
});

// 舊分頁可能快取了尚未載入 balance.js 的 index.html；主程式必須仍可獨立啟動。
// 這組 fallback 與 balance.js 相同，避免版本更新期間卡在世界地圖或 Boss 入口。
const MATCH3_FALLBACK_TUNING = Object.freeze({
    1: Object.freeze({ attackScale: 0.90, minDamagePerHit: 2, baseTime: 12, wordCharge: 2,
        partyPressurePerExtraMember: 0.03, streakMultipliers: [1.00, 1.05, 1.10, 1.20], streakHits: [1, 1, 1, 1] }),
    2: Object.freeze({ attackScale: 1.00, minDamagePerHit: 3, baseTime: 10, wordCharge: 2,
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

// 特殊寶石傷害百分比 fallback：與 balance.js 相同，避免舊快取分頁載入不到 balance.js 時出錯。
const MATCH3_FALLBACK_SPECIAL_PCT = Object.freeze({ lightning: 0.60, bomb: 0.75, combo: 1.00 });

function match3GetSpecialGemDamage(type, maxHp) {
    if (typeof window.getSpecialGemDamage === 'function') return window.getSpecialGemDamage(type, maxHp);
    const pct = MATCH3_FALLBACK_SPECIAL_PCT[type] ?? MATCH3_FALLBACK_SPECIAL_PCT.lightning;
    const hp = Math.max(1, Math.floor(Number(maxHp) || 0));
    return Math.max(1, Math.floor(hp * pct));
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
    if (typeof MATCH3_QUERY !== 'undefined' && MATCH3_QUERY.get('mute') === '1') return true;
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
