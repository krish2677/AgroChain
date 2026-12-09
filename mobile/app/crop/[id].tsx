/**
 * Screen 3 – Crop Detail & Journey
 * Shows on-chain batch info, journey timeline, Sepolia explorer links,
 * and a Generate QR button (Phase 1: opens placeholder modal; Phase 2: real QR).
 */

import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Linking,
  RefreshControl,
  Modal,
  Alert,
  TextInput,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { JourneyTimeline } from "../../components/JourneyTimeline";
import { CropQRCode } from "../../components/CropQRCode";
import {
  fetchBatch,
  fetchJourneyEvents,
  attachTxHashes,
  addJourneyEvent,
  CropBatch,
  JourneyEvent,
  CropStage,
  STAGE_LABELS,
  STAGE_ICONS,
  CONTRACT_ADDRESS_PUBLIC,
  getSepoliaExplorerUrl,
  formatTimestamp,
  TxState,
} from "../../services/contract";
import { requireSigner } from "../../services/wallet";
import mockCrops from "../../data/mockCrops.json";

// ─── Colours ──────────────────────────────────────────────────────────────────
const C = {
  bg:      "#0D1117",
  surface: "#161B22",
  border:  "#30363D",
  accent:  "#C9E05A",
  green:   "#3FB950",
  amber:   "#F0B429",
  red:     "#F85149",
  blue:    "#58A6FF",
  purple:  "#BC8CFF",
  muted:   "#8B949E",
  text:    "#E6EDF3",
  textDim: "#7D8590",
};

const STAGE_COLORS: Record<CropStage, string> = {
  [CropStage.Registered]:        C.muted,
  [CropStage.Harvested]:         C.green,
  [CropStage.WarehouseReceived]: C.blue,
  [CropStage.InTransit]:         C.amber,
  [CropStage.Delivered]:         C.purple,
};

export default function CropDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router  = useRouter();
  const batchId = (Array.isArray(id) ? id[0] : id ?? "").toUpperCase();

  const [batch,    setBatch]    = useState<CropBatch | null>(null);
  const [events,   setEvents]   = useState<JourneyEvent[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Add-event modal
  const [showAddEvent, setShowAddEvent] = useState(false);
  const [addEventForm, setAddEventForm] = useState({ location: "", notes: "", stage: CropStage.Harvested });
  const [txState, setTxState] = useState<TxState>({ status: "idle" });

  // QR modal
  const [showQR, setShowQR] = useState(false);

  const mockData = mockCrops.crops.find((c) => c.batchId === batchId) ?? null;

  // ── Fetch data ─────────────────────────────────────────────────────────────
  const fetchData = useCallback(async () => {
    if (!batchId) return;
    setLoading(true);
    setError(null);

    try {
      const [batchData, eventsData] = await Promise.all([
        fetchBatch(batchId),
        fetchJourneyEvents(batchId),
      ]);
      setBatch(batchData);
      setEvents(eventsData);

      if (!batchData) {
        setError(`Batch "${batchId}" not found on the Sepolia contract. It may not have been seeded yet.`);
      } else {
        // Etherscan links are best-effort and slow on a public RPC: show the
        // timeline now and fill the links in when they arrive.
        attachTxHashes(batchId, eventsData).then((withHashes) => {
          if (withHashes.some((e) => e.txHash)) setEvents(withHashes);
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [batchId]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchData();
    setRefreshing(false);
  };

  // ── Add journey event ──────────────────────────────────────────────────────
  const handleAddEvent = async () => {
    if (!addEventForm.location.trim()) {
      Alert.alert("Location required", "Please enter where this event took place.");
      return;
    }

    let signer;
    try {
      ({ signer } = await requireSigner());
    } catch (e: unknown) {
      Alert.alert("Wallet Required", e instanceof Error ? e.message : String(e));
      return;
    }

    await addJourneyEvent(
      signer,
      batchId,
      addEventForm.stage,
      addEventForm.location.trim(),
      addEventForm.notes.trim(),
      setTxState
    );
  };

  // ── Loading / Error states ─────────────────────────────────────────────────
  if (loading && !refreshing) {
    return (
      <View style={styles.centered}>
        <LinearGradient colors={["#0D1117", "#0F1923"]} style={StyleSheet.absoluteFill} />
        <ActivityIndicator size="large" color={C.accent} />
        <Text style={styles.loadingText}>Fetching {batchId} from Sepolia…</Text>
      </View>
    );
  }

  if (error && !batch) {
    return (
      <View style={styles.centered}>
        <LinearGradient colors={["#0D1117", "#0F1923"]} style={StyleSheet.absoluteFill} />
        <Ionicons name="warning-outline" size={48} color={C.amber} />
        <Text style={styles.errorTitle}>Batch Not Found</Text>
        <Text style={styles.errorMsg}>{error}</Text>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backBtnText}>← Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const stageColor = batch ? STAGE_COLORS[batch.currentStage] : C.muted;
  const stageLabel = batch ? STAGE_LABELS[batch.currentStage] : "";
  const stageIcon  = batch ? STAGE_ICONS[batch.currentStage] : "";

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.accent} />}
    >
      <LinearGradient colors={["#0D1117", "#0F1923"]} style={StyleSheet.absoluteFill} />

      {/* ── Hero Card ─────────────────────────────────────────────────────── */}
      <View style={styles.heroCard}>
        <LinearGradient
          colors={[stageColor + "22", stageColor + "11", C.surface]}
          style={[StyleSheet.absoluteFill, { borderRadius: 20 }]}
        />
        <View style={styles.heroTop}>
          <View>
            <Text style={styles.batchId}>{batchId}</Text>
            <Text style={styles.cropName}>{batch?.cropName ?? mockData?.cropName ?? "—"}</Text>
          </View>
          <View style={[styles.stageBadge, { borderColor: stageColor + "88" }]}>
            <Text style={styles.stageBadgeEmoji}>{stageIcon}</Text>
            <Text style={[styles.stageBadgeText, { color: stageColor }]}>{stageLabel}</Text>
          </View>
        </View>

        {/* Crop image / emoji */}
        <Text style={styles.heroEmoji}>
          {{
            Tomatoes: "🍅",
            Rice: "🌾",
            Mangoes: "🥭",
            "Sharbati Wheat": "🌾",
            "Royal Apples": "🍎",
            "Green Cardamom": "🌿",
            "Red Onions": "🧅",
          }[batch?.cropName ?? mockData?.cropName ?? ""] ?? "🌱"}
        </Text>
      </View>

      {/* ── Tamper Alert Section (if altered batch) ────────────────────────── */}
      {mockData?.isTampered && mockData.tamperDetails && (
        <View style={styles.tamperCard}>
          <LinearGradient
            colors={["#3D1414", "#260E0E", "#180808"]}
            style={[StyleSheet.absoluteFill, { borderRadius: 18 }]}
          />
          <View style={styles.tamperHeader}>
            <View style={styles.tamperIconWrap}>
              <Ionicons name="warning" size={24} color={C.red} />
            </View>
            <View style={{ flex: 1 }}>
              <View style={styles.tamperBadgeRow}>
                <Text style={styles.tamperTitle}>🚨 TAMPERING DETECTED</Text>
                <View style={styles.tamperPill}>
                  <Text style={styles.tamperPillText}>LABEL MISMATCH</Text>
                </View>
              </View>
              <Text style={styles.tamperSubtitle}>
                Packaging claims do NOT match immutable blockchain ledger!
              </Text>
            </View>
          </View>

          {/* Side by side comparison */}
          <View style={styles.compareBox}>
            <View style={styles.compareHeaderRow}>
              <Text style={[styles.compareColHeader, { color: C.red }]}>🏷️ Claimed on Packaging</Text>
              <Text style={[styles.compareColHeader, { color: C.green }]}>⛓️ Immutable Ledger (Truth)</Text>
            </View>
            
            <View style={styles.compareRow}>
              <View style={styles.compareCol}>
                <Text style={styles.compareParam}>Crop Name</Text>
                <Text style={styles.claimedVal}>❌ {mockData.tamperDetails.claimedCrop}</Text>
              </View>
              <View style={styles.compareCol}>
                <Text style={styles.compareParam}>Crop Name</Text>
                <Text style={styles.verifiedVal}>✅ {batch?.cropName ?? mockData.cropName}</Text>
              </View>
            </View>

            <View style={styles.compareRow}>
              <View style={styles.compareCol}>
                <Text style={styles.compareParam}>Origin Location</Text>
                <Text style={styles.claimedVal}>❌ {mockData.tamperDetails.claimedOrigin}</Text>
              </View>
              <View style={styles.compareCol}>
                <Text style={styles.compareParam}>Origin Location</Text>
                <Text style={styles.verifiedVal}>✅ {batch?.farmLocation ?? mockData.farmLocation}</Text>
              </View>
            </View>

            <View style={styles.compareRow}>
              <View style={styles.compareCol}>
                <Text style={styles.compareParam}>Farmer</Text>
                <Text style={styles.claimedVal}>❌ {mockData.tamperDetails.claimedFarmer}</Text>
              </View>
              <View style={styles.compareCol}>
                <Text style={styles.compareParam}>Farmer</Text>
                <Text style={styles.verifiedVal}>✅ {batch?.farmerName ?? mockData.farmerName}</Text>
              </View>
            </View>

            <View style={styles.compareRow}>
              <View style={styles.compareCol}>
                <Text style={styles.compareParam}>Harvest Claim</Text>
                <Text style={styles.claimedVal}>❌ {mockData.tamperDetails.claimedHarvest}</Text>
              </View>
              <View style={styles.compareCol}>
                <Text style={styles.compareParam}>Actual Harvest</Text>
                <Text style={styles.verifiedVal}>✅ {batch ? formatTimestamp(batch.harvestDate) : "Jan 2023"}</Text>
              </View>
            </View>
          </View>

          <View style={styles.tamperExplain}>
            <Ionicons name="shield-outline" size={16} color={C.amber} />
            <Text style={styles.tamperExplainText}>
              <Text style={{ fontWeight: "700", color: C.amber }}>AgroChain Fraud Defense: </Text>
              {mockData.tamperDetails.fraudScenario}
            </Text>
          </View>
        </View>
      )}

      {/* ── Details Grid ──────────────────────────────────────────────────── */}
      <View style={styles.detailsGrid}>
        <DetailRow icon="person" label="Farmer" value={batch?.farmerName ?? mockData?.farmerName ?? "—"} />
        <DetailRow icon="location" label="Origin" value={batch?.farmLocation ?? mockData?.farmLocation ?? "—"} />
        <DetailRow icon="calendar" label="Harvest Date" value={batch ? formatTimestamp(batch.harvestDate) : "—"} />
        <DetailRow icon="wallet" label="Registered By" value={batch?.creator ? `${batch.creator.slice(0, 8)}…${batch.creator.slice(-6)}` : "—"} mono />
        {mockData?.variety && <DetailRow icon="leaf" label="Variety" value={mockData.variety} />}
        {mockData?.quantity && <DetailRow icon="scale" label="Quantity" value={mockData.quantity} />}
      </View>

      {/* ── Mock description (display only) ──────────────────────────────── */}
      {mockData?.description && (
        <View style={styles.descCard}>
          <Text style={styles.descText}>{mockData.description}</Text>
          <Text style={styles.descNote}>ℹ️ Description is illustrative only. Authoritative data is on-chain.</Text>
        </View>
      )}

      {/* ── Journey Timeline ──────────────────────────────────────────────── */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Crop Journey</Text>
          <View style={styles.eventCountBadge}>
            <Text style={styles.eventCountText}>{events.length} events</Text>
          </View>
        </View>

        {events.length === 0 && !loading && (
          <View style={styles.emptyEvents}>
            <Text style={styles.emptyEventsText}>No journey events recorded yet.</Text>
          </View>
        )}

        <JourneyTimeline events={events} />
      </View>

      {/* ── On-chain verification ─────────────────────────────────────────── */}
      <View style={styles.verifyCard}>
        <LinearGradient colors={["#0D2A1A", "#0D1A14"]} style={[StyleSheet.absoluteFill, { borderRadius: 16 }]} />
        <View style={styles.verifyHeader}>
          <Ionicons name="shield-checkmark" size={20} color={C.green} />
          <Text style={styles.verifyTitle}>On-Chain Verification</Text>
        </View>
        <Text style={styles.verifyNote}>
          The QR code identifies this batch. The smart contract below holds the authoritative, tamper-evident record.
        </Text>
        {CONTRACT_ADDRESS_PUBLIC && (
          <TouchableOpacity
            style={styles.explorerLink}
            onPress={() => Linking.openURL(getSepoliaExplorerUrl("address", CONTRACT_ADDRESS_PUBLIC))}
          >
            <Ionicons name="open" size={14} color={C.green} />
            <Text style={styles.explorerLinkText}>View Contract on Sepolia Etherscan ↗</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* ── Action Buttons ────────────────────────────────────────────────── */}
      <View style={styles.actions}>
        <TouchableOpacity style={styles.actionBtn} onPress={() => setShowQR(true)}>
          <LinearGradient colors={[C.accent, "#9BC23D"]} style={[StyleSheet.absoluteFill, { borderRadius: 14 }]} pointerEvents="none" />
          <Ionicons name="qr-code" size={18} color="#000" />
          <Text style={styles.actionBtnText}>Generate QR</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.actionBtnGhost} onPress={() => { setTxState({ status: "idle" }); setShowAddEvent(true); }}>
          <Ionicons name="add-circle-outline" size={18} color={C.accent} />
          <Text style={[styles.actionBtnText, { color: C.accent }]}>Add Event</Text>
        </TouchableOpacity>
      </View>

      {/* ── QR Modal ─────────────────────────────────────────────────────── */}
      <Modal visible={showQR} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowQR(false)}>
        <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 24, alignItems: "center", gap: 20 }}>
          <LinearGradient colors={["#0D1117", "#0F1923"]} style={StyleSheet.absoluteFill} />
          <View style={{ flexDirection: "row", justifyContent: "space-between", width: "100%", alignItems: "center" }}>
            <Text style={{ fontSize: 22, fontWeight: "800", color: C.text }}>Crop QR Code</Text>
            <TouchableOpacity onPress={() => setShowQR(false)}>
              <Ionicons name="close" size={24} color={C.muted} />
            </TouchableOpacity>
          </View>
          {batch && <CropQRCode batchId={batchId} cropName={batch.cropName} />}
        </ScrollView>
      </Modal>

      {/* ── Add Event Modal ───────────────────────────────────────────────── */}
      <Modal visible={showAddEvent} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowAddEvent(false)}>
        <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 20, gap: 14 }}>
          <LinearGradient colors={["#0D1117", "#0F1923"]} style={StyleSheet.absoluteFill} />
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ fontSize: 20, fontWeight: "800", color: C.text }}>Add Journey Event</Text>
            <TouchableOpacity onPress={() => { setShowAddEvent(false); setTxState({ status: "idle" }); }}>
              <Ionicons name="close" size={24} color={C.muted} />
            </TouchableOpacity>
          </View>

          <Text style={{ color: C.amber, fontSize: 13, backgroundColor: C.amber + "22", padding: 12, borderRadius: 10, lineHeight: 19 }}>
            ⚠️ This writes to Sepolia. Your wallet must approve the transaction. Data is append-only and permanent.
          </Text>

          {/* Stage picker */}
          <Text style={{ color: C.muted, fontSize: 12, fontWeight: "600", textTransform: "uppercase" }}>Event Type</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {([CropStage.Harvested, CropStage.WarehouseReceived, CropStage.InTransit, CropStage.Delivered] as CropStage[]).map((s) => (
              <TouchableOpacity
                key={s}
                style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: addEventForm.stage === s ? STAGE_COLORS[s] : C.border, backgroundColor: addEventForm.stage === s ? STAGE_COLORS[s] + "22" : "transparent" }}
                onPress={() => setAddEventForm((p) => ({ ...p, stage: s }))}
              >
                <Text style={{ color: addEventForm.stage === s ? STAGE_COLORS[s] : C.muted, fontWeight: "600" }}>
                  {STAGE_ICONS[s]} {STAGE_LABELS[s]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={{ color: C.muted, fontSize: 12, fontWeight: "600", textTransform: "uppercase" }}>Location *</Text>
          <TextInput
            style={{ backgroundColor: C.surface, borderRadius: 10, borderWidth: 1, borderColor: C.border, padding: 12, color: C.text, fontSize: 15 }}
            value={addEventForm.location}
            onChangeText={(v) => setAddEventForm((p) => ({ ...p, location: v }))}
            placeholder="e.g. Mumbai Port, Maharashtra"
            placeholderTextColor={C.muted}
          />

          <Text style={{ color: C.muted, fontSize: 12, fontWeight: "600", textTransform: "uppercase" }}>Notes (optional)</Text>
          <TextInput
            style={{ backgroundColor: C.surface, borderRadius: 10, borderWidth: 1, borderColor: C.border, padding: 12, color: C.text, fontSize: 15, minHeight: 80 }}
            value={addEventForm.notes}
            onChangeText={(v) => setAddEventForm((p) => ({ ...p, notes: v }))}
            placeholder="Additional details…"
            placeholderTextColor={C.muted}
            multiline
          />

          {/* TX Status */}
          {txState.status === "awaiting_approval" && (
            <View style={{ borderRadius: 12, borderWidth: 1, borderColor: C.amber, padding: 14, backgroundColor: C.surface, gap: 8 }}>
              <Text style={{ color: C.amber, fontWeight: "700" }}>📱 Action Required in MetaMask</Text>
              <Text style={{ color: C.muted, fontSize: 13, lineHeight: 18 }}>Please switch to MetaMask and tap "Confirm" to sign and submit the journey event.</Text>
              <TouchableOpacity
                style={{ backgroundColor: C.amber, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14, alignItems: "center" }}
                onPress={() => Linking.openURL("metamask://").catch(() => {})}
              >
                <Text style={{ color: "#000", fontWeight: "700", fontSize: 14 }}>Open MetaMask App ↗</Text>
              </TouchableOpacity>
            </View>
          )}

          {txState.status === "pending" && (
            <View style={{ borderRadius: 12, borderWidth: 1, borderColor: C.blue, padding: 14, backgroundColor: C.surface, gap: 6 }}>
              <Text style={{ color: C.blue, fontWeight: "700" }}>⛓️ Waiting for Sepolia block confirmation…</Text>
              {txState.txHash && (
                <TouchableOpacity onPress={() => Linking.openURL(getSepoliaExplorerUrl("tx", txState.txHash!))}>
                  <Text style={{ color: C.blue, fontSize: 12 }}>Tx: {txState.txHash.slice(0, 18)}… (View on Etherscan ↗)</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {txState.status === "confirmed" && (
            <View style={{ borderRadius: 12, borderWidth: 1, borderColor: C.green, padding: 14, backgroundColor: C.surface, gap: 6 }}>
              <Text style={{ color: C.green, fontWeight: "700" }}>✅ Event recorded on Sepolia blockchain!</Text>
            </View>
          )}

          {txState.status === "failed" && (
            <View style={{ borderRadius: 12, borderWidth: 1, borderColor: C.red, padding: 14, backgroundColor: C.surface, gap: 6 }}>
              <Text style={{ color: C.red, fontWeight: "700" }}>❌ Transaction Failed</Text>
              <Text style={{ color: C.red, fontSize: 12 }}>{txState.error}</Text>
            </View>
          )}

          {txState.status === "rejected" && (
            <View style={{ borderRadius: 12, borderWidth: 1, borderColor: C.amber, padding: 14, backgroundColor: C.surface, gap: 6 }}>
              <Text style={{ color: C.amber, fontWeight: "700" }}>🚫 Transaction Rejected in Wallet</Text>
            </View>
          )}

          {txState.status !== "confirmed" ? (
            <TouchableOpacity
              style={{ backgroundColor: C.accent, borderRadius: 14, padding: 16, alignItems: "center", opacity: (txState.status === "awaiting_approval" || txState.status === "pending") ? 0.6 : 1 }}
              onPress={handleAddEvent}
              disabled={txState.status === "awaiting_approval" || txState.status === "pending"}
            >
              {txState.status === "awaiting_approval" ? (
                <Text style={{ color: "#000", fontWeight: "800", fontSize: 16 }}>Waiting for Signature…</Text>
              ) : txState.status === "pending" ? (
                <ActivityIndicator color="#000" />
              ) : (
                <Text style={{ color: "#000", fontWeight: "800", fontSize: 16 }}>Submit to Blockchain</Text>
              )}
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={{ borderRadius: 14, borderWidth: 1, borderColor: C.green, padding: 14, alignItems: "center" }}
              onPress={() => { setShowAddEvent(false); setTxState({ status: "idle" }); onRefresh(); }}
            >
              <Text style={{ color: C.green, fontWeight: "700" }}>Done – Refresh Timeline</Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      </Modal>
    </ScrollView>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function DetailRow({
  icon, label, value, mono,
}: { icon: string; label: string; value: string; mono?: boolean }) {
  return (
    <View style={styles.detailRow}>
      <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={16} color={C.muted} style={{ width: 20 }} />
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={[styles.detailValue, mono && { fontFamily: "monospace", fontSize: 12 }]}>{value}</Text>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  scroll:           { flex: 1, backgroundColor: C.bg },
  content:          { padding: 16, gap: 14, paddingBottom: 40 },
  centered:         { flex: 1, backgroundColor: C.bg, alignItems: "center", justifyContent: "center", gap: 14, padding: 30 },
  loadingText:      { color: C.muted, fontSize: 14, textAlign: "center" },
  errorTitle:       { color: C.amber, fontSize: 20, fontWeight: "700" },
  errorMsg:         { color: C.muted, fontSize: 14, textAlign: "center", lineHeight: 20 },
  backBtn:          { backgroundColor: C.surface, borderRadius: 10, paddingHorizontal: 20, paddingVertical: 10 },
  backBtnText:      { color: C.accent, fontWeight: "600" },

  // Hero
  heroCard:         { borderRadius: 20, borderWidth: 1, borderColor: C.border, padding: 20, overflow: "hidden", gap: 8 },
  heroTop:          { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  batchId:          { fontSize: 13, color: C.muted, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase" },
  cropName:         { fontSize: 28, fontWeight: "800", color: C.text },
  stageBadge:       { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5 },
  stageBadgeEmoji:  { fontSize: 14 },
  stageBadgeText:   { fontSize: 13, fontWeight: "700" },
  heroEmoji:        { fontSize: 64, textAlign: "center" },

  // Tamper Card
  tamperCard:       { borderRadius: 18, borderWidth: 1.5, borderColor: C.red, padding: 18, overflow: "hidden", gap: 14 },
  tamperHeader:     { flexDirection: "row", alignItems: "center", gap: 12 },
  tamperIconWrap:   { width: 44, height: 44, borderRadius: 12, backgroundColor: "#F8514925", alignItems: "center", justifyContent: "center" },
  tamperBadgeRow:   { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  tamperTitle:      { fontSize: 16, fontWeight: "900", color: C.red, letterSpacing: 0.5 },
  tamperPill:       { backgroundColor: "#F8514935", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, borderWidth: 1, borderColor: "#F8514977" },
  tamperPillText:   { color: C.red, fontSize: 10, fontWeight: "800", letterSpacing: 0.5 },
  tamperSubtitle:   { fontSize: 13, color: "#FFA198", marginTop: 3, fontWeight: "500", lineHeight: 18 },
  compareBox:       { backgroundColor: "#0D1117", borderRadius: 14, borderWidth: 1, borderColor: "#F8514944", overflow: "hidden" },
  compareHeaderRow: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: "#30363D", backgroundColor: "#161B22", paddingVertical: 10, paddingHorizontal: 12 },
  compareColHeader: { flex: 1, fontSize: 11, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.5 },
  compareRow:       { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: "#21262D", paddingVertical: 10, paddingHorizontal: 12 },
  compareCol:       { flex: 1, gap: 2 },
  compareParam:     { fontSize: 10, color: C.muted, textTransform: "uppercase", fontWeight: "600" },
  claimedVal:       { fontSize: 12, color: "#FFA198", fontWeight: "600" },
  verifiedVal:      { fontSize: 12, color: "#7EE787", fontWeight: "700" },
  tamperExplain:    { flexDirection: "row", alignItems: "flex-start", gap: 8, backgroundColor: "#F0B42915", borderRadius: 12, padding: 12, borderWidth: 1, borderColor: "#F0B42933" },
  tamperExplainText: { fontSize: 12, color: C.text, flex: 1, lineHeight: 18 },

  // Details
  detailsGrid:      { backgroundColor: C.surface, borderRadius: 16, borderWidth: 1, borderColor: C.border, overflow: "hidden" },
  detailRow:        { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderBottomWidth: 1, borderBottomColor: C.border },
  detailLabel:      { fontSize: 13, color: C.muted, width: 110 },
  detailValue:      { fontSize: 14, color: C.text, flex: 1, fontWeight: "500" },

  // Description
  descCard:         { backgroundColor: C.surface, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 14, gap: 8 },
  descText:         { color: C.text, fontSize: 14, lineHeight: 21 },
  descNote:         { color: C.textDim, fontSize: 11, lineHeight: 16 },

  // Journey
  section:          { gap: 10 },
  sectionHeader:    { flexDirection: "row", alignItems: "center", gap: 10 },
  sectionTitle:     { fontSize: 18, fontWeight: "700", color: C.text },
  eventCountBadge:  { backgroundColor: C.accent + "22", borderRadius: 20, paddingHorizontal: 8, paddingVertical: 3 },
  eventCountText:   { color: C.accent, fontSize: 12, fontWeight: "700" },
  emptyEvents:      { backgroundColor: C.surface, borderRadius: 12, borderWidth: 1, borderColor: C.border, padding: 20, alignItems: "center" },
  emptyEventsText:  { color: C.muted, fontSize: 14 },

  // Verification
  verifyCard:       { borderRadius: 16, borderWidth: 1, borderColor: C.green + "44", padding: 16, overflow: "hidden", gap: 8 },
  verifyHeader:     { flexDirection: "row", alignItems: "center", gap: 8 },
  verifyTitle:      { fontSize: 16, fontWeight: "700", color: C.green },
  verifyNote:       { fontSize: 13, color: C.muted, lineHeight: 19 },
  explorerLink:     { flexDirection: "row", alignItems: "center", gap: 6 },
  explorerLinkText: { color: C.green, fontSize: 13, fontWeight: "600" },

  // Actions
  actions:          { flexDirection: "row", gap: 10 },
  actionBtn:        { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 14, padding: 14, overflow: "hidden" },
  actionBtnGhost:   { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: C.accent + "66" },
  actionBtnText:    { fontSize: 15, fontWeight: "700", color: "#000" },
});
