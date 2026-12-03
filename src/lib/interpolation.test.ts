import {describe, expect, it} from 'vitest';

import {
  interpolateGeometry,
  interpolateKeypoints,
  interpolatePoint,
  interpolatePolygon,
  interpolatePolyline,
  interpolateRectangle,
} from '@/lib/interpolation';

describe('interpolateRectangle', () => {
  it('returns the keyframe geometry on exact frame match', () => {
    const result = interpolateRectangle(5, [
      {frame: 5, geometry: {x: 10, y: 20, width: 30, height: 40}},
      {frame: 10, geometry: {x: 20, y: 30, width: 40, height: 50}},
    ]);
    expect(result).toEqual({
      x: 10,
      y: 20,
      width: 30,
      height: 40,
    });
  });

  it('interpolates linearly between keyframes', () => {
    const result = interpolateRectangle(7, [
      {frame: 5, geometry: {x: 0, y: 0, width: 10, height: 10}},
      {frame: 10, geometry: {x: 10, y: 20, width: 20, height: 30}},
    ]);
    expect(result).toMatchObject({
      x: 4,
      y: 8,
      width: 14,
      height: 18,
    });
  });

  it('returns null outside the keyframe range', () => {
    const keyframes = [
      {frame: 5, geometry: {x: 0, y: 0, width: 10, height: 10}},
      {frame: 10, geometry: {x: 10, y: 10, width: 20, height: 20}},
    ];
    expect(interpolateRectangle(4, keyframes)).toBeNull();
    expect(interpolateRectangle(11, keyframes)).toBeNull();
  });

  it('returns null with one keyframe when frame does not match', () => {
    expect(
      interpolateRectangle(5, [
        {frame: 10, geometry: {x: 0, y: 0, width: 10, height: 10}},
      ])
    ).toBeNull();
  });

  it('interpolates rotation too', () => {
    const result = interpolateRectangle(5, [
      {frame: 0, geometry: {x: 0, y: 0, width: 10, height: 10, rotation: 0}},
      {frame: 10, geometry: {x: 0, y: 0, width: 10, height: 10, rotation: 90}},
    ]);
    expect(result?.rotation).toBeCloseTo(45, 4);
  });
});

describe('interpolatePoint', () => {
  it('blends x/y linearly', () => {
    const result = interpolatePoint(5, [
      {frame: 0, geometry: {x: 0, y: 0}},
      {frame: 10, geometry: {x: 20, y: 40}},
    ]);
    expect(result).toEqual({x: 10, y: 20});
  });

  it('returns null outside the range', () => {
    expect(
      interpolatePoint(11, [
        {frame: 0, geometry: {x: 0, y: 0}},
        {frame: 10, geometry: {x: 20, y: 40}},
      ])
    ).toBeNull();
  });
});

describe('interpolatePolyline', () => {
  it('blends matching vertex counts', () => {
    const result = interpolatePolyline(5, [
      {
        frame: 0,
        geometry: {
          points: [
            [0, 0],
            [10, 0],
          ],
        },
      },
      {
        frame: 10,
        geometry: {
          points: [
            [10, 10],
            [30, 20],
          ],
        },
      },
    ]);
    expect(result).toEqual({
      points: [
        [5, 5],
        [20, 10],
      ],
    });
  });

  it('holds (null) when vertex counts differ', () => {
    const result = interpolatePolyline(5, [
      {frame: 0, geometry: {points: [[0, 0]]}},
      {
        frame: 10,
        geometry: {
          points: [
            [10, 10],
            [20, 20],
          ],
        },
      },
    ]);
    expect(result).toBeNull();
  });
});

describe('interpolatePolygon', () => {
  it('blends exterior and interior rings when structure matches', () => {
    const result = interpolatePolygon(5, [
      {
        frame: 0,
        geometry: {
          exterior: [
            [0, 0],
            [10, 0],
            [10, 10],
          ],
          interiors: [
            [
              [3, 3],
              [6, 3],
              [6, 6],
            ],
          ],
        },
      },
      {
        frame: 10,
        geometry: {
          exterior: [
            [10, 10],
            [30, 10],
            [30, 30],
          ],
          interiors: [
            [
              [5, 5],
              [8, 5],
              [8, 8],
            ],
          ],
        },
      },
    ]);
    expect(result).toEqual({
      exterior: [
        [5, 5],
        [20, 5],
        [20, 20],
      ],
      interiors: [
        [
          [4, 4],
          [7, 4],
          [7, 7],
        ],
      ],
    });
  });

  it('holds (null) when the exterior vertex count differs', () => {
    const result = interpolatePolygon(5, [
      {
        frame: 0,
        geometry: {
          exterior: [
            [0, 0],
            [10, 0],
          ],
        },
      },
      {
        frame: 10,
        geometry: {
          exterior: [
            [0, 0],
            [10, 0],
            [10, 10],
          ],
        },
      },
    ]);
    expect(result).toBeNull();
  });
});

describe('interpolateKeypoints', () => {
  it('blends node coordinates and holds visibility from the previous keyframe', () => {
    const result = interpolateKeypoints(5, [
      {
        frame: 0,
        geometry: {
          nodes: [
            {name: 'nose', x: 0, y: 0, visibility: 2},
            {name: 'eye', x: 10, y: 10, visibility: 1},
          ],
          edges: [[0, 1]],
        },
      },
      {
        frame: 10,
        geometry: {
          nodes: [
            {name: 'nose', x: 20, y: 40, visibility: 0},
            {name: 'eye', x: 30, y: 30, visibility: 2},
          ],
          edges: [[0, 1]],
        },
      },
    ]);
    expect(result).toEqual({
      nodes: [
        {name: 'nose', x: 10, y: 20, visibility: 2},
        {name: 'eye', x: 20, y: 20, visibility: 1},
      ],
      edges: [[0, 1]],
    });
  });

  it('holds (null) when node counts differ', () => {
    const result = interpolateKeypoints(5, [
      {frame: 0, geometry: {nodes: [{x: 0, y: 0, visibility: 2}]}},
      {
        frame: 10,
        geometry: {
          nodes: [
            {x: 10, y: 10, visibility: 2},
            {x: 20, y: 20, visibility: 2},
          ],
        },
      },
    ]);
    expect(result).toBeNull();
  });
});

describe('interpolateGeometry', () => {
  it('dispatches by geometry type', () => {
    expect(
      interpolateGeometry('point', 5, [
        {frame: 0, geometry: {x: 0, y: 0}},
        {frame: 10, geometry: {x: 20, y: 40}},
      ])
    ).toEqual({x: 10, y: 20});
  });

  it('treats rotated_rectangle like rectangle', () => {
    const result = interpolateGeometry('rotated_rectangle', 5, [
      {frame: 0, geometry: {x: 0, y: 0, width: 10, height: 10, rotation: 0}},
      {frame: 10, geometry: {x: 10, y: 10, width: 10, height: 10, rotation: 90}},
    ]);
    expect(result).toMatchObject({x: 5, y: 5, rotation: 45});
  });

  it('returns null for non-interpolatable types (bitmap)', () => {
    expect(
      interpolateGeometry('bitmap', 5, [
        {frame: 0, geometry: {origin: [0, 0], width: 4, height: 4, data: ''}},
        {frame: 10, geometry: {origin: [8, 8], width: 4, height: 4, data: ''}},
      ])
    ).toBeNull();
  });
});
