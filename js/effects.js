const EFFECT_KEY = 'neon-block-effects-v1';

const MODES = ['normal', 'reduced', 'off'];

const EVENTS = {

    line: 'fx-line',

    level: 'fx-level',

    garbage: 'fx-garbage',

    mission: 'fx-mission',

    best: 'fx-best',

    gameover: 'fx-gameover'
};

let mode = 'normal';

let boardFrame = null;

let effectTimer = null;

let effectCount = 0;

let lastEvent = '없음';


// ========================================
// 사용자 설정 불러오기
// ========================================

function loadMode() {

    try {

        const saved = localStorage.getItem(
            EFFECT_KEY
        );

        if (MODES.includes(saved)) {
            return saved;
        }

        if (saved !== null) {
            localStorage.removeItem(EFFECT_KEY);
        }

    } catch {

        // 저장소 오류 시 기본 설정 사용
    }

    return window.matchMedia(
        '(prefers-reduced-motion: reduce)'
    ).matches
        ? 'reduced'
        : 'normal';
}


// ========================================
// 현재 효과 제거
// ========================================

export function clearEffects() {

    if (effectTimer !== null) {

        clearTimeout(effectTimer);

        effectTimer = null;
    }

    if (boardFrame) {

        boardFrame.classList.remove(
            ...Object.values(EVENTS)
        );
    }
}


// ========================================
// 효과 설정 적용
// ========================================

function applyMode(nextMode, save = true) {

    if (!MODES.includes(nextMode)) {
        nextMode = 'normal';
    }

    mode = nextMode;

    // 기존 실행 중인 효과 즉시 제거
    clearEffects();

    document.documentElement.dataset.effects =
        mode;

    document.getElementById(
        'effects-mode'
    ).value = mode;

    const labels = {

        normal: '기본 효과',

        reduced: '감소된 효과',

        off: '모든 효과 끄기'
    };

    let message =
        labels[mode] + ' · 즉시 적용';

    if (save) {

        try {

            localStorage.setItem(
                EFFECT_KEY,
                mode
            );

        } catch {

            message += ' · 설정 저장 실패';
        }
    }

    document.getElementById(
        'effects-status'
    ).textContent = message;
}


// ========================================
// 이벤트 효과 실행
// ========================================

export function triggerEffect(event) {

    if (!Object.hasOwn(EVENTS, event)) return;

    if (!boardFrame) return;

    effectCount++;

    lastEvent = event;

    updateDebug();

    if (mode === 'off') return;

    clearEffects();

    // 연속 이벤트에서도 효과 재실행
    void boardFrame.offsetWidth;

    boardFrame.classList.add(EVENTS[event]);

    effectTimer = setTimeout(() => {

        clearEffects();

    }, mode === 'reduced' ? 160 : 550);
}


// ========================================
// 개발용 효과 검사 정보
// ========================================

function updateDebug() {

    const debug = document.getElementById(
        'effects-debug'
    );

    debug.textContent =
        `이벤트 발생 횟수: ${effectCount}회 · ` +
        `최근 이벤트: ${lastEvent}`;
}


export function resetEffectDebug() {

    clearEffects();

    effectCount = 0;

    lastEvent = '없음';

    updateDebug();
}


// ========================================
// 최초 실행
// ========================================

export function initEffects() {

    boardFrame = document.querySelector(
        '.board-frame'
    );

    mode = loadMode();

    applyMode(mode, false);

    document.getElementById(
        'effects-mode'
    ).addEventListener('change', event => {

        applyMode(event.target.value);

        event.target.blur();
    });

    updateDebug();
}
