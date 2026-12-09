/**
 * JourneyTimeline – Renders the ordered list of journey events for a crop batch.
 * Each event shows stage, location, timestamp, notes, and a Sepolia tx link.
 */

import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Linking,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import {
  JourneyEvent,
  CropStage,
  STAGE_LABELS,
  STAGE_ICONS,
  getSepoliaExplorerUrl,
  formatTimestamp,
} from "../services/contract";

const C = {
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

interface Props {
  events: JourneyEvent[];
}

export function JourneyTimeline({ events }: Props) {
  if (events.length === 0) return null;

  return (
    <View style={styles.container}>
      {events.map((event, index) => {
        const isLast      = index === events.length - 1;
        const stageColor  = STAGE_COLORS[event.eventType];
        const stageLabel  = STAGE_LABELS[event.eventType];
        const stageIcon   = STAGE_ICONS[event.eventType];

        return (
          <View key={`${event.batchId}-${index}`} style={styles.itemRow}>
            {/* ── Timeline rail ─────────────────────────────────────────── */}
            <View style={styles.rail}>
              <View style={[styles.dot, { backgroundColor: stageColor, borderColor: stageColor + "44", shadowColor: stageColor }]} >
                <Text style={styles.dotEmoji}>{stageIcon}</Text>
              </View>
              {!isLast && (
                <LinearGradient
                  colors={[stageColor + "44", STAGE_COLORS[events[index + 1].eventType] + "44"]}
                  style={styles.line}
                  start={{ x: 0.5, y: 0 }}
                  end={{ x: 0.5, y: 1 }}
                />
              )}
            </View>

            {/* ── Event card ────────────────────────────────────────────── */}
            <View style={[styles.card, { borderColor: stageColor + "44" }, isLast && styles.cardLast]}>
              <LinearGradient
                colors={[stageColor + "14", "#161B22"]}
                style={[StyleSheet.absoluteFill, { borderRadius: 14 }]}
              />
              {/* Stage + timestamp */}
              <View style={styles.cardTop}>
                <View style={[styles.stageBadge, { backgroundColor: stageColor + "22" }]}>
                  <Text style={[styles.stageBadgeText, { color: stageColor }]}>{stageLabel}</Text>
                </View>
                <Text style={styles.timestamp}>{formatTimestamp(event.timestamp)}</Text>
              </View>

              {/* Location */}
              <View style={styles.locationRow}>
                <Ionicons name="location" size={14} color={stageColor} />
                <Text style={styles.location}>{event.location}</Text>
              </View>

              {/* Notes */}
              {event.notes ? (
                <Text style={styles.notes}>{event.notes}</Text>
              ) : null}

              {/* Recorded by */}
              <View style={styles.recordedRow}>
                <Ionicons name="wallet-outline" size={12} color={C.muted} />
                <Text style={styles.recordedBy} numberOfLines={1}>
                  {event.recordedBy.slice(0, 8)}…{event.recordedBy.slice(-6)}
                </Text>
              </View>

              {/* Sepolia tx link */}
              {event.txHash && (
                <TouchableOpacity
                  style={styles.txLink}
                  onPress={() => Linking.openURL(getSepoliaExplorerUrl("tx", event.txHash!))}
                >
                  <Ionicons name="open-outline" size={12} color={C.blue} />
                  <Text style={styles.txLinkText}>
                    Tx: {event.txHash.slice(0, 10)}…{event.txHash.slice(-8)} ↗
                  </Text>
                </TouchableOpacity>
              )}

              {/* Block number if available */}
              {event.blockNumber && (
                <Text style={styles.blockNumber}>Block #{event.blockNumber.toLocaleString()}</Text>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const DOT_SIZE  = 36;
const LINE_WIDTH = 2;
const RAIL_WIDTH = DOT_SIZE;

const styles = StyleSheet.create({
  container:      { gap: 0 },

  // Timeline structure
  itemRow:        { flexDirection: "row", gap: 12 },
  rail:           { width: RAIL_WIDTH, alignItems: "center" },
  dot:            { width: DOT_SIZE, height: DOT_SIZE, borderRadius: DOT_SIZE / 2, borderWidth: 2, alignItems: "center", justifyContent: "center",
                    shadowOpacity: 0.4, shadowRadius: 6, shadowOffset: { width: 0, height: 0 }, elevation: 4 },
  dotEmoji:       { fontSize: 16 },
  line:           { flex: 1, width: LINE_WIDTH, marginTop: 2 },

  // Card
  card:           { flex: 1, borderRadius: 14, borderWidth: 1, padding: 12, marginBottom: 10, overflow: "hidden", gap: 6 },
  cardLast:       { marginBottom: 0 },
  cardTop:        { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  stageBadge:     { borderRadius: 20, paddingHorizontal: 8, paddingVertical: 3 },
  stageBadgeText: { fontSize: 11, fontWeight: "700" },
  timestamp:      { fontSize: 11, color: C.textDim },

  locationRow:    { flexDirection: "row", alignItems: "center", gap: 5 },
  location:       { fontSize: 14, color: C.text, fontWeight: "600", flex: 1 },
  notes:          { fontSize: 13, color: C.muted, lineHeight: 18 },

  recordedRow:    { flexDirection: "row", alignItems: "center", gap: 4 },
  recordedBy:     { fontSize: 11, color: C.textDim, fontFamily: "monospace", flex: 1 },

  txLink:         { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "#58A6FF18", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, alignSelf: "flex-start" },
  txLinkText:     { fontSize: 11, color: C.blue, fontFamily: "monospace" },
  blockNumber:    { fontSize: 10, color: C.textDim },
});
