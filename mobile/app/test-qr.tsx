/**
 * Screen 5 – Test a Crop QR (Demo Mode)
 * Simulates a QR scan for any of the 3 demo batches without using the camera.
 * Uses EXACTLY the same parseQrPayload + fetchBatch path as the real scanner.
 * Fetches real on-chain data from Sepolia.
 */

import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { parseQrPayload, buildQrPayload } from "../services/qr";
import { fetchBatch } from "../services/contract";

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
};

const DEMO_CROPS = [
  {
    batchId:   "AG001",
    cropName:  "Tomatoes",
    emoji:     "🍅",
    origin:    "Nashik, Maharashtra",
    gradient:  ["#2B1A1A", "#1A0D0D"] as [string, string],
    color:     "#F85149",
  },
  {
    batchId:   "AG002",
    cropName:  "Rice",
    emoji:     "🌾",
    origin:    "Thanjavur, Tamil Nadu",
    gradient:  ["#1A2B1A", "#0D1A0D"] as [string, string],
    color:     "#3FB950",
  },
  {
    batchId:   "AG003",
    cropName:  "Mangoes",
    emoji:     "🥭",
    origin:    "Ratnagiri, Maharashtra",
    gradient:  ["#2B2A1A", "#1A1A0D"] as [string, string],
    color:     "#F0B429",
  },
  {
    batchId:   "AG004",
    cropName:  "Sharbati Wheat",
    emoji:     "🌾",
    origin:    "Sehore, Madhya Pradesh",
    gradient:  ["#2B221A", "#1A140D"] as [string, string],
    color:     "#E3B341",
  },
  {
    batchId:   "AG005",
    cropName:  "Royal Apples",
    emoji:     "🍎",
    origin:    "Kotgarh, Himachal Pradesh",
    gradient:  ["#2D1518", "#1A0A0C"] as [string, string],
    color:     "#FF7B72",
  },
  {
    batchId:   "AG006",
    cropName:  "Green Cardamom",
    emoji:     "🌿",
    origin:    "Idukki, Kerala",
    gradient:  ["#132B1E", "#0A170F"] as [string, string],
    color:     "#56D364",
  },
];

const TAMPERED_CROP = {
  batchId:   "AG007",
  claimedName: "Kashmiri Saffron (Claimed)",
  actualName:  "Red Onions (On-Chain Truth)",
  emoji:       "🚨",
  origin:      "Lasalgaon, Nashik (Claimed: Pampore, J&K)",
  gradient:    ["#381111", "#210A0A"] as [string, string],
  color:       "#F85149",
};

export default function TestQRScreen() {
  const router  = useRouter();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loading,  setLoading]  = useState<string | null>(null); // batchId being loaded
  const [error,    setError]    = useState<{ batchId: string; msg: string } | null>(null);

  const handleSelect = async (batchId: string) => {
    setActiveId(batchId);
    setLoading(batchId);
    setError(null);

    try {
      // Use EXACTLY the same code path as the real scanner:
      const qrPayload = buildQrPayload(batchId);
      const parsed    = parseQrPayload(qrPayload);

      if (!parsed.ok) {
        setError({ batchId, msg: parsed.error });
        setLoading(null);
        return;
      }

      // Verify on-chain (same as scanner)
      const batch = await fetchBatch(parsed.batchId);
      if (!batch) {
        setError({ batchId, msg: `"${parsed.batchId}" not found on Sepolia. Make sure seed.ts has been run.` });
        setLoading(null);
        return;
      }

      // Navigate to the same Crop Detail screen as the real scanner would
      setLoading(null);
      router.push(`/crop/${parsed.batchId}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError({ batchId, msg });
      setLoading(null);
    }
  };

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <LinearGradient colors={["#0D1117", "#0F1923"]} style={StyleSheet.absoluteFill} />

      {/* ── Header ──────────────────────────────────────────────────────── */}
      <View style={styles.header}>
        <View style={styles.demoBadge}>
          <Ionicons name="flask" size={14} color={C.purple} />
          <Text style={styles.demoBadgeText}>Demo Mode – No Camera Used</Text>
        </View>
        <Text style={styles.title}>Test a Crop QR</Text>
        <Text style={styles.subtitle}>
          Tap any crop to simulate a QR scan. Uses the same code path as the real scanner and fetches live on-chain data from Sepolia.
        </Text>
      </View>

      {/* ── Flow diagram ─────────────────────────────────────────────────── */}
      <View style={styles.flowCard}>
        <LinearGradient colors={["#1F1A2B", "#1A162A"]} style={[StyleSheet.absoluteFill, { borderRadius: 14 }]} />
        <Text style={styles.flowTitle}>Verification Flow</Text>
        <View style={styles.flowSteps}>
          {[
            { icon: "🧪", label: "Select crop" },
            { icon: "📦", label: "Build QR payload" },
            { icon: "🔍", label: "Parse batch ID" },
            { icon: "⛓️",  label: "Query Sepolia" },
            { icon: "✅", label: "Show journey" },
          ].map((step, i, arr) => (
            <React.Fragment key={step.label}>
              <View style={styles.flowStep}>
                <Text style={styles.flowStepEmoji}>{step.icon}</Text>
                <Text style={styles.flowStepLabel}>{step.label}</Text>
              </View>
              {i < arr.length - 1 && <Ionicons name="arrow-forward" size={14} color={C.muted} />}
            </React.Fragment>
          ))}
        </View>
      </View>

      {/* ── Crop Cards ────────────────────────────────────────────────────── */}
      <Text style={styles.sectionLabel}>Select a Crop Batch</Text>

      {DEMO_CROPS.map((crop) => {
        const isLoading = loading === crop.batchId;
        const hasError  = error?.batchId === crop.batchId;

        return (
          <TouchableOpacity
            key={crop.batchId}
            style={[styles.cropCard, activeId === crop.batchId && { borderColor: crop.color + "88" }]}
            onPress={() => handleSelect(crop.batchId)}
            disabled={!!loading}
            activeOpacity={0.8}
          >
            <LinearGradient colors={crop.gradient} style={[StyleSheet.absoluteFill, { borderRadius: 18 }]} pointerEvents="none" />

            <View style={styles.cropCardLeft}>
              <Text style={styles.cropEmoji}>{crop.emoji}</Text>
              <View>
                <Text style={styles.cropName}>{crop.cropName}</Text>
                <Text style={styles.cropId}>{crop.batchId}</Text>
                <Text style={styles.cropOrigin}>{crop.origin}</Text>
              </View>
            </View>

            <View style={styles.cropCardRight}>
              {isLoading
                ? <ActivityIndicator color={crop.color} />
                : <View style={[styles.tapChip, { borderColor: crop.color + "66", backgroundColor: crop.color + "22" }]}>
                    <Ionicons name="play" size={12} color={crop.color} />
                    <Text style={[styles.tapChipText, { color: crop.color }]}>Simulate Scan</Text>
                  </View>
              }
            </View>
          </TouchableOpacity>
        );
      })}

      {/* ── Tampered Batch Simulation ─────────────────────────────────────── */}
      <Text style={[styles.sectionLabel, { color: C.red }]}>🚨 Test Tamper / Fraud Detection</Text>
      <TouchableOpacity
        style={[styles.cropCard, styles.tamperCropCard, activeId === TAMPERED_CROP.batchId && { borderColor: C.red }]}
        onPress={() => handleSelect(TAMPERED_CROP.batchId)}
        disabled={!!loading}
        activeOpacity={0.8}
      >
        <LinearGradient colors={TAMPERED_CROP.gradient} style={[StyleSheet.absoluteFill, { borderRadius: 18 }]} pointerEvents="none" />

        <View style={styles.cropCardLeft}>
          <Text style={styles.cropEmoji}>{TAMPERED_CROP.emoji}</Text>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Text style={[styles.cropName, { color: "#FFA198" }]}>{TAMPERED_CROP.claimedName}</Text>
              <View style={styles.tamperFlag}>
                <Text style={styles.tamperFlagText}>ALARM</Text>
              </View>
            </View>
            <Text style={[styles.cropId, { color: C.red }]}>{TAMPERED_CROP.batchId} • Genuine Ledger: {TAMPERED_CROP.actualName}</Text>
            <Text style={styles.cropOrigin}>{TAMPERED_CROP.origin}</Text>
          </View>
        </View>

        <View style={styles.cropCardRight}>
          {loading === TAMPERED_CROP.batchId
            ? <ActivityIndicator color={C.red} />
            : <View style={[styles.tapChip, { borderColor: C.red + "88", backgroundColor: C.red + "33" }]}>
                <Ionicons name="shield" size={12} color={C.red} />
                <Text style={[styles.tapChipText, { color: C.red }]}>Detect Fraud</Text>
              </View>
          }
        </View>
      </TouchableOpacity>

      {/* ── Test Unknown or Custom Input ─────────────────────────────────── */}
      <Text style={styles.sectionLabel}>Test Error Handling</Text>
      <View style={styles.testErrorSection}>
        <Text style={styles.testErrorDesc}>
          Test how AgroChain handles unregistered or non-AgroChain QR codes:
        </Text>
        <View style={styles.quickTestRow}>
          <TouchableOpacity
            style={[styles.quickBtn, styles.quickBtnAmber]}
            onPress={() => handleSelect("AG999")}
            disabled={!!loading}
          >
            <Ionicons name="alert-circle" size={14} color={C.amber} />
            <Text style={[styles.quickBtnText, { color: C.amber }]}>Test AG999 (Unknown ID)</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.quickBtn, styles.quickBtnRed]}
            onPress={async () => {
              setActiveId("INVALID");
              setLoading("INVALID");
              setError(null);
              const parsed = parseQrPayload("https://google.com/promo");
              if (!parsed.ok) {
                setError({ batchId: "INVALID", msg: parsed.error });
              }
              setLoading(null);
            }}
            disabled={!!loading}
          >
            <Ionicons name="close-circle" size={14} color={C.red} />
            <Text style={[styles.quickBtnText, { color: C.red }]}>Test Invalid QR</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* ── Error display ─────────────────────────────────────────────────── */}
      {error && (
        <View style={styles.errorCard}>
          <Ionicons name="warning" size={20} color={C.amber} />
          <View style={{ flex: 1 }}>
            <Text style={styles.errorTitle}>Verification Error</Text>
            <Text style={styles.errorMsg}>{error.msg}</Text>
          </View>
        </View>
      )}

      {/* ── Info note ─────────────────────────────────────────────────────── */}
      <View style={styles.infoCard}>
        <Ionicons name="information-circle" size={16} color={C.muted} />
        <Text style={styles.infoText}>
          This screen does NOT use the camera. It calls the exact same <Text style={{ color: C.accent, fontFamily: "monospace" }}>parseQrPayload</Text> → <Text style={{ color: C.accent, fontFamily: "monospace" }}>fetchBatch</Text> functions as the live QR scanner.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll:           { flex: 1, backgroundColor: C.bg },
  content:          { padding: 20, gap: 14, paddingBottom: 40 },

  // Header
  header:           { gap: 8, marginBottom: 4 },
  demoBadge:        { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: C.purple + "22", borderRadius: 20, borderWidth: 1, borderColor: C.purple + "44", paddingHorizontal: 10, paddingVertical: 4, alignSelf: "flex-start" },
  demoBadgeText:    { color: C.purple, fontSize: 12, fontWeight: "700" },
  title:            { fontSize: 26, fontWeight: "900", color: C.text },
  subtitle:         { fontSize: 14, color: C.muted, lineHeight: 20 },

  // Flow
  flowCard:         { borderRadius: 14, borderWidth: 1, borderColor: C.purple + "44", padding: 14, overflow: "hidden", gap: 10 },
  flowTitle:        { fontSize: 12, color: C.muted, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.5 },
  flowSteps:        { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 },
  flowStep:         { alignItems: "center", gap: 2 },
  flowStepEmoji:    { fontSize: 18 },
  flowStepLabel:    { fontSize: 10, color: C.muted, textAlign: "center" },

  // Section
  sectionLabel:     { fontSize: 13, color: C.muted, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.8 },

  // Crop card
  cropCard:         { flexDirection: "row", alignItems: "center", borderRadius: 18, borderWidth: 1, borderColor: C.border, padding: 16, overflow: "hidden", justifyContent: "space-between" },
  tamperCropCard:   { borderWidth: 1.5, borderColor: "#F8514966" },
  tamperFlag:       { backgroundColor: "#F8514933", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: "#F8514977" },
  tamperFlagText:   { color: "#F85149", fontSize: 9, fontWeight: "900", letterSpacing: 0.5 },
  cropCardLeft:     { flexDirection: "row", alignItems: "center", gap: 14, flex: 1 },
  cropEmoji:        { fontSize: 36 },
  cropName:         { fontSize: 18, fontWeight: "800", color: C.text },
  cropId:           { fontSize: 12, color: C.muted, fontWeight: "700", letterSpacing: 1 },
  cropOrigin:       { fontSize: 12, color: C.muted, marginTop: 2 },
  cropCardRight:    { paddingLeft: 8 },
  tapChip:          { flexDirection: "row", alignItems: "center", gap: 5, borderWidth: 1, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5 },
  tapChipText:      { fontSize: 12, fontWeight: "700" },

  // Error
  errorCard:        { flexDirection: "row", alignItems: "flex-start", backgroundColor: C.amber + "22", borderRadius: 14, borderWidth: 1, borderColor: C.amber + "44", padding: 14, gap: 10 },
  errorTitle:       { fontSize: 15, fontWeight: "700", color: C.amber, marginBottom: 2 },
  errorMsg:         { fontSize: 13, color: C.muted, lineHeight: 19 },

  // Test error section
  testErrorSection: { backgroundColor: C.surface, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 14, gap: 10 },
  testErrorDesc:    { fontSize: 12, color: C.muted, lineHeight: 17 },
  quickTestRow:     { flexDirection: "row", gap: 10, flexWrap: "wrap" },
  quickBtn:         { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1 },
  quickBtnAmber:    { borderColor: C.amber + "66", backgroundColor: C.amber + "15" },
  quickBtnRed:      { borderColor: C.red + "66", backgroundColor: C.red + "15" },
  quickBtnText:     { fontSize: 12, fontWeight: "700" },

  // Info
  infoCard:         { flexDirection: "row", alignItems: "flex-start", gap: 10, backgroundColor: C.surface, borderRadius: 12, borderWidth: 1, borderColor: C.border, padding: 14 },
  infoText:         { fontSize: 12, color: C.muted, lineHeight: 18, flex: 1 },
});
