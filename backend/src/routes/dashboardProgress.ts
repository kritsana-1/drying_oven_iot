export function calculateProgressPercentage(
  initialWeight: number,
  targetWeight: number,
  currentWeights: number[],
): number | null {
  const weights = currentWeights.filter(Number.isFinite);
  const remainingWeight = initialWeight - targetWeight;

  if (
    weights.length === 0 ||
    !Number.isFinite(initialWeight) ||
    !Number.isFinite(targetWeight) ||
    remainingWeight <= 0
  ) {
    return null;
  }

  const averageWeight =
    weights.reduce((total, weight) => total + weight, 0) / weights.length;
  return Math.round(
    Math.min(
      100,
      Math.max(0, ((initialWeight - averageWeight) / remainingWeight) * 100),
    ),
  );
}
