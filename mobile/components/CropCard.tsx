/**
 * CropCard – Shows a crop batch summary on the Crop Batches list screen.
 * Blends on-chain data with mock display extras (image, description).
 */

import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { CropBatch, CropStage, STAGE_LABELS, STAGE_ICONS, formatTimestamp } from "../services/contract";
import mockCropsData from "../data/mockCrops.json";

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

const CROP_EMOJIS: Record<string, string> = {
  Tomatoes:         "🍅",
  Rice:             "🌾",
  Mangoes:          "🥭",
  "Sharbati Wheat": "🌾",
  "Royal Apples":   "🍎",
  "Green Cardamom": "🌿",
  "Red Onions":     "🧅",
};

interface Props {
  batchId: string;
  onChain: CropBatch | null;
  mock:    (typeof mockCropsData.crops)[number] | null;
  onPress: () => void;
}

export function CropCard({ batchId, onChain, mock, onPress }: Props) {
  const cropName   = onChain?.cropName  ?? mock?.cropName  ?? batchId;
  const origin     = onChain?.farmLocation ?? mock?.farmLocation ?? "—";
  const farmer     = onChain?.farmerName ?? mock?.farmerName ?? "—";
  const emoji      = CROP_EMOJIS[cropName] ?? "🌱";
  const isTampered = !!mock?.isTampered;

  const stage      = onChain?.currentStage ?? CropStage.Registered;
  const stageLabel = STAGE_LABELS[stage];
  const stageIcon  = STAGE_ICONS[stage];
  const stageColor = STAGE_COLORS[stage];

  const harvestLabel = onChain?.harvestDate && onChain.harvestDate > 0n
    ? formatTimestamp(onChain.harvestDate)
    : mock?.harvestDate
      ? formatTimestamp(BigInt(mock.harvestDate))
      : "—";

  const isOnChain = !!onChain?.exists;

  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.85} style={styles.card}>
      <LinearGradient
        colors={[stageColor + "18", "#161B22", "#0D1117"]}
        style={[StyleSheet.absoluteFill, { borderRadius: 18 }]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        pointerEvents="none"
      />

      {/* ── Top row ──────────────────────────────────────────────────────── */}
      <View style={styles.topRow}>
        <View style={styles.emojiContainer}>
          <Text style={styles.emoji}>{emoji}</Text>
        </View>
        <View style={styles.topInfo}>
          <View style={styles.batchRow}>
            <Text style={styles.batchId}>{batchId}</Text>
            {isOnChain && (
              <View style={styles.onChainBadge}>
                <Ionicons name="shield-checkmark" size={10} color={C.green} />
                <Text style={styles.onChainText}>On-chain</Text>
              </View>
            )}
            {isTampered && (
              <View style={styles.tamperBadge}>
                <Ionicons name="alert-circle" size={11} color={C.red} />
                <Text style={styles.tamperText}>Tampered</Text>
              </View>
            )}
          </View>
          <Text style={styles.cropName}>{cropName}</Text>
          <Text style={styles.origin} numberOfLines={1}>📍 {origin}</Text>
        </View>
        <View style={[styles.stagePill, { borderColor: (isTampered ? C.red : stageColor) + "66", backgroundColor: (isTampered ? C.red : stageColor) + "18" }]}>
          <Text style={styles.stagePillEmoji}>{isTampered ? "🚨" : stageIcon}</Text>
          <Text style={[styles.stagePillText, { color: isTampered ? C.red : stageColor }]}>{isTampered ? "Tampered" : stageLabel}</Text>
        </View>
      </View>

      {/* ── Divider ──────────────────────────────────────────────────────── */}
      <View style={styles.divider} />

      {/* ── Bottom row ───────────────────────────────────────────────────── */}
      <View style={styles.bottomRow}>
        <View style={styles.metaItem}>
          <Ionicons name="person-outline" size={13} color={C.muted} />
          <Text style={styles.metaValue} numberOfLines={1}>{farmer}</Text>
        </View>
        <View style={styles.metaItem}>
          <Ionicons name="calendar-outline" size={13} color={C.muted} />
          <Text style={styles.metaValue}>{harvestLabel}</Text>
        </View>
        <TouchableOpacity style={styles.viewBtn} onPress={onPress}>
          <Text style={styles.viewBtnText}>View Details</Text>
          <Ionicons name="arrow-forward" size={14} color={C.accent} />
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card:             { borderRadius: 18, borderWidth: 1, borderColor: "#30363D", overflow: "hidden", padding: 16, gap: 12 },

  // Top row
  topRow:           { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  emojiContainer:   { width: 52, height: 52, borderRadius: 14, backgroundColor: "#FFFFFF0D", alignItems: "center", justifyContent: "center" },
  emoji:            { fontSize: 30 },
  topInfo:          { flex: 1, gap: 2 },
  batchRow:         { flexDirection: "row", alignItems: "center", gap: 8 },
  batchId:          { fontSize: 12, color: "#8B949E", fontWeight: "700", letterSpacing: 1, textTransform: "uppercase" },
  onChainBadge:     { flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: "#3FB95022", borderRadius: 10, paddingHorizontal: 6, paddingVertical: 2 },
  onChainText:      { fontSize: 10, color: "#3FB950", fontWeight: "700" },
  tamperBadge:      { flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: "#F8514922", borderWidth: 1, borderColor: "#F8514955", borderRadius: 10, paddingHorizontal: 6, paddingVertical: 2 },
  tamperText:       { fontSize: 10, color: "#F85149", fontWeight: "800", textTransform: "uppercase" },
  cropName:         { fontSize: 20, fontWeight: "800", color: "#E6EDF3" },
  origin:           { fontSize: 12, color: "#7D8590" },
  stagePill:        { flexDirection: "column", alignItems: "center", borderWidth: 1, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 6, gap: 2 },
  stagePillEmoji:   { fontSize: 16 },
  stagePillText:    { fontSize: 10, fontWeight: "700" },

  // Divider
  divider:          { height: 1, backgroundColor: "#30363D" },

  // Bottom row
  bottomRow:        { flexDirection: "row", alignItems: "center", gap: 10 },
  metaItem:         { flexDirection: "row", alignItems: "center", gap: 4, flex: 1 },
  metaValue:        { fontSize: 12, color: "#7D8590", flex: 1 },
  viewBtn:          { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "#C9E05A22", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  viewBtnText:      { fontSize: 13, color: "#C9E05A", fontWeight: "700" },
});
