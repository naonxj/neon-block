import {
    COLS,
    ROWS,
    CONFIG,
    makePiece,
    rotateMatrix,
    makeBag
} from './blocks.js';

import {
    renderBoard,
    renderPreviews
} from './render.js';

import {
    initRecords,
    recordPlay
} from './records.js';
import {
    initEffects,
    triggerEffect,
    clearEffects,
    resetEffectDebug
} from './effects.js';
const $ = id => document.getElementById(id);

const ctx = $('board').getContext('2d');
const holdCtx = $('hold').getContext('2d');
const nextCtx = $('next').getContext('2d');

const BEST_KEY = 'neon-block-survival-best-v1';

const LABELS = {
    READY: '대기',
    PLAYING: '진행 중',
    PAUSED: '일시정지',
    GAME_OVER: '게임 종료'
};

let board;
let active;
let queue;
let held;
let holdUsed;

let state = 'READY';

let score = 0;
let bestScore = loadBest();
let previousBest = bestScore;

let lines = 0;
let level = 1;
let combo = 0;

let elapsed = 0;
let dropTimer = 0;
let garbageTimer = 0;

let garbageRows = 0;
let placedBlocks = 0;
let missionAchieved = false;

let lastFrame = null;
let feedback = 'SYSTEM READY';
let finishReason = '';

let rotateInputs = 0;
let rotateActions = 0;

let testCount = 0;
let testing = false;

let runRecorded = false;
let recordEligible = false;
let runInterval = CONFIG.garbageInterval;


// ========================================
// 최고 점수 저장 및 복구
// ========================================

function loadBest() {

    try {

        const raw = localStorage.getItem(BEST_KEY);

        // 저장 데이터가 없는 경우
        if (raw === null) {

            $('storage-status').textContent =
                '저장 기록 없음 · 기본값으로 시작';

            return 0;
        }

        // 숫자 형식 확인
        if (!/^\d+$/.test(raw)) {

            localStorage.removeItem(BEST_KEY);

            $('storage-status').textContent =
                '손상된 최고 점수 복구 완료';

            return 0;
        }

        const value = Number(raw);

        // 유효하지 않은 점수 확인
        if (
            !Number.isSafeInteger(value) ||
            value < 0
        ) {

            localStorage.removeItem(BEST_KEY);

            $('storage-status').textContent =
                '잘못된 최고 점수 복구 완료';

            return 0;
        }

        $('storage-status').textContent =
            '최고 점수 불러오기 완료';

        return value;

    } catch (error) {

        $('storage-status').textContent =
            '저장소 접근 오류 · 기본값으로 실행';

        return 0;
    }
}

function saveBest() {

    try {

        localStorage.setItem(
            BEST_KEY,
            String(bestScore)
        );

        $('storage-status').textContent =
            '최고 점수 저장 완료';

        return true;

    } catch (error) {

        $('storage-status').textContent =
            '최고 점수 저장 실패';

        return false;
    }
}
function resetBestScore() {

    if (
        testing ||
        state === 'PLAYING' ||
        state === 'PAUSED'
    ) {

        $('storage-status').textContent =
            '게임 종료 후 초기화할 수 있습니다.';

        return;
    }

    if (!confirm(
        '최고 점수를 초기화하시겠습니까?'
    )) return;

    try {

        localStorage.removeItem(BEST_KEY);

        bestScore = 0;
        previousBest = 0;

        reset();
        setState('READY');

        $('storage-status').textContent =
            '최고 점수가 초기화되었습니다.';

    } catch (error) {

        $('storage-status').textContent =
            '최고 점수 초기화에 실패했습니다.';
    }
}

// ========================================
// 게임 초기화
// ========================================

function emptyBoard() {
    return Array.from(
        { length: ROWS },
        () => Array(COLS).fill(null)
    );
}

function refillQueue() {
    while (queue.length < 7) {
        queue.push(...makeBag());
    }
}

function spawn(type = null) {
    refillQueue();

    active = makePiece(type || queue.shift());

    refillQueue();

    holdUsed = false;

    if (collision(active)) {
        finish('블록 생성 공간 부족');
    }
}

function reset() {
    board = emptyBoard();

    active = null;
    queue = [];
    held = null;
    holdUsed = false;

    score = 0;
    lines = 0;
    level = 1;
    combo = 0;

    elapsed = 0;
    dropTimer = 0;
    garbageTimer = 0;

    garbageRows = 0;
    placedBlocks = 0;
    missionAchieved = false;

    rotateInputs = 0;
    rotateActions = 0;

    finishReason = '';
    feedback = 'SYSTEM READY';
    resetEffectDebug();

    runRecorded = false;
    recordEligible = false;
    runInterval = CONFIG.garbageInterval;

    previousBest = bestScore;

    lastFrame = null;

    refillQueue();
}

function setState(nextState) {

    state = nextState;

    lastFrame = null;

    if (
        nextState === 'PAUSED' ||
        nextState === 'READY'
    ) {

        clearEffects();
    }

    sync();
}

function start(isTest = false) {
    reset();

    recordEligible = !isTest;

    $('test-result').textContent = '검사 미실행';
    $('test-result').style.color = '';

    feedback = 'SURVIVAL START';

    setState('PLAYING');

    spawn();
    sync();
}


// ========================================
// 충돌 검사
// ========================================

function collision(piece) {
    for (let y = 0; y < piece.shape.length; y++) {
        for (let x = 0; x < piece.shape[y].length; x++) {

            if (!piece.shape[y][x]) continue;

            const bx = piece.x + x;
            const by = piece.y + y;

            if (
                bx < 0 ||
                bx >= COLS ||
                by >= ROWS
            ) {
                return true;
            }

            if (by >= 0 && board[by][bx]) {
                return true;
            }
        }
    }

    return false;
}

function reachesTop(piece) {
    return piece.shape.some((row, y) =>
        row.some(value =>
            value && piece.y + y < 0
        )
    );
}


// ========================================
// 블록 이동 및 회전
// ========================================

function move(dx) {
    if (!active) return false;

    const candidate = {
        ...active,
        x: active.x + dx
    };

    if (collision(candidate)) return false;

    active = candidate;
    return true;
}

function rotate() {
    if (!active || active.type === 'O') {
        return false;
    }

    const shape = rotateMatrix(active.shape);

    const offsets = [
        [0, 0],
        [-1, 0],
        [1, 0],
        [-2, 0],
        [2, 0],
        [0, -1],
        [0, -2]
    ];

    for (const [dx, dy] of offsets) {

        const candidate = {
            ...active,
            shape,
            x: active.x + dx,
            y: active.y + dy,
            rotation: (active.rotation + 1) % 4
        };

        if (!collision(candidate)) {
            active = candidate;
            return true;
        }
    }

    return false;
}


// ========================================
// 블록 낙하
// ========================================

function stepDown(manual = false) {
    if (!active) return false;

    const candidate = {
        ...active,
        y: active.y + 1
    };

    if (!collision(candidate)) {

        active = candidate;

        if (manual) score++;

        return true;
    }

    lockPiece();
    return false;
}

function ghostPosition() {
    if (!active) return 0;

    let y = active.y;

    while (!collision({
        ...active,
        y: y + 1
    })) {
        y++;
    }

    return y;
}

function hardDrop() {
    if (!active) return;

    const target = ghostPosition();

    score += (target - active.y) * 2;

    active.y = target;

    lockPiece();
}


// ========================================
// 블록 고정 및 줄 제거
// ========================================

function lockPiece() {
    if (!active) return;

    if (reachesTop(active)) {
        finish('블록 상단 초과');
        return;
    }

    active.shape.forEach((row, y) => {
        row.forEach((value, x) => {

            if (value) {
                board[active.y + y][active.x + x] =
                    active.type;
            }
        });
    });

    placedBlocks++;

    active = null;
    dropTimer = 0;

    clearLines();

    if (board[0].some(Boolean)) {
        finish('블록 최상단 도달');
        return;
    }

    // 30줄 성공 조건 제거: 무한 생존
    spawn();
}

function clearLines() {
    const remaining = board.filter(
        row => !row.every(Boolean)
    );

    const cleared = ROWS - remaining.length;

    if (cleared === 0) {
        combo = 0;
        return;
    }

    while (remaining.length < ROWS) {
        remaining.unshift(Array(COLS).fill(null));
    }

    board = remaining;

    const points = [0, 100, 300, 500, 800];

    combo++;

    score += points[cleared] * level;

    score += Math.max(0, combo - 1) * 50 * level;

    lines += cleared;
    if (!testing) {
    triggerEffect('line');
    }
    const messages = {
        1: 'SINGLE CLEAR',
        2: 'DOUBLE CLEAR',
        3: 'TRIPLE CLEAR',
        4: 'TETRIS!'
    };

    feedback = messages[cleared];

    if (combo > 1) {
        feedback += ` · COMBO ×${combo}`;
    }
}


// ========================================
// 장애물 블록 상승
// ========================================

function riseGarbage() {

    if (state !== 'PLAYING') return;

    // 이미 상단에 블록이 있으면 종료
    if (board[0].some(Boolean)) {
        finish('장애물 상승으로 상단 초과');
        return;
    }

    // 무작위로 빈칸 하나 선택
    const hole = Math.floor(Math.random() * COLS);

    const garbage = Array(COLS).fill('G');

    garbage[hole] = null;

    // 기존 블록을 한 칸씩 위로 이동
    board.shift();
    board.push(garbage);

    garbageRows++;

    feedback = 'WARNING · GARBAGE RISE';
    if (!testing) {
    triggerEffect('garbage');
}
    // 움직이는 블록도 충돌 시 위로 이동
    if (active) {

        while (collision(active)) {
            active.y--;

            if (reachesTop(active)) {
                finish('장애물 상승으로 블록 상단 초과');
                return;
            }
        }
    }

    if (board[0].some(Boolean)) {
        finish('장애물 상승으로 최상단 도달');
    }
}


// ========================================
// HOLD
// ========================================

function holdPiece() {
    if (!active || holdUsed) return;

    const current = active.type;

    if (held === null) {
        held = current;
        spawn();

    } else {
        const previous = held;
        held = current;
        spawn(previous);
    }

    holdUsed = true;
    dropTimer = 0;

    if (state === 'PLAYING') {
        feedback = 'BLOCK STORED';
    }
}


// ========================================
// 생존 시간 기반 난이도
// ========================================

function currentInterval() {
    return Math.max(
        CONFIG.minimumInterval,
        CONFIG.dropInterval *
        Math.pow(CONFIG.levelSpeed, level - 1)
    );
}

function updateLevel() {

    const nextLevel =
        Math.floor(elapsed / CONFIG.levelSeconds) + 1;

    if (nextLevel > level) {

        level = nextLevel;

        feedback = `LEVEL UP · ${level}`;
        if (!testing) {
            triggerEffect('level');
}
    }
}
function updateMission() {

    if (
        !missionAchieved &&
        elapsed >= CONFIG.missionSeconds
    ) {

        missionAchieved = true;

        feedback = 'MISSION ACHIEVED!';
        if (!testing) {
            triggerEffect('mission');
}
    }
}


// ========================================
// 게임 종료 및 최고 점수
// ========================================

function finish(reason) {

    if (state === 'GAME_OVER') return;

    active = null;
    finishReason = reason;

    const newRecord = score > previousBest;

    let bestSaved = true;

    if (
        recordEligible &&
        !testing &&
        score > bestScore
    ) {
        bestScore = score;
        bestSaved = saveBest();
    }

    feedback = newRecord
        ? 'NEW HIGH SCORE!'
        : 'SURVIVAL ENDED';

    if (!bestSaved) {
        feedback += ' · 저장 실패';
    }

    setState('GAME_OVER');
    if (!testing && recordEligible) {

    triggerEffect(
        newRecord ? 'best' : 'gameover'
    );
}
    if (
        !testing &&
        recordEligible &&
        !runRecorded
    ) {

        runRecorded = true;

        recordPlay({
            interval: runInterval,

            score,
            lines,
            level,

            seconds: Number(elapsed.toFixed(1)),

            missionTarget: CONFIG.missionSeconds,

            missionResult: missionAchieved
                ? 'SUCCESS'
                : 'FAIL',

            result: newRecord
                ? 'NEW BEST'
                : 'GAME OVER',

            reason,
            garbageRows,
            placedBlocks,

            date: new Date().toISOString()
        });
    }
}


// ========================================
// 일시정지 및 포커스
// ========================================

function togglePause() {

    if (testing) return;

    if (state === 'PLAYING') {
        setState('PAUSED');

    } else if (state === 'PAUSED') {
        setState('PLAYING');
    }
}

function autoPause() {

    if (state === 'PLAYING' && !testing) {
        setState('PAUSED');
    }
}

window.addEventListener('blur', autoPause);

document.addEventListener('visibilitychange', () => {
    if (document.hidden) autoPause();
});


// ========================================
// 키보드 입력
// ========================================

const CONTROL_KEYS = new Set([
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
    'Space',
    'KeyC',
    'KeyP',
    'Escape'
]);

window.addEventListener('keydown', event => {

    if (!CONTROL_KEYS.has(event.code)) return;

    if (event.target instanceof HTMLButtonElement) {
        return;
    }

    event.preventDefault();

    if (testing && event.isTrusted) return;

    if (
        event.code === 'KeyP' ||
        event.code === 'Escape'
    ) {
        if (!event.repeat) togglePause();
        return;
    }

    if (state !== 'PLAYING') return;

    if (
        event.repeat &&
        ['ArrowUp', 'Space', 'KeyC']
            .includes(event.code)
    ) {
        return;
    }

    switch (event.code) {

        case 'ArrowLeft':
            move(-1);
            break;

        case 'ArrowRight':
            move(1);
            break;

        case 'ArrowDown':
            stepDown(true);
            dropTimer = 0;
            break;

        case 'ArrowUp':
            rotateInputs++;

            if (rotate()) {
                rotateActions++;
            }

            break;

        case 'Space':
            hardDrop();
            break;

        case 'KeyC':
            holdPiece();
            break;
    }

    sync();
});


// ========================================
// 화면 표시
// ========================================

function formatTime(seconds) {

    const total = Math.floor(seconds);

    const min = String(
        Math.floor(total / 60)
    ).padStart(2, '0');

    const sec = String(
        total % 60
    ).padStart(2, '0');

    return `${min}:${sec}`;
}

function sync() {

    $('status').textContent = LABELS[state];

    $('score').textContent =
        String(score).padStart(6, '0');

    $('best-score').textContent =
        String(bestScore).padStart(6, '0');

    $('level').textContent =
        String(level).padStart(2, '0');

    $('lines').textContent = String(lines);

    $('combo').textContent = `×${combo}`;

    $('time').textContent = formatTime(elapsed);

    $('feedback').textContent = feedback;
    // ========================================
    // 생존 미션 화면 표시
    // ========================================

    const missionElapsed = Math.min(
        elapsed,
        CONFIG.missionSeconds
    );

    const missionRemaining = Math.max(
        0,
        CONFIG.missionSeconds - elapsed
    );

    const missionPercent = Math.min(
        100,
        elapsed / CONFIG.missionSeconds * 100
    );

    $('mission-time').textContent =
        `${formatTime(missionElapsed)} / ` +
        `${formatTime(CONFIG.missionSeconds)}`;

    $('mission-progress').style.width =
        `${missionPercent}%`;

    $('mission-time').classList.toggle(
        'mission-complete',
        missionAchieved
    );

    $('mission-progress').classList.toggle(
        'mission-complete',
        missionAchieved
    );

    $('mission-status').classList.toggle(
        'mission-complete',
        missionAchieved
    );

    if (missionAchieved) {

        $('mission-status').textContent =
            '✓ MISSION ACHIEVED!';

    } else if (state === 'GAME_OVER') {

        $('mission-status').textContent =
            'MISSION FAILED';

    } else {

        $('mission-status').textContent =
            `미션까지 ${Math.ceil(missionRemaining)}초`;
    }
    // 장애물 타이머 표시
    const remaining = Math.max(
        0,
        CONFIG.garbageInterval - garbageTimer
    );

    $('garbage-time').textContent =
        `${(remaining / 1000).toFixed(1)}s`;

    $('garbage-progress').style.width =
        `${remaining / CONFIG.garbageInterval * 100}%`;

    const warning =
        remaining <= CONFIG.garbageWarning &&
        ['PLAYING', 'PAUSED'].includes(state);

    $('garbage-time').classList.toggle(
        'danger-time',
        warning
    );

    $('garbage-progress').classList.toggle(
        'danger-progress',
        warning
    );

    $('garbage-warning').textContent =
        warning
            ? 'WARNING · 장애물 상승 임박!'
            : '다음 장애물 상승까지';

    $('debug').textContent =
        `회전 입력 ${rotateInputs}회 / ` +
        `실제 회전 ${rotateActions}회 · ` +
        `기본 낙하 ${CONFIG.dropInterval}ms · ` +
        `현재 낙하 ${currentInterval().toFixed(0)}ms · ` +
        `장애물 간격 ${CONFIG.garbageInterval / 1000}초 · ` +
        `상승한 장애물 ${garbageRows}줄`;

    $('overlay').hidden = state === 'PLAYING';

    $('pause').disabled =
        testing ||
        !['PLAYING', 'PAUSED'].includes(state);

    $('restart').disabled = testing;

    $('start').disabled = testing;

    $('pause').textContent =
        state === 'PAUSED'
            ? '▶ 재개'
            : 'Ⅱ 일시정지';

    const messages = {

        READY: [
            'READY?',
            '오래 생존하고 최고 점수에 도전하세요.',
            '게임 시작'
        ],

        PAUSED: [
            'PAUSED',
            '재개하면 멈춘 시점부터 이어집니다.',
            '게임 재개'
        ],

        GAME_OVER: [
            score > previousBest
                ? 'NEW BEST!'
                : 'GAME OVER',

            `${missionAchieved
                ? 'MISSION SUCCESS'
                : 'MISSION FAIL'} · ` +
            `${score}점 · ` +
            `${lines}줄 · ` +
            `${formatTime(elapsed)} · ` +
            finishReason,

            '다시 도전'
        ]
    };

    if (messages[state]) {

        const [title, detail, button] =
            messages[state];

        $('message').textContent = title;
        $('detail').textContent = detail;
        $('start').textContent = button;
    }
}


// ========================================
// 버튼 이벤트
// ========================================

$('start').onclick = () => {

    if (testing) return;

    if (state === 'PAUSED') {
        togglePause();
    } else {
        start();
    }

    $('start').blur();
};

$('pause').onclick = () => {
    togglePause();
    $('pause').blur();
};

$('restart').onclick = () => {

    if (testing) return;

    start();
    $('restart').blur();
};


// ========================================
// 메인 게임 루프
// ========================================

function frame(now) {

    const dt = lastFrame === null
        ? 0
        : Math.min(now - lastFrame, 100);

    lastFrame = now;

    if (state === 'PLAYING' && !testing) {

        elapsed += dt / 1000;
        dropTimer += dt;
        garbageTimer += dt;

        // 생존 시간에 따른 레벨 증가
        updateLevel();
        updateMission();
        // 장애물 상승
        while (
            garbageTimer >= CONFIG.garbageInterval &&
            state === 'PLAYING'
        ) {

            garbageTimer -= CONFIG.garbageInterval;

            riseGarbage();
        }

        // 일반 블록 자동 낙하
        while (
            dropTimer >= currentInterval() &&
            state === 'PLAYING'
        ) {

            dropTimer -= currentInterval();

            if (!stepDown()) break;
        }
    }

    renderBoard(
        ctx,
        board,
        active,
        ghostPosition()
    );

    renderPreviews(
        holdCtx,
        nextCtx,
        held,
        queue
    );

    sync();

    requestAnimationFrame(frame);
}


// ========================================
// 기존 연속 입력 검사 유지
// ========================================

$('input-test').onclick = async () => {

    if (testing) return;

    start(true);

    testing = true;
    testCount++;

    $('input-test').disabled = true;
    $('input-test').blur();

    active = makePiece('T');
    active.y = 3;

    rotateInputs = 0;
    rotateActions = 0;

    const report = $('test-result');

    report.style.color = '#ffdf61';
    report.textContent = '검사 진행 중...';

    let correct = 0;

    const startTime = performance.now();

    for (let i = 0; i < 10; i++) {

        const before = active.rotation;

        const expectedShape = JSON.stringify(
            rotateMatrix(active.shape)
        );

        const beforeActions = rotateActions;

        window.dispatchEvent(
            new KeyboardEvent('keydown', {
                code: 'ArrowUp',
                bubbles: true,
                cancelable: true
            })
        );

        window.dispatchEvent(
            new KeyboardEvent('keyup', {
                code: 'ArrowUp',
                bubbles: true
            })
        );

        if (
            active.rotation === (before + 1) % 4 &&
            JSON.stringify(active.shape) === expectedShape &&
            rotateActions - beforeActions === 1
        ) {
            correct++;
        }

        report.textContent =
            `검사 진행 중... ${i + 1}/10`;

        if (i < 9) {
            await new Promise(resolve =>
                setTimeout(resolve, 50)
            );
        }
    }

    const ms = performance.now() - startTime;

    const pass =
        rotateInputs === 10 &&
        rotateActions === 10 &&
        correct === 10 &&
        ms <= 1000;

    testing = false;

    reset();
    setState('READY');

    report.textContent =
        `검사 회차: ${testCount}회차\n` +
        `검사 시각: ${new Date().toLocaleTimeString('ko-KR')}\n` +
        `검사 결과: ${pass ? 'PASS' : 'FAIL'}\n` +
        `생성한 동일 입력: 10회\n` +
        `입력별 정확한 1회 회전: ${correct}회\n` +
        `검사 소요 시간: ${ms.toFixed(2)}ms\n` +
        `검사 조건: 빈 보드, T 블록\n` +
        `검사 방법: 자동 KeyboardEvent`;

    report.style.color = pass
        ? '#46ecaa'
        : '#ff577d';

    $('input-test').disabled = false;
};


// ========================================
// 최초 실행
// ========================================
initEffects();
initRecords();

$('reset-best').onclick = () => {
    resetBestScore();
    $('reset-best').blur();
};

reset();
sync();

requestAnimationFrame(frame);
