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

const $ = id => document.getElementById(id);

const ctx = $('board').getContext('2d');
const holdCtx = $('hold').getContext('2d');
const nextCtx = $('next').getContext('2d');

const LABELS = {
    READY: '대기',
    PLAYING: '진행 중',
    PAUSED: '일시정지',
    SUCCESS: '성공',
    GAME_OVER: '실패'
};

let board;
let active;
let queue;
let held;
let holdUsed;

let state = 'READY';
let score = 0;
let lines = 0;
let level = 1;
let combo = 0;
let elapsed = 0;
let dropTimer = 0;

let lastFrame = null;
let feedback = 'SYSTEM READY';

let rotateInputs = 0;
let rotateActions = 0;

let testCount = 0;
let testing = false;
let runRecorded = false;
let runInterval = CONFIG.dropInterval;
let recordEligible = false;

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
        finish(false);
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

    rotateInputs = 0;
    rotateActions = 0;

    feedback = 'SYSTEM READY';

    lastFrame = null;
    runRecorded = false;
    recordEligible = false;
    runInterval = CONFIG.dropInterval;
    refillQueue();
}

function setState(nextState) {
    state = nextState;
    lastFrame = null;
    sync();
}

function start(isTest = false) {
    reset();

    recordEligible = !isTest;
    runInterval = CONFIG.dropInterval;

    $('test-result').textContent = '검사 미실행';
    $('test-result').style.color = '';

    setState('PLAYING');

    spawn();

    if (state === 'PLAYING') {
        feedback = 'CHALLENGE START';
    }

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


// ========================================
// 블록 이동
// ========================================

function move(dx) {
    if (!active) return false;

    const candidate = {
        ...active,
        x: active.x + dx
    };

    if (collision(candidate)) {
        return false;
    }

    active = candidate;
    return true;
}


// ========================================
// 블록 회전 및 간단한 Wall Kick
// ========================================

function rotate() {
    if (!active) return false;

    if (active.type === 'O') return false;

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
// 자동 낙하 및 착지
// ========================================

function stepDown(manual = false) {
    if (!active) return false;

    const candidate = {
        ...active,
        y: active.y + 1
    };

    if (!collision(candidate)) {
        active = candidate;

        if (manual) score += 1;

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
// 블록 고정
// ========================================

function lockPiece() {
    if (!active) return;

    const cells = [];

    active.shape.forEach((row, y) => {
        row.forEach((value, x) => {
            if (value) {
                cells.push({
                    x: active.x + x,
                    y: active.y + y
                });
            }
        });
    });

    if (cells.some(cell => cell.y < 0)) {
    finish(false, '블록 상단 초과');
    return;
    }

    for (const cell of cells) {
        board[cell.y][cell.x] = active.type;
    }

    active = null;
    dropTimer = 0;

    clearLines();

    if (lines >= CONFIG.targetLines) {
        finish(true);
        return;
    }

    spawn();
}


// ========================================
// 줄 제거 및 점수 계산
// ========================================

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

    level = Math.floor(
        lines / CONFIG.linesPerLevel
    ) + 1;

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
// 블록 보관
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
// 난이도 설정
// ========================================

function currentInterval() {
    return Math.max(
        CONFIG.minimumInterval,
        CONFIG.dropInterval *
        Math.pow(CONFIG.levelSpeed, level - 1)
    );
}


// ========================================
// 게임 성공 및 실패
// ========================================

function finish(success, reason = '블록 생성 공간 부족') {

    if (
        state === 'SUCCESS' ||
        state === 'GAME_OVER'
    ) return;

    active = null;

    feedback = success
        ? 'MISSION COMPLETE'
        : 'SYSTEM OVERLOAD';

    setState(success ? 'SUCCESS' : 'GAME_OVER');

    if (
        !testing &&
        recordEligible &&
        !runRecorded
    ) {

        runRecorded = true;

        recordPlay({
            interval: runInterval,
            score: score,
            lines: lines,
            level: level,
            seconds: Number(elapsed.toFixed(1)),
            result: success ? 'SUCCESS' : 'FAIL',
            reason: success ? '-' : reason,
            date: new Date().toISOString()
        });
    }
}


// ========================================
// 일시정지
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
// 키보드 입력 처리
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

    if (event.target instanceof HTMLButtonElement) return;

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
        ['ArrowUp', 'Space', 'KeyC'].includes(event.code)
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

    $('level').textContent =
        String(level).padStart(2, '0');

    $('lines').textContent =
        `${lines} / ${CONFIG.targetLines}`;

    $('combo').textContent = `×${combo}`;

    $('time').textContent = formatTime(elapsed);

    $('feedback').textContent = feedback;

    const percent = Math.min(
        100,
        Math.round(lines / CONFIG.targetLines * 100)
    );

    $('progress').style.width = percent + '%';

    $('mission-text').textContent =
        `목표 달성률 ${percent}%`;

    $('debug').textContent =
        `회전 입력 ${rotateInputs}회 / ` +
        `실제 회전 ${rotateActions}회 · ` +
        `기본 낙하 간격 ${CONFIG.dropInterval}ms · ` +
        `현재 낙하 간격 ${currentInterval().toFixed(0)}ms`;

    $('overlay').hidden = state === 'PLAYING';

    $('pause').disabled =
        testing || !['PLAYING', 'PAUSED'].includes(state);

    $('restart').disabled = testing;

    $('start').disabled = testing;

    $('pause').textContent =
        state === 'PAUSED'
            ? '▶ 재개'
            : 'Ⅱ 일시정지';

    const messages = {
        READY: [
            'READY?',
            '블록을 쌓아 30줄 제거에 도전하세요.',
            '게임 시작'
        ],

        PAUSED: [
            'PAUSED',
            '재개하면 멈춘 시점부터 이어집니다.',
            '게임 재개'
        ],

        SUCCESS: [
            'CLEAR!',
            `${score}점 · ${lines}줄 · ${formatTime(elapsed)}`,
            '다시 시작'
        ],

        GAME_OVER: [
            'GAME OVER',
            `${score}점 · ${lines}줄 · ${formatTime(elapsed)}`,
            '다시 도전'
        ]
    };

    if (messages[state]) {
        const [title, detail, button] = messages[state];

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
// 연속 입력 자동 검사
// T02-C06 / T02-C12
// ========================================

$('input-test').onclick = async () => {
    if (testing) return;

    start(true);

    testing = true;
    testCount++;

    $('input-test').disabled = true;
    $('input-test').blur();

    // 빈 보드와 T 블록으로 동일한 검사 환경 구성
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
        const beforeShape = JSON.stringify(active.shape);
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
                bubbles: true,
                cancelable: true
            })
        );

        if (
            active.rotation === (before + 1) % 4 &&
            JSON.stringify(active.shape) === expectedShape &&
            JSON.stringify(active.shape) !== beforeShape &&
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

    // 검사 전용 판을 종료하고 일반 게임 대기로 복귀
    reset();
    setState('READY');

    report.textContent =
        `검사 회차: ${testCount}회차\n` +
        `검사 시각: ${new Date().toLocaleTimeString('ko-KR')}\n` +
        `검사 결과: ${pass ? 'PASS' : 'FAIL'}\n` +
        `생성한 동일 입력: 10회\n` +
        `입력별 정확한 1회 회전: ${correct}회\n` +
        `검사 소요 시간: ${ms.toFixed(2)}ms\n` +
        `검사 조건: 빈 보드, T 블록, 위 방향키\n` +
        `검사 방법: 자동 KeyboardEvent`;

    report.style.color = pass
        ? '#46ecaa'
        : '#ff577d';

    $('input-test').disabled = false;
};


// ========================================
// 최초 실행
// ========================================
initRecords();

reset();
sync();
requestAnimationFrame(frame);
