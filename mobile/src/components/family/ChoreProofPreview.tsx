import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { getChoreProofSignedUrl } from '../../services/choreProofStorageService';
import { borderRadius, colors, spacing, typography } from '../../theme';

interface ChoreProofPreviewProps {
  proofImageUrl?: string | null;
  proofExpiresAt?: string | null;
  ttlLabel: string | null;
}

export const ChoreProofPreview = React.memo(function ChoreProofPreview({
  proofImageUrl,
  proofExpiresAt,
  ttlLabel,
}: ChoreProofPreviewProps) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [loadingUrl, setLoadingUrl] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [proofExpired, setProofExpired] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let active = true;
    if (!proofImageUrl) {
      setSignedUrl(null);
      setLoadingUrl(false);
      setUrlError(null);
      setProofExpired(false);
      return () => { active = false; };
    }

    setLoadingUrl(true);
    setUrlError(null);
    setProofExpired(false);
    getChoreProofSignedUrl(proofImageUrl, proofExpiresAt)
      .then((res) => {
        if (!active) return;
        setSignedUrl(res.signedUrl);
        setProofExpired(res.expired);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setSignedUrl(null);
        setUrlError(err instanceof Error && err.message.trim() ? err.message : 'Unable to load proof photo.');
      })
      .finally(() => {
        if (active) setLoadingUrl(false);
      });

    return () => { active = false; };
  }, [proofImageUrl, proofExpiresAt, reloadToken]);

  const handleRetry = useCallback(() => setReloadToken((prev) => prev + 1), []);
  const handleImageError = useCallback(() => {
    setSignedUrl(null);
    setUrlError('Could not render proof image. Tap retry to reload.');
  }, []);

  if (loadingUrl) {
    return (
      <View style={styles.placeholder}>
        <ActivityIndicator size="small" color={colors.primary} />
        <Text style={styles.mutedText}>Loading proof photo...</Text>
      </View>
    );
  }

  if (urlError) {
    return (
      <View style={styles.placeholder}>
        <Text style={styles.errorText}>{urlError}</Text>
        <TouchableOpacity
          style={styles.retryButton}
          onPress={handleRetry}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Retry loading proof photo"
        >
          <Text style={styles.retryButtonText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (proofExpired || !signedUrl) {
    return (
      <View style={styles.expiredBox}>
        <Text style={styles.expiredTitle}>Proof Photo Unavailable</Text>
        <Text style={styles.mutedText}>
          This proof photo expired after the 3-hour storage window or was removed.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.previewBlock}>
      <Image source={{ uri: signedUrl }} style={styles.proofImage} resizeMode="cover" onError={handleImageError} />
      <Text style={styles.captionText}>{ttlLabel || 'Proof photo active (3-hour retention)'}</Text>
    </View>
  );
});

const styles = StyleSheet.create({
  previewBlock: { gap: spacing.xs },
  proofImage: { width: '100%', height: 220, borderRadius: borderRadius.md, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border },
  captionText: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondaryMedium, color: colors.textSecondary },
  placeholder: { minHeight: 140, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', padding: spacing.md, gap: spacing.sm },
  expiredBox: { borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, padding: spacing.md, gap: spacing.xs },
  expiredTitle: { fontSize: typography.fontSizes.sm, fontFamily: typography.fontFamily.secondaryBold, color: colors.text },
  mutedText: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondary, color: colors.textSecondary, lineHeight: 18 },
  retryButton: { minHeight: 48, paddingHorizontal: spacing.lg, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  retryButtonText: { fontSize: typography.fontSizes.sm, fontFamily: typography.fontFamily.secondaryBold, color: colors.primary },
  errorText: { fontSize: typography.fontSizes.xs, fontFamily: typography.fontFamily.secondaryMedium, color: colors.danger },
});
