import {
    COLS,
    ROWS,
    COLORS,
    SHAPES
} from './blocks.js';

const SIZE = 30;

function drawCell(ctx, x, y, size, color, ghost = false) {
    ctx.save();

    if (ghost) {
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = color;
        ctx.fillRect(x + 2, y + 2, size - 4, size - 4);

        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 2, y + 2, size - 4, size - 4);

        ctx.restore();
        return;
    }

    const gradient = ctx.createLinearGradient(
        x, y, x + size, y + size
    );

    gradient.addColorStop(0, color);
    gradient.addColorStop(1, '#18213d');

    ctx.shadowColor = color;
    ctx.shadowBlur = 9;

    ctx.fillStyle = gradient;
    ctx.fillRect(x + 1, y + 1, size - 2, size - 2);

    ctx.shadowBlur = 0;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;

    ctx.strokeRect(
        x + 1.5,
        y + 1.5,
        size - 3,
        size - 3
    );

    ctx.fillStyle = '#ffffff55';
    ctx.fillRect(x + 4, y + 4, size - 8, 3);

    ctx.fillStyle = '#ffffff10';
    ctx.fillRect(x + 5, y + 9, size - 10, size - 14);

    ctx.restore();
}

function drawPiece(ctx, piece, ghost = false) {
    if (!piece) return;

    piece.shape.forEach((row, y) => {
        row.forEach((value, x) => {
            if (value) {
                const py = piece.y + y;

                if (py >= 0) {
                    drawCell(
                        ctx,
                        (piece.x + x) * SIZE,
                        py * SIZE,
                        SIZE,
                        COLORS[piece.type],
                        ghost
                    );
                }
            }
        });
    });
}

export function renderBoard(
    ctx,
    board,
    active,
    ghostY
) {
    ctx.fillStyle = '#080b17';
    ctx.fillRect(0, 0, 300, 600);

    ctx.strokeStyle = '#1a2035';
    ctx.lineWidth = 0.5;

    for (let x = 0; x <= COLS; x++) {
        ctx.beginPath();
        ctx.moveTo(x * SIZE, 0);
        ctx.lineTo(x * SIZE, ROWS * SIZE);
        ctx.stroke();
    }

    for (let y = 0; y <= ROWS; y++) {
        ctx.beginPath();
        ctx.moveTo(0, y * SIZE);
        ctx.lineTo(COLS * SIZE, y * SIZE);
        ctx.stroke();
    }

    board.forEach((row, y) => {
        row.forEach((type, x) => {
            if (type) {
                drawCell(
                    ctx,
                    x * SIZE,
                    y * SIZE,
                    SIZE,
                    COLORS[type]
                );
            }
        });
    });

    if (active) {
        drawPiece(ctx, {
            ...active,
            y: ghostY
        }, true);

        drawPiece(ctx, active);
    }
}

function previewPiece(ctx, type, centerX, centerY) {
    if (!type) return;

    const shape = SHAPES[type];
    const cells = [];
    const size = 19;

    shape.forEach((row, y) => {
        row.forEach((value, x) => {
            if (value) cells.push({ x, y });
        });
    });

    const minX = Math.min(...cells.map(p => p.x));
    const maxX = Math.max(...cells.map(p => p.x));
    const minY = Math.min(...cells.map(p => p.y));
    const maxY = Math.max(...cells.map(p => p.y));

    const width = (maxX - minX + 1) * size;
    const height = (maxY - minY + 1) * size;

    cells.forEach(p => {
        drawCell(
            ctx,
            centerX - width / 2 + (p.x - minX) * size,
            centerY - height / 2 + (p.y - minY) * size,
            size,
            COLORS[type]
        );
    });
}

export function renderPreviews(holdCtx, nextCtx, held, queue) {
    holdCtx.clearRect(
        0, 0,
        holdCtx.canvas.width,
        holdCtx.canvas.height
    );

    if (held) {
        previewPiece(holdCtx, held, 60, 50);
    } else {
        holdCtx.fillStyle = '#69728e';
        holdCtx.font = '12px Arial';
        holdCtx.textAlign = 'center';
        holdCtx.fillText('EMPTY', 60, 54);
    }

    nextCtx.clearRect(
        0, 0,
        nextCtx.canvas.width,
        nextCtx.canvas.height
    );

    queue.slice(0, 3).forEach((type, i) => {
        previewPiece(nextCtx, type, 60, 45 + i * 90);
    });
}
