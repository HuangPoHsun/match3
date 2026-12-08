// 英文單字魔法師：可攜式進度備份與安全還原
(function (global) {
    'use strict';

    const GAME_ID = 'english-word-mage';
    const SCHEMA_VERSION = 2;
    const RECOVERY_KEY = 'match3RecoveryBackup';
    const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
    const STORAGE_KEYS = Object.freeze([
        'characterData', 'stageProgress', 'wordLevel', 'wordMistakes', 'wordLearningProgress',
        'match3Difficulty', 'match3Effects', 'match3Muted', 'match3TutorialV2'
    ]);
    const JSON_KEYS = new Set([
        'characterData', 'stageProgress', 'wordMistakes', 'wordLearningProgress'
    ]);

    function getStorage(storage) {
        const target = storage || global.localStorage;
        if (!target) throw new Error('這個瀏覽器無法使用本機儲存空間。');
        return target;
    }

    function createExport(storage) {
        const target = getStorage(storage);
        const data = {};
        STORAGE_KEYS.forEach(key => {
            const value = target.getItem(key);
            if (value !== null) data[key] = value;
        });
        return {
            game: GAME_ID,
            version: SCHEMA_VERSION,
            exportedAt: new Date().toISOString(),
            data
        };
    }

    function validate(input) {
        const raw = typeof input === 'string' ? input : JSON.stringify(input);
        if (!raw || raw.length > MAX_IMPORT_BYTES) throw new Error('備份檔案無效或過大。');

        let payload;
        try {
            payload = typeof input === 'string' ? JSON.parse(input) : input;
        } catch (_error) {
            throw new Error('無法讀取備份檔案，請確認它是有效的 JSON。');
        }
        if (!payload || Array.isArray(payload) || typeof payload !== 'object') {
            throw new Error('備份資料格式不正確。');
        }
        if (payload.game !== GAME_ID) throw new Error('這不是「英文單字魔法師」的備份檔。');
        if (!Number.isInteger(payload.version) || payload.version < 1 || payload.version > SCHEMA_VERSION) {
            throw new Error('備份版本不受支援，請先更新遊戲。');
        }
        if (!payload.data || Array.isArray(payload.data) || typeof payload.data !== 'object') {
            throw new Error('備份內容不完整。');
        }

        const cleanData = {};
        Object.entries(payload.data).forEach(([key, value]) => {
            if (!STORAGE_KEYS.includes(key)) return;
            if (typeof value !== 'string') throw new Error(`欄位 ${key} 的格式不正確。`);
            if (JSON_KEYS.has(key)) {
                try {
                    const parsed = JSON.parse(value);
                    if (parsed === null || typeof parsed !== 'object') throw new Error();
                } catch (_error) {
                    throw new Error(`欄位 ${key} 已損壞。`);
                }
            }
            cleanData[key] = value;
        });
        return { ...payload, data: cleanData };
    }

    function restorePayload(payload, storage, createRecovery) {
        const target = getStorage(storage);
        const clean = validate(payload);
        if (createRecovery !== false) {
            target.setItem(RECOVERY_KEY, JSON.stringify(createExport(target)));
        }
        STORAGE_KEYS.forEach(key => target.removeItem(key));
        Object.entries(clean.data).forEach(([key, value]) => target.setItem(key, value));
        return Object.keys(clean.data).length;
    }

    function importExport(input, storage) {
        return restorePayload(input, storage, true);
    }

    function restoreRecovery(storage) {
        const target = getStorage(storage);
        const recovery = target.getItem(RECOVERY_KEY);
        if (!recovery) throw new Error('沒有可復原的匯入前進度。');
        const restored = restorePayload(recovery, target, false);
        target.removeItem(RECOVERY_KEY);
        return restored;
    }

    function reset(storage) {
        const target = getStorage(storage);
        STORAGE_KEYS.forEach(key => target.removeItem(key));
    }

    function download() {
        const payload = createExport();
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `english-word-mage-save-${payload.exportedAt.slice(0, 10)}.json`;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    global.Match3SaveManager = Object.freeze({
        gameId: GAME_ID,
        schemaVersion: SCHEMA_VERSION,
        recoveryKey: RECOVERY_KEY,
        storageKeys: STORAGE_KEYS,
        createExport,
        validate,
        importExport,
        restoreRecovery,
        reset,
        download
    });
})(typeof window !== 'undefined' ? window : globalThis);
