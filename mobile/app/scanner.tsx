/**
 * Screen 4 – QR Scanner
 * Uses Expo Camera to scan AgroChain QR codes.
 * Built in Phase 1 as a stub; fully activated in Phase 2.
 */

import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Linking,
  Animated,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { CameraView, useCameraPermissions } from "expo-camera";
import { parseQrPayload } from "../services/qr";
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
  muted:   "#8B949E",
  text:    "#E6EDF3",
};

export default function ScannerScreen() {
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanning, setScanning]         = useState(true);
  const [status,   setStatus]           = useState<"idle" | "looking" | "found" | "error">("idle");
  const [errorMsg, setErrorMsg]         = useState("");
  const debounceRef = useRef(false);
  const pulseAnim   = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.08, duration: 1000, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1,    duration: 1000, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  const handleBarCodeScanned = async ({ data }: { data: string }) => {
    if (debounceRef.current || !scanning) return;
    debounceRef.current = true;
    setScanning(false);
    setStatus("looking");

    const parsed = parseQrPayload(data);
    if (!parsed.ok) {
      setStatus("error");
      setErrorMsg(parsed.error);
      return;
    }

    try {
      const batch = await fetchBatch(parsed.batchId);
      if (!batch) {
        setStatus("error");
        setErrorMsg(`Batch "${parsed.batchId}" not found on the Sepolia contract.`);
        return;
      }
      setStatus("found");
      // Small delay for UX then navigate
      setTimeout(() => router.push(`/crop/${parsed.batchId}`), 600);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatus("error");
      setErrorMsg(`Network error: ${msg}`);
    }
  };

  const resetScan = () => {
    debounceRef.current = false;
    setScanning(true);
    setStatus("idle");
    setErrorMsg("");
  };

  // ── Permission not yet granted ────────────────────────────────────────────
  if (!permission) {
    return (
      <View style={styles.centered}>
        <ActivityIndicatorView />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.centered}>
        <LinearGradient colors={["#0D1117", "#0F1923"]} style={StyleSheet.absoluteFill} />
        <Ionicons name="camera-outline" size={64} color={C.muted} />
        <Text style={styles.permTitle}>Camera Access Required</Text>
        <Text style={styles.permDesc}>
          AgroChain needs camera access to scan crop batch QR codes. No photos are stored or uploaded.
        </Text>
        <TouchableOpacity style={styles.permBtn} onPress={requestPermission}>
          <Text style={styles.permBtnText}>Grant Camera Permission</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.settingsBtn} onPress={() => Linking.openSettings()}>
          <Text style={styles.settingsBtnText}>Open Settings ↗</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.demoLinkBtn} onPress={() => router.replace("/test-qr")}>
          <Ionicons name="flask" size={16} color={C.accent} />
          <Text style={styles.demoLinkText}>Or use Demo Mode (No Camera Needed)</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* ── Camera ──────────────────────────────────────────────────────── */}
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
        onBarcodeScanned={scanning ? handleBarCodeScanned : undefined}
      />

      {/* ── Overlay ─────────────────────────────────────────────────────── */}
      <View style={styles.overlay}>
        {/* Top */}
        <LinearGradient colors={["#000000CC", "transparent"]} style={styles.topGradient} />

        {/* Finder box */}
        <View style={styles.finderRow}>
          <View style={styles.finderSide} />
          <View style={styles.finderWrapper}>
            <Animated.View style={[styles.finder, { transform: [{ scale: pulseAnim }], borderColor: status === "found" ? C.green : status === "error" ? C.red : C.accent }]}>
              {/* Corner brackets */}
              {["tl","tr","bl","br"].map((pos) => (
                <View
                  key={pos}
                  style={[
                    styles.corner,
                    pos.includes("t") ? { top: 0 } : { bottom: 0 },
                    pos.includes("l") ? { left: 0 } : { right: 0 },
                    pos.includes("r") && { transform: [{ scaleX: -1 }] },
                    pos.includes("b") && pos.includes("r") && { transform: [{ scaleX: -1 }, { scaleY: -1 }] },
                    pos === "bl" && { transform: [{ scaleY: -1 }] },
                    { borderColor: status === "found" ? C.green : status === "error" ? C.red : C.accent },
                  ]}
                />
              ))}
            </Animated.View>
          </View>
          <View style={styles.finderSide} />
        </View>

        {/* Bottom */}
        <LinearGradient colors={["transparent", "#000000CC"]} style={styles.bottomGradient}>
          <Text style={styles.instructionText}>
            {status === "idle"    ? "Point at an AgroChain QR code" :
             status === "looking" ? "🔍 Looking up on Sepolia…" :
             status === "found"   ? "✅ Batch found! Opening…" :
             ""}
          </Text>

          {status === "error" && (
            <View style={styles.errorBox}>
              <Ionicons name="warning" size={20} color={C.red} />
              <Text style={styles.errorBoxText}>Invalid or Unknown Batch</Text>
              <Text style={styles.errorBoxMsg}>{errorMsg}</Text>
              <TouchableOpacity style={styles.scanAgainBtn} onPress={resetScan}>
                <Ionicons name="refresh" size={16} color="#000" />
                <Text style={styles.scanAgainText}>Scan Again</Text>
              </TouchableOpacity>
            </View>
          )}
        </LinearGradient>
      </View>
    </View>
  );
}

function ActivityIndicatorView() {
  return (
    <View style={{ alignItems: "center", gap: 12 }}>
      <Ionicons name="camera" size={40} color="#8B949E" />
      <Text style={{ color: "#8B949E" }}>Requesting camera…</Text>
    </View>
  );
}

const FINDER_SIZE = 240;

const styles = StyleSheet.create({
  container:      { flex: 1, backgroundColor: "#000" },
  centered:       { flex: 1, backgroundColor: "#0D1117", alignItems: "center", justifyContent: "center", gap: 16, padding: 30 },

  // Permissions
  permTitle:      { fontSize: 22, fontWeight: "800", color: "#E6EDF3", textAlign: "center" },
  permDesc:       { fontSize: 14, color: "#8B949E", textAlign: "center", lineHeight: 21 },
  permBtn:        { backgroundColor: "#C9E05A", borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28 },
  permBtnText:    { color: "#000", fontWeight: "800", fontSize: 16 },
  settingsBtn:    { padding: 8 },
  settingsBtnText:{ color: "#58A6FF", fontSize: 14, fontWeight: "600" },
  demoLinkBtn:    { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10, paddingHorizontal: 16, backgroundColor: "#C9E05A18", borderRadius: 10, borderWidth: 1, borderColor: "#C9E05A44", marginTop: 8 },
  demoLinkText:   { color: "#C9E05A", fontSize: 14, fontWeight: "700" },

  // Overlay
  overlay:        { flex: 1 },
  topGradient:    { height: 100 },
  finderRow:      { flex: 1, flexDirection: "row" },
  finderSide:     { flex: 1, backgroundColor: "#000000AA" },
  finderWrapper:  { width: FINDER_SIZE, height: FINDER_SIZE, justifyContent: "center", alignItems: "center" },
  finder:         { width: FINDER_SIZE, height: FINDER_SIZE, borderRadius: 4, borderWidth: 2 },
  corner:         { position: "absolute", width: 24, height: 24, borderTopWidth: 3, borderLeftWidth: 3, borderRadius: 2 },
  bottomGradient: { paddingHorizontal: 24, paddingBottom: 60, paddingTop: 20, gap: 12, alignItems: "center" },
  instructionText:{ fontSize: 16, color: "#FFFFFF", fontWeight: "600", textAlign: "center" },

  // Error box
  errorBox:       { backgroundColor: "#F8514922", borderRadius: 14, borderWidth: 1, borderColor: "#F8514966", padding: 16, gap: 8, alignItems: "center", width: "100%" },
  errorBoxText:   { fontSize: 16, fontWeight: "700", color: "#F85149" },
  errorBoxMsg:    { fontSize: 13, color: "#E6EDF3", textAlign: "center", lineHeight: 19 },
  scanAgainBtn:   { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#C9E05A", borderRadius: 10, paddingVertical: 10, paddingHorizontal: 20, marginTop: 4 },
  scanAgainText:  { color: "#000", fontWeight: "800", fontSize: 14 },
});
