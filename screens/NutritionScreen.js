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
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getAuth } from 'firebase/auth';
import { collection, query, where, orderBy, getDocs, doc, getDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../firebase';

const MEAL_TYPES = {
  breakfast: { emoji: '🌅', label: 'Pequeno-almoço' },
  lunch: { emoji: '☀️', label: 'Almoço' },
  dinner: { emoji: '🌙', label: 'Jantar' },
  snack: { emoji: '🍪', label: 'Snacks' },
};

const NutritionScreen = ({ navigation }) => {
  const [meals, setMeals] = useState([]);
  const [groupedMeals, setGroupedMeals] = useState({});
  const [dailyTotals, setDailyTotals] = useState({ calories: 0, protein: 0, carbs: 0, fat: 0 });
  const [goals, setGoals] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [expandedSections, setExpandedSections] = useState({});
  const [activeTab, setActiveTab] = useState('today');

  const userId = getAuth().currentUser?.uid;

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);

      // Buscar meals
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date();
      endOfDay.setHours(23, 59, 59, 999);

      const mealsRef = collection(db, 'users', userId, 'meals');
      const q = query(
        mealsRef,
        where('timestamp', '>=', startOfDay),
        where('timestamp', '<=', endOfDay),
        orderBy('timestamp', 'desc')
      );

      const snapshot = await getDocs(q);
      const mealsData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

      // Buscar goals
      const userRef = doc(db, 'users', userId);
      const userDoc = await getDoc(userRef);
      const goalsData = userDoc.data()?.profile?.goals || {
        caloriesGoal: 2000,
        proteinGoal: 150,
        carbsGoal: 200,
        fatGoal: 60,
      };

      // Agrupar meals
      const grouped = mealsData.reduce((acc, meal) => {
        const type = meal.mealType || 'snack';
        if (!acc[type]) acc[type] = [];
        acc[type].push(meal);
        return acc;
      }, {});

      // Calcular totais
      const totals = mealsData.reduce((acc, meal) => ({
        calories: acc.calories + (meal.calories || 0),
        protein: acc.protein + (meal.protein || 0),
        carbs: acc.carbs + (meal.carbs || 0),
        fat: acc.fat + (meal.fat || 0),
      }), { calories: 0, protein: 0, carbs: 0, fat: 0 });

      setMeals(mealsData);
      setGroupedMeals(grouped);
      setDailyTotals(totals);
      setGoals(goalsData);
    } catch (error) {
      console.error('Error loading data:', error);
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

  const toggleSection = (mealType) => {
    setExpandedSections(prev => ({ ...prev, [mealType]: !prev[mealType] }));
  };

  const handleDeleteMeal = async (mealId) => {
    Alert.alert(
      'Confirmar',
      'Tens a certeza que queres eliminar esta refeição?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              const mealRef = doc(db, 'users', userId, 'meals', mealId);
              await deleteDoc(mealRef);
              await loadData();
            } catch (error) {
              Alert.alert('Erro', 'Não foi possível eliminar a refeição.');
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#FF6B35" />
      </View>
    );
  }

  const caloriesPercentage = (dailyTotals.calories / goals.caloriesGoal) * 100;
  const isOverCalories = caloriesPercentage > 105;

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#FF6B35" />}
      >
        {/* Summary Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Resumo de Hoje</Text>

          <View style={styles.macroRow}>
            <Text style={styles.macroLabel}>Calorias</Text>
            <Text style={styles.macroValue}>
              {Math.round(dailyTotals.calories)} / {goals.caloriesGoal} kcal
            </Text>
          </View>
          <View style={styles.progressBarContainer}>
            <View style={[styles.progressBarFill, {
              width: `${Math.min(caloriesPercentage, 100)}%`,
              backgroundColor: isOverCalories ? '#F44336' : '#FF6B35'
            }]} />
          </View>

          {isOverCalories && (
            <View style={styles.warningBadge}>
              <Ionicons name="warning" size={16} color="#F44336" />
              <Text style={styles.warningText}>Meta ultrapassada</Text>
            </View>
          )}

          <MacroRow label="Proteínas" value={dailyTotals.protein} goal={goals.proteinGoal} />
          <MacroRow label="Carboidratos" value={dailyTotals.carbs} goal={goals.carbsGoal} />
          <MacroRow label="Gorduras" value={dailyTotals.fat} goal={goals.fatGoal} />
        </View>

        {/* Meals List */}
        {meals.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>
              Ainda não registaste refeições hoje.{'\n'}
              Clica no + para começar! 🍽️
            </Text>
          </View>
        ) : (
          Object.entries(MEAL_TYPES).map(([type, config]) => (
            <MealSection
              key={type}
              type={type}
              config={config}
              meals={groupedMeals[type] || []}
              expanded={expandedSections[type]}
              onToggle={() => toggleSection(type)}
              onDeleteMeal={handleDeleteMeal}
            />
          ))
        )}
      </ScrollView>

      <TouchableOpacity style={styles.fab} onPress={() => navigation.navigate('AddFood')}>
        <Ionicons name="add" size={28} color="#FFF" />
      </TouchableOpacity>
    </View>
  );
};

const MacroRow = ({ label, value, goal }) => {
  const percentage = (value / goal) * 100;
  return (
    <>
      <View style={styles.macroRow}>
        <Text style={styles.macroLabel}>{label}</Text>
        <Text style={styles.macroValue}>{Math.round(value)} / {goal} g</Text>
      </View>
      <View style={styles.progressBarContainer}>
        <View style={[styles.progressBarFill, {
          width: `${Math.min(percentage, 100)}%`,
          backgroundColor: percentage > 105 ? '#F44336' : '#FF6B35'
        }]} />
      </View>
    </>
  );
};

const MealSection = ({ type, config, meals, expanded, onToggle, onDeleteMeal }) => {
  if (meals.length === 0) return null;

  const totalCalories = meals.reduce((sum, m) => sum + (m.calories || 0), 0);

  return (
    <View style={styles.mealSection}>
      <TouchableOpacity style={styles.mealHeader} onPress={onToggle}>
        <View style={styles.mealHeaderLeft}>
          <Text style={styles.mealEmoji}>{config.emoji}</Text>
          <View>
            <Text style={styles.mealTitle}>{config.label}</Text>
            <Text style={styles.mealSubtitle}>
              {meals.length} alimento{meals.length !== 1 ? 's' : ''} • {Math.round(totalCalories)} kcal
            </Text>
          </View>
        </View>
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={24} color="#AAAAAA" />
      </TouchableOpacity>

      {expanded && meals.map((meal) => (
        <TouchableOpacity
          key={meal.id}
          style={styles.mealItem}
          onLongPress={() => onDeleteMeal(meal.id)}
        >
          <View style={styles.mealItemContent}>
            <Text style={styles.mealItemName}>{meal.name}</Text>
            <Text style={styles.mealItemMacros}>
              {Math.round(meal.calories)} kcal • {Math.round(meal.protein)}g P •
              {Math.round(meal.carbs)}g C • {Math.round(meal.fat)}g G
            </Text>
          </View>
          <Ionicons name="trash-outline" size={20} color="#F44336" />
        </TouchableOpacity>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#000' },
  scrollContent: { padding: 20, paddingBottom: 100 },
  card: {
    backgroundColor: 'rgba(26, 26, 26, 0.6)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    padding: 20,
    marginBottom: 20,
  },
  cardTitle: { fontSize: 18, fontWeight: '600', color: '#FFF', marginBottom: 15 },
  macroRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8, marginTop: 8 },
  macroLabel: { fontSize: 14, color: '#AAAAAA' },
  macroValue: { fontSize: 14, color: '#FFF', fontWeight: '500' },
  progressBarContainer: {
    height: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressBarFill: { height: '100%', borderRadius: 4 },
  warningBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(244, 67, 54, 0.1)',
    padding: 8,
    borderRadius: 8,
    marginTop: 8,
    gap: 8,
  },
  warningText: { color: '#F44336', fontSize: 12, fontWeight: '500' },
  mealSection: { marginBottom: 15 },
  mealHeader: {
    backgroundColor: 'rgba(26, 26, 26, 0.6)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    padding: 15,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  mealHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mealEmoji: { fontSize: 24 },
  mealTitle: { fontSize: 16, fontWeight: '600', color: '#FFF' },
  mealSubtitle: { fontSize: 12, color: '#AAAAAA', marginTop: 2 },
  mealItem: {
    backgroundColor: 'rgba(26, 26, 26, 0.3)',
    borderRadius: 12,
    padding: 12,
    marginTop: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  mealItemContent: { flex: 1 },
  mealItemName: { fontSize: 14, color: '#FFF', fontWeight: '500', marginBottom: 4 },
  mealItemMacros: { fontSize: 12, color: '#AAAAAA' },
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

export default NutritionScreen;
