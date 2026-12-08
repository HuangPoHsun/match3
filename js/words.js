// ============================================
// 英文單字魔法師 - 單字題庫系統 v3（簡化版）
// 只保留兩種題型：看中文選英文 / 看英文選中文
// ============================================

class WordSystem {
    constructor() {
        this.wordBank = [];
        this.currentQuestion = null;
        this.correctCount = 0;
        this.wrongCount = 0;
        this.streak = 0;
        this.currentLevel = 1;
        this.recentWrong = [];
        this.learningProgress = this.loadLearningProgress();
        
        this.loadWordBank();
    }

    loadWordBank() {
        const savedLevel = localStorage.getItem('wordLevel');
        if (savedLevel) {
            this.currentLevel = parseInt(savedLevel);
        }

        this.wordBank = this.getBuiltInWords();
        this.activePool = this.wordBank;
        fetch('data/wordbank.json?v=20260822-44')
            .then(r => r.json())
            .then(data => {
                this.wordBank = data;
                // JSON 載完後重新套用難度過濾
                if (this.difficulty) this.setDifficulty(this.difficulty);
                else this.activePool = this.wordBank;
                console.log(`[WordSystem] 從 JSON 載入 ${this.wordBank.length} 個單字，難度等級：${this.currentLevel}`);
            })
            .catch(() => {
                console.warn('[WordSystem] 無法載入 wordbank.json，使用內建題庫');
                console.log(`[WordSystem] 內建題庫：${this.wordBank.length} 個單字`);
            });
    }

    getBuiltInWords() {
        // 內建備用題庫（當 wordbank.json 載入失敗時使用）
        return [
            {id: 1, word: "cat", meaning: "貓", level: 1, category: "animal"},
            {id: 2, word: "dog", meaning: "狗", level: 1, category: "animal"},
            {id: 3, word: "red", meaning: "紅色", level: 1, category: "color"},
            {id: 4, word: "blue", meaning: "藍色", level: 1, category: "color"},
            {id: 5, word: "green", meaning: "綠色", level: 1, category: "color"},
            {id: 6, word: "one", meaning: "一", level: 1, category: "number"},
            {id: 7, word: "two", meaning: "二", level: 1, category: "number"},
            {id: 8, word: "three", meaning: "三", level: 1, category: "number"},
            {id: 9, word: "apple", meaning: "蘋果", level: 1, category: "food"},
            {id: 10, word: "water", meaning: "水", level: 1, category: "food"},
            {id: 11, word: "sun", meaning: "太陽", level: 1, category: "nature"},
            {id: 12, word: "moon", meaning: "月亮", level: 1, category: "nature"},
            {id: 13, word: "fish", meaning: "魚", level: 1, category: "animal"},
            {id: 14, word: "bird", meaning: "鳥", level: 1, category: "animal"},
            {id: 15, word: "tree", meaning: "樹", level: 1, category: "nature"},
            {id: 16, word: "book", meaning: "書", level: 1, category: "school"},
            {id: 17, word: "house", meaning: "房子", level: 1, category: "home"},
            {id: 18, word: "yellow", meaning: "黃色", level: 1, category: "color"},
            {id: 19, word: "black", meaning: "黑色", level: 1, category: "color"},
            {id: 20, word: "white", meaning: "白色", level: 1, category: "color"},
            {id: 21, word: "mother", meaning: "母親", level: 1, category: "family"},
            {id: 22, word: "father", meaning: "父親", level: 1, category: "family"},
            {id: 23, word: "happy", meaning: "快樂的", level: 1, category: "personality"},
            {id: 24, word: "big", meaning: "大的", level: 1, category: "adjective"},
            {id: 25, word: "small", meaning: "小的", level: 1, category: "adjective"},
            {id: 26, word: "boy", meaning: "男孩", level: 1, category: "people"},
            {id: 27, word: "girl", meaning: "女孩", level: 1, category: "people"},
            {id: 28, word: "milk", meaning: "牛奶", level: 1, category: "food"},
            {id: 29, word: "egg", meaning: "蛋", level: 1, category: "food"},
            {id: 30, word: "pig", meaning: "豬", level: 1, category: "animal"}
        ];
    }

    // ============================================
    // 取得隨機單字
    // ============================================
    setDifficulty(difficulty) {
        // difficulty: 1=低年級(level 1), 2=高年級(level 1-2), 3=挑戰級(level 1-3)
        this.difficulty = difficulty || 1;
        const maxLevel = difficulty >= 3 ? 3 : difficulty >= 2 ? 2 : 1;
        this.activePool = this.wordBank.filter(w => (w.level || 1) <= maxLevel);
        if (this.activePool.length === 0) this.activePool = this.wordBank;
        console.log(`[WordSystem] 難度設定：${difficulty}，題庫 ${this.activePool.length} 個單字（level ≤ ${maxLevel}）`);
    }

    // 題庫雖然採累加制，但抽題必須真正反映強度：
    // 進階偏重 Level 2；挑戰則以 Level 3 為主，避免高難度仍大量出現基礎字。
    getWeightedTargetLevel(roll = Math.random()) {
        if (this.difficulty >= 3) {
            if (roll < 0.60) return 3;
            if (roll < 0.90) return 2;
            return 1;
        }
        if (this.difficulty >= 2) return roll < 0.65 ? 2 : 1;
        return 1;
    }

    getRandomWord() {
        // 使用已過濾的難度題庫，fallback 全庫
        const pool = (this.activePool && this.activePool.length > 0) ? this.activePool : this.wordBank;

        // 初始化已使用集合
        if (!this._usedWordIds) this._usedWordIds = new Set();
        if (!this._lastShownAt) this._lastShownAt = new Map();
        this._questionSequence = (this._questionSequence || 0) + 1;

        const rememberWord = (word) => {
            this._usedWordIds.add(word.id);
            this._lastShownAt.set(word.id, this._questionSequence);
            return word;
        };

        // 答錯字至少間隔 3 題再複習，避免立即背答案，也不再被「本輪已出題」規則擋住。
        if (this.recentWrong.length > 0 && Math.random() < 0.32) {
            const reviewableWrong = this.recentWrong.filter(w =>
                this._questionSequence - (this._lastShownAt.get(w.id) || 0) >= 4
            );
            if (reviewableWrong.length > 0) {
                const wrongWord = reviewableWrong[Math.floor(Math.random() * reviewableWrong.length)];
                const found = pool.find(w => w.id === wrongWord.id);
                if (found) {
                    return rememberWord(found);
                }
            }
        }

        // 跨次遊戲保留到期複習紀錄，讓收藏與練習形成真正的學習循環。
        const now = Date.now();
        const dueWords = pool.filter(word => {
            const progress = this.learningProgress[word.id];
            const lastShown = this._lastShownAt.get(word.id) || 0;
            return progress && progress.attempts > 0 && progress.nextReviewAt <= now
                && this._questionSequence - lastShown >= 6;
        });
        if (dueWords.length > 0 && Math.random() < 0.24) {
            return rememberWord(this.pickCategoryBalanced(dueWords));
        }

        // 先依難度權重選擇單字等級，再在該等級中平衡分類。
        const targetLevel = this.getWeightedTargetLevel();
        const targetPool = pool.filter(word => Number(word.level || 1) === targetLevel);
        const weightedPool = targetPool.length ? targetPool : pool;
        let unused = weightedPool.filter(word => !this._usedWordIds.has(word.id));

        // 單一等級用完時只重洗該級，不清掉其他級別的使用紀錄，才能維持設定權重。
        if (unused.length === 0) {
            weightedPool.forEach(word => this._usedWordIds.delete(word.id));
            unused = weightedPool;
            console.log(`[WordSystem] Level ${targetLevel} 單字已出現過，重新洗牌`);
        }

        return rememberWord(this.pickCategoryBalanced(unused));
    }

    // 先抽分類再抽單字，避免大型動詞分類壓縮其他主題的出題機會。
    pickCategoryBalanced(pool) {
        const groups = new Map();
        pool.forEach(word => {
            const category = word.category || 'other';
            if (!groups.has(category)) groups.set(category, []);
            groups.get(category).push(word);
        });
        const categories = [...groups.keys()];
        const category = categories[Math.floor(Math.random() * categories.length)];
        const words = groups.get(category);
        return words[Math.floor(Math.random() * words.length)];
    }

    // 明確重置（死亡 / 返回主畫面時呼叫）
    resetUsedWords() {
        this._usedWordIds = new Set();
        this._lastShownAt = new Map();
        this._questionSequence = 0;
        console.log('[WordSystem] 已重置出題紀錄');
    }

    // 取得所有出現過的單字統計（供收藏冊使用）
    getLearnedWords() {
        const now = Date.now();
        return this.wordBank
            .map(word => {
                const progress = this.learningProgress[String(word.id)];
                if (!progress || progress.attempts <= 0) return null;
                const accuracy = Math.round((progress.correct / progress.attempts) * 100);
                return {
                    ...word,
                    ...progress,
                    accuracy,
                    due: progress.nextReviewAt <= now,
                    mastered: progress.box >= 4 && accuracy >= 80,
                    weak: progress.wrong > progress.correct || (progress.wrong > 0 && progress.box <= 1)
                };
            })
            .filter(Boolean)
            .sort((a, b) => Number(b.due) - Number(a.due)
                || Number(b.weak) - Number(a.weak)
                || b.wrong - a.wrong
                || b.lastAnsweredAt - a.lastAnsweredAt);
    }

    getLearningSummary() {
        const learned = this.getLearnedWords();
        const attempts = learned.reduce((sum, word) => sum + word.attempts, 0);
        const correct = learned.reduce((sum, word) => sum + word.correct, 0);
        return {
            totalWords: this.wordBank.length,
            practiced: learned.length,
            mastered: learned.filter(word => word.mastered).length,
            due: learned.filter(word => word.due).length,
            weak: learned.filter(word => word.weak).length,
            attempts,
            correct,
            accuracy: attempts ? Math.round(correct / attempts * 100) : 0
        };
    }

    // ============================================
    // 產生題目：依學習強度混合翻譯、聽力與拼字辨識，全部維持四選一。
    // ============================================
    generateQuestion(gemCount) {
        const wordData = this.getRandomWord();
        const difficulty = this.difficulty || 1;
        const canListen = Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance);
        const roll = Math.random();
        let type = 'en_to_zh';
        if (difficulty === 1) {
            if (canListen && roll < 0.20) type = 'listen_to_zh';
            else if (roll < 0.30) type = 'spelling_choice';
        } else if (difficulty === 2) {
            if (canListen && roll < 0.20) type = 'listen_to_zh';
            else if (roll < 0.40) type = 'spelling_choice';
            else if (roll < 0.65) type = 'zh_to_en';
        } else {
            if (canListen && roll < 0.22) type = 'listen_to_zh';
            else if (roll < 0.45) type = 'spelling_choice';
            else if (roll < 0.75) type = 'zh_to_en';
        }

        const configs = {
            en_to_zh: {
                answerField: 'meaning', promptText: '這個英文單字是什麼意思？', questionText: wordData.word
            },
            zh_to_en: {
                answerField: 'word', promptText: '這個中文的英文怎麼說？', questionText: wordData.meaning
            },
            listen_to_zh: {
                answerField: 'meaning', promptText: '聽發音，選出正確意思', questionText: '聆聽單字', speakOnShow: true
            },
            spelling_choice: {
                answerField: 'word', promptText: '選出符合中文意思的正確拼字', questionText: wordData.meaning
            }
        };
        const config = configs[type];
        const correct = wordData[config.answerField];
        const wrong = type === 'spelling_choice'
            ? this.getSpellingDistractors(wordData.word, 3)
            : this.getRandomWrongOptions(wordData, config.answerField, 3);
        const options = this.shuffleArray([correct, ...wrong]);
        
        const question = {
            type,
            wordId: wordData.id,
            promptText: config.promptText,
            questionText: config.questionText,
            englishWord: wordData.word,
            chineseWord: wordData.meaning,
            correct: correct,
            options,
            speakOnShow: Boolean(config.speakOnShow),
            showReplay: type === 'en_to_zh' || type === 'listen_to_zh'
        };
        
        this.currentQuestion = question;
        return question;
    }

    getSpellingDistractors(word, count) {
        const candidates = [];
        const add = value => {
            if (value && value !== word && !candidates.includes(value)) candidates.push(value);
        };
        if (word.length >= 2) {
            const index = Math.max(0, Math.floor(word.length / 2) - 1);
            add(word.slice(0, index) + word[index + 1] + word[index] + word.slice(index + 2));
            add(word.slice(0, index) + word[index] + word.slice(index));
            add(word.slice(0, index) + word.slice(index + 1));
            const replacement = word[index] === 'a' ? 'e' : 'a';
            add(word.slice(0, index) + replacement + word.slice(index + 1));
        }
        const pool = (this.activePool && this.activePool.length ? this.activePool : this.wordBank)
            .map(item => item.word)
            .filter(value => value !== word && Math.abs(value.length - word.length) <= 2);
        this.shuffleArray(pool).forEach(add);
        return this.shuffleArray(candidates).slice(0, count);
    }

    // ============================================
    // 取得隨機錯誤選項
    // ============================================
    getRandomWrongOptions(correctWord, field, count) {
        const sourcePool = (this.activePool && this.activePool.length > 0) ? this.activePool : this.wordBank;
        const correctValue = correctWord[field];
        const uniqueCandidates = (pool) => {
            const seen = new Set([correctValue]);
            return pool.reduce((values, word) => {
                const value = word[field];
                // 中文反選英文時，同義中文不得成為錯誤答案（例如 begin / start）。
                const semanticallyEquivalent = field === 'word' && word.meaning === correctWord.meaning;
                if (word.id !== correctWord.id && !semanticallyEquivalent && value && !seen.has(value)) {
                    seen.add(value);
                    values.push(value);
                }
                return values;
            }, []);
        };

        // 挑戰級先放入同類別干擾項；不足時再由完整題庫補齊。
        const preferredPool = this.difficulty >= 3
            ? sourcePool.filter(word => word.category === correctWord.category)
            : sourcePool;
        const preferred = this.shuffleArray(uniqueCandidates(preferredPool));
        const usedValues = new Set([correctValue, ...preferred]);
        const fallback = this.shuffleArray(uniqueCandidates(sourcePool).filter(value => !usedValues.has(value)));
        return [...preferred, ...fallback].slice(0, count);
    }

    shuffleArray(array) {
        const shuffled = [...array];
        for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        return shuffled;
    }

    // ============================================
    // 檢查答案
    // ============================================
    checkAnswer(answer) {
        const isCorrect = answer.trim() === this.currentQuestion.correct.trim();

        // Per-word 答題紀錄
        if (!this._wordStats) this._wordStats = {};
        const wordKey = this.currentQuestion.englishWord || this.currentQuestion.questionText;
        if (!this._wordStats[wordKey]) {
            this._wordStats[wordKey] = { correct: 0, wrong: 0, word: wordKey, meaning: this.currentQuestion.chineseWord };
        }

        if (isCorrect) {
            this.correctCount++;
            this.streak++;
            this._wordStats[wordKey].correct++;
            this.recentWrong = this.recentWrong.filter(item => item.id !== this.currentQuestion.wordId);
            console.log(`[WordSystem] ✅ 答對！連續 ${this.streak} 題`);
        } else {
            this.wrongCount++;
            this.streak = 0;
            this._wordStats[wordKey].wrong++;
            this.recentWrong.push({
                id: this.currentQuestion.wordId,
                word: this.currentQuestion.englishWord
            });
            if (this.recentWrong.length > 10) {
                this.recentWrong.shift();
            }
            this.saveMistake(this.currentQuestion.englishWord, this.currentQuestion.chineseWord);
            console.log(`[WordSystem] ❌ 答錯！正確答案是：${this.currentQuestion.correct}`);
        }
        
        this.recordLearningResult(this.currentQuestion.wordId, isCorrect);

        return {
            correct: isCorrect,
            correctAnswer: this.currentQuestion.correct,
            streak: this.streak
        };
    }

    // ============================================
    // 重置統計
    // ============================================
    resetStats() {
        this.correctCount = 0;
        this.wrongCount = 0;
        this.streak = 0;
        this.recentWrong = [];
    }

    // ============================================
    // 儲存錯誤單字
    // ============================================
    saveMistake(word, meaning = '') {
        let mistakes = JSON.parse(localStorage.getItem('wordMistakes') || '[]');
        if (!mistakes.find(m => m.word === word)) {
            mistakes.push({ word: word, meaning: meaning, timestamp: Date.now() });
            localStorage.setItem('wordMistakes', JSON.stringify(mistakes));
        }
    }

    loadLearningProgress() {
        try {
            return JSON.parse(localStorage.getItem('wordLearningProgress') || '{}');
        } catch (_error) {
            return {};
        }
    }

    recordLearningResult(wordId, isCorrect) {
        const key = String(wordId);
        const current = this.learningProgress[key] || {
            attempts: 0, correct: 0, wrong: 0, box: 0, nextReviewAt: 0
        };
        current.attempts++;
        current.lastAnsweredAt = Date.now();
        if (isCorrect) {
            current.correct++;
            current.box = Math.min(5, current.box + 1);
        } else {
            current.wrong++;
            current.box = 0;
        }
        const intervals = [5 * 60e3, 60 * 60e3, 24 * 60 * 60e3, 3 * 24 * 60 * 60e3, 7 * 24 * 60 * 60e3, 14 * 24 * 60 * 60e3];
        current.nextReviewAt = Date.now() + intervals[current.box];
        this.learningProgress[key] = current;
        localStorage.setItem('wordLearningProgress', JSON.stringify(this.learningProgress));
    }

    // ============================================
    // 取得學習統計
    // ============================================
    getStats() {
        const total = this.correctCount + this.wrongCount;
        const accuracy = total > 0 ? Math.round((this.correctCount / total) * 100) : 0;
        
        return {
            correct: this.correctCount,
            wrong: this.wrongCount,
            total: total,
            accuracy: accuracy,
            streak: this.streak
        };
    }
}

// 匯出給全域使用
window.WordSystem = WordSystem;

// Singleton：跨關卡持續追蹤出題紀錄，不重複出題
// 僅在死亡 / 返回主畫面時呼叫 resetUsedWords() 重置
window._sharedWordSystem = window._sharedWordSystem || new WordSystem();
window.getWordSystem = () => window._sharedWordSystem;
