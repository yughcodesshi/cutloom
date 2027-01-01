import { describe, expect, it } from 'vitest';
import { getPlayheadScrollLeft } from './TimelinePanel';

describe('playhead scroll position', () => {
  it('does not move the viewport while the playhead is visible', () => {
    expect(getPlayheadScrollLeft(400, 0, 990, 3000)).toBe(0);
    expect(getPlayheadScrollLeft(1000, 640, 990, 3000)).toBe(640);
  });

  it('reveals a playhead beyond the right edge', () => {
    expect(getPlayheadScrollLeft(993.33, 0, 990, 3000)).toBe(22);
  });

  it('reveals a playhead behind the sticky track header', () => {
    expect(getPlayheadScrollLeft(784.66, 640, 990, 3000)).toBe(620);
  });

  it('clamps the scroll position at both ends', () => {
    expect(getPlayheadScrollLeft(148, 640, 990, 3000)).toBe(0);
    expect(getPlayheadScrollLeft(1990, 500, 700, 2000)).toBe(1300);
  });

  it('does not attempt to scroll a viewport without usable overflow', () => {
    expect(getPlayheadScrollLeft(400, 100, 148, 3000)).toBe(100);
    expect(getPlayheadScrollLeft(400, 0, 800, 800)).toBe(0);
  });
});
