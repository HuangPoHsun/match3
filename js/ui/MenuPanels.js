// ============================================
// 英文單字魔法師 - 主選單彈窗面板
// ============================================
(function () {
    class MenuPanelsMixin {
    showCharacterSelect() {
        document.getElementById('party-formation-overlay')?.remove();
        const menuDom = document.getElementById('menu-dom-overlay');
        if (menuDom) menuDom.style.display = 'none';
        if (this.input) this.input.enabled = false;
        window.ThreeVFX?.setAmbient(this, 'formation');

        const overlay = document.createElement('div');
        overlay.id = 'party-formation-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-label', '角色編成');
        ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click'].forEach(evt => {
            overlay.addEventListener(evt, (e) => e.stopPropagation());
        });
        document.body.appendChild(overlay);

        const closeModal = () => {
            overlay.remove();
            if (menuDom) menuDom.style.display = '';
            if (this.input) this.input.enabled = true;
            window.ThreeVFX?.setAmbient(this, 'menu');
        };
        this.events.once('shutdown', () => {
            overlay.remove();
            if (this.input) this.input.enabled = true;
        });

        const showToast = (msg) => {
            document.querySelectorAll('.pf-toast').forEach(el => el.remove());
            const toast = document.createElement('div');
            toast.className = 'pf-toast';
            toast.textContent = msg;
            document.body.appendChild(toast);
            setTimeout(() => toast.remove(), 2200);
        };

        const openUnlockConfirm = (char) => {
            const elemColors = ELEMENT_COLORS[char.element] || ELEMENT_COLORS['null'];
            const skill = ACTIVE_SKILLS[char.id] || ACTIVE_SKILLS.flora;
            const backdrop = document.createElement('div');
            backdrop.className = 'pf-confirm-backdrop';
            backdrop.innerHTML = `
                <div class="pf-confirm-card" style="border-color:${elemColors.border};">
                    <div class="pf-confirm-eyebrow">UNLOCK CHARACTER</div>
                    <div class="pf-confirm-portrait" style="border-color:${elemColors.border};">
                        <img src="assets/characters/${char.id}.webp" alt="${char.name}">
                    </div>
                    <div class="pf-confirm-title">解鎖 ${char.name}</div>
                    <div class="pf-confirm-skill">
                        <div style="color:${elemColors.light || '#fff'};font-weight:700;margin-bottom:4px;">${CHARACTER_ROLES[char.id] || '法師'} · 隊長技：${skill.name}</div>
                        <div>${skill.detail}</div>
                    </div>
                    <div class="pf-confirm-cost">花費 <strong style="color:#ffd700;">${char.unlockCost}</strong> 金幣（目前持有 ${this.charManager.getGold()} 金幣）</div>
                    <div class="pf-confirm-btns">
                        <button class="pf-btn" id="pf-unlock-cancel" style="color:#cbd6d0;">取消</button>
                        <button class="pf-btn" id="pf-unlock-ok" style="color:#8ff0bc;border-color:#72d89b;background:rgba(22,64,49,0.95);">確認解鎖</button>
                    </div>
                </div>
            `;
            overlay.appendChild(backdrop);
            backdrop.querySelector('#pf-unlock-cancel').addEventListener('click', () => backdrop.remove());
            backdrop.querySelector('#pf-unlock-ok').addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                const unlocked = this.charManager.unlockCharacter(char.id);
                backdrop.remove();
                if (unlocked === true || unlocked?.success || char.unlocked) {
                    showToast(`✨ 已解鎖 ${char.name}！`);
                    render();
                } else {
                    showToast('💰 金幣不足！');
                }
            });
        };

        const ORDER = ['flora', 'ember', 'marina', 'volt', 'shadow'];
        const ELEM_LABEL = { wood: 'WOOD · 木', fire: 'FIRE · 火', water: 'WATER · 水', light: 'LIGHT · 光', dark: 'DARK · 暗' };
        const coverageOrder = ['wood', 'fire', 'water', 'light', 'dark'];

        const render = () => {
            const partyLimit = this.charManager.getPartyLimit();
            const activeParty = this.charManager.getActiveParty();
            const coverage = new Set(activeParty.map(c => c.element));
            const allChars = this.charManager.getAllCharacters();
            const charMap = {};
            allChars.forEach(c => { charMap[c.id] = c; });
            const orderedChars = ORDER.map(id => charMap[id]).filter(Boolean);

            const coverageHtml = coverageOrder.map(el => {
                const active = coverage.has(el);
                const colors = ELEMENT_COLORS[el] || ELEMENT_COLORS['null'];
                return `<span class="pf-elem-chip ${active ? 'is-active' : ''}" style="${active ? `color:${colors.light}` : ''}">${ELEMENT_LABELS[el]}</span>`;
            }).join('');

            const cardsHtml = orderedChars.map(char => {
                const isLeader = char.id === this.charManager.currentCharacter;
                const isInParty = this.charManager.isInParty(char.id);
                const elemColors = ELEMENT_COLORS[char.element] || ELEMENT_COLORS['null'];
                const elemLabel = ELEM_LABEL[char.element] || '';
                const skill = ACTIVE_SKILLS[char.id] || ACTIVE_SKILLS.flora;
                const borderColor = isInParty ? elemColors.border : 'rgba(92,116,105,0.42)';

                let statusHtml = '';
                let btnsHtml = '';
                if (char.unlocked) {
                    const statusText = isLeader ? '★ 隊長 · 上陣中' : (isInParty ? '✓ 上陣中' : '待命');
                    const statusColor = isLeader ? '#ffd700' : (isInParty ? '#8ff0bc' : '#8ba098');
                    statusHtml = `<span class="pf-status" style="color:${statusColor}">${statusText}</span>`;
                    if (!isInParty) {
                        btnsHtml = `<button class="pf-btn" data-action="join" data-id="${char.id}" style="color:#8ff0bc;border-color:rgba(143,240,188,0.45);">加入隊伍</button>`;
                    } else if (!isLeader) {
                        btnsHtml = `
                            <button class="pf-btn" data-action="leader" data-id="${char.id}" style="color:#ffe58a;border-color:rgba(255,229,138,0.45);">設為隊長</button>
                            <button class="pf-btn" data-action="remove" data-id="${char.id}" style="color:#f0aaa2;border-color:rgba(240,170,162,0.45);">撤下</button>
                        `;
                    }
                } else {
                    statusHtml = `<span class="pf-status" style="color:#ffd700;">💰 解鎖費用 ${char.unlockCost}</span>`;
                    btnsHtml = `<button class="pf-btn" data-action="unlock" data-id="${char.id}" style="color:#ffd700;border-color:rgba(255,215,0,0.45);">解鎖</button>`;
                }

                return `
                    <div class="pf-card ${isInParty ? 'is-party' : ''} ${!char.unlocked ? 'is-locked' : ''}" data-card-id="${char.id}" style="border-color:${borderColor};">
                        <div class="pf-portrait">
                            <img src="assets/characters/${char.id}.webp" alt="${char.name}">
                            ${!char.unlocked ? '<span class="pf-lock">🔒</span>' : ''}
                        </div>
                        <div class="pf-body">
                            <div class="pf-meta">
                                <span style="color:${elemColors.light || '#fff'};">${elemLabel}</span>
                                <span class="pf-role">${CHARACTER_ROLES[char.id] || '法師'}</span>
                            </div>
                            <div class="pf-name">${char.name}</div>
                            <div class="pf-skill">隊長技：${skill.name}｜${skill.detail}</div>
                            <div class="pf-actions">
                                ${statusHtml}
                                <div class="pf-btn-group">${btnsHtml}</div>
                            </div>
                        </div>
                    </div>
                `;
            }).join('');

            overlay.innerHTML = `
                <div class="pf-shell">
                    <div class="pf-header">
                        <div class="pf-eyebrow">PARTY  FORMATION</div>
                        <div class="pf-title">角色編成</div>
                        <div class="pf-sub">上陣 ${activeParty.length} / ${partyLimit}　·　隊長決定主動技能</div>
                        <div class="pf-toolbar">
                            <div class="pf-coverage">${coverageHtml}</div>
                            <div class="pf-presets">
                                <button class="pf-preset-btn" data-preset="balanced">✦ 均衡編成</button>
                                <button class="pf-preset-btn" data-preset="offense">⚔ 強攻編成</button>
                            </div>
                        </div>
                    </div>
                    <div class="pf-list">${cardsHtml}</div>
                    <div class="pf-footer">
                        <button class="pf-close" id="pf-close-btn">✕ 關閉</button>
                    </div>
                </div>
            `;

            overlay.querySelector('#pf-close-btn').addEventListener('click', closeModal);
            overlay.querySelector('[data-preset="balanced"]').addEventListener('click', () => {
                this.charManager.applyPartyPreset(['marina', 'flora', 'volt', 'ember', 'shadow']);
                render();
            });
            overlay.querySelector('[data-preset="offense"]').addEventListener('click', () => {
                this.charManager.applyPartyPreset(['ember', 'shadow', 'volt', 'flora', 'marina']);
                render();
            });

            overlay.querySelectorAll('.pf-btn[data-action]').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const action = btn.dataset.action;
                    const id = btn.dataset.id;
                    const char = charMap[id];
                    if (action === 'join') {
                        const result = this.charManager.setPartyMember(id, true);
                        if (!result.ok && result.reason === 'full') {
                            showToast(`隊伍最多 ${partyLimit} 人，請先撤下一名隊員。`);
                            return;
                        }
                        render();
                    } else if (action === 'leader') {
                        this.charManager.selectCharacter(id);
                        render();
                    } else if (action === 'remove') {
                        this.charManager.setPartyMember(id, false);
                        render();
                    } else if (action === 'unlock' && char) {
                        if (this.charManager.getGold() >= char.unlockCost) openUnlockConfirm(char);
                        else showToast(`💰 金幣不足！需要 ${char.unlockCost}，目前有 ${this.charManager.getGold()}`);
                    }
                });
            });

            overlay.querySelectorAll('.pf-card.is-locked').forEach(card => {
                card.addEventListener('click', () => {
                    const char = charMap[card.dataset.cardId];
                    if (!char) return;
                    if (this.charManager.getGold() >= char.unlockCost) openUnlockConfirm(char);
                    else showToast(`💰 金幣不足！需要 ${char.unlockCost}，目前有 ${this.charManager.getGold()}`);
                });
            });
        };

        render();
    }

    showUnlockConfirm(char, panelElements) {
        const cx = this.scale.width / 2;
        const cy = this.scale.height / 2;
        const W  = this.scale.width;
        const H  = this.scale.height;
        
        const modalElements = [];

        // 半透明遮罩（背景）
        const overlay = this.add.rectangle(cx, cy, W, H, 0x000000, 0.88)
            .setInteractive().setDepth(300);
        modalElements.push(overlay);

        // 對話框背景
        const dialogW = 1100, dialogH = 700;
        const dialogBg = this.add.rectangle(cx, cy, dialogW, dialogH, 0x1a1a3a, 0.95)
            .setStrokeStyle(3, 0xffd700).setDepth(301);
        modalElements.push(dialogBg);

        // 標題
        const elemColors = ELEMENT_COLORS[char.element] || ELEMENT_COLORS['null'];
        modalElements.push(this.add.text(cx, cy - 240, `✨ 解鎖 ${char.name}`, {
            fontSize: '64px', fontFamily: FONT, color: elemColors.light || '#ffd700',
            stroke: '#000', strokeThickness: 3
        }).setOrigin(0.5).setDepth(302));

        // 費用資訊
        const cost = char.unlockCost;
        const playerGold = this.charManager.getGold();
        modalElements.push(this.add.text(cx, cy - 80, `需要金幣：${cost}`, {
            fontSize: '52px', fontFamily: FONT, color: '#ffd700'
        }).setOrigin(0.5).setDepth(302));

        modalElements.push(this.add.text(cx, cy + 10, `目前擁有：${playerGold}`, {
            fontSize: '48px', fontFamily: FONT, color: '#88ff88'
        }).setOrigin(0.5).setDepth(302));

        // 確認按鈕
        const confirmBtn = this.add.text(cx - 250, cy + 200, '✅ 確認解鎖', {
            fontSize: '48px', fontFamily: FONT, color: '#ffffff',
            backgroundColor: '#2a5a2a', padding: { x: 40, y: 20 }
        }).setOrigin(0.5).setDepth(302).setInteractive({ useHandCursor: true });
        modalElements.push(confirmBtn);

        confirmBtn.on('pointerdown', () => {
            this.charManager.unlockCharacter(char.id);
            this.charManager.selectCharacter(char.id);
            modalElements.forEach(el => { if (el && el.destroy) el.destroy(); });
            panelElements.forEach(el => { if (el && el.destroy) el.destroy(); });
            this.createPlayerInfo && this.createPlayerInfo();
            this.showNotification(`✅ 已解鎖 ${char.name}！`);
            this.scene.restart();
        });
        confirmBtn.on('pointerover', () => confirmBtn.setStyle({ fill: '#ffff88' }));
        confirmBtn.on('pointerout',  () => confirmBtn.setStyle({ fill: '#ffffff' }));

        // 取消按鈕
        const cancelBtn = this.add.text(cx + 250, cy + 200, '❌ 取消', {
            fontSize: '48px', fontFamily: FONT, color: '#ffffff',
            backgroundColor: '#5a2a2a', padding: { x: 56, y: 20 }
        }).setOrigin(0.5).setDepth(302).setInteractive({ useHandCursor: true });
        modalElements.push(cancelBtn);

        cancelBtn.on('pointerdown', () => {
            modalElements.forEach(el => { if (el && el.destroy) el.destroy(); });
        });
        cancelBtn.on('pointerover', () => cancelBtn.setStyle({ fill: '#ffaa88' }));
        cancelBtn.on('pointerout',  () => cancelBtn.setStyle({ fill: '#ffffff' }));

        // 點遮罩關閉
        overlay.on('pointerdown', () => {
            modalElements.forEach(el => { if (el && el.destroy) el.destroy(); });
        });
    }

    showNotification(text) {
        const cx = this.scale.width / 2;
        const notif = this.add.text(cx, this.scale.height - 200, text, {
            fontSize: '44px', fontFamily: FONT, fontStyle: 'bold', color: '#ffe48a',
            backgroundColor: '#333333', padding: { x: 32, y: 16 }
        }).setOrigin(0.5).setDepth(200).setAlpha(0);
        
        this.tweens.add({
            targets: notif, alpha: 1, duration: 200, y: this.scale.height - 260,
            yoyo: true, hold: 1500, onComplete: () => notif.destroy()
        });
    }

    showWordBook() {
        // 若前一次成果頁因場景切換未完整關閉，先清乾淨再建立新頁面。
        if (this._wordBookCleanup) this._wordBookCleanup();
        const cx = this.scale.width / 2;
        const W  = this.scale.width;
        const H  = this.scale.height;
        const F  = FONT;
        const canvasCssWidth = this.game.canvas.getBoundingClientRect().width;
        const isCompact = canvasCssWidth <= 600;
        const PER_PAGE = isCompact ? 5 : 10;

        const wordSystem = window.getWordSystem();
        const allWords   = wordSystem.getLearnedWords();
        const summary    = wordSystem.getLearningSummary();

        const panelElements = [];
        let pageElements = [];
        let closed = false;
        const closeAll = () => {
            if (closed) return;
            closed = true;
            pageElements.forEach(el => { if (el && el.destroy) el.destroy(); });
            panelElements.forEach(el => { if (el && el.destroy) el.destroy(); });
            pageElements = [];
            panelElements.length = 0;
            this._wordBookCleanup = null;
            this.hideDOMForPanel();
        };
        this._wordBookCleanup = closeAll;
        this.events.once('shutdown', closeAll);
        this.showDOMForPanel(closeAll);
        let currentPage = 0;
        let currentFilter = 'all';
        const filterRefs = [];

        // 完全不透明，避免主選單文字穿透造成視覺重疊。
        const overlay = this.add.rectangle(cx, H / 2, W, H, 0x030b09, 1)
            .setInteractive().setDepth(200);
        panelElements.push(overlay);

        panelElements.push(this.add.text(cx, 58, 'LEARNING  ARCHIVE', {
            fontSize: TYPE_SCALE.label, fontFamily: LATIN_DISPLAY_FONT, color: UI_THEME.muted, letterSpacing: 7
        }).setOrigin(0.5).setDepth(202));
        panelElements.push(this.add.text(cx, 126, '學習成果中心', {
            fontSize: '66px', fontFamily: DISPLAY_FONT, fontStyle: 'bold', color: UI_THEME.goldBright,
            stroke: '#000', strokeThickness: 3
        }).setOrigin(0.5).setDepth(202));

        const statItems = [
            ['已學單字', `${summary.practiced}`, UI_THEME.info],
            ['熟練單字', `${summary.mastered}`, UI_THEME.success],
            ['待複習', `${summary.due}`, UI_THEME.warning],
            ['總正確率', `${summary.accuracy}%`, UI_THEME.goldBright]
        ];
        const statGap = 18;
        const statCols = isCompact ? 2 : 4;
        const statW = (W - 100 - statGap * (statCols - 1)) / statCols;
        statItems.forEach(([label, value, color], index) => {
            const col = index % statCols;
            const row = Math.floor(index / statCols);
            const x = 50 + statW / 2 + col * (statW + statGap);
            const y = (isCompact ? 232 : 248) + row * 132;
            const card = this.add.rectangle(x, y, statW, isCompact ? 112 : 142, 0x10251f, 0.98)
                .setStrokeStyle(2, 0x5c7469, 0.78).setDepth(201);
            const valueText = this.add.text(x, y - (isCompact ? 20 : 22), value, {
                fontSize: '48px', fontFamily: LATIN_DISPLAY_FONT, fontStyle: 'bold', color
            }).setOrigin(0.5).setDepth(202);
            const labelText = this.add.text(x, y + (isCompact ? 27 : 34), label, {
                fontSize: '34px', fontFamily: F, color: UI_THEME.textSoft
            }).setOrigin(0.5).setDepth(202);
            panelElements.push(card, valueText, labelText);
        });

        const filters = [
            ['all', '全部'], ['due', '待複習'], ['weak', '易錯'], ['mastered', '熟練']
        ];
        const filterCols = isCompact ? 2 : 4;
        const filterW = isCompact ? (W - 120 - 20) / 2 : 260;
        const filterGap = 20;
        const filterStart = isCompact
            ? 60 + filterW / 2
            : cx - ((filterW * filters.length + filterGap * (filters.length - 1)) / 2) + filterW / 2;
        filters.forEach(([key, label], index) => {
            const col = index % filterCols;
            const row = Math.floor(index / filterCols);
            const x = filterStart + col * (filterW + filterGap);
            const y = (isCompact ? 500 : 382) + row * 94;
            const bg = this.add.rectangle(x, y, filterW, 78, 0x10251f, 1)
                .setStrokeStyle(2, 0x5c7469, 0.9).setDepth(201).setInteractive({ useHandCursor: true });
            const text = this.add.text(x, y, label, {
                fontSize: '38px', fontFamily: DISPLAY_FONT, fontStyle: 'bold', color: UI_THEME.textSoft
            }).setOrigin(0.5).setDepth(202);
            bg.on('pointerdown', () => {
                currentFilter = key;
                currentPage = 0;
                renderPage();
            });
            filterRefs.push({ key, bg, text });
            panelElements.push(bg, text);
        });

        const listPanelTop = isCompact ? 650 : 410;
        const listPanelBottom = isCompact ? H - 540 : H - 500;
        const listPanel = this.add.rectangle(cx, (listPanelTop + listPanelBottom) / 2,
            W - 70, listPanelBottom - listPanelTop, 0x071715, 0.35)
            .setDepth(201);
        panelElements.push(listPanel);

        const emptyHint = this.add.text(cx, (listPanelTop + listPanelBottom) / 2, '開始遊戲後，\n每個練習過的單字都會記錄在這裡', {
            fontSize: '44px', fontFamily: F, color: UI_THEME.muted, align: 'center', lineSpacing: 18
        }).setOrigin(0.5).setDepth(202);
        panelElements.push(emptyHint);

        const pageText = this.add.text(cx, H - 450, '', {
            fontSize: '34px', fontFamily: F, color: UI_THEME.textSoft
        }).setOrigin(0.5).setDepth(202);
        panelElements.push(pageText);

        const getFilteredWords = () => allWords.filter(word => {
            if (currentFilter === 'all') return true;
            return Boolean(word[currentFilter]);
        });

        const renderPage = () => {
            pageElements.forEach(el => { if (el && el.destroy) el.destroy(); });
            pageElements = [];
            filterRefs.forEach(ref => {
                const active = ref.key === currentFilter;
                ref.bg.setFillStyle(active ? 0x315f4c : 0x10251f, 1);
                ref.bg.setStrokeStyle(2, active ? 0xd8c57a : 0x5c7469, active ? 1 : 0.9);
                ref.text.setColor(active ? UI_THEME.goldBright : UI_THEME.textSoft);
            });

            const filteredWords = getFilteredWords();
            const totalPages = Math.max(1, Math.ceil(filteredWords.length / PER_PAGE));
            currentPage = Math.min(currentPage, totalPages - 1);
            emptyHint.setVisible(filteredWords.length === 0);
            if (filteredWords.length === 0) {
                emptyHint.setText(allWords.length === 0
                    ? '開始遊戲後，\n每個練習過的單字都會記錄在這裡'
                    : '這個分類目前沒有單字');
                pageText.setText('');
                return;
            }

            const start = currentPage * PER_PAGE;
            const slice = filteredWords.slice(start, start + PER_PAGE);
            const colW = isCompact ? W : W / 2;
            const listTop = listPanelTop + 18;
            const rowH = Math.floor((listPanelBottom - listPanelTop - 36) / 5);

            slice.forEach((w, i) => {
                const col = isCompact ? 0 : Math.floor(i / 5);
                const row = i % 5;
                const cardW = isCompact ? W - 110 : colW - 60;
                const x = isCompact ? cx : 38 + col * colW + cardW / 2;
                const y = listTop + row * rowH + rowH / 2;
                const status = w.due ? ['待複習', UI_THEME.warning]
                    : w.mastered ? ['熟練', UI_THEME.success]
                    : w.weak ? ['易錯', UI_THEME.danger]
                    : ['學習中', UI_THEME.info];
                const card = this.add.rectangle(x, y, cardW, rowH - 22, 0x10251f, 0.98)
                    .setStrokeStyle(2, Phaser.Display.Color.HexStringToColor(status[1]).color, 0.62).setDepth(202);
                const left = x - cardW / 2 + 28;
                const wordLine = this.add.text(left, y - 48, w.word, {
                    fontSize: '42px', fontFamily: LATIN_DISPLAY_FONT, fontStyle: 'bold', color: UI_THEME.text
                }).setOrigin(0, 0.5).setDepth(203);
                const meaningLine = this.add.text(left, y + 2, w.meaning, {
                    fontSize: '34px', fontFamily: F, color: UI_THEME.textSoft
                }).setOrigin(0, 0.5).setDepth(203);
                const statLine = this.add.text(left, y + 52, `正確率 ${w.accuracy}%　答題 ${w.attempts} 次`, {
                    fontSize: '30px', fontFamily: F, color: UI_THEME.muted
                }).setOrigin(0, 0.5).setDepth(203);
                const statusText = this.add.text(x + cardW / 2 - 24, y - 46, status[0], {
                    fontSize: '30px', fontFamily: F, fontStyle: 'bold', color: status[1],
                    backgroundColor: '#071715', padding: { x: 12, y: 7 }
                }).setOrigin(1, 0.5).setDepth(203);
                pageElements.push(card, wordLine, meaningLine, statLine, statusText);
            });

            pageText.setText(`${currentPage + 1} / ${totalPages}　·　${filteredWords.length} 個單字`);
        };

        const prevBtn = this.add.text(cx - 245, H - 365, '‹  上一頁', {
            fontSize: '38px', fontFamily: DISPLAY_FONT, color: UI_THEME.text,
            backgroundColor: '#173a30', padding: { x: 42, y: 20 }
        }).setOrigin(0.5).setDepth(202).setInteractive({ useHandCursor: true });
        const nextBtn = this.add.text(cx + 245, H - 365, '下一頁  ›', {
            fontSize: '38px', fontFamily: DISPLAY_FONT, color: UI_THEME.text,
            backgroundColor: '#173a30', padding: { x: 42, y: 20 }
        }).setOrigin(0.5).setDepth(202).setInteractive({ useHandCursor: true });
        panelElements.push(prevBtn, nextBtn);

        prevBtn.on('pointerdown', () => {
            if (currentPage > 0) { currentPage--; renderPage(); }
        });
        nextBtn.on('pointerdown', () => {
            const totalPages = Math.max(1, Math.ceil(getFilteredWords().length / PER_PAGE));
            if (currentPage < totalPages - 1) { currentPage++; renderPage(); }
        });

        // 關閉
        const closeBtn = this.add.text(cx, H - 60, '✕  關閉', {
            fontSize: '52px', fontFamily: F, color: '#ffffff',
            backgroundColor: '#662222', padding: { x: 60, y: 24 }
        }).setOrigin(0.5).setDepth(202).setInteractive({ useHandCursor: true }).setAlpha(0);
        panelElements.push(closeBtn);
        closeBtn.on('pointerdown', closeAll);

        renderPage();
    }

    showProgressTransferPanel() {
        const saveManager = window.Match3SaveManager;
        if (!saveManager) {
            this.showNotification('備份工具尚未載入，請重新整理後再試');
            return;
        }

        document.getElementById('match3-save-panel')?.remove();
        const overlay = document.createElement('div');
        overlay.id = 'match3-save-panel';
        overlay.style.cssText = `
            position: fixed; inset: 0; z-index: 900; display: grid; place-items: center;
            padding: max(22px, env(safe-area-inset-top)) 20px max(22px, env(safe-area-inset-bottom));
            background: rgba(1, 8, 7, .94); color: #f4f1e8;
            font-family: 'Noto Serif TC', 'PingFang TC', 'Microsoft JhengHei', serif;
        `;
        overlay.innerHTML = `
            <section role="dialog" aria-modal="true" aria-labelledby="save-panel-title" style="
                width:min(620px, 94vw); box-sizing:border-box; padding:clamp(24px,6vw,44px);
                border:2px solid rgba(216,201,132,.78); border-radius:24px;
                background:linear-gradient(155deg,#102d25,#081a16); box-shadow:0 24px 70px rgba(0,0,0,.55);">
                <div style="color:#b7c9c1;font:600 13px/1.4 Georgia,serif;letter-spacing:.22em;">PROGRESS ARCHIVE</div>
                <h2 id="save-panel-title" style="margin:10px 0 8px;color:#fff1a6;font-size:clamp(28px,8vw,42px);">進度備份</h2>
                <p style="margin:0 0 26px;color:#c7d5cf;font-size:clamp(16px,4.5vw,20px);line-height:1.7;">
                    保存關卡、角色、難度與單字學習紀錄。換裝置或清除瀏覽器資料前，請先匯出。
                </p>
                <div style="display:grid;gap:14px;">
                    <button data-action="export">匯出備份檔</button>
                    <button data-action="import">匯入備份檔</button>
                    <button data-action="recovery" style="display:${localStorage.getItem(saveManager.recoveryKey) ? 'block' : 'none'}">復原上次匯入前進度</button>
                    <button data-action="close" class="secondary">返回設定</button>
                </div>
                <input data-file type="file" accept=".json,application/json" hidden>
                <p data-status aria-live="polite" style="min-height:26px;margin:18px 0 0;color:#ffef9a;font-size:16px;"></p>
            </section>`;
        overlay.querySelectorAll('button').forEach(button => {
            button.style.cssText += `
                width:100%; min-height:58px; padding:12px 18px; border:1px solid #d8c984;
                border-radius:13px; background:#1b4b3d; color:#fff8cf; font:700 19px/1.3 inherit;
                cursor:pointer; -webkit-tap-highlight-color:transparent;`;
            if (button.classList.contains('secondary')) {
                button.style.background = '#16231f';
                button.style.color = '#d8e2dd';
                button.style.borderColor = '#60736b';
            }
        });
        const status = overlay.querySelector('[data-status]');
        const fileInput = overlay.querySelector('[data-file]');
        const close = () => overlay.remove();
        overlay.querySelector('[data-action="close"]').addEventListener('click', close);
        overlay.addEventListener('click', event => { if (event.target === overlay) close(); });
        overlay.querySelector('[data-action="export"]').addEventListener('click', () => {
            saveManager.download();
            status.textContent = '備份檔已下載，請妥善保存。';
        });
        overlay.querySelector('[data-action="import"]').addEventListener('click', () => fileInput.click());
        fileInput.addEventListener('change', async () => {
            const file = fileInput.files?.[0];
            if (!file) return;
            try {
                const text = await file.text();
                saveManager.validate(text);
                if (!confirm('匯入後將覆蓋這部裝置目前的遊戲進度，確定繼續嗎？')) return;
                saveManager.importExport(text);
                alert('進度已安全匯入，遊戲將重新載入。');
                location.reload();
            } catch (error) {
                status.textContent = error.message || '匯入失敗，請檢查備份檔。';
                fileInput.value = '';
            }
        });
        overlay.querySelector('[data-action="recovery"]').addEventListener('click', () => {
            if (!confirm('確定復原到上次匯入前的進度嗎？')) return;
            try {
                saveManager.restoreRecovery();
                alert('已復原匯入前的進度，遊戲將重新載入。');
                location.reload();
            } catch (error) {
                status.textContent = error.message || '無法復原進度。';
            }
        });
        document.body.appendChild(overlay);
    }

    showSettings() {
        const cx = this.scale.width / 2;
        const cy = this.scale.height / 2;
        const W  = this.scale.width;
        const H  = this.scale.height;

        const panelElements = [];
        const closeAll = () => {
            panelElements.forEach(el => { if (el && el.destroy) el.destroy(); });
            this.hideDOMForPanel();
        };
        this.showDOMForPanel(closeAll);

        const overlay = this.add.rectangle(cx, cy, W, H, 0x020807, 0.98)
            .setInteractive().setDepth(200);
        panelElements.push(overlay);

        const panelTop = 180;
        const panelW = W - 150;
        const panelH = H - 500;
        const panel = this.add.graphics().setDepth(201);
        panel.fillStyle(0x000000, 0.35);
        panel.fillRoundedRect(cx - panelW / 2 + 10, panelTop + 14, panelW, panelH, 42);
        panel.fillStyle(0x0c211b, 0.99);
        panel.fillRoundedRect(cx - panelW / 2, panelTop, panelW, panelH, 42);
        panel.lineStyle(3, 0xcbbd7a, 0.82);
        panel.strokeRoundedRect(cx - panelW / 2, panelTop, panelW, panelH, 42);
        panelElements.push(panel);

        panelElements.push(this.add.text(cx, panelTop + 82, 'ACADEMY  PREFERENCES', {
            fontSize: TYPE_SCALE.label, fontFamily: LATIN_DISPLAY_FONT, color: UI_THEME.muted,
            letterSpacing: 7
        }).setOrigin(0.5).setDepth(202));
        panelElements.push(this.add.text(cx, panelTop + 180, '遊戲設定', {
            fontSize: TYPE_SCALE.display, fontFamily: DISPLAY_FONT, fontStyle: 'bold',
            color: UI_THEME.text
        }).setOrigin(0.5).setDepth(202));
        panelElements.push(this.add.text(cx, panelTop + 270, '調整學習體驗與遊戲偏好', {
            fontSize: TYPE_SCALE.body, fontFamily: FONT, color: UI_THEME.textSoft
        }).setOrigin(0.5).setDepth(202));

        const sectionLabel = (y, text) => {
            const label = this.add.text(cx - 520, y, text, {
                fontSize: TYPE_SCALE.label, fontFamily: FONT, fontStyle: 'bold',
                color: UI_THEME.gold, letterSpacing: 3
            }).setOrigin(0, 0.5).setDepth(202);
            panelElements.push(label);
        };

        const makeSettingRow = (y, icon, title, subtitle, value, tone = 'normal') => {
            const rowW = panelW - 120;
            const rowH = 188;
            const graphics = this.add.graphics().setDepth(202);
            const fill = tone === 'danger' ? 0x321c1c : 0x132f27;
            const border = tone === 'danger' ? 0xa95e5e : 0x55766a;
            graphics.fillStyle(fill, 0.98);
            graphics.fillRoundedRect(cx - rowW / 2, y - rowH / 2, rowW, rowH, 24);
            graphics.lineStyle(2, border, 0.78);
            graphics.strokeRoundedRect(cx - rowW / 2, y - rowH / 2, rowW, rowH, 24);
            const iconText = this.add.text(cx - rowW / 2 + 52, y, icon, {
                fontSize: '54px', fontFamily: FONT
            }).setOrigin(0, 0.5).setDepth(203);
            const titleText = this.add.text(cx - rowW / 2 + 140, y - 28, title, {
                fontSize: TYPE_SCALE.subheading, fontFamily: DISPLAY_FONT, fontStyle: 'bold',
                color: tone === 'danger' ? '#ffaaa5' : UI_THEME.text
            }).setOrigin(0, 0.5).setDepth(203);
            const subtitleText = this.add.text(cx - rowW / 2 + 140, y + 42, subtitle, {
                fontSize: TYPE_SCALE.caption, fontFamily: FONT, color: UI_THEME.muted
            }).setOrigin(0, 0.5).setDepth(203);
            const valueText = this.add.text(cx + rowW / 2 - 42, y, value, {
                fontSize: TYPE_SCALE.body, fontFamily: FONT, fontStyle: 'bold',
                color: tone === 'danger' ? '#ff8f89' : UI_THEME.goldBright,
                backgroundColor: tone === 'danger' ? '#4a2525' : '#071b15',
                padding: { x: 20, y: 12 }
            }).setOrigin(1, 0.5).setDepth(203);
            const zone = this.add.zone(cx, y, rowW, rowH)
                .setInteractive({ useHandCursor: true }).setDepth(204);
            panelElements.push(graphics, iconText, titleText, subtitleText, valueText, zone);
            return { zone, valueText };
        };

        sectionLabel(panelTop + 390, '一般設定');
        const parentBtn = makeSettingRow(panelTop + 510, '👨‍👩‍👧', '家長專區', '查看學習進度與答題表現', '進入');

        parentBtn.zone.on('pointerdown', () => {
            panelElements.forEach(el => { if (el && el.destroy) el.destroy(); });
            this.hideDOMForPanel();
            this.showParentPanel();
        });

        const soundLabel = () => isMatch3Muted() ? '關閉' : '開啟';
        const soundBtn = makeSettingRow(panelTop + 720, '🔊', '音樂與音效', '背景音樂、按鈕與戰鬥音效', soundLabel());
        soundBtn.zone.on('pointerdown', () => {
            setMatch3Muted(this, !isMatch3Muted());
            soundBtn.valueText.setText(soundLabel());
        });

        const effectsLabel = () => getEffectsMode() === 'compact' ? '減少動畫' : '完整';
        const effectsBtn = makeSettingRow(panelTop + 930, '✨', '動畫特效', '調整戰鬥動畫的豐富程度', effectsLabel());
        effectsBtn.zone.on('pointerdown', () => {
            localStorage.setItem('match3Effects', getEffectsMode() === 'compact' ? 'full' : 'compact');
            effectsBtn.valueText.setText(effectsLabel());
        });

        sectionLabel(panelTop + 1090, '學習與資料');
        const tutorialBtn = makeSettingRow(panelTop + 1210, '❔', '新手教學', '於下一次進入第 1 關時重新播放', '重播');
        tutorialBtn.zone.on('pointerdown', () => {
            localStorage.removeItem('match3TutorialV2');
            tutorialBtn.valueText.setText('已設定');
        });

        const backupBtn = makeSettingRow(panelTop + 1420, '▣', '進度備份', '匯出或還原關卡、角色與學習紀錄', '管理');
        backupBtn.zone.on('pointerdown', () => {
            panelElements.forEach(el => { if (el && el.destroy) el.destroy(); });
            this.hideDOMForPanel();
            this.showProgressTransferPanel();
        });

        const resetBtn = makeSettingRow(panelTop + 1630, '↻', '重置遊戲進度', '清除本遊戲的關卡、角色與單字紀錄', '重置', 'danger');

        resetBtn.zone.on('pointerdown', () => {
            if (confirm('確定要重置「英文單字魔法師」的所有進度與設定嗎？其他遊戲不受影響。')) {
                resetMatch3Storage();
                this.sound.mute = false;
                this.showNotification('✅ 本遊戲進度已重置');
                this.scene.restart();
            }
        });

        panelElements.push(this.add.text(cx, panelTop + 1820, '設定會自動儲存在這部裝置上', {
            fontSize: TYPE_SCALE.caption, fontFamily: FONT, color: UI_THEME.muted
        }).setOrigin(0.5).setDepth(202));

        const closeBtn = this.add.text(cx, H * 0.92, '關閉', {
            fontSize: '56px', fontFamily: FONT, color: '#ffffff',
            backgroundColor: '#4a4a6a', padding: { x: 60, y: 28 }
        }).setOrigin(0.5).setDepth(202).setInteractive({ useHandCursor: true }).setAlpha(0);
        panelElements.push(closeBtn);

        closeBtn.on('pointerdown', closeAll);
    }

    showParentPanel() {
        const cx = this.scale.width / 2;
        const cy = this.scale.height / 2;
        const W  = this.scale.width;
        const H  = this.scale.height;

        const panelElements = [];
        const closeAll = () => {
            panelElements.forEach(el => { if (el && el.destroy) el.destroy(); });
            this.hideDOMForPanel();
        };
        this.showDOMForPanel(closeAll);

        const overlay = this.add.rectangle(cx, cy, W, H, 0x000000, 0.92)
            .setInteractive().setDepth(100);
        panelElements.push(overlay);

        panelElements.push(this.add.text(cx, H * 0.08, '👨‍👩‍👧 家長專區', {
            fontSize: '72px', fontFamily: FONT, color: '#ffd700',
            stroke: '#000', strokeThickness: 4
        }).setOrigin(0.5).setDepth(202));

        const wordSystem = window.getWordSystem();
        const summary    = wordSystem.getLearningSummary();
        const mistakes   = JSON.parse(localStorage.getItem('wordMistakes') || '[]');

        const lines = [
            `題庫單字：${summary.totalWords} 個`,
            `累計學習：${summary.practiced} 個字 · ${summary.attempts} 題`,
            `累計正確率：${summary.attempts ? summary.accuracy + '%' : '尚無紀錄'}`,
            `熟練 ${summary.mastered}　待複習 ${summary.due}　易錯 ${summary.weak}`,
        ];
        lines.forEach((line, i) => {
            panelElements.push(this.add.text(cx, H * 0.22 + i * 100, line, {
                fontSize: '48px', fontFamily: FONT, color: '#cccccc'
            }).setOrigin(0.5).setDepth(202));
        });

        if (mistakes.length > 0) {
            panelElements.push(this.add.text(cx, H * 0.60, '⚠️ 需要加強：', {
                fontSize: '48px', fontFamily: FONT, color: '#ffaaaa'
            }).setOrigin(0.5).setDepth(202));
            const mistakeText = mistakes.slice(-5).map(m => m.word || m).join('  ');
            panelElements.push(this.add.text(cx, H * 0.67, mistakeText || '無', {
                fontSize: '40px', fontFamily: FONT, color: '#ffaaaa'
            }).setOrigin(0.5).setDepth(202));
        }

        const closeBtn = this.add.text(cx, H * 0.92, '關閉', {
            fontSize: '56px', fontFamily: FONT, color: '#ffffff',
            backgroundColor: '#4a4a6a', padding: { x: 60, y: 28 }
        }).setOrigin(0.5).setDepth(202).setInteractive({ useHandCursor: true }).setAlpha(0);
        panelElements.push(closeBtn);

        closeBtn.on('pointerdown', closeAll);
    }
    }

    for (const key of Object.getOwnPropertyNames(MenuPanelsMixin.prototype)) {
        if (key !== 'constructor') {
            MenuScene.prototype[key] = MenuPanelsMixin.prototype[key];
        }
    }
})();
