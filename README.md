# 英文單字魔法師 English Word Mage

小魚爹學習樂園系列兒童學習遊戲：三消玩法學英文單字，打怪闖關背單字。

線上玩：https://nickblog.space/match3/
作品集：https://nickblog.space/games/

## 玩法

- 三消對戰：排列符文消除寶石，攻擊敵人
- 考題：答對英文單字才能發動攻擊，發音由瀏覽器朗讀（可按「再聽一次」重聽）
- 五大世界（森林、冰原、熔岩、城堡、天界），每世界有波次 Boss
- 角色編成、屬性法術、特殊寶石

## 技術

- Phaser 3.88.2 + Three.js 0.147，3D 棋盤與魔法特效
- Phaser 與 Three.js 都收在 `js/vendor/` 本地載入，不依賴 CDN
- 單字庫在 `data/wordbank.json`
- 場景在 `js/scenes/`（Boot / Menu / WorldMap / Battle），特效在 `js/ui/`

## 怎麼玩

靜態網站，直接開啟 `index.html` 或部署到 GitHub Pages / Cloudflare Pages 即可遊玩。

## 注意

- `shared/` 是小魚爹學習樂園共用的站台外框與版權保護腳本，遊戲載入時需要它，請勿刪除。
