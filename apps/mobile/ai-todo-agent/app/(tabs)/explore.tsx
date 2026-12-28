import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function ItineraryScreen() {
  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.content}>
        <Text style={styles.eyebrow}>NEXT STEP</Text>
        <Text style={styles.title}>行程</Text>
        <Text style={styles.description}>
          后续这里会展示旅行路线、每日安排和已保存的行程。
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#111217',
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  eyebrow: {
    color: '#8B7CFF',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.8,
  },
  title: {
    marginTop: 9,
    color: '#FFFFFF',
    fontSize: 42,
    fontWeight: '800',
    letterSpacing: -1.2,
  },
  description: {
    maxWidth: 330,
    marginTop: 15,
    color: '#9698A2',
    fontSize: 17,
    lineHeight: 26,
  },
});
