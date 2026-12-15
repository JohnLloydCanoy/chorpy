import React, { ComponentRef, useCallback, useRef, useState } from 'react';
import {
  StyleSheet,
  TextInput,
  TextInputKeyPressEvent,
  View,
} from 'react-native';
import { borderRadius, colors, spacing, typography } from '../../theme';
import {
  applyPinBoxBackspace,
  applyPinBoxEdit,
  PIN_LENGTH,
} from '../../utils/pinInputUtils';

export interface PinDigitBoxesProps {
  value: string;
  onChange: (nextPin: string) => void;
  onComplete?: (completedPin: string) => void;
  disabled?: boolean;
  autoFocus?: boolean;
}

const PIN_SLOTS = [0, 1, 2, 3, 4, 5] as const;

export const PinDigitBoxes = React.memo(function PinDigitBoxes({
  value,
  onChange,
  onComplete,
  disabled = false,
  autoFocus = false,
}: PinDigitBoxesProps) {
  const inputRefs = useRef<(ComponentRef<typeof TextInput> | null)[]>([]);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(autoFocus ? 0 : null);

  const focusSlot = useCallback((index: number | null, blurFromIndex?: number) => {
    if (index === null) {
      if (blurFromIndex !== undefined) {
        inputRefs.current[blurFromIndex]?.blur();
      }
      return;
    }
    inputRefs.current[index]?.focus();
  }, []);

  const handleChangeText = useCallback(
    (index: number, text: string) => {
      const result = applyPinBoxEdit(value, index, text);
      onChange(result.nextPin);
      focusSlot(result.nextFocusIndex, index);
      if (result.isComplete && value.length < PIN_LENGTH && !disabled) {
        onComplete?.(result.nextPin);
      }
    },
    [disabled, focusSlot, onChange, onComplete, value]
  );

  const handleKeyPress = useCallback(
    (index: number, event: TextInputKeyPressEvent) => {
      if (event.nativeEvent.key !== 'Backspace' || value[index] || index === 0) {
        return;
      }
      const result = applyPinBoxBackspace(value, index);
      onChange(result.nextPin);
      focusSlot(result.nextFocusIndex);
    },
    [focusSlot, onChange, value]
  );

  return (
    <View style={styles.row}>
      {PIN_SLOTS.map((index) => {
        const digit = value[index] ?? '';
        const isFocused = focusedIndex === index;
        return (
          <TextInput
            key={index}
            ref={(node) => {
              inputRefs.current[index] = node;
            }}
            style={[
              styles.box,
              digit ? styles.boxFilled : null,
              isFocused ? styles.boxFocused : null,
            ]}
            value={digit}
            onChangeText={(text) => handleChangeText(index, text)}
            onKeyPress={(event) => handleKeyPress(index, event)}
            onFocus={() => setFocusedIndex(index)}
            onBlur={() => setFocusedIndex((prev) => (prev === index ? null : prev))}
            keyboardType="number-pad"
            maxLength={PIN_LENGTH}
            editable={!disabled}
            autoFocus={autoFocus && index === 0}
            selectTextOnFocus
            placeholder="•"
            placeholderTextColor={colors.textMuted}
            accessibilityLabel={`PIN digit ${index + 1} of ${PIN_LENGTH}`}
          />
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    width: '100%',
    gap: spacing.xs,
    marginVertical: spacing.sm,
  },
  box: {
    flex: 1,
    minHeight: 54,
    borderRadius: borderRadius.md,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.background,
    textAlign: 'center',
    fontSize: typography.fontSizes.xl,
    fontFamily: typography.fontFamily.mainBold,
    color: colors.primary,
  },
  boxFilled: {
    borderColor: colors.primarySoft,
    backgroundColor: colors.surface,
  },
  boxFocused: {
    borderColor: colors.primary,
  },
});
