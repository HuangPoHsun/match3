// ============================================
// 英文單字魔法師 - 關卡資料
// 規則：
//   普通關（第N關）：N隻怪、N波
//   Boss關（第5關）：1隻強力Boss、3波（血量遞增）
// ============================================

const LEVEL_DATA = {
    stages: [
        // ── 世界 1：魔法森林（stage 1-5）── 木系
        {
            id: 'stage_1',
            name: '初次相遇',
            world: 'forest',
            story: '魔法森林的深處，藤蔓精靈悄悄甦醒。\n你踏入森林的第一步，便引來了牠的注意……\n用英文單字的力量，擊退牠吧！',
            enemies: [
                { type: 'vine_sprite', hp: 50, attack: 8 }
            ],
            waves: 1,
            requiredLevel: 1,
            unlockMessage: '歡迎來到魔法森林！',
            enemyElement: 'wood'
        },
        {
            id: 'stage_2',
            name: '森林小徑',
            world: 'forest',
            story: '小徑上草叢沙沙作響。\n藤蔓精靈帶著牠的好友——惡作劇的小怪鼠，\n一起擋在你前進的路上。',
            enemies: [
                { type: 'vine_sprite', hp: 50, attack: 8 },
                { type: 'rodent',      hp: 55, attack: 10 }
            ],
            waves: 2,
            requiredLevel: 1,
            enemyElement: 'wood'
        },
        {
            id: 'stage_3',
            name: '遭遇戰',
            world: 'forest',
            story: '深入森林，敵人越來越多。\n藤蔓精、小怪鼠、還有噴出毒液的毒蟾蜍——\n牠們聯手包圍了你，必須靠魔法字句突破！',
            enemies: [
                { type: 'vine_sprite',  hp: 50, attack: 8  },
                { type: 'rodent',       hp: 55, attack: 10 },
                { type: 'poison_toad',  hp: 65, attack: 12 }
            ],
            waves: 3,
            requiredLevel: 1,
            enemyElement: 'wood'
        },
        {
            id: 'stage_4',
            name: '叢林危機',
            world: 'forest',
            story: '叢林深處危機四伏。\n就連巨型蜘蛛也從暗處爬了出來，\n四面八方的敵人向你逼近……沉住氣，拼出正確的單字！',
            enemies: [
                { type: 'vine_sprite',    hp: 50, attack: 8  },
                { type: 'rodent',         hp: 55, attack: 10 },
                { type: 'poison_toad',    hp: 65, attack: 12 },
                { type: 'giant_spider',   hp: 75, attack: 13 }
            ],
            waves: 4,
            requiredLevel: 1,
            enemyElement: 'wood'
        },
        {
            id: 'stage_5',
            name: '樹人首領',
            world: 'forest',
            story: '魔法森林的守護者——樹人首領震怒了。\n牠召喚了三波部下，自己壓陣最後登場。\n這是森林的最終考驗，準備好了嗎？',
            waveConfigs: [
                // 波次1：3隻小怪
                [
                    { type: 'vine_sprite', hp: 60,  attack: 9  },
                    { type: 'poison_toad', hp: 75,  attack: 13 }
                ],
                // 波次2：3隻較強小怪
                [
                    { type: 'poison_toad',  hp: 80,  attack: 14 },
                    { type: 'giant_spider', hp: 90,  attack: 15 }
                ],
                // 波次3：5隻 + Boss登場
                [
                    { type: 'poison_toad',    hp: 65,  attack: 12 },
                    { type: 'giant_spider',   hp: 75,  attack: 13 },
                    { type: 'treant_boss',    hp: 200, attack: 18 }
                ]
            ],
            requiredLevel: 2,
            isBoss: true,
            bossName: '🌲 樹人首領',
            enemyElement: 'wood'
        },

        // ── 世界 2：冰雪山脈（stage 6-10）── 水系
        {
            id: 'stage_6',
            name: '冰封村莊',
            world: 'ice',
            story: '翻越魔法森林，眼前是一片銀白的冰雪山脈。\n村莊已被凜冽的寒風封印，\n冰原狼在廢墟間徘徊……你必須驅散牠們。',
            enemies: [
                { type: 'wolf', hp: 80, attack: 14 }
            ],
            waves: 1,
            requiredLevel: 2,
            enemyElement: 'water'
        },
        {
            id: 'stage_7',
            name: '雪原追逐',
            world: 'ice',
            story: '雪原上腳印交錯，冰霜女巫騎著冰原狼追來。\n她的魔咒讓空氣瞬間凝結——\n快！在被凍住之前，用單字破除封印！',
            enemies: [
                { type: 'wolf',        hp: 80, attack: 14 },
                { type: 'frost_witch', hp: 90, attack: 16 }
            ],
            waves: 2,
            requiredLevel: 2,
            enemyElement: 'water'
        },
        {
            id: 'stage_8',
            name: '冰河之戰',
            world: 'ice',
            story: '踩上結冰的河面，腳下傳來嘎吱聲。\n冰晶怪從水面破冰而出，與狼群和女巫聯手，\n三方夾擊——這是一場硬仗！',
            enemies: [
                { type: 'wolf',        hp: 80,  attack: 14 },
                { type: 'frost_witch', hp: 90,  attack: 16 },
                { type: 'ice_crystal', hp: 95,  attack: 15 }
            ],
            waves: 3,
            requiredLevel: 2,
            enemyElement: 'water'
        },
        {
            id: 'stage_9',
            name: '冰晶洞窟',
            world: 'ice',
            story: '洞窟內冰柱林立，每一根都藏著危機。\n冰霜巨人轟然現身，腳步震得冰牆碎裂——\n四種敵人聯手，考驗你的極限！',
            enemies: [
                { type: 'wolf',        hp: 80,  attack: 14 },
                { type: 'frost_witch', hp: 90,  attack: 16 },
                { type: 'ice_crystal', hp: 95,  attack: 15 },
                { type: 'ice_golem',   hp: 110, attack: 17 }
            ],
            waves: 4,
            requiredLevel: 2,
            enemyElement: 'water'
        },
        {
            id: 'stage_10',
            name: '雪崩巨獸',
            world: 'ice',
            story: '山頂的積雪開始鬆動——傳說中的雪崩巨獸甦醒了。\n牠的一聲咆哮能引發山崩，\n三波凜冽的攻勢之後，牠將親自出手！',
            waveConfigs: [
                [
                    { type: 'wolf',        hp: 90,  attack: 15 },
                    { type: 'ice_crystal', hp: 105, attack: 16 }
                ],
                [
                    { type: 'ice_crystal', hp: 110, attack: 17 },
                    { type: 'ice_golem',   hp: 125, attack: 19 }
                ],
                [
                    { type: 'ice_crystal',       hp: 100, attack: 15 },
                    { type: 'ice_golem',         hp: 120, attack: 18 },
                    { type: 'avalanche_beast',   hp: 320, attack: 23 }
                ]
            ],
            requiredLevel: 3,
            isBoss: true,
            bossName: '❄️ 雪崩巨獸',
            specialReward: '新角色解鎖',
            enemyElement: 'water'
        },

        // ── 世界 3：熔岩洞窟（stage 11-15）── 火系
        {
            id: 'stage_11',
            name: '熔岩入口',
            world: 'lava',
            story: '進入熔岩洞窟，熱浪撲面而來。\n火焰狐狸在岩漿邊跳躍嬉戲，\n牠的尾巴點燃了一切——包括你的鬥志！',
            enemies: [
                { type: 'fire_fox', hp: 100, attack: 17 }
            ],
            waves: 1,
            requiredLevel: 3,
            enemyElement: 'fire'
        },
        {
            id: 'stage_12',
            name: '火焰通道',
            world: 'lava',
            story: '狹窄的火焰通道中，熔岩龜橫在路中央。\n牠的龜殼堅如鐵壁，與火狐聯手封鎖前路——\n用連擊魔法打破防線！',
            enemies: [
                { type: 'fire_fox',    hp: 100, attack: 17 },
                { type: 'lava_turtle', hp: 110, attack: 15 }
            ],
            waves: 2,
            requiredLevel: 3,
            enemyElement: 'fire'
        },
        {
            id: 'stage_13',
            name: '岩漿地帶',
            world: 'lava',
            story: '岩漿從地面噴湧而出，空氣中充滿硫磺氣味。\n岩漿元素從火焰中凝聚成形——\n三種火焰生物圍住你，退路已斷！',
            enemies: [
                { type: 'fire_fox',        hp: 100, attack: 17 },
                { type: 'lava_turtle',     hp: 110, attack: 15 },
                { type: 'magma_elemental', hp: 115, attack: 18 }
            ],
            waves: 3,
            requiredLevel: 3,
            enemyElement: 'fire'
        },
        {
            id: 'stage_14',
            name: '硫磺煉獄',
            world: 'lava',
            story: '煉獄般的硫磺地帶，熔岩巨人緩緩踏出洞穴。\n每一步都震得地面龜裂——\n四方敵人壓境，唯有單字之力能擊退它們！',
            enemies: [
                { type: 'fire_fox',        hp: 100, attack: 17 },
                { type: 'lava_turtle',     hp: 110, attack: 15 },
                { type: 'magma_elemental', hp: 115, attack: 18 },
                { type: 'lava_giant',      hp: 130, attack: 20 }
            ],
            waves: 4,
            requiredLevel: 4,
            enemyElement: 'fire'
        },
        {
            id: 'stage_15',
            name: '火山龍',
            world: 'lava',
            story: '火山頂端，熔岩洞窟的主宰——火山龍睜開了雙眼。\n牠的怒吼讓整座山震動，三波部下先行衝鋒，\n最後龍焰將吞噬一切……你有本事撐到最後嗎？',
            waveConfigs: [
                [
                    { type: 'fire_fox',        hp: 115, attack: 18 },
                    { type: 'magma_elemental', hp: 130, attack: 20 }
                ],
                [
                    { type: 'magma_elemental', hp: 135, attack: 20 },
                    { type: 'lava_giant',      hp: 150, attack: 22 }
                ],
                [
                    { type: 'magma_elemental', hp: 125, attack: 19 },
                    { type: 'lava_giant',      hp: 140, attack: 21 },
                    { type: 'volcano_dragon',  hp: 380, attack: 26 }
                ]
            ],
            requiredLevel: 4,
            isBoss: true,
            bossName: '🐲 火山龍',
            enemyElement: 'fire'
        },

        // ── 世界 4：黑暗城堡（stage 16-20）── 暗系
        {
            id: 'stage_16',
            name: '城堡外牆',
            world: 'castle',
            story: '黑暗城堡的外牆高聳入雲，烏鴉群遮蔽了天空。\n吸血蝙蝠成群結隊俯衝而來——\n牠們的超聲波讓你暈眩，但單字是你的護盾！',
            enemies: [
                { type: 'bat', hp: 100, attack: 16 }
            ],
            waves: 1,
            requiredLevel: 4,
            enemyElement: 'dark'
        },
        {
            id: 'stage_17',
            name: '黑暗走廊',
            world: 'castle',
            story: '走廊裡幾乎沒有光線，只有蝙蝠的翅膀聲和幽靈的哀嚎。\n幽靈從牆壁穿透而出，無形之身難以攻擊——\n但魔法字句能傷害一切！',
            enemies: [
                { type: 'bat',      hp: 100, attack: 16 },
                { type: 'ghost',    hp: 105, attack: 17 }
            ],
            waves: 2,
            requiredLevel: 4,
            enemyElement: 'dark'
        },
        {
            id: 'stage_18',
            name: '魔王前廳',
            world: 'castle',
            story: '魔王的寶座近在眼前，但前廳聚集了最精銳的守衛。\n骷髏戰士手持銳利的骨劍，與蝙蝠和幽靈列陣迎敵——\n這是最後的門檻！',
            enemies: [
                { type: 'bat',      hp: 100, attack: 16 },
                { type: 'ghost',    hp: 105, attack: 17 },
                { type: 'skeleton', hp: 115, attack: 18 }
            ],
            waves: 3,
            requiredLevel: 4,
            enemyElement: 'dark'
        },
        {
            id: 'stage_19',
            name: '死靈法師',
            world: 'castle',
            story: '暗影狼在黑暗中低吼，死靈法師在高台上操縱亡靈大軍。\n四種黑暗生物接連湧出——\n這場戰鬥將決定你能否闖入魔王的寢宮！',
            enemies: [
                { type: 'bat',          hp: 100, attack: 16 },
                { type: 'ghost',        hp: 105, attack: 17 },
                { type: 'skeleton',     hp: 115, attack: 18 },
                { type: 'shadow_wolf',  hp: 125, attack: 20 }
            ],
            waves: 4,
            requiredLevel: 5,
            enemyElement: 'dark'
        },
        {
            id: 'stage_20',
            name: '死亡騎士',
            world: 'castle',
            story: '城堡最深處，死亡騎士手握詛咒之劍，緩緩站起。\n三波暗影部隊先行消耗你的力量，\n最後——那把劍，將指向你的心臟。',
            waveConfigs: [
                [
                    { type: 'bat',      hp: 115, attack: 18 },
                    { type: 'skeleton', hp: 130, attack: 20 }
                ],
                [
                    { type: 'skeleton',    hp: 135, attack: 21 },
                    { type: 'shadow_wolf', hp: 145, attack: 23 }
                ],
                [
                    { type: 'skeleton',     hp: 130, attack: 20 },
                    { type: 'shadow_wolf',  hp: 140, attack: 22 },
                    { type: 'death_knight', hp: 430, attack: 29 }
                ]
            ],
            requiredLevel: 5,
            isBoss: true,
            bossName: '⚔️ 死亡騎士',
            specialReward: '新角色解鎖',
            enemyElement: 'dark'
        },

        // ── 世界 5：天空神殿（stage 21-25）── 光系
        {
            id: 'stage_21',
            name: '雲端入口',
            world: 'heaven',
            story: '穿越黑暗城堡後，天空裂開了一道光。\n天空神殿的入口就在雲端之上——\n但雷霆天使奉命阻止一切入侵者。',
            enemies: [
                { type: 'thunder_angel', hp: 130, attack: 22 }
            ],
            waves: 1,
            requiredLevel: 5,
            enemyElement: 'light'
        },
        {
            id: 'stage_22',
            name: '光之迴廊',
            world: 'heaven',
            story: '迴廊中光芒閃爍，每一步都像踩在星星上。\n天空衛士與雷霆天使聯手守護聖殿——\n你的單字之力，能穿透這道光之壁嗎？',
            enemies: [
                { type: 'thunder_angel', hp: 130, attack: 22 },
                { type: 'sky_guardian',  hp: 140, attack: 23 }
            ],
            waves: 2,
            requiredLevel: 5,
            enemyElement: 'light'
        },
        {
            id: 'stage_23',
            name: '星光廣場',
            world: 'heaven',
            story: '廣場中央的光輝鳳凰展開雙翅，羽毛散發灼熱聖光。\n三位光之守護者齊聚——\n這場戰鬥將燃燒你所有的智慧！',
            enemies: [
                { type: 'thunder_angel',  hp: 130, attack: 22 },
                { type: 'sky_guardian',   hp: 140, attack: 23 },
                { type: 'light_phoenix',  hp: 150, attack: 24 }
            ],
            waves: 3,
            requiredLevel: 5,
            enemyElement: 'light'
        },
        {
            id: 'stage_24',
            name: '神殿深處',
            world: 'heaven',
            story: '神殿最深處，天界龍神盤旋在穹頂之上。\n四方光之軍團傾巢而出——\n最終決戰之前的最後考驗！',
            enemies: [
                { type: 'thunder_angel',    hp: 130, attack: 22 },
                { type: 'sky_guardian',     hp: 140, attack: 23 },
                { type: 'light_phoenix',    hp: 150, attack: 24 },
                { type: 'celestial_dragon', hp: 160, attack: 25 }
            ],
            waves: 4,
            requiredLevel: 5,
            enemyElement: 'light'
        },
        {
            id: 'stage_25',
            name: '聖光神決戰',
            world: 'heaven',
            story: '聖光神降臨。祂的光芒照亮一切，也審判一切。\n三波最強神殿衛士之後，聖光神親自出手——\n這是英文魔法師的最終之戰。一切的修練，都為了這一刻！',
            waveConfigs: [
                [
                    { type: 'thunder_angel', hp: 150, attack: 24 },
                    { type: 'light_phoenix', hp: 170, attack: 26 }
                ],
                [
                    { type: 'light_phoenix',    hp: 175, attack: 26 },
                    { type: 'celestial_dragon', hp: 185, attack: 27 }
                ],
                [
                    { type: 'light_phoenix',    hp: 165, attack: 25 },
                    { type: 'celestial_dragon', hp: 175, attack: 26 },
                    { type: 'radiant_god',      hp: 500, attack: 31 }
                ]
            ],
            requiredLevel: 5,
            isBoss: true,
            bossName: '👼 聖光神',
            specialReward: '遊戲通關！',
            enemyElement: 'light'
        }
    ]
};

// 一般關卡的戰術波次：每個世界前兩關維持單一屬性與單怪教學；
// 第三、第四關加入 25–33% 異屬性敵人，並用較低個體 HP 控制總戰鬥長度。
const MIXED_ENCOUNTER_INTRUDERS = Object.freeze({
    stage_3: 'wolf',          stage_4: 'frost_witch',
    stage_8: 'fire_fox',      stage_9: 'lava_turtle',
    stage_13: 'ice_crystal',  stage_14: 'ice_golem',
    stage_18: 'sky_guardian', stage_19: 'thunder_angel',
    stage_23: 'shadow_wolf',  stage_24: 'skeleton'
});

function findEnemyTemplate(type) {
    for (const stage of LEVEL_DATA.stages) {
        const candidates = [...(stage.enemies || []), ...(stage.waveConfigs || []).flat()];
        const found = candidates.find(enemy => enemy.type === type);
        if (found) return found;
    }
    return null;
}

function scaleEncounterEnemy(template, hpRate, attackRate = 0.72) {
    return {
        ...template,
        hp: Math.max(20, Math.round(template.hp * hpRate)),
        attack: Math.max(4, Math.round(template.attack * attackRate))
    };
}

Object.entries(MIXED_ENCOUNTER_INTRUDERS).forEach(([stageId, intruderType]) => {
    const stage = LEVEL_DATA.stages.find(item => item.id === stageId);
    const intruder = findEnemyTemplate(intruderType);
    if (!stage || !intruder || !stage.enemies?.length) return;
    const native = stage.enemies;
    const isThirdMission = native.length === 3;

    stage.mixedElements = true;
    stage.intruderType = intruderType;
    stage.waveConfigs = isThirdMission
        ? [
            [scaleEncounterEnemy(native[0], 0.85, 0.90)],
            [scaleEncounterEnemy(native[1], 0.55), scaleEncounterEnemy(intruder, 0.40, 0.64)],
            [scaleEncounterEnemy(native[2], 0.50), scaleEncounterEnemy(native[0], 0.45, 0.66), scaleEncounterEnemy(intruder, 0.38, 0.62)]
        ]
        : [
            [scaleEncounterEnemy(native[0], 0.80, 0.88)],
            [scaleEncounterEnemy(native[1], 0.50), scaleEncounterEnemy(intruder, 0.38, 0.62)],
            [scaleEncounterEnemy(native[2], 0.48), scaleEncounterEnemy(native[0], 0.42, 0.66)],
            [scaleEncounterEnemy(native[3], 0.45), scaleEncounterEnemy(native[1], 0.38, 0.64), scaleEncounterEnemy(intruder, 0.36, 0.60)]
        ];
});

// ── 世界定義 ──
const WORLDS = [
    { id: 'forest', name: '🌳 魔法森林', color: 0x1a3a1a, btnColor: 0x2d5a2d, stageStart: 1,  stageEnd: 5,  enemyElement: 'wood',  weakness: 'fire',  stageRange: [1,  5]  },
    { id: 'ice',    name: '🏔 冰雪山脈', color: 0x1a2a4a, btnColor: 0x2d4a7a, stageStart: 6,  stageEnd: 10, enemyElement: 'water', weakness: 'wood',  stageRange: [6,  10] },
    { id: 'lava',   name: '🌋 熔岩洞窟', color: 0x3a1a0a, btnColor: 0x6a2a0a, stageStart: 11, stageEnd: 15, enemyElement: 'fire',  weakness: 'water', stageRange: [11, 15] },
    { id: 'castle', name: '🏰 黑暗城堡', color: 0x1a0a2a, btnColor: 0x3a1a5a, stageStart: 16, stageEnd: 20, enemyElement: 'dark',  weakness: 'light', stageRange: [16, 20] },
    { id: 'heaven', name: '☀️ 天空神殿', color: 0x2a2a0a, btnColor: 0x5a5a1a, stageStart: 21, stageEnd: 25, enemyElement: 'light', weakness: 'dark',  stageRange: [21, 25] }
];

// ============================================
// 世界地圖管理器
// ============================================
class WorldMap {
    constructor(scene) {
        this.scene = scene;
        this.difficulty = this.getCurrentDifficulty();
        this.progressByDifficulty = {};
        this.unlockedStages = ['stage_1'];
        this.stageStars = {};

        this.loadProgress();
    }

    getCurrentDifficulty() {
        const fromWindow = Number(window.selectedDifficulty);
        const fromStorage = Number(localStorage.getItem('match3Difficulty'));
        return [1, 2, 3].includes(fromWindow) ? fromWindow : ([1, 2, 3].includes(fromStorage) ? fromStorage : 1);
    }

    createEmptyProgress() {
        return { unlocked: ['stage_1'], stars: {} };
    }

    sanitizeProgress(progress) {
        const validIds = new Set(LEVEL_DATA.stages.map(stage => stage.id));
        const unlocked = Array.isArray(progress?.unlocked)
            ? [...new Set(progress.unlocked.filter(id => validIds.has(id)))]
            : [];
        if (!unlocked.includes('stage_1')) unlocked.unshift('stage_1');
        const stars = {};
        if (progress?.stars && typeof progress.stars === 'object' && !Array.isArray(progress.stars)) {
            Object.entries(progress.stars).forEach(([stageId, value]) => {
                if (!validIds.has(stageId)) return;
                const score = Math.max(0, Math.min(3, Math.floor(Number(value) || 0)));
                if (score > 0) stars[stageId] = score;
            });
        }
        return { unlocked, stars };
    }

    applyCurrentProgress() {
        const current = this.sanitizeProgress(this.progressByDifficulty[String(this.difficulty)]);
        this.progressByDifficulty[String(this.difficulty)] = current;
        this.unlockedStages = [...current.unlocked];
        this.stageStars = { ...current.stars };
    }

    loadProgress() {
        const saved = localStorage.getItem('stageProgress');
        if (saved) {
            try {
                const data = JSON.parse(saved);
                if (data?.byDifficulty && typeof data.byDifficulty === 'object') {
                    [1, 2, 3].forEach(level => {
                        this.progressByDifficulty[String(level)] = this.sanitizeProgress(data.byDifficulty[String(level)]);
                    });
                } else {
                    // 舊版只有一份共用進度：保留到玩家目前選取的難度，其餘難度重新開始。
                    [1, 2, 3].forEach(level => {
                        this.progressByDifficulty[String(level)] = this.createEmptyProgress();
                    });
                    this.progressByDifficulty[String(this.difficulty)] = this.sanitizeProgress(data);
                    this.applyCurrentProgress();
                    this.saveProgress();
                    return;
                }
            } catch (e) {
                localStorage.removeItem('stageProgress');
            }
        }
        [1, 2, 3].forEach(level => {
            const key = String(level);
            if (!this.progressByDifficulty[key]) this.progressByDifficulty[key] = this.createEmptyProgress();
        });
        this.applyCurrentProgress();
    }

    saveProgress() {
        this.progressByDifficulty[String(this.difficulty)] = this.sanitizeProgress({
            unlocked: this.unlockedStages,
            stars: this.stageStars
        });
        const data = {
            version: 2,
            byDifficulty: this.progressByDifficulty
        };
        localStorage.setItem('stageProgress', JSON.stringify(data));
    }

    unlockStage(stageId) {
        if (!this.unlockedStages.includes(stageId)) {
            this.unlockedStages.push(stageId);
            this.saveProgress();
            console.log(`[WorldMap] 解鎖關卡：${stageId}`);
        }
    }

    isUnlocked(stageId) {
        return this.unlockedStages.includes(stageId);
    }

    completeStage(stageId, stars) {
        if (!this.stageStars[stageId] || this.stageStars[stageId] < stars) {
            this.stageStars[stageId] = stars;
        }
        this.unlockNextStage(stageId);
        this.saveProgress();
        console.log(`[WorldMap] 難度 ${this.difficulty} · 關卡 ${stageId} 完成，獲得 ${stars} 星`);
    }

    unlockNextStage(currentStageId) {
        const currentIndex = LEVEL_DATA.stages.findIndex(s => s.id === currentStageId);
        if (currentIndex >= 0 && currentIndex + 1 < LEVEL_DATA.stages.length) {
            const nextStage = LEVEL_DATA.stages[currentIndex + 1];
            this.unlockStage(nextStage.id);
        }
    }

    getStageData(stageId) {
        return LEVEL_DATA.stages.find(s => s.id === stageId);
    }

    getWorldStages(worldId) {
        return LEVEL_DATA.stages
            .filter(s => s.world === worldId)
            .map(stage => ({
                ...stage,
                unlocked: this.isUnlocked(stage.id),
                stars: this.stageStars[stage.id] || 0
            }));
    }

    getAllStages() {
        return LEVEL_DATA.stages.map(stage => ({
            ...stage,
            unlocked: this.isUnlocked(stage.id),
            stars: this.stageStars[stage.id] || 0
        }));
    }
}

// 匯出
window.LEVEL_DATA = LEVEL_DATA;
window.WORLDS = WORLDS;
window.WorldMap = WorldMap;
