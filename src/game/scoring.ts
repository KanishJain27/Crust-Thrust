import { DeliveryMetrics, DeliveryRating, DeliveryResult, StageConfig } from './types';

export function computeRating(
  totalScore: number,
  metrics: DeliveryMetrics
): DeliveryRating {
  if (metrics.pizzaCondition <= 5) return 'F';
  if (totalScore >= 2450 && metrics.tempState === 'perfect' && metrics.pizzaCondition >= 75) {
    return 'S';
  }
  if (totalScore >= 1900 && metrics.pizzaCondition >= 55) return 'A';
  if (totalScore >= 1350 && metrics.pizzaCondition >= 35) return 'B';
  if (totalScore >= 800) return 'C';
  return 'F';
}

const MESSAGES: Record<DeliveryRating, string[]> = {
  S: [
    'Are you a wizard? The cheese still stretches to the moon!',
    'Five stars, big tip, and I framed the receipt on my fridge.',
    'Crisp crust, molten core, zero drone marks. Pure legend.',
  ],
  A: [
    'Delicious! Only slightly dizzy from watching you arrive.',
    'Hot, fast, and barely singed the corners. Respect!',
    'Best rooftop drop I have had all week.',
  ],
  B: [
    'Solid pie! One corner looks haunted, the rest tastes great.',
    'A little bumpy on the way here, nothing hot sauce cannot fix.',
    'Not bad for a jetpack strapped to a frying pan.',
  ],
  C: [
    'It is technically pizza. I ate it standing over the sink.',
    'Lukewarm and a little crooked, but hunger won.',
    'Next time maybe turn off the jetpack oven for five seconds?',
  ],
  F: [
    'Is this a pizza or a frisbee you baked on a volcano?',
    'My raccoon neighbor respectfully declined this slice.',
    'I ordered pepperoni, not atmospheric re-entry.',
  ],
};

function pickCustomerMessage(rating: DeliveryRating, metrics: DeliveryMetrics): string {
  if (metrics.tempState === 'cold' && (rating === 'C' || rating === 'F')) {
    return 'My microwave just sighed loudly. That slice was practically frosted.';
  }
  if (metrics.tempState === 'burnt' && (rating === 'C' || rating === 'F')) {
    return 'I asked for well-done, not charcoal Briquette Supreme!';
  }
  const pool = MESSAGES[rating];
  const idx = Math.abs(Math.round(metrics.elapsedTime * 10 + metrics.finalTemp)) % pool.length;
  return pool[idx];
}

export function evaluateDelivery(
  config: StageConfig,
  metrics: DeliveryMetrics,
  previousBestScore: number
): DeliveryResult {
  const targetCenter = (metrics.targetTempMin + metrics.targetTempMax) * 0.5;
  const targetHalf = (metrics.targetTempMax - metrics.targetTempMin) * 0.5;

  let tempScore = 0;
  if (metrics.tempState === 'perfect') {
    const centerAccuracy = 1 - Math.min(1, Math.abs(metrics.finalTemp - targetCenter) / Math.max(1, targetHalf));
    tempScore = Math.round(850 + centerAccuracy * 350);
  } else if (metrics.tempState === 'cold') {
    const gap = Math.max(0, metrics.targetTempMin - metrics.finalTemp);
    tempScore = Math.max(100, Math.round(620 - gap * 14));
  } else {
    const gap = Math.max(0, metrics.finalTemp - metrics.targetTempMax);
    tempScore = Math.max(60, Math.round(540 - gap * 18));
  }

  const conditionScore = Math.round((Math.max(0, metrics.pizzaCondition) / 100) * 900);

  const timeRatio = Math.max(0, (metrics.timeLimit - metrics.elapsedTime) / Math.max(1, metrics.timeLimit));
  const timeBonus = Math.round(timeRatio * 500);

  const landingBonus = metrics.safeLanding ? 250 : 0;

  const bonusMet = config.bonusCheck(metrics);
  const objectiveBonus = bonusMet ? 300 : 0;

  const totalScore = tempScore + conditionScore + timeBonus + landingBonus + objectiveBonus;
  const rating = computeRating(totalScore, metrics);
  const customerMessage = pickCustomerMessage(rating, metrics);

  return {
    stageIndex: config.index,
    stageTitle: config.title,
    rating,
    totalScore,
    tempScore,
    conditionScore,
    timeBonus,
    landingBonus,
    objectiveBonus,
    bonusLabel: config.bonusLabel,
    bonusMet,
    customerName: config.customerName,
    customerMessage,
    isNewBest: totalScore > previousBestScore,
    metrics,
  };
}
