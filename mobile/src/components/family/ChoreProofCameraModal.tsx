import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { CameraType, CameraView, FlashMode } from 'expo-camera';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { borderRadius, colors, spacing, typography } from '../../theme';
import { PendingChoreProof } from '../../types';
import { compressChoreProofPhoto } from '../../utils/choreProofCompression';
import { ALL_SAFE_AREA_EDGES, getSafeAreaEdgePadding } from '../../utils/statusBarLayout';

export interface ChoreProofCameraModalProps {
  visible: boolean;
  onClose: () => void;
  onPhotoCaptured: (proof: PendingChoreProof) => void;
}

export const ChoreProofCameraModal = React.memo(function ChoreProofCameraModal({
  visible,
  onClose,
  onPhotoCaptured,
}: ChoreProofCameraModalProps) {
  const insets = useSafeAreaInsets();
  const cameraRef = useRef<CameraView>(null);
  const [facing, setFacing] = useState<CameraType>('back');
  const [flash, setFlash] = useState<FlashMode>('off');
  const [capturing, setCapturing] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    const id = setTimeout(() => {
      setCaptureError(null);
      setCapturing(false);
    }, 0);
    return () => clearTimeout(id);
  }, [visible]);

  const containerPaddingStyle = useMemo(
    () =>
      getSafeAreaEdgePadding(insets, ALL_SAFE_AREA_EDGES, {
        top: spacing.md,
        bottom: spacing.lg,
        left: spacing.md,
        right: spacing.md,
      }),
    [insets]
  );

  const handleToggleFlash = useCallback(() => {
    setFlash((prev) => (prev === 'off' ? 'on' : 'off'));
  }, []);

  const handleFlipCamera = useCallback(() => {
    setFacing((prev) => (prev === 'back' ? 'front' : 'back'));
  }, []);

  const handleTakePhoto = useCallback(async () => {
    if (capturing || !cameraRef.current) return;
    setCaptureError(null);
    setCapturing(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.7,
        base64: true,
      });
      if (!photo?.uri) {
        setCaptureError('No photo was captured. Please try again.');
        return;
      }
      try {
        const compressed = await compressChoreProofPhoto(photo.uri, photo.width, photo.height);
        onPhotoCaptured(compressed);
      } catch {
        if (!photo.base64) {
          setCaptureError('Photo data could not be read from the camera. Please try again.');
          return;
        }
        onPhotoCaptured({
          uri: photo.uri,
          base64: photo.base64,
          mimeType: 'image/jpeg',
        });
      }
    } catch (err: unknown) {
      setCaptureError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Unable to capture photo. Please try again.'
      );
    } finally {
      setCapturing(false);
    }
  }, [capturing, onPhotoCaptured]);

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={[styles.container, containerPaddingStyle]}>
        <View style={styles.topBar}>
          <TouchableOpacity
            style={[styles.controlButton, capturing && styles.disabledControl]}
            onPress={onClose}
            disabled={capturing}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Cancel camera"
          >
            <Text style={styles.controlText}>Cancel</Text>
          </TouchableOpacity>
          <View style={styles.rightControls}>
            <TouchableOpacity
              style={[styles.controlButton, flash === 'on' && styles.controlButtonActive]}
              onPress={handleToggleFlash}
              disabled={capturing}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={`Flash ${flash === 'on' ? 'On' : 'Off'}`}
            >
              <Text style={styles.controlText}>{flash === 'on' ? 'Flash: On' : 'Flash: Off'}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.controlButton}
              onPress={handleFlipCamera}
              disabled={capturing}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Flip camera"
            >
              <Text style={styles.controlText}>Flip</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.viewfinderFrame}>
          <CameraView
            ref={cameraRef}
            style={styles.camera}
            facing={facing}
            flash={flash}
          />
        </View>

        {captureError ? (
          <View style={styles.errorBanner} accessibilityLiveRegion="polite">
            <Text style={styles.errorText}>{captureError}</Text>
          </View>
        ) : null}

        <View style={styles.bottomBar}>
          <Text style={styles.helperText}>Frame your finished chore clearly inside the view</Text>
          <TouchableOpacity
            style={[styles.shutterOuter, capturing && styles.disabledControl]}
            onPress={() => void handleTakePhoto()}
            disabled={capturing}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Capture chore proof photo"
          >
            {capturing ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <View style={styles.shutterInner} />
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surfaceDark, justifyContent: 'space-between', gap: spacing.md },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  rightControls: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  controlButton: { minHeight: 48, minWidth: 48, paddingHorizontal: spacing.md, borderRadius: borderRadius.md, backgroundColor: colors.surfaceCardDark, borderWidth: 1, borderColor: colors.borderDark, alignItems: 'center', justifyContent: 'center' },
  controlButtonActive: { borderColor: colors.secondary, backgroundColor: colors.primary },
  controlText: { fontFamily: typography.fontFamily.secondarySemiBold, fontSize: typography.fontSizes.sm, color: colors.textLight },
  disabledControl: { opacity: 0.5 },
  viewfinderFrame: { flex: 1, borderRadius: borderRadius.xl, overflow: 'hidden', borderWidth: 1, borderColor: colors.borderDark, backgroundColor: colors.primaryDark },
  camera: { flex: 1 },
  errorBanner: { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder, borderWidth: 1, borderRadius: borderRadius.md, padding: spacing.sm },
  errorText: { fontFamily: typography.fontFamily.secondaryMedium, fontSize: typography.fontSizes.xs, color: colors.danger, textAlign: 'center' },
  bottomBar: { alignItems: 'center', gap: spacing.sm },
  helperText: { fontFamily: typography.fontFamily.secondary, fontSize: typography.fontSizes.xs, color: colors.textLight, textAlign: 'center' },
  shutterOuter: { width: 72, height: 72, borderRadius: borderRadius.full, backgroundColor: colors.surface, borderWidth: 4, borderColor: colors.secondary, alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 54, height: 54, borderRadius: borderRadius.full, backgroundColor: colors.primary },
});
