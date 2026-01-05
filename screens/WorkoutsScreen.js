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
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getAuth } from 'firebase/auth';
import { collection, query, where, orderBy, getDocs, deleteDoc, doc } from 'firebase/firestore';
import { db } from '../firebase';

const WORKOUT_TYPES = {
  strength: { emoji: '💪', label: 'Musculação' },
  cardio: { emoji: '🏃', label: 'Cardio' },
  flexibility: { emoji: '🧘', label: 'Yoga' },
  sports: { emoji: '⚽', label: 'Desporto' },
  other: { emoji: '🚴', label: 'Outro' },
};

const WorkoutsScreen = ({ navigation }) => {
  const [workouts, setWorkouts] = useState([]);
  const [weekStats, setWeekStats] = useState({
    totalWorkouts: 0,
    totalCalories: 0,
    totalDuration: 0,
    activeDays: 0,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('thisWeek');

  const userId = getAuth().currentUser?.uid;

  useEffect(() => {
    loadData();
  }, [activeTab]);

  const getWeekWorkouts = async (weekOffset = 0) => {
    const today = new Date();
    const dayOfWeek = today.getDay();

    const startOfWeek = new Date(today);
    startOfWeek.setDate(today.getDate() - dayOfWeek - (weekOffset * 7));
    startOfWeek.setHours(0, 0, 0, 0);

    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 6);
    endOfWeek.setHours(23, 59, 59, 999);

    const workoutsRef = collection(db, 'users', userId, 'workouts');
    const q = query(
      workoutsRef,
      where('timestamp', '>=', startOfWeek),
      where('timestamp', '<=', endOfWeek),
      orderBy('timestamp', 'desc')
    );

    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  };

  const loadData = async () => {
    try {
      setLoading(true);

      const weekOffset = activeTab === 'thisWeek' ? 0 : 1;
      const workoutsData = await getWeekWorkouts(weekOffset);

      const uniqueDays = new Set(
        workoutsData.map(w => w.timestamp?.toDate?.().toDateString())
      );

      const stats = {
        totalWorkouts: workoutsData.length,
        totalCalories: workoutsData.reduce((sum, w) => sum + (w.caloriesBurned || 0), 0),
        totalDuration: workoutsData.reduce((sum, w) => sum + (w.duration || 0), 0),
        activeDays: uniqueDays.size,
      };

      setWorkouts(workoutsData);
      setWeekStats(stats);
    } catch (error) {
      console.error('Error loading workouts:', error);
      Alert.alert('Erro', 'Não foi possível carregar os treinos.');
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const handleDeleteWorkout = async (workoutId) => {
    Alert.alert(
      'Confirmar',
      'Tens a certeza que queres eliminar este treino?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              const workoutRef = doc(db, 'users', userId, 'workouts', workoutId);
              await deleteDoc(workoutRef);
              await loadData();
            } catch (error) {
              Alert.alert('Erro', 'Não foi possível eliminar o treino.');
            }
          },
        },
      ]
    );
  };

  const groupWorkoutsByDay = () => {
    return workouts.reduce((acc, workout) => {
      const date = workout.timestamp?.toDate?.().toLocaleDateString('pt-PT', {
        weekday: 'long',
        day: 'numeric',
        month: 'short'
      });

      if (!acc[date]) acc[date] = [];
      acc[date].push(workout);
      return acc;
    }, {});
  };

  const formatDuration = (minutes) => {
    if (minutes < 60) return `${minutes}min`;
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return mins > 0 ? `${hours}h ${mins}min` : `${hours}h`;
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#FF6B35" />
      </View>
    );
  }

  const groupedWorkouts = groupWorkoutsByDay();

  return (
    <View style={styles.container}>
      {/* Tabs */}
      <View style={styles.tabsContainer}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'thisWeek' && styles.tabActive]}
          onPress={() => setActiveTab('thisWeek')}
        >
          <Text style={[styles.tabText, activeTab === 'thisWeek' && styles.tabTextActive]}>
            Esta Semana
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'lastWeek' && styles.tabActive]}
          onPress={() => setActiveTab('lastWeek')}
        >
          <Text style={[styles.tabText, activeTab === 'lastWeek' && styles.tabTextActive]}>
            Semana Passada
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#FF6B35" />}
      >
        {/* Weekly Summary Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Resumo Semanal</Text>

          <View style={styles.statsGrid}>
            <StatItem icon="flame-outline" value={Math.round(weekStats.totalCalories)} label="kcal queimadas" />
            <StatItem icon="time-outline" value={formatDuration(weekStats.totalDuration)} label="tempo total" />
            <StatItem icon="trophy-outline" value={weekStats.totalWorkouts} label="treinos" />
            <StatItem emoji="🔥" value={weekStats.activeDays} label="dias ativos" />
          </View>
        </View>

        {/* Workouts List */}
        {workouts.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>
              Ainda não registaste treinos {activeTab === 'thisWeek' ? 'esta semana' : 'semana passada'}.
              {'\n'}Clica no + para começar! 💪
            </Text>
          </View>
        ) : (
          Object.entries(groupedWorkouts).map(([date, dayWorkouts]) => (
            <View key={date} style={styles.daySection}>
              <Text style={styles.dayTitle}>{date}</Text>
              {dayWorkouts.map((workout) => (
                <TouchableOpacity
                  key={workout.id}
                  style={styles.workoutItem}
                  onLongPress={() => handleDeleteWorkout(workout.id)}
                >
                  <View style={styles.workoutItemContent}>
                    <View style={styles.workoutHeader}>
                      <Text style={styles.workoutEmoji}>
                        {WORKOUT_TYPES[workout.type]?.emoji || '🏋️'}
                      </Text>
                      <Text style={styles.workoutType}>
                        {WORKOUT_TYPES[workout.type]?.label || workout.type}
                      </Text>
                    </View>
                    <View style={styles.workoutMeta}>
                      <Text style={styles.workoutMetaText}>
                        <Ionicons name="time-outline" size={12} color="#AAAAAA" />
                        {' '}{formatDuration(workout.duration || 0)}
                      </Text>
                      <Text style={styles.workoutMetaText}>
                        <Ionicons name="flame-outline" size={12} color="#AAAAAA" />
                        {' '}{Math.round(workout.caloriesBurned || 0)} kcal
                      </Text>
                      <Text style={styles.workoutMetaText}>
                        {workout.timestamp?.toDate?.().toLocaleTimeString('pt-PT', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </Text>
                    </View>
                  </View>
                  <Ionicons name="trash-outline" size={20} color="#F44336" />
                </TouchableOpacity>
              ))}
            </View>
          ))
        )}
      </ScrollView>

      <TouchableOpacity style={styles.fab} onPress={() => navigation.navigate('LogWorkout')}>
        <Ionicons name="add" size={28} color="#FFF" />
      </TouchableOpacity>
    </View>
  );
};

const StatItem = ({ icon, emoji, value, label }) => (
  <View style={styles.statItem}>
    {emoji ? (
      <Text style={styles.statEmoji}>{emoji}</Text>
    ) : (
      <Ionicons name={icon} size={24} color="#FF6B35" />
    )}
    <Text style={styles.statValue}>{value}</Text>
    <Text style={styles.statLabel}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#000' },
  tabsContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(26, 26, 26, 0.6)',
    borderRadius: 12,
    padding: 4,
    margin: 20,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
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
  scrollContent: { padding: 20, paddingTop: 10, paddingBottom: 100 },
  card: {
    backgroundColor: 'rgba(26, 26, 26, 0.6)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    padding: 20,
    marginBottom: 20,
  },
  cardTitle: { fontSize: 18, fontWeight: '600', color: '#FFF', marginBottom: 15 },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  statItem: {
    width: '48%',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 12,
    padding: 15,
    marginBottom: 10,
  },
  statEmoji: { fontSize: 24, marginBottom: 8 },
  statValue: { fontSize: 20, fontWeight: 'bold', color: '#FFF', marginTop: 8 },
  statLabel: { fontSize: 12, color: '#AAAAAA', marginTop: 4, textAlign: 'center' },
  daySection: { marginBottom: 20 },
  dayTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFF',
    marginBottom: 10,
    textTransform: 'capitalize',
  },
  workoutItem: {
    backgroundColor: 'rgba(26, 26, 26, 0.6)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    padding: 15,
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  workoutItemContent: { flex: 1 },
  workoutHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  workoutEmoji: { fontSize: 20 },
  workoutType: { fontSize: 16, fontWeight: '600', color: '#FFF' },
  workoutMeta: { flexDirection: 'row', gap: 15 },
  workoutMetaText: { fontSize: 12, color: '#AAAAAA' },
  emptyState: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: 16,
    color: '#AAAAAA',
    textAlign: 'center',
    lineHeight: 24,
  },
  fab: {
    position: 'absolute',
    bottom: 20,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FF6B35',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#FF6B35',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 5,
  },
});

export default WorkoutsScreen;
