// ============================================
// 英文單字魔法師 - 敵人系統
// ============================================

// 戰鬥核心不可因視覺主題檔載入失敗而中斷。
var FONT = window.FONT || "-apple-system, BlinkMacSystemFont, 'PingFang TC', 'Microsoft JhengHei', Arial, sans-serif";

class Enemy {
    constructor(scene, x, y, config) {
        this.scene = scene;
        this.x = x;
        this.y = y;
        
        // 敵人屬性
        this.name = config.name || '小怪';
        this.type = config.type || 'rodent';
        this.maxHp = config.hp || 50;
        this.hp = this.maxHp;
        this.attack = config.attack || 10;
        this.defense = config.defense || 0;
        this.emoji = config.emoji || '🐹';
        
        // 狀態
        this.isDead = false;
        this.isAttacking = false;
        
        this.createSprite();
    }

    createSprite() {
        // 敵人顯示（圖片優先，fallback emoji）
        const imgKey = 'enemy_' + (this.type || 'rodent');
        const BOSS_TYPES = ['treant_boss','avalanche_beast','volcano_dragon','death_knight','radiant_god',
                            'boss','deep_leviathan','fire_dragon','dark_lord','light_god'];
        const isBoss = BOSS_TYPES.includes(this.type);
        // boss 原始比例 0.49（632×1280），一般怪物 1:1（800×800）
        const spriteW = isBoss ? 108 : 170;
        const spriteH = isBoss ? 220 : 170;
        if (this.scene.textures.exists(imgKey)) {
            this.sprite = this.scene.add.image(this.x, this.y, imgKey)
                .setDisplaySize(spriteW, spriteH).setOrigin(0.5)
                ;
        } else {
            this.sprite = this.scene.add.text(this.x, this.y, this.emoji, {
                fontSize: '128px', fontFamily: "'Noto Sans TC', Arial, sans-serif"
            }).setOrigin(0.5);
        }
        
        // 血條移到 HUD，這裡保留隱藏物件讓 updateHpBar 不報錯
        this.hpBarBg = this.scene.add.rectangle(0, -9999, 1, 1, 0x000000, 0);
        this.hpBar = this.scene.add.rectangle(0, -9999, 200, 1, 0xff4444, 0);

        // 敵人名稱（顯示在角色上方）
        this.nameText = this.scene.add.text(
            this.x, this.y - 76, this.name, {
            fontSize: '44px',
            fontFamily: "'Noto Sans TC', Arial, sans-serif",
            fontStyle: 'bold',
            color: '#ffffff',
            stroke: '#000000',
            strokeThickness: 3
        }).setOrigin(0.5);
    }

    // 受到傷害
    takeDamage(damage) {
        if (typeof SFX !== 'undefined') SFX.enemyHit();
        // 計算實際傷害（扣防禦）
        const postDefenseDamage = Math.max(1, Math.round(damage) - this.defense);
        const actualDamage = Math.min(this.hp, postDefenseDamage);
        this.hp = Math.max(0, this.hp - actualDamage);
        
        console.log(`[Enemy] ${this.name} 受到 ${actualDamage} 點傷害，剩餘 HP: ${this.hp}/${this.maxHp}`);
        
        // 更新血條
        this.updateHpBar();
        
        // 傷口閃爍動畫
        this.scene.tweens.add({
            targets: this.sprite,
            alpha: 0.3,
            duration: 100,
            yoyo: true,
            repeat: 2
        });
        
        // 傷害數字
        this.showDamageNumber(actualDamage);
        
        // 檢查死亡
        if (this.hp <= 0) {
            this.die();
        }
        return actualDamage;
        
        return actualDamage;
    }

    // 更新血條
    updateHpBar() {
        const hpPercent = this.hp / this.maxHp;
        this.hpBar.width = 200 * hpPercent;
        if (hpPercent > 0.5) {
            this.hpBar.fillColor = 0x44ff44;
        } else if (hpPercent > 0.25) {
            this.hpBar.fillColor = 0xffff44;
        } else {
            this.hpBar.fillColor = 0xff4444;
        }
        // 更新卡片內 HP 條
        if (this._card && this.scene._updateEnemyCardHp) {
            this.scene._updateEnemyCardHp(this._card, this.hp, this.maxHp);
        }
    }

    // 顯示傷害數字（支援屬性顏色）
    showDamageNumber(damage, color = '#ff4444') {
        const dmgText = this.scene.add.text(
            this.x + Phaser.Math.Between(-40, 40),
            this.y - 60,
            `-${damage}`,
            {
                fontSize: '56px',
                fontFamily: "'Noto Sans TC', Arial, sans-serif",
                color: color,
                stroke: '#000000',
                strokeThickness: 3
            }
        ).setOrigin(0.5);
        
        // 先放大彈出，停留後再上飄消失
        dmgText.setScale(0.5);
        this.scene.tweens.add({
            targets: dmgText,
            scale: 1.2,
            duration: 150,
            ease: 'Back.easeOut',
            onComplete: () => {
                this.scene.tweens.add({
                    targets: dmgText,
                    scale: 1.0,
                    y: this.y - 180,
                    alpha: 0,
                    duration: 1200,
                    delay: 600,
                    ease: 'Power1',
                    onComplete: () => dmgText.destroy()
                });
            }
        });
    }

    // 敵人死亡
    die() {
        this.isDead = true;
        console.log(`[Enemy] ${this.name} 被擊敗了！`);

        // 卡片死亡動畫（fade out）
        if (this._card) {
            const cardTargets = [
                this._card.bg, this._card.sprite, this._card.line,
                this._card.nameText, this._card.hpBarBg, this._card.hpBarTrail, this._card.hpBarFill,
                this._card.hpText,
                this._card.weaknessText, this._card.roleText, this._card.hitArea
            ].filter(Boolean);
            this.scene.tweens.add({
                targets: cardTargets,
                alpha: 0,
                scale: 0.8,
                duration: 500,
                ease: 'Back.easeIn',
                onComplete: () => this.destroy()
            });
        } else {
            // fallback：舊版精靈動畫
            this.scene.tweens.add({
                targets: [this.sprite, this.hpBarBg, this.hpBar, this.nameText],
                alpha: 0,
                scale: 0,
                duration: 500,
                ease: 'Back.easeIn',
                onComplete: () => this.destroy()
            });
        }
        
        // 發送勝利事件
        this.scene.events.emit('enemyDefeated', this);
    }

    // 敵人攻擊玩家
    attackPlayer(player) {
        if (this.isDead || this.isAttacking) return;
        
        this.isAttacking = true;
        console.log(`[Enemy] ${this.name} 攻擊玩家！`);
        
        // 攻擊動畫 - 向玩家方向移動
        const attackDir = this.y > 400 ? -1 : 1;
        
        this.scene.tweens.add({
            targets: this.sprite,
            y: this.y + (30 * attackDir),
            duration: 200,
            yoyo: true,
            ease: 'Sine.easeInOut',
            onComplete: () => {
                // 造成傷害（player 參數是 BattleScene）
                if (player.player) {
                    player.player.hp = Math.max(0, player.player.hp - this.attack);
                    player.updateHpBar();
                } else {
                    player.hp = Math.max(0, (player.hp || 0) - this.attack);
                }
                this.isAttacking = false;
            }
        });
    }

    // 摧毀
    destroy() {
        if (this.sprite) this.sprite.destroy();
        if (this.hpBarBg) this.hpBarBg.destroy();
        if (this.hpBar) this.hpBar.destroy();
        if (this.nameText) this.nameText.destroy();
        // 清理卡片元素
        if (this._card) {
            const c = this._card;
            [c.bg, c.sprite, c.line, c.nameText, c.hpBarBg, c.hpBarTrail, c.hpBarFill, c.hpText, c.weaknessText, c.roleText, c.hitArea].forEach(el => {
                if (el && el.destroy) el.destroy();
            });
            this._card = null;
        }
    }
}

// ============================================
// 敵人工廠 - 產生不同類型的敵人
// ============================================
class EnemyFactory {
    static createEnemy(scene, x, y, type) {
        const enemies = EnemyFactory.CONFIGS;
        const config = enemies[type] || enemies['rodent'];
        return new Enemy(scene, x, y, config);
    }
}

EnemyFactory.CONFIGS = {
            // ══════════════════════════════
            // 🌿 木系（世界 1：魔法森林）
            // ══════════════════════════════
            'vine_sprite':    { name: '藤蔓精',   hp: 50,  attack: 8,  defense: 0, emoji: '🌿', type: 'vine_sprite',    element: 'wood' },
            'rodent':         { name: '小怪鼠',   hp: 55,  attack: 10, defense: 0, emoji: '🐹', type: 'rodent',         element: 'wood' },
            'poison_toad':    { name: '毒蟾蜍',   hp: 65,  attack: 12, defense: 1, emoji: '🐸', type: 'poison_toad',    element: 'wood' },
            'giant_spider':   { name: '巨型蜘蛛', hp: 75,  attack: 13, defense: 2, emoji: '🕷️', type: 'giant_spider',   element: 'wood' },
            'forest_guardian':{ name: '森林衛士', hp: 90,  attack: 15, defense: 3, emoji: '🌳', type: 'forest_guardian',element: 'wood' },
            // 木系 Boss
            'treant_boss':    { name: '樹人首領', hp: 160, attack: 18, defense: 4, emoji: '🌲', type: 'treant_boss',    element: 'wood' },
            'boss':           { name: '樹人首領', hp: 160, attack: 18, defense: 4, emoji: '🌲', type: 'treant_boss',    element: 'wood' }, // 舊key相容

            // ══════════════════════════════
            // 💧 水系（世界 2：冰雪山脈）
            // ══════════════════════════════
            'wolf':           { name: '冰原狼',   hp: 80,  attack: 14, defense: 2, emoji: '🐺', type: 'wolf',           element: 'water' },
            'frost_witch':    { name: '冰霜女巫', hp: 90,  attack: 16, defense: 2, emoji: '🧙', type: 'frost_witch',    element: 'water' },
            'ice_crystal':    { name: '冰晶怪',   hp: 95,  attack: 15, defense: 5, emoji: '🔷', type: 'ice_crystal',    element: 'water' },
            'ice_golem':      { name: '冰霜巨人', hp: 110, attack: 17, defense: 5, emoji: '🧊', type: 'ice_golem',      element: 'water' },
            'snow_yeti':      { name: '雪地雪人', hp: 120, attack: 19, defense: 4, emoji: '🏔️', type: 'snow_yeti',      element: 'water' },
            // 水系 Boss
            'avalanche_beast':{ name: '雪崩巨獸', hp: 280, attack: 23, defense: 6, emoji: '❄️', type: 'avalanche_beast',element: 'water' },
            'deep_leviathan': { name: '深淵海蛟', hp: 250, attack: 22, defense: 5, emoji: '🐉', type: 'deep_leviathan', element: 'water' }, // 舊key相容
            // 舊版雜魚相容
            'sea_slug':       { name: '海蛞蝓',   hp: 70,  attack: 12, defense: 2, emoji: '🐌', type: 'wolf',           element: 'water' },
            'deep_shark':     { name: '深海鯊',   hp: 90,  attack: 16, defense: 3, emoji: '🦈', type: 'ice_golem',      element: 'water' },

            // ══════════════════════════════
            // 🔥 火系（世界 3：熔岩洞窟）
            // ══════════════════════════════
            'fire_fox':       { name: '火焰狐狸', hp: 100, attack: 17, defense: 2, emoji: '🦊', type: 'fire_fox',       element: 'fire' },
            'lava_turtle':    { name: '熔岩龜',   hp: 110, attack: 15, defense: 6, emoji: '🐢', type: 'lava_turtle',    element: 'fire' },
            'magma_elemental':{ name: '岩漿元素', hp: 115, attack: 18, defense: 3, emoji: '🌋', type: 'magma_elemental',element: 'fire' },
            'lava_giant':     { name: '熔岩巨人', hp: 130, attack: 20, defense: 4, emoji: '🔴', type: 'lava_giant',     element: 'fire' },
            'sulfur_golem':   { name: '硫磺魔像', hp: 125, attack: 19, defense: 5, emoji: '💛', type: 'sulfur_golem',   element: 'fire' },
            // 火系 Boss
            'volcano_dragon': { name: '火山龍',   hp: 330, attack: 26, defense: 6, emoji: '🐲', type: 'volcano_dragon', element: 'fire' },
            'fire_dragon':    { name: '火龍王',   hp: 300, attack: 25, defense: 5, emoji: '🐲', type: 'volcano_dragon', element: 'fire' }, // 舊key相容
            // 舊版相容
            'flame_sprite':   { name: '火焰精靈', hp: 90,  attack: 14, defense: 0, emoji: '🔥', type: 'magma_elemental',element: 'fire' },

            // ══════════════════════════════
            // 🌑 暗系（世界 4：黑暗城堡）
            // ══════════════════════════════
            'bat':            { name: '吸血蝙蝠', hp: 100, attack: 16, defense: 0, emoji: '🦇', type: 'bat',            element: 'dark' },
            'ghost':          { name: '幽靈',     hp: 105, attack: 17, defense: 1, emoji: '👻', type: 'ghost',          element: 'dark' },
            'skeleton':       { name: '骷髏戰士', hp: 115, attack: 18, defense: 3, emoji: '💀', type: 'skeleton',       element: 'dark' },
            'shadow_wolf':    { name: '暗影狼',   hp: 125, attack: 20, defense: 3, emoji: '🐾', type: 'shadow_wolf',    element: 'dark' },
            'shadow_wraith':  { name: '暗影怨靈', hp: 130, attack: 21, defense: 2, emoji: '🌑', type: 'shadow_wraith',  element: 'dark' },
            'necromancer':    { name: '死靈法師', hp: 140, attack: 22, defense: 3, emoji: '🧟', type: 'necromancer',    element: 'dark' },
            // 暗系 Boss
            'death_knight':   { name: '死亡騎士', hp: 380, attack: 29, defense: 7, emoji: '⚔️', type: 'death_knight',   element: 'dark' },
            'dark_lord':      { name: '暗魔王',   hp: 350, attack: 28, defense: 6, emoji: '👹', type: 'death_knight',   element: 'dark' }, // 舊key相容

            // ══════════════════════════════
            // 💡 光系（世界 5：天空神殿）
            // ══════════════════════════════
            'thunder_angel':  { name: '雷霆天使', hp: 130, attack: 22, defense: 3, emoji: '⚡', type: 'thunder_angel',  element: 'light' },
            'sky_guardian':   { name: '天空衛士', hp: 140, attack: 23, defense: 4, emoji: '☁️', type: 'sky_guardian',   element: 'light' },
            'light_phoenix':  { name: '光輝鳳凰', hp: 150, attack: 24, defense: 4, emoji: '🦅', type: 'light_phoenix',  element: 'light' },
            'celestial_dragon':{ name:'天界龍神', hp: 160, attack: 25, defense: 5, emoji: '🐉', type: 'celestial_dragon',element:'light' },
            // 光系 Boss
            'radiant_god':    { name: '聖光神',   hp: 430, attack: 31, defense: 7, emoji: '👼', type: 'radiant_god',    element: 'light' },
            'light_god':      { name: '聖光神',   hp: 400, attack: 30, defense: 6, emoji: '👼', type: 'radiant_god',    element: 'light' }, // 舊key相容
            // 舊版相容
            'angel_bird':     { name: '天使鳥',   hp: 110, attack: 18, defense: 2, emoji: '🕊️', type: 'thunder_angel',  element: 'light' },
            'holy_knight':    { name: '聖光騎士', hp: 135, attack: 20, defense: 5, emoji: '⚔️', type: 'sky_guardian',   element: 'light' },
};

// 匯出給全域使用
window.Enemy = Enemy;
window.EnemyFactory = EnemyFactory;
