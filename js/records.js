const STORAGE_KEY = 'neon-block-play-records-v1';
const INTERVALS = [800, 500];
const REQUIRED_RUNS = 10;

let records = [];
let storageWarning = '';


// ========================================
// 플레이 기록 불러오기 및 저장
// ========================================

function isValidRecord(r) {
    return r &&
        INTERVALS.includes(r.interval) &&
        Number.isFinite(r.score) &&
        r.score >= 0 &&
        Number.isFinite(r.lines) &&
        r.lines >= 0 &&
        Number.isFinite(r.level) &&
        r.level >= 1 &&
        Number.isFinite(r.seconds) &&
        r.seconds >= 0 &&
        ['SUCCESS', 'FAIL'].includes(r.result) &&
        typeof r.reason === 'string' &&
        typeof r.date === 'string';
}

function loadRecords() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);

        if (!raw) return [];

        const data = JSON.parse(raw);

        if (!Array.isArray(data) ||
            !data.every(isValidRecord)) {
            throw new Error('Invalid records');
        }

        return data;

    } catch (error) {
        storageWarning = '기존 기록을 불러오지 못했습니다.';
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

    } catch (error) {
        storageWarning =
            '브라우저 저장 실패: 새로고침 전에 CSV를 내보내세요.';
    }
}


// ========================================
// 통계 계산
// ========================================

function median(values) {
    if (!values.length) return null;

    const sorted = [...values].sort((a, b) => a - b);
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

    return Number(value.toFixed(1)).toLocaleString('ko-KR');
}

function getGroup(interval) {
    return records.filter(r => r.interval === interval);
}

function getStats(interval) {
    const group = getGroup(interval);
    const total = group.length;

    const success = group.filter(
        r => r.result === 'SUCCESS'
    ).length;

    const failure = total - success;

    const reasons = {};

    group
        .filter(r => r.result === 'FAIL')
        .forEach(r => {
            reasons[r.reason] =
                (reasons[r.reason] || 0) + 1;
        });

    return {
        total,
        success,
        failure,
        successRate: total
            ? (success / total * 100).toFixed(1) + '%'
            : '-',

        scoreMedian: median(group.map(r => r.score)),
        scoreRange: range(group.map(r => r.score)),

        timeMedian: median(group.map(r => r.seconds)),
        timeRange: range(group.map(r => r.seconds)),

        linesMedian: median(group.map(r => r.lines)),
        linesRange: range(group.map(r => r.lines)),

        reasons: Object.entries(reasons)
            .sort((a, b) => b[1] - a[1])
            .map(([reason, count]) =>
                `${reason} (${count}회)`
            )
            .join(', ') || '-'
    };
}


// ========================================
// 실제 플레이 기록 추가
// ========================================

export function recordPlay(data) {

    if (!isValidRecord(data)) return;

    const group = getGroup(data.interval);

    // 각 난이도별 최초 10회만 비교에 사용
    if (group.length >= REQUIRED_RUNS) {
        renderRecords();
        return;
    }

    records.push({
        ...data,
        run: group.length + 1
    });

    saveRecords();
    renderRecords();
}


// ========================================
// 표 렌더링
// ========================================

function appendRow(target, values) {

    const row = document.createElement('tr');

    values.forEach(value => {
        const cell = document.createElement('td');

        cell.textContent = String(value);

        if (value === 'SUCCESS') {
            cell.className = 'record-success';
        }

        if (value === 'FAIL') {
            cell.className = 'record-fail';
        }

        row.appendChild(cell);
    });

    target.appendChild(row);
}

function renderRecords() {

    const before = getStats(800);
    const after = getStats(500);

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

    const tbody = document.getElementById('record-body');

    tbody.replaceChildren();

    const sorted = [...records].sort(
        (a, b) =>
            b.interval - a.interval || a.run - b.run
    );

    if (!sorted.length) {
        appendRow(tbody, [
            '-', '-', '-', '-', '-',
            '-', '-', '기록 없음'
        ]);
    }

    sorted.forEach(r => {
        appendRow(tbody, [
            r.run,
            `${r.interval}ms`,
            r.score,
            r.lines,
            r.level,
            `${r.seconds.toFixed(1)}초`,
            r.result,
            r.reason
        ]);
    });

    const stats = document.getElementById('comparison-body');

    stats.replaceChildren();

    const rows = [
        ['플레이 횟수', before.total, after.total],
        ['성공 횟수', before.success, after.success],
        ['실패 횟수', before.failure, after.failure],
        ['성공률', before.successRate, after.successRate],

        ['점수 중앙값',
            formatNumber(before.scoreMedian),
            formatNumber(after.scoreMedian)],

        ['점수 범위',
            before.scoreRange,
            after.scoreRange],

        ['시간 중앙값(초)',
            formatNumber(before.timeMedian),
            formatNumber(after.timeMedian)],

        ['시간 범위(초)',
            before.timeRange,
            after.timeRange],

        ['줄 수 중앙값',
            formatNumber(before.linesMedian),
            formatNumber(after.linesMedian)],

        ['줄 수 범위',
            before.linesRange,
            after.linesRange],

        ['실패 원인',
            before.reasons,
            after.reasons]
    ];

    rows.forEach(row => appendRow(stats, row));

    const status = document.getElementById('record-status');

    if (storageWarning) {

        status.textContent = storageWarning;

    } else if (
        before.total >= 10 &&
        after.total >= 10
    ) {
        status.textContent =
            'COMPLETE · 전체 플레이 기록 20회 수집 완료';

    } else if (before.total >= 10) {

        status.textContent =
            '800ms 기록 완료 · 500ms 설정으로 비교 진행';

    } else {

        status.textContent =
            '실제 게임 성공 또는 실패 시 자동 기록됩니다.';
    }

    document.getElementById('export-records')
        .disabled = records.length === 0;
}


// ========================================
// CSV 파일 내보내기
// ========================================

function exportCSV() {

    const header = [
        '회차',
        '낙하간격(ms)',
        '점수',
        '제거한줄',
        '레벨',
        '플레이시간(초)',
        '결과',
        '실패원인',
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
        r.result,
        r.reason,
        r.date
    ]);

    const csv = [header, ...rows]
        .map(row => row.map(value =>
            '"' + String(value).replaceAll('"', '""') + '"'
        ).join(','))
        .join('\r\n');

    const blob = new Blob(
        ['\uFEFF' + csv],
        { type: 'text/csv;charset=utf-8;' }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = 'neon-block-play-records.csv';

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
}


// ========================================
// 기록 초기화
// ========================================

function clearRecords() {

    if (!confirm(
        '모든 난이도 비교 기록을 삭제하시겠습니까?'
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
