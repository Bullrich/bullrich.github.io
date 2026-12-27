// The places in /journey, as shapes: the street, the HQ, the server room, the TV wall and the
// headset. Positions are in CSS pixels, y is up and the camera travels towards -z.
import { Atlas, LOOK, Mesh, Renderer, grow, mat } from "./journey-gl.js";

const { move, scale, turnX, turnY, turnZ, chain } = mat;

const NEON = ["#f26522", "#6c63ff", "#00b87c"];
const INK = "#0b0f1a";
const LIT = { light: 1 };

export const STREET = 1000; // width of the street
export const HALL = 330; // from the middle of the server room to the racks
const BLOCK = 1300; // from one company building to the next
const AISLE = 800; // from one project's rack to the next
const ROOM = 1000; // depth of the TV room
export const TV = { w: 306, h: 244 };

// Buildings by company size, from a house to a skyscraper: width, height, depth, then the size of
// the icon and how high it stands
export const SIZES = {
    1: { w: 420, h: 250, d: 300, icon: 150, at: 268 },
    2: { w: 480, h: 470, d: 340, icon: 210, at: 215 },
    3: { w: 620, h: 740, d: 420, icon: 280, at: 235 },
    4: { w: 680, h: 1080, d: 440, icon: 300, at: 330 },
    5: { w: 960, h: 2300, d: 700, icon: 440, at: 330 },
};

// The racks are a grid of 3 by 8 slots per bay. A project's drive fills the middle slot of the
// second row from the floor, so it has to be exactly this big
const RACK = { height: 620, columns: 3, rows: 8, w: 232, h: 64 };
const SLOT = { row: 1, column: 1, depth: 210 };
const slotY = row => 34 + row * 71.4;
export const DRIVE_HEIGHT = slotY(SLOT.row);

export const sideOf = i => (i % 2 ? 1 : -1);
export const jobZ = i => -900 - i * BLOCK;
export function layoutOf(jobs, projects) {
    const hqZ = jobZ(jobs - 1) - 1800;
    const rackZ = k => hqZ - 10 - AISLE * (k + 1.5);
    const hallEnd = hqZ - 10 - AISLE * (projects + 1);
    return { hqZ, rackZ, hallEnd, tvZ: hallEnd - ROOM };
}

// ---------- Icons, standing on y = 0 in a 200 by 200 space, up to 40 deep ----------

// Outlines traced from the Jam City logo
const JAM_CITY = [
    [
        [
            [95.5, 161.5],
            [103, 160.5],
            [104.5, 156.5],
            [105.5, 118.5],
            [108, 111.5],
            [108, 104.5],
            [99.5, 102.5],
            [97.5, 107.5],
            [97, 117],
            [94, 117],
            [92.5, 115.5],
            [92, 103.5],
            [71.5, 102.5],
            [70, 109],
            [72.5, 128.5],
            [73.5, 159.5],
            [79, 161.5],
            [91.5, 160.5],
        ],
        [
            [94, 133],
            [96, 133],
            [97.5, 131.5],
            [97.5, 124],
            [96, 122.5],
            [93.5, 122.5],
        ],
    ],
    [
        [
            [121, 161],
            [130, 160],
            [136.5, 137.5],
            [138.5, 158],
            [142, 159.5],
            [151.5, 160],
            [162.5, 158.5],
            [163.5, 155],
            [163.5, 126],
            [163.5, 105],
            [162, 104],
            [144, 103.5],
            [142.5, 110],
            [144, 135],
            [140.5, 113.5],
            [137.5, 104],
            [133, 102],
            [129, 102.5],
            [126, 106.5],
            [124, 121],
            [119, 139],
            [119, 103],
            [114.5, 101.5],
            [110.5, 104],
            [110, 159.5],
        ],
    ],
    [
        [
            [60, 160.5],
            [66.5, 160.5],
            [69, 159],
            [69.5, 125],
            [67.5, 110],
            [65, 106.5],
            [62, 105],
            [47.5, 103],
            [39.5, 104.5],
            [36.5, 108],
            [36.5, 131.5],
            [48, 133],
            [52.5, 131.5],
            [53, 117.5],
            [57, 117],
            [58.5, 120.5],
            [58, 139.5],
            [45, 139.5],
            [45, 157.5],
            [47.5, 160],
        ],
    ],
    [
        [
            [53, 97],
            [61.5, 96],
            [69, 88.5],
            [68, 70.5],
            [67, 69.5],
            [58, 69],
            [54.5, 70.5],
            [55, 83],
            [50.5, 82.5],
            [49, 79.5],
            [48.5, 67],
            [49.5, 64],
            [54.5, 62],
            [65.5, 62.5],
            [68.5, 61],
            [69, 42],
            [61.5, 38.5],
            [59.5, 40],
            [58, 38],
            [47, 38.5],
            [40, 42],
            [37, 46.5],
            [36, 56],
            [38.5, 80.5],
            [36.5, 86.5],
            [44.5, 95.5],
        ],
    ],
    [
        [
            [105.5, 97],
            [126, 96],
            [127.5, 86.5],
            [126, 71.5],
            [114.5, 72],
            [115, 40],
            [108, 38.5],
            [105.5, 38.5],
            [104.5, 40],
            [104.5, 72],
            [92, 73],
            [90, 90],
            [90.5, 95.5],
        ],
    ],
    [
        [
            [138.5, 97],
            [148, 96],
            [148, 78],
            [150, 76],
            [153.5, 76],
            [153.5, 96],
            [162.5, 95.5],
            [163, 60],
            [162, 40],
            [160.5, 38.5],
            [130, 40],
            [129, 51],
            [129.5, 58],
            [133, 60],
            [150.5, 60.5],
            [150, 63],
            [133, 65],
            [129.5, 69.5],
            [128.5, 94],
            [129.5, 96],
        ],
    ],
    [
        [
            [75.5, 96.5],
            [88, 95.5],
            [90, 83.5],
            [83, 81.5],
            [72.5, 82],
            [70.5, 93.5],
        ],
    ],
    [
        [
            [86.5, 78],
            [89.5, 77],
            [89, 39.5],
            [74, 39],
            [71, 43.5],
            [72, 62.5],
            [70.5, 76],
            [72, 77.5],
        ],
    ],
];

// The Meta logo: its outline, the two holes, and the two lighter stretches
const META = [
    [
        [-100.0, 85.0],
        [-98.8, 95.3],
        [-96.8, 105.5],
        [-94.2, 115.3],
        [-90.8, 124.6],
        [-86.8, 133.3],
        [-82.2, 141.2],
        [-76.9, 148.3],
        [-71.1, 154.4],
        [-64.7, 159.3],
        [-57.7, 163.0],
        [-50.3, 165.4],
        [-42.3, 166.2],
        [-37.2, 165.8],
        [-32.3, 164.9],
        [-27.5, 163.4],
        [-23.1, 161.4],
        [-18.8, 159.1],
        [-14.9, 156.5],
        [-11.3, 153.7],
        [-8.0, 150.8],
        [-5.0, 147.8],
        [-1.9, 144.2],
        [0.6, 141.1],
        [2.5, 138.8],
        [4.6, 141.0],
        [7.3, 144.4],
        [11.1, 148.7],
        [16.2, 153.7],
        [19.7, 156.7],
        [23.3, 159.5],
        [27.2, 161.8],
        [31.2, 163.7],
        [35.4, 165.1],
        [39.8, 166.0],
        [44.5, 166.3],
        [52.3, 165.5],
        [59.8, 163.1],
        [66.7, 159.2],
        [73.2, 154.0],
        [79.1, 147.5],
        [84.3, 140.0],
        [88.9, 131.6],
        [92.8, 122.4],
        [95.9, 112.5],
        [98.1, 102.0],
        [99.5, 91.2],
        [100.0, 80.0],
        [99.8, 72.8],
        [99.0, 66.1],
        [97.8, 60.0],
        [96.1, 54.5],
        [93.9, 49.6],
        [91.2, 45.2],
        [88.1, 41.6],
        [84.4, 38.5],
        [80.3, 36.1],
        [75.7, 34.4],
        [70.6, 33.4],
        [65.0, 33.0],
        [58.6, 33.6],
        [52.6, 35.4],
        [47.0, 38.2],
        [41.7, 41.9],
        [36.8, 46.5],
        [32.1, 51.8],
        [27.6, 57.7],
        [23.3, 64.1],
        [19.1, 70.9],
        [14.9, 78.0],
        [10.8, 85.2],
        [6.7, 92.5],
        [3.8, 97.4],
        [1.6, 100.8],
        [0.0, 102.8],
        [-1.2, 101.5],
        [-2.9, 98.8],
        [-5.1, 94.9],
        [-8.0, 89.6],
        [-11.5, 83.2],
        [-15.6, 75.7],
        [-19.7, 68.8],
        [-23.7, 62.4],
        [-27.6, 56.6],
        [-31.6, 51.3],
        [-35.6, 46.7],
        [-39.7, 42.7],
        [-44.0, 39.3],
        [-48.5, 36.7],
        [-53.1, 34.7],
        [-58.1, 33.6],
        [-63.3, 33.2],
        [-69.3, 33.5],
        [-74.7, 34.6],
        [-79.6, 36.3],
        [-84.0, 38.6],
        [-87.8, 41.7],
        [-91.0, 45.3],
        [-93.8, 49.6],
        [-96.0, 54.5],
        [-97.8, 60.0],
        [-99.0, 66.1],
        [-99.8, 72.8],
        [-100.0, 80.0],
    ],
    [
        [-10.3, 119.2],
        [-13.1, 123.1],
        [-16.0, 127.0],
        [-19.1, 130.9],
        [-22.4, 134.5],
        [-25.9, 137.7],
        [-29.6, 140.4],
        [-33.6, 142.5],
        [-37.8, 143.9],
        [-42.3, 144.3],
        [-47.5, 143.7],
        [-52.3, 141.9],
        [-56.8, 139.0],
        [-61.0, 135.0],
        [-64.9, 130.2],
        [-68.3, 124.6],
        [-71.3, 118.2],
        [-73.8, 111.2],
        [-75.8, 103.8],
        [-77.3, 95.9],
        [-78.2, 87.6],
        [-78.5, 79.2],
        [-78.0, 71.9],
        [-76.6, 65.9],
        [-74.3, 61.1],
        [-71.2, 57.7],
        [-67.4, 55.7],
        [-63.0, 55.0],
        [-58.4, 55.7],
        [-54.3, 57.6],
        [-50.6, 60.4],
        [-47.1, 64.0],
        [-43.9, 68.1],
        [-40.7, 72.5],
        [-37.5, 77.0],
        [-34.7, 81.2],
        [-32.0, 85.4],
        [-29.4, 89.4],
        [-27.0, 93.3],
        [-24.7, 96.8],
        [-22.7, 100.0],
    ],
    [
        [12.8, 124.5],
        [15.0, 128.7],
        [17.9, 132.9],
        [21.5, 136.9],
        [25.5, 140.8],
        [29.5, 143.8],
        [33.5, 145.9],
        [37.8, 147.2],
        [42.5, 147.7],
        [48.3, 147.0],
        [53.7, 145.0],
        [58.7, 141.8],
        [63.2, 137.5],
        [67.3, 132.3],
        [70.8, 126.3],
        [73.9, 119.6],
        [76.4, 112.4],
        [78.4, 104.6],
        [79.8, 96.6],
        [80.7, 88.3],
        [81.0, 80.0],
        [80.6, 72.7],
        [79.3, 66.5],
        [77.1, 61.6],
        [74.0, 58.1],
        [70.0, 55.9],
        [65.2, 55.2],
        [60.4, 56.1],
        [56.2, 58.7],
        [52.5, 62.3],
        [49.4, 66.2],
        [46.7, 70.0],
        [43.4, 74.7],
        [40.3, 79.3],
        [37.3, 84.0],
        [34.5, 88.6],
        [31.7, 93.3],
        [29.0, 97.9],
        [26.3, 102.4],
        [23.7, 107.0],
        [21.0, 111.4],
        [18.3, 115.9],
        [15.6, 120.2],
    ],
    [
        [16.2, 153.7],
        [25.5, 140.8],
        [21.5, 136.9],
        [17.9, 132.9],
        [15.0, 128.7],
        [12.8, 124.5],
        [2.5, 138.8],
        [4.6, 141.0],
        [7.3, 144.4],
        [11.1, 148.7],
    ],
    [
        [-10.3, 119.2],
        [0.0, 102.8],
        [-1.2, 101.5],
        [-2.9, 98.8],
        [-5.1, 94.9],
        [-8.0, 89.6],
        [-11.5, 83.2],
        [-22.7, 100.0],
    ],
];

const icons = {
    // A browser window with code in it
    browser(m) {
        m.box([0, 0, -10], [190, 190, 26], "#f26522");
        m.panel([0, 10, 3.5], [170, 138], INK, LIT);
        for (const x of [-78, -58, -38]) m.disc(x, 170, 9, 7, 8, INK);
        const stroke = (points, colour) =>
            m.ribbon(
                points.map(([x, y]) => [x, y, 13, colour, 22]),
                18,
                { light: 0.6 }
            );
        stroke(
            [
                [-32, 118],
                [-62, 82],
                [-32, 46],
            ],
            "#ffffff"
        );
        stroke(
            [
                [32, 118],
                [62, 82],
                [32, 46],
            ],
            "#ffffff"
        );
        stroke(
            [
                [14, 126],
                [-14, 38],
            ],
            "#f26522"
        );
    },
    // An arcade cabinet
    arcade(m) {
        const side = [
            [-42, 0],
            [46, 0],
            [46, 70],
            [30, 84],
            [8, 96],
            [14, 158],
            [34, 172],
            [30, 205],
            [-42, 205],
        ];
        m.at(chain(move(0, 0, 0), turnY(-90)), () => {
            m.extrude(side, 66, 10, "#6c63ff");
            m.extrude(side, -56, 10, "#6c63ff");
            m.extrude(
                side.map(([x, y]) => [x * 0.93 - 1, y * 0.98 + 1]),
                57,
                114,
                "#1c2045"
            );
        });
        m.panel([0, 176, 34], [112, 26], "#f2b84b", LIT);
        m.at(chain(move(0, 99, 12), turnX(-5)), () => {
            m.panel([0, 0, 1], [104, 58], "#00b87c", LIT);
            for (const [x, y] of [
                [-30, 34],
                [-10, 34],
                [10, 34],
                [30, 34],
                [-20, 20],
                [0, 20],
                [20, 20],
            ]) {
                m.panel([x, y, 2], [11, 9], INK, LIT);
            }
            m.panel([4, 5, 2], [18, 7], "#ffffff", LIT);
        });
        m.at(chain(move(0, 80, 32), turnX(-62)), () => {
            m.disc(-32, 0, 12, 4, 14, "#dfe3f0");
            m.disc(-32, 0, 22, 9, 10, "#f26522");
            m.disc(12, 0, 7, 8, 8, "#ffffff");
            m.disc(36, 0, 7, 8, 8, "#00b87c");
        });
        m.panel([0, 14, 45], [44, 40], "#f26522", LIT);
        m.panel([0, 20, 46], [30, 28], INK, LIT);
    },
    // A VR headset on a stand, looking at you: two bright lenses, and the strap over the top
    headset(m) {
        const green = "#00b87c";
        m.box([0, 0, -10], [104, 12, 56], "#6c63ff");
        m.box([0, 12, -14], [16, 56, 16], "#6c63ff");
        const body = [
            [-80, 95],
            [80, 95],
            [90, 91],
            [95, 80],
            [95, 20],
            [90, 6],
            [76, 0],
            [32, 0],
            [15, 24],
            [-15, 24],
            [-32, 0],
            [-76, 0],
            [-90, 6],
            [-95, 20],
            [-95, 80],
            [-90, 91],
        ];
        const lens = [
            [-26, 0],
            [26, 0],
            [32, 6],
            [32, 36],
            [26, 42],
            [-26, 42],
            [-32, 36],
            [-32, 6],
        ];
        m.at(move(0, 62, 0), () => {
            m.extrude(body, 14, 52, "#1c2440");
            m.extrude(grow(body, 2), 19, 14, green, { light: 0.55, holes: [grow(body, -7)] });
            for (const x of [-46, 46]) {
                m.at(move(x, 34, 0), () => {
                    m.extrude(grow(lens, 5), 17, 4, "#0b0f1a");
                    m.extrude(lens, 20, 4, "#19e6a0", LIT);
                    m.panel([-12, 26, 20.5], [20, 7], "#d8fff0", LIT);
                });
            }
            const arch = Array.from({ length: 21 }, (_, i) => {
                const angle = Math.PI * (1 - i / 20);
                return [Math.cos(angle) * 84, 88 + Math.sin(angle) * 48, 13, green, 2];
            });
            m.ribbon(arch, 22, { light: 0.4 });
        });
    },
    // A bank with columns
    bank(m) {
        m.box([0, 0, -20], [200, 14, 76], "#f26522");
        m.box([0, 14, -20], [184, 12, 62], "#f26522");
        m.box([0, 26, -36], [156, 98, 16], "#3a2447");
        for (const x of [-66, -22, 22, 66]) {
            m.at(chain(move(x, 26, -4), turnX(-90)), () => m.disc(0, 0, 98, 12, 98, "#f4efe4"));
            m.box([x, 26, -4], [30, 8, 30], "#f4efe4");
            m.box([x, 116, -4], [30, 8, 30], "#f4efe4");
        }
        m.box([0, 124, -20], [188, 16, 64], "#f26522");
        m.extrude(
            [
                [-100, 140],
                [100, 140],
                [0, 202],
            ],
            12,
            64,
            "#f26522"
        );
        m.extrude(
            [
                [-74, 147],
                [74, 147],
                [0, 193],
            ],
            14,
            4,
            INK
        );
        m.disc(0, 163, 22, 13, 10, "#f2b84b", LIT);
    },
    // Polkadot, for Parity
    polkadot(m) {
        for (let i = 0; i < 6; i++) {
            m.at(chain(move(0, 100, 0), turnZ(i * 60)), () =>
                m.disc(0, 74, 16, 30, 34, "#e6007a", { light: 0.45 }, 0.6)
            );
        }
    },
    meta(m) {
        const [outline, left, right, ...light] = META;
        m.extrude(outline, 16, 30, "#1f86ea", { light: 0.4, holes: [left, right] });
        light.forEach(part => m.extrude(part, 16.8, 4, "#25aeff", { light: 0.5 }));
    },
    jamcity(m) {
        m.box([0, 0, -14], [200, 200, 28], "#ff1068", { light: 0.3 });
        const fit = loop => loop.map(([x, y]) => [(x - 100) * 1.25, (y - 100) * 1.25 + 100]);
        JAM_CITY.forEach(([letter, ...holes]) =>
            // Shallow, and with the holes a touch wider, so the hole in the A stays open from the side
            m.extrude(fit(letter), 5, 5, "#ffffff", {
                light: 0.35,
                holes: holes.map(hole => grow(fit(hole), 1.6)),
            })
        );
    },
    office(m) {
        m.box([0, 0, -20], [120, 200, 60], "#f26522");
        for (let i = 0; i < 12; i++) {
            m.panel(
                [-36 + (i % 3) * 36, 36 + Math.floor(i / 3) * 38, 11],
                [20, 22],
                "#ffe2a8",
                LIT
            );
        }
    },
};

// The blue square monster, after the logo of Javier's own studio: one solid shape, so no seams.
// Its feet are on y = 0
const MONSTER = [
    [0, 0],
    [222, 0],
    [222, 270],
    [302, 270],
    [302, 330],
    [222, 330],
    [222, 355],
    [192, 355],
    [192, 330],
    [113, 330],
    [113, 355],
    [83, 355],
    [83, 112],
    [0, 112],
];
function monster(m) {
    const fit = ([x, y]) => [x * 0.507 - 77, (355 - y) * 0.507];
    const shape = MONSTER.map(fit);
    m.insideOut(() => m.extrude(grow(shape, 3.5), 38.5, 77, "#000000", LIT));
    m.extrude(shape, 35, 70, "#4a95c9");
    const mark = (x, y, w, h) => {
        const [a, b] = fit([x + w / 2, y + h]);
        m.panel([a, b, 35.5], [w * 0.507, h * 0.507], "#000000", LIT);
    };
    mark(37, 30, 21, 21); // eyes
    mark(117, 30, 23, 23);
    mark(160, 116, 7, 58); // arm
    mark(204, 116, 7, 58);
    mark(160, 169, 51, 7);
}

// A VR headset, 200 wide. It faces +z, with the lenses at the back
function headset(m, glow) {
    const round = (w, h, r) => {
        const points = [];
        for (const [cx, cy, from] of [
            [w / 2 - r, r, -90],
            [w / 2 - r, h - r, 0],
            [r - w / 2, h - r, 90],
            [r - w / 2, r, 180],
        ]) {
            for (let a = 0; a <= 90; a += 18) {
                const angle = ((from + a) * Math.PI) / 180;
                points.push([cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]);
            }
        }
        return points;
    };
    m.extrude(round(200, 104, 34), 30, 62, "#e4e7f2");
    m.at(move(0, 14, 0), () => m.extrude(round(178, 76, 26), 33, 4, "#141a2c"));
    m.panel([-52, 70, 33.6], [46, 6], glow, LIT);
    m.at(move(0, 6, 0), () => m.extrude(round(184, 92, 30), -30, 18, "#0b0f1c"));
    m.at(turnY(180), () => {
        for (const x of [-44, 44]) {
            m.disc(x, 52, 50, 35, 4, "#3a4468");
            m.disc(x, 52, 52, 28, 4, "#0a0e19", LIT);
            m.disc(x + 8, 62, 53, 8, 2, "#4c5c8c", LIT);
        }
    });
    // The strap: a band around the head and one over it
    const band = Array.from({ length: 13 }, (_, i) => {
        const angle = (i / 12) * Math.PI;
        return [Math.cos(angle) * 97, -Math.sin(angle) * 150 - 40];
    });
    for (let i = 0; i < 12; i++) {
        const [[x, z], [p, q]] = [band[i], band[i + 1]];
        const length = Math.hypot(p - x, q - z) + 3;
        const angle = (Math.atan2(-(q - z), p - x) * 180) / Math.PI;
        m.at(chain(move((x + p) / 2, 80, (z + q) / 2), turnY(angle)), () =>
            m.box([0, 0, 0], [length, 22, 6], "#3a4468")
        );
    }
}

// ---------- Projects, as they sit inside a drive ----------

const exhibits = {
    // A robot reading a story
    robot(m) {
        for (const x of [-16, 16]) m.box([x, 0, 0], [16, 26, 24], "#e8ebf5");
        m.box([0, 26, 0], [64, 46, 38], "#00b87c");
        m.box([0, 74, 0], [86, 52, 48], "#00b87c");
        m.box([0, 126, 0], [6, 14, 6], "#e8ebf5");
        m.box([0, 138, 0], [14, 14, 14], "#f26522", LIT);
        m.panel([0, 86, 24.6], [68, 28], INK, LIT);
        for (const x of [-16, 16]) m.disc(x, 100, 26, 7, 1, "#f2b84b", LIT);
        for (const side of [-1, 1]) {
            m.box([side * 41, 40, 14], [14, 14, 44], "#00a06c");
            m.box([side * 48, 88, 0], [10, 22, 22], "#e8ebf5");
            m.at(chain(move(side * 18, 30, 44), turnY(-side * 24)), () => {
                m.box([0, 0, -3], [40, 44, 5], "#f26522");
                m.box([0, 3, 1], [35, 38, 4], "#ffffff");
                for (const y of [12, 20, 28]) m.panel([0, y, 3.4], [24, 2.5], "#8b93ad");
            });
        }
    },
    // A safe with moons
    cube(m) {
        m.box([0, 16, 0], [92, 92, 84], "#6c63ff");
        for (const x of [-40, 40])
            for (const y of [16, 96]) m.box([x, y, 0], [14, 14, 88], "#8f88ff");
        m.box([0, 46, 42], [36, 36, 6], "#f2b84b");
        m.disc(0, 68, 46.4, 7, 1, INK);
        m.panel([0, 53, 46.4], [6, 14], INK);
        m.box([0, 0, 0], [50, 16, 50], "#e8ebf5");
        m.box([-84, 74, 0], [22, 22, 22], "#f26522");
        m.box([82, 34, 10], [18, 18, 18], "#00b87c");
        m.box([56, 126, -16], [16, 16, 16], "#f2b84b");
    },
    // One coin that turns into three
    splitter(m) {
        const coin = (x, y, r) => {
            m.disc(x, y, 8, r, 16, "#f2b84b");
            m.disc(x, y, 9.5, r * 0.72, 2, "#d89a2a");
            m.panel([x, y - r * 0.4, 10], [r * 0.22, r * 0.8], "#fff2c8", LIT);
        };
        coin(0, 112, 32);
        m.box([0, 50, 0], [12, 32, 12], "#f26522");
        m.box([0, 42, 0], [168, 12, 12], "#f26522");
        for (const x of [-78, 0, 78]) {
            m.box([x, 30, 0], [12, 14, 12], "#f26522");
            coin(x, 18, 18);
        }
    },
    crate(m) {
        m.box(
            [0, 0, 0],
            [100, 84, 90],
            "#a86f42",
            { look: LOOK.boards },
            { look: LOOK.boards, cell: [100, 17] }
        );
    },
};

// ---------- The world ----------

export class World {
    constructor(canvas) {
        this.renderer = new Renderer(canvas);
    }

    // jobs: { company, landmark, scale }, projects: { name, exhibit }, plus the words for the neon
    // signs and the names on the racks
    build({ jobs, projects, signs, names, narrow, wide }) {
        this.renderer.clear();
        this.atlas = new Atlas();
        this.layout = layoutOf(jobs.length, projects.length);
        this.solid = new Mesh();
        this.soft = new Mesh();
        this.inside = new Mesh();
        this.insideSoft = new Mesh();
        this.moving = {};
        this.signTiles = {};

        this.buildStreet(jobs, signs, narrow, wide);
        this.buildHq();
        this.buildServers(projects, names);
        this.buildTvs(narrow);
        const make = paint => {
            const mesh = new Mesh();
            paint(mesh);
            return this.renderer.upload(mesh);
        };
        this.ground = this.makeGround();
        this.headset = make(m => headset(m, "#00b87c"));
        this.car = make(m => {
            m.box([0, 0, 0], [90, 16, 34], "#c9d2e6");
            m.box([-6, 16, 0], [46, 12, 26], INK);
            m.panel([0, -8, 17.4], [80, 5], "#25aeff", LIT);
            m.box([-46, 4, 0], [4, 8, 26], "#ff5a2a", LIT);
            m.box([46, 4, 0], [4, 8, 26], "#fff2c8", LIT);
        });
        this.carGlow = make(m => {
            m.panel([-110, -22, 0], [190, 56], "#ff6a2a", { look: LOOK.glow, alpha: 0.9 });
        });
        for (const name of ["solid", "soft", "inside", "insideSoft"]) {
            this[name] = this.renderer.upload(this[name]);
        }
        this.renderer.useAtlas(this.atlas);
        this.atlas = null;
    }

    // A neon sign: a slab with a glowing frame and text, its bottom centre at x, y, z
    sign(m, soft, text, [x, y, z], [w, h], colour, upright = false) {
        const tile = this.atlas.text(
            text,
            Math.min(900, w * 1.6),
            Math.min(200, h * 1.6),
            "#ffffff",
            null,
            upright
        );
        m.box([x, y, z], [w, h, 12], INK);
        const edge = 5;
        m.box([x, y - edge, z], [w + edge * 2, edge, 16], colour, LIT);
        m.box([x, y + h, z], [w + edge * 2, edge, 16], colour, LIT);
        for (const side of [-1, 1])
            m.box([x + side * (w / 2 + edge / 2), y, z], [edge, h, 16], colour, LIT);
        m.panel([x, y, z + 6.6], [w, h], colour, { look: LOOK.picture, tile, light: 1 });
        soft.panel([x, y - h * 0.7, z - 8], [w * 1.5 + h, h * 2.4], colour, {
            look: LOOK.glow,
            alpha: 0.5,
        });
    }

    buildStreet(jobs, signs, narrow, wide) {
        const { solid, soft, layout } = this;
        jobs.forEach((job, i) => {
            const side = sideOf(i);
            const place = chain(move((side * STREET) / 2, 0, jobZ(i)), turnY(-side * 90));
            solid.at(place, m => soft.at(place, s => this.company(m, s, job, i, side, wide)));
        });

        // Ordinary towers fill the gaps
        let n = 0;
        for (const side of [-1, 1]) {
            for (let z = 700; z > layout.hqZ + 420; z -= 400) {
                const taken = jobs.some(({ scale: size }, i) => {
                    const room = SIZES[size].w / 2 + 25;
                    return sideOf(i) === side && z - 360 < jobZ(i) + room && z > jobZ(i) - room;
                });
                n++;
                if (!taken) this.tower(side, z, n, signs[n % signs.length]);
                // A second row behind, so there are no holes in the skyline
                this.tower(side, z - 150, n + 40, null, 620);
            }
        }
        // Street lamps
        for (let z = 200; z > layout.hqZ + 500; z -= 650) {
            const side = (z / 650) % 2 < 1 ? 1 : -1;
            {
                const x = side * 455;
                solid.box([x, 0, z], [8, 250, 8], "#2b3350");
                solid.box([x - side * 26, 250, z], [60, 6, 10], "#2b3350");
                solid.box([x - side * 50, 243, z], [26, 7, 14], "#ffe2a8", LIT);
                soft.panel([x - side * 50, 196, z + 8], [120, 100], "#ffc36b", {
                    look: LOOK.glow,
                    alpha: 0.5,
                });
            }
        }
    }

    tower(side, z, n, sign, back = 0) {
        const { solid, soft } = this;
        const colour = NEON[n % 3];
        const height = 300 + ((n * 173) % 460) + (back ? 260 : 0);
        const width = back ? 420 : 300;
        const depth = back ? 380 : 350;
        const x = side * (STREET / 2 + back + width / 2);
        const middle = z - depth / 2;
        const wall = { look: LOOK.windows, cell: [36, 48], seed: n };
        const base = { colour: mixed(colour, INK, 0.45) };
        solid.box([x, 0, middle], [width, height, depth], "#141a2c", {}, { ...wall, ...base });
        this.rim(x, height, middle, width, depth, colour);
        if (n % 3 === 0) {
            solid.box(
                [x, height, middle],
                [width - 90, 150, depth - 110],
                "#141a2c",
                {},
                { ...wall, ...base }
            );
            this.rim(x, height + 150, middle, width - 90, depth - 110, colour);
        } else if (n % 3 === 1) {
            solid.box([x, height, middle], [5, 110, 5], "#5a6796");
            solid.box([x, height + 110, middle], [9, 9, 9], "#ff3b3b", {
                look: LOOK.blink,
                seed: n * 0.13,
            });
            solid.box([x + 50, height, middle + 40], [70, 34, 50], "#2b3350");
        } else {
            // A water tank on legs
            for (const [a, b] of [
                [-22, -22],
                [22, -22],
                [-22, 22],
                [22, 22],
            ]) {
                solid.box([x + a, height, middle + b], [5, 34, 5], "#3a2a22");
            }
            solid.at(chain(move(x, height + 34, middle), turnX(-90)), m =>
                m.disc(0, 0, 52, 34, 52, "#6b4629")
            );
        }
        if (sign && n % 2) {
            // Sticks out over the pavement, readable from both directions
            const tall = Math.min(230, 60 + sign.length * 18);
            const tile = (this.signTiles[sign] ??= this.atlas.text(
                sign.toUpperCase(),
                80,
                Math.round(tall * 1.6),
                "#ffffff",
                null,
                true
            ));
            const at = [side * (STREET / 2 - 34), height * 0.5, z - 60];
            solid.box(at, [50, tall, 10], INK);
            solid.box([at[0], at[1] - 5, at[2]], [58, 5, 14], colour, LIT);
            solid.box([at[0], at[1] + tall, at[2]], [58, 5, 14], colour, LIT);
            for (const turn of [0, 180]) {
                solid.at(chain(move(...at), turnY(turn)), m =>
                    m.panel([0, 0, 5.6], [48, tall], colour, { look: LOOK.picture, tile, light: 1 })
                );
            }
            soft.panel([at[0], at[1] - 50, at[2] - 9], [150, tall + 100], colour, {
                look: LOOK.glow,
                alpha: 0.35,
            });
        }
    }

    // A glowing line around the edge of a roof
    rim(x, y, z, w, d, colour) {
        for (const side of [-1, 1]) {
            this.solid.box([x, y - 3, z + (side * d) / 2], [w + 5, 5, 5], colour, LIT);
            this.solid.box([x + (side * w) / 2, y - 3, z], [5, 5, d + 5], colour, LIT);
        }
    }

    // One company's building. It faces +z, with the street in front
    company(m, soft, { company, landmark, scale: size }, i, side, wide) {
        const { w, h, d, icon, at } = SIZES[size];
        const colour = NEON[i % 3];
        const back = -d / 2;
        const small = size === "1";
        if (small) {
            this.house(m, soft, w, h, d, colour);
            this.sign(
                m,
                soft,
                company.toUpperCase(),
                [0, h - 62, 9],
                [Math.min(330, 70 + company.length * 15), 40],
                "#f26522"
            );
        } else {
            const wall = { look: LOOK.windows, seed: i + 3, colour: mixed(colour, INK, 0.62) };
            m.box([0, 0, back], [w, h, d], "#141a2c", {}, { ...wall, cell: [58, 70] });
            for (const [y, inset] of size === "5"
                ? [
                      [h, 0],
                      [h + 420, 120],
                  ]
                : [[h, 0]]) {
                if (inset)
                    m.box(
                        [0, h, back],
                        [w - inset * 2, 420, d - inset * 2],
                        "#141a2c",
                        {},
                        { ...wall, cell: [58, 70] }
                    );
                for (const s of [-1, 1]) {
                    m.box(
                        [0, y - 4, back + s * (d / 2 - inset)],
                        [w - inset * 2 + 8, 8, 8],
                        colour,
                        LIT
                    );
                    m.box(
                        [s * (w / 2 - inset), y - 4, back],
                        [8, 8, d - inset * 2 + 8],
                        colour,
                        LIT
                    );
                }
            }
            for (const s of [-1, 1]) m.box([s * (w / 2), 0, 0], [8, h, 8], colour, LIT);
            // Lit ground floor with a door in the middle
            const front = Math.min(w - 40, 560);
            m.box([0, 0, 4], [front, 176, 10], "#1c2338");
            const pane = (front - 170) / 2 - 24;
            for (const s of [-1, 1]) {
                const x = s * (85 + pane / 2 + 6);
                m.panel([x, 34, 9.6], [pane, 112], "#e8b765", LIT);
                m.box([x, 34, 11], [5, 112, 4], "#1c2338");
                m.box([x, 24, 12], [pane + 8, 10, 10], colour);
                m.box([s * 33, 6, 11], [60, 138, 4], "#ffe2a8", LIT);
                m.box([s * 9, 66, 15], [4, 26, 5], "#8a5a35");
            }
            m.box([0, 176, 44], [front + 40, 16, 88], colour);
            m.panel([0, 178, 88.5], [front + 40, 5], "#ffffff", { light: 1, alpha: 1 });
            soft.panel([0, -30, 30], [front + 120, 250], "#ffc36b", {
                look: LOOK.glow,
                alpha: 0.35,
            });
            const wideSign =
                size === "5" ? [520, 130] : [Math.min(w - 60, 110 + company.length * 30), 78];
            this.sign(m, soft, company.toUpperCase(), [0, at + icon + 34, 14], wideSign, "#f26522");
        }

        if (landmark === "monster") {
            // Javier's own studio: the monster is in the front yard, or on the roof where a card
            // would hide the yard
            const spot = wide
                ? chain(move(84, 0, 150), turnY(side * 40), scale(1.02))
                : chain(move(0, h + 158, -70), turnY(side * 40), scale(0.95));
            m.at(spot, monster);
            return;
        }
        // The icon stands out from the wall on two brackets, lit from behind
        const grow = icon / 200;
        for (const s of [-1, 1])
            m.box([s * icon * 0.22, at + icon * 0.35, 18], [10, 10, 40], "#2b3350");
        m.at(
            chain(move(0, at, 56), scale(grow, grow, Math.min(1.5, grow))),
            icons[landmark] ?? icons.office
        );
        const halo =
            { meta: "#2b8cff", jamcity: "#ff1068", polkadot: "#e6007a" }[landmark] ?? colour;
        soft.panel([0, at - icon * 0.3, 12], [icon * 1.7, icon * 1.6], halo, {
            look: LOOK.glow,
            alpha: 0.38,
        });
    }

    house(m, soft, w, h, d, colour) {
        const boards = { look: LOOK.boards, cell: [w, 22] };
        const cream = "#e3d6bf";
        m.box([0, 0, -d / 2], [w, h, d], cream, {}, { ...boards });
        const rise = 170;
        // Gables at both ends, then two thick slabs of roof with an overhang
        const gable = [
            [-w / 2, h],
            [w / 2, h],
            [0, h + rise],
        ];
        m.extrude(gable, 0, d, "#d3c5ab");
        const slope = Math.hypot(w / 2, rise);
        const lean = (Math.atan2(rise, w / 2) * 180) / Math.PI;
        for (const s of [-1, 1]) {
            m.at(chain(move(s * (w / 4), h + rise / 2, -d / 2), turnZ(-s * lean)), roof => {
                roof.box([s * 14, 0, 0], [slope + 34, 16, d + 60], "#a8431a");
                for (let row = 0; row < 8; row++) {
                    roof.box(
                        [s * (14 - slope / 2 + row * (slope / 7.4)), 16, 0],
                        [6, 4, d + 60],
                        "#7d2f10"
                    );
                }
            });
        }
        m.box(
            [w * 0.27, h + 60, -d * 0.6],
            [46, 130, 46],
            "#7a3a22",
            { look: LOOK.boards },
            { look: LOOK.boards, cell: [46, 13] }
        );
        // Door with a step and a light
        m.box([0, 0, 3], [100, 158, 8], "#ffffff");
        m.box([0, 0, 6], [82, 148, 6], colour);
        m.box([28, 68, 11], [8, 8, 6], "#f2b84b");
        m.box([0, 0, 26], [130, 10, 46], "#8b8577");
        for (const x of [-140, 140]) {
            m.box([x, 62, 3], [98, 92, 8], "#ffffff");
            m.panel([x, 70, 7.6], [82, 76], "#ffd98a", LIT);
            m.box([x, 70, 8], [5, 76, 4], "#ffffff");
            m.box([x, 105, 8], [82, 5, 4], "#ffffff");
            m.box([x, 48, 14], [92, 16, 22], "#7a4f2d");
            for (let k = -2; k < 3; k++)
                m.box([x + k * 17, 62, 14], [12, 14, 12], k % 2 ? "#00b87c" : "#f26522");
            soft.panel([x, 30, 14], [170, 150], "#ffc36b", { look: LOOK.glow, alpha: 0.3 });
        }
        // Picket fence, with a gap for the path
        for (const s of [-1, 1]) {
            m.box([s * 160, 18, 92], [180, 6, 5], "#ffffff");
            for (let k = 0; k < 8; k++) m.box([s * (76 + k * 24), 0, 96], [13, 46, 5], "#ffffff");
        }
    }

    // ---------- Blue Square Monster HQ, across the end of the street ----------

    buildHq() {
        const { hqZ } = this.layout;
        const blue = "#7cc4f5";
        const wall = { look: LOOK.windows, cell: [84, 90], seed: 5, colour: "#3d86bd" };
        const place = move(0, 0, hqZ);
        this.solid.at(place, m =>
            this.soft.at(place, soft => {
                // Built around the doorway, 300 wide and 430 high
                for (const s of [-1, 1])
                    m.box([s * 750, 0, -60], [1200, 430, 120], "#16324c", {}, wall);
                m.box([0, 430, -60], [2700, 460, 120], "#16324c", {}, wall);
                m.box([0, 882, 0], [2710, 10, 14], blue, LIT);
                for (const s of [-1, 1]) m.box([s * 156, 0, 6], [12, 442, 20], blue, LIT);
                m.box([0, 430, 6], [324, 12, 20], blue, LIT);
                m.box([0, 442, 70], [460, 18, 140], "#2c5f8a");
                soft.panel([0, -60, 24], [760, 640], blue, { look: LOOK.glow, alpha: 0.12 });
                this.sign(m, soft, "BLUE SQUARE MONSTER", [0, 560, 10], [860, 110], blue);
                m.box([0, 890, -60], [460, 30, 110], "#2c5f8a");
                m.at(chain(move(0, 920, -50), scale(2.3)), monster);
            })
        );
        const door = new Mesh();
        door.box([0, 0, 0], [150, 430, 8], "#24506f");
        door.panel([0, 14, 4.6], [128, 402], "#3b7ba6", { light: 0.5 });
        door.panel([0, 200, 5.2], [128, 4], blue, LIT);
        this.moving.door = this.renderer.upload(door);
    }

    // ---------- The server room ----------

    buildServers(projects, names) {
        const { hqZ, hallEnd, rackZ } = this.layout;
        const m = this.inside;
        const length = hqZ - 10 - hallEnd;
        const middle = hqZ - 10 - length / 2;
        const floor = (y, colour, options, up) => {
            const [a, b] = [HALL, length / 2];
            const corners = [
                [-a, y, middle + b],
                [a, y, middle + b],
                [a, y, middle - b],
                [-a, y, middle - b],
            ];
            m.face(up ? corners : corners.reverse(), colour, options);
        };
        const tiles = [6, Math.round(length / 110)];
        const uv = [[0, 0], [tiles[0], 0], tiles, [0, tiles[1]]];
        floor(1, "#2b3456", { look: LOOK.tiles, uv }, true);
        floor(RACK.height, "#10162a", {}, false);
        m.box([0, 1, middle], [12, 1.5, length], "#4a95c9", LIT);
        for (const s of [-1, 1])
            m.box([s * (HALL - 16), 1, middle], [4, 1.5, length], "#4a95c9", LIT);

        // The names on the racks, one tile each
        const labels = names.map(name => this.atlas.text(name, 300, 56, "#ffffff"));
        for (let z = hqZ - 210; z > hallEnd; z -= AISLE / 2) {
            m.box([0, RACK.height - 12, z], [210, 10, 120], "#dcecff", LIT);
            this.insideSoft.panel([0, RACK.height - 130, z], [560, 220], "#9cc8ff", {
                look: LOOK.glow,
                alpha: 0.09,
            });
            // Cable trays
            for (const s of [-1, 1])
                m.box([s * 230, RACK.height - 40, z], [70, 8, AISLE / 2], "#232b47");
            for (const s of [-1, 1])
                m.box([s * 215, RACK.height - 32, z], [16, 12, AISLE / 2], NEON[s + 1] ?? NEON[1]);
        }

        for (const side of [-1, 1]) {
            for (let k = 0; k <= projects.length; k++) {
                const own = projects.findIndex(
                    (project, i) => i === k - 1 && sideOf(project.index) === side
                );
                const place = chain(
                    move(side * HALL, 0, hqZ - 10 - (k + 0.5) * AISLE),
                    turnY(-side * 90)
                );
                m.at(place, () => this.rack(k * 2 + (side > 0 ? 1 : 0), own >= 0, labels));
            }
        }

        this.moving.drives = projects.map(({ name, exhibit, index }, k) => {
            const side = sideOf(index);
            const { w, h } = RACK;
            const { depth } = SLOT;
            const edge = "#7cc4f5";
            const tray = new Mesh();
            // Open at the top, light coming from inside
            tray.box([0, 0, 0], [w, 5, depth], "#16213d");
            tray.face(
                [
                    [-w / 2 + 5, 6, depth / 2 - 5],
                    [w / 2 - 5, 6, depth / 2 - 5],
                    [w / 2 - 5, 6, -depth / 2 + 5],
                    [-w / 2 + 5, 6, -depth / 2 + 5],
                ],
                "#5fb4f2",
                LIT
            );
            for (const s of [-1, 1]) {
                tray.box([(s * (w - 5)) / 2, 0, 0], [5, h, depth], "#1b3557");
                tray.box([(s * (w - 5)) / 2, h, 0], [6, 3, depth], edge, LIT);
            }
            tray.box([0, 0, -depth / 2 + 3], [w, h, 5], "#1b3557");
            tray.box([0, 0, depth / 2 - 4], [w, h, 8], "#16213d");
            tray.box([0, h, depth / 2 - 4], [w, 3, 9], edge, LIT);
            tray.box([0, 0, depth / 2 - 3], [w, 3, 9], edge, LIT);
            const tile = this.atlas.text(name.toUpperCase(), 420, 90, "#ffffff");
            tray.panel([0, 8, depth / 2 + 0.6], [w - 24, h - 14], "#ffffff", {
                look: LOOK.picture,
                tile,
                light: 1,
            });
            const lid = new Mesh();
            lid.box([0, 0, 0], [w, depth, 6], "#1f2c4e");
            for (const [y, tall] of [
                [0, 5],
                [depth - 5, 5],
            ])
                lid.box([0, y, 0], [w + 2, tall, 9], edge, LIT);
            for (const s of [-1, 1]) lid.box([s * (w / 2 - 2), 0, 0], [5, depth, 9], edge, LIT);
            for (let row = 0; row < 5; row++)
                lid.box([0, 34 + row * 34, 4], [w - 60, 8, 4], "#33446f");
            const model = new Mesh();
            (exhibits[exhibit] ?? exhibits.crate)(model);
            const glow = new Mesh();
            glow.panel([0, -20, -20], [330, 260], "#5fb4f2", { look: LOOK.glow, alpha: 0.6 });
            const upload = mesh => this.renderer.upload(mesh);
            return {
                place: chain(move(side * (HALL - 8), DRIVE_HEIGHT, rackZ(k)), turnY(-side * 90)),
                tray: upload(tray),
                lid: upload(lid),
                model: upload(model),
                glow: upload(glow),
            };
        });
    }

    // One bay of racks, 800 wide, facing +z
    rack(seed, hasDrive, labels) {
        const m = this.inside;
        const { columns, rows, w, h, height } = RACK;
        m.panel([0, 0, -1], [AISLE, height], "#070a13");
        for (let c = 0; c <= columns; c++) {
            m.box(
                [-AISLE / 2 + c * (AISLE / columns), 0, 2],
                [c % columns ? 30 : 16, height, 26],
                "#1c2440"
            );
        }
        m.box([0, height - 26, 2], [AISLE, 26, 26], "#1c2440");
        m.box([0, 0, 2], [AISLE, 30, 26], "#1c2440");
        for (let column = 0; column < columns; column++) {
            for (let row = 0; row < rows; row++) {
                if (hasDrive && row === SLOT.row && column === SLOT.column) continue;
                const n = seed * 24 + row * 3 + column;
                const x = (column - 1) * (AISLE / columns);
                const y = slotY(row);
                m.box([x, y, 2], [w, h, 12], n % 5 === 2 ? "#33406b" : "#262f50");
                m.box([x, y, 4], [w, 3, 12], "#465487");
                const colour = NEON[n % 3];
                for (const lamp of [0, 1, 2]) {
                    m.panel([x + 100 - lamp * 13, y + 42, 8.6], [7, 7], lamp ? colour : "#8effc9", {
                        look: LOOK.blink,
                        seed: (n * 7 + lamp * 3) % 23,
                    });
                }
                if (n % 3 === 0) {
                    const tile = labels[((n / 3 + seed * 3) % labels.length) | 0];
                    m.panel([x - 26, y + 14, 8.6], [170, 32], "#cfe0ff", {
                        look: LOOK.picture,
                        tile,
                        light: 1,
                    });
                } else {
                    // Vents or disks
                    for (let slot = 0; slot < 8; slot++) {
                        m.box(
                            [x - 96 + slot * 21, y + 12, 7],
                            [n % 3 === 1 ? 5 : 16, 40, 6],
                            "#151b31"
                        );
                    }
                }
            }
        }
    }

    // ---------- The wall of TVs ----------

    buildTvs(narrow) {
        const { tvZ } = this.layout;
        const { w, h } = TV;
        const m = this.inside;
        const flat = (corners, colour, options) => m.face(corners, colour, options);
        const [a, front, back, tall] = [1000, tvZ + ROOM, tvZ - 150, 900];
        const uv = [
            [0, 0],
            [18, 0],
            [18, 10],
            [0, 10],
        ];
        flat(
            [
                [-a, 0, front],
                [a, 0, front],
                [a, 0, back],
                [-a, 0, back],
            ],
            "#262c4c",
            { look: LOOK.tiles, uv }
        );
        flat(
            [
                [-a, tall, back],
                [a, tall, back],
                [a, tall, front],
                [-a, tall, front],
            ],
            "#0b0f1a"
        );
        flat(
            [
                [-a, 0, back],
                [a, 0, back],
                [a, tall, back],
                [-a, tall, back],
            ],
            "#171d36"
        );
        flat(
            [
                [-a, 0, front],
                [-a, 0, back],
                [-a, tall, back],
                [-a, tall, front],
            ],
            "#12172a"
        );
        flat(
            [
                [a, 0, back],
                [a, 0, front],
                [a, tall, front],
                [a, tall, back],
            ],
            "#12172a"
        );
        // The wall around the doorway you come in through
        for (const s of [-1, 1]) m.box([s * 665, 0, front + 10], [670, tall, 16], "#171d36");
        m.box([0, RACK.height, front + 10], [2 * HALL, tall - RACK.height, 16], "#171d36");
        this.insideSoft.panel([0, 60, tvZ - 60], [1900, 900], "#6c63ff", {
            look: LOOK.glow,
            alpha: 0.18,
        });

        const { atlas } = this;
        const picture = paint => atlas.tile(236, 188, paint);
        const tiles = {
            bars: picture((pen, W, H) => {
                [
                    "#e8ebf5",
                    "#f2b84b",
                    "#4a95c9",
                    "#00b87c",
                    "#6c63ff",
                    "#f26522",
                    "#22306b",
                ].forEach((c, i) => {
                    pen.fillStyle = c;
                    pen.fillRect((i * W) / 7, 0, W / 7 + 1, H * 0.76);
                    pen.fillStyle = i % 2 ? "#0b0f1a" : "#33406b";
                    pen.fillRect((i * W) / 7, H * 0.76, W / 7 + 1, H);
                });
            }),
            monster: picture((pen, W, H) => {
                pen.fillStyle = "#c5c9ad";
                pen.fillRect(0, 0, W, H);
                pen.translate(W / 2 - 74, 10);
                pen.scale(0.47, 0.47);
                pen.beginPath();
                [
                    [0, 0],
                    [222, 0],
                    [222, 270],
                    [302, 270],
                    [302, 330],
                    [222, 330],
                    [222, 355],
                    [192, 355],
                    [192, 330],
                    [113, 330],
                    [113, 355],
                    [83, 355],
                    [83, 112],
                    [0, 112],
                ].forEach(p => pen.lineTo(...p));
                pen.closePath();
                pen.lineWidth = 16;
                pen.lineJoin = "round";
                pen.stroke();
                pen.fillStyle = "#4a95c9";
                pen.fill();
                pen.fillStyle = "#000";
                pen.fillRect(37, 30, 21, 21);
                pen.fillRect(117, 30, 23, 23);
                pen.lineWidth = 6;
                pen.strokeRect(162, 118, 44, 54);
            }),
            code: picture((pen, W, H) => {
                pen.fillStyle = "#04120c";
                pen.fillRect(0, 0, W, H);
                for (let i = 0; i < 11; i++) {
                    pen.fillStyle = i % 4 === 1 ? "#f2b84b" : "#00b87c";
                    pen.fillRect(16 + ((i * 3) % 4) * 14, 14 + i * 15, 50 + ((i * 53) % 110), 7);
                }
            }),
            test: picture((pen, W, H) => {
                pen.fillStyle = "#22283f";
                pen.fillRect(0, 0, W, H);
                pen.strokeStyle = "#e8ebf5";
                pen.lineWidth = 2;
                for (let x = 0; x < W; x += 23.6) pen.strokeRect(x, -5, 23.6, H + 9);
                for (let y = 0; y < H; y += 23.5) pen.strokeRect(-5, y, W + 9, 23.5);
                pen.fillStyle = "#e8ebf5";
                pen.beginPath();
                pen.arc(W / 2, H / 2, 66, 0, 7);
                pen.fill();
                pen.fillStyle = "#f26522";
                pen.fillRect(W / 2 - 58, H / 2 - 18, 116, 36);
                pen.fillStyle = "#fff";
                pen.font = "900 22px Arial";
                pen.textAlign = "center";
                pen.fillText("CH 04", W / 2, H / 2 + 8);
            }),
        };
        const lost = atlas.text("NO SIGNAL", 236, 188, "#ffffff", "#1b2fd1");

        const quad = look => {
            const mesh = new Mesh();
            const [W, H] = [236, 188];
            mesh.panel([0, 0, 0], [W, H], "#ffffff", {
                look,
                light: 1,
                tile: [0, 0, 1, 1],
                seed: 1,
            });
            return this.renderer.upload(mesh);
        };
        this.moving.picture = quad(LOOK.picture);
        this.moving.noise = quad(LOOK.static);
        this.moving.lost = lost;

        const cabinet = (colour, plain) => {
            const mesh = new Mesh();
            mesh.box([0, 0, -60], [w, h, 120], colour);
            mesh.box([0, 40, -140], [w - 90, h - 90, 60], "#1c2338");
            if (plain) {
                // The one that comes forward has the same frame as the post card
                mesh.box([0, 24, 1], [w - 16, h - 32, 8], "#7a2c0c");
                mesh.panel([0, 28, 5.4], [w - 24, h - 40], "#0c1429", LIT);
            } else {
                mesh.box([-18, 20, 1], [250, 202, 10], "#0b0f1a");
                mesh.disc(128, 184, 9, 12, 10, "#e8ebf5");
                mesh.disc(128, 146, 9, 9, 10, "#e8ebf5");
                for (let k = 0; k < 5; k++) mesh.box([128, 36 + k * 13, 1], [26, 5, 4], "#0b0f1a");
            }
            for (const s of [-1, 1]) mesh.box([s * 110, -6, -60], [22, 6, 70], "#0b0f1a");
            return this.renderer.upload(mesh);
        };
        const cabinets = [cabinet("#2f6a73"), cabinet("#b0522a"), cabinet("#584470")];
        const special = cabinet("#f26522", true);
        // These slots belong to the TVs that come forward
        const featured = ["-1,1", "1,1", "0,2"];
        const shows = ["bars", "noise", "monster", "code", "noise", "test"];
        this.features = [];
        this.tvs = [];
        const columns = narrow ? [-1, 0, 1] : [-2, -1, 0, 1, 2];
        columns.forEach((column, i) => {
            for (let row = 0; row < 3; row++) {
                const wobble = ((i * 37 + row * 53) % 40) - 20;
                const at = [column * 330 + wobble / 2, 20 + row * 262, wobble];
                const channel = featured.indexOf(`${column},${row}`);
                const tv = {
                    at,
                    mesh: cabinets[row],
                    show: tiles[shows[(i * 2 + row * 5) % shows.length]],
                };
                if (channel >= 0) {
                    Object.assign(tv, { mesh: special, show: null, plain: true });
                    this.features[channel] = tv;
                }
                this.tvs.push(tv);
            }
        });
        // Shelves
        for (let row = 0; row < 3; row++) {
            m.box([0, 6 + row * 262, tvZ - 70], [columns.length * 330 + 40, 8, 190], "#33406b");
        }
        // They lose their signal in a scattered order
        this.tvs.forEach((tv, i) => (tv.order = ((i * 7) % this.tvs.length) / this.tvs.length));
    }

    // ---------- One frame ----------

    // eye: x, h, z, yaw, pitch. doors, drives ({ out, up }) and lost run from 0 to 1. features are
    // the places of the TVs that come forward. headset is a matrix, and then only it is drawn.
    // reveal goes from 0, all outlines, to 1, all colours
    render({
        eye,
        width,
        height,
        distance,
        middle,
        time,
        doors,
        drives,
        features,
        lost,
        headset: worn,
        reveal,
    }) {
        const { renderer, layout, moving } = this;
        const outdoors = eye.z > layout.hqZ;
        const fog = outdoors ? [0.115, 0.095, 0.225, 7200] : [0.03, 0.04, 0.085, 5200];
        renderer.begin({ eye, width, height, distance, middle, time, fog, reveal });
        if (worn) {
            renderer.draw([{ mesh: this.headset, model: worn }]);
            return;
        }

        const list = [];
        const soft = [];
        const nearHq = eye.z < layout.hqZ + 2600;
        if (nearHq) {
            for (const s of [-1, 1]) {
                const x = s * (75 + doors * 150);
                list.push({ mesh: moving.door, model: move(x, 0, layout.hqZ - 128) });
            }
            list.push({ mesh: this.inside });
            soft.push({ mesh: this.insideSoft });
            moving.drives.forEach((drive, i) => {
                const { out, up } = drives[i];
                const slide = SLOT.depth * (out - 0.5);
                const at = matrix => chain(drive.place, matrix);
                list.push({ mesh: drive.tray, model: at(move(0, 0, slide)) });
                const hinge = move(0, RACK.h + 4, slide - SLOT.depth / 2 + 4);
                list.push({ mesh: drive.lid, model: at(chain(hinge, turnX(90 - up * 98))) });
                if (up > 0.02) {
                    const bob = Math.sin(time * 1.6 + i) * 3;
                    const spin = turnY(Math.sin(time * 0.6 + i) * 22);
                    list.push({
                        mesh: drive.model,
                        model: at(chain(move(0, 10 + up * 6 + bob * up, slide), spin, scale(up))),
                    });
                    soft.push({
                        mesh: drive.glow,
                        model: at(chain(move(0, 10, slide), scale(up))),
                    });
                }
            });
            this.tvs.forEach((tv, i) => {
                const feature = this.features.indexOf(tv);
                const place = features[feature];
                const model = place
                    ? chain(
                          move(place.x, place.y, layout.tvZ + place.z),
                          scale(place.sx, place.sy, 1)
                      )
                    : move(tv.at[0], tv.at[1], layout.tvZ + tv.at[2]);
                list.push({ mesh: tv.mesh, model });
                const gone = lost > 0 && lost > tv.order;
                const tile = gone ? moving.lost : tv.show;
                const fit = tv.plain
                    ? chain(move(0, 28, 6.4), scale((TV.w - 24) / 236, (TV.h - 40) / 188, 1))
                    : move(-18, 27, 6.8);
                list.push({
                    mesh: tile ? moving.picture : moving.noise,
                    model: chain(model, fit),
                    tile,
                });
            });
        }

        if (outdoors) {
            renderer.drawSky();
            const cars = [
                { y: 520, z: -1500, speed: 260, way: 1 },
                { y: 700, z: -2300, speed: 190, way: -1 },
                { y: 610, z: -3200, speed: 320, way: 1 },
                { y: 860, z: -1900, speed: 150, way: -1 },
            ]
                // They fly over the street, not through the HQ
                .filter(({ z }) => eye.z + z > layout.hqZ + 150)
                .map(({ y, z, speed, way }, i) => {
                    const x = (((time * speed + i * 1700) % 5200) - 2600) * way;
                    return chain(
                        move(x, y + Math.sin(time + i) * 8, eye.z + z),
                        turnY(way > 0 ? 0 : 180)
                    );
                });
            const outside = [
                { mesh: this.solid },
                ...cars.map(model => ({ mesh: this.car, model })),
            ];
            // Wet asphalt: the street again upside down, then the ground over it, partly see-through
            renderer.draw(outside, { mirror: true });
            renderer.draw([{ mesh: this.soft }], { mirror: true, see: true, strength: 0.8 });
            renderer.draw([{ mesh: this.ground, model: move(0, 0, eye.z) }], { see: true });
            renderer.draw([...outside, ...list]);
            soft.push({ mesh: this.soft }, ...cars.map(model => ({ mesh: this.carGlow, model })));
        } else {
            renderer.draw(list);
        }
        renderer.draw(soft, { see: true });
        if (outdoors) renderer.drawRain();
    }

    makeGround() {
        const mesh = new Mesh();
        const [x, near, far] = [7000, 1200, -9000];
        mesh.face(
            [
                [-x, 0, near],
                [x, 0, near],
                [x, 0, far],
                [-x, 0, far],
            ],
            INK,
            { look: LOOK.street }
        );
        return this.renderer.upload(mesh);
    }
}

// Blend two colours given as #rrggbb
function mixed(a, b, amount) {
    const parts = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    const [p, q] = [parts(a), parts(b)];
    return `#${p
        .map((v, i) =>
            Math.round(v + (q[i] - v) * amount)
                .toString(16)
                .padStart(2, "0")
        )
        .join("")}`;
}
