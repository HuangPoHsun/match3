// 英文單字魔法師：所有模組共用的安全視覺主題。
// 使用 var 是刻意的：此檔在其他遊戲模組前載入，讓舊式 script 都能可靠存取。
var FONT = "-apple-system, BlinkMacSystemFont, 'PingFang TC', 'Microsoft JhengHei', Arial, sans-serif";
var DISPLAY_FONT = "'Iowan Old Style', 'Songti TC', STSong, 'Noto Serif TC', 'PMingLiU', Georgia, serif";
var LATIN_DISPLAY_FONT = "Georgia, 'Times New Roman', serif";

var TYPE_SCALE = Object.freeze({
    hero: '110px', display: '88px', title: '70px', heading: '60px',
    subheading: '52px', body: '44px', label: '40px', caption: '38px', micro: '34px',
    button: '56px', number: '72px'
});

var UI_THEME = Object.freeze({
    text: '#f3efe1', textSoft: '#cbd6d0', muted: '#91a49b', faint: '#71847b',
    gold: '#d8c57a', goldBright: '#f0dc89', success: '#72d89b',
    danger: '#ff746b', warning: '#f1b85b', info: '#8ec5d9', disabled: '#65766e',
    panel: 0x071715, panelRaised: 0x10251f, border: 0x5c7469, goldHex: 0xd8c57a
});

window.MATCH3_THEME_READY = true;
