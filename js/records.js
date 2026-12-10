const STORAGE_KEY = 'neon-block-survival-mission-v2';

const INTERVALS = [30000, 10000];

const REQUIRED_RUNS = 10;

let records = [];

let storageWarning = '';


// ========================================
// 기록 유효성 검사
// ========================================

function isValidRecord(r) {

    if (!r) return false;

    const numbers = [
        r.score,
        r.lines,
        r.level,
        r.seconds,
        r.garbageRows,
        r.placedBlocks
    ];

    return INTERVALS.includes(r.interval) &&

        numbers.every(value =>
            Number.isFinite(value) && value >= 0
        ) &&

        r.level >= 1 &&

        r.missionTarget === 120 &&

        ['SUCCESS', 'FAIL']
            .includes(r.missionResult) &&

        ['NEW BEST', 'GAME OVER']
            .includes(r.result) &&

        typeof r.reason === 'string' &&

        typeof r.date === 'string';
}


// ========================================
// 저장 및 불러오기
// ========================================

function loadRecords() {

    try {

        const raw = localStorage.getItem(
            STORAGE_KEY
        );

        if (raw === null) {

            storageWarning =
                '저장된 플레이 기록 없음';

            return [];
        }

        const data = JSON.parse(raw);

        if (
            !Array.isArray(data) ||
            !data.every(isValidRecord)
        ) {

            throw new Error('Invalid records');
        }

        return data;

    } catch (error) {

        try {

            localStorage.removeItem(STORAGE_KEY);

            storageWarning =
                '손상된 기록 복구 완료 · 빈 기록으로 시작';

        } catch {

            storageWarning =
                '저장소 접근 오류 · 임시 기록으로 실행';
        }

        return [];
    }
}

function saveRecords() {

    try {

        localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(records)
        );

        storageWarning = '';

    } catch {

        storageWarning =
            '저장 실패 · CSV를 먼저 내보내세요.';
    }
}


// ========================================
// 통계 계산
// ========================================

function median(values) {

    if (!values.length) return null;

    const sorted = [...values].sort(
        (a, b) => a - b
    );

    const middle = Math.floor(sorted.length / 2);

    return sorted.length % 2
        ? sorted[middle]
        : (sorted[middle - 1] + sorted[middle]) / 2;
}

function range(values) {

    if (!values.length) return '-';

    return `${Math.min(...values)} ~ ${Math.max(...values)}`;
}

function formatNumber(value) {

    if (value === null) return '-';

    return Number(value.toFixed(1))
        .toLocaleString('ko-KR');
}

function getGroup(interval) {

    return records.filter(
        r => r.interval === interval
    );
}

function getStats(interval) {

    const group = getGroup(interval);

    const total = group.length;
    const missionSuccess = group.filter(
        r => r.missionResult === 'SUCCESS'
    ).length;

    const missionFail = total - missionSuccess;

    const missionSuccessRate = total
        ? (missionSuccess / total * 100).toFixed(1) + '%'
        : '-';
    const reasons = {};

    group.forEach(r => {

        reasons[r.reason] =
            (reasons[r.reason] || 0) + 1;
    });

    return {

        total,
        missionSuccess,
        missionFail,
        missionSuccessRate,

        bestScore: total
            ? Math.max(...group.map(r => r.score))
            : null,

        bestTime: total
            ? Math.max(...group.map(r => r.seconds))
            : null,

        scoreMedian:
            median(group.map(r => r.score)),

        scoreRange:
            range(group.map(r => r.score)),

        timeMedian:
            median(group.map(r => r.seconds)),

        timeRange:
            range(group.map(r => r.seconds)),

        linesMedian:
            median(group.map(r => r.lines)),

        linesRange:
            range(group.map(r => r.lines)),

        garbageMedian:
            median(group.map(r => r.garbageRows)),

        placedMedian:
            median(group.map(r => r.placedBlocks)),

        newBestCount: group.filter(
            r => r.result === 'NEW BEST'
        ).length,

        reasons: Object.entries(reasons)
            .sort((a, b) => b[1] - a[1])
            .map(([reason, count]) =>
                `${reason} (${count}회)`
            )
            .join(', ') || '-'
    };
}


// ========================================
// 플레이 기록 추가
// ========================================

export function recordPlay(data) {

    if (!isValidRecord(data)) return;

    const group = getGroup(data.interval);

    // 난이도별 최초 10판만 공식 비교에 사용
    if (group.length >= REQUIRED_RUNS) return;

    records.push({
        ...data,
        run: group.length + 1
    });

    saveRecords();
    renderRecords();
}


// ========================================
// 기록표 렌더링
// ========================================

function appendRow(target, values) {

    const row = document.createElement('tr');

    values.forEach(value => {

        const cell = document.createElement('td');

        cell.textContent = String(value);

        if (
            value === 'NEW BEST' ||
            value === 'SUCCESS'
        ) {
            cell.className = 'record-success';
        }

        if (
            value === 'GAME OVER' ||
            value === 'FAIL'
        ) {
            cell.className = 'record-fail';
        }

        row.appendChild(cell);
    });

    target.appendChild(row);
}

function renderRecords() {

    const before = getStats(30000);
    const after = getStats(10000);

    document.getElementById('record-count-a')
        .textContent = `${before.total} / 10`;

    document.getElementById('record-count-b')
        .textContent = `${after.total} / 10`;

    document.getElementById('record-progress-a')
        .style.width =
            `${Math.min(100, before.total * 10)}%`;

    document.getElementById('record-progress-b')
        .style.width =
            `${Math.min(100, after.total * 10)}%`;

    const tbody =
        document.getElementById('record-body');

    tbody.replaceChildren();

    const sorted = [...records].sort(
        (a, b) =>
            b.interval - a.interval || a.run - b.run
    );

    if (!sorted.length) {

    appendRow(tbody, [
        '-', '-', '-', '-', '-',
        '-', '-', '-', '-', '기록 없음'
    ]);
}

    sorted.forEach(r => {

        appendRow(tbody, [
        r.run,
        `${r.interval / 1000}초`,
        r.score,
        r.lines,
        r.level,
        `${r.seconds.toFixed(1)}초`,
        r.garbageRows,
        r.missionResult,
        r.result,
        r.reason
        ]);
    });

    const stats =
        document.getElementById('comparison-body');

    stats.replaceChildren();

    const rows = [

        ['플레이 횟수',
            before.total,
            after.total],
        ['미션 성공 횟수',
            before.missionSuccess,
            after.missionSuccess],

        ['미션 실패 횟수',
            before.missionFail,
            after.missionFail],

        ['미션 성공률',
            before.missionSuccessRate,
            after.missionSuccessRate],

        ['최고 점수',
            formatNumber(before.bestScore),
            formatNumber(after.bestScore)],

        ['최장 생존 시간(초)',
            formatNumber(before.bestTime),
            formatNumber(after.bestTime)],

        ['점수 중앙값',
            formatNumber(before.scoreMedian),
            formatNumber(after.scoreMedian)],

        ['점수 범위',
            before.scoreRange,
            after.scoreRange],

        ['생존 시간 중앙값(초)',
            formatNumber(before.timeMedian),
            formatNumber(after.timeMedian)],

        ['생존 시간 범위(초)',
            before.timeRange,
            after.timeRange],

        ['제거한 줄 중앙값',
            formatNumber(before.linesMedian),
            formatNumber(after.linesMedian)],

        ['제거한 줄 범위',
            before.linesRange,
            after.linesRange],

        ['장애물 상승 중앙값',
            formatNumber(before.garbageMedian),
            formatNumber(after.garbageMedian)],

        ['블록 배치 수 중앙값',
            formatNumber(before.placedMedian),
            formatNumber(after.placedMedian)],

        ['종료 원인',
            before.reasons,
            after.reasons]
    ];

    rows.forEach(row => appendRow(stats, row));

    const status =
        document.getElementById('record-status');

    if (storageWarning) {

        status.textContent = storageWarning;

    } else if (
        before.total >= 10 &&
        after.total >= 10
    ) {

        status.textContent =
            'COMPLETE · 전체 20회 비교 완료';

    } else if (before.total >= 10) {

        status.textContent =
            '30초 기록 완료 · 10초 설정으로 비교 진행';

    } else {

        status.textContent =
            '게임 종료 시 생존 기록이 자동 저장됩니다.';
    }

    document.getElementById('export-records')
        .disabled = records.length === 0;
}


// ========================================
// CSV 내보내기
// ========================================

function exportCSV() {

    const header = [
        '회차',
        '장애물상승간격(ms)',
        '점수',
        '제거한줄',
        '레벨',
        '생존시간(초)',
        '장애물상승횟수',
        '배치블록수',
        '미션목표(초)',
        '미션결과',
        '최고기록결과',
        '종료원인',
        '기록시각'
];

    const sorted = [...records].sort(
        (a, b) =>
            b.interval - a.interval || a.run - b.run
    );

    const rows = sorted.map(r => [
        r.run,
        r.interval,
        r.score,
        r.lines,
        r.level,
        r.seconds.toFixed(1),
        r.garbageRows,
        r.placedBlocks,
        r.missionTarget,
        r.missionResult,
        r.result,
        r.reason,
        r.date
    ]);

    const csv = [header, ...rows]
        .map(row =>
            row.map(value =>
                '"' +
                String(value).replaceAll('"', '""') +
                '"'
            ).join(',')
        )
        .join('\r\n');

    const blob = new Blob(
        ['\uFEFF' + csv],
        { type: 'text/csv;charset=utf-8;' }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');

    link.href = url;
    link.download = 'neon-block-survival-mission-records.csv';

    document.body.appendChild(link);

    link.click();
    link.remove();

    setTimeout(
        () => URL.revokeObjectURL(url),
        1000
    );
}


// ========================================
// 기록 초기화
// ========================================

function clearRecords() {

    if (!confirm(
        '생존 모드의 비교 기록을 삭제하시겠습니까?'
    )) return;

    records = [];

    saveRecords();
    renderRecords();
}


// ========================================
// 최초 실행
// ========================================

export function initRecords() {

    records = loadRecords();

    document.getElementById('export-records')
        .addEventListener('click', exportCSV);

    document.getElementById('clear-records')
        .addEventListener('click', clearRecords);

    renderRecords();
}
