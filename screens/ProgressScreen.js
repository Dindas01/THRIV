import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getAuth } from 'firebase/auth';
import { collection, query, orderBy, limit, getDocs } from 'firebase/firestore';
import { LineChart } from 'react-native-chart-kit';
import { db } from '../firebase';

const { width } = Dimensions.get('window');

const ProgressScreen = ({ navigation }) => {
  const [selectedTab, setSelectedTab] = useState('calories');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dailyStats, setDailyStats] = useState([]);
  const [stats, setStats] = useState({
    currentWeight: 0,
    avgCalories: 0,
    streak: 0,
  });

  const userId = getAuth().currentUser?.uid;

  useEffect(() => {
    loadData();
  }, []);

  const getPeriodStats = async (days = 30) => {
    const statsRef = collection(db, 'users', userId, 'dailyStats');
    const q = query(statsRef, orderBy('date', 'desc'), limit(days));

    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({ date: doc.id, ...doc.data() })).reverse();
  };

  const calculateStreak = (statsData) => {
    let streak = 0;
    const sortedStats = [...statsData].sort((a, b) =>
      new Date(b.date) - new Date(a.date)
    );

    for (const stat of sortedStats) {
      if (stat.caloriesConsumed > 0) {
        streak++;
      } else {
        break;
      }
    }

    return streak;
  };

  const loadData = async () => {
    try {
      setLoading(true);

      const statsData = await getPeriodStats(30);

      const validDays = statsData.filter(d => d.caloriesConsumed > 0);
      const avgCalories = validDays.length > 0
        ? Math.round(validDays.reduce((sum, d) => sum + d.caloriesConsumed, 0) / validDays.length)
        : 0;

      const streak = calculateStreak(statsData);

      setDailyStats(statsData);
      setStats({
        currentWeight: 70, // TODO: Get from user profile
        avgCalories,
        streak,
      });
    } catch (error) {
      console.error('Error loading progress:', error);
      Alert.alert('Erro', 'Não foi possível carregar os dados.');
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const getChartData = () => {
    const last7Days = dailyStats.slice(-7);

    if (last7Days.length === 0) {
      return {
        labels: ['Sem dados'],
        datasets: [{ data: [0] }],
      };
    }

    if (selectedTab === 'calories') {
      return {
        labels: last7Days.map(d => {
          const date = new Date(d.date);
          return date.toLocaleDateString('pt-PT', { weekday: 'short' });
        }),
        datasets: [{
          data: last7Days.map(d => d.caloriesConsumed || 0),
        }],
      };
    }

    if (selectedTab === 'macros') {
      return {
        labels: last7Days.map(d => {
          const date = new Date(d.date);
          return date.toLocaleDateString('pt-PT', { weekday: 'short' });
        }),
        datasets: [
          {
            data: last7Days.map(d => d.proteinConsumed || 0),
            color: () => '#FF6B35',
            strokeWidth: 2,
          },
          {
            data: last7Days.map(d => d.carbsConsumed || 0),
            color: () => '#4ECDC4',
            strokeWidth: 2,
          },
          {
            data: last7Days.map(d => d.fatConsumed || 0),
            color: () => '#FFD93D',
            strokeWidth: 2,
          },
        ],
        legend: ['Proteína', 'Carbos', 'Gordura'],
      };
    }

    // Weight
    return {
      labels: ['Sem dados'],
      datasets: [{ data: [stats.currentWeight] }],
    };
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#FF6B35" />
      </View>
    );
  }

  const chartData = getChartData();
  const hasData = chartData.datasets[0].data.some(val => val > 0);

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#FF6B35" />}
      >
        {/* Stats Cards */}
        <View style={styles.statsRow}>
          <StatCard icon="scale-outline" value={`${stats.currentWeight}kg`} label="Peso actual" />
          <StatCard icon="flame-outline" value={stats.avgCalories} label="Média kcal" />
          <StatCard emoji="🔥" value={`${stats.streak}d`} label="Streak" />
        </View>

        {/* Chart Tabs */}
        <View style={styles.tabsContainer}>
          <TouchableOpacity
            style={[styles.tab, selectedTab === 'weight' && styles.tabActive]}
            onPress={() => setSelectedTab('weight')}
          >
            <Text style={[styles.tabText, selectedTab === 'weight' && styles.tabTextActive]}>
              Peso
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, selectedTab === 'calories' && styles.tabActive]}
            onPress={() => setSelectedTab('calories')}
          >
            <Text style={[styles.tabText, selectedTab === 'calories' && styles.tabTextActive]}>
              Calorias
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, selectedTab === 'macros' && styles.tabActive]}
            onPress={() => setSelectedTab('macros')}
          >
            <Text style={[styles.tabText, selectedTab === 'macros' && styles.tabTextActive]}>
              Macros
            </Text>
          </TouchableOpacity>
        </View>

        {/* Chart */}
        <View style={styles.chartContainer}>
          {!hasData ? (
            <View style={styles.emptyChart}>
              <Ionicons name="bar-chart-outline" size={64} color="#666" />
              <Text style={styles.emptyChartText}>Sem dados suficientes</Text>
              <Text style={styles.emptyChartSubtext}>
                Começa a registar para ver o teu progresso
              </Text>
            </View>
          ) : (
            <LineChart
              data={chartData}
              width={width - 40}
              height={220}
              chartConfig={{
                backgroundColor: 'rgba(26, 26, 26, 0.6)',
                backgroundGradientFrom: 'rgba(26, 26, 26, 0.6)',
                backgroundGradientTo: 'rgba(26, 26, 26, 0.6)',
                decimalPlaces: 0,
                color: (opacity = 1) => `rgba(255, 107, 53, ${opacity})`,
                labelColor: (opacity = 1) => `rgba(170, 170, 170, ${opacity})`,
                style: { borderRadius: 16 },
                propsForDots: {
                  r: '4',
                  strokeWidth: '2',
                  stroke: '#FF6B35',
                },
                propsForBackgroundLines: {
                  strokeDasharray: '',
                  stroke: 'rgba(255, 255, 255, 0.1)',
                },
              }}
              bezier
              style={styles.chart}
              withVerticalLabels={true}
              withHorizontalLabels={true}
              withVerticalLines={false}
              withHorizontalLines={true}
            />
          )}
        </View>

        {/* Info Box */}
        <View style={styles.infoBox}>
          <Ionicons name="information-circle-outline" size={20} color="#4ECDC4" />
          <Text style={styles.infoText}>
            {selectedTab === 'weight' && 'Regista o teu peso regularmente para ver a evolução'}
            {selectedTab === 'calories' && 'Gráfico dos últimos 7 dias de consumo calórico'}
            {selectedTab === 'macros' && 'Evolução das proteínas, carboidratos e gorduras'}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
};

const StatCard = ({ icon, emoji, value, label }) => (
  <View style={styles.statCard}>
    {emoji ? (
      <Text style={styles.statEmoji}>{emoji}</Text>
    ) : (
      <Ionicons name={icon} size={28} color="#FF6B35" />
    )}
    <Text style={styles.statValue}>{value}</Text>
    <Text style={styles.statLabel}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#000' },
  scrollContent: { padding: 20, paddingBottom: 40 },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  statCard: {
    flex: 1,
    backgroundColor: 'rgba(26, 26, 26, 0.6)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    padding: 16,
    marginHorizontal: 4,
    alignItems: 'center',
  },
  statEmoji: { fontSize: 28, marginBottom: 8 },
  statValue: { fontSize: 20, fontWeight: 'bold', color: '#FFF', marginTop: 8 },
  statLabel: { fontSize: 12, color: '#AAAAAA', marginTop: 4, textAlign: 'center' },
  tabsContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(26, 26, 26, 0.6)',
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    marginBottom: 20,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  tabActive: { backgroundColor: '#FF6B35' },
  tabText: { fontSize: 14, fontWeight: '600', color: '#AAAAAA' },
  tabTextActive: { color: '#FFF' },
  chartContainer: { marginBottom: 20 },
  chart: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  emptyChart: {
    backgroundColor: 'rgba(26, 26, 26, 0.6)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    padding: 40,
    alignItems: 'center',
  },
  emptyChartText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#AAAAAA',
    marginTop: 16,
    textAlign: 'center',
  },
  emptyChartSubtext: {
    fontSize: 14,
    color: '#666',
    marginTop: 8,
    textAlign: 'center',
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: 'rgba(78, 205, 196, 0.1)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(78, 205, 196, 0.2)',
    padding: 16,
  },
  infoText: {
    flex: 1,
    fontSize: 13,
    color: '#AAAAAA',
    marginLeft: 12,
    lineHeight: 18,
  },
});

export default ProgressScreen;
