import { applyPinBoxBackspace, applyPinBoxEdit } from '../pinInputUtils';

describe('pinInputUtils', () => {
  it('advances focus sequentially and marks complete on the 6th digit', () => {
    let pin = '';
    for (let i = 0; i < 5; i += 1) {
      const res = applyPinBoxEdit(pin, i, String(i + 1));
      pin = res.nextPin;
      expect(res.nextFocusIndex).toBe(i + 1);
      expect(res.isComplete).toBe(false);
    }

    const sixth = applyPinBoxEdit(pin, 5, '6');
    expect(sixth.nextPin).toBe('123456');
    expect(sixth.nextFocusIndex).toBeNull();
    expect(sixth.isComplete).toBe(true);
  });

  it('replaces an existing digit in the middle and advances focus', () => {
    const res = applyPinBoxEdit('123456', 2, '39');
    expect(res.nextPin).toBe('129456');
    expect(res.nextFocusIndex).toBe(3);
    expect(res.isComplete).toBe(true);
  });

  it('handles full 6-digit paste with non-digit separators', () => {
    const res = applyPinBoxEdit('', 0, '482-910');
    expect(res.nextPin).toBe('482910');
    expect(res.nextFocusIndex).toBeNull();
    expect(res.isComplete).toBe(true);
  });

  it('strips non-digits and handles partial multi-digit paste', () => {
    const res = applyPinBoxEdit('12', 2, 'a34b');
    expect(res.nextPin).toBe('1234');
    expect(res.nextFocusIndex).toBe(4);
    expect(res.isComplete).toBe(false);
  });

  it('clears a filled slot and steps backward cleanly on empty backspace', () => {
    const cleared = applyPinBoxEdit('1234', 2, '');
    expect(cleared.nextPin).toBe('124');
    expect(cleared.nextFocusIndex).toBe(2);
    expect(cleared.isComplete).toBe(false);

    const backed = applyPinBoxBackspace('123', 3);
    expect(backed.nextPin).toBe('12');
    expect(backed.nextFocusIndex).toBe(2);
    expect(backed.isComplete).toBe(false);

    const emptyBack = applyPinBoxBackspace('', 0);
    expect(emptyBack.nextPin).toBe('');
    expect(emptyBack.nextFocusIndex).toBe(0);
    expect(emptyBack.isComplete).toBe(false);
  });
});
