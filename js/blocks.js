export const COLS = 10;
export const ROWS = 20;

export const CONFIG = {
    dropInterval: 800,
    minimumInterval: 100,
    levelSpeed: 0.75,
    levelSeconds: 20,
    garbageInterval: 30000,
    garbageWarning: 3000,
    missionSeconds: 120
};

export const COLORS = {
    I: '#35dcff',
    O: '#ffdf61',
    T: '#bb83ff',
    S: '#46ecaa',
    Z: '#ff577d',
    J: '#5d83ff',
    L: '#ffa34f',
    G: '#69778c'
};

export const SHAPES = {
    I: [
        [0, 0, 0, 0],
        [1, 1, 1, 1],
        [0, 0, 0, 0],
        [0, 0, 0, 0]
    ],

    O: [
        [1, 1],
        [1, 1]
    ],

    T: [
        [0, 1, 0],
        [1, 1, 1],
        [0, 0, 0]
    ],

    S: [
        [0, 1, 1],
        [1, 1, 0],
        [0, 0, 0]
    ],

    Z: [
        [1, 1, 0],
        [0, 1, 1],
        [0, 0, 0]
    ],

    J: [
        [1, 0, 0],
        [1, 1, 1],
        [0, 0, 0]
    ],

    L: [
        [0, 0, 1],
        [1, 1, 1],
        [0, 0, 0]
    ]
};

export function makePiece(type) {
    const shape = SHAPES[type].map(row => row.slice());

    return {
        type,
        shape,
        x: Math.floor((COLS - shape.length) / 2),
        y: 0,
        rotation: 0
    };
}

export function rotateMatrix(matrix) {
    return matrix[0].map(
        (_, i) => matrix.map(row => row[i]).reverse()
    );
}

export function makeBag(random = Math.random) {
    const bag = Object.keys(SHAPES);

    for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));

        [bag[i], bag[j]] = [bag[j], bag[i]];
    }

    return bag;
}
