export const PIN_LENGTH = 6;

export interface PinBoxEditResult {
  nextPin: string;
  nextFocusIndex: number | null;
  isComplete: boolean;
}

export function applyPinBoxEdit(
  currentPin: string,
  index: number,
  rawInput: string
): PinBoxEditResult {
  const cleanCurrent = currentPin.replace(/\D/g, '').slice(0, PIN_LENGTH);
  const digits = rawInput.replace(/\D/g, '');

  if (digits.length === 0) {
    if (index < cleanCurrent.length) {
      const nextPin = cleanCurrent.slice(0, index) + cleanCurrent.slice(index + 1);
      return {
        nextPin,
        nextFocusIndex: index,
        isComplete: false,
      };
    }
    return {
      nextPin: cleanCurrent,
      nextFocusIndex: Math.max(0, index - 1),
      isComplete: cleanCurrent.length === PIN_LENGTH,
    };
  }

  if (digits.length >= PIN_LENGTH) {
    const nextPin = digits.slice(0, PIN_LENGTH);
    return {
      nextPin,
      nextFocusIndex: null,
      isComplete: true,
    };
  }

  if (digits.length === 2 && index < cleanCurrent.length) {
    const existing = cleanCurrent[index];
    const newDigit = digits[0] === existing ? digits[1] : digits[0];
    const nextPin =
      cleanCurrent.slice(0, index) + newDigit + cleanCurrent.slice(index + 1);
    return {
      nextPin: nextPin.slice(0, PIN_LENGTH),
      nextFocusIndex: index + 1 < PIN_LENGTH ? index + 1 : null,
      isComplete: nextPin.length === PIN_LENGTH,
    };
  }

  const insertAt = Math.min(index, cleanCurrent.length);
  const nextPin = (
    cleanCurrent.slice(0, insertAt) +
    digits +
    cleanCurrent.slice(insertAt + digits.length)
  ).slice(0, PIN_LENGTH);
  const target = insertAt + digits.length;

  return {
    nextPin,
    nextFocusIndex: target < PIN_LENGTH ? target : null,
    isComplete: nextPin.length === PIN_LENGTH,
  };
}

export function applyPinBoxBackspace(
  currentPin: string,
  index: number
): PinBoxEditResult {
  const cleanCurrent = currentPin.replace(/\D/g, '').slice(0, PIN_LENGTH);
  if (cleanCurrent.length === 0) {
    return {
      nextPin: '',
      nextFocusIndex: 0,
      isComplete: false,
    };
  }
  const targetIndex = Math.min(Math.max(0, index - 1), cleanCurrent.length - 1);
  const nextPin =
    cleanCurrent.slice(0, targetIndex) + cleanCurrent.slice(targetIndex + 1);
  return {
    nextPin,
    nextFocusIndex: targetIndex,
    isComplete: false,
  };
}
