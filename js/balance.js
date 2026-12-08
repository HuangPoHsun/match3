// ============================================
// 英文單字魔法師 - 難度與反擊平衡
// ============================================
// 所有難度差異集中在此，避免倒數、題目頻率與傷害各自累乘失控。
const DIFFICULTY_BATTLE_TUNING = Object.freeze({
    1: Object.freeze({
        attackScale: 0.90,
        minDamagePerHit: 2,
        baseTime: 12,
        wordCharge: 2,
        partyPressurePerExtraMember: 0.03,
        streakMultipliers: Object.freeze([1.00, 1.05, 1.10, 1.20]),
        streakHits: Object.freeze([1, 1, 1, 1])
    }),
    2: Object.freeze({
        attackScale: 1.00,
        minDamagePerHit: 3,
        baseTime: 10,
        wordCharge: 2,
        partyPressurePerExtraMember: 0.05,
        streakMultipliers: Object.freeze([1.00, 1.15, 1.30, 1.50]),
        streakHits: Object.freeze([1, 1, 2, 2])
    }),
    3: Object.freeze({
        attackScale: 1.12,
        minDamagePerHit: 4,
        baseTime: 8,
        wordCharge: 2,
        partyPressurePerExtraMember: 0.06,
        streakMultipliers: Object.freeze([1.00, 1.25, 1.50, 2.00]),
        streakHits: Object.freeze([1, 2, 2, 3])
    })
});

function getBattleTuning(difficulty) {
    return DIFFICULTY_BATTLE_TUNING[Number(difficulty)] || DIFFICULTY_BATTLE_TUNING[1];
}

function getEnemyCounterProfile({ difficulty = 1, wrongStreak = 1, reason = 'wrongAnswer', partySize = 1 } = {}) {
    const tuning = getBattleTuning(difficulty);
    const isTimeout = reason === 'timeout';
    const normalizedStreak = isTimeout ? 1 : Math.max(1, Number(wrongStreak) || 1);
    const streakIndex = Math.min(3, normalizedStreak - 1);
    const hitCount = isTimeout ? 1 : tuning.streakHits[streakIndex];
    const streakMultiplier = isTimeout ? 1 : tuning.streakMultipliers[streakIndex];
    const extraMembers = Math.max(0, Math.min(4, (Number(partySize) || 1) - 1));
    const partyPressure = 1 + extraMembers * tuning.partyPressurePerExtraMember;

    return Object.freeze({
        hitCount,
        streakMultiplier,
        partyPressure,
        totalMultiplier: streakMultiplier * partyPressure
    });
}

function getCounterHitDamage({ rawDamageTotal, hitCount = 1, hitIndex = 0, defense = 0, minimumDamage = 1 } = {}) {
    const total = Math.max(0, Math.round(Number(rawDamageTotal) || 0));
    const hits = Math.max(1, Math.round(Number(hitCount) || 1));
    const index = Math.max(0, Math.min(hits - 1, Math.round(Number(hitIndex) || 0)));
    const baseHitDamage = Math.floor(total / hits);
    const remainder = total % hits;
    const rawHitDamage = baseHitDamage + (index < remainder ? 1 : 0);
    return Math.max(Number(minimumDamage) || 1, rawHitDamage - Math.max(0, Number(defense) || 0));
}

// 特殊寶石傷害：以目標怪物血量上限的百分比計算。
// 前期關卡不一擊秒殺，後期血量高了一樣痛；波次與難度已反映在 maxHp 裡，不用另外調。
const SPECIAL_GEM_DAMAGE_PCT = Object.freeze({
    lightning: 0.60, // 雷電（4 連）：60%
    bomb: 0.75,      // 炸彈（5 連）：75%
    combo: 1.00      // 連鎖（一次引爆 2 顆以上）：100%，直接秒，當作中大獎
});

function getSpecialGemDamage(type, maxHp) {
    const pct = SPECIAL_GEM_DAMAGE_PCT[type] ?? SPECIAL_GEM_DAMAGE_PCT.lightning;
    const hp = Math.max(1, Math.floor(Number(maxHp) || 0));
    return Math.max(1, Math.floor(hp * pct));
}

if (typeof window !== 'undefined') {
    window.DIFFICULTY_BATTLE_TUNING = DIFFICULTY_BATTLE_TUNING;
    window.getBattleTuning = getBattleTuning;
    window.getEnemyCounterProfile = getEnemyCounterProfile;
    window.getCounterHitDamage = getCounterHitDamage;
    window.SPECIAL_GEM_DAMAGE_PCT = SPECIAL_GEM_DAMAGE_PCT;
    window.getSpecialGemDamage = getSpecialGemDamage;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { DIFFICULTY_BATTLE_TUNING, getBattleTuning, getEnemyCounterProfile, getCounterHitDamage, SPECIAL_GEM_DAMAGE_PCT, getSpecialGemDamage };
}
