/**
 * CropQRCode – Generates a QR code for a crop batch using react-native-qrcode-svg.
 * Provides Save to Gallery and Share options.
 * Phase 1: functional QR generation. Phase 2: save/print wired up.
 */

import React, { useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Platform,
} from "react-native";
import QRCode from "react-native-qrcode-svg";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as MediaLibrary from "expo-media-library";
import * as Sharing from "expo-sharing";
import { buildQrPayload } from "../services/qr";

const C = {
  bg:      "#0D1117",
  surface: "#161B22",
  border:  "#30363D",
  accent:  "#C9E05A",
  green:   "#3FB950",
  muted:   "#8B949E",
  text:    "#E6EDF3",
  textDim: "#7D8590",
};

interface Props {
  batchId:  string;
  cropName: string;
}

export function CropQRCode({ batchId, cropName }: Props) {
  const qrRef = useRef<View>(null);

  let payload = "";
  try {
    payload = buildQrPayload(batchId);
  } catch {
    payload = batchId; // fallback to plain ID
  }

  const handleSave = async () => {
    try {
      if (Platform.OS === "web") {
        Alert.alert("Save QR", "Right-click the QR code to save the image in your browser.");
        return;
      }

      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== "granted") {
        Alert.alert(
          "Permission Required",
          "Please allow photo library access in Settings to save the QR code.",
          [{ text: "Cancel" }, { text: "Open Settings", onPress: () => {} }]
        );
        return;
      }

      if (!qrRef.current) return;

      const { captureRef } = await import("react-native-view-shot");
      const uri = await captureRef(qrRef, {
        format:  "png",
        quality: 1,
        result:  "tmpfile",
      });

      await MediaLibrary.saveToLibraryAsync(uri);
      Alert.alert("✅ Saved", `QR code for ${batchId} saved to your gallery.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      Alert.alert("Save Failed", msg);
    }
  };

  const handleShare = async () => {
    try {
      if (!qrRef.current) return;

      if (Platform.OS === "web") {
        Alert.alert("Share QR", `Crop batch ID: ${batchId}`);
        return;
      }

      const { captureRef } = await import("react-native-view-shot");
      const uri = await captureRef(qrRef, {
        format:  "png",
        quality: 1,
        result:  "tmpfile",
      });

      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        Alert.alert("Sharing not available", "Please try saving the QR code instead.");
        return;
      }

      await Sharing.shareAsync(uri, {
        dialogTitle: `AgroChain QR – ${batchId} ${cropName}`,
        mimeType:    "image/png",
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      Alert.alert("Share Failed", msg);
    }
  };

  return (
    <View style={styles.container}>
      {/* ── QR Code card ─────────────────────────────────────────────────── */}
      <View style={styles.qrCard} ref={qrRef} collapsable={false}>
        <LinearGradient
          colors={["#FFFFFF", "#F0F0F0"]}
          style={[StyleSheet.absoluteFill, { borderRadius: 20 }]}
        />
        {/* AgroChain branding */}
        <View style={styles.qrHeader}>
          <Text style={styles.qrBrand}>🌾 AgroChain</Text>
          <Text style={styles.qrTagline}>Crop Traceability · Ethereum Sepolia</Text>
        </View>

        {/* QR Code */}
        <View style={styles.qrWrapper}>
          <QRCode
            value={payload}
            size={200}
            color="#0D1117"
            backgroundColor="#FFFFFF"
            ecl="M"
          />
        </View>

        {/* Batch info */}
        <View style={styles.qrFooter}>
          <Text style={styles.qrBatchId}>{batchId}</Text>
          <Text style={styles.qrCropName}>{cropName}</Text>
          <Text style={styles.qrPayload} numberOfLines={1}>{payload}</Text>
          <Text style={styles.qrDisclaimer}>
            Scan with AgroChain app to verify on-chain
          </Text>
        </View>
      </View>

      {/* ── Security note ─────────────────────────────────────────────────── */}
      <View style={styles.securityNote}>
        <Ionicons name="information-circle" size={16} color={C.muted} />
        <Text style={styles.securityText}>
          This QR identifies the batch. The Ethereum Sepolia smart contract holds the authoritative record. A QR code alone does not prove authenticity.
        </Text>
      </View>

      {/* ── Actions ─────────────────────────────────────────────────────── */}
      <View style={styles.actions}>
        <TouchableOpacity style={styles.actionBtn} onPress={handleSave}>
          <Ionicons name="download" size={18} color="#000" />
          <Text style={styles.actionBtnText}>Save to Gallery</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.actionBtnGhost} onPress={handleShare}>
          <Ionicons name="share-outline" size={18} color={C.accent} />
          <Text style={[styles.actionBtnText, { color: C.accent }]}>Share / Print</Text>
        </TouchableOpacity>
      </View>

      {/* ── Payload info ──────────────────────────────────────────────────── */}
      <View style={styles.payloadCard}>
        <Text style={styles.payloadLabel}>QR Payload</Text>
        <Text style={styles.payloadValue} selectable>{payload}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container:      { width: "100%", gap: 16 },

  // QR card
  qrCard:         { borderRadius: 20, padding: 20, gap: 12, overflow: "hidden", alignItems: "center", alignSelf: "center", width: 280 },
  qrHeader:       { alignItems: "center", gap: 3 },
  qrBrand:        { fontSize: 18, fontWeight: "900", color: "#0D1117" },
  qrTagline:      { fontSize: 10, color: "#555", letterSpacing: 0.3 },
  qrWrapper:      { padding: 8, backgroundColor: "#FFFFFF", borderRadius: 12 },
  qrFooter:       { alignItems: "center", gap: 3 },
  qrBatchId:      { fontSize: 22, fontWeight: "900", color: "#0D1117", letterSpacing: 2 },
  qrCropName:     { fontSize: 16, fontWeight: "700", color: "#444" },
  qrPayload:      { fontSize: 9, color: "#888", fontFamily: "monospace" },
  qrDisclaimer:   { fontSize: 10, color: "#777", textAlign: "center", marginTop: 4 },

  // Security note
  securityNote:   { flexDirection: "row", alignItems: "flex-start", gap: 8, backgroundColor: "#161B22", borderRadius: 12, borderWidth: 1, borderColor: "#30363D", padding: 12 },
  securityText:   { fontSize: 12, color: "#8B949E", lineHeight: 17, flex: 1 },

  // Actions
  actions:        { flexDirection: "row", gap: 10 },
  actionBtn:      { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: "#C9E05A", borderRadius: 14, padding: 14 },
  actionBtnGhost: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: "#C9E05A66" },
  actionBtnText:  { fontSize: 14, fontWeight: "700", color: "#000" },

  // Payload
  payloadCard:    { backgroundColor: "#161B22", borderRadius: 12, borderWidth: 1, borderColor: "#30363D", padding: 12, gap: 6 },
  payloadLabel:   { fontSize: 11, color: "#8B949E", fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.5 },
  payloadValue:   { fontSize: 13, color: "#E6EDF3", fontFamily: "monospace" },
});
