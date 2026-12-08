// ============================================
// 英文單字魔法師 - Match-3 棋盤系統
// ============================================

class Match3Board {
    constructor(scene, x, y, config = {}) {
        this.scene = scene;
        this.boardX = x;
        this.boardY = y;
        
        // 棋盤設定
        this.ROWS = config.rows || 6;
        this.COLS = config.cols || 6;
        this.GEM_SIZE = config.cellSize || 124;
        this.BOARD_ACCENT = config.accent || 0x739a7d;
        this.BOARD_BASE = config.baseColor || 0x091c15;
        this.BOARD_TILE = config.tileColor || 0x194734;
        
        // 5 種一般寶石屬性
        this.GEM_TYPES = [
            { type: 'fire',  color: 0xff4444, emoji: '🔥', element: 'fire'  },
            { type: 'water', color: 0x4488ff, emoji: '💧', element: 'water' },
            { type: 'grass', color: 0x44ff44, emoji: '🌿', element: 'wood'  },
            { type: 'dark',  color: 0x9944ff, emoji: '🌑', element: 'dark'  },
            { type: 'light', color: 0xffffff, emoji: '💡', element: 'light' }
        ];
        
        // 特殊寶石類型（不在 GEM_TYPES 主陣列中，獨立管理）
        this.SPECIAL_GEM_TYPES = {
            lightning: { type: 'lightning', color: 0xffff00, emoji: '⚡', isSpecial: true },
            bomb: { type: 'bomb', color: 0xff6600, emoji: '💣', isSpecial: true }
        };
        
        // 一般寶石數量（用於隨機生成時排除特殊寶石）
        this.NORMAL_GEM_COUNT = this.GEM_TYPES.length;
        
        // 棋盤二維陣列
        this.grid = [];
        
        // 選中的寶石
        this.selectedGem = null;
        
        // 交換動畫鎖
        this.isSwapping = false;
        this.isMatching = false;
        
        // 安全解鎖計時器（保底：避免任何情況下永久卡住）
        this._lockWatchdog = null;
        
        // 消除計數（用於題目）
        this.lastMatchCount = 0;

        // 特效會依裝置自動降級，也可在暫停選單手動切換。
        this.effectsMode = localStorage.getItem('match3Effects') ||
            ((window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
              navigator.connection?.saveData ||
              (navigator.deviceMemory && navigator.deviceMemory <= 4)) ? 'compact' : 'full');
        this._hintEvent = null;
        this._selectionFx = [];

        // 連鎖累計（由 processMatches 初始化）
        this._chainCount   = 0;
        this._chainTotalMatched = 0;
        this._chainAllGems = [];
        this._chainAllMatches = [];
        
        // 延遲建立棋盤（等 Phaser 完全初始化）
        this.scene.time.delayedCall(100, () => {
            this.createBoard();
            this.setupSceneInput();
        });
    }

    // 在 scene 層追蹤 pointer，解決手機滑動偵測失靈
    setupSceneInput() {
        // 所有滑鼠與觸控都統一走 Phaser pointer，避免同一手勢被處理兩次。
        this._pointerMoveHandler = (pointer) => {
            if (!pointer.isDown || !this.selectedGem || this.isSwapping || this.isMatching || this.disabled) return;
            this._handleMove(pointer.x, pointer.y);
        };

        this._pointerUpHandler = () => {
            this._handleUp();
        };

        this.scene.input.on('pointermove', this._pointerMoveHandler);
        this.scene.input.on('pointerup', this._pointerUpHandler);
        this.scene.input.on('pointerupoutside', this._pointerUpHandler);
    }

    _handleMove(x, y) {
        const gem = this.selectedGem;
        const startX = gem.getData('dragStartX');
        const startY = gem.getData('dragStartY');
        if (startX === undefined) return;

        const dx = x - startX;
        const dy = y - startY;
        this._emitDragTrail(x, y, gem);
        // Phaser 已把滑鼠與觸控座標換算為設計座標；使用相對格寬門檻，
        // 避免手機上輕微手指晃動被誤判為交換。
        const threshold = Math.max(24, this.GEM_SIZE * 0.14);

        if (Math.abs(dx) > threshold || Math.abs(dy) > threshold) {
            this._cancelHint();
            gem.setData('isDragging', true);
            let targetRow = gem.gemData.row;
            let targetCol = gem.gemData.col;

            if (Math.abs(dx) > Math.abs(dy)) {
                targetCol += dx > 0 ? 1 : -1;
            } else {
                targetRow += dy > 0 ? 1 : -1;
            }

            this._resetGemVisual(gem);
            this.selectedGem = null;
            if (this.isValidPosition(targetRow, targetCol)) {
                this.swapGems(gem, this.grid[targetRow][targetCol]);
            }
        }
    }

    _handleUp() {
        if (this.selectedGem) {
            this._resetGemVisual(this.selectedGem);
            this.selectedGem.setData('isDragging', false);
            this.selectedGem = null;
        }
        this._scheduleHint();
    }

    _resetGemVisual(gem) {
        if (!gem) return;
        if (!gem.gemData?.isSpecial && gem.setDisplaySize) {
            const size = this.GEM_SIZE - 12;
            gem.setDisplaySize(size, size);
        }
        if (gem.clearTint) gem.clearTint();
        if (gem.setAlpha) gem.setAlpha(0.96);
        this._clearSelectionFeedback();
    }

    _showSelectionFeedback(gem) {
        this._clearSelectionFeedback();
        if (!gem) return;
        // 3D 光環脈衝（若未啟用 WebGL 則安全退回 2D）
        window.ThreeVFX?.playGemSelectPulse(this.scene, gem.gemData?.type || 'light', gem.x, gem.y, this.GEM_SIZE);
        const ring = this.scene.add.circle(gem.x, gem.y, this.GEM_SIZE * 0.40, 0xe8fff1, 0.08)
            .setStrokeStyle(5, 0xb8ffd0, 0.95).setDepth(5);
        this.scene.tweens.add({
            targets: ring, scale: { from: 0.88, to: 1.08 }, alpha: { from: 0.9, to: 0.32 },
            duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut'
        });
        this._selectionFx.push(ring);

        // 四個相鄰方向只給低調落點提示，不遮住寶石圖案。
        [[0,-1],[1,0],[0,1],[-1,0]].forEach(([dc, dr]) => {
            const row = gem.gemData.row + dr;
            const col = gem.gemData.col + dc;
            if (!this.isValidPosition(row, col)) return;
            const x = this.boardX + col * this.GEM_SIZE + this.GEM_SIZE / 2;
            const y = this.boardY + row * this.GEM_SIZE + this.GEM_SIZE / 2;
            const dot = this.scene.add.circle(x, y, 10, 0xd7ffe4, 0.72).setDepth(5);
            this._selectionFx.push(dot);
        });
    }

    _emitDragTrail(x, y, gem) {
        if (this.effectsMode !== 'full') return;
        const now = performance.now();
        if (this._lastTrailAt && now - this._lastTrailAt < 48) return;
        this._lastTrailAt = now;
        if (window.ThreeVFX?.playDragSpark(this.scene, gem.gemData?.type || 'light', x, y)) {
            return;
        }
        const mote = this.scene.add.circle(x, y, 7, gem.gemData?.color || 0xffffff, 0.58).setDepth(7);
        this.scene.tweens.add({
            targets: mote, alpha: 0, scale: 0.2, duration: 240,
            ease: 'Sine.easeOut', onComplete: () => mote.destroy()
        });
    }

    _clearSelectionFeedback() {
        (this._selectionFx || []).forEach(fx => {
            if (fx?.active) {
                this.scene.tweens.killTweensOf(fx);
                fx.destroy();
            }
        });
        this._selectionFx = [];
    }

    createBoard() {
        const totalW = this.COLS * this.GEM_SIZE;
        const totalH = this.ROWS * this.GEM_SIZE;

        const bgG = this.scene.add.graphics().setDepth(1);
        bgG.fillStyle(this.BOARD_BASE, 0.62);
        bgG.fillRoundedRect(this.boardX, this.boardY, totalW, totalH, 16);
        // 中央柔和魔法光暈，增加立體景深
        bgG.fillStyle(this.BOARD_ACCENT, 0.08);
        bgG.fillEllipse(this.boardX + totalW / 2, this.boardY + totalH / 2, totalW * 0.82, totalH * 0.78);

        const hexToRgb = (hex) => ({
            r: (hex >> 16) & 0xff,
            g: (hex >> 8) & 0xff,
            b: hex & 0xff
        });
        const makeSlotTexture = (key, isEven) => {
            if (this.scene.textures.exists(key)) return;
            const size = this.GEM_SIZE;
            const canvasTex = this.scene.textures.createCanvas(key, size, size);
            const ctx = canvasTex.getContext();
            const pad = 6;
            const w = size - pad * 2;
            const r = 20;
            const base = hexToRgb(this.BOARD_BASE);
            const tile = hexToRgb(this.BOARD_TILE);
            const acc = hexToRgb(this.BOARD_ACCENT);

            const roundRectPath = (x, y, rw, rh, rad) => {
                ctx.beginPath();
                ctx.moveTo(x + rad, y);
                ctx.lineTo(x + rw - rad, y);
                ctx.quadraticCurveTo(x + rw, y, x + rw, y + rad);
                ctx.lineTo(x + rw, y + rh - rad);
                ctx.quadraticCurveTo(x + rw, y + rh, x + rw - rad, y + rh);
                ctx.lineTo(x + rad, y + rh);
                ctx.quadraticCurveTo(x, y + rh, x, y + rh - rad);
                ctx.lineTo(x, y + rad);
                ctx.quadraticCurveTo(x, y, x + rad, y);
                ctx.closePath();
            };

            // 1. 下右斜角外緣高光（營造凹槽下沉感）
            roundRectPath(pad + 1, pad + 1.5, w, w, r);
            ctx.strokeStyle = `rgba(${acc.r}, ${acc.g}, ${acc.b}, ${isEven ? 0.34 : 0.22})`;
            ctx.lineWidth = 2.5;
            ctx.stroke();

            // 2. 凹槽本體斜向深淺漸層
            ctx.save();
            roundRectPath(pad, pad, w, w, r);
            ctx.clip();

            const grad = ctx.createLinearGradient(pad, pad, pad + w, pad + w);
            if (isEven) {
                grad.addColorStop(0, `rgba(2, 7, 5, 0.84)`);
                grad.addColorStop(0.45, `rgba(${tile.r}, ${tile.g}, ${tile.b}, 0.64)`);
                grad.addColorStop(1, `rgba(${Math.min(255, tile.r + 24)}, ${Math.min(255, tile.g + 28)}, ${Math.min(255, tile.b + 24)}, 0.72)`);
            } else {
                grad.addColorStop(0, `rgba(1, 5, 4, 0.90)`);
                grad.addColorStop(0.55, `rgba(${base.r}, ${base.g}, ${base.b}, 0.74)`);
                grad.addColorStop(1, `rgba(${tile.r}, ${tile.g}, ${tile.b}, 0.56)`);
            }
            ctx.fillStyle = grad;
            ctx.fillRect(pad, pad, w, w);

            // 3. 中央微弱魔法聚光
            const radGrad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, w * 0.46);
            radGrad.addColorStop(0, `rgba(${acc.r}, ${acc.g}, ${acc.b}, ${isEven ? 0.16 : 0.09})`);
            radGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = radGrad;
            ctx.fillRect(pad, pad, w, w);

            // 4. 上左內緣深陰影（最關鍵的 3D 凹槽深度）
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
            ctx.lineWidth = 8;
            roundRectPath(pad + 3, pad + 4, w + 2, w + 2, r);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
            ctx.lineWidth = 4;
            roundRectPath(pad + 2, pad + 3, w, w, r);
            ctx.stroke();

            ctx.restore();

            // 5. 細緻外框邊線
            roundRectPath(pad, pad, w, w, r);
            ctx.strokeStyle = `rgba(${acc.r}, ${acc.g}, ${acc.b}, ${isEven ? 0.26 : 0.16})`;
            ctx.lineWidth = 1.5;
            ctx.stroke();

            canvasTex.refresh();
        };

        const evenKey = `board_slot_e_${this.BOARD_BASE}_${this.BOARD_TILE}_${this.BOARD_ACCENT}`;
        const oddKey = `board_slot_o_${this.BOARD_BASE}_${this.BOARD_TILE}_${this.BOARD_ACCENT}`;
        makeSlotTexture(evenKey, true);
        makeSlotTexture(oddKey, false);

        const slotImages = [];
        for (let row = 0; row < this.ROWS; row++) {
            for (let col = 0; col < this.COLS; col++) {
                const cx = this.boardX + col * this.GEM_SIZE + this.GEM_SIZE / 2;
                const cy = this.boardY + row * this.GEM_SIZE + this.GEM_SIZE / 2;
                const key = (row + col) % 2 === 0 ? evenKey : oddKey;
                slotImages.push(this.scene.add.image(cx, cy, key).setDepth(2));
            }
        }
        this._boardGraphics = [bgG, ...slotImages];

        for (let row = 0; row < this.ROWS; row++) {
            this.grid[row] = [];
            for (let col = 0; col < this.COLS; col++) {
                this.grid[row][col] = null;
            }
        }
        
        let attempts = 0;
        const buildBoard = () => {
            for (let row = 0; row < this.ROWS; row++) {
                for (let col = 0; col < this.COLS; col++) {
                    if (this.grid[row][col]) {
                        this.grid[row][col].destroy();
                        this.grid[row][col] = null;
                    }
                }
            }
            for (let row = 0; row < this.ROWS; row++) {
                for (let col = 0; col < this.COLS; col++) {
                    let gemType;
                    do {
                        gemType = Phaser.Math.Between(0, this.NORMAL_GEM_COUNT - 1);
                    } while (this.wouldCreateMatch(row, col, gemType));
                    this.createGem(row, col, gemType);
                }
            }
            const matches = this.findMatches();
            attempts++;
            if (matches.length > 0 && attempts < 10) {
                console.warn(`[Board] 初始盤仍有三連，第 ${attempts} 次重建...`);
                buildBoard();
            }
        };
        buildBoard();
    }

    createGem(row, col, gemType, specialType = null) {
        const x = this.boardX + col * this.GEM_SIZE + this.GEM_SIZE / 2;
        const y = this.boardY + row * this.GEM_SIZE + this.GEM_SIZE / 2;
        
        let gemData, emoji, isSpecial = false;
        
        if (specialType && this.SPECIAL_GEM_TYPES[specialType]) {
            gemData = this.SPECIAL_GEM_TYPES[specialType];
            emoji = gemData.emoji;
            isSpecial = true;
        } else {
            gemData = this.GEM_TYPES[gemType];
            emoji = gemData.emoji;
        }
        
        const imgKey = specialType || gemData.type;
        let gem;
        if (this.scene.textures.exists(imgKey)) {
            gem = this.scene.add.image(x, y, imgKey)
                .setDisplaySize(this.GEM_SIZE - 12, this.GEM_SIZE - 12)
                .setOrigin(0.5)
                .setDepth(3)
                .setAlpha(0.96)
                .setInteractive({ useHandCursor: true });
            gem.setText = () => {};
            gem.text = emoji;
        } else {
            gem = this.scene.add.text(x, y, emoji, {
                fontSize: '40px'
            }).setOrigin(0.5).setDepth(3).setInteractive({ useHandCursor: true });
        }
        
        gem.gemData = {
            row: row,
            col: col,
            type: gemData.type,
            element: gemData.element || gemData.type,
            color: gemData.color,
            gemType: gemType,
            isSpecial: isSpecial,
            specialType: specialType
        };
        
        if (isSpecial) {
            const baseSize = this.GEM_SIZE - 12;
            this.scene.tweens.add({
                targets: gem,
                displayWidth: baseSize * 1.15,
                displayHeight: baseSize * 1.15,
                duration: 600,
                yoyo: true,
                repeat: -1,
                ease: 'Sine.easeInOut'
            });
        } else if (this.effectsMode === 'full' && ((row * this.COLS + col) % 4 === 0)) {
            // 少量寶石做呼吸流光；避免 56 顆全部 tween 造成手機負擔。
            this.scene.tweens.add({
                targets: gem, alpha: { from: 0.90, to: 1 },
                duration: 1500 + ((row + col) % 4) * 180,
                delay: (row * 90 + col * 45), yoyo: true, repeat: -1,
                ease: 'Sine.easeInOut'
            });
        }
        
        gem.on('pointerdown', (pointer) => this.onGemPointerDown(gem, pointer));
        this.grid[row][col] = gem;
        
        return gem;
    }

    // 檢查是否會產生匹配（用於初始化時避免）
    wouldCreateMatch(row, col, gemType) {
        const getType = (r, c) => {
            if (r < 0 || r >= this.ROWS || c < 0 || c >= this.COLS) return -1;
            return this.grid[r]?.[c]?.gemData?.gemType ?? -1;
        };

        if (getType(row, col-2) === gemType && getType(row, col-1) === gemType) return true;
        if (getType(row, col-1) === gemType && getType(row, col+1) === gemType) return true;
        if (getType(row, col+1) === gemType && getType(row, col+2) === gemType) return true;
        if (getType(row-2, col) === gemType && getType(row-1, col) === gemType) return true;
        if (getType(row-1, col) === gemType && getType(row+1, col) === gemType) return true;
        if (getType(row+1, col) === gemType && getType(row+2, col) === gemType) return true;

        return false;
    }

    onGemPointerDown(gem, pointer) {
        if (this.isSwapping || this.isMatching || this.disabled) return;
        this._cancelHint();
        if (typeof SFX !== 'undefined') SFX.gemSelect();
        const size = this.GEM_SIZE - 12;
        if (!gem.gemData?.isSpecial) gem.setDisplaySize(size * 1.10, size * 1.10);
        if (gem.setTint) gem.setTint(0xf1fff5);
        if (gem.setAlpha) gem.setAlpha(1);
        gem.setData('dragStartX', pointer.x);
        gem.setData('dragStartY', pointer.y);
        gem.setData('isDragging', false);
        this.selectedGem = gem;
        this._showSelectionFeedback(gem);
    }

    forceUnlock() {
        this.isSwapping = false;
        this.isMatching = false;
        this.disabled = false;
        this._resetChainState();
        if (this._lockWatchdog) {
            this._lockWatchdog.remove();
            this._lockWatchdog = null;
        }
        this._scheduleHint();
    }

    disable() {
        this.disabled = true;
        this._resetGemVisual(this.selectedGem);
        this.selectedGem = null;
        this._cancelHint();
    }

    enable() {
        this.disabled = false;
        this._scheduleHint();
    }

    _startWatchdog() {
        if (this._lockWatchdog) this._lockWatchdog.remove();
        this._lockWatchdog = this.scene.time.delayedCall(3000, () => {
            if (this.isSwapping || this.isMatching) {
                console.warn('[Board] Watchdog: 強制解鎖！');
                this.forceUnlock();
                this.scene.events.emit('turnEnded');
            }
            this._lockWatchdog = null;
        });
    }

    swapGems(gem1, gem2, isRevert = false) {
        if (this.isSwapping) return;
        this.isSwapping = true;
        this._startWatchdog();
        this._resetGemVisual(gem1);
        this._resetGemVisual(gem2);
        
        const row1 = gem1.gemData.row;
        const col1 = gem1.gemData.col;
        const row2 = gem2.gemData.row;
        const col2 = gem2.gemData.col;
        
        this.grid[row1][col1] = gem2;
        this.grid[row2][col2] = gem1;
        
        gem1.gemData.row = row2;
        gem1.gemData.col = col2;
        gem2.gemData.row = row1;
        gem2.gemData.col = col1;
        
        const x1 = this.boardX + gem1.gemData.col * this.GEM_SIZE + this.GEM_SIZE / 2;
        const y1 = this.boardY + gem1.gemData.row * this.GEM_SIZE + this.GEM_SIZE / 2;
        const x2 = this.boardX + gem2.gemData.col * this.GEM_SIZE + this.GEM_SIZE / 2;
        const y2 = this.boardY + gem2.gemData.row * this.GEM_SIZE + this.GEM_SIZE / 2;

        let remainingSwaps = 2;
        const onSwapComplete = () => {
            remainingSwaps--;
            if (remainingSwaps > 0) return;

            const clearWatchdog = () => {
                if (this._lockWatchdog) { this._lockWatchdog.remove(); this._lockWatchdog = null; }
            };

            if (!isRevert) {
                const gem1Special = gem1.gemData?.isSpecial;
                const gem2Special = gem2.gemData?.isSpecial;
                
                if (gem1Special || gem2Special) {
                    this.isSwapping = false;
                    clearWatchdog();
                    this.isMatching = true;
                    this.activateSpecialGems([gem1, gem2].filter(g => g.gemData?.isSpecial));
                    return;
                }
                
                const matches = this.findMatches();

                if (matches.length > 0) {
                    this.lastMatchCount = matches.length;
                    this.isSwapping = false;
                    clearWatchdog();
                    this.processMatches(matches);
                } else {
                    this._showInvalidSwapFeedback(gem1, gem2);
                    this.isSwapping = false;
                    clearWatchdog();
                    this.swapGems(gem2, gem1, true);
                }
            } else {
                this.isSwapping = false;
                clearWatchdog();
            }
        };

        this.scene.tweens.add({
            targets: gem1, x: x1, y: y1, duration: 200,
            ease: 'Sine.easeInOut', onComplete: onSwapComplete
        });
        this.scene.tweens.add({
            targets: gem2, x: x2, y: y2, duration: 200,
            ease: 'Sine.easeInOut', onComplete: onSwapComplete
        });
    }

    _showInvalidSwapFeedback(gem1, gem2) {
        if (typeof SFX !== 'undefined' && SFX.invalidSwap) SFX.invalidSwap();
        [gem1, gem2].forEach((gem, index) => {
            if (!gem?.active) return;
            gem.setTint?.(0xff7777);
            this.scene.tweens.add({
                targets: gem,
                angle: index === 0 ? -7 : 7,
                duration: 65, yoyo: true, repeat: 2,
                onComplete: () => { gem.setAngle(0); gem.clearTint?.(); }
            });
        });
        this.scene.events.emit('invalidSwap');
    }

    isValidPosition(row, col) {
        return row >= 0 && row < this.ROWS && col >= 0 && col < this.COLS;
    }

    // ============================================================
    // findMatches — 重寫：完整雙向掃描 + L/T 形偵測 + 連通分群
    // ============================================================
    findMatches() {
        const positions = [];   // [{row, col, type}]
        const seen      = new Set();

        const add = (r, c, t) => {
            const k = `${r},${c}`;
            if (!seen.has(k)) { seen.add(k); positions.push({ row: r, col: c, type: t }); }
        };

        // 橫向全線段
        for (let row = 0; row < this.ROWS; row++) {
            let col = 0;
            while (col < this.COLS) {
                const gem = this.grid[row][col];
                if (!gem || gem.gemData?.isSpecial || gem.gemData?.gemType === undefined) {
                    col++; continue;
                }
                const type = gem.gemData.gemType;
                let len = 1;
                while (col + len < this.COLS) {
                    const n = this.grid[row][col + len];
                    if (!n || n.gemData?.isSpecial || n.gemData?.gemType !== type) break;
                    len++;
                }
                if (len >= 3) for (let i = 0; i < len; i++) add(row, col + i, type);
                col += len;
            }
        }

        // 縱向全線段
        for (let col = 0; col < this.COLS; col++) {
            let row = 0;
            while (row < this.ROWS) {
                const gem = this.grid[row][col];
                if (!gem || gem.gemData?.isSpecial || gem.gemData?.gemType === undefined) {
                    row++; continue;
                }
                const type = gem.gemData.gemType;
                let len = 1;
                while (row + len < this.ROWS) {
                    const n = this.grid[row + len]?.[col];
                    if (!n || n.gemData?.isSpecial || n.gemData?.gemType !== type) break;
                    len++;
                }
                if (len >= 3) for (let i = 0; i < len; i++) add(row + i, col, type);
                row += len;
            }
        }

        if (positions.length < 3) return [];

        // 建立位置→類型映射，準備 L/T 交叉偵測
        const gridMap = {};
        positions.forEach(({ row, col, type }) => {
            const k = `${row},${col}`;
            if (!gridMap[k]) gridMap[k] = [];
            gridMap[k].push(type);
        });

        // 貪心連通分群：同 type 的4-連通格為一個 match 群
        const visited = new Set();
        const groups  = [];
        const key = (r, c) => `${r},${c}`;
        const neighbors = [[0,1],[0,-1],[1,0],[-1,0]];

        positions.forEach(({ row, col, type }) => {
            const k = key(row, col);
            if (visited.has(k)) return;
            const group = [];
            const stack = [[row, col]];
            visited.add(k);
            while (stack.length) {
                const [r, c] = stack.pop();
                group.push({ row: r, col: c });
                neighbors.forEach(([dr, dc]) => {
                    const nk = key(r + dr, c + dc);
                    if (!visited.has(nk) && gridMap[nk]?.includes(type)) {
                        visited.add(nk);
                        stack.push([r + dr, c + dc]);
                    }
                });
            }
            if (group.length >= 3) {
                const gems = group.map(({ row, col }) => this.grid[row]?.[col]).filter(Boolean);
                if (gems.length >= 3) groups.push(gems);
            }
        });

        return groups;
    }

    // ============================================================
    // processMatches — 連鎖消除入口（所有消除統一走這裡）
    // ============================================================
    processMatches(matches) {
        this.isMatching = true;
        if (typeof SFX !== 'undefined') SFX.gemMatch(matches[0]?.length || 3);
        this.scene.events.emit('matchStarted');
        
        // 初始化連鎖累計（第一次消除時）
        if (this._chainCount === 0) {
            this._resetChainState();
            this._chainCount = 1;
        }
        
        this._processChainStep(matches);
    }
    
    _processChainStep(matches) {
        let totalMatched = 0;
        const allMatchedGems = [];
        
        const uniqueMatchedGems = new Set();
        matches.forEach(match => match.forEach(gem => uniqueMatchedGems.add(gem)));
        allMatchedGems.push(...uniqueMatchedGems);
        totalMatched = allMatchedGems.length;
        
        this._chainTotalMatched += totalMatched;
        this._chainAllGems.push(...allMatchedGems);
        this._chainAllMatches.push(...matches);
        
        console.log(`[Board] 第 ${this._chainCount} 連鎖：消除 ${totalMatched} 顆（累計 ${this._chainTotalMatched}）`);
        
        if (this._chainCount >= 2) {
            this.scene.events.emit('chainCombo', { chainCount: this._chainCount });
            if (typeof SFX !== 'undefined') SFX.chain(this._chainCount);
        }
        
        // 計算特殊寶石生成
        let spawnSpecial = null;
        if (totalMatched === 4)      spawnSpecial = 'lightning';
        else if (totalMatched >= 5)  spawnSpecial = 'bomb';
        
        let specialRow = null, specialCol = null;
        if (spawnSpecial && allMatchedGems.length > 0) {
            const centerIdx = Math.floor(allMatchedGems.length / 2);
            specialRow = allMatchedGems[centerIdx].gemData.row;
            specialCol = allMatchedGems[centerIdx].gemData.col;
            this._showSpecialMatchSigil(allMatchedGems[centerIdx], spawnSpecial);
        }
        
        // 動畫真正完成後：清除 → 生成特殊寶石 → drop → fill → 連鎖檢查
        this._animateMatchedGems(allMatchedGems, () => {
            allMatchedGems.forEach(gem => {
                const { row, col } = gem.gemData;
                if (this.grid[row]?.[col] === gem) this.grid[row][col] = null;
                gem.destroy();
            });
            
            if (spawnSpecial && specialRow !== null && specialCol !== null) {
                console.log(`[Board] 生成特殊寶石：${spawnSpecial} @ (${specialRow}, ${specialCol})`);
                this.createGem(specialRow, specialCol, 0, spawnSpecial);
            }
            
            this._dropAndFillChain();
        });
    }

    _animateMatchedGems(gems, callback) {
        if (gems.length === 0) { callback(); return; }
        let remaining = gems.length;
        const finishOne = () => {
            remaining--;
            if (remaining === 0) callback();
        };
        gems.forEach(gem => {
            this._emitGemBurst(gem);
            const baseW = gem.displayWidth;
            const baseH = gem.displayHeight;
            this.scene.tweens.add({
                targets: gem,
                displayWidth: baseW * 1.14,
                displayHeight: baseH * 1.14,
                duration: 100,
                yoyo: true,
                ease: 'Sine.easeInOut',
                onComplete: () => {
                    this.scene.tweens.add({
                        targets: gem,
                        displayWidth: 0,
                        displayHeight: 0,
                        alpha: 0,
                        duration: 150,
                        ease: 'Back.easeIn',
                        onComplete: finishOne
                    });
                }
            });
        });
    }

    _emitGemBurst(gem) {
        if (!gem?.active) return;
        const color = gem.gemData?.color || 0xffffff;
        const type = gem.gemData?.type || 'light';
        if (window.ThreeVFX?.playGemBurst(this.scene, type, gem.x, gem.y)) {
            return;
        }
        const count = this.effectsMode === 'compact' ? 2 : 5;
        const symbols = { fire: '✦', water: '●', grass: '❧', dark: '◆', light: '✧' };
        for (let i = 0; i < count; i++) {
            const angle = (Math.PI * 2 * i / count) + Math.random() * 0.45;
            const radius = type === 'water' ? 7 : type === 'grass' ? 8 : 6;
            const particle = type === 'grass'
                ? this.scene.add.text(gem.x, gem.y, symbols[type], { fontSize: '28px', color: '#baffc8' }).setOrigin(0.5).setDepth(8)
                : this.scene.add.circle(gem.x, gem.y, radius, color, 0.92).setDepth(8).setBlendMode(Phaser.BlendModes.ADD);
            const distance = 45 + Math.random() * 42;
            this.scene.tweens.add({
                targets: particle,
                x: gem.x + Math.cos(angle) * distance,
                y: gem.y + Math.sin(angle) * distance + (type === 'water' ? 22 : 0),
                alpha: 0, scale: type === 'fire' ? 0.15 : 0.55,
                angle: type === 'grass' ? Phaser.Math.Between(-80, 80) : 0,
                duration: 300 + Math.random() * 180,
                ease: 'Sine.easeOut', onComplete: () => particle.destroy()
            });
        }
    }

    _showSpecialMatchSigil(gem, specialType) {
        if (!gem?.active) return;
        if (typeof SFX !== 'undefined' && SFX.specialCreate) SFX.specialCreate(specialType);
        if (window.ThreeVFX?.playSpecialSigil(this.scene, specialType, gem.x, gem.y)) {
            return;
        }
        const color = specialType === 'bomb' ? 0xffa43b : 0xfff18a;
        const ringCount = this.effectsMode === 'compact' ? 1 : 3;
        for (let i = 0; i < ringCount; i++) {
            const ring = this.scene.add.circle(gem.x, gem.y, 18 + i * 12, color, 0.08)
                .setStrokeStyle(4, color, 0.9).setDepth(9).setScale(0.25);
            this.scene.tweens.add({
                targets: ring, scale: 2.2 + i * 0.25, alpha: 0,
                angle: i % 2 ? 70 : -70, duration: 460 + i * 80,
                ease: 'Sine.easeOut', onComplete: () => ring.destroy()
            });
        }
    }
    
    // ============================================================
    // _dropAndFillChain — 統一時序：drop → fill → 檢查連鎖
    // 完全用 tween onComplete 鏈式觸發，無固定 delay
    // ============================================================
    _dropAndFillChain() {
        // Phase 1: drop
        this._runDropTweens(() => {
            // Phase 2: fill
            this._runFillNewGems(() => {
                // Phase 3: 連鎖檢查
                const newMatches = this.findMatches();
                if (newMatches.length > 0) {
                    this._chainCount++;
                    console.log(`[Board] 連鎖 ${this._chainCount}！`);
                    this._processChainStep(newMatches);
                } else {
                    console.log(`[Board] 連鎖結束：共 ${this._chainCount} 連鎖，累計消除 ${this._chainTotalMatched} 顆`);
                    this._finishResolution();
                }
            });
        });
    }

    // Phase 1: drop 動畫，全部完成後 callback
    _runDropTweens(callback) {
        let movingCount = 0;
        let completedCount = 0;
        const onComplete = () => {
            completedCount++;
            if (completedCount === movingCount) callback();
        };
        for (let col = 0; col < this.COLS; col++) {
            let emptySpaces = 0;
            for (let row = this.ROWS - 1; row >= 0; row--) {
                if (this.grid[row][col] === null) {
                    emptySpaces++;
                } else if (emptySpaces > 0) {
                    const gem = this.grid[row][col];
                    const newRow = row + emptySpaces;
                    this.grid[newRow][col] = gem;
                    this.grid[row][col] = null;
                    gem.gemData.row = newRow;
                    const targetY = this.boardY + newRow * this.GEM_SIZE + this.GEM_SIZE / 2;
                    movingCount++;
                    this.scene.tweens.add({
                        targets: gem,
                        y: targetY,
                        duration: 180,
                        ease: 'Bounce.easeOut',
                        onComplete
                    });
                }
            }
        }
        if (movingCount === 0) callback();
    }

    // Phase 2: fill 新寶石，全部落下後 callback
    _runFillNewGems(callback) {
        const newGems = [];
        for (let col = 0; col < this.COLS; col++) {
            const emptyRows = [];
            for (let row = 0; row < this.ROWS; row++) {
                if (this.grid[row][col] === null) emptyRows.push(row);
            }
            const emptyCount = emptyRows.length;
            for (let i = 0; i < emptyCount; i++) {
                const targetRow = emptyRows[i];
                let gemType;
                do {
                    gemType = Phaser.Math.Between(0, this.NORMAL_GEM_COUNT - 1);
                } while (this.wouldCreateMatchAfterFill(targetRow, col, gemType));
                const gem = this.createGem(targetRow, col, gemType);
                gem.y = this.boardY - (emptyCount - i) * this.GEM_SIZE;
                newGems.push(gem);
            }
        }
        if (newGems.length === 0) { callback(); return; }
        let completedCount = 0;
        newGems.forEach((gem, idx) => {
            const targetY = this.boardY + gem.gemData.row * this.GEM_SIZE + this.GEM_SIZE / 2;
            this.scene.tweens.add({
                targets: gem,
                y: targetY,
                duration: 230,
                delay: idx * 20,
                ease: 'Bounce.easeOut',
                onComplete: () => {
                    completedCount++;
                    if (completedCount === newGems.length) callback();
                }
            });
        });
    }

    // ============================================================
    // activateSpecialGem — 事件驅動，統一進 processMatches 鏈
    // ============================================================
    activateSpecialGem(gem) {
        this.activateSpecialGems([gem]);
    }

    activateSpecialGems(gems) {
        const roots = [...new Set(gems.filter(gem => gem?.gemData?.isSpecial))];
        if (roots.length === 0) {
            this.isMatching = false;
            return;
        }
        if (typeof SFX !== 'undefined' && SFX.specialActivate) {
            SFX.specialActivate(roots.length > 1 ? 'combo' : roots[0].gemData.specialType, roots.length);
        }

        this._resetChainState();
        const allAffected    = new Set();
        const allSpecialGems = [...roots];
        const processed      = new Set();

        while (allSpecialGems.length > 0) {
            const current = allSpecialGems.pop();
            if (!current?.gemData || processed.has(current)) continue;
            processed.add(current);

            const { row, col, specialType } = current.gemData;
            window.ThreeVFX?.playSpecialBlast(
                this.scene,
                specialType,
                current.x,
                current.y,
                this.boardX,
                this.boardX + this.COLS * this.GEM_SIZE
            );

            if (specialType === 'lightning') {
                for (let c = 0; c < this.COLS; c++) {
                    const t = this.grid[row][c];
                    if (t && !processed.has(t)) {
                        if (t.gemData?.isSpecial) allSpecialGems.push(t);
                        else allAffected.add(t);
                    }
                }
            } else if (specialType === 'bomb') {
                for (let r = row - 1; r <= row + 1; r++)
                    for (let c = col - 1; c <= col + 1; c++) {
                        if (this.isValidPosition(r, c)) {
                            const t = this.grid[r][c];
                            if (t && t !== current && !processed.has(t)) {
                                if (t.gemData?.isSpecial) allSpecialGems.push(t);
                                else allAffected.add(t);
                            }
                        }
                    }
            }

            if (this.grid[row]?.[col] === current) this.grid[row][col] = null;
        }

        allAffected.forEach(target => {
            if (!target.gemData) return;
            const { row, col } = target.gemData;
            if (this.grid[row]?.[col] === target) this.grid[row][col] = null;
        });

        const animationCount = processed.size + allAffected.size;
        let completedAnimations = 0;
        const finishAnimation = target => {
            target.destroy();
            completedAnimations++;
            if (completedAnimations === animationCount) this._dropAndFillChain();
        };

        processed.forEach(target => {
            this.scene.tweens.add({
                targets: target, scale: 2, alpha: 0, duration: 300,
                ease: 'Sine.easeOut',
                onComplete: () => finishAnimation(target)
            });
        });

        allAffected.forEach(target => {
            this.scene.tweens.add({
                targets: target, scale: 0, alpha: 0, duration: 200,
                ease: 'Back.easeIn',
                onComplete: () => finishAnimation(target)
            });
        });

        this.scene.events.emit('specialGemActivated', {
            type: roots.length > 1 ? 'combo' : roots[0].gemData.specialType,
            count: allAffected.size + processed.size,
            damageMultiplier: processed.size > 1 ? 3.0
                            : roots[0].gemData.specialType === 'bomb' ? 2.0 : 1.5
        });

        // 所有特殊消除動畫真正完成後才開始掉落與補充。
        if (animationCount === 0) this._dropAndFillChain();
    }

    _resetChainState() {
        this._chainCount = 0;
        this._chainTotalMatched = 0;
        this._chainAllGems = [];
        this._chainAllMatches = [];
    }

    _finishResolution() {
        const result = {
            count: this._chainTotalMatched,
            gems: [...this._chainAllGems],
            matches: [...this._chainAllMatches],
            chainCount: this._chainCount
        };

        // 特殊寶石若沒有帶出新的普通配對，不可重送上一回合的結果。
        if (result.count > 0) this.scene.events.emit('gemsMatched', result);

        this.isMatching = false;
        this._resetChainState();
        this._validateGridState();
        this._ensurePlayableBoard();
        this._scheduleHint();
    }

    _findHintMove() {
        for (let row = 0; row < this.ROWS; row++) {
            for (let col = 0; col < this.COLS; col++) {
                const a = this.grid[row]?.[col];
                if (!a) continue;
                for (const [dr, dc] of [[0, 1], [1, 0]]) {
                    const nr = row + dr, nc = col + dc;
                    if (!this.isValidPosition(nr, nc)) continue;
                    const b = this.grid[nr]?.[nc];
                    if (!b) continue;
                    if (a.gemData?.isSpecial || b.gemData?.isSpecial) return [a, b];

                    this.grid[row][col] = b; this.grid[nr][nc] = a;
                    const ar = a.gemData.row, ac = a.gemData.col;
                    const br = b.gemData.row, bc = b.gemData.col;
                    a.gemData.row = nr; a.gemData.col = nc;
                    b.gemData.row = row; b.gemData.col = col;
                    const valid = this.findMatches().length > 0;
                    this.grid[row][col] = a; this.grid[nr][nc] = b;
                    a.gemData.row = ar; a.gemData.col = ac;
                    b.gemData.row = br; b.gemData.col = bc;
                    if (valid) return [a, b];
                }
            }
        }
        return null;
    }

    _scheduleHint() {
        this._cancelHint();
        if (!this.scene?.time?.delayedCall || this.disabled || this.isMatching || this.isSwapping) return;
        this._hintEvent = this.scene.time.delayedCall(4800, () => {
            this._hintEvent = null;
            const hint = this._findHintMove();
            if (!hint) return;
            hint.forEach((gem, i) => {
                const baseW = gem.displayWidth;
                const baseH = gem.displayHeight;
                this.scene.tweens.add({
                    targets: gem, displayWidth: baseW * 1.08, displayHeight: baseH * 1.08, alpha: 1,
                    duration: 260, yoyo: true, repeat: 2, delay: i * 110,
                    ease: 'Sine.easeInOut',
                    onComplete: () => {
                        gem.setDisplaySize?.(baseW, baseH);
                        this._resetGemVisual(gem);
                    }
                });
            });
            this._scheduleHint();
        });
    }

    _cancelHint() {
        if (this._hintEvent) {
            this._hintEvent.remove();
            this._hintEvent = null;
        }
    }

    _ensurePlayableBoard() {
        // 單元測試與極端清理狀態可能只建立最小棋盤物件。
        if (!this.GEM_TYPES || !this.grid?.length || !this.scene?.tweens) return;
        if (this._findHintMove()) return;
        console.warn('[Board] 無可用步數，重新洗牌');
        let playable = false;
        for (let attempt = 0; attempt < 24 && !playable; attempt++) {
            this.grid.flat().forEach(g => {
                if (g && !g.gemData?.isSpecial) g.gemData.gemType = undefined;
            });
            for (let row = 0; row < this.ROWS; row++) {
                for (let col = 0; col < this.COLS; col++) {
                    const gem = this.grid[row]?.[col];
                    if (!gem || gem.gemData?.isSpecial) continue;
                    let gemType;
                    do {
                        gemType = Phaser.Math.Between(0, this.NORMAL_GEM_COUNT - 1);
                    } while (this.wouldCreateMatch(row, col, gemType));
                    const data = this.GEM_TYPES[gemType];
                    gem.gemData.gemType = gemType;
                    gem.gemData.type = data.type;
                    gem.gemData.color = data.color;
                    gem.gemData.element = data.element;
                }
            }
            playable = this.findMatches().length === 0 && !!this._findHintMove();
        }
        this.grid.flat().forEach(g => {
            if (!g || g.gemData?.isSpecial) return;
            if (this.scene.textures.exists(g.gemData.type)) g.setTexture(g.gemData.type);
            g.setAlpha?.(0.45);
            this.scene.tweens.add({ targets: g, alpha: 0.96, duration: 260 });
        });
        if (!playable) this.scene.time.delayedCall(80, () => this._ensurePlayableBoard());
    }

    _validateGridState() {
        const seen = new Set();
        let valid = true;
        for (let row = 0; row < this.ROWS; row++) {
            for (let col = 0; col < this.COLS; col++) {
                const gem = this.grid[row]?.[col];
                if (!gem || seen.has(gem) || gem.gemData?.row !== row || gem.gemData?.col !== col) {
                    valid = false;
                }
                if (gem) seen.add(gem);
            }
        }
        if (!valid) console.error('[Board] 棋盤狀態不同步，請重新整理遊戲');
        return valid;
    }

    // 填補時檢查是否會產生匹配
    wouldCreateMatchAfterFill(row, col, gemType) {
        const getType = (r, c) => {
            if (!this.isValidPosition(r, c)) return -1;
            const g = this.grid[r]?.[c];
            return g?.gemData?.gemType ?? -1;
        };

        let hCount = 1, i = 1;
        while (getType(row, col - i) === gemType) { hCount++; i++; }
        i = 1;
        while (getType(row, col + i) === gemType) { hCount++; i++; }
        if (hCount >= 3) return true;

        let vCount = 1;
        i = 1;
        while (getType(row - i, col) === gemType) { vCount++; i++; }
        i = 1;
        while (getType(row + i, col) === gemType) { vCount++; i++; }
        if (vCount >= 3) return true;

        return false;
    }

    calculateDamage(matchCount) {
        if (matchCount >= 5) return 70;
        if (matchCount >= 4) return 35;
        return 15;
    }

    getDominantGemType(matches) {
        const typeCount = {};
        matches.forEach(match => {
            match.forEach(gem => {
                const type = gem.gemData.type;
                typeCount[type] = (typeCount[type] || 0) + 1;
            });
        });
        let dominant = null, maxCount = 0;
        for (const [type, count] of Object.entries(typeCount)) {
            if (count > maxCount) { maxCount = count; dominant = type; }
        }
        return dominant;
    }

    destroy() {
        this._cancelHint();
        this._clearSelectionFeedback();
        if (this._pointerMoveHandler) this.scene.input.off('pointermove', this._pointerMoveHandler);
        if (this._pointerUpHandler) {
            this.scene.input.off('pointerup', this._pointerUpHandler);
            this.scene.input.off('pointerupoutside', this._pointerUpHandler);
        }
        for (let row = 0; row < this.ROWS; row++) {
            for (let col = 0; col < this.COLS; col++) {
                if (this.grid[row][col]) this.grid[row][col].destroy();
            }
        }
        if (this._boardGraphics) {
            this._boardGraphics.forEach(graphic => graphic?.destroy());
            this._boardGraphics = null;
        }
    }
}

window.Match3Board = Match3Board;
