import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { householdService } from '../../services/householdService';
import { fetchRecentPanicAlerts } from '../../services/panicAlertService';
import { borderRadius, colors, spacing, typography } from '../../theme';
import { Chore, Household, PanicAlert, UserRole } from '../../types';
import { buildMapsDeepLink, sampleCurrentCoordinates } from '../../utils/geofenceUtils';
import { isParentOrCoParent } from '../../utils/roleUtils';

export interface FamilyMapViewProps {
  visible: boolean;
  role: UserRole;
  householdId: string | null;
  chores: Chore[];
  memberNameMap: Record<string, string>;
  onClose: () => void;
}

export const FamilyMapView = React.memo(function FamilyMapView({
  visible,
  role,
  householdId,
  chores,
  memberNameMap,
  onClose,
}: FamilyMapViewProps) {
  const [household, setHousehold] = useState<Household | null>(null);
  const [alerts, setAlerts] = useState<PanicAlert[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingHome, setSavingHome] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!householdId) return;
    setLoading(true);
    setErrorText(null);
    try {
      const [hh, recentAlerts] = await Promise.all([
        householdService.getMyHousehold(),
        fetchRecentPanicAlerts(householdId, 10),
      ]);
      setHousehold(hh);
      setAlerts(recentAlerts);
    } catch (err: unknown) {
      setErrorText(err instanceof Error ? err.message : 'Unable to load family locations.');
    } finally {
      setLoading(false);
    }
  }, [householdId]);

  useEffect(() => {
    if (visible && householdId) {
      void loadData();
    }
  }, [householdId, loadData, visible]);

  const handleSetHomeLocation = useCallback(async () => {
    setSavingHome(true);
    setErrorText(null);
    try {
      const coords = await sampleCurrentCoordinates(true, 5000);
      if (!coords) {
        setErrorText('Location permission or GPS signal is unavailable on this device.');
        return;
      }
      const updated = await householdService.updateHouseholdLocation(
        coords.latitude,
        coords.longitude,
        household?.geofence_radius_meters ?? 150
      );
      setHousehold(updated);
    } catch (err: unknown) {
      setErrorText(err instanceof Error ? err.message : 'Unable to save home location.');
    } finally {
      setSavingHome(false);
    }
  }, [household?.geofence_radius_meters]);

  const gpsChores = useMemo(
    () => chores.filter((c) => c.submission_lat != null && c.submission_lng != null).slice(0, 10),
    [chores]
  );

  const hasHome = household?.latitude != null && household?.longitude != null;

  return (
    <Modal visible={visible} transparent statusBarTranslucent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.headerRow}>
            <Text style={styles.title}>Family Map &amp; Safety</Text>
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close Family Map"
            >
              <Text style={styles.closeBtnText}>Close</Text>
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            {errorText ? <Text style={styles.errorText}>{errorText}</Text> : null}

            <View style={styles.card}>
              <Text style={styles.cardLabel}>HOME GEOFENCE ZONE</Text>
              <Text style={styles.cardValue}>
                {hasHome
                  ? `${household!.latitude!.toFixed(5)}, ${household!.longitude!.toFixed(5)} (${household!.geofence_radius_meters ?? 150}m)`
                  : 'Home location not configured yet'}
              </Text>
              {hasHome ? (
                <TouchableOpacity
                  style={styles.secondaryBtn}
                  onPress={() => void Linking.openURL(buildMapsDeepLink(household!.latitude!, household!.longitude!, household!.name))}
                  accessibilityRole="button"
                >
                  <Text style={styles.secondaryBtnText}>Open Home Zone in Maps</Text>
                </TouchableOpacity>
              ) : null}
              {isParentOrCoParent(role) ? (
                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={() => void handleSetHomeLocation()}
                  disabled={savingHome}
                  accessibilityRole="button"
                >
                  {savingHome ? (
                    <ActivityIndicator size="small" color={colors.textLight} />
                  ) : (
                    <Text style={styles.primaryBtnText}>
                      {hasHome ? 'Update Home to Current GPS' : 'Set Current Location as Home'}
                    </Text>
                  )}
                </TouchableOpacity>
              ) : null}
            </View>

            <Text style={styles.sectionTitle}>Recent SOS Alerts</Text>
            {loading && alerts.length === 0 ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : alerts.length === 0 ? (
              <Text style={styles.emptyText}>No SOS panic alerts recorded.</Text>
            ) : (
              alerts.map((item) => (
                <View key={item.id} style={styles.alertRow}>
                  <View style={styles.rowCopy}>
                    <Text style={styles.rowTitle}>{`${item.child_name} • ${item.dialed_number}`}</Text>
                    <Text style={styles.rowSub}>
                      {item.latitude != null && item.longitude != null
                        ? `${item.latitude.toFixed(5)}, ${item.longitude.toFixed(5)}`
                        : 'GPS unavailable'}
                    </Text>
                  </View>
                  {item.latitude != null && item.longitude != null ? (
                    <TouchableOpacity
                      style={styles.mapChip}
                      onPress={() => void Linking.openURL(buildMapsDeepLink(item.latitude!, item.longitude!, `${item.child_name} SOS`))}
                      accessibilityRole="button"
                    >
                      <Text style={styles.mapChipText}>Maps</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ))
            )}

            <Text style={styles.sectionTitle}>Chore Proof Check-Ins</Text>
            {gpsChores.length === 0 ? (
              <Text style={styles.emptyText}>No GPS-tagged chore proof submissions yet.</Text>
            ) : (
              gpsChores.map((chore) => (
                <View key={chore.id} style={styles.checkInRow}>
                  <View style={styles.rowCopy}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{chore.title}</Text>
                    <Text style={styles.rowSub}>
                      {`${memberNameMap[chore.assigned_child_id] || 'Child'} • ${
                        chore.is_within_geofence === true
                          ? 'At Home'
                          : chore.is_within_geofence === false
                          ? 'Outside Home'
                          : 'GPS Recorded'
                      }`}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.mapChip}
                    onPress={() =>
                      void Linking.openURL(
                        buildMapsDeepLink(chore.submission_lat!, chore.submission_lng!, chore.title)
                      )
                    }
                    accessibilityRole="button"
                  >
                    <Text style={styles.mapChipText}>Maps</Text>
                  </TouchableOpacity>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
});

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  sheet: { maxHeight: '85%', backgroundColor: colors.background, borderTopLeftRadius: borderRadius.xl, borderTopRightRadius: borderRadius.xl, padding: spacing.lg, gap: spacing.sm },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: typography.fontFamily.mainBold, fontSize: typography.fontSizes.xl, color: colors.primary },
  closeBtn: { minHeight: 48, minWidth: 72, alignItems: 'center', justifyContent: 'center', borderRadius: borderRadius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md },
  closeBtnText: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.sm, color: colors.primary },
  scrollContent: { gap: spacing.sm, paddingBottom: spacing.xl },
  errorText: { fontFamily: typography.fontFamily.secondaryMedium, fontSize: typography.fontSizes.xs, color: colors.danger },
  card: { backgroundColor: colors.surface, borderRadius: borderRadius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: spacing.xs },
  cardLabel: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.xs, color: colors.textSecondary },
  cardValue: { fontFamily: typography.fontFamily.secondaryMedium, fontSize: typography.fontSizes.sm, color: colors.text },
  primaryBtn: { minHeight: 48, borderRadius: borderRadius.md, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md, marginTop: spacing.xs },
  primaryBtnText: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.sm, color: colors.textLight },
  secondaryBtn: { minHeight: 48, borderRadius: borderRadius.md, backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  secondaryBtnText: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.sm, color: colors.primary },
  sectionTitle: { fontFamily: typography.fontFamily.mainSemiBold, fontSize: typography.fontSizes.base, color: colors.primary, marginTop: spacing.xs },
  emptyText: { fontFamily: typography.fontFamily.secondary, fontSize: typography.fontSizes.xs, color: colors.textSecondary },
  alertRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.dangerSoft, borderWidth: 1, borderColor: colors.dangerBorder, borderRadius: borderRadius.md, padding: spacing.sm, gap: spacing.sm },
  checkInRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md, padding: spacing.sm, gap: spacing.sm },
  rowCopy: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: typography.fontFamily.secondarySemiBold, fontSize: typography.fontSizes.sm, color: colors.text },
  rowSub: { fontFamily: typography.fontFamily.secondary, fontSize: typography.fontSizes.xs, color: colors.textSecondary },
  mapChip: { minHeight: 48, minWidth: 68, borderRadius: borderRadius.md, backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm },
  mapChipText: { fontFamily: typography.fontFamily.secondaryBold, fontSize: typography.fontSizes.xs, color: colors.primary },
});
