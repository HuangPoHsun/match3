// ============================================
// 英文單字魔法師 - 戰鬥結算與通關畫面
// ============================================
(function () {
    class BattleOutcomeMixin {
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
        window.ThreeVFX?.playVictoryCelebration(this, this.scale.width / 2, this.scale.height * 0.42);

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
    }

    for (const key of Object.getOwnPropertyNames(BattleOutcomeMixin.prototype)) {
        if (key !== 'constructor') {
            BattleScene.prototype[key] = BattleOutcomeMixin.prototype[key];
        }
    }
})();
