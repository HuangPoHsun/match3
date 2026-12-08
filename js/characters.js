// ============================================
// 英文單字魔法師 - 角色系統
// ============================================

const CHARACTER_DATA = {
    flora: {
        id: 'flora',
        name: '森林法師',
        emoji: '🌿',
        description: '木系魔法專家，木寶石傷害+30%',
        element: 'wood',
        maxHp: 110,
        maxMp: 70,
        attack: 9,
        defense: 6,
        spd: 5,
        unlocked: true,
        passiveSkill: 'mpRegen',
        color: '#44ff44'
    },
    ember: {
        id: 'ember',
        name: '火焰法師',
        emoji: '🔥',
        description: '火系魔法專家，火寶石傷害+30%',
        element: 'fire',
        maxHp: 80,
        maxMp: 45,
        attack: 14,
        defense: 3,
        spd: 6,
        unlocked: false,
        passiveSkill: 'fireBoost',
        color: '#ff4444',
        unlockCost: 500
    },
    marina: {
        id: 'marina',
        name: '海洋法師',
        emoji: '💧',
        description: '水系魔法專家，水寶石傷害+30%',
        element: 'water',
        maxHp: 120,
        maxMp: 60,
        attack: 8,
        defense: 8,
        spd: 4,
        unlocked: false,
        passiveSkill: 'waterHeal',
        color: '#4488ff',
        unlockCost: 500
    },
    volt: {
        id: 'volt',
        name: '雷電法師',
        emoji: '⚡',
        description: '光系魔法專家，光寶石傷害+30%',
        element: 'light',
        maxHp: 90,
        maxMp: 40,
        attack: 12,
        defense: 4,
        spd: 10,
        unlocked: false,
        passiveSkill: 'firstStrike',
        color: '#ffff44',
        unlockCost: 800
    },
    shadow: {
        id: 'shadow',
        name: '暗影法師',
        emoji: '🌑',
        description: '暗系魔法專家，暗寶石傷害+30%',
        element: 'dark',
        maxHp: 95,
        maxMp: 55,
        attack: 13,
        defense: 4,
        spd: 8,
        unlocked: false,
        passiveSkill: 'darkStrike',
        color: '#aa44ff',
        unlockCost: 800
    }
};

const PARTY_LIMIT = 3;

// ============================================
// 角色管理器
// ============================================
class CharacterManager {
    constructor() {
        this.characters = {};
        this.currentCharacter = 'flora';
        this.activePartyIds = ['flora'];
        this.gold = 0;
        this.level = 1;
        this.exp = 0;
        this.expToLevel = 100;
        
        this.load();
    }

    load() {
        const saved = localStorage.getItem('characterData');
        
        // 重置所有角色的解鎖狀態
        Object.values(CHARACTER_DATA).forEach(c => c.unlocked = false);
        
        if (saved) {
            try {
                const data = JSON.parse(saved);
                this.gold = data.gold || 0;
                this.level = data.level || 1;
                this.exp = data.exp || 0;
                this.expToLevel = data.expToLevel || 100;
                
                // 舊存檔若是 apprentice，自動換成 flora
                const savedChar = data.currentCharacter || 'flora';
                this.currentCharacter = CHARACTER_DATA[savedChar] ? savedChar : 'flora';
                
                // 載入已解鎖角色（過濾掉不存在的）
                const unlockedList = data.unlockedCharacters || [];
                for (const charId of unlockedList) {
                    if (CHARACTER_DATA[charId] && charId !== 'apprentice') {
                        CHARACTER_DATA[charId].unlocked = true;
                    }
                }

                // v0.10.7：舊存檔沒有隊伍資料時，以原隊長優先組成最多三人的隊伍。
                const savedParty = Array.isArray(data.activePartyIds) ? data.activePartyIds : [];
                const unlockedIds = Object.values(CHARACTER_DATA).filter(c => c.unlocked).map(c => c.id);
                const candidates = savedParty.length
                    ? savedParty
                    : [this.currentCharacter, ...unlockedIds.filter(id => id !== this.currentCharacter)];
                this.activePartyIds = [...new Set(candidates)]
                    .filter(id => CHARACTER_DATA[id]?.unlocked)
                    .slice(0, PARTY_LIMIT);
            } catch (e) {
                console.error('Load failed:', e);
            }
        }
        
        // 強制 Flora 永遠解鎖
        CHARACTER_DATA['flora'].unlocked = true;
        // 確保目前角色有效
        if (!CHARACTER_DATA[this.currentCharacter] || !CHARACTER_DATA[this.currentCharacter].unlocked) {
            this.currentCharacter = 'flora';
        }
        if (!Array.isArray(this.activePartyIds)) this.activePartyIds = [];
        this.activePartyIds = [...new Set(this.activePartyIds)]
            .filter(id => CHARACTER_DATA[id]?.unlocked)
            .slice(0, PARTY_LIMIT);
        if (!this.activePartyIds.length) this.activePartyIds = [this.currentCharacter];
        if (!this.activePartyIds.includes(this.currentCharacter)) {
            this.currentCharacter = this.activePartyIds[0];
        }
    }

    save() {
        const data = {
            gold: this.gold,
            currentCharacter: this.currentCharacter,
            level: this.level,
            exp: this.exp,
            expToLevel: this.expToLevel,
            activePartyIds: [...this.activePartyIds],
            unlockedCharacters: Object.values(CHARACTER_DATA).filter(c => c.unlocked).map(c => c.id)
        };
        localStorage.setItem('characterData', JSON.stringify(data));
    }

    getCurrentCharacter() {
        return CHARACTER_DATA[this.currentCharacter];
    }

    getAllCharacters() {
        return Object.values(CHARACTER_DATA);
    }

    selectCharacter(charId) {
        if (CHARACTER_DATA[charId] && CHARACTER_DATA[charId].unlocked && this.activePartyIds.includes(charId)) {
            this.currentCharacter = charId;
            this.save();
            console.log(`[Character] 選擇角色：${charId}`);
            return true;
        }
        return false;
    }

    unlockCharacter(charId) {
        const char = CHARACTER_DATA[charId];
        if (!char) return false;
        if (char.unlocked) return false;
        if (this.gold < char.unlockCost) return false;
        
        this.gold -= char.unlockCost;
        char.unlocked = true;
        if (this.activePartyIds.length < PARTY_LIMIT) this.activePartyIds.push(charId);
        this.save();
        
        console.log(`[Character] 解鎖角色：${charId}`);
        return true;
    }

    addGold(amount) {
        this.gold += amount;
        this.save();
        console.log(`[Character] 獲得金幣：${amount}，總計：${this.gold}`);
    }

    addExp(amount) {
        this.exp += amount;
        
        // 檢查升級
        while (this.exp >= this.expToLevel) {
            this.exp -= this.expToLevel;
            this.level++;
            this.expToLevel = Math.floor(this.expToLevel * 1.5);
            console.log(`[Character] 升級！現在是 Lv.${this.level}`);
            if (typeof SFX !== 'undefined') SFX.levelUp();
        }
        
        this.save();
    }

    getGold() {
        return this.gold;
    }

    getLevel() {
        return this.level;
    }

    // ── 多角色系統 ──

    getPartyLimit() {
        return PARTY_LIMIT;
    }

    isInParty(charId) {
        return this.activePartyIds.includes(charId);
    }

    /** 加入或撤下隊員；隊長不可直接撤下，且隊伍至少保留一人。 */
    setPartyMember(charId, shouldJoin) {
        const char = CHARACTER_DATA[charId];
        if (!char?.unlocked) return { ok: false, reason: 'locked' };
        const isActive = this.activePartyIds.includes(charId);
        if (shouldJoin) {
            if (isActive) return { ok: true, reason: 'unchanged' };
            if (this.activePartyIds.length >= PARTY_LIMIT) return { ok: false, reason: 'full' };
            this.activePartyIds.push(charId);
        } else {
            if (!isActive) return { ok: true, reason: 'unchanged' };
            if (charId === this.currentCharacter) return { ok: false, reason: 'leader' };
            if (this.activePartyIds.length <= 1) return { ok: false, reason: 'minimum' };
            this.activePartyIds = this.activePartyIds.filter(id => id !== charId);
        }
        this.save();
        return { ok: true, reason: shouldJoin ? 'joined' : 'removed' };
    }

    /** 套用預設編成；只使用已解鎖角色，並以排序中的第一人為隊長。 */
    applyPartyPreset(preferredIds) {
        const unlockedIds = Object.values(CHARACTER_DATA).filter(c => c.unlocked).map(c => c.id);
        const ordered = [...new Set([...(preferredIds || []), ...unlockedIds])]
            .filter(id => CHARACTER_DATA[id]?.unlocked)
            .slice(0, PARTY_LIMIT);
        if (!ordered.length) return false;
        this.activePartyIds = ordered;
        this.currentCharacter = ordered[0];
        this.save();
        return true;
    }

    /** 回傳目前實際上陣角色陣列（最多三人，隊長一定在其中）。 */
    getActiveParty() {
        return this.activePartyIds.map(id => CHARACTER_DATA[id]).filter(Boolean);
    }

    /** 戰鬥開始時將所有角色 currentHp 初始化為 maxHp */
    initBattleHp() {
        Object.values(CHARACTER_DATA).forEach(c => {
            c.currentHp = c.maxHp;
        });
    }

    /** 回傳該角色是否存活（currentHp > 0） */
    isAlive(charId) {
        const c = CHARACTER_DATA[charId];
        if (!c) return false;
        return (c.currentHp ?? c.maxHp) > 0;
    }

    /** 扣血並返回實際扣血量 */
    takeDamage(charId, damage) {
        const c = CHARACTER_DATA[charId];
        if (!c) return 0;
        if (c.currentHp === undefined) c.currentHp = c.maxHp;
        const actualDmg = Math.min(damage, c.currentHp);
        c.currentHp = Math.max(0, c.currentHp - damage);
        return actualDmg;
    }
}

// ============================================
// 獎勵系統
// ============================================
class RewardSystem {
    constructor(characterManager) {
        this.charManager = characterManager;
    }

    // 計算戰鬥獎勵
    calculateBattleReward(stars, stageId) {
        const rewards = {
            gold: 0,
            exp: 0,
            gems: 0
        };
        
        // 基礎獎勵
        rewards.gold = 30 + (stars * 20) + (parseInt(stageId.replace('stage_', '')) || 1) * 10;
        rewards.exp = 10 + (stars * 5);
        
        // 完美通關額外獎勵
        if (stars === 3) {
            rewards.gold += 50;
            rewards.exp += 20;
        }
        
        // 隨機宝石碎片（10%機率）
        if (Math.random() < 0.1) {
            rewards.gems = 1;
        }
        
        return rewards;
    }

    // 發放獎勵
    grantRewards(rewards) {
        if (rewards.gold > 0) {
            this.charManager.addGold(rewards.gold);
        }
        if (rewards.exp > 0) {
            this.charManager.addExp(rewards.exp);
        }
        
        return rewards;
    }
}

// 匯出
window.CHARACTER_DATA = CHARACTER_DATA;
window.MATCH3_PARTY_LIMIT = PARTY_LIMIT;
window.CharacterManager = CharacterManager;
window.RewardSystem = RewardSystem;

// ── Singleton：全域唯一 CharacterManager instance ──
// 所有 Scene 共用同一個，避免多 instance 互相覆蓋 localStorage
window._sharedCharManager = window._sharedCharManager || new CharacterManager();
window.getCharManager = () => window._sharedCharManager;
