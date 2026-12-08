// ============================================
// 英文單字魔法師 - 主選單彈窗面板
// ============================================
(function () {
    class MenuPanelsMixin {
    showCharacterSelect() {
        const cx = this.scale.width / 2;
        const cy = this.scale.height / 2;
        const W  = this.scale.width;
        const H  = this.scale.height;
        const isCompact = this.game.canvas.getBoundingClientRect().width <= 600;
        const panelElements = [];
        const closeAll = () => {
            panelElements.forEach(el => { if (el && el.destroy) el.destroy(); });
            this.hideDOMForPanel();
        };
        this.showDOMForPanel(closeAll);

        // 全螢幕遮罩（不透明，沿用學院典藏的深綠色系）
        const overlay = this.add.rectangle(cx, cy, W, H, 0x030b09, 1)
            .setInteractive().setDepth(200);
        panelElements.push(overlay);

        panelElements.push(this.add.text(cx, H * 0.028, 'PARTY  FORMATION', {
            fontSize: TYPE_SCALE.caption, fontFamily: LATIN_DISPLAY_FONT, color: UI_THEME.muted,
            letterSpacing: 7
        }).setOrigin(0.5).setDepth(202));
        panelElements.push(this.add.text(cx, H * 0.064, '角色編成', {
            fontSize: '72px', fontFamily: DISPLAY_FONT, color: UI_THEME.goldBright,
            fontStyle: 'bold', stroke: '#000', strokeThickness: 3
        }).setOrigin(0.5).setDepth(202));

        const partyLimit = this.charManager.getPartyLimit();
        const partyCount = this.charManager.getActiveParty().length;
        panelElements.push(this.add.text(cx, H * 0.094,
            `上陣 ${partyCount} / ${partyLimit}　·　隊長決定主動技能`, {
            fontSize: '34px', fontFamily: FONT, color: '#b8cbc2',
            backgroundColor: '#0b1c17', padding: { x: 22, y: 10 }
        }).setOrigin(0.5).setDepth(202));

        // 像成熟消除 RPG 一樣，直接顯示目前能有效利用哪些寶石顏色。
        const coverage = new Set(this.charManager.getActiveParty().map(char => char.element));
        const coverageOrder = ['wood', 'fire', 'water', 'light', 'dark'];
        const coverageStartX = cx - 260;
        coverageOrder.forEach((element, index) => {
            const active = coverage.has(element);
            const colors = ELEMENT_COLORS[element] || ELEMENT_COLORS['null'];
            panelElements.push(this.add.text(coverageStartX + index * 130, H * 0.116, ELEMENT_LABELS[element], {
                fontSize: '34px', fontFamily: FONT, fontStyle: 'bold',
                color: active ? colors.light : '#52615b',
                backgroundColor: active ? '#17372e' : '#0a1512', padding: { x: 18, y: 8 }
            }).setOrigin(0.5).setDepth(202));
        });

        const reopenWithPreset = preferredIds => {
            this.charManager.applyPartyPreset(preferredIds);
            panelElements.forEach(el => { if (el?.destroy) el.destroy(); });
            this.hideDOMForPanel();
            this.showCharacterSelect();
        };
        const makePreset = (x, label, ids) => {
            const button = this.add.text(x, H * 0.139, label, {
                fontSize: '32px', fontFamily: FONT, fontStyle: 'bold', color: '#dbe7e1',
                backgroundColor: '#18352c', padding: { x: 28, y: 10 }
            }).setOrigin(0.5).setDepth(203).setInteractive({ useHandCursor: true });
            button.on('pointerdown', () => reopenWithPreset(ids));
            panelElements.push(button);
        };
        makePreset(cx - 160, '均衡編成', ['marina', 'flora', 'volt', 'ember', 'shadow']);
        makePreset(cx + 160, '強攻編成', ['ember', 'shadow', 'volt', 'flora', 'marina']);

        // 屬性順序：木→火→水→光→暗
        const ORDER = ['flora', 'ember', 'marina', 'volt', 'shadow'];
        const allChars = this.charManager.getAllCharacters();
        const charMap  = {};
        allChars.forEach(c => charMap[c.id] = c);
        const orderedChars = ORDER.map(id => charMap[id]).filter(Boolean);

        // 手機底部保留獨立的關閉鍵與安全區，五張角色卡不得延伸進去。
        const listTop = H * (isCompact ? 0.162 : 0.166);
        const listBottom = isCompact ? H - 430 : listTop + H * 0.82;
        const rowH = Math.floor((listBottom - listTop) / orderedChars.length);
        const imgX      = W * 0.20;
        const infoX     = W * 0.42;
        const ELEM_LABEL = { wood:'WOOD · 木', fire:'FIRE · 火', water:'WATER · 水', light:'LIGHT · 光', dark:'DARK · 暗' };

        orderedChars.forEach((char, i) => {
            const rowY      = listTop + rowH * i + rowH / 2;
            const isLeader = char.id === this.charManager.currentCharacter;
            const isInParty = this.charManager.isInParty(char.id);
            const elemColors = ELEMENT_COLORS[char.element] || ELEMENT_COLORS['null'];
            const borderHex  = Phaser.Display.Color.HexStringToColor(elemColors.border).color;

            // 統一用深色卡片，屬性色只負責邊框與狀態，避免五列變成高飽和彩色方塊。
            const rowBg = this.add.rectangle(cx, rowY, W - 72, rowH - 24, isInParty ? 0x173a30 : 0x10251f, 0.98)
                .setStrokeStyle(isInParty ? 4 : 2, borderHex, isInParty ? 1 : 0.58)
                .setDepth(201);
            panelElements.push(rowBg);

            // 分隔線
            const lineGr = this.add.graphics().setDepth(201);
            lineGr.lineStyle(1, 0x5c7469, 0.28);
            lineGr.lineBetween(36, rowY + rowH/2 - 10, W - 36, rowY + rowH/2 - 10);
            panelElements.push(lineGr);

            // 左側：角色圖片（contain）
            const imgKey = 'char_' + char.id;
            if (this.textures.exists(imgKey)) {
                const orig  = this.textures.get(imgKey).getSourceImage();
                const origW = orig.width  || 768;
                const origH = orig.height || 1024;
                const maxImgW = W * 0.28;
                const maxImgH = rowH - 24;
                const scale = Math.min(maxImgW / origW, maxImgH / origH);
                const img = this.add.image(imgX, rowY, imgKey)
                    .setDisplaySize(Math.round(origW * scale), Math.round(origH * scale))
                    .setOrigin(0.5).setDepth(203)
                    .setAlpha(char.unlocked ? 1.0 : 0.20);
                panelElements.push(img);
            }
            if (!char.unlocked) {
                panelElements.push(this.add.text(imgX, rowY, '🔒', { fontSize: '64px' }).setOrigin(0.5).setDepth(204));
            }

            // 右側：屬性標籤
            const elemLabel = ELEM_LABEL[char.element] || ELEM_LABEL['null'];
            panelElements.push(this.add.text(infoX, rowY - rowH*0.30, `${elemLabel}  ·  ${CHARACTER_ROLES[char.id] || '法師'}`, {
                fontSize: '40px', fontFamily: FONT, fontStyle: 'bold', color: elemColors.light || '#ffffff'
            }).setDepth(203));

            // 右側：名字
            panelElements.push(this.add.text(infoX, rowY - rowH*0.06, char.name, {
                fontSize: '50px', fontFamily: FONT, color: char.unlocked ? '#ffffff' : '#555555',
                fontStyle: 'bold'
            }).setDepth(203));

            // 右側：簡介
            const skill = ACTIVE_SKILLS[char.id] || ACTIVE_SKILLS.flora;
            panelElements.push(this.add.text(infoX, rowY + rowH*0.13, `隊長技：${skill.name}｜${skill.detail}`, {
                fontSize: '34px', fontFamily: FONT, color: '#cbd6d0',
                wordWrap: { width: W - infoX - 50 }
            }).setDepth(203));

            // 右側：隊伍狀態與操作。隊長和上陣是兩個不同概念。
            if (char.unlocked) {
                panelElements.push(this.add.text(infoX, rowY + rowH*0.36,
                    isLeader ? '隊長 · 上陣中' : (isInParty ? '上陣中' : '待命'), {
                    fontSize: '40px', fontFamily: FONT, fontStyle: 'bold',
                    color: isLeader ? '#ffd700' : (isInParty ? '#8ff0bc' : '#8ba098')
                }).setDepth(203));

                const makeAction = (x, label, color, action) => {
                    const button = this.add.text(x, rowY + rowH*0.36, label, {
                        fontSize: '34px', fontFamily: FONT, fontStyle: 'bold', color,
                        backgroundColor: '#091713', padding: { x: 18, y: 10 }
                    }).setOrigin(0.5, 0).setDepth(204).setInteractive({ useHandCursor: true });
                    button.on('pointerdown', action);
                    panelElements.push(button);
                };
                const reopen = () => {
                    panelElements.forEach(el => { if (el?.destroy) el.destroy(); });
                    this.hideDOMForPanel();
                    this.showCharacterSelect();
                };
                if (!isInParty) {
                    makeAction(W - 170, '加入隊伍', '#8ff0bc', () => {
                        const result = this.charManager.setPartyMember(char.id, true);
                        if (!result.ok && result.reason === 'full') {
                            this.showNotification(`隊伍最多 ${partyLimit} 人，請先撤下一名隊員。`);
                            return;
                        }
                        reopen();
                    });
                } else if (!isLeader) {
                    makeAction(W - 330, '設為隊長', '#ffe58a', () => {
                        this.charManager.selectCharacter(char.id);
                        reopen();
                    });
                    makeAction(W - 105, '撤下', '#f0aaa2', () => {
                        this.charManager.setPartyMember(char.id, false);
                        reopen();
                    });
                }
            } else {
                panelElements.push(this.add.text(infoX, rowY + rowH*0.36, `解鎖費用  ${char.unlockCost}`, {
                    fontSize: '40px', fontFamily: FONT, fontStyle: 'bold', color: '#ffd700'
                }).setDepth(203));
            }

            // 未解鎖角色維持整列可點；已解鎖角色改用明確的隊伍操作鍵。
            if (!char.unlocked) {
                rowBg.setInteractive({ useHandCursor: true });
                rowBg.on('pointerdown', () => {
                    const playerGold = this.charManager.getGold();
                    const cost = char.unlockCost;
                    
                    if (playerGold >= cost) {
                        // 足夠金幣，顯示確認對話
                        this.showUnlockConfirm(char, panelElements);
                    } else {
                        // 金幣不足
                        this.showNotification(`💰 金幣不足！\n需要 ${cost}，目前有 ${playerGold}`);
                    }
                });
                rowBg.on('pointerover', () => rowBg.setFillStyle(0x1b4437, 1));
                rowBg.on('pointerout',  () => rowBg.setFillStyle(0x10251f, 0.98));
            }
        });

        // 關閉按鈕
        // Phaser 關閉按鈕（桌面用）
        // Phaser 關閉按鈕（隱形，桌面 pointerdown 備用；手機由 DOM closeBtn 處理）
        const closeBtn = this.add.text(cx, H * 0.962, '✕ 關閉', {
            fontSize: '52px', fontFamily: FONT, color: '#ffffff',
            backgroundColor: '#3a3a5a', padding: { x: 80, y: 24 }
        }).setOrigin(0.5).setDepth(202).setInteractive({ useHandCursor: true }).setAlpha(0);
        panelElements.push(closeBtn);
        closeBtn.on('pointerdown', closeAll);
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
        const listPanelBottom = isCompact ? H - 540 : H - 410;
        const listPanel = this.add.rectangle(cx, (listPanelTop + listPanelBottom) / 2,
            W - 70, listPanelBottom - listPanelTop, 0x071715, 0.94)
            .setStrokeStyle(2, 0x55766a, 0.65).setDepth(201);
        panelElements.push(listPanel);

        const emptyHint = this.add.text(cx, (listPanelTop + listPanelBottom) / 2, '開始遊戲後，\n每個練習過的單字都會記錄在這裡', {
            fontSize: '44px', fontFamily: F, color: UI_THEME.muted, align: 'center', lineSpacing: 18
        }).setOrigin(0.5).setDepth(202);
        panelElements.push(emptyHint);

        const pageText = this.add.text(cx, H - 475, '', {
            fontSize: '32px', fontFamily: F, color: UI_THEME.textSoft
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

        const prevBtn = this.add.text(cx - 245, H - 385, '‹  上一頁', {
            fontSize: '38px', fontFamily: DISPLAY_FONT, color: UI_THEME.text,
            backgroundColor: '#173a30', padding: { x: 42, y: 20 }
        }).setOrigin(0.5).setDepth(202).setInteractive({ useHandCursor: true });
        const nextBtn = this.add.text(cx + 245, H - 385, '下一頁  ›', {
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
