import { Ionicons } from '@expo/vector-icons';
import type { TripPlan } from '@pocket-agent/shared';
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

type TripPlanCardProps = {
  plan: TripPlan;
};

function formatMoney(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat('zh-CN', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${amount.toLocaleString('zh-CN')} ${currency}`;
  }
}

function ActivityGroup({ label, items }: { label: string; items: string[] }) {
  return (
    <View style={styles.activityGroup}>
      <Text style={styles.activityLabel}>{label}</Text>
      <View style={styles.activityItems}>
        {items.map((item, index) => (
          <View key={`${label}-${index}`} style={styles.activityRow}>
            <View style={styles.activityDot} />
            <Text selectable style={styles.activityText}>
              {item}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * TripPlanCard 只负责把已经校验过的 TripPlan 渲染成移动端卡片。
 * 它不解析模型文字、不请求网络，也不自行补充缺失字段；因此页面展示的每个值都能
 * 追溯到服务端的结构化结果。组件使用 memo，流结束后的其他消息更新不会反复重绘
 * 这组较长的每日安排。
 */
export const TripPlanCard = memo(function TripPlanCard({ plan }: TripPlanCardProps) {
  const budgetItems = [
    ['交通', plan.budget.transport],
    ['住宿', plan.budget.accommodation],
    ['餐饮', plan.budget.food],
    ['门票', plan.budget.tickets],
    ['其他', plan.budget.other],
  ] as const;

  return (
    <View style={styles.container}>
      <View style={styles.hero}>
        <View style={styles.heroIcon}>
          <Ionicons color="#C7BEFF" name="map-outline" size={20} />
        </View>
        <View style={styles.heroText}>
          <Text selectable style={styles.title}>
            {plan.title}
          </Text>
          <Text selectable style={styles.overview}>
            {plan.overview}
          </Text>
        </View>
      </View>

      {plan.assumptions.length > 0 ? (
        <View style={styles.assumptionBox}>
          <Text style={styles.sectionEyebrow}>本次规划假设</Text>
          {plan.assumptions.map((item, index) => (
            <Text key={`assumption-${index}`} selectable style={styles.assumptionText}>
              • {item}
            </Text>
          ))}
          <Text style={styles.assumptionHint}>你可以继续发消息修改这些条件。</Text>
        </View>
      ) : null}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>每日安排</Text>
        <Text style={styles.dayCount}>{plan.days.length} 天</Text>
      </View>

      {plan.days.map((day) => (
        <View key={`day-${day.day}`} style={styles.dayCard}>
          <View style={styles.dayHeader}>
            <View style={styles.dayBadge}>
              <Text style={styles.dayBadgeText}>DAY {day.day}</Text>
            </View>
            <Text style={styles.dayDate}>{day.date ?? '日期待定'}</Text>
          </View>
          <Text selectable style={styles.dayTitle}>
            {day.title}
          </Text>
          <Text selectable style={styles.route}>
            {day.route}
          </Text>
          <ActivityGroup items={day.morning} label="上午" />
          <ActivityGroup items={day.afternoon} label="下午" />
          <ActivityGroup items={day.evening} label="晚上" />
          <View style={styles.dayMeta}>
            <Text selectable style={styles.metaText}>
              交通：{day.transport}
            </Text>
            <Text selectable style={styles.metaText}>
              住宿：{day.stay}
            </Text>
            <Text selectable style={styles.dailyBudget}>
              当日估算 {formatMoney(day.estimatedDailyBudget, plan.budget.currency)}
            </Text>
          </View>
        </View>
      ))}

      <View style={styles.budgetCard}>
        <View style={styles.budgetHeader}>
          <Text style={styles.sectionTitle}>预算估算</Text>
          <Text style={styles.totalBudget}>
            {formatMoney(plan.budget.estimatedTotal, plan.budget.currency)}
          </Text>
        </View>
        {budgetItems.map(([label, amount]) => (
          <View key={label} style={styles.budgetRow}>
            <Text style={styles.budgetLabel}>{label}</Text>
            <Text style={styles.budgetValue}>
              {formatMoney(amount, plan.budget.currency)}
            </Text>
          </View>
        ))}
        <Text selectable style={styles.budgetNote}>
          {plan.budget.note}
        </Text>
      </View>

      <View style={styles.tipsBox}>
        <Text style={styles.sectionEyebrow}>出行提示</Text>
        {plan.tips.map((tip, index) => (
          <Text key={`tip-${index}`} selectable style={styles.tipText}>
            {index + 1}. {tip}
          </Text>
        ))}
      </View>

      <Text selectable style={styles.limitations}>
        {plan.limitations}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    gap: 14,
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#383A47',
    borderRadius: 20,
    backgroundColor: '#1A1B22',
  },
  hero: { flexDirection: 'row', gap: 11 },
  heroIcon: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#2D2A47',
  },
  heroText: { flex: 1, gap: 6 },
  title: { color: '#FFFFFF', fontSize: 20, fontWeight: '800', lineHeight: 26 },
  overview: { color: '#BFC1CA', fontSize: 14, lineHeight: 21 },
  assumptionBox: { gap: 6, padding: 12, borderRadius: 14, backgroundColor: '#26243A' },
  sectionEyebrow: { color: '#BEB6FF', fontSize: 12, fontWeight: '800', letterSpacing: 0.6 },
  assumptionText: { color: '#E3E0FF', fontSize: 13, lineHeight: 19 },
  assumptionHint: { marginTop: 2, color: '#9088BE', fontSize: 11 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  dayCount: { color: '#8B7CFF', fontSize: 12, fontWeight: '700' },
  dayCard: { gap: 10, padding: 13, borderRadius: 16, backgroundColor: '#22232B' },
  dayHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dayBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: '#3A3562' },
  dayBadgeText: { color: '#D8D2FF', fontSize: 10, fontWeight: '900', letterSpacing: 0.7 },
  dayDate: { color: '#838590', fontSize: 11 },
  dayTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '700', lineHeight: 22 },
  route: { color: '#8FD9D1', fontSize: 13, lineHeight: 19 },
  activityGroup: { flexDirection: 'row', gap: 9 },
  activityLabel: { width: 30, color: '#92949F', fontSize: 12, fontWeight: '700', lineHeight: 19 },
  activityItems: { flex: 1, gap: 5 },
  activityRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  activityDot: { width: 4, height: 4, marginTop: 7, borderRadius: 2, backgroundColor: '#8B7CFF' },
  activityText: { flex: 1, color: '#DBDCE2', fontSize: 13, lineHeight: 19 },
  dayMeta: { gap: 4, paddingTop: 9, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#3A3B45' },
  metaText: { color: '#AEB0BA', fontSize: 12, lineHeight: 18 },
  dailyBudget: { marginTop: 2, color: '#D2C9FF', fontSize: 12, fontWeight: '700' },
  budgetCard: { gap: 8, padding: 13, borderRadius: 16, backgroundColor: '#20252A' },
  budgetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  totalBudget: { color: '#72D8A7', fontSize: 17, fontWeight: '800' },
  budgetRow: { flexDirection: 'row', justifyContent: 'space-between' },
  budgetLabel: { color: '#AEB0BA', fontSize: 12 },
  budgetValue: { color: '#E7E8EC', fontSize: 12, fontWeight: '600' },
  budgetNote: { marginTop: 3, color: '#82858E', fontSize: 11, lineHeight: 17 },
  tipsBox: { gap: 6, padding: 12, borderRadius: 14, backgroundColor: '#202127' },
  tipText: { color: '#D4D5DA', fontSize: 12, lineHeight: 18 },
  limitations: { color: '#696B75', fontSize: 10, lineHeight: 15 },
});
