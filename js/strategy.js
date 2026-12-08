// 英文單字魔法師：敵方職能、集火價值與 Boss 戰術規則
(function (global) {
    'use strict';

    const ROLE_TYPES = Object.freeze({
        support: new Set(['vine_sprite', 'frost_witch', 'magma_elemental', 'necromancer', 'light_phoenix']),
        guard: new Set(['giant_spider', 'forest_guardian', 'ice_crystal', 'ice_golem', 'lava_turtle',
            'sulfur_golem', 'skeleton', 'sky_guardian', 'celestial_dragon']),
        boss: new Set(['treant_boss', 'avalanche_beast', 'volcano_dragon', 'death_knight', 'radiant_god'])
    });
    const ROLE_PROFILES = Object.freeze({
        striker: Object.freeze({ id: 'striker', label: '強攻', color: '#ff9d86', hint: '優先擊破可明顯降低敵方反擊' }),
        guard: Object.freeze({ id: 'guard', label: '護衛', color: '#a9d8ff', hint: '存活時使其他敵人受到的傷害降低 22%' }),
        support: Object.freeze({ id: 'support', label: '支援', color: '#a9f3bc', hint: '敵方行動後會治療存活隊友' }),
        boss: Object.freeze({ id: 'boss', label: '首領', color: '#ffe58a', hint: '具有此世界專屬的首領能力' })
    });
    const BOSS_TRAITS = Object.freeze({
        forest: Object.freeze({ label: '再生樹皮', hint: '敵方行動後恢復生命' }),
        ice: Object.freeze({ label: '冰封核心', hint: '生命低於一半時防禦提升' }),
        lava: Object.freeze({ label: '熔火狂怒', hint: '生命低於一半時反擊增強' }),
        castle: Object.freeze({ label: '詛咒護甲', hint: '每波第一次受到的傷害降低' }),
        heaven: Object.freeze({ label: '聖光結界', hint: '護衛仍存活時大幅減傷' })
    });

    function getRole(type) {
        if (ROLE_TYPES.boss.has(type)) return ROLE_PROFILES.boss;
        if (ROLE_TYPES.support.has(type)) return ROLE_PROFILES.support;
        if (ROLE_TYPES.guard.has(type)) return ROLE_PROFILES.guard;
        return ROLE_PROFILES.striker;
    }

    function getBossTrait(worldId) {
        return BOSS_TRAITS[worldId] || null;
    }

    function getFormationAttack(enemies) {
        const living = (enemies || []).filter(enemy => enemy && !enemy.isDead);
        if (!living.length) return 0;
        const primary = living.reduce((best, enemy) =>
            (Number(enemy.attack) || 0) > (Number(best.attack) || 0) ? enemy : best
        );
        const supportRates = { striker: 0.35, guard: 0.18, support: 0.14, boss: 0.28 };
        return Math.round(living.reduce((total, enemy) => {
            if (enemy === primary) return total + (Number(enemy.attack) || 0);
            const role = enemy.role?.id || getRole(enemy.type).id;
            return total + (Number(enemy.attack) || 0) * (supportRates[role] || 0.2);
        }, 0));
    }

    function getIncomingDamage({ target, damage, livingEnemies, worldId, bossWardUsed }) {
        let adjusted = Math.max(1, Math.round(Number(damage) || 0));
        const reasons = [];
        const living = (livingEnemies || []).filter(enemy => enemy && !enemy.isDead);
        const targetRole = target?.role?.id || getRole(target?.type).id;
        const hasOtherGuard = living.some(enemy => enemy !== target && (enemy.role?.id || getRole(enemy.type).id) === 'guard');

        if (hasOtherGuard && targetRole !== 'guard') {
            adjusted = Math.max(1, Math.round(adjusted * 0.78));
            reasons.push('護衛掩護');
        }
        if (target?.type === 'avalanche_beast' && target.hp / target.maxHp <= 0.5) {
            adjusted = Math.max(1, Math.round(adjusted * 0.78));
            reasons.push('冰封核心');
        }
        if (target?.type === 'death_knight' && !bossWardUsed) {
            adjusted = Math.max(1, Math.round(adjusted * 0.60));
            reasons.push('詛咒護甲');
        }
        if (target?.type === 'radiant_god' && living.some(enemy => enemy !== target)) {
            adjusted = Math.max(1, Math.round(adjusted * 0.68));
            reasons.push('聖光結界');
        }
        return Object.freeze({ damage: adjusted, reasons });
    }

    function splitDamageAcrossHits(totalDamage, hitCount) {
        const total = Math.max(0, Math.round(Number(totalDamage) || 0));
        const hits = Math.max(1, Math.round(Number(hitCount) || 1));
        const base = Math.floor(total / hits);
        const remainder = total % hits;
        return Array.from({ length: hits }, (_, index) => base + (index < remainder ? 1 : 0));
    }

    function getRecommendedTarget(enemies) {
        const living = (enemies || []).filter(enemy => enemy && !enemy.isDead);
        if (!living.length) return null;
        const score = enemy => {
            const role = enemy.role?.id || getRole(enemy.type).id;
            if (role === 'boss') return living.length === 1 ? 120 : 20;
            if (role === 'support') return 100;
            if (role === 'guard') return living.length > 1 ? 90 : 45;
            return 60 + Math.min(25, Number(enemy.attack) || 0);
        };
        return living.reduce((best, enemy) => score(enemy) > score(best) ? enemy : best);
    }

    const api = Object.freeze({
        ROLE_PROFILES, BOSS_TRAITS, getRole, getBossTrait,
        getFormationAttack, getIncomingDamage, splitDamageAcrossHits, getRecommendedTarget
    });
    global.Match3Strategy = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
