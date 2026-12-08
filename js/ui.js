// ============================================
// 英文單字魔法師 - UI 系統
// ============================================

// HUD 建立使用本機安全字型；即使外部主題檔未完成，也能先進入戰鬥。
var FONT = window.FONT || "-apple-system, BlinkMacSystemFont, 'PingFang TC', 'Microsoft JhengHei', Arial, sans-serif";

// ============================================
// 音效系統（優先使用 .wav 檔，fallback Web Audio API）
// ============================================
const SFX = (() => {
    let _scene = null;
    const _lastPlayed = new Map();
    const WAV_KEYS = Object.freeze(['correct','wrong','gem_match','enemy_hit','victory','defeat','level_up']);

    // 共用 Phaser WebAudio Context（無場景時才建立備援 AudioContext），避免雙 Context 競爭
    let ctx = null;
    const getCtx = () => {
        const shared = _scene?.sound?.context;
        if (shared) {
            if (shared.state === 'suspended') shared.resume().catch(() => {});
            return shared;
        }
        if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        return ctx;
    };
    const primeWavSounds = scene => {
        if (!scene?.sound || !scene?.cache?.audio) return;
        WAV_KEYS.forEach(key => {
            const soundKey = 'sfx_' + key;
            if (scene.cache.audio.exists(soundKey) && !scene.sound.get(soundKey)) {
                scene.sound.add(soundKey);
            }
        });
    };
    const canPlay = (key, cooldown = 45) => {
        const now = performance.now();
        if (now - (_lastPlayed.get(key) || 0) < cooldown) return false;
        _lastPlayed.set(key, now);
        return true;
    };
    const isMuted = () => (typeof isMatch3Muted === 'function'
        ? isMatch3Muted()
        : localStorage.getItem('match3Muted') === 'true');
    function playTone(freq, type, duration, vol = 0.3, fadeOut = true, delaySec = 0) {
        if (isMuted()) return;
        try {
            const ac = getCtx();
            const startTime = ac.currentTime + Math.max(0, delaySec);
            const osc = ac.createOscillator();
            const gain = ac.createGain();
            osc.connect(gain);
            gain.connect(ac.destination);
            osc.type = type;
            osc.frequency.setValueAtTime(freq, startTime);
            gain.gain.setValueAtTime(vol, startTime);
            if (fadeOut) gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
            osc.start(startTime);
            osc.stop(startTime + duration);
        } catch(e) {}
    }

    // 播放 .wav（允許短音效重疊播放，不互相打斷）；若不存在則跑 fallback
    function playWav(key, fallbackFn, volume = 0.5, config = {}) {
        if (isMuted()) return;
        if (!canPlay(key, config.cooldown ?? 40)) return;
        const soundKey = 'sfx_' + key;
        if (_scene?.cache?.audio?.exists(soundKey) && _scene?.sound?.play) {
            _scene.sound.play(soundKey, { volume, rate: config.rate || 1, detune: config.detune || 0 });
        } else {
            fallbackFn();
        }
    }

    function playNotes(notes, type = 'sine', duration = 0.16, volume = 0.2, spacing = 65, fadeOut = true) {
        notes.forEach((frequency, index) => {
            playTone(frequency, type, duration, volume, fadeOut, (index * spacing) / 1000);
        });
    }

    return {
        // 綁定場景時預先建立所有短音效，避免第一次命中才建立播放器而慢半拍。
        init(scene) {
            _scene = scene;
            primeWavSounds(scene);
        },

        // 必須在真實觸控事件內呼叫；同時喚醒 Phaser 與 fallback 的兩個音訊環境。
        unlock(scene = _scene) {
            try {
                const ac = getCtx();
                if (ac.state === 'suspended') ac.resume().catch(() => {});
                const silent = ac.createOscillator();
                const gain = ac.createGain();
                gain.gain.setValueAtTime(0.00001, ac.currentTime);
                silent.connect(gain); gain.connect(ac.destination);
                silent.start(ac.currentTime); silent.stop(ac.currentTime + 0.01);
            } catch (_error) {}
            try {
                scene?.sound?.unlock?.();
                const phaserContext = scene?.sound?.context;
                if (phaserContext?.state === 'suspended') phaserContext.resume().catch(() => {});
            } catch (_error) {}
        },

        gemMatch(count = 3) {
            playWav('gem_match', () => {
                playNotes([523, 659, 784, 1047].slice(0, Math.min(count, 4)), 'sine', 0.15, 0.2, 60);
            }, 0.4);
        },
        chain(chainNum = 1) {
            if (!canPlay('chain', 90)) return;
            // 半音階上行但限制最高音，避免高連鎖變得尖銳刺耳。
            const base = Math.min(1047, 440 * Math.pow(2, Math.min(chainNum - 1, 5) / 12));
            playNotes([base, base * 1.25, Math.min(1568, base * 1.5)], 'triangle', 0.18, 0.20, 65);
        },
        correct() {
            playWav('correct', () => {
                playNotes([523, 659, 784, 1047], 'sine', 0.25, 0.3, 80);
            }, 0.5);
        },
        wrong() {
            playWav('wrong', () => {
                playNotes([330, 277, 220], 'sawtooth', 0.2, 0.25, 100);
            }, 0.5);
        },
        enemyHit() {
            playWav('enemy_hit', () => this.impactNoise(2300, 0.12, 0.34), 0.46, { cooldown: 70 });
        },
        impactNoise(frequency = 2200, duration = 0.12, volume = 0.35, delaySec = 0) {
            if (isMuted()) return;
            try {
                const ac = getCtx();
                const t = ac.currentTime + Math.max(0, delaySec);
                const bufLen = Math.floor(ac.sampleRate * duration);
                const buf = ac.createBuffer(1, bufLen, ac.sampleRate);
                const d = buf.getChannelData(0);
                for (let i = 0; i < bufLen; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufLen, 2);
                const src = ac.createBufferSource(); src.buffer = buf;
                const flt = ac.createBiquadFilter(); flt.type = 'bandpass'; flt.frequency.value = frequency; flt.Q.value = 0.8;
                const g = ac.createGain(); g.gain.setValueAtTime(volume, t); g.gain.exponentialRampToValueAtTime(0.001, t + duration);
                src.connect(flt); flt.connect(g); g.connect(ac.destination);
                src.start(t);
            } catch(e) {}
        },
        playerHit() {
            playWav('enemy_hit', () => this.impactNoise(900, 0.16, 0.42), 0.42, { rate: 0.72, detune: -350, cooldown: 80 });
        },
        invalidSwap() {
            if (!canPlay('invalid_swap', 120)) return;
            playNotes([196, 165], 'triangle', 0.10, 0.12, 55);
        },
        specialCreate(type = 'lightning') {
            if (!canPlay('special_create', 100)) return;
            playNotes(type === 'bomb' ? [220, 330, 494] : [659, 988, 1319], 'sine', 0.13, 0.16, 45);
        },
        specialActivate(type = 'lightning', count = 1) {
            if (!canPlay('special_activate', 120)) return;
            const notes = type === 'bomb' ? [130, 98] : [784, 1175, 1568];
            playNotes(notes, type === 'bomb' ? 'sawtooth' : 'square', 0.18, Math.min(0.26, 0.16 + count * 0.005), 45);
        },
        spellCharge(type = 'fire') {
            if (!canPlay('spell_charge', 100)) return;
            const bases = { fire: 220, water: 330, grass: 262, dark: 165, light: 523 };
            const base = bases[type] || 220;
            playNotes([base, base * 1.5, base * 2], 'sine', 0.16, 0.13, 55);
        },
        skillActivate(type = 'wood') {
            if (!canPlay('skill_activate', 240)) return;
            const bases = { fire: 220, water: 330, wood: 262, grass: 262, dark: 165, light: 523 };
            const base = bases[type] || 262;
            playNotes([base, base * 1.5, base * 2, base * 2.5], 'triangle', 0.2, 0.16, 60);
            this.impactNoise(base * 3, 0.1, 0.18, 0.19);
        },
        wave(isBoss = false) {
            if (!canPlay('wave', 500)) return;
            playNotes(isBoss ? [110, 147, 196] : [262, 330, 392], isBoss ? 'sawtooth' : 'triangle', 0.24, 0.18, 110);
        },
        duckBgm(ducked) {
            const bgm = _scene?.sound?.get('bgm_battle');
            if (!bgm) return;
            _scene.tweens?.killTweensOf(bgm);
            _scene.tweens?.add({ targets: bgm, volume: ducked ? 0.035 : 0.13, duration: ducked ? 180 : 420, ease: 'Sine.easeOut' });
        },
        gemSelect() {
            playTone(880, 'sine', 0.08, 0.15);
        },
        victory() {
            playWav('victory', () => {
                playNotes([523, 659, 784, 1047, 784, 1047, 1047 * 1.5], 'sine', 0.3, 0.35, 100);
            }, 0.6);
        },
        defeat() {
            playWav('defeat', () => {
                playNotes([330, 294, 262, 220], 'triangle', 0.35, 0.4, 150);
            }, 0.5);
        },
        levelUp() {
            playWav('level_up', () => {
                playNotes([523, 659, 784, 1047, 1319], 'sine', 0.3, 0.3, 80);
            }, 0.5);
        }
    };
})();

// TTS 工具函數
// ── TTS 語音系統（參考 english-word-game 設計）──

let _cachedEnVoice = undefined;

function _findBestEnVoice(voices) {
    const en = voices.filter(v => v.lang.startsWith('en'));

    // 優先：名稱含 Natural / Enhanced / Premium 的高品質語音
    const enhanced = en.find(v =>
        /natural|enhanced|premium|online/i.test(v.name) &&
        (v.lang === 'en-US' || v.lang === 'en-GB')
    );
    if (enhanced) return enhanced;

    // 已知高品質語音優先清單
    const priority = [
        'Google US English',
        'Ava', 'Nora', 'Nicky', 'Aaron', 'Shelley',
        'Siri Voice 1', 'Siri Voice 2', 'Siri Voice 3',
        'Samantha', 'Alex', 'Karen', 'Daniel',
        'Microsoft Aria Online (Natural) - English (United States)',
        'Microsoft Jenny Online (Natural) - English (United States)',
        'Microsoft Zira Desktop - English (United States)',
        'Microsoft David Desktop - English (United States)',
    ];
    for (const name of priority) {
        const v = en.find(v => v.name === name);
        if (v) return v;
    }

    return en.find(v => v.lang === 'en-US') || en[0] || null;
}

function initVoices() {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.onvoiceschanged = () => {
        _cachedEnVoice = _findBestEnVoice(window.speechSynthesis.getVoices());
    };
    const v = window.speechSynthesis.getVoices();
    if (v.length) _cachedEnVoice = _findBestEnVoice(v);
}

function getBestEnVoice() {
    if (_cachedEnVoice !== undefined) return _cachedEnVoice;
    const voices = window.speechSynthesis.getVoices();
    return _findBestEnVoice(voices);
}

function speakWord(text, lang = 'en-US', rate = 0.88, onEnd = null) {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang   = lang;
    utter.rate   = rate;
    utter.pitch  = 1.0;
    utter.volume = 1.0;

    // 英文時使用最佳語音
    if (lang.startsWith('en')) {
        const v = getBestEnVoice();
        if (v) utter.voice = v;
    }

    let done = false;
    const finish = () => {
        if (!done) { done = true; if (onEnd) onEnd(); }
    };
    utter.onend   = finish;
    utter.onerror = finish;
    window.speechSynthesis.speak(utter);
    // 安全 fallback：避免 onend 不觸發
    setTimeout(finish, Math.max(2200, text.length * 280));
}

// 初始化語音清單
initVoices();

class GameUI {
    constructor(scene) {
        this.scene = scene;
        this.elements = {};
        
        this.createHUD();
    }

    // 建立 HUD（抬頭顯示）
    createHUD() {
        const W = this.scene.scale.width;
        const HUD_H = 168;
        const F = FONT;

        // HUD 採三欄式戰鬥指揮列，避免資訊彼此擠壓，也與學院檔案館風格一致。
        const hud = this.scene.add.graphics().setDepth(20);
        hud.fillStyle(0x020908, 0.94);
        hud.fillRect(0, 0, W, HUD_H);
        hud.fillStyle(0x0b2019, 0.98);
        hud.fillRoundedRect(22, 20, 252, 124, 20);
        hud.fillRoundedRect(292, 20, W - 754, 124, 20);
        hud.fillRoundedRect(W - 444, 20, 422, 124, 20);
        hud.lineStyle(2, 0x6d9b7e, 0.52);
        hud.strokeRoundedRect(22, 20, 252, 124, 20);
        hud.strokeRoundedRect(292, 20, W - 754, 124, 20);
        hud.strokeRoundedRect(W - 444, 20, 422, 124, 20);
        hud.fillStyle(0xd8c36e, 0.78);
        hud.fillRect(0, HUD_H - 5, W, 5);

        const leftCenterX = 22 + 252 / 2;
        const midW = W - 754;
        const midCenterX = 292 + midW / 2;
        const eyebrowY = 48;
        const valueY = 104;

        this.scene.add.text(leftCenterX, eyebrowY, 'BATTLE', {
            fontSize: TYPE_SCALE.micro, fontFamily: LATIN_DISPLAY_FONT, color: '#a8bdb2', letterSpacing: 4
        }).setOrigin(0.5, 0.5).setDepth(21);
        this.scene.add.text(midCenterX, eyebrowY, 'MISSION', {
            fontSize: TYPE_SCALE.micro, fontFamily: LATIN_DISPLAY_FONT, color: '#a8bdb2', letterSpacing: 4
        }).setOrigin(0.5, 0.5).setDepth(21);

        // 左：波次（置中於左欄框內）
        this.elements.waveText = this.scene.add.text(leftCenterX, valueY, '波次 1 / 1', {
            fontSize: TYPE_SCALE.body, fontFamily: F, fontStyle: 'bold', color: '#f0f5f2'
        }).setOrigin(0.5, 0.5).setDepth(21);

        // 中：置中於中欄框內（修正原本誤用 W/2 導致偏右的問題）
        const stage = this.scene.stageData;
        const stageNumber = Number(String(stage?.id || 'stage_1').replace(/\D/g, '')) || 1;
        const stageLabel = `${String(stageNumber).padStart(2, '0')}  ·  ${stage?.name || '冒險'}`;
        this.elements.stageText = this.scene.add.text(midCenterX, valueY, stageLabel, {
            fontSize: TYPE_SCALE.body, fontFamily: F, fontStyle: 'bold', color: '#f5da7b'
        }).setOrigin(0.5, 0.5).setDepth(21);
        if (this.elements.stageText.width > midW - 44) {
            this.elements.stageText.setScale((midW - 44) / this.elements.stageText.width);
        }

        // 右：金幣顯示（依數字寬度動態推開「金幣」，避免 4 位數以上重疊）
        const gold = this.scene.charManager ? this.scene.charManager.getGold() : 0;
        this.scene.add.text(W - 418, eyebrowY, 'REWARD', {
            fontSize: TYPE_SCALE.micro, fontFamily: LATIN_DISPLAY_FONT, color: '#a8bdb2', letterSpacing: 4
        }).setOrigin(0, 0.5).setDepth(21);
        this.elements.goldText = this.scene.add.text(W - 418, valueY, `${gold}`, {
            fontSize: TYPE_SCALE.body, fontFamily: F, fontStyle: 'bold', color: '#f5da7b'
        }).setOrigin(0, 0.5).setDepth(21);
        this.elements.goldUnitText = this.scene.add.text(W - 330, valueY, '金幣', {
            fontSize: TYPE_SCALE.micro, fontFamily: F, color: '#c1d0c8'
        }).setOrigin(0, 0.5).setDepth(21);
        this._layoutGoldDisplay();

        // 右：⏸ 暫停 + 🔊 靜音
        const muteBtn = this.scene.add.text(W - 62, 84,
            localStorage.getItem('match3Muted') === 'true' ? '🔇' : '🔊', {
            fontSize: '38px', backgroundColor: '#173229', padding: { x: 15, y: 13 }
        }).setOrigin(0.5, 0.5).setDepth(21).setInteractive({ useHandCursor: true });
        muteBtn.on('pointerdown', () => {
            const muted = this.scene.sound.mute = !this.scene.sound.mute;
            localStorage.setItem('match3Muted', String(muted));
            muteBtn.setText(muted ? '🔇' : '🔊');
        });
        this.elements.muteBtn = muteBtn;

        const pauseBtn = this.scene.add.text(W - 156, 84, '⏸', {
            fontSize: '38px', backgroundColor: '#173229', padding: { x: 15, y: 13 }
        }).setOrigin(0.5, 0.5).setDepth(21).setInteractive({ useHandCursor: true });

        // 暫停畫面：用高 depth overlay 擋住棋盤，不動 scene.input
        this._isPaused = false;
        pauseBtn.on('pointerdown', () => {
            if (this._isPaused) return;
            this._isPaused = true;
            this._showPauseScreen();
        });

        // 隱藏舊血條相關元素（向下相容，避免其他程式呼叫時報錯）
        this.elements.hpText = null;
        this.elements.enemyHpText = null;
        this.elements.hpBarBg = null;
        this.elements.hpBarFill = null;
        this.elements.enemyHpBarBg = null;
        this.elements.enemyHpBarFill = null;
        this.elements.hpVal = null;
        this.elements.enemyHpVal = null;
        this.elements.partyRows = [];
        this._partyHudCreated = false;

        // === 題目卡片（初始隱藏）===
        this.createQuestionCard();
    }

    // 建立/更新多角色 HUD（左側面板，顯示於 HUD 下方 y=140~）
    updatePartyHUD(party, charManager) {
        // 血條已改在卡片底部顯示，此方法禁用
        
        // 清除舊的角色列
        if (this.elements.partyRows) {
            this.elements.partyRows.forEach(row => {
                Object.values(row).forEach(el => { if (el && el.destroy) el.destroy(); });
            });
        }
        this.elements.partyRows = [];

        return;
    }

    // 更新怪物屬性 HUD 顯示（右上角怪物名稱旁）
    updateEnemyElement(enemyName, enemyElement, weakness) {
        if (!this.elements.enemyHpText) return;
        const ELEMENT_NAMES = {
            fire: '🔥火', water: '💧水', wood: '🌿木', light: '💡光', dark: '🌑暗'
        };
        const elemStr = enemyElement ? `[${ELEMENT_NAMES[enemyElement] || enemyElement}]` : '';
        const weakStr = weakness ? `弱點:${ELEMENT_NAMES[weakness] || weakness}` : '';
        const nameStr = enemyName || '👹 敵人';
        
        if (elemStr || weakStr) {
            this.elements.enemyHpText.setText(`${nameStr} ${elemStr}\n${weakStr}`);
            this.elements.enemyHpText.setStyle({ fontSize: '40px', fontStyle: 'bold' });
        } else {
            this.elements.enemyHpText.setText(nameStr);
            this.elements.enemyHpText.setStyle({ fontSize: '42px', fontStyle: 'bold' });
        }
    }

    // 建立題目卡片（HTML overlay 版本，解決 Canvas 文字模糊）
    createQuestionCard() {
        // 抓取 HTML overlay 元素
        this.overlay = document.getElementById('question-overlay');
        this.qPrompt = document.getElementById('q-prompt');
        this.qText = document.getElementById('q-text');
        this.qReplay = document.getElementById('q-replay');
        this.qButtons = document.getElementById('q-buttons');
        this.qFeedback = document.getElementById('q-feedback');
        this.qFeedbackCard = document.getElementById('q-feedback-card');
        this.qFeedbackIcon = document.getElementById('q-feedback-icon');
        this.qFeedbackWord = document.getElementById('q-feedback-word');
        this.qFeedbackMeaning = document.getElementById('q-feedback-meaning');
        this.qContinue = document.getElementById('q-continue');
        
        // 鎖定旗標
        this.isShowingQuestion = false;
        this._answerLocked = false;
    }

    // 顯示題目（HTML overlay 版本）
    showQuestion(question, onAnswer) {
        if (this.isShowingQuestion) return;
        this.isShowingQuestion = true;
        this._answerLocked = false;
        
        // 儲存當前題目（供反饋使用）
        this._currentQuestion = question;
        
        // 鎖棋盤：關掉 Phaser scene input，HTML overlay 仍可點擊
        this.scene.input.enabled = false;
        if (this.scene.board) {
            this.scene.board.selectedGem = null;
        }
        
        // 設定題目文字
        this.qPrompt.textContent = question.promptText;
        this.qText.textContent = question.questionText;
        this.qFeedback.textContent = '';
        this.qFeedback.style.color = 'transparent';
        this.overlay.dataset.questionType = question.type;
        
        // 重置反饋卡片
        this.qFeedbackCard.style.display = 'none';
        this.qReplay.style.display = question.showReplay ? 'inline-block' : 'none';
        
        // 「再聽一次」按鈕事件
        this.qReplay.onclick = () => {
            speakWord(question.englishWord);
        };
        
        // 建立選項按鈕
        this.qButtons.innerHTML = '';
        question.options.forEach((opt, i) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.setAttribute('aria-label', `選項 ${i + 1}：${opt}`);
            btn.textContent = opt;
            btn.style.cssText = `
                background: #10251f;
                border: 2px solid #5c7469;
                border-radius: 16px;
                color: ${UI_THEME.text};
                font-size: 32px;
                font-family: ${FONT};
                font-weight: 750;
                padding: 18px 10px;
                cursor: pointer;
                transition: background 0.15s;
                -webkit-tap-highlight-color: transparent;
            `;
            btn.addEventListener('touchstart', () => { btn.style.background = '#21483b'; }, { passive: true });
            btn.addEventListener('touchend', () => { btn.style.background = '#10251f'; }, { passive: true });
            btn.addEventListener('mouseenter', () => { btn.style.background = '#21483b'; });
            btn.addEventListener('mouseleave', () => { btn.style.background = '#10251f'; });
            btn.addEventListener('click', () => {
                if (!this.isShowingQuestion || this._answerLocked) return;
                this._answerLocked = true;
                
                const answer = opt;
                const result = onAnswer(answer);
                
                // 顯示答題反饋（帶 question 資料）
                this.showAnswerFeedback(btn, result, question);
            });
            this.qButtons.appendChild(btn);
        });

        // 桌面鍵盤可直接用 1–4 作答；每次出題先清除舊監聽，避免重複觸發。
        if (this._questionKeyHandler) document.removeEventListener('keydown', this._questionKeyHandler);
        this._questionKeyHandler = event => {
            const index = Number(event.key) - 1;
            if (!this.isShowingQuestion || this._answerLocked || index < 0 || index > 3) return;
            const button = this.qButtons.children[index];
            if (button) button.click();
        };
        document.addEventListener('keydown', this._questionKeyHandler);
        
        // 題目出現時柔和降低 BGM，不再突然靜音破壞節奏。
        SFX.duckBgm(true);

        // 顯示 overlay
        this.overlay.style.display = 'block';

        // 看中文選英文時不先播放英文，避免直接用語音揭露答案。
        if (question.type === 'en_to_zh' || question.speakOnShow) speakWord(question.englishWord);
    }

    // 顯示答題反饋（HTML 版本 + TTS）
    showAnswerFeedback(btn, result, question) {
        // 鎖定防止重複點擊
        this._answerLocked = true;
        
        // 隱藏題目文字、選項按鈕和再聽一次按鈕
        this.qPrompt.style.display = 'none';
        this.qText.style.display = 'none';
        this.qButtons.style.display = 'none';
        this.qReplay.style.display = 'none';
        this.qFeedback.textContent = '';
        
        // 顯示反饋卡片
        this.qFeedbackCard.style.display = 'block';
        
        // 短暫保留學習回饋後即可繼續；語音仍會自然播放，但不再卡住戰鬥節奏。
        this.qContinue.style.display = 'none';
        const feedbackToken = Symbol('feedback');
        this._feedbackToken = feedbackToken;

        // 按鈕啟用的共用邏輯
        const enableContinue = (bgColor, borderColor, textColor) => {
            if (this._feedbackToken !== feedbackToken) return;
            this.qContinue.style.display = 'inline-block';
            this.qContinue.style.background = bgColor;
            this.qContinue.style.borderColor = borderColor;
            this.qContinue.style.color = textColor;
            this.qContinue.textContent = '繼續遊戲 →';
            this.qContinue.onclick = () => {
                window.speechSynthesis.cancel();
                this.hideQuestion();
            };
        };

        if (result.correct) {
            // 答對
            SFX.correct();
            this.qFeedbackIcon.textContent = '✅ 答對了！';
            this.qFeedbackIcon.style.color = UI_THEME.success;
            this._animateFeedbackWord(question.englishWord);
            this.qFeedbackMeaning.textContent = question.chineseWord;

            setTimeout(() => enableContinue('#24543f', UI_THEME.success, UI_THEME.text), 550);

            // 唸英文 → 0.5s → 唸中文 → 完成後才開放按鈕
            speakWord(question.englishWord, 'en-US', 0.88, () => {
                setTimeout(() => {
                    if (this._feedbackToken !== feedbackToken) return;
                    speakWord(question.chineseWord, 'zh-TW', 0.9, () => {
                        enableContinue('#24543f', UI_THEME.success, UI_THEME.success);
                    });
                }, 500);
            });
        } else {
            // 答錯
            SFX.wrong();
            this.qFeedbackIcon.textContent = '❌ 答錯了！正確答案是：';
            this.qFeedbackIcon.style.color = UI_THEME.danger;
            this._animateFeedbackWord(question.englishWord);
            this.qFeedbackMeaning.textContent = question.chineseWord;

            setTimeout(() => enableContinue('#5a2f2a', UI_THEME.danger, UI_THEME.text), 750);

            // 唸英文 → 1s → 再唸英文 → 1s → 唸中文 → 完成後才開放按鈕
            speakWord(question.englishWord, 'en-US', 0.88, () => {
                setTimeout(() => {
                    if (this._feedbackToken !== feedbackToken) return;
                    speakWord(question.englishWord, 'en-US', 0.88, () => {
                        setTimeout(() => {
                            if (this._feedbackToken !== feedbackToken) return;
                            speakWord(question.chineseWord, 'zh-TW', 0.9, () => {
                                enableContinue('#5a2f2a', UI_THEME.danger, UI_THEME.danger);
                            });
                        }, 1000);
                    });
                }, 1000);
            });
        }
    }

    _animateFeedbackWord(word) {
        this.qFeedbackWord.textContent = '';
        [...word].forEach((letter, index) => {
            const span = document.createElement('span');
            span.className = 'word-letter';
            span.textContent = letter;
            span.style.setProperty('--letter-delay', `${index * 110}ms`);
            this.qFeedbackWord.appendChild(span);
        });
    }

    // 隱藏題目（HTML 版本）
    hideQuestion() {
        this._feedbackToken = null;
        this.isShowingQuestion = false;
        this._answerLocked = false;
        if (this._questionKeyHandler) {
            document.removeEventListener('keydown', this._questionKeyHandler);
            this._questionKeyHandler = null;
        }
        this.overlay.style.display = 'none';
        this.qPrompt.style.display = '';
        this.qText.style.display = '';
        this.qButtons.innerHTML = '';
        this.qButtons.style.display = 'grid';
        this.qFeedback.textContent = '';
        this.qFeedbackCard.style.display = 'none';
        this.qContinue.textContent = '繼續遊戲 →';

        // 停止語音
        if (window.speechSynthesis) {
            window.speechSynthesis.cancel();
        }

        // ※ BGM 不在這裡恢復，等戰鬥動畫結束後才恢復

        if (this.scene._pendingBattleAction) {
            const action = this.scene._pendingBattleAction;
            this.scene._pendingBattleAction = null;

            // 棋盤半透明遮罩（擋住操作，顯示攻擊動畫）
            const cx = this.scene.scale.width / 2;
            // 讀取實際棋盤尺寸，遮罩永遠和版面同步。
            const br = this.scene._boardRect;
            const boardTotalW = br ? br.w : 8 * 165;
            const boardTotalH = br ? br.h : 7 * 165;
            const boardTopY = br ? br.y : 625;
            const boardCenterY = boardTopY + boardTotalH / 2;  // 棋盤中心 y

            const boardMask = this.scene.add.rectangle(
                cx, boardCenterY, boardTotalW + 20, boardTotalH + 20,
                0x000000, 0.1
            ).setDepth(100).setInteractive();

            // 儲存棋盤中心供 showBattleMessage 使用
            this._boardCenterY = boardCenterY;
            this._useBoardCenter = true;

            // 延遲執行攻擊動畫
            this.scene.time.delayedCall(200, () => {
                action();
                const settleDelay = Math.max(1200, Number(this.scene._pendingBattleDuration) || 2000);
                this.scene._pendingBattleDuration = null;

                // 動畫結束後：移除遮罩 → 恢復 BGM → 解鎖棋盤
                this.scene.time.delayedCall(settleDelay, () => {
                    this._useBoardCenter = false;
                    boardMask.destroy();

                    this.scene.time.delayedCall(350, () => {
                        this.scene.input.enabled = true;
                        this.scene.events.emit('turnEnded');
                    });

                    // 棋盤重新可操作時同步恢復 BGM，避免下一回合仍長時間維持低音量。
                    this.scene.time.delayedCall(500, () => {
                        const bgm = this.scene.sound.get('bgm_battle');
                        if (bgm && bgm.isPaused) bgm.resume();
                        SFX.duckBgm(false);
                    });
                });
            });
        } else {
            // 無待處理動畫，短暫靜默後恢復
            this.scene.time.delayedCall(300, () => {
                const bgm = this.scene.sound.get('bgm_battle');
                if (bgm && bgm.isPaused) bgm.resume();
                SFX.duckBgm(false);
                this.scene.input.enabled = true;
                this.scene.events.emit('turnEnded');
            });
        }
    }

    // 顯示連擊提示文字（streak >= 2 時呼叫）
    showComboText(streak) {
        const cx = this.scene.scale.width / 2;
        const cy = this.scene._boardRect
            ? this.scene._boardRect.y + this.scene._boardRect.h / 2
            : 1202;
        
        let text, color, fontSize;
        if (streak >= 3) {
            text = `⚡ ${streak}連擊！COMBO！`;
            color = '#ffd700';
            fontSize = '72px';
        } else {
            text = `🔥 ${streak}連擊！`;
            color = '#ff8800';
            fontSize = '60px';
        }
        
        const comboLabel = this.scene.add.text(cx, cy - 60, text, {
            fontSize: fontSize,
            fontFamily: FONT,
            color: color,
            stroke: '#000000',
            strokeThickness: 4
        }).setOrigin(0.5).setDepth(300).setAlpha(0);
        
        this.scene.tweens.add({
            targets: comboLabel,
            alpha: { from: 0, to: 1 },
            scale: { from: 0.5, to: 1.2 },
            duration: 300,
            ease: 'Back.easeOut',
            onComplete: () => {
                this.scene.tweens.add({
                    targets: comboLabel,
                    alpha: 0,
                    y: cy - 160,
                    duration: 1200,
                    delay: 300,
                    ease: 'Sine.easeIn',
                    onComplete: () => comboLabel.destroy()
                });
            }
        });
    }
    
    // 顯示連鎖提示文字（chainCount >= 2 時呼叫）
    _layoutGoldDisplay() {
        const gText = this.elements.goldText;
        const uText = this.elements.goldUnitText;
        if (!gText || !uText) return;
        gText.setScale(1);
        uText.setScale(1);
        const maxTotalW = 205;
        const gap = 10;
        const rawW = gText.width + gap + uText.width;
        if (rawW > maxTotalW) {
            const s = maxTotalW / rawW;
            gText.setScale(s);
            uText.setScale(s);
        }
        uText.setX(gText.x + gText.displayWidth + gap * gText.scaleX);
    }

    updateGoldDisplay() {
        if (this.elements.goldText && this.scene.charManager) {
            this.elements.goldText.setText(`${this.scene.charManager.getGold()}`);
            this._layoutGoldDisplay();
        }
    }

    showChainText(chainCount) {
        const cx = this.scene.scale.width / 2;
        const cy = this.scene._boardRect
            ? this.scene._boardRect.y + this.scene._boardRect.h / 2
            : 1202;
        
        let text, color, fontSize;
        if (chainCount >= 3) {
            text = `⚡ ${chainCount}連鎖！`;
            color = '#00ffff';
            fontSize = '68px';
        } else {
            text = `🔥 ${chainCount}連鎖`;
            color = '#44ddff';
            fontSize = '56px';
        }
        
        const chainLabel = this.scene.add.text(cx, cy + 40, text, {
            fontSize: fontSize,
            fontFamily: FONT,
            color: color,
            stroke: '#000000',
            strokeThickness: 4
        }).setOrigin(0.5).setDepth(300).setAlpha(0);
        
        this.scene.tweens.add({
            targets: chainLabel,
            alpha: { from: 0, to: 1 },
            scale: { from: 0.5, to: 1.2 },
            duration: 300,
            ease: 'Back.easeOut',
            onComplete: () => {
                this.scene.tweens.add({
                    targets: chainLabel,
                    alpha: 0,
                    y: cy - 60,
                    duration: 1200,
                    delay: 300,
                    ease: 'Sine.easeIn',
                    onComplete: () => chainLabel.destroy()
                });
            }
        });
    }

    // 從 BattleScene 呼叫以更新多角色 HUD
    refreshPartyHUD(party, charManager) {
        if (party && party.length > 1) {
            this.updatePartyHUD(party, charManager);
        }
    }

    // 更新波次顯示
    updateWave(current, total) {
        this.elements.waveText.setText(`波次 ${current} / ${total}`);
    }

    // 統一的戰鬥結果面板：以實際棋盤矩形的水平、垂直中心為定位基準。
    showAttackResult({ title, damage, damageLabel = '實際傷害', detail = '', color = '#f3df8a', icon = '✦' }) {
        const canvas = document.querySelector('#game-container canvas');
        if (!canvas) return;

        if (this._attackResultEl?.parentNode) this._attackResultEl.parentNode.removeChild(this._attackResultEl);

        const rect = canvas.getBoundingClientRect();
        const scaleX = rect.width / this.scene.scale.width;
        const scaleY = rect.height / this.scene.scale.height;
        const board = this.scene._boardRect || {
            x: 60, y: 625, w: this.scene.scale.width - 120, h: 7 * 165
        };

        const panel = document.createElement('div');
        panel.className = 'attack-result-panel';
        panel.setAttribute('role', 'status');
        panel.setAttribute('aria-live', 'polite');
        panel.style.setProperty('--attack-accent', color);
        panel.style.left = `${rect.left + (board.x + board.w / 2) * scaleX}px`;
        panel.style.top = `${rect.top + (board.y + board.h / 2) * scaleY}px`;
        panel.style.width = `${Math.min(board.w * scaleX * 0.78, 460)}px`;

        const heading = document.createElement('div');
        heading.className = 'attack-result-heading';
        heading.textContent = `${icon} ${title}`;
        panel.appendChild(heading);

        const damageLine = document.createElement('div');
        damageLine.className = 'attack-result-damage';
        const damageLabelEl = document.createElement('span');
        damageLabelEl.textContent = damageLabel;
        const damageValue = document.createElement('strong');
        damageValue.textContent = String(damage);
        damageLine.append(damageLabelEl, damageValue);
        panel.appendChild(damageLine);

        if (detail) {
            const detailLine = document.createElement('div');
            detailLine.className = 'attack-result-detail';
            detailLine.textContent = detail;
            panel.appendChild(detailLine);
        }

        document.body.appendChild(panel);
        this._attackResultEl = panel;
        requestAnimationFrame(() => panel.classList.add('is-visible'));

        setTimeout(() => {
            if (this._attackResultEl !== panel) return;
            panel.classList.add('is-leaving');
            setTimeout(() => {
                if (panel.parentNode) panel.parentNode.removeChild(panel);
                if (this._attackResultEl === panel) this._attackResultEl = null;
            }, 360);
        }, 1850);
    }

    // 敵方回合公告：沿用戰鬥結果面板的材質與定位，取代舊式描邊浮字。
    showTurnAlert({ eyebrow = 'ENEMY  TURN', title = '敵方回合', detail = '', color = '#ff746b' } = {}) {
        const canvas = document.querySelector('#game-container canvas');
        if (!canvas) return;

        if (this._attackResultEl?.parentNode) this._attackResultEl.parentNode.removeChild(this._attackResultEl);

        const rect = canvas.getBoundingClientRect();
        const scaleX = rect.width / this.scene.scale.width;
        const scaleY = rect.height / this.scene.scale.height;
        const board = this.scene._boardRect || {
            x: 60, y: 625, w: this.scene.scale.width - 120, h: 7 * 165
        };

        const panel = document.createElement('div');
        panel.className = 'attack-result-panel turn-alert-panel';
        panel.setAttribute('role', 'alert');
        panel.setAttribute('aria-live', 'assertive');
        panel.style.setProperty('--attack-accent', color);
        panel.style.left = `${rect.left + (board.x + board.w / 2) * scaleX}px`;
        panel.style.top = `${rect.top + (board.y + board.h / 2) * scaleY}px`;
        panel.style.width = `${Math.min(board.w * scaleX * 0.76, 440)}px`;

        const eyebrowEl = document.createElement('div');
        eyebrowEl.className = 'turn-alert-eyebrow';
        eyebrowEl.textContent = eyebrow;
        const titleEl = document.createElement('div');
        titleEl.className = 'turn-alert-title';
        titleEl.textContent = title;
        panel.append(eyebrowEl, titleEl);

        if (detail) {
            const detailEl = document.createElement('div');
            detailEl.className = 'attack-result-detail turn-alert-detail';
            detailEl.textContent = detail;
            panel.appendChild(detailEl);
        }

        document.body.appendChild(panel);
        this._attackResultEl = panel;
        requestAnimationFrame(() => panel.classList.add('is-visible'));

        setTimeout(() => {
            if (this._attackResultEl !== panel) return;
            panel.classList.add('is-leaving');
            setTimeout(() => {
                if (panel.parentNode) panel.parentNode.removeChild(panel);
                if (this._attackResultEl === panel) this._attackResultEl = null;
            }, 360);
        }, 1650);
    }

    // 顯示戰鬥訊息（自動避開中央攻擊/反擊面板，且使用膠囊樣式避免巨大字體重疊）
    showBattleMessage(text, color = '#ffffff') {
        const isBoardPhase = this._useBoardCenter;
        const canvas = document.querySelector('#game-container canvas');
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        const scaleY = rect.height / this.scene.scale.height;
        const board = this.scene._boardRect || {
            x: 60, y: 684, w: this.scene.scale.width - 120, h: 7 * 158
        };

        if (this._battleMsgEl?.parentNode) {
            this._battleMsgEl.parentNode.removeChild(this._battleMsgEl);
            this._battleMsgEl = null;
        }

        // 若中央已有攻擊/反擊面板，訊息改顯示在棋盤下方區域，完全不重疊
        const hasCenterPanel = Boolean(this._attackResultEl?.parentNode);
        const targetGameY = hasCenterPanel
            ? board.y + board.h * 0.78
            : (isBoardPhase ? (this._boardCenterY || (board.y + board.h * 0.5)) : board.y + 110);
        const topPx = rect.top + targetGameY * scaleY;

        const div = document.createElement('div');
        div.style.cssText = [
            'position:fixed',
            'left:50%',
            `top:${topPx}px`,
            'transform:translate(-50%, -50%)',
            'max-width:86vw',
            'padding:8px 20px',
            'border-radius:999px',
            'background:rgba(7, 23, 21, 0.92)',
            `border:1.5px solid ${color}`,
            'box-shadow:0 8px 24px rgba(0,0,0,0.45)',
            'text-align:center',
            'font-size:clamp(15px, 3vw, 20px)',
            `font-family:${FONT}`,
            'font-weight:700',
            `color:${color}`,
            'z-index:96',
            'pointer-events:none',
            'opacity:0',
            'white-space:pre-line',
            'line-height:1.35',
            'transition:opacity 0.2s ease, top 0.6s ease'
        ].join(';');
        div.textContent = text;
        document.body.appendChild(div);
        this._battleMsgEl = div;

        requestAnimationFrame(() => { div.style.opacity = '1'; });

        setTimeout(() => {
            if (this._battleMsgEl !== div) return;
            div.style.opacity = '0';
            div.style.top = `${topPx - 28}px`;
            setTimeout(() => {
                if (div.parentNode) div.parentNode.removeChild(div);
                if (this._battleMsgEl === div) this._battleMsgEl = null;
            }, 600);
        }, 2100);
    }

    // 消除完成後先把盤面能量聚集起來，答對後才真正飛向敵人。
    showSpellCharge(spellType, callback) {
        SFX.spellCharge(spellType);
        const cx = this.scene.scale.width / 2;
        const cy = this.scene._boardRect
            ? this.scene._boardRect.y + this.scene._boardRect.h / 2
            : 1202;
        if (window.ThreeVFX?.playSpellCharge(this.scene, spellType, cx, cy, callback)) {
            return;
        }
        const colors = { fire: 0xff5a32, water: 0x4aa8ff, grass: 0x5be27a, dark: 0xa66bff, light: 0xffef8a };
        const color = colors[spellType] || colors.fire;
        const count = getEffectsMode() === 'compact' ? 4 : 8;
        let finished = 0;
        for (let i = 0; i < count; i++) {
            const angle = Math.PI * 2 * i / count;
            const orb = this.scene.add.circle(
                cx + Math.cos(angle) * 150,
                cy + Math.sin(angle) * 95,
                8, color, 0.9
            ).setDepth(90);
            this.scene.tweens.add({
                targets: orb, x: cx, y: cy, scale: 0.25, alpha: 0,
                duration: 320, delay: i * 22, ease: 'Sine.easeIn',
                onComplete: () => {
                    orb.destroy();
                    finished++;
                    if (finished === count && callback) callback();
                }
            });
        }
    }

    // 顯示法術施放特效（優先使用 Three.js 3D 光球與魔法陣，安全降級為 2D 光球）
    showSpellEffect(spellType, targetX, targetY, callback) {
        const effects = {
            'fire':  { color: 0xff5533, glow: 0xffb84d, particles: 10, ease: 'Expo.easeIn' },
            'water': { color: 0x38a8ff, glow: 0xa6ecff, particles: 8,  ease: 'Sine.easeIn' },
            'grass': { color: 0x45e675, glow: 0xc2ff9e, particles: 8,  ease: 'Sine.easeInOut' },
            'wood':  { color: 0x45e675, glow: 0xc2ff9e, particles: 8,  ease: 'Sine.easeInOut' },
            'dark':  { color: 0x9b52ff, glow: 0xe3a8ff, particles: 10, ease: 'Back.easeIn' },
            'light': { color: 0xffe066, glow: 0xffffff, particles: 14, ease: 'Expo.easeIn' }
        };

        const effect = effects[spellType] || effects['fire'];
        const startX = this.scene.scale.width / 2;
        const startY = this.scene._boardRect
            ? this.scene._boardRect.y + this.scene._boardRect.h / 2
            : 1202;

        if (window.ThreeVFX?.playSpellCast(this.scene, spellType, startX, startY, targetX, targetY, () => {
            if (getEffectsMode() === 'full') this.scene?.cameras?.main?.shake?.(130, 0.004);
            if (callback) callback();
        })) {
            return;
        }

        // 安全降級（例如 iOS Safe Renderer）：改用 2D 光球取代 Emoji
        this.createSpellTrail(startX, startY, targetX, targetY, effect.color);
        const coreOrb = this.scene.add.circle(startX, startY, 24, effect.glow, 0.95).setDepth(90).setScale(0.2);
        const auraOrb = this.scene.add.circle(startX, startY, 42, effect.color, 0.42).setDepth(89).setScale(0.2);

        this.scene.tweens.add({
            targets: [coreOrb, auraOrb],
            scale: 1.1,
            duration: 180,
            ease: 'Back.easeOut',
            onComplete: () => {
                this.scene.tweens.add({
                    targets: [coreOrb, auraOrb],
                    x: targetX,
                    y: targetY,
                    scale: 1.4,
                    alpha: 0.15,
                    duration: 380,
                    ease: effect.ease,
                    onComplete: () => {
                        coreOrb.destroy();
                        auraOrb.destroy();
                        this.createExplosion(targetX, targetY, effect.color);
                        this.createSpellParticles(targetX, targetY, effect.color, effect.particles);
                        this.createSpellShockwave(targetX, targetY, effect.color);
                        if (callback) callback();
                    }
                });
            }
        });
    }

    createSpellTrail(startX, startY, targetX, targetY, color) {
        const count = getEffectsMode() === 'compact' ? 3 : 7;
        for (let i = 0; i < count; i++) {
            const mote = this.scene.add.circle(startX, startY, 5 + (i % 3), color, 0.75).setDepth(89);
            this.scene.tweens.add({
                targets: mote, x: targetX, y: targetY, alpha: 0, scale: 0.2,
                duration: 420, delay: i * 45, ease: 'Sine.easeIn',
                onComplete: () => mote.destroy()
            });
        }
    }

    // 法術 DOM 波紋（在怪物螢幕座標炸開）
    createSpellShockwave(gameX, gameY, phaserColor) {
        const canvas = document.querySelector('#game-container canvas');
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        const scaleX = rect.width  / this.scene.scale.width;
        const scaleY = rect.height / this.scene.scale.height;
        const scale  = Math.min(scaleX, scaleY);
        const drawW  = this.scene.scale.width  * scale;
        const drawH  = this.scene.scale.height * scale;
        const offsetX = rect.left + (rect.width  - drawW) / 2;
        const offsetY = rect.top  + (rect.height - drawH) / 2;
        const pxX = offsetX + gameX * scale;
        const pxY = offsetY + gameY * scale;

        // phaserColor 是 0xRRGGBB，轉成 css
        const r = (phaserColor >> 16) & 0xff;
        const g = (phaserColor >> 8) & 0xff;
        const b = phaserColor & 0xff;

        [60, 110, 160].forEach((sz, i) => {
            const ring = document.createElement('div');
            ring.className = 'shockwave';
            ring.setAttribute('style', [
                `left: ${pxX}px`, `top: ${pxY}px`,
                `width: ${sz}px`, `height: ${sz}px`,
                `border: 3px solid rgba(${r},${g},${b},0.7)`,
                `animation-delay: ${i * 80}ms`,
            ].join('; '));
            document.body.appendChild(ring);
            setTimeout(() => ring.parentNode && ring.parentNode.removeChild(ring), 700 + i * 80);
        });
    }

    // 法術粒子效果
    createSpellParticles(x, y, color, count) {
        for (let i = 0; i < count; i++) {
            const angle = (i / count) * Math.PI * 2;
            const dist = 30 + Math.random() * 20;
            const px = x + Math.cos(angle) * dist;
            const py = y + Math.sin(angle) * dist;
            
            const particle = this.scene.add.circle(px, py, 4 + Math.random() * 4, color, 0.8);
            
            this.scene.tweens.add({
                targets: particle,
                x: x + Math.cos(angle) * 80,
                y: y + Math.sin(angle) * 80,
                alpha: 0,
                scale: 0,
                duration: 400 + Math.random() * 200,
                delay: i * 30,
                onComplete: () => particle.destroy()
            });
        }
    }

    // 爆炸效果
    createExplosion(x, y, color) {
        for (let i = 0; i < 12; i++) {
            const angle = (i / 12) * Math.PI * 2;
            const particle = this.scene.add.circle(x, y, 6, color, 1);
            
            this.scene.tweens.add({
                targets: particle,
                x: x + Math.cos(angle) * 50,
                y: y + Math.sin(angle) * 50,
                alpha: 0,
                scale: 0.5,
                duration: 300,
                ease: 'Sine.easeOut',
                onComplete: () => particle.destroy()
            });
        }
        
        // 衝擊波
        const ring = this.scene.add.circle(x, y, 10, color, 0.5);
        ring.setStrokeStyle(3, color);
        
        this.scene.tweens.add({
            targets: ring,
            radius: 60,
            alpha: 0,
            duration: 400,
            onComplete: () => ring.destroy()
        });
    }

    // 顯示勝利畫面
    showVictoryScreen(callback) {
        SFX.victory();
        const cx = this.scene.scale.width / 2;
        const cy = this.scene.scale.height / 2;
        
        // 黑色背景
        const overlay = this.scene.add.rectangle(
            cx, cy, this.scene.scale.width, this.scene.scale.height,
            0x000000, 0.8
        ).setDepth(200).setAlpha(0);
        
        // 勝利文字
        const victoryText = this.scene.add.text(cx, cy - 100, '🎉 戰鬥勝利！', {
            fontSize: '96px',
            fontFamily: DISPLAY_FONT,
            color: UI_THEME.goldBright,
            stroke: '#000000',
            strokeThickness: 4
        }).setOrigin(0.5).setDepth(201).setAlpha(0);
        
        // 重新開始按鈕
        const restartBtn = this.scene.add.text(cx, cy + 100, '🔄 再玩一次', {
            fontSize: TYPE_SCALE.button,
            fontFamily: DISPLAY_FONT,
            color: UI_THEME.text,
            backgroundColor: '#18332b',
            padding: { x: 40, y: 20 }
        }).setOrigin(0.5).setDepth(201).setAlpha(0).setInteractive({ useHandCursor: true });
        
        // 動畫
        this.scene.tweens.add({
            targets: [overlay, victoryText, restartBtn],
            alpha: 1,
            duration: 500
        });
        
        restartBtn.on('pointerdown', () => {
            if (callback) callback();
        });
        
        restartBtn.on('pointerover', () => restartBtn.setStyle({ color: UI_THEME.goldBright }));
        restartBtn.on('pointerout', () => restartBtn.setStyle({ color: UI_THEME.text }));
    }

    // 顯示失敗畫面
    showGameOverScreen(callback) {
        SFX.defeat();
        // 銷毀棋盤，防止結算畫面下方還能操作寶石
        if (this.scene.board) {
            this.scene.board.destroy();
            this.scene.board = null;
        }
        // 重新啟用輸入，讓重試按鈕可以點擊
        this.scene.input.enabled = true;

        const cx = this.scene.scale.width / 2;
        const cy = this.scene.scale.height / 2;

        // 不透明遮罩，完全遮蓋並攔截所有點擊
        const overlay = this.scene.add.rectangle(
            cx, cy, this.scene.scale.width, this.scene.scale.height,
            0x0a0a1e, 1
        ).setInteractive().setDepth(200);
        
        const H = this.scene.scale.height;

        const gameOverText = this.scene.add.text(cx, H * 0.30, '💔 挑戰失敗', {
            fontSize: '96px',
            fontFamily: DISPLAY_FONT,
            color: UI_THEME.danger,
            stroke: '#000000',
            strokeThickness: 6
        }).setOrigin(0.5).setDepth(201);

        const retryBtn = this.scene.add.text(cx, H * 0.55, '🔄 再試一次', {
            fontSize: TYPE_SCALE.button,
            fontFamily: DISPLAY_FONT,
            color: UI_THEME.text,
            backgroundColor: '#18332b',
            padding: { x: 100, y: 40 }
        }).setOrigin(0.5).setDepth(201).setInteractive({ useHandCursor: true });

        const mapBtn = this.scene.add.text(cx, H * 0.70, '🗺️ 返回世界地圖', {
            fontSize: TYPE_SCALE.button,
            fontFamily: FONT,
            color: UI_THEME.textSoft,
            backgroundColor: '#10201c',
            padding: { x: 80, y: 32 }
        }).setOrigin(0.5).setDepth(201).setInteractive({ useHandCursor: true });

        retryBtn.on('pointerover', () => retryBtn.setStyle({ color: UI_THEME.goldBright }));
        retryBtn.on('pointerout',  () => retryBtn.setStyle({ color: UI_THEME.text }));
        mapBtn.on('pointerover', () => mapBtn.setStyle({ color: UI_THEME.goldBright }));
        mapBtn.on('pointerout',  () => mapBtn.setStyle({ color: UI_THEME.textSoft }));
        
        retryBtn.on('pointerdown', () => {
            document.body.classList.remove('match3-defeat');
            if (callback) callback();
        });

        mapBtn.on('pointerdown', () => {
            document.body.classList.remove('match3-defeat');
            this.scene.scene.start('WorldMapScene');
        });
    }

    // 摧毀所有 UI 元素
    destroy() {
        this._feedbackToken = null;
        this.isShowingQuestion = false;
        this._answerLocked = false;
        if (this._questionKeyHandler) {
            document.removeEventListener('keydown', this._questionKeyHandler);
            this._questionKeyHandler = null;
        }
        if (this._attackResultEl?.parentNode) {
            this._attackResultEl.parentNode.removeChild(this._attackResultEl);
        }
        this._attackResultEl = null;
        if (this._battleMsgEl?.parentNode) {
            this._battleMsgEl.parentNode.removeChild(this._battleMsgEl);
        }
        this._battleMsgEl = null;
        if (window.speechSynthesis) window.speechSynthesis.cancel();
        SFX.duckBgm(false);

        // 清除 Phaser HUD 元素
        Object.values(this.elements).forEach(el => {
            if (Array.isArray(el)) {
                el.forEach(item => {
                    if (item && item.destroy) item.destroy();
                });
            } else if (el && el.destroy) {
                el.destroy();
            }
        });
        // 隱藏 HTML overlay
        if (this.overlay) {
            this.overlay.style.display = 'none';
        }
    }

    // ── 暫停畫面 ──
    _showPauseScreen() {
        const scene = this.scene;
        const cx = scene.scale.width / 2;
        const cy = scene.scale.height / 2;
        const W  = scene.scale.width;
        const H  = scene.scale.height;
        const F  = FONT;
        const els = [];

        // 暫停遊戲邏輯，但不要凍結整個 Scene clock。iOS Safari 在
        // time.paused 後才建立 Canvas UI，偶爾只會留下遮罩而不完整繪製面板。
        scene.tweens.pauseAll();
        scene.pauseCountdown?.();
        scene.board?.disable?.();
        if (scene.board) scene.board.selectedGem = null;
        const bgm = scene.sound.get('bgm_battle');
        if (bgm && bgm.isPlaying) bgm.pause();

        // 全螢幕遮罩與典藏式面板，和新版主選單保持相同視覺語言。
        const overlay = scene.add.rectangle(cx, cy, W, H, 0x010807, 0.84)
            .setInteractive().setDepth(500);
        els.push(overlay);

        const panelTop = 250;
        const panelW = 1160;
        const panelH = 1710;
        const panel = scene.add.graphics().setDepth(501);
        panel.fillStyle(0x000000, 0.32);
        panel.fillRoundedRect(cx - panelW / 2 + 10, panelTop + 14, panelW, panelH, 42);
        panel.fillStyle(0x102b24, 0.99);
        panel.fillRoundedRect(cx - panelW / 2, panelTop, panelW, panelH, 42);
        panel.lineStyle(3, 0xcbbd7a, 0.78);
        panel.strokeRoundedRect(cx - panelW / 2, panelTop, panelW, panelH, 42);
        els.push(panel);

        els.push(scene.add.text(cx, panelTop + 90, 'PAUSED', {
            fontSize: TYPE_SCALE.label, fontFamily: LATIN_DISPLAY_FONT, color: UI_THEME.muted, letterSpacing: 7
        }).setOrigin(0.5).setDepth(502));
        els.push(scene.add.text(cx, panelTop + 190, '遊戲暫停', {
            fontSize: TYPE_SCALE.display, fontFamily: DISPLAY_FONT, fontStyle: 'bold', color: UI_THEME.text
        }).setOrigin(0.5).setDepth(502));

        const stage = scene.stageData;
        const stageNumber = Number(String(stage?.id || 'stage_1').replace(/\D/g, '')) || 1;
        els.push(scene.add.text(cx, panelTop + 295, `第 ${stageNumber} 關 · ${stage?.name || '冒險'}`, {
            fontSize: TYPE_SCALE.body, fontFamily: F, color: UI_THEME.textSoft
        }).setOrigin(0.5).setDepth(502));

        const drawButton = (graphics, x, y, w, h, primary = false, hover = false) => {
            graphics.clear();
            graphics.fillStyle(primary ? (hover ? 0x4b846d : 0x3b705c) : (hover ? 0x294c41 : 0x1c3931), 1);
            graphics.fillRoundedRect(x - w / 2, y - h / 2, w, h, 26);
            graphics.lineStyle(primary ? 3 : 2, primary ? 0xd8c984 : 0x667d73, hover ? 0.95 : 0.62);
            graphics.strokeRoundedRect(x - w / 2, y - h / 2, w, h, 26);
        };

        const makeButton = (y, title, action, primary = false) => {
            const w = 900;
            const h = primary ? 170 : 140;
            const graphics = scene.add.graphics().setDepth(502);
            drawButton(graphics, cx, y, w, h, primary, false);
            const text = scene.add.text(cx, y, title, {
                fontSize: primary ? TYPE_SCALE.title : TYPE_SCALE.button,
                fontFamily: primary ? DISPLAY_FONT : F,
                fontStyle: 'bold', color: primary ? UI_THEME.goldBright : UI_THEME.text
            }).setOrigin(0.5).setDepth(503);
            const zone = scene.add.zone(cx, y, w, h).setInteractive({ useHandCursor: true }).setDepth(504);
            zone.on('pointerover', () => drawButton(graphics, cx, y, w, h, primary, true));
            zone.on('pointerout', () => drawButton(graphics, cx, y, w, h, primary, false));
            zone.on('pointerdown', action);
            els.push(graphics, text, zone);
            return { graphics, text, zone };
        };

        const closePause = () => {
            this._isPaused = false;
            els.forEach(el => { if (el && el.destroy) el.destroy(); });
            scene.tweens.resumeAll();
            if (scene.gameState === 'playing') {
                scene.board?.enable?.();
                scene.resumeCountdown?.();
            }
        };

        const resume = () => {
            closePause();
            const bgm2 = scene.sound.get('bgm_battle');
            if (bgm2 && bgm2.isPaused) bgm2.resume();
        };
        makeButton(panelTop + 510, '繼續遊戲', resume, true);
        makeButton(panelTop + 720, '玩法與操作說明', () => {
            closePause();
            const bgm2 = scene.sound.get('bgm_battle');
            if (bgm2 && bgm2.isPaused) bgm2.resume();
            scene.showTutorial?.(true);
        });

        els.push(scene.add.text(cx - 450, panelTop + 895, '遊戲設定', {
            fontSize: TYPE_SCALE.body, fontFamily: F, fontStyle: 'bold', color: UI_THEME.gold, letterSpacing: 2
        }).setOrigin(0, 0.5).setDepth(502));

        const makeSettingRow = (y, label, valueGetter, onToggle) => {
            const w = 900, h = 142;
            const graphics = scene.add.graphics().setDepth(502);
            drawButton(graphics, cx, y, w, h, false, false);
            const labelText = scene.add.text(cx - 390, y, label, {
                fontSize: TYPE_SCALE.subheading, fontFamily: F, color: UI_THEME.textSoft
            }).setOrigin(0, 0.5).setDepth(503);
            const valueText = scene.add.text(cx + 390, y, valueGetter(), {
                fontSize: TYPE_SCALE.subheading, fontFamily: F, fontStyle: 'bold', color: UI_THEME.gold
            }).setOrigin(1, 0.5).setDepth(503);
            const zone = scene.add.zone(cx, y, w, h).setInteractive({ useHandCursor: true }).setDepth(504);
            zone.on('pointerover', () => drawButton(graphics, cx, y, w, h, false, true));
            zone.on('pointerout', () => drawButton(graphics, cx, y, w, h, false, false));
            zone.on('pointerdown', () => { onToggle(); valueText.setText(valueGetter()); });
            els.push(graphics, labelText, valueText, zone);
        };

        makeSettingRow(panelTop + 1035, '音樂與音效',
            () => localStorage.getItem('match3Muted') === 'true' ? '關閉' : '開啟',
            () => {
            const muted = localStorage.getItem('match3Muted') !== 'true';
            localStorage.setItem('match3Muted', String(muted));
            scene.sound.mute = muted;
            this.elements.muteBtn?.setText(muted ? '🔇' : '🔊');
            });

        const currentEffects = () => localStorage.getItem('match3Effects') || getEffectsMode();
        makeSettingRow(panelTop + 1210, '動畫特效',
            () => currentEffects() === 'compact' ? '減少動畫' : '完整',
            () => {
            const next = currentEffects() === 'compact' ? 'full' : 'compact';
            localStorage.setItem('match3Effects', next);
            if (scene.board) scene.board.effectsMode = next;
            });

        makeButton(panelTop + 1485, '返回主選單', () => {
            closePause();
            scene.scene.start('MenuScene');
        });

        els.push(scene.add.text(cx, panelTop + 1605, '離開後，本關進度不會保留', {
            fontSize: TYPE_SCALE.label, fontFamily: F, color: UI_THEME.muted
        }).setOrigin(0.5).setDepth(502));
    }
}

// 匯出給全域使用
window.GameUI = GameUI;
