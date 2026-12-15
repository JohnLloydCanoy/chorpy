import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import QRCode from 'qrcode';
import Svg, { Rect } from 'react-native-svg';
import { borderRadius, colors, spacing } from '../../theme';

interface QrCodeSvgProps {
  value: string;
  size?: number;
}

export const QrCodeSvg = React.memo(function QrCodeSvg({ value, size = 148 }: QrCodeSvgProps) {
  const { modulesSize, activeCells } = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const cells: { x: number; y: number }[] = [];
    for (let y = 0; y < count; y++) {
      for (let x = 0; x < count; x++) {
        if (qr.modules.get(x, y)) {
          cells.push({ x, y });
        }
      }
    }
    return { modulesSize: count, activeCells: cells };
  }, [value]);

  const cellSize = size / modulesSize;

  return (
    <View style={styles.frame} accessible accessibilityRole="image" accessibilityLabel="Household invite QR code">
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Rect x={0} y={0} width={size} height={size} fill={colors.surface} />
        {activeCells.map((cell) => (
          <Rect
            key={`${cell.x}-${cell.y}`}
            x={cell.x * cellSize}
            y={cell.y * cellSize}
            width={cellSize + 0.25}
            height={cellSize + 0.25}
            fill={colors.primary}
          />
        ))}
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  frame: {
    padding: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
